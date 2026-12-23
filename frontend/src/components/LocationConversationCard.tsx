import type { LocationConversationMessage } from "../lib/locationConversationMessage";
import { locationMapUrl } from "../lib/locationConversationMessage";
import { GsnLegacyIcon } from "./GsnLegacyIcon";
import OriginLink from "./OriginLink";

export default function LocationConversationCard({
  location,
}: {
  location: LocationConversationMessage;
}) {
  return (
    <section
      data-gsn-demand-location-card="true"
      aria-label="Approximate location share"
      style={{
        minWidth: 0,
        display: "grid",
        gap: 10,
        padding: 14,
        borderRadius: 18,
        border: "1px solid rgba(11,108,227,0.22)",
        borderLeft: "4px solid #0B73D1",
        background: "linear-gradient(145deg, #F1F8FF 0%, #FFFFFF 62%, #EEF7FF 100%)",
        boxShadow: "0 10px 24px rgba(11,79,168,0.12)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10, color: "#0B4FA8" }}>
        <span style={{ width: 38, height: 38, display: "grid", placeItems: "center", flex: "0 0 auto", borderRadius: 12, background: "linear-gradient(145deg, #168CFF, #0B4FA8)", color: "#FFFFFF", boxShadow: "0 6px 12px rgba(11,79,168,0.2)" }}>
          <GsnLegacyIcon name="navigation" size={24} decorative />
        </span>
        <div style={{ minWidth: 0 }}>
          <div style={{ color: "#0B73D1", fontSize: 9.5, fontWeight: 950, letterSpacing: "0.08em", textTransform: "uppercase" }}>Location share</div>
          <div style={{ marginTop: 2, color: "#0B4FA8", fontSize: 14, fontWeight: 950 }}>Approximate area</div>
          <div style={{ marginTop: 2, color: "#496277", fontSize: 10.5, fontWeight: 800 }}>Rounded before it was shared</div>
        </div>
        <span style={{ marginLeft: "auto", flex: "0 0 auto", padding: "5px 7px", borderRadius: 999, background: "#DFF0FF", color: "#0B4FA8", fontSize: 9.5, fontWeight: 950 }}>Private-safe</span>
      </div>
      <div style={{ color: "#29445E", fontSize: 11.5, lineHeight: 1.45 }}>
        {location.label}. GSN rounds the location before sharing it in chat.
      </div>
      <OriginLink
        to={locationMapUrl(location)}
        data-cta-id="conversation.location.open-map"
        target="_blank"
        rel="noreferrer"
        style={{ display: "inline-flex", justifyContent: "center", alignItems: "center", minHeight: 40, padding: "8px 12px", borderRadius: 11, background: "linear-gradient(135deg, #168CFF, #0B4FA8)", color: "#FFFFFF", fontSize: 11.5, fontWeight: 950, textDecoration: "none", boxShadow: "0 6px 12px rgba(11,79,168,0.18)" }}
      >
        Open approximate map
      </OriginLink>
      <div style={{ color: "#64748B", fontSize: 9.5, lineHeight: 1.4 }}>
        This is not an exact address or live location. Share a delivery address separately only when it is necessary and agreed.
      </div>
    </section>
  );
}
