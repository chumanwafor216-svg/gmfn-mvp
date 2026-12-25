from __future__ import annotations

import os
import re
import subprocess
from datetime import datetime, timedelta, timezone
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlparse
from uuid import uuid4

import imageio_ffmpeg
from fastapi import HTTPException, UploadFile
from sqlalchemy.orm import Session


MAX_DEMAND_IMAGE_BYTES = 10 * 1024 * 1024
MAX_DEMAND_VIDEO_BYTES = 25 * 1024 * 1024
MAX_DEMAND_DOCUMENT_BYTES = 10 * 1024 * 1024
MAX_DEMAND_VIDEO_SECONDS = 30.0
MAX_RECORDED_INSPECTION_VIDEO_BYTES = 25 * 1024 * 1024
MAX_RECORDED_INSPECTION_VIDEO_SECONDS = 60.0
PRIVATE_DEMAND_MEDIA_DIRECTORY = ".private-demandbox-media"
PRIVATE_RECORDED_INSPECTION_DIRECTORY = ".private-recorded-inspections"
ALLOWED_IMAGE_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}
ALLOWED_VIDEO_TYPES = {
    "video/mp4": ".mp4",
    "video/webm": ".webm",
    "video/quicktime": ".mov",
}
ALLOWED_DOCUMENT_TYPES = {
    "application/pdf": ".pdf",
    "text/plain": ".txt",
    "application/msword": ".doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
}
_DURATION_PATTERN = re.compile(
    r"Duration:\s*(?P<hours>\d{2}):(?P<minutes>\d{2}):(?P<seconds>\d{2}(?:\.\d+)?)"
)
_PROGRESS_TIME_PATTERN = re.compile(
    r"time=(?P<hours>\d{2}):(?P<minutes>\d{2}):(?P<seconds>\d{2}(?:\.\d+)?)"
)


@dataclass(frozen=True)
class StoredDemandMedia:
    storage_key: str
    original_filename: str | None
    mime_type: str
    byte_size: int
    duration_seconds: float | None


def demand_media_directory() -> Path:
    uploads_root = Path(
        str(os.getenv("GMFN_UPLOADS_DIR", "uploads") or "uploads").strip()
    ).expanduser()
    return uploads_root / PRIVATE_DEMAND_MEDIA_DIRECTORY


def demand_media_path(storage_key: str) -> Path:
    safe_name = Path(str(storage_key or "")).name
    if not safe_name or safe_name != str(storage_key or ""):
        raise HTTPException(status_code=404, detail="Media not found")
    return demand_media_directory() / safe_name


def validate_demand_media_link(value: str) -> str:
    link = str(value or "").strip()
    parsed = urlparse(link)
    if (
        len(link) > 2000
        or parsed.scheme not in {"http", "https"}
        or not parsed.netloc
        or parsed.username
        or parsed.password
        or any(ord(character) < 32 for character in link)
    ):
        raise HTTPException(status_code=400, detail="Enter a valid http or https link.")
    return link


