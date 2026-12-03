const DEFAULT_PUBLIC_FRONTEND_ORIGIN = "https://gmfn-frontend.onrender.com";
const DEFAULT_PUBLIC_API_ORIGIN = "https://gmfn-api.onrender.com";

export const PUBLIC_SHOP_DIARIES_ANCHOR = "shop-diaries";
export const PUBLIC_SHOP_PRODUCTS_ANCHOR = "products-services";
export const PUBLIC_SHOP_SPOTLIGHT_ANCHOR = "public-shop-spotlight";
export const PUBLIC_SHOP_VAULT_ANCHOR = "private-vault";
const SUSPENDED_PUBLIC_FRONTEND_HOSTS = new Set(["frontend.onrender.com"]);
const UNREADY_PUBLIC_CREDENTIAL_KEYS = new Set([
  "awaiting issue",
  "not issued yet",
  "not available",
  "no community id yet",
  "not shown",
  "not stated",
  "pending",
  "protected",
  "protected member reference",
]);

function cleanText(value: unknown): string {
  return String(value ?? "").trim();
}

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

function importMetaEnv(): Record<string, any> {
  return typeof import.meta !== "undefined"
    ? (import.meta as any)?.env || {}
    : {};
}

function isDevelopmentFrontend(): boolean {
  const env = importMetaEnv();
  return Boolean(env.DEV || String(env.MODE || "").toLowerCase() === "development");
}

export function isPrivateFrontendHost(hostname: string): boolean {
  const host = cleanText(hostname).toLowerCase();

  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "::1"
  ) {
    return true;
  }

  if (host.startsWith("192.168.") || host.startsWith("10.")) {
    return true;
  }

  const parts = host.split(".");
  if (parts.length >= 2 && parts[0] === "172") {
    const second = Number(parts[1]);
    return Number.isInteger(second) && second >= 16 && second <= 31;
  }

  return false;
}

export function isSuspendedPublicFrontendHost(hostname: string): boolean {
  return SUSPENDED_PUBLIC_FRONTEND_HOSTS.has(cleanText(hostname).toLowerCase());
}

function publicEnvCandidates(): string[] {
  const env = importMetaEnv();

  return [
    env.VITE_PUBLIC_FRONTEND_URL,
    env.VITE_FRONTEND_BASE_URL,
    env.VITE_FRONTEND_ORIGIN,
    env.VITE_APP_PUBLIC_ORIGIN,
  ]
    .map(cleanText)
    .filter(Boolean);
}

function publicApiEnvCandidates(): string[] {
  const env = importMetaEnv();

  return [
    env.VITE_PUBLIC_API_URL,
    env.VITE_API_BASE_URL,
    env.VITE_API_ORIGIN,
    env.VITE_BACKEND_BASE_URL,
  ]
    .map(cleanText)
    .filter(Boolean);
}

function normalizePublicOrigin(raw: string): string {
  const text = trimTrailingSlash(cleanText(raw));
  if (!text) return "";

  try {
    const url = new URL(text);
    if (!/^https?:$/i.test(url.protocol)) return "";
    if (isPrivateFrontendHost(url.hostname)) return "";
    if (isSuspendedPublicFrontendHost(url.hostname)) return "";
    return trimTrailingSlash(url.origin);
  } catch {
    return "";
  }
}

export function configuredPublicFrontendOrigin(): string {
  for (const candidate of publicEnvCandidates()) {
    const origin = normalizePublicOrigin(candidate);
    if (origin) return origin;
  }

  return DEFAULT_PUBLIC_FRONTEND_ORIGIN;
}

export function configuredPublicApiOrigin(): string {
  for (const candidate of publicApiEnvCandidates()) {
    const origin = normalizePublicOrigin(candidate);
    if (origin) return origin;
  }

  return DEFAULT_PUBLIC_API_ORIGIN;
}

export function publicFrontendOrigin(): string {
  if (typeof window !== "undefined" && window.location?.origin) {
    const current = normalizePublicOrigin(window.location.origin);
    if (current) return current;
  }

  return configuredPublicFrontendOrigin();
}

