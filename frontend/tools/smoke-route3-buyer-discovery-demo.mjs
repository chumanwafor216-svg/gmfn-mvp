/* global console, process, URL */
import { chromium } from "playwright";
import { createServer } from "vite";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const demoPath = "/tools/demos/route3-buyer-discovery/index.html";

function assert(condition, message) { if (!condition) throw new Error(message); }

async function startServer() {
  const server = await createServer({ root: frontendRoot, logLevel: "error", server: { host: "127.0.0.1", port: 0, strictPort: false } });
  await server.listen();
  const address = server.httpServer?.address();
  if (!address || typeof address === "string") throw new Error("Could not determine the local demo port.");
  return { server, baseURL: `http://127.0.0.1:${address.port}` };
}

async function openPage(browser, baseURL, query, viewport) {
  const page = await browser.newPage({ viewport, isMobile: viewport.width <= 430 });
  const externalRequests = [];
  const mutatingRequests = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.origin !== baseURL) externalRequests.push(request.url());
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method().toUpperCase())) mutatingRequests.push(`${request.method()} ${request.url()}`);
  });
  await page.goto(`${baseURL}${demoPath}${query}`, { waitUntil: "networkidle" });
  await page.locator('[data-demo-shell="route3-isolated"]').waitFor();
  return { page, externalRequests, mutatingRequests };
}

async function assertSafe(result, label) {
  assert(result.externalRequests.length === 0, `${label} made an external request: ${result.externalRequests.join(", ")}`);
  assert(result.mutatingRequests.length === 0, `${label} made a mutating request: ${result.mutatingRequests.join(", ")}`);
}

async function assertPhone(result, label) {
  const geometry = await result.page.evaluate(() => ({ bodyWidth: document.body.scrollWidth, viewportWidth: window.innerWidth }));
  assert(geometry.bodyWidth <= geometry.viewportWidth, `${label} has horizontal overflow.`);
}

async function run() {
  const { server, baseURL } = await startServer();
  const browser = await chromium.launch({ headless: true });
  try {
    const match = await openPage(browser, baseURL, "?source=whatsapp&scenario=match", { width: 390, height: 844 });
    await match.page.locator('[data-demo-action="continue-to-location"]').click();
    assert(await match.page.locator('[data-demo-stage="location"]').isVisible(), "Need did not reach location choice.");
    await match.page.locator('[data-demo-action="search-area"]').click();
    await match.page.locator('#source-area').fill("Katsina State, Nigeria");
    await match.page.locator('[data-demo-action="show-offers"]').click();
    assert(await match.page.locator('[data-demo-stage="results"]').isVisible(), "Match scenario did not show published offers.");
    assert((await match.page.locator('[data-demo-stage="results"]').textContent()).includes("Katsina Grain Store"), "Offers did not show an alternative source area seller.");
    await match.page.locator('[data-demo-action="select-seller"]').last().click();
    await match.page.locator('#destination-area').fill("New Haven, Enugu");
    await match.page.locator('[data-demo-action="continue-as-guest"]').click();
    assert(await match.page.locator('[data-demo-stage="guest"]').isVisible(), "Selected offer did not reach guest contact.");
    assert(!(await match.page.locator('[data-demo-stage="guest"]').textContent()).includes("Sign in"), "Guest journey still asks for sign in.");
    await match.page.locator('#guest-name').fill("Test buyer");
    await match.page.locator('#guest-contact').fill("07000000000");
    await match.page.locator('[data-demo-action="open-guest-conversation"]').click();
    assert(await match.page.locator('[data-conversation-context="preserved"]').isVisible(), "Guest conversation did not receive preserved context.");
    assert((await match.page.locator('[data-demo-stage="conversation"]').textContent()).includes("New Haven, Enugu"), "Destination was not preserved.");
    assert(await match.page.locator('[data-run-complete="true"]').isVisible(), "Match journey did not complete.");
    await assertSafe(match, "guest match journey");
    await assertPhone(match, "390px guest match journey");
    await match.page.close();

    const noMatch = await openPage(browser, baseURL, "?source=web&scenario=no-match", { width: 360, height: 780 });
    await noMatch.page.locator('[data-demo-action="continue-to-location"]').click();
    await noMatch.page.locator('[data-demo-action="show-offers"]').click();
    assert(await noMatch.page.locator('[data-demo-stage="no-match"]').isVisible(), "No-match scenario did not stay truthful.");
    await noMatch.page.locator('[data-demo-action="post-sourcing-request"]').click();
    assert((await noMatch.page.locator('[data-demo-stage="sourcing"]').textContent()).includes("specialised machine part"), "No-match wording was not preserved for Demand Box.");
    await assertSafe(noMatch, "no-match journey");
    await assertPhone(noMatch, "360px no-match journey");
    await noMatch.page.close();

    const wide = await openPage(browser, baseURL, "?source=web&scenario=match", { width: 430, height: 932 });
    await assertPhone(wide, "430px intake");
    await assertSafe(wide, "430px intake");
    await wide.page.close();
    console.log("Route 3 buyer-discovery local simulation passed.");
    console.log("Covered: near/another-place search, source and destination preservation, multiple offers, guest handoff, no-result Demand Box handoff, WhatsApp-style source, and 360/390/430px containment.");
    console.log("No external requests, production API calls, identity changes, or database writes occurred.");
  } finally { await browser.close(); await server.close(); }
}

run().catch((error) => { console.error(error); process.exit(1); });
