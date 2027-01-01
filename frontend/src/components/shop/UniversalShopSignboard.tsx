import React from "react";
import dashboardNetworkGlobe from "../../assets/dashboard/dashboard-network-globe.jpg";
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
    clean(shopName, "") ||
    clean(businessName, "") ||
    clean(personalName, "") ||
    "Shop identity not set"
  );
}

function resolveBusinessSubtitle(businessName: unknown, merchantName: string): string {
  const business = clean(businessName, "");
  return business && business.toLowerCase() !== merchantName.toLowerCase()
    ? business
    : "";
}

export default function UniversalShopSignboard({
  shopName,
  businessName,
  personalName,
  compact = false,
  context = "shop",
}: UniversalShopSignboardProps) {
  const resolvedName = resolveMerchantName(businessName, shopName, personalName);
  const businessSubtitle = resolveBusinessSubtitle(businessName, resolvedName);
  const nameFontSize = compact
    ? Math.max(16, Math.min(38, 300 / Math.max(resolvedName.length, 1)))
    : Math.max(20, Math.min(56, 520 / Math.max(resolvedName.length, 1)));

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
        data-shop-signboard-dashboard-globe="true"
        aria-hidden="true"
        style={{
          position: "absolute",
          top: "1.3%",
          left: "2.4%",
          right: "2.4%",
          height: "35.5%",
          borderRadius: "1.2%",
          overflow: "hidden",
          border: "1px solid rgba(73,189,255,0.28)",
          boxShadow: "0 0 8px rgba(31,203,255,0.12), inset 0 0 12px rgba(31,203,255,0.08)",
          backgroundImage:
            `linear-gradient(90deg, rgba(2,13,30,0.90) 0%, rgba(2,13,30,0.72) 48%, rgba(2,13,30,0.60) 100%), url(${dashboardNetworkGlobe})`,
          backgroundPosition: "center center",
          backgroundSize: "cover",
          backgroundRepeat: "no-repeat",
          filter: "saturate(0.72) contrast(0.90) brightness(0.72)",
          opacity: 0.76,
          zIndex: 1,
          pointerEvents: "none",
        }}
      />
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
          clipPath: "inset(0 0 62% 76%)",
          maskImage: "linear-gradient(90deg, transparent 74%, rgba(0,0,0,0.44) 77%, #000 82%)",
          WebkitMaskImage: "linear-gradient(90deg, transparent 74%, rgba(0,0,0,0.44) 77%, #000 82%)",
          zIndex: 2,
          pointerEvents: "none",
        }}
      />
      {context === "shop" ? (
        <span
          data-shop-signboard-context-label="true"
          style={{
            position: "absolute",
            top: compact ? "7%" : "5%",
            left: compact ? "5%" : "4%",
            zIndex: 4,
            color: "rgba(255,255,255,0.92)",
            fontSize: compact ? 9 : 15,
            fontStyle: "italic",
            fontWeight: 750,
            lineHeight: 1,
            textShadow: "0 0 4px rgba(255,255,255,0.42), 0 1px 4px rgba(0,0,0,0.72)",
            whiteSpace: "nowrap",
          }}
        >
          My GSN Shop
        </span>
      ) : null}
      <div
        data-shop-signboard-name-area="true"
        style={{
          position: "absolute",
          top: compact ? "18%" : "12%",
          left: compact ? "18%" : "23%",
          right: compact ? "18%" : "23%",
          height: compact ? "20%" : "21%",
          zIndex: 3,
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
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: compact ? 2 : 4,
            padding: compact ? "2px 3px" : "4px 10px",
            boxSizing: "border-box",
            textAlign: "center",
            overflow: "hidden",
          }}
        >
          <strong
            data-shop-signboard-name="true"
            style={{
              width: "100%",
              color: "#FFF9D6",
              fontSize: nameFontSize,
              lineHeight: compact ? 0.88 : 0.96,
              fontWeight: 950,
              textTransform: context === "shop" ? "uppercase" : undefined,
              letterSpacing: compact ? "-0.035em" : "-0.045em",
              overflowWrap: "break-word",
              display: "-webkit-box",
              WebkitBoxOrient: "vertical",
              WebkitLineClamp: 2,
              overflow: "hidden",
              WebkitTextStroke: compact ? "0.8px rgba(255,248,196,1)" : "1.2px rgba(255,248,196,1)",
              textShadow:
                "0 0 2px #FFFFFF, 0 0 6px rgba(255,244,175,0.98), 0 0 12px rgba(255,196,67,0.96), 0 0 22px rgba(0,189,255,0.72), 2px 2px 0 rgba(32,42,58,0.75)",
            }}
          >
            {resolvedName}
          </strong>
          {businessSubtitle ? (
            <span
              data-shop-signboard-business-name="true"
              style={{
                width: "100%",
                color: "#F7F9FC",
                fontSize: compact ? 7.5 : 13,
                lineHeight: 1,
                fontWeight: 750,
                letterSpacing: compact ? "-0.015em" : "-0.02em",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                textShadow: "0 1px 3px rgba(0,0,0,0.68)",
              }}
            >
              {businessSubtitle}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
