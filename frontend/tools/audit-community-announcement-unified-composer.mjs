/* global console, process */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const modalSource = readFileSync(
  join(frontendRoot, "src", "components", "CommunityNoticeModal.tsx"),
  "utf8"
);
const composerSource = readFileSync(
  join(frontendRoot, "src", "components", "UnifiedVoiceTextComposer.tsx"),
  "utf8"
);

const failures = [];

const modalChecks = [
  ["unified composer marker", 'data-gsn-community-announcement-composer={isMarketNeedPulse ? "legacy-pulse" : "unified"}'],
  ["approved instruction", "Write or record your announcement. Tap the paperclip for more options."],
  ["shared composer", "<UnifiedVoiceTextComposer"],
  ["composer debug prefix", 'debugPrefix="community-notice-modal"'],
  ["paperclip opens options", "onAttachmentToggle={() =>"],
  ["continue prepares only", "onContinue={prepareComposer}"],
  ["explicit final post", 'debugId="community-notice-modal.post"'],
  ["compact attachment menu", 'data-debug-id="community-notice-modal.attachment-menu"'],
  ["vivid outer neon hierarchy", 'authenticatedStaticNeonFrame("cyanViolet", "vivid")'],
  ["colour-coded attachment palette", "const attachmentOptionPalette"],
  ["active-only publish glow", "style={blocked ? undefined : postButtonStyle}"],
  ["photo and video option", "Photo / video"],
  ["document option", ">Document<"],
  ["choice poll option", ">Choice poll<"],
  ["availability option", ">Ask availability<"],
  ["duration option", ">Board duration<"],
  ["public QR option", ">Public QR<"],
  ["notice settings option", ">Notice settings<"],
  ["existing public-link option", ">Public link<"],
  ["poll audience preserved", 'debugId="community-notice-modal.poll-audience.public-link"'],
  ["public poll enables QR", "setPublicQrEnabled(true);"],
  ["expiry policies preserved", '<option value="standard">Normal - 7 days</option>'],
  ["long text preserved", ">Attach longer text<"],
  ["synchronous submit guard", "if (blocked || submitInFlightRef.current) return;"],
  ["synchronous submit lock", "submitInFlightRef.current = true;"],
  ["clear posting state", "Posting your announcement. Please wait."],
  ["phone overflow guard", 'overflowX: "hidden"'],
  ["phone box sizing guard", 'boxSizing: "border-box"'],
  ["stable phone footer grid", 'gridTemplateColumns: "minmax(0, 0.82fr) minmax(0, 1.18fr)"'],
  ["sticky final footer", 'position: "sticky"'],
];

const composerChecks = [
  ["one text and voice box", 'data-gsn-unified-voice-text-composer="true"'],
  ["paperclip control", ".attachment-toggle"],
  ["microphone control", ".voice-start"],
  ["continue control", ".continue"],
  ["bounded 60-second voice limit", "maxSeconds = 60"],
  ["recorder receives voice limit", "maxSeconds={maxSeconds}"],
  ["in-box voice recorder", "embeddedComposer"],
  ["quiet writing-box neon", "0 0 0 2px rgba(77,214,255,0.10)"],
  ["auto-growing composer", "textareaRef.current"],
  ["bounded textarea growth", /textarea\.style\.height = .*nextHeight.*px/],
  ["voice remains usable without transcription", "Voice message ready."],
  ["continue invokes only its callback", "onClick={onContinue}"],
];

for (const [name, needle] of modalChecks) {
  if (!modalSource.includes(needle)) failures.push(name + ": missing " + needle);
}

for (const [name, expected] of composerChecks) {
  const present = expected instanceof RegExp
    ? expected.test(composerSource)
    : composerSource.includes(expected);
  if (!present) failures.push(name + ": missing " + expected);
}

const finalPostHandler = modalSource.match(
  /debugId="community-notice-modal\.post"[\s\S]{0,300}?onClick=\{([^}]+)\}/
);
if (!finalPostHandler || !finalPostHandler[1].includes("submitNotice")) {
  failures.push("final Post notice control must call submitNotice");
}

if (/onContinue=\{submitNotice\}/.test(modalSource)) {
  failures.push("continue control must not call submitNotice");
}

if (/\bEvent\s*<\/span>|\bLocation\s*<\/span>/.test(modalSource)) {
  failures.push("unsupported standalone Event or Location attachment action was introduced");
}

if (failures.length) {
  console.error("Community announcement unified composer audit failed:");
  for (const failure of failures) console.error("- " + failure);
  process.exit(1);
}

console.log("Community announcement unified composer audit passed.");