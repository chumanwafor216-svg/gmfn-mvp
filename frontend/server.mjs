/* global AbortSignal, Buffer, fetch, process, URL, URLSearchParams */

import { createServer } from "node:http";
import { createReadStream, existsSync, promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distRoot = path.join(__dirname, "dist");
const indexPath = path.join(distRoot, "index.html");
const currentShopfrontArtworkPath = path.join(
  __dirname,
  "public",
  "branding",
  "gsn-shopfront-default-v2.png"
);
const publicFrontendOrigin = firstOrigin(
  [
    process.env.PUBLIC_FRONTEND_URL,
    process.env.VITE_PUBLIC_FRONTEND_URL ||
      process.env.VITE_FRONTEND_BASE_URL,
    process.env.FRONTEND_BASE_URL,
  ],
  "https://app.globalsupportnetwork.org"
);
const publicApiOrigin = firstOrigin(
  [
    process.env.VITE_API_BASE_URL,
    process.env.PUBLIC_API_URL ||
      process.env.GMFN_API_BASE_URL,
    process.env.API_BASE_URL,
  ],
  "https://gmfn-api.onrender.com"
);
const GSN_LITE_HOSTNAME = "lite.globalsupportnetwork.org";
const GSN_LITE_MANIFEST_PATH = "/lite-manifest.json";
const GSN_LITE_INSTALL_COOKIE = "gsn_lite_install_target";
const GSN_LITE_HTML_CACHE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  "CDN-Cache-Control": "private, no-store, max-age=0",
};

const mimeTypes = new Map([
  [".css", "text/css; charset=utf-8"],
  [".gif", "image/gif"],
  [".html", "text/html; charset=utf-8"],
  [".ico", "image/x-icon"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".map", "application/json; charset=utf-8"],
  [".png", "image/png"],
  [".svg", "image/svg+xml; charset=utf-8"],
  [".webmanifest", "application/manifest+json; charset=utf-8"],
  [".webp", "image/webp"],
  [".woff", "font/woff"],
  [".woff2", "font/woff2"],
]);

function cleanOrigin(value) {
  const text = String(value || "").trim().replace(/\/+$/, "");
  if (!text) return "";
  try {
    const url = new URL(text);
    if (!/^https?:$/i.test(url.protocol)) return "";
    return url.origin;
  } catch {
    return "";
  }
}

