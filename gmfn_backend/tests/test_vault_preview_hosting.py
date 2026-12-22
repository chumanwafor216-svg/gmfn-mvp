from __future__ import annotations

import hashlib
from datetime import datetime, timezone
from types import SimpleNamespace

import pytest

from app.db.database import SessionLocal
from app.db.pipeline_credit_models import PipelineCreditLedgerEntry, PipelineCreditStorageLease
from app.services import storage_retention_service, storage_service
from app.services.pipeline_credit_commerce_service import set_commercial_control, set_service_price
from app.services.pipeline_credit_service import ACCOUNT_PURPOSE_CUSTOMER, allocate_pipeline_credits
from app.services.storage_retention_service import (
    VAULT_PREVIEW_SERVICE_CODE,
    preview_pricing_for_service,
    validate_vault_preview_context,
)
from test_vault_domain import _seed_private_vault_product, _seed_vault_owner


class FakePreviewR2:
    def generate_presigned_url(self, ClientMethod, Params, ExpiresIn):
        return f"https://r2.test/{Params['Bucket']}/{Params['Key']}?method={ClientMethod}"

    def delete_object(self, Bucket, Key):
        return {}


def _configure_preview_price(*, balance: str = "10.00") -> None:
    with SessionLocal() as db:
        set_service_price(
            db,
            service_code=VAULT_PREVIEW_SERVICE_CODE,
            region_code="global",
            pricing_mode="storage_byte_retention",
            duration_days=1,
            unit_label="preview lease",
            terms={
                "storage_rate_per_gib_day": "0.02101044",
                "provider_operation_cost": "0.000205",
                "gsn_hosting_cost": "0.00",
                "margin_percent": "0.00",
                "minimum_credit_cost": "0.00",
            },
            actor_user_id=1,
        )
        set_commercial_control(
            db,
            lifecycle_status="enforced",
            decision_note="Vault preview cost-only tariff test",
            actor_user_id=1,
        )
    if balance != "0.00":
        with SessionLocal() as db:
            allocate_pipeline_credits(
                db,
                owner_type="user",
                owner_user_id=1,
                account_purpose=ACCOUNT_PURPOSE_CUSTOMER,
                pricing_region="global",
                currency="PC",
                amount=balance,
                workflow_key="test.vault_preview_funding",
                idempotency_key=f"vault-preview-funding-{balance}",
                created_by_user_id=1,
            )


def _preview_context(*, duration_seconds: float = 180.0, size_bytes: int = 1024 * 1024) -> dict:
    return {
        "filename": "preview.mp4",
        "content_type": "video/mp4",
        "media_type": "video",
        "size_bytes": size_bytes,
        "retention_days": 7,
        "product_id": 1,
        "block_id": 1,
        "duration_seconds": duration_seconds,
        "content_sha256": hashlib.sha256(b"synthetic-preview").hexdigest(),
        "auto_renew_enabled": False,
    }


def test_preview_validation_boundary_accepts_180_and_rejects_181():
    assert validate_vault_preview_context(_preview_context(duration_seconds=179.0))["duration_seconds"] == 179.0
    assert validate_vault_preview_context(_preview_context(duration_seconds=180.0))["duration_seconds"] == 180.0
    with pytest.raises(storage_retention_service.StorageRetentionError, match="180 seconds"):
        validate_vault_preview_context(_preview_context(duration_seconds=181.0))


def test_preview_tariff_is_cost_only_and_changes_with_bytes_and_retention():
    service = SimpleNamespace(
        pricing_mode="storage_byte_retention",
        terms_json='{"storage_rate_per_gib_day":"0.02101044","provider_operation_cost":"0.000205","gsn_hosting_cost":"0.00"}',
    )
    one_day = preview_pricing_for_service(service, {**_preview_context(size_bytes=1024**3), "retention_days": 1})
    one_week = preview_pricing_for_service(service, {**_preview_context(size_bytes=1024**3), "retention_days": 7})
    larger = preview_pricing_for_service(service, {**_preview_context(size_bytes=2 * 1024**3), "retention_days": 7})
    assert one_day["pricing_model"] == "cost_only"
    assert one_day["margin_percent"] == "0.00"
    assert one_day["total_credit_cost"] == "0.03"
    assert one_week["total_credit_cost"] == "0.15"
    assert larger["total_credit_cost"] == "0.30"


