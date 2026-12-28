import React from "react";
import { GsnRealisticIcon } from "../GsnRealisticIcon";
import { GSN_SHOPFRONT_DEFAULT_ARTWORK } from "./BrightShopfrontHero";

type UniversalShopSignboardProps = {
  shopName: string;
  shopImageUrl?: string | null;
  compact?: boolean;
  context?: "shop" | "spotlight" | "vault" | "owner-preview";
  onImageError?: (imageUrl: string) => void;
};

function clean(value: unknown, fallback: string): string {
  const resolved = String(value ?? "").trim();
  return resolved || fallback;
}

export default function UniversalShopSignboard({
  shopName,
  shopImageUrl,
  compact = false,
  context = "shop",
  onImageError,
}: UniversalShopSignboardProps) {
  const resolvedName = clean(shopName, "This shop");
  const resolvedImageUrl = String(shopImageUrl ?? "").trim();
  const artworkMode = resolvedImageUrl ? "uploaded" : "default";
  const iconSize = compact ? 34 : 48;
  const cartSize = compact ? 30 : 42;

  return (
    <div
      data-universal-shop-signboard="true"
      data-shop-signboard-context={context}
      data-shop-signboard-artwork={artworkMode}
      aria-label={`${resolvedName} shop signboard`}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        minHeight: compact ? 170 : 230,
        overflow: "hidden",
        isolation: "isolate",
        background: "#061827",
        border: "1px solid rgba(83, 214, 255, 0.92)",
        boxShadow:
          "0 0 0 1px rgba(246, 215, 122, 0.38), 0 0 12px rgba(53, 205, 255, 0.42), inset 0 0 0 1px rgba(255,255,255,0.12)",
      }}
    >
      <img
        src={resolvedImageUrl || GSN_SHOPFRONT_DEFAULT_ARTWORK}
        alt=""
        aria-hidden="true"
        loading="eager"
        decoding="async"
        draggable={false}
        onError={resolvedImageUrl ? () => onImageError?.(resolvedImageUrl) : undefined}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          display: "block",
          objectFit: "cover",
          objectPosition: "center",
          filter: "contrast(1.04) saturate(1.05)",
        }}
      />
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          background: resolvedImageUrl
            ? "linear-gradient(180deg, rgba(3, 16, 31, 0.08) 0%, rgba(3, 16, 31, 0.12) 50%, rgba(3, 16, 31, 0.82) 100%)"
            : "linear-gradient(180deg, rgba(3, 16, 31, 0.04) 0%, rgba(3, 16, 31, 0.06) 48%, rgba(3, 16, 31, 0.72) 100%)",
          pointerEvents: "none",
        }}
      />
      <div
        data-shop-signboard-identity="true"
        style={{
          position: "absolute",
          top: compact ? 12 : 18,
          left: compact ? 12 : 20,
          right: compact ? 12 : 20,
          zIndex: 2,
          display: "grid",
          gridTemplateColumns: `${iconSize + cartSize - 3}px minmax(0, 1fr)`,
          alignItems: "center",
          gap: compact ? 8 : 12,
          padding: compact ? "6px 8px" : "9px 12px",
          border: "1px solid rgba(255, 239, 176, 0.74)",
          background: "rgba(4, 20, 37, 0.72)",
          boxShadow:
            "0 0 0 1px rgba(53, 205, 255, 0.42), 0 0 10px rgba(53, 205, 255, 0.28)",
          backdropFilter: "blur(3px)",
        }}
      >
        <span
          aria-hidden="true"
          style={{
            display: "inline-flex",
            alignItems: "flex-end",
            justifyContent: "center",
            width: iconSize + cartSize - 3,
            height: Math.max(iconSize, cartSize),
          }}
        >
          <GsnRealisticIcon
            name="public-globe"
            size={iconSize}
            decorative
            loading="eager"
            style={{ background: "transparent", border: 0, boxShadow: "none" }}
          />
          <GsnRealisticIcon
            name="shopping-cart"
            size={cartSize}
            decorative
            loading="eager"
            style={{
              background: "transparent",
              border: 0,
              boxShadow: "none",
              transform: compact ? "translate(-8px, 5px)" : "translate(-11px, 7px)",
            }}
          />
        </span>
        <span style={{ minWidth: 0, display: "grid", gap: 3 }}>
          <strong
            data-bright-shopfront-name="true"
            data-shop-signboard-name="true"
            style={{
              color: "#FFF4B4",
              fontSize: compact ? "clamp(15px, 4.5vw, 22px)" : "clamp(19px, 3vw, 31px)",
              lineHeight: 1.02,
              fontWeight: 950,
              letterSpacing: "-0.035em",
              overflowWrap: "anywhere",
              textShadow: "0 1px 0 #6F2B08, 0 2px 0 #8A4A08",
            }}
          >
            {resolvedName}
          </strong>
          <span
            style={{
              color: "rgba(255,255,255,0.88)",
              fontSize: compact ? 8 : 10,
              lineHeight: 1.15,
              fontWeight: 850,
              letterSpacing: compact ? 0.55 : 0.9,
              textTransform: "uppercase",
            }}
          >
            GSN · Global Support Network
          </span>
        </span>
      </div>
    </div>
  );
}
