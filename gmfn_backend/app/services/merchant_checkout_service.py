from __future__ import annotations

import hashlib
import json
import os
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any, Mapping, Optional, Protocol

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.merchant_checkout_models import MerchantStripeAccount, ProtectedTradePaymentAttempt
from app.db.models import MarketplacePrivateConversation, MarketplaceProduct, MarketplaceShop, ProtectedTradeRecord, User
from app.schemas.merchant_checkout import MerchantCheckoutCreateIn
from app.schemas.protected_trades import ProtectedTradeCreateIn
from app.services.payment_operations_policy import PaymentOperationsSuspended, require_payment_operations_enabled
from app.services.protected_trade_service import create_trade, trade_to_dict


MERCHANT_STRIPE_PURPOSE = "gsn_merchant_marketplace_checkout"
MERCHANT_STRIPE_PROVIDER_KEY = "stripe-connect-direct-charge"
BOUNDARY = (
    "Checkout payment status is server-verified and idempotent. It is separate from delivery, "
    "seller release, settlement, receipt and dispute outcomes. GSN does not hold merchant funds."
)


class MerchantCheckoutError(RuntimeError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


class MerchantStripeAdapter(Protocol):
    provider_key: str

    def create_session(
        self,
        *,
        account: MerchantStripeAccount,
        attempt: ProtectedTradePaymentAttempt,
        trade: ProtectedTradeRecord,
        success_url: str,
        cancel_url: str,
    ) -> Mapping[str, Any]: ...

    def create_onboarding_link(
        self, *, merchant: User, country: str, return_url: str, refresh_url: str,
        connected_account_id: Optional[str] = None,
    ) -> Mapping[str, Any]: ...

    def retrieve_account(self, *, connected_account_id: str) -> Mapping[str, Any]: ...


class StripeMerchantCheckoutAdapter:
    provider_key = MERCHANT_STRIPE_PROVIDER_KEY

    def __init__(self, *, client: Any, mode: str) -> None:
        self.client = client
        self.mode = str(mode)

    @classmethod
    def from_environment(cls) -> "StripeMerchantCheckoutAdapter":
        import stripe

        secret = str(os.getenv("STRIPE_SECRET_KEY", "") or "").strip()
        mode = str(os.getenv("GSN_STRIPE_MODE", "test") or "test").strip().lower()
        expected = "sk_live_" if mode == "live" else "sk_test_"
        restricted = "rk_live_" if mode == "live" else "rk_test_"
        if not secret or not secret.startswith((expected, restricted)):
            raise MerchantCheckoutError("stripe_secret_key_mode_mismatch", "Stripe secret key does not match the configured mode.")
        return cls(client=stripe.StripeClient(secret), mode=mode)

    def create_onboarding_link(
        self, *, merchant: User, country: str, return_url: str, refresh_url: str,
        connected_account_id: Optional[str] = None,
    ) -> Mapping[str, Any]:
        account = (
            self.client.v1.accounts.retrieve(str(connected_account_id))
            if connected_account_id
            else self.client.v1.accounts.create(
                {
                    "type": "express",
                    "country": str(country).upper(),
                    "email": str(merchant.email),
                    "capabilities": {
                        "card_payments": {"requested": True},
                        "transfers": {"requested": True},
                    },
                }
            )
        )
        account_data = _as_mapping(account)
        account_id = str(account_data.get("id") or "")
        if not account_id:
            raise MerchantCheckoutError("stripe_connected_account_missing", "Stripe did not return a connected account id.")
        link = self.client.v1.account_links.create(
            {
                "account": account_id,
                "refresh_url": str(refresh_url),
                "return_url": str(return_url),
                "type": "account_onboarding",
            }
        )
        link_data = _as_mapping(link)
        return {
            "connected_account_id": account_id,
            "url": str(link_data.get("url") or ""),
            "stripe_mode": self.mode,
            "livemode": bool(account_data.get("livemode")),
            "country": str(account_data.get("country") or country).upper(),
            "default_currency": str(account_data.get("default_currency") or "").upper() or None,
        }

    def create_session(
        self,
        *,
        account: MerchantStripeAccount,
        attempt: ProtectedTradePaymentAttempt,
        trade: ProtectedTradeRecord,
        success_url: str,
        cancel_url: str,
    ) -> Mapping[str, Any]:
        if not success_url or not cancel_url:
            raise MerchantCheckoutError("merchant_checkout_urls_required", "Merchant checkout success and cancel URLs are required.")
        metadata = {
            "gsn_purpose": MERCHANT_STRIPE_PURPOSE,
            "gsn_payment_attempt_id": str(int(attempt.id)),
            "gsn_trade_id": str(int(trade.id)),
            "gsn_trade_code": str(trade.trade_code),
            "gsn_buyer_user_id": str(int(trade.buyer_user_id or 0)),
            "gsn_seller_user_id": str(int(trade.seller_user_id or 0)),
            "gsn_shop_id": str(int(trade.shop_id or 0)),
            "gsn_product_id": str(int(trade.product_id or 0)),
            "gsn_amount_minor": str(int(attempt.amount_minor)),
            "gsn_currency": str(attempt.currency).upper(),
        }
        session = self.client.v1.checkout.sessions.create(
            {
                "mode": "payment",
                "client_reference_id": str(trade.trade_code),
                "success_url": str(success_url),
                "cancel_url": str(cancel_url),
                "line_items": [{
                    "quantity": 1,
                    "price_data": {
                        "currency": str(attempt.currency).lower(),
                        "unit_amount": int(attempt.amount_minor),
                        "product_data": {"name": str(trade.item_title or "GSN marketplace order")},
                    },
                }],
                "metadata": metadata,
                "payment_intent_data": {"metadata": metadata},
            },
            options={
                "stripe_account": str(account.connected_account_id),
                "idempotency_key": str(attempt.idempotency_key),
            },
        )
        data = _as_mapping(session)
        if bool(data.get("livemode")) != (self.mode == "live"):
            raise MerchantCheckoutError("stripe_session_mode_mismatch", "Stripe session mode does not match the configured mode.")
        return data

    def retrieve_account(self, *, connected_account_id: str) -> Mapping[str, Any]:
        return _as_mapping(self.client.v1.accounts.retrieve(str(connected_account_id)))


def _enabled(name: str) -> bool:
    return str(os.getenv(name, "0") or "0").strip().lower() in {"1", "true", "yes", "on"}


def merchant_checkout_enabled() -> bool:
    return _enabled("GSN_MERCHANT_CHECKOUT_ENABLED")


def merchant_stripe_connect_enabled() -> bool:
    return _enabled("GSN_MERCHANT_STRIPE_CONNECT_ENABLED")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _fingerprint(value: Mapping[str, Any]) -> str:
    payload = json.dumps(dict(value), sort_keys=True, separators=(",", ":"), default=str)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def _json(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, default=str)


def _as_mapping(value: Any) -> Mapping[str, Any]:
    if isinstance(value, Mapping):
        return value
    to_dict = getattr(value, "to_dict", None)
    if callable(to_dict):
        result = to_dict(recursive=True)
        return result if isinstance(result, Mapping) else {}
    try:
        return dict(value)
    except (TypeError, ValueError):
        return {}


def _object_id(value: Any) -> str:
    if isinstance(value, str):
        return value
    return str(_as_mapping(value).get("id") or "")


def _money(value: Any, *, field: str) -> Decimal:
    try:
        amount = Decimal(str(value).replace(",", "").strip()).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    except (InvalidOperation, ValueError) as exc:
        raise MerchantCheckoutError("invalid_product_price", f"{field} is not a valid amount") from exc
    if amount <= Decimal("0.00"):
        raise MerchantCheckoutError("invalid_product_price", f"{field} must be greater than zero")
    return amount


def _nonnegative_money(value: Any, *, field: str) -> Decimal:
    try:
        amount = Decimal(str(value).replace(",", "").strip()).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    except (InvalidOperation, ValueError) as exc:
        raise MerchantCheckoutError("invalid_delivery_amount", f"{field} is not a valid amount") from exc
    if amount < Decimal("0.00"):
        raise MerchantCheckoutError("invalid_delivery_amount", f"{field} cannot be negative")
    return amount


def _amount_minor(amount: Decimal, currency: str) -> int:
    if str(currency).upper() in {"JPY", "KRW"}:
        return int(amount.quantize(Decimal("1")))
    return int((amount * Decimal("100")).quantize(Decimal("1")))


def _trade_code(idempotency_key: str, *, buyer_id: int, product_id: int, quantity: int) -> str:
    digest = hashlib.sha256(
        f"{buyer_id}:{product_id}:{quantity}:{idempotency_key}".encode("utf-8")
    ).hexdigest()[:24].upper()
    return f"GSN-CHECKOUT-{digest}"


def _account_out(row: Optional[MerchantStripeAccount], *, merchant_user_id: int) -> dict[str, Any]:
    if row is None:
        return {
            "configured": False,
            "merchant_user_id": int(merchant_user_id),
            "eligible": False,
            "boundary": "Stripe Connect is not configured for this merchant; no payment can be started.",
        }
    mode = str(os.getenv("GSN_STRIPE_MODE", "test") or "test").strip().lower()
    eligible = bool(
        row.onboarding_status == "complete"
        and row.details_submitted
        and row.charges_enabled
        and row.payouts_enabled
        and row.stripe_mode == mode
        and bool(row.livemode) == (mode == "live")
    )
    return {
        "configured": True,
        "merchant_user_id": int(merchant_user_id),
        "connected_account_id": row.connected_account_id,
        "country": row.country,
        "default_currency": row.default_currency,
        "stripe_mode": row.stripe_mode,
        "onboarding_status": row.onboarding_status,
        "details_submitted": bool(row.details_submitted),
        "charges_enabled": bool(row.charges_enabled),
        "payouts_enabled": bool(row.payouts_enabled),
        "eligible": eligible,
        "boundary": "Direct Stripe charge is created on the merchant connected account, not the GSN Pipeline Credit account.",
    }


def _sync_account_row(row: MerchantStripeAccount, provider: Mapping[str, Any]) -> None:
    details_submitted = bool(provider.get("details_submitted"))
    charges_enabled = bool(provider.get("charges_enabled"))
    payouts_enabled = bool(provider.get("payouts_enabled"))
    previously_complete = str(row.onboarding_status or "").lower() == "complete"
    disabled_reason = str(
        _as_mapping(provider.get("requirements")).get("disabled_reason") or ""
    ).strip()
    if details_submitted and charges_enabled and payouts_enabled:
        status = "complete"
    elif previously_complete and (disabled_reason or not charges_enabled or not payouts_enabled):
        status = "suspended"
    else:
        status = "pending"
    row.details_submitted = details_submitted
    row.charges_enabled = charges_enabled
    row.payouts_enabled = payouts_enabled
    row.livemode = bool(provider.get("livemode"))
    row.country = str(provider.get("country") or row.country or "").upper() or None
    row.default_currency = str(provider.get("default_currency") or row.default_currency or "").upper() or None
    row.onboarding_status = status
    row.last_synced_at = _now()
    row.updated_at = _now()


def merchant_stripe_readiness(db: Session, *, merchant_user_id: int) -> dict[str, Any]:
    row = db.query(MerchantStripeAccount).filter_by(merchant_user_id=int(merchant_user_id)).one_or_none()
    return _account_out(row, merchant_user_id=int(merchant_user_id))


def begin_merchant_stripe_onboarding(
    db: Session,
    *,
    merchant: User,
    country: str,
    return_url: str,
    refresh_url: str,
    adapter: MerchantStripeAdapter,
) -> dict[str, Any]:
    _require_feature()
    if not merchant_stripe_connect_enabled():
        raise MerchantCheckoutError("merchant_stripe_connect_disabled", "Merchant Stripe Connect is disabled.")
    existing = db.query(MerchantStripeAccount).filter_by(merchant_user_id=int(merchant.id)).one_or_none()
    result = _as_mapping(
        adapter.create_onboarding_link(
            merchant=merchant,
            country=str(country).upper(),
            return_url=return_url,
            refresh_url=refresh_url,
            connected_account_id=(str(existing.connected_account_id) if existing else None),
        )
    )
    connected_account_id = str(result.get("connected_account_id") or "")
    if not connected_account_id or not str(result.get("url") or ""):
        raise MerchantCheckoutError("stripe_onboarding_link_incomplete", "Stripe did not return a usable onboarding link.")
    row = existing
    if row is None:
        row = MerchantStripeAccount(
            merchant_user_id=int(merchant.id), connected_account_id=connected_account_id,
            country=str(result.get("country") or country).upper(),
            default_currency=str(result.get("default_currency") or "").upper() or None,
            stripe_mode=str(result.get("stripe_mode") or "test"),
            onboarding_status="pending", livemode=bool(result.get("livemode")),
            created_at=_now(), updated_at=_now(),
        )
        db.add(row)
    elif str(row.connected_account_id) != connected_account_id:
        raise MerchantCheckoutError("stripe_connected_account_replacement_blocked", "A different connected account is already bound to this merchant.")
    db.commit()
    db.refresh(row)
    return {"onboarding_url": str(result.get("url")), **_account_out(row, merchant_user_id=int(merchant.id))}


def sync_merchant_stripe_readiness(
    db: Session, *, merchant_user_id: int, adapter: MerchantStripeAdapter
) -> dict[str, Any]:
    row = db.query(MerchantStripeAccount).filter_by(merchant_user_id=int(merchant_user_id)).one_or_none()
    if row is None:
        return _account_out(None, merchant_user_id=int(merchant_user_id))
    if not merchant_stripe_connect_enabled():
        raise MerchantCheckoutError("merchant_stripe_connect_disabled", "Merchant Stripe Connect is disabled.")
    provider = _as_mapping(adapter.retrieve_account(connected_account_id=str(row.connected_account_id)))
    if not provider:
        raise MerchantCheckoutError("stripe_account_refresh_incomplete", "Stripe did not return the connected account status.")
    if bool(provider.get("livemode")) != (str(os.getenv("GSN_STRIPE_MODE", "test")).strip().lower() == "live"):
        raise MerchantCheckoutError("stripe_account_mode_mismatch", "Stripe account mode does not match the configured mode.")
    _sync_account_row(row, provider)
    db.commit()
    db.refresh(row)
    return _account_out(row, merchant_user_id=int(merchant_user_id))


def _require_feature() -> None:
    if not merchant_checkout_enabled():
        raise MerchantCheckoutError("merchant_checkout_disabled", "Merchant checkout is disabled.")


def _load_product(db: Session, *, product_id: int, shop_id: int) -> tuple[MarketplaceProduct, MarketplaceShop]:
    product = db.get(MarketplaceProduct, int(product_id))
    shop = db.get(MarketplaceShop, int(shop_id))
    if product is None or shop is None or not bool(product.is_active) or not bool(shop.is_active):
        raise MerchantCheckoutError("product_unavailable", "This product is not available for checkout.")
    if int(product.shop_id) != int(shop.id) or int(product.seller_user_id) != int(shop.owner_user_id):
        raise MerchantCheckoutError("seller_binding_invalid", "The product, shop and seller do not match.")
    return product, shop


def _verify_conversation(
    db: Session, *, conversation_id: int, buyer_user_id: int, seller_user_id: int
) -> MarketplacePrivateConversation:
    conversation = db.get(MarketplacePrivateConversation, int(conversation_id))
    if conversation is None or str(conversation.status).lower() != "active":
        raise MerchantCheckoutError("conversation_unavailable", "The protected conversation is not active.")
    participants = {int(conversation.participant_low_user_id), int(conversation.participant_high_user_id)}
    if participants != {int(buyer_user_id), int(seller_user_id)}:
        raise MerchantCheckoutError("conversation_binding_invalid", "The conversation is not between this buyer and seller.")
    return conversation


def _attempt_out(
    attempt: ProtectedTradePaymentAttempt,
    *,
    trade: ProtectedTradeRecord,
    checkout_url: Optional[str] = None,
) -> dict[str, Any]:
    return {
        "attempt_id": int(attempt.id),
        "trade_id": int(trade.id),
        "trade_code": str(trade.trade_code),
        "payment_method": str(attempt.payment_method),
        "status": str(attempt.status),
        "amount_minor": int(attempt.amount_minor),
        "currency": str(attempt.currency),
        "checkout_url": checkout_url,
        "bank_transfer_next_step": (
            "The seller must issue the existing direct bank-transfer instruction from this Trade Record."
            if attempt.payment_method == "bank_transfer" else None
        ),
        "payment_confirmation_separate_from_delivery": True,
        "boundary": BOUNDARY,
    }


def _start_stripe_session(
    db: Session,
    *,
    account: MerchantStripeAccount,
    attempt: ProtectedTradePaymentAttempt,
    trade: ProtectedTradeRecord,
    adapter: MerchantStripeAdapter,
) -> dict[str, Any]:
    require_payment_operations_enabled()
    if not merchant_stripe_connect_enabled():
        raise MerchantCheckoutError("merchant_stripe_connect_disabled", "Merchant Stripe Connect is disabled.")
    session = _as_mapping(
        adapter.create_session(
            account=account, attempt=attempt, trade=trade,
            success_url=str(os.getenv("GSN_MERCHANT_CHECKOUT_SUCCESS_URL", "")),
            cancel_url=str(os.getenv("GSN_MERCHANT_CHECKOUT_CANCEL_URL", "")),
        )
    )
    session_id = str(session.get("id") or "")
    checkout_url = str(session.get("url") or "")
    if not session_id or not checkout_url:
        raise MerchantCheckoutError("merchant_stripe_session_incomplete", "Stripe did not return a checkout session.")
    attempt.provider_session_id = session_id
    attempt.status = "pending"
    attempt.failure_code = None
    attempt.cancelled_at = None
    attempt.meta = {"checkout_url": checkout_url, "session_livemode": bool(session.get("livemode"))}
    attempt.updated_at = _now()
    db.commit()
    db.refresh(attempt)
    return _attempt_out(attempt, trade=trade, checkout_url=checkout_url)


def create_checkout(
    db: Session,
    *,
    current_user: User,
    payload: MerchantCheckoutCreateIn,
    adapter: Optional[MerchantStripeAdapter] = None,
) -> dict[str, Any]:
    _require_feature()
    buyer_id = int(current_user.id)
    existing_trade = db.get(ProtectedTradeRecord, int(payload.trade_id)) if payload.trade_id else None
    if payload.trade_id and existing_trade is None:
        raise MerchantCheckoutError("trade_not_found", "The agreed Trade Record was not found.")
    if existing_trade is not None:
        product_id = int(existing_trade.product_id or 0)
        shop_id = int(existing_trade.shop_id or 0)
        product, shop = _load_product(db, product_id=product_id, shop_id=shop_id)
        if int(existing_trade.buyer_user_id or 0) != buyer_id:
            raise MerchantCheckoutError("trade_buyer_binding_invalid", "Only the agreed buyer can check out this Trade Record.")
        if payload.product_id and int(payload.product_id) != product_id:
            raise MerchantCheckoutError("checkout_binding_conflict", "The product does not match the agreed Trade Record.")
        if payload.shop_id and int(payload.shop_id) != shop_id:
            raise MerchantCheckoutError("checkout_binding_conflict", "The shop does not match the agreed Trade Record.")
    else:
        if not payload.product_id or not payload.shop_id:
            raise MerchantCheckoutError("product_binding_required", "A product and shop are required for a new checkout.")
        product, shop = _load_product(db, product_id=payload.product_id, shop_id=payload.shop_id)
    seller_id = int(product.seller_user_id)
    if buyer_id == seller_id:
        raise MerchantCheckoutError("seller_cannot_buy_own_product", "A seller cannot buy their own product.")
    if payload.checkout_channel == "conversation":
        if payload.conversation_id is None:
            raise MerchantCheckoutError("conversation_required", "Conversation checkout needs a conversation id.")
        _verify_conversation(
            db, conversation_id=int(payload.conversation_id), buyer_user_id=buyer_id, seller_user_id=seller_id
        )
    elif payload.conversation_id is not None:
        raise MerchantCheckoutError("conversation_not_allowed", "Shop checkout cannot include a conversation id.")

    if existing_trade is not None:
        trade = db.query(ProtectedTradeRecord).filter(ProtectedTradeRecord.id == int(existing_trade.id)).with_for_update().one()
        total = Decimal(str(trade.amount))
        currency = str(trade.currency or "NGN").strip().upper()
        unit_amount = _money((trade.meta or {}).get("unit_amount") or product.price, field="agreed product price")
        order_key = str(trade.trade_code)
    else:
        unit_amount = _money(payload.agreed_product_amount or product.price, field="product price")
        delivery_amount = _nonnegative_money(payload.delivery_amount, field="delivery amount")
        currency = str(product.currency or "NGN").strip().upper()
        total = (unit_amount * int(payload.quantity) + delivery_amount).quantize(Decimal("0.01"))
        order_key = _trade_code(
            payload.idempotency_key,
            buyer_id=buyer_id,
            product_id=int(product.id),
            quantity=int(payload.quantity),
        )
        existing_trade = db.query(ProtectedTradeRecord).filter(ProtectedTradeRecord.trade_code == order_key).one_or_none()
    if existing_trade is not None and payload.trade_id is None:
        if (
            int(existing_trade.buyer_user_id or 0) != buyer_id
            or int(existing_trade.seller_user_id or 0) != seller_id
            or int(existing_trade.product_id or 0) != int(product.id)
            or int(existing_trade.shop_id or 0) != int(shop.id)
            or Decimal(str(existing_trade.amount)) != total
            or str(existing_trade.currency).upper() != currency
        ):
            raise MerchantCheckoutError("checkout_binding_conflict", "This checkout key is bound to a different order.")
        trade = existing_trade
    elif payload.trade_id is None:
        trade = create_trade(
            db,
            payload=ProtectedTradeCreateIn(
                participant_role="buyer",
                seller_user_id=seller_id,
                buyer_user_id=buyer_id,
                clan_id=int(product.clan_id),
                shop_id=int(shop.id),
                product_id=int(product.id),
                item_title=str(product.name),
                amount=str(total),
                currency=currency,
                terms_summary=(
                    f"Listed product checkout; quantity {int(payload.quantity)}; "
                    f"unit price {unit_amount} {currency}; delivery {payload.delivery_amount} {currency}; "
                    f"fulfilment {payload.fulfilment_method}."
                ),
                meta={
                    "quantity": int(payload.quantity),
                    "unit_amount": str(unit_amount),
                    "delivery_amount": str(payload.delivery_amount),
                    "payment_timing": "pay_now",
                    "fulfilment_method": payload.fulfilment_method,
                },
            ),
            current_user=current_user,
            checkout_context={
                "channel": payload.checkout_channel,
                "conversation_id": payload.conversation_id,
                "order_key": order_key,
                "trade_code": order_key,
                "product_snapshot": {
                    "product_id": int(product.id),
                    "shop_id": int(shop.id),
                    "seller_user_id": seller_id,
                    "title": str(product.name),
                    "unit_amount": str(unit_amount),
                    "quantity": int(payload.quantity),
                    "total_amount": str(total),
                    "currency": currency,
                },
            },
        )

    fingerprint = _fingerprint(
        {
            "trade_id": int(trade.id),
            "buyer_user_id": buyer_id,
            "seller_user_id": seller_id,
            "product_id": int(product.id),
            "amount_minor": _amount_minor(total, currency),
            "currency": currency,
            "payment_method": payload.payment_method,
        }
    )
    account = db.query(MerchantStripeAccount).filter_by(merchant_user_id=seller_id).one_or_none()
    account_view = _account_out(account, merchant_user_id=seller_id)
    attempt = (
        db.query(ProtectedTradePaymentAttempt)
        .filter(
            ProtectedTradePaymentAttempt.trade_id == int(trade.id),
            ProtectedTradePaymentAttempt.idempotency_key == payload.idempotency_key,
        )
        .one_or_none()
    )
    if attempt is not None:
        if str(attempt.request_fingerprint) != fingerprint:
            raise MerchantCheckoutError("payment_attempt_idempotency_conflict", "The checkout key was reused for different payment details.")
        if str(attempt.status) in {"failed", "cancelled"} and attempt.payment_method == "stripe":
            if account is None or not account_view["eligible"]:
                raise MerchantCheckoutError("merchant_stripe_not_ready", "The seller is not eligible for direct Stripe checkout.")
            if adapter is None:
                raise MerchantCheckoutError("merchant_stripe_provider_not_configured", "Stripe Connect checkout is not configured.")
            try:
                return _start_stripe_session(
                    db, account=account, attempt=attempt, trade=trade, adapter=adapter
                )
            except Exception:
                db.rollback()
                raise
        return _attempt_out(attempt, trade=trade, checkout_url=(attempt.meta or {}).get("checkout_url") if isinstance(attempt.meta, dict) else None)

    existing_trade_attempt = (
        db.query(ProtectedTradePaymentAttempt)
        .filter(ProtectedTradePaymentAttempt.trade_id == int(trade.id))
        .order_by(ProtectedTradePaymentAttempt.id.asc())
        .first()
    )
    if existing_trade_attempt is not None:
        if str(existing_trade_attempt.request_fingerprint) != fingerprint:
            raise MerchantCheckoutError("payment_attempt_binding_conflict", "This Trade Record is bound to different payment details.")
        return _attempt_out(
            existing_trade_attempt,
            trade=trade,
            checkout_url=(existing_trade_attempt.meta or {}).get("checkout_url") if isinstance(existing_trade_attempt.meta, dict) else None,
        )

    existing_paid = (
        db.query(ProtectedTradePaymentAttempt)
        .filter(ProtectedTradePaymentAttempt.trade_id == int(trade.id))
        .filter(ProtectedTradePaymentAttempt.status.in_(("paid", "verification_pending")))
        .first()
    )
    if existing_paid is not None:
        raise MerchantCheckoutError("trade_already_paid", "This Trade Record already has a verified or pending payment.")

    attempt = ProtectedTradePaymentAttempt(
        trade_id=int(trade.id), buyer_user_id=buyer_id, seller_user_id=seller_id,
        merchant_stripe_account_id=int(account.id) if account is not None else None,
        payment_method=payload.payment_method, provider_key=MERCHANT_STRIPE_PROVIDER_KEY,
        idempotency_key=payload.idempotency_key, request_fingerprint=fingerprint,
        amount_minor=_amount_minor(total, currency), currency=currency,
        status="created", meta_json=_json({"checkout_channel": payload.checkout_channel}),
        created_at=_now(), updated_at=_now(),
    )
    db.add(attempt)
    db.flush()

    if payload.payment_method == "bank_transfer":
        attempt.status = "instruction_pending_seller"
        db.commit()
        db.refresh(attempt)
        return _attempt_out(attempt, trade=trade)

    if not account_view["eligible"]:
        db.rollback()
        raise MerchantCheckoutError("merchant_stripe_not_ready", "The seller is not eligible for direct Stripe checkout.")
    if adapter is None:
        db.rollback()
        raise MerchantCheckoutError("merchant_stripe_provider_not_configured", "Stripe Connect checkout is not configured.")
    try:
        return _start_stripe_session(
            db, account=account, attempt=attempt, trade=trade, adapter=adapter
        )
    except PaymentOperationsSuspended:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise


def process_stripe_event(db: Session, *, event: Mapping[str, Any], now: Optional[datetime] = None) -> dict[str, Any]:
    event_type = str(event.get("type") or "")
    data = _as_mapping(event.get("data"))
    session = _as_mapping(data.get("object"))

    if event_type == "account.updated":
        account_id = str(event.get("account") or session.get("id") or "").strip()
        if not account_id:
            return {"handled": False, "reason": "stripe_account_id_missing"}
        account = (
            db.query(MerchantStripeAccount)
            .filter(MerchantStripeAccount.connected_account_id == account_id)
            .one_or_none()
        )
        if account is None:
            return {"handled": False, "reason": "unrelated_stripe_account"}
        expected_live_mode = str(os.getenv("GSN_STRIPE_MODE", "test") or "test").strip().lower() == "live"
        if bool(session.get("livemode")) != expected_live_mode:
            raise MerchantCheckoutError("stripe_account_mode_mismatch", "Stripe account mode does not match the configured mode.")
        _sync_account_row(account, session)
        db.commit()
        db.refresh(account)
        return {
            "handled": True,
            "reason": "merchant_readiness_updated",
            "merchant_user_id": int(account.merchant_user_id),
            "onboarding_status": str(account.onboarding_status),
            "eligible": bool(
                account.onboarding_status == "complete"
                and account.details_submitted
                and account.charges_enabled
                and account.payouts_enabled
            ),
        }

    metadata = _as_mapping(session.get("metadata"))
    if str(metadata.get("gsn_purpose") or "") != MERCHANT_STRIPE_PURPOSE:
        return {"handled": False, "reason": "unrelated_stripe_event"}
    attempt_id = int(metadata.get("gsn_payment_attempt_id") or 0)
    trade_id = int(metadata.get("gsn_trade_id") or 0)
    account_id = str(event.get("account") or "")
    attempt = db.get(ProtectedTradePaymentAttempt, attempt_id)
    if attempt is None or int(attempt.trade_id) != trade_id:
        raise MerchantCheckoutError("stripe_attempt_binding_invalid", "Stripe event is not bound to a known payment attempt.")
    account = db.get(MerchantStripeAccount, int(attempt.merchant_stripe_account_id or 0))
    trade = db.get(ProtectedTradeRecord, int(attempt.trade_id))
    if account is None or trade is None or account_id != str(account.connected_account_id):
        raise MerchantCheckoutError("stripe_connected_account_mismatch", "Stripe event account does not match the seller.")
    if int(metadata.get("gsn_seller_user_id") or 0) != int(trade.seller_user_id or 0):
        raise MerchantCheckoutError("stripe_seller_binding_invalid", "Stripe event seller does not match the Trade Record.")
    if int(metadata.get("gsn_buyer_user_id") or 0) != int(trade.buyer_user_id or 0):
        raise MerchantCheckoutError("stripe_buyer_binding_invalid", "Stripe event buyer does not match the Trade Record.")
    if int(metadata.get("gsn_amount_minor") or 0) != int(attempt.amount_minor) or str(metadata.get("gsn_currency") or "").upper() != str(attempt.currency).upper():
        raise MerchantCheckoutError("stripe_amount_binding_invalid", "Stripe event amount or currency does not match the Trade Record.")
    if str(session.get("id") or "") != str(attempt.provider_session_id or ""):
        raise MerchantCheckoutError("stripe_session_binding_invalid", "Stripe event session does not match the payment attempt.")
    if int(session.get("amount_total") or 0) != int(attempt.amount_minor) or str(session.get("currency") or "").upper() != str(attempt.currency).upper():
        raise MerchantCheckoutError("stripe_provider_amount_invalid", "Stripe provider amount or currency does not match the payment attempt.")
    if attempt.status == "paid":
        return {"handled": True, "verified": False, "reason": "already_verified", "attempt_id": attempt_id}
    if event_type in {"checkout.session.expired", "payment_intent.canceled"}:
        attempt.status = "cancelled"
        attempt.failure_code = event_type
        attempt.cancelled_at = now or _now()
        db.commit()
        return {"handled": True, "verified": False, "reason": "cancelled", "attempt_id": attempt_id}
    if event_type in {"payment_intent.payment_failed", "checkout.session.async_payment_failed"}:
        attempt.status = "failed"
        attempt.failure_code = str(_as_mapping(session.get("last_payment_error")).get("code") or event_type)
        db.commit()
        return {"handled": True, "verified": False, "reason": "failed", "attempt_id": attempt_id}
    if event_type not in {"checkout.session.completed", "checkout.session.async_payment_succeeded"}:
        return {"handled": True, "verified": False, "reason": "ignored_event", "attempt_id": attempt_id}
    if str(session.get("payment_status") or "") != "paid":
        return {"handled": True, "verified": False, "reason": "payment_not_paid", "attempt_id": attempt_id}
    provider_intent = _object_id(session.get("payment_intent"))
    provider_event_id = str(event.get("id") or "")
    if not provider_intent or not provider_event_id:
        raise MerchantCheckoutError("stripe_success_binding_incomplete", "The successful Stripe event is missing payment identifiers.")
    attempt.provider_payment_intent_id = provider_intent
    attempt.provider_event_id = provider_event_id
    attempt.status = "paid"
    attempt.verified_at = now or _now()
    attempt.updated_at = now or _now()
    trade.payment_status = "provider_verified"
    trade.meta = {
        **(trade.meta if isinstance(trade.meta, dict) else {}),
        "payment_provider": "stripe_connect",
        "payment_attempt_id": int(attempt.id),
        "payment_verified_at": (now or _now()).isoformat(),
        "payment_confirmation_separate_from_delivery": True,
    }
    db.commit()
    return {"handled": True, "verified": True, "attempt_id": attempt_id, "trade_id": trade_id}


def payment_attempt_status(db: Session, *, attempt_id: int, viewer_user_id: int) -> dict[str, Any]:
    attempt = db.get(ProtectedTradePaymentAttempt, int(attempt_id))
    if attempt is None or int(viewer_user_id) not in {int(attempt.buyer_user_id), int(attempt.seller_user_id)}:
        raise MerchantCheckoutError("payment_attempt_not_found", "Payment attempt not found.")
    trade = db.get(ProtectedTradeRecord, int(attempt.trade_id))
    if trade is None:
        raise MerchantCheckoutError("trade_not_found", "Trade Record not found.")
    return _attempt_out(attempt, trade=trade, checkout_url=(attempt.meta or {}).get("checkout_url") if isinstance(attempt.meta, dict) else None)
