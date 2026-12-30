import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";

const frontendPort = 4184;
const apiPort = 4185;
const origin = `http://app.globalsupportnetwork.org:${frontendPort}`;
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
      gmfn_id: owner,
      item: { shop_name: owner === "GMFN-U-A" ? "Shop A" : "Shop B" },
      shop_name: owner === "GMFN-U-A" ? "Shop A" : "Shop B",
      products: [],
    });
    res.writeHead(200, { "content-type": "application/json" });
    res.end(body);
  }).listen(apiPort, "127.0.0.1");
}

async function open(page, target) {
  const response = await page.goto(`${origin}${target}`, { waitUntil: "domcontentloaded" });
  assert.ok(response, "the Shop Diary must return a document");
  const html = await response.text();
  const expectedName = target.includes("GMFN-U-A") ? "Shop A" : "Shop B";
  assert.match(html, new RegExp(expectedName), "the server-rendered diary must retain the original merchant identity");
  await page.getByRole("button", { name: "Save My GSN Shop" }).waitFor();
  assert.equal(page.url(), `${origin}${target}`, "the shared shop path, query and section must remain intact");
}

async function openAsOwner(page, target) {
  const response = await page.goto(`${origin}${target}`, { waitUntil: "domcontentloaded" });
  assert.ok(response, "the owner Shop Diary must return a document");
  await page.getByText("Shop A", { exact: true }).first().waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Save My GSN Shop" }).count(),
    0,
    "the shop owner must not see recipient-only shortcut guidance",
  );
  assert.equal(page.url(), `${origin}${target}`, "the owner view must retain the shared shop path");
}

async function stubPublicShopApi(page) {
  await page.route("**/marketplace/public/shop/**", async (route) => {
    const url = new URL(route.request().url());
    const parts = url.pathname.split("/").filter(Boolean);
    const owner = decodeURIComponent(parts[parts.indexOf("shop") + 1] || "GSN");
    if (url.pathname.endsWith("/vault-preview")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [] }) });
      return;
    }
    if (url.pathname.endsWith("/spotlight-opportunity")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [] }) });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        gmfn_id: owner,
        item: { shop_name: owner === "GMFN-U-A" ? "Shop A" : "Shop B" },
        shop_name: owner === "GMFN-U-A" ? "Shop A" : "Shop B",
        products: [],
        broadcasts: [],
      }),
    });
  });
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
    args: ["--host-resolver-rules=MAP app.globalsupportnetwork.org 127.0.0.1"],
  });
  const contextA = await browser.newContext();
  const pageA = await contextA.newPage();
  await stubPublicShopApi(pageA);
  await open(pageA, targetA);
  await pageA.getByRole("button", { name: "Save My GSN Shop" }).click();
  await pageA.getByRole("dialog").getByRole("button", { name: "Open phone shortcut setup" }).click();
  assert.match(await pageA.getByRole("status").innerText(), /current shop|exact shop address/i, "shop guidance must keep the current exact diary link");
  assert.equal(pageA.url(), `${origin}${targetA}`, "saving must not redirect away from the merchant diary");
  assert.equal(await pageA.locator('link[rel="manifest"]').getAttribute("href"), "/manifest.json", "Full GSN must retain its own manifest");
  assert.equal((await fetch(`http://127.0.0.1:${frontendPort}/lite-manifest.json`)).status, 404, "the suspended Lite manifest must not be served");
  await contextA.close();

  const ownerContext = await browser.newContext();
  await ownerContext.addInitScript(() => {
    window.localStorage.setItem("access_token", "owner-token");
    window.localStorage.setItem("gmfn_current_id", "GMFN-U-A");
  });
  const ownerPage = await ownerContext.newPage();
  await ownerPage.route("**/auth/me", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ gmfn_id: "GMFN-U-A" }),
    });
  });
  await stubPublicShopApi(ownerPage);
  await openAsOwner(ownerPage, targetA);
  await ownerContext.close();

  const contextB = await browser.newContext();
  const pageB = await contextB.newPage();
  await stubPublicShopApi(pageB);
  await open(pageB, targetB);
  await contextB.close();
  console.log("GSN Shop Diary shortcut journey passed: exact A link remains, no redirect occurs, B remains independent, and Lite is not served.");
} finally {
  if (browser) await browser.close().catch(() => {});
  frontend.kill();
  api.close();
}