def test_preview_tariff_accounts_for_scheduled_cloudflare_rate_change(monkeypatch):
    service = SimpleNamespace(
        pricing_mode="storage_byte_retention",
        terms_json=(
            '{"storage_rate_per_gib_day":"0.02101044",'
            '"provider_operation_cost":"0.000205",'
            '"gsn_hosting_cost":"0.00",'
            '"storage_rate_schedule":['
            '{"effective_date":"2026-12-22","storage_rate_per_gib_day":"0.02101044"},'
            '{"effective_date":"2027-03-15","storage_rate_per_gib_day":"0.02591355"}]}'
        ),
    )
    monkeypatch.setattr(
        storage_retention_service,
        "_now",
        lambda: datetime(2026, 12, 22, tzinfo=timezone.utc),
    )

    quote = preview_pricing_for_service(
        service,
        {**_preview_context(size_bytes=10 * 1000 * 1000), "retention_days": 365},
    )

    assert quote["total_credit_cost"] == "0.09"


def test_preview_quote_spend_retries_once_and_uses_existing_upload_permit(
    client,
    override_current_user_user,
    monkeypatch,
):
    _seed_vault_owner(entitlement_quantity=1)
    _seed_private_vault_product()
    _configure_preview_price(balance="0.00")
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "0")
    monkeypatch.setenv("GSN_VAULT_PAYMENT_OPERATIONS_ENABLED", "1")
    monkeypatch.setenv("R2_ACCOUNT_ID", "test-account")
    monkeypatch.setenv("R2_ACCESS_KEY_ID", "test-key")
    monkeypatch.setenv("R2_SECRET_ACCESS_KEY", "test-secret")
    monkeypatch.setenv("R2_BUCKET_NAME", "test-bucket")
    monkeypatch.setattr(storage_service, "_r2_client", lambda: FakePreviewR2())
    monkeypatch.setattr(
        "app.api.routes.vault_preview.inspect_video",
        lambda path: SimpleNamespace(duration_seconds=180.0, as_dict=lambda: {"duration_seconds": 180.0}),
    )

    quote_response = client.post(
        "/marketplace/vault-preview/quotes",
        data={
            "product_id": "1",
            "block_id": "1",
            "retention_days": "7",
            "idempotency_key": "vault-preview-quote-1",
        },
        files={"file": ("preview.mp4", b"synthetic-preview", "video/mp4")},
    )
    assert quote_response.status_code == 201, quote_response.text
    quote = quote_response.json()["quote"]
    assert quote["service_code"] == VAULT_PREVIEW_SERVICE_CODE
    assert quote["storage_pricing"]["pricing_model"] == "cost_only"
    assert quote["has_sufficient_balance"] is False

    with SessionLocal() as db:
        allocate_pipeline_credits(
            db,
            owner_type="user",
            owner_user_id=1,
            account_purpose=ACCOUNT_PURPOSE_CUSTOMER,
            pricing_region="global",
            currency="PC",
            amount="2.00",
            workflow_key="test.vault_preview_topup",
            idempotency_key="vault-preview-topup-1",
            created_by_user_id=1,
        )

    spend_response = client.post(
        f"/marketplace/vault-preview/quotes/{quote['quote_key']}/spend",
        json={"idempotency_key": "vault-preview-spend-1", "confirmed": True},
    )
    assert spend_response.status_code == 201, spend_response.text
    lease_id = spend_response.json()["spend"]["result"]["lease_id"]
    assert spend_response.json()["spend"]["result"]["status"] == "upload_authorized"

    replay = client.post(
        f"/marketplace/vault-preview/quotes/{quote['quote_key']}/spend",
        json={"idempotency_key": "vault-preview-spend-1", "confirmed": True},
    )
    assert replay.status_code == 201, replay.text
    assert replay.json()["spend"]["result"]["lease_id"] == lease_id

    monkeypatch.setattr(
        storage_retention_service,
        "head_r2_object",
        lambda object_key: {"content_length": len(b"synthetic-preview"), "content_type": "video/mp4"},
    )
    monkeypatch.setattr(
        storage_service,
        "download_r2_object",
        lambda object_key, destination: destination.write_bytes(b"synthetic-preview"),
    )
    monkeypatch.setattr(
        storage_retention_service,
        "inspect_video",
        lambda path: SimpleNamespace(duration_seconds=180.0),
    )
    completion = client.post(f"/marketplace/vault-preview/leases/{lease_id}/complete")
    assert completion.status_code == 200, completion.text
    assert completion.json()["lease"]["status"] == "uploaded"
    playback = client.get("/marketplace/vault-preview/public/products/1/playback")
    assert playback.status_code == 200, playback.text
    assert playback.json()["playback_url"].startswith("https://r2.test/")

    with SessionLocal() as db:
        debits = (
            db.query(PipelineCreditLedgerEntry)
            .filter(PipelineCreditLedgerEntry.workflow_key == "service.vault.preview_hosting")
            .all()
        )
        assert len(debits) == 1
        provider_debits = (
            db.query(PipelineCreditLedgerEntry)
            .filter(PipelineCreditLedgerEntry.provider_key == "storage.cloudflare_r2")
            .all()
        )
        assert provider_debits == []
        assert db.query(PipelineCreditStorageLease).filter(PipelineCreditStorageLease.id == lease_id).count() == 1

    renewal_quote_response = client.post(
        f"/marketplace/vault-preview/leases/{lease_id}/renewal-quote",
        json={"idempotency_key": "vault-preview-renewal-quote-1"},
    )
    assert renewal_quote_response.status_code == 201, renewal_quote_response.text
    renewal_quote = renewal_quote_response.json()["quote"]
    assert renewal_quote["total_credit_cost"] == "0.01"
    renewal_response = client.post(
        f"/marketplace/vault-preview/leases/{lease_id}/renew",
        json={
            "quote_key": renewal_quote["quote_key"],
            "idempotency_key": "vault-preview-renewal-spend-1",
            "confirmed": True,
        },
    )
    assert renewal_response.status_code == 201, renewal_response.text
    assert renewal_response.json()["renewed_lease_id"] == lease_id
    with SessionLocal() as db:
        assert db.query(PipelineCreditStorageLease).count() == 1
        debits = (
            db.query(PipelineCreditLedgerEntry)
            .filter(PipelineCreditLedgerEntry.workflow_key == "service.vault.preview_hosting")
            .all()
        )
        assert len(debits) == 2


