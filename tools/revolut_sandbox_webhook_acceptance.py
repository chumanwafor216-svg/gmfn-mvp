"""Run one real Revolut Sandbox webhook-to-PC acceptance locally.

Only a narrow stdlib HTTP listener is exposed through a Cloudflare Quick
Tunnel. Every path except the existing Sandbox webhook path returns 404; the
full GSN application is never started or exposed. Provider credentials and the
webhook signing secret remain process-local and are never printed or saved.
"""

from __future__ import annotations

import argparse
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

    def do_GET(self) -> None:
        self._reply(404, {"detail": "not found"})

    def do_POST(self) -> None:
        if self.path != WEBHOOK_PATH:
            self._reply(404, {"detail": "not found"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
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
            self._reply(401, {"detail": "invalid signature"})
            return
        try:
            payload = json.loads(raw_body.decode("utf-8"))
            if not isinstance(payload, Mapping):
                raise ValueError("payload is not an object")
            from app.db.database import SessionLocal
            from app.services.revolut_sandbox_webhook_service import (
                process_revolut_sandbox_webhook_event,
            )

            with SessionLocal() as db:
                result = process_revolut_sandbox_webhook_event(
                    db,
                    payload=payload,
                    client=RevolutSandboxClient(self.server.state.api_key),
                )
            self.server.state.results.put(dict(result))
            self._reply(200, {"ok": True, "status": result.get("status")})
        except (ValueError, RevolutSandboxError) as exc:
            self._reply(400 if isinstance(exc, ValueError) else 503, {"detail": str(exc)})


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


def _post_duplicate(local_port: int, payload: Mapping[str, Any], secret: str) -> dict[str, Any]:
    raw_body = _safe_json(payload).encode("utf-8")
    timestamp = str(int(time.time() * 1000))
    request = urllib.request.Request(
        f"http://127.0.0.1:{local_port}{WEBHOOK_PATH}",
        data=raw_body,
        headers={
            "Content-Type": "application/json",
            "Revolut-Request-Timestamp": timestamp,
            "Revolut-Signature": _signature(raw_body, timestamp, secret),
        },
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=15) as response:
        return json.loads(response.read().decode("utf-8"))


def main() -> int:
    args = _parser().parse_args()
    _require_isolated_url(args.database_url)
    if os.getenv("GSN_REVOLUT_SANDBOX_ENABLED", "0").strip().lower() not in {"1", "true", "yes", "on"}:
        raise SystemExit("Set GSN_REVOLUT_SANDBOX_ENABLED=1 in this local shell only")
    if os.getenv("GSN_PAYMENT_OPERATIONS_ENABLED", "0").strip().lower() not in {"1", "true", "yes", "on"}:
        raise SystemExit("Set GSN_PAYMENT_OPERATIONS_ENABLED=1 in this isolated local shell only")
    cloudflared = shutil.which(args.cloudflared_path) or (args.cloudflared_path if Path(args.cloudflared_path).exists() else None)
    if not cloudflared:
        raise SystemExit("cloudflared is required. Install the Cloudflare CLI locally, then rerun this command.")

    backend_root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "gmfn_backend"))
    repository_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    sys.path.insert(0, repository_root)
    sys.path.insert(0, backend_root)
    os.environ["DATABASE_URL"] = args.database_url
    from app.db.bank_models import ExpectedPayment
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
        registration = client.create_transaction_webhook(webhook_url=callback_url)
        registration_body = registration.get("webhook") if isinstance(registration.get("webhook"), Mapping) else registration
        webhook_id = str(registration_body.get("id") or registration_body.get("webhook_id") or "").strip()
        signing_secret = str(registration_body.get("signing_secret") or registration_body.get("secret") or "").strip()
        if not webhook_id or not signing_secret:
            raise SystemExit("Revolut did not return a webhook ID and signing secret; refusing to continue")
        server.state.signing_secret = signing_secret
        print(_safe_json({"callback_url": callback_url, "webhook_id": webhook_id, "events": ["TransactionCreated", "TransactionStateChanged"], "signing_secret_stored_in_memory": True}))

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
        print(_safe_json({"provider_top_up_requested": True, "transaction_id": transaction_id}))

        deadline = time.monotonic() + max(15, int(args.webhook_timeout_seconds))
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
        if first_result is None or first_result.get("status") != "credited":
            raise SystemExit(f"Revolut did not deliver a credited callback within the timeout: {last_result or 'no callback'}")
        print(_safe_json({"webhook_delivery": first_result}))

        duplicate_response = _post_duplicate(
            server.server_port,
            {"event": "TransactionStateChanged", "data": {"id": transaction_id}},
            signing_secret,
        )
        duplicate_result = server.state.results.get(timeout=15)
        print(_safe_json({"duplicate_delivery": duplicate_response, "duplicate_processing": duplicate_result}))
        if duplicate_result.get("reason") != "duplicate_provider_transaction":
            raise SystemExit("Duplicate webhook did not fail closed")

        with SessionLocal() as db:
            account_row = db.query(PipelineCreditAccount).filter_by(account_key=f"customer_service:user:{args.user_id}").one()
            balance = pipeline_credit_balance(db, account_id=int(account_row.id))
            print(_safe_json({"expected_payment_id": expected_id, "credited_pc": str(balance), "latency_ms": first_result.get("confirmed_to_wallet_credit_ms")}))
            if Decimal(str(balance)) != Decimal("50.00"):
                raise SystemExit("Expected exactly 50 UK PC after the first valid webhook")
        return 0
    finally:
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