export function publicApiOrigin(): string {
  if (typeof window !== "undefined" && window.location?.origin) {
    const current = normalizePublicOrigin(window.location.origin);
    if (current && current !== publicFrontendOrigin()) return current;
  }

  return configuredPublicApiOrigin();
}

export function publicFrontendUrl(pathOrUrl: string): string {
  const raw = cleanText(pathOrUrl);
  if (!raw) return "";

  const publicOrigin = publicFrontendOrigin();

  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      if (isPrivateFrontendHost(url.hostname)) {
        return `${publicOrigin}${url.pathname}${url.search}${url.hash}`;
      }
      return url.toString();
    } catch {
      return raw;
    }
  }

  const path = raw.startsWith("/") ? raw : `/${raw.replace(/^\/+/, "")}`;
  return `${publicOrigin}${path}`;
}

function developmentFrontendOrigin(): string {
  if (!isDevelopmentFrontend()) return "";
  if (typeof window === "undefined" || !window.location?.origin) return "";

  try {
    const url = new URL(window.location.origin);
    if (!/^https?:$/i.test(url.protocol)) return "";
    if (isSuspendedPublicFrontendHost(url.hostname)) return "";
    return trimTrailingSlash(url.origin);
  } catch {
    return "";
  }
}

export function shareablePublicFrontendUrl(pathOrUrl: string): string {
  const raw = cleanText(pathOrUrl);
  if (!raw) return "";

  const developmentOrigin = developmentFrontendOrigin();
  if (developmentOrigin) {
    if (/^https?:\/\//i.test(raw)) {
      try {
        const url = new URL(raw);
        return `${developmentOrigin}${url.pathname}${url.search}${url.hash}`;
      } catch {
        return raw;
      }
    }

    const path = raw.startsWith("/") ? raw : `/${raw.replace(/^\/+/, "")}`;
    return `${developmentOrigin}${path}`;
  }

  return canonicalPublicFrontendUrl(raw);
}

export function canonicalPublicFrontendUrl(pathOrUrl: string): string {
  const raw = cleanText(pathOrUrl);
  if (!raw) return "";

  const publicOrigin = configuredPublicFrontendOrigin();

  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      return `${publicOrigin}${url.pathname}${url.search}${url.hash}`;
    } catch {
      return raw;
    }
  }

  const path = raw.startsWith("/") ? raw : `/${raw.replace(/^\/+/, "")}`;
  return `${publicOrigin}${path}`;
}

export function publicShopRootPath(pathOrUrl: string): string {
  const raw = cleanText(pathOrUrl);
  if (!raw) return "";

  try {
    const isAbsolute = /^https?:\/\//i.test(raw);
    const url = new URL(
      isAbsolute ? raw : raw.startsWith("/") ? raw : `/${raw.replace(/^\/+/, "")}`,
      "https://public-shop.local"
    );

    url.search = "";
    url.hash = "";

    if (isAbsolute) return url.toString();
    return url.pathname;
  } catch {
    const [withoutHash] = raw.split("#");
    const [path] = withoutHash.split("?");
    return path || "/";
  }
}

export function publicShopRootUrl(pathOrUrl: string): string {
  return shareablePublicFrontendUrl(publicShopRootPath(pathOrUrl));
}

export function publicShopPath(gmfnId: string): string {
  const ownerId = cleanText(gmfnId);
  if (!ownerId) return "";
  return `/shop/${encodeURIComponent(ownerId)}`;
}

export function publicShopUrl(gmfnId: string): string {
  const path = publicShopPath(gmfnId);
  return path ? shareablePublicFrontendUrl(path) : "";
}

export function publicDiscoveryPath(params?: {
  q?: string | null;
  category?: string | null;
  area?: string | null;
}): string {
  const query = new URLSearchParams();
  for (const [key, value] of [
    ['q', params?.q],
    ['category', params?.category],
    ['area', params?.area],
  ] as const) {
    const cleanValue = cleanText(value);
    if (cleanValue) query.set(key, cleanValue);
  }

  const suffix = query.toString();
  return suffix ? `/discover?${suffix}` : '/discover';
}

