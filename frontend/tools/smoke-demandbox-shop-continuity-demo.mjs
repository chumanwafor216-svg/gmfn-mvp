/* global console, document, process, URL, window */

import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const demoPath = "/tools/demos/demandbox-shop-continuity/index.html";
const screenshotRoot = join(frontendRoot, "screenshots", "demandbox-shop-continuity-validation");
const serveOnly = process.argv.includes("--serve");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function startServer() {
  const server = await createServer({
    root: frontendRoot,
    logLevel: "error",
    server: { host: "127.0.0.1", port: 0, strictPort: false },
  });
  await server.listen();
  const address = server.httpServer?.address();
  if (!address || typeof address === "string") throw new Error("Could not determine the local demo port.");
  return { server, baseURL: `http://127.0.0.1:${address.port}` };
}

async function openPage(browser, baseURL, query, viewport = { width: 390, height: 844 }) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1, isMobile: viewport.width <= 430 });
  const externalRequests = [];
  const mutatingRequests = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.origin !== baseURL) externalRequests.push(request.url());
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method().toUpperCase())) {
      mutatingRequests.push(`${request.method()} ${request.url()}`);
    }
  });
  await page.goto(`${baseURL}${demoPath}${query}`, { waitUntil: "networkidle" });
  await page.locator('[data-demo-shell="isolated"]').waitFor();
  return { page, externalRequests, mutatingRequests };
}

async function clickAction(page, action) {
  await page.locator(`[data-demo-action="${action}"]`).click();
}

async function completeDemandJourney(page, variant) {
  if (variant === "proposed") {
    await clickAction(page, "ask-seller");
  } else {
    await clickAction(page, "open-supply");
    await clickAction(page, "whatsapp");
    await clickAction(page, "chat");
  }
  await clickAction(page, "simulated-send");
  await clickAction(page, "return-to-request");
  await page.locator('[data-run-complete="true"]').waitFor();
}

async function completeGenericJourney(page) {
  await clickAction(page, "whatsapp");
  await clickAction(page, "chat");
  await clickAction(page, "simulated-send");
  await page.locator('[data-run-complete="true"]').waitFor();
}

async function assertNoSideEffects(externalRequests, mutatingRequests, label) {
  assert(externalRequests.length === 0, `${label} attempted external requests: ${externalRequests.join(", ")}`);
  assert(mutatingRequests.length === 0, `${label} attempted mutating requests: ${mutatingRequests.join(", ")}`);
}

async function assertPhoneGeometry(page, width) {
  const geometry = await page.evaluate(() => ({
    bodyWidth: document.body.scrollWidth,
    viewportWidth: window.innerWidth,
    primaryActions: document.querySelectorAll('[data-demo-primary="true"]').length,
  }));
  assert(geometry.bodyWidth <= geometry.viewportWidth, `${width}px demo has horizontal overflow.`);
  assert(geometry.primaryActions === 1, `${width}px active stage exposes ${geometry.primaryActions} task actions instead of one.`);
}

