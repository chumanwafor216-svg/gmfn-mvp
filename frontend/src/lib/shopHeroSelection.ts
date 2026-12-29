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
  isVerifiedBlessedSatchArtwork?: boolean;
};

type SelectShopHeroSourceArgs = {
  shopName?: string;
  shopId?: number;
  shopGmfnId?: string;
  verifiedBlessedSatchShopId?: number;
  verifiedBlessedSatchShopGmfnId?: string;
  shopImageUrl?: string;
  products?: ShopHeroProductCandidate[];
  brokenImageUrls?: Record<string, boolean>;
};

function clean(value: unknown): string {
  return String(value ?? "").trim();
}

function isBlessedSatchArtworkUrl(value: string): boolean {
  return value === BLESSED_SATCH_BILLBOARD_IMAGE || value.endsWith(BLESSED_SATCH_BILLBOARD_IMAGE);
}

const BLESSED_SATCH_BILLBOARD_IMAGE =
  "/branding/gsn-blessed-satch-marketplace-billboard-master.png";

export const BLESSED_SATCH_VERIFIED_SHOP_ID = 4;
export const BLESSED_SATCH_VERIFIED_SHOP_GMFN_ID = "GMFN-U-63655DE6";

export function selectShopHeroSource({
  shopName,
  shopId,
  shopGmfnId,
  verifiedBlessedSatchShopId,
  verifiedBlessedSatchShopGmfnId,
  shopImageUrl,
  products: _products = [],
  brokenImageUrls = {},
}: SelectShopHeroSourceArgs): ShopHeroSource {
  const resolvedShopName = clean(shopName) || "this shop";
  const resolvedShopId = Number(shopId);
  const verifiedBlessedSatchId = Number(verifiedBlessedSatchShopId);
  const resolvedShopGmfnId = clean(shopGmfnId).toUpperCase();
  const verifiedBlessedSatchGmfnId = clean(verifiedBlessedSatchShopGmfnId).toUpperCase();
  const selectedShopImage = clean(shopImageUrl);
  const isVerifiedBlessedSatchIdentity = Boolean(
    Number.isFinite(resolvedShopId) &&
      Number.isFinite(verifiedBlessedSatchId) &&
      resolvedShopId === verifiedBlessedSatchId &&
      resolvedShopGmfnId &&
      verifiedBlessedSatchGmfnId &&
      resolvedShopGmfnId === verifiedBlessedSatchGmfnId
  );

  if (selectedShopImage && !brokenImageUrls[selectedShopImage]) {
    return {
      kind: "shop",
      imageUrl: selectedShopImage,
      altText: `${resolvedShopName} shop photo`,
      isVerifiedBlessedSatchArtwork:
        isVerifiedBlessedSatchIdentity && isBlessedSatchArtworkUrl(selectedShopImage),
    };
  }

  if (
    isVerifiedBlessedSatchIdentity &&
    !brokenImageUrls[BLESSED_SATCH_BILLBOARD_IMAGE]
  ) {
    return {
      kind: "shop",
      imageUrl: BLESSED_SATCH_BILLBOARD_IMAGE,
      altText: `${resolvedShopName} shop photo`,
      isVerifiedBlessedSatchArtwork: true,
    };
  }

  return {
    kind: "fallback",
    imageUrl: "",
    altText: `${resolvedShopName} storefront`,
  };
}
