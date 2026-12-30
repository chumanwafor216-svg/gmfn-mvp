export const GSN_LITE_ORIGIN = "https://lite.globalsupportnetwork.org";
export const GSN_FULL_ORIGIN = "https://app.globalsupportnetwork.org";
export const GSN_LITE_MANIFEST_PATH = "/lite-manifest.json";
export const GSN_LITE_SERVICE_WORKER_PATH = "/lite-sw.js";
export const GSN_LITE_START_SHOP_KEY = "gsn.lite.initialShop";

function cleanText(value: unknown): string {
  return String(value ?? "").trim();
}

export function isGsnLiteHost(hostname?: string): boolean {
  if (hostname) return cleanText(hostname).toLowerCase() === "lite.globalsupportnetwork.org";
  if (typeof window === "undefined") return false;
  return isGsnLiteHost(window.location.hostname);
}

export function liteShopPath(gmfnId: string): string {
  const value = cleanText(gmfnId);
  return value ? `/shop/${encodeURIComponent(value)}` : "";
}

export function liteShopUrl(gmfnId: string): string {
  const path = liteShopPath(gmfnId);
  return path ? `${GSN_LITE_ORIGIN}${path}?source=lite` : GSN_LITE_ORIGIN;
}

export function readLiteStartShop(): string {
  if (typeof window === "undefined") return "";
  try {
    const value = cleanText(window.localStorage.getItem(GSN_LITE_START_SHOP_KEY));
    return /^[A-Za-z0-9_-]{4,80}$/.test(value) ? value : "";
  } catch {
    return "";
  }
}

export function rememberLiteStartShop(gmfnId: string): string {
  const existing = readLiteStartShop();
  if (existing) return existing;

  const value = cleanText(gmfnId);
  if (!/^[A-Za-z0-9_-]{4,80}$/.test(value) || typeof window === "undefined") return "";

  try {
    window.localStorage.setItem(GSN_LITE_START_SHOP_KEY, value);
    return value;
  } catch {
    return "";
  }
}
