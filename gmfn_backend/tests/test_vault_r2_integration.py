from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.api.routes.marketplace import _require_verified_marketplace_video
from app.api.routes.marketplace_media import (
    _vault_lesson_scope_value,
    _vault_video_filename,
    _vault_video_idempotency_key,
)
from app.db.database import SessionLocal
from app.db.pipeline_credit_models import PipelineCreditLedgerEntry
from app.services.pipeline_credit_service import allocate_pipeline_credits
from app.services.storage_service import (
    VAULT_PRIVATE_COVER_PREFIX,
    VAULT_PRIVATE_VIDEO_PREFIX,
    build_storage_reference,
    create_presigned_download,
    is_vault_private_media_reference,
    is_vault_private_video_reference,
    StorageIdempotencyConflictError,
    upload_file_to_r2,
)
from app.services.vault_access_service import _product_payload
from app.services.vault_access_service import _link_status


class FakeVaultR2Client:
    def __init__(self) -> None:
        self.uploads: list[dict] = []
        self.presigns: list[dict] = []

    def upload_file(self, filename, bucket, key, ExtraArgs):
        self.uploads.append(
            {
                "filename": filename,
                "bucket": bucket,
                "key": key,
                "extra_args": ExtraArgs,
            }
        )

    def generate_presigned_url(self, *, ClientMethod, Params, ExpiresIn):
        self.presigns.append(
            {
                "method": ClientMethod,
                "params": Params,
                "expires": ExpiresIn,
            }
        )
        return f"https://signed.example/{Params['Key']}?expires={ExpiresIn}"


def _configure_r2(monkeypatch, fake_client: FakeVaultR2Client) -> None:
    monkeypatch.setenv("R2_ACCOUNT_ID", "acct-vault")
    monkeypatch.setenv("R2_ACCESS_KEY_ID", "vault-access")
    monkeypatch.setenv("R2_SECRET_ACCESS_KEY", "vault-secret")
    monkeypatch.setenv("R2_BUCKET_NAME", "gsn-vault")
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "1")
    monkeypatch.setattr(
        "app.services.storage_service.boto3.client",
        lambda *args, **kwargs: fake_client,
    )


def test_vault_private_reference_is_not_a_public_object_url(monkeypatch):
    fake_client = FakeVaultR2Client()
    _configure_r2(monkeypatch, fake_client)
    reference = build_storage_reference(f"{VAULT_PRIVATE_VIDEO_PREFIX}video.mp4")

    assert reference == "r2://gsn-vault/vault/private/videos/video.mp4"
    assert is_vault_private_video_reference(reference) is True
    assert "r2.cloudflarestorage.com" not in reference
    assert _require_verified_marketplace_video(
        reference,
        allow_private_vault_video=True,
    ) == reference


def test_private_vault_reference_is_rejected_by_ordinary_media_validation(monkeypatch):
    fake_client = FakeVaultR2Client()
    _configure_r2(monkeypatch, fake_client)
    reference = build_storage_reference(f"{VAULT_PRIVATE_VIDEO_PREFIX}video.mp4")

    try:
        _require_verified_marketplace_video(reference)
    except Exception as exc:
        assert getattr(exc, "status_code", None) == 400
        assert "verified_video_required" in str(getattr(exc, "detail", ""))
    else:
        raise AssertionError("Private Vault storage must not pass ordinary media validation")


def test_validated_vault_file_uses_pipeline_gate_and_private_r2(
    monkeypatch,
    tmp_path: Path,
):
    fake_client = FakeVaultR2Client()
    _configure_r2(monkeypatch, fake_client)
    source = tmp_path / "validated.mp4"
    source.write_bytes(b"validated-vault-video")

    with SessionLocal() as db:
        entry = allocate_pipeline_credits(
            db,
            owner_type="platform",
            amount="2.00",
            idempotency_key="vault-r2-integration-account",
            note="Vault R2 integration test account",
        )
        account_id = int(entry.account_id)
        monkeypatch.setenv(
            "GSN_PIPELINE_CREDIT_ACCOUNT_ID_STORAGE_CLOUDFLARE_R2_PRESIGNED_UPLOAD",
            str(account_id),
        )
        monkeypatch.setenv(
            "GSN_PIPELINE_CREDIT_COST_STORAGE_CLOUDFLARE_R2_PRESIGNED_UPLOAD",
            "0.20",
        )
        result = upload_file_to_r2(
            source_path=source,
            object_key=f"{VAULT_PRIVATE_VIDEO_PREFIX}validated.mp4",
            content_type="video/mp4",
            db=db,
            reference_type="vault_video_upload",
            reference_id="vault-r2-integration-video",
            clan_id=1,
            user_id=1,
        )

    assert result["storage_ref"].startswith("r2://gsn-vault/")
    assert result["size_bytes"] == source.stat().st_size
    assert fake_client.uploads[0]["key"].startswith(VAULT_PRIVATE_VIDEO_PREFIX)
    assert fake_client.uploads[0]["extra_args"] == {"ContentType": "video/mp4"}


