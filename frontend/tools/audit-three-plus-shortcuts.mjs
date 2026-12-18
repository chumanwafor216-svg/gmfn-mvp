/* global console, process */

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const pageRoot = join(frontendRoot, "src/pages");
const files = readdirSync(pageRoot, { withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.(tsx|ts)$/.test(entry.name))
  .map((entry) => join(pageRoot, entry.name));
const pageSources = files.map((file) => ({ file, text: readFileSync(file, "utf8") }));
const shop = readFileSync(join(frontendRoot, "src/pages/ShopGalleryPage.tsx"), "utf8");
const marketplace = readFileSync(join(frontendRoot, "src/pages/MarketplacePage.tsx"), "utf8");
const component = readFileSync(join(frontendRoot, "src/components/ExistingWorkflowPlusLink.tsx"), "utf8");
const findings = [];

function assert(condition, message) {
  if (!condition) findings.push(message);
}

const usages = pageSources.flatMap(({ file, text }) =>
  [...text.matchAll(/<ExistingWorkflowPlusLink\b/g)].map(() => file)
);

assert(usages.length === 5, `Expected five existing workflow shortcuts; found ${usages.length}.`);
assert(
  usages.filter((file) => file.endsWith("ShopGalleryPage.tsx")).length === 4,
  "Public Shop must retain the approved Spotlight, Vault, Shop Diary and focused-product owner shortcuts."
);
assert(
  usages.filter((file) => file.endsWith("MarketplacePage.tsx")).length === 1,
  "Marketplace must retain exactly one existing DemandBox shortcut."
);

assert(
  /stableHeight=\{48\}[\s\S]*?minWidth=\{48\}[\s\S]*?width: 48[\s\S]*?height: 48[\s\S]*?<span aria-hidden='true'>\+<\/span>/.test(component),
  "The shared plus control must retain its compact 48px touch target and accessible label."
);
assert(
  /const signedInOwnsShop = Boolean\([\s\S]*?ownerSurfaceIdentityMatches[\s\S]*?shopFollowState\.isOwner/.test(shop),
  "Public Shop ownership must remain derived from the authenticated route, identity match, or exact-shop backend ownership result."
);
assert(
  /ownerVaultControlPath = routeWithCommunity\([\s\S]*?APP_ROUTES\.VAULT_CONTROL[\s\S]*?label="Open Vault Control"[\s\S]*?shortcut="vault"/.test(shop),
  "Private Vault ownership controls must retain the existing community-aware shortcut."
);
assert(
  /const ownerShopDiaryPath = routeWithCommunity\([\s\S]*?APP_ROUTES\.SHOP_ME[\s\S]*?#shop-assets-diary/.test(shop) &&
    /to=\{ownerShopDiaryPath\}[\s\S]*?debugId="shop-gallery\.products-services\.manage"/.test(shop),
  "Shop Diary management must retain the existing community-aware owner workflow inside the integrated update component."
);
assert(
  /const showBlockPlacementAction = signedInOwnsShop && !shopLoadFailed;/.test(shop) &&
    /showBlockPlacementAction \? \([\s\S]*?shortcut="shop-product"/.test(shop),
  "Focused-product management must remain owner-gated and use the existing product workflow."
);
assert(
  /const showProductContactAction = !shopLoadFailed;/.test(shop) &&
    /openShopProductPurchase\(product\)/.test(shop),
  "Owners and visitors must share the public Shop now presentation while the purchase handler remains the protected action boundary."
);
assert(
  /ExistingWorkflowPlusLink/.test(marketplace) && /shortcut="demand-box"/.test(marketplace),
  "Marketplace must retain the existing DemandBox shortcut surface."
);

const shortcutBlocks = [shop, marketplace]
  .flatMap((text) => [...text.matchAll(/<ExistingWorkflowPlusLink\b[\s\S]*?\/>/g)])
  .map((match) => match[0]);
for (const block of shortcutBlocks) {
  if (/onClick=|createMarketplace|createShopDiary|publish|debit|allowOneHopRelay|consent/i.test(block)) {
    findings.push(`Existing workflow shortcut performs or references a business action: ${block.replace(/\s+/g, " ")}`);
  }
}

if (findings.length) {
  console.error("Workflow plus shortcuts audit failed:");
  findings.forEach((finding) => console.error(`- ${finding}`));
  process.exit(1);
}

console.log("Workflow plus audit passed: Private Vault and Marketplace shortcuts remain scoped; Shop Diary management stays inside the integrated update component.");
