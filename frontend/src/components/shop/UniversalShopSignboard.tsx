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
    ? Math.max(18, Math.min(32, 220 / Math.max(resolvedName.length, 1)))
    : Math.max(28, Math.min(58, 380 / Math.max(resolvedName.length, 1)));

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
          border: "1px solid rgba(73,189,255,0.66)",
          boxShadow: "0 0 12px rgba(31,203,255,0.30), inset 0 0 12px rgba(31,203,255,0.18)",
          backgroundImage:
            `linear-gradient(90deg, rgba(2,13,30,0.76) 0%, rgba(2,13,30,0.26) 48%, rgba(2,13,30,0.10) 100%), url(${dashboardNetworkGlobe})`,
          backgroundPosition: "center center",
          backgroundSize: "cover",
          backgroundRepeat: "no-repeat",
          filter: "saturate(1.08) contrast(1.06)",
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
      <div
        style={{
          position: "absolute",
          top: compact ? "10%" : "7%",
          left: "25%",
          right: "25%",
          height: compact ? "18%" : "17%",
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
          {context === "shop" ? (
            <span
              data-shop-signboard-context-label="true"
              style={{
                alignSelf: "flex-start",
                marginLeft: compact ? 2 : 8,
                color: "rgba(255,255,255,0.9)",
                fontSize: compact ? 8 : 13,
                fontStyle: "italic",
                fontWeight: 700,
                lineHeight: 1,
                textShadow: "0 1px 3px rgba(0,0,0,0.65)",
              }}
            >
              My GSN Shop
            </span>
          ) : null}
          <strong
            data-shop-signboard-name="true"
            style={{
              width: "100%",
              color: "#F7F9FC",
              fontSize: nameFontSize,
              lineHeight: compact ? 0.78 : 0.94,
              fontWeight: 950,
              textTransform: context === "shop" ? "uppercase" : undefined,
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
