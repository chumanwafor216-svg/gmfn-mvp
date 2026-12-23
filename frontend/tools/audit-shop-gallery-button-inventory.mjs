/* global console, process */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const shopGalleryFile = "src/pages/ShopGalleryPage.tsx";
const publicShopStylesFile = "src/styles/public-shop.css";
const ownerSurfaceNavFile = "src/components/OwnerOnlySurfaceNav.tsx";
const mediaFrameFile = "src/components/SpotlightMediaFrame.tsx";
const shopDiaryVisualSmokeFile = "tools/smoke-shop-diary-phase1-visual.mjs";
const shopGallerySource = readFileSync(
  join(frontendRoot, shopGalleryFile),
  "utf8"
);
const publicShopStylesSource = readFileSync(
  join(frontendRoot, publicShopStylesFile),
  "utf8"
);
const ownerSurfaceNavSource = readFileSync(
  join(frontendRoot, ownerSurfaceNavFile),
  "utf8"
);
const mediaFrameSource = readFileSync(join(frontendRoot, mediaFrameFile), "utf8");
const shopDiaryVisualSmokeSource = readFileSync(
  join(frontendRoot, shopDiaryVisualSmokeFile),
  "utf8"
);
const findings = [];

const expectedPageSourceActions = {
  PrimaryButton: 13,
  SecondaryButton: 36,
  StableCtaLink: 10,
  total: 59,
};
const expectedExistingWorkflowPlusShortcuts = 4;
const expectedNativeFieldCount = 3;
const expectedSignedInShortcutCount = 8;
const expectedInstallPromptActions = 0;
const expectedMediaFrameInvocations = 3;
const expectedSharedMediaAudioActionTemplates = 1;
const expectedSocialTagActionTemplates = 3;
const expectedWholeRouteActionFamilies =
  expectedPageSourceActions.total +
  expectedExistingWorkflowPlusShortcuts +
  expectedSignedInShortcutCount +
  expectedInstallPromptActions +
  expectedSharedMediaAudioActionTemplates +
  expectedSocialTagActionTemplates;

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

function assertFileContains(
  file,
  source,
  pattern,
  message,
  text = "Expected pattern was not found."
) {
  if (pattern.test(source)) return;
  findings.push({
    file,
    line: 1,
    message,
    text,
  });
}

function assertContains(pattern, message, text = "Expected pattern was not found.") {
  assertFileContains(shopGalleryFile, shopGallerySource, pattern, message, text);
}

function assertFileNotContains(file, source, pattern, message) {
  const match = source.match(pattern);
  if (!match) return;
  findings.push({
    file,
    line: lineAt(source, match.index || 0),
    message,
    text: match[0].replace(/\s+/g, " ").slice(0, 260),
  });
}

function assertNotContains(pattern, message) {
  const match = shopGallerySource.match(pattern);
  if (!match) return;
  findings.push({
    file: shopGalleryFile,
    line: lineAt(shopGallerySource, match.index || 0),
    message,
    text: match[0].replace(/\s+/g, " ").slice(0, 260),
  });
}

const actionPattern =
  /<(PrimaryButton|SecondaryButton|StableCtaLink)\b[\s\S]*?(?:\/>|<\/\1>)/g;
const actions = [];
let match;

while ((match = actionPattern.exec(shopGallerySource))) {
  const block = match[0];
  actions.push({
    tag: match[1],
    id: debugIdFrom(block),
    line: lineAt(shopGallerySource, match.index),
    block,
  });
}

const sourceCounts = {
  PrimaryButton: actions.filter((action) => action.tag === "PrimaryButton")
    .length,
  SecondaryButton: actions.filter((action) => action.tag === "SecondaryButton")
    .length,
  StableCtaLink: actions.filter((action) => action.tag === "StableCtaLink")
    .length,
};
sourceCounts.total = Object.values(sourceCounts).reduce(
  (sum, count) => sum + count,
  0
);

for (const [key, value] of Object.entries(expectedPageSourceActions)) {
  if (sourceCounts[key] === value) continue;
  findings.push({
    file: shopGalleryFile,
    line: 1,
    message: `Public Shop ${key} source action inventory changed from ${value} to ${sourceCounts[key]}. Re-audit the new or removed action on phone before accepting this baseline.`,
    text: actions.map((action) => `${action.line}:${action.id || "missing-debugId"}`).join(", "),
  });
}

const existingWorkflowPlusShortcuts = Array.from(
  shopGallerySource.matchAll(/<ExistingWorkflowPlusLink\b[\s\S]*?\/>/g)
);
const existingWorkflowPlusShortcutIds = existingWorkflowPlusShortcuts
  .map((item) => debugIdFrom(item[0]))
  .filter(Boolean);
const uniqueExistingWorkflowPlusShortcutIds = [
  ...new Set(existingWorkflowPlusShortcutIds),
];
if (
  uniqueExistingWorkflowPlusShortcutIds.length !==
  expectedExistingWorkflowPlusShortcuts
) {
  findings.push({
    file: shopGalleryFile,
    line: 1,
    message: `Public Shop unique existing-workflow plus shortcut inventory changed from ${expectedExistingWorkflowPlusShortcuts} to ${uniqueExistingWorkflowPlusShortcutIds.length}.`,
    text: existingWorkflowPlusShortcutIds.join(", "),
  });
}

const nativeFields = [];
const nativeFieldPattern = /<(input|select|textarea)\b/g;
while ((match = nativeFieldPattern.exec(shopGallerySource))) {
  nativeFields.push({
    line: lineAt(shopGallerySource, match.index),
    type: match[1],
  });
}

if (nativeFields.length !== expectedNativeFieldCount) {
  findings.push({
    file: shopGalleryFile,
    line: 1,
    message: `Public Shop native field inventory changed from ${expectedNativeFieldCount} to ${nativeFields.length}. Re-audit every input/select/textarea as a mobile tap surface before accepting this baseline.`,
    text: nativeFields.map((field) => `${field.line}:${field.type}`).join(", "),
  });
}

for (const action of actions) {
  if (!action.id) {
    findings.push({
      file: shopGalleryFile,
      line: action.line,
      message: "Every Public Shop stable action must carry a debugId.",
      text: action.block.replace(/\s+/g, " ").slice(0, 220),
    });
  }

  if (!/^shop-gallery\./.test(action.id)) {
    findings.push({
      file: shopGalleryFile,
      line: action.line,
      message: "Public Shop page actions must stay in the shop-gallery debug namespace.",
      text: action.id || action.block.replace(/\s+/g, " ").slice(0, 220),
    });
  }

  if (!/stableHeight=/.test(action.block)) {
    findings.push({
      file: shopGalleryFile,
      line: action.line,
      message: "Every Public Shop stable action must declare a stableHeight for phone geometry.",
      text: action.id || action.block.replace(/\s+/g, " ").slice(0, 220),
    });
  }
}

const expectedActionOrder = [
  "shop-gallery.return-marketplace",
  "shop-gallery.owner.identity-edit-shop",
  "shop-gallery.public-shop.sign-in-follow",
  "shop-gallery.public-shop.following",
  "shop-gallery.public-shop.unfollow",
  "shop-gallery.public-shop.follow",
  "shop-gallery.owner.shop-analytics",
  "shop-gallery.public-shop.billboard-follow",
  "shop-gallery.verify-shop.toggle",
  "shop-gallery.owner-contact.choose",
  "shop-gallery.verify-shop.close",
  "shop-gallery.verify-shop.request-trustslip",
  "shop-gallery.verify-shop.toggle-scan",
  "shop-gallery.verify-shop.open-community-record",
  "shop-gallery.owner-contact.whatsapp-chat",
  "shop-gallery.owner-contact.phone-call",
  "shop-gallery.toggle-all-products",
  "shop-gallery.more.compact-toggle",
  "shop-gallery.spotlight.primary-follow",
  "shop-gallery.spotlight.primary-commercial-action",
  "shop-gallery.spotlight-product.toggle",
  "shop-gallery.spotlight-product.save",
  "shop-gallery.spotlight-product.ask-seller",
  "shop-gallery.spotlight-product.share",
  "shop-gallery.spotlight-product.similar",
  "shop-gallery.vault.owner-shortcut",
  "shop-gallery.reconnect-owner-shop",
  "shop-gallery.sign-in-reconnect-shop",
  "shop-gallery.open-marketplace-refresh",
  "shop-gallery.product.${productOpenId}.owner-manage",
  "shop-gallery.product.${productOpenId}.media.previous",
  "shop-gallery.product.${productOpenId}.media.next",
  "shop-gallery.open-product.follow-shop",
  "shop-gallery.product.${productOpenId}.purchase",
  "shop-gallery.product.${productOpenId}.toggle",
  "shop-gallery.product.${productOpenId}.save",
  "shop-gallery.product.${productOpenId}.owner-share",
  "shop-gallery.product.${productOpenId}.share",
  "shop-gallery.product.${productOpenId}.similar-products",
  "shop-gallery.product.${productOpenId}.voice.listen",
  "shop-gallery.product.${productOpenId}.paid-placement",
];
let cursor = -1;

