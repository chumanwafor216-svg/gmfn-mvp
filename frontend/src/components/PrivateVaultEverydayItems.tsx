import React from "react";
import learningCollageUrl from "../assets/vault/private-vault-everyday-items.webp";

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
        position: "relative",
        background: "#0B2A46",
        boxShadow:
          "0 16px 32px rgba(0,0,0,0.24), inset 0 1px 0 rgba(255,255,255,0.80)",
        ...style,
      }}
    >
      <img
        src={learningCollageUrl}
        alt="Practical production, service and business learning"
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
      />
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          background: "linear-gradient(180deg, rgba(5,20,36,0.02) 35%, rgba(5,20,36,0.78) 100%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: compact ? 8 : 12,
          right: compact ? 8 : 12,
          bottom: compact ? 8 : 12,
          display: "grid",
          gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
          gap: compact ? 5 : 8,
          color: "#FFFFFF",
          textAlign: "center",
          fontSize: compact ? 9 : 11,
          fontWeight: 950,
          lineHeight: 1.1,
          textShadow: "0 1px 6px rgba(0,0,0,0.55)",
        }}
      >
        <span>Production</span>
        <span>Service</span>
        <span>Business</span>
      </div>
    </div>
  );
}
