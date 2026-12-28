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
  const iconSize = compact ? 42 : 72;
  const commerceIconSize = compact ? 54 : 72;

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
        minHeight: compact ? 230 : 500,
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
            ? "linear-gradient(180deg, rgba(3, 16, 31, 0.12) 0%, rgba(3, 16, 31, 0.08) 48%, rgba(3, 16, 31, 0.82) 100%)"
            : "linear-gradient(180deg, rgba(3, 16, 31, 0.02) 0%, rgba(3, 16, 31, 0.04) 48%, rgba(3, 16, 31, 0.72) 100%)",
          pointerEvents: "none",
        }}
      />
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          top: compact ? "5%" : "7%",
          left: compact ? "11%" : "10%",
          right: compact ? "11%" : "10%",
          height: compact ? "26%" : "28%",
          border: "2px solid rgba(83, 231, 255, 0.95)",
          borderRadius: "48% / 36%",
          boxShadow:
            "0 0 8px rgba(83,231,255,0.9), 0 0 18px rgba(235,68,211,0.58), inset 0 0 10px rgba(246,215,122,0.18)",
          transform: "rotate(-2deg)",
          pointerEvents: "none",
        }}
      />
      <div
        data-shop-signboard-identity="true"
        style={{
          position: "absolute",
          top: compact ? "6%" : "8%",
          left: compact ? "7%" : "6%",
          right: compact ? "7%" : "6%",
          height: compact ? "25%" : "27%",
          zIndex: 2,
          display: "grid",
          gridTemplateColumns: compact
            ? "minmax(104px, 1.05fr) minmax(0, 1.55fr) minmax(54px, 0.65fr)"
            : "minmax(140px, 0.85fr) minmax(0, 1.55fr) minmax(72px, 0.65fr)",
          alignItems: "center",
          gap: compact ? 5 : 10,
          padding: compact ? "4px 5px" : "8px 10px",
          background: "linear-gradient(180deg, rgba(4, 20, 37, 0.08), rgba(4, 20, 37, 0.28))",
          boxShadow:
            "inset 0 1px 0 rgba(255,255,255,0.14)",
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
                fontSize: compact ? 14 : 21,
                lineHeight: 1,
                fontWeight: 950,
                letterSpacing: "0.04em",
                textShadow: "0 0 7px rgba(255,212,78,0.75)",
              }}
            >
              GSN
            </strong>
            <span
              style={{
                color: "rgba(255,255,255,0.82)",
                fontSize: compact ? 6.5 : 9,
                lineHeight: 1.05,
                fontWeight: 850,
                letterSpacing: compact ? 0.15 : 0.25,
                textTransform: "uppercase",
                overflowWrap: "normal",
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
              fontSize: compact ? "clamp(17px, 5.2vw, 28px)" : "clamp(24px, 3.8vw, 44px)",
              lineHeight: 0.98,
              fontWeight: 950,
              letterSpacing: "-0.045em",
              overflowWrap: "anywhere",
              textShadow:
                "0 0 4px rgba(255,255,255,0.7), 0 0 10px rgba(255,210,74,0.92), 0 2px 0 #8A4A08",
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
              filter: "drop-shadow(0 0 5px rgba(255,66,210,0.92)) drop-shadow(0 0 9px rgba(255,212,78,0.55))",
            }}
          />
        </span>
      </div>
    </div>
  );
}
