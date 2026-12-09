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
        gap: 8,
        padding: 12,
        borderRadius: 16,
        border: "1px solid rgba(102,80,200,0.28)",
        background: "linear-gradient(145deg, #F8F5FF 0%, #FFFFFF 58%, #F1EEFF 100%)",
        boxShadow: "0 8px 18px rgba(67,46,154,0.10)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#432E9A" }}>
        <span style={{ width: 34, height: 34, display: "grid", placeItems: "center", borderRadius: 11, background: "#432E9A", color: "#FFFFFF" }}>
          <GsnLegacyIcon name="identity-card" size={23} decorative />
        </span>
        <div>
          <div style={{ fontSize: 13.5, fontWeight: 950 }}>GSN ID card</div>
          <div style={{ fontSize: 10.5, fontWeight: 850 }}>Identity card shared in conversation</div>
        </div>
      </div>
      <div style={{ color: "#39456B", fontSize: 11.5, lineHeight: 1.35 }}>
        {card.memberId ? `Member ID: ${card.memberId}` : "The sender shared their GSN identity card."}
      </div>
      <a
        href={card.url}
        target="_blank"
        rel="noreferrer"
        style={{ display: "inline-flex", justifyContent: "center", alignItems: "center", minHeight: 38, padding: "8px 10px", borderRadius: 10, background: "#432E9A", color: "#FFFFFF", fontSize: 11.5, fontWeight: 950, textDecoration: "none" }}
      >
        Open ID card
      </a>
      <div style={{ color: "#64748B", fontSize: 9.5, lineHeight: 1.35 }}>
        This card shares identity evidence only. It does not share private conversation, bank details, or transaction records.
      </div>
    </section>
  );
}
