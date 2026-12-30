type BeforeInstallPromptChoice = {
  outcome?: "accepted" | "dismissed" | string;
  platform?: string;
};

import { GSN_LITE_SERVICE_WORKER_PATH, isGsnLiteHost } from "./gsnLite";

export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<BeforeInstallPromptChoice>;
};

export type PwaInstallPlatform = "android" | "ios" | "desktop" | "other-mobile";
export type PwaInstallBrowser =
  | "chrome"
  | "samsung"
  | "safari"
  | "in-app"
  | "other";

export type PwaInstallEnvironment = {
  platform: PwaInstallPlatform;
  browser: PwaInstallBrowser;
  inAppBrowser: boolean;
};

const installListeners = new Set<() => void>();
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let supportRegistered = false;
let installedThisSession = false;
let shellFreshnessRegistered = false;
let shellFreshnessChecking = false;
let iosShellUpdatePromptOpen = false;

const SHELL_FRESHNESS_INTERVAL_MS = 5 * 60 * 1000;
const SHELL_FRESHNESS_TIMEOUT_MS = 10000;
const SHELL_RELOAD_SIGNATURE_KEY = "gsn.pwa.shellReloadSignature";
const SHELL_DISMISSED_SIGNATURE_KEY = "gsn.pwa.shellDismissedSignature";


function notifyInstallListeners(): void {
  installListeners.forEach((listener) => listener());
}

export function isGsnStandaloneDisplay(): boolean {
  if (typeof window === "undefined") return false;

  const standaloneMatch = window.matchMedia?.("(display-mode: standalone)")?.matches;
  const fullscreenMatch = window.matchMedia?.("(display-mode: fullscreen)")?.matches;
  const navigatorStandalone = Boolean((window.navigator as any)?.standalone);

  return Boolean(standaloneMatch || fullscreenMatch || navigatorStandalone);
}

export function hasNativeInstallPrompt(): boolean {
  return Boolean(deferredPrompt);
}

export function wasInstalledThisSession(): boolean {
  return installedThisSession;
}

export function isIosManualInstallTarget(): boolean {
  if (typeof window === "undefined") return false;

  const platform = String(window.navigator?.platform || "").toLowerCase();
  const userAgent = String(window.navigator?.userAgent || "").toLowerCase();
  const maxTouchPoints = Number(window.navigator?.maxTouchPoints || 0);

  return (
    /iphone|ipad|ipod/.test(userAgent) ||
    (platform === "macintel" && maxTouchPoints > 1)
  );
}

export function getPwaInstallEnvironment(): PwaInstallEnvironment {
  if (typeof window === "undefined") {
    return { platform: "desktop", browser: "other", inAppBrowser: false };
  }

  const userAgent = String(window.navigator?.userAgent || "").toLowerCase();
  const ios = isIosManualInstallTarget();
  const android = /android/.test(userAgent);
  const mobile = ios || android || /mobile|opera mini|iemobile/.test(userAgent);
  const inAppBrowser =
    /whatsapp|fban|fbav|instagram|messenger|line\/|;\s*wv\)/.test(userAgent) ||
    (ios &&
      /crios|fxios/.test(userAgent) === false &&
      /safari/.test(userAgent) === false);

  const platform: PwaInstallPlatform = ios
    ? "ios"
    : android
      ? "android"
      : mobile
        ? "other-mobile"
        : "desktop";

  let browser: PwaInstallBrowser = "other";
  if (inAppBrowser) browser = "in-app";
  else if (/samsungbrowser/.test(userAgent)) browser = "samsung";
  else if (
    /chrome|crios/.test(userAgent) &&
    !/edg|opr\//.test(userAgent)
  ) {
    browser = "chrome";
  } else if (ios && /safari/.test(userAgent)) browser = "safari";

  return { platform, browser, inAppBrowser };
}

function isIosInstalledShortcut(): boolean {
  return isIosManualInstallTarget() && isGsnStandaloneDisplay();
}

