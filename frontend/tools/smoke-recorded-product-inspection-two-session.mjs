/* global console, process, URL, Blob, Buffer */

import { chromium } from "playwright";
import { createServer } from "vite";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { installApiMocks } from "./smoke-demand-box-simple-phone.mjs";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const baseRequestId = 42;
const requestMarker = (inspectionId, kind) => `GSN_VIDEO_EVIDENCE_V1:{"inspectionId":${inspectionId},"kind":"${kind}"}`;

function json(body, status = 200) {
  return { status, contentType: "application/json", body: JSON.stringify(body) };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function inspectionItem(state) {
  return {
    id: state.inspectionId,
    marketplace_request_id: baseRequestId,
    requesting_user_id: 216,
    seller_user_id: 309,
    client_request_id: "inspection-browser-390-20261230",
    instruction: "Show the actual item from each side.",
    status: state.status,
    media_status: state.status === "requested" ? "unavailable" : "available",
    media_url: state.status === "requested" ? null : `/protected-sales/inspections/${state.inspectionId}/media`,
    original_filename: state.status === "requested" ? null : "gsn-product-inspection.webm",
    mime_type: state.status === "requested" ? null : "video/webm",
    byte_size: state.status === "requested" ? null : 24,
    duration_seconds: state.status === "requested" ? null : 4,
    sha256: state.status === "requested" ? null : "8b12b3b1b0f5f9f0d5d9a0cc5b2bb8c84a5f3a2a6f0f421f6c2f8d0f70a42a11",
    submitted_at: state.status === "requested" ? null : "2026-12-30T18:00:05.000Z",
    decided_at: null,
    expires_at: state.status === "requested" ? null : "2027-01-06T18:00:05.000Z",
    created_at: "2026-12-30T18:00:00.000Z",
  };
}

function responseRows(state) {
  const rows = [{
    id: 4201,
    marketplace_request_id: baseRequestId,
    author_user_id: 309,
    recipient_user_id: 216,
    author_display_name: "Seller One",
    author_gmfn_id: "GSN-U-309",
    recipient_display_name: "Buyer One",
    recipient_gmfn_id: "GSN-U-216",
    text: "Please show the item before I decide.",
    created_at: "2026-12-30T17:59:00.000Z",
    read_at: null,
    is_unread: false,
  }];
  if (state.inspectionId) {
    rows.push({
      id: 4202,
      marketplace_request_id: baseRequestId,
      author_user_id: 216,
      recipient_user_id: 309,
      author_display_name: "Buyer One",
      author_gmfn_id: "GSN-U-216",
      recipient_display_name: "Seller One",
      recipient_gmfn_id: "GSN-U-309",
      text: requestMarker(state.inspectionId, "request"),
      created_at: "2026-12-30T18:00:00.000Z",
      read_at: null,
      is_unread: false,
    });
  }
  if (state.status !== "requested" && state.inspectionId) {
    rows.push({
      id: 4203,
      marketplace_request_id: baseRequestId,
      author_user_id: 309,
      recipient_user_id: 216,
      author_display_name: "Seller One",
      author_gmfn_id: "GSN-U-309",
      recipient_display_name: "Buyer One",
      recipient_gmfn_id: "GSN-U-216",
      text: requestMarker(state.inspectionId, "response"),
      created_at: "2026-12-30T18:00:05.000Z",
      read_at: null,
      is_unread: false,
    });
  }
  return rows;
}

async function installScenario(page, state, user) {
  await installApiMocks(page, {});
  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api/, "");
    const method = request.method().toUpperCase();
    if (path === "/auth/me") return route.fulfill(json(user));
    if (path === "/direct-chats" && method === "GET") {
      return route.fulfill(json([{
        id: baseRequestId,
        user_id: 216,
        peer_user_id: 309,
        peer_display_name: "Seller One",
        peer_gmfn_id: "GSN-U-309",
        status: "accepted",
        role: user.id === 216 ? "sender" : "recipient",
        clan_id: 8,
        unread_count: 0,
      }]));
    }
    if (path === "/private-conversations" && method === "GET") {
      return route.fulfill(json([{
        id: baseRequestId,
        user_id: 216,
        peer_user_id: 309,
        peer_display_name: "Seller One",
        peer_gmfn_id: "GSN-U-309",
        status: "accepted",
        role: user.id === 216 ? "sender" : "recipient",
        clan_id: 8,
        unread_count: 0,
        private_conversation_id: 9001,
        root_request_id: baseRequestId,
        direct_chat_id: baseRequestId,
        context_request_ids: [baseRequestId],
        contexts: [],
      }]));
    }
    if (path === "/private-conversations/9001/messages" && method === "GET") return route.fulfill(json(responseRows(state)));
    if (path === `/demand-box/requests/${baseRequestId}/responses` && method === "GET") return route.fulfill(json(responseRows(state)));
    if (path === `/protected-sales/inspections/requests/${baseRequestId}` && method === "GET") return route.fulfill(json(state.inspectionId ? [inspectionItem(state)] : []));
    if (path === "/protected-sales/inspections/requests" && method === "POST") {
      if (user.id !== 216) return route.fulfill(json({ detail: "Only the buyer can request an inspection." }, 403));
      state.inspectionId = 701;
      state.status = "requested";
      return route.fulfill(json(inspectionItem(state), 201));
    }
    if (path === "/protected-sales/inspections/701/recording" && method === "POST") {
      if (user.id !== 309 || !state.inspectionId || state.inspectionId !== 701) return route.fulfill(json({ detail: "Only the bound seller can submit this inspection." }, 403));
      state.status = "submitted";
      return route.fulfill(json(inspectionItem(state)));
    }
    if (path === "/protected-sales/inspections/701/media" && method === "GET") {
      if (user.id !== 216 || state.status !== "submitted") return route.fulfill(json({ detail: "Inspection not found" }, 404));
      return route.fulfill({ status: 200, contentType: "video/webm", body: Buffer.from("disposable-protected-video") });
    }
    if (path === "/protected-sales/inspections/701/cancel" && method === "POST") {
      if (user.id !== 216) return route.fulfill(json({ detail: "Only the requester can cancel this inspection." }, 403));
      state.status = "cancelled";
      return route.fulfill(json(inspectionItem(state)));
    }
    return route.fallback();
  });
}

