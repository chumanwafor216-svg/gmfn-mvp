export const GSN_LITE_ORIGIN = "https://lite.globalsupportnetwork.org";
export const GSN_FULL_ORIGIN = "https://app.globalsupportnetwork.org";
export const GSN_LITE_MANIFEST_PATH = "/lite-manifest.json";
export const GSN_LITE_SERVICE_WORKER_PATH = "/lite-sw.js";
export const GSN_LITE_INSTALL_COOKIE = "gsn_lite_install_target";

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
  return path ? `${GSN_LITE_ORIGIN}${path}` : GSN_LITE_ORIGIN;
}

export function liteCurrentLocationUrl(): string {
  if (typeof window === "undefined") return "";
  return `${GSN_LITE_ORIGIN}${window.location.pathname}${window.location.search}${window.location.hash}`;
}

export function rememberLiteInstallTarget(): string {
  if (typeof window === "undefined" || !isGsnLiteHost()) return "";
  const target = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (!/^\/shop\/[^/]+(?:[?#].*)?$/i.test(target)) return "";

  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${GSN_LITE_INSTALL_COOKIE}=${encodeURIComponent(target)}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
  return target;
}

function readLiteInstallTarget(): string {
  if (typeof document === "undefined") return "";
  const prefix = `${GSN_LITE_INSTALL_COOKIE}=`;
  const value = document.cookie
    .split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(prefix));
  if (!value) return "";
  try {
    const target = decodeURIComponent(value.slice(prefix.length));
    return /^\/shop\/[^/]+(?:[?#].*)?$/i.test(target) ? target : "";
  } catch {
    return "";
  }
}

export function restoreLiteInstallSection(): void {
  if (typeof window === "undefined" || !isGsnLiteHost()) return;
  const standalone = Boolean(
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
      window.matchMedia?.("(display-mode: fullscreen)")?.matches ||
      (window.navigator as any)?.standalone
  );
  if (!standalone) return;

  const target = readLiteInstallTarget();
  if (!target) return;
  const savedUrl = new URL(target, window.location.origin);
  if (
    savedUrl.pathname !== window.location.pathname ||
    savedUrl.search !== window.location.search ||
    window.location.hash
  ) {
    return;
  }
  window.history.replaceState(null, "", target);
}