export function publicDiscoveryUrl(params?: {
  q?: string | null;
  category?: string | null;
  area?: string | null;
}): string {
  return shareablePublicFrontendUrl(publicDiscoveryPath(params));
}

export function publicCommunityMemberCredentialPath(params: {
  communityKey?: string | number | null;
  memberKey?: string | number | null;
}): string {
  const communityKey = cleanText(params.communityKey);
  const memberKey = cleanText(params.memberKey);
  if (!communityKey || !memberKey) return "";
  if (
    UNREADY_PUBLIC_CREDENTIAL_KEYS.has(communityKey.toLowerCase()) ||
    UNREADY_PUBLIC_CREDENTIAL_KEYS.has(memberKey.toLowerCase())
  ) {
    return "";
  }

  return `/verify/community/${encodeURIComponent(communityKey)}/member/${encodeURIComponent(
    memberKey
  )}`;
}

export function publicShopDiariesPath(gmfnId: string): string {
  const path = publicShopPath(gmfnId);
  return path ? `${path}#${PUBLIC_SHOP_DIARIES_ANCHOR}` : "";
}

export function publicShopDiariesUrl(gmfnId: string): string {
  const path = publicShopDiariesPath(gmfnId);
  return path ? shareablePublicFrontendUrl(path) : "";
}

export function publicShopUpdatePath(params: {
  gmfnId: string;
  entryId: string | number;
  clanId?: string | number | null;
}): string {
  const path = publicShopPath(params.gmfnId);
  const entryId = cleanText(params.entryId);
  if (!path || !entryId) return "";

  const query = new URLSearchParams({ diary_entry_id: entryId });
  const clanId = cleanText(params.clanId);
  if (clanId) query.set("clan_id", clanId);
  return `${path}?${query.toString()}#${PUBLIC_SHOP_DIARIES_ANCHOR}`;
}

export function publicShopUpdateUrl(params: {
  gmfnId: string;
  entryId: string | number;
  clanId?: string | number | null;
}): string {
  const path = publicShopUpdatePath(params);
  return path ? shareablePublicFrontendUrl(path) : "";
}

export function publicShopBlockPath(params: {
  gmfnId: string;
  productId?: string | number | null;
  block?: string | number | null;
  clanId?: string | number | null;
}): string {
  const path = publicShopPath(params.gmfnId);
  if (!path) return "";

  const productId = cleanText(params.productId);
  const clanId = cleanText(params.clanId);
  const blockNumber = Number(params.block || 0);
  const hasBlock = Number.isFinite(blockNumber) && blockNumber > 0;
  const query = new URLSearchParams();
  if (clanId) {
    query.set("clan_id", clanId);
  }
  if (productId) {
    query.set("product_id", productId);
  }
  if (hasBlock) {
    query.set("block", String(Math.trunc(blockNumber)));
  }
  const productQuery = query.toString() ? `?${query.toString()}` : "";
  const anchor = hasBlock
    ? `shop-block-${Math.trunc(blockNumber)}`
    : productId
      ? `product-${productId}`
      : PUBLIC_SHOP_DIARIES_ANCHOR;

  return `${path}${productQuery}#${encodeURIComponent(anchor)}`;
}

export function publicShopBlockUrl(params: {
  gmfnId: string;
  productId?: string | number | null;
  block?: string | number | null;
  clanId?: string | number | null;
}): string {
  const path = publicShopBlockPath(params);
  return path ? shareablePublicFrontendUrl(path) : "";
}

export function publicApiUrl(pathOrUrl: string): string {
  const raw = cleanText(pathOrUrl);
  if (!raw) return "";

  const publicOrigin = publicApiOrigin();

  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      if (isPrivateFrontendHost(url.hostname)) {
        return `${publicOrigin}${url.pathname}${url.search}${url.hash}`;
      }
      return url.toString();
    } catch {
      return raw;
    }
  }

  const path = raw.startsWith("/") ? raw : `/${raw.replace(/^\/+/, "")}`;
  return `${publicOrigin}${path}`;
}

