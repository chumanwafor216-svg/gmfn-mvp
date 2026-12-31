from __future__ import annotations

import asyncio
import os
import time
import traceback
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import distinct
from sqlalchemy.orm import Session

from app.api.router import api_router
from app.db.database import Base, SessionLocal, engine

# IMPORTANT: ensure models are imported so SQLAlchemy sees them
import app.db.bank_models  # noqa: F401
import app.db.advertising_revenue_models  # noqa: F401
import app.db.entrepreneur_market_models  # noqa: F401
import app.db.identity_models  # noqa: F401
import app.db.models  # noqa: F401
import app.db.notification_models  # noqa: F401
import app.db.pipeline_credit_models  # noqa: F401
import app.db.digital_appreciation_models  # noqa: F401
import app.db.spotlight_commercial_models  # noqa: F401
import app.db.member_credit_models  # noqa: F401
import app.db.merchant_checkout_models  # noqa: F401
import app.db.pipeline_credit_acquisition_payment_models  # noqa: F401
import app.db.verification_models  # noqa: F401
import app.db.social_publication_models  # noqa: F401

from app.db.bank_models import BankEvent
from app.core.runtime_memory import (
    log_runtime_event,
    request_finished,
    request_started,
    should_log_request,
)
from app.services.demand_audio_service import (
    PRIVATE_COMMUNITY_NOTICE_VOICE_DIRECTORY,
    PRIVATE_DEMAND_AUDIO_DIRECTORY,
    PRIVATE_SHOP_VOICE_DIRECTORY,
)
from app.services.demand_media_service import (
    compact_expired_recorded_inspection_media,
    notify_expiring_recorded_inspections,
)
from app.services.marketplace_media_cleanup_service import (
    process_marketplace_media_deletion_tasks,
)
from app.services.reconciliation_service import reconcile_batch
from app.services.spotlight_retention_service import compact_expired_spotlight_payloads
from app.services.public_guest_continuity_service import purge_expired_guest_continuity
from app.services.whatsapp_notification_service import dispatch_due_whatsapp_fallbacks
from app.services.social_publication_service import dispatch_due_social_publications_once
from app.services.pipeline_credit_commerce_service import ensure_scoped_vault_pilot_service
from app.services.storage_retention_service import expire_storage_leases
from app.services.revolut_sandbox_service import RevolutSandboxClient
from app.services.revolut_sandbox_webhook_service import (
    recover_revolut_sandbox_pipeline_credit_payments,
    sandbox_webhook_enabled,
)

from app.services.spotlight_commercial_service import (
    reconcile_due_bookings,
    spotlight_commercial_enabled,
)


def _truthy(value: str | None) -> bool:
    if value is None:
        return False
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _dev_mode() -> bool:
    return _truthy(os.getenv("GMFN_DEV_MODE"))


def _auto_create_schema() -> bool:
    raw = os.getenv("GMFN_AUTO_CREATE_SCHEMA")
    if raw is not None and str(raw).strip() != "":
        return _truthy(raw)
    return _dev_mode()


def _configure_vault_pilot_service() -> None:
    if not _truthy(os.getenv("GSN_VAULT_PILOT_ENABLED")):
        return
    db = SessionLocal()
    try:
        configured = ensure_scoped_vault_pilot_service(
            db,
            shop_id=4,
            owner_user_id=13,
        )
        log_runtime_event(
            "vault_pilot_service_configuration",
            configured=configured,
            shop_id=4,
            owner_user_id=13,
            released_positions=1,
            hosting_days=30,
            nominal_credit_cost="20.00",
            pilot_credit_deduction="0.00",
        )
    except Exception:
        db.rollback()
        print("[GSN Vault pilot] service configuration failed")
        print(traceback.format_exc())
    finally:
        db.close()


def _reconciliation_loop_enabled() -> bool:
    raw = os.getenv("GMFN_ENABLE_RECONCILIATION_LOOP")
    if raw is not None and str(raw).strip() != "":
        return _truthy(raw)
    return False


def _spotlight_retention_loop_enabled() -> bool:
    raw = os.getenv("GSN_ENABLE_SPOTLIGHT_RETENTION_LOOP")
    if raw is not None and str(raw).strip() != "":
        return _truthy(raw)
    return False


def _recorded_inspection_retention_enabled() -> bool:
    return _truthy(os.getenv("GMFN_RECORDED_PRODUCT_INSPECTION_ENABLED"))


def _public_guest_continuity_retention_enabled() -> bool:
    return _truthy(os.getenv("GSN_PUBLIC_GUEST_CONTINUITY_RETENTION_ENABLED"))


