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
        padding: 10,
        borderRadius: 14,
        border: "1px solid rgba(77,164,103,0.38)",
        background: "linear-gradient(180deg, #F1FFF4 0%, #FFFFFF 100%)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#17663D" }}>
        <GsnLegacyIcon name="shield" size={26} decorative />
        <div>
          <div style={{ fontSize: 13, fontWeight: 950 }}>GSN TrustSlip</div>
          <div style={{ fontSize: 10.5, fontWeight: 850 }}>Authorised public verification</div>
        </div>
      </div>
      <div style={{ color: "#29445E", fontSize: 11.5, lineHeight: 1.35 }}>
        A public TrustSlip envelope was shared for this conversation.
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
        Code: {share.code}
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
        Open TrustSlip
      </a>
      <div style={{ color: "#64748B", fontSize: 9.5, lineHeight: 1.35 }}>
        This share excludes private conversation, bank details, and protected transaction records.
      </div>
    </section>
  );
}