async def store_demand_media(upload: UploadFile, *, kind: str) -> StoredDemandMedia:
    normalized_kind = str(kind or "").strip().lower()
    mime_type = str(upload.content_type or "").split(";", 1)[0].strip().lower()
    if normalized_kind == "image":
        suffix = ALLOWED_IMAGE_TYPES.get(mime_type)
        maximum = MAX_DEMAND_IMAGE_BYTES
    elif normalized_kind == "video":
        suffix = ALLOWED_VIDEO_TYPES.get(mime_type)
        maximum = MAX_DEMAND_VIDEO_BYTES
    elif normalized_kind == "document":
        suffix = ALLOWED_DOCUMENT_TYPES.get(mime_type)
        maximum = MAX_DEMAND_DOCUMENT_BYTES
    else:
        raise HTTPException(status_code=400, detail="Choose a photo, short video, or document.")
    if not suffix:
        raise HTTPException(
            status_code=400,
            detail="Use a JPG, PNG, WebP, MP4, WebM, MOV, PDF, TXT, DOC, or DOCX file.",
        )

    content = await upload.read(maximum + 1)
    if not content:
        raise HTTPException(status_code=400, detail="The attachment is empty.")
    if len(content) > maximum:
        raise HTTPException(
            status_code=400,
            detail=(
                "Photos must be smaller than 10 MB."
                if normalized_kind == "image"
                else "Videos must be smaller than 25 MB."
                if normalized_kind == "video"
                else "Documents must be smaller than 10 MB."
            ),
        )
    if normalized_kind == "image" and not _image_signature_matches(mime_type, content):
        raise HTTPException(status_code=400, detail="The photo file is not valid.")
    if normalized_kind == "document" and not _document_signature_matches(mime_type, content):
        raise HTTPException(status_code=400, detail="The document file is not valid.")

    directory = demand_media_directory()
    directory.mkdir(parents=True, exist_ok=True)
    storage_key = f"{uuid4().hex}{suffix}"
    path = directory / storage_key
    path.write_bytes(content)
    duration = None
    try:
        if normalized_kind == "video":
            duration = _verified_video_duration(path)
    except Exception:
        path.unlink(missing_ok=True)
        raise

    return StoredDemandMedia(
        storage_key=storage_key,
        original_filename=Path(upload.filename).name if upload.filename else None,
        mime_type=mime_type,
        byte_size=len(content),
        duration_seconds=duration,
    )


def _image_signature_matches(mime_type: str, content: bytes) -> bool:
    if mime_type == "image/jpeg":
        return content.startswith(b"\xff\xd8\xff")
    if mime_type == "image/png":
        return content.startswith(b"\x89PNG\r\n\x1a\n")
    if mime_type == "image/webp":
        return content.startswith(b"RIFF") and content[8:12] == b"WEBP"
    return False


def _document_signature_matches(mime_type: str, content: bytes) -> bool:
    if mime_type == "application/pdf":
        return content.startswith(b"%PDF-")
    if mime_type == "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
        return content.startswith(b"PK\x03\x04")
    if mime_type == "application/msword":
        return content.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1")
    if mime_type == "text/plain":
        return b"\x00" not in content[:4096]
    return False


def _verified_video_duration(path: Path, *, maximum_seconds: float = MAX_DEMAND_VIDEO_SECONDS) -> float:
    try:
        result = subprocess.run(
            [
                imageio_ffmpeg.get_ffmpeg_exe(),
                "-hide_banner",
                "-nostdin",
                "-i",
                str(path),
                "-f",
                "null",
                "-",
            ],
            capture_output=True,
            text=True,
            timeout=20,
            check=False,
        )
    except (OSError, subprocess.SubprocessError) as exc:
        raise HTTPException(
            status_code=400,
            detail="GSN could not verify this video. Try a shorter video.",
        ) from exc
    output = f"{result.stdout}\n{result.stderr}"
    match = _DURATION_PATTERN.search(output)
    if not match:
        progress_matches = list(_PROGRESS_TIME_PATTERN.finditer(output))
        match = progress_matches[-1] if progress_matches else None
    if result.returncode != 0 or not match:
        raise HTTPException(status_code=400, detail="Use a playable short video.")
    duration = (
        int(match.group("hours")) * 3600
        + int(match.group("minutes")) * 60
        + float(match.group("seconds"))
    )
    if duration <= 0:
        raise HTTPException(status_code=400, detail="The video is empty.")
    if duration > maximum_seconds:
        raise HTTPException(
            status_code=400,
            detail=f"Videos can be up to {int(maximum_seconds)} seconds.",
        )
    return round(duration, 2)


def delete_demand_media(storage_key: str) -> None:
    demand_media_path(storage_key).unlink(missing_ok=True)


