from __future__ import annotations

import hashlib
import json
import os
import uuid
from pathlib import Path
from typing import Any, Dict, Optional
from urllib.parse import unquote, urlparse

import boto3
from botocore.client import Config
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.pipeline_credit_models import PipelineCreditLedgerEntry
from app.services.pipeline_credit_spend_gate import debit_provider_spend


class StorageServiceError(RuntimeError):
    pass


class StorageIdempotencyConflictError(StorageServiceError):
    pass


VAULT_PRIVATE_PREFIX = "vault/private/"
VAULT_PRIVATE_VIDEO_PREFIX = f"{VAULT_PRIVATE_PREFIX}videos/"
VAULT_PRIVATE_COVER_PREFIX = f"{VAULT_PRIVATE_PREFIX}covers/"


def _safe_text(value: object) -> str:
    return str(value or "").strip()


def _r2_account_id() -> str:
    return _safe_text(os.getenv("R2_ACCOUNT_ID"))


def _r2_access_key_id() -> str:
    return _safe_text(os.getenv("R2_ACCESS_KEY_ID"))


def _r2_secret_access_key() -> str:
    return _safe_text(os.getenv("R2_SECRET_ACCESS_KEY"))


def _r2_bucket_name() -> str:
    return _safe_text(os.getenv("R2_BUCKET_NAME"))


def r2_endpoint() -> str:
    account_id = _r2_account_id()
    return f"https://{account_id}.r2.cloudflarestorage.com" if account_id else ""


def r2_configured() -> bool:
    return bool(
        _r2_account_id()
        and _r2_access_key_id()
        and _r2_secret_access_key()
        and _r2_bucket_name()
    )


def _r2_client():
    if not r2_configured():
        raise StorageServiceError("Cloudflare R2 storage is not configured.")
    return boto3.client(
        "s3",
        endpoint_url=r2_endpoint(),
        aws_access_key_id=_r2_access_key_id(),
        aws_secret_access_key=_r2_secret_access_key(),
        region_name="auto",
        config=Config(signature_version="s3v4"),
    )


def generate_object_key(prefix: str, filename: str) -> str:
    clean_prefix = _safe_text(prefix).strip("/") or "uploads"
    raw_filename = _safe_text(filename) or "file.bin"
    ext = raw_filename.rsplit(".", 1)[-1].strip().lower() if "." in raw_filename else "bin"
    return f"{clean_prefix}/{uuid.uuid4().hex}.{ext}"


def _presign_idempotency_key(*, object_key: str, content_type: str) -> str:
    raw = f"{_safe_text(object_key)}|{_safe_text(content_type)}"
    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]
    return f"provider-spend:storage.cloudflare_r2:presigned-upload:{digest}"


