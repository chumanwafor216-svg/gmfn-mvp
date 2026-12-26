import React from "react";
import GSNBrandMark from "../GSNBrandMark";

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
      <div className="bright-shopfront-wall" aria-hidden="true" />
      <div className="bright-shopfront-signboard">
        <div className="bright-shopfront-signboard-brand">
          <GSNBrandMark width={compact ? 25 : 39} height={compact ? 31 : 48} />
          <span>GSN</span>
        </div>
        <strong data-bright-shopfront-name="true">{resolvedShopName}</strong>
        <span className="bright-shopfront-signboard-caption">
          PRODUCTS &amp; SERVICES
        </span>
      </div>
      <div className="bright-shopfront-interior" aria-hidden="true">
        <div className="bright-shopfront-ceiling-lights">
          <span />
          <span />
          <span />
        </div>
        <div className="bright-shopfront-shelf bright-shopfront-shelf--left">
          <span />
          <span />
          <span />
        </div>
        <div className="bright-shopfront-shelf bright-shopfront-shelf--right">
          <span />
          <span />
          <span />
        </div>
        <div className="bright-shopfront-doors">
          <span />
          <span />
          <span />
        </div>
        <div className="bright-shopfront-counter bright-shopfront-counter--left" />
        <div className="bright-shopfront-counter bright-shopfront-counter--right" />
        <div className="bright-shopfront-floor" />
      </div>
    </div>
  );
}
