/* global console, process, URL, localStorage, document */

import { chromium } from "playwright";
import { createServer } from "vite";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const recordedResolutions = [];

const reviews = [
  {
    request_id: "iver_review_one",
    public_token: "public-review-one",
    status: "under_review",
    institution_profile_public_id: "ins_enugu",
    institution_display_name: "Enugu Skills Institute",
    holder_entered_name: "Ada Nwosu",
    certificate_reference_last4: "4821",
    award_label: "Certificate in Food Business",
    program_label: "Small Business Practice",
    private_evidence_reference: "Registrar archive shelf 4",
    purpose: "Confirm qualification for a supplier application",
    outcome_status: "under_review",
    response_type: "not_confirmed",
    review: {
      review_id: "ivrev_one",
      reason_code: "reference_corrected",
      private_note: "Requester supplied a clearer reference.",
      requested_at: "2026-12-02T09:00:00Z",
    },
    original_response: {
      response_type: "not_confirmed",
      safe_reason_code: "reference_not_found",
      private_note: "Original registrar note.",
      responded_at: "2026-12-01T09:00:00Z",
    },
  },
  {
    request_id: "iver_review_two",
    public_token: "public-review-two",
    status: "under_review",
    institution_profile_public_id: "ins_enugu",
    institution_display_name: "Enugu Skills Institute",
    holder_entered_name: "Bola Okeke",
    certificate_reference_last4: "7712",
    award_label: "Certificate in Retail Practice",
    program_label: null,
    private_evidence_reference: null,
    purpose: "Check a work application record",
    outcome_status: "under_review",
    response_type: "unable_to_verify",
    review: {
      review_id: "ivrev_two",
      reason_code: "more_evidence_available",
      private_note: null,
      requested_at: "2026-12-02T10:00:00Z",
    },
    original_response: {
      response_type: "unable_to_verify",
      safe_reason_code: null,
      private_note: null,
      responded_at: "2026-12-01T10:00:00Z",
    },
  },
];

function json(body, status = 200) {
  return { status, contentType: "application/json", body: JSON.stringify(body) };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function installApiMocks(page, initialReviews) {
  let availableReviews = [...initialReviews];
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/^\/api/, "");

    if (path === "/auth/me") {
      return route.fulfill(json({
        id: 1,
        user_id: 1,
        display_name: "Platform Reviewer",
        gmfn_id: "GMFN-U-ADMIN001",
        role: "admin",
        is_admin: true,
      }));
    }

    if (path === "/clans/me") {
      return route.fulfill(json({ items: [] }));
    }

    if (route.request().method() === "GET" && path === "/institution-verifications/reviews") {
      return route.fulfill(json({ items: availableReviews, count: availableReviews.length }));
    }

    const resolveMatch = path.match(/^\/institution-verifications\/([^/]+)\/review$/);
    if (route.request().method() === "POST" && resolveMatch) {
      const requestId = decodeURIComponent(resolveMatch[1]);
      const body = JSON.parse(route.request().postData() || "{}");
      recordedResolutions.push({ requestId, body });
      const request = availableReviews.find((item) => item.request_id === requestId);
      availableReviews = availableReviews.filter((item) => item.request_id !== requestId);
      return route.fulfill(json({
        request: {
          ...request,
          status: "responded",
          outcome_status: body.resolution_type,
        },
      }));
    }

    if (url.pathname.startsWith("/api/")) {
      return route.fulfill(json({ items: [], results: [], status: "ok" }));
    }

    return route.continue();
  });
}

async function createPhonePage(browser, initialReviews, token) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
  });
  await installApiMocks(page, initialReviews);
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
    const routeUrl = `http://127.0.0.1:${port}/app/command-center/institution-verification-reviews`;

    browser = await chromium.launch({ headless: true });
    const page = await createPhonePage(browser, reviews, "local-institution-review-token");
    await page.goto(routeUrl, { waitUntil: "networkidle" });

    await page.getByRole("heading", { name: "Certificate review queue", exact: true }).waitFor();
    await page.getByText("Review 1 of 2", { exact: true }).waitFor();
    await page.getByText("Ada Nwosu", { exact: true }).waitFor();
    assert(
      await page.getByText("Bola Okeke", { exact: true }).count() === 0,
      "Only one certificate review should be visible at a time."
    );
    assert(
      await page.locator('input[type="radio"]').count() === 5,
      "The admin review must expose exactly five resolution outcomes."
    );
    const privateContext = page.locator("details").filter({ hasText: "Open private review context" });
    assert(
      !(await privateContext.evaluate((element) => element.open)),
      "Private review context must start collapsed."
    );
    assert(
      await page.getByRole("button", { name: "Choose outcome and add reason", exact: true }).isDisabled(),
      "Review resolution must stay disabled until an outcome and reason are supplied."
    );

    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.getByText("Bola Okeke", { exact: true }).waitFor();
    assert(recordedResolutions.length === 0, "Moving between reviews must not resolve a case.");
    await page.getByRole("button", { name: "Previous", exact: true }).click();
    await page.getByText("Ada Nwosu", { exact: true }).waitFor();
    await page.getByRole("radio", { name: /Confirmed issued/ }).check();
    await page.getByLabel("Resolution reason").fill("institution_rechecked");
    assert(recordedResolutions.length === 0, "Selecting an outcome must not resolve the review.");
    await page.getByRole("button", { name: "Resolve review", exact: true }).click();
    await page.getByText("Bola Okeke", { exact: true }).waitFor();
    assert(
      recordedResolutions.length === 1 &&
        recordedResolutions[0].requestId === "iver_review_one" &&
        recordedResolutions[0].body.action === "resolve" &&
        recordedResolutions[0].body.resolution_type === "confirmed_issued",
      "Only the explicit resolve action may submit the selected outcome."
    );
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
    );
    assert(!hasHorizontalOverflow, "Institution review page overflows horizontally at 390x844.");
    await page.close();

    const emptyPage = await createPhonePage(browser, [], "local-institution-review-empty-token");
    await emptyPage.goto(routeUrl, { waitUntil: "networkidle" });
    await emptyPage.getByText("No certificate reviews are waiting", { exact: true }).waitFor();
    assert(
      await emptyPage.getByRole("button", { name: "Check again", exact: true }).count() === 1,
      "Empty review queue must show one quiet refresh action."
    );
    await emptyPage.close();

    console.log("Institution verification admin review phone smoke passed.");
  } finally {
    await browser?.close();
    await server?.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
