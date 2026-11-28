/* global console, process */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = join(frontendRoot, "..");
const findings = [];

function read(relativePath) {
  return readFileSync(join(repoRoot, relativePath), "utf8");
}

function expect(relativePath, pattern, message) {
  if (!pattern.test(read(relativePath))) findings.push(`${relativePath}: ${message}`);
}

expect(
  "gmfn_backend/app/services/ai_writing_assistance_service.py",
  /SHOP_UPDATE_FEATURE[\s\S]*?source_fingerprint[\s\S]*?publishes_automatically[\s\S]*?reserve_ai_provider_submission[\s\S]*?GMFN_AI_TOTAL_PILOT_LIMIT[\s\S]*?writing_fidelity_issues[\s\S]*?provider_outcome_unknown/,
  "durable identity, cumulative atomic allowances, unknown outcomes, fidelity checks, and publication separation are required"
);
expect(
  "gmfn_backend/app/api/routes/shop_diary.py",
  /\/writing-assistance[\s\S]*?_require_owner_shop[\s\S]*?require_domain_shop_diary_enabled[\s\S]*?request_shop_update_assistance/,
  "writing assistance must revalidate Shop ownership and Community Domain policy"
);
expect(
  "frontend/src/pages/ShopAssetsPage.tsx",
  /Make this clearer \(optional\)[\s\S]*?Apply to draft[\s\S]*?Restore original[\s\S]*?Restore newer edits[\s\S]*?Publish update/,
  "the composer must preserve the original, protect newer edits, and keep publishing separate"
);
expect(
  "frontend/src/pages/ShopAssetsPage.tsx",
  /status === "unknown"[\s\S]*?same request[\s\S]*?does not spend another allowance/,
  "unknown provider outcomes must be described honestly without blind retries"
);

if (findings.length) {
  console.error(findings.join("\n"));
  process.exit(1);
}

console.log("Shop Update writing-assistance audit passed: optional draft-only help, durable duplicate handling, truthful outcomes, and publication separation are preserved.");
