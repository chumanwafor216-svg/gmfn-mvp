/* global console, process */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const findings = [];

function read(relativePath) {
  return readFileSync(join(frontendRoot, relativePath), "utf8");
}

function assertContains(file, pattern, message) {
  const text = read(file);
  if (!pattern.test(text)) {
    findings.push({ file, message });
  }
}

function assertNotContains(file, pattern, message) {
  const text = read(file);
  if (pattern.test(text)) {
    findings.push({ file, message });
  }
}

for (const manifest of ["public/manifest.json", "public/manifest.webmanifest"]) {
  assertContains(
    manifest,
    /"id": "\/"[\s\S]*?"start_url": "\/cover\?source=pwa"[\s\S]*?"scope": "\/"[\s\S]*?"display": "browser"[\s\S]*?"display_override": \["browser"\]/,
    "The pilot manifest must retain one identity, the canonical Cover start URL, and the deliberate browser-shortcut safety mode.",
  );
}

assertContains(
  "src/components/GsnInstallPrompt.tsx",
  /GSN_SHORTCUT_SETUP_SESSION_KEY[\s\S]*?GSN_CANONICAL_SHORTCUT_URL = "\/cover\?source=pwa"[\s\S]*?sessionStorage\?\.setItem[\s\S]*?window\.location\.assign\(GSN_CANONICAL_SHORTCUT_URL\)/,
  "Every non-Cover shortcut action must request setup and move to the canonical Cover URL before the browser creates an icon.",
);

assertContains(
  "src/components/GsnInstallPrompt.tsx",
  /surface === "cover"[\s\S]*?window\.location\.pathname === "\/cover"[\s\S]*?sessionStorage\?\.getItem\(GSN_SHORTCUT_SETUP_SESSION_KEY\)[\s\S]*?setManualOpen\(true\)/,
  "Cover must reopen the shared instructions after the canonical setup handoff without adding setup data to the saved URL.",
);

assertContains(
  "src/components/GsnInstallPrompt.tsx",
  /Install and create shortcut, Add to Home screen, or Add page to[\s\S]*?If Install is unavailable, choose Create shortcut[\s\S]*?Add to Desktop[\s\S]*?Do not open All Apps/,
  "Android guidance must cover common browser labels and explicitly direct people away from All Apps.",
);

assertContains(
  "src/components/GsnInstallPrompt.tsx",
  /data-gsn-shortcut-home-screen-handoff="true"[\s\S]*?Press Home now[\s\S]*?does not appear in All Apps[\s\S]*?Already have two GSN icons[\s\S]*?Removing a shortcut does not remove your GSN account/,
  "The post-Add handoff must explain home-screen placement and safe duplicate cleanup in plain language.",
);

assertNotContains(
  "src/components/GsnInstallPrompt.tsx",
  /promptGsnInstall/,
  "Pilot shortcut guidance must not reactivate the blocked native Android install prompt.",
);

if (findings.length > 0) {
  console.error("Android home-shortcut resilience audit failed:");
  findings.forEach((finding) => console.error(`- ${finding.file}: ${finding.message}`));
  process.exit(1);
}

console.log("Android home-shortcut resilience audit passed.");