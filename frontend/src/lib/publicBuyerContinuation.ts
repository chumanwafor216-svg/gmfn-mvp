const PUBLIC_BUYER_CONTINUATION_TTL_MS = 30 * 60 * 1000;
const PUBLIC_SHOP_ENQUIRY_DRAFT_KEY = "gsn.public-shop.enquiry-draft.v1";
const PUBLIC_SHOP_PURCHASE_DRAFT_KEY = "gsn.public-shop.purchase-draft.v2";
const PUBLIC_SPOTLIGHT_PURCHASE_DRAFT_KEY =
  "gsn.public-spotlight.purchase-draft.v1";
const PUBLIC_DISCOVERY_DEMAND_DRAFT_KEY =
  "gsn.public-discovery.demand-draft.v1";

export type PublicShopEnquiryDraft = {
  productId: number;
  shopId: number;
  clanId: number;
  note: string;
  clientRequestId: string;
  createdAtMs: number;
};

export type PublicPurchaseIntentType =
  | "buy_now"
  | "book_now"
  | "request_quote"
  | "notify_me";
export type PublicPurchaseFulfilmentMethod =
  | "collection"
  | "delivery"
  | "on_request";

export type PublicShopPurchaseDraft = {
  productId: number;
  shopId: number;
  clanId: number;
  intentType: PublicPurchaseIntentType;
  quantity: number;
  fulfilmentMethod: PublicPurchaseFulfilmentMethod;
  clientRequestId: string;
  createdAtMs: number;
};

export type PublicSpotlightPurchaseDraft = PublicShopPurchaseDraft & {
  campaignId: number;
  broadcastId: number;
};

export type PublicDiscoveryDemandDraft = {
  query: string;
  category: string;
  area: string;
  createdAtMs: number;
};

function safeText(value: unknown): string {
  return String(value ?? "").trim();
}

function safePositiveNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function sessionStorageAvailable(): boolean {
  return typeof window !== "undefined" && Boolean(window.sessionStorage);
}

function draftIsCurrent(createdAtMs: number): boolean {
  return (
    createdAtMs > 0 &&
    Date.now() - createdAtMs >= 0 &&
    Date.now() - createdAtMs <= PUBLIC_BUYER_CONTINUATION_TTL_MS
  );
}

function readSessionValue(key: string): unknown {
  if (!sessionStorageAvailable()) return null;
  try {
    return JSON.parse(window.sessionStorage.getItem(key) || "null");
  } catch {
    return null;
  }
}

function writeSessionValue(key: string, value: unknown | null): void {
  if (!sessionStorageAvailable()) return;
  try {
    if (value === null) {
      window.sessionStorage.removeItem(key);
      return;
    }
    window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
  }
}

export function readPublicShopEnquiryDraft(): PublicShopEnquiryDraft | null {
  const parsed = readSessionValue(PUBLIC_SHOP_ENQUIRY_DRAFT_KEY) as any;
  const draft: PublicShopEnquiryDraft = {
    productId: safePositiveNumber(parsed?.productId),
    shopId: safePositiveNumber(parsed?.shopId),
    clanId: safePositiveNumber(parsed?.clanId),
    note: safeText(parsed?.note),
    clientRequestId: safeText(parsed?.clientRequestId),
    createdAtMs: safePositiveNumber(parsed?.createdAtMs),
  };
  if (
    !draft.productId ||
    !draft.shopId ||
    !draft.note ||
    draft.clientRequestId.length < 8 ||
    !draftIsCurrent(draft.createdAtMs)
  ) {
    clearPublicShopEnquiryDraft();
    return null;
  }
  return draft;
}

export function writePublicShopEnquiryDraft(
  draft: PublicShopEnquiryDraft
): void {
  writeSessionValue(PUBLIC_SHOP_ENQUIRY_DRAFT_KEY, draft);
}

export function clearPublicShopEnquiryDraft(): void {
  writeSessionValue(PUBLIC_SHOP_ENQUIRY_DRAFT_KEY, null);
}

