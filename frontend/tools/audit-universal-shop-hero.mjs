/* global console, process */

import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = {
  selector: "src/lib/shopHeroSelection.ts",
  component: "src/components/shop/UniversalShopHero.tsx",
  entrance: "src/components/shop/GsnShopEntranceAnimation.tsx",
  publicHero: "src/components/shop/PublicShopPhotoHero.tsx",
  gallery: "src/pages/ShopGalleryPage.tsx",
  assets: "src/pages/ShopAssetsPage.tsx",
};
const source = Object.fromEntries(
  Object.entries(files).map(([key, relativePath]) => [
    key,
    readFileSync(join(frontendRoot, relativePath), "utf8"),
  ])
);
const findings = [];
for (const { assetPath, minimumBytes } of [
  {
    assetPath: "public/branding/gsn-shop-entrance-approved.mp4",
    minimumBytes: 1_200_000,
  },
  {
    assetPath: "public/branding/gsn-shop-entrance-approved-poster.jpg",
    minimumBytes: 100_000,
  },
  {
    assetPath: "public/branding/gsn-blessed-satch-marketplace-billboard.webp",
    minimumBytes: 200_000,
  },
]) {
  const absolutePath = join(frontendRoot, assetPath);
  if (!existsSync(absolutePath)) {
    findings.push({ file: assetPath, message: "The approved shop-entrance asset is missing." });
  } else if (statSync(absolutePath).size < minimumBytes) {
    findings.push({
      file: assetPath,
      message: "The approved sharp shop-entrance delivery asset has been replaced by an undersized source.",
    });
  }
}

function requireText(fileKey, text, message) {
  if (source[fileKey].includes(text)) return;
  findings.push({ file: files[fileKey], message });
}

function forbidText(fileKey, text, message) {
  if (!source[fileKey].includes(text)) return;
  findings.push({ file: files[fileKey], message });
}

const shopIndex = source.selector.indexOf("if (selectedShopImage");
const productIndex = source.selector.indexOf("const selectedProduct");
const fallbackIndex = source.selector.lastIndexOf('kind: "fallback"');
if (!(shopIndex >= 0 && productIndex > shopIndex && fallbackIndex > productIndex)) {
  findings.push({
    file: files.selector,
    message:
      "Merchant-led hero source order must remain owner-selected shop photo, eligible public product photo, then neutral fallback.",
  });
}

requireText("selector", 'product.isActive !== false', "Inactive product media must never enter the public hero selector.");
requireText("selector", 'publicModes.has(mode)', "Only known public visibility modes may enter the hero selector.");
requireText("selector", "product.imageAvailable !== false", "Known-missing product media must be rejected.");
requireText("selector", "!brokenImageUrls[imageUrl]", "Broken media must fall through deterministically.");
for (const forbidden of ["Spotlight", "spotlight", "ShopDiary", "shopDiary", "TrustSlip", "trustSlip"]) {
  forbidText("selector", forbidden, `Universal Shop Hero selector must not depend on ${forbidden}.`);
}

