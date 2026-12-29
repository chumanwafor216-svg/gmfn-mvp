from __future__ import annotations

import hashlib
import json
import secrets
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Dict, Iterable, Optional

from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.bank_models import ExpectedPayment
from app.db.models import (
    ClanMembership,
    MarketplaceRequest,
    MarketplaceRequestResponse,
    ProtectedTradeEvent,
    ProtectedTradeRecord,
    TrustEvent,
    User,
    UserPayoutDestination,
)
from app.services.expected_payments_service import create_expected_payment
from app.schemas.protected_trades import ProtectedTradeCreateIn, ProtectedTradeEventIn
from app.services.demand_supply_intelligence_service import resolve_demand_supply_trade_handoff
from app.services.trust_events_services import log_trust_event
from app.services.vault_video_entitlement_service import sync_vault_video_entitlement


BOUNDARY_NOTE = (
    "GSN Trade Record is a non-custodial evidence rail. "
    "It records trade terms, payment claims, release decisions, receipt claims, "
    "disputes, and evidence references. It is not escrow, not automatic payout, "
    "not a bank guarantee, and not a delivery guarantee."
)

PROTECTED_TRADE_PAYMENT_EXPECTED_TYPE = "protected_trade_payment"
PROTECTED_TRADE_PAYMENT_BOUNDARY_NOTE = (
    "Direct seller transfer reference only. GSN does not hold the money, inspect "
    "the seller's bank account, or automatically confirm receipt."
)
DERIVED_SETTLEMENT_BOUNDARY_NOTE = (
    "Derived from participant-recorded payment steps. GSN does not hold the money, "
    "inspect either bank account, or independently verify a transfer."
)

TERMINAL_STATUSES = {"closed", "cancelled"}
FULFILMENT_METHODS = {"collection", "delivery", "on_request"}
TRADE_EVENT_PREFIX = "protected_trade."
TRADE_ACTION_FINGERPRINT_META_KEY = "protected_trade_action_fingerprint"
REPEATABLE_EVENT_KEYS = {"community.note_added", "dispute.note_added", "evidence.attached"}

EVENT_EFFECTS: Dict[str, Dict[str, str]] = {
    "checkout.order_created": {"status": "agreed"},
    "terms.proposed": {"status": "awaiting_seller_review"},
    "terms.issued": {"status": "awaiting_buyer_acceptance"},
    "terms.reissued": {"status": "awaiting_buyer_acceptance"},
    "terms.amendment_requested": {"status": "amendment_requested"},
    "terms.agreed": {"status": "agreed"},
    "payment.instruction_added": {
        "status": "payment_instructed",
        "payment_status": "instruction_added",
    },
    "payment.claimed": {
        "status": "payment_claimed",
        "payment_status": "claimed",
    },
    "payment.under_review": {
        "status": "payment_under_review",
        "payment_status": "under_review",
    },
    "payment.recorded": {
        "status": "payment_under_review",
        "payment_status": "recorded_not_bank_confirmed",
    },
    "payment.received": {
        "status": "payment_received",
        "payment_status": "seller_confirmed_received",
    },
    "credit.risk_accepted": {
        "status": "credit_risk_accepted",
    },
    "release.requested": {
        "status": "release_pending",
        "release_status": "requested",
    },
    "release.recorded": {
        "status": "released",
        "release_status": "released",
    },
    "release.declined": {
        "release_status": "declined",
    },
    "receipt.confirmed": {
        "status": "received",
        "receipt_status": "received",
    },
    "receipt.not_received": {
        "status": "not_received",
        "receipt_status": "not_received",
    },
    "dispute.opened": {
        "status": "disputed",
        "dispute_status": "opened",
    },
    "dispute.note_added": {
        "dispute_status": "open_note_added",
    },
    "dispute.resolution_proposed": {
        "dispute_status": "resolution_proposed",
    },
    "dispute.resolution_rejected": {
        "dispute_status": "opened",
    },
    "dispute.resolved": {
        "dispute_status": "resolved",
    },
    "evidence.attached": {},
    "community.note_added": {},
    "trade.closed": {"status": "closed"},
    "trade.cancelled": {"status": "cancelled"},
}


SELLER_EVENT_KEYS = {
    "terms.issued",
    "terms.reissued",
    "payment.instruction_added",
    "payment.received",
    "credit.risk_accepted",
    "release.recorded",
    "release.declined",
}
BUYER_EVENT_KEYS = {
    "checkout.order_created",
    "terms.proposed",
    "terms.agreed",
    "terms.amendment_requested",
    "payment.claimed",
    "release.requested",
    "receipt.confirmed",
    "receipt.not_received",
}
TERMS_ACCEPTED_STATUSES = {
    "agreed",
    "payment_instructed",
    "payment_claimed",
    "payment_under_review",
    "payment_received",
    "credit_risk_accepted",
    "release_pending",
    "released",
    "received",
    "not_received",
    "disputed",
}


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _safe_str(value: Any, default: str = "") -> str:
    text = str(value or "").strip()
    return text or default


def _fulfilment_method(value: Any) -> str:
    method = _safe_str(value).lower()
    return method if method in FULFILMENT_METHODS else ""


def _json(value: Optional[Dict[str, Any]]) -> Optional[str]:
    if not value:
        return None
    return json.dumps(value, ensure_ascii=False, default=str)


def _currency(value: Any) -> str:
    return _safe_str(value, "NGN").upper()[:8]


def _positive_int(value: Any) -> Optional[int]:
    if value is None:
        return None
    try:
        number = int(value)
    except Exception:
        return None
    return number if number > 0 else None


def _amount(value: Any) -> Optional[Decimal]:
    if value is None or value == "":
        return None
    amount = Decimal(str(value))
    if amount <= Decimal("0"):
        raise ValueError("amount must be greater than zero when provided")
    return amount.quantize(Decimal("0.01"))


def _event_key(raw: str) -> str:
    text = _safe_str(raw).lower()
    if text.startswith(TRADE_EVENT_PREFIX):
        text = text[len(TRADE_EVENT_PREFIX) :]
    return text


def _trust_event_type(event_key: str) -> str:
    return f"{TRADE_EVENT_PREFIX}{event_key}"


def _make_trade_code() -> str:
    stamp = _now_utc().strftime("%Y%m%d%H%M%S")
    return f"GSN-TRADE-{stamp}-{secrets.token_hex(4).upper()}"


def _source_trade_identity(source_handoff: Optional[Dict[str, Any]]) -> str:
    if not source_handoff:
        return ""
    kind = _safe_str(source_handoff.get("kind")).lower()
    if kind == "demand_private_conversation":
        response_id = _positive_int(source_handoff.get("demand_response_id"))
        return f"demand-response:{response_id}" if response_id else ""
    if kind == "demand_supply_match":
        demand_id = _positive_int(source_handoff.get("demand_id"))
        product_id = _positive_int(source_handoff.get("product_id"))
        shop_id = _positive_int(source_handoff.get("shop_id"))
        seller_user_id = _positive_int(source_handoff.get("seller_user_id"))
        buyer_user_id = _positive_int(source_handoff.get("requester_user_id"))
        if all((demand_id, product_id, shop_id, seller_user_id, buyer_user_id)):
            return (
                f"demand-match:{demand_id}:{product_id}:{shop_id}:"
                f"{seller_user_id}:{buyer_user_id}"
            )
    return ""


def _source_trade_code(source_identity: str) -> str:
    digest = hashlib.sha256(source_identity.encode("utf-8")).hexdigest()[:24].upper()
    return f"GSN-TRADE-{digest}"