async function addCameraStubs(page) {
  await page.addInitScript(() => {
    localStorage.setItem("access_token", "local-recorded-inspection-token");
    localStorage.setItem("gmfn_selected_clan_id", "8");
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async () => {
          const canvas = document.createElement("canvas");
          canvas.width = 640;
          canvas.height = 360;
          const context = canvas.getContext("2d");
          let frame = 0;
          const drawFrame = () => {
            frame += 1;
            context.fillStyle = frame % 2 === 0 ? "#0B4FA8" : "#D6AA45";
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.fillStyle = "#FFFFFF";
            context.font = "bold 42px sans-serif";
            context.fillText("GSN CAMERA FRAME", 120, 180);
          };
          drawFrame();
          const timer = window.setInterval(drawFrame, 1000 / 30);
          const stream = canvas.captureStream(30);
          for (const track of stream.getTracks()) {
            const originalStop = track.stop.bind(track);
            track.stop = () => {
              window.clearInterval(timer);
              originalStop();
            };
          }
          return stream;
        },
      },
    });
    class FakeMediaRecorder {
      static isTypeSupported() { return true; }
      constructor(stream, options = {}) { this.stream = stream; this.mimeType = options.mimeType || "video/webm"; this.state = "inactive"; }
      start() { this.state = "recording"; }
      stop() { this.state = "inactive"; this.ondataavailable?.({ data: new Blob(["disposable camera recording"], { type: this.mimeType }) }); queueMicrotask(() => this.onstop?.()); }
    }
    window.MediaRecorder = FakeMediaRecorder;
  });
}

