import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (name) => readFile(path.join(root, name), "utf8");
const failures = [];
const expect = (condition, message) => {
  if (!condition) failures.push(message);
};

const [manifest, worker, server, installPrompt, shop, pwa, index, fullManifest, fullWorker] = await Promise.all([
  read("public/lite-manifest.json"),
  read("public/lite-sw.js"),
  read("server.mjs"),
  read("src/components/GsnLiteInstallPrompt.tsx"),
  read("src/pages/ShopGalleryPage.tsx"),
  read("src/lib/pwaInstall.ts"),
  read("index.html"),
  read("public/manifest.json"),
  read("public/sw.js"),
]);
const main = await read("src/main.tsx");

const parsedManifest = JSON.parse(manifest);
expect(parsedManifest.name === "GSN Lite", "Lite manifest must have the Lite name");
expect(parsedManifest.short_name === "GSN Lite", "Lite manifest must have the Lite short name");
expect(parsedManifest.id === "https://lite.globalsupportnetwork.org/gsn-lite", "Lite manifest id must be stable and host-specific");
expect(parsedManifest.scope === "/", "Lite manifest must own the Lite origin scope");
expect(!String(parsedManifest.start_url).includes("/cover"), "Lite manifest must never start at the full GSN cover");
expect(parsedManifest.icons?.some((icon) => icon.src === "/gsn-lite-icon.svg"), "Lite manifest must use the distinct Lite icon");
expect(worker.includes('CACHE_VERSION = "gsn-lite-shell-v1"'), "Lite worker must have its own cache boundary");
expect(!worker.includes('"/cover"'), "Lite worker must not cache or fall back to the full cover");
expect(worker.includes('url.pathname.startsWith("/api")'), "Lite worker must not cache API responses");
expect(server.includes('url.hostname.toLowerCase() !== GSN_LITE_HOSTNAME'), "Lite manifest route must be host restricted");
expect(server.includes('requestOriginFromHeaders(req)'), "Server must preserve the approved Lite host for canonical links");
expect(server.includes('const GSN_LITE_MANIFEST_PATH = "/lite-manifest.json"'), "Server must define the Lite manifest path");
expect(server.includes("function liteShellHtml"), "Server must transform the initial Lite HTML before the browser reads its manifest");
expect(server.includes('acceptsHtml'), "Lite shell transformation must be limited to HTML document requests");
expect(server.includes('"Cache-Control": "private, no-store, max-age=0"'), "Personalized Lite HTML must not be publicly cached");
expect(server.includes('"CDN-Cache-Control": "private, no-store, max-age=0"'), "Personalized Lite HTML must not be cached by the CDN");
expect(server.includes('url.pathname === "/lite-manifest.json"'), "Server must support the dynamic Lite manifest");
expect(installPrompt.includes("Install GSN Lite"), "Shop Diary must expose the Lite install action");
expect(installPrompt.includes("rememberLiteInstallTarget"), "Lite install must preserve the launch target only after installation confirmation");
expect(!installPrompt.includes("rememberLiteStartShop"), "Lite install must not use the retired browsing-time merchant pin");
expect(main.includes("restoreLiteInstallSection"), "Installed Lite must restore an accepted section without changing ordinary browsing");
expect(!index.includes("gsn.lite.initialShop"), "Lite must not pin a merchant during ordinary browsing");
expect(!index.includes('window.location.hostname.toLowerCase() !== "lite.globalsupportnetwork.org"'), "Lite identity must be selected by the initial server response, not a client-side manifest swap");
expect(installPrompt.includes("Join full GSN"), "Lite must retain the existing full-GSN membership link");
expect(shop.includes("GsnLiteInstallPrompt"), "Lite prompt must be mounted on the existing Shop Diary");
expect(pwa.includes("GSN_LITE_SERVICE_WORKER_PATH"), "Lite must register its own service worker");
expect(index.includes('<link id="gsn-app-manifest" rel="manifest" href="/manifest.json" />'), "Full GSN source HTML must retain its full manifest link");
expect(fullManifest.includes('"start_url": "/cover?source=pwa"'), "Full GSN manifest must remain unchanged");
expect(fullWorker.includes('CACHE_VERSION = "gsn-pwa-shell-v23"'), "Full GSN worker cache must remain unchanged");

if (failures.length) {
  console.error("GSN Lite audit failed:");
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

console.log("GSN Lite audit passed: separate identity, consented launch target, host guard, cache boundary, and full-GSN preservation.");