def test_preview_verification_failure_refunds_the_single_commitment(
    client,
    override_current_user_user,
    monkeypatch,
):
    _seed_vault_owner(entitlement_quantity=1)
    _seed_private_vault_product()
    _configure_preview_price(balance="2.00")
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "0")
    monkeypatch.setenv("GSN_VAULT_PAYMENT_OPERATIONS_ENABLED", "1")
    monkeypatch.setenv("R2_ACCOUNT_ID", "test-account")
    monkeypatch.setenv("R2_ACCESS_KEY_ID", "test-key")
    monkeypatch.setenv("R2_SECRET_ACCESS_KEY", "test-secret")
    monkeypatch.setenv("R2_BUCKET_NAME", "test-bucket")
    monkeypatch.setattr(storage_service, "_r2_client", lambda: FakePreviewR2())
    monkeypatch.setattr(
        "app.api.routes.vault_preview.inspect_video",
        lambda path: SimpleNamespace(duration_seconds=179.0, as_dict=lambda: {"duration_seconds": 179.0}),
    )
    quote_response = client.post(
        "/marketplace/vault-preview/quotes",
        data={
            "product_id": "1",
            "block_id": "1",
            "retention_days": "1",
            "idempotency_key": "vault-preview-refund-quote",
        },
        files={"file": ("preview.mp4", b"synthetic-preview", "video/mp4")},
    )
    quote = quote_response.json()["quote"]
    spend_response = client.post(
        f"/marketplace/vault-preview/quotes/{quote['quote_key']}/spend",
        json={"idempotency_key": "vault-preview-refund-spend", "confirmed": True},
    )
    lease_id = spend_response.json()["spend"]["result"]["lease_id"]
    monkeypatch.setattr(
        storage_retention_service,
        "head_r2_object",
        lambda object_key: {"content_length": 99, "content_type": "video/mp4"},
    )
    failed = client.post(f"/marketplace/vault-preview/leases/{lease_id}/complete")
    assert failed.status_code == 409, failed.text
    assert failed.json()["detail"]["code"] == "preview_size_mismatch"
    with SessionLocal() as db:
        lease = db.get(PipelineCreditStorageLease, lease_id)
        assert lease.status == "rejected"
        refund_entries = (
            db.query(PipelineCreditLedgerEntry)
            .filter(PipelineCreditLedgerEntry.workflow_key == "marketplace.vault_preview.refund")
            .all()
        )
        assert len(refund_entries) == 1
