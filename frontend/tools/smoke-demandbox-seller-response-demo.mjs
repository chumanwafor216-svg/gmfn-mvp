/* global console, document, process, URL, window */

import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const demoPath = "/tools/demos/demandbox-seller-response/index.html";
const screenshotRoot = join(frontendRoot, "screenshots", "demandbox-seller-response-demo");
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

async function openPage(browser, baseURL, query = "", viewport = { width: 390, height: 844 }) {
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

function assertNoSideEffects(externalRequests, mutatingRequests, label) {
  assert(externalRequests.length === 0, `${label} attempted external requests: ${externalRequests.join(", ")}`);
  assert(mutatingRequests.length === 0, `${label} attempted mutating requests: ${mutatingRequests.join(", ")}`);
}

async function run() {
  const { server, baseURL } = await startServer();
  if (serveOnly) {
    console.log(`Local seller-response demo: ${baseURL}${demoPath}`);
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
    quickReplies: [],
    ordinaryTextReceived: false,
    ordinaryVoiceReceived: false,
    requesterPermissionPreserved: false,
    unrelatedPrivacyPreserved: false,
    viewports: [],
    externalRequests: 0,
    mutatingRequests: 0,
    productionWrites: 0,
    agreementsCreated: 0,
    tradeRecordsCreated: 0,
  };

  try {
    for (const reply of ["I can help.", "Unavailable.", "I need more details."]) {
      const scenario = await openPage(browser, baseURL);
      const button = scenario.page.locator(`[data-quick-reply="${reply}"]`);
      await button.click();
      assert((await scenario.page.locator('[data-reply-draft="true"]').inputValue()) === reply, `${reply} did not populate the editable reply.`);
      assert((await scenario.page.locator('[data-sent-text="true"]').count()) === 0, `${reply} sent automatically.`);
      assert((await button.getAttribute("aria-pressed")) === "true", `${reply} is not visibly selected.`);
      results.quickReplies.push(reply);
      assertNoSideEffects(scenario.externalRequests, scenario.mutatingRequests, reply);
      await scenario.page.close();
    }

    const text = await openPage(browser, baseURL);
    await text.page.locator('[data-quick-reply="I can help."]').click();
    await text.page.locator('[data-reply-draft="true"]').fill("I can help. The leaves are available this afternoon.");
    await text.page.locator('[data-demo-action="send-reply"]').click();
    assert(await text.page.locator('[data-customer-received="true"]').isVisible(), "Customer did not receive the ordinary text reply.");
    assert(await text.page.getByText("I can help. The leaves are available this afternoon.", { exact: true }).last().isVisible(), "Edited quick reply was not preserved.");
    const textState = await text.page.evaluate(() => window.__GSN_SELLER_RESPONSE_DEMO__);
    assert(textState?.agreementsCreated === 0, "Text reply created an agreement.");
    assert(textState?.tradeRecordsCreated === 0, "Text reply created a trade record.");
    results.ordinaryTextReceived = true;
    await assertNoSideEffects(text.externalRequests, text.mutatingRequests, "Ordinary text reply");
    await text.page.screenshot({ path: join(screenshotRoot, "quick-reply-edited-390x844.png"), fullPage: true });
    await text.page.close();

    const voice = await openPage(browser, baseURL);
    await voice.page.locator('[data-demo-action="record-voice"]').click();
    assert((await voice.page.locator('[data-voice-state="recording"]').count()) === 1, "Voice recording state did not start.");
    await voice.page.locator('[data-demo-action="stop-voice"]').click();
    assert(await voice.page.locator('[data-voice-ready="true"]').isVisible(), "Voice reply was not prepared.");
    await voice.page.locator('[data-demo-action="send-reply"]').click();
    assert(await voice.page.locator('[data-sent-voice="true"]').isVisible(), "Seller thread did not retain the voice reply.");
    assert(await voice.page.locator('[data-customer-received="true"]').isVisible(), "Customer did not receive the voice reply.");
    const voiceState = await voice.page.evaluate(() => window.__GSN_SELLER_RESPONSE_DEMO__);
    assert(voiceState?.agreementsCreated === 0, "Voice reply created an agreement.");
    assert(voiceState?.tradeRecordsCreated === 0, "Voice reply created a trade record.");
    results.ordinaryVoiceReceived = true;
    await assertNoSideEffects(voice.externalRequests, voice.mutatingRequests, "Ordinary voice reply");
    await voice.page.screenshot({ path: join(screenshotRoot, "voice-received-390x844.png"), fullPage: true });
    await voice.page.close();

    const requester = await openPage(browser, baseURL, "?role=requester-no-reply");
    assert((await requester.page.locator('[data-private-composer="enabled"]').count()) === 0, "Requester could initiate before a responder replied.");
    assert(await requester.page.locator('[data-permission-state="requester-waits"]').isVisible(), "Requester waiting boundary is missing.");
    results.requesterPermissionPreserved = true;
    await assertNoSideEffects(requester.externalRequests, requester.mutatingRequests, "Requester permission");
    await requester.page.close();

    const unrelated = await openPage(browser, baseURL, "?role=unrelated");
    assert((await unrelated.page.locator('[data-original-request="visible"]').count()) === 0, "Unrelated viewer saw the original request.");
    assert((await unrelated.page.locator('[data-private-composer="enabled"]').count()) === 0, "Unrelated viewer saw the private composer.");
    assert(await unrelated.page.locator('[data-permission-state="denied"]').isVisible(), "Unrelated viewer did not receive the safe denied state.");
    results.unrelatedPrivacyPreserved = true;
    await assertNoSideEffects(unrelated.externalRequests, unrelated.mutatingRequests, "Unrelated privacy");
    await unrelated.page.close();

    for (const width of [360, 390, 430]) {
      const geometry = await openPage(browser, baseURL, "", { width, height: 844 });
      const dimensions = await geometry.page.evaluate(() => ({
        bodyWidth: document.body.scrollWidth,
        viewportWidth: window.innerWidth,
        quickReplies: document.querySelectorAll("[data-quick-reply]").length,
        sendActions: document.querySelectorAll('[data-demo-action="send-reply"]').length,
      }));
      assert(dimensions.bodyWidth <= dimensions.viewportWidth, `${width}px demo has horizontal overflow.`);
      assert(dimensions.quickReplies === 3, `${width}px demo lost a quick reply.`);
      assert(dimensions.sendActions === 1, `${width}px demo exposes more than one send action.`);
      results.viewports.push(width);
      await assertNoSideEffects(geometry.externalRequests, geometry.mutatingRequests, `${width}px geometry`);
      await geometry.page.close();
    }

    await writeFile(join(screenshotRoot, "automated-results.json"), `${JSON.stringify(results, null, 2)}\n`, "utf8");
    console.log("DemandBox seller-response local demo passed.");
    console.log("Three quick replies populate editable ordinary text without sending.");
    console.log("Ordinary text and simulated voice replies reach the local customer preview.");
    console.log("Requester and unrelated-user permission boundaries remain represented.");
    console.log("No external requests, production writes, agreements, or trade records were created.");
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
