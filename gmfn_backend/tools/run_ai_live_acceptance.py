from __future__ import annotations

import argparse
import json
import mimetypes
import os
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx
from alembic import command
from alembic.config import Config
from sqlalchemy import text


TEXT_INPUT_USD_PER_MILLION = 2.0
TEXT_OUTPUT_USD_PER_MILLION = 10.0
TRANSCRIPTION_USD_PER_MINUTE = 0.0045
MAX_PROVIDER_SUBMISSIONS = 4


def _arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Run bounded GSN live-provider acceptance without production data."
    )
    parser.add_argument("--audio", required=True, type=Path)
    parser.add_argument("--database", required=True, type=Path)
    parser.add_argument("--result", required=True, type=Path)
    parser.add_argument("--budget-usd", type=float, default=1.0)
    parser.add_argument("--text-model", default="gpt-6.2-sol")
    parser.add_argument("--transcription-model", default="gpt-transcribe")
    parser.add_argument("--audio-seconds", type=float)
    return parser.parse_args()


def _require_safe_temporary_path(path: Path, *, label: str) -> Path:
    resolved = path.expanduser().resolve()
    allowed_roots = {
        Path(tempfile.gettempdir()).resolve(),
        Path("C:/tmp").resolve(),
    }
    if not any(resolved == root or root in resolved.parents for root in allowed_roots):
        raise RuntimeError(f"{label} must stay inside an approved temporary directory.")
    return resolved


def _probe_audio_seconds(audio_path: Path) -> float:
    completed = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(audio_path),
        ],
        check=True,
        capture_output=True,
        text=True,
    )
    duration = float(completed.stdout.strip())
    if duration <= 0:
        raise RuntimeError("The supplied audio duration is not positive.")
    return duration


def _configure_environment(args: argparse.Namespace, database_path: Path) -> None:
    if not str(os.getenv("GMFN_AI_OPENAI_API_KEY", "") or "").strip():
        raise RuntimeError("GMFN_AI_OPENAI_API_KEY is missing from this process.")
    os.environ.update(
        {
            "DATABASE_URL": f"sqlite:///{database_path.as_posix()}",
            "GMFN_AI_ASSISTANCE_ENABLED": "1",
            "GMFN_AI_SHOP_UPDATE_ENABLED": "1",
            "GMFN_AI_GUIDANCE_ENABLED": "1",
            "GMFN_AI_SPOTLIGHT_COACHING_ENABLED": "1",
            "GMFN_AI_TRANSCRIPTION_ENABLED": "1",
            "GMFN_AI_REAL_PROVIDER_ENABLED": "1",
            "GMFN_AI_WRITING_PROVIDER": "openai_responses",
            "GMFN_AI_GUIDANCE_PROVIDER": "openai_responses",
            "GMFN_AI_SPOTLIGHT_COACHING_PROVIDER": "openai_responses",
            "GMFN_AI_TRANSCRIPTION_PROVIDER": "openai_transcriptions",
            "GMFN_AI_OPENAI_MODEL": args.text_model,
            "GMFN_AI_OPENAI_TRANSCRIPTION_MODEL": args.transcription_model,
            "GMFN_AI_MEMBER_DAILY_LIMIT": str(MAX_PROVIDER_SUBMISSIONS),
            "GMFN_AI_GLOBAL_DAILY_LIMIT": str(MAX_PROVIDER_SUBMISSIONS),
            "GMFN_AI_TOTAL_PILOT_LIMIT": str(MAX_PROVIDER_SUBMISSIONS),
            "GMFN_AI_PILOT_PERIOD_KEY": "founder-live-20261129",
            "GMFN_AI_PROVIDER_MAX_SUBMISSIONS": "1",
            "GMFN_AI_TRANSCRIPTION_MAX_SUBMISSIONS": "1",
            "GMFN_AI_MAX_INPUT_TOKENS": "2000",
            "GMFN_AI_MAX_OUTPUT_TOKENS": "300",
            "GMFN_AI_PROVIDER_TIMEOUT_SECONDS": "30",
            "GMFN_AI_TRANSCRIPTION_TIMEOUT_SECONDS": "30",
            "GMFN_AI_TRANSCRIPTION_MAX_SECONDS": "30",
        }
    )


class CapturingClient:
    def __init__(self) -> None:
        self._client = httpx.Client()
        self.calls: list[dict[str, Any]] = []

    def post(self, url: str, **kwargs: Any) -> httpx.Response:
        started = time.perf_counter()
        response = self._client.post(url, **kwargs)
        elapsed_ms = round((time.perf_counter() - started) * 1000, 1)
        try:
            payload = response.json()
        except ValueError:
            payload = None
        usage = payload.get("usage") if isinstance(payload, dict) else None
        self.calls.append(
            {
                "endpoint": str(url).split("/v1/")[-1],
                "status_code": response.status_code,
                "latency_ms": elapsed_ms,
                "provider_request_id": response.headers.get("x-request-id"),
                "usage": usage if isinstance(usage, dict) else None,
                "error_type": (
                    payload.get("error", {}).get("type")
                    if isinstance(payload, dict)
                    and isinstance(payload.get("error"), dict)
                    else None
                ),
            }
        )
        return response

    def close(self) -> None:
        self._client.close()


