"""Inspect and recover one existing Revolut Sandbox payment without creating one."""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from decimal import Decimal


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Recover one existing Revolut Sandbox Pipeline Credit payment")
    parser.add_argument("--database-url", required=True, help="existing isolated SQLite/PostgreSQL URL only")
    parser.add_argument("--reference", default="GSNGBC4124900925D")
    parser.add_argument("--transaction-id", default="05828b37-6c45-e3c9-0040-0067b916e7a6")
    parser.add_argument("--clipboard-key", action="store_true", help="read the key from Windows clipboard and clear it")
    parser.add_argument("--webhook-id", help="optional prior webhook ID for Revolut failed-event diagnostics")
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


def main() -> int:
    args = _parser().parse_args()
    _require_isolated_url(args.database_url)
    if os.getenv("GSN_REVOLUT_SANDBOX_ENABLED", "0").strip().lower() not in {"1", "true", "yes", "on"}:
        raise SystemExit("Set GSN_REVOLUT_SANDBOX_ENABLED=1 in this local shell only")
    if os.getenv("GSN_PAYMENT_OPERATIONS_ENABLED", "0").strip().lower() not in {"1", "true", "yes", "on"}:
        raise SystemExit("Set GSN_PAYMENT_OPERATIONS_ENABLED=1 in this isolated local shell only")

    repository_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    backend_root = os.path.join(repository_root, "gmfn_backend")
    sys.path.insert(0, repository_root)
    sys.path.insert(0, backend_root)
    os.environ["DATABASE_URL"] = args.database_url

    from app.db.bank_models import BankEvent, ExpectedPayment
    from app.db.database import SessionLocal
    from app.db.pipeline_credit_models import (
        PipelineCreditAcquisitionOrder,
        PipelineCreditAccount,
        PipelineCreditLedgerEntry,
    )
    from app.services.pipeline_credit_service import pipeline_credit_balance
    from app.services.revolut_sandbox_service import (
        RevolutSandboxClient,
        verify_transaction_shape,
    )
    from app.services.revolut_sandbox_webhook_service import (
        recover_revolut_sandbox_pipeline_credit_payments,
    )
    from tools.revolut_sandbox_pipeline_credit_acceptance import _clipboard_api_key

    api_key = _clipboard_api_key() if args.clipboard_key else None
    if api_key is None:
        import getpass

        api_key = getpass.getpass("Enter NEW Revolut Sandbox API key (hidden; never paste it into chat): ").strip()
    client = RevolutSandboxClient(api_key)

    if args.webhook_id:
        failed_events = client.list_failed_webhook_events(args.webhook_id)
        print(json.dumps({
            "provider_failed_webhook_events": len(failed_events),
            "provider_failed_webhook_event_ids": [
                str(item.get("id") or item.get("event_id") or "")
                for item in failed_events
            ],
        }, sort_keys=True))
    else:
        print(json.dumps({
            "provider_failed_webhook_events": "unavailable",
            "provider_failed_webhook_diagnostic": "prior webhook ID was not supplied; deleted webhooks cannot be queried",
        }, sort_keys=True))

    with SessionLocal() as db:
        expected_rows = (
            db.query(ExpectedPayment)
            .filter(ExpectedPayment.reference_normalized == args.reference.strip().upper())
            .all()
        )
        if len(expected_rows) != 1:
            raise SystemExit("The supplied reference must identify exactly one isolated GSN expected payment")
        expected = expected_rows[0]
        meta = json.loads(expected.meta_json or "{}")
        binding = meta.get("revolut_sandbox_binding") if isinstance(meta, dict) else None
        account_id = str((binding or {}).get("account_id") or "").strip()
        beneficiary_user_id = int((meta or {}).get("beneficiary_user_id") or 0)
        if not account_id:
            raise SystemExit("The existing expected payment has no exact Revolut Sandbox account binding")
        if beneficiary_user_id <= 0:
            raise SystemExit("The existing expected payment has no valid wallet beneficiary")
        before_bank_events = (
            db.query(BankEvent)
            .filter(BankEvent.source_type == "revolut_business_sandbox")
            .filter(BankEvent.bank_txn_id == args.transaction_id)
            .count()
        )
        account_row = (
            db.query(PipelineCreditAccount)
            .filter_by(account_key=f"customer_service:user:{beneficiary_user_id}")
            .one_or_none()
        )
        before_balance = (
            Decimal("0.00")
            if account_row is None
            else pipeline_credit_balance(db, account_id=int(account_row.id))
        )
        print(json.dumps({
            "order_reference": expected.reference_display,
            "expected_payment_id": int(expected.id),
            "expected_status_before": expected.status,
            "bound_account_id": account_id,
            "bank_events_before": before_bank_events,
            "wallet_existed_before": account_row is not None,
            "wallet_pc_before": str(before_balance),
        }, sort_keys=True))

    inspection_started = time.perf_counter()
    transaction = client.retrieve_transaction(args.transaction_id)
    inspection_elapsed_ms = round((time.perf_counter() - inspection_started) * 1000.0, 1)
    shape = verify_transaction_shape(transaction)
    print(json.dumps({"provider_readback": shape, "provider_inspection_elapsed_ms": inspection_elapsed_ms}, sort_keys=True))
    if (
        shape["account_id"] != account_id
        or shape["currency"] != "GBP"
        or shape["amount"] != "1.00"
        or shape["reference"].strip().upper() != args.reference.strip().upper()
    ):
        raise SystemExit("Provider transaction does not exactly match the existing GSN order; no recovery was attempted")
    if shape["state"] != "completed":
        raise SystemExit("Provider transaction is not completed; no credit was awarded")

    recovery_started = time.perf_counter()
    with SessionLocal() as db:
        recovery = recover_revolut_sandbox_pipeline_credit_payments(
            db,
            client=client,
            limit=100,
        )
    recovery_elapsed_ms = round((time.perf_counter() - recovery_started) * 1000.0, 1)
    print(json.dumps({"automatic_recovery": recovery, "recovery_elapsed_ms": recovery_elapsed_ms}, sort_keys=True))

    with SessionLocal() as db:
        expected = db.get(ExpectedPayment, int(expected.id))
        bank_events = (
            db.query(BankEvent)
            .filter(BankEvent.source_type == "revolut_business_sandbox")
            .filter(BankEvent.bank_txn_id == args.transaction_id)
            .filter(BankEvent.expected_payment_id == int(expected.id))
            .filter(BankEvent.reference_normalized == expected.reference_normalized)
            .filter(BankEvent.amount == expected.amount)
            .filter(BankEvent.currency == expected.currency)
            .all()
        )
        beneficiary_user_id = int(json.loads(expected.meta_json or "{}").get("beneficiary_user_id") or 0)
        account_row = (
            db.query(PipelineCreditAccount)
            .filter_by(account_key=f"customer_service:user:{beneficiary_user_id}")
            .one_or_none()
        )
        if account_row is None:
            raise SystemExit("Automatic recovery did not create the beneficiary's regional wallet")
        balance = pipeline_credit_balance(db, account_id=int(account_row.id))
        acquisition_order = (
            db.query(PipelineCreditAcquisitionOrder)
            .filter_by(expected_payment_id=int(expected.id))
            .one_or_none()
        )
        if acquisition_order is None or acquisition_order.allocation_ledger_entry_id is None:
            raise SystemExit("Automatic recovery did not link the acquisition order to a credit allocation")
        ledger_entries = (
            db.query(PipelineCreditLedgerEntry)
            .filter(PipelineCreditLedgerEntry.id == int(acquisition_order.allocation_ledger_entry_id))
            .all()
        )
        allocation = ledger_entries[0] if len(ledger_entries) == 1 else None
        result = {
            "expected_status_after": expected.status,
            "bank_event_count": len(bank_events),
            "bank_event_ids": [int(event.id) for event in bank_events],
            "bank_event_statuses": [event.status for event in bank_events],
            "bank_event_expected_payment_ids": [int(event.expected_payment_id) for event in bank_events],
            "wallet_pc_after": str(balance),
            "wallet_account_id": int(account_row.id),
            "allocation_ledger_entry_count": len(ledger_entries),
            "allocation_ledger_entry_id": int(allocation.id) if allocation is not None else None,
            "allocation_ledger_credit_amount": str(allocation.credit_amount) if allocation is not None else None,
            "allocation_ledger_workflow": allocation.workflow_key if allocation is not None else None,
            "recovery_elapsed_ms": recovery_elapsed_ms,
            "webhook_latency_claimed": False,
        }
        print(json.dumps(result, sort_keys=True))
        if (
            len(bank_events) != 1
            or expected.status != "confirmed"
            or Decimal(str(expected.paid_amount)) != Decimal(str(expected.amount))
            or Decimal(str(expected.remaining_amount)) != Decimal("0.00")
            or acquisition_order.bank_event_id != int(bank_events[0].id)
            or Decimal(str(balance)) != Decimal("50.00")
            or len(ledger_entries) != 1
            or Decimal(str(allocation.credit_amount)) != Decimal("50.00")
            or allocation.workflow_key != "pipeline_credit.acquisition.bank_confirmed"
        ):
            raise SystemExit("Automatic recovery did not produce exactly one 50-PC allocation")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
