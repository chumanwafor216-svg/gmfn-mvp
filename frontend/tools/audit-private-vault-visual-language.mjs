/* global console, process */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = {
  vaultControl: "src/pages/VaultControlPage.tsx",
  shopGallery: "src/pages/ShopGalleryPage.tsx",
  publicVault: "src/components/PublicVaultVisitorSurface.tsx",
  appLayout: "src/layout/AppLayout.tsx",
};
const source = Object.fromEntries(
  Object.entries(files)
    .map(([key, relativePath]) => [
      key,
      readFileSync(join(frontendRoot, relativePath), "utf8"),
    ])
);
const findings = [];

function assertContains(fileKey, pattern, message) {
  if (pattern.test(source[fileKey])) return;
  findings.push(`${files[fileKey]}: ${message}`);
}

function assertNotContains(fileKey, pattern, message) {
  if (!pattern.test(source[fileKey])) return;
  findings.push(`${files[fileKey]}: ${message}`);
}

assertContains(
  "vaultControl",
  /Practical Skills &amp; Business Lessons[\s\S]*?Learn, explore and discover something valuable\.[\s\S]*?Publish focused production, service and business lessons/,
  "Vault Control must use the approved compact practical-learning workspace"
);
assertNotContains(
  "vaultControl",
  /PrivateVaultEverydayItems/,
  "Vault Control must not restore the removed decorative learning billboard"
);
assertNotContains(
  "appLayout",
  /pathname === "\/app\/vault-control"[\s\S]*?title: "Private offers"/,
  "Vault owner navigation must use Vault Lessons rather than the retired Private offers label"
);
assertContains(
  "shopGallery",
  /signedInOwnsShop \? "MY VAULT" : "VAULT"[\s\S]*?Protected learning for authorised participants\./,
  "Public Shop must distinguish the owner My Vault heading from the visitor Vault heading"
);
assertNotContains(
  "shopGallery",
  /data-vault-information-centre="true"|shop-gallery\.create-first-vault-lesson|shop-gallery\.open-vault-preview/,
  "Shop Gallery must not retain the retired duplicate Vault information block or Open Vault action"
);
assertContains(
  "shopGallery",
  /function openVaultOwnerChat\(\)[\s\S]*?APP_ROUTES\.CHAT/,
  "Vault visitor What do you need? must reuse the existing private General Chat route"
);
assertContains(
  "shopGallery",
  /<PublicVaultVisitorSurface[\s\S]*?onNeed=\{openVaultOwnerChat\}/,
  "Vault visitor What do you need? must pass the existing owner-chat handler into the visitor surface"
);
assertContains(
  "publicVault",
  /data-vault-visitor-surface="true"[\s\S]*?data-vault-live-stream="true"[\s\S]*?data-vault-recorded-lessons="true"/,
  "Public Shop visitors must receive the dedicated live-streaming and recorded-video Vault surface"
);
assertNotContains(
  "shopGallery",
  /data-vault-visitor-actions="true"|shop-gallery\.vault\.visitor\.follow-shop|shop-gallery\.vault\.visitor\.share-shop|shop-gallery\.vault\.visitor\.view-shop|shop-gallery\.copy-vault-request-link/,
  "Public Shop Vault must not retain the retired duplicate visitor action panel"
);
assertNotContains(
  "shopGallery",
  /<PrivateVaultEverydayItems[\s\S]*?PUBLIC_SHOP_VAULT_ANCHOR/,
  "Public Shop must not restore the removed decorative Vault billboard"
);
assertNotContains(
  "vaultControl",
  /VaultDoorVisual|labelWithIcon\("vault", "(?:Private offers|Vault Control|Vault)"\)/,
  "Vault Control must not restore literal bank-safe imagery"
);
assertNotContains(
  "shopGallery",
  /data-public-shop-vault-exposes-private-content="true"/,
  "Public Shop must not expose private Vault content without an invitation"
);

if (findings.length > 0) {
  console.error("Private Vault visual-language audit failed:\n");
  for (const finding of findings) console.error(`- ${finding}`);
  process.exit(1);
}

console.log("Private Vault visual-language audit passed (standard Public Shop Vault screen; protected content remains gated).");
