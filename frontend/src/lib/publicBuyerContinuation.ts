const PUBLIC_BUYER_CONTINUATION_TTL_MS = 30 * 60 * 1000;
const PUBLIC_SHOP_ENQUIRY_DRAFT_KEY = "gsn.public-shop.enquiry-draft.v1";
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
