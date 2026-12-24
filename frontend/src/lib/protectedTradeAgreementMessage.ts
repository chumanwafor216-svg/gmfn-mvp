export const PROTECTED_TRADE_AGREEMENT_TITLE = "GSN Trade Record agreement";
export type ProtectedTradeFulfilmentMethod = "collection" | "delivery" | "on_request";

export type ProtectedTradeAgreementMessage = {
  tradeId: number;
  tradeCode: string;
  itemTitle: string;
  quantity: string;
  amount: string;
  currency: string;
  termsSummary: string;
  paymentTiming: "pay_now" | "deferred_credit";
  fulfilmentMethod?: ProtectedTradeFulfilmentMethod;
  agreementVersion?: string;
  initiatorRole?: "buyer" | "seller";
};

function singleLine(value: unknown): string {
  return String(value ?? "").replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
}

export function serializeProtectedTradeAgreementMessage(
  details: ProtectedTradeAgreementMessage
): string {
  const tradeId = Number(details.tradeId || 0);
  const tradeCode = singleLine(details.tradeCode);
  const itemTitle = singleLine(details.itemTitle);
  const quantity = singleLine(details.quantity);
  const amount = singleLine(details.amount);
  const currency = singleLine(details.currency).toUpperCase();
  const termsSummary = singleLine(details.termsSummary);
  const paymentTiming = details.paymentTiming === "deferred_credit" ? "deferred_credit" : "pay_now";
  const fulfilmentMethod = ["collection", "delivery", "on_request"].includes(String(details.fulfilmentMethod))
    ? details.fulfilmentMethod
    : undefined;
  const agreementVersion = singleLine(details.agreementVersion);
  const initiatorRole = details.initiatorRole === "buyer" ? "buyer" : "seller";
  if (!tradeId || !tradeCode || !itemTitle || !quantity || !amount || !currency || !termsSummary) {
    throw new Error("Complete Trade Record agreement details are required.");
  }
  return [
    PROTECTED_TRADE_AGREEMENT_TITLE,
    `Trade ID: ${tradeId}`,
    `Trade code: ${tradeCode}`,
    `Item: ${itemTitle}`,
    `Quantity: ${quantity}`,
    `Amount: ${currency} ${amount}`,
    `Payment timing: ${paymentTiming}`,
    fulfilmentMethod ? `Fulfilment method: ${fulfilmentMethod}` : "",
    `Terms: ${termsSummary}`,
    agreementVersion ? `Agreement version: ${agreementVersion}` : "",
    initiatorRole === "buyer"
      ? "Buyer proposed these terms. Seller: review, amend, or approve before buyer acceptance."
      : "Buyer: accept or request changes before the trade continues.",
    "GSN records evidence but does not hold money or guarantee delivery.",
  ].filter(Boolean).join("\n");
}

export function parseProtectedTradeAgreementMessage(
  value: unknown
): ProtectedTradeAgreementMessage | null {
  const lines = String(value ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines[0] !== PROTECTED_TRADE_AGREEMENT_TITLE) return null;
  const field = (label: string) => {
    const prefix = `${label}:`;
    const line = lines.find((candidate) => candidate.startsWith(prefix));
    return line ? line.slice(prefix.length).trim() : "";
  };
  const amountLine = field("Amount");
  const amountMatch = amountLine.match(/^([A-Za-z]{3,8})\s+(.+)$/);
  const paymentTiming = field("Payment timing") === "deferred_credit" ? "deferred_credit" : "pay_now";
  const fulfilmentValue = field("Fulfilment method");
  const fulfilmentMethod = ["collection", "delivery", "on_request"].includes(fulfilmentValue)
    ? fulfilmentValue as ProtectedTradeFulfilmentMethod
    : undefined;
  const agreementVersion = field("Agreement version");
  const initiatorRole = lines.some((line) => line.startsWith("Buyer proposed these terms.")) ? "buyer" : "seller";
  const parsed: ProtectedTradeAgreementMessage = {
    tradeId: Number(field("Trade ID") || 0),
    tradeCode: field("Trade code"),
    itemTitle: field("Item"),
    quantity: field("Quantity"),
    amount: amountMatch?.[2]?.trim() || "",
    currency: amountMatch?.[1]?.trim().toUpperCase() || "",
    termsSummary: field("Terms"),
    paymentTiming,
    fulfilmentMethod,
    agreementVersion: agreementVersion || undefined,
    initiatorRole,
  };
  return parsed.tradeId && parsed.tradeCode && parsed.itemTitle && parsed.quantity &&
    parsed.amount && parsed.currency && parsed.termsSummary ? parsed : null;
}
export type ProtectedTradeAgreementSource = {
  id?: number | null;
  trade_code?: string | null;
  item_title?: string | null;
  amount?: string | number | null;
  currency?: string | null;
  terms_summary?: string | null;
  agreement_version?: string | null;
  meta?: Record<string, unknown> | null;
};

export function agreementFromProtectedTrade(
  trade: ProtectedTradeAgreementSource | null | undefined
): ProtectedTradeAgreementMessage | null {
  const meta = trade?.meta || {};
  const agreement: ProtectedTradeAgreementMessage = {
    tradeId: Number(trade?.id || 0),
    tradeCode: String(trade?.trade_code || '').trim(),
    itemTitle: String(trade?.item_title || '').trim(),
    quantity: String(meta.quantity || '').trim(),
    amount: String(trade?.amount || '').trim(),
    currency: String(trade?.currency || '').trim().toUpperCase(),
    termsSummary: String(trade?.terms_summary || '').trim(),
    paymentTiming: meta.payment_timing === 'deferred_credit' ? 'deferred_credit' : 'pay_now',
    fulfilmentMethod: ["collection", "delivery", "on_request"].includes(String(meta.fulfilment_method))
      ? meta.fulfilment_method as ProtectedTradeFulfilmentMethod
      : undefined,
    agreementVersion: String(trade?.agreement_version || meta.agreement_version || '').trim() || undefined,
    initiatorRole: meta.transaction_role === 'buyer' ? 'buyer' : 'seller',
  };
  return agreement.tradeId && agreement.tradeCode && agreement.itemTitle && agreement.quantity &&
    agreement.amount && agreement.currency && agreement.termsSummary ? agreement : null;
}
