from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List
from urllib.parse import parse_qs, urlparse

from sqlalchemy.orm import Session

from app.core.auth import is_user_activation_pending
from app.db.models import (
    Clan,
    ClanJoinRequest,
    ClanJoinVote,
    ClanMembership,
    MarketplaceRequest,
    RoscaParticipant,
    RoscaRun,
    User,
)
from app.db.notification_models import Notification
from app.services.web_push_service import dispatch_web_push_for_notification
from app.services.whatsapp_notification_service import enqueue_whatsapp_fallback_for_notification

NOTIFICATION_VISIBLE_LIMIT_DEFAULT = 20
NOTIFICATION_VISIBLE_LIMIT_MAX = 20
ATTENTION_INFORMATIONAL_NOTIFICATION_KINDS = frozenset(
    {
        "marketplace.shop.broadcast_created",
        "marketplace.shop.product_created",
        "demand_new",
        "demand_capability_match",
        "demand_posted",
    }
)

CONVERSATION_NOTIFICATION_KINDS = frozenset(
    {
        "demand_response",
        "direct_chat_message",
        "direct_chat_request",
        "direct_chat_decision",
    }
)


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def create_notification(
    db: Session,
    *,
    user_id: int,
    kind: str,
    title: str,
    message: str,
    action_url: str | None = None,
    action_label: str | None = None,
    commit: bool = True,
    refresh: bool = True,
) -> Notification:
    normalized_action_url, normalized_action_label = normalize_notification_action(
        kind=kind,
        title=title,
        message=message,
        action_url=action_url,
        action_label=action_label,
    )
    if str(kind) in CONVERSATION_NOTIFICATION_KINDS and normalized_action_url:
        existing = (
            db.query(Notification)
            .filter(
                Notification.user_id == int(user_id),
                Notification.kind == str(kind),
                Notification.action_url == normalized_action_url,
                Notification.is_read.is_(False),
            )
            .order_by(Notification.created_at.desc(), Notification.id.desc())
            .first()
        )
        if existing:
            existing.title = str(title)
            existing.message = str(message)
            existing.action_label = normalized_action_label
            existing.created_at = _now_utc()
            existing.is_read = False
            existing.read_at = None
            if commit:
                db.commit()
                if refresh:
                    db.refresh(existing)
            return existing
    row = Notification(
        user_id=int(user_id),
        kind=str(kind),
        title=str(title),
        message=str(message),
        action_url=normalized_action_url,
        action_label=normalized_action_label,
        is_read=False,
        created_at=_now_utc(),
        read_at=None,
    )
    db.add(row)

    if commit:
        db.commit()
        if refresh:
            db.refresh(row)
        dispatch_notification_channels(db, row)

    return row


def dispatch_notification_channels(db: Session, notification: Notification) -> None:
    """Deliver an already-committed notification through optional channels."""

    try:
        dispatch_web_push_for_notification(db, notification)
    except Exception:
        # Push delivery is best-effort; the GSN notification row is the truth.
        pass
    try:
        enqueue_whatsapp_fallback_for_notification(db, notification)
    except Exception:
        # WhatsApp fallback is opt-in and best-effort; never break the in-app alert.
        pass


def ensure_notification(
    db: Session,
    *,
    user_id: int,
    kind: str,
    title: str,
    message: str,
    action_url: str | None = None,
    action_label: str | None = None,
    commit: bool = True,
    refresh: bool = True,
) -> Notification:
    """Create a notification only when no historical notification exists."""

    normalized_action_url, _ = normalize_notification_action(
        kind=kind,
        title=title,
        message=message,
        action_url=action_url,
        action_label=action_label,
    )
    if normalized_action_url:
        existing = (
            db.query(Notification)
            .filter(
                Notification.user_id == int(user_id),
                Notification.kind == str(kind),
                Notification.action_url == normalized_action_url,
            )
            .order_by(Notification.created_at.desc(), Notification.id.desc())
            .first()
        )
        if existing:
            return existing
    return create_notification(
        db,
        user_id=user_id,
        kind=kind,
        title=title,
        message=message,
        action_url=action_url,
        action_label=action_label,
        commit=commit,
        refresh=refresh,
    )


