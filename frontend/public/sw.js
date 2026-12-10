/* global caches, fetch, Response, self, URL */

const CACHE_VERSION = "gsn-pwa-shell-v23";
const SHELL_ASSETS = [
  "/phone-shortcut.html",
  "/",
  "/cover",
  "/cover?source=pwa",
  "/manifest.json",
  "/manifest.webmanifest",
  "/gsn-app-icon.svg",
  "/gsn-app-icon-ios-180-v14.png",
  "/gsn-app-icon-192-v14.png",
  "/gsn-app-icon-512-v14.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => undefined),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "GSN_SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== "GET") return;
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api")) return;
  if (url.pathname.startsWith("/uploads")) return;

  if (request.mode === "navigate" && url.pathname === "/phone-shortcut.html") {
    event.respondWith(
      fetch(request, { cache: "no-store" }).catch(() =>
        caches.match("/phone-shortcut.html").then((response) =>
          response || Response.error(),
        ),
      ),
    );
    return;
  }

  if (request.mode === "navigate") {
    const entryFrom = String(url.searchParams.get("entry_from") || "")
      .trim()
      .toLowerCase();

    if (url.pathname === "/welcome" && entryFrom !== "cover") {
      const target = new URL("/cover", self.location.origin);
      url.searchParams.delete("entry_from");
      target.search = url.searchParams.toString();
      event.respondWith(Response.redirect(target.toString(), 302));
      return;
    }

    event.respondWith(
      fetch(request, { cache: "no-store" })
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => {
              cache.put("/cover", copy).catch(() => undefined);
            });
          }
          return response;
        })
        .catch(() =>
          caches.match("/cover").then((res) => res || caches.match("/"))
        ),
    );
    return;
  }

  if (
    url.pathname.startsWith("/assets/") ||
    url.pathname.endsWith(".css") ||
    url.pathname.endsWith(".js") ||
    url.pathname.endsWith(".svg") ||
    url.pathname.endsWith(".png") ||
    url.pathname.endsWith(".webmanifest")
  ) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => {
              cache.put(request, copy).catch(() => undefined);
            });
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then((cached) => {
            if (cached) return cached;
            return fetch(request).then((response) => {
              if (response.ok) {
                const copy = response.clone();
                caches.open(CACHE_VERSION).then((cache) => {
                  cache.put(request, copy).catch(() => undefined);
                });
              }
              return response;
            });
          }),
        ),
    );
  }
});

function positiveBadgeCount(value) {
  const count = Number(value || 0);
  return Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
}

function setLauncherBadge(count) {
  const normalized = positiveBadgeCount(count);
  const candidates = [self.navigator, self.registration].filter(Boolean);
  try {
    for (const candidate of candidates) {
      if (normalized > 0 && typeof candidate.setAppBadge === "function") {
        return candidate.setAppBadge(normalized);
      }
      if (normalized <= 0 && typeof candidate.clearAppBadge === "function") {
        return candidate.clearAppBadge();
      }
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function broadcastBadgeCount(count) {
  return self.clients
    .matchAll({ type: "window", includeUncontrolled: true })
    .then((clients) => {
      clients.forEach((client) => {
        client.postMessage({
          type: "GSN_BADGE_COUNT",
          unreadCount: positiveBadgeCount(count),
        });
      });
    })
    .catch(() => undefined);
}

function broadcastBadgeRefresh() {
  return self.clients
    .matchAll({ type: "window", includeUncontrolled: true })
    .then((clients) => {
      clients.forEach((client) => {
        client.postMessage({ type: "GSN_REFRESH_BADGE" });
      });
    })
    .catch(() => undefined);
}

function normalizePushActionUrl(rawTarget, kind, payload) {
  const target = String(rawTarget || "/app/notifications");
  const eventKind = String(kind || "").trim().toLowerCase();
  let url;

  try {
    url = new URL(target, self.location.origin);
  } catch {
    return "/app/notifications";
  }

  if (
    (eventKind === "community_confirmation.outcome_updated" ||
      eventKind === "community_confirmation.request_expired") &&
    /^\/community-confirmations\/public\/[^/?#]+$/.test(url.pathname)
  ) {
    if (!url.searchParams.has("focus")) {
      url.searchParams.set("focus", "decision");
    }
  }

  if (url.pathname === "/app/trust" && !url.searchParams.has("focus")) {
    const text = [
      eventKind,
      String(payload?.title || ""),
      String(payload?.body || ""),
      String(payload?.action_label || ""),
    ]
      .join(" ")
      .toLowerCase();
    url.searchParams.set(
      "focus",
      /repair|weaken|weakened|pressure|follow-up/.test(text) ? "repair" : "evidence",
    );
  }

  return `${url.pathname}${url.search}${url.hash}`;
}
self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {};
  }

  const title = String(payload.title || "GSN notification");
  const body = String(payload.body || "A GSN update is waiting.");
  const kind = String(payload.kind || "gsn.notification");
  const actionUrl = normalizePushActionUrl(payload.action_url, kind, payload);
  const actionLabel = String(payload.action_label || "Open");
  const notificationId = String(payload.notification_id || Date.now());
  const unreadCount = positiveBadgeCount(
    payload.unread_count ??
      payload.unreadCount ??
      payload.badge_count ??
      payload.badgeCount ??
      1,
  );

  event.waitUntil(
    Promise.all([
      setLauncherBadge(unreadCount),
      broadcastBadgeCount(unreadCount),
      self.registration.showNotification(title, {
        body,
        icon: "/gsn-app-icon-192-v14.png",
        badge: "/gsn-app-icon-192-v14.png",
        tag: `gsn-${kind}-${notificationId}`,
        data: {
          actionUrl,
          kind,
          notificationId,
        },
        actions: [
          {
            action: "open",
            title: actionLabel,
          },
        ],
        renotify: true,
        vibrate: [250, 100, 250],
      }),
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const rawTarget =
    event.notification?.data?.actionUrl || "/app/notifications";
  const targetUrl = new URL(String(rawTarget), self.location.origin).toString();

  event.waitUntil(
    Promise.all([
      broadcastBadgeRefresh(),
      self.clients
        .matchAll({ type: "window", includeUncontrolled: true })
        .then((clients) => {
          for (const client of clients) {
            if ("focus" in client) {
              client.focus();
              if ("navigate" in client) {
                return client.navigate(targetUrl);
              }
              return undefined;
            }
          }

          if (self.clients.openWindow) {
            return self.clients.openWindow(targetUrl);
          }
          return undefined;
        }),
    ]),
  );
});
