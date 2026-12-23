import React from "react";
import GSNBrandMark from "../GSNBrandMark";
import { GsnRealisticIcon } from "../GsnRealisticIcon";
import type { ShopHeroSource } from "../../lib/shopHeroSelection";
import GsnShopEntranceAnimation, {
  GSN_SHOP_ENTRANCE_POSTER,
} from "./GsnShopEntranceAnimation";
import UniversalShopHero from "./UniversalShopHero";

type PublicShopPhotoHeroProps = {
  source: ShopHeroSource;
  compact?: boolean;
  shopName: string;
  category: string;
  description?: string;
  gmfnId?: string;
  communityName?: string;
  showIdentityMeta?: boolean;
  ownerMenu?: React.ReactNode;
  connectAction?: React.ReactNode;
  ownerIdentityAction?: React.ReactNode;
  onImageError?: (imageUrl: string) => void;
};

export default function PublicShopPhotoHero({
  source,
  compact = false,
  shopName,
  category,
  description,
  gmfnId,
  communityName,
  showIdentityMeta = false,
  ownerMenu,
  connectAction,
  ownerIdentityAction,
  onImageError,
}: PublicShopPhotoHeroProps) {
  const usesCustomerBillboard = source.kind === "shop";
  const usesSharedBillboard = source.kind === "fallback";

  return (
    <section
      data-public-shop-photo-hero="true"
      data-shop-hero-source={source.kind}
      data-shop-hero-owner={ownerIdentityAction ? "true" : undefined}
      aria-label={`${shopName} shop identity`}
      style={{
        position: "relative",
        display: "grid",
        gridTemplateRows: "minmax(0, 1fr)",
        width: "100%",
        aspectRatio: "auto",
        minHeight: compact ? 230 : 500,
        height: "auto",
        overflow: "visible",
        isolation: "isolate",
        borderRadius: compact ? 18 : 22,
        color: "#FFFFFF",
        background: "#041425",
        border:
          source.kind === "fallback"
            ? "1px solid rgba(52,156,255,0.96)"
            : "1px solid rgba(255,255,255,0.22)",
        boxShadow:
          source.kind === "fallback"
            ? "0 0 0 1px rgba(104,48,255,0.42), 0 0 18px rgba(0,119,255,0.72), 0 0 34px rgba(205,34,255,0.30), 0 12px 28px rgba(0,0,0,0.28)"
            : "0 8px 24px rgba(0,0,0,0.18)",
      }}
    >
      <div
        data-previous-shop-hero-source={source.kind}
        style={{
          position: "absolute",
          inset: 0,
          overflow: "hidden",
          borderRadius: "inherit",
        }}
      >
        {source.kind === "fallback" ? (
          <GsnShopEntranceAnimation
            compact={compact}
            fit="cover"
            objectPosition={compact ? "center 18%" : "center 24%"}
          />
        ) : (
          <UniversalShopHero
            source={source}
            compact={compact}
            onImageError={onImageError}
          />
        )}
      </div>

      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(180deg, rgba(2,16,31,0.02) 0%, rgba(2,16,31,0.01) 60%, rgba(2,16,31,0.10) 82%, rgba(2,16,31,0.35) 100%)",
          pointerEvents: "none",
        }}
      />
      {usesSharedBillboard ? (
        <div
          aria-hidden="true"
          data-shared-shop-billboard-mask="true"
          style={{
            position: "absolute",
            zIndex: 1,
            top: 0,
            left: 0,
            right: 0,
            height: compact ? 178 : 270,
            background:
              "linear-gradient(180deg, rgba(4,20,37,0.99) 0%, rgba(4,20,37,0.96) 70%, rgba(4,20,37,0.26) 100%)",
            pointerEvents: "none",
          }}
        />
      ) : null}
      {usesSharedBillboard ? (
        <div
          aria-hidden="true"
          data-shared-shop-billboard-bag="true"
          style={{
            position: "absolute",
            zIndex: 4,
            top: compact ? 28 : 38,
            right: compact ? 10 : 18,
            width: compact ? 66 : 104,
            height: compact ? 72 : 112,
            pointerEvents: "none",
            filter: "drop-shadow(0 0 7px rgba(255,38,219,0.88)) drop-shadow(0 0 16px rgba(255,159,35,0.5))",
          }}
        >
          <svg
            viewBox="0 0 120 140"
            width="100%"
            height="100%"
            role="presentation"
            focusable="false"
            style={{ overflow: "visible" }}
          >
            <defs>
              <linearGradient id="gsn-neon-bag-fill" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#24156d" stopOpacity="0.82" />
                <stop offset="1" stopColor="#72004f" stopOpacity="0.56" />
              </linearGradient>
            </defs>
            <g fill="none" strokeLinecap="round" strokeLinejoin="round">
              <path d="M35 43 C35 17 85 17 85 43" stroke="#FFC52B" strokeWidth="6" />
              <path d="M26 39 L94 48 L84 124 L16 115 Z" fill="url(#gsn-neon-bag-fill)" stroke="#FF26DB" strokeWidth="5" />
              <path d="M29 43 L89 51" stroke="#FF84EE" strokeWidth="2.2" />
              <path d="M51 76 C51 67 66 66 66 76 C66 66 81 68 79 78 C77 89 64 98 64 98 C64 98 51 87 51 76 Z" stroke="#FF35E2" strokeWidth="4" />
            </g>
          </svg>
        </div>
      ) : null}
      <div
        style={{
          position: "relative",
          zIndex: 2,
          display: "grid",
          alignContent: "space-between",
          gap: compact ? 14 : 28,
          padding: compact ? "14px 14px 12px" : "22px 24px 20px",
          minHeight: compact ? 230 : 500,
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: compact ? 9 : 12,
            width: "100%",
            justifyContent: "space-between",
            position: usesCustomerBillboard ? "absolute" : undefined,
            right: usesCustomerBillboard ? (compact ? 12 : 24) : undefined,
            bottom: usesCustomerBillboard ? (compact ? 112 : 150) : undefined,
            zIndex: usesCustomerBillboard ? 4 : undefined,
          }}
        >
          <div style={{ display: usesCustomerBillboard || usesSharedBillboard ? "none" : "flex", alignItems: "center", gap: compact ? 9 : 12 }}>
          <span
            aria-hidden="true"
            style={{
              width: compact ? 38 : 50,
              height: compact ? 38 : 50,
              borderRadius: "50%",
              display: "grid",
              placeItems: "center",
              background: "rgba(3,20,36,0.28)",
              border: 0,
              boxShadow: "0 8px 20px rgba(0,0,0,0.18)",
            }}
          >
            <GSNBrandMark width={compact ? 23 : 31} height={compact ? 29 : 39} />
          </span>
          <span style={{ display: "grid", gap: 1 }}>
            <strong
              style={{
                color: "#F6D77A",
                fontSize: compact ? 18 : 24,
                lineHeight: 1.02,
                fontWeight: 950,
                letterSpacing: compact ? -0.35 : -0.6,
                maxWidth: compact ? 90 : 110,
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical" as const,
                overflow: "hidden",
                overflowWrap: "anywhere",
                textShadow: "0 2px 4px rgba(0,0,0,0.82), 0 7px 16px rgba(0,0,0,0.34)",
              }}
            >
              GSN
            </strong>
            <span
              style={{
                color: "rgba(255,255,255,0.82)",
                fontSize: compact ? 8 : 9.5,
                fontWeight: 850,
                letterSpacing: compact ? 0.8 : 1.2,
                textTransform: "uppercase",
              }}
            >
              GSN · Global Support Network
            </span>
          </span>
          </div>
          {ownerMenu ? (
            <details
              className="public-shop-owner-menu"
              style={{ position: "relative", marginLeft: "auto" }}
            >
              <summary
                className="public-shop-owner-menu-summary"
                aria-label="Open shop owner controls"
                style={{
                  width: compact ? 42 : 48,
                  height: compact ? 42 : 48,
                  display: "grid",
                  placeItems: "center",
                  borderRadius: "50%",
                  color: "#FFFFFF",
                  background: "rgba(3,20,36,0.78)",
                  border: "1px solid rgba(255,255,255,0.42)",
                  boxShadow: "0 8px 18px rgba(0,0,0,0.24)",
                  cursor: "pointer",
                  listStyle: "none",
                  fontSize: compact ? 15 : 18,
                  fontWeight: 950,
                  letterSpacing: 2,
                  lineHeight: 1,
                }}
              >
                <span aria-hidden="true">...</span>
              </summary>
              <div
                role="menu"
                aria-label="Shop owner controls"
                style={{
                  position: "absolute",
                  top: "calc(100% + 8px)",
                  right: 0,
                  zIndex: 20,
                  width: compact ? "min(260px, calc(100vw - 32px))" : 300,
                  display: "grid",
                  gap: 7,
                  padding: 9,
                  borderRadius: 18,
                  background:
                    "linear-gradient(145deg, rgba(6,24,39,0.98) 0%, rgba(8,46,79,0.98) 68%, rgba(24,31,80,0.98) 100%)",
                  border: "1px solid rgba(83,177,255,0.72)",
                  boxShadow: "0 18px 36px rgba(0,0,0,0.34)",
                }}
              >
                {ownerMenu}
              </div>
            </details>
          ) : null}
        </div>

        {usesSharedBillboard ? (
          <div
            data-shared-shop-billboard-identity="true"
            style={{
              position: "absolute",
              zIndex: 3,
              top: compact ? 16 : 25,
              left: compact ? 14 : 24,
              right: compact ? 58 : 70,
              display: "grid",
              gap: compact ? 4 : 8,
              pointerEvents: "none",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: compact ? 7 : 10,
                color: "#F6D77A",
                fontSize: compact ? 11 : 15,
                fontWeight: 950,
                letterSpacing: compact ? 0.7 : 1.1,
                textTransform: "uppercase",
                textShadow: "0 2px 5px rgba(0,0,0,0.86)",
              }}
            >
              <GSNBrandMark width={compact ? 20 : 26} height={compact ? 25 : 33} />
              <span style={{ display: "grid", gap: 1, lineHeight: 1 }}>
                <strong style={{ fontSize: compact ? 15 : 20, letterSpacing: compact ? 0 : 0.2 }}>
                  GSN
                </strong>
                <span style={{ fontSize: compact ? 7 : 9, letterSpacing: compact ? 0.8 : 1.2 }}>
                  GLOBAL SUPPORT NETWORK
                </span>
              </span>
            </div>
            <div
              data-shared-shop-billboard-title="true"
              style={{
                color: "#FFE7A6",
                fontFamily: "'Inter', 'Segoe UI', 'Arial Black', Arial, sans-serif",
                fontSize: compact ? "clamp(25px, 8vw, 34px)" : "clamp(34px, 4.4vw, 50px)",
                lineHeight: 0.96,
                fontWeight: 950,
                letterSpacing: compact ? -1.1 : -1.4,
                WebkitTextStroke: "1px rgba(255,218,130,0.72)",
                filter: "drop-shadow(0 0 7px rgba(255,179,51,0.82)) drop-shadow(0 0 18px rgba(255,111,0,0.34))",
                backgroundImage:
                  "linear-gradient(180deg, #FFF7D6 0%, #FFE6A0 24%, #FFC95C 48%, #F39421 72%, #9B4A0D 100%)",
                WebkitBackgroundClip: "text",
                backgroundClip: "text",
                WebkitTextFillColor: "transparent",
                textShadow:
                  "0 2px 0 rgba(255,225,145,0.95), 0 4px 0 rgba(188,100,17,0.98), 0 6px 0 rgba(99,43,8,0.92), 0 0 10px rgba(255,194,65,0.94), 0 0 24px rgba(255,127,0,0.54), 0 10px 20px rgba(0,0,0,0.58)",
                overflowWrap: "anywhere",
              }}
            >
              {shopName}
            </div>
            {gmfnId ? (
              <div
                style={{
                  color: "rgba(255,255,255,0.90)",
                  fontSize: compact ? 10 : 13,
                  fontWeight: 850,
                  letterSpacing: compact ? 0.2 : 0.4,
                  marginTop: compact ? 8 : 14,
                  textShadow: "0 2px 5px rgba(0,0,0,0.82)",
                }}
              >
                GSN ID: {gmfnId}
              </div>
            ) : null}
          </div>
        ) : null}

        <div
          data-public-shop-identity-overlay="true"
          style={{
            position: usesCustomerBillboard ? "absolute" : undefined,
            left: usesCustomerBillboard ? 0 : undefined,
            right: usesCustomerBillboard ? 0 : undefined,
            bottom: usesCustomerBillboard ? 0 : undefined,
            zIndex: usesCustomerBillboard ? 3 : undefined,
            display: usesCustomerBillboard ? "grid" : "grid",
            gap: compact ? 7 : 11,
            alignSelf: usesCustomerBillboard ? undefined : "end",
            width: "100%",
            maxWidth: "none",
            padding: usesCustomerBillboard
              ? compact
                ? "0 12px 12px"
                : "0 18px 18px"
              : compact
                ? "8px 10px 24px"
                : "46px 14px 58px",
            borderRadius: 0,
            background: "transparent",
            border: 0,
            boxShadow: "none",
          }}
        >
          <h1
            style={{
              display: usesCustomerBillboard || usesSharedBillboard ? "none" : undefined,
              margin: 0,
              maxWidth: "100%",
              color: "#FFFFFF",
              fontFamily: "'Inter', 'Segoe UI', 'Arial Black', Arial, sans-serif",
              fontSize: compact ? "clamp(18px, 6vw, 24px)" : "clamp(30px, 4vw, 42px)",
              lineHeight: 1.04,
              fontWeight: 950,
              letterSpacing: compact ? -0.7 : -1.3,
              textShadow:
                "0 2px 3px rgba(0,0,0,0.92), 0 8px 18px rgba(0,0,0,0.44)",
              overflowWrap: "anywhere",
            }}
          >
            {shopName}
          </h1>

          {gmfnId || communityName ? (
            <div
              data-public-shop-identity-meta="true"
              style={{
                display: usesCustomerBillboard || usesSharedBillboard ? "none" : "flex",
                flexWrap: "wrap",
                gap: 5,
                alignItems: "center",
                color: "rgba(255,255,255,0.9)",
                fontSize: compact ? 9.5 : 12,
                fontWeight: 800,
                textShadow: "0 2px 6px rgba(0,0,0,0.58)",
              }}
            >
              {gmfnId ? <span>GSN ID: {gmfnId}</span> : null}
              {communityName ? <span>• {communityName}</span> : null}
            </div>
          ) : null}

          {description ? (
            <p
              style={{
                margin: 0,
                maxWidth: compact ? 260 : 560,
                color: "rgba(255,255,255,0.90)",
                fontSize: compact ? 13 : 17,
                lineHeight: 1.28,
                fontWeight: 670,
                textShadow: "0 7px 18px rgba(0,0,0,0.46)",
                display: usesCustomerBillboard || usesSharedBillboard ? "none" : "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical" as const,
                overflow: "hidden",
              }}
            >
              {description}
            </p>
          ) : null}

          <div
            data-public-shop-identity-actions="true"
            style={{
              display: usesCustomerBillboard ? "flex" : "none",
              flexWrap: compact ? "nowrap" : "wrap",
              alignItems: "center",
              justifyContent: usesCustomerBillboard ? "flex-start" : undefined,
              gap: compact ? 6 : 9,
              paddingTop: compact ? 0 : 2,
            }}
          >
            {ownerIdentityAction ? (
              <>
                <span
                  style={{
                    maxWidth: compact ? 168 : 250,
                    minHeight: compact ? 28 : 38,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: compact ? 5 : 7,
                    minWidth: 0,
                    padding: compact ? "3px 8px" : "7px 12px",
                    borderRadius: 999,
                    color: "#FFFFFF",
                    background: "rgba(3,20,36,0.72)",
                    border: "1px solid rgba(255,255,255,0.36)",
                    boxShadow: "0 8px 18px rgba(0,0,0,0.20)",
                    fontSize: compact ? 10.5 : 12.5,
                    fontWeight: 850,
                    lineHeight: 1.15,
                    overflow: "hidden",
                  }}
                >
                  <GsnRealisticIcon name="market-stall" size={compact ? 16 : 20} decorative />
                  <span
                    data-public-shop-category-text="true"
                    style={{
                      minWidth: 0,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {category}
                  </span>
                </span>
                {ownerIdentityAction}
              </>
            ) : null}
            {showIdentityMeta && gmfnId ? (
              <span style={metaPillStyle(compact)}>
                <GsnRealisticIcon name="identity-card" size={compact ? 18 : 22} decorative />
                <span>GSN member</span>
              </span>
            ) : null}
            {showIdentityMeta && communityName ? (
              <span style={metaPillStyle(compact)}>
                <GsnRealisticIcon name="community-building" size={compact ? 18 : 22} decorative />
                <span>{communityName}</span>
              </span>
            ) : null}
          </div>
          {connectAction ? (
            <div
              style={{
                position: usesCustomerBillboard || (ownerIdentityAction && compact) ? "relative" : "absolute",
                right: usesCustomerBillboard || (ownerIdentityAction && compact) ? "auto" : compact ? 12 : 24,
                bottom: usesCustomerBillboard || (ownerIdentityAction && compact) ? "auto" : compact ? 9 : 14,
                zIndex: 3,
                flex: "0 0 auto",
                justifySelf: usesCustomerBillboard || (ownerIdentityAction && compact) ? "end" : undefined,
                marginTop: usesCustomerBillboard ? (compact ? 7 : 10) : undefined,
              }}
            >
              {connectAction}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function metaPillStyle(compact: boolean): React.CSSProperties {
  return {
    maxWidth: compact ? 190 : 260,
    minHeight: compact ? 30 : 36,
    display: "inline-flex",
    alignItems: "center",
    gap: compact ? 6 : 8,
    padding: compact ? "5px 8px" : "7px 11px",
    borderRadius: 999,
    color: "#FFFFFF",
    background: "rgba(3,20,36,0.68)",
    border: "1px solid rgba(255,255,255,0.24)",
    boxShadow: "0 8px 18px rgba(0,0,0,0.18)",
    fontSize: compact ? 10 : 12.5,
    fontWeight: 850,
    lineHeight: 1.15,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  };
}