def _community_code(clan_id: int) -> str:
    return f"GMFN-C-{int(clan_id):06d}"


def _safe_str(value: Any) -> str:
    return str(value or "").strip()


def notification_requires_attention(*, kind: Any) -> bool:
    """Separate announcements from notifications that represent pending work."""

    return _safe_str(kind).lower() not in ATTENTION_INFORMATIONAL_NOTIFICATION_KINDS


def _demand_request_id_from_action_url(action_url: Any) -> int:
    raw = _safe_str(action_url)
    if not raw or "demand_id" not in raw:
        return 0

    parsed = urlparse(raw)
    request_values = parse_qs(parsed.query).get("demand_id") or []
    for value in request_values:
        try:
            request_id = int(value)
        except (TypeError, ValueError):
            continue
        if request_id > 0:
            return request_id
    return 0


def notification_attention_actionable(
    db: Session,
    notification: Notification,
) -> bool:
    """Return true only while an unread notification still represents live work."""

    if bool(notification.is_read):
        return False

    kind = _safe_str(notification.kind).lower()
    if not notification_requires_attention(kind=kind):
        return False

    if kind == "approval_request":
        return _join_review_notification_actionable(db, notification)

    if kind != "demand_tagged":
        return True

    request_id = _demand_request_id_from_action_url(notification.action_url)
    if request_id <= 0:
        # Historic tagged notices did not carry an exact request id. Preserve
        # their existing actionability rather than guessing at a request.
        return True

    request = db.get(MarketplaceRequest, int(request_id))
    if not request or _safe_str(getattr(request, "status", None)).lower() != "open":
        return False

    expires_at = getattr(request, "expires_at", None)
    if expires_at is None:
        return True
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    return expires_at.astimezone(timezone.utc) >= _now_utc()


def _join_request_id_from_action_url(action_url: Any) -> int:
    raw = _safe_str(action_url)
    if not raw or "join-requests" not in raw:
        return 0

    parsed = urlparse(raw)
    request_values = parse_qs(parsed.query).get("request_id") or []
    for value in request_values:
        try:
            request_id = int(value)
        except (TypeError, ValueError):
            continue
        if request_id > 0:
            return request_id
    return 0


def _relay_offer_id_from_action_url(action_url: Any) -> int:
    raw = _safe_str(action_url)
    if not raw or "relay_offer_id" not in raw:
        return 0

    parsed = urlparse(raw)
    offer_values = parse_qs(parsed.query).get("relay_offer_id") or []
    for value in offer_values:
        try:
            offer_id = int(value)
        except (TypeError, ValueError):
            continue
        if offer_id > 0:
            return offer_id
    return 0


def _rosca_run_id_from_action_url(action_url: Any) -> int:
    raw = _safe_str(action_url)
    if not raw or "rosca_run_id" not in raw:
        return 0

    parsed = urlparse(raw)
    run_values = parse_qs(parsed.query).get("rosca_run_id") or []
    for value in run_values:
        try:
            run_id = int(value)
        except (TypeError, ValueError):
            continue
        if run_id > 0:
            return run_id
    return 0


def _join_request_clan_id_from_action_url(action_url: Any) -> int:
    raw = _safe_str(action_url)
    if not raw or "join-requests" not in raw:
        return 0

    parts = [part for part in urlparse(raw).path.split("/") if part]
    for index, part in enumerate(parts):
        if part != "community" or index + 1 >= len(parts):
            continue
        try:
            clan_id = int(parts[index + 1])
        except (TypeError, ValueError):
            continue
        if clan_id > 0:
            return clan_id
    return 0