def recorded_inspection_media_directory() -> Path:
    uploads_root = Path(
        str(os.getenv("GMFN_UPLOADS_DIR", "uploads") or "uploads").strip()
    ).expanduser()
    return uploads_root / PRIVATE_RECORDED_INSPECTION_DIRECTORY


def recorded_inspection_media_path(storage_key: str) -> Path:
    safe_name = Path(str(storage_key or "")).name
    if not safe_name or safe_name != str(storage_key or ""):
        raise HTTPException(status_code=404, detail="Inspection recording not found")
    return recorded_inspection_media_directory() / safe_name


async def store_recorded_inspection_media(upload: UploadFile) -> StoredDemandMedia:
    """Store only a browser-capture video under the private inspection namespace."""
    mime_type = str(upload.content_type or "").split(";", 1)[0].strip().lower()
    suffix = ALLOWED_VIDEO_TYPES.get(mime_type)
    if not suffix:
        raise HTTPException(status_code=400, detail="Use a playable MP4, WebM, or MOV recording.")
    content = await upload.read(MAX_RECORDED_INSPECTION_VIDEO_BYTES + 1)
    if not content:
        raise HTTPException(status_code=400, detail="The inspection recording is empty.")
    if len(content) > MAX_RECORDED_INSPECTION_VIDEO_BYTES:
        raise HTTPException(status_code=400, detail="Inspection recordings must be smaller than 25 MB.")
    directory = recorded_inspection_media_directory()
    directory.mkdir(parents=True, exist_ok=True)
    storage_key = f"{uuid4().hex}{suffix}"
    path = directory / storage_key
    path.write_bytes(content)
    try:
        duration = _verified_video_duration(
            path,
            maximum_seconds=MAX_RECORDED_INSPECTION_VIDEO_SECONDS,
        )
    except Exception:
        path.unlink(missing_ok=True)
        raise
    return StoredDemandMedia(
        storage_key=storage_key,
        original_filename=Path(upload.filename).name if upload.filename else None,
        mime_type=mime_type,
        byte_size=len(content),
        duration_seconds=duration,
    )


def delete_recorded_inspection_media(storage_key: str) -> None:
    recorded_inspection_media_path(storage_key).unlink(missing_ok=True)


def notify_expiring_recorded_inspections(
    db: Session,
    *,
    now: datetime | None = None,
    warning_window_hours: int = 24,
    limit: int = 25,
) -> dict[str, int]:
    """Notify inspection participants once during the pre-expiry window.

    The inspection event is the idempotency record. Notifications and the event
    are committed together, then optional delivery channels are dispatched from
    the committed rows. No recording content is included in the notification.
    """

    from app.db.models import RecordedProductInspection, RecordedProductInspectionEvent
    from app.services.notification_service import (
        create_notification,
        dispatch_notification_channels,
    )

    current_time = now or datetime.now(timezone.utc)
    if current_time.tzinfo is None:
        current_time = current_time.replace(tzinfo=timezone.utc)
    else:
        current_time = current_time.astimezone(timezone.utc)
    bounded_window = max(1, min(int(warning_window_hours), 168))
    bounded_limit = max(1, min(int(limit), 100))
    warning_deadline = current_time + timedelta(hours=bounded_window)
    rows = (
        db.query(RecordedProductInspection)
        .filter(RecordedProductInspection.expires_at > current_time)
        .filter(RecordedProductInspection.expires_at <= warning_deadline)
        .filter(RecordedProductInspection.media_status == "available")
        .filter(RecordedProductInspection.status.in_(["submitted", "accepted", "rejected"]))
        .filter(RecordedProductInspection.media_status != "preservation_hold")
        .order_by(RecordedProductInspection.expires_at.asc(), RecordedProductInspection.id.asc())
        .limit(bounded_limit)
        .with_for_update(skip_locked=True)
        .all()
    )
    result = {"scanned": len(rows), "notified": 0, "skipped": 0}
    pending_notifications = []
    for row in rows:
        already_sent = (
            db.query(RecordedProductInspectionEvent.id)
            .filter(
                RecordedProductInspectionEvent.inspection_id == int(row.id),
                RecordedProductInspectionEvent.event_type == "expiry_notice_sent",
            )
            .first()
        )
        if already_sent:
            result["skipped"] += 1
            continue

        action_url = f"/app/demand-box?demand_id={int(row.marketplace_request_id)}"
        recipient_ids = {
            int(row.requesting_user_id),
            int(row.seller_user_id),
        }
        for recipient_id in recipient_ids:
            pending_notifications.append(
                create_notification(
                    db,
                    user_id=recipient_id,
                    kind="protected_sales_inspection",
                    title="Inspection recording expires soon",
                    message="This protected inspection recording expires within 24 hours. Review it before access ends.",
                    action_url=action_url,
                    action_label="Open inspection",
                    commit=False,
                    refresh=False,
                )
            )
        db.add(
            RecordedProductInspectionEvent(
                inspection_id=int(row.id),
                actor_user_id=None,
                event_type="expiry_notice_sent",
                detail="Inspection participants were notified before recording access expiry.",
            )
        )
        result["notified"] += 1

    if result["notified"]:
        db.commit()
        for notification in pending_notifications:
            dispatch_notification_channels(db, notification)
    return result


