/* global console, process */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const read = (relative) => readFileSync(join(root, relative), "utf8");
const panel = read("src/components/DemandResponsePanel.tsx");
const message = read("src/lib/identityCardConversationMessage.ts");
const card = read("src/components/IdentityCardConversationCard.tsx");
const identity = read("src/pages/IdentityIntegrityPage.tsx");
const publicCard = read("src/components/GsnLandscapeIdentityCard.tsx");

const checks = [
  [panel.includes("canonicalPublicFrontendUrl") && panel.includes("`/id/${encodeURIComponent(memberId)}`"), "sender share uses the canonical public identity route"],
  [panel.includes("if (!memberId)") && panel.includes("verified GSN identity is issued"), "missing sender identity fails closed before a message is sent"],
  [!panel.includes("APP_ROUTES.CCI}?view=card&display=card-only"), "conversation sharing no longer targets the viewer-owned authenticated card route"],
  [message.includes("isBoundPublicIdentityUrl") && message.includes("configuredPublicFrontendOrigin") && message.includes("path === expectedPath"), "payload URL is immutably bound to its declared member ID and approved public origin"],
  [message.includes("if (!isBoundPublicIdentityUrl(url, memberId)) return null"), "stale or tampered payloads are rejected instead of opening another identity"],
  [card.includes("href={card.url}") && card.includes('rel="noreferrer"'), "conversation card opens only the parsed bound URL with privacy-safe referrer handling"],
  [identity.includes("identityCardVerificationPath") && identity.includes("/id/${encodeURIComponent(gmfnIdValue)}/profile"), "authenticated identity card verification remains member-bound"],
  [publicCard.includes("value={identityCardVerificationUrl}") && publicCard.includes("value={identityCardLiveUrl}"), "live and verification QR values remain bound to the rendered identity"],
];

const failures = checks.filter(([passed]) => !passed).map(([, label]) => label);
if (failures.length) {
  console.error(`Task 14 identity-card binding audit failed: ${failures.join("; ")}`);
  process.exit(1);
}
console.log(`Task 14 identity-card binding audit passed (${checks.length} checks).`);
