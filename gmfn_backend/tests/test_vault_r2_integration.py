from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace

from app.api.routes.marketplace import _require_verified_marketplace_video
from app.db.database import SessionLocal
from app.services.pipeline_credit_service import allocate_pipeline_credits
from app.services.storage_service import (
    VAULT_PRIVATE_COVER_PREFIX,
    VAULT_PRIVATE_VIDEO_PREFIX,
    build_storage_reference,
    create_presigned_download,
    is_vault_private_media_reference,
    is_vault_private_video_reference,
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
