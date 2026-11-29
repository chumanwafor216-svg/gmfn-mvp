/* global console, process */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const shopControlFile = "src/pages/ShopControlPage.tsx";
const shopControlSpotlightWorkflowFile =
  "src/pages/shopControl/ShopControlSpotlightWorkflow.tsx";
const appLayoutFile = "src/layout/AppLayout.tsx";
const stableButtonFile = "src/components/StableButton.tsx";
const ownerShopHandlesFile = "src/lib/ownerShopHandles.ts";
const shopControlPageSource = readFileSync(
  join(frontendRoot, shopControlFile),
  "utf8"
);
const shopControlSpotlightWorkflowSource = readFileSync(
  join(frontendRoot, shopControlSpotlightWorkflowFile),
  "utf8"
);
const shopControlSource = shopControlPageSource.replace(
  /<ShopControlSpotlightWorkflow[\s\S]*?\/>/,
  shopControlSpotlightWorkflowSource
);
const appLayoutSource = readFileSync(join(frontendRoot, appLayoutFile), "utf8");
const stableButtonSource = readFileSync(
  join(frontendRoot, stableButtonFile),
  "utf8"
);
const ownerShopHandlesSource = readFileSync(
  join(frontendRoot, ownerShopHandlesFile),
  "utf8"
);
const findings = [];

const expectedSourceActions = {
  PrimaryButton: 14,
  SecondaryButton: 26,
  SubtleButton: 3,
  StableButton: 7,
  StableCtaLink: 13,
  total: 63,
};
const expectedNativeFieldCount = 34;
const expectedFileInputActionRoots = 4;
const expectedMobileTaskShellBreakdown = {
  top: 2,
  drawer: 5,
  pageTools: 8,
  bottom: 5,
};
const expectedMobileTaskShellActions = Object.values(
  expectedMobileTaskShellBreakdown
).reduce((sum, count) => sum + count, 0);
const expectedWholeRouteActionRoots =
  expectedSourceActions.total +
  expectedFileInputActionRoots +
  expectedMobileTaskShellActions;

function lineAt(source, index) {
  return source.slice(0, index).split(/\r?\n/).length;
}

