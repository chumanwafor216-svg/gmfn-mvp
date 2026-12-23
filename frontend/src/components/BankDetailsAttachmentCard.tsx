import { useState } from "react";
import { safeCopy, type ProtectedTradePaymentReference } from "../lib/api";
import { SecondaryButton, StableCtaLink, StableButton, SubtleButton } from "./StableButton";

type BankDetailsAttachmentCardProps = {
  details: ProtectedTradePaymentReference | null;
  loading?: boolean;
  sending?: boolean;
  requesting?: boolean;
  canSend?: boolean;
  canRequest?: boolean;
  editHref: string;
  error?: string;
  onSend: () => void;
  onRequest: () => void;
  onClose: () => void;
};

function detailRows(details: ProtectedTradePaymentReference) {
  return [
    ["Account name", details.account_name],
    ["Account number", details.account_number],
    ["Bank / wallet", details.bank_name],
    ...(details.sort_code ? [["Sort code", details.sort_code]] : []),
    ...(details.routing_number ? [["Routing number", details.routing_number]] : []),
    ...(details.iban ? [["IBAN", details.iban]] : []),
    ...(details.swift_bic ? [["SWIFT / BIC", details.swift_bic]] : []),
    ...(details.country ? [["Country", details.country]] : []),
    ["Amount", `${details.currency} ${details.amount}`],
    ["Payment reference", details.payment_reference],
  ];
}

function copyText(details: ProtectedTradePaymentReference): string {
  return [
    "GSN Bank Details",
    `Account name: ${details.account_name}`,
    `Account number: ${details.account_number}`,
    `Bank / wallet: ${details.bank_name}`,
    details.sort_code ? `Sort code: ${details.sort_code}` : "",
    details.routing_number ? `Routing number: ${details.routing_number}` : "",
    details.iban ? `IBAN: ${details.iban}` : "",
    details.swift_bic ? `SWIFT / BIC: ${details.swift_bic}` : "",
    details.country ? `Country: ${details.country}` : "",
    `Amount: ${details.currency} ${details.amount}`,
    `Payment reference: ${details.payment_reference}`,
    "Payment goes directly to the seller. GSN does not hold or automatically verify the money.",
  ].filter(Boolean).join("\n");
}

export default function BankDetailsAttachmentCard({
  details,
  loading = false,
  sending = false,
  requesting = false,
  canSend = false,
  canRequest = false,
  editHref,
  error = "",
  onSend,
  onRequest,
  onClose,
}: BankDetailsAttachmentCardProps) {
  const [copied, setCopied] = useState(false);

  async function copyDetails() {
    if (!details) return;
    const copiedValue = await safeCopy(copyText(details));
    setCopied(copiedValue);
    if (copiedValue) window.setTimeout(() => setCopied(false), 1600);
  }

  return (
    <section
      data-gsn-demand-bank-details-attachment="true"
      aria-label="GSN Bank Details attachment"
      style={{
        display: "grid",
        gap: 9,
        padding: 12,
        borderRadius: 15,
        border: "1px solid rgba(214,170,69,0.42)",
        background: "linear-gradient(180deg, #FFFDF7 0%, #FFFFFF 100%)",
        color: "#17324A",
      }}
    >
      <div>
        <div style={{ color: "#6E4D0A", fontSize: 11, fontWeight: 950, letterSpacing: 0.35, textTransform: "uppercase" }}>
          Private payment attachment
        </div>
        <div style={{ marginTop: 3, fontSize: 17, fontWeight: 950 }}>GSN Bank Details</div>
        <div style={{ marginTop: 4, color: "#64748B", fontSize: 11, lineHeight: 1.4 }}>
          Uses the seller&apos;s saved receiving account for this accepted Trade Record. GSN does not hold money or mark payment complete.
        </div>
      </div>

      {loading ? (
        <div role="status" style={{ color: "#587087", fontSize: 12 }}>Preparing the saved bank details card…</div>
      ) : details ? (
        <div data-gsn-demand-bank-details-fields="true" style={{ display: "grid", gap: 5 }}>
          {detailRows(details).map(([label, value]) => (
            <div key={label} style={{ display: "grid", gridTemplateColumns: "minmax(102px, 0.45fr) minmax(0, 1fr)", gap: 8, fontSize: 11.5, lineHeight: 1.35 }}>
              <span style={{ color: "#64748B", fontWeight: 800 }}>{label}</span>
              <strong style={{ overflowWrap: "anywhere" }}>{value}</strong>
            </div>
          ))}
        </div>
      ) : (
        <div role="status" style={{ color: "#587087", fontSize: 12, lineHeight: 1.4 }}>
          The seller has not prepared a bank-details card yet. Request it in this accepted Trade Record.
        </div>
      )}

      {error ? <div role="alert" style={{ color: "#A33B16", fontSize: 11.5, fontWeight: 800, lineHeight: 1.35 }}>{error}</div> : null}

      <div style={{ display: "grid", gridTemplateColumns: details ? "repeat(2, minmax(0, 1fr))" : "1fr", gap: 7 }}>
        {details ? (
          <SecondaryButton type="button" onClick={() => void copyDetails()} stableHeight={38} style={{ borderRadius: 10, fontSize: 11 }}>
            {copied ? "Copied" : "Copy payment details"}
          </SecondaryButton>
        ) : null}
        <StableCtaLink to={editHref} stableHeight={38} style={{ borderRadius: 10, fontSize: 11, padding: "8px 10px" }}>
          Edit Bank Details
        </StableCtaLink>
      </div>

      {canSend ? (
        <StableButton type="button" onClick={onSend} disabled={sending || loading} busy={sending} busyLabel="Sending" fullWidth stableHeight={42} debugId="demand-box.bank-details.send">
          Send Bank Details
        </StableButton>
      ) : canRequest ? (
        <StableButton type="button" onClick={onRequest} disabled={requesting} busy={requesting} busyLabel="Requesting" fullWidth stableHeight={42} debugId="demand-box.bank-details.request">
          Request Bank Details
        </StableButton>
      ) : null}

      <SubtleButton type="button" onClick={onClose} debugId="demand-box.bank-details.back-to-attachments" style={{ border: 0, background: "transparent", color: "#31506D", fontSize: 11, fontWeight: 850, cursor: "pointer", justifySelf: "start", padding: 0 }}>
        Back to attachments
      </SubtleButton>
    </section>
  );
}
