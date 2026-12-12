/* global console, process */

import { chromium } from "playwright";
import { createServer } from "vite";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { installApiMocks } from "./smoke-demand-box-simple-phone.mjs";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function json(body, status = 200) {
  return { status, contentType: "application/json", body: JSON.stringify(body) };
}

function agreementFixture() {
  return {
    id: 9911,
    trade_code: "GSN-TASK16-17-9911",
    clan_id: 8,
    creator_user_id: 216,
    seller_user_id: 216,
    buyer_user_id: 309,
    item_title: "Authorised phone repair",
    agreement_version: "AGR-V2-CANONICAL",
    terms_summary: "Repair completed and collected after buyer review.",
    amount: "48000.00",
    currency: "NGN",
    status: "awaiting_seller_review",
    payment_status: "not_started",
    release_status: "not_requested",
    receipt_status: "not_confirmed",
    dispute_status: "none",
    meta: {
      quantity: "one repair",
      payment_timing: "pay_now",
      agreement_version: "AGR-V2-CANONICAL",
    },
    updated_at: "2026-12-12T10:00:00Z",
  };
}

async function installScenario(page, state) {
  await installApiMocks(page, {});
  const trade = agreementFixture();
  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api/, "");
    const method = request.method().toUpperCase();
    if (path === "/direct-chats" && method === "GET") {
      return route.fulfill(json([{
        id: 42,
        user_id: 216,
        peer_user_id: 309,
        peer_display_name: "Repair Seller",
        peer_gmfn_id: "GSN-U-309",
        peer_profile_image_url: "/src/assets/dashboard/dashboard-trustslip-verification.jpg",
        status: "accepted",
        role: "sender",
        clan_id: 8,
        unread_count: 0,
      }]));
    }
    if (path === "/demand-box/requests/42/responses" && method === "GET") {
      return route.fulfill(json([{
        id: 4201,
        marketplace_request_id: 42,
        author_user_id: 309,
        recipient_user_id: 216,
        author_display_name: "Repair Seller",
        author_gmfn_id: "GSN-U-309",
        author_profile_image_url: "/src/assets/dashboard/dashboard-trustslip-verification.jpg",
        text: "We agreed the repair and collection terms.",
        created_at: "2026-12-12T10:05:00Z",
        read_at: null,
        is_unread: false,
      }]));
    }
    if (path === "/protected-trades" && method === "GET") {
      return route.fulfill(json(state.trade ? [state.trade] : []));
    }
    if (path === "/protected-trades" && method === "POST") {
      state.trade = trade;
      return route.fulfill(json(trade));
    }
    if (path === "/protected-trades/9911" && method === "GET") {
      return route.fulfill(json(state.trade || trade));
    }
    if (path === "/demand-box/requests/42/responses" && method === "POST") {
      state.responsePosts += 1;
      state.responsePayloads.push(request.postData() || "");
      return route.fulfill(json({ id: 4300 + state.responsePosts, marketplace_request_id: 42 }));
    }
    if (path === "/trust-slips/me" && method === "GET") {
      return route.fulfill(json({ status: "not_issued", is_current: false }));
    }
    return route.fallback();
  });
}

