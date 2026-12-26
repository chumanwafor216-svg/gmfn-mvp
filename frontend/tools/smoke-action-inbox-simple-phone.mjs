/* global console, process, URL, localStorage, document, getComputedStyle */

import { chromium } from "playwright";
import { createServer } from "vite";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

function json(body, status = 200) {
  return { status, contentType: "application/json", body: JSON.stringify(body) };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function installApiMocks(page) {
  let unreadCount = 125;
  let clearRequests = 0;
  const notification = {
    id: 701,
    kind: "community_verification.request_confirmation",
    title: "Community verification request",
    message: "Person checking the public record requested controlled confirmation for Homeland isa.",
    action_label: "Respond",
    action_url: "/app/community-confirmations?community_verification_request_id=701&community_id=8",
    is_read: false,
    created_at: "2026-11-17T09:00:00Z",
  };

  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api/, "");
    const method = request.method().toUpperCase();

    if (path === "/auth/me" || path === "/users/me") {
      return route.fulfill(json({
        id: 216,
        user_id: 216,
        display_name: "Ada Example",
        gmfn_id: "GMFN-U-63655DE6",
        role: "member",
      }));
    }

    if (path === "/clans/me") {
      return route.fulfill(json({
        items: [{ id: 8, clan_id: 8, name: "Homeland isa", status: "active" }],
      }));
    }

    if (path === "/clans/8") {
      return route.fulfill(json({ id: 8, clan_id: 8, name: "Homeland isa", status: "active" }));
    }

    if (path === "/notifications/me/unread-count") {
      return route.fulfill(json({ unread_count: unreadCount }));
    }

    if (path === "/notifications/me/read-all" && method === "POST") {
      const markedReadCount = unreadCount;
      unreadCount = 0;
      clearRequests += 1;
      notification.is_read = true;
      return route.fulfill(json({
        user_id: 216,
        marked_read_count: markedReadCount,
        unread_count: 0,
      }));
    }

    if (path === "/notifications/me") {
      return route.fulfill(json({ items: [notification] }));
    }

    if (path === "/community-confirmations/community-verification-task") {
      return route.fulfill(json({
        request_event_id: 701,
        community_id: 8,
        community_name: "Homeland isa",
        status: "pending",
        question: "Can you confirm this community verification record?",
        answer_options: [
          { type: "confirm", label: "I can confirm", meaning: "I have direct knowledge." },
          { type: "not_sure", label: "I am not sure", meaning: "I cannot confidently confirm it." },
          { type: "cannot_confirm", label: "I cannot confirm", meaning: "I do not have enough direct knowledge." },
        ],
      }));
    }

    if (url.pathname.startsWith("/api/") || url.origin === "http://127.0.0.1:8012") {
      return route.fulfill(json({ items: [], results: [], status: "ok" }));
    }

    return route.continue();
  });

  return {
    getClearRequests: () => clearRequests,
  };
}