def test_authorised_vault_payload_signs_private_video_and_never_returns_storage_ref(
    monkeypatch,
):
    fake_client = FakeVaultR2Client()
    _configure_r2(monkeypatch, fake_client)
    reference = build_storage_reference(f"{VAULT_PRIVATE_VIDEO_PREFIX}private.mp4")
    product = SimpleNamespace(
        id=7,
        shop_id=3,
        clan_id=1,
        seller_user_id=9,
        name="Lesson",
        description="Private lesson",
        price="10",
        currency="NGN",
        image_url="/uploads/marketplace/images/cover.jpg",
        video_url=reference,
        visibility_mode="vault_private",
        is_active=True,
        created_at=datetime.now(timezone.utc),
    )

    payload = _product_payload(product, playback_expires_seconds=120)

    assert payload["video_url"].startswith("https://signed.example/")
    assert reference not in payload["video_url"]
    assert fake_client.presigns[0]["method"] == "get_object"
    assert fake_client.presigns[0]["expires"] == 120


def test_authorised_vault_payload_signs_private_cover_and_never_returns_storage_ref(
    monkeypatch,
):
    fake_client = FakeVaultR2Client()
    _configure_r2(monkeypatch, fake_client)
    reference = build_storage_reference(f"{VAULT_PRIVATE_COVER_PREFIX}cover.jpg")
    product = SimpleNamespace(
        id=8,
        shop_id=3,
        clan_id=1,
        seller_user_id=9,
        name="Lesson with cover",
        description="Private lesson cover",
        price="10",
        currency="NGN",
        image_url=reference,
        video_url=None,
        visibility_mode="vault_private",
        is_active=True,
        created_at=datetime.now(timezone.utc),
    )

    payload = _product_payload(product, playback_expires_seconds=120)

    assert is_vault_private_media_reference(reference) is True
    assert payload["image_url"].startswith("https://signed.example/")
    assert reference not in payload["image_url"]
    assert fake_client.presigns[0]["method"] == "get_object"
    assert fake_client.presigns[0]["expires"] == 120


def test_download_presign_is_bounded(monkeypatch):
    fake_client = FakeVaultR2Client()
    _configure_r2(monkeypatch, fake_client)
    reference = build_storage_reference(f"{VAULT_PRIVATE_VIDEO_PREFIX}bounded.mp4")

    signed = create_presigned_download(reference, expires=99999)

    assert signed.startswith("https://signed.example/")
    assert fake_client.presigns[0]["expires"] == 900


def test_vault_video_identity_binds_user_lesson_operation_and_content():
    identity = {
        "user_id": 41,
        "lesson_scope": "draft:01234567-89ab-cdef-0123-456789abcdef",
        "upload_operation_id": "01234567-89ab-cdef-0123-456789abcdef",
        "content_sha256": "a" * 64,
    }
    first = _vault_video_filename(
        user_id=identity["user_id"],
        lesson_scope=identity["lesson_scope"],
        upload_operation_id=identity["upload_operation_id"],
        content_sha256=identity["content_sha256"],
    )
    second = _vault_video_filename(
        user_id=identity["user_id"],
        lesson_scope=identity["lesson_scope"],
        upload_operation_id=identity["upload_operation_id"],
        content_sha256=identity["content_sha256"],
    )
    different_lesson = _vault_video_filename(
        user_id=identity["user_id"],
        lesson_scope="draft:fedcba98-7654-3210-fedc-ba9876543210",
        upload_operation_id=identity["upload_operation_id"],
        content_sha256=identity["content_sha256"],
    )
    different_content = _vault_video_filename(
        user_id=identity["user_id"],
        lesson_scope=identity["lesson_scope"],
        upload_operation_id=identity["upload_operation_id"],
        content_sha256="b" * 64,
    )
    different_user = _vault_video_filename(
        user_id=42,
        lesson_scope=identity["lesson_scope"],
        upload_operation_id=identity["upload_operation_id"],
        content_sha256=identity["content_sha256"],
    )

    assert first == second
    assert first.startswith("qv2_u41_")
    assert first != different_user
    assert first != different_lesson
    assert first != different_content
    assert _vault_video_idempotency_key(
        user_id=41,
        lesson_scope=identity["lesson_scope"],
        upload_operation_id=identity["upload_operation_id"],
    ) == _vault_video_idempotency_key(
        user_id=41,
        lesson_scope=identity["lesson_scope"],
        upload_operation_id=identity["upload_operation_id"],
    )


def test_vault_video_scope_rejects_unbound_legacy_identity():
    with pytest.raises(HTTPException):
        _vault_lesson_scope_value("lesson.mp4:10:20")


