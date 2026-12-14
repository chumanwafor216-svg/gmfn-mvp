import { chromium } from "@playwright/test";
import {
  configureShopDiaryVisualFixture,
  installApiMocks,
  preparePage,
  serveDist,
} from "./smoke-shop-diary-phase1-visual.mjs";

let server;
let browser;

try {
  configureShopDiaryVisualFixture({ scenario: "image", authenticated: false });
  server = await serveDist();
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  browser = await chromium.launch({ headless: true });
  const page = await preparePage(browser, 390, 844, false, "GMFN-U-VISITOR");
  await installApiMocks(page);
  await page.goto(`${baseUrl}/shop/GMFN-U-DIARY#public-shop-spotlight`, {
    waitUntil: "networkidle",
    timeout: 60000,
  });
  await page.waitForTimeout(900);

  const main = page.locator("main[data-shop-diary-environment]");
  const nav = page.locator('[data-shop-diary-environment-nav="true"]');
  const tabs = nav.locator('[role="tab"]');
  if (await tabs.count() !== 3) throw new Error("Expected Shop, Spotlight and Vault selectors.");
  if (await main.getAttribute("data-shop-diary-environment") !== "1") {
    throw new Error("Spotlight hash did not select environment 2 of 3.");
  }
  const sharedSignboardTop = await page
    .locator('[data-public-shop-photo-hero="true"]')
    .evaluate((element) => element.getBoundingClientRect().top);
  if (sharedSignboardTop < -2 || sharedSignboardTop > 80) {
    throw new Error(`Spotlight page scrolled past the shared signboard: ${sharedSignboardTop}`);
  }

  await tabs.nth(0).click();
  if (await main.getAttribute("data-shop-diary-environment") !== "0") {
    throw new Error("Shop selector did not select environment 1 of 3.");
  }
  if (!(await page.locator("#products-services").isVisible())) {
    throw new Error("Products & Services was not visible in Shop.");
  }

  await main.dispatchEvent("pointerdown", {
    pointerType: "touch",
    clientX: 220,
    clientY: 420,
  });
  await main.dispatchEvent("pointerup", {
    pointerType: "touch",
    clientX: 80,
    clientY: 420,
  });
  await page.waitForTimeout(150);
  if (await main.getAttribute("data-shop-diary-environment") !== "1") {
    throw new Error("Horizontal swipe did not move Shop to Spotlight.");
  }

  await tabs.nth(2).click();
  if (await main.getAttribute("data-shop-diary-environment") !== "2") {
    throw new Error("Vault selector did not select environment 3 of 3.");
  }
  const displays = await page.evaluate(() => ({
    shop: getComputedStyle(document.querySelector("#products-services")).display,
    spotlight: getComputedStyle(document.querySelector("#public-shop-spotlight")).display,
    vault: getComputedStyle(document.querySelector("#private-vault")).display,
    horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 2,
  }));
  if (displays.shop !== "none" || displays.spotlight !== "none" || displays.vault !== "grid") {
    throw new Error(`Environment isolation failed: ${JSON.stringify(displays)}`);
  }
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  if (await main.getAttribute("data-shop-diary-environment") !== "2") {
    throw new Error("Vertical scrolling changed the active environment.");
  }
  if (displays.horizontalOverflow) throw new Error("Shop Diary introduced horizontal viewport overflow.");

  await page.screenshot({
    path: "screenshots/shop-diary-horizontal-navigation-390.png",
    fullPage: false,
  });
  console.log(JSON.stringify({
    ok: true,
    scenario: "Shop -> Spotlight -> Vault",
    screenshot: "frontend/screenshots/shop-diary-horizontal-navigation-390.png",
    displays,
  }, null, 2));
} finally {
  if (browser) await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
}