function debugIdFrom(block) {
  return (
    block.match(/debugId="([^"]+)"/)?.[1] ||
    block.match(/debugId=\{`([^`]+)`\}/)?.[1] ||
    block.match(/debugId=\{([^}]+)\}/)?.[1] ||
    ""
  ).replace(/\s+/g, " ");
}

const allowedDataDrivenShopControlDebugIds = new Set([
  "ownerPrimaryAction.debugId",
  "card.debugId",
  "tool.debugId",
  "shop-control.paid-services.${service.key}",
]);

function assertShopContains(
  pattern,
  message,
  text = "Expected Shop Control pattern was not found."
) {
  if (pattern.test(shopControlSource)) return;
  findings.push({
    file: shopControlFile,
    line: 1,
    message,
    text,
  });
}

function assertShopDoesNotContain(
  pattern,
  message,
  text = "Unexpected Shop Control pattern was found."
) {
  const index = shopControlSource.search(pattern);
  if (index === -1) return;
  findings.push({
    file: shopControlFile,
    line: lineAt(shopControlSource, index),
    message,
    text,
  });
}

function assertLayoutContains(
  pattern,
  message,
  text = "Expected Shop Control app-shell pattern was not found."
) {
  if (pattern.test(appLayoutSource)) return;
  findings.push({
    file: appLayoutFile,
    line: 1,
    message,
    text,
  });
}

function assertStableButtonContains(
  pattern,
  message,
  text = "Expected StableButton system-level pattern was not found."
) {
  if (pattern.test(stableButtonSource)) return;
  findings.push({
    file: stableButtonFile,
    line: 1,
    message,
    text,
  });
}

function assertOwnerShopHandlesContains(
  pattern,
  message,
  text = "Expected owner shop handle registry pattern was not found."
) {
  if (pattern.test(ownerShopHandlesSource)) return;
  findings.push({
    file: ownerShopHandlesFile,
    line: 1,
    message,
    text,
  });
}

const actionPattern =
  /<(PrimaryButton|SecondaryButton|SubtleButton|StableButton|StableCtaLink)\b[\s\S]*?(?:\/>|<\/\1>)/g;
const actions = [];
let match;

while ((match = actionPattern.exec(shopControlSource))) {
  const block = match[0];
  actions.push({
    tag: match[1],
    id: debugIdFrom(block),
    line: lineAt(shopControlSource, match.index),
    block,
  });
}

const sourceCounts = {
  PrimaryButton: actions.filter((action) => action.tag === "PrimaryButton")
    .length,
  SecondaryButton: actions.filter((action) => action.tag === "SecondaryButton")
    .length,
  SubtleButton: actions.filter((action) => action.tag === "SubtleButton")
    .length,
  StableButton: actions.filter((action) => action.tag === "StableButton")
    .length,
  StableCtaLink: actions.filter((action) => action.tag === "StableCtaLink")
    .length,
};
sourceCounts.total = Object.values(sourceCounts).reduce(
  (sum, count) => sum + count,
  0
);

for (const [key, value] of Object.entries(expectedSourceActions)) {
  if (sourceCounts[key] === value) continue;
  findings.push({
    file: shopControlFile,
    line: 1,
    message: `Shop Control ${key} source action inventory changed from ${value} to ${sourceCounts[key]}. Re-audit the new or removed controls on phone before accepting this baseline.`,
    text: actions
      .map((action) => `${action.line}:${action.id || "missing-debugId"}`)
      .join(", "),
  });
}

const nativeFields = [];
const nativeFieldPattern = /<(input|select|textarea)\b/g;
while ((match = nativeFieldPattern.exec(shopControlSource))) {
  nativeFields.push({
    line: lineAt(shopControlSource, match.index),
    type: match[1],
  });
}

if (nativeFields.length !== expectedNativeFieldCount) {
  findings.push({
    file: shopControlFile,
    line: 1,
    message: `Shop Control native field inventory changed from ${expectedNativeFieldCount} to ${nativeFields.length}. Re-audit every input/select/textarea as a mobile tap or typing surface before accepting this baseline.`,
    text: nativeFields.map((field) => `${field.line}:${field.type}`).join(", "),
  });
}

for (const action of actions) {
  if (!action.id) {
    findings.push({
      file: shopControlFile,
      line: action.line,
      message: "Every Shop Control stable action must carry a debugId.",
      text: action.block.replace(/\s+/g, " ").slice(0, 220),
    });
  }

  if (!/^shop-control\./.test(action.id) && !allowedDataDrivenShopControlDebugIds.has(action.id)) {
    findings.push({
      file: shopControlFile,
      line: action.line,
      message: "Shop Control page actions must stay in the shop-control debug namespace.",
      text: action.id || action.block.replace(/\s+/g, " ").slice(0, 220),
    });
  }

}

const expectedActionOrder = [
  "shop-control.spotlight.setup.continue",
  "shop-control.spotlight.setup.cancel",
  "shop-control.spotlight.media.image",
  "shop-control.spotlight.media.video",
  "shop-control.spotlight.add-product",
  "shop-control.spotlight.upload.preview",
  "shop-control.spotlight.upload.cancel",
  "shop-control.spotlight.preview.publish",
  "shop-control.spotlight.preview.back",
  "shop-control.reel.share-video",
  "shop-control.reel.download",
  "shop-control.reel.choose-picture",
  "shop-control.reel.choose-video",
  "shop-control.reel.create-from-picture",
  "shop-control.reel.create-from-video",
  "ownerPrimaryAction.debugId",
  "card.debugId",
  "tool.debugId",
  "shop-control.vault.pay-1-slot",
  "shop-control.vault.pay-2-slots",
  "shop-control.vault.manage-offers",
  "shop-control.vault.create-link",
  "shop-control.verify.pay",
  "shop-control.verify.trust-slip",
  "shop-control.verify.public",
  "shop-control.subscription.open",
  "shop-control.subscription.publisher",
  "shop-control.package.extra-members",
  "shop-control.package.rosca-cycle",
  "shop-control.package.meeting-pack",
  "shop-control.rosca.start-cycle",
  "shop-control.rosca.record-payout",
  "shop-control.meeting.create-reminder",
  "shop-control.meeting.share-whatsapp",
  "shop-control.meeting.open-attendance",
  "shop-control.meeting.copy-attendance-link",
  "shop-control.meeting.record-attendance",
  "shop-control.meeting.bluetooth-check",
  "shop-control.meeting.record-summary",
  "shop-control.details.save",
  "shop-control.details.manage-products",
  "shop-control.analytics-panel.${panel.key}",
  "shop-control.opportunity-engine.panel.${panel.key}",
  "shop-control.vault-layer.manage-offers",
  "shop-control.vault-layer.create-link",
  "shop-control.vault-link.${item.id}.copy",
  "shop-control.vault-link.${item.id}.open",
  "shop-control.vault-link.${item.id}.extend",
  "shop-control.vault-link.${item.id}.revoke",
];
let cursor = -1;

for (const debugId of expectedActionOrder) {
  const next = shopControlSource.indexOf(debugId, cursor + 1);
  if (next === -1) {
    findings.push({
      file: shopControlFile,
      line: 1,
      message:
        "Shop Control front-to-inner action inventory is missing an expected action.",
      text: debugId,
    });
    continue;
  }

  if (next < cursor) {
    findings.push({
      file: shopControlFile,
      line: lineAt(shopControlSource, next),
      message:
        "Shop Control front-to-inner action order changed. Re-audit phone button flow before accepting this reorder.",
      text: debugId,
    });
  }

  cursor = next;
}

const rawActionPattern = /<(button|a|summary)\b|role="button"/g;
while ((match = rawActionPattern.exec(shopControlSource))) {
  findings.push({
    file: shopControlFile,
    line: lineAt(shopControlSource, match.index),
    message:
      "Shop Control must not bypass shared stable primitives with raw button, anchor, summary, or role=button controls.",
    text: shopControlSource
      .slice(match.index, match.index + 160)
      .replace(/\s+/g, " "),
  });
}

const fileInputActionRoots = [];
const fileInputPattern = /<input\b[\s\S]*?type="file"[\s\S]*?\/>/g;
while ((match = fileInputPattern.exec(shopControlSource))) {
  const block = match[0];
  if (/data-gmfn-action-root="true"/.test(block)) {
    fileInputActionRoots.push({
      line: lineAt(shopControlSource, match.index),
      id: block.match(/data-cta-id="([^"]+)"/)?.[1] || "",
      block,
    });
  }
}

if (fileInputActionRoots.length !== expectedFileInputActionRoots) {
  findings.push({
    file: shopControlFile,
    line: 1,
    message: `Shop Control file-input action-root inventory changed from ${expectedFileInputActionRoots} to ${fileInputActionRoots.length}. Re-audit upload tap handling before accepting this baseline.`,
    text: fileInputActionRoots
      .map((field) => `${field.line}:${field.id || "missing-data-cta-id"}`)
      .join(", "),
  });
}

const expectedFileInputIds = [
  "shop-control.spotlight.image-file",
  "shop-control.spotlight.video-file",
  "shop-control.reel.image-file",
  "shop-control.reel.video-file",
];
for (const expectedId of expectedFileInputIds) {
  if (fileInputActionRoots.some((field) => field.id === expectedId)) continue;
  findings.push({
    file: shopControlFile,
    line: 1,
    message:
      "Shop Control spotlight upload fields must keep stable data-cta-id values.",
    text: expectedId,
  });
}

const allActionRootMarkers =
  shopControlSource.match(/data-gmfn-action-root|data-cta-id/g)?.length || 0;
if (allActionRootMarkers !== expectedFileInputActionRoots * 2) {
  findings.push({
    file: shopControlFile,
    line: 1,
    message:
      "Shop Control data-gmfn-action-root/data-cta-id markers must stay limited to the three audited file-upload controls.",
    text: `Found ${allActionRootMarkers} action-root marker attributes.`,
  });
}

assertShopContains(
  /const ShopControlSpotlightWorkflow = React\.lazy\(\(\) => import\("\.\/shopControl\/ShopControlSpotlightWorkflow"\)\);[\s\S]*?const spotlightWorkflowSection = spotlightOpen \? \([\s\S]*?<React\.Suspense[\s\S]*?handleCreateSpotlight/,
  "Shop Control must lazy-load the Spotlight workflow only after the publisher lane opens while keeping publish state in the parent."
);

assertShopContains(
  /const ownerPrimaryAction = useMemo\(\(\) => \{[\s\S]*?label: "Set up shop"[\s\S]*?debugId: "shop-control\.orientation\.primary\.setup"[\s\S]*?label: "Add a shop item"[\s\S]*?debugId: "shop-control\.orientation\.primary\.products"[\s\S]*?return null;/,
  "Shop Control owner overview must use primary guidance only while shop setup or the first item is incomplete."
);

assertShopContains(
  /const ownerOrientationCards = \[[\s\S]*?label: "Your public shop"[\s\S]*?debugId: "shop-control\.orientation\.public-shop"[\s\S]*?label: "Manage shop items"[\s\S]*?debugId: "shop-control\.orientation\.products"[\s\S]*?label: "Promote your shop"[\s\S]*?Free Spotlight\.[\s\S]*?debugId: "shop-control\.orientation\.spotlight"[\s\S]*?label: "Shop activity"[\s\S]*?debugId: "shop-control\.orientation\.analytics"[\s\S]*?label: "Shop update"[\s\S]*?value: "Write a short message"[\s\S]*?debugId: "shop-control\.orientation\.diary"/,
  "Shop Control overview must expose the five owner routes with direct member wording and must not invent a Diary count from shop-item data."
);

assertShopContains(
  /const progressiveOwnerTools = \[[\s\S]*?debugId: "shop-control\.more\.details"[\s\S]*?debugId: "shop-control\.more\.paid-services"/,
  "Shop Control must keep shop settings and one unified Paid services gateway behind progressive disclosure."
);

assertShopContains(
  /activeOwnerLayer === "overview"[\s\S]*?<div style=\{\{ \.\.\.sectionLabel\(\), color: "#F6D77A" \}\}>My Shop<\/div>[\s\S]*?Manage what customers see and choose what to do next\.[\s\S]*?ownerPrimaryAction \? \([\s\S]*?Your next step[\s\S]*?debugId=\{ownerPrimaryAction\.debugId\}[\s\S]*?debugId=\{card\.debugId\}[\s\S]*?<StableDisclosureSummary[\s\S]*?debugId="shop-control\.more-tools\.toggle"[\s\S]*?Paid services & shop settings[\s\S]*?Shop details · subscriptions · paid options[\s\S]*?debugId=\{tool\.debugId\}/,
  "Shop Control first view must reserve next-step guidance for incomplete setup, keep five compact routes, and group paid services behind one disclosure."
);

assertShopContains(
  /const paidServiceCatalog = \[[\s\S]*?label: "Paid Spotlight"[\s\S]*?label: "Private Vault"[\s\S]*?label: "Merchant verification"[\s\S]*?label: "Promote in another community"[\s\S]*?label: "Community Domain"[\s\S]*?status: "Pilot: no payment now"[\s\S]*?label: "Additional trade records"[\s\S]*?status: "Paid upgrade planned"[\s\S]*?label: "Advanced Shop Analytics & AI"[\s\S]*?data-paid-services-catalog="true"[\s\S]*?debugId=\{`shop-control\.paid-services\.\$\{service\.key\}`\}/,
  "Paid services must omit retired shop-space payments while keeping live options and planned upgrades truthful."
);

assertShopDoesNotContain(
  /const shopDiaryStatusLabel = occupiedPublicProductSlotCount/,
  "Shop Control must not present the public-product count as the Shop Diary status."
);

assertShopContains(
  /activeOwnerLayer === "shop-details"[\s\S]*?Change what customers see[\s\S]*?Shop name[\s\S]*?WhatsApp number[\s\S]*?inputMode="tel"[\s\S]*?What do you sell\? \(optional\)[\s\S]*?data-shop-details-options="true"[\s\S]*?debugId="shop-control\.details\.more-contact"[\s\S]*?More contact options \(optional\)[\s\S]*?Telegram username[\s\S]*?debugId="shop-control\.details\.save"[\s\S]*?Save changes[\s\S]*?shopRecordReady \? \([\s\S]*?debugId="shop-control\.details\.manage-products"[\s\S]*?Manage shop items[\s\S]*?Save your shop first\./,
  "Shop Details must keep name, WhatsApp and description first, hide Telegram behind one optional disclosure, and withhold product management until the shop exists."
);

assertShopDoesNotContain(
  /Shop billboard details saved on the system\./,
  "Shop Details success feedback must not expose billboard or system implementation language."
);

assertShopDoesNotContain(
  /shopHeroShortcuts|SHOP_CONTROL_SHORTCUTS|shop-control\.hero-shortcut/,
  "Shop Control overview must not retain the old dashboard-style hero shortcut launcher."
);

assertOwnerShopHandlesContains(
  /id: "community-package"[\s\S]*?label: "Community Services"[\s\S]*?detail: "Extra member places, ROSCA, and meeting support"[\s\S]*?SHOP_CONTROL_SHORTCUTS[\s\S]*?id: "community-package"[\s\S]*?label: "Community services"/,
  "Shared owner-shop handles must present current Community Services while keeping the legacy community-package id and route contract."
);

assertOwnerShopHandlesContains(
  /function ownerShopLayerForTarget\(targetId: string\):[\s\S]*?normalized\.includes\("gallery"\)[\s\S]*?return "products";[\s\S]*?normalized\.includes\("package"\)[\s\S]*?return "paid-tools";/,
  "Shop Control hash routing must open gallery/diary links on the products layer and package links on the paid-tools package layer."
);

assertOwnerShopHandlesContains(
  /normalized\.includes\("merchant"\)[\s\S]*?normalized\.includes\("verify"\)[\s\S]*?normalized\.includes\("release"\)[\s\S]*?return "paid-tools";[\s\S]*?normalized\.includes\("spotlight"\)/,
  "Shop Control hash routing must open Merchant Release hashes on the paid-tools layer where the rail is rendered."
);

assertShopContains(
  /function isMerchantReleaseControlTarget[\s\S]*?OWNER_SHOP_HASHES\.merchantRelease[\s\S]*?normalized\.includes\("merchant"\)[\s\S]*?normalized\.includes\("verify"\)[\s\S]*?normalized\.includes\("release"\)[\s\S]*?const merchantReleaseHashFocused = useMemo[\s\S]*?isMerchantReleaseControlTarget\(decodeURIComponent\(rawTargetId\)\)/,
  "Shop Control must detect Merchant Release hash focus from either hash or section query."
);

assertShopContains(
  /communityPackageTaskFocused[\s\S]*?merchantReleaseHashFocused[\s\S]*?"Merchant Release Rail"[\s\S]*?"Optional paid tools"[\s\S]*?This is a paid verification and release-evidence activity[\s\S]*?!communityPackageTaskFocused \? \([\s\S]*?order: merchantReleaseHashFocused \? 2 : 0[\s\S]*?id="shop-control-merchant-release-rail"[\s\S]*?order: merchantReleaseHashFocused \? 1 : 0/,
  "Merchant Release hash focus must lead with the Merchant Release rail instead of only showing the generic optional paid tools page."
);

assertShopContains(
  /setActiveOwnerLayer\(ownerShopLayerForTarget\(targetId\)\)/,
  "Shop Control must use the shared ownerShopLayerForTarget hash router."
);


  assertShopContains(
    /data-spotlight-owner-frame="rich-live"[\s\S]*?<SpotlightMediaFrame[\s\S]*?audioUnlockLabel="Sound on"[\s\S]*?debugId="shop-control\.spotlight\.live\.preview-shop"[\s\S]*?debugId="shop-control\.spotlight\.live\.correct"[\s\S]*?Correct wording or media[\s\S]*?debugId="shop-control\.spotlight\.live\.take-down"[\s\S]*?Permanently withdraw/,
    "Shop Control must keep the rich owner-facing live Spotlight frame with public preview and the approved correction/permanent-withdrawal actions."
  );
assertShopContains(
  /Show customers your item first\.[\s\S]*?A picture or short video helps customers understand the item faster\.[\s\S]*?data-spotlight-compact-composer="media-first"[\s\S]*?debugId="shop-control\.spotlight\.media\.image"[\s\S]*?Add picture[\s\S]*?debugId="shop-control\.spotlight\.media\.video"[\s\S]*?Add video[\s\S]*?id="shop-control-spotlight-image-file"[\s\S]*?data-cta-id="shop-control\.spotlight\.image-file"[\s\S]*?id="shop-control-spotlight-video-file"[\s\S]*?data-cta-id="shop-control\.spotlight\.video-file"[\s\S]*?What are you selling\?[\s\S]*?How should customers contact you\?/,
  "Shop Control free Spotlight must keep one plain-language media-first flow with item, media, bounded coaching, description and customer-next-step guidance."
);
assertShopContains(
  /data-spotlight-video-options[\s\S]*?debugId="shop-control\.spotlight\.video-options"[\s\S]*?Improve my video automatically[\s\S]*?Short · 5 seconds[\s\S]*?Full · 10 seconds[\s\S]*?<VideoSoundEditor/,
  "Shop Control video options must remain collapsed, optional and bounded to five/ten seconds while retaining shared sound controls."
);
assertShopContains(
  /data-gsn-shop-reel="free-pilot"[\s\S]*?GSN Shop Reel[\s\S]*?Free pilot[\s\S]*?Create your Shop Reel[\s\S]*?keeps your real shop content[\s\S]*?approved My GSN Shop entrance closes every Reel[\s\S]*?optional sound is used only with your permission[\s\S]*?data-shop-reel-standard-frame="true"[\s\S]*?autoPlayVideo=\{false\}[\s\S]*?mutedVideo[\s\S]*?showAudioUnlock[\s\S]*?debugId="shop-control\.reel\.share-video"[\s\S]*?Share Reel from phone[\s\S]*?buttonLabel="Choose link channel"[\s\S]*?debugId="shop-control\.reel\.download"[\s\S]*?Ready: owner content \+ approved shop entrance \+ link to this shop[\s\S]*?debugId="shop-control\.reel\.choose-picture"[\s\S]*?debugId="shop-control\.reel\.choose-video"[\s\S]*?data-reel-picture-length="true"[\s\S]*?debugIdPrefix="shop-control\.reel\.picture-sound"[\s\S]*?silentSource[\s\S]*?debugId="shop-control\.reel\.create-from-picture"[\s\S]*?data-reel-video-length="true"[\s\S]*?debugIdPrefix="shop-control\.reel\.video-sound"[\s\S]*?debugId="shop-control\.reel\.create-from-video"[\s\S]*?What this pilot does[\s\S]*?keep, mix or replace its sound[\s\S]*?real shop content remains primary[\s\S]*?does not auto-post or autoplay sound[\s\S]*?use Vault content/,
  "Free Spotlight must keep owner media primary, close the concise GSN Shop Reel with the approved entrance, reuse the existing picture/video and authorised-sound engines, retain muted owner-unlocked preview and explicit sharing, and state the production boundary truthfully."
);
assertShopContains(
  /async function shareShopReelVideo\(\)[\s\S]*?navigator\.share[\s\S]*?navigator\.canShare[\s\S]*?files: \[file\][\s\S]*?shareTargetForChannel[\s\S]*?buildPublicShareText/,
  "GSN Shop Reel file sharing must use the explicit phone share sheet and retain the attributed public-shop link."
);
assertShopContains(
  /const shopReelSocialMessage = `[\s\S]*?Browse the shop and current Spotlight\.[\s\S]*?GSN Demand Box[\s\S]*?TrustSlip separately/,
  "The concise Reel card must keep Demand Box and separately checked TrustSlip language in the outward share caption rather than exposing it as permanent card copy."
);
assertShopContains(
  /data-shop-reel-source-picker="true"[\s\S]*?debugId="shop-control\.reel\.choose-picture"[\s\S]*?debugId="shop-control\.reel\.choose-video"[\s\S]*?id="shop-control-reel-image-file"[\s\S]*?data-cta-id="shop-control\.reel\.image-file"[\s\S]*?handleSpotlightImagePicked[\s\S]*?id="shop-control-reel-video-file"[\s\S]*?data-cta-id="shop-control\.reel\.video-file"[\s\S]*?handleSpotlightVideoPicked/,
  "The GSN Shop Reel card must reuse both existing Spotlight media-preparation engines directly without adding another uploader or media contract."
);
assertShopContains(
  /const ownerPublicShopReelUrl = ownerShopGsnId[\s\S]*?publicShopShareUrl[\s\S]*?"gsn_share"[\s\S]*?"shop_reel"[\s\S]*?"utm_source"[\s\S]*?"gsn_shop_reel"[\s\S]*?const ownerPublicShopReelSocialPreviewUrl = ownerShopGsnId[\s\S]*?publicShopSocialPreviewUrl/,
  "GSN Shop Reel links must retain distinct Reel attribution while reusing the canonical public-shop and social-preview routes."
);
assertShopContains(
  /async function openSpotlightReview\(\)[\s\S]*?prepareSpotlightNaturalFinish\(\)[\s\S]*?setSpotlightFlowStep\("preview"\)[\s\S]*?Check before publishing[\s\S]*?debugId="shop-control\.spotlight\.preview\.publish"[\s\S]*?Publish now/,
  "Automatic video improvement must complete before the required review and explicit Publish now action."
);