export function subscribePwaInstall(listener: () => void): () => void {
  installListeners.add(listener);

  return () => {
    installListeners.delete(listener);
  };
}

export function registerPwaInstallSupport(): void {
  if (supportRegistered || typeof window === "undefined") return;
  supportRegistered = true;

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notifyInstallListeners();
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    installedThisSession = true;
    notifyInstallListeners();
  });
}

export async function promptGsnInstall(): Promise<BeforeInstallPromptChoice | null> {
  const promptEvent = deferredPrompt;
  if (!promptEvent) return null;

  await promptEvent.prompt();

  const choice = await promptEvent.userChoice.catch(() => null);
  deferredPrompt = null;
  notifyInstallListeners();

  return choice;
}

function signatureFromAssets(assets: string[]): string {
  return Array.from(new Set(assets)).sort().join("|");
}

function shellSignatureFromHtml(html: string): string {
  if (typeof DOMParser === "undefined") return "";

  const parsed = new DOMParser().parseFromString(html, "text/html");
  const assets: string[] = [];

  parsed.querySelectorAll<HTMLScriptElement>("script[src]").forEach((node) => {
    const src = String(node.getAttribute("src") || "");
    if (src.startsWith("/assets/")) assets.push(src);
  });
  parsed
    .querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href]')
    .forEach((node) => {
      const href = String(node.getAttribute("href") || "");
      if (href.startsWith("/assets/")) assets.push(href);
    });

  return signatureFromAssets(assets);
}

function currentDocumentShellSignature(): string {
  if (typeof document === "undefined") return "";

  const assets: string[] = [];

  document.querySelectorAll<HTMLScriptElement>("script[src]").forEach((node) => {
    try {
      const url = new URL(node.src, window.location.origin);
      if (url.origin === window.location.origin && url.pathname.startsWith("/assets/")) {
        assets.push(url.pathname);
      }
    } catch {
      // Ignore non-standard script URLs.
    }
  });

  document
    .querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href]')
    .forEach((node) => {
      try {
        const url = new URL(node.href, window.location.origin);
        if (url.origin === window.location.origin && url.pathname.startsWith("/assets/")) {
          assets.push(url.pathname);
        }
      } catch {
        // Ignore non-standard stylesheet URLs.
      }
    });

  return signatureFromAssets(assets);
}

function reloadForFreshShell(latestSignature: string): void {
  try {
    if (window.sessionStorage?.getItem(SHELL_RELOAD_SIGNATURE_KEY) === latestSignature) {
      return;
    }
    window.sessionStorage?.setItem(SHELL_RELOAD_SIGNATURE_KEY, latestSignature);
  } catch {
    // Reload is still safe if session storage is blocked.
  }

  try {
    if ("caches" in window) {
      void window.caches.keys().then((keys) => {
        keys
          .filter((key) => key.startsWith("gsn-pwa-shell-"))
          .forEach((key) => {
            void window.caches.delete(key);
          });
      });
    }
  } catch {
    // Cache cleanup must never block the freshness reload.
  }

  window.location.reload();
}

function shellUpdateShouldWait(): boolean {
  if (typeof document === "undefined") return true;
  if (document.visibilityState === "hidden") return true;

  if (document.querySelector('[aria-busy="true"]')) {
    return true;
  }

  return Array.from(
    document.querySelectorAll<HTMLInputElement>('input[type="file"]')
  ).some((input) => Boolean(input.files?.length));
}