def _retention_scheduler_enabled() -> bool:
    """Use one existing scheduler while keeping cleanup domains independent."""

    return (
        _spotlight_retention_loop_enabled()
        or _recorded_inspection_retention_enabled()
        or _public_guest_continuity_retention_enabled()
    )


def _whatsapp_fallback_loop_enabled() -> bool:
    return _truthy(os.getenv("GSN_ENABLE_WHATSAPP_FALLBACK_LOOP"))


def _social_publication_loop_enabled() -> bool:
    return _truthy(os.getenv("GSN_ENABLE_SOCIAL_PUBLICATION_LOOP"))


def _revolut_sandbox_webhook_loop_enabled() -> bool:
    return sandbox_webhook_enabled() and _truthy(
        os.getenv("GSN_ENABLE_REVOLUT_SANDBOX_WEBHOOK_RECOVERY_LOOP")
    )


def _revolut_sandbox_webhook_interval_seconds() -> int:
    return _bounded_env_int(
        "GSN_REVOLUT_SANDBOX_WEBHOOK_RECOVERY_INTERVAL_SECONDS",
        default=30,
        minimum=10,
        maximum=3600,
    )


def _whatsapp_fallback_interval_seconds() -> int:
    return _bounded_env_int(
        "GSN_WHATSAPP_FALLBACK_INTERVAL_SECONDS",
        default=30,
        minimum=10,
        maximum=3600,
    )


def _spotlight_commercial_reconciliation_loop_enabled() -> bool:
    return spotlight_commercial_enabled()


def _spotlight_retention_interval_seconds() -> int:
    raw = str(os.getenv("GSN_SPOTLIGHT_RETENTION_INTERVAL_SECONDS", "3600") or "").strip()
    try:
        parsed = int(raw)
    except ValueError:
        parsed = 3600
    return max(300, min(parsed, 86400))


def _bounded_env_int(name: str, *, default: int, minimum: int, maximum: int) -> int:
    raw = str(os.getenv(name, str(default)) or "").strip()
    try:
        parsed = int(raw)
    except ValueError:
        parsed = default
    return max(minimum, min(parsed, maximum))


def _spotlight_retention_startup_delay_seconds() -> int:
    return _bounded_env_int(
        "GSN_SPOTLIGHT_RETENTION_STARTUP_DELAY_SECONDS",
        default=300,
        minimum=30,
        maximum=3600,
    )


def _spotlight_retention_batch_size() -> int:
    return _bounded_env_int(
        "GSN_SPOTLIGHT_RETENTION_BATCH_SIZE",
        default=25,
        minimum=1,
        maximum=100,
    )


def _runtime_memory_logging_enabled() -> bool:
    return _truthy(os.getenv("GSN_RUNTIME_MEMORY_LOGGING"))


def _runtime_memory_sample_seconds() -> int:
    return _bounded_env_int(
        "GSN_RUNTIME_MEMORY_SAMPLE_SECONDS",
        default=60,
        minimum=10,
        maximum=3600,
    )


def _cors_settings() -> tuple[list[str], Optional[str]]:
    raw = str(os.getenv("GMFN_CORS_ORIGINS", "") or "").strip()
    public_frontend_origins = [
        "https://app.globalsupportnetwork.org",
        "https://lite.globalsupportnetwork.org",
        "https://gmfn-frontend.onrender.com",
        "https://frontend.onrender.com",
    ]

    if raw:
        origins = [item.strip() for item in raw.split(",") if item.strip()]
        for origin in public_frontend_origins:
            if origin not in origins:
                origins.append(origin)
        return origins, None

    if _dev_mode():
        return (
            [
                "http://localhost:5173",
                "http://127.0.0.1:5173",
                "http://localhost:5174",
                "http://127.0.0.1:5174",
            ],
            r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$",
        )

    return public_frontend_origins, None


def _uploads_dir() -> Path:
    raw = str(os.getenv("GMFN_UPLOADS_DIR", "uploads") or "").strip()
    return Path(raw or "uploads").expanduser()


