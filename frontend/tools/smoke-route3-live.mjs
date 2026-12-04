import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const frontendDir = resolve(fileURLToPath(new URL("..", import.meta.url)));
const repoDir = resolve(frontendDir, "..");
const backendDir = join(repoDir, "gmfn_backend");
const tempDir = process.env.ROUTE3_TEMP_DIR ? resolve(process.env.ROUTE3_TEMP_DIR) : join(repoDir, ".tmp-route3-live");
const databasePath = join(tempDir, "route3-live.sqlite3");
const backendUrl = process.env.ROUTE3_BACKEND_URL || "http://127.0.0.1:8012";
const frontendUrl = process.env.ROUTE3_FRONTEND_URL || "http://127.0.0.1:5174";
const useExternalServices = process.env.ROUTE3_USE_EXTERNAL_SERVICES === "1";
const skipSetup = process.env.ROUTE3_SKIP_SETUP === "1";
const password = "route3-pass";
const sellerEmails = [
  "route3.seller1@example.test",
  "route3.seller2@example.test",
  "route3.seller3@example.test",
];

const sleep = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms));

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function waitForUrl(url, predicate, label, process) {
  const started = Date.now();
  while (Date.now() - started < 30_000) {
    try {
      const response = await fetch(url);
      if (predicate(response)) return;
    } catch {
      // The service is still starting.
    }
    await sleep(250);
  }
  throw new Error(`Timed out waiting for ${label}: ${process?.__output?.() || "no process output"}`);
}

async function apiJson(path, options = {}) {
  const response = await fetch(`${backendUrl}${path}`, {
    ...options,
    headers: { ...(options.headers || {}), ...(options.body ? { "content-type": "application/json" } : {}) },
  });
  const text = await response.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { response, body };
}

