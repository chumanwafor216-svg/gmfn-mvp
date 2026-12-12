import { chromium } from "playwright";
import { createServer } from "vite";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { installApiMocks } from "./smoke-demand-box-simple-phone.mjs";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const imageBytes = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const responseWithImages = {
  id: 504,
  marketplace_request_id: 72,
  author_user_id: 309,
  recipient_user_id: 216,
  author_display_name: "Chidi Member",
  author_gmfn_id: "GSN-U-309",
  author_profile_image_url: null,
  text: "Here is the repair photo.",
  created_at: "2026-11-07T15:52:00Z",
  read_at: null,
  is_unread: true,
  is_mine: false,
  media_attachments: [
    { id: 7001, kind: "image", original_filename: "repair-photo.png" },
    { id: 7002, kind: "image", original_filename: "retry-photo.png" },
  ],
};

async function run() {
  let server;
  let browser;
  const apiCalls = { textRequestPosts: 0, voiceRequestPosts: 0, sellerContactGets: 0, responsePosts: 0, readAcknowledgements: 0 };
  const mediaHeaders = [];
  let retryMediaAttempts = 0;
  let dropAttachmentsOnNextResponse = false;
  try {
    server = await createServer({
      root: frontendRoot,
      configFile: join(frontendRoot, "vite.config.ts"),
      server: { host: "127.0.0.1", port: 0, strictPort: false },
      logLevel: "silent",
    });
    await server.listen();
    const port = server.httpServer.address().port;
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    page.setDefaultTimeout(45000);
    await installApiMocks(page, apiCalls);
    await page.route("**/demand-box/requests/72/responses**", async (route) => {
      if (route.request().method() === "GET") {
        const response = dropAttachmentsOnNextResponse
          ? { ...responseWithImages, media_attachments: [] }
          : responseWithImages;
        dropAttachmentsOnNextResponse = false;
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([response]) });
      }
      return route.fallback();
    });
    await page.route("**/demand-box/media/7001", async (route) => {
      mediaHeaders.push(route.request().headers());
      return route.fulfill({ status: 200, contentType: "image/png", body: imageBytes });
    });
    await page.route("**/demand-box/media/7002", async (route) => {
      mediaHeaders.push(route.request().headers());
      retryMediaAttempts += 1;
      if (retryMediaAttempts <= 3) return route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ detail: "not authorised" }) });
      return route.fulfill({ status: 200, contentType: "image/png", body: imageBytes });
    });
    await page.addInitScript(() => {
      localStorage.setItem("access_token", "task12-test-token");
      localStorage.setItem("gmfn_selected_clan_id", "8");
    });

    await page.goto("http://127.0.0.1:" + port + "/app/demand-box?demand_id=72&focus=conversation", { waitUntil: "domcontentloaded", timeout: 180000 });
    const card = page.locator('[data-gsn-demand-record="open"]');
    await card.waitFor();
    await card.locator('[data-gsn-received-image="true"]').first().waitFor();
    await page.waitForSelector("text=Attachment unavailable");
    assert((await card.locator('[data-gsn-received-image="true"]').count()) === 1, "The failed private image was not withheld before retry.");
    const failedMedia = card.getByText("Attachment unavailable", { exact: true }).locator("..");
    assert(await failedMedia.getByRole("button", { name: "Retry", exact: true }).isVisible(), "Protected media failure did not expose Retry.");
    assert(mediaHeaders.length >= 2, "Both protected image requests were not observed.");
    assert(mediaHeaders.every((headers) => headers.authorization === "Bearer task12-test-token"), "Protected media did not retain authenticated retrieval.");

    await page.evaluate(() => window.scrollTo(0, 240));
    const beforeScroll = await page.evaluate(() => window.scrollY);
    await card.locator('[data-gsn-received-image="true"]').first().click();
    const dialog = page.locator('[data-gsn-image-viewer="true"]');
    await dialog.waitFor();
    const viewerImage = dialog.locator("img");
    assert(await viewerImage.getAttribute("alt") === "repair-photo.png", "The viewer lost the selected attachment identity.");
    assert((await viewerImage.getAttribute("style"))?.includes("scale(1)"), "The viewer did not start at fit scale.");
    await viewerImage.dblclick();
    assert((await viewerImage.getAttribute("style"))?.includes("scale(2)"), "Double-tap/double-click did not enlarge the image.");
    await viewerImage.dblclick();
    assert((await viewerImage.getAttribute("style"))?.includes("scale(1)"), "Double-tap/double-click did not restore fit scale.");

    await page.evaluate(() => {
      const image = document.querySelector('[data-gsn-image-viewer="true"] img');
      if (!image) throw new Error("Viewer image missing for pinch test");
      image.setPointerCapture = () => {};
      const dispatch = (type, pointerId, clientX, clientY) => image.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId, pointerType: "touch", clientX, clientY, isPrimary: pointerId === 1 }));
      dispatch("pointerdown", 1, 160, 360);
      dispatch("pointerdown", 2, 220, 360);
      dispatch("pointermove", 2, 300, 360);
      dispatch("pointerup", 2, 300, 360);
      dispatch("pointerup", 1, 160, 360);
    });
    await page.waitForTimeout(100);
    assert((await viewerImage.getAttribute("style"))?.includes("scale(2.333"), "Pinch gesture did not change zoom state.");

    await page.getByRole("button", { name: "Close image viewer", exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
    assert((await page.evaluate(() => window.scrollY)) === beforeScroll, "Closing the viewer did not restore conversation scroll position.");
    await card.locator('[data-gsn-received-image="true"]').first().click();
    await dialog.waitFor();
    await page.evaluate(() => window.history.pushState({ conversationChange: true }, "", "/app/demand-box?demand_id=73&focus=conversation"));
    dropAttachmentsOnNextResponse = true;
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await dialog.waitFor({ state: "hidden" });
    assert((await card.locator('[data-gsn-received-image="true"]').count()) === 0, "The conversation refresh did not unmount the attachment viewer source.");
    assert(page.url().includes("demand_id=73"), "Attachment unmount during conversation change navigated away from the selected conversation.");
    await page.goBack({ waitUntil: "commit" });
    assert((await page.locator('[data-gsn-demand-record="open"]').count()) === 1, "Browser back did not return to the conversation.");
    console.log("Task 12 image viewer regression passed: authenticated media, truthful access failure, fit, double-tap, pinch, close, unmount safety, back, and scroll restoration.");
  } finally {
    await browser?.close();
    await server?.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
