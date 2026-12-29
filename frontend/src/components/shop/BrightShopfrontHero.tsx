import React from "react";

export const GSN_SHOPFRONT_DEFAULT_ARTWORK =
  "/branding/gsn-shopfront-default-v2.png";

export const GSN_UNIVERSAL_SIGNBOARD_ARTWORK =
  "/branding/gsn-blessed-satch-marketplace-billboard-master.png";

export function BrightShopfrontBagMark({
  className = "bright-shopfront-brand-mark bright-shopfront-brand-mark--bag",
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <svg
      className={className}
      style={style}
      viewBox="0 0 100 100"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <filter id="bright-shopfront-bag-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.6" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <g fill="none" stroke="#ff42d2" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" filter="url(#bright-shopfront-bag-glow)">
        <path d="M24 34h52l-5 53H29z" />
        <path d="M36 34c0-18 28-18 28 0" stroke="#ffd44e" />
        <path d="M34 52h32M36 65h28M42 45l2 28M58 45l-2 28" />
      </g>
      <circle cx="50" cy="80" r="3.5" fill="#ffd44e" filter="url(#bright-shopfront-bag-glow)" />
    </svg>
  );
}

function BrightShopfrontBrandMarks() {
  return (
    <>
      <svg
        className="bright-shopfront-brand-mark bright-shopfront-brand-mark--gsn"
        viewBox="0 0 120 90"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <filter id="bright-shopfront-gsn-glow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <g fill="none" stroke="#5de7ff" strokeWidth="2.6" filter="url(#bright-shopfront-gsn-glow)">
          <ellipse cx="39" cy="34" rx="26" ry="25" />
          <path d="M15 34h48M20 20c10 8 28 8 38 0M20 48c10-8 28-8 38 0M39 9c-9 14-9 36 0 50M39 9c9 14 9 36 0 50" />
        </g>
        <text x="39" y="39" textAnchor="middle" fill="#fff8df" stroke="#133b72" strokeWidth="1.4" fontSize="16" fontWeight="900" fontFamily="Arial, sans-serif">
          GSN
        </text>
        <text x="39" y="54" textAnchor="middle" fill="#fff8df" stroke="#133b72" strokeWidth="0.7" fontSize="9" fontWeight="800" fontFamily="Arial, sans-serif">
          Global Support
        </text>
        <text x="39" y="66" textAnchor="middle" fill="#fff8df" stroke="#133b72" strokeWidth="0.7" fontSize="9" fontWeight="800" fontFamily="Arial, sans-serif">
          Network
        </text>
        <path d="M16 66c15-8 31-8 46 0" fill="none" stroke="#ffd85b" strokeWidth="3" />
      </svg>
      <BrightShopfrontBagMark />
    </>
  );
}

type BrightShopfrontHeroProps = {
  shopName: string;
  compact?: boolean;
};

export default function BrightShopfrontHero({
  shopName,
  compact = false,
}: BrightShopfrontHeroProps) {
  const resolvedShopName = String(shopName || "This shop").trim() || "This shop";

  return (
    <div
      className={`bright-shopfront${compact ? " bright-shopfront--compact" : ""}`}
      data-bright-shopfront="true"
      aria-label={`${resolvedShopName} storefront`}
    >
      <img
        data-gsn-shopfront-default-artwork="true"
        src={GSN_SHOPFRONT_DEFAULT_ARTWORK}
        alt=""
        aria-hidden="true"
        draggable={false}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          display: "block",
          objectFit: "cover",
          objectPosition: "center center",
          filter: "contrast(1.03) saturate(1.04)",
        }}
      />
      <BrightShopfrontBrandMarks />
      <div className="bright-shopfront-nameplate">
        <strong data-bright-shopfront-name="true">{resolvedShopName}</strong>
      </div>
    </div>
  );
}
