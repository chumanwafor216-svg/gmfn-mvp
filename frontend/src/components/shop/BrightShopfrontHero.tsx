import React from "react";
import GsnShopEntranceAnimation from "./GsnShopEntranceAnimation";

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
      <GsnShopEntranceAnimation
        compact={compact}
        fit="cover"
        objectPosition="center center"
      />
      <div className="bright-shopfront-nameplate">
        <strong data-bright-shopfront-name="true">{resolvedShopName}</strong>
      </div>
    </div>
  );
}
