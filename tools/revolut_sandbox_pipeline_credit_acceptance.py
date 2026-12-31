"""Run the Revolut Business Sandbox -> GSN Pipeline Credit acceptance locally.

This runner deliberately requires an explicit isolated database URL and a local
feature flag. It prompts for the Sandbox API key without echoing it and never
writes the key to the repository, logs, or GSN configuration.
"""

from __future__ import annotations

import argparse
import getpass
import json
import os
from pathlib import Path
import subprocess
import sys
from decimal import Decimal


SANDBOX_API_KEY_PREFIX = "sk_rev_test_"


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="GSN Revolut Business Sandbox acceptance")
    parser.add_argument("--database-url", required=True, help="isolated SQLite/PostgreSQL URL only")
    parser.add_argument("--user-id", type=int, default=1)
    parser.add_argument("--clan-id", type=int, default=1)
    parser.add_argument("--pack-version-id", type=int)
    parser.add_argument("--service-code", default="merchant_verification.period")
    parser.add_argument(
        "--prepare",
        action="store_true",
        help="create and migrate a fresh disposable database and seed the acceptance fixtures",
    )
    parser.add_argument(
        "--clipboard-key",
        action="store_true",
        help="read the Sandbox key from the Windows clipboard and clear it immediately",
    )
    parser.add_argument(
        "--recover-existing-reference",
        help="recover one already-created provider receipt by its exact GSN reference; never creates a top-up",
    )
    parser.add_argument(
        "--register-webhook",
        action="store_true",
        help="register or reuse the Sandbox TransactionCreated/TransactionStateChanged webhook",
    )
    parser.add_argument(
        "--webhook-url",
        help="public HTTPS URL for --register-webhook; never use a localhost URL",
    )
    parser.add_argument("--execute", action="store_true", help="perform the sandbox top-up and apply it locally")
    return parser


def _require_isolated_url(url: str) -> None:
    value = str(url or "").strip().lower()
    if not value.startswith(("sqlite", "postgresql://", "postgres://")):
        raise SystemExit("Refusing to run: database URL is not SQLite/PostgreSQL")
    if any(marker in value for marker in ("render.com", "amazonaws.com", "neon.tech", "production")):
        raise SystemExit("Refusing to run: database URL looks like a production database")
    if "postgresql://" in value or "postgres://" in value:
        host = value.split("@", 1)[-1].split("/", 1)[0].split(":", 1)[0]
        if host not in {"localhost", "127.0.0.1", "::1"}:
            raise SystemExit("Refusing to run: PostgreSQL must be local for this acceptance runner")


def _sqlite_file(database_url: str) -> Path | None:
    if not database_url.startswith("sqlite:///") or database_url.endswith(":memory:"):
        return None
    return Path(database_url[len("sqlite:///") :])


def _upgrade_database(database_url: str, backend_root: str) -> None:
    sqlite_file = _sqlite_file(database_url)
    if sqlite_file is not None:
        sqlite_file.parent.mkdir(parents=True, exist_ok=True)

    from alembic import command
    from alembic.config import Config

    config = Config(str(Path(backend_root) / "alembic.ini"))
    config.set_main_option("script_location", str(Path(backend_root) / "alembic"))
    config.set_main_option("sqlalchemy.url", database_url)
    command.upgrade(config, "head")


