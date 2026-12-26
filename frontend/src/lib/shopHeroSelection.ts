export type ShopHeroKind = "shop" | "product" | "fallback";

export type ShopHeroProductCandidate = {
  id?: number;
  slotNumber?: number;
  publicBlockNumber?: number;
  name?: string;
  imageUrl?: string;
  imageAvailable?: boolean;
  isActive?: boolean;
  visibilityMode?: string;
};

export type ShopHeroSource = {
  kind: ShopHeroKind;
  imageUrl: string;
  altText: string;
  productId?: number;
};

type SelectShopHeroSourceArgs = {
  shopName?: string;
  shopGmfnId?: string;
  verifiedBlessedSatchShopGmfnId?: string;
  shopImageUrl?: string;
  products?: ShopHeroProductCandidate[];
  brokenImageUrls?: Record<string, boolean>;
};

function clean(value: unknown): string {
  return String(value ?? "").trim();
}

const BLESSED_SATCH_BILLBOARD_IMAGE =
  "/branding/gsn-blessed-satch-marketplace-billboard.webp";

export function selectShopHeroSource({
  shopName,
  shopGmfnId,
  verifiedBlessedSatchShopGmfnId,
  shopImageUrl,
  products: _products = [],
  brokenImageUrls = {},
}: SelectShopHeroSourceArgs): ShopHeroSource {
  const resolvedShopName = clean(shopName) || "this shop";
  const resolvedShopGmfnId = clean(shopGmfnId).toUpperCase();
  const verifiedBlessedSatchId = clean(verifiedBlessedSatchShopGmfnId).toUpperCase();
  const selectedShopImage = clean(shopImageUrl);

  if (selectedShopImage && !brokenImageUrls[selectedShopImage]) {
    return {
      kind: "shop",
      imageUrl: selectedShopImage,
      altText: `${resolvedShopName} shop photo`,
    };
  }

  if (
    resolvedShopGmfnId &&
    verifiedBlessedSatchId &&
    resolvedShopGmfnId === verifiedBlessedSatchId &&
    !brokenImageUrls[BLESSED_SATCH_BILLBOARD_IMAGE]
  ) {
    return {
      kind: "shop",
      imageUrl: BLESSED_SATCH_BILLBOARD_IMAGE,
      altText: `${resolvedShopName} shop photo`,
    };
  }

  return {
    kind: "fallback",
    imageUrl: "",
    altText: `${resolvedShopName} storefront`,
  };
}
