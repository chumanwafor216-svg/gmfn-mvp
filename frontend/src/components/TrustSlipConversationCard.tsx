import type { TrustSlipConversationMessage } from "../lib/trustSlipConversationMessage";
import { GsnLegacyIcon } from "./GsnLegacyIcon";

export default function TrustSlipConversationCard({
  share,
}: {
  share: TrustSlipConversationMessage;
}) {
  return (
    <section
      data-gsn-demand-trustslip-card="true"
      aria-label="GSN TrustSlip share"
      style={{
        minWidth: 0,
        display: "grid",
        gap: 8,
        padding: 12,
        borderRadius: 16,
        border: "1px solid rgba(28,107,72,0.34)",
        background: "linear-gradient(145deg, #F4FFF7 0%, #FFFFFF 58%, #EEF9F1 100%)",
        boxShadow: "0 8px 18px rgba(23,102,61,0.10)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#17663D" }}>
        <GsnLegacyIcon name="shield" size={26} decorative />
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}><div style={{ fontSize: 13, fontWeight: 950 }}>GSN TrustSlip envelope</div><span style={{ padding: "2px 6px", borderRadius: 999, background: "#DDF5E5", color: "#17663D", fontSize: 8.5, fontWeight: 950, letterSpacing: "0.04em" }}>VERIFIED LINK</span></div>
          <div style={{ fontSize: 10.5, fontWeight: 850 }}>Authorised public verification</div>
        </div>
      </div>
      <div style={{ color: "#29445E", fontSize: 11.5, lineHeight: 1.35 }}>
        A protected conversation can share this public verification envelope without exposing the private chat or transaction details.
      </div>
      <div
        data-gsn-demand-trustslip-code="true"
        style={{
          padding: "7px 8px",
          borderRadius: 10,
          background: "#EAF8EF",
          color: "#17663D",
          fontSize: 10.5,
          fontWeight: 900,
          overflowWrap: "anywhere",
        }}
      >
        <span style={{ display: "block", color: "#64748B", fontSize: 9.5, fontWeight: 850, marginBottom: 2 }}>TrustSlip reference</span>{share.code}
      </div>
      <a
        href={share.url}
        target="_blank"
        rel="noreferrer"
        style={{
          display: "inline-flex",
          justifyContent: "center",
          alignItems: "center",
          minHeight: 38,
          padding: "8px 10px",
          borderRadius: 10,
          background: "#17663D",
          color: "#FFFFFF",
          fontSize: 11.5,
          fontWeight: 950,
          textDecoration: "none",
        }}
      >
        Open public TrustSlip
      </a>
      <div style={{ color: "#64748B", fontSize: 9.5, lineHeight: 1.35 }}>
        Privacy boundary: excludes private conversation, bank details, and protected transaction records.
      </div>
    </section>
  );
}

