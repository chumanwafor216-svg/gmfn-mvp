/* global console, process, URL, document */

import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { createServer } from "vite";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

const confirmedOutcome = {
  status: "confirmed_issued",
  summary: "The connected institution confirmed that it issued the referenced record.",
  institution: {
    name: "Enugu Skills Institute",
    profile_public_id: "ins_enugu",
  },
  certificate_reference_fragment: "...4821",
  response_date: "2026-12-02T09:30:00Z",
  request_expires_at: "2026-12-08T09:00:00Z",
  recheck_at: "2027-03-02T09:30:00Z",
  disclaimer:
    "This shows the connected institution's recorded response to this reference. It does not expose private documents, student records, officer identity, or private notes, and it is not a guarantee by GSN.",
};

const pendingOutcome = {
  ...confirmedOutcome,
  status: "pending",
  summary: "The institution has not answered this request yet.",
  response_date: null,
  recheck_at: null,
};

function json(body, status = 200) {
  return { status, contentType: "application/json", body: JSON.stringify(body) };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function installApiMocks(page, outcome) {
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/^\/api/, "");
    if (
      route.request().method() === "GET" &&
      ["fetch", "xhr"].includes(route.request().resourceType()) &&
      path === "/verify/institution-certificate/public-result"
    ) {
      return route.fulfill(json(outcome));
    }
    if (url.pathname.startsWith("/api/")) {
      return route.fulfill(json({ items: [], results: [], status: "ok" }));
    }
    return route.continue();
  });
}

async function createPhonePage(browser, outcome) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
  });
  page.on("console", (message) => {
    if (message.type() === "error") {
      console.error(`[browser console] ${message.text()}`);
    }
  });
  page.on("pageerror", (error) => {
    console.error(`[browser pageerror] ${error.stack || error.message}`);
  });
  page.on("requestfailed", (request) => {
    console.error(
      `[browser requestfailed] ${request.method()} ${request.url()} ${request.failure()?.errorText || ""}`
    );
  });
  await installApiMocks(page, outcome);
  return page;
}

async function waitForOutcomeHeading(page) {
  try {
    await page
      .getByRole("heading", { name: "Certificate check result", exact: true })
      .waitFor();
  } catch (error) {
    console.error(`[browser location] ${page.url()}`);
    console.error(`[browser body] ${(await page.locator("body").innerText()).slice(0, 1200)}`);
    throw error;
  }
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
    const routeUrl =
      `http://127.0.0.1:${port}/verify/institution-certificate/public-result`;
    const screenshotDir =
      process.env.GSN_INSTITUTION_OUTCOME_SCREENSHOT_DIR || "";
    if (screenshotDir) await mkdir(screenshotDir, { recursive: true });

    browser = await chromium.launch({ headless: true });
    const confirmedPage = await createPhonePage(browser, confirmedOutcome);
    await confirmedPage.goto(routeUrl, { waitUntil: "networkidle" });

    await waitForOutcomeHeading(confirmedPage);
    await confirmedPage
      .getByRole("heading", {
        name: "Institution confirmed it issued this record",
        exact: true,
      })
      .waitFor();
    await confirmedPage
      .getByText("Enugu Skills Institute", { exact: true })
      .waitFor();
    await confirmedPage.getByText("...4821", { exact: true }).waitFor();
    assert(
      await confirmedPage
        .getByRole("button", { name: "Copy result link", exact: true })
        .count() === 1,
      "The public certificate result must expose one clear copy-link action."
    );
    assert(
      await confirmedPage.getByText("Ada Nwosu", { exact: true }).count() === 0 &&
        await confirmedPage.getByText("Registrar archive shelf 4", { exact: true }).count() === 0 &&
        await confirmedPage.getByText("Institution Officer", { exact: true }).count() === 0,
      "The public result must not expose holder, private evidence, or officer identity."
    );
    assert(
      await confirmedPage.getByText("Community Home", { exact: true }).count() === 0,
      "The public outcome must not show authenticated bottom navigation."
    );
    const confirmedOverflow = await confirmedPage.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
    );
    assert(!confirmedOverflow, "Public certificate result overflows horizontally at 390x844.");
    if (screenshotDir) {
      await confirmedPage.screenshot({
        path: join(screenshotDir, "institution-verification-outcome-confirmed-390.png"),
        fullPage: true,
      });
    }
    await confirmedPage.close();

    const pendingPage = await createPhonePage(browser, pendingOutcome);
    await pendingPage.goto(routeUrl, { waitUntil: "networkidle" });
    await pendingPage
      .getByRole("heading", { name: "Waiting for the institution", exact: true })
      .waitFor();
    assert(
      await pendingPage
        .getByText("Institution did not confirm this record", { exact: true })
        .count() === 0,
      "A pending result must never look like a negative institution answer."
    );
    await pendingPage.close();

    console.log("Institution verification public outcome phone smoke passed.");
  } finally {
    await browser?.close();
    await server?.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
