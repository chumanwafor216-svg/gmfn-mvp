import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (name) => readFile(path.join(root, name), "utf8");
const failures = [];
const expect = (condition, message) => {
  if (!condition) failures.push(message);
};

const [prompt, shop, pwa, main, server, index, manifest] = await Promise.all([
  read("src/components/GsnInstallPrompt.tsx"),
  read("src/pages/ShopGalleryPage.tsx"),
  read("src/lib/pwaInstall.ts"),
  read("src/main.tsx"),
  read("server.mjs"),
  read("index.html"),
  read("public/manifest.json"),
]);

expect(shop.includes('import GsnInstallPrompt from "../components/GsnInstallPrompt"'), "Shop Diary must reuse the shared installation guide");
expect(shop.includes('surface="public-shop"'), "Shop Diary must expose the shortcut action on the public shop surface");
expect(shop.includes('title="Save My GSN Shop"'), "Shop Diary must label the save action clearly");
expect(shop.includes("const showShopShortcutPrompt = !signedInOwnsShop"), "Shop Diary shortcut guidance must be hidden from the signed-in shop owner");
expect(shop.includes("{showShopShortcutPrompt ? ("), "Shop Diary must render shortcut guidance only for visitors");
expect(shop.includes("shortcutTarget={`${location.pathname}${location.search}${location.hash}`}"), "Shop Diary must preserve the exact shared path, query and section");
expect(prompt.includes("shortcutTarget"), "Shared installation guidance must support a shop shortcut target");
expect(prompt.includes("Create shortcut or Add to Home screen"), "Shop guidance must explain the native browser shortcut action");
expect(prompt.includes("Add to Home Screen as a website shortcut"), "Shop iPhone guidance must identify a website shortcut");
expect(prompt.includes("Create shortcut, then confirm this shop shortcut"), "Shop Android guidance must identify Create shortcut");
expect(prompt.includes("Keep this shop shortcut alongside your main GSN icon"), "Shop guidance must preserve both valid shortcuts");
expect(prompt.includes("isShopShortcutSurface"), "Shop guidance must remain on the current diary instead of redirecting");
expect(pwa.includes('register("/sw.js"'), "Full GSN must retain the existing service worker");
expect(!main.includes("restoreLiteInstallSection"), "Full GSN boot must not restore an independent Lite section");
expect(!server.includes("lite.globalsupportnetwork.org"), "The frontend runtime must not reference the unavailable Lite origin");
expect(!server.includes("function liteManifest"), "The frontend runtime must not generate a separate Lite manifest");
expect(server.includes('send(res, 404, "GSN Lite is not available"'), "Retired Lite paths must be denied instead of falling through to the SPA");
expect(index.includes('<link id="gsn-app-manifest" rel="manifest" href="/manifest.json" />'), "Full GSN source HTML must retain its manifest");
expect(manifest.includes('"start_url": "/cover?source=pwa"'), "Full GSN manifest must remain unchanged");

if (failures.length) {
  console.error("GSN Shop Diary shortcut audit failed:");
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

console.log("GSN Shop Diary shortcut audit passed: shared guide, exact link preservation, and no independent Lite runtime.");