def compact_expired_recorded_inspection_media(
    db: Session,
    *,
    now: datetime | None = None,
    limit: int = 25,
) -> dict[str, int]:
    """Physically delete expired inspection media while retaining audit evidence.

    This extends the existing retention execution path; it does not delete the
    inspection row or its hash/event history. A missing file is treated as
    confirmed deletion, while an unlink failure remains explicitly retryable.
    """

    from app.db.models import RecordedProductInspection, RecordedProductInspectionEvent

    current_time = now or datetime.now(timezone.utc)
    if current_time.tzinfo is None:
        current_time = current_time.replace(tzinfo=timezone.utc)
    else:
        current_time = current_time.astimezone(timezone.utc)
    bounded_limit = max(1, min(int(limit), 100))
    rows = (
        db.query(RecordedProductInspection)
        .filter(RecordedProductInspection.expires_at.is_not(None))
        .filter(RecordedProductInspection.expires_at <= current_time)
        .filter(
            RecordedProductInspection.media_status.in_(
                ["available", "expired", "access_expired", "deletion_failed"]
            )
        )
        .filter(RecordedProductInspection.media_status != "preservation_hold")
        .order_by(RecordedProductInspection.expires_at.asc(), RecordedProductInspection.id.asc())
        .limit(bounded_limit)
        .with_for_update(skip_locked=True)
        .all()
    )
    result = {"scanned": len(rows), "deleted": 0, "failed": 0}
    for row in rows:
        if row.media_status == "available":
            row.media_status = "access_expired"
            db.add(
                RecordedProductInspectionEvent(
                    inspection_id=int(row.id),
                    actor_user_id=None,
                    event_type="access_expired",
                    detail="Inspection recording access expired before physical deletion.",
                )
            )
        try:
            if row.storage_key:
                path = recorded_inspection_media_path(row.storage_key)
                path.unlink(missing_ok=True)
                if path.exists():
                    raise OSError("inspection recording still exists after unlink")
            row.media_status = "deleted"
            db.add(
                RecordedProductInspectionEvent(
                    inspection_id=int(row.id),
                    actor_user_id=None,
                    event_type="deletion_confirmed",
                    detail="Inspection recording was confirmed absent from private storage.",
                )
            )
            result["deleted"] += 1
        except Exception:
            row.media_status = "deletion_failed"
            db.add(
                RecordedProductInspectionEvent(
                    inspection_id=int(row.id),
                    actor_user_id=None,
                    event_type="deletion_failed",
                    detail="Private inspection recording deletion failed and remains retryable.",
                )
            )
            result["failed"] += 1
    if rows:
        db.commit()
    return result
