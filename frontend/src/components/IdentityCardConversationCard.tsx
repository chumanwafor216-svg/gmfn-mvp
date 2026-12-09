import type { IdentityCardConversationMessage } from "../lib/identityCardConversationMessage";
import { GsnLegacyIcon } from "./GsnLegacyIcon";

export default function IdentityCardConversationCard({
  card,
}: {
  card: IdentityCardConversationMessage;
}) {
  return (
    <section
      data-gsn-demand-identity-card="true"
      aria-label="GSN ID card share"
      style={{
        minWidth: 0,
        display: "grid",
        gap: 10,
        padding: 14,
        borderRadius: 18,
        border: "1px solid rgba(102,80,200,0.24)",
        borderLeft: "4px solid #6650C8",
        background: "linear-gradient(145deg, #F8F5FF 0%, #FFFFFF 62%, #F1EEFF 100%)",
        boxShadow: "0 10px 24px rgba(67,46,154,0.12)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10, color: "#432E9A" }}>
        <span style={{ width: 38, height: 38, display: "grid", placeItems: "center", flex: "0 0 auto", borderRadius: 12, background: "linear-gradient(145deg, #6650C8, #432E9A)", color: "#FFFFFF", boxShadow: "0 6px 12px rgba(67,46,154,0.2)" }}>
          <GsnLegacyIcon name="identity-card" size={24} decorative />
        </span>
        <div style={{ minWidth: 0 }}>
          <div style={{ color: "#6650C8", fontSize: 9.5, fontWeight: 950, letterSpacing: "0.08em", textTransform: "uppercase" }}>Identity share</div>
          <div style={{ marginTop: 2, color: "#2E236F", fontSize: 14, fontWeight: 950 }}>GSN ID card</div>
          <div style={{ marginTop: 2, color: "#5B5A83", fontSize: 10.5, fontWeight: 800 }}>Shared directly in this conversation</div>
        </div>
        <span style={{ marginLeft: "auto", flex: "0 0 auto", padding: "5px 7px", borderRadius: 999, background: "#E8E1FF", color: "#432E9A", fontSize: 9.5, fontWeight: 950 }}>Shared</span>
      </div>
      <div style={{ color: "#39456B", fontSize: 11.5, lineHeight: 1.45 }}>
        {card.memberId ? `Member ID: ${card.memberId}` : "The sender shared their GSN identity card."}
      </div>
      <a
        href={card.url}
        target="_blank"
        rel="noreferrer"
        style={{ display: "inline-flex", justifyContent: "center", alignItems: "center", minHeight: 40, padding: "8px 12px", borderRadius: 11, background: "linear-gradient(135deg, #6650C8, #432E9A)", color: "#FFFFFF", fontSize: 11.5, fontWeight: 950, textDecoration: "none", boxShadow: "0 6px 12px rgba(67,46,154,0.18)" }}
      >
        Open shareable ID card
      </a>
      <div style={{ color: "#64748B", fontSize: 9.5, lineHeight: 1.4 }}>
        Identity evidence only. Private conversation, bank details, and protected transaction records are not included.
      </div>
    </section>
  );
}