def _join_review_notification_actionable(
    db: Session,
    notification: Notification,
    *,
    active_clan_ids: List[int] | None = None,
) -> bool:
    request_id = _join_request_id_from_action_url(notification.action_url)
    reviewer_user_id = int(notification.user_id)

    if request_id > 0:
        request = db.get(ClanJoinRequest, int(request_id))
        if not request or _safe_str(getattr(request, "status", None)).lower() != "pending":
            return False
        if int(getattr(request, "applicant_user_id", 0) or 0) == reviewer_user_id:
            return False
        if active_clan_ids is not None and int(request.clan_id) not in {
            int(clan_id) for clan_id in active_clan_ids
        }:
            return False

        existing_vote = (
            db.query(ClanJoinVote.id)
            .filter(
                ClanJoinVote.join_request_id == int(request_id),
                ClanJoinVote.voter_user_id == reviewer_user_id,
            )
            .first()
        )
        return existing_vote is None

    # Historic notices sometimes linked only to a community review page. They
    # must follow the live queue instead of remaining actionable forever.
    reviewer_clan_ids = [int(clan_id) for clan_id in (active_clan_ids or [])]
    if active_clan_ids is None:
        reviewer_clan_ids = [
            int(row[0])
            for row in (
                db.query(ClanMembership.clan_id)
                .filter(
                    ClanMembership.user_id == reviewer_user_id,
                    ClanMembership.left_at.is_(None),
                )
                .all()
            )
        ]

    target_clan_id = _join_request_clan_id_from_action_url(notification.action_url)
    if target_clan_id > 0:
        if target_clan_id not in set(reviewer_clan_ids):
            return False
        reviewer_clan_ids = [target_clan_id]

    if not reviewer_clan_ids:
        return False

    pending_requests = (
        db.query(ClanJoinRequest)
        .filter(
            ClanJoinRequest.clan_id.in_(reviewer_clan_ids),
            ClanJoinRequest.status == "pending",
            ClanJoinRequest.applicant_user_id != reviewer_user_id,
        )
        .all()
    )
    for request in pending_requests:
        existing_vote = (
            db.query(ClanJoinVote.id)
            .filter(
                ClanJoinVote.join_request_id == int(request.id),
                ClanJoinVote.voter_user_id == reviewer_user_id,
            )
            .first()
        )
        if existing_vote is None:
            return True
    return False


def _rosca_invitation_status_for_notification(
    db: Session,
    notification: Notification,
) -> Dict[str, Any]:
    if _safe_str(notification.kind).lower() != "participant_rosca.invitation":
        return {}

    run_id = _rosca_run_id_from_action_url(notification.action_url)
    if run_id <= 0:
        return {"rosca_invitation": {"status": "unavailable", "actionable": False}}

    try:
        run = db.get(RoscaRun, int(run_id))
        participant = (
            db.query(RoscaParticipant)
            .filter(
                RoscaParticipant.rosca_run_id == int(run_id),
                RoscaParticipant.user_id == int(notification.user_id),
            )
            .first()
        )
        participant_status = _safe_str(getattr(participant, "status", None)).lower()
        run_status = _safe_str(getattr(run, "status", None)).lower()
        actionable = bool(
            run
            and participant
            and participant_status == "invited"
            and run_status in {"draft", "inviting", "ready_to_activate"}
            and not bool(notification.is_read)
        )
        return {
            "rosca_invitation": {
                "run_id": int(run_id),
                "status": participant_status or "missing",
                "run_status": run_status or "missing",
                "actionable": actionable,
            }
        }
    except Exception:
        return {"rosca_invitation": {"run_id": int(run_id), "status": "unavailable", "actionable": False}}

def _relay_offer_status_for_notification(
    db: Session,
    notification: Notification,
) -> Dict[str, Any]:
    if _safe_str(notification.kind).lower() != "opportunity_relay.offer":
        return {}

    offer_id = _relay_offer_id_from_action_url(notification.action_url)
    if offer_id <= 0:
        return {"relay_offer": None}

    try:
        from app.services.opportunity_relay_service import (
            relay_offer_to_bridge_payload,
        )

        from app.db.models import OpportunityRelayOffer

        offer = db.get(OpportunityRelayOffer, int(offer_id))
        if not offer or int(getattr(offer, "bridge_user_id", 0) or 0) != int(notification.user_id):
            return {"relay_offer": None}
        return {"relay_offer": relay_offer_to_bridge_payload(db, offer)}
    except Exception:
        return {"relay_offer": None}