def _prepare_database(database_url: str, backend_root: str, *, user_id: int, clan_id: int, service_code: str) -> int:
    sqlite_file = _sqlite_file(database_url)
    if sqlite_file is not None and sqlite_file.exists():
        raise SystemExit(f"Refusing to overwrite an existing disposable database: {sqlite_file}")

    _upgrade_database(database_url, backend_root)

    from sqlalchemy import text

    from app.db.database import SessionLocal
    from app.db.pipeline_credit_models import PipelineCreditAcquisitionPackVersion, PipelineCreditPricingPolicy
    from app.services.pipeline_credit_commerce_service import set_commercial_control, set_service_price

    with SessionLocal() as db:
        db.execute(
            text(
                """
                INSERT INTO users (id, email, hashed_password, role)
                VALUES (:user_id, 'revolut-sandbox@example.com', 'hashed', 'admin')
                """
            ),
            {"user_id": int(user_id)},
        )
        db.execute(
            text(
                """
                INSERT INTO clans (id, name, invite_code, community_code, status, invite_uses, created_at)
                VALUES (:clan_id, 'Revolut Sandbox Community', 'revolut-sandbox', 'GMFN-C-REVOLUT', 'active', 0, CURRENT_TIMESTAMP)
                """
            ),
            {"clan_id": int(clan_id)},
        )
        db.execute(
            text(
                """
                INSERT INTO clan_memberships (id, clan_id, user_id, role, personal_pool_balance)
                VALUES (1, :clan_id, :user_id, 'admin', 0)
                """
            ),
            {"clan_id": int(clan_id), "user_id": int(user_id)},
        )
        pack = PipelineCreditAcquisitionPackVersion(
            profile_code="gb-pilot",
            profile_label="United Kingdom pilot",
            country_codes_json='["GB"]',
            currency="GBP",
            pack_code="pilot-50-revolut",
            version=1,
            credit_quantity=Decimal("50.00"),
            cash_amount=Decimal("1.00"),
            lifecycle_status="pilot",
            decision_note="Disposable Revolut Business Sandbox acceptance pack",
            created_by_user_id=int(user_id),
        )
        db.add(pack)
        db.add(
            PipelineCreditPricingPolicy(
                region_code="global",
                currency="GBP",
                version=1,
                credits_per_currency_unit=Decimal("50.0000"),
                status="active",
                created_by_user_id=int(user_id),
            )
        )
        db.commit()
        db.refresh(pack)
        pack_id = int(pack.id)

        set_commercial_control(
            db,
            lifecycle_status="pilot",
            decision_note="Disposable Revolut Business Sandbox acceptance",
            actor_user_id=int(user_id),
        )
        set_service_price(
            db,
            service_code=service_code,
            region_code="global",
            pricing_mode="fixed_credits",
            credit_cost="5.00",
            duration_days=365,
            unit_label="period",
            credit_market="gb-pilot",
            terms={"pilot_charge_mode": "credit_debit", "credit_market": "gb-pilot"},
            actor_user_id=int(user_id),
        )
    return pack_id


def _account_name(account) -> str:
    raw = account.raw
    return str(
        raw.get("name")
        or raw.get("account_name")
        or raw.get("display_name")
        or "Unnamed Revolut Sandbox GBP account"
    ).strip()


def _validate_sandbox_api_key(api_key: str) -> str:
    value = str(api_key or "").strip()
    if not value.startswith(SANDBOX_API_KEY_PREFIX):
        raise SystemExit(
            f"Refusing to run: the key must start with the Revolut Sandbox secret prefix {SANDBOX_API_KEY_PREFIX}"
        )
    return value


def _clipboard_api_key() -> str:
    input("Copy the new Revolut Sandbox key, then press Enter here. The key will not be displayed: ")
    read_command = [
        "powershell.exe",
        "-NoProfile",
        "-STA",
        "-Command",
        "Get-Clipboard -Raw",
    ]
    clear_command = [
        "powershell.exe",
        "-NoProfile",
        "-STA",
        "-Command",
        (
            "Add-Type -AssemblyName System.Windows.Forms; "
            "for ($attempt = 0; $attempt -lt 3; $attempt++) { "
            "try { [System.Windows.Forms.Clipboard]::Clear(); exit 0 } "
            "catch { Start-Sleep -Milliseconds 150 } }; exit 1"
        ),
    ]
    try:
        try:
            result = subprocess.run(
                read_command,
                check=True,
                capture_output=True,
                text=True,
                timeout=5,
            )
        except (OSError, subprocess.SubprocessError) as exc:
            raise SystemExit("Unable to read the Windows clipboard locally; no key was accepted") from exc
        return _validate_sandbox_api_key(result.stdout)
    finally:
        try:
            subprocess.run(
                clear_command,
                check=True,
                capture_output=True,
                text=True,
                timeout=5,
            )
        except (OSError, subprocess.SubprocessError) as exc:
            raise SystemExit("Unable to clear the Windows clipboard; stopping before any provider request") from exc


def _find_pack(db, pack_id):
    from app.db.pipeline_credit_models import PipelineCreditAcquisitionPackVersion

    if pack_id:
        return db.get(PipelineCreditAcquisitionPackVersion, int(pack_id))
    return (
        db.query(PipelineCreditAcquisitionPackVersion)
        .filter(PipelineCreditAcquisitionPackVersion.currency == "GBP")
        .filter(PipelineCreditAcquisitionPackVersion.cash_amount == Decimal("1.00"))
        .filter(PipelineCreditAcquisitionPackVersion.credit_quantity == Decimal("50.00"))
        .filter(PipelineCreditAcquisitionPackVersion.lifecycle_status.in_(["pilot", "enforced"]))
        .order_by(PipelineCreditAcquisitionPackVersion.id.desc())
        .first()
    )