def test_vault_r2_rejects_same_operation_with_conflicting_content(monkeypatch, tmp_path: Path):
    fake_client = FakeVaultR2Client()
    _configure_r2(monkeypatch, fake_client)
    first_source = tmp_path / "first.mp4"
    second_source = tmp_path / "second.mp4"
    first_source.write_bytes(b"normalized-content-one")
    second_source.write_bytes(b"normalized-content-two")
    identity_one = {
        "user_id": 41,
        "lesson_scope": "product:7:slot:1",
        "upload_operation_id": "01234567-89ab-cdef-0123-456789abcdef",
        "content_sha256": "a" * 64,
        "object_key": f"{VAULT_PRIVATE_VIDEO_PREFIX}first.mp4",
    }
    identity_two = {**identity_one, "content_sha256": "b" * 64, "object_key": f"{VAULT_PRIVATE_VIDEO_PREFIX}second.mp4"}

    with SessionLocal() as db:
        entry = allocate_pipeline_credits(
            db,
            owner_type="platform",
            amount="2.00",
            idempotency_key="vault-r2-conflict-account",
        )
        monkeypatch.setenv(
            "GSN_PIPELINE_CREDIT_ACCOUNT_ID_STORAGE_CLOUDFLARE_R2_PRESIGNED_UPLOAD",
            str(entry.account_id),
        )
        monkeypatch.setenv("GSN_PIPELINE_CREDIT_COST_STORAGE_CLOUDFLARE_R2_PRESIGNED_UPLOAD", "0.20")
        operation_key = "vault-video-v2-conflicting-operation"
        upload_file_to_r2(
            source_path=first_source,
            object_key=identity_one["object_key"],
            content_type="video/mp4",
            db=db,
            reference_type="vault_video_upload",
            reference_id="vault-video-conflict",
            user_id=41,
            idempotency_key=operation_key,
            meta={"r2_upload_identity": identity_one},
        )

        with pytest.raises(StorageIdempotencyConflictError):
            upload_file_to_r2(
                source_path=second_source,
                object_key=identity_two["object_key"],
                content_type="video/mp4",
                db=db,
                reference_type="vault_video_upload",
                reference_id="vault-video-conflict",
                user_id=41,
                idempotency_key=operation_key,
                meta={"r2_upload_identity": identity_two},
            )

        assert len(fake_client.uploads) == 1
        assert db.query(PipelineCreditLedgerEntry).count() == 2


def test_vault_r2_retry_reuses_one_object_and_one_credit_debit(monkeypatch, tmp_path: Path):
    fake_client = FakeVaultR2Client()
    _configure_r2(monkeypatch, fake_client)
    source = tmp_path / "retry.mp4"
    source.write_bytes(b"same-normalized-content")
    identity = {
        "user_id": 41,
        "lesson_scope": "draft:01234567-89ab-cdef-0123-456789abcdef",
        "upload_operation_id": "01234567-89ab-cdef-0123-456789abcdef",
        "content_sha256": "a" * 64,
        "object_key": f"{VAULT_PRIVATE_VIDEO_PREFIX}retry.mp4",
    }

    with SessionLocal() as db:
        entry = allocate_pipeline_credits(
            db,
            owner_type="platform",
            amount="2.00",
            idempotency_key="vault-r2-retry-account",
        )
        monkeypatch.setenv(
            "GSN_PIPELINE_CREDIT_ACCOUNT_ID_STORAGE_CLOUDFLARE_R2_PRESIGNED_UPLOAD",
            str(entry.account_id),
        )
        monkeypatch.setenv("GSN_PIPELINE_CREDIT_COST_STORAGE_CLOUDFLARE_R2_PRESIGNED_UPLOAD", "0.20")
        operation_key = "vault-video-v2-retry-operation"
        for _ in range(2):
            upload_file_to_r2(
                source_path=source,
                object_key=identity["object_key"],
                content_type="video/mp4",
                db=db,
                reference_type="vault_video_upload",
                reference_id="vault-video-retry",
                user_id=41,
                idempotency_key=operation_key,
                meta={"r2_upload_identity": identity},
            )

        assert {item["key"] for item in fake_client.uploads} == {identity["object_key"]}
        assert db.query(PipelineCreditLedgerEntry).count() == 2


def test_expired_and_revoked_links_cannot_authorise_playback():
    shop = SimpleNamespace(is_active=True, clan_id=None)
    now = datetime.now(timezone.utc)
    expired_link = SimpleNamespace(
        status="active",
        revoked_at=None,
        expires_at=now - timedelta(minutes=1),
        max_views=None,
        views_used=0,
        shop_id=1,
    )
    revoked_link = SimpleNamespace(
        status="revoked",
        revoked_at=now,
        expires_at=now + timedelta(hours=1),
        max_views=None,
        views_used=0,
        shop_id=1,
    )

    assert _link_status(None, link=expired_link, shop=shop) == "expired"
    assert _link_status(None, link=revoked_link, shop=shop) == "revoked"