def _join_request_status_for_notification(
    db: Session,
    notification: Notification,
) -> Dict[str, Any]:
    request_id = _join_request_id_from_action_url(notification.action_url)
    if request_id <= 0:
        actionable = _join_review_notification_actionable(db, notification)
        return {
            "join_request_status": "pending" if actionable else "resolved",
            "join_request_resolved": not actionable,
        }

    join_request = db.get(ClanJoinRequest, int(request_id))
    if not join_request:
        return {
            "join_request_id": int(request_id),
            "join_request_status": "missing",
            "join_request_resolved": True,
        }

    status = _safe_str(getattr(join_request, "status", None)).lower() or "pending"
    return {
        "join_request_id": int(request_id),
        "join_request_status": status,
        "join_request_resolved": status != "pending",
    }


def _notification_text(
    *,
    kind: Any,
    title: Any,
    message: Any,
    action_url: Any,
    action_label: Any,
) -> str:
    return " ".join(
        [
            _safe_str(kind),
            _safe_str(title),
            _safe_str(message),
            _safe_str(action_url),
            _safe_str(action_label),
        ]
    ).lower()


def normalize_notification_action(
    *,
    kind: Any,
    title: Any,
    message: Any,
    action_url: str | None,
    action_label: str | None,
) -> tuple[str | None, str | None]:
    """Return the current route/label truth without mutating historic rows."""

    url = _safe_str(action_url) or None
    label = _safe_str(action_label) or None
    text = _notification_text(
        kind=kind,
        title=title,
        message=message,
        action_url=url,
        action_label=label,
    )
    lower_url = _safe_str(url).lower()
    lower_label = _safe_str(label).lower()

    if (
        _safe_str(kind).lower() == "pool.deposit_confirmed"
        or (
            "pool deposit" in text
            and (
                "confirmed" in text
                or "deposit was confirmed" in text
                or "deposit confirmed" in text
            )
        )
    ):
        return "/app/finance", "Open Finance File"

    if lower_url == "/app/loans" and lower_label in {
        "",
        "open finances",
        "view finances",
        "open finance",
        "view finance",
        "open support",
        "view support",
    }:
        return url, "Open Loans & Support"

    if lower_url == "/app/finance" and lower_label in {
        "",
        "open finances",
        "view finances",
        "open finance",
        "view finance",
    }:
        return url, "Open Finance File"

    if lower_url.startswith("/app/payment/pool") and lower_label in {
        "",
        "deposit to pool",
        "deposit",
        "open deposit",
        "make deposit",
        "open payment",
    }:
        return url, "Open Money In"

    if lower_url == "/app/withdrawal-instructions" and lower_label in {
        "",
        "withdraw",
        "open withdrawal",
        "view withdrawal",
        "open payment",
    }:
        return url, "Open Money Out"

    if _safe_str(kind).lower() == "participant_rosca.invitation":
        return url or "/app/commitments", "Review invitation"

    if _safe_str(kind).lower() == "opportunity_relay.offer":
        return url or "/app/notifications", "Help connect"

    return url, label