requireText("component", 'data-universal-shop-hero="true"', "The shared hero component contract is missing.");
requireText("component", "onError={() => onImageError?.(source.imageUrl)}", "Hero image failures must trigger fallback selection.");
requireText("component", 'data-shop-hero-artwork={source.kind === "shop" && source.imageUrl ? "true" : "false"}', "Merchant artwork mode is missing.");
requireText("component", 'name="shop-storefront"', "Neutral GSN storefront fallback is missing.");
requireText("entrance", 'data-gsn-shop-entrance-animation="true"', "The approved shared shop-entrance contract is missing.");
requireText("entrance", 'data-gsn-shop-entrance-video="true"', "The approved shop entrance must render as video.");
requireText("entrance", "autoPlay", "The muted shop entrance must start automatically.");
requireText("entrance", "muted", "The shop entrance must remain muted on public surfaces.");
requireText("entrance", "loop", "The shop entrance must continue without changing links.");
requireText("entrance", "playsInline", "The shop entrance must remain inline on phones.");
requireText("entrance", 'preload="auto"', "The approved entrance must preload enough media to minimise phone loop stalls.");
requireText("entrance", 'data-gsn-shop-loop-cover="true"', "The exact approved poster must cover the brief decoder gap at each video loop.");
requireText("entrance", "onSeeking={showLoopCover}", "Loop seeking must show the approved poster instead of a blank video frame.");
requireText("entrance", "onPlaying={hideLoopCover}", "The loop cover must clear only after video playback resumes.");
requireText("entrance", "/branding/gsn-shop-entrance-approved.mp4", "The approved cropped storefront asset is missing.");
requireText("entrance", "/branding/gsn-shop-entrance-approved-poster.jpg", "The approved storefront poster fallback is missing.");
requireText("publicHero", 'data-public-shop-photo-hero="true"', "The full-width Public Shop photo hero contract is missing.");
requireText("publicHero", 'data-shop-hero-boundary="single-neon"', "Public Shop must keep one restrained neon hero boundary.");
requireText("publicHero", "<UniversalShopHero", "Public Shop must reuse the shared hero renderer.");
requireText("publicHero", 'data-public-shop-artwork-mode={hasMerchantArtwork ? "merchant" : "fallback"}', "Public Shop must distinguish saved merchant artwork from fallback presentation.");
requireText("publicHero", 'aspectRatio: hasMerchantArtwork ? "3 / 2" : "430 / 414"', "Saved merchant artwork must preserve the approved billboard proportions.");
requireText("publicHero", 'data-public-shop-accessible-name="true"', "Merchant artwork must retain the real shop name as accessible text.");
requireText("publicHero", 'data-public-shop-category-text="true"', "Shop category must remain real text outside the artwork.");
requireText("publicHero", "ownerAction", "Owner controls must remain connected to the shared hero.");
requireText("publicHero", 'data-public-shop-identity-overlay="true"', "The transparent shop-identity overlay contract is missing.");
requireText("publicHero", 'data-public-shop-identity-actions="true"', "Shop category and owner Edit Shop must share one compact identity-action row.");
requireText("publicHero", 'flexWrap: compact ? "nowrap" : "wrap"', "The phone identity actions must not stack over the shop entrance.");
requireText("publicHero", 'rgba(3,20,36,0.25)', "Shop identity must remain readable without hiding the animated entrance behind an opaque card.");
forbidText("publicHero", 'background: "rgba(3,20,36,0.50)"', "The old obstructive shop-identity card must not return.");
forbidText("publicHero", 'clipPath: "polygon(0 0, 100% 0, 55% 46%, 100% 100%, 0 100%)"', "The artificial gold strip must not return.");
requireText("gallery", 'className="public-shop-signboard"', "The Public Shop signboard wrapper is missing.");
requireText("gallery", 'outline: "none"', "The signboard wrapper must not add a second boundary around the hero.");
requireText("gallery", 'background: "transparent"', "The heavy white signboard frame must remain removed.");
forbidText("gallery", 'repeating-linear-gradient(135deg, transparent 0 34px', "The redundant signboard decoration must not return.");

requireText("gallery", "selectShopHeroSource({", "Public Shop must use the deterministic selector.");
requireText("gallery", "image_url_available === false", "Public Shop must respect backend media availability.");
requireText("gallery", "<PublicShopPhotoHero", "Public Shop must render the full-width photo-led hero component.");
forbidText("gallery", "src?.profile_image_url", "Public Shop must not silently inherit profile portraits.");

requireText("assets", "Use my GSN portrait (optional)", "Shop Picture must expose portrait reuse only as an optional disclosure.");
requireText("assets", "Use this portrait publicly", "Portrait reuse must require explicit public-use consent.");
requireText("assets", "new File(", "Portrait reuse must create an independent shop-media file.");
requireText("assets", "setShopPreviewFromFile(profilePortraitFile)", "Portrait reuse must enter the ordinary shop preview path.");
requireText("assets", "uploadMarketplaceImageFile(shopSelectedFile)", "Selected portraits must use the existing marketplace image engine.");
requireText("assets", '<GsnShopEntranceAnimation compact fit="cover" />', "The owner billboard preview must use the approved animated entrance.");
requireText("assets", 'data-shop-supporting-picture-preview="true"', "The existing owner-selected shop picture must remain visibly reviewable.");
requireText(
  "assets",
  "shop picture will not",
  "Portrait reuse must explain that the shop picture does not silently track profile changes."
);
requireText(
  "assets",
  "change automatically when your profile portrait changes",
  "Portrait consent copy must explain that shop media does not silently track profile changes."
);

if (findings.length) {
  console.error("Universal Shop Hero audit failed:\n");
  for (const finding of findings) {
    console.error(`- ${finding.file}: ${finding.message}`);
  }
  process.exit(1);
}

console.log("Universal Shop Hero audit passed.");
console.log("Supporting image order: owner-selected shop artwork -> public product photo -> neutral GSN fallback.");
console.log("Presentation: merchant artwork preserves its 3:2 billboard proportions without a dark blanket overlay.");
console.log("Profile portrait: explicit consent -> ordinary preview -> existing marketplace media engine.");
