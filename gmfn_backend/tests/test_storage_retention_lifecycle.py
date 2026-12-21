from __future__ import annotations

from datetime import timedelta
from app.db.database import SessionLocal
from app.db.pipeline_credit_models import PipelineCreditStorageLease
from app.services import storage_service
from app.services.pipeline_credit_commerce_service import (
    set_commercial_control,
    set_service_price,
)
from app.services.pipeline_credit_service import (
    ACCOUNT_PURPOSE_CUSTOMER,
    allocate_pipeline_credits,
)
from app.services.storage_retention_service import expire_storage_leases


class FakeR2Client:
    def __init__(self, *, content_length: int = 512):
        self.content_length = content_length
        self.deleted_keys: list[str] = []

    def generate_presigned_url(self, ClientMethod, Params, ExpiresIn):
        return f"https://r2.test/{Params['Bucket']}/{Params['Key']}?method={ClientMethod}&expires={ExpiresIn}"

    def head_object(self, Bucket, Key):
        return {
            "ContentLength": self.content_length,
            "ContentType": "image/png",
            "ETag": '"test-etag"',
        }

    def delete_object(self, Bucket, Key):
        self.deleted_keys.append(Key)
        return {}


def _configure_storage(monkeypatch):
    client = FakeR2Client()
    monkeypatch.setenv("R2_ACCOUNT_ID", "test-account")
    monkeypatch.setenv("R2_ACCESS_KEY_ID", "test-key")
    monkeypatch.setenv("R2_SECRET_ACCESS_KEY", "test-secret")
    monkeypatch.setenv("R2_BUCKET_NAME", "test-bucket")
    monkeypatch.setattr(storage_service, "_r2_client", lambda: client)
    return client


def _configure_price_and_balance(*, balance: str = "10.00"):
    with SessionLocal() as db:
        set_service_price(
            db,
            service_code="storage.retained_file",
            region_code="global",
            pricing_mode="storage_byte_retention",
            duration_days=1,
            unit_label="file lease",
            terms={
                "storage_rate_per_gib_day": "0.01000000",
                "provider_operation_cost": "0.20",
                "margin_percent": "10",
                "minimum_credit_cost": "0.50",
            },
            actor_user_id=1,
        )
        set_commercial_control(
            db,
            lifecycle_status="enforced",
            decision_note="storage lifecycle test",
            actor_user_id=1,
        )
    with SessionLocal() as db:
        allocate_pipeline_credits(
            db,
            owner_type="user",
            owner_user_id=1,
            account_purpose=ACCOUNT_PURPOSE_CUSTOMER,
            pricing_region="global",
            currency="PC",
            amount=balance,
            workflow_key="test.customer_storage_funding",
            idempotency_key=f"storage-funding-{balance}",
            created_by_user_id=1,
        )


def test_storage_quote_uses_bytes_retention_and_operator_margin(client, override_current_user_user):
    _configure_price_and_balance(balance="10.00")

    response = client.post(
        "/marketplace/media/storage/quotes",
        json={
            "filename": "evidence.png",
            "content_type": "image/png",
            "media_type": "image",
            "size_bytes": 1024 * 1024 * 1024,
            "retention_days": 30,
            "idempotency_key": "storage-quote-test-1",
        },
    )

    assert response.status_code == 201, response.text
    quote = response.json()["quote"]
    assert quote["service_code"] == "storage.retained_file"
    assert quote["total_credit_cost"] == "0.55"
    assert quote["storage_pricing"]["storage_cost"] == "0.30"
    assert quote["storage_pricing"]["provider_operation_cost"] == "0.20"
    assert quote["storage_pricing"]["margin_percent"] == "10.00"
    assert quote["has_sufficient_balance"] is True


def test_storage_spend_issues_permit_only_after_pc_debit_and_completion_records_expiry(
    client,
    override_current_user_user,
    monkeypatch,
):
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "1")
    fake_r2 = _configure_storage(monkeypatch)
    _configure_price_and_balance(balance="10.00")

    quote_response = client.post(
        "/marketplace/media/storage/quotes",
        json={
            "filename": "evidence.png",
            "content_type": "image/png",
            "media_type": "image",
            "size_bytes": 1024 * 1024,
            "retention_days": 7,
            "idempotency_key": "storage-quote-test-2",
        },
    )
    quote_key = quote_response.json()["quote"]["quote_key"]

    spend_response = client.post(
        f"/marketplace/media/storage/quotes/{quote_key}/spend",
        json={"idempotency_key": "storage-spend-test-1"},
    )

    assert spend_response.status_code == 201, spend_response.text
    spend = spend_response.json()["spend"]
    lease_id = spend["result"]["lease_id"]
    assert spend["result"]["status"] == "upload_authorized"
    assert spend["result"]["upload_url"].startswith("https://r2.test/")
    assert fake_r2.deleted_keys == []

    complete_response = client.post(f"/marketplace/media/storage/leases/{lease_id}/complete")
    assert complete_response.status_code == 200, complete_response.text
    lease = complete_response.json()["lease"]
    assert lease["status"] == "uploaded"
    assert lease["actual_size_bytes"] == 512
    assert lease["expires_at"]

    access_response = client.get(f"/marketplace/media/storage/leases/{lease_id}/access")
    assert access_response.status_code == 200, access_response.text
    assert access_response.json()["access"]["download_url"].startswith("https://r2.test/")

    with SessionLocal() as db:
        stored = db.get(PipelineCreditStorageLease, int(lease_id))
        stored.expires_at = stored.expires_at - timedelta(days=10)
        db.add(stored)
        db.commit()
        result = expire_storage_leases(db, limit=10)

    assert result == {"scanned": 1, "deleted": 1, "deletion_pending": 0}
    assert fake_r2.deleted_keys


def test_storage_spend_blocks_when_customer_pc_is_insufficient(
    client,
    override_current_user_user,
    monkeypatch,
):
    monkeypatch.setenv("GSN_PAYMENT_OPERATIONS_ENABLED", "1")
    _configure_storage(monkeypatch)
    _configure_price_and_balance(balance="0.10")

    quote_response = client.post(
        "/marketplace/media/storage/quotes",
        json={
            "filename": "evidence.png",
            "content_type": "image/png",
            "media_type": "image",
            "size_bytes": 1024 * 1024 * 1024,
            "retention_days": 30,
            "idempotency_key": "storage-quote-test-3",
        },
    )
    quote_key = quote_response.json()["quote"]["quote_key"]

    spend_response = client.post(
        f"/marketplace/media/storage/quotes/{quote_key}/spend",
        json={"idempotency_key": "storage-spend-test-2"},
    )

    assert spend_response.status_code == 409
    assert spend_response.json()["detail"]["code"] == "insufficient_credits"
