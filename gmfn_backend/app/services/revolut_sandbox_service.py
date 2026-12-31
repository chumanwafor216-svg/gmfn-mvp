from __future__ import annotations

import json
import hashlib
import hmac
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Mapping, Optional

from sqlalchemy.orm import Session

from app.db.bank_models import BankEvent, ExpectedPayment
from app.services.pipeline_credit_acquisition_service import create_acquisition_instruction
from app.services.reconciliation_service import (
    create_bank_event,
    normalize_reference,
    reconcile_one_event,
)
from app.services.settlement_config_service import settlement_destination_fingerprint


SANDBOX_BASE_URL = "https://sandbox-b2b.revolut.com/api/1.0"
SANDBOX_WEBHOOK_BASE_URL = "https://sandbox-b2b.revolut.com/api/2.0"
SANDBOX_SOURCE_TYPE = "webhook_api"
SANDBOX_PROVIDER_NAME = "revolut_business_sandbox"
SANDBOX_ACCOUNT_SORT_CODE = "REVOLUT-SANDBOX"
SANDBOX_WEBHOOK_EVENTS = ("TransactionCreated", "TransactionStateChanged")
MONEY_QUANT = Decimal("0.01")


class RevolutSandboxError(RuntimeError):
    """A provider or strict verification failure in the isolated sandbox path."""


@dataclass(frozen=True)
class RevolutSandboxAccount:
    account_id: str
    currency: str
    state: str
    raw: Mapping[str, Any]


def _decimal(value: Any) -> Decimal:
    if isinstance(value, Mapping):
        value = value.get("value")
    return Decimal(str(value)).quantize(MONEY_QUANT, rounding=ROUND_HALF_UP)


def _text(value: Any) -> str:
    return str(value or "").strip()


def _parse_time(value: Any) -> Optional[datetime]:
    raw = _text(value)
    if not raw:
        return None
    try:
        parsed = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    except ValueError:
        return None
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def _items(payload: Any, *keys: str) -> list[Mapping[str, Any]]:
    if isinstance(payload, list):
        return [item for item in payload if isinstance(item, Mapping)]
    if not isinstance(payload, Mapping):
        return []
    for key in keys:
        value = payload.get(key)
        if isinstance(value, list):
            return [item for item in value if isinstance(item, Mapping)]
    return []


def _account_id(value: Mapping[str, Any]) -> str:
    return _text(value.get("id") or value.get("account_id"))


def _account_currency(value: Mapping[str, Any]) -> str:
    amount = value.get("balance") or value.get("amount")
    if isinstance(amount, Mapping):
        return _text(value.get("currency") or amount.get("currency")).upper()
    return _text(value.get("currency")).upper()


def _transaction_amount(value: Mapping[str, Any]) -> Optional[Decimal]:
    direct = value.get("amount")
    if direct is not None and not isinstance(direct, list):
        try:
            return _decimal(direct)
        except Exception:
            pass
    for leg in value.get("legs") or []:
        if isinstance(leg, Mapping) and leg.get("amount") is not None:
            try:
                return _decimal(leg["amount"])
            except Exception:
                continue
    return None


def _transaction_currency(value: Mapping[str, Any]) -> str:
    direct = value.get("currency")
    if direct:
        return _text(direct).upper()
    amount = value.get("amount")
    if isinstance(amount, Mapping) and amount.get("currency"):
        return _text(amount.get("currency")).upper()
    for leg in value.get("legs") or []:
        if isinstance(leg, Mapping):
            if leg.get("currency"):
                return _text(leg.get("currency")).upper()
            leg_amount = leg.get("amount")
            if isinstance(leg_amount, Mapping) and leg_amount.get("currency"):
                return _text(leg_amount.get("currency")).upper()
    return ""


def _transaction_account_id(value: Mapping[str, Any]) -> str:
    direct = value.get("account_id") or value.get("account")
    if isinstance(direct, Mapping):
        direct = direct.get("id") or direct.get("account_id")
    if direct:
        return _text(direct)
    for leg in value.get("legs") or []:
        if isinstance(leg, Mapping):
            candidate = leg.get("account_id") or leg.get("account")
            if isinstance(candidate, Mapping):
                candidate = candidate.get("id") or candidate.get("account_id")
            if candidate:
                return _text(candidate)
    return ""


