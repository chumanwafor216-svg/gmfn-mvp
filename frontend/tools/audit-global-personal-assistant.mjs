/* global console */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = join(frontendRoot, "..");

function read(relativePath) {
  return readFileSync(join(repoRoot, relativePath), "utf8");
}

function includes(source, expected) {
  assert.ok(source.includes(expected), `Missing expected text: ${expected}`);
}

function includesPattern(source, pattern, message) {
  assert.match(source, pattern, message);
}

function excludes(source, unexpected) {
  assert.ok(!source.includes(unexpected), `Found forbidden text: ${unexpected}`);
}

const assistant = read("frontend/src/components/GsnPersonalAssistant.tsx");
const quickActionStart = assistant.indexOf("const QUICK_ACTIONS");
const quickActionEnd = assistant.indexOf("const LAUNCHER_POSITION_KEY");
assert.ok(quickActionStart >= 0 && quickActionEnd > quickActionStart, "Quick action contract is missing.");
const quickActions = assistant.slice(quickActionStart, quickActionEnd);
const featureGuide = read("frontend/src/components/GsnFeatureGuide.ts");
const mentorKnowledge = read("frontend/src/components/GsnMentorKnowledge.ts");
const mentorRegistry = read("frontend/src/components/GsnMentorPublicRegistry.ts");
const appLayout = read("frontend/src/layout/AppLayout.tsx");
const routes = read("frontend/src/lib/appRoutes.ts");
const api = read("frontend/src/lib/api.ts");
const preAuthCover = read("frontend/src/pages/CoverPage.tsx");
const dashboard = read("frontend/src/pages/DashboardPage.tsx");
const shopControl = read("frontend/src/pages/ShopControlPage.tsx");
const shopSpotlightWorkflow = read(
  "frontend/src/pages/shopControl/ShopControlSpotlightWorkflow.tsx"
);
const identity = read("frontend/src/pages/IdentityIntegrityPage.tsx");