def _reconcile_all_clans_once() -> None:
    db: Session = SessionLocal()
    started = time.monotonic()
    clans_processed = 0
    events_seen = 0
    failures = 0
    clan_ids: list[int] = []
    try:
        clan_rows = (
            db.query(distinct(BankEvent.clan_id))
            .order_by(BankEvent.clan_id.asc())
            .all()
        )

        clan_ids = [
            int(row[0])
            for row in clan_rows
            if row and row[0] is not None
        ]

        for clan_id in clan_ids:
            try:
                stats = reconcile_batch(
                    db,
                    clan_id=int(clan_id),
                    limit=300,
                    confirm_non_canonical=True,
                    canonical_only_match=False,
                    dry_run=False,
                )
                clans_processed += 1
                events_seen += int(stats.get("seen", 0))
            except Exception:
                # Pilot-safe: keep other clans reconciling even if one fails
                db.rollback()
                failures += 1
                if _dev_mode():
                    print(f"[GMFN reconcile] clan_id={clan_id} failed")
                    print(traceback.format_exc())
    finally:
        db.close()
        if _runtime_memory_logging_enabled():
            log_runtime_event(
                "reconciliation_complete",
                duration_ms=round((time.monotonic() - started) * 1000.0, 1),
                clans_discovered=len(clan_ids),
                clans_processed=clans_processed,
                events_seen=events_seen,
                failures=failures,
            )


async def _reconciliation_loop() -> None:
    while True:
        await asyncio.sleep(60)
        try:
            _reconcile_all_clans_once()
        except Exception:
            # Pilot-safe background swallow
            if _dev_mode():
                print("[GMFN reconcile loop] failed")
                print(traceback.format_exc())


def _compact_expired_spotlights_once() -> None:
    db: Session = SessionLocal()
    started = time.monotonic()
    try:
        batch_size = _spotlight_retention_batch_size()
        retried: list[dict[str, Any]] = []
        result = {
            "scanned_campaigns": 0,
            "campaigns_compacted": 0,
            "placement_rows_deleted": 0,
            "content_versions_scrubbed": 0,
            "media_cleanup": [],
        }
        storage_leases = {"scanned": 0, "deleted": 0, "deletion_pending": 0}
        if _spotlight_retention_loop_enabled():
            retried = process_marketplace_media_deletion_tasks(db, limit=batch_size)
            storage_leases = expire_storage_leases(db, limit=batch_size)
            result = compact_expired_spotlight_payloads(db, limit=batch_size)
        inspection_cleanup = {"scanned": 0, "deleted": 0, "failed": 0}
        inspection_expiry_notifications = {"scanned": 0, "notified": 0, "skipped": 0}
        guest_continuity_cleanup = {"enquiries_redacted": 0, "messages_deleted": 0}
        if _public_guest_continuity_retention_enabled():
            guest_continuity_cleanup = purge_expired_guest_continuity(
                db,
                limit=batch_size,
            )
        if _recorded_inspection_retention_enabled():
            inspection_expiry_notifications = notify_expiring_recorded_inspections(
                db,
                limit=batch_size,
            )
            inspection_cleanup = compact_expired_recorded_inspection_media(
                db,
                limit=batch_size,
            )
        fields = {
            "duration_ms": round((time.monotonic() - started) * 1000.0, 1),
            "batch_size": batch_size,
            "campaigns_scanned": result["scanned_campaigns"],
            "campaigns_compacted": result["campaigns_compacted"],
            "placements_deleted": result["placement_rows_deleted"],
            "content_versions_scrubbed": result["content_versions_scrubbed"],
            "retry_tasks_processed": len(retried),
            "storage_leases_scanned": storage_leases["scanned"],
            "storage_leases_deleted": storage_leases["deleted"],
            "storage_leases_deletion_pending": storage_leases["deletion_pending"],
            "new_media_results": len(result["media_cleanup"]),
            "recorded_inspections_scanned": inspection_cleanup["scanned"],
            "recorded_inspections_deleted": inspection_cleanup["deleted"],
            "recorded_inspections_delete_failures": inspection_cleanup["failed"],
            "recorded_inspections_expiry_notifications": inspection_expiry_notifications["notified"],
            "public_guest_enquiries_redacted": guest_continuity_cleanup["enquiries_redacted"],
            "public_guest_messages_deleted": guest_continuity_cleanup["messages_deleted"],
            "spotlight_cleanup_enabled": _spotlight_retention_loop_enabled(),
            "recorded_inspection_cleanup_enabled": _recorded_inspection_retention_enabled(),
            "public_guest_continuity_retention_enabled": _public_guest_continuity_retention_enabled(),
        }
        if _runtime_memory_logging_enabled():
            log_runtime_event("spotlight_retention_complete", **fields)
        else:
            print(
                "[GSN retention] "
                + " ".join(f"{key}={value}" for key, value in fields.items())
            )
    finally:
        db.close()