async function verifyViewport(browser, baseURL, viewport) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 2, isMobile: true });
  const state = { trade: agreementFixture(), responsePosts: 0, responsePayloads: [] };
  await page.addInitScript(() => {
    localStorage.setItem("access_token", "local-task16-17-token");
    localStorage.setItem("gmfn_selected_clan_id", "8");
  });
  await installScenario(page, state);
  await page.goto(`${baseURL}/app/chat?clan_id=8&chat_id=42`, { waitUntil: "domcontentloaded", timeout: 180000 });
  const shell = page.locator('[data-gsn-general-chat-focused="true"]');
  await shell.waitFor();
  const conversation = shell.locator('[data-gsn-demand-private-replies="true"]');
  await conversation.waitFor();

  const attachment = conversation.getByRole("button", { name: "Add attachment", exact: true });
  await attachment.click();
  const menu = conversation.locator('[data-gsn-demand-attachment-menu="attachment-options"]');
  await menu.waitFor();
  await menu.getByRole("button", { name: "GSN ID card", exact: true }).click();
  await page.waitForTimeout(150);
  assert(state.responsePosts === 1, `GSN ID Card did not submit one conversation response at ${viewport.width}px.`);
  const idCardPayload = JSON.stringify(state.responsePayloads[0] || {});
  assert(idCardPayload.includes("/id/GSN-U-216"), `GSN ID Card payload was not bound to the sender identity at ${viewport.width}px: ${idCardPayload}`);

  await attachment.click();
  await menu.getByRole("button", { name: "Invoice & Agreement", exact: true }).click();
  const tradeSteps = conversation.locator('[data-gsn-demand-trade-steps="open"]');
  await tradeSteps.waitFor();
  const prepare = tradeSteps.getByRole("button", { name: "Prepare invoice", exact: true });
  if (await prepare.count()) await prepare.click();
  const form = tradeSteps.locator('[data-gsn-demand-protected-trade-form="prepared-confirmation"]');
  await form.waitFor();
  const corrections = form.locator('details[data-gsn-demand-agreement-corrections="collapsed"]');
  if (await corrections.count()) await corrections.locator('summary').click();
  await page.waitForTimeout(250);
  const submit = form.locator('[data-gsn-demand-agreement-primary="send"]');
  const before = await submit.evaluate((element) => ({ top: element.getBoundingClientRect().top, bottom: element.getBoundingClientRect().bottom }));
  const tradeStepsAfterOpen = await tradeSteps.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return { top: rect.top, bottom: rect.bottom };
  });
  assert(tradeStepsAfterOpen.top >= -2 && tradeStepsAfterOpen.top < viewport.height, `Expanded agreement was not revealed at ${viewport.width}px: ${JSON.stringify({ tradeStepsAfterOpen, viewportBottom: viewport.height })}`);
  const scrollTopology = await submit.evaluate((element) => {
    const ancestors = [];
    let current = element.parentElement;
    while (current) {
      const style = window.getComputedStyle(current);
      const rect = current.getBoundingClientRect();
      ancestors.push({
        tag: current.tagName,
        testId: current.getAttribute("data-gsn-demand-private-replies") || current.getAttribute("data-gsn-general-chat-focused") || current.getAttribute("data-gsn-demand-trade-steps"),
        overflowY: style.overflowY,
        clientHeight: current.clientHeight,
        scrollHeight: current.scrollHeight,
        top: rect.top,
        bottom: rect.bottom,
      });
      current = current.parentElement;
    }
    return ancestors;
  });
  const naturalScrollableAncestor = scrollTopology.find((ancestor) => ancestor.scrollHeight > ancestor.clientHeight + 1 && ["auto", "scroll"].includes(ancestor.overflowY));
  console.log(`Tasks 16/17 scroll topology at ${viewport.width}px: ${JSON.stringify({ before, naturalScrollableAncestor })}`);
  await submit.hover();
  await page.mouse.wheel(0, 900);
  await page.waitForTimeout(100);
  const afterNaturalScroll = await submit.evaluate((element) => ({ top: element.getBoundingClientRect().top, bottom: element.getBoundingClientRect().bottom }));
  if (before.bottom > viewport.height + 2) {
    assert(afterNaturalScroll.bottom <= viewport.height + 2 && afterNaturalScroll.top >= -2, `Agreement completion control remained unreachable after ordinary scroll at ${viewport.width}px: ${JSON.stringify({ before, afterNaturalScroll, viewportBottom: viewport.height, naturalScrollableAncestor })}`);
  }
  await submit.scrollIntoViewIfNeeded();
  const after = await submit.evaluate((element) => ({ top: element.getBoundingClientRect().top, bottom: element.getBoundingClientRect().bottom }));
  const viewportBottom = viewport.height;
  assert(after.bottom <= viewportBottom + 2, `Agreement completion control was not reachable at ${viewport.width}px: ${JSON.stringify({ before, after, viewportBottom })}`);
  assert(after.top >= 0, `Agreement completion control moved above the viewport at ${viewport.width}px.`);
  assert(await form.getByLabel("Confirmed item or service").isVisible(), `Agreement item field is missing at ${viewport.width}px.`);
  assert(await form.getByLabel("Terms to confirm").isVisible(), `Agreement terms field is missing at ${viewport.width}px.`);
  await page.goBack({ waitUntil: "domcontentloaded" }).catch(() => {});
  await page.close();
  console.log(`Tasks 16/17 mobile probe passed at ${viewport.width}x${viewport.height}.`);
}

async function run() {
  let server;
  let browser;
  try {
    server = await createServer({ root: frontendRoot, configFile: join(frontendRoot, "vite.config.ts"), server: { host: "127.0.0.1", port: 0, strictPort: false }, logLevel: "silent" });
    await server.listen();
    const port = server.httpServer.address().port;
    browser = await chromium.launch({ headless: true });
    for (const viewport of [{ width: 360, height: 780 }, { width: 390, height: 844 }, { width: 430, height: 932 }]) {
      await verifyViewport(browser, `http://127.0.0.1:${port}`, { ...viewport, height: viewport.height });
    }
  } finally {
    await browser?.close();
    await server?.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