function firstOrigin(values, fallback) {
  for (const value of values) {
    const origin = cleanOrigin(value);
    if (origin) return origin;
  }
  return fallback;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function apiUrl(pathname) {
  const apiPath = pathname.startsWith("/") ? pathname : `/${pathname}`;
  if (publicApiOrigin.endsWith("/api") && apiPath.startsWith("/api/")) {
    return `${publicApiOrigin.slice(0, -4)}${apiPath}`;
  }
  return `${publicApiOrigin}${apiPath}`;
}

function frontendUrl(pathname, search = "", hash = "", origin = publicFrontendOrigin) {
  const cleanPath = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return `${origin}${cleanPath}${search}${hash}`;
}

function requestOriginFromHeaders(req) {
  const host = String(req?.headers?.host || "").trim().toLowerCase().replace(/:\d+$/, "");
  if (host === GSN_LITE_HOSTNAME) return `https://${GSN_LITE_HOSTNAME}`;
  return publicFrontendOrigin;
}

function cookieValue(req, name) {
  const cookies = String(req?.headers?.cookie || "").split(";");
  const prefix = `${name}=`;
  const match = cookies.map((cookie) => cookie.trim()).find((cookie) => cookie.startsWith(prefix));
  if (!match) return "";
  try {
    return decodeURIComponent(match.slice(prefix.length));
  } catch {
    return "";
  }
}

function safeLiteTarget(value) {
  const target = String(value || "").trim();
  return /^\/shop\/[^/]+(?:[?#].*)?$/i.test(target) ? target : "";
}

function firstText(...values) {
  for (const value of values) {
    const text = String(value ?? "").trim();
    if (text && !["null", "undefined", "string", "n/a", "na"].includes(text.toLowerCase())) {
      return text;
    }
  }
  return "";
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function formatPrice(value, currency) {
  const amount = firstText(value);
  const unit = firstText(currency, "NGN").toUpperCase();
  if (!amount) return "Price on request";
  if (unit === "GBP" || unit === "GDP" || unit === "POUND" || unit === "POUNDS") return `£${amount}`;
  if (unit === "USD") return `$${amount}`;
  if (unit === "EUR") return `€${amount}`;
  if (unit === "NGN") return `₦${amount}`;
  return `${amount} ${unit}`;
}

function selectedProduct(products, productId) {
  const requested = Number(productId || 0);
  if (!requested) return { product: products[0] || null, block: products[0] ? 1 : 0 };
  const index = products.findIndex((item) => Number(item?.id || 0) === requested);
  if (index >= 0) return { product: products[index], block: index + 1 };
  return { product: products[0] || null, block: products[0] ? 1 : 0 };
}

function positiveInteger(value) {
  const number = Number(value || 0);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : 0;
}

function shopMetaHash(productId, block) {
  if (!productId) return "#shop-diaries";
  const blockNumber = positiveInteger(block) || 1;
  return `#shop-block-${blockNumber}`;
}

function fallbackShopMeta(gmfnId, productId, block, frontendOrigin = publicFrontendOrigin) {
  const ownerId = firstText(gmfnId, "GSN").toUpperCase();
  const hasProduct = Boolean(productId);
  const search = hasProduct ? `?product_id=${encodeURIComponent(String(productId))}` : "";

  return {
    title: hasProduct ? "GSN Shop Item" : "GSN Public Shop",
    description: hasProduct
      ? "Open this trusted GSN shop item and check the public shop details."
      : "Open this trusted GSN public shop link and check the shop details.",
    imageUrl: frontendUrl("/gsn-share-poster.png", "", "", frontendOrigin),
    targetUrl: frontendUrl(`/shop/${encodeURIComponent(ownerId)}`, search, shopMetaHash(productId, block), frontendOrigin),
  };
}

async function fetchShopMeta(gmfnId, productId, blockParam, frontendOrigin = publicFrontendOrigin) {
  const url = new URL(apiUrl(`/marketplace/public/shop/${encodeURIComponent(gmfnId)}`));
  if (productId) url.searchParams.set("product_id", productId);
  url.searchParams.set("product_limit", "100");

  const response = await fetch(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error(`Public shop lookup failed: ${response.status}`);

  const data = await response.json();
  const products = Array.isArray(data?.products) ? data.products : [];
  const { product, block } = selectedProduct(products, productId);
  const shop = data?.item || {};
  const ownerId = firstText(data?.gmfn_id, gmfnId).toUpperCase();
  const marketplace = firstText(data?.community_name, shop?.shop_name, shop?.name, "GSN Marketplace");
  const productName = firstText(product?.name, product?.description, "Public shop item");
  const title = product ? `${productName} | ${marketplace}` : `${marketplace} | GSN public shop`;
  const description = product
    ? "Trusted GSN shop item. Tap to open product."
    : "Trusted GSN shop. Tap to open shop.";
  const requestedBlock = positiveInteger(blockParam);
  const targetBlock = requestedBlock || block || 1;
  const targetHash = product ? shopMetaHash(product.id, targetBlock) : "#shop-diaries";
  const targetSearch = product ? `?product_id=${encodeURIComponent(String(product.id))}` : "";
  const targetUrl = frontendUrl(`/shop/${encodeURIComponent(ownerId)}`, targetSearch, targetHash, frontendOrigin);
  const imageUrl = frontendUrl(
    `/shop/${encodeURIComponent(ownerId)}/share-card.png`,
    product
      ? `?product_id=${encodeURIComponent(String(product.id))}&block=${encodeURIComponent(String(targetBlock))}`
      : "",
    "",
    frontendOrigin
  );

  return {
    title,
    description,
    imageUrl,
    targetUrl,
  };
}

function decodeShareText(value) {
  return firstText(String(value || "").replace(/\+/g, " "));
}

function looksLikeSystemId(value) {
  const text = String(value || "").trim().toUpperCase();
  return /^GMFN-[UC]-/.test(text) || /^GSN-[UC]-/.test(text);
}

function humanInviteName(value, fallback = "A known GSN member") {
  const text = decodeShareText(value);
  if (!text || looksLikeSystemId(text)) return fallback;
  if (text.includes("@")) return firstText(text.split("@")[0], fallback);
  return text;
}

function fallbackJoinInviteMeta(pathname) {
  return {
    title: "Come and join me on GSN",
    description: "Join the GSN marketplace community. Tap the card to open.",
    imageUrl: frontendUrl("/gsn-marketplace-welcome.jpg"),
    targetUrl: frontendUrl(pathname),
  };
}

async function fetchJoinInviteMeta(code, pathname) {
  const url = new URL(apiUrl("/clans/join-invite/preview"));
  url.searchParams.set("code", code);
  const response = await fetch(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) {
    throw new Error("Join invite lookup failed: " + response.status);
  }

  const data = await response.json();
  if (!data?.valid) throw new Error("Join invite is not active");

  const community = decodeShareText(
    firstText(data?.marketplace_name, data?.community_name, "this GSN community")
  );
  const inviter = humanInviteName(data?.invited_by_display);
  const inviterKnown = inviter !== "A known GSN member";
  const title = inviterKnown
    ? inviter + " invited you to join " + community + " on GSN"
    : "Invitation to join " + community + " on GSN";

  return {
    title,
    description: "Join the GSN marketplace community. Tap the card to open.",
    imageUrl: frontendUrl(pathname.replace(/\/$/, "") + "/share-card.png"),
    targetUrl: frontendUrl(pathname),
  };
}

function metaTags(meta) {
  const title = escapeHtml(meta.title);
  const description = escapeHtml(meta.description);
  const imageUrl = escapeHtml(meta.imageUrl);
  const targetUrl = escapeHtml(meta.targetUrl);

  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<link rel="canonical" href="${targetUrl}" />`,
    `<meta property="og:site_name" content="Global Support Network" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:image" content="${imageUrl}" />`,
    `<meta property="og:image:secure_url" content="${imageUrl}" />`,
    `<meta property="og:image:type" content="image/png" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:url" content="${targetUrl}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${description}" />`,
    `<meta name="twitter:image" content="${imageUrl}" />`,
  ].join("\n    ");
}

async function indexHtmlWithMeta(meta) {
  const indexHtml = await fs.readFile(indexPath, "utf8");
  const cleaned = indexHtml
    .replace(/<title>[\s\S]*?<\/title>/i, "")
    .replace(/\s*<meta\s+name="description"[\s\S]*?>/gi, "")
    .replace(/\s*<link\s+rel="canonical"[\s\S]*?>/gi, "")
    .replace(/\s*<meta\s+(?:property|name)="(?:og|twitter):[\s\S]*?>/gi, "");

  return cleaned.replace("</head>", `    ${metaTags(meta)}\n  </head>`);
}

function liteManifestHref(url, req) {
  const savedTarget = safeLiteTarget(cookieValue(req, GSN_LITE_INSTALL_COOKIE));
  const currentTarget = safeLiteTarget(`${url.pathname}${url.search}`);
  const target = savedTarget || currentTarget;
  return target ? `${GSN_LITE_MANIFEST_PATH}?target=${encodeURIComponent(target)}` : GSN_LITE_MANIFEST_PATH;
}

function liteShellHtml(indexHtml, url, req) {
  return indexHtml
    .replace(/<link id="gsn-app-manifest" rel="manifest" href="[^"]*"\s*\/>/i, `<link id="gsn-app-manifest" rel="manifest" href="${liteManifestHref(url, req)}" />`)
    .replace(/<link rel="icon" type="image\/svg\+xml" href="[^"]*"\s*\/>/i, '<link rel="icon" type="image/svg+xml" href="/gsn-lite-icon.svg" />')
    .replace(/<link rel="apple-touch-icon"[^>]*\/>/i, '<link rel="apple-touch-icon" sizes="180x180" href="/gsn-lite-icon.svg" />')
    .replace(/<meta name="theme-color" content="[^"]*"\s*\/>/i, '<meta name="theme-color" content="#1379CF" />')
    .replace(/<meta name="apple-mobile-web-app-title" content="[^"]*"\s*\/>/i, '<meta name="apple-mobile-web-app-title" content="GSN Lite" />')
    .replace(/<title>GSN<\/title>/i, '<title>GSN Lite</title>');
}

async function indexLiteHtmlWithMeta(meta, url, req) {
  const indexHtml = await fs.readFile(indexPath, "utf8");
  const shell = liteShellHtml(indexHtml, url, req);
  const cleaned = shell
    .replace(/<title>[\s\S]*?<\/title>/i, "")
    .replace(/\s*<meta\s+name="description"[\s\S]*?>/gi, "")
    .replace(/\s*<link\s+rel="canonical"[\s\S]*?>/gi, "")
    .replace(/\s*<meta\s+(?:property|name)="(?:og|twitter):[\s\S]*?>/gi, "");
  return cleaned.replace("</head>", `    ${metaTags(meta)}\n  </head>`);
}

async function serveShopHtml(res, gmfnId, searchParams, requestOrigin = publicFrontendOrigin, requestUrl = null, req = null) {
  const isLiteHtml = requestUrl?.hostname?.toLowerCase() === GSN_LITE_HOSTNAME;
  const frontendOrigin = new URL(requestOrigin).hostname.toLowerCase() === GSN_LITE_HOSTNAME
    ? requestOrigin
    : publicFrontendOrigin;
  let meta = fallbackShopMeta(
    gmfnId,
    searchParams.get("product_id") || "",
    searchParams.get("block") || "",
    frontendOrigin
  );

  try {
    meta = await fetchShopMeta(
      gmfnId,
      searchParams.get("product_id") || "",
      searchParams.get("block") || "",
      frontendOrigin
    );
  } catch {
    // Keep social previews shop-shaped even when the public API lookup times out.
  }

  try {
    const html = requestUrl?.hostname?.toLowerCase() === GSN_LITE_HOSTNAME
      ? await indexLiteHtmlWithMeta(meta, requestUrl, req)
      : await indexHtmlWithMeta(meta);
    send(res, 200, html, "text/html; charset=utf-8", {
      ...(isLiteHtml ? GSN_LITE_HTML_CACHE_HEADERS : { "Cache-Control": "public, max-age=300" }),
    });
  } catch {
    createReadStream(indexPath).pipe(writeHead(res, 200, "text/html; charset=utf-8", isLiteHtml ? GSN_LITE_HTML_CACHE_HEADERS : {}));
  }
}

async function serveJoinInviteHtml(res, url) {
  const code = decodeURIComponent(
    url.pathname.split("/").filter(Boolean).at(-1) || ""
  );
  let meta = fallbackJoinInviteMeta(url.pathname);
  try {
    meta = await fetchJoinInviteMeta(code, url.pathname);
  } catch {
    meta = fallbackJoinInviteMeta(url.pathname);
  }

  try {
    const html = await indexHtmlWithMeta(meta);
    send(res, 200, html, "text/html; charset=utf-8", {
      "Cache-Control": "public, max-age=300",
    });
  } catch {
    createReadStream(indexPath).pipe(writeHead(res, 200, "text/html; charset=utf-8"));
  }
}

async function serveJoinShareCardProxy(res, code, searchParams) {
  try {
    const target = new URL(
      apiUrl("/share/join/" + encodeURIComponent(code) + "/card.png")
    );
    for (const key of ["community_code", "qr_policy", "entry_policy"]) {
      const value = searchParams.get(key);
      if (value) target.searchParams.set(key, value);
    }

    const response = await fetch(target, {
      headers: { accept: "image/png" },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      throw new Error("Invite preview card failed: " + response.status);
    }

    const bytes = Buffer.from(await response.arrayBuffer());
    send(
      res,
      200,
      bytes,
      response.headers.get("content-type") || "image/png",
      { "Cache-Control": "public, max-age=300" }
    );
    return;
  } catch {
    if (existsSync(currentShopfrontArtworkPath)) {
      createReadStream(currentShopfrontArtworkPath).pipe(
        writeHead(res, 200, "image/png", {
          "Cache-Control": "public, max-age=300",
        })
      );
      return;
    }
  }

  send(res, 404, "Invite preview unavailable", "text/plain; charset=utf-8");
}

async function serveShareCardProxy(res, gmfnId, searchParams) {
  try {
    const url = new URL(apiUrl(`/share/shop/${encodeURIComponent(gmfnId)}/card.png`));
    for (const key of ["product_id", "block"]) {
      const value = searchParams.get(key);
      if (value) url.searchParams.set(key, value);
    }

    const response = await fetch(url, {
      headers: { accept: "image/png" },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`Preview card failed: ${response.status}`);

    const bytes = Buffer.from(await response.arrayBuffer());
    send(res, 200, bytes, "image/png", {
      "Cache-Control": "public, max-age=300",
    });
  } catch {
    const fallback = path.join(distRoot, "branding", "gsn-shopfront-default-v2.png");
    if (existsSync(fallback)) {
      createReadStream(fallback).pipe(writeHead(res, 200, "image/png"));
      return;
    }
    send(res, 404, "Preview card unavailable", "text/plain; charset=utf-8");
  }
}

function liteManifest(shopId = "") {
  const startUrl = safeLiteTarget(shopId) || "/lite-start.html";
  return {
    name: "GSN Lite",
    short_name: "GSN Lite",
    description: "Your shops, always within reach.",
    id: "https://lite.globalsupportnetwork.org/gsn-lite",
    start_url: startUrl,
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui", "browser"],
    background_color: "#F4FAFF",
    theme_color: "#1379CF",
    orientation: "portrait",
    categories: ["shopping", "business"],
    icons: [{ src: "/gsn-lite-icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" }],
    prefer_related_applications: false,
  };
}

function writeHead(res, status, contentType, extraHeaders = {}) {
  res.writeHead(status, {
    "Content-Type": contentType,
    "X-Content-Type-Options": "nosniff",
    ...extraHeaders,
  });
  return res;
}

function send(res, status, body, contentType, extraHeaders = {}) {
  writeHead(res, status, contentType, extraHeaders);
  res.end(body);
}

function welcomeShouldRedirectToCover(url) {
  const entryFrom = String(url.searchParams.get("entry_from") || "")
    .trim()
    .toLowerCase();
  return (
    url.pathname === "/welcome" &&
    entryFrom !== "cover" &&
    entryFrom !== "login"
  );
}

function coverRedirectLocation(url) {
  const params = new URLSearchParams(url.searchParams);
  params.delete("entry_from");
  const search = params.toString();
  return `/cover${search ? `?${search}` : ""}`;
}

function safeStaticPath(urlPathname) {
  try {
    const decoded = decodeURIComponent(urlPathname);
    const target = path.normalize(path.join(distRoot, decoded));
    return target.startsWith(distRoot) ? target : "";
  } catch {
    return "";
  }
}

async function serveStaticOrFallback(res, urlPathname) {
  const target = safeStaticPath(urlPathname);
  if (target && existsSync(target)) {
    const stat = await fs.stat(target);
    if (stat.isFile()) {
      const contentType = mimeTypes.get(path.extname(target).toLowerCase()) || "application/octet-stream";
      const cacheControl = urlPathname.startsWith("/assets/")
        ? "public, max-age=31536000, immutable"
        : urlPathname === "/index.html" ||
            urlPathname === "/sw.js" ||
            urlPathname === "/manifest.json" ||
            urlPathname === "/manifest.webmanifest" ||
            urlPathname === "/lite-manifest.json" ||
            urlPathname === "/lite-manifest.webmanifest" ||
            urlPathname === "/lite-sw.js" ||
            urlPathname === "/lite-start.html"
          ? "no-store, max-age=0"
          : "public, max-age=300";
      createReadStream(target).pipe(writeHead(res, 200, contentType, {
        "Cache-Control": cacheControl,
        "CDN-Cache-Control": cacheControl,
      }));
      return;
    }
  }
  createReadStream(indexPath).pipe(writeHead(res, 200, "text/html; charset=utf-8", {
    "Cache-Control": "no-store, max-age=0",
    "CDN-Cache-Control": "no-store",
  }));
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", requestOriginFromHeaders(req));
    if (
      (url.pathname === "/lite-manifest.json" || url.pathname === "/lite-manifest.webmanifest") &&
      url.hostname.toLowerCase() !== GSN_LITE_HOSTNAME
    ) {
      send(res, 404, "GSN Lite manifest is only available on the Lite origin", "text/plain; charset=utf-8");
      return;
    }
    if (url.pathname === "/lite-manifest.json" || url.pathname === "/lite-manifest.webmanifest") {
      const savedTarget = safeLiteTarget(cookieValue(req, GSN_LITE_INSTALL_COOKIE));
      const requestedTarget = safeLiteTarget(url.searchParams.get("target"));
      send(res, 200, JSON.stringify(liteManifest(savedTarget || requestedTarget), null, 2), "application/manifest+json; charset=utf-8", {
        "Cache-Control": "no-store, max-age=0",
        "CDN-Cache-Control": "no-store",
      });
      return;
    }
    if (welcomeShouldRedirectToCover(url)) {
      send(res, 302, "Redirecting to GSN Cover", "text/plain; charset=utf-8", {
        Location: coverRedirectLocation(url),
        "Cache-Control": "no-store",
      });
      return;
    }

    if (url.pathname === "/gsn-marketplace-welcome.jpg") {
      if (existsSync(currentShopfrontArtworkPath)) {
        createReadStream(currentShopfrontArtworkPath).pipe(
          writeHead(res, 200, "image/png", {
            "Cache-Control": "public, max-age=86400",
          })
        );
        return;
      }
      send(res, 404, "Marketplace image unavailable", "text/plain; charset=utf-8");
      return;
    }

    const match = url.pathname.match(/^\/shop\/([^/]+)(?:\/share-card\.png)?$/);
    if (match && url.pathname.endsWith("/share-card.png")) {
      await serveShareCardProxy(res, decodeURIComponent(match[1]), url.searchParams);
      return;
    }
    if (match) {
      await serveShopHtml(res, decodeURIComponent(match[1]), url.searchParams, url.origin, url, req);
      return;
    }
    const joinCardMatch = url.pathname.match(
      new RegExp("^/(?:start/join|start/invite|join|get-invite|join/community)/([^/]+)/share-card[.]png$")
    );
    if (joinCardMatch) {
      await serveJoinShareCardProxy(
        res,
        decodeURIComponent(joinCardMatch[1]),
        url.searchParams
      );
      return;
    }
    const joinMatch = url.pathname.match(/^\/(?:start\/join|start\/invite|join|get-invite|join\/community)\/([^/]+)$/);
    if (joinMatch) {
      await serveJoinInviteHtml(res, url);
      return;
    }
    const acceptsHtml = String(req.headers.accept || "").toLowerCase().includes("text/html");
    if (url.hostname.toLowerCase() === GSN_LITE_HOSTNAME && req.method === "GET" && acceptsHtml && !url.pathname.startsWith("/assets/")) {
      const html = await fs.readFile(indexPath, "utf8");
      send(res, 200, liteShellHtml(html, url, req), "text/html; charset=utf-8", {
        ...GSN_LITE_HTML_CACHE_HEADERS,
      });
      return;
    }
    await serveStaticOrFallback(res, url.pathname);
  } catch {
    send(res, 500, "GSN frontend server error", "text/plain; charset=utf-8");
  }
}).listen(Number(process.env.PORT || 4173), "0.0.0.0");