def _transaction_reference(value: Mapping[str, Any]) -> str:
    for key in ("reference", "description", "note", "counterparty_reference"):
        if value.get(key):
            return _text(value.get(key))
    for leg in value.get("legs") or []:
        if isinstance(leg, Mapping):
            for key in ("reference", "description", "note"):
                if leg.get(key):
                    return _text(leg.get(key))
    return ""


def _transaction_id(value: Mapping[str, Any]) -> str:
    return _text(value.get("id") or value.get("transaction_id"))


def verify_revolut_webhook_signature(
    *,
    raw_body: bytes,
    provided_signature: Optional[str],
    request_timestamp: Optional[str],
    signing_secret: str,
    now_ms: Optional[int] = None,
    tolerance_ms: int = 300_000,
) -> bool:
    """Verify Revolut Business webhook HMAC without parsing or rewriting the body."""
    secret = _text(signing_secret)
    timestamp = _text(request_timestamp)
    signature_header = _text(provided_signature)
    if not secret or not timestamp or not signature_header:
        return False
    try:
        timestamp_ms = int(timestamp)
    except ValueError:
        return False
    current_ms = int(now_ms if now_ms is not None else time.time() * 1000)
    if abs(current_ms - timestamp_ms) > max(1, int(tolerance_ms)):
        return False
    payload_to_sign = b"v1." + timestamp.encode("utf-8") + b"." + raw_body
    expected = hmac.new(
        secret.encode("utf-8"),
        payload_to_sign,
        hashlib.sha256,
    ).hexdigest()
    for candidate in signature_header.split(","):
        candidate = candidate.strip()
        if candidate.startswith("v1=") and hmac.compare_digest(candidate[3:], expected):
            return True
    return False