def _run_migrations(backend_root: Path, database_url: str) -> None:
    config = Config(str(backend_root / "alembic.ini"))
    config.set_main_option("script_location", str(backend_root / "alembic"))
    config.set_main_option("sqlalchemy.url", database_url)
    command.upgrade(config, "head")


def _seed_isolated_owner(engine: Any) -> None:
    with engine.begin() as connection:
        connection.execute(
            text(
                """
                INSERT INTO users (id, email, hashed_password, role, gmfn_id)
                VALUES (1, 'live-ai-owner@example.test', 'disabled', 'user', 'GSN-U-LIVE-AI')
                """
            )
        )
        connection.execute(
            text(
                """
                INSERT INTO clans (
                    id, name, invite_code, community_code, status, invite_uses, created_at
                ) VALUES (
                    1, 'Live AI Isolated Community', 'disabled-live-ai',
                    'GSN-C-LIVE-AI', 'active', 0, CURRENT_TIMESTAMP
                )
                """
            )
        )
        connection.execute(
            text(
                """
                INSERT INTO clan_memberships (
                    id, clan_id, user_id, role, personal_pool_balance
                ) VALUES (1, 1, 1, 'user', 0)
                """
            )
        )
        connection.execute(
            text(
                """
                INSERT INTO marketplace_shops (
                    id, clan_id, owner_user_id, shop_name, description, is_active, created_at
                ) VALUES (
                    101, 1, 1, 'Live AI Isolated Shop',
                    'Non-production provider acceptance', 1, CURRENT_TIMESTAMP
                )
                """
            )
        )


def _usage_cost(calls: list[dict[str, Any]], duration_seconds: float) -> dict[str, Any]:
    input_tokens = 0
    output_tokens = 0
    for call in calls:
        usage = call.get("usage") or {}
        input_tokens += int(usage.get("input_tokens") or usage.get("prompt_tokens") or 0)
        output_tokens += int(
            usage.get("output_tokens") or usage.get("completion_tokens") or 0
        )
    text_cost = (
        input_tokens * TEXT_INPUT_USD_PER_MILLION
        + output_tokens * TEXT_OUTPUT_USD_PER_MILLION
    ) / 1_000_000
    transcription_cost = (duration_seconds / 60) * TRANSCRIPTION_USD_PER_MINUTE
    return {
        "input_tokens_reported": input_tokens,
        "output_tokens_reported": output_tokens,
        "text_cost_usd_from_reported_tokens": round(text_cost, 8),
        "transcription_cost_usd_from_audio_duration": round(transcription_cost, 8),
        "calculated_total_usd": round(text_cost + transcription_cost, 8),
        "pricing_basis": {
            "text_input_usd_per_million": TEXT_INPUT_USD_PER_MILLION,
            "text_output_usd_per_million": TEXT_OUTPUT_USD_PER_MILLION,
            "transcription_usd_per_minute": TRANSCRIPTION_USD_PER_MINUTE,
        },
    }