async def _spotlight_retention_loop() -> None:
    await asyncio.sleep(_spotlight_retention_startup_delay_seconds())
    while True:
        try:
            await asyncio.to_thread(_compact_expired_spotlights_once)
        except Exception:
            print("[GSN retention] failed")
            print(traceback.format_exc())
        await asyncio.sleep(_spotlight_retention_interval_seconds())


def _reconcile_due_spotlight_bookings_once() -> None:
    db: Session = SessionLocal()
    try:
        result = reconcile_due_bookings(db, limit=100)
        if _runtime_memory_logging_enabled():
            log_runtime_event("spotlight_commercial_reconciliation_complete", **result)
    finally:
        db.close()


async def _spotlight_commercial_reconciliation_loop() -> None:
    await asyncio.sleep(30)
    while True:
        try:
            await asyncio.to_thread(_reconcile_due_spotlight_bookings_once)
        except Exception:
            print("[GSN paid Spotlight reconciliation] failed")
            print(traceback.format_exc())
        await asyncio.sleep(60)


def _dispatch_due_whatsapp_fallbacks_once() -> None:
    db: Session = SessionLocal()
    try:
        dispatch_due_whatsapp_fallbacks(db, limit=50)
    finally:
        db.close()


async def _whatsapp_fallback_loop() -> None:
    await asyncio.sleep(15)
    while True:
        try:
            await asyncio.to_thread(_dispatch_due_whatsapp_fallbacks_once)
        except Exception:
            print("[GSN WhatsApp fallback] failed")
            print(traceback.format_exc())
        await asyncio.sleep(_whatsapp_fallback_interval_seconds())


async def _social_publication_loop() -> None:
    await asyncio.sleep(30)
    while True:
        try:
            db: Session = SessionLocal()
            try:
                dispatch_due_social_publications_once(db, limit=10)
            finally:
                db.close()
        except Exception:
            print("[GSN social publication] failed")
            print(traceback.format_exc())
        await asyncio.sleep(60)


async def _revolut_sandbox_webhook_recovery_loop() -> None:
    await asyncio.sleep(5)
    while True:
        try:
            api_key = str(os.getenv("GSN_REVOLUT_SANDBOX_API_KEY", "") or "").strip()
            if api_key:
                db = SessionLocal()
                try:
                    recover_revolut_sandbox_pipeline_credit_payments(
                        db,
                        client=RevolutSandboxClient(api_key),
                        limit=100,
                    )
                finally:
                    db.close()
        except Exception:
            if _dev_mode():
                print("[GSN Revolut Sandbox webhook recovery] failed")
                print(traceback.format_exc())
        await asyncio.sleep(_revolut_sandbox_webhook_interval_seconds())


async def lifespan(app: FastAPI):
    # ---- Startup ----
    if _auto_create_schema():
        Base.metadata.create_all(bind=engine)

    _configure_vault_pilot_service()

    reconciliation_task: Optional[asyncio.Task] = None
    if _reconciliation_loop_enabled():
        try:
            reconciliation_task = asyncio.create_task(_reconciliation_loop())
            app.state.reconciliation_task = reconciliation_task
        except Exception:
            app.state.reconciliation_task = None
    else:
        app.state.reconciliation_task = None

    spotlight_retention_task: Optional[asyncio.Task] = None
    if _retention_scheduler_enabled():
        try:
            spotlight_retention_task = asyncio.create_task(_spotlight_retention_loop())
            app.state.spotlight_retention_task = spotlight_retention_task
        except Exception:
            app.state.spotlight_retention_task = None
    else:
        app.state.spotlight_retention_task = None

    spotlight_commercial_reconciliation_task: Optional[asyncio.Task] = None
    if _spotlight_commercial_reconciliation_loop_enabled():
        try:
            spotlight_commercial_reconciliation_task = asyncio.create_task(
                _spotlight_commercial_reconciliation_loop()
            )
            app.state.spotlight_commercial_reconciliation_task = (
                spotlight_commercial_reconciliation_task
            )
        except Exception:
            app.state.spotlight_commercial_reconciliation_task = None
    else:
        app.state.spotlight_commercial_reconciliation_task = None

    whatsapp_fallback_task: Optional[asyncio.Task] = None
    if _whatsapp_fallback_loop_enabled():
        try:
            whatsapp_fallback_task = asyncio.create_task(_whatsapp_fallback_loop())
            app.state.whatsapp_fallback_task = whatsapp_fallback_task
        except Exception:
            app.state.whatsapp_fallback_task = None
    else:
        app.state.whatsapp_fallback_task = None

    social_publication_task: Optional[asyncio.Task] = None
    if _social_publication_loop_enabled():
        try:
            social_publication_task = asyncio.create_task(_social_publication_loop())
            app.state.social_publication_task = social_publication_task
        except Exception:
            app.state.social_publication_task = None
    else:
        app.state.social_publication_task = None

    revolut_sandbox_webhook_recovery_task: Optional[asyncio.Task] = None
    if _revolut_sandbox_webhook_loop_enabled():
        try:
            revolut_sandbox_webhook_recovery_task = asyncio.create_task(
                _revolut_sandbox_webhook_recovery_loop()
            )
            app.state.revolut_sandbox_webhook_recovery_task = (
                revolut_sandbox_webhook_recovery_task
            )
        except Exception:
            app.state.revolut_sandbox_webhook_recovery_task = None
    else:
        app.state.revolut_sandbox_webhook_recovery_task = None

    if _runtime_memory_logging_enabled():
        log_runtime_event(
            "startup",
            reconciliation_enabled=_reconciliation_loop_enabled(),
            spotlight_retention_enabled=_spotlight_retention_loop_enabled(),
            recorded_inspection_retention_enabled=_recorded_inspection_retention_enabled(),
            spotlight_commercial_reconciliation_enabled=(
                _spotlight_commercial_reconciliation_loop_enabled()
            ),
            spotlight_retention_startup_delay_seconds=(
                _spotlight_retention_startup_delay_seconds()
            ),
            spotlight_retention_interval_seconds=(
                _spotlight_retention_interval_seconds()
            ),
            spotlight_retention_batch_size=_spotlight_retention_batch_size(),
        )

    yield

    # ---- Shutdown ----
    for task_name in (
        "reconciliation_task",
        "spotlight_retention_task",
        "spotlight_commercial_reconciliation_task",
        "whatsapp_fallback_task",
        "social_publication_task",
        "revolut_sandbox_webhook_recovery_task",
    ):
        task = getattr(app.state, task_name, None)
        if task is not None:
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass
            except Exception:
                pass


