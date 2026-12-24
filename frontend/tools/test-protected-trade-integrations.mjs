/* global console, process, URL */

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

function agreementMessage({ tradeId, tradeCode, item, quantity, amount, currency, terms, version, fulfilmentMethod }) {
  return [
    "GSN Trade Record agreement",
    `Trade ID: ${tradeId}`,
    `Trade code: ${tradeCode}`,
    `Item: ${item}`,
    `Quantity: ${quantity}`,
    `Amount: ${currency} ${amount}`,
    "Payment timing: pay_now",
    fulfilmentMethod ? `Fulfilment method: ${fulfilmentMethod}` : "",
    `Terms: ${terms}`,
    `Agreement version: ${version}`,
    "Buyer: accept or request changes before the trade continues.",
    "GSN records evidence but does not hold money or guarantee delivery.",
  ].join("\n");
}

function tradeFixture(mode) {
  const buyerView = mode === "buyer";
  const requestId = buyerView ? 72 : 73;
  const productId = buyerView ? 900 : 810;
  const shopId = buyerView ? 90 : 81;
  const buyerUserId = buyerView ? 216 : 309;
  const sellerUserId = buyerView ? 309 : 216;
  const tradeCode = buyerView ? "GSN-TRADE-BUYER-V2" : "GSN-TRADE-SELLER-PAYMENT";
  const item = buyerView ? "Freezer repair visit" : "Weekday school transport";
  const terms = buyerView
    ? "Buyer collects after payment is confirmed."
    : "Seller provides the weekday school run after payment is confirmed.";
  const trade = {
    id: buyerView ? 4401 : 4402,
    trade_code: tradeCode,
    clan_id: 8,
    creator_user_id: sellerUserId,
    seller_user_id: sellerUserId,
    buyer_user_id: buyerUserId,
    shop_id: shopId,
    product_id: productId,
    item_title: item,
    agreement_version: "AGR-V2-CANONICAL",
    terms_summary: terms,
    amount: buyerView ? "48000.00" : "15000.00",
    currency: "NGN",
    status: buyerView ? "awaiting_buyer_acceptance" : "agreed",
    payment_status: "not_started",
    release_status: "not_requested",
    receipt_status: "not_confirmed",
    dispute_status: "none",
    meta: {
      source_demand_id: requestId,
      source_match_product_id: productId,
      source_match_shop_id: shopId,
      quantity: buyerView ? "one freezer repair visit" : "1 weekday school run",
      payment_timing: "pay_now",
      fulfilment_method: buyerView ? "collection" : "delivery",
      agreement_version: "AGR-V2-CANONICAL",
    },
    updated_at: "2026-12-05T10:00:00Z",
  };
  const message = agreementMessage({
    tradeId: trade.id,
    tradeCode,
    item,
    quantity: trade.meta.quantity,
    amount: trade.amount,
    currency: trade.currency,
    terms,
    version: trade.agreement_version,
    fulfilmentMethod: trade.meta.fulfilment_method,
  });
  const request = {
    id: requestId,
    user_id: buyerUserId,
    title: buyerView ? "Need a freezer repair" : "Need school transport",
    description: buyerView ? "The freezer stopped cooling yesterday." : "I need weekday school transport.",
    category: buyerView ? "Repair" : "Transport",
    urgency: "normal",
    area: buyerView ? "Onitsha" : "Awka",
    status: "open",
    is_mine: buyerView,
    relay_consent_granted: true,
    requester_display_name: buyerView ? "Ada Example" : "Chidi Member",
    requester_gmfn_id: buyerView ? "GSN-U-216" : "GSN-U-309",
    requester_profile_image_url: "/src/assets/dashboard/dashboard-trustslip-verification.jpg",
    clan_name: "Blessed Satch family",
    queue_keys: ["mine"],
    visibility_scope: "community_visible",
    product_context: {
      product_id: productId,
      shop_id: shopId,
      product_title: item,
      shop_name: buyerView ? "Onitsha Cooling Repairs" : "Awka Family Transport",
      listed_price: buyerView ? "48000" : "15000",
      currency: "NGN",
      shop_path: `/shop/GSN-U-${productId}?product_id=${productId}&clan_id=8`,
    },
    created_at: "2026-12-05T09:00:00Z",
  };
  return { requestId, productId, shopId, buyerUserId, sellerUserId, trade, message, request };
}