class RevolutSandboxClient:
    """Small, non-production Business API client for Revolut Sandbox only."""

    def __init__(self, api_key: str, *, base_url: str = SANDBOX_BASE_URL, timeout: int = 20):
        if not _text(api_key):
            raise RevolutSandboxError("A Revolut Sandbox API key is required")
        parsed = urllib.parse.urlparse(base_url.rstrip("/"))
        if parsed.scheme != "https" or parsed.hostname != "sandbox-b2b.revolut.com":
            raise RevolutSandboxError("Only the Revolut Business Sandbox host is permitted")
        self.api_key = api_key
        self.base_url = base_url.rstrip("/")
        self.webhook_base_url = SANDBOX_WEBHOOK_BASE_URL
        self.timeout = int(timeout)

    def _request_at_base(
        self,
        base_url: str,
        method: str,
        path: str,
        *,
        payload: Optional[Mapping[str, Any]] = None,
        query: Optional[Mapping[str, Any]] = None,
    ) -> Any:
        url = f"{base_url.rstrip('/')}/{path.lstrip('/')}"
        if query:
            url = f"{url}?{urllib.parse.urlencode({key: value for key, value in query.items() if value is not None})}"
        body = None
        headers = {"Authorization": f"Bearer {self.api_key}", "Accept": "application/json"}
        if payload is not None:
            body = json.dumps(payload).encode("utf-8")
            headers["Content-Type"] = "application/json"
        request = urllib.request.Request(url, data=body, headers=headers, method=method.upper())
        try:
            with urllib.request.urlopen(request, timeout=self.timeout) as response:
                raw_bytes = response.read()
                if not raw_bytes:
                    return {}
                raw = raw_bytes.decode("utf-8")
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")[:500]
            raise RevolutSandboxError(f"Revolut Sandbox HTTP {exc.code}: {detail}") from exc
        except urllib.error.URLError as exc:
            raise RevolutSandboxError(f"Revolut Sandbox connection failed: {exc.reason}") from exc
        try:
            return json.loads(raw) if raw else {}
        except json.JSONDecodeError as exc:
            raise RevolutSandboxError("Revolut Sandbox returned non-JSON data") from exc

    def _request(
        self,
        method: str,
        path: str,
        *,
        payload: Optional[Mapping[str, Any]] = None,
        query: Optional[Mapping[str, Any]] = None,
    ) -> Any:
        return self._request_at_base(
            self.base_url,
            method,
            path,
            payload=payload,
            query=query,
        )

    def _webhook_request(
        self,
        method: str,
        path: str,
        *,
        payload: Optional[Mapping[str, Any]] = None,
        query: Optional[Mapping[str, Any]] = None,
    ) -> Any:
        return self._request_at_base(
            self.webhook_base_url,
            method,
            path,
            payload=payload,
            query=query,
        )

    def list_accounts(self) -> list[RevolutSandboxAccount]:
        payload = self._request("GET", "/accounts")
        result = []
        for raw in _items(payload, "accounts", "data"):
            result.append(
                RevolutSandboxAccount(
                    account_id=_account_id(raw),
                    currency=_account_currency(raw),
                    state=_text(raw.get("state") or raw.get("status")).lower(),
                    raw=raw,
                )
            )
        return result

    def designated_gbp_account(self, account_id: str) -> RevolutSandboxAccount:
        designated = _text(account_id)
        matches = [account for account in self.list_accounts() if account.account_id == designated]
        if len(matches) != 1:
            raise RevolutSandboxError("The designated Revolut Sandbox account was not found")
        account = matches[0]
        if account.currency != "GBP":
            raise RevolutSandboxError("The designated Revolut Sandbox account is not GBP")
        if account.state not in {"active", "enabled", "open"}:
            raise RevolutSandboxError("The designated Revolut Sandbox account is not active")
        return account

    def top_up(self, *, account_id: str, amount: Decimal, currency: str, reference: str, state: str = "completed") -> Mapping[str, Any]:
        account = self.designated_gbp_account(account_id)
        amount = _decimal(amount)
        currency = _text(currency).upper()
        if amount <= Decimal("0.00") or currency != "GBP":
            raise RevolutSandboxError("Sandbox top-up must be a positive GBP amount")
        if not _text(reference):
            raise RevolutSandboxError("Sandbox top-up reference is required")
        return self._request(
            "POST",
            "/sandbox/topup",
            payload={
                "account_id": account.account_id,
                "amount": float(amount),
                "currency": currency,
                "reference": _text(reference),
                "state": _text(state).lower() or "completed",
            },
        )

    def retrieve_transaction(self, transaction_id: str) -> Mapping[str, Any]:
        transaction = self._request("GET", f"/transaction/{urllib.parse.quote(_text(transaction_id), safe='')}")
        if not isinstance(transaction, Mapping):
            raise RevolutSandboxError("Revolut Sandbox transaction response was malformed")
        return transaction

    def list_transactions(
        self,
        *,
        account_id: str,
        transaction_type: Optional[str] = "topup",
        state: Optional[str] = None,
        count: int = 100,
    ) -> list[Mapping[str, Any]]:
        account = self.designated_gbp_account(account_id)
        query = {
            "account": account.account_id,
            "type": _text(transaction_type).lower() or None,
            "state": _text(state).lower() or None,
            "count": max(1, min(int(count), 1000)),
        }
        payload = self._request(
            "GET",
            "/transactions",
            query=query,
        )
        return _items(payload, "transactions", "data")

    def top_up_and_read_back(self, *, account_id: str, amount: Decimal, currency: str, reference: str, state: str = "completed") -> Mapping[str, Any]:
        created = self.top_up(account_id=account_id, amount=amount, currency=currency, reference=reference, state=state)
        transaction_id = _transaction_id(created)
        if not transaction_id:
            raise RevolutSandboxError("Sandbox top-up did not return a transaction ID")
        return self.retrieve_transaction(transaction_id)

    def list_webhooks(self) -> list[Mapping[str, Any]]:
        return _items(self._webhook_request("GET", "/webhooks"), "webhooks", "data")

    def create_transaction_webhook(self, *, webhook_url: str) -> Mapping[str, Any]:
        parsed = urllib.parse.urlparse(_text(webhook_url))
        if parsed.scheme != "https" or not parsed.netloc:
            raise RevolutSandboxError("The Sandbox webhook URL must be HTTPS")
        return self._webhook_request(
            "POST",
            "/webhooks",
            payload={"url": _text(webhook_url), "events": list(SANDBOX_WEBHOOK_EVENTS)},
        )

    def delete_webhook(self, webhook_id: str) -> None:
        identifier = _text(webhook_id)
        if not identifier:
            raise RevolutSandboxError("A webhook ID is required for deletion")
        self._webhook_request(
            "DELETE",
            f"/webhooks/{urllib.parse.quote(identifier, safe='')}",
        )

    def list_failed_webhook_events(self, webhook_id: str, *, limit: int = 100) -> list[Mapping[str, Any]]:
        identifier = _text(webhook_id)
        if not identifier:
            raise RevolutSandboxError("A webhook ID is required for failed-event diagnostics")
        return _items(
            self._webhook_request(
                "GET",
                f"/webhooks/{urllib.parse.quote(identifier, safe='')}/failed-events",
                query={"limit": max(1, min(int(limit), 100)),},
            ),
            "events",
            "failed_events",
            "data",
        )

    def ensure_transaction_webhook(self, *, webhook_url: str) -> Mapping[str, Any]:
        requested_url = _text(webhook_url)
        for webhook in self.list_webhooks():
            if (
                _text(webhook.get("url")) == requested_url
                and set(webhook.get("events") or []) == set(SANDBOX_WEBHOOK_EVENTS)
            ):
                return {"created": False, "webhook": webhook}
        return {"created": True, "webhook": self.create_transaction_webhook(webhook_url=requested_url)}


