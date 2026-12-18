/* global console, process */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = {
  vaultControl: "src/pages/VaultControlPage.tsx",
  shopGallery: "src/pages/ShopGalleryPage.tsx",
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
  /Learn, explore and discover something valuable\.[\s\S]*?Step-by-step, real production, service and business lessons, with tools, materials and market guidance\.[\s\S]*?<PrivateVaultEverydayItems[\s\S]*?Focused educational lessons/,
  "Vault Control must use the approved practical-learning wording and show the shared strip"
);
assertContains(
  "shopGallery",
  /name="vault-safe"[\s\S]*?Private Vault[\s\S]*?Owner invitation only\.[\s\S]*?Open Vault[\s\S]*?Copy access request[\s\S]*?Secure[\s\S]*?Organised[\s\S]*?Traceable/,
  "Public Shop must keep the standard Vault visual, protected access action, and trust tiles"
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
