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
  shopImageUrl?: string;
  products?: ShopHeroProductCandidate[];
  brokenImageUrls?: Record<string, boolean>;
};

function clean(value: unknown): string {
  return String(value ?? "").trim();
}

const BLESSED_SATCH_BILLBOARD_IMAGE =
  "/branding/gsn-blessed-satch-marketplace-billboard.webp";

function isBlessedSatchMarketplace(shopName: string): boolean {
  return ["blessed satch family marketplace", "blessed satch marketplace"].includes(
    shopName.toLowerCase().replace(/\s+/g, " ").trim()
  );
}

export function selectShopHeroSource({
  shopName,
  shopImageUrl,
  products: _products = [],
  brokenImageUrls = {},
}: SelectShopHeroSourceArgs): ShopHeroSource {
  const resolvedShopName = clean(shopName) || "this shop";
  const selectedShopImage = clean(shopImageUrl);

  if (
    isBlessedSatchMarketplace(resolvedShopName) &&
    !brokenImageUrls[BLESSED_SATCH_BILLBOARD_IMAGE]
  ) {
    return {
      kind: "shop",
      imageUrl: BLESSED_SATCH_BILLBOARD_IMAGE,
      altText: `${resolvedShopName} shop photo`,
    };
  }

  if (selectedShopImage && !brokenImageUrls[selectedShopImage]) {
    return {
      kind: "shop",
      imageUrl: selectedShopImage,
      altText: `${resolvedShopName} shop photo`,
    };
  }

  return {
    kind: "fallback",
    imageUrl: "",
    altText: `${resolvedShopName} storefront`,
  };
}
