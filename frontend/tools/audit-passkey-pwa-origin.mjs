import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const indexHtml = fs.readFileSync(path.join(root, "index.html"), "utf8");
const publicLinks = fs.readFileSync(
  path.join(root, "src", "lib", "publicLinks.ts"),
  "utf8",
);

const legacyHost = "gmfn-frontend.onrender.com";
const brandedOrigin = "https://app.globalsupportnetwork.org";

for (const [source, expected, label] of [
  [indexHtml, legacyHost, "index early redirect legacy host"],
  [indexHtml, brandedOrigin, "index branded redirect target"],
  [publicLinks, legacyHost, "runtime suspended-host guard"],
  [publicLinks, brandedOrigin, "runtime branded origin"],
]) {
  if (!source.includes(expected)) {
    throw new Error(`Missing ${label}: ${expected}`);
  }
}

if (!/suspendedHosts\.indexOf\(window\.location\.hostname\.toLowerCase\(\)\)\s*===\s*-1/.test(indexHtml)) {
  throw new Error("The initial HTML does not guard the legacy host before React starts.");
}

console.log("Passkey/PWA origin guard passed: legacy home-screen launches redirect to the branded origin before WebAuthn availability is evaluated.");