async function installTradeScenario(page, mode, state) {
  const fixture = tradeFixture(mode);
  await installApiMocks(page, state.apiCalls);
  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api/, "");
    const method = request.method().toUpperCase();
    if (path === "/auth/me") {
      return route.fulfill(json({
        id: 216,
        user_id: 216,
        display_name: "Ada Example",
        gmfn_id: "GSN-U-216",
        profile_image_url: "/src/assets/dashboard/dashboard-trustslip-verification.jpg",
        role: "member",
      }));
    }
    if (path === "/marketplace/requests" && method === "GET") {
      const mineOnly = url.searchParams.get("mine_only") === "true";
      return route.fulfill(json(mineOnly ? (fixture.request.is_mine ? [fixture.request] : []) : [fixture.request]));
    }
    if (path === "/protected-trades" && method === "GET") {
      return route.fulfill(json([fixture.trade]));
    }
    if (path === `/protected-trades/${fixture.trade.id}` && method === "GET") {
      return route.fulfill(json(fixture.trade));
    }
    if (path === `/marketplace/requests/${fixture.requestId}/supply-matches/${fixture.productId}/seller-contact` && method === "GET") {
      return route.fulfill(json({
        demand_id: fixture.requestId,
        product_id: fixture.productId,
        shop_id: fixture.shopId,
        clan_id: 8,
        demand_title: fixture.request.title,
        demand_description: fixture.request.description,
        demand_area: fixture.request.area,
        product_title: fixture.trade.item_title,
        shop_name: mode === "buyer" ? "Onitsha Cooling Repairs" : "Awka Family Transport",
        seller_user_id: fixture.sellerUserId,
        seller_is_gsn_member: true,
        whatsapp_number: "+2348012345678",
        contact_available: true,
        public_shop_path: fixture.request.product_context.shop_path,
        back_to_request_path: `/app/demand-box?demand_id=${fixture.requestId}`,
        prepared_message: "Private GSN conversation prepared.",
        boundary_note: "Contact only; no agreement has been made.",
      }));
    }
    if (path === `/demand-box/requests/${fixture.requestId}/responses` && method === "GET") {
      return route.fulfill(json(Array.from({ length: 18 }, (_, index) => ({
        id: 8801 + index,
        marketplace_request_id: fixture.requestId,
        author_user_id: fixture.sellerUserId,
        recipient_user_id: fixture.buyerUserId,
        author_display_name: "Seller Account",
        author_gmfn_id: `GSN-U-${fixture.sellerUserId}`,
        author_profile_image_url: "/src/assets/dashboard/dashboard-trustslip-verification.jpg",
        text: index === 17
          ? fixture.message
          : `Conversation history ${index + 1}: synthetic private message retained for layout regression.`,
        created_at: `2026-12-05T09:${String(30 + index).padStart(2, "0")}:00Z`,
        read_at: null,
        is_unread: false,
        is_mine: mode === "seller",
      }))));
    }
    if (path === `/marketplace/requests/${fixture.requestId}/capability-match-outcome` && method === "GET") {
      return route.fulfill(json(state.capabilityOutcome));
    }
    if (path === `/marketplace/requests/${fixture.requestId}/capability-match-outcome` && method === "POST") {
      const body = request.postDataJSON() || {};
      state.outcomeBodies.push(body);
      state.capabilityOutcome = {
        ...state.capabilityOutcome,
        buyer_outcome: body.outcome,
        buyer_outcome_response_id: body.response_id,
        buyer_outcome_response_origin: "organic",
      };
      return route.fulfill(json(state.capabilityOutcome));
    }
    if (path === `/protected-trades/${fixture.trade.id}/events` && method === "POST") {
      const body = request.postDataJSON() || {};
      state.eventBodies.push(body);
      if (body.event_type === "terms.agreed") fixture.trade.status = "agreed";
      return route.fulfill(json({ id: 9901, trade_id: fixture.trade.id, event_type: `protected_trade.${body.event_type}` }));
    }
    if (path === `/protected-trades/${fixture.trade.id}/payment-reference/preview` && method === "POST") {
      state.previewCalls += 1;
      return route.fulfill(json({
        expected_payment_id: 5501,
        protected_trade_id: fixture.trade.id,
        trade_code: fixture.trade.trade_code,
        payment_reference: "GSNTP-4402-STABLE",
        item_title: fixture.trade.item_title,
        amount: fixture.trade.amount,
        currency: fixture.trade.currency,
        account_name: "Seller Test Account",
        account_number: "0123456789",
        bank_name: "Test Bank",
        direct_to_seller: true,
        automatic_bank_reconciliation: false,
        boundary_note: "Pay the seller directly.",
      }));
    }
    if (path === `/protected-trades/${fixture.trade.id}/payment-reference` && method === "POST") {
      state.sendCalls += 1;
      return route.fulfill(json({ detail: "send should not run during review regression" }, 500));
    }
    return route.fallback();
  });
  return fixture;
}