def _debit_r2_presign_spend(
    db: Optional[Session],
    *,
    object_key: str,
    content_type: str,
    reference_type: str,
    reference_id: str,
    clan_id: Optional[int] = None,
    user_id: Optional[int] = None,
    pipeline_credit_account_id: Optional[int] = None,
    pipeline_credit_owner_type: Optional[str] = None,
    pipeline_credit_owner_user_id: Optional[int] = None,
    pipeline_credit_sponsor_ref: Optional[str] = None,
    idempotency_key: Optional[str] = None,
    meta: Optional[dict[str, Any]] = None,
) -> dict[str, Any]:
    if db is None:
        raise StorageServiceError(
            "R2 presigned upload creation requires a database session so pipeline credits can be debited before storage write access is issued."
        )

    clean_key = _safe_text(object_key).lstrip("/")
    clean_content_type = _safe_text(content_type) or "application/octet-stream"
    clean_idempotency_key = _safe_text(idempotency_key) or _presign_idempotency_key(
        object_key=clean_key,
        content_type=clean_content_type,
    )
    upload_meta = {
        "object_key": clean_key,
        "content_type": clean_content_type,
        **(meta or {}),
    }

    def assert_existing_identity() -> None:
        expected_identity = upload_meta.get("r2_upload_identity")
        if not isinstance(expected_identity, dict):
            return
        existing = (
            db.query(PipelineCreditLedgerEntry)
            .filter(PipelineCreditLedgerEntry.idempotency_key == clean_idempotency_key)
            .first()
        )
        if existing is None:
            return
        try:
            existing_meta = json.loads(existing.meta_json or "{}")
        except (TypeError, ValueError):
            existing_meta = {}
        if existing_meta.get("r2_upload_identity") != expected_identity:
            raise StorageIdempotencyConflictError(
                "This Vault upload operation was already used for different content or a different lesson."
            )

    assert_existing_identity()
    try:
        gate_result = debit_provider_spend(
            db,
            provider_key="storage.cloudflare_r2",
            workflow_key="storage.cloudflare_r2.presigned_upload",
            idempotency_key=clean_idempotency_key,
            reference_type=reference_type,
            reference_id=reference_id or clean_key,
            note="Cloudflare R2 presigned upload provider access",
            clan_id=clan_id,
            user_id=user_id,
            account_id=pipeline_credit_account_id,
            owner_type=pipeline_credit_owner_type,
            owner_user_id=pipeline_credit_owner_user_id,
            sponsor_ref=pipeline_credit_sponsor_ref,
            meta=upload_meta,
        )
    except IntegrityError:
        db.rollback()
        gate_result = debit_provider_spend(
            db,
            provider_key="storage.cloudflare_r2",
            workflow_key="storage.cloudflare_r2.presigned_upload",
            idempotency_key=clean_idempotency_key,
            reference_type=reference_type,
            reference_id=reference_id or clean_key,
            note="Cloudflare R2 presigned upload provider access",
            clan_id=clan_id,
            user_id=user_id,
            account_id=pipeline_credit_account_id,
            owner_type=pipeline_credit_owner_type,
            owner_user_id=pipeline_credit_owner_user_id,
            sponsor_ref=pipeline_credit_sponsor_ref,
            meta=upload_meta,
        )
    assert_existing_identity()
    if not gate_result.ok:
        raise StorageServiceError(
            f"R2 presigned upload blocked by the Pipeline Credit gate. {gate_result.explanation}"
        )
    return {
        "ok": True,
        "status": gate_result.status,
        "provider_key": gate_result.provider_key,
        "workflow_key": gate_result.workflow_key,
        "ledger_entry": gate_result.ledger_entry,
    }


def create_presigned_upload(
    *,
    object_key: str,
    content_type: str,
    expires: int = 600,
    db: Optional[Session] = None,
    reference_type: str = "r2_presigned_upload",
    reference_id: Optional[str] = None,
    clan_id: Optional[int] = None,
    user_id: Optional[int] = None,
    pipeline_credit_account_id: Optional[int] = None,
    pipeline_credit_owner_type: Optional[str] = None,
    pipeline_credit_owner_user_id: Optional[int] = None,
    pipeline_credit_sponsor_ref: Optional[str] = None,
    meta: Optional[dict[str, Any]] = None,
) -> Dict[str, Any]:
    clean_key = _safe_text(object_key)
    clean_content_type = _safe_text(content_type) or "application/octet-stream"
    if not clean_key:
        raise StorageServiceError("object_key is required for R2 presigned upload creation.")

    pipeline_credit_gate = _debit_r2_presign_spend(
        db,
        object_key=clean_key,
        content_type=clean_content_type,
        reference_type=_safe_text(reference_type) or "r2_presigned_upload",
        reference_id=_safe_text(reference_id) or clean_key,
        clan_id=clan_id,
        user_id=user_id,
        pipeline_credit_account_id=pipeline_credit_account_id,
        pipeline_credit_owner_type=pipeline_credit_owner_type,
        pipeline_credit_owner_user_id=pipeline_credit_owner_user_id,
        pipeline_credit_sponsor_ref=pipeline_credit_sponsor_ref,
        meta=meta,
    )

    return _create_presigned_upload_url(
        object_key=clean_key,
        content_type=clean_content_type,
        expires=expires,
        pipeline_credit_gate=pipeline_credit_gate,
    )


def _create_presigned_upload_url(
    *,
    object_key: str,
    content_type: str,
    expires: int,
    pipeline_credit_gate: Optional[dict[str, Any]],
) -> Dict[str, Any]:
    url = _r2_client().generate_presigned_url(
        ClientMethod="put_object",
        Params={
            "Bucket": _r2_bucket_name(),
            "Key": object_key,
            "ContentType": content_type,
        },
        ExpiresIn=max(60, min(int(expires or 600), 3600)),
    )

    return {
        "upload_url": url,
        "object_key": object_key,
        "public_url": build_public_url(object_key),
        "pipeline_credit_gate": pipeline_credit_gate,
    }


