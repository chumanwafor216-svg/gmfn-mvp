/* global console, process */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(
  join(frontendRoot, "src", "components", "CommunityNoticeModal.tsx"),
  "utf8"
);

const checks = [
  ["unified composer marker", 'data-gsn-community-announcement-composer={isMarketNeedPulse ? "legacy-pulse" : "unified"}'],
  ["approved instruction", "Write or record your announcement. Tap the paperclip for more options."],
  ["paperclip control", 'debugId="community-notice-modal.attachment-toggle"'],
  ["microphone control", 'debugId="community-notice-modal.voice-start"'],
  ["continue control", 'debugId="community-notice-modal.continue"'],
  ["continue prepares only", "onClick={prepareComposer}"],
  ["explicit final post", 'debugId="community-notice-modal.post"'],
  ["60-second voice limit", "maxSeconds={60}"],
  ["in-box voice recorder", "embeddedComposer"],
  ["compact attachment menu", 'data-debug-id="community-notice-modal.attachment-menu"'],
  ["vivid outer neon hierarchy", 'authenticatedStaticNeonFrame("cyanViolet", "vivid")'],
  ["quiet writing-box neon", 'authenticatedStaticNeonAction("cyanViolet", "quiet")'],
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
  ["submitting blocks repeat taps", "busy ||\n    submitting;"],
  ["auto-growing composer", "composerTextareaRef.current"],
  ["bounded textarea growth", 'textarea.style.height = String(nextHeight) + "px";'],
  ["voice remains usable without transcription", "Voice note ready. It will stay attached as audio; no transcript is required."],
  ["clear posting state", "Posting your announcement. Please wait."],
  ["phone overflow guard", 'overflowX: "hidden"'],
  ["phone box sizing guard", 'boxSizing: "border-box"'],
  ["stable phone footer grid", 'gridTemplateColumns: "minmax(0, 0.82fr) minmax(0, 1.18fr)"'],
  ["sticky final footer", 'position: "sticky"'],
];

const failures = checks
  .filter(([, needle]) => !source.includes(needle))
  .map(([name, needle]) => `${name}: missing ${needle}`);

const continueHandler = source.match(
  /debugId="community-notice-modal\.continue"[\s\S]{0,500}?onClick=\{([^}]+)\}/
);
if (!continueHandler || continueHandler[1].includes("submitNotice")) {
  failures.push("continue control must not call submitNotice");
}

const finalPostHandler = source.match(
  /debugId="community-notice-modal\.post"[\s\S]{0,300}?onClick=\{([^}]+)\}/
);
if (!finalPostHandler || !finalPostHandler[1].includes("submitNotice")) {
  failures.push("final Post notice control must call submitNotice");
}

if (/\bEvent\s*<\/span>|\bLocation\s*<\/span>/.test(source)) {
  failures.push("unsupported standalone Event or Location attachment action was introduced");
}

if (failures.length) {
  console.error("Community announcement unified composer audit failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log("Community announcement unified composer audit passed.");
