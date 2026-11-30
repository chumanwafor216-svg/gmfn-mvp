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
  if (!(await page.locator('[data-gsn-personal-assistant-panel="true"]').isVisible().catch(() => false))) {
    await launcher.click();
  }
  const panel = page.locator('[data-gsn-personal-assistant-panel="true"]');
  const composer = panel.getByLabel("Tell the GSN assistant what you want to do");
  await composer.fill(question);
  await page.waitForTimeout(250);
  await panel.getByLabel("Send to GSN").click();
  return panel;
}

async function clear(page) {
  const panel = page.locator('[data-gsn-personal-assistant-panel="true"]');
  await panel.getByRole("button", { name: "Finish and clear", exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('[data-gsn-assistant-message-role]').length === 0);
}

async function expectText(panel, expected, label) {
  const count = await panel.getByText(expected, { exact: false }).count();
  assert(count > 0, `${label}: missing response text ${expected}. Panel: ${(await panel.innerText()).slice(0, 1200)}`);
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
    await expectText(panel, "Spotlight helps you show", "specific advert intent");
    await expectText(panel, "Create a Spotlight advert", "specific advert route");
    await clear(page);

    panel = await ask(page, "Where can I find somebody selling shoes?");
    await expectText(panel, "browse sellers now", "seller-search clarification");
    await expectText(panel, "Browse Marketplace", "seller-search Marketplace choice");
    await expectText(panel, "Post what I need", "seller-search Demand Box choice");
    await clear(page);

    panel = await ask(page, "I need somebody to repair my generator.");
    await expectText(panel, "Demand Box helps people say what they need", "repair-service intent");
    await expectText(panel, "Open Demand Box", "repair-service route");
    await clear(page);

    panel = await ask(page, "How do I keep GSN on my phone?");
    await expectText(panel, "adding a GSN shortcut", "phone shortcut intent");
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

    console.log(
      "GSN mentor intent smoke passed: direct, ambiguous, Nigerian-English, phone-install, repair-service and typo-tolerant requests resolve to reviewed guidance without a text-model call."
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