includes(appLayout, "<GsnPersonalAssistant");
includes(appLayout, "memberKey={myGmfnId");
excludes(preAuthCover, "GsnPersonalAssistant");
includes(routes, 'TRUST_SLIP: "/app/trust-slip"');
includes(assistant, "send trustslip");
includes(assistant, "send trust slip");
includes(assistant, "trust-slip-purpose-selection");
includes(assistant, "Prepare or share my TrustSlip");
includes(assistant, "Take me there");
includes(assistant, "You will review the next step before anything is completed");
includes(assistant, "guide you one step at a time");
excludes(assistant, "sessionStorage");
excludes(assistant, "sessionKey(memberKey)");
includes(assistant, "VoiceNoteRecorder");
includes(assistant, "VoiceNoteRecorderHandle");
includes(assistant, "embeddedComposer");
includes(assistant, 'data-gsn-assistant-unified-composer="true"');
includes(assistant, "GsnMicrophoneIcon");
includes(assistant, "gsn-personal-assistant-logo.png");
includes(assistant, 'data-gsn-assistant-logo="true"');
includes(assistant, 'data-gsn-assistant-mentor-card="true"');
includes(assistant, 'data-gsn-assistant-identity="mentor"');
includes(assistant, 'data-gsn-assistant-identity-image="true"');
includesPattern(
  assistant,
  /data-gsn-assistant-primary-paths=(['"])true\1/,
  "The assistant must expose its existing primary-paths group regardless of JSX quote style."
);
includes(assistant, "Your GSN Mentor");
includes(assistant, 'label: "Guide me"');
includes(assistant, 'icon: "media-video"');
includes(assistant, 'icon: "join-person-plus"');
assert.equal((quickActions.match(/\bprompt:/g) || []).length, 3, "The first view must expose exactly three primary paths.");
excludes(quickActions, '"Sign up"');
excludes(quickActions, 'label: "Create"');
includes(assistant, 'title="Ask GSN. Drag to move."');
includes(assistant, 'data-gsn-personal-assistant-launcher-draggable="true"');
includes(assistant, 'LAUNCHER_POSITION_KEY = "gsn.personal-assistant.launcher-position.v1"');
includes(assistant, 'top: launcherPosition ? launcherPosition.y : "50%"');
includes(assistant, 'touchAction: "none"');
includes(assistant, 'onPointerDownCapture={(event) => {');
includes(assistant, "setPointerCapture(event.pointerId)");
includes(assistant, 'window.addEventListener("pointermove", handlePointerMove, { capture: true, passive: false })');
includes(assistant, 'window.addEventListener("pointerup", handlePointerUp, true)');
includes(assistant, 'window.addEventListener("pointercancel", handlePointerCancel, true)');
includes(assistant, "window.visualViewport?.addEventListener(\"resize\", keepLauncherOnScreen)");
includes(assistant, "visibleViewport?.offsetTop");
includes(assistant, "clampLauncherPosition");
includes(assistant, "saveLauncherPosition(snapped)");
includes(assistant, 'aria-label="Open GSN personal assistant. Drag to move."');
excludes(assistant, 'bottom: isCompact ? "calc(76px + env(safe-area-inset-bottom, 0px))" : 22');
includes(assistant, 'aria-label="Use microphone"');
excludes(assistant, ">Speak</SecondaryButton>");
includes(assistant, 'aria-label="Send to GSN"');
includes(assistant, 'event.key === "Enter" && !event.shiftKey');
includes(assistant, "void sendCurrent()");
includes(assistant, "Understanding your voice...");
includes(assistant, "Your recording is still here");
includes(assistant, "Finish and clear");
excludes(assistant, "Put voice into the text box");
excludes(assistant, "Start again</SubtleButton>");
includes(assistant, "Guide me to onboard");
includes(assistant, "Open GSN sign-up");
includes(assistant, "Create a Reel");
includes(assistant, "Invite a friend");
includes(assistant, "View my GSN ID card");
includes(assistant, "Send my GSN ID card");
includes(mentorKnowledge, "Why it helps:");
includes(mentorKnowledge, "How it connects:");
includes(mentorKnowledge, "Current status:");
includes(mentorKnowledge, "You are done when");
includes(mentorKnowledge, "Remember:");
includes(mentorKnowledge, "For example:");
includes(mentorKnowledge, "GSN_MENTOR_PUBLIC_REGISTRY");
includes(mentorRegistry, 'GSN_MENTOR_REGISTRY_VERSION = "2026-12-15.1"');
includes(mentorRegistry, "GSN means Global Support Network");
includes(mentorRegistry, "Its flagship product is TrustSlip");
includes(mentorRegistry, "completionSignal:");
includes(mentorRegistry, "boundary:");
includes(mentorRegistry, "sourceAuthority:");
includes(mentorRegistry, "GsnMentorCapabilityLayer");
includes(mentorRegistry, 'id: "capability-overview"');
includes(mentorRegistry, 'id: "meeting-organisation"');
includes(mentorRegistry, "A native GSN video-call service is not verified as a live member feature yet.");
includes(mentorRegistry, 'status: "institutional-future"');
includes(mentorRegistry, "purpose-specific paper");
includes(mentorRegistry, "does not certify character");
includes(mentorRegistry, "does not hold or execute the members' money");
excludes(mentorRegistry, "GSN_CURRENT_SOURCE_INDEX_2026-11-17");
excludes(mentorRegistry, "GSN_RGU_CHRIS_MULLEY_MEETING_BRIEF");
excludes(mentorRegistry, "participant identities");
excludes(mentorRegistry, "funding budgets");
includes(featureGuide, "whyItMatters:");
includes(featureGuide, "example:");
includes(featureGuide, "nextStep:");
includes(featureGuide, "connectsTo:");
includes(featureGuide, "GSN means Global Support Network");
includes(featureGuide, "TrustSlip lets you share");
includes(featureGuide, "Demand Box helps people say what they need");
includes(featureGuide, "without GSN pretending it has checked a bank transfer");
includes(
  featureGuide,
  "A small clear step is easier to finish than a large promise with no plan"
);
includes(assistant, "resolveGsnMentorQuery");
includes(assistant, 'data-gsn-assistant-clarification="true"');
includes(assistant, "memberRole");
includes(appLayout, "memberRole={myClanRole || myRole");
includes(mentorKnowledge, "how i go take");
includes(mentorKnowledge, "post a short video");
includes(mentorKnowledge, "keep gsn on my phone");
includes(mentorKnowledge, "repair my");
includes(mentorKnowledge, "what can gsn do");
includes(mentorKnowledge, "isBroadCapabilityQuestion");
includes(mentorKnowledge, 'directFeatureResolution("meeting-organisation")');
includes(mentorKnowledge, 'directFeatureResolution("video-calls")');
includes(mentorKnowledge, "levenshtein");
excludes(assistant, "requestPersonalAssistantText");
includes(api, "/ai-assistance/personal-assistant-transcriptions");
excludes(assistant, "publishSpotlight");
excludes(assistant, "createTradeRecord");
excludes(assistant, "payment.claimed");
includes(shopSpotlightWorkflow, 'id="gsn-shop-reel"');
includes(shopControl, 'targetId === "gsn-shop-reel"');
includes(identity, 'params.get("action") === "share"');
includes(dashboard, "<DashboardCompactIdentityHero");
includes(dashboard, "{false ? (");

console.log(
  "Global personal assistant audit passed: the premium mentor card exposes three truthful primary paths while plain-language teaching, reviewed intent knowledge, ambiguity choices, Nigerian-English and typo tolerance, contextual deterministic routing, explicit confirmation, one voice/text composer, temporary task history, bounded voice transcription, and the movable edge-safe launcher are preserved."
);
