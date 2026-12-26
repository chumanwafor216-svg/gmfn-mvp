/* global console, process */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const selectorSource = readFileSync(
  join(frontendRoot, "src/lib/shopHeroSelection.ts"),
  "utf8"
);
const compiled = ts.transpileModule(selectorSource, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const moduleRecord = { exports: {} };
new Function("exports", "module", compiled)(moduleRecord.exports, moduleRecord);
const {
  BLESSED_SATCH_VERIFIED_SHOP_GMFN_ID,
  BLESSED_SATCH_VERIFIED_SHOP_ID,
  selectShopHeroSource,
} = moduleRecord.exports;

function assert(condition, message) {
  if (condition) return;
  console.error(`Shop hero selector test failed: ${message}`);
  process.exit(1);
}

const candidates = [
  {
    id: 22,
    publicBlockNumber: 2,
    name: "Second item",
    imageUrl: "/uploads/product-2.jpg",
    imageAvailable: true,
    visibilityMode: "community_visible",
  },
  {
    id: 11,
    publicBlockNumber: 1,
    name: "First item",
    imageUrl: "/uploads/product-1.jpg",
    imageAvailable: true,
    visibilityMode: "public",
  },
];

const selectedBusinessHero = selectShopHeroSource({
  shopName: "Ada Shop",
  shopGmfnId: "GSN-U-ADA",
  shopImageUrl: "/uploads/shop.jpg",
  products: candidates,
});
assert(selectedBusinessHero.kind === "shop", "the saved customer shop image must lead the public shop hero");
assert(selectedBusinessHero.imageUrl === "/uploads/shop.jpg", "the saved shop URL must remain the public hero source");

const selectedBlessedSatchHero = selectShopHeroSource({
  shopName: "Blessed Satch family Marketplace",
  shopId: BLESSED_SATCH_VERIFIED_SHOP_ID,
  shopGmfnId: BLESSED_SATCH_VERIFIED_SHOP_GMFN_ID,
  verifiedBlessedSatchShopId: BLESSED_SATCH_VERIFIED_SHOP_ID,
  verifiedBlessedSatchShopGmfnId: BLESSED_SATCH_VERIFIED_SHOP_GMFN_ID,
  shopImageUrl: "",
  products: candidates,
});
assert(selectedBlessedSatchHero.kind === "shop", "the approved Blessed Satch artwork must use the shop hero path");
assert(
  selectedBlessedSatchHero.imageUrl === "/branding/gsn-blessed-satch-marketplace-billboard.webp",
  "the Blessed Satch marketplace must use its approved cinematic billboard artwork"
);

const sameNameDifferentShop = selectShopHeroSource({
  shopName: "Blessed Satch family Marketplace",
  shopId: 99,
  shopGmfnId: "GSN-U-OTHER-SHOP",
  verifiedBlessedSatchShopId: BLESSED_SATCH_VERIFIED_SHOP_ID,
  verifiedBlessedSatchShopGmfnId: BLESSED_SATCH_VERIFIED_SHOP_GMFN_ID,
  shopImageUrl: "",
  products: candidates,
});
assert(sameNameDifferentShop.kind === "fallback", "a same-name shop without the verified identity must use the shared neon fallback");
assert(
  sameNameDifferentShop.imageUrl === "",
  "a same-name shop must not inherit Blessed Satch artwork"
);

const ownerArtworkWins = selectShopHeroSource({
  shopName: "Blessed Satch family Marketplace",
  shopId: BLESSED_SATCH_VERIFIED_SHOP_ID,
  shopGmfnId: BLESSED_SATCH_VERIFIED_SHOP_GMFN_ID,
  verifiedBlessedSatchShopId: BLESSED_SATCH_VERIFIED_SHOP_ID,
  verifiedBlessedSatchShopGmfnId: BLESSED_SATCH_VERIFIED_SHOP_GMFN_ID,
  shopImageUrl: "/uploads/owner-artwork.jpg",
  products: candidates,
});
assert(ownerArtworkWins.imageUrl === "/uploads/owner-artwork.jpg", "valid owner artwork must remain first preference");

const sameGmfnIdWrongShop = selectShopHeroSource({
  shopName: "Another shop",
  shopId: 99,
  shopGmfnId: BLESSED_SATCH_VERIFIED_SHOP_GMFN_ID,
  verifiedBlessedSatchShopId: BLESSED_SATCH_VERIFIED_SHOP_ID,
  verifiedBlessedSatchShopGmfnId: BLESSED_SATCH_VERIFIED_SHOP_GMFN_ID,
});
assert(sameGmfnIdWrongShop.kind === "fallback", "the Blessed Satch public ID must not match a different shop record");

const sameShopIdWrongGmfnId = selectShopHeroSource({
  shopName: "Another shop",
  shopId: BLESSED_SATCH_VERIFIED_SHOP_ID,
  shopGmfnId: "GSN-U-WRONG",
  verifiedBlessedSatchShopId: BLESSED_SATCH_VERIFIED_SHOP_ID,
  verifiedBlessedSatchShopGmfnId: BLESSED_SATCH_VERIFIED_SHOP_GMFN_ID,
});
assert(sameShopIdWrongGmfnId.kind === "fallback", "shop ID 4 must not match a different public GSN ID");

const selectedShop = selectShopHeroSource({
  shopName: "Ada Shop",
  shopImageUrl: "/uploads/shop.jpg",
  products: candidates,
  brokenImageUrls: {
    "/uploads/product-1.jpg": true,
    "/uploads/product-2.jpg": true,
  },
});
assert(selectedShop.kind === "shop", "a usable saved shop image must replace the generic fallback");
assert(selectedShop.imageUrl === "/uploads/shop.jpg", "the usable saved shop URL must be selected");

const safeProduct = selectShopHeroSource({
  products: [
    { ...candidates[0], publicBlockNumber: 1, visibilityMode: "vault_private" },
    { ...candidates[1], publicBlockNumber: 2, imageAvailable: false },
    { ...candidates[0], id: 32, publicBlockNumber: 3, visibilityMode: "draft" },
    { ...candidates[0], id: 33, publicBlockNumber: 4, isActive: false },
    { ...candidates[0], id: 34, publicBlockNumber: 5 },
  ],
});
assert(safeProduct.kind === "fallback", "private, draft, inactive, and missing media must never replace the saved shop image or fallback");

const fallback = selectShopHeroSource({
  shopName: "Ada Shop",
  shopImageUrl: "/uploads/shop.jpg",
  products: candidates,
  brokenImageUrls: {
    "/uploads/product-1.jpg": true,
    "/uploads/product-2.jpg": true,
    "/uploads/shop.jpg": true,
  },
});
assert(fallback.kind === "fallback", "all unusable media must reach the neutral fallback");
assert(fallback.imageUrl === "", "the neutral fallback must not fabricate an image URL");

console.log("Shop hero selector tests passed.");