async function run() {
  const state = { inspectionId: 0, status: "requested" };
  const server = await createServer({
    root: frontendRoot,
    configFile: join(frontendRoot, "vite.config.ts"),
    define: { "import.meta.env.VITE_RECORDED_PRODUCT_INSPECTION_ENABLED": JSON.stringify("true") },
    server: { host: "127.0.0.1", port: 0, strictPort: false },
    logLevel: "silent",
  });
  await server.listen();
  const port = server.httpServer.address().port;
  const browser = await chromium.launch({ headless: true });
  const buyerContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
  const sellerContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
  const buyer = await buyerContext.newPage();
  const seller = await sellerContext.newPage();
  try {
    buyer.on("pageerror", (error) => console.error("buyer pageerror", error.message));
    seller.on("pageerror", (error) => console.error("seller pageerror", error.message));
    buyer.on("console", (message) => { if (message.type() === "error") console.error("buyer console", message.text()); });
    seller.on("console", (message) => { if (message.type() === "error") console.error("seller console", message.text()); });
    await addCameraStubs(buyer);
    await addCameraStubs(seller);
    await installScenario(buyer, state, { id: 216, user_id: 216, display_name: "Buyer One", gmfn_id: "GSN-U-216", role: "member" });
    await installScenario(seller, state, { id: 309, user_id: 309, display_name: "Seller One", gmfn_id: "GSN-U-309", role: "member" });

    await buyer.goto(`http://127.0.0.1:${port}/app/chat?clan_id=8&chat_id=${baseRequestId}`, { waitUntil: "domcontentloaded", timeout: 180000 });
    await buyer.waitForTimeout(1000);
    const buyerConversation = buyer.locator('[data-gsn-demand-private-replies="true"]');
    try {
      await buyerConversation.waitFor({ timeout: 10000 });
    } catch (error) {
      console.error("buyer route diagnostic", await buyer.evaluate(() => ({ href: location.href, title: document.title, text: document.body.innerText.slice(0, 1200) })));
      await buyer.screenshot({ path: "C:\\tmp\\gsn-video-evidence-fixture-diagnostic.png", fullPage: true });
      throw error;
    }
    await buyerConversation.getByRole("button", { name: "Add attachment", exact: true }).click();
    await buyerConversation.getByRole("button", { name: "Video Evidence", exact: true }).click();
    await buyerConversation.getByRole("button", { name: "Request Video Evidence", exact: true }).click();
    const buyerRequestCard = buyer.locator('[data-gsn-video-evidence-card="request"]').first();
    try {
      await buyerRequestCard.waitFor({ timeout: 10000 });
    } catch (error) {
      console.error("buyer request-card diagnostic", { state, text: await buyer.evaluate(() => document.body.innerText.slice(-1600)) });
      await buyer.screenshot({ path: "C:\\tmp\\gsn-video-evidence-buyer-request-diagnostic.png", fullPage: true });
      throw error;
    }
    assert(state.inspectionId === 701, "Buyer request did not create the disposable inspection record.");
    await buyer.screenshot({ path: process.env.GSN_VIDEO_EVIDENCE_BUYER_SCREENSHOT || "C:\\tmp\\gsn-video-evidence-buyer-390.png", fullPage: true });

    await seller.goto(`http://127.0.0.1:${port}/app/chat?clan_id=8&chat_id=${baseRequestId}`, { waitUntil: "domcontentloaded", timeout: 180000 });
    const requestCards = seller.locator('[data-gsn-video-evidence-card="request"]');
    const requestCard = requestCards.first();
    try {
      await requestCard.waitFor({ timeout: 10000 });
    } catch (error) {
      console.error("seller route diagnostic", { state, text: await seller.evaluate(() => document.body.innerText.slice(0, 1800)) });
      await seller.screenshot({ path: "C:\\tmp\\gsn-video-evidence-seller-diagnostic.png", fullPage: true });
      throw error;
    }
    const requestCardCount = await requestCards.count();
    if (requestCardCount !== 1) {
      console.error("duplicate request card diagnostic", await requestCards.evaluateAll((nodes) => nodes.map((node) => ({ parent: node.parentElement?.getAttribute("data-gsn-demand-conversation"), text: node.textContent?.slice(0, 180) }))));
    }
    assert(requestCardCount === 1, `The seller chat rendered ${requestCardCount} request cards for one inspection.`);
    await requestCard.getByRole("button", { name: "Record evidence", exact: true }).click();
    assert(await seller.locator('video[aria-label="Live camera preview"]').isVisible(), "Record evidence did not open a visible live camera preview.");
    const countdown = seller.locator('[data-gsn-video-evidence-countdown]');
    assert(await countdown.isVisible(), "The prominent ten-second countdown is missing.");
    assert(Number(await countdown.getAttribute("data-gsn-video-evidence-countdown")) >= 0 && Number(await countdown.getAttribute("data-gsn-video-evidence-countdown")) <= 10, "The countdown is outside the ten-second capture window.");
    await seller.waitForFunction(() => {
      const video = document.querySelector('video[aria-label="Live camera preview"]');
      return video?.getAttribute("data-gsn-video-evidence-preview") === "ready"
        && video instanceof HTMLVideoElement
        && video.videoWidth > 0
        && video.videoHeight > 0;
    }, { timeout: 10000 });
    const frameMetrics = await seller.locator('video[aria-label="Live camera preview"]').evaluate((video) => ({
      previewState: video.getAttribute("data-gsn-video-evidence-preview"),
      readyState: video.readyState,
      videoWidth: video.videoWidth,
      videoHeight: video.videoHeight,
    }));
    assert(frameMetrics.previewState === "ready", "The camera preview did not report a decoded frame.");
    assert(frameMetrics.videoWidth > 0 && frameMetrics.videoHeight > 0, `The camera preview has no decoded dimensions: ${JSON.stringify(frameMetrics)}`);
    await seller.screenshot({ path: process.env.GSN_VIDEO_EVIDENCE_SELLER_SCREENSHOT || "C:\\tmp\\gsn-video-evidence-seller-390.png", fullPage: true });
    await requestCard.getByRole("button", { name: "Stop now", exact: true }).click();
    await requestCard.getByRole("button", { name: "Retake", exact: true }).click();
    assert(await seller.locator('video[aria-label="Live camera preview"]').isVisible(), "Retake did not reopen the live camera preview.");
    await seller.waitForFunction(() => {
      const video = document.querySelector('video[aria-label="Live camera preview"]');
      return video?.getAttribute("data-gsn-video-evidence-preview") === "ready"
        && video instanceof HTMLVideoElement
        && video.videoWidth > 0
        && video.videoHeight > 0;
    }, { timeout: 10000 });
    await requestCard.getByRole("button", { name: "Stop now", exact: true }).click();
    await requestCard.getByRole("button", { name: "Send", exact: true }).click();
    await seller.waitForTimeout(200);
    assert(state.status === "submitted", "Seller did not submit the bound inspection recording.");

    await buyer.reload({ waitUntil: "domcontentloaded", timeout: 180000 });
    const responseCards = buyer.locator('[data-gsn-video-evidence-card="response"]');
    const responseCard = responseCards.first();
    await responseCard.waitFor();
    const responseCardCount = await responseCards.count();
    if (responseCardCount !== 1) console.error("duplicate response card diagnostic", await responseCards.evaluateAll((nodes) => nodes.map((node) => ({
      parent: node.parentElement?.getAttribute("data-gsn-demand-conversation"),
      message: node.closest("[data-gsn-demand-message-id]")?.getAttribute("data-gsn-demand-message-id"),
      html: node.parentElement?.outerHTML.slice(0, 500),
      text: node.textContent?.slice(0, 180),
    }))));
    assert(responseCardCount === 1, `The buyer chat rendered ${responseCardCount} response cards for one inspection.`);
    assert(await responseCard.getByText("SHA-256:", { exact: false }).isVisible(), "The response card does not display the stored hash.");
    assert(await responseCard.getByText("Ready to play", { exact: true }).isVisible(), "The reloaded response card has the wrong status.");
    await responseCard.getByRole("button", { name: "Play protected recording", exact: true }).click();
    await buyer.locator('video[controls][src^="blob:"]').waitFor();
    await buyer.screenshot({ path: process.env.GSN_VIDEO_EVIDENCE_BUYER_SCREENSHOT || "C:\\tmp\\gsn-video-evidence-buyer-390.png", fullPage: true });

    await buyer.reload({ waitUntil: "domcontentloaded", timeout: 180000 });
    const reloadedRequestCards = buyer.locator('[data-gsn-video-evidence-card="request"]');
    const reloadedResponseCards = buyer.locator('[data-gsn-video-evidence-card="response"]');
    await reloadedRequestCards.first().waitFor({ timeout: 10000 });
    await reloadedResponseCards.first().waitFor({ timeout: 10000 });
    const reloadedRequestCount = await reloadedRequestCards.count();
    const reloadedResponseCount = await reloadedResponseCards.count();
    if (reloadedRequestCount !== 1 || reloadedResponseCount !== 1) {
      console.error("reload card diagnostic", {
        request: await reloadedRequestCards.evaluateAll((nodes) => nodes.map((node) => node.closest("[data-gsn-demand-message-id]")?.getAttribute("data-gsn-demand-message-id"))),
        response: await reloadedResponseCards.evaluateAll((nodes) => nodes.map((node) => node.closest("[data-gsn-demand-message-id]")?.getAttribute("data-gsn-demand-message-id"))),
      });
    }
    assert(reloadedRequestCount === 1, "Reload duplicated the request card.");
    assert(reloadedResponseCount === 1, "Reload duplicated the response card.");
    await buyerContext.close();
    const outsiderContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
    const outsider = await outsiderContext.newPage();
    await installScenario(outsider, state, { id: 410, user_id: 410, display_name: "Outsider", gmfn_id: "GSN-U-410", role: "member" });
    await outsider.goto(`http://127.0.0.1:${port}/app/chat?clan_id=8&chat_id=${baseRequestId}`, { waitUntil: "domcontentloaded", timeout: 180000 });
    assert(await outsider.locator('[data-gsn-video-evidence-card]').count() === 0, "An outsider could see the protected evidence card.");
    await outsiderContext.close();
    console.log(JSON.stringify({ passed: true, inspectionId: state.inspectionId, buyerScreenshot: process.env.GSN_VIDEO_EVIDENCE_BUYER_SCREENSHOT || "C:\\tmp\\gsn-video-evidence-buyer-390.png", sellerScreenshot: process.env.GSN_VIDEO_EVIDENCE_SELLER_SCREENSHOT || "C:\\tmp\\gsn-video-evidence-seller-390.png" }));
  } finally {
    await sellerContext.close().catch(() => {});
    await browser.close();
    await server.close();
  }
}

run().catch((error) => { console.error(error); process.exit(1); });