def main() -> int:
    args = _arguments()
    backend_root = Path(__file__).resolve().parents[1]
    database_path = _require_safe_temporary_path(args.database, label="Database")
    result_path = _require_safe_temporary_path(args.result, label="Result")
    audio_path = args.audio.expanduser().resolve()
    if not audio_path.is_file():
        raise RuntimeError(f"Audio file not found: {audio_path}")
    if database_path.exists():
        raise RuntimeError("Refusing to reuse an existing acceptance database.")
    database_path.parent.mkdir(parents=True, exist_ok=True)
    result_path.parent.mkdir(parents=True, exist_ok=True)
    duration_seconds = args.audio_seconds or _probe_audio_seconds(audio_path)
    if duration_seconds > 30:
        raise RuntimeError("The voice sample exceeds the 30-second pilot ceiling.")
    conservative_max_usd = (
        3
        * (
            2000 * TEXT_INPUT_USD_PER_MILLION
            + 300 * TEXT_OUTPUT_USD_PER_MILLION
        )
        / 1_000_000
        + (duration_seconds / 60) * TRANSCRIPTION_USD_PER_MINUTE
    )
    if args.budget_usd <= 0 or conservative_max_usd > args.budget_usd:
        raise RuntimeError(
            "Configured request ceilings do not fit inside the authorised budget."
        )
    _configure_environment(args, database_path)

    sys.path.insert(0, str(backend_root))
    from app.db.database import SessionLocal, engine
    from app.services.ai_writing_assistance_service import (
        OpenAIResponsesWritingProvider,
        OpenAITranscriptionAssistanceProvider,
        SHOP_UPDATE_REWRITE_INSTRUCTION,
        SPOTLIGHT_VALUE_COACHING_INSTRUCTION,
        request_shop_update_assistance,
        request_spotlight_transcription,
        request_spotlight_value_coaching,
    )

    _run_migrations(backend_root, os.environ["DATABASE_URL"])
    _seed_isolated_owner(engine)
    client = CapturingClient()
    started_at = datetime.now(timezone.utc)
    results: dict[str, Any] = {}
    try:
        with SessionLocal() as database:
            coaching_provider = OpenAIResponsesWritingProvider(
                http_client=client,
                instruction=SPOTLIGHT_VALUE_COACHING_INSTRUCTION,
            )
            results["spotlight_coaching"] = request_spotlight_value_coaching(
                database,
                user_id=1,
                clan_id=1,
                shop_id=101,
                client_request_id="live-spotlight-coaching-001",
                context_text=(
                    "Product: Mama Ada liquid soap\n"
                    "Saved product detail: For household cleaning\n"
                    "Current seller message: Mama Ada liquid soap. Price is GBP 15. "
                    "Ask about sizes.\n"
                    "Selected media type: video\n"
                    "Reviewed short wording: Mama Ada liquid soap: show it cleaning a "
                    "genuinely greasy cooking pot using a normal smartphone. Price is "
                    "GBP 15. Ask about sizes.\n"
                    "The selected media has not been inspected or verified by AI."
                ),
                provider=coaching_provider,
            )

            writing_provider = OpenAIResponsesWritingProvider(
                http_client=client,
                instruction=SHOP_UPDATE_REWRITE_INSTRUCTION,
            )
            results["advert_wording"] = request_shop_update_assistance(
                database,
                user_id=1,
                clan_id=1,
                shop_id=101,
                client_request_id="live-advert-wording-001",
                original_text=(
                    "Mama Ada liquid soap. Price is GBP 15. Ask about sizes. "
                    "No performance guarantee is offered."
                ),
                provider=writing_provider,
            )

            transcription_provider = OpenAITranscriptionAssistanceProvider(
                http_client=client
            )
            mime_type = mimetypes.guess_type(audio_path.name)[0] or "audio/mp4"
            if audio_path.suffix.lower() == ".m4a":
                mime_type = "audio/x-m4a"
            results["transcription"] = request_spotlight_transcription(
                database,
                user_id=1,
                clan_id=1,
                shop_id=101,
                client_request_id="live-transcription-001",
                audio_bytes=audio_path.read_bytes(),
                filename=audio_path.name,
                mime_type=mime_type,
                duration_seconds=duration_seconds,
                provider=transcription_provider,
            )

            original_model = os.environ["GMFN_AI_OPENAI_MODEL"]
            os.environ["GMFN_AI_OPENAI_MODEL"] = "gsn-invalid-model-live-acceptance"
            try:
                failure_provider = OpenAIResponsesWritingProvider(
                    http_client=client,
                    instruction=SHOP_UPDATE_REWRITE_INSTRUCTION,
                )
                results["provider_failure"] = request_shop_update_assistance(
                    database,
                    user_id=1,
                    clan_id=1,
                    shop_id=101,
                    client_request_id="live-provider-failure-001",
                    original_text="Fresh bread available after 4pm.",
                    provider=failure_provider,
                )
            finally:
                os.environ["GMFN_AI_OPENAI_MODEL"] = original_model

        with engine.begin() as connection:
            allowance_rows = [
                dict(row._mapping)
                for row in connection.execute(
                    text(
                        """
                        SELECT scope_type, scope_id, period_key, used_count, limit_count
                        FROM ai_assistance_allowances
                        ORDER BY scope_type, scope_id
                        """
                    )
                )
            ]
            attempt_rows = [
                dict(row._mapping)
                for row in connection.execute(
                    text(
                        """
                        SELECT feature_key, status, provider_key, provider_attempt_count,
                               rejection_code
                        FROM ai_assistance_attempts
                        ORDER BY id
                        """
                    )
                )
            ]
    finally:
        client.close()
        engine.dispose()

    cost = _usage_cost(client.calls, duration_seconds)
    if cost["calculated_total_usd"] > args.budget_usd:
        raise RuntimeError("Calculated provider usage exceeded the authorised budget.")
    report = {
        "started_at_utc": started_at.isoformat(),
        "completed_at_utc": datetime.now(timezone.utc).isoformat(),
        "production_data_used": False,
        "database": str(database_path),
        "audio": {
            "filename": audio_path.name,
            "duration_seconds": round(duration_seconds, 3),
            "bytes": audio_path.stat().st_size,
        },
        "models": {
            "text": args.text_model,
            "transcription": args.transcription_model,
        },
        "authorised_budget_usd": args.budget_usd,
        "conservative_max_usd_before_run": round(conservative_max_usd, 8),
        "provider_calls": client.calls,
        "results": results,
        "allowances": allowance_rows,
        "attempts": attempt_rows,
        "cost": cost,
        "public_activation_changed": False,
        "automatic_top_up_changed": False,
    }
    result_path.write_text(json.dumps(report, indent=2, default=str), encoding="utf-8")
    print(
        json.dumps(
            {
                "result_file": str(result_path),
                "provider_calls": len(client.calls),
                "calculated_total_usd": cost["calculated_total_usd"],
                "spotlight_status": results["spotlight_coaching"]["status"],
                "writing_status": results["advert_wording"]["status"],
                "transcription_status": results["transcription"]["status"],
                "failure_status": results["provider_failure"]["status"],
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