def _sandbox_settlement_snapshot(account_id: str) -> dict[str, Any]:
    identity = {"country": "GB", "account_number": _text(account_id), "sort_code": SANDBOX_ACCOUNT_SORT_CODE}
    return {
        "configured": True,
        "country": "GB",
        "rail_name": "Revolut Business Sandbox",
        "bank_name": "Revolut Business Sandbox",
        "account_name": "GSN Revolut Sandbox",
        "account_number": _text(account_id),
        "sort_code": SANDBOX_ACCOUNT_SORT_CODE,
        "payment_networks": ["Revolut Business Sandbox"],
        "destination_identity": identity,
        "destination_fingerprint": settlement_destination_fingerprint(identity),
    }


def create_revolut_sandbox_acquisition_instruction(
    db: Session,
    *,
    purchaser_user_id: int,
    clan_id: int,
    pack_version_id: int,
    account_id: str,
    idempotency_key: str,
) -> Any:
    """Create the normal UK acquisition order, bound to one sandbox GBP account."""
    account_id = _text(account_id)
    if not account_id:
        raise RevolutSandboxError("A designated Sandbox account ID is required")
    order = create_acquisition_instruction(
        db,
        purchaser_user_id=int(purchaser_user_id),
        beneficiary_user_id=int(purchaser_user_id),
        clan_id=int(clan_id),
        pack_version_id=int(pack_version_id),
        funding_classification="customer_paid",
        idempotency_key=idempotency_key,
        country_code="GB",
        settlement=_sandbox_settlement_snapshot(account_id),
        payment_method="bank_transfer",
    )
    expected = db.get(ExpectedPayment, int(order.expected_payment_id))
    if expected is None:
        raise RevolutSandboxError("Acquisition order lost its expected payment")
    meta = json.loads(expected.meta_json or "{}")
    previous_binding = meta.get("revolut_sandbox_binding") or {}
    if previous_binding and previous_binding.get("account_id") != account_id:
        raise RevolutSandboxError("The existing acquisition order is bound to a different Sandbox account")
    meta["revolut_sandbox_binding"] = {
        "provider": SANDBOX_PROVIDER_NAME,
        "account_id": account_id,
        "currency": "GBP",
    }
    expected.meta_json = json.dumps(meta, sort_keys=True)
    db.add(expected)
    db.commit()
    db.refresh(order)
    return order


def _verified_transaction(
    transaction: Mapping[str, Any],
    *,
    account_id: str,
    amount: Any,
    currency: str,
    reference: str,
) -> tuple[bool, str]:
    if _text(transaction.get("state")).lower() != "completed":
        return False, "provider_transaction_not_completed"
    if _transaction_id(transaction) == "":
        return False, "provider_transaction_id_missing"
    if _transaction_account_id(transaction) != _text(account_id):
        return False, "receiving_account_mismatch"
    if _transaction_currency(transaction) != _text(currency).upper():
        return False, "currency_mismatch"
    if _transaction_amount(transaction) != _decimal(amount):
        return False, "amount_mismatch"
    if normalize_reference(_transaction_reference(transaction)) != normalize_reference(reference):
        return False, "reference_mismatch"
    return True, "verified"


