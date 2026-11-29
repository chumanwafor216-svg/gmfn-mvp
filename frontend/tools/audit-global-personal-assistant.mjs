/* global console, process */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = join(frontendRoot, "..");

function read(relativePath) {
  return readFileSync(join(repoRoot, relativePath), "utf8");
}

const assistant = read("frontend/src/components/GsnPersonalAssistant.tsx");
const appLayout = read("frontend/src/layout/AppLayout.tsx");
const routes = read("frontend/src/lib/appRoutes.ts");
const api = read("frontend/src/lib/api.ts");
const preAuthCover = read("frontend/src/pages/CoverPage.tsx");

assert.match(appLayout, /<GsnPersonalAssistant[\s\S]*communityId=/);
assert.doesNotMatch(preAuthCover, /GsnPersonalAssistant/);
assert.match(routes, /TRUST_SLIP:\s*"\/app\/trust-slip"/);
assert.match(assistant, /send trustslip/);
assert.match(assistant, /send trust slip/);
assert.match(assistant, /trust-slip-purpose-selection/);
assert.match(assistant, /I want to send my TrustSlip/);
assert.match(assistant, /Take me there/);
assert.match(assistant, /Opening the page does not complete the action/);
assert.match(assistant, /Nothing is sent, published, paid or confirmed here/);
assert.match(assistant, /sessionStorage/);
assert.match(assistant, /sessionKey\(memberKey\)/);
assert.match(appLayout, /memberKey=\{myGmfnId/);
assert.match(assistant, /VoiceNoteRecorder/);
assert.match(assistant, /Correct misunderstood words before asking GSN/);
assert.match(api, /\/ai-assistance\/personal-assistant-transcriptions/);
assert.doesNotMatch(assistant, /publishSpotlight|createTradeRecord|payment\.claimed/);

console.log(
  "Global personal assistant audit passed: authenticated shell access, deterministic TrustSlip routing, explicit confirmation, session continuity, and bounded voice transcription are preserved."
);
