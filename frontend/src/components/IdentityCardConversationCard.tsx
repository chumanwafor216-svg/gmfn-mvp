import type { IdentityCardConversationMessage } from "../lib/identityCardConversationMessage";
import { canonicalPublicFrontendUrl } from "../lib/publicLinks";
import GSNBrandMark from "./GSNBrandMark";
import OriginLink from "./OriginLink";
import { TrustPaperIcon, TrustPaperWatermark } from "./TrustPaperMarks";

export default function IdentityCardConversationCard({
  card,
}: {
  card: IdentityCardConversationMessage;
}) {
  const currentPublicCardUrl = canonicalPublicFrontendUrl(
    `/id/${encodeURIComponent(card.memberId)}`,
  );
  return (
    <section
      data-gsn-demand-identity-card="true"
      aria-label="GSN ID card share"
      style={{
        position: "relative",
        minWidth: 0,
        display: "grid",
        gap: 9,
        padding: 13,
        borderRadius: 17,
        border: "1px solid rgba(20,52,83,0.20)",
        borderTop: "3px solid #D6AA45",
        background: "linear-gradient(145deg, #FFFFFF 0%, #F8FBFF 70%, #F4F0E5 100%)",
        boxShadow: "0 12px 26px rgba(7,20,36,0.10), inset 0 1px 0 rgba(255,255,255,0.92)",
        overflow: "hidden",
      }}
    >
      <TrustPaperWatermark name="id" color="#0B63D1" size={128} opacity={0.055} />
      <div style={{ position: "relative", zIndex: 1, display: "flex", alignItems: "center", gap: 9 }}>
        <span style={{ width: 34, height: 38, display: "grid", placeItems: "center", flex: "0 0 auto", borderRadius: 10, background: "#07172C", border: "1px solid rgba(214,170,69,0.60)", boxShadow: "0 6px 12px rgba(7,20,36,0.16)" }}>
          <GSNBrandMark width={22} height={28} />
        </span>
        <div style={{ minWidth: 0 }}>
          <div style={{ color: "#0B63D1", fontSize: 9, fontWeight: 1000, letterSpacing: "0.08em", textTransform: "uppercase" }}>Global Support Network</div>
          <div style={{ marginTop: 2, color: "#07172C", fontSize: 14, fontWeight: 1000 }}>GSN ID Card</div>
          <div style={{ marginTop: 2, color: "#526579", fontSize: 10.5, fontWeight: 850 }}>Member credential · shared in conversation</div>
        </div>
        <span style={{ marginLeft: "auto", flex: "0 0 auto", padding: "5px 7px", borderRadius: 999, background: "#FFF7DC", border: "1px solid rgba(214,170,69,0.28)", color: "#7A5A10", fontSize: 9, fontWeight: 1000 }}>Shared</span>
      </div>
      <div style={{ position: "relative", zIndex: 1, display: "flex", alignItems: "center", gap: 8, padding: "8px 9px", borderRadius: 11, background: "rgba(255,255,255,0.78)", border: "1px solid rgba(20,52,83,0.13)", color: "#24415C", fontSize: 11, lineHeight: 1.35 }}>
        <TrustPaperIcon name="id" size={20} color="#0B63D1" />
        <span>{card.memberId ? `GSN ID: ${card.memberId}` : "The sender shared their GSN identity card."}</span>
      </div>
      <OriginLink
        to={currentPublicCardUrl}
        data-cta-id="conversation.identity-card.open"
        target="_blank"
        rel="noreferrer"
        style={{ position: "relative", zIndex: 1, display: "inline-flex", justifyContent: "center", alignItems: "center", minHeight: 38, padding: "8px 12px", borderRadius: 10, background: "linear-gradient(135deg, #0B63D1, #073E83)", color: "#FFFFFF", fontSize: 11.5, fontWeight: 1000, textDecoration: "none", boxShadow: "0 7px 14px rgba(11,99,209,0.18)" }}
      >
        Open GSN ID Card
      </OriginLink>
      <div style={{ position: "relative", zIndex: 1, color: "#526579", fontSize: 9.5, lineHeight: 1.4 }}>
        This share contains the authorised identity card only. Private identity records, bank details, and protected transaction records are not included.
      </div>
    </section>
  );
}
