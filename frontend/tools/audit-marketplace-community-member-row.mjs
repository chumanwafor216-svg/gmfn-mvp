/* global console, process */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = {
  page: "src/pages/MarketplacePage.tsx",
  section: "src/pages/marketplace/MarketplaceMembersSection.tsx",
  roster: "src/pages/marketplace/MarketplaceCommunityMembers.tsx",
  policy: "src/pages/CommunityConfirmationPolicyPage.tsx",
};
const source = Object.fromEntries(
  Object.entries(files).map(([key, file]) => [key, readFileSync(join(frontendRoot, file), "utf8")])
);
const failures = [];

function requirePattern(key, pattern, message) {
  if (!pattern.test(source[key])) failures.push(`${files[key]}: ${message}`);
}

function forbidPattern(key, pattern, message) {
  if (pattern.test(source[key])) failures.push(`${files[key]}: ${message}`);
}

requirePattern(
  "section",
  /<MarketplaceCommunityMembers[\s\S]*?memberRows=\{memberRows\}[\s\S]*?<div[\s\S]*?Find a shop or service/,
  "The compact member roster must remain above the existing shop directory without replacing it."
);
requirePattern(
  "roster",
  /Search name or GSN ID[\s\S]*?Confirm I know this member[\s\S]*?Ask this member to confirm me/,
  "The roster must keep search, bounded paging, and the two real confirmation handoffs."
);
requirePattern(
  "roster",
  /upper\.startsWith\("GSN-"\)[\s\S]*?upper\.startsWith\("GMFN-"\)/,
  "Existing GSN and GMFN member IDs must remain readable without a duplicate brand prefix."
);
requirePattern(
  "roster",
  /profileImageUrl[\s\S]*?initials\(row\.name\)/,
  "Member rows must use a real portrait or initials."
);
requirePattern(
  "roster",
  /Community admin[\s\S]*?Shop active[\s\S]*?Community member/,
  "Member rows must use truthful membership and shop labels."
);
requirePattern(
  "roster",
  /canManageCommunityConfirmation \?[\s\S]*?Request preferences and settings/,
  "Confirmation settings must stay manager-gated."
);
requirePattern(
  "roster",
  /member_witness_subject[\s\S]*?member_witness_action[\s\S]*?#member-witness/,
  "Confirmation links must carry the selected member and explicit action into the canonical policy route."
);
requirePattern(
  "policy",
  /memberWitnessRequestFocus = useMemo[\s\S]*?memberWitnessRecordFocus = useMemo[\s\S]*?memberWitnessAction === "record"[\s\S]*?memberWitnessFocus = memberWitnessRequestFocus \|\| memberWitnessRecordFocus/,
  "Record and request handoffs must both enter focused member-witness mode without changing one action into the other."
);
requirePattern(
  "policy",
  /memberWitnessRecordFocus[\s\S]*?Member Confirmation[\s\S]*?backLabel=\{[\s\S]*?Marketplace/,
  "A focused record handoff must identify the member-confirmation task and return to Marketplace instead of the manager workspace."
);
requirePattern(
  "policy",
  /memberWitnessRecordFocus[\s\S]*?APP_ROUTES\.MARKETPLACE[\s\S]*?#marketplace-members-shops/,
  "Focused member confirmation must return to the anchored Marketplace Members lane."
);
requirePattern(
  "policy",
  /data-gsn-member-confirmation-selected="true"[\s\S]*?Confirm I know this member[\s\S]*?data-gsn-member-confirmation-note="true"/,
  "Focused record mode must show the selected member, one explicit confirmation action, and keep the optional note collapsed."
);
requirePattern(
  "policy",
  /compactSimpleManagerFront =[\s\S]*?!memberWitnessFocus[\s\S]*?!verificationRequestFocus[\s\S]*?!advancedManagerMode[\s\S]*?if \(compactSimpleManagerFront\)[\s\S]*?data-gsn-community-confirmation-simple-manager="true"/,
  "The simple phone front must remain excluded from focused member confirmation landings and explicit advanced administration."
);
requirePattern(
  "page",
  /membershipRole: firstTruthy\([\s\S]*?profileImageUrl: firstTruthy\([\s\S]*?member\?\.profile_image_url/,
  "Marketplace must pass safe profile-image and role fields into the member roster."
);
requirePattern(
  "roster",
  /boxShadow:[\s\S]*?rgba\(35,218,255[\s\S]*?rgba\(199,54,255/,
  "The approved member roster must retain restrained static cyan-violet neon framing."
);
requirePattern(
  "page",
  /data-gsn-marketplace-front=\{isCompact && sectionsOpen\.members \? "stepped-back" : "active"\}[\s\S]*?hidden=\{isCompact && sectionsOpen\.members\}/,
  "The compact Members lane must replace the Marketplace front instead of being buried below it."
);
requirePattern(
  "section",
  /data-gsn-marketplace-member-focus=\{isCompact \? "true" : undefined\}[\s\S]*?<MarketplaceCommunityMembers[\s\S]*?<details[\s\S]*?data-gsn-marketplace-shop-directory="secondary"[\s\S]*?open=\{directoryOpen\}/,
  "Phone member focus must lead with the roster and keep the existing shop directory as a secondary disclosure."
);
requirePattern(
  "roster",
  /!selectedMember \?[\s\S]*?Search name or GSN ID[\s\S]*?selectedMember \?[\s\S]*?data-gsn-marketplace-member-detail="focused"/,
  "Selecting one member must replace the roster controls with one focused member panel."
);
requirePattern(
  "roster",
  /marketplace\.members\.member\.confirm-known" preserveOrigin=\{false\}[\s\S]*?marketplace\.members\.member\.ask-confirmation" preserveOrigin=\{false\}/,
  "Focused member handoffs must use their explicit anchored Marketplace return instead of a root-page origin."
);
forbidPattern(
  "roster",
  /Receiving|Paused|receiving_requests|member_opted_out/,
  "Marketplace must not invent or expose manager-protected confirmation availability."
);
forbidPattern(
  "roster",
  /animation:|@keyframes|setInterval/,
  "Member roster neon must remain static and non-flashing."
);

if (failures.length) {
  console.error("Marketplace community member-row audit failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log("Marketplace community member-row audit passed.");
