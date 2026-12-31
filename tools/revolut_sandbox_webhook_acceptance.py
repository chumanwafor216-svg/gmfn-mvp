"""Run one real Revolut Sandbox webhook-to-PC acceptance locally.

Only a narrow stdlib HTTP listener is exposed through a Cloudflare Quick
Tunnel. Every path except the existing Sandbox webhook path returns 404; the
full GSN application is never started or exposed. Provider credentials and the
webhook signing secret remain process-local and are never printed or saved.
"""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import hashlib
import hmac
import json
import os
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import queue
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from decimal import Decimal
from typing import Any, Mapping, Optional


WEBHOOK_PATH = "/bank/webhook/revolut/sandbox"
SANDBOX_API_KEY_PREFIX = "sk_rev_test_"
TUNNEL_URL_PATTERN = re.compile(r"https://[a-z0-9-]+\.trycloudflare\.com", re.IGNORECASE)


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="GSN Revolut Sandbox webhook acceptance")
    parser.add_argument("--database-url", required=True, help="isolated SQLite/PostgreSQL URL only")
    parser.add_argument("--prepare", action="store_true", help="create and seed a fresh disposable database")
    parser.add_argument("--clipboard-key", action="store_true", help="read the key from Windows clipboard and clear it")
    parser.add_argument("--user-id", type=int, default=1)
    parser.add_argument("--clan-id", type=int, default=1)
    parser.add_argument("--service-code", default="merchant_verification.period")
    parser.add_argument("--cloudflared-path", default="cloudflared", help="cloudflared executable or absolute path")
    parser.add_argument("--tunnel-timeout-seconds", type=int, default=45)
    parser.add_argument("--webhook-timeout-seconds", type=int, default=90)
    parser.add_argument(
        "--delivery-grace-seconds",
        type=int,
        default=2100,
        help="minimum additional provider retry window after the initial callback timeout (default: 35 minutes)",
    )
    return parser


def _safe_json(value: Any) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"))


def _signature(raw_body: bytes, timestamp: str, secret: str) -> str:
    signed = b"v1." + timestamp.encode("utf-8") + b"." + raw_body
    digest = hmac.new(secret.encode("utf-8"), signed, hashlib.sha256).hexdigest()
    return f"v1={digest}"


class _WebhookState:
    def __init__(self, *, api_key: str, signing_secret: str):
        self.api_key = api_key
        self.signing_secret = signing_secret
        self.results: queue.Queue[dict[str, Any]] = queue.Queue()
        self.callback_posts: queue.Queue[dict[str, Any]] = queue.Queue()


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