async function login(email) {
  const body = new URLSearchParams({ username: email, password });
  const response = await fetch(`${backendUrl}/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  assert(response.ok, `Login failed for ${email}: ${response.status}`);
  return (await response.json()).access_token;
}

async function authenticatedJson(token, path, options = {}) {
  return apiJson(path, {
    ...options,
    headers: { ...(options.headers || {}), authorization: `Bearer ${token}` },
  });
}

function startProcess(command, args, cwd, env) {
  const child = spawn(command, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  let output = "";
  child.stdout.on("data", (chunk) => {
    output += chunk.toString();
  });
  child.stderr.on("data", (chunk) => {
    output += chunk.toString();
  });
  child.__output = () => output.slice(-5000);
  return child;
}

function stopProcess(child) {
  if (!child || child.killed) return;
  try {
    execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } catch {
    child.kill();
  }
}

async function main() {
  let backend;
  let frontend;
  const result = {
    mode: "integrated-browser-test",
    productionTouched: false,
    buyer: {},
    seller: {},
    privacy: {},
    staleOffer: {},
  };

  if (!skipSetup) {
    console.log("stage: cleanup-start");
    rmSync(tempDir, { recursive: true, force: true });
    mkdirSync(tempDir, { recursive: true });
  }

  const env = {
    DATABASE_URL: `sqlite:///${databasePath.replaceAll("\\", "/")}`,
    MIGRATION_DATABASE_URL: `sqlite:///${databasePath.replaceAll("\\", "/")}`,
    GMFN_DEV_MODE: "0",
    GMFN_SECRET_KEY: "route3-live-test-secret",
    GSN_PUBLIC_MERCHANT_DISCOVERY_V1_ENABLED: "true",
    GSN_SHOP_PRIVACY_AUTHORITY_V1_ENABLED: "true",
  };

  try {
    if (!skipSetup) {
      console.log("stage: migrate");
      execFileSync("python", ["-m", "alembic", "upgrade", "head"], { cwd: backendDir, env: { ...process.env, ...env }, stdio: "ignore" });
      console.log("stage: seed");
      execFileSync("python", ["-m", "tools.seed_route3_live"], { cwd: backendDir, env: { ...process.env, ...env }, stdio: "ignore" });
    }

    if (!useExternalServices) {
      console.log("stage: backend-start");
      backend = startProcess("cmd.exe", ["/d", "/s", "/c", "python -m uvicorn app.main:app --host 127.0.0.1 --port 8012"], backendDir, env);
    }
    console.log("stage: backend-wait");
    await waitForUrl(`${backendUrl}/health`, (response) => response.ok, "backend health", backend);
    if (!useExternalServices) {
      console.log("stage: frontend-start");
      frontend = startProcess("cmd.exe", ["/d", "/s", "/c", "npm run preview -- --host 127.0.0.1 --port 5174"], frontendDir, {});
    }
    console.log("stage: frontend-wait");
    await waitForUrl(frontendUrl, (response) => response.ok, "frontend dev server", frontend);

    console.log("stage: browser-start");
    const buyer = await chromium.launch({ headless: true });
    const buyerContext = await buyer.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
    const buyerPage = await buyerContext.newPage();
    await buyerPage.goto(`${frontendUrl}/discover?q=beans&area=New%20Haven`, { waitUntil: "domcontentloaded" });
    await buyerPage.getByText("Showing 3 of 3 published results").waitFor();
    const cards = buyerPage.locator("article");
    assert((await cards.count()) >= 3, "Buyer did not see three public offers");
    result.buyer.initialOffers = await cards.locator("h2").allTextContents();

    const firstCard = cards.filter({ hasText: "New Haven Honey Beans - Seller One" }).first();
    await firstCard.getByRole("button", { name: "Ask this seller" }).click();
    await firstCard.getByLabel("Your name").fill("Route 3 Buyer");
    await firstCard.getByLabel("Phone or WhatsApp").fill("+2348111111111");
    await firstCard.getByLabel("Quantity").fill("1 bag");
    await firstCard.getByLabel("Where do you need it?").fill("New Haven, Enugu");
    result.buyer.selectedOffer = await firstCard.locator("h2").innerText();

    const sellerOneToken = await login(sellerEmails[0]);
    const sellerTwoToken = await login(sellerEmails[1]);
    const notificationsBefore = await authenticatedJson(sellerOneToken, "/notifications/me?limit=50");
    const beforeItems = Array.isArray(notificationsBefore.body?.items) ? notificationsBefore.body.items : [];
    const beforeCount = beforeItems.length;
    await firstCard.getByRole("button", { name: "Send enquiry" }).click();
    await firstCard.getByText(/Sent to Route 3 Beans One/).waitFor();
    result.buyer.guestEnquiry = await firstCard.getByText(/Sent to Route 3 Beans One/).innerText();

    const notifications = await authenticatedJson(sellerOneToken, "/notifications/me?limit=50");
    assert(notifications.response.ok, `Seller notification request failed: ${notifications.response.status}`);
    const notificationRows = Array.isArray(notifications.body?.items) ? notifications.body.items : [];
    assert(notificationRows.length > beforeCount, "Seller did not receive a new notification");
    const notice = notificationRows.find((row) => row.kind === "public_discovery_guest_enquiry");
    assert(notice, "Public discovery notification was not found");
    assert(String(notice.action_url || "").includes("/app/shop-control/public-discovery?enquiry_id="), "Notification did not contain the exact enquiry destination");
    result.seller.notification = { title: notice.title, actionUrl: notice.action_url, actionLabel: notice.action_label };

    const sellerContext = await buyer.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
    await sellerContext.addInitScript((token) => localStorage.setItem("access_token", token), sellerOneToken);
    const sellerPage = await sellerContext.newPage();
    await sellerPage.goto(`${frontendUrl}/app/notifications`, { waitUntil: "domcontentloaded" });
    const bucketToggle = sellerPage.locator('[data-cta-id="notifications.toggle-buckets"]');
    await bucketToggle.waitFor({ timeout: 60000 });
    await bucketToggle.click();
    const rawFeedToggle = sellerPage.locator('[data-cta-id="notifications.toggle-raw-feed"]');
    await rawFeedToggle.waitFor({ timeout: 60000 });
    await rawFeedToggle.click();
    const exactOpen = sellerPage.locator('[data-cta-id^="notifications.feed."][data-cta-id$=".open"]').first();
    await exactOpen.waitFor();
    await exactOpen.click();
    await sellerPage.waitForURL((url) => url.pathname === "/app/shop-control/public-discovery" && url.searchParams.has("enquiry_id"));
    assert(sellerPage.url().includes(new URL(notice.action_url, frontendUrl).search), "Notification did not open the notified enquiry");
    await sellerPage.getByText("New Haven Honey Beans - Seller One").first().waitFor();
    await sellerPage.getByText(/1 bag.*New Haven, Enugu/).first().waitFor();
    await sellerPage.getByText(/Route 3 Buyer.*\+2348111111111/).first().waitFor();
    result.seller.notificationDestination = sellerPage.url();
    result.seller.exactEnquiry = await sellerPage.locator('[id^="public-discovery-enquiry-"]').first().innerText();

    const otherSellerContext = await buyer.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
    await otherSellerContext.addInitScript((token) => localStorage.setItem("access_token", token), sellerTwoToken);
    const otherSellerPage = await otherSellerContext.newPage();
    const enquiryId = new URL(notice.action_url, frontendUrl).searchParams.get("enquiry_id");
    await otherSellerPage.goto(`${frontendUrl}/app/shop-control/public-discovery?enquiry_id=${encodeURIComponent(enquiryId)}`, { waitUntil: "domcontentloaded" });
    await otherSellerPage.getByText("No public enquiries yet.").waitFor();
    assert(!(await otherSellerPage.locator("body").innerText()).includes("New Haven Honey Beans - Seller One"), "Another seller could see the private enquiry");
    result.privacy.otherSellerCannotOpen = true;

    const pause = await authenticatedJson(sellerOneToken, "/marketplace/public-discovery/owner/products/1", { method: "PUT", body: JSON.stringify({ state: "paused" }) });
    assert(pause.response.ok, `Pause failed: ${pause.response.status} ${JSON.stringify(pause.body)}`);
    await sellerPage.goto(`${frontendUrl}/app/shop-control/public-discovery`, { waitUntil: "domcontentloaded" });
    const pausedCard = sellerPage.locator("article").filter({ hasText: "New Haven Honey Beans - Seller One" }).last();
    await pausedCard.getByText("Status: paused").waitFor();
    result.staleOffer.statusBeforeRefresh = await pausedCard.getByText(/Status:/).innerText();
    await sellerPage.reload({ waitUntil: "domcontentloaded" });
    await sellerPage.locator("article").filter({ hasText: "New Haven Honey Beans - Seller One" }).last().getByText("Status: paused").waitFor();
    result.staleOffer.statusAfterRefresh = await sellerPage.locator("article").filter({ hasText: "New Haven Honey Beans - Seller One" }).last().getByText(/Status:/).innerText();

    const sellerEnquiriesBeforeStale = await authenticatedJson(sellerOneToken, "/marketplace/public-discovery/owner/enquiries?limit=50");
    const sellerNotificationsBeforeStale = await authenticatedJson(sellerOneToken, "/notifications/me?limit=50");
    const oldOfferForm = firstCard.getByRole("button", { name: "Ask this seller" });
    await oldOfferForm.click();
    await firstCard.getByLabel("Your name").fill("Stale Route 3 Buyer");
    await firstCard.getByLabel("Phone or WhatsApp").fill("+2348222222222");
    await firstCard.getByLabel("Quantity").fill("2 bags");
    await firstCard.getByLabel("Where do you need it?").fill("New Haven, Enugu");
    await firstCard.getByRole("button", { name: "Send enquiry" }).click();
    await firstCard.getByText("This public offer is no longer available.").waitFor();
    const sellerEnquiriesAfterStale = await authenticatedJson(sellerOneToken, "/marketplace/public-discovery/owner/enquiries?limit=50");
    const sellerNotificationsAfterStale = await authenticatedJson(sellerOneToken, "/notifications/me?limit=50");
    assert(sellerEnquiriesAfterStale.body.count === sellerEnquiriesBeforeStale.body.count, "Stale submission created an enquiry");
    const sellerNotificationsAfterItems = Array.isArray(sellerNotificationsAfterStale.body?.items) ? sellerNotificationsAfterStale.body.items : [];
    const sellerNotificationsBeforeItems = Array.isArray(sellerNotificationsBeforeStale.body?.items) ? sellerNotificationsBeforeStale.body.items : [];
    assert(sellerNotificationsAfterItems.length === sellerNotificationsBeforeItems.length, "Stale submission created a notification");
    result.staleOffer.buyerMessage = await firstCard.getByText("This public offer is no longer available.").innerText();
    result.staleOffer.createdEnquiry = false;
    result.staleOffer.createdNotification = false;

    await otherSellerContext.close();
    await sellerContext.close();
    await buyerContext.close();
    await buyer.close();
    console.log(JSON.stringify(result, null, 2));
  } finally {
    if (!useExternalServices) {
      stopProcess(frontend);
      stopProcess(backend);
    }
    if (!skipSetup) rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error?.stack || error);
  process.exitCode = 1;
});