function normalizePurchaseDraft(value: any): PublicShopPurchaseDraft | null {
  const allowedIntentTypes: PublicPurchaseIntentType[] = [
    "buy_now",
    "book_now",
    "request_quote",
    "notify_me",
  ];
  const allowedFulfilmentMethods: PublicPurchaseFulfilmentMethod[] = [
    "collection",
    "delivery",
    "on_request",
  ];
  const intentType = safeText(value?.intentType) as PublicPurchaseIntentType;
  const fulfilmentMethod = safeText(
    value?.fulfilmentMethod
  ) as PublicPurchaseFulfilmentMethod;
  if (
    !allowedIntentTypes.includes(intentType) ||
    !allowedFulfilmentMethods.includes(fulfilmentMethod)
  ) {
    return null;
  }
  const draft: PublicShopPurchaseDraft = {
    productId: safePositiveNumber(value?.productId),
    shopId: safePositiveNumber(value?.shopId),
    clanId: safePositiveNumber(value?.clanId),
    intentType,
    quantity: Math.min(safePositiveNumber(value?.quantity), 99),
    fulfilmentMethod,
    clientRequestId: safeText(value?.clientRequestId),
    createdAtMs: safePositiveNumber(value?.createdAtMs),
  };
  if (
    !draft.productId ||
    !draft.shopId ||
    !draft.quantity ||
    draft.clientRequestId.length < 8 ||
    !draftIsCurrent(draft.createdAtMs)
  ) {
    return null;
  }
  return draft;
}

export function readPublicShopPurchaseDraft(): PublicShopPurchaseDraft | null {
  const draft = normalizePurchaseDraft(
    readSessionValue(PUBLIC_SHOP_PURCHASE_DRAFT_KEY)
  );
  if (!draft) clearPublicShopPurchaseDraft();
  return draft;
}

export function writePublicShopPurchaseDraft(
  draft: PublicShopPurchaseDraft
): void {
  writeSessionValue(PUBLIC_SHOP_PURCHASE_DRAFT_KEY, draft);
}

export function clearPublicShopPurchaseDraft(): void {
  writeSessionValue(PUBLIC_SHOP_PURCHASE_DRAFT_KEY, null);
}

export function readPublicSpotlightPurchaseDraft(): PublicSpotlightPurchaseDraft | null {
  const parsed = readSessionValue(PUBLIC_SPOTLIGHT_PURCHASE_DRAFT_KEY) as any;
  const purchaseDraft = normalizePurchaseDraft(parsed);
  const draft = purchaseDraft
    ? {
        ...purchaseDraft,
        campaignId: safePositiveNumber(parsed?.campaignId),
        broadcastId: safePositiveNumber(parsed?.broadcastId),
      }
    : null;
  if (!draft || (!draft.campaignId && !draft.broadcastId)) {
    clearPublicSpotlightPurchaseDraft();
    return null;
  }
  return draft;
}

export function writePublicSpotlightPurchaseDraft(
  draft: PublicSpotlightPurchaseDraft
): void {
  writeSessionValue(PUBLIC_SPOTLIGHT_PURCHASE_DRAFT_KEY, draft);
}

export function clearPublicSpotlightPurchaseDraft(): void {
  writeSessionValue(PUBLIC_SPOTLIGHT_PURCHASE_DRAFT_KEY, null);
}

export function readPublicDiscoveryDemandDraft(): PublicDiscoveryDemandDraft | null {
  const parsed = readSessionValue(PUBLIC_DISCOVERY_DEMAND_DRAFT_KEY) as any;
  const draft: PublicDiscoveryDemandDraft = {
    query: safeText(parsed?.query),
    category: safeText(parsed?.category),
    area: safeText(parsed?.area),
    createdAtMs: safePositiveNumber(parsed?.createdAtMs),
  };
  if (
    (!draft.query && !draft.category) ||
    !draftIsCurrent(draft.createdAtMs)
  ) {
    clearPublicDiscoveryDemandDraft();
    return null;
  }
  return draft;
}

export function writePublicDiscoveryDemandDraft(
  draft: PublicDiscoveryDemandDraft
): void {
  writeSessionValue(PUBLIC_DISCOVERY_DEMAND_DRAFT_KEY, draft);
}

export function clearPublicDiscoveryDemandDraft(): void {
  writeSessionValue(PUBLIC_DISCOVERY_DEMAND_DRAFT_KEY, null);
}
