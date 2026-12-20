from __future__ import annotations

from sqlalchemy import text

from app.db.database import SessionLocal, engine
from app.services.digital_appreciation_service import allocate_practice_credits, gift_account_out
from app.services.pipeline_credit_service import ACCOUNT_PURPOSE_CUSTOMER, allocate_pipeline_credits, pipeline_credit_balance


def _seed_users() -> None:
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO users (id, email, hashed_password, display_name, role, gmfn_id)
                VALUES
                    (1, 'appreciation-sender@example.com', 'hashed', 'Sender', 'user', 'GSN-U-APPSENDER'),
                    (2, 'appreciation-creator@example.com', 'hashed', 'Creator', 'user', 'GSN-U-APPCREATOR')
                """
            )
        )


def _fund_sender(amount: str = "10.00") -> None:
    with SessionLocal() as db:
        allocate_pipeline_credits(
            db,
            owner_type="user",
            owner_user_id=1,
            account_purpose=ACCOUNT_PURPOSE_CUSTOMER,
            pricing_region="global",
            currency="PC",
            amount=amount,
            workflow_key="test.digital_appreciation.funding",
            idempotency_key="test-digital-appreciation-funding",
            created_by_user_id=1,
        )


def _fund_practice_sender(amount: str = "10.00") -> None:
    with SessionLocal() as db:
        allocate_practice_credits(
            db,
            owner_user_id=1,
            amount=amount,
            idempotency_key="test-digital-appreciation-practice-funding",
            reference_id="digital-appreciation-test",
        )


def test_practice_gifting_is_atomic_idempotent_and_non_cashable(
    client,
    override_current_user_user,
    monkeypatch,
):
    _seed_users()
    _fund_sender()
    monkeypatch.setenv("GSN_DIGITAL_APPRECIATION_PRACTICE_ENABLED", "1")
    _fund_practice_sender()

    catalogue = client.get("/digital-appreciation/catalogue")
    assert catalogue.status_code == 200, catalogue.text
    assert catalogue.json()["cash_redemption_enabled"] is False
    assert any(item["code"] == "rose" for item in catalogue.json()["emblems"])

    payload = {
        "vault_access_token": "vault-test-token",
        "emblem_code": "rose",
        "quantity": 2,
        "context_type": "vault",
        "idempotency_key": "gift-request-001",
    }
    monkeypatch.setattr(
        "app.api.routes.digital_appreciation._resolve_vault_recipient",
        lambda db, token: (2, "vault-product-1", "vault:block-1:vault-product-1", "Creator"),
    )
    first = client.post("/digital-appreciation/gifts", json=payload)
    assert first.status_code == 201, first.text
    assert first.json()["gift"]["total_credit_price"] == "1.00"
    assert first.json()["gift"]["cash_redemption_enabled"] is False

    replay = client.post("/digital-appreciation/gifts", json=payload)
    assert replay.status_code == 201, replay.text
    assert replay.json()["gift"]["transaction_reference"] == first.json()["gift"]["transaction_reference"]

    with SessionLocal() as db:
        balance = pipeline_credit_balance(
            db,
            account_id=db.execute(
                text(
                    "SELECT id FROM pipeline_credit_accounts WHERE owner_user_id = 1 AND account_purpose = 'customer_service'"
                )
            ).scalar_one(),
        )
        account = gift_account_out(db, owner_user_id=2, session_key="vault:block-1:vault-product-1")
    assert str(balance) == "10.00"
    assert account["total_gifts"] == 2
    assert account["gifts"] == [{"emblem_code": "rose", "quantity": 2}]
    assert account["cash_redemption_enabled"] is False
    assert account["history"][0]["context_id"] == "vault-product-1"

    with SessionLocal() as db:
        practice_balance = db.execute(
            text("SELECT balance FROM digital_practice_credit_accounts WHERE owner_user_id = 1")
        ).scalar_one()
    assert float(practice_balance) == 9.00

    reconciliation = client.post("/digital-appreciation/gift-account/reconcile?session_key=vault:block-1:vault-product-1")
    assert reconciliation.status_code == 200, reconciliation.text
    assert reconciliation.json()["reconciliation"]["updated"] == 0

    with SessionLocal() as db:
        from app.services.digital_appreciation_service import reconcile_practice_gifts

        result = reconcile_practice_gifts(db, owner_user_id=2, session_key="vault:block-1:vault-product-1")
        account = gift_account_out(db, owner_user_id=2, session_key="vault:block-1:vault-product-1")
    assert result["updated"] == 1
    assert account["reconciliation_status"] == "reconciled"
    assert account["reconciled_value"] == "1.00"


def test_practice_catalogue_contains_approved_twenty_gifts(client, monkeypatch):
    monkeypatch.setenv("GSN_DIGITAL_APPRECIATION_PRACTICE_ENABLED", "1")

    response = client.get("/digital-appreciation/catalogue")

    assert response.status_code == 200, response.text
    emblems = response.json()["emblems"]
    assert len(emblems) == 20
    assert {item["category"] for item in emblems} == {
        "Appreciation",
        "Recognition",
        "Support",
        "Honour",
        "Excellence",
        "Legacy",
    }
    assert {item["grade"] for item in emblems} == {1, 2, 3, 4, 5, 6}
    prices = {item["label"]: item["credit_price"] for item in emblems}
    assert prices["Rose"] == "0.50"
    assert prices["Palm Wine"] == "1.00"
    assert prices["Cattle"] == "2.00"
    assert prices["Diamond"] == "3.00"


def test_free_reaction_does_not_create_a_credit_debit(client, override_current_user_user, monkeypatch):
    _seed_users()
    _fund_sender()
    monkeypatch.delenv("GSN_DIGITAL_APPRECIATION_PRACTICE_ENABLED", raising=False)
    monkeypatch.setattr(
        "app.api.routes.digital_appreciation._resolve_vault_recipient",
        lambda db, token: (2, "vault-product-2", "vault:block-2:vault-product-2", "Creator"),
    )

    response = client.post(
        "/digital-appreciation/reactions",
        json={
            "vault_access_token": "vault-test-token",
            "reaction_code": "applause",
            "context_type": "vault",
            "idempotency_key": "reaction-request-001",
        },
    )
    assert response.status_code == 201, response.text
    assert response.json()["reaction"]["credit_cost"] == "0.00"

    with SessionLocal() as db:
        account_id = db.execute(
            text(
                "SELECT id FROM pipeline_credit_accounts WHERE owner_user_id = 1 AND account_purpose = 'customer_service'"
            )
        ).scalar_one()
        balance = pipeline_credit_balance(db, account_id=account_id)
    assert str(balance) == "10.00"


def test_gift_route_does_not_accept_client_recipient_or_non_vault_context(
    client,
    override_current_user_user,
    monkeypatch,
):
    _seed_users()
    monkeypatch.setenv("GSN_DIGITAL_APPRECIATION_PRACTICE_ENABLED", "1")
    response = client.post(
        "/digital-appreciation/gifts",
        json={
            "recipient_user_id": 2,
            "emblem_code": "rose",
            "quantity": 1,
            "context_type": "spotlight",
            "idempotency_key": "rejected-recipient-001",
        },
    )
    assert response.status_code == 422, response.text
