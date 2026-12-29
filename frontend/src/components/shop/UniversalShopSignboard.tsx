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
  return clean(businessName, "") || clean(personalName, "") || clean(shopName, "") || "This shop";
}

export default function UniversalShopSignboard({
  shopName,
  businessName,
  personalName,
  compact = false,
  context = "shop",
}: UniversalShopSignboardProps) {
  const resolvedName = resolveMerchantName(businessName, shopName, personalName);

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
        aria-hidden="true"
        style={{
          position: "absolute",
          top: compact ? "7%" : "8%",
          left: compact ? "22%" : "21%",
          right: compact ? "18%" : "17%",
          height: compact ? "27%" : "29%",
          zIndex: 1,
          background: "#041425",
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          top: compact ? "7%" : "8%",
          left: compact ? "23%" : "22%",
          right: compact ? "19%" : "18%",
          height: compact ? "27%" : "29%",
          zIndex: 2,
          display: "grid",
          placeItems: "center",
          padding: compact ? "4px 6px" : "8px 12px",
          boxSizing: "border-box",
          textAlign: "center",
          overflow: "hidden",
          pointerEvents: "none",
        }}
      >
        <strong
          data-shop-signboard-name="true"
          style={{
            color: "#FFF4B4",
            fontSize: compact ? "clamp(17px, 5.2vw, 28px)" : "clamp(24px, 3.8vw, 44px)",
            lineHeight: 0.98,
            fontWeight: 950,
            letterSpacing: "-0.045em",
            overflowWrap: "anywhere",
            WebkitTextStroke: "0.6px rgba(255,248,196,0.92)",
            textShadow:
              "1px 1px 0 #FFF0A0, 2px 2px 0 #D89A25, 3px 3px 0 #7B3E0C, 0 0 10px rgba(255,210,74,0.72)",
          }}
        >
          {resolvedName}
        </strong>
      </div>
    </div>
  );
}