for (const debugId of expectedActionOrder) {
  const next = shopGallerySource.indexOf(debugId, cursor + 1);
  if (next === -1) {
    findings.push({
      file: shopGalleryFile,
      line: 1,
      message: "Public Shop front-to-inner action inventory is missing an expected action.",
      text: debugId,
    });
    continue;
  }

  if (next < cursor) {
    findings.push({
      file: shopGalleryFile,
      line: lineAt(shopGallerySource, next),
      message:
        "Public Shop front-to-inner action order changed. Re-audit phone flow before accepting this reorder.",
      text: debugId,
    });
  }

  cursor = next;
}

assertNotContains(
  /data-public-shop-open-panel|shop-gallery\.open-shop/,
  "Public Shop must not restore the redundant Open Shop panel after the visitor has already entered the shop."
);

assertContains(
  /const marketplaceReturnCommunityId = positiveNumber\([\s\S]*?explicitRouteClanId \|\| routeClanId \|\| effectiveShop\?\.clanId[\s\S]*?const marketplaceMemberShopsPath = routeWithCommunity\([\s\S]*?marketplaceReturnCommunityId/,
  "Public Shop return navigation must preserve the originating marketplace community before falling back to shop or selected-community context."
);

assertContains(
  /const showMarketplaceReturn = Boolean\([\s\S]*?ownerSessionPresent && effectiveShop && !loading && !signedInOwnsShop[\s\S]*?\{showMarketplaceReturn \? \([\s\S]*?stableHeight=\{isCompact \? 40 : 50\}[\s\S]*?debugId="shop-gallery\.return-marketplace"[\s\S]*?<span>Back to Marketplace<\/span>/,
  "A signed-in visitor viewing another member's shop must receive one compact Back to Marketplace control, while the owner does not receive the duplicate row."
);

const memberSurfaceLinksBlock =
  shopGallerySource.match(/const memberSurfaceLinks = useMemo\([\s\S]*?\n\s{2}\);/)?.[0] ||
  "";
const memberSurfaceLinkCount = (memberSurfaceLinksBlock.match(/debugId: /g) || [])
  .length;

if (memberSurfaceLinkCount !== expectedSignedInShortcutCount) {
  findings.push({
    file: shopGalleryFile,
    line: 1,
    message: `Public Shop owner shortcut inventory changed from ${expectedSignedInShortcutCount} to ${memberSurfaceLinkCount}. Re-audit the owner shortcut strip before accepting this baseline.`,
    text: memberSurfaceLinksBlock.replace(/\s+/g, " ").slice(0, 260),
  });
}

assertContains(
  /const memberSurfaceLinks = useMemo\([\s\S]*?label: "Dashboard"[\s\S]*?debugId: "shop-gallery\.member-nav\.dashboard"[\s\S]*?label: "Community Home"[\s\S]*?debugId: "shop-gallery\.member-nav\.community"[\s\S]*?label: "Marketplace"[\s\S]*?debugId: "shop-gallery\.member-nav\.marketplace"[\s\S]*?label: "Profile"[\s\S]*?debugId: "shop-gallery\.member-nav\.profile"[\s\S]*?label: "Public Shop"[\s\S]*?debugId: "shop-gallery\.member-nav\.public-shop"[\s\S]*?label: "Finance"[\s\S]*?debugId: "shop-gallery\.member-nav\.finance"[\s\S]*?label: "Loan Support"[\s\S]*?debugId: "shop-gallery\.member-nav\.loans"[\s\S]*?label: "Trust"[\s\S]*?debugId: "shop-gallery\.member-nav\.trust"/,
  "Public Shop owner shortcut strip must keep Dashboard, Community Home, Marketplace, Profile, Public Shop, Finance, Loan Support, and Trust in the audited order."
);

assertContains(
  /<OwnerOnlySurfaceNav[\s\S]*?label="Your shop shortcuts"[\s\S]*?ariaLabel="Your Public Shop shortcuts"[\s\S]*?links=\{memberSurfaceLinks\}[\s\S]*?requireOwnerMatch=\{true\}/,
  "Public Shop owner shortcut strip must use owner-facing language and stay hidden from ordinary visitors and non-owner signed-in members through OwnerOnlySurfaceNav."
);

assertContains(
  /!isCompact \? \([\s\S]*?Public shop page\. Check seller evidence before trade\.[\s\S]*?\) : null/,
  "Public Shop phone brand bar must keep the repeated public-page guidance off the first surface."
);

assertContains(
  /Public listing\. Verify current evidence before goods, credit, or money move\./,
  "Public Shop signboard must keep the trade warning concise and user-facing."
);

assertContains(
  /import PublicShopPhotoHero from "\.\.\/components\/shop\/PublicShopPhotoHero";[\s\S]*?import \{ selectShopHeroSource \} from "\.\.\/lib\/shopHeroSelection";/,
  "Public Shop must use the audited Universal Shop Hero selector and reusable media component."
);

assertContains(
  /<PublicShopPhotoHero[\s\S]*?source=\{shopHeroSource\}[\s\S]*?compact=\{isCompact\}[\s\S]*?shopName=\{shopNameText\}[\s\S]*?category=\{shopCategoryText\}[\s\S]*?gmfnId=\{firstMeaningful\(shopGmfnText, gmfnId\)\}[\s\S]*?connectAction=[\s\S]*?debugId="shop-gallery\.owner\.edit-shop"[\s\S]*?onImageError=/,
  "Public Shop must use the approved photo hero while preserving identity, owner controls, and broken-media recovery."
);

assertContains(
  /selectShopHeroSource\(\{[\s\S]*?shopImageUrl: effectiveShop\?\.imageUrl,[\s\S]*?products,[\s\S]*?brokenImageUrls: brokenShopHeroMediaUrls/,
  "Public Shop hero selection must use only the saved shop image, eligible public products, and the broken-media fallback list."
);

if (shopGallerySource.includes("src?.profile_image_url")) {
  findings.push({
    file: shopGalleryFile,
    line: lineAt(shopGallerySource, shopGallerySource.indexOf("src?.profile_image_url")),
    message: "Public Shop must not silently inherit the owner's profile portrait.",
    text: "Profile portrait reuse requires an explicit owner action in Shop Picture.",
  });
}

assertContains(
  /data-public-shop-signboard-content="true"[\s\S]*?display: "grid"[\s\S]*?gridTemplateColumns: "repeat\(2, minmax\(0, 1fr\)\)"[\s\S]*?gridColumn: "1 \/ -1"/,
  "Public Shop identity facts must remain a compact two-column row below the photographic hero."
);

assertContains(
  /className="public-shop-options-panel"[\s\S]*?gridTemplateColumns: isCompact[\s\S]*?shopOptionsOwner[\s\S]*?debugId="shop-gallery\.owner\.shop-analytics"/,
  "Public Shop owner controls must remain grouped in the compact options panel."
);
assertContains(
  /!shopOptionsOwner[\s\S]*?display: "grid"[\s\S]*?debugId="shop-gallery\.public-shop\.sign-in-follow"/,
  "Public Shop compact signboard must keep the follow/sign-in action visible on phones.",
);

assertContains(
  /display: isCompact \? "none" : "block"[\s\S]*?Follow to keep this shop in your GSN updates/,
  "Public Shop compact signboard must hide repeated follow-helper copy on phones."
);

assertNotContains(
  /Open this public shop, then check the seller and current evidence before you act\./,
  "Public Shop must not restore the repeated long public-shop warning."
);

assertContains(
  /const visitorPublicShopVoice = !signedInOwnsShop[\s\S]*?const publicShopTickerVoice = signedInOwnsShop[\s\S]*?data-public-shop-product-update-ticker="true"[\s\S]*?debugId="shop-gallery\.welcome-voice\.listen"/,
  "Public Shop must preserve the existing written/audio update component inside Products & Services."
);

assertContains(
  /data-public-shop-product-update-ticker="true"[\s\S]*?className="public-shop-product-update-label"[\s\S]*?debugId="shop-gallery\.products-services\.manage"[\s\S]*?shortcut="shop-diary"/,
  "Public Shop owner management must keep the existing compact plus in the Products & Services update row, not duplicate the workflow control."
);

assertContains(
  /labelWithShopIcon\("cart", "Products & Services"\)[\s\S]*?id=\{PUBLIC_SHOP_DIARIES_ANCHOR\}[\s\S]*?className="public-shop-product-update-ticker public-shop-product-update-card"/,
  "The existing Shop Update anchor must remain inside Products & Services immediately below its heading."
);

assertFileContains(
  publicShopStylesFile,
  publicShopStylesSource,
  /\.public-shop-product-update-ticker \{[\s\S]*?position: relative;[\s\S]*?grid-template-columns: auto minmax\(0, 1fr\) auto;[\s\S]*?background: transparent;[\s\S]*?\.public-shop-product-update-track \{[\s\S]*?width: max-content;[\s\S]*?min-width: 100%;[\s\S]*?animation: public-shop-product-update-scroll 20s linear infinite;[\s\S]*?@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.public-shop-product-update-track \{[\s\S]*?animation: none !important;/,
  "The recovered Shop Update component must remain transparent, compact, readable, flowing, and reduced-motion safe without a decorative container."
);

assertFileContains(
  ownerSurfaceNavFile,
  ownerSurfaceNavSource,
  /links\.map\(\(link\) => \([\s\S]*?<StableCtaLink[\s\S]*?stableHeight=\{compact \? 38 : 52\}[\s\S]*?debugId=\{link\.debugId\}/,
  "OwnerOnlySurfaceNav links must keep fixed-height stable route buttons."
);


assertContains(
  /type LegacyShopIconName =[\s\S]*?\| "cart"[\s\S]*?function shop3DIconName\(name: ShopIconName\): Gsn3DIconKey \{[\s\S]*?cart: "shopping-cart"[\s\S]*?\{ icon: "cart" as ShopIconName, title: "Shop items", detail: publicBlockText \}[\s\S]*?labelWithShopIcon\("cart", "Products & Services"\)[\s\S]*?data-product-card-toggle-symbol=\{isProductOpen \? "close" : "open"\}[\s\S]*?\{isProductOpen \? "×" : "\+"\}/,
  "Public Shop product-commerce surfaces must keep the trolley for commerce meaning while product-card open/close uses literal plus and close symbols in the action dock."
);

assertNotContains(
  /name=\{isProductOpen \? "public-globe" : "shopping-cart"\}/,
  "Public Shop product cards must not use a globe or trolley as an ambiguous open/close control."
);

assertContains(
  /productImageUrl \? \([\s\S]*?<img[\s\S]*?: \([\s\S]*?<GsnRealisticIcon[\s\S]*?name="shopping-cart"[\s\S]*?Picture soon/,
  "Public Shop no-image product cards must show a premium trolley object instead of a text-only placeholder."
);

assertContains(
  /\$\{shopName\}\. Ask about stock\.[\s\S]*?Ask the owner about stock\./,
  "Public Shop open product cards must tell visitors to ask about stock instead of implying fake checkout."
);

assertNotContains(
  /Browse items\. Ask the owner about availability\./,
  "Public Shop product shelf must keep the removed availability helper off the normal shelf heading."
);

assertContains(
  /const GALLERY_STANDARD_SLOTS_TOTAL = 12;[\s\S]*?const GALLERY_INITIAL_VISIBLE_PRODUCT_COUNT = 6;[\s\S]*?categoryFilteredProducts\.slice\(0, GALLERY_INITIAL_VISIBLE_PRODUCT_COUNT\)[\s\S]*?const nextEmptyProductSlot = useMemo\([\s\S]*?const ownerEmptyProductSlots =/,
  "Public Shop must keep twelve slots, six initially visible products, and the progressive owner slot contract."
);

assertContains(
  /const hiddenProductCount =[\s\S]*?const visitorProgressiveEmptySlotVisible = Boolean\([\s\S]*?showAllProducts \|\| hiddenProductCount === 0[\s\S]*?const visitorOpeningSoonSlot =[\s\S]*?nextEmptyProductSlot[\s\S]*?const progressiveShelfCardOrder = gallerySlotsTotal \+ 1[\s\S]*?data-visitor-opening-soon-space=\{visitorOpeningSoonSlot\}[\s\S]*?order: progressiveShelfCardOrder/,
  "A visitor's passive coming-soon message must wait for every real product and render after the complete product shelf."
);

assertContains(
  /function ownerEmptyProductPath\(blockNumber: number\)[\s\S]*?manage_block[\s\S]*?source", "public-shop-product"[\s\S]*?#shop-control-gallery-tools[\s\S]*?Add your product[\s\S]*?Add another product[\s\S]*?data-owner-empty-shop-space=\{slotNumber\}[\s\S]*?order: progressiveShelfCardOrder[\s\S]*?gridColumn: progressiveSlotSpansPair \? "1 \/ -1" : undefined[\s\S]*?Tap to start selling[\s\S]*?Awaiting your product/,
  "The owner's single progressive plus must hand the exact next empty slot to the existing Shop Control item workflow with clear first and follow-on language."
);

assertContains(
  /const signedInOwnsShop = Boolean\([\s\S]*?signedInRouteIsOwner[\s\S]*?ownerSurfaceIdentityMatches\(signedInGmfnId, shopOwnerGmfnId\)[\s\S]*?shopFollowState\.shopId === positiveNumber\(effectiveShop\?\.id\)[\s\S]*?shopFollowState\.isOwner/,
  "Public Shop owner controls must accept the authenticated owner route, matching signed-in GSN identity, or backend ownership result for this exact shop."
);

assertContains(
  /const visitorPublicShopVoice = !signedInOwnsShop[\s\S]*?activeLatestShopUpdateVoice \|\| activeShopWelcomeVoice[\s\S]*?const visitorOpeningSoonVoice =[\s\S]*?visitorOpeningSoonSlot && visitorPublicShopVoice[\s\S]*?data-visitor-opening-soon-space=\{visitorOpeningSoonSlot\}[\s\S]*?gridColumn: progressiveSlotSpansPair \? "1 \/ -1" : undefined[\s\S]*?gridTemplateRows: visitorOpeningSoonVoice \? "1fr 1fr" : "1fr"[\s\S]*?data-visitor-opening-soon-message="true"[\s\S]*?Product coming soon[\s\S]*?data-visitor-opening-soon-audio="true"[\s\S]*?symbolOnly[\s\S]*?debugId="shop-gallery\.visitor-shop-message\.play"[\s\S]*?ownerEmptyProductSlots\.map/,
  "A visitor with a current persistent or live-update shop message must receive the same replayable message in the two-half coming-soon card, while owner creation remains a separate untouched control."
);

assertContains(
  /className="visitor-opening-soon-card"[\s\S]*?data-public-shop-neon-card="visitor-message"[\s\S]*?data-visitor-opening-soon-space=\{visitorOpeningSoonSlot\}/,
  "The approved visitor message neon finish must remain scoped to the visitor coming-soon card."
);

assertFileContains(
  publicShopStylesFile,
  publicShopStylesSource,
  /\.public-shop-neon-environment \.visitor-opening-soon-card \{[\s\S]*?outline: 1px solid rgba\(72, 183, 255, 0\.88\);[\s\S]*?\.visitor-opening-soon-card::after \{[\s\S]*?pointer-events: none;[\s\S]*?rgba\(83, 189, 255, 0\.76\)[\s\S]*?rgba\(142, 72, 255, 0\.22\)/,
  "The visitor coming-soon card must keep the approved restrained blue-violet neon finish without blocking its audio action."
);

assertContains(
  /const hiddenProductCount =[\s\S]*?Math\.max\(0, categoryFilteredProducts\.length - GALLERY_INITIAL_VISIBLE_PRODUCT_COUNT\)[\s\S]*?const hiddenShelfEntryCount =[\s\S]*?hiddenProductCount[\s\S]*?`Show \$\{hiddenShelfEntryCount\} more`/,
  "Show more must count hidden real products without exposing stale slot wording."
);

assertNotContains(
  /No public items yet\.|shop-gallery\.empty-ask-vault-access|shop-gallery\.empty-copy-shop-link/,
  "Public Shop must not restore the old visitor dead-end card or its unrelated Vault and copy actions."
);

assertContains(
  /function publicShopBlockLabel\(product: ShopProduct\): string \{[\s\S]*?return `Shop item \$\{product\.slotNumber\}`;[\s\S]*?"1 shop item"[\s\S]*?`\$\{publicBlockCount\} shop items`[\s\S]*?"Shared item"/,
  "Public Shop counts, focused labels, and shared-product labels must use shop-item language instead of exposing internal block terms."
);

assertNotContains(
  /return `Block #\$\{product\.slotNumber\}`|"1 public block live"|public blocks live|"Shared block"/,
  "Public Shop visitor copy must not expose internal block language."
);

assertContains(
  /state === "delivery_exhausted"[\s\S]*?All showings used[\s\S]*?All available Spotlight showings have been used[\s\S]*?state === "correction_hold"[\s\S]*?Needs correction[\s\S]*?state === "none"[\s\S]*?No Spotlight saved[\s\S]*?state === "not_serving"[\s\S]*?Not showing[\s\S]*?cannot confirm the current Spotlight status/,
  "Public Shop owner Spotlight states must explain what happened in direct member language."
);

assertNotContains(
  /delivery-opportunity counter|new Spotlight presentations|impression guarantee|No saved Spotlight campaign|eligible placement is serving|cached campaign content|Opening Preview cannot restart its clock/,
  "Public Shop owner Spotlight states must not expose delivery-engine terminology."
);

assertNotContains(
  /data-public-shop-commerce-path="true"|Owner confirms|public-shop-commerce-path/,
  "Public Shop product shelf must not show placeholder Browse / Ask owner / Owner confirms chips."
);

assertNotContains(
  /shop-gallery\.product\.\$\{productOpenId\}\.contact|productAskActionWidth|<span>Ask<\/span>/,
  "Public Shop product cards must not duplicate the owner contact path inside every product block."
);

assertFileContains(
  shopDiaryVisualSmokeFile,
  shopDiaryVisualSmokeSource,
  /let activeAuthenticated = true[\s\S]*?if \(!activeAuthenticated\) \{[\s\S]*?json\(\{ detail: "Not authenticated" \}, 401\)[\s\S]*?async function preparePage\([\s\S]*?authenticated = true,[\s\S]*?viewerGmfnId = "GMFN-U-DIARY"[\s\S]*?localStorage\.removeItem\("access_token"\)[\s\S]*?14-public-shop-logged-out-open-product-390[\s\S]*?authenticated: false/,
  "Public Shop visual smoke must keep the logged-out opened-product screenshot without restoring duplicate product contact controls."
);


const mediaFrameInvocationCount =
  (shopGallerySource.match(/<SpotlightMediaFrame\b/g) || []).length;
if (mediaFrameInvocationCount !== expectedMediaFrameInvocations) {
  findings.push({
    file: shopGalleryFile,
    line: 1,
    message: `Public Shop media-frame invocation count changed from ${expectedMediaFrameInvocations} to ${mediaFrameInvocationCount}. Re-audit audio/video tap behavior before accepting this baseline.`,
    text: `SpotlightMediaFrame invocations: ${mediaFrameInvocationCount}`,
  });
}

assertContains(
  /<SpotlightMediaFrame[\s\S]*?audioUnlockLabel="Sound on"[\s\S]*?audioUnlockOffLabel="Muted"[\s\S]*?audioUnlockErrorLabel="Play"[\s\S]*?audioUnlockStyle=\{\{[\s\S]*?minWidth: isCompact \? 44 : 46[\s\S]*?width: isCompact \? 44 : 46[\s\S]*?height: isCompact \? 44 : 46[\s\S]*?minHeight: isCompact \? 44 : 46[\s\S]*?background: "transparent"/,
  "Public Shop mini Spotlight media audio control must keep an accessible fixed tap target with a compact translucent visual treatment."
);

assertContains(
  /function spotlightProductRailButtonStyle\([\s\S]*?const size = compact \? 44 : 46;[\s\S]*?background: "transparent"[\s\S]*?overflow: "visible"[\s\S]*?data-spotlight-product-actions="true"[\s\S]*?gap: isCompact \? 2 : 4/,
  "Public Shop Spotlight product controls must share consistent compact tap targets and spacing without a separate rail panel."
);

assertFileContains(
  publicShopStylesFile,
  publicShopStylesSource,
  /\.public-shop-spotlight-screen button\[data-media-control="true"\]::before[\s\S]*?inset: 7px;[\s\S]*?border: 0;[\s\S]*?background: rgba\(2, 18, 34, 0\.62\);[\s\S]*?backdrop-filter: blur\(6px\);[\s\S]*?:focus-visible[\s\S]*?outline: 2px solid #f2cf77 !important;/,
  "Spotlight media and engagement controls must remain compact translucent glass circles without persistent blue borders while retaining visible keyboard focus."
);

assertContains(
  /key='public-shop-spotlight-active-media'[\s\S]*?audioEnabled=\{spotlightSoundEnabled\}[\s\S]*?key=\{`public-shop-spotlight-preload-\$\{spotlightPreloadMediaKey\}`\}[\s\S]*?autoPlayVideo=\{false\}[\s\S]*?mutedVideo=\{true\}[\s\S]*?showAudioUnlock=\{false\}/,
  "Public Shop must keep one sound-authorized active Spotlight frame plus one separate muted, non-interactive preload frame."
);

assertContains(
  /visibleProducts\.map\(\(product, index\) => \{[\s\S]*?<SpotlightMediaFrame[\s\S]*?showVideoControls=\{isProductOpen\}[\s\S]*?autoPlayVideo=\{isProductOpen && focusedProductMediaIsVideo\}[\s\S]*?mutedVideo=\{true\}[\s\S]*?loopVideo=\{isProductOpen\}[\s\S]*?showAudioUnlock=\{hasVideoStory\}[\s\S]*?audioUnlockLabel="Sound on"[\s\S]*?audioUnlockOffLabel="Muted"[\s\S]*?audioUnlockErrorLabel="Play"[\s\S]*?minWidth: diaryMediaControlHeight[\s\S]*?width: diaryMediaControlHeight[\s\S]*?minHeight: diaryMediaControlHeight[\s\S]*?height: diaryMediaControlHeight[\s\S]*?maxHeight: diaryMediaControlHeight[\s\S]*?background: "rgba\(6,24,39,0\.74\)"/,
  "Only an opened public product video may autoplay and loop; compact grid videos stay still while media controls remain compact and tied to the product."
);

assertFileContains(
  mediaFrameFile,
  mediaFrameSource,
  /<SecondaryButton[\s\S]*?data-media-control="true"[\s\S]*?stableHeight=\{52\}[\s\S]*?debugId="spotlight-media-frame\.toggle-audio"[\s\S]*?title=\{audioUnlocked \? "Turn video sound off" : "Turn video sound on"\}/,
  "Shared SpotlightMediaFrame audio button must remain a stable media-control action."
);

assertContains(
  /function isInteractiveCardTarget\(target: EventTarget \| null\): boolean \{[\s\S]*?target\.closest\("button,a,input,select,textarea,\[role='button'\],\[data-media-control='true'\]"\)/,
  "Public Shop diary card taps must ignore buttons, links, fields, and media controls so audio/share/contact taps do not close the card."
);

assertContains(
  /className="shop-diary-card"[\s\S]*?gridTemplateRows: isProductOpen \? "1fr" : "auto auto"[\s\S]*?data-public-shop-product-image="true"[\s\S]*?objectFit: "cover"[\s\S]*?data-public-shop-product-info="true"[\s\S]*?gridTemplateColumns: isCompact[\s\S]*?Shop now/,
  "Public Shop product cards must retain bounded media, category, name, price, optional description, and compact information structure."
);

assertContains(
  /const showProductContactAction = !shopLoadFailed;/,
  "Owners and visitors must share the same public product action surface."
);
assertContains(
  /const productFocusScrollTopRef = useRef<number \| null>\(null\)[\s\S]*?const \[focusedProductMediaIndex, setFocusedProductMediaIndex\][\s\S]*?const toggleProductFocus = useCallback[\s\S]*?window\.scrollTo\(\{ top: restoreTop, left: 0, behavior: "auto" \}\)/,
  "Focused product viewing must preserve the existing Shop scroll position and restore it when the product view closes."
);
assertContains(
  /data-public-shop-product-image="true"[\s\S]*?debugId=\{`shop-gallery\.product\.\$\{productOpenId\}\.focus`\}[\s\S]*?onDoubleClick=\{\(\) => toggleProductFocus\(productOpenId\)\}[\s\S]*?onKeyDown=/,
  "Products must open the focused experience by double-tap/double-click with a keyboard-accessible alternative."
);
assertContains(
  /data-product-focused-view=\{isProductOpen \? "true" : "false"\}[\s\S]*?data-product-media-navigation="true"[\s\S]*?debugId=\{`shop-gallery\.product\.\$\{productOpenId\}\.media\.previous`\}[\s\S]*?debugId=\{`shop-gallery\.product\.\$\{productOpenId\}\.media\.next`\}/,
  "The focused product view must isolate the selected product and navigate only its available image/video media."
);
assertContains(
  /className="shop-diary-purchase-button"[\s\S]*?Shop now[\s\S]*?<\/PrimaryButton>/,
  "Product cards must keep a raised red Shop now action while the commercial helper preserves request-quote safety."
);
assertFileContains(
  publicShopStylesFile,
  publicShopStylesSource,
  /\.shop-diary-purchase-button \{[\s\S]*?linear-gradient\(180deg, #f24a4f 0%, #d62828 52%, #b91f2a 100%\)[\s\S]*?inset 0 1px 0[\s\S]*?\.shop-diary-purchase-button:focus-visible/,
  "Shop now must use a restrained raised red treatment with a preserved visible focus state."
);

assertContains(
  /title=\{shopLocationText\}[\s\S]*?\{"\\uD83D\\uDCCD"\}[\s\S]*?\{shopLocationText\}/,
  "Opened visitor products must show the safe Shop location context without repeating the Shop name inside its own Shop."
);

assertContains(
  /debugId=\{`shop-gallery\.product\.\$\{productOpenId\}\.purchase`\}[\s\S]*?debugId=\{`shop-gallery\.product\.\$\{productOpenId\}\.toggle`\}[\s\S]*?debugId=\{`shop-gallery\.product\.\$\{productOpenId\}\.save`\}[\s\S]*?debugId=\{`shop-gallery\.product\.\$\{productOpenId\}\.share`\}[\s\S]*?debugId=\{`shop-gallery\.product\.\$\{productOpenId\}\.similar-products`\}/,
  "Opened visitor products must lead with Request to buy or Request quote, then keep the compact Close, Like, Share, See similar products and optional voice rail."
);

assertContains(
  /readPublicShopPurchaseDraft[\s\S]*?params\.set\("purchase", "1"\)[\s\S]*?writePublicShopPurchaseDraft\(draft\)[\s\S]*?createMarketplacePurchaseIntention\([\s\S]*?origin_source: "shop"[\s\S]*?created\.purchase_continuation[\s\S]*?focus=conversation/,
  "Public Shop purchase requests must preserve one retry identity, return to the exact product after sign-in, revalidate through the purchase-intention API, and open the private conversation."
);

assertContains(
  /data-shop-purchase-card="true"[\s\S]*?Sending this request is not an agreement[\s\S]*?payment report is not bank verification[\s\S]*?debugId="shop-gallery\.product\.purchase\.confirm"[\s\S]*?Need more information\? Ask seller/,
  "Opening the Shop purchase card must be write-free, separate request from agreement and payment, and preserve seller enquiry as secondary."
);

assertContains(
  /const hasProductVoice =[\s\S]*?positiveNumber\(product\.voiceAttachmentId\) > 0[\s\S]*?!product\.voiceDeletedAt[\s\S]*?const showProductVoiceAction =[\s\S]*?\{showProductVoiceAction \? \([\s\S]*?<ShopVoiceNotePlayer[\s\S]*?publicAccess[\s\S]*?debugId=\{`shop-gallery\.product\.\$\{productOpenId\}\.voice\.listen`\}[\s\S]*?symbolOnly[\s\S]*?symbolSize=\{diaryActionWidth\}[\s\S]*?symbolVariant="player"/,
  "An active product voice note must appear as a compact, deliberate visitor microphone action and never expose a deleted note."
);

assertContains(
  /const showProductVoiceAction =[\s\S]*?\{showProductVoiceAction \? \([\s\S]*?<ShopVoiceNotePlayer[\s\S]*?publicAccess[\s\S]*?debugId=\{`shop-gallery\.product\.\$\{productOpenId\}\.voice\.listen`\}[\s\S]*?symbolOnly[\s\S]*?symbolVariant="player"/,
  "Owners and visitors must retain one compact product voice-note playback action without restoring the large overlay."
);

assertContains(
  /function similarProductsPath\(product: ShopProduct\)[\s\S]*?params\.set\("q", productDisplayTitle\(product\)\)[\s\S]*?params\.set\("source", "similar-products"\)[\s\S]*?params\.set\("return_to", publicShopReturnPath\)[\s\S]*?return `\/discover\?\$\{params\.toString\(\)\}`;/,
  "See similar products must reuse Public Discovery and preserve a return path to the originating Shop product."
);

assertContains(
  /data-public-shop-product-update-ticker="true"[\s\S]*?debugId="shop-gallery\.welcome-voice\.listen"[\s\S]*?data-public-shop-bottom-navigation="true"/,
  "Public Shop must keep the existing written/audio update control compact and place the Shop, Spotlight, and Vault selector after Products & Services."
);

assertContains(
  /function renderShopShareButton\([\s\S]*?buttonLabel=\{buttonLabel\}[\s\S]*?stableHeight=\{isCompact \? 46 : 54\}[\s\S]*?debugId=\{debugId\}/,
  "Public Shop Share must remain one reusable stable action."
);

assertContains(
  /className="public-shop-action-row"[\s\S]*?gridTemplateColumns: shopOptionsOwner[\s\S]*?\{renderShopShareButton\(\)\}[\s\S]*?debugId="shop-gallery\.public-shop\.billboard-follow"[\s\S]*?debugId="shop-gallery\.verify-shop\.toggle"[\s\S]*?debugId="shop-gallery\.owner-contact\.choose"/,
  "Visitors must receive one aligned Share, Copy link, Follow shop, Verify, and WhatsApp Billboard action row while owners retain their existing actions."
);

assertContains(
  /!isCompact \? \([\s\S]*?className="public-shop-status-strip"[\s\S]*?Community Record[\s\S]*?Shop items[\s\S]*?Private Vault[\s\S]*?Trust Identity[\s\S]*?\) : null/,
  "Public Shop phone first surface must hide the repeated four-part status strip."
);

assertContains(
  /id="public-shop-owner-contact-panel"[\s\S]*?padding: isCompact \? "8px" : "12px"[\s\S]*?gridTemplateColumns: isCompact[\s\S]*?"minmax\(0, 0\.78fr\) minmax\(0, 1\.22fr\)"[\s\S]*?Contact owner[\s\S]*?WhatsApp[\s\S]*?Choose chat or call\.[\s\S]*?stableHeight=\{isCompact \? 40 : 48\}[\s\S]*?debugId="shop-gallery\.owner-contact\.whatsapp-chat"[\s\S]*?<span>Chat<\/span>[\s\S]*?stableHeight=\{isCompact \? 40 : 48\}[\s\S]*?debugId="shop-gallery\.owner-contact\.phone-call"[\s\S]*?<span>Call<\/span>/,
  "Public Shop owner contact panel must stay a compact chooser opened from the single WhatsApp surface button."
);

assertNotContains(
  /<span>WhatsApp chat<\/span>|<span>Call phone<\/span>|Pick chat or a direct call\./,
  "Public Shop must not expose the old busy contact-panel labels; the main surface stays one WhatsApp button and the opened chooser stays Chat/Call."
);

assertContains(
  /className="public-shop-options-panel"[\s\S]*?open=\{shopOptionsOpen\}[\s\S]*?debugId="shop-gallery\.options\.toggle"|className="public-shop-options-panel"[\s\S]*?data-public-shop-options="secondary"/,
  "Public Shop follow and owner controls must stay collapsed behind one tactile Shop options row on phone and desktop."
);

assertFileContains(
  publicShopStylesFile,
  publicShopStylesSource,
  /\.public-shop-neon-environment \[data-gmfn-action-root="true"\][\s\S]*?@supports \(\(-webkit-mask-composite: xor\) or \(mask-composite: exclude\)\)[\s\S]*?animation: public-shop-button-neon-travel 8s linear infinite alternate;[\s\S]*?@keyframes public-shop-button-neon-travel/,
  "Public Shop must keep the approved travelling neon rim on stable actions outside the owner-corrected Spotlight exception."
);

assertFileContains(
  publicShopStylesFile,
  publicShopStylesSource,
  /\.public-shop-spotlight-action-row \[data-gmfn-action-root="true"\] \{[\s\S]*?border: 0 !important;[\s\S]*?outline: 0;[\s\S]*?\.public-shop-spotlight-action-row \[data-gmfn-action-root="true"\]::after \{[\s\S]*?display: none !important;[\s\S]*?:focus-visible[\s\S]*?outline: 2px solid #f2cf77;/,
  "Spotlight actions must suppress persistent blue rims while retaining a gold keyboard-focus indicator."
);

assertFileContains(
  publicShopStylesFile,
  publicShopStylesSource,
  /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\[data-gmfn-action-root="true"\]::after[\s\S]*?animation: none !important;/,
  "Public Shop neon button rims must stop moving when the user prefers reduced motion."
);

assertNotContains(
  /public-shop-neon-environment[\s\S]{0,120}\[data-public-shop-neon-action="true"\]/,
  "Public Shop must not limit the founder-approved neon rim to a partial action allowlist."
);

assertContains(
  /data-public-shop-reveal-controls="true"[\s\S]*?order: routeDiaryEntryId > 0 \? 3 : 2/,
  "Public Shop must keep Products first, the compact reveal controls second, and Spotlight content third, while exact shared Shop Updates retain focused priority."
);
assertContains(
  /id="public-shop-more-panel"[\s\S]*?data-public-shop-more="secondary"[\s\S]*?order: routeDiaryEntryId > 0 \? 1 : 3[\s\S]*?data-public-shop-secondary-features="spotlight-vault"/,
  "Public Shop secondary Spotlight and Vault content must stay behind the shared reveal panel with the focused-update priority order."
);
assertContains(
  /id=\{PUBLIC_SHOP_PRODUCTS_ANCHOR\}[\s\S]*?order: routeDiaryEntryId > 0 \? 2 : 1/,
  "Products & Services must remain the first normal surface and move ahead of the reveal panel for an exact shared update."
);

assertContains(
  /data-public-shop-reveal-controls="true"[\s\S]*?debugId="shop-gallery\.toggle-all-products"[\s\S]*?debugId="shop-gallery\.more\.compact-toggle"[\s\S]*?id="public-shop-more-panel"/,
  "Public Shop must keep Show more, the dynamic Spotlight disclosure, and secondary content behind the existing reveal controls."
);

assertNotContains(
  /CommunityProofPanel|Why trust this shop\?/,
  "Public Shop Verify must not restore the removed long-form trust-reading card."
);

assertNotContains(
  /if \(isCompact && publicShopSpotlightActive\)[\s\S]*?setShopMoreOpen\(true\)/,
  "A live Spotlight must not force the phone disclosure open and lengthen the page before the visitor asks to see it."
);

assertContains(
  /data-public-shop-exact-update=\{routeDiaryEntryId > 0 \? "true" : "false"\}[\s\S]*?data-public-shop-secondary-features="spotlight-vault"/,
  "An exact shared Shop Update must hide unrelated Spotlight and Vault content while keeping the requested update visible."
);

assertContains(
  /const productsServicesTickerMessages = liveShopDiaryEntries[\s\S]*?firstMeaningful\(entry\.note\)[\s\S]*?formatShopUpdateAge\(entry\.occurred_at \|\| entry\.created_at\)[\s\S]*?const productsServicesUpdateText =/,
  "Products & Services must use genuine published diary text and its recorded elapsed time, without a fabricated count or message fallback."
);

assertContains(
  /targetId === PUBLIC_SHOP_DIARIES_ANCHOR && routeDiaryEntryId > 0[\s\S]*?target\.scrollIntoView\(\{ block: "start", inline: "nearest", behavior: "auto" \}\)/,
  "An exact shared Shop Update must force the requested update to the landing position instead of accepting a merely visible lower-page card."
);

assertContains(
  /display: isCompact \? "none" : "grid"[\s\S]*?className="public-shop-brandbar"|className="public-shop-brandbar"[\s\S]*?display: isCompact \? "none" : "grid"/,
  "Public Shop phone must keep the duplicate GSN brand bar off the first surface."
);

assertNotContains(
  /autoRevealDiariesKeyRef|revealGalleryTarget\(PUBLIC_SHOP_DIARIES_ANCHOR\)/,
  "Public Shop must not skip identity and products by automatically jumping ordinary visits to Shop Update."
);

assertContains(
  /debugId="shop-gallery\.spotlight\.primary-follow"[\s\S]*?debugId="shop-gallery\.spotlight\.primary-commercial-action"/,
  "Public Shop Spotlight must keep source-aware visitor follow and commercial actions in the principal action area."
);

assertNotContains(
  /className="public-shop-spotlight-badge"/,
  "Public Shop Spotlight must not reserve action-row space for a redundant decorative Spotlight badge."
);

assertNotContains(
  /shop-gallery\.spotlight\.phone-call|shop-gallery\.spotlight\.contact\.choose|shop-gallery\.spotlight\.view-details|miniSpotlightView\.availabilityLabel|miniSpotlightView\.ownerLabel|miniSpotlightView\.categoryLabel/,
  "Public Shop Spotlight must not restore call/details/source/availability clutter on the active Spotlight card."
);

assertNotContains(
  /shop-gallery\.open-spotlight-preview|debugId="shop-gallery\.spotlight\.whatsapp"|isCompact \? "Open" : "Explore"/,
  "Public Shop Spotlight must not show the old Open/Explore redirect action; Spotlight visitors should contact the active media owner instead."
);

assertContains(
  /debugId=\{`shop-gallery\.product\.\$\{productOpenId\}\.toggle`\}[\s\S]*?debugId=\{`shop-gallery\.product\.\$\{productOpenId\}\.owner-share`\}[\s\S]*?debugId=\{`shop-gallery\.product\.\$\{productOpenId\}\.paid-placement`\}[\s\S]*?display: isProductOpen \? "inline-flex" : "none"/,
  "Public Shop product action dock must keep one always-available open/close control and reveal owner Share and Paid Repost only inside the opened product card."
);

assertContains(
  /className="shop-diary-card"[\s\S]*?border: "1px solid #E5E7EB"[\s\S]*?background: "#FFFFFF"[\s\S]*?position: "relative"/,
  "Public Shop product cards must keep compact two-part geometry, white backgrounds, and restrained borders."
);
assertContains(
  /className="shop-diary-card"[\s\S]*?data-product-open=\{isProductOpen \? "true" : "false"\}/,
  "Public Shop product cards must expose their open state so closed-only framing cannot alter the opened product presentation."
);
assertFileContains(
  publicShopStylesFile,
  publicShopStylesSource,
  /\.shop-diary-card\[data-product-open="false"\] \{[\s\S]*?border: 0 !important;[\s\S]*?background: transparent !important;[\s\S]*?box-shadow: none !important;[\s\S]*?\.shop-diary-card\[data-product-open="false"\] \[data-public-shop-product-image="true"\][\s\S]*?border: 0 !important;[\s\S]*?\.shop-diary-card\[data-product-open="false"\] \[data-public-shop-product-info="true"\][\s\S]*?border-radius: 0 0 14px 14px;/,
  "Closed Shop product cards must remove the outer casing while keeping a joined full-bleed media and information composition."
);
assertContains(
  /data-product-media-indicators="closed"[\s\S]*?data-product-media-symbol="video"[\s\S]*?data-product-media-symbol="audio"/,
  "Closed Shop media must keep audio availability discoverable as a compact overlay instead of a separate media strip."
);
assertFileContains(
  publicShopStylesFile,
  publicShopStylesSource,
  /\.shop-diary-audio-badge \{[\s\S]*?border: 1px solid rgba\(255, 255, 255, 0\.68\)[\s\S]*?backdrop-filter: blur\(5px\);/,
  "Shop media audio availability must use a restrained overlay treatment."
);

assertContains(
  /const existingOpenProductHeight = isCompact \? 430 : 380;[\s\S]*?const visitorPurchaseActionHeight = isCompact \? 44 : 48;[\s\S]*?const visitorOpenProductHeight =/,
  "Public Shop retains bounded product media and a stable purchase-action height for commercial continuity."
);
assertContains(
  /visibleProducts\.map\(\(product, index\) => \{[\s\S]*?<SpotlightMediaFrame[\s\S]*?mediaStyle=\{\{[\s\S]*?objectFit: "cover"[\s\S]*?objectPosition: "center"[\s\S]*?\}\}[\s\S]*?productImageUrl \? \([\s\S]*?<img[\s\S]*?objectFit: "cover"[\s\S]*?objectPosition: "center"/,
  "Public Shop Products & Services media must fill the opened screen without distortion instead of leaving portrait side bars."
);

assertContains(
  /className="public-shop-section public-shop-spotlight"[\s\S]*?data-spotlight-layout="unified-spotlight-stage"[\s\S]*?position: spotlightImmersiveOpen \? "fixed" : "relative"[\s\S]*?border: 0[\s\S]*?background: spotlightImmersiveOpen \? "#000000" : "transparent"[\s\S]*?boxShadow: "none"/,
  "Public Shop Spotlight must use the approved unified stage instead of restoring a separate white information card."
);

assertContains(
  /const spotlightScreenHeight = spotlightImmersiveOpen[\s\S]*?"100dvh"[\s\S]*?data-spotlight-layout="unified-spotlight-stage"[\s\S]*?position: spotlightImmersiveOpen \? "fixed" : "relative"[\s\S]*?background: spotlightImmersiveOpen \? "#000000" : "transparent"/,
  "Public Shop Spotlight must keep responsive staging and exact viewport-height fullscreen media.",
);

assertContains(
  /key='public-shop-spotlight-active-media'[\s\S]*?showBackdrop=\{false\}[\s\S]*?frameStyle=\{\{[\s\S]*?background: "#000000"[\s\S]*?objectFit: "cover"/,
  "Public Shop active Spotlight media must fill its screen with controlled cover fitting and no fabricated backdrop.",
);

assertContains(
  /public-shop-spotlight-preload-[\s\S]*?showBackdrop=\{false\}[\s\S]*?frameStyle=\{\{[\s\S]*?background: '#000000'[\s\S]*?objectFit: 'cover'/,
  "Public Shop preloaded Spotlight media must use the same controlled cover fitting during handoff.",
);

assertContains(
  /const spotlightScreenHeight = spotlightImmersiveOpen[\s\S]*?"100dvh"[\s\S]*?className="public-shop-spotlight-stage"[\s\S]*?gridTemplateRows: spotlightImmersiveOpen[\s\S]*?"minmax\(0, 1fr\)"[\s\S]*?gridRow: spotlightImmersiveOpen \? "1" : "2"[\s\S]*?position: spotlightImmersiveOpen \? "absolute" : "relative"[\s\S]*?bottom: spotlightImmersiveOpen/,
  "Public Shop fullscreen Spotlight must give media the complete viewport and overlay its action row instead of subtracting media height."
);

assertNotContains(
  /data-spotlight-information-panel="true"|data-spotlight-layout="screen-and-information"/,
  "Public Shop Spotlight must not restore the removed separate information panel or its former layout contract."
);

assertContains(
  /data-public-shop-product-update-ticker="true"[\s\S]*?P&amp;S Update[\s\S]*?signedInOwnsShop \? \([\s\S]*?debugId="shop-gallery\.products-services\.manage"[\s\S]*?shortcut="shop-diary"/,
  "The P&S Update surface must keep one clean heading and the existing owner management destination at the heading row."
);

assertNotContains(
  /Aberdeen/,
  "Public Shop Spotlight must not hardcode the screenshot's example location."
);

assertFileContains(
  publicShopStylesFile,
  publicShopStylesSource,
  /\.public-shop-product-update-ticker \{[\s\S]*?position: relative;[\s\S]*?background: transparent;[\s\S]*?\.public-shop-spotlight-stage[\s\S]*?border: 0;[\s\S]*?border-radius: 20px;[\s\S]*?background: #000000;[\s\S]*?box-shadow: none;/,
  "The integrated P&S update must retain its base ticker contract and must not restore Spotlight framing."
);

assertFileContains(
  publicShopStylesFile,
  publicShopStylesSource,
  /\.public-shop-neon-environment \.public-shop-inner \{[\s\S]*?border-inline: 0;[\s\S]*?box-shadow: none;/,
  "Public Shop must keep its interior free of decorative side borders and side glow."
);
assertFileContains(
  publicShopStylesFile,
  publicShopStylesSource,
  /@media \(max-width: 520px\)[\s\S]*?\.public-shop-neon-environment \.public-shop-section\.public-shop-spotlight \{[\s\S]*?width: calc\(100% \+ 20px\);[\s\S]*?margin-inline: -10px;[\s\S]*?data-spotlight-immersive="true"[\s\S]*?width: 100dvw;[\s\S]*?margin-inline: 0;[\s\S]*?\.public-shop-spotlight-stage \{[\s\S]*?border-radius: 0;/,
  "Phone Spotlight must break out of the Public Shop side padding so no page-colour rails remain beside the media or dock."
);
assertFileContains(
  publicShopStylesFile,
  publicShopStylesSource,
  /\.public-shop-neon-environment \.public-shop-section\.public-shop-spotlight \{[\s\S]*?outline: 0;[\s\S]*?border-color: transparent;/,
  "Spotlight must opt out of the generic Public Shop section outline."
);


assertFileNotContains(
  publicShopStylesFile,
  publicShopStylesSource,
  /public-shop-inner::before|public-shop-inner::after/,
  "Public Shop must not recreate the removed full-height neon rail pseudo-elements."
);
assertFileNotContains(
  publicShopStylesFile,
  publicShopStylesSource,
  /radial-gradient\(ellipse at -10%|radial-gradient\(ellipse at 110%/,
  "Public Shop must not recreate side-positioned showroom gradients that read as vertical rails."
);
assertFileContains(
  publicShopStylesFile,
  publicShopStylesSource,
  /@media \(max-width: 520px\) \{[\s\S]*?\.public-shop-neon-environment \.public-shop-inner \{[\s\S]*?background: rgba\(2, 8, 26, 0\.78\);[\s\S]*?box-shadow: none;/,
  "The phone breakpoint must not restore Public Shop side gradients or inset rail shadows."
);

assertFileNotContains(
  publicShopStylesFile,
  publicShopStylesSource,
  /@media \(max-width: 520px\) \{[\s\S]*?\.public-shop-neon-environment \.public-shop-inner \{[\s\S]*?linear-gradient\(90deg|@media \(max-width: 520px\) \{[\s\S]*?\.public-shop-neon-environment \.public-shop-inner \{[\s\S]*?inset 12px 0/,
  "The phone breakpoint must not recreate either side-rail gradient or inset shadow."
);

assertFileContains(
  publicShopStylesFile,
  publicShopStylesSource,
  /\.public-shop-stack \{[\s\S]*?grid-template-columns: minmax\(0, 1fr\);[\s\S]*?min-width: 0;[\s\S]*?max-width: 100%;[\s\S]*?\.public-shop-stack > \*,[\s\S]*?\.public-shop-compact-reveal-row,[\s\S]*?\.shop-diaries-grid,[\s\S]*?\.shop-diary-card \{[\s\S]*?min-width: 0;[\s\S]*?max-width: 100%;/,
  "Public Shop's shared stack, reveal controls, product grid, and cards must remain width-contained on phone viewports."
);

assertFileContains(
  publicShopStylesFile,
  publicShopStylesSource,
  /\.public-shop-product-update-viewport \{[\s\S]*?border: 0;[\s\S]*?border-radius: 0;[\s\S]*?background: transparent;[\s\S]*?box-shadow: none;[\s\S]*?\.public-shop-product-update-message \{[\s\S]*?text-shadow:/,
  "The scrolling P&S message must sit directly over Spotlight media without a separate blue banner, border, or shadow while retaining readable text contrast."
);

assertContains(
  /labelWithShopIcon\("cart", "Products & Services"\)[\s\S]*?id=\{PUBLIC_SHOP_DIARIES_ANCHOR\}[\s\S]*?data-public-shop-product-update-ticker="true"[\s\S]*?P&amp;S Update/,
  "The compact P&S Update must be rendered directly inside the Products & Services section rather than the Spotlight media surface."
);

assertFileContains(
  shopDiaryVisualSmokeFile,
  shopDiaryVisualSmokeSource,
  /17-public-shop-live-spotlight-360[\s\S]*?17-public-shop-live-spotlight-390[\s\S]*?17-public-shop-live-spotlight-430[\s\S]*?spotlightLayout !== "unified-spotlight-stage"[\s\S]*?spotlightInformationPanelPresent[\s\S]*?spotlightScreenHeight < 320[\s\S]*?spotlightScreenHeight > 680[\s\S]*?spotlightActionCount < 2[\s\S]*?scrollWidth > metrics\.innerWidth/,
  "The Public Shop visual smoke must cover unified Spotlight geometry and overflow at 360px, 390px, and 430px."
);
assertContains(
  /const \[spotlightInformationOpen, setSpotlightInformationOpen\][\s\S]*?window\.innerWidth > 980[\s\S]*?const spotlightInformationTitle =[\s\S]*?miniSpotlight\?\.sourceProductTitle[\s\S]*?miniSpotlightView\.title[\s\S]*?debugId="shop-gallery\.more\.compact-toggle"[\s\S]*?data-spotlight-information-disclosure=[\s\S]*?aria-expanded=[\s\S]*?spotlightInformationOpen[\s\S]*?data-spotlight-information-title="true"[\s\S]*?\? "\\u25B4"[\s\S]*?: "\\u25BE"[\s\S]*?data-spotlight-information-popover="true"[\s\S]*?data-spotlight-information-details="true"/,
  "Public Shop Spotlight must bind the rotating title to the upper disclosure, start collapsed on phone, use arrow signs, and relocate complete details into a bounded upper popover."
);

assertNotContains(
  /className="public-shop-spotlight-information-overlay"|debugId="shop-gallery\.spotlight\.information-toggle"/,
  "Public Shop Spotlight must not restore the redundant lower description card or its separate toggle."
);


assertContains(
  /id=\{PUBLIC_SHOP_DIARIES_ANCHOR\}[\s\S]*?className="public-shop-product-update-ticker public-shop-product-update-card"[\s\S]*?data-public-shop-product-update-ticker="true"/,
  "Public Shop must keep the existing Shop Update anchor on the integrated Products & Services component."
);

assertContains(
  /className="shop-diary-card"[\s\S]*?border: "1px solid #E5E7EB"[\s\S]*?background: "#FFFFFF"[\s\S]*?boxShadow: "0 4px 12px rgba\(8,38,67,0\.06\)"/,
  "Public Shop product cards must keep white backgrounds, neutral borders, and restrained elevation."
);

assertContains(
  /function productDisplayRank\([\s\S]*?createdMs[\s\S]*?id[\s\S]*?function isNewerProductCandidate\([\s\S]*?candidateRank\.createdMs[\s\S]*?candidateRank\.id > currentRank\.id[\s\S]*?function arrangeProductsByPublicBlock\([\s\S]*?const safeSlotCount = clampGallerySlotsTotal\(slotCount\)[\s\S]*?\{ length: safeSlotCount \}[\s\S]*?if \(slotNumber >= 1 && slotNumber <= safeSlotCount\) \{[\s\S]*?isNewerProductCandidate\(item, slots\[slotNumber - 1\]\)[\s\S]*?slots\[slotNumber - 1\] = item;[\s\S]*?return;[\s\S]*?overflow\.push\(item\);/,
  "Public Shop arranged product/service blocks must keep the newest product for a numbered block and must not spill duplicate same-block products into another visible card."
);

const rawActionPattern = /data-gmfn-action-root|data-cta-id/g;
while ((match = rawActionPattern.exec(shopGallerySource))) {
  findings.push({
    file: shopGalleryFile,
    line: lineAt(shopGallerySource, match.index),
    message:
      "Public Shop page must not bypass shared stable primitives with raw action roots.",
    text: shopGallerySource
      .slice(match.index, match.index + 160)
      .replace(/\s+/g, " "),
  });
}
const rawButtons = Array.from(shopGallerySource.matchAll(/<button\b/g));
if (
  rawButtons.length !== 0 ||
  !/<StableButton[\s\S]*?debugId="shop-gallery\.connect\.toggle"[\s\S]*?data-debug-id="shop-gallery\.connect\.toggle"/.test(
    shopGallerySource
  )
) {
  findings.push({
    file: shopGalleryFile,
    line: 1,
    message:
      "All Public Shop page actions must use shared stable primitives, including the hero Connect disclosure.",
    text: `raw button count: ${rawButtons.length}`,
  });
}

if (findings.length > 0) {
  console.error("Public Shop button inventory audit failed:");
  for (const finding of findings) {
    console.error(
      `- ${finding.file}:${finding.line} ${finding.message}\n  ${finding.text}`
    );
  }
  process.exit(1);
}

console.log(
  `Public Shop button inventory audit passed: ${sourceCounts.total} page stable action templates ` +
    `(${sourceCounts.PrimaryButton} PrimaryButton, ${sourceCounts.SecondaryButton} SecondaryButton, ` +
    `${sourceCounts.StableCtaLink} StableCtaLink), ${existingWorkflowPlusShortcuts.length} existing-workflow plus shortcuts, ${nativeFields.length} native fields, ` +
    `${expectedSignedInShortcutCount} signed-in shortcut route links, ` +
    `${expectedInstallPromptActions} install prompt action, ` +
    `${expectedMediaFrameInvocations} media-frame invocation families, ` +
    `${expectedSharedMediaAudioActionTemplates} shared audio action template, ` +
    `${expectedSocialTagActionTemplates} social tag action template, ` +
    `${expectedWholeRouteActionFamilies} whole-route action template families total.`
);
