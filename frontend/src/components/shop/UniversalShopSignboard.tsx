import React from "react";
import { GSN_UNIVERSAL_SIGNBOARD_ARTWORK } from "./BrightShopfrontHero";

type UniversalShopSignboardProps = {
  shopName: string;
  businessName?: string | null;
  personalName?: string | null;
  shopImageUrl?: string | null;
  compact?: boolean;
  context?: "shop" | "spotlight" | "vault" | "owner-preview";
  onImageError?: (imageUrl: string) => void;
};

function clean(value: unknown, fallback: string): string {
  const resolved = String(value ?? "").trim();
  return resolved || fallback;
}

function resolveMerchantName(
  businessName: unknown,
  shopName: unknown,
  personalName: unknown
): string {
  return (
    clean(businessName, "") ||
    clean(personalName, "") ||
    clean(shopName, "") ||
    "Shop identity not set"
  );
}

export default function UniversalShopSignboard({
  shopName,
  businessName,
  personalName,
  compact = false,
  context = "shop",
}: UniversalShopSignboardProps) {
  const resolvedName = resolveMerchantName(businessName, shopName, personalName);
  const nameFontSize = compact
    ? Math.max(10, Math.min(16, 16 - Math.max(0, resolvedName.length - 22) * 0.15))
    : Math.max(18, Math.min(52, 360 / Math.max(resolvedName.length, 1)));

  return (
    <div
      data-universal-shop-signboard="true"
      data-shop-signboard-context={context}
      data-shop-signboard-artwork="universal-template"
      aria-label={`${resolvedName} shop signboard`}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        minHeight: compact ? 230 : 500,
        overflow: "hidden",
        isolation: "isolate",
        background: "#061827",
      }}
    >
      <img
        src={GSN_UNIVERSAL_SIGNBOARD_ARTWORK}
        alt=""
        aria-hidden="true"
        loading="eager"
        decoding="async"
        draggable={false}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          display: "block",
          objectFit: "cover",
          objectPosition: "center",
        }}
      />
      <div
        style={{
          position: "absolute",
          top: "15.5%",
          left: "25%",
          right: "25%",
          height: "12%",
          zIndex: 1,
          boxSizing: "border-box",
          overflow: "hidden",
          pointerEvents: "none",
        }}
      >
        <div
          data-shop-signboard-nameplate="true"
          style={{
            width: "100%",
            height: "100%",
            display: "grid",
            placeItems: "center",
            alignContent: "center",
            gap: compact ? 1 : 3,
            padding: compact ? "1px 3px" : "3px 10px",
            boxSizing: "border-box",
            textAlign: "center",
            overflow: "hidden",
          }}
        >
          <strong
            data-shop-signboard-name="true"
            style={{
              width: compact ? "82%" : "100%",
              color: "#F7F9FC",
              fontSize: nameFontSize,
              lineHeight: compact ? 0.78 : 0.94,
              fontWeight: 950,
              letterSpacing: compact ? "-0.035em" : "-0.045em",
              overflowWrap: "anywhere",
              display: "-webkit-box",
              WebkitBoxOrient: "vertical",
              WebkitLineClamp: 2,
              overflow: "hidden",
              WebkitTextStroke: compact ? "0.35px rgba(255,248,196,0.95)" : "0.6px rgba(255,248,196,0.95)",
              textShadow:
                "1px 1px 0 #FFFFFF, 2px 2px 0 #C6CBD4, 3px 3px 0 #687180, 4px 4px 0 #202A3A, 0 0 10px rgba(255,218,107,0.82)",
            }}
          >
            {resolvedName}
          </strong>
          <span
            aria-hidden="true"
            style={{
              padding: compact ? "1px 7px" : "2px 12px",
              borderRadius: 999,
              color: "#14213A",
              background: "linear-gradient(180deg, #FFF5A6 0%, #EAAE2E 100%)",
              border: "1px solid rgba(255,248,196,0.9)",
              boxShadow: "0 2px 0 #8A4B10, 0 0 9px rgba(255,210,74,0.65)",
              fontSize: compact ? 6.5 : 10,
              lineHeight: 1.1,
              fontWeight: 950,
              letterSpacing: "0.16em",
            }}
          >
            SHOP
          </span>
        </div>
      </div>
    </div>
  );
}
