import type { TrustSlipConversationMessage } from "../lib/trustSlipConversationMessage";
import GSNBrandMark from "./GSNBrandMark";
import OriginLink from "./OriginLink";
import { TrustPaperIcon, TrustPaperWatermark } from "./TrustPaperMarks";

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
        position: "relative",
        minWidth: 0,
        display: "grid",
        gap: 9,
        padding: 13,
        borderRadius: 17,
        border: "1px solid rgba(20,52,83,0.20)",
        borderTop: "3px solid #2E9B62",
        background: "linear-gradient(145deg, #FFFFFF 0%, #F7FCF9 70%, #EEF6F1 100%)",
        boxShadow: "0 12px 26px rgba(7,20,36,0.10), inset 0 1px 0 rgba(255,255,255,0.92)",
        overflow: "hidden",
      }}
    >
      <TrustPaperWatermark name="shield" color="#17663D" size={128} opacity={0.055} />
      <div style={{ position: "relative", zIndex: 1, display: "flex", alignItems: "center", gap: 9 }}>
        <span style={{ width: 34, height: 38, display: "grid", placeItems: "center", flex: "0 0 auto", borderRadius: 10, background: "#07172C", border: "1px solid rgba(214,170,69,0.60)", boxShadow: "0 6px 12px rgba(7,20,36,0.16)" }}>
          <GSNBrandMark width={22} height={28} />
        </span>
        <div style={{ minWidth: 0 }}>
          <div style={{ color: "#17663D", fontSize: 9, fontWeight: 1000, letterSpacing: "0.08em", textTransform: "uppercase" }}>Global Support Network</div>
          <div style={{ marginTop: 2, color: "#07172C", fontSize: 14, fontWeight: 1000 }}>GSN TrustSlip</div>
          <div style={{ marginTop: 2, color: "#526579", fontSize: 10.5, fontWeight: 850 }}>Public verification document · shared in conversation</div>
        </div>
        <span style={{ marginLeft: "auto", flex: "0 0 auto", padding: "5px 7px", borderRadius: 999, background: "#EAF7EE", border: "1px solid rgba(46,155,98,0.22)", color: "#17663D", fontSize: 9, fontWeight: 1000 }}>Public link</span>
      </div>
      <div style={{ position: "relative", zIndex: 1, display: "flex", alignItems: "center", gap: 8, padding: "8px 9px", borderRadius: 11, background: "rgba(255,255,255,0.80)", border: "1px solid rgba(20,52,83,0.13)", color: "#24415C", fontSize: 11, lineHeight: 1.35 }}>
        <TrustPaperIcon name="shield" size={20} color="#17663D" />
        <span>Authorised public verification view</span>
      </div>
      <div
        data-gsn-demand-trustslip-code="true"
        style={{
          position: "relative",
          zIndex: 1,
          padding: "7px 8px",
          borderRadius: 10,
          background: "rgba(234,248,239,0.86)",
          border: "1px solid rgba(46,155,98,0.16)",
          color: "#17663D",
          fontSize: 10.5,
          fontWeight: 900,
          overflowWrap: "anywhere",
        }}
      >
        <span style={{ display: "block", color: "#526579", fontSize: 9.5, fontWeight: 900, marginBottom: 2 }}>TrustSlip reference</span>{share.code}
      </div>
      <OriginLink
        to={share.url}
        data-cta-id="conversation.trust-slip.open"
        target="_blank"
        rel="noreferrer"
        style={{
          position: "relative",
          zIndex: 1,
          display: "inline-flex",
          justifyContent: "center",
          alignItems: "center",
          minHeight: 38,
          padding: "8px 10px",
          borderRadius: 10,
          background: "linear-gradient(135deg, #17663D, #12633F)",
          color: "#FFFFFF",
          fontSize: 11.5,
          fontWeight: 1000,
          textDecoration: "none",
        }}
      >
        Open public TrustSlip
      </OriginLink>
      <div style={{ position: "relative", zIndex: 1, color: "#526579", fontSize: 9.5, lineHeight: 1.35 }}>
        Public view only. Private conversation, bank details, and protected transaction records remain excluded.
      </div>
    </section>
  );
}