class _WebhookHandler(BaseHTTPRequestHandler):
    server: "_WebhookServer"

    def log_message(self, format: str, *args: Any) -> None:
        return

    def _reply(self, status: int, payload: Mapping[str, Any]) -> None:
        body = _safe_json(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _callback_id(self) -> Optional[str]:
        value = str(self.headers.get("X-GSN-Acceptance-Callback-ID") or "").strip()
        return value[:128] or None

    def _record_callback(
        self,
        *,
        callback_arrived_at: str,
        callback_id: Optional[str],
        http_status: int,
        outcome: str,
        error_type: Optional[str] = None,
        transaction_id: Optional[str] = None,
        processor_status: Optional[str] = None,
        processor_reason: Optional[str] = None,
    ) -> None:
        observation = {
            "callback_arrived_at": callback_arrived_at,
            "callback_id": callback_id,
            "path": self.path,
            "http_status": int(http_status),
            "outcome": outcome,
        }
        for key, value in (
            ("error_type", error_type),
            ("transaction_id", transaction_id),
            ("processor_status", processor_status),
            ("processor_reason", processor_reason),
        ):
            if value is not None:
                observation[key] = value
        print(_safe_json({"callback_observation": observation}), flush=True)
        self.server.state.callback_posts.put(observation)

    def do_GET(self) -> None:
        self._reply(404, {"detail": "not found"})

    def do_POST(self) -> None:
        callback_arrived_at = _utc_now()
        callback_id = self._callback_id()
        if self.path != WEBHOOK_PATH:
            self._record_callback(
                callback_arrived_at=callback_arrived_at,
                callback_id=callback_id,
                http_status=404,
                outcome="route_not_found",
            )
            self._reply(404, {"detail": "not found"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self._record_callback(
                callback_arrived_at=callback_arrived_at,
                callback_id=callback_id,
                http_status=400,
                outcome="invalid_content_length",
            )
            self._reply(400, {"detail": "invalid content length"})
            return
        raw_body = self.rfile.read(max(0, length))
        request_timestamp = self.headers.get("Revolut-Request-Timestamp")
        provided_signature = self.headers.get("Revolut-Signature")
        from app.services.revolut_sandbox_service import (
            RevolutSandboxClient,
            RevolutSandboxError,
            verify_revolut_webhook_signature,
        )
        if not verify_revolut_webhook_signature(
            raw_body=raw_body,
            provided_signature=provided_signature,
            request_timestamp=request_timestamp,
            signing_secret=self.server.state.signing_secret,
        ):
            self._record_callback(
                callback_arrived_at=callback_arrived_at,
                callback_id=callback_id,
                http_status=401,
                outcome="invalid_signature",
            )
            self._reply(401, {"detail": "invalid signature"})
            return
        try:
            payload = json.loads(raw_body.decode("utf-8"))
            if not isinstance(payload, Mapping):
                raise ValueError("payload is not an object")
            from app.db.database import SessionLocal
            from app.db.pipeline_credit_models import (
                PipelineCreditAcquisitionOrder,
                PipelineCreditLedgerEntry,
            )
            from app.services.revolut_sandbox_webhook_service import (
                process_revolut_sandbox_webhook_event,
            )

            processing_started_at = _utc_now()
            with SessionLocal() as db:
                result = process_revolut_sandbox_webhook_event(
                    db,
                    payload=payload,
                    client=RevolutSandboxClient(self.server.state.api_key),
                )
                result = dict(result)
                expected_payment_id = result.get("expected_payment_id")
                if expected_payment_id is not None:
                    order = (
                        db.query(PipelineCreditAcquisitionOrder)
                        .filter(PipelineCreditAcquisitionOrder.expected_payment_id == int(expected_payment_id))
                        .one_or_none()
                    )
                    if order is not None and order.allocation_ledger_entry_id is not None:
                        ledger_entry = db.get(
                            PipelineCreditLedgerEntry,
                            int(order.allocation_ledger_entry_id),
                        )
                        if ledger_entry is not None:
                            result["ledger_entry_id"] = int(ledger_entry.id)
                            result["ledger_entry_created_at"] = (
                                ledger_entry.created_at.isoformat()
                                if ledger_entry.created_at
                                else None
                            )
                result["callback_arrived_at"] = callback_arrived_at
                result["processing_started_at"] = processing_started_at
                result["processing_completed_at"] = _utc_now()
                result["ledger_commit_observed_at"] = _utc_now()
                result["callback_id"] = callback_id
            self.server.state.results.put(result)
            self._record_callback(
                callback_arrived_at=callback_arrived_at,
                callback_id=callback_id,
                http_status=200,
                outcome="processed",
                transaction_id=result.get("transaction_id"),
                processor_status=result.get("status"),
                processor_reason=result.get("reason"),
            )
            self._reply(200, {"ok": True, "status": result.get("status"), "callback_id": callback_id})
        except (ValueError, RevolutSandboxError) as exc:
            status = 400 if isinstance(exc, ValueError) else 503
            outcome = "invalid_payload" if status == 400 else "provider_read_error"
            self._record_callback(
                callback_arrived_at=callback_arrived_at,
                callback_id=callback_id,
                http_status=status,
                outcome=outcome,
                error_type=type(exc).__name__,
            )
            self._reply(status, {"detail": str(exc), "callback_id": callback_id})


class _WebhookServer(HTTPServer):
    def __init__(self, address: tuple[str, int], state: _WebhookState):
        self.state = state
        super().__init__(address, _WebhookHandler)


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


def _read_key(clipboard: bool) -> str:
    if not clipboard:
        import getpass

        value = getpass.getpass("Enter NEW Revolut Sandbox API key (hidden; never paste it into chat): ")
    else:
        input("Copy the new Revolut Sandbox key, then press Enter here. The key will not be displayed: ")
        read_command = ["powershell.exe", "-NoProfile", "-STA", "-Command", "Get-Clipboard -Raw"]
        clear_command = [
            "powershell.exe", "-NoProfile", "-STA", "-Command",
            "Add-Type -AssemblyName System.Windows.Forms; for ($attempt = 0; $attempt -lt 3; $attempt++) { try { [System.Windows.Forms.Clipboard]::Clear(); exit 0 } catch { Start-Sleep -Milliseconds 150 } }; exit 1",
        ]
        try:
            result = subprocess.run(read_command, check=True, capture_output=True, text=True, timeout=5)
            value = result.stdout
        except (OSError, subprocess.SubprocessError) as exc:
            raise SystemExit("Unable to read the Windows clipboard locally; no key was accepted") from exc
        finally:
            try:
                subprocess.run(clear_command, check=True, capture_output=True, text=True, timeout=5)
            except (OSError, subprocess.SubprocessError) as exc:
                raise SystemExit("Unable to clear the Windows clipboard; stopping before any provider request") from exc
    value = str(value or "").strip()
    if not value.startswith(SANDBOX_API_KEY_PREFIX):
        raise SystemExit(f"Refusing to run: key must start with {SANDBOX_API_KEY_PREFIX}")
    return value


def _tunnel_url(process: subprocess.Popen[str], timeout_seconds: int) -> str:
    deadline = time.monotonic() + max(10, int(timeout_seconds))
    while time.monotonic() < deadline:
        line = process.stdout.readline() if process.stdout is not None else ""
        match = TUNNEL_URL_PATTERN.search(line or "")
        if match:
            return match.group(0)
        if process.poll() is not None:
            break
    raise SystemExit("Cloudflare Quick Tunnel did not provide a trycloudflare.com URL")


def _safe_transaction_shape(transaction: Mapping[str, Any]) -> dict[str, Any]:
    from app.services.revolut_sandbox_service import verify_transaction_shape

    return verify_transaction_shape(transaction)


def _request_status(url: str, *, method: str = "GET") -> int:
    request = urllib.request.Request(url, method=method)
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            return int(response.status)
    except urllib.error.HTTPError as exc:
        return int(exc.code)


def _wait_for_tunnel_readiness(tunnel_url: str, *, timeout_seconds: int = 300) -> dict[str, Any]:
    """Wait until the public tunnel reaches this listener before registration."""
    readiness_url = f"{tunnel_url}{WEBHOOK_PATH}"
    deadline = time.monotonic() + max(1, int(timeout_seconds))
    attempts = 0
    last_error = "no response"
    while time.monotonic() < deadline:
        attempts += 1
        try:
            status = _request_status(readiness_url)
            if status == 404:
                result = {
                    "url": readiness_url,
                    "http_status": status,
                    "attempts": attempts,
                    "ready": True,
                }
                print(_safe_json({"quick_tunnel_ready": result}), flush=True)
                return result
            last_error = f"HTTP {status}"
        except (OSError, TimeoutError, urllib.error.URLError) as exc:
            last_error = f"{type(exc).__name__}: {exc}"
        time.sleep(2)
    raise SystemExit(
        "Cloudflare Quick Tunnel did not reach the isolated webhook listener within "
        f"{int(timeout_seconds)} seconds; last readiness error: {last_error}"
    )


def _post_signed(
    url: str,
    payload: Mapping[str, Any],
    secret: str,
    *,
    callback_id: Optional[str] = None,
    signature_override: Optional[str] = None,
) -> tuple[int, dict[str, Any]]:
    raw_body = _safe_json(payload).encode("utf-8")
    timestamp = str(int(time.time() * 1000))
    headers = {
        "Content-Type": "application/json",
        "Revolut-Request-Timestamp": timestamp,
        "Revolut-Signature": signature_override or _signature(raw_body, timestamp, secret),
    }
    if callback_id:
        headers["X-GSN-Acceptance-Callback-ID"] = callback_id
    request = urllib.request.Request(
        url,
        data=raw_body,
        headers=headers,
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            return int(response.status), json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        raw_response = exc.read().decode("utf-8", errors="replace")
        try:
            response = json.loads(raw_response)
        except ValueError:
            response = {"detail": raw_response}
        return int(exc.code), response if isinstance(response, dict) else {"detail": raw_response}


def _take_matching(
    items: queue.Queue[dict[str, Any]],
    predicate: Any,
    *,
    timeout: float,
    description: str,
) -> dict[str, Any]:
    deadline = time.monotonic() + max(0.1, timeout)
    skipped: list[dict[str, Any]] = []
    try:
        while time.monotonic() < deadline:
            try:
                item = items.get(timeout=min(1.0, max(0.05, deadline - time.monotonic())))
            except queue.Empty:
                continue
            if predicate(item):
                return item
            skipped.append(item)
        raise SystemExit(f"Timed out waiting for correlated {description}")
    finally:
        for item in skipped:
            items.put(item)


def _safe_failed_event(event: Mapping[str, Any]) -> dict[str, Any]:
    safe_keys = (
        "id",
        "event",
        "status",
        "error",
        "message",
        "created_at",
        "updated_at",
        "attempts",
        "last_attempt_at",
    )
    return {key: event.get(key) for key in safe_keys if event.get(key) is not None}


def main() -> int:
    args = _parser().parse_args()
    _require_isolated_url(args.database_url)
    if os.getenv("GSN_REVOLUT_SANDBOX_ENABLED", "0").strip().lower() not in {"1", "true", "yes", "on"}:
        raise SystemExit("Set GSN_REVOLUT_SANDBOX_ENABLED=1 in this local shell only")
    if os.getenv("GSN_PAYMENT_OPERATIONS_ENABLED", "0").strip().lower() not in {"1", "true", "yes", "on"}:
        raise SystemExit("Set GSN_PAYMENT_OPERATIONS_ENABLED=1 in this isolated local shell only")
    # This runner proves provider callbacks, not the separate missed-event
    # recovery path. Keep the process-local application recovery loop off.
    os.environ["GSN_ENABLE_REVOLUT_SANDBOX_WEBHOOK_RECOVERY_LOOP"] = "0"
    cloudflared = shutil.which(args.cloudflared_path) or (args.cloudflared_path if Path(args.cloudflared_path).exists() else None)
    if not cloudflared:
        raise SystemExit("cloudflared is required. Install the Cloudflare CLI locally, then rerun this command.")

    backend_root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "gmfn_backend"))
    repository_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    sys.path.insert(0, repository_root)
    sys.path.insert(0, backend_root)
    os.environ["DATABASE_URL"] = args.database_url
    from app.db.bank_models import BankEvent, ExpectedPayment
    from app.db.database import SessionLocal
    from app.db.pipeline_credit_models import PipelineCreditAccount
    from app.services.pipeline_credit_service import pipeline_credit_balance
    from app.services.revolut_sandbox_service import RevolutSandboxClient, create_revolut_sandbox_acquisition_instruction
    from tools.revolut_sandbox_pipeline_credit_acceptance import (
        _account_name,
        _find_pack,
        _prepare_database,
    )

    if args.prepare:
        pack_id = _prepare_database(
            args.database_url,
            backend_root,
            user_id=args.user_id,
            clan_id=args.clan_id,
            service_code=args.service_code,
        )
    else:
        pack_id = None

    api_key = _read_key(args.clipboard_key)
    client = RevolutSandboxClient(api_key)
    accounts = [account for account in client.list_accounts() if account.currency == "GBP" and account.state in {"active", "enabled", "open"}]
    if not accounts:
        raise SystemExit("No active GBP Revolut Sandbox account was returned")
    print("Active Revolut Sandbox GBP accounts:")
    for index, account in enumerate(accounts, start=1):
        print(f"[{index}] {_account_name(account)} | {account.account_id} | GBP | {account.state}")
    try:
        selected = accounts[int(input("Choose the account number for this isolated £1 receipt: ").strip()) - 1]
    except (ValueError, IndexError) as exc:
        raise SystemExit("Choose one of the numbered active GBP Sandbox accounts") from exc
    account = client.designated_gbp_account(selected.account_id)
    server = _WebhookServer(("127.0.0.1", 0), _WebhookState(api_key=api_key, signing_secret=""))
    listener = threading.Thread(target=server.serve_forever, name="gsn-sandbox-webhook", daemon=True)
    listener.start()
    tunnel: Optional[subprocess.Popen[str]] = None
    webhook_id = ""
    failed_event_diagnostics: list[dict[str, Any]] = []
    try:
        tunnel = subprocess.Popen(
            [cloudflared, "tunnel", "--url", f"http://127.0.0.1:{server.server_port}", "--no-autoupdate"],
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
        )
        tunnel_url = _tunnel_url(tunnel, args.tunnel_timeout_seconds)
        callback_url = f"{tunnel_url}{WEBHOOK_PATH}"
        _wait_for_tunnel_readiness(tunnel_url, timeout_seconds=300)
        registration = client.create_transaction_webhook(webhook_url=callback_url)
        registration_body = registration.get("webhook") if isinstance(registration.get("webhook"), Mapping) else registration
        webhook_id = str(registration_body.get("id") or registration_body.get("webhook_id") or "").strip()
        signing_secret = str(registration_body.get("signing_secret") or registration_body.get("secret") or "").strip()
        if not webhook_id or not signing_secret:
            raise SystemExit("Revolut did not return a webhook ID and signing secret; refusing to continue")
        server.state.signing_secret = signing_secret
        active_registration = next(
            (
                item
                for item in client.list_webhooks()
                if str(item.get("id") or item.get("webhook_id") or "").strip() == webhook_id
            ),
            None,
        )
        if not isinstance(active_registration, Mapping):
            raise SystemExit("The registered Sandbox webhook was not visible in the active webhook list")
        registered_status = str(active_registration.get("status") or "active").strip().lower()
        if registered_status in {"inactive", "disabled", "deleted", "failed"}:
            raise SystemExit(f"The registered Sandbox webhook is not active: {registered_status}")
        if str(active_registration.get("url") or "").strip() != callback_url:
            raise SystemExit("The active Sandbox webhook URL does not match the temporary callback")
        registered_events = set(active_registration.get("events") or [])
        if registered_events != {"TransactionCreated", "TransactionStateChanged"}:
            raise SystemExit("The active Sandbox webhook event scope is not the two approved transaction events")
        print(
            _safe_json(
                {
                    "callback_url": callback_url,
                    "webhook_id": webhook_id,
                    "registration_active": True,
                    "events": sorted(registered_events),
                    "recovery_polling_enabled": False,
                    "signing_secret_stored_in_memory": True,
                }
            )
        )

        callback_get_status = _request_status(callback_url)
        unrelated_route_status = _request_status(f"{tunnel_url}/not-the-gsn-webhook")
        probe_callback_id = f"probe-{os.urandom(8).hex()}"
        probe_status, probe_response = _post_signed(
            callback_url,
            {"event": "GSNAcceptanceProbe", "data": {}},
            signing_secret,
            callback_id=probe_callback_id,
        )
        probe_result = _take_matching(
            server.state.results,
            lambda item: item.get("callback_id") == probe_callback_id,
            timeout=15,
            description="signed HTTPS callback probe",
        )
        probe_observation = _take_matching(
            server.state.callback_posts,
            lambda item: item.get("callback_id") == probe_callback_id,
            timeout=15,
            description="signed HTTPS callback diagnostic",
        )
        if callback_get_status != 404 or unrelated_route_status != 404:
            raise SystemExit("The temporary tunnel exposed a route other than the narrow webhook listener")
        if (
            probe_status != 200
            or probe_result.get("reason") != "unsupported_event"
            or probe_observation.get("http_status") != 200
        ):
            raise SystemExit("The signed HTTPS callback probe did not return the expected ignored result")
        invalid_callback_id = f"invalid-signature-{os.urandom(8).hex()}"
        invalid_status, invalid_response = _post_signed(
            callback_url,
            {"event": "GSNAcceptanceProbe", "data": {}},
            signing_secret,
            callback_id=invalid_callback_id,
            signature_override="v1=invalid",
        )
        invalid_observation = _take_matching(
            server.state.callback_posts,
            lambda item: item.get("callback_id") == invalid_callback_id,
            timeout=15,
            description="invalid-signature callback diagnostic",
        )
        if invalid_status != 401 or invalid_observation.get("http_status") != 401:
            raise SystemExit("The invalid-signature callback was not recorded with HTTP 401")
        print(
            _safe_json(
                {
                    "callback_probe": {
                        "post_status": probe_status,
                        "processor_result": probe_result,
                        "response": probe_response,
                        "diagnostic": probe_observation,
                    },
                    "invalid_signature_probe": {
                        "post_status": invalid_status,
                        "response": invalid_response,
                        "diagnostic": invalid_observation,
                    },
                    "callback_get_status": callback_get_status,
                    "unrelated_route_status": unrelated_route_status,
                }
            )
        )

        with SessionLocal() as db:
            pack = _find_pack(db, pack_id)
            if pack is None:
                raise SystemExit("No eligible £1/50-PC acquisition pack exists in this isolated database")
            order = create_revolut_sandbox_acquisition_instruction(
                db,
                purchaser_user_id=args.user_id,
                clan_id=args.clan_id,
                pack_version_id=int(pack.id),
                account_id=account.account_id,
                idempotency_key=f"revolut-webhook-local-{args.user_id}-{int(pack.id)}-{int(time.time())}",
            )
            expected = db.get(ExpectedPayment, int(order.expected_payment_id))
            if expected is None:
                raise SystemExit("The GSN acquisition order has no expected payment")
            reference = expected.reference_display
            expected_id = int(expected.id)
            print(_safe_json({"order_id": int(order.id), "reference": reference, "amount": "1.00", "currency": "GBP"}))

        created = client.top_up(
            account_id=account.account_id,
            amount=Decimal("1.00"),
            currency="GBP",
            reference=reference,
            state="completed",
        )
        transaction_id = str(created.get("id") or created.get("transaction_id") or "").strip()
        if not transaction_id:
            raise SystemExit("Sandbox top-up returned no transaction ID")
        print(_safe_json({"provider_top_up_requested": True, "transaction_id": transaction_id, "requested_at": _utc_now()}))

        delivery_started_at = _utc_now()
        delivery_started = time.monotonic()
        deadline = delivery_started + max(15, int(args.webhook_timeout_seconds))
        first_result: Optional[dict[str, Any]] = None
        last_result: Optional[dict[str, Any]] = None
        while time.monotonic() < deadline:
            try:
                candidate = server.state.results.get(timeout=1)
            except queue.Empty:
                continue
            if candidate.get("transaction_id") == transaction_id:
                last_result = candidate
                if candidate.get("status") == "credited":
                    first_result = candidate
                    break
        if first_result is None:
            grace_started_at = _utc_now()
            grace_started = time.monotonic()
            failed_event_diagnostics = [
                _safe_failed_event(item)
                for item in client.list_failed_webhook_events(webhook_id)
            ]
            print(
                _safe_json(
                    {
                        "initial_delivery_timeout": True,
                        "delivery_started_at": delivery_started_at,
                        "grace_started_at": grace_started_at,
                        "failed_event_diagnostics": failed_event_diagnostics,
                    }
                )
            )
            grace_deadline = grace_started + max(2100, int(args.delivery_grace_seconds))
            while time.monotonic() < grace_deadline:
                try:
                    candidate = server.state.results.get(timeout=1)
                except queue.Empty:
                    continue
                if candidate.get("transaction_id") == transaction_id:
                    last_result = candidate
                    if candidate.get("status") == "credited":
                        first_result = candidate
                        break
        if first_result is None or first_result.get("status") != "credited":
            raise SystemExit(
                "Revolut did not deliver a credited callback within the initial timeout plus 35-minute grace: "
                f"{last_result or 'no callback'}"
            )
        print(_safe_json({"webhook_delivery": first_result}))

        duplicate_callback_id = f"duplicate-{os.urandom(8).hex()}"
        duplicate_status, duplicate_response = _post_signed(
            callback_url,
            {"event": "TransactionStateChanged", "data": {"id": transaction_id}},
            signing_secret,
            callback_id=duplicate_callback_id,
        )
        duplicate_result = _take_matching(
            server.state.results,
            lambda item: item.get("callback_id") == duplicate_callback_id
            and item.get("transaction_id") == transaction_id,
            timeout=15,
            description="duplicate callback result",
        )
        duplicate_observation = _take_matching(
            server.state.callback_posts,
            lambda item: item.get("callback_id") == duplicate_callback_id,
            timeout=15,
            description="duplicate callback diagnostic",
        )
        print(
            _safe_json(
                {
                    "duplicate_delivery_status": duplicate_status,
                    "duplicate_delivery": duplicate_response,
                    "duplicate_processing": duplicate_result,
                    "duplicate_diagnostic": duplicate_observation,
                }
            )
        )
        if duplicate_result.get("reason") != "duplicate_provider_transaction":
            raise SystemExit("Duplicate webhook did not fail closed")

        with SessionLocal() as db:
            account_row = db.query(PipelineCreditAccount).filter_by(account_key=f"customer_service:user:{args.user_id}").one()
            balance = pipeline_credit_balance(db, account_id=int(account_row.id))
            from app.db.pipeline_credit_models import PipelineCreditAcquisitionOrder, PipelineCreditLedgerEntry

            order = (
                db.query(PipelineCreditAcquisitionOrder)
                .filter(PipelineCreditAcquisitionOrder.expected_payment_id == expected_id)
                .one()
            )
            allocation_entries = (
                db.query(PipelineCreditLedgerEntry)
                .filter(PipelineCreditLedgerEntry.workflow_key == "pipeline_credit.acquisition.bank_confirmed")
                .filter(PipelineCreditLedgerEntry.reference_id == str(order.id))
                .all()
            )
            expected_row = db.get(ExpectedPayment, expected_id)
            bank_event = db.get(BankEvent, int(expected_row.bank_event_id)) if expected_row and expected_row.bank_event_id else None
            if expected_row is None or bank_event is None:
                raise SystemExit("The expected payment is not linked to its canonical bank event")
            event_meta = json.loads(bank_event.meta_json or "{}")
            destination = event_meta.get("destination") if isinstance(event_meta, dict) else {}
            if not isinstance(destination, Mapping):
                destination = {}
            exact_bank_event = {
                "id": int(bank_event.id),
                "source_type": bank_event.source_type,
                "bank_txn_id": bank_event.bank_txn_id,
                "expected_payment_id": bank_event.expected_payment_id,
                "account_id": destination.get("account_number"),
                "amount": f"{Decimal(str(bank_event.amount)):.2f}",
                "currency": bank_event.currency,
                "reference": bank_event.reference_normalized,
                "status": bank_event.status,
                "canonical": bool(bank_event.canonical),
            }
            exact_ledger_entry = {
                "id": int(allocation_entries[0].id) if allocation_entries else None,
                "workflow_key": allocation_entries[0].workflow_key if allocation_entries else None,
                "credit_amount": (
                    f"{Decimal(str(allocation_entries[0].credit_amount)):.2f}"
                    if allocation_entries
                    else None
                ),
            }
            if (
                expected_row.status != "confirmed"
                or Decimal(str(expected_row.paid_amount)) != Decimal("1.00")
                or Decimal(str(expected_row.remaining_amount)) != Decimal("0.00")
                or order.bank_event_id != bank_event.id
                or bank_event.source_type != "webhook_api"
                or bank_event.bank_txn_id != transaction_id
                or bank_event.expected_payment_id != expected_id
                or destination.get("account_number") != account.account_id
                or Decimal(str(bank_event.amount)) != Decimal("1.00")
                or bank_event.currency != "GBP"
                or bank_event.reference_normalized != expected_row.reference_normalized
                or bank_event.status != "confirmed"
                or not bank_event.canonical
            ):
                raise SystemExit(f"Exact bank event binding failed: {exact_bank_event}")
            if (
                len(allocation_entries) != 1
                or allocation_entries[0].id != order.allocation_ledger_entry_id
                or allocation_entries[0].workflow_key != "pipeline_credit.acquisition.bank_confirmed"
                or Decimal(str(allocation_entries[0].credit_amount)) != Decimal("50.00")
            ):
                raise SystemExit("The bank event is not linked to exactly one allocation ledger entry")
            print(
                _safe_json(
                    {
                        "expected_payment_id": expected_id,
                        "credited_pc": str(balance),
                        "allocation_status": order.status,
                        "allocation_ledger_entries": len(allocation_entries),
                        "bank_event": exact_bank_event,
                        "linked_ledger_entry": exact_ledger_entry,
                        "ledger_entry_created_at": (
                            allocation_entries[0].created_at.isoformat()
                            if allocation_entries
                            else None
                        ),
                        "ledger_commit_observed_at": _utc_now(),
                        "callback_processing_latency_ms": first_result.get("confirmed_to_wallet_credit_ms"),
                    }
                )
            )
            if Decimal(str(balance)) != Decimal("50.00") or order.status != "allocated" or len(allocation_entries) != 1:
                raise SystemExit("Expected exactly one allocated 50 UK PC ledger entry after the first valid webhook")
        return 0
    finally:
        if webhook_id:
            try:
                failed_event_diagnostics = [
                    _safe_failed_event(item)
                    for item in client.list_failed_webhook_events(webhook_id)
                ]
                print(_safe_json({"failed_event_diagnostics_before_cleanup": failed_event_diagnostics}))
            except Exception as exc:
                print(_safe_json({"failed_event_diagnostics_before_cleanup": "unavailable", "error_type": type(exc).__name__}))
        if webhook_id:
            try:
                client.delete_webhook(webhook_id)
                print(_safe_json({"temporary_webhook_removed": True, "webhook_id": webhook_id}))
            except Exception:
                print(_safe_json({"temporary_webhook_removed": False, "webhook_id": webhook_id}))
        server.shutdown()
        server.server_close()
        if tunnel is not None:
            tunnel.terminate()
            try:
                tunnel.wait(timeout=10)
            except subprocess.TimeoutExpired:
                tunnel.kill()


if __name__ == "__main__":
    raise SystemExit(main())