async function assertMobileComposer(page, conversation) {
  const row = conversation.locator('[data-gsn-demand-composer-row="compact"]').first();
  const inputShell = row.locator('[data-gsn-demand-message-input="true"]');
  const textarea = inputShell.locator('textarea[aria-label="Private message"]');
  await row.waitFor();
  const privateReplies = page.locator('[data-gsn-demand-private-replies="true"]').first();
  const conversationScroll = conversation.locator('[data-gsn-demand-conversation="whatsapp-like"]').first();
  for (const width of [360, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await page.waitForTimeout(100);
    const metrics = await row.evaluate((element) => {
      const input = element.querySelector('[data-gsn-demand-message-input="true"]');
      const textarea = element.querySelector('textarea[aria-label="Private message"]');
      const attachment = element.querySelector('[aria-label="Add attachment"]');
      const sendOrVoice = element.querySelector('[aria-label="Send message"], [aria-label="Record voice note"]');
      const emoji = input?.querySelector('[aria-label="Add emoji"]');
      const rowRect = element.getBoundingClientRect();
      const inputRect = input?.getBoundingClientRect();
      return {
        rowRight: rowRect.right,
        viewportWidth: window.innerWidth,
        inputWidth: inputRect?.width || 0,
        attachmentWidth: attachment?.getBoundingClientRect().width || 0,
        sendWidth: sendOrVoice?.getBoundingClientRect().width || 0,
        emojiInsideInput: Boolean(emoji),
        composerPosition: getComputedStyle(element.parentElement).position,
        resize: textarea ? getComputedStyle(textarea).resize : "",
        rowTop: rowRect.top,
      };
    });
    const presentation = await privateReplies.getAttribute("data-gsn-demand-presentation");
    if (metrics.rowRight > metrics.viewportWidth + 1) throw new Error(`Mobile composer overflows the viewport at ${width}px.`);
    if (metrics.inputWidth <= metrics.attachmentWidth || metrics.inputWidth <= metrics.sendWidth) throw new Error(`Mobile message input did not receive available width at ${width}px.`);
    if (!metrics.emojiInsideInput) throw new Error(`Emoji control is not inside the mobile message input at ${width}px.`);
    if (metrics.composerPosition !== "sticky") throw new Error(`Mobile composer is not sticky at ${width}px.`);
    if (metrics.resize !== "none") throw new Error(`Mobile message textarea exposes a resize handle at ${width}px.`);
    const scrollMetrics = await page.evaluate(() => {
      const composer = document.querySelector('[data-gsn-demand-composer-row="compact"]');
      const thread = document.querySelector('[data-gsn-demand-conversation="whatsapp-like"]');
      let owner = thread?.parentElement || null;
      while (owner && owner !== document.body && owner !== document.documentElement) {
        const style = getComputedStyle(owner);
        const overflowY = `${style.overflowY || ""} ${style.overflow || ""}`;
        if (/(auto|scroll|overlay)/.test(overflowY) && owner.scrollHeight > owner.clientHeight + 8) break;
        owner = owner.parentElement;
      }
      const scrollTarget = owner && owner !== document.body && owner !== document.documentElement
        ? owner
        : document.scrollingElement;
      const beforeScroll = scrollTarget?.scrollTop || 0;
      const maxScroll = Math.max(0, (scrollTarget?.scrollHeight || 0) - (scrollTarget?.clientHeight || window.innerHeight));
      const firstScroll = Math.max(0, maxScroll - 240);
      if (scrollTarget) scrollTarget.scrollTop = firstScroll;
      const firstTop = composer?.getBoundingClientRect().top || 0;
      if (scrollTarget) scrollTarget.scrollTop = maxScroll;
      const lastTop = composer?.getBoundingClientRect().top || 0;
      return {
        pageScrollable: maxScroll > 0,
        beforeScroll,
        firstTop,
        lastTop,
        viewportHeight: window.innerHeight,
        scrollOwner: scrollTarget?.tagName || "none",
      };
    });
    if (!scrollMetrics.pageScrollable) throw new Error(`Long conversation did not create a scrollable page at ${width}px: ${JSON.stringify(scrollMetrics)}`);
    if (scrollMetrics.firstTop < -1 || scrollMetrics.firstTop > scrollMetrics.viewportHeight + 1 || scrollMetrics.lastTop < -1 || scrollMetrics.lastTop > scrollMetrics.viewportHeight + 1) {
      throw new Error(`Composer left the viewport while scrolling the conversation at ${width}px: ${JSON.stringify(scrollMetrics)}`);
    }
    await textarea.fill("First line\nSecond line");
    await page.waitForTimeout(100);
    const multilineHeight = await textarea.evaluate((element) => element.getBoundingClientRect().height);
    if (multilineHeight <= 42) throw new Error(`Mobile message textarea did not expand at ${width}px.`);
    await textarea.fill("");
  }
}

async function run() {
  let server;
  let browser;
  try {
    server = await createServer({ root: frontendRoot, configFile: join(frontendRoot, "vite.config.ts"), server: { host: "127.0.0.1", port: 0, strictPort: false }, logLevel: "silent" });
    await server.listen();
    const port = server.httpServer.address().port;
    const baseURL = `http://127.0.0.1:${port}`;
    browser = await chromium.launch({ headless: true });

    const buyerState = {
      apiCalls: { sellerContactGets: 0 },
      eventBodies: [],
      outcomeBodies: [],
      capabilityOutcome: { matched_recipient_count: 0, buyer_outcome: null, buyer_outcome_response_id: null, buyer_outcome_response_origin: null },
      previewCalls: 0,
      sendCalls: 0,
    };
    const buyerPage = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, extraHTTPHeaders: { "x-gsn-trade-integration": "buyer" } });
    await buyerPage.addInitScript(() => {
      localStorage.setItem("access_token", "local-trade-integration-token");
      localStorage.setItem("gmfn_selected_clan_id", "8");
    });
    const buyerFixture = await installTradeScenario(buyerPage, "buyer", buyerState);
    await buyerPage.goto(`${baseURL}/app/demand-box?demand_id=${buyerFixture.requestId}&focus=conversation`, { waitUntil: "domcontentloaded", timeout: 180000 });
    const buyerCard = buyerPage.locator('[data-gsn-demand-record="open"]');
    await buyerCard.waitFor();
    const buyerChat = buyerCard.getByRole("button", { name: "Chat", exact: true });
    if (await buyerChat.count()) await buyerChat.click();
    const buyerConversation = buyerCard.locator('[data-gsn-demand-conversations="integrated"]');
    await buyerConversation.waitFor();
    await assertMobileComposer(buyerPage, buyerConversation);
    const helpfulButton = buyerConversation.getByRole("button", { name: "Helpful", exact: true });
    const stillLookingButton = buyerConversation.getByRole("button", { name: "Still looking", exact: true });
    assert(await helpfulButton.count() === 1 && await stillLookingButton.count() === 1, "A genuine incoming reply must expose both feedback buttons even without a capability match count.");
    await helpfulButton.click();
    await buyerPage.waitForTimeout(400);
    assert(buyerState.outcomeBodies.at(-1)?.response_id === 8818, "Helpful must submit the exact latest incoming response ID.");
    await buyerPage.reload({ waitUntil: "domcontentloaded" });
    const reloadedConversation = buyerPage.locator('[data-gsn-demand-conversations="integrated"]');
    await reloadedConversation.waitFor();
    await reloadedConversation.getByText("Current outcome: Helpful", { exact: true }).waitFor({ state: "visible", timeout: 5000 });
    await reloadedConversation.getByRole("button", { name: "Still looking", exact: true }).click();
    await buyerPage.waitForTimeout(400);
    assert(buyerState.outcomeBodies.at(-1)?.response_id === 8818 && buyerState.outcomeBodies.at(-1)?.outcome === "still_looking", "Still looking must use the same exact incoming response ID.");
    const buyerTradeSteps = buyerConversation.locator('[data-gsn-demand-trade-steps]').first();
    if ((await buyerTradeSteps.getAttribute("data-gsn-demand-trade-steps")) === "collapsed") await buyerTradeSteps.locator("summary").first().click();
    const agreementCard = buyerConversation.locator('[data-gsn-demand-protected-trade-card="GSN-TRADE-BUYER-V2"]');
    await agreementCard.waitFor();
    await agreementCard.getByRole("button", { name: "Buy now", exact: true }).click();
    await buyerPage.waitForTimeout(1500);
    if (buyerState.eventBodies.length === 0) {
      console.log("BUYER DEBUG TEXT", (await buyerPage.locator("body").innerText()).slice(-5000));
      console.log("BUYER DEBUG EVENTS", JSON.stringify(buyerState.eventBodies));
    }
    assert(buyerState.eventBodies.length === 1, "Buy now did not create one server event.");
    assert(buyerState.eventBodies[0].agreement_version === "AGR-V2-CANONICAL", "Buy now lost the canonical agreement version from the rendered card.");
    const chain = await buyerPage.evaluate(async (trade) => {
      const module = await import("/src/lib/protectedTradeAgreementMessage.ts");
      const agreement = module.agreementFromProtectedTrade(trade);
      const serialized = agreement ? module.serializeProtectedTradeAgreementMessage(agreement) : "";
      const parsed = module.parseProtectedTradeAgreementMessage(serialized);
      return { version: parsed?.agreementVersion || "", fulfilment: parsed?.fulfilmentMethod || "", serialized };
    }, buyerFixture.trade);
    assert(chain.version === "AGR-V2-CANONICAL", "The executable conversion chain did not preserve the server agreement version.");
    assert(chain.serialized.includes("Agreement version: AGR-V2-CANONICAL"), "Serialized card omitted the canonical agreement version.");
    assert(chain.fulfilment === "collection" && chain.serialized.includes("Fulfilment method: collection"), "Serialized card omitted the structured fulfilment method.");
    const legacy = await buyerPage.evaluate(async () => {
      const module = await import("/src/lib/protectedTradeAgreementMessage.ts");
      return module.parseProtectedTradeAgreementMessage([
        module.PROTECTED_TRADE_AGREEMENT_TITLE,
        "Trade ID: 4401",
        "Trade code: GSN-TRADE-BUYER-V2",
        "Item: Freezer repair visit",
        "Quantity: one freezer repair visit",
        "Amount: NGN 48000.00",
        "Payment timing: pay_now",
        "Terms: Buyer collects after payment is confirmed.",
        "Buyer: accept or request changes before the trade continues.",
        "GSN records evidence but does not hold money or guarantee delivery.",
      ].join("\n"));
    });
    assert(legacy && legacy.agreementVersion === undefined, "Legacy agreement cards must remain parseable without inventing a version.");
    await buyerPage.close();

    const sellerState = {
      apiCalls: { sellerContactGets: 0 },
      eventBodies: [],
      outcomeBodies: [],
      capabilityOutcome: { matched_recipient_count: 0, buyer_outcome: null, buyer_outcome_response_id: null, buyer_outcome_response_origin: null },
      previewCalls: 0,
      sendCalls: 0,
    };
    const sellerPage = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, extraHTTPHeaders: { "x-gsn-trade-integration": "seller" } });
    await sellerPage.addInitScript(() => {
      localStorage.setItem("access_token", "local-trade-integration-token");
      localStorage.setItem("gmfn_selected_clan_id", "8");
    });
    const sellerFixture = await installTradeScenario(sellerPage, "seller", sellerState);
    await sellerPage.goto(`${baseURL}/app/demand-box?demand_id=${sellerFixture.requestId}&focus=conversation`, { waitUntil: "domcontentloaded", timeout: 180000 });
    const sellerConversation = sellerPage.locator('[data-gsn-demand-conversations="integrated"]');
    await sellerConversation.waitFor();
    await assertMobileComposer(sellerPage, sellerConversation);
    const sellerTradeSteps = sellerConversation.locator('[data-gsn-demand-trade-steps]').first();
    if ((await sellerTradeSteps.getAttribute("data-gsn-demand-trade-steps")) === "collapsed") await sellerTradeSteps.locator("summary").first().click();
    const plusButton = sellerConversation.getByRole("button", { name: "Add attachment", exact: true });
    await plusButton.click();
    const plusReview = sellerConversation.locator('[data-gsn-demand-plus-action="send-payment-details"]');
    await plusReview.click();
    const plusPreview = sellerConversation.locator('[data-gsn-demand-payment-preview="true"]');
    await plusPreview.waitFor();
    assert(sellerState.previewCalls === 1 && sellerState.sendCalls === 0, "The + tray review sent payment details before confirmation.");
    assert(await plusPreview.getByText("GSNTP-4402-STABLE", { exact: false }).isVisible(), "The + tray review omitted the stable payment reference.");
    await plusPreview.getByRole("button", { name: "Cancel review", exact: true }).click();
    await plusButton.click();
    const recordReview = sellerConversation.locator('[data-gsn-demand-commerce-next-action="seller"]').getByRole("button", { name: "Review payment request", exact: true });
    await recordReview.click();
    const recordPreview = sellerConversation.locator('[data-gsn-demand-payment-preview="trade-records"]');
    await recordPreview.waitFor();
    assert(sellerState.previewCalls === 2 && sellerState.sendCalls === 0, "Trade Records review did not remain reversible before Send.");
    assert(await recordPreview.getByText("NGN 15000.00", { exact: false }).isVisible(), "Trade Records review omitted the expected amount and currency.");
    assert(await recordPreview.getByText("GSNTP-4402-STABLE", { exact: false }).isVisible(), "Trade Records review changed the payment reference.");
    await recordPreview.getByRole("button", { name: "Cancel review", exact: true }).click();
    assert(sellerState.sendCalls === 0, "Cancelling payment review sent a payment request.");
    await sellerPage.close();

    console.log("Protected Trade integration regressions passed: V2 card conversion and Buy now version payload; + tray and Trade Records payment review with stable cancellation.");
  } finally {
    await browser?.close();
    await server?.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
