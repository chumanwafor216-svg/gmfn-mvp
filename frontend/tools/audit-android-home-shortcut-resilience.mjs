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
  /GSN_SHORTCUT_RETURN_SESSION_KEY = "gsn\.shortcut\.returnTo"[\s\S]*?sessionStorage\?\.setItem\(GSN_SHORTCUT_RETURN_SESSION_KEY[\s\S]*?window\.location\.replace\("\/phone-shortcut\.html"\)/,
  "Android shortcut actions must unload React and open the lightweight phone setup page.",
);

assertContains(
  "public/phone-shortcut.html",
  /data-gsn-lightweight-shortcut-setup="true"[\s\S]*?This light page helps slower phones[\s\S]*?Install and create shortcut[\s\S]*?If Install is unavailable[\s\S]*?Create shortcut[\s\S]*?Add to Desktop/,
  "The static helper must explain the real Android labels without loading the React app.",
);

assertContains(
  "public/phone-shortcut.html",
  /canonicalUrl = "\/cover\?source=pwa"[\s\S]*?history\.replaceState\(null, "", canonicalUrl\)/,
  "The lightweight document must expose the canonical Cover URL before the browser creates a shortcut.",
);

assertContains(
  "src/components/GsnInstallPrompt.tsx",
  /Install and create shortcut, Add to Home screen, or Add page to[\s\S]*?If Install is unavailable, choose Create shortcut[\s\S]*?Add to Desktop[\s\S]*?Do not open All Apps/,
  "Android guidance must cover common browser labels and explicitly direct people away from All Apps.",
);

assertContains(
  "public/phone-shortcut.html",
  /data-gsn-shortcut-home-screen-handoff="true"[\s\S]*?press the phone Home button[\s\S]*?does not appear in All Apps[\s\S]*?Already have two GSN icons[\s\S]*?Removing a\s+shortcut does not remove your GSN account/,
  "The post-Add handoff must explain home-screen placement and safe duplicate cleanup in plain language.",
);

assertContains(
  "public/phone-shortcut.html",
  /Chrome slow or not responding[\s\S]*?Wait[\s\S]*?close[\s\S]*?unused browser tabs/,
  "The helper must include an honest recovery path for low-memory Android phones.",
);

assertContains(
  "public/sw.js",
  /gsn-pwa-shell-v22[\s\S]*?"\/phone-shortcut\.html"[\s\S]*?url\.pathname === "\/phone-shortcut\.html"[\s\S]*?cache: "no-store"/,
  "The lightweight helper must be cached separately and must never replace the offline Cover shell.",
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