def create_paid_presigned_upload(
    *,
    object_key: str,
    content_type: str,
    expires: int = 900,
) -> Dict[str, Any]:
    """Issue an upload URL only after a customer-service spend was committed."""

    clean_key = _safe_text(object_key)
    clean_content_type = _safe_text(content_type) or "application/octet-stream"
    if not clean_key:
        raise StorageServiceError("object_key is required for R2 presigned upload creation.")
    return _create_presigned_upload_url(
        object_key=clean_key,
        content_type=clean_content_type,
        expires=expires,
        pipeline_credit_gate={
            "ok": True,
            "status": "customer_service_spend_committed",
            "workflow_key": "storage.retained_file",
        },
    )


def head_r2_object(*, object_key: str) -> Dict[str, Any]:
    """Read server-side object metadata for upload completion verification."""

    clean_key = _safe_text(object_key).lstrip("/")
    if not clean_key:
        raise StorageServiceError("object_key is required for R2 object verification.")
    try:
        response = _r2_client().head_object(Bucket=_r2_bucket_name(), Key=clean_key)
    except Exception as exc:
        raise StorageServiceError("The uploaded R2 object could not be verified.") from exc
    return {
        "content_length": int(response.get("ContentLength") or 0),
        "content_type": _safe_text(response.get("ContentType")),
        "etag": _safe_text(response.get("ETag")),
    }


def download_r2_object(*, object_key: str, destination: Path) -> None:
    """Download one private object for server-side completion verification."""

    clean_key = _safe_text(object_key).lstrip("/")
    if not clean_key:
        raise StorageServiceError("object_key is required for R2 object verification.")
    try:
        _r2_client().download_file(_r2_bucket_name(), clean_key, str(destination))
    except Exception as exc:
        raise StorageServiceError("The uploaded R2 object could not be read for verification.") from exc


def build_public_url(object_key: str) -> str:
    endpoint = r2_endpoint()
    bucket = _r2_bucket_name()
    key = _safe_text(object_key).lstrip("/")
    if not endpoint or not bucket or not key:
        return ""
    return f"{endpoint}/{bucket}/{key}"


def build_storage_reference(object_key: str) -> str:
    """Return an opaque application storage reference, never a public object URL."""

    key = _safe_text(object_key).lstrip("/")
    bucket = _r2_bucket_name()
    return f"r2://{bucket}/{key}" if bucket and key else ""


def r2_object_key_from_public_url(public_url: object) -> Optional[str]:
    """Return a key for a configured R2 URL or opaque r2:// reference."""

    value = _safe_text(public_url)
    if value.lower().startswith("r2://"):
        try:
            parsed_reference = urlparse(value)
        except ValueError:
            return None
        configured_bucket = _r2_bucket_name().lower()
        if not parsed_reference.netloc or (
            configured_bucket and parsed_reference.netloc.lower() != configured_bucket
        ):
            return None
        key = unquote(parsed_reference.path).lstrip("/")
        return key or None

    endpoint = r2_endpoint().rstrip("/")
    bucket = _r2_bucket_name().strip("/")
    if not value or not endpoint or not bucket:
        return None

    try:
        parsed_value = urlparse(value)
        parsed_endpoint = urlparse(endpoint)
    except ValueError:
        return None

    if (
        parsed_value.scheme.lower() != parsed_endpoint.scheme.lower()
        or parsed_value.netloc.lower() != parsed_endpoint.netloc.lower()
    ):
        return None

    prefix = f"/{bucket}/"
    if not parsed_value.path.startswith(prefix):
        return None

    key = unquote(parsed_value.path[len(prefix) :]).lstrip("/")
    return key or None


def is_vault_private_video_reference(value: object) -> bool:
    key = r2_object_key_from_public_url(value)
    return bool(key and key.startswith(VAULT_PRIVATE_VIDEO_PREFIX))


def is_vault_private_media_reference(value: object) -> bool:
    key = r2_object_key_from_public_url(value)
    return bool(key and key.startswith(VAULT_PRIVATE_PREFIX))


