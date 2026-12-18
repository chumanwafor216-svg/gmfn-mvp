import React from "react";
import learningIconUrl from "../assets/gsn-icons/icon-legacy-learning-mentorship-3d.webp";
import mediaIconUrl from "../assets/gsn-icons/icon-media-video-3d.webp";
import recordsIconUrl from "../assets/gsn-icons/icon-records-folder-3d.webp";

type PrivateVaultEverydayItemsProps = {
  compact?: boolean;
  eager?: boolean;
  style?: React.CSSProperties;
};

export default function PrivateVaultEverydayItems({
  compact = false,
  eager = false,
  style,
}: PrivateVaultEverydayItemsProps) {
  return (
    <div
      data-private-vault-item-strip="true"
      style={{
        width: "100%",
        aspectRatio: "3 / 1",
        overflow: "hidden",
        borderRadius: compact ? 16 : 20,
        border: "1px solid rgba(255,218,132,0.72)",
        background: "linear-gradient(135deg, #0B2A46 0%, #123B63 55%, #1C5274 100%)",
        boxShadow:
          "0 16px 32px rgba(0,0,0,0.24), inset 0 1px 0 rgba(255,255,255,0.80)",
        display: "grid",
        gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
        gap: compact ? 6 : 8,
        padding: compact ? 6 : 8,
        ...style,
      }}
    >
      {[
        { image: learningIconUrl, label: "Production skills" },
        { image: mediaIconUrl, label: "Focused teaching" },
        { image: recordsIconUrl, label: "Business tools" },
      ].map((item) => (
        <div
          key={item.label}
          style={{
            minWidth: 0,
            display: "grid",
            justifyItems: "center",
            alignContent: "center",
            gap: compact ? 2 : 4,
            padding: compact ? 4 : 6,
            borderRadius: compact ? 12 : 16,
            background: "linear-gradient(160deg, rgba(255,255,255,0.98), rgba(238,247,255,0.92))",
            color: "#0B1F33",
            textAlign: "center",
            fontSize: compact ? 9 : 11,
            fontWeight: 900,
            lineHeight: 1.1,
          }}
        >
          <img src={item.image} alt="" loading={eager ? "eager" : "lazy"} decoding="async" style={{ width: compact ? 28 : 38, height: compact ? 28 : 38, objectFit: "contain" }} />
          <span>{item.label}</span>
        </div>
      ))}
    </div>
  );
}
