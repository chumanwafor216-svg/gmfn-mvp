/* global console, process, URL, localStorage */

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
  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api/, "");

    if (path === "/auth/me" || path === "/users/me") {
      return route.fulfill(json({
        id: 216,
        user_id: 216,
        display_name: "Ada Example",
        gmfn_id: "GSN-U-216",
        role: "member",
      }));
    }
    if (path === "/clans/me") {
      return route.fulfill(json({
        items: [{ id: 8, clan_id: 8, name: "Homeland isa", status: "active", membership_role: "member" }],
      }));
    }
    if (path === "/clans/current" || path === "/clans/8") {
      return route.fulfill(json({ id: 8, clan_id: 8, name: "Homeland isa", status: "active", membership_role: "member" }));
    }
    if (path === "/notifications/me/unread-count") {
      return route.fulfill(json({ unread_count: 0 }));
    }
    if (path === "/notifications/me") {
      return route.fulfill(json({ items: [] }));
    }
    if (url.pathname.startsWith("/api/") || url.origin === "http://127.0.0.1:8012") {
      return route.fulfill(json({ items: [], results: [], status: "ok", count: 0 }));
    }
    return route.continue();
  });
}

async function ask(page, question) {
  const launcher = page.locator('[data-gsn-personal-assistant-launcher="true"]');
  const panel = page.locator('[data-gsn-personal-assistant-panel="true"]');
  if (!(await panel.isVisible().catch(() => false))) {
    await launcher.click();
    await panel.waitFor({ state: "visible", timeout: 10_000 });
  }
  const composer = panel.getByLabel("Tell the GSN assistant what you want to do");
  await composer.fill(question);
  const sendButton = panel.getByLabel("Send to GSN");
  await sendButton.click();
  await page.waitForFunction(
    () => document.querySelectorAll('[data-gsn-personal-assistant-panel="true"] [data-gsn-assistant-message-role]').length === 2,
    undefined,
    { timeout: 10_000 }
  );
  return panel;
}

async function clear(page) {
  const panel = page.locator('[data-gsn-personal-assistant-panel="true"]');
  await panel.getByRole("button", { name: "Finish and clear", exact: true }).click();
  await page.waitForFunction(
    () => {
      const panel = document.querySelector('[data-gsn-personal-assistant-panel="true"]');
      return Boolean(
        panel &&
        !panel.querySelector('[data-gsn-assistant-message-role]')
      );
    },
    undefined,
    { timeout: 10_000 }
  );
  await page.waitForTimeout(400);
}

async function expectText(panel, expected, label) {
  const count = await panel.getByText(expected, { exact: false }).count();
  assert(count > 0, `${label}: missing response text ${expected}. Panel: ${(await panel.innerText()).slice(0, 1200)}`);
}

async function expectNoText(panel, unexpected, label) {
  const count = await panel.getByText(unexpected, { exact: false }).count();
  assert(count === 0, `${label}: unexpected response text ${unexpected}. Panel: ${(await panel.innerText()).slice(0, 1200)}`);
}