def main() -> int:
    args = _parser().parse_args()
    _require_isolated_url(args.database_url)
    if os.getenv("GSN_REVOLUT_SANDBOX_ENABLED", "0").strip().lower() not in {"1", "true", "yes", "on"}:
        raise SystemExit("Set GSN_REVOLUT_SANDBOX_ENABLED=1 in this local shell only")
    if os.getenv("GSN_PAYMENT_OPERATIONS_ENABLED", "0").strip().lower() not in {"1", "true", "yes", "on"}:
        raise SystemExit("Set GSN_PAYMENT_OPERATIONS_ENABLED=1 in this isolated local shell only")

    backend_root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "gmfn_backend"))
    sys.path.insert(0, backend_root)
    os.environ["DATABASE_URL"] = args.database_url

    if args.prepare:
        if args.recover_existing_reference:
            raise SystemExit("Do not combine --prepare with --recover-existing-reference")
        prepared_pack_id = _prepare_database(
            args.database_url,
            backend_root,
            user_id=args.user_id,
            clan_id=args.clan_id,
            service_code=args.service_code,
        )
        print(json.dumps({"prepared": True, "database_url": args.database_url, "pack_version_id": prepared_pack_id}))
        if not args.execute:
            return 0

    from app.db.database import SessionLocal
    from app.db.bank_models import ExpectedPayment
    from app.db.pipeline_credit_models import PipelineCreditAccount, PipelineCreditAcquisitionOrder
    from app.services.pipeline_credit_commerce_service import issue_service_quote, spend_service_quote
    from app.services.pipeline_credit_service import pipeline_credit_balance
    from app.services.revolut_sandbox_service import (
        RevolutSandboxClient,
        create_revolut_sandbox_acquisition_instruction,
        find_matching_revolut_sandbox_transaction,
        verify_transaction_shape,
    )
    from app.services.revolut_sandbox_webhook_service import process_revolut_sandbox_webhook_event

    if args.clipboard_key:
        api_key = _clipboard_api_key()
    else:
        api_key = _validate_sandbox_api_key(
            getpass.getpass("Enter NEW Revolut Sandbox API key (hidden; never paste it into chat): ")
        )
    client = RevolutSandboxClient(api_key)
    if args.register_webhook:
        if not args.webhook_url:
            raise SystemExit("--webhook-url is required with --register-webhook")
        result = client.ensure_transaction_webhook(webhook_url=args.webhook_url)
        webhook = result.get("webhook") if isinstance(result, dict) else {}
        if not isinstance(webhook, dict):
            webhook = {}
        print(
            json.dumps(
                {
                    "created": bool(result.get("created")),
                    "webhook_id": webhook.get("id") or webhook.get("webhook_id"),
                    "url": webhook.get("url"),
                    "events": webhook.get("events") or [],
                    "signing_secret_returned": bool(webhook.get("signing_secret")),
                    "signing_secret": "not printed; store it only in the local webhook runtime environment",
                }
            )
        )
        return 0
    accounts = [account for account in client.list_accounts() if account.currency == "GBP" and account.state in {"active", "enabled", "open"}]
    if not accounts:
        raise SystemExit("No active GBP Revolut Sandbox account was returned")
    print("Active Revolut Sandbox GBP accounts:")
    for index, listed_account in enumerate(accounts, start=1):
        print(f"[{index}] {_account_name(listed_account)} | {listed_account.account_id} | GBP | {listed_account.state}")
    selected = input("Choose the account number for this isolated £1 receipt: ").strip()
    try:
        account = accounts[int(selected) - 1]
    except (ValueError, IndexError) as exc:
        raise SystemExit("Choose one of the numbered active GBP Sandbox accounts") from exc
    account = client.designated_gbp_account(account.account_id)
    print(json.dumps({"selected_account": _account_name(account), "account_id": account.account_id, "currency": account.currency, "state": account.state}))

    with SessionLocal() as db:
        pack = _find_pack(db, args.pack_version_id)
        if pack is None:
            raise SystemExit("No eligible £1/50-PC GBP acquisition pack exists in this isolated database")
        if not args.execute:
            print(json.dumps({"ready": True, "pack_version_id": int(pack.id), "next": "rerun with --execute"}))
            return 0

        if args.recover_existing_reference:
            expected = (
                db.query(ExpectedPayment)
                .filter(ExpectedPayment.reference_normalized == args.recover_existing_reference.strip().upper())
                .all()
            )
            if len(expected) != 1:
                raise SystemExit("The recovery reference must identify exactly one existing GSN expected payment")
            expected = expected[0]
            if expected.status not in {"expected", "matched", "partially_matched"}:
                raise SystemExit("The existing GSN expected payment is not recoverable")
            print(json.dumps({"recovery": True, "expected_payment_id": int(expected.id), "reference": expected.reference_display}))
            transactions = client.list_transactions(
                account_id=account.account_id,
                transaction_type=None,
                count=100,
            )
            print(
                json.dumps(
                    {
                        "provider_transactions_seen": len(transactions),
                        "provider_transaction_shapes": [verify_transaction_shape(item) for item in transactions],
                    }
                )
            )
            transaction = find_matching_revolut_sandbox_transaction(
                transactions,
                account_id=account.account_id,
                amount=expected.amount,
                currency=expected.currency,
                reference=expected.reference_display,
            )
            if transaction is None:
                raise SystemExit("No exact provider receipt was found; no new top-up was created and no PC was awarded")
            print(json.dumps({"provider_readback": verify_transaction_shape(transaction)}))
            result = process_revolut_sandbox_webhook_event(
                db,
                payload={
                    "event": "TransactionStateChanged",
                    "data": {"id": verify_transaction_shape(transaction)["transaction_id"]},
                },
                client=client,
            )
            print(json.dumps({"webhook_processing": result}))
            if result.get("status") != "credited":
                raise SystemExit("Provider receipt was not applied; no Pipeline Credits were awarded")
            order = db.query(PipelineCreditAcquisitionOrder).filter_by(expected_payment_id=int(expected.id)).one()
        else:
            existing = (
                db.query(PipelineCreditAcquisitionOrder)
                .filter_by(idempotency_key=f"revolut-sandbox-local-{args.user_id}-{int(pack.id)}")
                .one_or_none()
            )
            if existing is not None:
                raise SystemExit(
                    "An acquisition order already exists for this isolated database; use "
                    "--recover-existing-reference with its exact reference to avoid another top-up"
                )
            order = create_revolut_sandbox_acquisition_instruction(
                db,
                purchaser_user_id=args.user_id,
                clan_id=args.clan_id,
                pack_version_id=int(pack.id),
                account_id=account.account_id,
                idempotency_key=f"revolut-sandbox-local-{args.user_id}-{int(pack.id)}",
            )
        expected = db.get(ExpectedPayment, int(order.expected_payment_id))
        if expected is None:
            raise SystemExit("The GSN acquisition order has no expected payment")
        print(json.dumps({"order_id": int(order.id), "reference": expected.reference_display, "amount": "1.00", "currency": "GBP"}))

        if not args.recover_existing_reference:
            try:
                transaction = client.top_up_and_read_back(
                    account_id=account.account_id,
                    amount=Decimal("1.00"),
                    currency="GBP",
                    reference=expected.reference_display,
                    state="completed",
                )
            except Exception as exc:
                raise SystemExit(
                    "Top-up was requested but read-back failed. Do not rerun top-up; use "
                    f"--recover-existing-reference {expected.reference_display} after granting transaction read permission. "
                    f"Provider detail: {exc}"
                ) from exc
            print(json.dumps({"provider_readback": verify_transaction_shape(transaction)}))
            result = process_revolut_sandbox_webhook_event(
                db,
                payload={
                    "event": "TransactionCreated",
                    "data": {"id": verify_transaction_shape(transaction)["transaction_id"]},
                },
                client=client,
            )
            print(json.dumps({"webhook_processing": result}))
            if result.get("status") != "credited":
                raise SystemExit("Provider read-back was not applied; no Pipeline Credits were awarded")

        pc_account = db.query(PipelineCreditAccount).filter_by(account_key=f"customer_service:user:{args.user_id}").one()
        print(json.dumps({"credited_pc": str(pipeline_credit_balance(db, account_id=int(pc_account.id))), "account_id": int(pc_account.id)}))
        quote = issue_service_quote(
            db,
            actor_user_id=args.user_id,
            service_code=args.service_code,
            quantity=1,
            region_code="global",
            context={"clan_id": args.clan_id, "credit_market": str(pack.profile_code)},
            idempotency_key=f"revolut-service-quote-{order.id}",
        )
        spend = spend_service_quote(
            db,
            actor_user_id=args.user_id,
            quote_key=quote.quote_key,
            idempotency_key=f"revolut-service-spend-{order.id}",
        )
        print(json.dumps({"service_purchase": {"service_code": spend.service_code, "status": spend.status, "spend_order_id": int(spend.id)}}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
