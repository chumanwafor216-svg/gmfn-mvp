import React, { useMemo, useState } from "react";
import { safeCopy, type ProtectedTradeRecord } from "../lib/api";
import GsnSnapshotPaperCard from "./GsnSnapshotPaperCard";
import { SecondaryButton, SubtleButton } from "./StableButton";

type GsnTradeRecordDocumentProps = {
  trade: ProtectedTradeRecord;
  buyerName?: string;
  sellerName?: string;
  shopName?: string;
  fulfilmentMethod?: string;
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

function utcTimestamp(value: unknown): string {
  const parsed = new Date(String(value || ""));
  return Number.isNaN(parsed.getTime())
    ? new Date().toISOString().replace(/\.\d{3}Z$/, "Z")
    : parsed.toISOString().replace(/\.\d{3}Z$/, "Z");
}

type TradeOutcomeEvidence = {
  state: string;
  label: string;
  sellerEvidence: string;
  buyerEvidence: string;
  boundary: string;
  isFinal: boolean;
};

function tradeOutcomeEvidence(trade: ProtectedTradeRecord): TradeOutcomeEvidence {
  const status = String(trade.status || "").trim().toLowerCase();
  const state = String(trade.derived_outcome_state || "UNCONFIRMED").trim().toUpperCase() || "UNCONFIRMED";
  const settlementState = String(trade.derived_settlement_state || "").trim().toUpperCase();
  const deferredCredit = trade.meta?.payment_timing === "deferred_credit" || trade.meta?.deferred_credit === true;
  const sellerReleaseRecorded = trade.has_provider_release_event === true
    || ["MUTUALLY_CONFIRMED", "PROVIDER_REPORTED_COMPLETED"].includes(state);
  const buyerReceiptRecorded = ["MUTUALLY_CONFIRMED", "REQUESTER_REPORTED_RECEIVED"].includes(state);
  const isFinal = state !== "UNCONFIRMED"
    || ["received", "closed", "not_received", "disputed", "cancelled"].includes(status);

  let label = isFinal
    ? "This record has a final status, but GSN does not have evidence that both sides completed. Completion is not mutually confirmed."
    : "This transaction is still in progress. Completion is not mutually confirmed.";
  if (state === "MUTUALLY_CONFIRMED") {
    label = deferredCredit && settlementState !== "SETTLED"
      ? "Both sides recorded fulfilment. Deferred payment remains due, so the credit transaction is not settled."
      : "Both sides recorded completion. This is evidence of their statements, not a GSN guarantee.";
  } else if (state === "PROVIDER_REPORTED_COMPLETED") {
    label = "The seller recorded release or completion, but the buyer has not confirmed receipt. Completion is not mutually confirmed.";
  } else if (state === "REQUESTER_REPORTED_RECEIVED") {
    label = "The buyer recorded receipt, but GSN does not have matching seller release evidence. Completion is not mutually confirmed.";
  } else if (state === "NOT_RECEIVED") {
    label = "The buyer recorded that the item or service was not received. This transaction is not recorded as completed.";
  } else if (state === "DISPUTED") {
    label = "A dispute is recorded. This transaction is not recorded as completed.";
  } else if (state === "CANCELLED") {
    label = "This transaction was cancelled. It is not recorded as completed.";
  }

  let buyerEvidence = buyerReceiptRecorded
    ? "Buyer receipt confirmation is recorded."
    : "No buyer receipt confirmation is recorded.";
  if (state === "NOT_RECEIVED") {
    buyerEvidence = "Buyer non-receipt report is recorded.";
  } else if (trade.has_requester_receipt_event === true && !buyerReceiptRecorded) {
    buyerEvidence = "A buyer receipt response is recorded, but it does not confirm receipt.";
  }

  return {
    state,
    label,
    sellerEvidence: sellerReleaseRecorded
      ? "Seller release or completion evidence is recorded."
      : "No seller release or completion evidence is recorded.",
    buyerEvidence,
    boundary: "GSN records participant actions. This outcome does not create a TrustSlip, rating, score, endorsement, delivery guarantee, payment guarantee, or product warranty.",
    isFinal,
  };
}

function recordStage(trade: ProtectedTradeRecord): {
  title: string;
  status: string;
  payment: string;
  outcome: TradeOutcomeEvidence;
} {
  const status = String(trade.status || "").toLowerCase();
  const paymentStatus = String(trade.payment_status || "").toLowerCase();
  const receiptStatus = String(trade.receipt_status || "").toLowerCase();
  const releaseStatus = String(trade.release_status || "").toLowerCase();
  const deferredCredit = trade.meta?.payment_timing === "deferred_credit";
  const outcome = tradeOutcomeEvidence(trade);

  let title = status === "awaiting_buyer_acceptance"
    ? "GSN Proposed Trade Agreement"
    : "GSN Trade Record";
  if (["claimed", "payment_claimed"].includes(paymentStatus) || status === "payment_claimed") {
    title = "GSN Payment Report";
  }
  if (paymentStatus === "seller_confirmed_received" || status === "payment_received") {
    title = "GSN Payment Acknowledgement";
  }
  if (releaseStatus || ["released", "received", "not_received"].includes(status)) {
    title = "GSN Dispatch Record";
  }
  if (outcome.isFinal || receiptStatus === "confirmed") {
    title = deferredCredit && outcome.state === "MUTUALLY_CONFIRMED" && trade.is_financially_settled !== true
      ? "GSN Fulfilment Outcome Record"
      : "GSN Transaction Outcome Record";
  }

  let payment = deferredCredit
    ? "Deferred payment terms recorded; no immediate payment claim"
    : "No payment report recorded";
  if (paymentStatus === "instruction_added") {
    payment = "Seller supplied direct payment details and a GSN payment code";
  } else if (["claimed", "payment_claimed"].includes(paymentStatus) || status === "payment_claimed") {
    payment = "Buyer reported payment; seller acknowledgement remains required";
  } else if (paymentStatus === "seller_confirmed_received" || status === "payment_received") {
    payment = "Seller acknowledged receipt; GSN did not independently verify the bank transfer";
  }

  return {
    title,
    status: titleCase(status || "draft"),
    payment,
    outcome,
  };
}

function buildRecordText(
  trade: ProtectedTradeRecord,
  details: {
    buyerName?: string;
    sellerName?: string;
    shopName?: string;
    fulfilmentMethod?: string;
  }
): string {
  const stage = recordStage(trade);
  const meta = trade.meta || {};
  const currency = clean(trade.currency, "Currency not recorded").toUpperCase();
  const amount = clean(trade.amount, "Amount not recorded");
  const quantity = clean(meta.quantity, "Quantity not recorded");
  const fulfilment = titleCase(meta.fulfilment_method || details.fulfilmentMethod || "on request");
  return [
    "GLOBAL SUPPORT NETWORK (GSN)",
    "Official GSN headed paper",
    `Title: ${stage.title}`,
    "Purpose: Private transaction record prepared from participant-confirmed actions.",
    `Generated (UTC): ${utcTimestamp(trade.updated_at || trade.created_at)}`,
    `Reference: ${clean(trade.trade_code, "Pending reference")}`,
    "GSN record context",
    `Record status: ${stage.status}`,
    `Evidence outcome: ${stage.outcome.label}`,
    `Seller evidence: ${stage.outcome.sellerEvidence}`,
    `Buyer evidence: ${stage.outcome.buyerEvidence}`,
    `Buyer: ${clean(details.buyerName, "Requesting buyer")}`,
    `Seller: ${clean(details.sellerName, "Matched seller")}`,
    `Shop: ${clean(details.shopName, "Matched Shop")}`,
    "Record details",
    `Item: ${clean(trade.item_title)}`,
    `Quantity: ${quantity}`,
    `Final total: ${currency} ${amount}`,
    `Fulfilment: ${fulfilment}`,
    `Terms: ${clean(trade.terms_summary)}`,
    `Payment state: ${stage.payment}`,
    `Settlement state: ${clean(trade.derived_settlement_label, "Settlement not recorded")}`,
    "Privacy: This copy contains the transaction record only. The private conversation and seller bank details are not included.",
    `Trust boundary: ${stage.outcome.boundary}`,
    "Limitation: Recorded by GSN from participant-confirmed actions. This is not escrow, independent bank verification, or automatic proof of delivery.",
    "Footer: Global Support Network (GSN). A private record of what participants confirmed.",
  ].join("\n");
}

export default function GsnTradeRecordDocument({
  trade,
  buyerName,
  sellerName,
  shopName,
  fulfilmentMethod,
}: GsnTradeRecordDocumentProps) {
  const [actionMessage, setActionMessage] = useState("");
  const printKey = `gsn-trade-${Number(trade.id || 0)}`;
  const recordText = useMemo(
    () => buildRecordText(trade, { buyerName, sellerName, shopName, fulfilmentMethod }),
    [buyerName, fulfilmentMethod, sellerName, shopName, trade]
  );

  function printRecord() {
    if (typeof document === "undefined" || typeof window === "undefined") return;
    const style = document.createElement("style");
    style.setAttribute("data-gsn-trade-print-style", printKey);
    style.textContent = `@media print {
      body * { visibility: hidden !important; }
      [data-gsn-trade-document-print="${printKey}"],
      [data-gsn-trade-document-print="${printKey}"] * { visibility: visible !important; }
      [data-gsn-trade-document-print="${printKey}"] {
        position: absolute !important; inset: 0 auto auto 0 !important;
        width: 100% !important; padding: 18px !important; background: #fff !important;
      }
      [data-gsn-trade-document-actions="true"] { display: none !important; }
    }`;
    document.head.appendChild(style);
    const cleanup = () => {
      style.remove();
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.setTimeout(cleanup, 3000);
    window.print();
  }

  async function shareRecord() {
    setActionMessage("");
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({
          title: clean(trade.trade_code, "GSN Trade Record"),
          text: recordText,
        });
        setActionMessage("Record shared. The private conversation was not included.");
        return;
      }
      const copied = await safeCopy(recordText);
      setActionMessage(
        copied
          ? "Record copied. The private conversation was not included."
          : "This browser could not share or copy the record. Use Print or save PDF instead."
      );
    } catch (error: any) {
      if (String(error?.name || "") === "AbortError") return;
      const copied = await safeCopy(recordText);
      setActionMessage(
        copied
          ? "Record copied. The private conversation was not included."
          : "This browser could not share the record. Use Print or save PDF instead."
      );
    }
  }

  return (
    <section
      data-gsn-trade-document="private-official-record"
      data-gsn-trade-document-print={printKey}
      style={{ display: "grid", gap: 9, minWidth: 0 }}
    >
      <GsnSnapshotPaperCard
        paperText={recordText}
        compact
        icon="document"
        style={{ boxShadow: "0 14px 32px rgba(8,17,31,0.13)" }}
      />
      <div
        data-gsn-trade-document-actions="true"
        style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 7 }}
      >
        <SecondaryButton
          type="button"
          onClick={printRecord}
          debugId={`demand-box.trade.${Number(trade.id || 0)}.print`}
          stableHeight={42}
          style={{ borderRadius: 12, fontSize: 11.5 }}
        >
          Print or save PDF
        </SecondaryButton>
        <SubtleButton
          type="button"
          onClick={() => void shareRecord()}
          debugId={`demand-box.trade.${Number(trade.id || 0)}.share`}
          stableHeight={42}
          style={{ borderRadius: 12, fontSize: 11.5 }}
        >
          Share record copy
        </SubtleButton>
      </div>
      {actionMessage ? (
        <div role="status" data-gsn-trade-document-actions="true" style={{ color: "#41556B", fontSize: 11, lineHeight: 1.4 }}>
          {actionMessage}
        </div>
      ) : null}
    </section>
  );
}