async function run() {
  let server;
  let browser;
  try {
    server = await createServer({
      root: frontendRoot,
      configFile: join(frontendRoot, "vite.config.ts"),
      server: { host: "127.0.0.1", port: 54217, strictPort: true },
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
    page.on("pageerror", (error) => console.error("Mentor smoke page error:", error));
    page.on("console", (message) => { if (message.type() === "error") console.error("Mentor smoke console:", message.text()); });
    page.on("response", async (response) => { if (response.status() >= 500) console.error("Mentor smoke 500:", response.url(), (await response.text()).slice(0, 1000)); });
    await installApiMocks(page);
    await page.addInitScript(() => {
      localStorage.setItem("access_token", "local-gsn-mentor-token");
      localStorage.setItem("gmfn_selected_clan_id", "8");
      localStorage.setItem("gmfn_role", "member");
    });

    await page.goto(`http://127.0.0.1:${port}/app/notifications`, { waitUntil: "networkidle" });
    const launcher = page.locator('[data-gsn-personal-assistant-launcher="true"]');
    try {
      await launcher.waitFor({ timeout: 30000 });
    } catch (error) {
      console.error("Mentor smoke current URL:", page.url());
      console.error("Mentor smoke body:", (await page.locator("body").innerText()).slice(0, 800));
      throw error;
    }

    const shellGeometry = await page.evaluate(() => {
      const rail = document.querySelector('[data-gmfn-bottom-nav="true"]');
      const main = document.querySelector('[data-gmfn-mobile-scroll-root="true"]');
      if (!(rail instanceof HTMLElement) || !(main instanceof HTMLElement)) return null;
      const railBox = rail.getBoundingClientRect();
      const visibleBottom =
        (window.visualViewport?.offsetTop || 0) +
        (window.visualViewport?.height || window.innerHeight);
      return {
        railBottom: railBox.bottom,
        visibleBottom,
        position: window.getComputedStyle(rail).position,
        mainPaddingBottom: Number.parseFloat(window.getComputedStyle(main).paddingBottom),
      };
    });
    assert(shellGeometry, "Authenticated phone shell geometry was unavailable.");
    assert(shellGeometry.position === "fixed", `Bottom rail is ${shellGeometry.position}, not fixed.`);
    assert(
      Math.abs(shellGeometry.railBottom - shellGeometry.visibleBottom) <= 1,
      `Bottom rail left ${Math.abs(shellGeometry.railBottom - shellGeometry.visibleBottom)}px below or above the visible viewport edge.`
    );
    assert(
      shellGeometry.mainPaddingBottom >= 108,
      `Phone content reserved only ${shellGeometry.mainPaddingBottom}px below its final card.`
    );

    await page.evaluate(() => {
      Element.prototype.setPointerCapture = function setPointerCaptureUnavailable() {
        throw new Error("Pointer capture unavailable in this Android-browser simulation.");
      };
    });
    const initialLauncherBox = await launcher.boundingBox();
    assert(initialLauncherBox, "Assistant launcher geometry was unavailable before dragging.");
    await page.mouse.move(
      initialLauncherBox.x + initialLauncherBox.width / 2,
      initialLauncherBox.y + initialLauncherBox.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(42, 240, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(80);
    const firstDragBox = await launcher.boundingBox();
    assert(firstDragBox, "Assistant launcher disappeared after the first drag.");
    assert(firstDragBox.x <= 13, `Assistant did not snap to the left edge after dragging: ${firstDragBox.x}.`);
    assert(
      !(await page.locator('[data-gsn-personal-assistant-panel="true"]').isVisible().catch(() => false)),
      "Dragging the assistant accidentally opened its panel."
    );

    await page.mouse.move(
      firstDragBox.x + firstDragBox.width / 2,
      firstDragBox.y + firstDragBox.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(348, 360, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    const secondDragBox = await launcher.boundingBox();
    assert(secondDragBox, "Assistant launcher disappeared after the second drag.");
    assert(secondDragBox.x >= 321, `Assistant did not remain flexible on the second drag: ${secondDragBox.x}.`);
    const savedLauncherPosition = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("gsn.personal-assistant.launcher-position.v1") || "null")
    );
    assert(
      savedLauncherPosition && Number.isFinite(savedLauncherPosition.x) && Number.isFinite(savedLauncherPosition.y),
      "Assistant did not save its final dragged position."
    );

    let panel = await ask(page, "How do I create a Reel?");
    await expectText(panel, "GSN Shop Reel turns", "direct Reel intent");
    await expectText(panel, "Create a Shop Reel", "direct Reel route");
    await clear(page);

    panel = await ask(page, "I want to post a short video.");
    await expectText(panel, "What would you like people to see?", "short-video clarification");
    await expectText(panel, "A short Reel", "short-video Reel choice");
    await expectText(panel, "One promoted item", "short-video Spotlight choice");
    await panel.getByRole("button", { name: /A short Reel/ }).click();
    await expectText(panel, "GSN Shop Reel turns", "clarification choice explanation");
    await expectText(panel, "Create a Shop Reel", "clarification choice route");
    await clear(page);

    panel = await ask(page, "How can people see what I sell?");
    await expectText(panel, "My full Shop", "commercial visibility clarification");
    await clear(page);

    panel = await ask(page, "I want to advertise my tomatoes.");
    await expectText(panel, "Spotlight helps people notice", "specific advert intent");
    await expectText(panel, "Create a Spotlight advert", "specific advert route");
    await clear(page);

    panel = await ask(page, "Where can I find somebody selling shoes?");
    await expectText(panel, "browse sellers now", "seller-search clarification");
    await expectText(panel, "Browse Marketplace", "seller-search Marketplace choice");
    await expectText(panel, "Post what I need", "seller-search Demand Box choice");
    await clear(page);

    panel = await ask(page, "I need somebody to repair my generator.");
    await expectText(panel, "Demand Box helps a person say what they need", "repair-service intent");
    await expectText(panel, "Open Demand Box", "repair-service route");
    await clear(page);

    panel = await ask(page, "How do I keep GSN on my phone?");
    await expectText(panel, "adding a browser shortcut", "phone shortcut intent");
    await clear(page);

    panel = await ask(page, "How I go take show people my market?");
    await expectText(panel, "What would you like people to see?", "Nigerian English commercial visibility");
    await clear(page);

    panel = await ask(page, "How do I creat a Reel?");
    await expectText(panel, "GSN Shop Reel turns", "minor Reel spelling mistake");

    assert(
      (await panel.locator('[data-gsn-assistant-clarification="true"]').count()) === 0,
      "Direct typo-tolerant match incorrectly opened clarification choices."
    );
    await clear(page);

    panel = await ask(page, "Why does GSN exist?");
    await expectText(panel, "GSN means Global Support Network", "founder-purpose definition");
    await expectText(panel, "flagship product is TrustSlip", "founder-purpose TrustSlip position");
    await expectText(panel, "A caterer can show her food", "founder-purpose example");
    await expectNoText(panel, "Current status:", "founder-purpose compact status");
    await expectNoText(panel, "You are done when", "founder-purpose compact completion");

    await clear(page);

    panel = await ask(page, "What can GSN do?");
    await expectText(panel, "five broad things", "broad capability families");
    await expectText(panel, "Tell me what you want to achieve", "broad capability next question");
    await expectNoText(panel, "Current status:", "broad capability compact status");
    await expectNoText(panel, "TrustGraph", "broad capability register disclosure");
    await clear(page);

    panel = await ask(page, "Is public discovery available?");
    await expectText(panel, "disabled in current production", "public discovery release status");
    await expectText(panel, "Do not look for or rely on a public discovery search", "public discovery disabled guidance");
    assert(
      (await panel.getByRole("button", { name: "Take me there", exact: true }).count()) === 0,
      "Disabled public discovery guidance exposed a misleading navigation action."
    );
    await clear(page);

    panel = await ask(page, "Can I claim my guest enquiry with my phone?");
    await expectText(panel, "genuine verified-phone matching", "guest identity release status");
    await expectText(panel, "not enabled in current production", "guest identity disabled guidance");
    assert(
      (await panel.getByRole("button", { name: "Take me there", exact: true }).count()) === 0,
      "Restricted guest identity guidance exposed a misleading navigation action."
    );
    await clear(page);

    panel = await ask(page, "Will I get a notification when a guest seller replies?");
    await expectText(panel, "Guest reply notifications use the existing notification path", "guest notification knowledge");
    await expectText(panel, "restricted in current production", "guest notification restriction");
    assert(
      (await panel.getByRole("button", { name: "Take me there", exact: true }).count()) === 0,
      "Restricted guest notification guidance exposed a misleading navigation action."
    );
    await clear(page);

    panel = await ask(page, "How do I keep a private demand private?");
    await expectText(panel, "stay inside their permitted GSN audience", "private-demand boundary");
    await expectText(panel, "external social publication remains disabled", "private-demand publication boundary");
    assert(
      (await panel.getByRole("button", { name: "Take me there", exact: true }).count()) === 0,
      "Private-demand guidance exposed a misleading navigation action."
    );
    await clear(page);

    panel = await ask(page, "How do I continue a protected sale from a guest link?");
    await expectText(panel, "A guest link never bypasses account", "protected continuity boundary");
    await expectText(panel, "Release evidence: implemented yes; deployed yes; enabled enabled", "protected release state");
    await clear(page);

    panel = await ask(page, "How do I use Shop Diary?");
    await expectText(panel, "Shop Diary helps a Shop owner", "Shop Diary knowledge");
    await expectText(panel, "Shop Control", "Shop Diary route");
    await clear(page);

    panel = await ask(page, "Can I chat with a member in GSN?");
    await expectText(panel, "General Chat lets an eligible GSN member", "General Chat capability");
    await expectText(panel, "pending, declined, blocked and ended contacts", "General Chat consent boundary");
    await expectText(panel, "Open General Chat", "General Chat verified route");
    await clear(page);

    panel = await ask(page, "Can I chat inside GSN?");
    await expectText(panel, "consent-protected written conversations", "bounded written conversation");
    await expectText(panel, "correct access boundary", "written conversation boundary");
    await clear(page);

    panel = await ask(page, "Can I send a voice note?");
    await expectText(panel, "record, send and replay a voice note", "voice-note capability");
    await expectText(panel, "depends on the specific workflow", "voice-note boundary");
    await clear(page);

    panel = await ask(page, "Can GSN organise a video meeting?");
    await expectText(panel, "organise parts of a community video meeting", "meeting organisation capability");
    await expectText(panel, "not verified as one live ordinary-member", "meeting organisation boundary");
    await clear(page);

    panel = await ask(page, "Can I start a video call in GSN?");
    await expectText(panel, "not verified as a live member feature", "native video-call truth");
    await expectText(panel, "Current status: planned", "native video-call status");
    assert(
      (await panel.getByRole("button", { name: "Take me there", exact: true }).count()) === 0,
      "Planned native video-call guidance exposed a misleading navigation action."
    );
    await clear(page);

    panel = await ask(page, "What is TrustSlip?");
    await expectText(panel, "purpose-specific paper", "TrustSlip approved definition");
    await expectText(panel, "does not certify character", "TrustSlip boundary");
    await expectText(panel, "You are done when", "TrustSlip completion signal");
    await clear(page);

    panel = await ask(page, "What does Spotlight connect to?");
    await expectText(panel, "How it connects: GSN Shop", "Spotlight connection answer");
    await expectText(panel, "not guaranteed enquiries or sales", "Spotlight outcome boundary");
    await clear(page);

    panel = await ask(page, "How do I start a ROSCA?");
    await expectText(panel, "rotating contribution cycle", "ROSCA definition");
    await expectText(panel, "does not hold or execute", "ROSCA money boundary");
    await expectText(panel, "Open Marketplace", "ROSCA verified route");
    await clear(page);

    panel = await ask(page, "Can GSN release goods before payment?");
    await expectText(panel, "future GSN capability idea", "future capability definition");
    await expectText(panel, "not a complete member feature today", "future capability status");
    assert(
      (await panel.getByRole("button", { name: "Take me there", exact: true }).count()) === 0,
      "Institutional-future guidance exposed a misleading navigation action."
    );

    console.log(
      "GSN mentor phone smoke passed: the fixed bottom rail reaches the visible viewport edge, repeated assistant drags work, broad capabilities stay concise, bounded chat and voice remain truthful, and video-meeting guidance does not overclaim native calling."
    );
  } finally {
    await browser?.close();
    await server?.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
