import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";

const frontendPort = 4184;
const apiPort = 4185;
const liteOrigin = `http://lite.globalsupportnetwork.org:${frontendPort}`;
const fullOrigin = `http://app.globalsupportnetwork.org:${frontendPort}`;
const targetA = "/shop/GMFN-U-A?product_id=7#shop-block-3";
const targetB = "/shop/GMFN-U-B?product_id=9#shop-block-2";

function waitForServer(url) {
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + 15000;
    const check = async () => {
      try {
        const response = await fetch(url);
        if (response.ok || response.status === 404) {
          resolve();
          return;
        }
      } catch {}
      if (Date.now() >= deadline) {
        reject(new Error(`Timed out waiting for ${url}`));
        return;
      }
      setTimeout(check, 150);
    };
    void check();
  });
}

function startProcess(command, args, env) {
  return spawn(command, args, {
    cwd: process.cwd(),
    env: { ...process.env, ...env },
    stdio: "ignore",
    windowsHide: true,
  });
}

function startMockApi() {
  return createServer((req, res) => {
    const match = String(req.url || "").match(/\/marketplace\/public\/shop\/([^?]+)/);
    const owner = match ? decodeURIComponent(match[1]) : "GSN";
    const body = JSON.stringify({
      shop: { gmfn_id: owner, shop_name: owner === "GMFN-U-A" ? "Shop A" : "Shop B" },
      products: [],
    });
    res.writeHead(200, { "content-type": "application/json" });
    res.end(body);
  }).listen(apiPort, "127.0.0.1");
}

async function manifestFor(page) {
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  assert.ok(href, "the initial document must expose a manifest link");
  return {
    href: new URL(href, page.url()).href,
    manifest: await page.evaluate(async (manifestHref) => {
      const response = await fetch(manifestHref, { cache: "no-store" });
      return response.json();
    }, new URL(href, page.url()).href),
  };
}

async function open(page, origin, target) {
  return page.goto(`${origin}${target}`, { waitUntil: "domcontentloaded" });
}

const api = startMockApi();
const frontend = startProcess(process.execPath, ["server.mjs"], {
  PORT: String(frontendPort),
  PUBLIC_API_URL: `http://127.0.0.1:${apiPort}`,
});
let browser;
try {
  await waitForServer(`http://127.0.0.1:${frontendPort}/`);
  browser = await chromium.launch({
    headless: true,
    args: [
      "--host-resolver-rules=MAP lite.globalsupportnetwork.org 127.0.0.1,MAP app.globalsupportnetwork.org 127.0.0.1",
    ],
  });
  const context = await browser.newContext();
  const page = await context.newPage();

  const initialResponse = await open(page, liteOrigin, targetA);
  assert.equal(initialResponse?.headers()["cache-control"], "private, no-store, max-age=0", "personalized Lite HTML must be private and uncached");
  assert.equal(initialResponse?.headers()["cdn-cache-control"], "private, no-store, max-age=0", "personalized Lite HTML must be private at the CDN");
  const initialA = await manifestFor(page);
  assert.match(initialA.href, /\/lite-manifest\.json\?target=/, "Lite HTML must serve the Lite manifest directly");
  assert.equal(initialA.manifest.start_url, "/shop/GMFN-U-A?product_id=7", "A manifest must retain A's exact path and query");
  assert.equal(await page.evaluate(() => localStorage.getItem("gsn.lite.initialShop")), null, "ordinary browsing must not write the retired merchant pin");
  assert.doesNotMatch(await page.evaluate(() => document.cookie), /gsn_lite_install_target=/, "cancelled or unopened install must not create the persistent target");

  await open(page, liteOrigin, targetB);
  const cancelledB = await manifestFor(page);
  assert.equal(cancelledB.manifest.start_url, "/shop/GMFN-U-B?product_id=9", "B must open as B before installation");
  assert.match(page.url(), /\/shop\/GMFN-U-B\?product_id=9#shop-block-2$/, "B path, query and section must remain intact");
  assert.doesNotMatch(await page.evaluate(() => document.cookie), /gsn_lite_install_target=/, "cancelled installation must leave no merchant target");

  await open(page, liteOrigin, targetA);
  await page.getByRole("button", { name: "Install GSN Lite" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "I installed GSN Lite" }).click();
  assert.match(await page.evaluate(() => document.cookie), /gsn_lite_install_target=/, "the real manual confirmation must save the launch target");
  const acceptedA = await manifestFor(page);
  assert.equal(acceptedA.manifest.start_url, "/shop/GMFN-U-A?product_id=7#shop-block-3", "accepted installation must retain A's path, query and section");

  await open(page, liteOrigin, targetB);
  const savedAWhileViewingB = await manifestFor(page);
  assert.equal(savedAWhileViewingB.manifest.start_url, "/shop/GMFN-U-A?product_id=7#shop-block-3", "viewing B must not silently replace installed A");
  assert.match(page.url(), /\/shop\/GMFN-U-B\?product_id=9#shop-block-2$/, "B must still open in the browser while A remains the saved launch target");

  await context.addInitScript(() => {
    const nativeMatchMedia = window.matchMedia.bind(window);
    window.matchMedia = (query) => {
      if (query === "(display-mode: standalone)") return { matches: true, media: query, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; } };
      return nativeMatchMedia(query);
    };
  });
  const reopened = await context.newPage();
  await open(reopened, liteOrigin, "/shop/GMFN-U-A?product_id=7");
  assert.match(reopened.url(), /\/shop\/GMFN-U-A\?product_id=7#shop-block-3$/, "standalone reopen must restore A's accepted section");

  const secondContext = await browser.newContext();
  const secondPage = await secondContext.newPage();
  await open(secondPage, liteOrigin, targetB);
  const independentB = await manifestFor(secondPage);
  assert.equal(independentB.manifest.start_url, "/shop/GMFN-U-B?product_id=9", "a separate browser context must not inherit A's launch target");
  assert.doesNotMatch(await secondPage.evaluate(() => document.cookie), /gsn_lite_install_target=/, "a separate browser context must have no saved Lite target");

  const fullPage = await secondContext.newPage();
  await open(fullPage, fullOrigin, targetA);
  const full = await manifestFor(fullPage);
  assert.match(full.href, /\/manifest\.json$/, "full GSN must retain its own manifest");
  assert.match(await fullPage.evaluate(() => document.title), /^GSN Marketplace/, "full GSN must retain its own document identity");
  assert.equal(await fullPage.evaluate(() => document.cookie), "", "Lite install state must not cross into full GSN");

  await secondContext.close();
  console.log("GSN Lite browser journey passed: A is consented and reopened, B does not replace A, and full GSN remains independent.");
} finally {
  if (browser) await browser.close().catch(() => {});
  frontend.kill();
  api.close();
}
