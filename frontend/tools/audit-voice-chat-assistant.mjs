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
    "requestSpotlightTranscription",
    "requestSpotlightValueCoaching",
    "Transcribe and draft",
    "Your transcript",
    "Draft for customers",
    "Use this draft and continue",
  ],
  "Spotlight voice must become an editable transcript, optional AI draft, and explicit owner approval"
);
expect(
  "frontend/src/components/VoiceNoteRecorder.tsx",
  ["onDurationChange", "recordedSecondsRef", "Math.max(1, recordedSecondsRef.current)"],
  "phone recording duration must not depend only on fragile media metadata"
);
expect(
  "frontend/src/pages/shopControl/SpotlightGuidedAssistant.tsx",
  [
    "The recording is not published",
    "AI does not inspect the media",
    "provider allowance",
    "scrollIntoView",
    "Local test result - not live AI transcription or drafting",
  ],
  "the voice draft must preserve privacy, truthful provider failure, action reachability, and simulation disclosure"
);
expect(
  "frontend/src/pages/shopControl/ShopControlSpotlightWorkflow.tsx",
  [
    "SpotlightGuidedAssistant",
    "shopId={Number(shop.id)}",
    "productDescription={spotlightSelectedProduct?.description}",
    "onDraftWordsChanged",
  ],
  "the voice draft must reuse the existing owner Shop, linked product facts, and Spotlight message"
);
expect(
  "gmfn_backend/app/services/ai_writing_assistance_service.py",
  [
    "SPOTLIGHT_TRANSCRIPTION_FEATURE",
    "OpenAITranscriptionAssistanceProvider",
    "/audio/transcriptions",
    "provider_insufficient_quota",
    "provider_outcome_unknown",
  ],
  "real transcription must remain kill-switched and identify quota and uncertain outcomes honestly"
);

if (findings.length) {
  console.error(findings.join("\n"));
  process.exit(1);
}

console.log("Voice draft audit passed: recording, transcript, AI draft, approval, quota truth, and publish separation remain explicit.");
