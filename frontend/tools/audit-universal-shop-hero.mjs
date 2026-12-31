/* global console, process */

import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = {
  selector: "src/lib/shopHeroSelection.ts",
  component: "src/components/shop/UniversalShopHero.tsx",
  bright: "src/components/shop/BrightShopfrontHero.tsx",
  signboard: "src/components/shop/UniversalShopSignboard.tsx",
  entrance: "src/components/shop/GsnShopEntranceAnimation.tsx",
  publicHero: "src/components/shop/PublicShopPhotoHero.tsx",
  gallery: "src/pages/ShopGalleryPage.tsx",
  assets: "src/pages/ShopAssetsPage.tsx",
  spotlight: "src/pages/SubscriptionSpotlightPage.tsx",
  vault: "src/pages/VaultControlPage.tsx",
  vaultAccess: "src/pages/ShopAccessPage.tsx",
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
    assetPath: "public/branding/gsn-blessed-satch-marketplace-billboard-master.png",
    minimumBytes: 200_000,
  },
  {
    assetPath: "public/branding/gsn-shop-entrance-approved.mp4",
    minimumBytes: 1_200_000,
  },
  {
    assetPath: "public/branding/gsn-shop-entrance-approved-poster.jpg",
    minimumBytes: 100_000,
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

const fallbackIndex = source.selector.lastIndexOf('kind: "fallback"');
const shopImageIndex = source.selector.indexOf("const selectedShopImage");
if (shopImageIndex < 0 || fallbackIndex < shopImageIndex || !source.selector.includes('kind: "shop"')) {
  findings.push({
    file: files.selector,
    message:
      "The existing shop-media selector must remain available for compatibility with saved owner media records.",
  });
}

requireText(
  "selector",
  "gsn-blessed-satch-marketplace-billboard-master.png",
  "Blessed Satch Marketplace must resolve to its approved merchant billboard artwork."
);

for (const forbidden of ["Spotlight", "spotlight", "ShopDiary", "shopDiary", "TrustSlip", "trustSlip"]) {
  forbidText("selector", forbidden, `Universal Shop Hero selector must not depend on ${forbidden}.`);
}

requireText("component", 'data-universal-shop-hero="true"', "The shared hero component contract is missing.");
requireText("component", "onError={() => onImageError?.(source.imageUrl)}", "Hero image failures must trigger fallback selection.");
requireText("component", 'name="shop-storefront"', "Neutral GSN storefront fallback is missing.");
requireText("signboard", 'data-universal-shop-signboard="true"', "The universal signboard renderer is missing.");
requireText("signboard", "GSN_UNIVERSAL_SIGNBOARD_ARTWORK", "The universal signboard must use the approved Blessed Satch artwork.");
requireText("signboard", "src={GSN_UNIVERSAL_SIGNBOARD_ARTWORK}", "The universal signboard must render one approved artwork layer.");
requireText("signboard", 'data-shop-signboard-name="true"', "The universal signboard must bind the visible title to the current merchant name.");
forbidText("signboard", 'background: "#041425"', "The signboard must not add an opaque mask over the clear centre globe artwork.");
requireText("signboard", "businessName", "The universal signboard must accept an explicit business name.");
requireText("gallery", "effectiveShop?.businessName", "Public Shop must resolve the merchant business name before community context.");
requireText("signboard", "personalName", "The universal signboard must accept a personal-name fallback.");
requireText("signboard", "resolveMerchantName", "The universal signboard must centralize business-first name resolution.");
requireText("bright", 'data-bright-shopfront="true"', "The bright ordinary-shop storefront is missing.");
requireText("bright", 'data-bright-shopfront-name="true"', "The ordinary-shop storefront must render the current merchant name in its signboard.");
requireText("bright", "GSN_SHOPFRONT_DEFAULT_ARTWORK", "The ordinary-shop storefront must reuse the approved realistic entrance asset.");
requireText("bright", "Global Support", "The shared storefront must include the Global Support Network wordmark.");
requireText("bright", "Network", "The shared storefront must include the complete Network wordmark.");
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
requireText("publicHero", "<UniversalShopSignboard", "Public Shop must use the reusable universal signboard for every merchant.");
requireText("publicHero", "data-public-shop-identity-meta", "Public Shop must retain GSN ID metadata in the shared hero.");
forbidText("publicHero", "UniversalShopHero", "Public Shop must not bypass the universal Blessed Satch signboard template.");
requireText("signboard", 'data-shop-signboard-artwork="universal-template"', "Every shared signboard must identify the enforced universal artwork template.");
forbidText("publicHero", "GsnShopEntranceAnimation", "The ordinary-shop hero must not mount the retired dark entrance animation.");
forbidText("publicHero", 'data-shared-shop-billboard-mask="true"', "The ordinary-shop hero must not use the old dark billboard mask.");
forbidText("publicHero", 'data-shared-shop-billboard-title="true"', "The ordinary-shop hero must not use the old duplicate title overlay.");
forbidText("publicHero", 'data-public-shop-identity-actions="true"', "The old category/Edit Shop strip must not cover the entrance.");
forbidText("publicHero", "ownerIdentityAction", "Edit Shop must remain in the owner menu, not the hero strip.");
forbidText("publicHero", 'data-shop-hero-boundary="single-neon"', "Public Shop must not restore the retired neon hero boundary.");
requireText("publicHero", 'gridTemplateRows: "minmax(0, 1fr)"', "The hero must use a content-safe grid row for its dynamic signboard height.");
requireText("publicHero", 'aspectRatio: "auto"', "The hero must allow its signboard content to determine height without clipping.");
requireText("publicHero", 'minHeight: compact ? 230 : 500', "The Public Shop hero must reserve enough space for the animated entrance at every viewport size.");
requireText("publicHero", 'height: "auto"', "The Public Shop hero must grow with its identity and action content.");
requireText("gallery", 'className="public-shop-signboard"', "The Public Shop signboard wrapper is missing.");
if (!/className="public-shop-signboard"[\s\S]*?outline:\s*(?:"none"|0)/.test(source.gallery)) {
  findings.push({
    file: files.gallery,
    message: "The signboard wrapper must not add a second boundary around the hero.",
  });
}
requireText("gallery", 'background: "transparent"', "The heavy white signboard frame must remain removed.");
forbidText("gallery", 'repeating-linear-gradient(135deg, transparent 0 34px', "The redundant signboard decoration must not return.");

requireText("gallery", "selectShopHeroSource({", "Public Shop must use the deterministic selector.");
requireText("gallery", "image_url_available === false", "Public Shop must respect backend media availability.");
requireText("gallery", "<PublicShopPhotoHero", "Public Shop must render the full-width photo-led hero component.");
requireText(
  "gallery",
  'data-public-shop-details="true"',
  "Public Shop must combine the personal GSN ID and selected community identifiers in one details disclosure."
);
requireText(
  "gallery",
  "shopDetails={shopDetailsDisclosure}",
  "Public Shop must place Shop details where the personal GSN ID was previously shown."
);
requireText(
  "gallery",
  "shopCommunityMarketplacePath",
  "Public Shop community context must reuse the existing community-scoped marketplace route."
);
forbidText("gallery", "src?.profile_image_url", "Public Shop must not silently inherit profile portraits.");

requireText("assets", "Use my GSN portrait (optional)", "Shop Picture must expose portrait reuse only as an optional disclosure.");
requireText("assets", "Use this portrait publicly", "Portrait reuse must require explicit public-use consent.");
requireText("assets", "new File(", "Portrait reuse must create an independent shop-media file.");
requireText("assets", "setShopPreviewFromFile(profilePortraitFile)", "Portrait reuse must enter the ordinary shop preview path.");
requireText("assets", "uploadMarketplaceImageFile(shopSelectedFile)", "Selected portraits must use the existing marketplace image engine.");
requireText("assets", "<UniversalShopSignboard", "The owner billboard preview must use the universal signboard renderer.");
forbidText("assets", "GsnShopEntranceAnimation", "The owner billboard preview must not mount the retired dark entrance animation.");
requireText("assets", 'data-shop-supporting-picture-preview="true"', "The existing owner-selected shop picture must remain visibly reviewable.");
requireText(
  "assets",
  "change automatically when your profile portrait changes.",
  "Portrait consent copy must explain that shop media does not silently track profile changes."
);
requireText("spotlight", "<UniversalShopSignboard", "Paid Spotlight must use the universal signboard renderer.");
requireText("spotlight", 'context="spotlight"', "Paid Spotlight must identify its shared signboard context.");
requireText("vault", "<UniversalShopSignboard", "Vault control must use the universal signboard renderer.");
requireText("vault", 'context="vault"', "Vault control must identify its shared signboard context.");
requireText("vaultAccess", "<UniversalShopSignboard", "Private Vault access must use the universal signboard renderer.");
requireText("vaultAccess", 'context="vault"', "Private Vault access must identify its shared signboard context.");
requireText(
  "publicHero",
  "shopName={shopName}",
  "Public Shop must bind the signboard title to the current merchant name."
);
requireText("publicHero", "businessName={businessName}", "Public Shop must pass the business name explicitly.");
requireText("publicHero", "personalName={personalName}", "Public Shop must pass the personal fallback explicitly.");
requireText(
  "assets",
  'shopName={firstTruthy(shopName, shop?.name, "My Shop")}',
  "Owner preview must bind the signboard title to the current merchant name."
);
requireText("assets", "businessName={firstTruthy(shop?.business_name", "Owner preview must pass the business name explicitly.");
requireText("assets", "personalName={firstTruthy(shop?.owner_display_name", "Owner preview must pass the personal fallback explicitly.");
requireText(
  "spotlight",
  "shopName={shopName}",
  "Spotlight must bind the signboard title to the current merchant name."
);
requireText("spotlight", "businessName={businessName}", "Spotlight must pass the business name explicitly.");
requireText("spotlight", "personalName={personalName}", "Spotlight must pass the personal fallback explicitly.");
requireText(
  "vault",
  "shopName={shopName}",
  "Vault control must bind the signboard title to the current merchant name."
);
requireText("vault", "businessName={businessName}", "Vault control must pass the business name explicitly.");
requireText("vault", "personalName={personalName}", "Vault control must pass the personal fallback explicitly.");
requireText(
  "vaultAccess",
  'shopName={firstTruthy(view?.shop_name, "Private vault shop")}',
  "Private Vault access must bind the signboard title to the current merchant name."
);
requireText("vaultAccess", "businessName={firstTruthy(view?.business_name", "Private Vault access must pass the business name explicitly.");
requireText("vaultAccess", "personalName={view?.owner_name}", "Private Vault access must pass the personal fallback explicitly.");

if (findings.length) {
  console.error("Universal Shop Hero audit failed:\n");
  for (const finding of findings) {
    console.error(`- ${finding.file}: ${finding.message}`);
  }
  process.exit(1);
}

console.log("Universal Shop Hero audit passed.");
console.log("Public hero presentation: the Blessed Satch artwork is the enforced universal signboard template for every merchant.");
console.log("Presentation: the universal artwork uses a clear photographic centre globe and realistic trolley with the small left globe removed; the dynamic merchant title renders directly over the centre artwork.");
console.log("Profile portrait: explicit consent -> ordinary preview -> existing marketplace media engine.");