app = FastAPI(
    title="GMFN API",
    version="0.1.0",
    redirect_slashes=False,
    lifespan=lifespan,
)

cors_origins, cors_origin_regex = _cors_settings()
uploads_dir = _uploads_dir()

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_origin_regex=cors_origin_regex,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

if _runtime_memory_logging_enabled():

    @app.middleware("http")
    async def runtime_memory_middleware(request: Request, call_next):
        request_started()
        started = time.monotonic()
        status_code = 500
        try:
            response = await call_next(request)
            status_code = int(response.status_code)
            return response
        finally:
            active_requests, peak_requests = request_finished()
            duration_seconds = time.monotonic() - started
            if should_log_request(
                duration_seconds=duration_seconds,
                sample_seconds=_runtime_memory_sample_seconds(),
            ):
                route = request.scope.get("route")
                route_template = getattr(route, "path", "unmatched")
                log_runtime_event(
                    "request_complete",
                    method=request.method,
                    route_template=route_template,
                    status_code=status_code,
                    duration_ms=round(duration_seconds * 1000.0, 1),
                    active_requests=active_requests,
                    peak_requests=peak_requests,
                )


@app.middleware("http")
async def block_private_voice_audio_static_access(request: Request, call_next):
    normalized_path = request.url.path.lower().rstrip("/")
    for directory in (
        PRIVATE_DEMAND_AUDIO_DIRECTORY,
        PRIVATE_SHOP_VOICE_DIRECTORY,
        PRIVATE_COMMUNITY_NOTICE_VOICE_DIRECTORY,
    ):
        private_prefix = f"/uploads/{directory}".lower()
        if normalized_path == private_prefix or normalized_path.startswith(
            f"{private_prefix}/"
        ):
            return JSONResponse(status_code=404, content={"detail": "Not found"})
    return await call_next(request)


# Media uploads/static serving
uploads_dir.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(uploads_dir)), name="uploads")

# ✅ DEV-ONLY: return traceback JSON for unhandled exceptions
if _dev_mode():

    @app.middleware("http")
    async def dev_traceback_middleware(request: Request, call_next):
        try:
            return await call_next(request)
        except Exception as e:
            tb = traceback.format_exc()
            return JSONResponse(
                status_code=500,
                content={
                    "detail": "Internal Server Error (dev traceback enabled)",
                    "error_type": type(e).__name__,
                    "error": str(e),
                    "path": str(request.url.path),
                    "method": request.method,
                    "traceback": tb,
                },
            )


app.include_router(api_router)


@app.get("/health", tags=["system"])
def health():
    return {"ok": True, "dev_mode": _dev_mode()}
