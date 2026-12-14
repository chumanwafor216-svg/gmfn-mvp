import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const galleryPath = path.join(frontendRoot, "src/pages/ShopGalleryPage.tsx");
const navigationPath = path.join(
  frontendRoot,
  "src/components/ShopDiaryEnvironmentNav.tsx"
);
const stylesPath = path.join(frontendRoot, "src/styles/public-shop.css");
const gallery = fs.readFileSync(galleryPath, "utf8");
const navigation = fs.readFileSync(navigationPath, "utf8");
const styles = fs.readFileSync(stylesPath, "utf8");
const findings = [];

function requireText(source, pattern, message) {
  const matched = typeof pattern === "string" ? source.includes(pattern) : pattern.test(source);
  if (!matched) findings.push(message);
}

requireText(
  navigation,
  'aria-label="Shop Diary sections"',
  "Shop Diary must expose a labelled section navigation."
);
requireText(
  navigation,
  'role="tablist"',
  "Shop Diary section selectors must be keyboard-addressable tabs."
);
requireText(
  navigation,
  'onSwipe(deltaX < 0 ? 1 : -1)',
  "Shop Diary navigation must map horizontal swipes to adjacent environments."
);
requireText(
  navigation,
  'Math.abs(deltaX) <= Math.abs(deltaY)',
  "Vertical movement must not change Shop Diary environments."
);
requireText(
  gallery,
  "ShopDiaryEnvironmentNav",
  "Public Shop must mount the shared environment navigation."
);
requireText(
  gallery,
  'shopDiaryEnvironment === 1 ? "block" : "none"',
  "Spotlight must occupy its own selected environment."
);
requireText(
  gallery,
  'shopDiaryEnvironment === 2 ? "grid" : "none"',
  "Vault must occupy its own selected environment."
);
requireText(
  gallery,
  "shopDiaryEnvironment !== 0",
  "The Shop environment must remain distinct from Spotlight and Vault."
);
requireText(
  gallery,
  'data-shop-diary-environment={shopDiaryEnvironment}',
  "The active environment must be inspectable by focused browser tests."
);
requireText(
  styles,
  ".shop-diary-environment-nav",
  "Shop Diary navigation must have a stable presentation surface."
);
requireText(
  styles,
  "position: sticky",
  "Mobile section selectors must remain available while the active environment scrolls."
);

if (findings.length) {
  console.error("Shop Diary horizontal navigation audit failed:");
  findings.forEach((finding) => console.error(`- ${finding}`));
  process.exit(1);
}

console.log("Shop Diary horizontal navigation audit passed.");
