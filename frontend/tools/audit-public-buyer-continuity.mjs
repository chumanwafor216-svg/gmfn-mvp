/* global console, process */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = {
  helper: "src/lib/publicBuyerContinuation.ts",
  discovery: "src/pages/PublicMerchantDiscoveryPage.tsx",
  demand: "src/pages/DemandBoxPage.tsx",
  shop: "src/pages/ShopGalleryPage.tsx",
};
const source = Object.fromEntries(
  Object.entries(files).map(([key, file]) => [
    key,
    readFileSync(join(frontendRoot, file), "utf8"),
  ])
);
const failures = [];

function requirePattern(key, pattern, message) {
  if (!pattern.test(source[key])) failures.push(files[key] + ": " + message);
}

function forbidPattern(key, pattern, message) {
  if (pattern.test(source[key])) failures.push(files[key] + ": " + message);
}

requirePattern(
  "helper",
  /PUBLIC_BUYER_CONTINUATION_TTL_MS = 30 \* 60 \* 1000/,
  "continuation drafts must expire after a bounded tab session window"
);
requirePattern(
  "helper",
  /sessionStorage[\s\S]*?readPublicShopEnquiryDraft[\s\S]*?readPublicDiscoveryDemandDraft/,
  "both public-buyer continuations must use tab-session storage"
);
requirePattern(
  "discovery",
  /writePublicDiscoveryDemandDraft\([\s\S]*?Ask your community for this[\s\S]*?nothing is sent automatically/i,
  "zero-result discovery must preserve the search and explain the write-free Demand Box handoff"
);
requirePattern(
  "discovery",
  /\/app\/demand-box\?mode=create&source=public-discovery/,
  "public discovery must use the existing Demand Box create route"
);
forbidPattern(
  "discovery",
  /encodeURIComponent\((?:activeFilters|query|category|area)/,
  "private search words must not be copied into the authentication URL"
);
requirePattern(
  "demand",
  /readPublicDiscoveryDemandDraft\(\)[\s\S]*?setTitle\([\s\S]*?Nothing has been posted yet/,
  "Demand Box must restore the draft without posting it"
);
requirePattern(
  "demand",
  /createMarketplace(?:Voice)?Request[\s\S]*?clearPublicDiscoveryDemandDraft\(\)/,
  "Demand Box must clear the public-search draft only after a successful create"
);
requirePattern(
  "shop",
  /writePublicShopEnquiryDraft\(enquiryDraft\)[\s\S]*?\/login\?next=/,
  "signed-out Shop and Spotlight enquiries must be saved before sign-in"
);
requirePattern(
  "shop",
  /routeShopEnquiryRequested[\s\S]*?readPublicShopEnquiryDraft\(\)[\s\S]*?setShopEnquiryDraft\(savedDraft\)/,
  "the exact saved seller enquiry must be restored after sign-in"
);
requirePattern(
  "shop",
  /Continue seller enquiry[\s\S]*?Nothing was sent when you signed in[\s\S]*?contactOwnerAboutProduct\(product\)/,
  "restored enquiries must require one explicit continuation tap"
);
requirePattern(
  "shop",
  /client_request_id: enquiryDraft\.clientRequestId[\s\S]*?closeShopEnquiryContinuation\(\)/,
  "the resumed enquiry must reuse its retry identity and clear only after success"
);
requirePattern(
  "shop",
  /savedDraft\?\.productId === productId[\s\S]*?Your enquiry is still here; try again\.[\s\S]*?return;/,
  "a failed resumed enquiry must remain in GSN instead of falling through to WhatsApp"
);

if (failures.length) {
  console.error("Public buyer continuity audit failed:");
  for (const failure of failures) console.error("- " + failure);
  process.exit(1);
}

console.log("Public buyer continuity audit passed.");
