import React from "react";
import { GsnRealisticIcon } from "../GsnRealisticIcon";
import {
  BrightShopfrontBagMark,
  GSN_SHOPFRONT_DEFAULT_ARTWORK,
} from "./BrightShopfrontHero";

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
  const commerceIconSize = compact ? 30 : 42;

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
          gridTemplateColumns: compact
            ? "minmax(78px, 1fr) minmax(0, 1.35fr) auto"
            : "minmax(112px, 1fr) minmax(0, 1.6fr) auto",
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
            minWidth: 0,
            alignItems: "center",
            justifyContent: "flex-start",
            gap: compact ? 4 : 6,
          }}
        >
          <GsnRealisticIcon
            name="public-globe"
            size={iconSize}
            decorative
            loading="eager"
            style={{ background: "transparent", border: 0, boxShadow: "none" }}
          />
          <span style={{ minWidth: 0, display: "grid", gap: 1 }}>
            <strong
              style={{
                color: "#FFF4B4",
                fontSize: compact ? 12 : 15,
                lineHeight: 1,
                fontWeight: 950,
                letterSpacing: "0.04em",
              }}
            >
              GSN
            </strong>
            <span
              style={{
                color: "rgba(255,255,255,0.82)",
                fontSize: compact ? 5.5 : 7,
                lineHeight: 1.05,
                fontWeight: 850,
                letterSpacing: compact ? 0.15 : 0.25,
                textTransform: "uppercase",
                overflowWrap: "anywhere",
              }}
            >
              Global Support Network
            </span>
          </span>
        </span>
        <span style={{ minWidth: 0, display: "grid", gap: 3, textAlign: "center" }}>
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
        </span>
        <span
          aria-hidden="true"
          style={{
            minWidth: commerceIconSize,
            display: "grid",
            placeItems: "center",
            justifySelf: "end",
          }}
        >
          <BrightShopfrontBagMark
            className="universal-shop-signboard-bag-mark"
            style={{
              width: commerceIconSize,
              height: commerceIconSize,
              display: "block",
              overflow: "visible",
            }}
          />
        </span>
      </div>
    </div>
  );
}