function offerIosShellUpdate(latestSignature: string): void {
  if (!isIosInstalledShortcut()) return;
  if (iosShellUpdatePromptOpen || shellUpdateShouldWait()) return;

  try {
    if (
      window.sessionStorage?.getItem(SHELL_DISMISSED_SIGNATURE_KEY) ===
      latestSignature
    ) {
      return;
    }
  } catch {
    // The prompt remains safe when session storage is unavailable.
  }

  iosShellUpdatePromptOpen = true;
  try {
    const accepted = window.confirm(
      "A newer GSN update is ready. Update now? The current page will reload. Finish any upload first if you need to keep it."
    );
    if (accepted) {
      reloadForFreshShell(latestSignature);
      return;
    }

    try {
      window.sessionStorage?.setItem(
        SHELL_DISMISSED_SIGNATURE_KEY,
        latestSignature
      );
    } catch {
      // A declined prompt must never block the current app session.
    }
  } finally {
    iosShellUpdatePromptOpen = false;
  }
}

async function checkForFreshInstalledShell(): Promise<void> {
  if (typeof window === "undefined") return;
  if (document.visibilityState === "hidden") return;
  if (shellFreshnessChecking) return;

  const runningShellIsStandalone = isGsnStandaloneDisplay();
  const currentSignature = currentDocumentShellSignature();
  if (!currentSignature) return;

  shellFreshnessChecking = true;
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => controller.abort(),
      SHELL_FRESHNESS_TIMEOUT_MS
    );

    let response: Response;
    try {
      response = await fetch(`/?gsn_shell_check=${Date.now()}`, {
        cache: "no-store",
        credentials: "same-origin",
        headers: {
          "Cache-Control": "no-cache",
        },
        signal: controller.signal,
      });
    } finally {
      window.clearTimeout(timer);
    }

    if (!response.ok) return;

    const latestSignature = shellSignatureFromHtml(await response.text());
    if (latestSignature && latestSignature !== currentSignature) {
      if (runningShellIsStandalone && isIosInstalledShortcut()) {
        offerIosShellUpdate(latestSignature);
        return;
      }

      if (!shellUpdateShouldWait()) {
        reloadForFreshShell(latestSignature);
      }
      // Busy actions and selected uploads remain untouched. The focus,
      // visibility and interval checks will try again when the screen is safe.
    }
  } catch {
    // Installed shortcut freshness is helpful, but the app must still open offline.
  } finally {
    shellFreshnessChecking = false;
  }
}

function nudgeWaitingServiceWorker(registration: ServiceWorkerRegistration): void {
  try {
    registration.waiting?.postMessage({ type: "GSN_SKIP_WAITING" });
  } catch {
    // Some older mobile browsers ignore worker messages.
  }
}

function registerInstalledShellFreshnessChecks(
  registration: ServiceWorkerRegistration
): void {
  if (shellFreshnessRegistered || typeof window === "undefined") return;
  shellFreshnessRegistered = true;

  const requestFreshnessCheck = () => {
    void checkForFreshInstalledShell();
  };

  registration.addEventListener("updatefound", () => {
    const installingWorker = registration.installing;
    if (!installingWorker) return;

    installingWorker.addEventListener("statechange", () => {
      if (installingWorker.state === "installed") {
        nudgeWaitingServiceWorker(registration);
        requestFreshnessCheck();
      }
    });
  });

  window.addEventListener("pageshow", requestFreshnessCheck);
  window.addEventListener("focus", requestFreshnessCheck);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      requestFreshnessCheck();
    }
  });

  window.setInterval(requestFreshnessCheck, SHELL_FRESHNESS_INTERVAL_MS);
  requestFreshnessCheck();
}

export function registerGsnServiceWorker(): void {
  if (typeof window === "undefined") return;
  if (!("serviceWorker" in navigator)) return;

  window.addEventListener("load", () => {
    const serviceWorkerPath = isGsnLiteHost() ? GSN_LITE_SERVICE_WORKER_PATH : "/sw.js";
    navigator.serviceWorker
      .register(serviceWorkerPath, { updateViaCache: "none" })
      .then((registration) => {
        if (!isIosInstalledShortcut()) {
          nudgeWaitingServiceWorker(registration);
        }
        registerInstalledShellFreshnessChecks(registration);
        void registration.update().catch(() => undefined);
      })
      .catch(() => {
        // Install support is helpful, but it must never block the app.
      });
  });
}
