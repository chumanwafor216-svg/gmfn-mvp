import React, { useMemo, useState } from "react";
import { createMerchantCheckout, getAccessToken } from "../lib/api";
import { PrimaryButton, SecondaryButton } from "./StableButton";

type MerchantCheckoutControlProps = {
  productId?: number | null;
  shopId?: number | null;
  tradeId?: number | null;
  conversationId?: number | null;
  productTitle: string;
  productPriceText?: string | null;
  currency?: string | null;
  quantity?: number;
  fulfilmentMethod?: "collection" | "delivery" | "on_request";
  channel: "shop" | "conversation";
  agreedTotalText?: string | null;
  idempotencyKey?: string | null;
};

function amountFromText(value: unknown): string {
  const match = String(value || "").replace(/,/g, "").match(/-?\d+(?:\.\d{1,2})?/);
  return match?.[0] || "";
}

function formatAmount(minor: number, currency: string): string {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(minor / 100);
}

function stableCheckoutKey(
  channel: string,
  tradeId: unknown,
  productId: unknown,
  providedKey?: string | null,
): string {
  const cleanProvidedKey = String(providedKey || "").trim();
  if (cleanProvidedKey.length >= 8) return cleanProvidedKey;
  return `gsn-merchant-checkout-${channel}-${Number(tradeId || 0) || `product-${Number(productId || 0)}`}`;
}

export default function MerchantCheckoutControl({
  productId,
  shopId,
  tradeId,
  conversationId,
  productTitle,
  productPriceText,
  currency = "GBP",
  quantity = 1,
  fulfilmentMethod = "on_request",
  channel,
  agreedTotalText,
  idempotencyKey,
}: MerchantCheckoutControlProps) {
  const [deliveryAmount, setDeliveryAmount] = useState("0.00");
  const [busy, setBusy] = useState<"stripe" | "bank_transfer" | "">("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const cleanCurrency = String(currency || "GBP").trim().toUpperCase();
  const listedAmount = amountFromText(productPriceText);
  const previewTotal = useMemo(() => {
    if (agreedTotalText) return agreedTotalText;
    const product = Number(listedAmount || 0) * Number(quantity || 1);
    const delivery = Number(deliveryAmount || 0);
    if (!Number.isFinite(product + delivery) || product <= 0) return "Price to be confirmed";
    return `${cleanCurrency} ${(product + delivery).toFixed(2)}`;
  }, [agreedTotalText, cleanCurrency, deliveryAmount, listedAmount, quantity]);

  async function start(paymentMethod: "stripe" | "bank_transfer") {
    setError("");
    setNotice("");
    if (!getAccessToken()) {
      setError("Sign in before starting protected checkout.");
      return;
    }
    if (!tradeId && (!productId || !shopId || !listedAmount)) {
      setError("This product does not expose a fixed price for checkout yet.");
      return;
    }
    setBusy(paymentMethod);
    try {
      const result = await createMerchantCheckout({
        product_id: productId || null,
        shop_id: shopId || null,
        trade_id: tradeId || null,
        quantity,
        checkout_channel: channel,
        conversation_id: conversationId || null,
        payment_method: paymentMethod,
        fulfilment_method: fulfilmentMethod,
        agreed_product_amount: tradeId ? null : listedAmount,
        delivery_amount: tradeId ? "0.00" : deliveryAmount,
        idempotency_key: stableCheckoutKey(channel, tradeId, productId, idempotencyKey),
      });
      if (result.checkout_url && paymentMethod === "stripe") {
        window.location.assign(result.checkout_url);
        return;
      }
      setNotice(
        paymentMethod === "bank_transfer"
          ? `${productTitle}: ${formatAmount(result.amount_minor, result.currency)} is recorded in ${result.trade_code}. ${result.bank_transfer_next_step || "Continue with the seller's direct bank-transfer instruction."}`
          : `Checkout is ready for ${formatAmount(result.amount_minor, result.currency)}.`
      );
    } catch (nextError: any) {
      setError(String(nextError?.message || "Checkout could not be started."));
    } finally {
      setBusy("");
    }
  }

  return (
    <div
      data-gsn-merchant-checkout-control="true"
      data-gsn-merchant-checkout-channel={channel}
      style={{ display: "grid", gap: 8, padding: 10, borderRadius: 14, border: "1px solid rgba(214,170,69,0.34)", background: "#FFFDF6" }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
        <strong style={{ color: "#112B4A", fontSize: 13 }}>Protected checkout</strong>
        <span data-gsn-merchant-checkout-total="true" style={{ color: "#0B4FA8", fontWeight: 950, fontSize: 13 }}>{previewTotal}</span>
      </div>
      {!tradeId ? (
        <label style={{ display: "grid", gap: 4, color: "#52677C", fontSize: 11, fontWeight: 800 }}>
          Delivery charge (optional)
          <input value={deliveryAmount} onChange={(event) => setDeliveryAmount(event.target.value)} inputMode="decimal" aria-label="Delivery charge" style={{ minHeight: 38, border: "1px solid #C7DCEC", borderRadius: 10, padding: "0 9px" }} />
        </label>
      ) : (
        <span style={{ color: "#52677C", fontSize: 11, lineHeight: 1.35 }}>The agreed Trade Record total is locked here; listing changes cannot alter it.</span>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 7 }}>
        <PrimaryButton type="button" onClick={() => void start("stripe")} disabled={Boolean(busy)} busy={busy === "stripe"} busyLabel="Preparing" stableHeight={40} debugId={`merchant-checkout.${channel}.stripe`} style={{ borderRadius: 10, fontSize: 11.5 }}>Pay securely</PrimaryButton>
        <SecondaryButton type="button" onClick={() => void start("bank_transfer")} disabled={Boolean(busy)} stableHeight={40} debugId={`merchant-checkout.${channel}.bank-transfer`} style={{ borderRadius: 10, fontSize: 11.5 }}>{busy === "bank_transfer" ? "Preparing..." : "Bank transfer"}</SecondaryButton>
      </div>
      {notice ? <div role="status" style={{ color: "#17663D", fontSize: 11, lineHeight: 1.35 }}>{notice}</div> : null}
      {error ? <div role="alert" style={{ color: "#9B1C1C", fontSize: 11, lineHeight: 1.35 }}>{error}</div> : null}
      <span style={{ color: "#6B7280", fontSize: 10.5, lineHeight: 1.35 }}>Payment confirmation is separate from delivery and settlement. GSN does not hold merchant funds.</span>
    </div>
  );
}
