/* global console, process */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = {
  api: "src/lib/api.ts",
  access: "src/pages/ShopAccessPage.tsx",
  control: "src/pages/VaultControlPage.tsx",
  engagement: "src/components/VaultEngagementBar.tsx",
  context: "src/components/VaultContextPanel.tsx",
  ownerContext: "src/components/VaultOwnerContextPanel.tsx",
};
const source = Object.fromEntries(
  Object.entries(files).map(([key, file]) => [
    key,
    readFileSync(join(frontendRoot, file), "utf8"),
  ])
);
const findings = [];
const vaultAccessNormalizer = source.api.slice(
  source.api.indexOf("function normalizeVaultAccessView"),
  source.api.indexOf("export async function createVaultShopAccessLink")
);

function assertContains(fileKey, pattern, message) {
  if (pattern.test(source[fileKey])) return;
  findings.push(files[fileKey] + ": " + message);
}

function assertNotContains(fileKey, pattern, message) {
  if (!pattern.test(source[fileKey])) return;
  findings.push(files[fileKey] + ": " + message);
}

for (const status of [
  "subscription_inactive",
  "domain_vault_disabled",
  "shop_inactive",
  "not_found",
]) {
  assertContains(
    "api",
    new RegExp("[\"']" + status + "[\"']"),
    "Vault access status " + status + " must remain explicit"
  );
}
assertContains(
  "api",
  /let status: VaultShopAccessView\["status"\] = "invalid"/,
  "unknown Vault access responses must fail closed"
);
assertContains(
  "api",
  /const restrictionsSrc = src\?\.restrictions \|\| policySrc/,
  "backend restrictions must drive normalized access controls"
);
assertContains(
  "api",
  /recordVaultShopAccessOpen[\s\S]*?return normalizeVaultAccessView\(res\)/,
  "the content-opening request must return a normalized Vault view"
);
assertContains(
  "api",
  /export async function resumeVaultShopAccess/,
  "authenticated Vault continuation must have an explicit resume API"
);
assertContains(
  "api",
  /purchase_access_token/,
  "authenticated Vault continuation must return a buyer-bound purchase proof"
);
if (/viewsUsed >= maxViews/.test(vaultAccessNormalizer)) {
  findings.push(
    files.api +
      ": the access-view normalizer must not erase a successful final allowed Vault opening"
  );
}
assertContains(
  "access",
  /const res = await recordVaultShopAccessOpen\(token\)/,
  "the public Vault page must consume a view before rendering content"
);
assertNotContains(
  "access",
  /getVaultShopAccessView\(token\)/,
  "the public Vault page must not fetch private content through the metadata route"
);
assertContains(
  "access",
  /\/login\?next=\$\{encodeURIComponent\(returnPath\)\}/,
  "Vault purchase intent must return to the exact opened link after sign-in"
);
assertContains(
  "access",
  /origin_source: "vault"/,
  "the reused commerce request must retain Vault attribution"
);
assertContains(
  "access",
  /vault_purchase_access_token: purchaseAccessToken/,
  "the write must carry the freshly revalidated buyer-bound proof"
);
assertContains(
  "access",
  /Sending this request is not an agreement/,
  "the compact confirmation must separate request, agreement and payment"
);
assertContains(
  "access",
  /Confirm request/,
  "sign-in and confirmation-card opening must not auto-write the request"
);
assertNotContains(
  "access",
  /whatsapp|wa\.me/i,
  "Vault purchase recovery must not divert to WhatsApp"
);
assertContains(
  "engagement",
  /recordDigitalVaultReaction[\s\S]*reaction_code: "like"/,
  "Vault Like must reuse the protected zero-cost Vault reaction contract"
);
assertContains(
  "engagement",
  /getMarketplaceShopFollowStatus[\s\S]*followMarketplaceShop[\s\S]*unfollowMarketplaceShop/,
  "Vault Follow must reuse the existing shop-follow permission contract"
);
assertContains(
  "engagement",
  /allowReshare[\s\S]*navigator\.share|navigator\.share[\s\S]*allowReshare/,
  "Vault sharing must remain gated by the access link reshare policy"
);
assertContains(
  "access",
  /<VaultEngagementBar[\s\S]*allowReshare=\{view\?\.policy\?\.allow_reshare === true\}/,
  "Vault access must pass the backend reshare policy to contextual engagement controls"
);
assertContains(
  "context",
  /createVaultCreatorConversation[\s\S]*action[\s\S]*client_request_id/,
  "Vault Comment and Ask Creator must use the contextual protected conversation API"
);
assertContains(
  "context",
  /listVaultComments[\s\S]*Learning discussion/,
  "Vault shared learning comments must be loaded separately from private Ask Creator messages"
);
assertContains(
  "api",
  /export async function listVaultComments[\s\S]*\/comments/,
  "Vault comments must have an explicit protected context read API"
);
assertContains(
  "context",
  /listVaultEducationalResources[\s\S]*access_mode/,
  "Vault visitors must receive resource metadata through the protected context API"
);
assertContains(
  "ownerContext",
  /publishVaultEducationalResource[\s\S]*createVaultExternalMeeting/,
  "Vault owner management must reuse the resource and external meeting contracts"
);
assertContains(
  "ownerContext",
  /Paid material sales remain disabled/,
  "Unvalidated educational-resource charging must remain disabled"
);
assertContains(
  "access",
  /<VaultContextPanel[\s\S]*token=\{token\}/,
  "Vault visitors must receive the contextual learning panel"
);
assertContains(
  "control",
  /const activeVaultSlotNumbers = useMemo[\s\S]*?firstTruthy\(block\?\.state\)\.toLowerCase\(\) === "active"/,
  "owner controls must derive active slots from backend block state"
);
assertNotContains(
  "control",
  /selectedSlot <= confirmedVaultSlots/,
  "owner controls must not assume active Vault slots are contiguous"
);

if (findings.length > 0) {
  console.error("Vault access integrity audit failed:\n");
  for (const finding of findings) console.error("- " + finding);
  process.exit(1);
}

console.log("Vault access integrity audit passed.");
