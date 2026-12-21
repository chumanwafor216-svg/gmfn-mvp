/* global console, process */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = {
  vaultControl: "src/pages/VaultControlPage.tsx",
  shopGallery: "src/pages/ShopGalleryPage.tsx",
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
assertContains(
  "shopGallery",
  /Learn skills you can use[\s\S]*?Practical lessons in making products, offering services and running a business\.[\s\S]*?data-vault-information-centre="true"/,
  "Public Shop must use the approved practical-learning presentation and authoritative information-centre marker"
);
assertContains(
  "shopGallery",
  /data-vault-visitor-actions="true"[\s\S]*?debugId="shop-gallery\.vault\.visitor\.follow-shop"[\s\S]*?renderShopShareButton\("shop-gallery\.vault\.visitor\.share-shop", "Share shop"\)[\s\S]*?debugId="shop-gallery\.vault\.visitor\.view-shop"[\s\S]*?debugId="shop-gallery\.copy-vault-request-link"/,
  "Public Shop visitors must receive visible follow, share, browse, and access-request actions"
);
assertContains(
  "shopGallery",
  /Available after private Vault access[\s\S]*?Like lessons, comment, ask the creator, appreciate the creator, request to buy or quote, and share the protected access link/,
  "Public Shop must explain which engagement and commerce actions require owner-issued Vault access"
);
assertContains(
  "shopGallery",
  /Secure[\s\S]*?Organised[\s\S]*?Traceable/,
  "Public Shop Vault presentation must retain its trust controls"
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