export function publicIdentitySocialPreviewPath(gmfnId: string): string {
  const memberId = cleanText(gmfnId);
  return memberId ? `/share/id/${encodeURIComponent(memberId)}` : "";
}

export function publicIdentitySocialPreviewUrl(gmfnId: string): string {
  const path = publicIdentitySocialPreviewPath(gmfnId);
  return path ? publicApiUrl(path) : "";
}

export function publicShopSharePath(params: {
  gmfnId: string;
  productId?: string | number | null;
  block?: string | number | null;
  clanId?: string | number | null;
}): string {
  const productId = cleanText(params.productId);
  const clanId = cleanText(params.clanId);
  const blockNumber = Number(params.block || 0);
  const hasBlock = Number.isFinite(blockNumber) && blockNumber > 0;

  if (productId || hasBlock || clanId) {
    return publicShopBlockPath(params);
  }

  return publicShopPath(params.gmfnId);
}

export function publicShopShareUrl(params: {
  gmfnId: string;
  productId?: string | number | null;
  block?: string | number | null;
  clanId?: string | number | null;
}): string {
  const path = publicShopSharePath(params);
  return path ? shareablePublicFrontendUrl(path) : "";
}

export function publicShopSocialPreviewPath(params: {
  gmfnId: string;
  productId?: string | number | null;
  block?: string | number | null;
}): string {
  const ownerId = cleanText(params.gmfnId);
  if (!ownerId) return "";

  const productId = cleanText(params.productId);
  const blockNumber = Number(params.block || 0);
  const query = new URLSearchParams();
  if (productId) {
    query.set("product_id", productId);
  }
  if (Number.isFinite(blockNumber) && blockNumber > 0) {
    query.set("block", String(Math.trunc(blockNumber)));
  }

  const suffix = query.toString() ? `?${query.toString()}` : "";
  return `/share/shop/${encodeURIComponent(ownerId)}/open${suffix}`;
}

export function publicShopSocialPreviewUrl(params: {
  gmfnId: string;
  productId?: string | number | null;
  block?: string | number | null;
}): string {
  const path = publicShopSocialPreviewPath(params);
  return path ? publicApiUrl(path) : "";
}

export function publicShopShareCardPath(gmfnId: string): string {
  const ownerId = cleanText(gmfnId);
  return ownerId
    ? `/share/shop/${encodeURIComponent(ownerId)}/card.png?preview=open-shop-v3`
    : "";
}

export function publicShopShareCardUrl(gmfnId: string): string {
  const path = publicShopShareCardPath(gmfnId);
  return path ? publicApiUrl(path) : "";
}

export function publicShopLiveShareVideoPath(gmfnId: string): string {
  const ownerId = cleanText(gmfnId);
  return ownerId
    ? `/share/shop/${encodeURIComponent(ownerId)}/live.mp4`
    : "";
}

export function publicShopLiveShareVideoUrl(gmfnId: string): string {
  const path = publicShopLiveShareVideoPath(gmfnId);
  return path ? publicApiUrl(path) : "";
}

export function publicShopUpdateSocialPreviewPath(entryId: string | number): string {
  const cleanEntryId = cleanText(entryId);
  return cleanEntryId
    ? `/share/shop-update/${encodeURIComponent(cleanEntryId)}`
    : "";
}

export function publicShopUpdateSocialPreviewUrl(entryId: string | number): string {
  const path = publicShopUpdateSocialPreviewPath(entryId);
  return path ? publicApiUrl(path) : "";
}

export function publicVaultRequestPreviewPath(params: { gmfnId: string }): string {
  const ownerId = cleanText(params.gmfnId);
  return ownerId ? `/share/vault-request/${encodeURIComponent(ownerId)}` : "";
}

export function publicVaultRequestPreviewUrl(params: { gmfnId: string }): string {
  const path = publicVaultRequestPreviewPath(params);
  return path ? publicApiUrl(path) : "";
}

export function buildPublicWhatsAppUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(cleanText(message))}`;
}
