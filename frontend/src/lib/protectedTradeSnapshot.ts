import type { ProtectedTradeRecord } from "./api";

export type ProtectedTradeSnapshotDetails = {
  buyerName?: string;
  sellerName?: string;
  shopName?: string;
  fulfilmentMethod?: string;
};

export type ProtectedTradeSnapshot = {
  reference: string;
  agreementVersion: string;
  buyer: string;
  seller: string;
  shop: string;
  item: string;
  quantity: string;
  currency: string;
  total: string;
  fulfilment: string;
  terms: string;
  stage: string;
};

function clean(value: unknown, fallback = "Not recorded"): string {
  const text = String(value ?? "").trim();
  return text || fallback;
}

function titleCase(value: unknown): string {
  return clean(value)
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export function buildProtectedTradeSnapshot(
  trade: ProtectedTradeRecord,
  details: ProtectedTradeSnapshotDetails = {}
): ProtectedTradeSnapshot {
  const meta = trade.meta || {};
  return {
    reference: clean(trade.trade_code, "Pending reference"),
    agreementVersion: clean(trade.agreement_version || meta.agreement_version),
    buyer: clean(details.buyerName, "Requesting buyer"),
    seller: clean(details.sellerName, "Matched seller"),
    shop: clean(details.shopName, "Matched Shop"),
    item: clean(trade.item_title),
    quantity: clean(meta.quantity),
    currency: clean(trade.currency, "Currency not recorded").toUpperCase(),
    total: clean(trade.amount, "Amount not recorded"),
    fulfilment: titleCase(meta.fulfilment_method || details.fulfilmentMethod || "on request"),
    terms: clean(trade.terms_summary),
    stage: titleCase(trade.status || "draft"),
  };
}
