import React from "react";
import type { ShopHeroSource } from "../../lib/shopHeroSelection";
import BrightShopfrontHero from "./BrightShopfrontHero";
import UniversalShopHero from "./UniversalShopHero";

type PublicShopPhotoHeroProps = {
  source: ShopHeroSource;
  compact?: boolean;
  shopName: string;
  gmfnId?: string;
  communityName?: string;
  showIdentityMeta?: boolean;
  ownerMenu?: React.ReactNode;
  connectAction?: React.ReactNode;
  onImageError?: (imageUrl: string) => void;
};

export default function PublicShopPhotoHero({
  source,
  compact = false,
  shopName,
  gmfnId,
  communityName,
  showIdentityMeta = false,
  ownerMenu,
  connectAction,
  onImageError,
}: PublicShopPhotoHeroProps) {
  const showUploadedPhotoCaption =
    source.kind === "shop" && !source.isVerifiedBlessedSatchArtwork;
  const ownerMenuRailHeight = ownerMenu ? (compact ? 56 : 66) : 0;

  return (
    <section
      data-public-shop-photo-hero="true"
      data-shop-hero-source={source.kind}
      data-shop-hero-owner={ownerMenu ? "true" : undefined}
      aria-label={`${shopName} shop identity`}
      style={{
        position: "relative",
        display: "grid",
        gridTemplateRows: "minmax(0, 1fr)",
        width: "100%",
        aspectRatio: "auto",
        minHeight: compact ? 230 : 500,
        height: "auto",
        paddingTop: ownerMenuRailHeight,
        boxSizing: "border-box",
        overflow: "visible",
        isolation: "isolate",
        borderRadius: compact ? 18 : 22,
        color: "#FFFFFF",
        background: source.kind === "fallback" ? "#07172C" : "#041425",
        border: "1px solid rgba(83,189,255,0.78)",
        boxShadow:
          "0 0 0 1px rgba(83,189,255,0.26), 0 0 20px rgba(58,151,255,0.32), 0 12px 28px rgba(0,0,0,0.22)",
      }}
    >
      <div
        data-previous-shop-hero-source={source.kind}
        style={{
          position: "absolute",
          inset: `${ownerMenuRailHeight}px 0 0`,
          overflow: "hidden",
          borderRadius: "inherit",
        }}
      >
        {source.kind === "fallback" ? (
          <BrightShopfrontHero compact={compact} shopName={shopName} />
        ) : (
          <UniversalShopHero
            source={source}
            compact={compact}
            onImageError={onImageError}
          />
        )}
      </div>

      {showUploadedPhotoCaption ? (
        <div
          className="public-shop-photo-caption"
          data-public-shop-photo-caption="true"
          aria-label={`${shopName} shop name`}
        >
          {shopName}
        </div>
      ) : null}

      {ownerMenu ? (
        <details
          className="public-shop-owner-menu"
          style={{
            position: "absolute",
            top: compact ? 7 : 9,
            right: compact ? 10 : 16,
            zIndex: 6,
          }}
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
              border: "1px solid rgba(255,255,255,0.52)",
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
              top: "calc(100% + 6px)",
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

      <div
        data-public-shop-identity-meta="true"
        style={{
          position: "absolute",
          left: compact ? 12 : 18,
          right: compact ? 12 : 18,
          bottom: compact ? 10 : 16,
          zIndex: 5,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: compact ? 7 : 10,
          pointerEvents: "none",
        }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: compact ? 5 : 7,
            minWidth: 0,
          }}
        >
          {gmfnId ? (
            <span
              style={{
                maxWidth: compact ? 190 : 300,
                padding: compact ? "5px 8px" : "7px 11px",
                borderRadius: 999,
                color: "#FFFFFF",
                background: "rgba(3,20,36,0.72)",
                border: "1px solid rgba(255,255,255,0.42)",
                boxShadow: "0 8px 18px rgba(0,0,0,0.18)",
                fontSize: compact ? 10 : 12.5,
                fontWeight: 850,
                lineHeight: 1.15,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              GSN ID: {gmfnId}
            </span>
          ) : null}
          {showIdentityMeta && communityName ? (
            <span
              style={{
                padding: compact ? "5px 8px" : "7px 11px",
                borderRadius: 999,
                color: "#FFFFFF",
                background: "rgba(3,20,36,0.72)",
                border: "1px solid rgba(255,255,255,0.42)",
                fontSize: compact ? 10 : 12.5,
                fontWeight: 850,
              }}
            >
              {communityName}
            </span>
          ) : null}
        </div>
        {connectAction ? (
          <div style={{ pointerEvents: "auto", flex: "0 0 auto" }}>{connectAction}</div>
        ) : null}
      </div>
    </section>
  );
}
