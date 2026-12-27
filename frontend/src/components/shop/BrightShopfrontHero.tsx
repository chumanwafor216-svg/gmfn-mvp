import React from "react";

export const GSN_SHOPFRONT_DEFAULT_ARTWORK =
  "/branding/gsn-shopfront-default-v2.png";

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
      <div className="bright-shopfront-nameplate">
        <strong data-bright-shopfront-name="true">{resolvedShopName}</strong>
      </div>
    </div>
  );
}