def ensure_join_review_notifications(
    db: Session,
    *,
    reviewer_user: User,
) -> Dict[str, Any]:
    if reviewer_user is None or is_user_activation_pending(reviewer_user):
        return {"ok": True, "created": 0, "retired": 0}

    memberships = (
        db.query(ClanMembership, Clan)
        .join(Clan, Clan.id == ClanMembership.clan_id)
        .filter(
            ClanMembership.user_id == int(reviewer_user.id),
            ClanMembership.left_at.is_(None),
        )
        .order_by(ClanMembership.created_at.asc(), ClanMembership.id.asc())
        .all()
    )

    active_clan_ids = [int(membership.clan_id) for membership, _clan in memberships]
    clan_by_id = {int(clan.id): clan for membership, clan in memberships}

    retired = _retire_stale_join_review_notifications(
        db,
        reviewer_user_id=int(reviewer_user.id),
        active_clan_ids=active_clan_ids,
    )

    if not memberships:
        if retired:
            db.commit()
        return {"ok": True, "created": 0, "retired": int(retired)}

    pending_requests = (
        db.query(ClanJoinRequest)
        .filter(
            ClanJoinRequest.clan_id.in_(active_clan_ids),
            ClanJoinRequest.status == "pending",
        )
        .order_by(ClanJoinRequest.created_at.desc(), ClanJoinRequest.id.desc())
        .all()
    )

    created = 0

    for join_request in pending_requests:
        if int(join_request.applicant_user_id or 0) == int(reviewer_user.id):
            continue

        clan = clan_by_id.get(int(join_request.clan_id)) or db.get(
            Clan,
            int(join_request.clan_id),
        )
        if clan is None:
            continue

        action_url = (
            f"/app/community/{int(clan.id)}/join-requests"
            f"?request_id={int(join_request.id)}"
            f"&community_code={_community_code(int(clan.id))}"
        )

        existing = (
            db.query(Notification.id)
            .filter(
                Notification.user_id == int(reviewer_user.id),
                Notification.kind == "approval_request",
                Notification.action_url == action_url,
            )
            .first()
        )
        if existing:
            continue

        applicant = (
            db.get(User, int(join_request.applicant_user_id))
            if join_request.applicant_user_id is not None
            else None
        )
        applicant_label = (
            str(getattr(applicant, "gmfn_id", "") or "").strip()
            or str(getattr(applicant, "email", "") or "").strip()
            or "A pending applicant"
        )

        create_notification(
            db,
            user_id=int(reviewer_user.id),
            kind="approval_request",
            title="Pending join request",
            message=(
                f"{applicant_label} is waiting for community review in {clan.name} "
                f"({_community_code(int(clan.id))})."
            ),
            action_url=action_url,
            action_label="Review",
            commit=False,
            refresh=False,
        )
        created += 1

    if created or retired:
        db.commit()

    return {"ok": True, "created": int(created), "retired": int(retired)}


def _retire_stale_join_review_notifications(
    db: Session,
    *,
    reviewer_user_id: int,
    active_clan_ids: List[int],
) -> int:
    active_ids = {int(clan_id) for clan_id in active_clan_ids}
    rows = (
        db.query(Notification)
        .filter(
            Notification.user_id == int(reviewer_user_id),
            Notification.kind == "approval_request",
            Notification.is_read == False,  # noqa: E712
        )
        .all()
    )

    retired = 0
    now = _now_utc()

    for row in rows:
        if _join_review_notification_actionable(
            db,
            row,
            active_clan_ids=list(active_ids),
        ):
            continue

        row.is_read = True
        row.read_at = now
        db.add(row)
        retired += 1

    return int(retired)


def retire_join_review_notifications(
    db: Session,
    *,
    join_request_id: int,
    reviewer_user_id: int | None = None,
) -> int:
    """Close review reminders immediately after this reviewer's work is done."""

    query = db.query(Notification).filter(
        Notification.kind == "approval_request",
        Notification.is_read == False,  # noqa: E712
    )
    if reviewer_user_id is not None:
        query = query.filter(Notification.user_id == int(reviewer_user_id))

    retired = 0
    now = _now_utc()
    for row in query.all():
        if _join_request_id_from_action_url(row.action_url) != int(join_request_id):
            continue
        row.is_read = True
        row.read_at = now
        db.add(row)
        retired += 1

    return int(retired)


