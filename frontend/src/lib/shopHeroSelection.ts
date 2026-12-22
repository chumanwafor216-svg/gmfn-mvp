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

export function selectShopHeroSource({
  shopName,
  shopImageUrl: _shopImageUrl,
  products: _products = [],
  brokenImageUrls: _brokenImageUrls = {},
}: SelectShopHeroSourceArgs): ShopHeroSource {
  const resolvedShopName = clean(shopName) || "this shop";

  return {
    kind: "fallback",
    imageUrl: "",
    altText: `${resolvedShopName} storefront`,
  };
}
