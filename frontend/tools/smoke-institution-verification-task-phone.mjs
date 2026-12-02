/* global console, process, URL, localStorage, document */

import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { createServer } from "vite";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const recordedResponses = [];

const tasks = [
  {
    request_id: "iver_first",
    public_token: "public-first",
    status: "pending",
    institution_profile_public_id: "ins_enugu",
    institution_display_name: "Enugu Skills Institute",
    holder_entered_name: "Ada Nwosu",
    certificate_reference_last4: "4821",
    award_label: "Certificate in Food Business",
    program_label: "Small Business Practice",
    issue_date: "2026-06-15",
    private_evidence_reference: "Registrar archive shelf 4",
    purpose: "Confirm qualification for a supplier application",
    outcome_status: "pending",
    response_type: null,
    created_at: "2026-12-01T09:00:00Z",
    expires_at: "2026-12-08T09:00:00Z",
  },
  {
    request_id: "iver_second",
    public_token: "public-second",
    status: "pending",
    institution_profile_public_id: "ins_enugu",
    institution_display_name: "Enugu Skills Institute",
    holder_entered_name: "Bola Okeke",
    certificate_reference_last4: "7712",
    award_label: "Certificate in Retail Practice",
    program_label: null,
    issue_date: null,
    private_evidence_reference: null,
    purpose: "Check a work application record",
    outcome_status: "pending",
    response_type: null,
    created_at: "2026-12-01T10:00:00Z",
    expires_at: "2026-12-08T10:00:00Z",
  },
];

function json(body, status = 200) {
  return { status, contentType: "application/json", body: JSON.stringify(body) };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function installApiMocks(page, initialTasks) {
  let availableTasks = [...initialTasks];
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/^\/api/, "");

    if (path === "/auth/me") {
      return route.fulfill(json({
        id: 9,
        user_id: 9,
        display_name: "Institution Officer",
        gmfn_id: "GMFN-U-OFFICER009",
        role: "member",
      }));
    }

    if (path === "/clans/me") {
      return route.fulfill(json({ items: [] }));
    }

    if (
      route.request().method() === "GET" &&
      path === "/institution-verifications/tasks"
    ) {
      return route.fulfill(json({
        items: availableTasks,
        count: availableTasks.length,
      }));
    }

    const responseMatch = path.match(
      /^\/institution-verifications\/tasks\/([^/]+)\/respond$/
    );
    if (route.request().method() === "POST" && responseMatch) {
      const requestId = decodeURIComponent(responseMatch[1]);
      const body = JSON.parse(route.request().postData() || "{}");
      recordedResponses.push({ requestId, body });
      const request = availableTasks.find((item) => item.request_id === requestId);
      availableTasks = availableTasks.filter((item) => item.request_id !== requestId);
      return route.fulfill(json({
        request: {
          ...request,
          status: "responded",
          outcome_status: body.response_type,
          response_type: body.response_type,
        },
      }));
    }

    if (url.pathname.startsWith("/api/")) {
      return route.fulfill(json({ items: [], results: [], status: "ok" }));
    }

    return route.continue();
  });
}

async function createPhonePage(browser, initialTasks, token) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
  });
  await installApiMocks(page, initialTasks);
  await page.addInitScript(({ accessToken }) => {
    localStorage.setItem("access_token", accessToken);
  }, { accessToken: token });
  return page;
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
    const routeUrl = `http://127.0.0.1:${port}/app/institution-verification-tasks`;
    const screenshotDir = process.env.GSN_INSTITUTION_TASK_SCREENSHOT_DIR || "";
    if (screenshotDir) await mkdir(screenshotDir, { recursive: true });

    browser = await chromium.launch({ headless: true });
    const page = await createPhonePage(
      browser,
      tasks,
      "local-institution-task-token"
    );
    await page.goto(routeUrl, { waitUntil: "networkidle" });

    await page
      .getByRole("heading", { name: "Certificate checks to answer", exact: true })
      .waitFor();
    await page.getByText("Request 1 of 2", { exact: true }).waitFor();
    await page.getByText("Ada Nwosu", { exact: true }).waitFor();
    assert(
      await page.getByText("Bola Okeke", { exact: true }).count() === 0,
      "Only one certificate task should be visible at a time."
    );
    assert(
      await page.locator('input[type="radio"]').count() === 4,
      "The officer task must expose exactly four response meanings."
    );
    assert(
      await page
        .getByRole("button", { name: "Choose an answer", exact: true })
        .isDisabled(),
      "The response action must stay disabled until an answer is selected."
    );
    const noteDetails = page.locator("details").filter({ hasText: "Add a private note" });
    assert(
      !(await noteDetails.evaluate((element) => element.open)),
      "Private note fields must start collapsed."
    );

    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.getByText("Bola Okeke", { exact: true }).waitFor();
    assert(
      recordedResponses.length === 0,
      "Moving between institution tasks must not submit a response."
    );
    await page.getByRole("button", { name: "Previous", exact: true }).click();
    await page.getByText("Ada Nwosu", { exact: true }).waitFor();
    await page.getByRole("radio", { name: /Issued by us/ }).check();
    assert(
      recordedResponses.length === 0,
      "Selecting an institution answer must not submit it."
    );
    await page
      .getByRole("button", { name: "Send institution response", exact: true })
      .click();
    await page.getByText("Bola Okeke", { exact: true }).waitFor();
    assert(
      recordedResponses.length === 1 &&
        recordedResponses[0].requestId === "iver_first" &&
        recordedResponses[0].body.response_type === "confirmed_issued",
      "Only the explicit response action may submit the selected backend meaning."
    );
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
    );
    assert(
      !hasHorizontalOverflow,
      "Institution verification task page overflows horizontally at 390x844."
    );
    if (screenshotDir) {
      await page.screenshot({
        path: join(screenshotDir, "institution-verification-task-390.png"),
        fullPage: true,
      });
    }
    await page.close();

    const emptyPage = await createPhonePage(
      browser,
      [],
      "local-institution-task-empty-token"
    );
    await emptyPage.goto(routeUrl, { waitUntil: "networkidle" });
    await emptyPage
      .getByText("No certificate checks need your answer", { exact: true })
      .waitFor();
    assert(
      await emptyPage.getByRole("button", { name: "Check again", exact: true }).count() === 1,
      "Empty officer task page must show one quiet refresh action."
    );
    await emptyPage.close();

    console.log("Institution verification officer phone smoke passed.");
  } finally {
    await browser?.close();
    await server?.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