def upload_file_to_r2(
    *,
    source_path: Path,
    object_key: str,
    content_type: str,
    db: Session,
    reference_type: str,
    reference_id: str,
    clan_id: Optional[int] = None,
    user_id: Optional[int] = None,
    idempotency_key: Optional[str] = None,
    meta: Optional[dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Upload one validated file through the existing provider-spend gate."""

    path = Path(source_path)
    if not path.is_file():
        raise StorageServiceError("The validated media file is not available for protected storage.")
    clean_key = _safe_text(object_key).lstrip("/")
    clean_content_type = _safe_text(content_type) or "application/octet-stream"
    if not clean_key:
        raise StorageServiceError("object_key is required for protected R2 storage.")

    pipeline_credit_gate = _debit_r2_presign_spend(
        db,
        object_key=clean_key,
        content_type=clean_content_type,
        reference_type=_safe_text(reference_type) or "r2_protected_upload",
        reference_id=_safe_text(reference_id) or clean_key,
        clan_id=clan_id,
        user_id=user_id,
        idempotency_key=idempotency_key,
        meta={"storage_operation": "server_side_upload", **(meta or {})},
    )

    try:
        _r2_client().upload_file(
            str(path),
            _r2_bucket_name(),
            clean_key,
            ExtraArgs={"ContentType": clean_content_type},
        )
    except Exception as exc:
        try:
            delete_r2_object(object_key=clean_key)
        except Exception:
            pass
        raise StorageServiceError("Protected R2 upload failed; no Vault media was published.") from exc

    return {
        "storage_ref": build_storage_reference(clean_key),
        "object_key": clean_key,
        "size_bytes": int(path.stat().st_size),
        "pipeline_credit_gate": pipeline_credit_gate,
    }


def upload_file_to_r2_after_committed_spend(
    *,
    source_path: Path,
    object_key: str,
    content_type: str,
) -> Dict[str, Any]:
    """Upload a validated companion object after its service spend is committed.

    The caller must authenticate and verify the committed service lease first.
    This reuses the same paid-upload boundary as customer-funded storage and
    deliberately does not create a second provider-spend debit.
    """

    path = Path(source_path)
    if not path.is_file():
        raise StorageServiceError("The validated media file is not available for protected storage.")
    clean_key = _safe_text(object_key).lstrip("/")
    clean_content_type = _safe_text(content_type) or "application/octet-stream"
    if not clean_key:
        raise StorageServiceError("object_key is required for protected R2 storage.")

    try:
        _r2_client().upload_file(
            str(path),
            _r2_bucket_name(),
            clean_key,
            ExtraArgs={"ContentType": clean_content_type},
        )
    except Exception as exc:
        try:
            delete_r2_object(object_key=clean_key)
        except Exception:
            pass
        raise StorageServiceError("Protected R2 upload failed; no Vault media was published.") from exc

    return {
        "storage_ref": build_storage_reference(clean_key),
        "object_key": clean_key,
        "size_bytes": int(path.stat().st_size),
        "pipeline_credit_gate": {
            "ok": True,
            "status": "customer_service_spend_committed",
            "workflow_key": "storage.retained_file",
        },
    }


def create_presigned_download(value: object, *, expires: int = 600) -> str:
    """Create a short-lived GET URL only after access has been authorised."""

    object_key = r2_object_key_from_public_url(value)
    if not object_key:
        raise StorageServiceError("The protected media reference is invalid.")
    try:
        return _r2_client().generate_presigned_url(
            ClientMethod="get_object",
            Params={"Bucket": _r2_bucket_name(), "Key": object_key},
            ExpiresIn=max(1, min(int(expires or 600), 900)),
        )
    except Exception as exc:
        raise StorageServiceError("Protected media playback could not be authorised.") from exc


def delete_r2_object(*, object_key: str) -> None:
    """Delete one object from the configured R2 bucket."""

    clean_key = _safe_text(object_key).lstrip("/")
    if not clean_key:
        raise StorageServiceError("object_key is required for R2 deletion.")
    try:
        _r2_client().delete_object(Bucket=_r2_bucket_name(), Key=clean_key)
    except Exception as exc:
        raise StorageServiceError("The R2 object could not be deleted.") from exc