def _resolve_general_chat_context(
    db: Session,
    *,
    payload: ProtectedTradeCreateIn,
    actor_id: int,
) -> Optional[Dict[str, Any]]:
    payload_meta = payload.meta if isinstance(payload.meta, dict) else {}
    if _safe_str(payload_meta.get("source")).lower() != "general_chat_conversation":
        return None
    conversation_request_id = _positive_int(payload_meta.get("conversation_request_id"))
    if not conversation_request_id:
        raise ValueError("General Chat Trade Record needs its conversation reference.")
    if _source_handoff_requested(payload):
        raise ValueError("General Chat Trade Records cannot use a DemandBox or Shop handoff.")
    request = db.get(MarketplaceRequest, conversation_request_id)
    if request is None or _safe_str(request.conversation_kind).lower() != "general_chat":
        raise LookupError("General Chat conversation not found.")
    if _safe_str(request.direct_status).lower() != "accepted" or _safe_str(request.status).lower() != "open":
        raise PermissionError("The General Chat must be accepted and open before a transaction can start.")
    owner_user_id = _positive_int(request.user_id)
    recipient_user_id = _positive_int(request.direct_recipient_user_id)
    participants = {owner_user_id, recipient_user_id}
    if not owner_user_id or not recipient_user_id or actor_id not in participants:
        raise PermissionError("Only a participant in this General Chat can start its Trade Record.")
    peer_user_id = recipient_user_id if actor_id == owner_user_id else owner_user_id
    role = _safe_str(payload.participant_role, "seller").lower()
    if role not in {"buyer", "seller"}:
        raise ValueError("Choose whether you are buying or selling for this transaction.")
    declared_role = _safe_str(payload_meta.get("transaction_role")).lower()
    if declared_role and declared_role != role:
        raise PermissionError("The selected transaction role does not match the submitted role.")
    seller_user_id = actor_id if role == "seller" else peer_user_id
    buyer_user_id = actor_id if role == "buyer" else peer_user_id
    if payload.seller_user_id and _positive_int(payload.seller_user_id) != seller_user_id:
        raise PermissionError("The selected seller is not a participant in this General Chat.")
    if payload.buyer_user_id and _positive_int(payload.buyer_user_id) != buyer_user_id:
        raise PermissionError("The selected buyer is not a participant in this General Chat.")
    if payload.clan_id and _positive_int(payload.clan_id) != _positive_int(request.clan_id):
        raise PermissionError("The Trade Record community does not match this General Chat.")
    if any(
        _positive_int(value)
        for value in (
            payload.shop_id,
            payload.product_id,
            payload.source_demand_id,
            payload.source_demand_response_id,
            payload.source_match_product_id,
            payload.source_match_shop_id,
        )
    ):
        raise ValueError("General Chat Trade Records must remain conversation-based.")
    return {
        "conversation_request_id": conversation_request_id,
        "clan_id": _positive_int(request.clan_id),
        "seller_user_id": seller_user_id,
        "buyer_user_id": buyer_user_id,
        "initiator_role": role,
        "peer_user_id": peer_user_id,
    }


def _trade_matches_source_identity(
    trade: ProtectedTradeRecord,
    source_identity: str,
) -> bool:
    if not source_identity:
        return False
    trade_meta = trade.meta if isinstance(trade.meta, dict) else {}
    if _safe_str(trade_meta.get("source_trade_identity")) == source_identity:
        return True
    response_id = _positive_int(trade.source_demand_response_id)
    if response_id and source_identity == f"demand-response:{response_id}":
        return True
    demand_id = _positive_int(trade_meta.get("source_demand_id"))
    product_id = _positive_int(trade_meta.get("source_match_product_id"))
    shop_id = _positive_int(trade_meta.get("source_match_shop_id"))
    seller_user_id = _positive_int(trade.seller_user_id)
    buyer_user_id = _positive_int(trade.buyer_user_id)
    if all((demand_id, product_id, shop_id, seller_user_id, buyer_user_id)):
        return source_identity == (
            f"demand-match:{demand_id}:{product_id}:{shop_id}:"
            f"{seller_user_id}:{buyer_user_id}"
        )
    return False


def _trade_action_fingerprint(payload: ProtectedTradeEventIn) -> str:
    event_meta = dict(payload.meta) if isinstance(payload.meta, dict) else {}
    event_meta.pop(TRADE_ACTION_FINGERPRINT_META_KEY, None)
    canonical = {
        "event_type": _event_key(payload.event_type),
        "note": _safe_str(payload.note),
        "agreement_version": _safe_str(payload.agreement_version),
        "expected_payment_id": _positive_int(payload.expected_payment_id),
        "shipment_pack_id": _safe_str(payload.shipment_pack_id),
        "evidence_pack_id": _safe_str(payload.evidence_pack_id),
        "trust_slip_code": _safe_str(payload.trust_slip_code),
        "meta": event_meta,
    }
    encoded = json.dumps(
        canonical,
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
        default=str,
    ).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def _agreement_version_for_trade(trade: ProtectedTradeRecord) -> str:
    trade_meta = trade.meta if isinstance(trade.meta, dict) else {}
    canonical = {
        "trade_id": _positive_int(trade.id),
        "item_title": _safe_str(trade.item_title),
        "quantity": _safe_str(trade_meta.get("quantity")),
        "amount": _safe_str(trade.amount),
        "currency": _safe_str(trade.currency).upper(),
        "terms_summary": _safe_str(trade.terms_summary),
        "payment_timing": _safe_str(trade_meta.get("payment_timing"), "pay_now").lower(),
    }
    encoded = json.dumps(
        canonical,
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
        default=str,
    ).encode("utf-8")
    return f"AGR-{hashlib.sha256(encoded).hexdigest()[:16].upper()}"


def _is_admin(user: Any) -> bool:
    if bool(getattr(user, "is_admin", False)):
        return True
    return _safe_str(getattr(user, "role", "")).lower() == "admin"


def _participant_ids(trade: ProtectedTradeRecord) -> set[int]:
    ids = {
        _positive_int(trade.creator_user_id),
        _positive_int(trade.seller_user_id),
        _positive_int(trade.buyer_user_id),
    }
    return {int(item) for item in ids if item is not None}


def assert_trade_access(trade: ProtectedTradeRecord, current_user: User) -> None:
    user_id = _positive_int(getattr(current_user, "id", None))
    if not user_id:
        raise PermissionError("Not authenticated")
    if _is_admin(current_user) or user_id in _participant_ids(trade):
        return
    raise PermissionError("Not permitted for this Trade Record")


def _subject_user_id(trade: ProtectedTradeRecord, actor_user_id: int) -> int:
    if trade.buyer_user_id and int(trade.buyer_user_id) != int(actor_user_id):
        return int(trade.buyer_user_id)
    if trade.seller_user_id and int(trade.seller_user_id) != int(actor_user_id):
        return int(trade.seller_user_id)
    return int(actor_user_id)


