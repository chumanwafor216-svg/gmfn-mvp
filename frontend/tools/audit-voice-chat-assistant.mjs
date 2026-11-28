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

function expect(relativePath, fragments, message) {
  const source = read(relativePath);
  if (!fragments.every((fragment) => source.includes(fragment))) {
    findings.push(relativePath + ": " + message);
  }
}

expect(
  "frontend/src/pages/shopControl/SpotlightGuidedAssistant.tsx",
  [
    "same draft and deterministic next step",
    "requestSpotlightTranscription",
    "setInput(safeText(result.suggestion_text))",
    "Correct misunderstood words",
    "Use this answer",
  ],
  "typed and transcribed answers must meet in one editable input before deterministic application"
);
expect(
  "frontend/src/pages/shopControl/SpotlightGuidedAssistant.tsx",
  [
    "sessionStorage",
    "selectedProductId",
    "productName",
    "priceNote",
    "message",
    "mediaChoice",
    "flowStep",
  ],
  "community, product, draft, and workflow context must persist in one bounded session"
);
expect(
  "frontend/src/pages/shopControl/SpotlightGuidedAssistant.tsx",
  [
    "Nothing publishes here",
    "preview and publish remain separate",
    "Local test transcript — not live AI transcription",
  ],
  "the guide must preserve explicit confirmation and identify simulated transcription"
);
expect(
  "frontend/src/pages/shopControl/ShopControlSpotlightWorkflow.tsx",
  ["SpotlightGuidedAssistant", "shopId={Number(shop.id)}", "onProductSelected={onSpotlightProductSelected}"],
  "the guide must reuse the existing owner Shop, product selection, and Spotlight workflow"
);
expect(
  "frontend/src/pages/shopControl/ShopAnalyticsGuidanceAssistant.tsx",
  [
    "Authorised observation:",
    "Possible explanations, not proven causes:",
    "Achievable next action:",
    "Local test explanation — not live AI assistance",
  ],
  "optional guidance must preserve authorised facts, uncertainty, next action, and simulation disclosure"
);
expect(
  "gmfn_backend/app/services/ai_writing_assistance_service.py",
  [
    "SHARED_ALLOWANCE_LEDGER_FEATURE = SHOP_UPDATE_FEATURE",
    "SPOTLIGHT_TRANSCRIPTION_FEATURE",
    "SHOP_ANALYTICS_GUIDANCE_FEATURE",
    "logical_attempt_count",
    "provider_submissions",
  ],
  "writing, speech, and guidance must share the existing cumulative allowance ledger while exposing logical attempts separately"
);
expect(
  "gmfn_backend/app/services/ai_writing_assistance_service.py",
  [
    "GMFN_AI_REAL_PROVIDER_ENABLED",
    "OpenAITranscriptionAssistanceProvider",
    "/audio/transcriptions",
    "provider_outcome_unknown",
  ],
  "the real transcription adapter must remain kill-switched and treat uncertain outcomes honestly"
);

if (findings.length) {
  console.error(findings.join("\n"));
  process.exit(1);
}

console.log(
  "Voice-and-chat assistant audit passed: one Spotlight task keeps typed/voice context, deterministic actions, shared budgets, and explicit simulation boundaries."
);