async function run() {
  const { server, baseURL } = await startServer();
  if (serveOnly) {
    console.log(`Local continuity demo: ${baseURL}${demoPath}`);
    console.log("Press Ctrl+C to stop. No production service or data is used.");
    const close = async () => {
      await server.close();
      process.exit(0);
    };
    process.once("SIGINT", close);
    process.once("SIGTERM", close);
    await new Promise(() => {});
    return;
  }

  await mkdir(screenshotRoot, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const results = {
    current: { actions: 0, contactActions: 0, elapsedMs: 0 },
    proposed: { actions: 0, contactActions: 0, elapsedMs: 0 },
    safetyScenarios: [],
    viewports: [],
    externalRequests: 0,
    mutatingRequests: 0,
    humanNoviceSessions: 0,
  };

  try {
    const current = await openPage(browser, baseURL, "?view=single&variant=current&identity=owner&source=demand&study=0");
    assert((await current.page.locator("[data-request-context]").count()) === 0, "Current journey unexpectedly gained request context before contact.");
    await completeDemandJourney(current.page, "current");
    results.current.actions = Number(await current.page.locator("[data-result-actions]").textContent());
    results.current.contactActions = Number(await current.page.locator("[data-result-contact-actions]").textContent());
    results.current.elapsedMs = Number((await current.page.locator("[data-result-time]").textContent())?.replace("ms", ""));
    assert(results.current.actions === 5, `Current full task recorded ${results.current.actions} actions instead of five.`);
    assert(results.current.contactActions === 4, `Current contact journey recorded ${results.current.contactActions} actions instead of four.`);
    assert(await current.page.locator('[data-returned-request="true"]').isVisible(), "Current journey did not return to the request.");
    await assertNoSideEffects(current.externalRequests, current.mutatingRequests, "Current journey");
    await current.page.screenshot({ path: join(screenshotRoot, "current-390x844.png"), fullPage: true });
    await current.page.close();

    const proposed = await openPage(browser, baseURL, "?view=single&variant=proposed&identity=owner&source=demand&study=0");
    assert(await proposed.page.locator('[data-request-context="validated"]').isVisible(), "Validated request context is missing.");
    assert((await proposed.page.locator('[data-authority-state="validated"]').textContent())?.includes("validated"), "Authority validation is not explained.");
    assert(await proposed.page.getByText("Need school transport", { exact: true }).isVisible(), "Demand title is missing from context.");
    assert(await proposed.page.getByText("Weekday school driver", { exact: true }).isVisible(), "Product title is missing from the Shop handoff.");
    assert(await proposed.page.getByText("Awka Family Transport", { exact: false }).isVisible(), "Shop name is missing from the handoff.");
    assert(await proposed.page.locator('[data-demo-action="ask-seller"]').isVisible(), "Ask seller is missing.");
    assert(await proposed.page.locator('[data-demo-action="view-shop"]').isVisible(), "Optional Shop browsing is missing.");
    assert(await proposed.page.locator('[data-demo-action="back-to-request"]').isVisible(), "Back to request is missing.");
    await clickAction(proposed.page, "ask-seller");
    const message = await proposed.page.locator('[data-external-contact="intercepted"] span').textContent();
    assert(message?.includes("Weekday school driver"), "Contextual message lost the product.");
    assert(message?.includes("Need school transport"), "Contextual message lost the demand.");
    await clickAction(proposed.page, "simulated-send");
    assert(await proposed.page.locator('[data-demo-stage="return"]').isVisible(), "Proposed journey did not offer return to the request.");
    assert(await proposed.page.getByText("Contacting the seller does not mean an agreement has been reached.", { exact: true }).isVisible().catch(() => false) === false, "Agreement boundary should be replaced by the return step after send.");
    await clickAction(proposed.page, "return-to-request");
    results.proposed.actions = Number(await proposed.page.locator("[data-result-actions]").textContent());
    results.proposed.contactActions = Number(await proposed.page.locator("[data-result-contact-actions]").textContent());
    results.proposed.elapsedMs = Number((await proposed.page.locator("[data-result-time]").textContent())?.replace("ms", ""));
    assert(results.proposed.actions === 3, `Proposed full task recorded ${results.proposed.actions} actions instead of three.`);
    assert(results.proposed.contactActions === 2, `Proposed contact journey recorded ${results.proposed.contactActions} actions instead of two.`);
    assert(await proposed.page.locator('[data-returned-request="true"]').isVisible(), "Proposed journey did not return to the request.");
    assert((await proposed.page.locator('[data-run-complete="true"]').textContent())?.toLowerCase().includes("no message"), "Completion does not preserve the no-message boundary.");
    await assertNoSideEffects(proposed.externalRequests, proposed.mutatingRequests, "Proposed journey");
    await proposed.page.screenshot({ path: join(screenshotRoot, "proposed-390x844.png"), fullPage: true });
    await proposed.page.close();

    const back = await openPage(browser, baseURL, "?view=single&variant=proposed&identity=owner&source=demand&study=0");
    await clickAction(back.page, "back-to-request");
    assert(await back.page.locator('[data-demo-stage="request"]').isVisible(), "Back to request did not restore the request.");
    assert(Number(await back.page.locator("[data-action-count]").getAttribute("data-action-count")) === 1, "Back to request was not measured as an intentional action.");
    await assertNoSideEffects(back.externalRequests, back.mutatingRequests, "Back to request");
    await back.page.close();

    for (const identity of ["anonymous", "non-owner", "invalid"]) {
      const safety = await openPage(browser, baseURL, `?view=single&variant=proposed&identity=${identity}&source=demand&study=0`);
      await clickAction(safety.page, "open-supply");
      assert((await safety.page.locator('[data-request-context="validated"]').count()) === 0, `${identity} handoff exposed request context.`);
      assert(await safety.page.locator('[data-demo-action="whatsapp"]').isVisible(), `${identity} handoff did not fall back to generic Shop contact.`);
      assert((await safety.page.locator(`[data-authority-state="${identity === "non-owner" ? "forbidden" : identity === "invalid" ? "mismatch" : "anonymous"}"]`).count()) === 1, `${identity} handoff did not expose its safe fallback state.`);
      await assertNoSideEffects(safety.externalRequests, safety.mutatingRequests, `${identity} safety path`);
      results.safetyScenarios.push(identity);
      await safety.page.close();
    }

    const unavailable = await openPage(browser, baseURL, "?view=single&variant=proposed&identity=owner&source=demand&contact=unavailable&study=0");
    assert((await unavailable.page.locator('[data-demo-action="ask-seller"]').count()) === 0, "Unavailable contact still exposed Ask seller.");
    assert((await unavailable.page.locator('[data-authority-state="contact-unavailable"]').count()) === 1, "Unavailable contact fallback is missing.");
    assert(await unavailable.page.locator('[data-demo-action="view-shop"]').isVisible(), "Unavailable contact removed safe Shop browsing.");
    await assertNoSideEffects(unavailable.externalRequests, unavailable.mutatingRequests, "Unavailable contact");
    results.safetyScenarios.push("contact-unavailable");
    await unavailable.page.close();

    for (const source of ["generic", "spotlight"]) {
      const ordinary = await openPage(browser, baseURL, `?view=single&variant=proposed&identity=owner&source=${source}&study=0`);
      assert((await ordinary.page.locator('[data-demo-action="ask-seller"]').count()) === 0, `${source} contact was incorrectly replaced.`);
      assert((await ordinary.page.locator('[data-request-context]').count()) === 0, `${source} visit gained DemandBox context.`);
      await completeGenericJourney(ordinary.page);
      assert(Number(await ordinary.page.locator("[data-result-actions]").textContent()) === 3, `${source} generic contact sequence changed.`);
      await assertNoSideEffects(ordinary.externalRequests, ordinary.mutatingRequests, `${source} contact`);
      results.safetyScenarios.push(source);
      await ordinary.page.close();
    }

    for (const width of [360, 390, 430]) {
      const geometry = await openPage(browser, baseURL, "?view=single&variant=proposed&identity=owner&source=demand&study=0", { width, height: 844 });
      await assertPhoneGeometry(geometry.page, width);
      await assertNoSideEffects(geometry.externalRequests, geometry.mutatingRequests, `${width}px geometry`);
      results.viewports.push(width);
      await geometry.page.close();
    }

    const compare = await openPage(browser, baseURL, "?view=compare&study=0", { width: 1180, height: 900 });
    await compare.page.screenshot({ path: join(screenshotRoot, "side-by-side.png"), fullPage: true });
    await assertNoSideEffects(compare.externalRequests, compare.mutatingRequests, "Side-by-side comparison");
    await compare.page.close();

    await writeFile(join(screenshotRoot, "automated-results.json"), `${JSON.stringify(results, null, 2)}\n`, "utf8");
    console.log("DemandBox-to-Shop local continuity demo passed.");
    console.log(`Current journey: ${results.current.contactActions} contact actions, ${results.current.actions} full-task actions.`);
    console.log(`Proposed journey: ${results.proposed.contactActions} contact actions, ${results.proposed.actions} full-task actions.`);
    console.log("Safety: anonymous, non-owner, invalid, unavailable contact, generic Shop and Spotlight scenarios passed.");
    console.log("Human novice sessions: 0. Automated timing is not human usability evidence.");
    console.log(`Evidence: ${screenshotRoot}`);
  } finally {
    await browser.close();
    await server.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});


