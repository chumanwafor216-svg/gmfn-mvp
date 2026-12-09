import type { LocationConversationMessage } from "../lib/locationConversationMessage";
import { locationMapUrl } from "../lib/locationConversationMessage";
import { GsnLegacyIcon } from "./GsnLegacyIcon";

export default function LocationConversationCard({
  location,
}: {
  location: LocationConversationMessage;
}) {
  return (
    <section data-gsn-demand-location-card="true" aria-label="Approximate location share" style={{ minWidth: 0, display: "grid", gap: 8, padding: 12, borderRadius: 16, border: "1px solid rgba(11,108,227,0.24)", background: "linear-gradient(145deg, #F1F8FF 0%, #FFFFFF 58%, #EEF7FF 100%)", boxShadow: "0 8px 18px rgba(11,79,168,0.10)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#0B4FA8" }}>
        <span style={{ width: 34, height: 34, display: "grid", placeItems: "center", borderRadius: 11, background: "#0B4FA8", color: "#FFFFFF" }}><GsnLegacyIcon name="navigation" size={23} decorative /></span>
        <div><div style={{ fontSize: 13.5, fontWeight: 950 }}>GSN location</div><div style={{ fontSize: 10.5, fontWeight: 850 }}>Approximate area shared</div></div>
      </div>
      <div style={{ color: "#29445E", fontSize: 11.5, lineHeight: 1.35 }}>{location.label}. GSN rounds the location before sharing it in chat.</div>
      <a href={locationMapUrl(location)} target="_blank" rel="noreferrer" style={{ display: "inline-flex", justifyContent: "center", alignItems: "center", minHeight: 38, padding: "8px 10px", borderRadius: 10, background: "#0B4FA8", color: "#FFFFFF", fontSize: 11.5, fontWeight: 950, textDecoration: "none" }}>Open approximate map</a>
      <div style={{ color: "#64748B", fontSize: 9.5, lineHeight: 1.35 }}>This is not an exact address or live location. Share a delivery address separately only when it is necessary and agreed.</div>
    </section>
  );
}