def _merge_meta(*items: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    merged: Dict[str, Any] = {}
    for item in items:
        if item and isinstance(item, dict):
            merged.update(item)
    return merged


def _source_handoff_requested(payload: ProtectedTradeCreateIn) -> bool:
    return any(
        _positive_int(value)
        for value in (
            payload.source_demand_id,
            payload.source_demand_response_id,
            payload.source_match_product_id,
            payload.source_match_shop_id,
        )
    )


def _reason_codes(values: Optional[Iterable[Any]]) -> list[str]:
    out: list[str] = []
    for value in values or []:
        text = _safe_str(value).upper()
        if text and text not in out:
            out.append(text[:80])
    return out[:12]


def _resolve_source_handoff(
    db: Session,
    *,
    payload: ProtectedTradeCreateIn,
    actor_id: int,
) -> Optional[Dict[str, Any]]:
    if not _source_handoff_requested(payload):
        return None

    response_id = _positive_int(payload.source_demand_response_id)
    demand_id = _positive_int(payload.source_demand_id)
    product_id = _positive_int(payload.source_match_product_id)
    shop_id = _positive_int(payload.source_match_shop_id)
    if response_id:
        if demand_id or product_id or shop_id:
            raise ValueError(
                "Use either a private DemandBox conversation or a matched Shop product, not both."
            )
        response = db.get(MarketplaceRequestResponse, response_id)
        if response is None:
            raise LookupError("DemandBox conversation response not found.")
        if int(response.author_user_id) != int(actor_id):
            raise PermissionError(
                "Only the seller who started this private conversation can issue its Trade Record."
            )

        request = db.get(MarketplaceRequest, int(response.marketplace_request_id))
        if request is None:
            raise LookupError("DemandBox request not found.")
        owner_user_id = _positive_int(request.user_id)
        if not owner_user_id or int(response.recipient_user_id) != owner_user_id:
            raise PermissionError(
                "The source response must be a private seller reply sent to the request owner."
            )
        if int(actor_id) == owner_user_id:
            raise PermissionError("The request owner cannot issue the seller's Trade Record.")
        if _safe_str(request.status).lower() != "open":
            raise ValueError("This DemandBox request is no longer open for a new Trade Record.")

        clan_id = _positive_int(request.clan_id)
        if clan_id:
            membership = (
                db.query(ClanMembership)
                .filter(
                    ClanMembership.clan_id == clan_id,
                    ClanMembership.user_id == int(actor_id),
                    ClanMembership.left_at.is_(None),
                )
                .first()
            )
            if membership is None:
                raise PermissionError(
                    "You no longer have access to this DemandBox community conversation."
                )

        owner_reply = (
            db.query(MarketplaceRequestResponse)
            .filter(
                MarketplaceRequestResponse.marketplace_request_id == int(request.id),
                MarketplaceRequestResponse.author_user_id == owner_user_id,
                MarketplaceRequestResponse.recipient_user_id == int(actor_id),
            )
            .order_by(MarketplaceRequestResponse.created_at.asc(), MarketplaceRequestResponse.id.asc())
            .first()
        )
        if owner_reply is None:
            raise PermissionError(
                "The buyer must reply in this private conversation before a Trade Record can be issued."
            )

        canonical_response = (
            db.query(MarketplaceRequestResponse)
            .filter(
                MarketplaceRequestResponse.marketplace_request_id == int(request.id),
                MarketplaceRequestResponse.author_user_id == int(actor_id),
                MarketplaceRequestResponse.recipient_user_id == owner_user_id,
            )
            .order_by(MarketplaceRequestResponse.created_at.asc(), MarketplaceRequestResponse.id.asc())
            .first()
        )
        if canonical_response is None:
            raise PermissionError("A valid seller response could not be resolved.")
        if payload.seller_user_id and _positive_int(payload.seller_user_id) != int(actor_id):
            raise PermissionError("Conversation seller does not match the supplied seller.")
        if payload.buyer_user_id and _positive_int(payload.buyer_user_id) != owner_user_id:
            raise PermissionError("Conversation buyer must be the request owner.")

        existing_trade = (
            db.query(ProtectedTradeRecord)
            .filter(
                ProtectedTradeRecord.source_demand_response_id == int(canonical_response.id)
            )
            .first()
        )
        return {
            "kind": "demand_private_conversation",
            "demand_id": int(request.id),
            "demand_response_id": int(canonical_response.id),
            "seller_user_id": int(actor_id),
            "requester_user_id": owner_user_id,
            "clan_id": clan_id,
            "demand_title": _safe_str(request.title) or None,
            "existing_trade": existing_trade,
        }

    if not demand_id or not product_id or not shop_id:
        raise ValueError("DemandBox match handoff needs demand, product, and shop identifiers.")

    handoff = resolve_demand_supply_trade_handoff(
        db,
        demand_id=demand_id,
        product_id=product_id,
        shop_id=shop_id,
        current_user_id=actor_id,
        allow_matched_seller=True,
    )
    if not handoff:
        raise PermissionError("DemandBox match handoff is not permitted.")
    seller_user_id = _positive_int(handoff.get("seller_user_id"))
    if not seller_user_id:
        raise ValueError("Matched supply provider could not be resolved.")
    if seller_user_id != int(actor_id):
        raise PermissionError("Only the matched seller can issue this DemandBox Trade Record.")
    if payload.seller_user_id and _positive_int(payload.seller_user_id) != seller_user_id:
        raise PermissionError("DemandBox match provider does not match the supplied seller.")
    requester_user_id = _positive_int(handoff.get("requester_user_id"))
    if not requester_user_id:
        raise ValueError("DemandBox requester could not be resolved.")
    if payload.buyer_user_id and _positive_int(payload.buyer_user_id) != requester_user_id:
        raise PermissionError("DemandBox match buyer must be the request owner.")

    resolved = dict(handoff)
    resolved["kind"] = "demand_supply_match"
    existing_candidates = (
        db.query(ProtectedTradeRecord)
        .filter(
            ProtectedTradeRecord.seller_user_id == seller_user_id,
            ProtectedTradeRecord.buyer_user_id == requester_user_id,
            ProtectedTradeRecord.shop_id == shop_id,
            ProtectedTradeRecord.product_id == product_id,
        )
        .order_by(ProtectedTradeRecord.id.asc())
        .all()
    )
    resolved["existing_trade"] = next(
        (
            trade
            for trade in existing_candidates
            if _positive_int(
                (trade.meta if isinstance(trade.meta, dict) else {}).get(
                    "source_demand_id"
                )
            )
            == demand_id
        ),
        None,
    )
    return resolved

RELEASE_RECORDED_VALUES = {"released", "recorded", "approved"}
RECEIPT_CONFIRMED_VALUES = {"received", "confirmed", "delivered"}
RECEIPT_NOT_RECEIVED_VALUES = {"not_received", "not received", "missing"}
UNRESOLVED_DISPUTE_VALUES = {
    "opened",
    "open_note_added",
    "resolution_proposed",
    "open",
    "raised",
    "pending",
    "in_review",
    "under_review",
    "unresolved",
}
RESOLVED_DISPUTE_VALUES = {"resolved", "closed", "settled"}
CANCELLED_TRADE_VALUES = {"cancelled", "canceled"}
DERIVED_OUTCOME_BOUNDARY_NOTE = (
    "Derived from existing Trade Record lifecycle fields and events. It does not "
    "create a TrustEvent, rating, score, payment proof, delivery guarantee, or new "
    "fulfilment workflow. Closed means lifecycle closure unless release and receipt "
    "evidence independently establish fulfilment."
)
RESOLUTION_OUTCOMES = {"continue_trade", "cancel_trade"}
RESOLUTION_PROPOSAL_META_KEY = "resolution_proposal"


def _trade_state_value(trade: ProtectedTradeRecord, field_name: str) -> str:
    return _safe_str(getattr(trade, field_name, "")).lower()


def _event_actor_id(event: ProtectedTradeEvent) -> Optional[int]:
    return _positive_int(getattr(event, "actor_user_id", None))


def _event_of_type(event: ProtectedTradeEvent, event_key: str) -> bool:
    return _event_key(getattr(event, "event_type", "")) == event_key


def _has_actor_event(
    events: Iterable[ProtectedTradeEvent],
    *,
    event_key: str,
    actor_user_id: Optional[int],
) -> bool:
    if not actor_user_id:
        return False
    return any(
        _event_of_type(event, event_key)
        and _event_actor_id(event) == int(actor_user_id)
        for event in events
    )


def _resolution_proposal_from_trade(trade: ProtectedTradeRecord) -> Dict[str, Any]:
    trade_meta = trade.meta if isinstance(trade.meta, dict) else {}
    proposal = trade_meta.get(RESOLUTION_PROPOSAL_META_KEY)
    if not isinstance(proposal, dict):
        return {}
    summary = _safe_str(proposal.get("summary"))
    outcome = _safe_str(proposal.get("outcome")).lower()
    proposed_by_user_id = _positive_int(proposal.get("proposed_by_user_id"))
    if not summary or outcome not in RESOLUTION_OUTCOMES or not proposed_by_user_id:
        return {}
    return {
        "summary": summary,
        "outcome": outcome,
        "proposed_by_user_id": proposed_by_user_id,
        "resume_status": _safe_str(proposal.get("resume_status")).lower(),
    }


def derive_protected_trade_resolution(trade: ProtectedTradeRecord) -> Dict[str, Any]:
    proposal = _resolution_proposal_from_trade(trade)
    return {
        "resolution_proposal_pending": bool(proposal),
        "resolution_proposal_summary": proposal.get("summary") or None,
        "resolution_proposal_outcome": proposal.get("outcome") or None,
        "resolution_proposed_by_user_id": proposal.get("proposed_by_user_id"),
    }


def derive_protected_trade_outcome(
    trade: ProtectedTradeRecord,
    *,
    events: Optional[Iterable[ProtectedTradeEvent]] = None,
) -> Dict[str, Any]:
    """Return read-only outcome truth from existing ProtectedTrade state/events."""

    event_rows = list(events or [])
    seller_user_id = _positive_int(getattr(trade, "seller_user_id", None))
    buyer_user_id = _positive_int(getattr(trade, "buyer_user_id", None))

    status = _trade_state_value(trade, "status")
    release_status = _trade_state_value(trade, "release_status")
    receipt_status = _trade_state_value(trade, "receipt_status")
    dispute_status = _trade_state_value(trade, "dispute_status")

    has_release_evidence = release_status in RELEASE_RECORDED_VALUES
    has_receipt_evidence = receipt_status in RECEIPT_CONFIRMED_VALUES
    has_not_received = receipt_status in RECEIPT_NOT_RECEIVED_VALUES
    has_unresolved_dispute = dispute_status in UNRESOLVED_DISPUTE_VALUES
    has_resolved_dispute_history = dispute_status in RESOLVED_DISPUTE_VALUES or any(
        _event_of_type(event, "dispute.resolved") for event in event_rows
    )
    has_cancelled = status in CANCELLED_TRADE_VALUES

    has_provider_release_event = _has_actor_event(
        event_rows,
        event_key="release.recorded",
        actor_user_id=seller_user_id,
    )
    has_requester_receipt_event = _has_actor_event(
        event_rows,
        event_key="receipt.confirmed",
        actor_user_id=buyer_user_id,
    )
    has_release_event = any(_event_of_type(event, "release.recorded") for event in event_rows)
    has_receipt_event = any(_event_of_type(event, "receipt.confirmed") for event in event_rows)
    has_not_received_event = any(_event_of_type(event, "receipt.not_received") for event in event_rows)

    evidence_basis: list[str] = []
    if has_release_evidence:
        evidence_basis.append("release_status records release/completion evidence")
    if has_provider_release_event:
        evidence_basis.append("seller/provider recorded release/completion")
    elif has_release_event:
        evidence_basis.append("release event exists but seller/provider actor provenance is not established")
    elif has_release_evidence:
        evidence_basis.append("release field exists without actor-specific release provenance")

    if has_receipt_evidence:
        evidence_basis.append("receipt_status records receipt/acceptance evidence")
    if has_requester_receipt_event:
        evidence_basis.append("buyer/requester confirmed receipt")
    elif has_receipt_event:
        evidence_basis.append("receipt event exists but buyer/requester actor provenance is not established")
    elif has_receipt_evidence:
        evidence_basis.append("receipt field exists without actor-specific receipt provenance")

    if has_not_received:
        evidence_basis.append("receipt_status records not received")
    elif has_not_received_event:
        evidence_basis.append("not-received event exists in trade history")
    if has_unresolved_dispute:
        evidence_basis.append("unresolved dispute is recorded")
    if has_resolved_dispute_history:
        evidence_basis.append("resolved dispute history is recorded")
    if status == "closed" and not (has_release_evidence and has_receipt_evidence):
        evidence_basis.append("closed lifecycle state is not treated as fulfilment by itself")
    if has_cancelled:
        evidence_basis.append("trade lifecycle is cancelled")

    actor_provenance_available = bool(event_rows)
    actor_provenance_supports_mutual = (
        has_provider_release_event and has_requester_receipt_event
    )
    field_only_mutual = (
        has_release_evidence and has_receipt_evidence and not actor_provenance_available
    )

    state = "UNCONFIRMED"
    label = "In progress"
    if has_cancelled:
        state = "CANCELLED"
        label = "Cancelled"
    elif has_unresolved_dispute:
        state = "DISPUTED"
        label = "Disputed"
    elif has_not_received:
        state = "NOT_RECEIVED"
        label = "Not received"
    elif has_release_evidence and has_receipt_evidence and (
        actor_provenance_supports_mutual or field_only_mutual
    ):
        state = "MUTUALLY_CONFIRMED"
        if has_resolved_dispute_history:
            label = "Mutually confirmed after resolved dispute"
        elif field_only_mutual and not actor_provenance_supports_mutual:
            label = "Release and receipt recorded"
        else:
            label = "Mutually confirmed"
    elif has_provider_release_event:
        state = "PROVIDER_REPORTED_COMPLETED"
        label = "Provider recorded completion"
    elif has_requester_receipt_event:
        state = "REQUESTER_REPORTED_RECEIVED"
        label = "Requester confirmed receipt"

    return {
        "derived_outcome_state": state,
        "derived_outcome_label": label,
        "evidence_basis": evidence_basis,
        "has_provider_release_event": has_provider_release_event,
        "has_requester_receipt_event": has_requester_receipt_event,
        "has_unresolved_dispute": has_unresolved_dispute,
        "has_resolved_dispute_history": has_resolved_dispute_history,
        "derived_outcome_boundary_note": DERIVED_OUTCOME_BOUNDARY_NOTE,
    }


def derive_protected_trade_settlement(trade: ProtectedTradeRecord) -> Dict[str, Any]:
    """Return payment-settlement truth without changing fulfilment evidence."""

    status = _trade_state_value(trade, "status")
    payment_status = _trade_state_value(trade, "payment_status")
    release_status = _trade_state_value(trade, "release_status")
    receipt_status = _trade_state_value(trade, "receipt_status")
    trade_meta = trade.meta if isinstance(trade.meta, dict) else {}
    deferred_credit = bool(trade_meta.get("deferred_credit")) or (
        _safe_str(trade_meta.get("payment_timing")).lower() == "deferred_credit"
    )
    fulfilment_recorded = (
        release_status in RELEASE_RECORDED_VALUES
        and receipt_status in RECEIPT_CONFIRMED_VALUES
    )

    state = "NOT_STARTED"
    label = "No payment step recorded"
    evidence_basis: list[str] = []
    is_financially_settled = False

    if status in CANCELLED_TRADE_VALUES:
        state = "CANCELLED"
        label = "Transaction cancelled"
    elif payment_status == "seller_confirmed_received":
        state = "SETTLED"
        label = "Seller acknowledged payment received"
        evidence_basis.append("seller acknowledgement of payment is recorded")
        is_financially_settled = True
    elif payment_status in {"claimed", "under_review", "recorded_not_bank_confirmed"}:
        state = "PAYMENT_REPORTED"
        label = "Buyer reported payment; seller acknowledgement required"
        evidence_basis.append("buyer-reported payment is recorded")
    elif payment_status == "instruction_added":
        state = "PAYMENT_DUE"
        label = (
            "Fulfilment confirmed; payment still due"
            if deferred_credit and fulfilment_recorded
            else "Payment details shared; payment still due"
        )
        evidence_basis.append("seller payment details and shared payment code are recorded")
    elif deferred_credit:
        state = "PAYMENT_DUE"
        label = (
            "Fulfilment confirmed; payment still due"
            if fulfilment_recorded
            else "Deferred payment remains due"
        )
        evidence_basis.append("release-before-payment terms are recorded")
    elif status in TERMS_ACCEPTED_STATUSES:
        state = "PAYMENT_DUE"
        label = "Payment is due"

    return {
        "derived_settlement_state": state,
        "derived_settlement_label": label,
        "settlement_evidence_basis": evidence_basis,
        "is_financially_settled": is_financially_settled,
        "payment_due_after_fulfilment": bool(
            deferred_credit and fulfilment_recorded and not is_financially_settled
        ),
        "derived_settlement_boundary_note": DERIVED_SETTLEMENT_BOUNDARY_NOTE,
    }

def trade_to_dict(
    trade: ProtectedTradeRecord,
    *,
    events: Optional[Iterable[ProtectedTradeEvent]] = None,
) -> Dict[str, Any]:
    event_rows = list(events or [])
    derived_outcome = derive_protected_trade_outcome(trade, events=event_rows)
    derived_settlement = derive_protected_trade_settlement(trade)
    derived_resolution = derive_protected_trade_resolution(trade)
    return {
        "id": int(trade.id),
        "trade_code": trade.trade_code,
        "clan_id": trade.clan_id,
        "creator_user_id": int(trade.creator_user_id),
        "seller_user_id": trade.seller_user_id,
        "buyer_user_id": trade.buyer_user_id,
        "shop_id": trade.shop_id,
        "product_id": trade.product_id,
        "source_demand_response_id": trade.source_demand_response_id,
        "vault_access_link_id": trade.vault_access_link_id,
        "trust_slip_code": trade.trust_slip_code,
        "expected_payment_id": trade.expected_payment_id,
        "shipment_pack_id": trade.shipment_pack_id,
        "evidence_pack_id": trade.evidence_pack_id,
        "item_title": trade.item_title,
        "agreement_version": _agreement_version_for_trade(trade),
        "terms_summary": trade.terms_summary,
        "amount": trade.amount,
        "currency": trade.currency,
        "status": trade.status,
        "payment_status": trade.payment_status,
        "release_status": trade.release_status,
        "receipt_status": trade.receipt_status,
        "dispute_status": trade.dispute_status,
        "meta": trade.meta,
        "created_at": trade.created_at,
        "updated_at": trade.updated_at,
        "closed_at": trade.closed_at,
        **derived_outcome,
        **derived_settlement,
        **derived_resolution,
        "events": [event_to_dict(event) for event in event_rows],
        "boundary_note": BOUNDARY_NOTE,
    }


def event_to_dict(event: ProtectedTradeEvent) -> Dict[str, Any]:
    return {
        "id": int(event.id),
        "trade_id": int(event.trade_id),
        "event_type": event.event_type,
        "actor_user_id": int(event.actor_user_id),
        "status_from": event.status_from,
        "status_to": event.status_to,
        "trust_event_id": event.trust_event_id,
        "note": event.note,
        "meta": event.meta,
        "created_at": event.created_at,
    }


def create_trade(
    db: Session,
    *,
    payload: ProtectedTradeCreateIn,
    current_user: User,
    checkout_context: Optional[Dict[str, Any]] = None,
) -> ProtectedTradeRecord:
    actor_id = _positive_int(getattr(current_user, "id", None))
    if not actor_id:
        raise PermissionError("Not authenticated")

    general_chat_context = _resolve_general_chat_context(db, payload=payload, actor_id=actor_id)
    source_handoff = _resolve_source_handoff(db, payload=payload, actor_id=actor_id)
    if general_chat_context and source_handoff:
        raise ValueError("General Chat Trade Records cannot use a DemandBox or Shop handoff.")
    if source_handoff and source_handoff.get("existing_trade") is not None:
        existing_trade = source_handoff["existing_trade"]
        assert_trade_access(existing_trade, current_user)
        return existing_trade
    source_identity = _source_trade_identity(source_handoff)
    role = "seller" if source_handoff else _safe_str(payload.participant_role, "seller").lower()
    if role != "seller" and not general_chat_context and not checkout_context:
        raise PermissionError("A Trade Record is issued by the seller to the buyer unless it is a verified General Chat proposal.")
    seller_user_id = _positive_int(payload.seller_user_id)
    buyer_user_id = _positive_int(payload.buyer_user_id)
    clan_id = _positive_int(payload.clan_id)
    shop_id = _positive_int(payload.shop_id)
    product_id = _positive_int(payload.product_id)
    source_demand_response_id: Optional[int] = None
    source_meta: Dict[str, Any] = {}

    if checkout_context:
        if role != "buyer":
            raise PermissionError("A marketplace checkout Trade Record must be buyer-originated.")
        if int(actor_id) != int(buyer_user_id or actor_id):
            raise PermissionError("The checkout buyer must be the authenticated user.")
        if not seller_user_id or int(seller_user_id) == int(actor_id):
            raise ValueError("A checkout needs a different seller.")
        source_meta = {
            "source": "merchant_checkout",
            "checkout_channel": _safe_str(checkout_context.get("channel"), "shop"),
            "checkout_order_key": _safe_str(checkout_context.get("order_key")),
            "checkout_product_snapshot": checkout_context.get("product_snapshot"),
            "not_escrow": True,
            "not_money_custody": True,
            "payment_confirmation_separate_from_delivery": True,
        }
        if checkout_context.get("conversation_id"):
            source_meta["private_conversation_id"] = int(checkout_context["conversation_id"])

    if general_chat_context:
        seller_user_id = general_chat_context["seller_user_id"]
        buyer_user_id = general_chat_context["buyer_user_id"]
        clan_id = general_chat_context["clan_id"]
        shop_id = None
        product_id = None
        source_meta = {
            "source": "general_chat_conversation",
            "conversation_request_id": general_chat_context["conversation_request_id"],
            "transaction_role": general_chat_context["initiator_role"],
            "general_chat_participants_verified": True,
            "not_escrow": True,
            "not_money_custody": True,
        }
    elif source_handoff:
        seller_user_id = _positive_int(source_handoff.get("seller_user_id"))
        buyer_user_id = _positive_int(source_handoff.get("requester_user_id"))
        clan_id = _positive_int(source_handoff.get("clan_id"))
        if source_handoff.get("kind") == "demand_private_conversation":
            shop_id = None
            product_id = None
            source_demand_response_id = _positive_int(
                source_handoff.get("demand_response_id")
            )
            source_meta = {
                "source": "demand_box_private_conversation",
                "source_demand_id": _positive_int(source_handoff.get("demand_id")),
                "source_demand_response_id": source_demand_response_id,
                "source_demand_title": _safe_str(source_handoff.get("demand_title")) or None,
                "unlisted_goods_or_services": True,
                "two_way_conversation_verified": True,
                "not_recommendation": True,
                "not_endorsement": True,
                "not_payment_proof": True,
            }
        else:
            shop_id = _positive_int(source_handoff.get("shop_id"))
            product_id = _positive_int(source_handoff.get("product_id"))
            source_meta = {
                "source": "demand_supply_match",
                "source_demand_id": _positive_int(source_handoff.get("demand_id")),
                "source_match_product_id": product_id,
                "source_match_shop_id": shop_id,
                "source_match_reason_codes": _reason_codes(
                    payload.source_match_reason_codes or source_handoff.get("reason_codes")
                ),
                "source_demand_title": _safe_str(source_handoff.get("demand_title")) or None,
                "source_product_title": _safe_str(source_handoff.get("product_title")) or None,
                "source_shop_name": _safe_str(source_handoff.get("shop_name")) or None,
                "not_recommendation": True,
                "not_endorsement": True,
                "not_payment_proof": True,
            }

    else:
        if role == "seller" and seller_user_id is None:
            seller_user_id = actor_id
        if role == "buyer" and buyer_user_id is None:
            buyer_user_id = actor_id

    if source_identity:
        source_meta = _merge_meta(
            source_meta,
            {
                "source_trade_identity": source_identity,
                "source_trade_identity_version": 1,
            },
        )

    create_meta = _merge_meta(source_meta, payload.meta)
    requested_fulfilment_method = _safe_str(create_meta.get("fulfilment_method"))
    if requested_fulfilment_method and not _fulfilment_method(requested_fulfilment_method):
        raise ValueError("fulfilment_method must be collection, delivery, or on_request")

    trade = ProtectedTradeRecord(
        trade_code=(
            _safe_str(checkout_context.get("trade_code"))
            if checkout_context and checkout_context.get("trade_code")
            else (_source_trade_code(source_identity) if source_identity else _make_trade_code())
        ),
        clan_id=clan_id,
        creator_user_id=actor_id,
        seller_user_id=seller_user_id,
        buyer_user_id=buyer_user_id,
        shop_id=shop_id,
        product_id=product_id,
        source_demand_response_id=source_demand_response_id,
        vault_access_link_id=_positive_int(payload.vault_access_link_id),
        trust_slip_code=_safe_str(payload.trust_slip_code) or None,
        expected_payment_id=_positive_int(payload.expected_payment_id),
        shipment_pack_id=_safe_str(payload.shipment_pack_id) or None,
        evidence_pack_id=_safe_str(payload.evidence_pack_id) or None,
        item_title=_safe_str(payload.item_title)[:160] or None,
        terms_summary=_safe_str(payload.terms_summary) or None,
        amount=_amount(payload.amount),
        currency=_currency(payload.currency),
        status="draft",
        payment_status="not_started",
        release_status="not_requested",
        receipt_status="not_confirmed",
        dispute_status="none",
        meta_json=_json(create_meta),
        created_at=_now_utc(),
        updated_at=_now_utc(),
    )
    try:
        db.add(trade)
        db.flush()
        add_trade_event(
            db,
            trade=trade,
            payload=ProtectedTradeEventIn(
                event_type="created",
                note="Trade Record created.",
                meta=_merge_meta({"source": "protected_trade_create"}, source_meta),
            ),
            current_user=current_user,
            commit=False,
        )
        if checkout_context:
            initial_event_type = "checkout.order_created"
            initial_event_note = "Buyer created a fixed-price marketplace checkout Trade Record."
        else:
            initial_event_type = "terms.proposed" if general_chat_context and role == "buyer" else "terms.issued"
            initial_event_note = (
                "Buyer proposed the Trade Record terms for the seller to review."
                if initial_event_type == "terms.proposed"
                else "Seller issued the Trade Record agreement to the buyer."
            )
        add_trade_event(
            db,
            trade=trade,
            payload=ProtectedTradeEventIn(
                event_type=initial_event_type,
                note=initial_event_note,
                meta=_merge_meta({"source": "protected_trade_create"}, source_meta),
            ),
            current_user=current_user,
            commit=False,
        )
        db.commit()
        db.refresh(trade)
        return trade
    except IntegrityError:
        db.rollback()
        if source_identity:
            existing_trade = (
                db.query(ProtectedTradeRecord)
                .filter(ProtectedTradeRecord.trade_code == _source_trade_code(source_identity))
                .first()
            )
            if existing_trade is not None and _trade_matches_source_identity(
                existing_trade,
                source_identity,
            ):
                assert_trade_access(existing_trade, current_user)
                return existing_trade
        raise


def add_trade_event(
    db: Session,
    *,
    trade: ProtectedTradeRecord,
    payload: ProtectedTradeEventIn,
    current_user: User,
    commit: bool = True,
) -> ProtectedTradeEvent:
    trade_id = _positive_int(getattr(trade, "id", None))
    if not trade_id:
        raise LookupError("Trade Record not found")
    locked_trade = (
        db.query(ProtectedTradeRecord)
        .filter(ProtectedTradeRecord.id == trade_id)
        .populate_existing()
        .with_for_update()
        .one_or_none()
    )
    if locked_trade is None:
        raise LookupError("Trade Record not found")
    trade = locked_trade
    assert_trade_access(trade, current_user)

    actor_id = int(getattr(current_user, "id"))
    event_key = _event_key(payload.event_type)
    if event_key == "created":
        effects = {}
    else:
        effects = EVENT_EFFECTS.get(event_key)
        if effects is None:
            raise ValueError("Unsupported protected trade event_type")

    if event_key in SELLER_EVENT_KEYS and actor_id != _positive_int(trade.seller_user_id):
        raise PermissionError("Only the seller can record this Trade Record step.")
    if event_key in BUYER_EVENT_KEYS and actor_id != _positive_int(trade.buyer_user_id):
        raise PermissionError("Only the buyer can record this Trade Record step.")

    action_fingerprint = _trade_action_fingerprint(payload)
    if event_key not in REPEATABLE_EVENT_KEYS:
        latest_event = (
            db.query(ProtectedTradeEvent)
            .filter(ProtectedTradeEvent.trade_id == trade_id)
            .order_by(ProtectedTradeEvent.id.desc())
            .first()
        )
        latest_meta = (
            latest_event.meta
            if latest_event is not None and isinstance(latest_event.meta, dict)
            else {}
        )
        if (
            latest_event is not None
            and _event_key(latest_event.event_type) == event_key
            and _event_actor_id(latest_event) == actor_id
            and _safe_str(latest_meta.get(TRADE_ACTION_FINGERPRINT_META_KEY))
            == action_fingerprint
            and _safe_str(latest_event.status_to).lower()
            == _safe_str(trade.status).lower()
        ):
            return latest_event

    old_status = str(trade.status or "draft")
    event_meta = dict(payload.meta) if isinstance(payload.meta, dict) else {}
    event_meta.pop(TRADE_ACTION_FINGERPRINT_META_KEY, None)
    trade_meta = trade.meta if isinstance(trade.meta, dict) else {}
    trade_source = _safe_str(trade_meta.get("source")).lower()
    if event_key == "terms.proposed":
        if trade_source != "general_chat_conversation" or old_status != "draft":
            raise PermissionError("Buyer proposals are only permitted for a new verified General Chat Trade Record.")
        if actor_id != _positive_int(trade.buyer_user_id):
            raise PermissionError("Only the selected buyer can propose this General Chat Trade Record.")
    if event_key == "terms.issued" and old_status == "awaiting_seller_review":
        if trade_source != "general_chat_conversation" or actor_id != _positive_int(trade.seller_user_id):
            raise PermissionError("Only the selected seller can approve a General Chat proposal.")
    resolution_proposal = _resolution_proposal_from_trade(trade)
    seller_user_id = _positive_int(trade.seller_user_id)
    buyer_user_id = _positive_int(trade.buyer_user_id)
    resolution_actor_ids = {
        participant_id
        for participant_id in (seller_user_id, buyer_user_id)
        if participant_id is not None
    }
    if event_key in {
        "dispute.resolution_proposed",
        "dispute.resolution_rejected",
        "dispute.resolved",
    } and actor_id not in resolution_actor_ids:
        raise PermissionError("Only the buyer or seller can resolve this Trade Record problem.")
    if event_key == "dispute.resolution_proposed":
        if old_status not in {"disputed", "not_received"}:
            raise ValueError("A solution can be proposed only after a Trade Record problem is recorded")
        if resolution_proposal:
            raise ValueError("A solution is already waiting for the other person's decision")
        resolution_summary = _safe_str(event_meta.get("resolution_summary"))
        resolution_outcome = _safe_str(event_meta.get("resolution_outcome")).lower()
        if len(resolution_summary) < 3 or len(resolution_summary) > 500:
            raise ValueError("Describe the proposed solution in 3 to 500 characters")
        if resolution_outcome not in RESOLUTION_OUTCOMES:
            raise ValueError("Choose whether the solution continues or ends the trade")
        resume_status = old_status
        if old_status == "not_received" or _trade_state_value(trade, "receipt_status") in RECEIPT_NOT_RECEIVED_VALUES:
            resume_status = "released"
        elif old_status == "disputed":
            latest_problem_event = (
                db.query(ProtectedTradeEvent)
                .filter(
                    ProtectedTradeEvent.trade_id == int(trade.id),
                    ProtectedTradeEvent.event_type.in_([
                        _trust_event_type("dispute.opened"),
                        _trust_event_type("receipt.not_received"),
                    ]),
                )
                .order_by(ProtectedTradeEvent.id.desc())
                .first()
            )
            candidate = _safe_str(getattr(latest_problem_event, "status_from", "")).lower()
            if candidate and candidate not in {"disputed", "not_received", "closed", "cancelled"}:
                resume_status = candidate
            elif _trade_state_value(trade, "release_status") in RELEASE_RECORDED_VALUES:
                resume_status = "released"
        next_trade_meta = dict(trade.meta if isinstance(trade.meta, dict) else {})
        next_trade_meta[RESOLUTION_PROPOSAL_META_KEY] = {
            "summary": resolution_summary,
            "outcome": resolution_outcome,
            "proposed_by_user_id": actor_id,
            "resume_status": resume_status,
            "proposed_at": _now_utc().isoformat(),
        }
        trade.meta = next_trade_meta
    if event_key in {"dispute.resolution_rejected", "dispute.resolved"}:
        if not resolution_proposal:
            raise ValueError("There is no proposed solution waiting for a decision")
        if actor_id == _positive_int(resolution_proposal.get("proposed_by_user_id")):
            raise PermissionError("The other person must accept or reject this solution.")
        event_meta = _merge_meta(
            event_meta,
            {
                "resolution_summary": resolution_proposal.get("summary"),
                "resolution_outcome": resolution_proposal.get("outcome"),
                "resolution_proposed_by_user_id": resolution_proposal.get("proposed_by_user_id"),
            },
        )
    if old_status in TERMINAL_STATUSES and event_key not in {"community.note_added", "evidence.attached"}:
        raise ValueError("This Trade Record is already closed or cancelled")

    if event_key == "terms.proposed" and old_status != "draft":
        raise ValueError("A buyer proposal can only start from a new Trade Record.")
    if event_key in {"terms.agreed", "terms.amendment_requested"} and old_status != "awaiting_buyer_acceptance":
        raise ValueError("This Trade Record agreement is not awaiting the buyer's decision")
    if event_key == "terms.agreed":
        agreement_version = _agreement_version_for_trade(trade)
        requested_agreement_version = _safe_str(getattr(payload, "agreement_version", None)) or _safe_str(event_meta.get("agreement_version"))
        if not requested_agreement_version:
            raise ValueError("Agreement version is required. Review the current agreement before accepting.")
        if requested_agreement_version != agreement_version:
            raise ValueError("Agreement has changed. Review the current agreement before accepting.")
        event_meta = _merge_meta(event_meta, {"agreement_version": agreement_version})
        trade.meta = _merge_meta(
            trade.meta if isinstance(trade.meta, dict) else {},
            {"agreement_version": agreement_version},
        )
    if event_key == "terms.reissued" and old_status not in {"amendment_requested", "awaiting_seller_review"}:
        raise ValueError("The seller can reissue terms only after a buyer request or a buyer proposal")
    trade_meta = trade.meta if isinstance(trade.meta, dict) else {}
    deferred_credit = bool(trade_meta.get("deferred_credit"))
    if event_key == "payment.claimed":
        payment_instruction_still_applies = (
            deferred_credit
            and _safe_str(trade.payment_status).lower() == "instruction_added"
            and old_status in {
                "credit_risk_accepted",
                "release_pending",
                "released",
                "received",
            }
        )
        if old_status != "payment_instructed" and not payment_instruction_still_applies:
            raise ValueError(
                "The buyer can record payment only after the seller sends bank details with a payment code"
            )
    if event_key == "payment.received" and old_status not in {"payment_claimed", "payment_under_review"}:
        raise ValueError("The seller can acknowledge payment only after the buyer records it as sent")
    if event_key == "credit.risk_accepted":
        if not deferred_credit:
            raise ValueError("Credit risk acceptance is only for release-before-payment agreements")
        if old_status not in {"agreed", "payment_instructed", "release_pending"}:
            raise ValueError("Credit risk can be accepted only after deferred-credit terms are agreed")
        if event_meta.get("seller_accepts_credit_risk") is not True:
            raise ValueError("Seller must explicitly accept the release-before-payment risk")
        risk_basis = _safe_str(event_meta.get("risk_decision_basis")).lower()
        if risk_basis not in {
            "known_buyer",
            "trustslip_checked",
            "merchant_verification_checked",
            "known_or_trustslip_checked",
            "known_or_merchant_verification_checked",
        }:
            raise ValueError("Credit risk acceptance needs a known-buyer or Merchant Verification basis")
        if _safe_str(event_meta.get("merchant_verification_scope")).lower() != "release_before_payment":
            raise ValueError("Merchant Verification can be recorded here only for release before payment")
    if event_key == "release.recorded":
        allowed_release_statuses = {"payment_received"}
        if deferred_credit:
            allowed_release_statuses.add("credit_risk_accepted")
        if old_status not in allowed_release_statuses:
            if deferred_credit:
                raise ValueError(
                    "Release-before-payment requires the seller to check the buyer and explicitly accept the credit risk"
                )
            raise ValueError("Release follows seller payment acknowledgement")
    if event_key == "release.declined" and old_status not in {
        "payment_received",
        "credit_risk_accepted",
        "release_pending",
    }:
        raise ValueError("Release can be paused only when fulfilment is ready to continue")
    if event_key in {"receipt.confirmed", "receipt.not_received"} and old_status != "released":
        raise ValueError("Buyer receipt confirmation follows seller release")

    if event_key == "terms.reissued":
        if old_status not in {"amendment_requested", "awaiting_seller_review"}:
            raise ValueError("The seller can reissue terms only after a buyer request or a buyer proposal.")
        revision = event_meta.get("terms_update") if isinstance(event_meta.get("terms_update"), dict) else event_meta
        item_title = _safe_str(revision.get("item_title"))[:160]
        quantity = _safe_str(revision.get("quantity"))[:120]
        terms_summary = _safe_str(revision.get("terms_summary"))
        payment_timing = _safe_str(revision.get("payment_timing"), "pay_now").lower()
        requested_fulfilment_method = _safe_str(revision.get("fulfilment_method"))
        if requested_fulfilment_method and not _fulfilment_method(requested_fulfilment_method):
            raise ValueError("fulfilment_method must be collection, delivery, or on_request")
        fulfilment_method = _fulfilment_method(requested_fulfilment_method) or _fulfilment_method(
            (trade.meta if isinstance(trade.meta, dict) else {}).get("fulfilment_method")
        )
        amount = _amount(revision.get("amount"))
        currency = _currency(revision.get("currency"))
        if not item_title or not quantity or not terms_summary or amount is None:
            raise ValueError("Reissued Trade Record needs item, quantity, amount, currency, and terms")
        if payment_timing not in {"pay_now", "deferred_credit"}:
            raise ValueError("payment_timing must be pay_now or deferred_credit")
        trade.item_title = item_title
        trade.terms_summary = terms_summary
        trade.amount = amount
        trade.currency = currency
        revision_meta = {
            "quantity": quantity,
            "payment_timing": payment_timing,
            "deferred_credit": payment_timing == "deferred_credit",
            "merchant_verification_relevant": payment_timing == "deferred_credit",
        }
        if fulfilment_method:
            revision_meta["fulfilment_method"] = fulfilment_method
        trade.meta = _merge_meta(
            trade.meta if isinstance(trade.meta, dict) else {},
            revision,
            revision_meta,
        )

    if payload.expected_payment_id is not None:
        trade.expected_payment_id = _positive_int(payload.expected_payment_id)
    if payload.shipment_pack_id:
        trade.shipment_pack_id = _safe_str(payload.shipment_pack_id)
    if payload.evidence_pack_id:
        trade.evidence_pack_id = _safe_str(payload.evidence_pack_id)
    if payload.trust_slip_code:
        trade.trust_slip_code = _safe_str(payload.trust_slip_code)

    for key, value in effects.items():
        setattr(trade, key, value)

    if event_key == "dispute.resolved":
        resolution_outcome = _safe_str(resolution_proposal.get("outcome")).lower()
        if resolution_outcome == "cancel_trade":
            trade.status = "cancelled"
        else:
            resume_status = _safe_str(resolution_proposal.get("resume_status"), "released").lower()
            if resume_status in {"disputed", "not_received", "closed", "cancelled"}:
                resume_status = (
                    "released"
                    if _trade_state_value(trade, "release_status") in RELEASE_RECORDED_VALUES
                    else "agreed"
                )
            trade.status = resume_status
            if _trade_state_value(trade, "receipt_status") in RECEIPT_NOT_RECEIVED_VALUES:
                trade.receipt_status = "not_confirmed"
    if event_key in {"dispute.resolution_rejected", "dispute.resolved"}:
        next_trade_meta = dict(trade.meta if isinstance(trade.meta, dict) else {})
        next_trade_meta.pop(RESOLUTION_PROPOSAL_META_KEY, None)
        trade.meta = next_trade_meta

    if trade.status in TERMINAL_STATUSES and trade.closed_at is None:
        trade.closed_at = _now_utc()
    trade.updated_at = _now_utc()

    persisted_fulfilment_method = _fulfilment_method(
        (trade.meta if isinstance(trade.meta, dict) else {}).get("fulfilment_method")
    )
    if persisted_fulfilment_method:
        event_meta = _merge_meta(
            event_meta,
            {"fulfilment_method": persisted_fulfilment_method},
        )

    meta = _merge_meta(
        {
            "source": "protected_trade_record",
            "trade_id": int(trade.id),
            "trade_code": trade.trade_code,
            "boundary_note": BOUNDARY_NOTE,
            "payment_status": trade.payment_status,
            "release_status": trade.release_status,
            "receipt_status": trade.receipt_status,
            "dispute_status": trade.dispute_status,
            "expected_payment_id": trade.expected_payment_id,
            "shipment_pack_id": trade.shipment_pack_id,
            "evidence_pack_id": trade.evidence_pack_id,
            "trust_slip_code": trade.trust_slip_code,
        },
        event_meta,
        {TRADE_ACTION_FINGERPRINT_META_KEY: action_fingerprint},
    )

    trust_event: TrustEvent = log_trust_event(
        db,
        event_type=_trust_event_type(event_key),
        clan_id=trade.clan_id,
        actor_user_id=actor_id,
        subject_user_id=_subject_user_id(trade, actor_id),
        meta=meta,
        commit=False,
        refresh=False,
    )
    db.flush()

    event = ProtectedTradeEvent(
        trade_id=int(trade.id),
        actor_user_id=actor_id,
        event_type=_trust_event_type(event_key),
        status_from=old_status,
        status_to=str(trade.status or old_status),
        trust_event_id=int(trust_event.id),
        note=_safe_str(payload.note) or None,
        meta_json=_json(meta),
        created_at=_now_utc(),
    )
    db.add(trade)
    db.add(event)

    if event_key in {"payment.received", "trade.cancelled"}:
        sync_vault_video_entitlement(db, trade=trade, commit=False)

    if commit:
        db.commit()
        db.refresh(event)
        db.refresh(trade)
    else:
        db.flush()
        db.refresh(event)

    return event


def _payment_reference_for_trade() -> str:
    return f"GSNTP{secrets.token_hex(6).upper()}"


def _payment_meta(raw: Optional[str]) -> Dict[str, Any]:
    if not raw:
        return {}
    try:
        value = json.loads(raw)
        return value if isinstance(value, dict) else {}
    except Exception:
        return {}


def _payout_sort_code(note: Any) -> str:
    for part in _safe_str(note).split("|"):
        text = _safe_str(part)
        lower = text.lower()
        if lower.startswith("sort code:") or lower.startswith("uk sort code:"):
            return _safe_str(text.split(":", 1)[1])
    return ""


def _payout_labeled_value(note: Any, labels: tuple[str, ...]) -> str:
    wanted = tuple(label.lower() for label in labels)
    for part in _safe_str(note).split("|"):
        text = _safe_str(part)
        lower = text.lower()
        for label in wanted:
            prefix = f"{label}:"
            if lower.startswith(prefix):
                return _safe_str(text.split(":", 1)[1])
    return ""


def _seller_payout_snapshot(row: UserPayoutDestination) -> Dict[str, Any]:
    account_name = _safe_str(row.destination_name)
    account_number = _safe_str(row.account_number)
    bank_name = _safe_str(row.bank_name)
    if (
        not account_name
        or not account_number
        or not bank_name
        or account_number == "000000"
        or bank_name.lower().startswith("pending")
    ):
        raise ValueError(
            "Saved seller account details are incomplete. Open Account details and save the account name, number, and bank first."
        )
    return {
        "payout_destination_id": int(row.id),
        "account_name": account_name,
        "account_number": account_number,
        "bank_name": bank_name,
        "sort_code": _payout_sort_code(row.note) or None,
        "routing_number": _payout_labeled_value(row.note, ("routing number",)) or None,
        "iban": _payout_labeled_value(row.note, ("iban",)) or None,
        "swift_bic": _payout_labeled_value(row.note, ("swift/bic", "swift", "bic")) or None,
        "country": _safe_str(row.country) or None,
        "destination_currency": _safe_str(row.currency).upper() or None,
        "verification_status": _safe_str(row.verification_status) or "recorded",
    }


def _protected_trade_payment_payload(
    *,
    trade: ProtectedTradeRecord,
    expected: ExpectedPayment,
) -> Dict[str, Any]:
    meta = _payment_meta(expected.meta_json)
    snapshot = meta.get("seller_payout_snapshot")
    if not isinstance(snapshot, dict):
        raise ValueError("Trade Record payment account snapshot is unavailable")
    return {
        "expected_payment_id": int(expected.id),
        "protected_trade_id": int(trade.id),
        "trade_code": _safe_str(trade.trade_code),
        "payment_reference": _safe_str(expected.reference_display),
        "item_title": _safe_str(trade.item_title, "Trade Record item"),
        "amount": expected.amount,
        "currency": _safe_str(expected.currency, "NGN").upper(),
        "account_name": _safe_str(snapshot.get("account_name")),
        "account_number": _safe_str(snapshot.get("account_number")),
        "bank_name": _safe_str(snapshot.get("bank_name")),
        "sort_code": _safe_str(snapshot.get("sort_code")) or None,
        "routing_number": _safe_str(snapshot.get("routing_number")) or None,
        "iban": _safe_str(snapshot.get("iban")) or None,
        "swift_bic": _safe_str(snapshot.get("swift_bic")) or None,
        "country": _safe_str(snapshot.get("country")) or None,
        "direct_to_seller": True,
        "automatic_bank_reconciliation": False,
        "boundary_note": PROTECTED_TRADE_PAYMENT_BOUNDARY_NOTE,
        "due_at": expected.due_at,
    }


def create_or_get_seller_payment_reference(
    db: Session,
    *,
    trade: ProtectedTradeRecord,
    current_user: User,
    record_instruction: bool = True,
) -> Dict[str, Any]:
    seller_user_id = _positive_int(trade.seller_user_id)
    buyer_user_id = _positive_int(trade.buyer_user_id)
    actor_user_id = _positive_int(getattr(current_user, "id", None))
    clan_id = _positive_int(trade.clan_id)
    if not seller_user_id or actor_user_id != seller_user_id:
        raise PermissionError("Only the seller can send payment details for this trade")
    if not buyer_user_id:
        raise ValueError("Add the buyer before sending payment details")
    if not clan_id:
        raise ValueError("Trade Record must belong to a community")
    if trade.status in TERMINAL_STATUSES:
        raise ValueError("This Trade Record is already closed or cancelled")
    if _safe_str(trade.status).lower() not in TERMS_ACCEPTED_STATUSES:
        raise ValueError("The buyer must accept the seller's Trade Record agreement before payment details are sent")
    if trade.amount is None or Decimal(str(trade.amount)) <= Decimal("0"):
        raise ValueError("Agree and record the exact trade amount before sending payment details")

    if trade.expected_payment_id:
        expected = db.get(ExpectedPayment, int(trade.expected_payment_id))
        if expected is None:
            raise ValueError("The linked payment reference no longer exists")
        meta = _payment_meta(expected.meta_json)
        if (
            _safe_str(expected.expected_type).lower() != PROTECTED_TRADE_PAYMENT_EXPECTED_TYPE
            or int(meta.get("protected_trade_id") or 0) != int(trade.id)
            or int(meta.get("seller_user_id") or 0) != seller_user_id
            or int(meta.get("buyer_user_id") or 0) != buyer_user_id
        ):
            raise ValueError("This trade is linked to a different payment record")
        existing_trade_meta = trade.meta if isinstance(trade.meta, dict) else {}
        if _safe_str(existing_trade_meta.get("payment_reference")) != _safe_str(expected.reference_display):
            trade.meta = _merge_meta(
                existing_trade_meta,
                {
                    "payment_reference": _safe_str(expected.reference_display),
                    "payment_reference_expected_payment_id": int(expected.id),
                    "payment_reference_scope": "seller_direct",
                },
            )
            db.add(trade)
            db.commit()
            db.refresh(trade)
        if record_instruction:
            instruction_event_type = _trust_event_type("payment.instruction_added")
            instruction_exists = (
                db.query(ProtectedTradeEvent)
                .filter(
                    ProtectedTradeEvent.trade_id == int(trade.id),
                    ProtectedTradeEvent.event_type == instruction_event_type,
                )
                .first()
            )
            if instruction_exists is None:
                add_trade_event(
                    db,
                    trade=trade,
                    payload=ProtectedTradeEventIn(
                        event_type="payment.instruction_added",
                        expected_payment_id=int(expected.id),
                        note="Seller sent direct payment details with a Trade Record reference.",
                        meta={
                            "payment_reference": _safe_str(expected.reference_display),
                            "payment_beneficiary_scope": "seller_direct",
                            "automatic_bank_reconciliation": False,
                            "boundary": PROTECTED_TRADE_PAYMENT_BOUNDARY_NOTE,
                        },
                    ),
                    current_user=current_user,
                    commit=False,
                )
                db.commit()
                db.refresh(trade)
        return _protected_trade_payment_payload(trade=trade, expected=expected)

    destination = (
        db.query(UserPayoutDestination)
        .filter(UserPayoutDestination.user_id == seller_user_id)
        .first()
    )
    if destination is None:
        raise ValueError(
            "Seller account details are missing. Open Account details and save them first."
        )
    payout_snapshot = _seller_payout_snapshot(destination)
    payment_reference = _payment_reference_for_trade()
    trade_meta = trade.meta if isinstance(trade.meta, dict) else {}
    expected = create_expected_payment(
        db,
        clan_id=clan_id,
        user_id=buyer_user_id,
        expected_type=PROTECTED_TRADE_PAYMENT_EXPECTED_TYPE,
        amount=trade.amount,
        currency=_safe_str(trade.currency, "NGN").upper(),
        reference_display=payment_reference,
        meta={
            "source": "protected_trade.seller_payment_reference",
            "payment_context": "protected_trade_direct_seller",
            "payment_beneficiary_scope": "seller_direct",
            "protected_trade_id": int(trade.id),
            "trade_code": _safe_str(trade.trade_code),
            "seller_user_id": seller_user_id,
            "buyer_user_id": buyer_user_id,
            "shop_id": _positive_int(trade.shop_id),
            "product_id": _positive_int(trade.product_id),
            "source_demand_id": _positive_int(trade_meta.get("source_demand_id")),
            "agreement_version": _safe_str(trade_meta.get("agreement_version")) or _agreement_version_for_trade(trade),
            "seller_payout_snapshot": payout_snapshot,
            "direct_to_seller": True,
            "automatic_bank_reconciliation": False,
            "not_escrow": True,
            "not_money_custody": True,
            "not_bank_confirmation": True,
            "boundary": PROTECTED_TRADE_PAYMENT_BOUNDARY_NOTE,
        },
        commit=False,
        refresh=False,
    )
    trade.expected_payment_id = int(expected.id)
    trade.meta = _merge_meta(
        trade_meta,
        {
            "payment_reference": payment_reference,
            "payment_reference_expected_payment_id": int(expected.id),
            "payment_reference_scope": "seller_direct",
            "agreement_version": _safe_str(trade_meta.get("agreement_version")) or _agreement_version_for_trade(trade),
        },
    )
    db.flush()
    if not record_instruction:
        db.commit()
        db.refresh(expected)
        db.refresh(trade)
        return _protected_trade_payment_payload(trade=trade, expected=expected)
    add_trade_event(
        db,
        trade=trade,
        payload=ProtectedTradeEventIn(
            event_type="payment.instruction_added",
            expected_payment_id=int(expected.id),
            note="Seller sent direct payment details with a Trade Record reference.",
            meta={
                "payment_reference": payment_reference,
                "payment_beneficiary_scope": "seller_direct",
                "automatic_bank_reconciliation": False,
                "boundary": PROTECTED_TRADE_PAYMENT_BOUNDARY_NOTE,
            },
        ),
        current_user=current_user,
        commit=False,
    )
    db.commit()
    db.refresh(expected)
    db.refresh(trade)
    return _protected_trade_payment_payload(trade=trade, expected=expected)


def get_trade_for_user(
    db: Session,
    *,
    trade_id: int,
    current_user: User,
) -> ProtectedTradeRecord:
    trade = db.get(ProtectedTradeRecord, int(trade_id))
    if trade is None:
        raise LookupError("Trade Record not found")
    assert_trade_access(trade, current_user)
    return trade


def list_trades_for_user(
    db: Session,
    *,
    current_user: User,
    status: Optional[str] = None,
    limit: int = 50,
) -> list[ProtectedTradeRecord]:
    user_id = _positive_int(getattr(current_user, "id", None))
    if not user_id:
        raise PermissionError("Not authenticated")

    q = db.query(ProtectedTradeRecord)
    if not _is_admin(current_user):
        q = q.filter(
            or_(
                ProtectedTradeRecord.creator_user_id == user_id,
                ProtectedTradeRecord.seller_user_id == user_id,
                ProtectedTradeRecord.buyer_user_id == user_id,
            )
        )
    if status:
        q = q.filter(ProtectedTradeRecord.status == _safe_str(status).lower())
    return (
        q.order_by(ProtectedTradeRecord.updated_at.desc(), ProtectedTradeRecord.id.desc())
        .limit(max(1, min(int(limit or 50), 200)))
        .all()
    )


def list_trade_events(
    db: Session,
    *,
    trade_id: int,
    limit: int = 100,
) -> list[ProtectedTradeEvent]:
    return (
        db.query(ProtectedTradeEvent)
        .filter(ProtectedTradeEvent.trade_id == int(trade_id))
        .order_by(ProtectedTradeEvent.id.asc())
        .limit(max(1, min(int(limit or 100), 500)))
        .all()
    )