def apply_verified_revolut_sandbox_topup(
    db: Session,
    *,
    expected_payment_id: int,
    transaction: Mapping[str, Any],
    designated_account_id: str,
) -> dict[str, Any]:
    """Read-back gate before handing a provider receipt to canonical reconciliation."""
    expected = db.get(ExpectedPayment, int(expected_payment_id))
    if expected is None or str(expected.expected_type or "").lower() != "pipeline_credit_acquisition":
        return {"ok": False, "applied": False, "reason": "expected_payment_not_pipeline_credit_acquisition"}
    meta = json.loads(expected.meta_json or "{}")
    binding = meta.get("revolut_sandbox_binding") or {}
    if binding.get("account_id") != _text(designated_account_id):
        return {"ok": False, "applied": False, "reason": "designated_account_binding_mismatch"}
    valid, reason = _verified_transaction(
        transaction,
        account_id=_text(designated_account_id),
        amount=expected.amount,
        currency=expected.currency,
        reference=expected.reference_display,
    )
    if not valid:
        return {"ok": False, "applied": False, "reason": reason}

    transaction_id = _transaction_id(transaction)
    existing = (
        db.query(BankEvent)
        .filter(BankEvent.source_type == SANDBOX_SOURCE_TYPE)
        .filter(BankEvent.bank_txn_id == transaction_id)
        .one_or_none()
    )
    if existing is not None:
        return {
            "ok": True,
            "applied": False,
            "reason": "duplicate_provider_transaction",
            "bank_event_id": int(existing.id),
        }

    settlement = meta.get("settlement_snapshot") or {}
    event_meta = {
        "provider": SANDBOX_PROVIDER_NAME,
        "provider_transaction_id": transaction_id,
        "destination": settlement.get("destination_identity") or {},
        "destination_fingerprint": settlement.get("destination_fingerprint"),
        "provider_state": _text(transaction.get("state")).lower(),
    }
    event = create_bank_event(
        db,
        clan_id=int(expected.clan_id),
        source_type=SANDBOX_SOURCE_TYPE,
        source_id=f"{SANDBOX_PROVIDER_NAME}:{transaction_id}",
        direction="credit",
        amount=_transaction_amount(transaction),
        currency=_transaction_currency(transaction),
        reference_raw=_transaction_reference(transaction),
        description_raw="Revolut Business Sandbox top-up read-back",
        bank_txn_id=transaction_id,
        posted_at=_parse_time(transaction.get("completed_at") or transaction.get("created_at")),
        value_at=_parse_time(transaction.get("completed_at") or transaction.get("created_at")),
        meta=event_meta,
    )
    reconciled = reconcile_one_event(db, be=event, confirm_non_canonical=False)
    return {
        "ok": reconciled.status == "confirmed",
        "applied": reconciled.status == "confirmed",
        "reason": reconciled.status_reason or reconciled.status,
        "bank_event_id": int(reconciled.id),
        "expected_payment_id": int(expected.id),
    }


def verify_transaction_shape(transaction: Mapping[str, Any]) -> dict[str, Any]:
    """Return safe, non-secret evidence for local acceptance output."""
    return {
        "transaction_id": _transaction_id(transaction),
        "state": _text(transaction.get("state")).lower(),
        "account_id": _transaction_account_id(transaction),
        "currency": _transaction_currency(transaction),
        "amount": f"{_transaction_amount(transaction) or Decimal('0.00'):.2f}",
        "reference": _transaction_reference(transaction),
    }


def find_matching_revolut_sandbox_transaction(
    transactions: list[Mapping[str, Any]],
    *,
    account_id: str,
    amount: Any,
    currency: str,
    reference: str,
) -> Mapping[str, Any] | None:
    """Return one exact provider receipt, or fail closed on ambiguity.

    State is deliberately not part of discovery. The settlement gate applies
    the completed-state requirement after the exact receipt is identified so
    pending and failed provider outcomes remain observable and uncredited.
    """
    matches = []
    for transaction in transactions:
        if (
            _transaction_account_id(transaction) == _text(account_id)
            and _transaction_currency(transaction) == _text(currency).upper()
            and _transaction_amount(transaction) == _decimal(amount)
            and normalize_reference(_transaction_reference(transaction)) == normalize_reference(reference)
        ):
            matches.append(transaction)
    if len(matches) > 1:
        raise RevolutSandboxError("Multiple exact Revolut Sandbox receipts match the reference")
    return matches[0] if matches else None