async function run() {
  let server;
  let browser;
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
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
    });
    const apiState = await installApiMocks(page);
    await page.addInitScript(() => {
      localStorage.setItem("access_token", "local-action-inbox-token");
      localStorage.setItem("gmfn_selected_clan_id", "8");
      localStorage.setItem("gmfn.notifications.ui.v2", JSON.stringify({
        focus: false,
        buckets: false,
        rawFeed: false,
        reading: false,
      }));
    });

    await page.goto(`http://127.0.0.1:${port}/app/notifications`, { waitUntil: "networkidle" });
    const focus = page.locator('[data-gsn-action-inbox-phone-focus="true"]');
    const more = page.locator('[data-gsn-action-inbox-phone-more="true"]');
    await focus.waitFor();
    await page.getByText("Community verification", { exact: true }).waitFor();

    assert(await page.getByText("Next", { exact: true }).isVisible(), "Compact Next label is missing.");
    assert(await page.getByRole("button", { name: "Respond", exact: true }).isVisible(), "Plain Respond action is missing.");
    assert((await page.getByText("What needs you now", { exact: true }).count()) === 0, "Old oversized heading is still rendered.");
    const visibleDescriptionCount = await page.getByText(/Person checking the public record/).evaluateAll(
      (nodes) => nodes.filter((node) => {
        const style = getComputedStyle(node);
        return style.display !== "none" && style.visibility !== "hidden" && node.getBoundingClientRect().height > 0;
      }).length
    );
    assert(visibleDescriptionCount === 0, "Long notification description leaked onto the phone first surface.");
    assert((await page.getByText("Other items", { exact: true }).count()) === 0, "Old secondary heading is still rendered.");
    const menuBadge = page.locator('[data-gsn-shell-notification-badge="menu"]');
    assert((await menuBadge.count()) === 0, "The shell badge remained after opening Notifications.");
    assert(apiState.getClearRequests() === 1, "Opening Notifications did not acknowledge the unread backlog exactly once.");
    assert((await more.getByRole("button", { name: "Clear badge", exact: true }).count()) === 0, "Clear badge remained after automatic acknowledgement.");

    const geometry = await page.evaluate(() => {
      const focusNode = document.querySelector('[data-gsn-action-inbox-phone-focus="true"]');
      const moreNode = document.querySelector('[data-gsn-action-inbox-phone-more="true"]');
      const focusStyle = focusNode ? getComputedStyle(focusNode) : null;
      return {
        focusHeight: focusNode?.getBoundingClientRect().height || 0,
        moreHeight: moreNode?.getBoundingClientRect().height || 0,
        focusRadius: focusStyle?.borderRadius || "",
        pageOverflows: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      };
    });
    assert(geometry.focusHeight > 0 && geometry.focusHeight <= 170, `Focus card is too tall: ${geometry.focusHeight}px.`);
    assert(geometry.moreHeight > 0 && geometry.moreHeight <= 66, `More row is too tall: ${geometry.moreHeight}px.`);
    assert(geometry.focusRadius === "18px", `Unexpected compact focus radius: ${geometry.focusRadius}.`);
    assert(!geometry.pageOverflows, "Action Inbox overflows horizontally on phone.");
    assert((await page.locator('[data-cta-id^="notifications.bucket."]').count()) === 0, "More groups opened from obsolete saved state.");

    await more.getByRole("button", { name: "Open", exact: true }).click();
    const bucketRows = page.locator('[data-cta-id^="notifications.bucket."]');
    assert((await bucketRows.count()) === 4, "More must reveal exactly four compact groups.");
    const rowHeights = await bucketRows.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().height));
    assert(rowHeights.every((height) => height <= 60), `A More row is too tall: ${rowHeights.join(", ")}.`);

    const screenshotDir = process.env.GSN_ACTION_INBOX_SCREENSHOT_DIR;
    if (screenshotDir) {
      await page.screenshot({ path: join(screenshotDir, "action-inbox-simple-phone.png"), fullPage: true });
    }

    await page.getByRole("button", { name: "Respond", exact: true }).click();
    await page.waitForURL(/\/app\/community-confirmations\?community_verification_request_id=701&community_id=8/);
    assert(!page.url().includes("/app/notifications"), "Act now fell back to the generic Notifications destination.");
    await page.locator('[data-gsn-community-verification-answer-task="true"]').waitFor({ state: "visible", timeout: 10_000 });
    assert(
      (await page.locator('[data-gsn-community-verification-answer-task="true"]').count()) === 1,
      `Act now did not open the exact community verification task record: url=${page.url()} body=${(await page.locator("body").innerText()).slice(0, 700)}`
    );
    assert(
      await page.getByText("Can you confirm this community verification record?", { exact: true }).isVisible(),
      "The exact triggering record question was not visible."
    );
    assert(
      await page.getByRole("button", { name: "Choose one answer", exact: true }).isVisible(),
      "The exact record did not expose its visible answer action."
    );

    await page.close();
    console.log("Action Inbox phone smoke passed: opening Notifications acknowledged the unread backlog once, cleared the shell badge, preserved the task, kept compact groups, and ignored stale disclosure state.");
  } finally {
    await browser?.close();
    await server?.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