def list_my_notifications(
    db: Session,
    *,
    user_id: int,
    limit: int = NOTIFICATION_VISIBLE_LIMIT_DEFAULT,
    unread_only: bool = False,
) -> Dict[str, Any]:
    q = (
        db.query(Notification)
        .filter(Notification.user_id == int(user_id))
        .order_by(Notification.id.desc())
    )

    if unread_only:
        q = q.filter(Notification.is_read == False)  # noqa: E712

    visible_limit = int(max(1, min(limit, NOTIFICATION_VISIBLE_LIMIT_MAX)))
    rows = q.limit(visible_limit).all()

    items: List[Dict[str, Any]] = []
    for r in rows:
        normalized_action_url, normalized_action_label = normalize_notification_action(
            kind=r.kind,
            title=r.title,
            message=r.message,
            action_url=r.action_url,
            action_label=r.action_label,
        )
        rosca_invitation_status = _rosca_invitation_status_for_notification(db, r)
        if rosca_invitation_status and not rosca_invitation_status.get("rosca_invitation", {}).get("actionable"):
            normalized_action_url = None
            normalized_action_label = None
        items.append(
            {
                "id": int(r.id),
                "kind": str(r.kind),
                "title": str(r.title),
                "message": str(r.message),
                "action_url": normalized_action_url,
                "action_label": normalized_action_label,
                "is_read": bool(r.is_read),
                "attention_actionable": notification_attention_actionable(db, r),
                "created_at": r.created_at.isoformat() if r.created_at else None,
                "read_at": r.read_at.isoformat() if r.read_at else None,
                **(
                    _join_request_status_for_notification(db, r)
                    if str(r.kind) == "approval_request"
                    else {}
                ),
                **_relay_offer_status_for_notification(db, r),
                **rosca_invitation_status,
            }
        )

    return {
        "items": items,
        "total": len(rows),
    }


def get_unread_count(
    db: Session,
    *,
    user_id: int,
) -> Dict[str, Any]:
    count = (
        db.query(Notification)
        .filter(Notification.user_id == int(user_id))
        .filter(Notification.is_read == False)  # noqa: E712
        .count()
    )
    return {
        "user_id": int(user_id),
        "unread_count": int(count),
    }


def mark_notification_read(
    db: Session,
    *,
    user_id: int,
    notification_id: int,
) -> Notification:
    row = (
        db.query(Notification)
        .filter(Notification.user_id == int(user_id))
        .filter(Notification.id == int(notification_id))
        .first()
    )
    if not row:
        raise LookupError("Notification not found")

    if not row.is_read:
        row.is_read = True
        row.read_at = _now_utc()
        db.add(row)
        db.commit()
        db.refresh(row)

    return row


def mark_all_notifications_read(
    db: Session,
    *,
    user_id: int,
) -> Dict[str, Any]:
    now = _now_utc()
    marked_read_count = (
        db.query(Notification)
        .filter(Notification.user_id == int(user_id))
        .filter(Notification.is_read == False)  # noqa: E712
        .update(
            {
                Notification.is_read: True,
                Notification.read_at: now,
            },
            synchronize_session=False,
        )
    )
    db.commit()

    return {
        "user_id": int(user_id),
        "marked_read_count": int(marked_read_count or 0),
        "unread_count": 0,
    }


def seed_assistance_notifications(
    db: Session,
    *,
    user_id: int,
) -> Dict[str, Any]:
    created_ids: List[int] = []

    samples = [
        {
            "kind": "assistant.nudge",
            "title": "Build your future gradually",
            "message": "You did well showing up today. Would you like to put a little aside for your future?",
            "action_url": "/app/payment/pool?currency=NGN",
            "action_label": "Open Money In",
        },
        {
            "kind": "assistant.reminder",
            "title": "Check pending support actions",
            "message": "If you have a pending request, responding early helps your community move forward.",
            "action_url": "/app/loans",
            "action_label": "Open Loans & Support",
        },
        {
            "kind": "assistant.trust",
            "title": "Consistency strengthens trust",
            "message": "Regular contributions and timely responses can improve how your community sees your reliability.",
            "action_url": "/app/trust",
            "action_label": "View Trust",
        },
    ]

    for item in samples:
        row = create_notification(
            db,
            user_id=int(user_id),
            kind=item["kind"],
            title=item["title"],
            message=item["message"],
            action_url=item["action_url"],
            action_label=item["action_label"],
        )
        created_ids.append(int(row.id))

    return {"ok": True, "created_ids": created_ids}
