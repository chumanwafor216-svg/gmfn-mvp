/* global console, process */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = {
  component: "src/components/SimpleCommunityInviteCard.tsx",
  messaging: "src/lib/joinInviteMessaging.ts",
  community: "src/pages/CommunityHomePage.tsx",
  marketplace: "src/pages/MarketplacePage.tsx",
  marketplaceTools: "src/pages/marketplace/MarketplaceToolsSection.tsx",
};
const source = Object.fromEntries(
  Object.entries(files).map(([key, relativePath]) => [
    key,
    readFileSync(join(frontendRoot, relativePath), "utf8"),
  ])
);
const findings = [];

function assertContains(key, pattern, message) {
  if (pattern.test(source[key])) return;
  findings.push({ file: files[key], message });
}

function assertNotContains(key, pattern, message) {
  if (!pattern.test(source[key])) return;
  findings.push({ file: files[key], message });
}

assertContains(
  "component",
  /hero[\s\S]*?createClanInvite\(communityId\)[\s\S]*?getClanInviteLink\(communityId(?:,[\s\S]*?)?\)[\s\S]*?normalizedJoinInviteUrl\(response\)/,
  "The hero invite must create a sender-owned invite while other surfaces may load the reusable community invite."
);
assertContains(
  "component",
  /personalizedJoinInviteUrl\(link,[\s\S]*?inviterName: safeInviterName[\s\S]*?recipientName: safeRecipientName[\s\S]*?communityCode[\s\S]*?communityName/,
  "The simple invite must keep the signed-in inviter and typed recipient available for the human-readable message while the shared URL stays canonical."
);
assertContains(
  "messaging",
  /export function buildSimpleJoinInviteMessage[\s\S]*?Hi \$\{receiver\}, \$\{intro\}[\s\S]*?Open to join\.[\s\S]*?Open to request access\. Approval is required\.[\s\S]*?inviteLink[\s\S]*?\.join\("\\n"\)/,
  "All ordinary invite surfaces must share the same short greeting, next step, and link message contract."
);
assertContains(
  "component",
  /const message = buildSimpleJoinInviteMessage\([\s\S]*?inviteLink: linkToShare[\s\S]*?const shareText = buildSimpleJoinInviteMessage\([\s\S]*?shareJoinInviteWithBillboard\([\s\S]*?text: shareText,/,
  "Community Home native and clipboard sharing must both use the shared short invite copy."
);
assertContains(
  "component",
  /communityQrPolicyKey = "reviewed_access"[\s\S]*?qr_policy_key: communityQrPolicyKey/,
  "The shared Marketplace invite card must use the existing reviewed community QR policy."
);
assertContains(
  "component",
  /communityQrAdmissionModeRef\.current = nextAdmissionMode[\s\S]*?buildSimpleJoinInviteMessage\([\s\S]*?admissionMode[\s\S]*?Instant admission[\s\S]*?One QR for many people\.[\s\S]*?Scan to join immediately/,
  "The reusable Community QR must show and share the community's real instant-or-reviewed admission rule."
);
assertContains(
  "component",
  /<QRCodeSVG/,
  "The shared Marketplace invite card must render the existing community QR."
);
assertContains(
  "component",
  /Create community QR/,
  "The shared Marketplace invite card must make community QR creation obvious."
);
assertContains(
  "component",
  /Invite one person instead/,
  "The one-person invite must stay secondary to the community QR."
);

assertNotContains(
  "component",
  /Membership does not mean identity or financial verification|Community members will vote|A community admin will decide/,
  "The outbound invite must leave detailed verification and decision explanations on the join page."
);
assertNotContains(
  "component",
  /Invite to this community|Invite link ready|Invite link needs preparing/,
  "The simple invite card must not repeat its title or show passive ready-state explanation."
);
assertContains(
  "component",
  /debugId="simple-community-invite\.open"[\s\S]*?Invite[\s\S]*?Their name[\s\S]*?data-debug-id="simple-community-invite\.recipient-name"[\s\S]*?debugId="simple-community-invite\.send"[\s\S]*?Send invite/,
  "The hero invite must stay closed behind one compact Invite action, then ask only for the recipient name before Send invite."
);
assertContains(
  "component",
  /if \(hero\)[\s\S]*?<details[\s\S]*?<StableDisclosureSummary[\s\S]*?<input[\s\S]*?fontSize: 16/,
  "The hero invite recipient field must remain collapsed, stable, and phone-safe."
);
assertContains(
  "community",
  /data-debug-id="community-home\.identity-card"[\s\S]*?selectedCommunityMemberCount[\s\S]*?<SimpleCommunityInviteCard[\s\S]*?communityId=\{selectedClanId\}[\s\S]*?inviterName=\{hasHumanMemberName\(me\) \? resolveMemberName\(me\) : ""\}[\s\S]*?hero[\s\S]*?<\/section>[\s\S]*?id="community-home-bulletin"/,
  "Every selected Community Home must keep member count and one personalized invite action inside the identity hero before Bulletin."
);
assertContains(
  "marketplace",
  /id: "invite"[\s\S]*?label: "Invite people"[\s\S]*?keywords: \["invite", "join", "link", "bring", "people", "share"\]/,
  "Marketplace search must retain the Invite people action and invite-related keywords."
);
assertNotContains(
  "marketplace",
  /id: "invite"[\s\S]{0,420}?visible: false/,
  "Marketplace search must not hide the Invite people action."
);
assertContains(
  "marketplaceTools",
  /activeLinkCenterTool === "join"[\s\S]*?<SimpleCommunityInviteCard[\s\S]*?Personalise invite \(optional\)/,
  "Marketplace Invite Someone must show the simple card first and keep personalization optional."
);

assertContains(
  "marketplaceTools",
  /activeLinkCenterTool !== "repost" && !isCompact/,
  "Marketplace must keep the long public-link explanation off the compact phone surface."
);

if (findings.length > 0) {
  console.error("Simple community invite audit failed:");
  for (const finding of findings) {
    console.error(`- ${finding.file}: ${finding.message}`);
  }
  process.exit(1);
}

console.log("Simple community invite audit passed.");