assertShopContains(
  /setSpotlightImageFile\(prepared\.file\);\s*setSpotlightPublishFeedback\(null\);\s*if \(prepared\.message\)/,
  "Picking a Spotlight picture must keep the owner in the simple publisher until they tap Preview."
);

assertShopContains(
  /async function handleSpotlightVideoPicked\(file: File \| null\)[\s\S]*?setSpotlightVideoFile\(prepared\.file\);\s*setSpotlightVideoDurationSeconds\(prepared\.durationSeconds \?\? null\);\s*setSpotlightPublishFeedback\(null\);(?:(?!setSpotlightFlowStep\("preview"\))[\s\S])*?async function prepareSpotlightNaturalFinish/,
  "Picking a Spotlight video must keep the owner in the simple publisher until they tap Preview."
);
assertShopContains(
  /function inputStyle\(\): React\.CSSProperties \{[\s\S]*?minHeight: 48,[\s\S]*?fontFamily: "inherit",[\s\S]*?fontSize: 16,[\s\S]*?lineHeight: 1\.35,[\s\S]*?appearance: "none",[\s\S]*?WebkitAppearance: "none",[\s\S]*?touchAction: "manipulation",[\s\S]*?overflowAnchor: "none"/,
  "Shop Control native text fields must keep a system-level stable mobile input style to prevent browser focus zoom and tap jump."
);

assertShopContains(
  /function textAreaStyle\(\): React\.CSSProperties \{[\s\S]*?\.\.\.inputStyle\(\),[\s\S]*?minHeight: 96,[\s\S]*?resize: "none",[\s\S]*?overflow: "auto",[\s\S]*?lineHeight: 1\.45/,
  "Shop Control textareas must keep fixed resize behavior so the shop details card does not move under touch."
);

assertShopContains(
  /ShopTrafficSourceVisualPanel[\s\S]*?Where your attention came from[\s\S]*?Spotlight[\s\S]*?Shop gallery[\s\S]*?Product card[\s\S]*?The attention journey[\s\S]*?Try a simple 7-day experiment[\s\S]*?Attention is not a sale/,
  "Shop Control traffic sources must keep the picture-led attention-source summary."
);
assertShopContains(
  /function ShopEconomicEngineVisualPanel[\s\S]*?Shop & Marketplace[\s\S]*?Spotlight[\s\S]*?DemandBox[\s\S]*?Community context[\s\S]*?Trade evidence[\s\S]*?Trust layer/,
  "Shop Control Opportunity Engine must keep the picture-led GSN Economic Engine overview."
);
assertShopContains(
  /function ShopEconomicEngineVisualPanel[\s\S]*?Economic overview[\s\S]*?GSN[\s\S]*?Economic Engine[\s\S]*?Next evidence[\s\S]*?GSN shows recorded evidence/,
  "Shop Control Opportunity Engine must keep the recorded-evidence boundary on the GSN Economic Engine overview."
);
assertShopContains(
  /function ShopEconomicEngineVisualPanel[\s\S]*?compactWorkingNow[\s\S]*?title: "Shop"[\s\S]*?title: "Community"[\s\S]*?Evidence only: not sales, payment, delivery or trust proof/,
  "Shop Control Economic overview must keep a compact mobile layout with short labels and one boundary line."
);
assertShopDoesNotContain(
  /marginLeft: -46|marginRight: -46|width: "calc\(100% \+ 92px\)"/,
  "Shop Control compact visual panels must not overhang their parent container on phone.",
  "Remove negative side margins and oversized calc widths from compact Advanced Analytics panels."
);
assertShopContains(
  /<ShopEconomicEngineVisualPanel[\s\S]*?liveSignalCount=\{opportunityEngineLiveSignalCount\}[\s\S]*?demandOpenCount=\{openDemandSignalCount\}[\s\S]*?trustRecordsReady=\{tradeOutcomeReleasedRecords > 0\}/,
  "Shop Control Opportunity Engine must wire the GSN Economic Engine overview to live shop signals."
);
assertShopContains(
  /function ShopOpportunityLensesVisualPanel[\s\S]*?Economic demand[\s\S]*?Social movement[\s\S]*?Trust and safety[\s\S]*?Operations[\s\S]*?Governance and outside context[\s\S]*?Opportunity lenses[\s\S]*?Read local signals[\s\S]*?Local evidence only/,
  "Shop Control Opportunity Engine must keep the picture-led Opportunity lenses view."
);
assertShopContains(
  /function ShopOpportunityLensesVisualPanel[\s\S]*?compactLenses[\s\S]*?title: "Demand"[\s\S]*?title: "Outside"[\s\S]*?Local evidence only: not sales proof, trust approval, or a public conclusion/,
  "Shop Control Opportunity lenses must keep a compact mobile layout with short labels and one boundary line."
);
assertShopContains(
  /<ShopOpportunityLensesVisualPanel[\s\S]*?liveSignalCount=\{opportunityEngineLiveSignalCount\}[\s\S]*?demandOpenCount=\{openDemandSignalCount\}[\s\S]*?tradeRecords=\{tradeOutcomeRecords7Days\}/,
  "Shop Control Opportunity lenses visual must stay wired to live shop signals."
);
assertShopContains(
  /function ShopOpportunityLensesVisualPanel[\s\S]*?primaryLenses = compactLenses\.slice\(0, 4\)[\s\S]*?Governed sources only[\s\S]*?Local evidence only: not sales proof, trust approval, or a public conclusion/,
  "Shop Control Opportunity lenses phone view must keep one compact collection and one boundary."
);
assertShopContains(
  /opportunityEngineSignalTiles\.map[\s\S]*?display: activeOpportunityEnginePanel === "overview" && !isCompact \? "grid" : "none"/,
  "Shop Control Economic overview must hide repeated detail stacks on phone."
);
assertShopContains(
  /display: isCompact \? "none" : "grid"[\s\S]*?opportunityEngineLensRows\.map/,
  "Shop Control Opportunity lenses must hide repeated lens detail rows on phone."
);
assertShopContains(
  /function ShopFirstTradeRecordVisualPanel[\s\S]*?Agree terms[\s\S]*?Release item[\s\S]*?Confirm payment[\s\S]*?Record outcome[\s\S]*?Build your first trade record[\s\S]*?Nothing recorded yet[\s\S]*?What counts as evidence[\s\S]*?A record supports a decision/,
  "Shop Control protected trade analytics must keep the picture-led first trade record guide."
);
assertShopContains(
  /<ShopFirstTradeRecordVisualPanel[\s\S]*?protectedTrades=\{tradeOutcomeRecords7Days\}[\s\S]*?releasedRecords=\{tradeOutcomeReleasedRecords\}[\s\S]*?receiptRecords=\{tradeOutcomeReceiptConfirmedRecords\}[\s\S]*?disputeRecords=\{tradeOutcomeDisputeRecords\}/,
  "Shop Control first trade record guide must stay wired to live protected-trade counts."
);
assertShopContains(
  /function ShopBusinessReturnReadinessVisualPanel[\s\S]*?compactMissing = missingEvidence\.slice\(0, 4\)[\s\S]*?Return readiness[\s\S]*?Missing: cost, outcomes, repeat value\.[\s\S]*?Readiness only: not return, profit or investor-grade evidence/,
  "Shop Control return evidence must keep a compact mobile business return view with one boundary."
);
assertShopContains(
  /function ShopBusinessReturnReadinessVisualPanel[\s\S]*?Business return readiness[\s\S]*?Promotion evidence[\s\S]*?Cost & effort[\s\S]*?Business return[\s\S]*?What is still needed[\s\S]*?Next: build the trail[\s\S]*?Readiness only/,
  "Shop Control return evidence must keep the picture-led desktop business return readiness view."
);
assertShopContains(
  /function ShopOpportunityReadingVisualPanel[\s\S]*?Opportunity reading[\s\S]*?Guidance changes with evidence\.[\s\S]*?Not a forecast[\s\S]*?Market Wisdom snapshot[\s\S]*?Snapshot only: not sales proof, public trend or automatic decision/,
  "Shop Control Opportunity Engine Wisdom must keep a compact mobile opportunity reading view with one boundary."
);
assertShopContains(
  /function ShopOpportunityReadingVisualPanel[\s\S]*?Now[\s\S]*?90 days[\s\S]*?1 year[\s\S]*?2-5 years[\s\S]*?Opportunity reading[\s\S]*?Guidance, not a forecast[\s\S]*?Market Wisdom snapshot[\s\S]*?Snapshot only/,
  "Shop Control Opportunity Engine Wisdom must keep the picture-led desktop opportunity reading view."
);
assertShopContains(
  /activeOpportunityEnginePanel === "wisdom" && !isCompact[\s\S]*?Opportunity reading[\s\S]*?activeOpportunityEnginePanel === "wisdom" && !isCompact[\s\S]*?opportunityEngineWisdomSnapshot/,
  "Shop Control Wisdom must hide repeated detailed reading rows on phone."
);
assertShopContains(
  /activeOpportunityEnginePanel === "return-evidence"[\s\S]*?display: isCompact \? "none" : "flex"[\s\S]*?display: isCompact \? "none" : "block"[\s\S]*?ShopBusinessReturnReadinessVisualPanel[\s\S]*?display: isCompact \? "none" : "grid"[\s\S]*?shop-control\.opportunity-engine\.unit-economics/,
  "Shop Control Return evidence must hide repeated desktop evidence rows on phone."
);
assertShopContains(
  /function ShopEvidenceCaptureChecklistVisualPanel[\s\S]*?Evidence checklist[\s\S]*?Build records before judging return\.[\s\S]*?Checklist only: not a saved report, sales proof, billing right or trust score/,
  "Shop Control Experiments must keep a compact mobile evidence checklist with one boundary."
);
assertShopContains(
  /activeOpportunityEnginePanel === "experiments" && isCompact[\s\S]*?<ShopEvidenceCaptureChecklistVisualPanel[\s\S]*?captureRows=\{opportunityEngineCaptureChecklistRows\}[\s\S]*?aggregatorReady=\{Boolean\(shopAttentionSummary\?\.opportunity_engine\?\.aggregator_ready\)\}/,
  "Shop Control Experiments compact visual must stay wired to live Opportunity Engine evidence rows."
);
assertShopContains(
  /display: activeOpportunityEnginePanel === "experiments" && !isCompact \? "block" : "none"[\s\S]*?shop-control\.opportunity-engine\.capture-checklist[\s\S]*?display: activeOpportunityEnginePanel === "experiments" && !isCompact \? "block" : "none"[\s\S]*?shop-control\.opportunity-engine\.experiment-plan/,
  "Shop Control Experiments must hide detailed checklist, ledger, output-card and experiment rows on phone."
);
assertShopContains(
  /display: isCompact && activeOpportunityEnginePanel !== "overview" \? "none" : "flex"[\s\S]*?Economic overview[\s\S]*?<ShopEconomicEngineVisualPanel/,
  "Shop Control Advanced Analytics must hide only the overview intro/visual above compact sub-tabs, not the active tab body."
);
assertShopContains(
  /display: activeOpportunityEnginePanel === "signals" \? "grid" : "none"[\s\S]*?Small Seller Helper/,
  "Shop Control Small Seller Helper must stay scoped to the Signals lane."
);
assertShopContains(
  /\? `\$\{demandContextLabel\}\. DemandBox is context only\.`/,
  "Shop Control Community Needs must keep short compact phone copy."
);
assertShopContains(
  /isCompact \? \(\s*<>[\s\S]*?Read DemandBox before changing products\./,
  "Shop Control Community Needs must keep compact demand-detail copy on phone."
);
assertShopContains(
  /<ShopBusinessReturnReadinessVisualPanel[\s\S]*?visitors=\{attentionVisitors7Days\}[\s\S]*?productOpens=\{attentionProductOpens7Days\}[\s\S]*?contactTaps=\{attentionContactTaps7Days\}[\s\S]*?tradeRecords=\{tradeOutcomeRecords7Days\}/,
  "Shop Control business return readiness visual must stay wired to live shop signals."
);
assertShopContains(
  /<ShopOpportunityReadingVisualPanel[\s\S]*?spotlightSeen=\{attentionSpotlightImpressions7Days\}[\s\S]*?eligibleAccounts=\{attentionPossibleSpotlightReach\}[\s\S]*?visitors=\{attentionVisitors7Days\}[\s\S]*?demandOpenCount=\{openDemandSignalCount\}[\s\S]*?tradeRecords=\{tradeOutcomeRecords7Days\}/,
  "Shop Control Opportunity reading visual must stay wired to live shop signals."
);
assertShopContains(
  /Shop activity[\s\S]*?data-shop-activity-reading="true"[\s\S]*?What your activity suggests[\s\S]*?aria-label="Shop activity first-view figures"[\s\S]*?Visitors[\s\S]*?Item opens[\s\S]*?Contact taps[\s\S]*?data-shop-activity-next-step="true"[\s\S]*?Your next step[\s\S]*?debugId="shop-control\.market-intelligence\.primary-action"[\s\S]*?These numbers show activity inside GSN\. They do not prove a sale or payment\.[\s\S]*?data-shop-activity-details="true"[\s\S]*?open=\{isCompact \? undefined : true\}[\s\S]*?debugId="shop-control\.analytics\.more\.toggle"[\s\S]*?See activity details[\s\S]*?aria-label="Shop health visual summary"/,
  "Shop Control activity must lead with one reading, three figures and one next action while keeping the full report closed on phone and open on desktop."
);

assertShopContains(
  /data-shop-activity-details="true"[\s\S]*?Shop health at a glance[\s\S]*?Shop items[\s\S]*?Spotlight[\s\S]*?DemandBox[\s\S]*?Protected trade/,
  "Shop Control must preserve the picture-led shop health summary inside the deeper activity report."
);

assertShopContains(
  /Try this next[\s\S]*?Share once[\s\S]*?Wait 7 days[\s\S]*?Ask buyers/,
  "Shop Control analytics must keep the visual next-step plan."
);

assertShopContains(
  /function ShopEvidenceLayerStrip[\s\S]*?Evidence grows in layers[\s\S]*?<ShopEvidenceLayerStrip isCompact=\{isCompact\}/,
  "Shop Control analytics must keep the evidence layer strip."
);

assertShopContains(
  /Attention is not proof of sales, payment, delivery or trust/,
  "Shop Control analytics must keep the simple no-sales-proof boundary near the visual summary."
);

assertShopContains(
  /function ShopLearnBeforeScalePanel[\s\S]*?Record cost[\s\S]*?One change[\s\S]*?Set date[\s\S]*?Save result[\s\S]*?7 days[\s\S]*?30 days[\s\S]*?90 days[\s\S]*?Learn before you scale[\s\S]*?<ShopLearnBeforeScalePanel isCompact=\{isCompact\}/,
  "Opportunity Engine must keep the learn-before-scale picture panel with 7, 30, and 90 day windows."
);
assertShopContains(
  /!isCompact \|\| activeOpportunityEnginePanel === "signals" \? \([\s\S]*?<ShopLearnBeforeScalePanel isCompact=\{isCompact\}/,
  "Shop Control Advanced Analytics must not repeat the learn-before-scale intro above every compact phone lane."
);
assertShopContains(
  /border: isCompact \? "0" : "1px solid rgba\(15,94,170,0\.14\)"[\s\S]*?background: isCompact \? "transparent"[\s\S]*?padding: isCompact \? 0 : 12[\s\S]*?gap: isCompact \? 8 : 10/,
  "Shop Control Advanced Analytics active-lane wrapper must not draw an extra container wall on phone."
);

assertShopContains(
  /primaryLenses\.map\(\(item\) => \([\s\S]*?gridTemplateColumns: "34px minmax\(0, 1fr\) 48px"[\s\S]*?justifySelf: "end"/,
  "Shop Control compact Opportunity lenses must use relaxed full-width rows so status text cannot clip."
);
assertShopContains(
  /opportunity-compact-reading-[\s\S]*?gridTemplateColumns: "28px 62px minmax\(0, 1fr\)"/,
  "Shop Control compact Opportunity reading cards must use relaxed horizontal rows, not narrow two-column blocks."
);
assertShopContains(
  /capture-compact-row-[\s\S]*?gridTemplateColumns: "30px minmax\(0, 1fr\) 62px"[\s\S]*?justifySelf: "end"/,
  "Shop Control compact Evidence checklist rows must keep text in a relaxed middle column with a fixed trailing status pill."
);
assertShopContains(
  /display: activeOpportunityEnginePanel === "lenses" \? "grid" : "none"[\s\S]*?borderRadius: isCompact \? 0 : 16|borderRadius: isCompact \? 0 : 16[\s\S]*?display: activeOpportunityEnginePanel === "lenses" \? "grid" : "none"/,
  "Shop Control compact Opportunity lenses wrapper must not add a second container boundary."
);
assertShopContains(
  /display: activeOpportunityEnginePanel === "return-evidence" \? "grid" : "none"[\s\S]*?borderRadius: isCompact \? 0 : 16|borderRadius: isCompact \? 0 : 16[\s\S]*?display: activeOpportunityEnginePanel === "return-evidence" \? "grid" : "none"/,
  "Shop Control compact Business return wrapper must not add a second container boundary."
);

const compactCaptureStart = shopControlSource.indexOf('key={`capture-compact-row-${item.category || index}`}');
const compactCaptureEnd = shopControlSource.indexOf('      <div style={{ borderRadius: 14, background: "#FFFFFF", padding: 9', compactCaptureStart);
if (compactCaptureStart === -1 || compactCaptureEnd === -1 || compactCaptureEnd <= compactCaptureStart) {
  findings.push({
    file: shopControlFile,
    line: 1,
    message: "Shop Control compact Evidence checklist block could not be located for phone QC.",
    text: "capture-compact-row",
  });
} else if (/safeStr\(item\.why\)/.test(shopControlSource.slice(compactCaptureStart, compactCaptureEnd))) {
  findings.push({
    file: shopControlFile,
    line: lineAt(shopControlSource, compactCaptureStart),
    message: "Shop Control compact Evidence checklist must not expose long why text inside tiny phone cards.",
    text: "safeStr(item.why)",
  });
}
assertShopContains(
  /display: activeOpportunityEnginePanel === "signals" && !isCompact \? "grid" : "none"[\s\S]*?Observation:[\s\S]*?display: activeOpportunityEnginePanel === "signals" && !isCompact \? "grid" : "none"[\s\S]*?shop-control\.market-intelligence\.actioned/,
  "Shop Control Signals lane must hide repeated desktop explanation/action stacks on phone."
);
assertShopContains(
  /display: activeOpportunityEnginePanel === "signals" && !isCompact \? "block" : "none"[\s\S]*?Advice action trail[\s\S]*?<details style=\{\{ marginTop: 12, display: activeOpportunityEnginePanel === "signals" && !isCompact \? "block" : "none" \}\}>[\s\S]*?Why this advice\?/,
  "Shop Control Signals lane must keep advice trail and why-details off the compact phone surface."
);
if (/letterSpacing:\s*[1-9]/.test(shopControlSource)) {
  findings.push({
    file: shopControlFile,
    line: lineAt(shopControlSource, shopControlSource.search(/letterSpacing:\s*[1-9]/)),
    message: "Shop Control must not use spaced-out uppercase section labels on phone-polished surfaces.",
    text: shopControlSource.match(/letterSpacing:\s*[1-9][^,\n]*/)?.[0] || "",
  });
}

const mojibakePattern = /(?:\u00c3[\u0080-\u00bf]|\u00e2[\u0080-\u00bf][\u0080-\u00bf]|\ufffd)/;
if (mojibakePattern.test(shopControlSource)) {
  const lineMatch = shopControlSource.match(new RegExp(".*(?:" + mojibakePattern.source + ").*"));
  findings.push({
    file: shopControlFile,
    line: lineAt(shopControlSource, shopControlSource.search(mojibakePattern)),
    message: "Shop Control must not show mojibake/broken encoding characters in user-facing copy.",
    text: lineMatch?.[0]?.trim() || "",
  });
}

assertShopContains(
  /activeOwnerLayer === "products" \? \(\s*<section\s*id="shop-control-gallery-tools"/,
  "Shop Control overview must not expose the embedded product/gallery workspace before the owner opens Shop gallery."
);

assertShopContains(
  /id="shop-control-gallery-tools"[\s\S]*?<ShopAssetsPage[\s\S]*?embeddedSection=\{shopPictureTaskFocused \? "picture" : shopDiaryTaskFocused \? "diary" : "products"\}[\s\S]*?!ownerProductManageFocusRequested && !shopDiaryTaskFocused && !shopPictureTaskFocused[\s\S]*?data-shop-items-other-tasks="true"[\s\S]*?open=\{isCompact \? undefined : true\}[\s\S]*?debugId="shop-control\.gallery\.other-tasks\.toggle"[\s\S]*?Other shop tasks[\s\S]*?All 12 shop spaces are included[\s\S]*?to=\{routes\.shopPicture\}[\s\S]*?Change shop picture[\s\S]*?debugId="shop-control\.gallery\.write-diary"[\s\S]*?Write shop update/,
  "Shop items must lead with the item task and keep picture and update routes behind one phone-closed disclosure while stating that all 12 spaces are included."
);

if (
  /activeOwnerLayer === "overview"\s*\|\|\s*activeOwnerLayer === "products"\s*\?\s*\(\s*<section\s*id="shop-control-gallery-tools"/.test(
    shopControlSource
  )
) {
  findings.push({
    file: shopControlFile,
    line: 1,
    message:
      "Shop Control must not render Shop gallery tools on the plain overview.",
    text: "Render #shop-control-gallery-tools only when activeOwnerLayer is products.",
  });
}

assertShopContains(
  /data-shop-space-first-view="true"[\s\S]*?Community services[\s\S]*?Your 12 shop spaces are included\.[\s\S]*?do not need to pay for product spaces[\s\S]*?bank-transfer reference[\s\S]*?data-shop-space-status="true"[\s\S]*?What you already have[\s\S]*?Latest payment reference[\s\S]*?debugId="shop-control\.package\.rosca-cycle"[\s\S]*?data-shop-space-service-tools="true"[\s\S]*?Use purchased services[\s\S]*?debugId="shop-control\.rosca\.start-cycle"[\s\S]*?debugId="shop-control\.rosca\.record-payout"/,
  "Shop Control must state that all 12 product spaces are included while preserving current community-service status and ROSCA controls."
);

assertShopContains(
  /debugId="shop-control\.package\.meeting-pack"[\s\S]*?debugId="shop-control\.meeting\.create-reminder"[\s\S]*?debugId="shop-control\.meeting\.share-whatsapp"[\s\S]*?debugId="shop-control\.meeting\.interest-yes"[\s\S]*?debugId="shop-control\.meeting\.interest-maybe"[\s\S]*?debugId="shop-control\.meeting\.interest-no"[\s\S]*?debugId="shop-control\.meeting\.open-attendance"[\s\S]*?debugId="shop-control\.meeting\.copy-attendance-link"[\s\S]*?debugId="shop-control\.meeting\.record-attendance"[\s\S]*?debugId="shop-control\.meeting\.bluetooth-check"[\s\S]*?debugId="shop-control\.meeting\.record-summary"/,
  "Shop Control meeting/reminder controls must keep reminder, WhatsApp share, planning response, attendance check-in, and summary action roots together."
);

assertShopContains(
  /Attendance registry[\s\S]*?QRCodeSVG[\s\S]*?Bluetooth check[\s\S]*?Presence Evidence only/,
  "Shop Control meeting attendance must expose QR rendering, an explicit Bluetooth chooser action, and a Presence Evidence boundary."
);

assertShopContains(
  /async function recordBluetoothPresenceAttendance[\s\S]*?navigator as NavigatorWithBluetooth[\s\S]*?requestDevice[\s\S]*?Device identifier was not stored by GSN UI/,
  "Shop Control Bluetooth attendance must use an explicit browser chooser and keep device identifiers out of stored UI evidence."
);

assertShopContains(
  /onClick=\{\(\) => recordMeetingAttendanceCheckin\("qr"\)\}[\s\S]*?activeAttendanceIsBluetooth \? "QR fallback" : "Record my attendance"/,
  "Shop Control must not record proximity attendance from the ordinary attendance button; Bluetooth evidence requires the explicit chooser."
);

assertLayoutContains(
  /if \(pathname === "\/app\/shop-control"\) \{[\s\S]*?title: "Shop Control"[\s\S]*?actions: \[[\s\S]*?makeCommunityItem\(\)[\s\S]*?makeMarketplaceItem\(\)[\s\S]*?makeDashboardItem\(\)[\s\S]*?\]/,
  "Shop Control task mode must keep Community, Marketplace, and Dashboard as its focused escape actions."
);

assertLayoutContains(
  /function shouldKeepBottomRailInTaskMode\(pathname: string\): boolean \{[\s\S]*?return \([\s\S]*?pathname === "\/app\/shop-control"[\s\S]*?pathname === "\/app\/loans"[\s\S]*?\);[\s\S]*?\}[\s\S]*?const showMobileBottomRail =[\s\S]*?isMobile && \(!taskMode \|\| shouldKeepBottomRailInTaskMode\(location\.pathname\)\)/,
  "Shop Control must keep the five-anchor mobile bottom rail as an escape path while preserving focused task behavior and remaining separate from the primary Public Shop tab."
);

assertLayoutContains(
  /debugId="app-layout\.mobile\.open-navigation"[\s\S]*?debugId="app-layout\.mobile\.open-tools"/,
  "Shop Control mobile route surface must count the two fixed top navigator buttons: Menu and Tools."
);

assertLayoutContains(
  /debugId="app-layout\.mobile\.close-navigation"[\s\S]*?mobileDrawerGroups\.map[\s\S]*?debugId=\{`app-layout\.drawer\.\$\{group\.debugKey\}[\s\S]*?debugId="app-layout\.drawer\.logout"/,
  "Shop Control mobile drawer must count close, three focused route links, and logout as part of the outer navigator surface."
);

assertLayoutContains(
  /debugId="app-layout\.mobile\.close-tools"[\s\S]*?debugId="app-layout\.tools\.share-trustslip\.toggle"[\s\S]*?TRUST_SLIP_SHARE_PURPOSES\.map[\s\S]*?debugId=\{`app-layout\.tools\.trustslip-purpose\.\$\{purpose\.key\}`\}[\s\S]*?debugId="app-layout\.tools\.trustslip-refresh"[\s\S]*?debugId="app-layout\.tools\.trustslip-share"/,
  "Shop Control mobile Tools panel must count the guided TrustSlip verification controls as part of the outer navigator surface."
);

assertLayoutContains(
  /function mobileIconButton\(\): React\.CSSProperties[\s\S]*?height: 44,[\s\S]*?minHeight: 44,[\s\S]*?maxHeight: 44[\s\S]*?overflow: "hidden"[\s\S]*?whiteSpace: "nowrap"[\s\S]*?textOverflow: "ellipsis"[\s\S]*?function MobileTopIcon/,
  "Shop Control mobile top Menu and Tools buttons must keep fixed 44px geometry."
);

assertLayoutContains(
  /function drawerLink\(active = false, disabled = false\): React\.CSSProperties[\s\S]*?height: 48,[\s\S]*?minHeight: 48,[\s\S]*?maxHeight: 48[\s\S]*?pointerEvents: "auto"[\s\S]*?overflow: "hidden"[\s\S]*?textOverflow: "ellipsis"/,
  "Shop Control mobile drawer buttons must keep fixed 48px geometry."
);

assertLayoutContains(
  /function actionsLink\(active = false, disabled = false\): React\.CSSProperties[\s\S]*?height: 44,[\s\S]*?minHeight: 44,[\s\S]*?maxHeight: 44[\s\S]*?pointerEvents: "auto"[\s\S]*?whiteSpace: "nowrap"[\s\S]*?textOverflow: "ellipsis"/,
  "Shop Control mobile Tools panel buttons must keep fixed 44px geometry."
);

assertStableButtonContains(
  /const CLICK_DEBOUNCE_MS = 360[\s\S]*?const stableMovementLock: React\.CSSProperties = \{[\s\S]*?transform: "none"[\s\S]*?transition: "none"[\s\S]*?overflowAnchor: "none"/,
  "Shop Control depends on StableButton's debounce and movement lock for non-jumpy owner controls."
);

assertStableButtonContains(
  /data-gmfn-action-root="true"[\s\S]*?data-cta-id=\{resolvedDebugId\}[\s\S]*?onPointerDownCapture=\{guardedPointerDownCapture\}[\s\S]*?onPointerDown=\{guardedPointerDown\}[\s\S]*?onClick=\{handleClick\}/,
  "Shop Control stable buttons must keep action-root IDs and guarded pointer/click handling."
);

assertStableButtonContains(
  /<OriginLink[\s\S]*?data-gmfn-action-root="true"[\s\S]*?data-cta-id=\{resolvedDebugId\}[\s\S]*?onPointerDownCapture=\{guardedPointerDownCapture\}[\s\S]*?onPointerDown=\{guardedPointerDown\}[\s\S]*?onClickCapture=\{guardedClickCapture\}[\s\S]*?onClick=\{handleClick\}/,
  "Shop Control stable links must keep action-root IDs and guarded pointer/click handling."
);

if (findings.length > 0) {
  console.error("Shop Control button inventory audit failed:");
  for (const finding of findings) {
    console.error(
      `- ${finding.file}:${finding.line} ${finding.message}\n  ${finding.text}`
    );
  }
  process.exit(1);
}

console.log(
  `Shop Control button inventory audit passed: ${sourceCounts.PrimaryButton} PrimaryButton, ` +
    `${sourceCounts.SecondaryButton} SecondaryButton, ` +
    `${sourceCounts.SubtleButton} SubtleButton, ` +
    `${sourceCounts.StableButton} StableButton, ` +
    `${sourceCounts.StableCtaLink} StableCtaLink, ` +
    `${nativeFields.length} native fields (${expectedFileInputActionRoots} file-input action roots), ` +
    `${expectedMobileTaskShellActions} focused mobile app-shell controls ` +
    `(${expectedMobileTaskShellBreakdown.top} top, ${expectedMobileTaskShellBreakdown.drawer} drawer, ` +
    `${expectedMobileTaskShellBreakdown.pageTools} tools, ${expectedMobileTaskShellBreakdown.bottom} bottom), ` +
    `${expectedWholeRouteActionRoots} whole-route mobile action roots total, ` +
    `plus ${expectedNativeFieldCount - expectedFileInputActionRoots} ordinary native fields.`
);
