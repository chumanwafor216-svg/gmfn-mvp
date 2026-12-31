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
          top: compact ? "8%" : "8%",
          left: compact ? "20%" : "19%",
          right: compact ? "16%" : "15%",
          minHeight: compact ? "25%" : "27%",
          zIndex: 1,
          boxSizing: "border-box",
          overflow: "hidden",
          pointerEvents: "none",
        }}
      >
        <div
          data-shop-signboard-nameplate="true"
          style={{
            minHeight: compact ? 54 : 86,
            height: "100%",
            display: "grid",
            placeItems: "center",
            alignContent: "center",
            gap: compact ? 3 : 6,
            padding: compact ? "5px 8px" : "10px 16px",
            boxSizing: "border-box",
            textAlign: "center",
            borderRadius: compact ? 11 : 18,
            background:
              "linear-gradient(145deg, rgba(7,18,34,0.93) 0%, rgba(16,45,78,0.9) 52%, rgba(4,14,27,0.94) 100%)",
            border: compact
              ? "1px solid rgba(101,204,255,0.92)"
              : "2px solid rgba(101,204,255,0.92)",
            boxShadow:
              "0 0 0 2px rgba(255,201,63,0.42), 0 0 16px rgba(55,190,255,0.62), inset 0 0 18px rgba(5,13,29,0.78)",
            overflow: "hidden",
          }}
        >
          <strong
            data-shop-signboard-name="true"
            style={{
              width: "100%",
              color: "#FFF4B4",
              fontSize: compact ? "clamp(15px, 4.8vw, 25px)" : "clamp(22px, 3.6vw, 42px)",
              lineHeight: 1.02,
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
          <span
            aria-hidden="true"
            style={{
              padding: compact ? "2px 10px" : "3px 16px",
              borderRadius: 999,
              color: "#14213A",
              background: "linear-gradient(180deg, #FFF5A6 0%, #EAAE2E 100%)",
              border: "1px solid rgba(255,248,196,0.9)",
              boxShadow: "0 2px 0 #8A4B10, 0 0 9px rgba(255,210,74,0.65)",
              fontSize: compact ? 8 : 11,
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
