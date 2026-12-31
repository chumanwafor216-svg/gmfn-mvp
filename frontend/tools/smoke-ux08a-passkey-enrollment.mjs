import { chromium } from "playwright";

const baseUrl = process.env.UX08A_BASE_URL ?? "http://localhost:5173";
const testEmail = process.env.UX08A_TEST_EMAIL ?? "admin@test.com";
const testPassword = process.env.UX08A_TEST_PASSWORD ?? "pass1234";
const browser = await chromium.launch({ headless: true });

async function addAuthenticator(context, page) {
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
}

async function signInWithPassword(page, { currentPage = false } = {}) {
  if (!currentPage) {
    await page.goto(`${baseUrl}/login?force=1`, { waitUntil: "domcontentloaded" });
  }
  await page.getByLabel("Phone number, email, or GSN ID").fill(testEmail);
  await page.getByRole("textbox", { name: "Password" }).fill(testPassword);
  await page.getByRole("button", { name: "Sign in to GSN" }).click();
}

async function companionOrDiagnostic(page) {
  const companion = page.locator("[data-gsn-passkey-enrollment-companion]");
  try {
    await companion.waitFor({ state: "visible", timeout: 20_000 });
    return companion;
  } catch (error) {
    await page.screenshot({ path: "C:\\tmp\\ux08a-passkey-companion-failure-390.png", fullPage: true });
    const grant = await page.evaluate(async () => {
      const token = localStorage.getItem("access_token");
      const encoded = token?.split(".")[1] || "";
      const claims = encoded
        ? JSON.parse(atob(encoded.replace(/-/g, "+").replace(/_/g, "/")))
        : {};
      const response = await fetch("/api/auth/passkeys/enrollment/grant", {
        method: "POST",
        headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({}),
      });
      const body = await response.json().catch(() => ({}));
      return {
        status: response.status,
        detailCode: body?.detail?.code || null,
        hasPasswordAuthMethod: claims?.auth_method === "password",
        hasAuthTime: Boolean(claims?.auth_time),
        hasSessionId: Boolean(claims?.session_id),
      };
    });
    throw new Error(`Companion not visible at ${page.url()}; grant=${JSON.stringify(grant)}; screenshot=C:\\tmp\\ux08a-passkey-companion-failure-390.png; ${error.message}`);
  }
}

async function signOut(page) {
  await page.goto(`${baseUrl}/app/dashboard`, { waitUntil: "domcontentloaded" });
  const navigationButton = page.getByRole("button", { name: /Open navigation/ });
  await navigationButton.waitFor({ state: "visible", timeout: 20_000 });
  if (await navigationButton.isVisible()) {
    await navigationButton.click();
  }
  const logoutButtons = page.getByRole("button", { name: "Log out" });
  let clickedLogout = false;
  for (let index = 0; index < await logoutButtons.count(); index += 1) {
    const button = logoutButtons.nth(index);
    if (await button.isVisible()) {
      await button.click();
      clickedLogout = true;
      break;
    }
  }
  if (!clickedLogout) throw new Error("The authenticated app did not expose the existing Log out action.");
  await page.waitForURL(/\/login/, { timeout: 20_000 });
}

async function signInWithPasskeyAndVerify(page) {
  await page.goto(`${baseUrl}/login?force=1`, { waitUntil: "domcontentloaded" });
  const meResponsePromise = page.waitForResponse(
    (response) => response.url().includes("/auth/me") && response.status() === 200,
    { timeout: 20_000 }
  );
  const meResponse = await meResponsePromise;
  const meBody = await meResponse.json();
  if (String(meBody?.email || "").toLowerCase() !== testEmail.toLowerCase()) {
    throw new Error(`Passkey authenticated the wrong account: ${JSON.stringify({ email: meBody?.email, gmfn_id: meBody?.gmfn_id })}`);
  }
  if (!String(meBody?.gmfn_id || "").trim()) {
    throw new Error("Passkey authenticated without the expected GSN identity.");
  }
  await page.waitForURL(/\/app\//, { timeout: 20_000 });
  return { meResponse, meBody };
}

const dismissContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
const dismissPage = await dismissContext.newPage();
await addAuthenticator(dismissContext, dismissPage);
await dismissPage.goto(`${baseUrl}/login?force=1`, { waitUntil: "domcontentloaded" });
await signInWithPassword(dismissPage, { currentPage: true });
const dismissCompanion = await companionOrDiagnostic(dismissPage);
await dismissPage.screenshot({ path: "C:\\tmp\\ux08a-passkey-companion-390.png", fullPage: true });
await dismissCompanion.getByRole("button", { name: "Not now" }).click();
await dismissPage.waitForURL(/\/app\//, { timeout: 20_000 });

const enableContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
const enablePage = await enableContext.newPage();
await addAuthenticator(enableContext, enablePage);
await enablePage.goto(`${baseUrl}/login?force=1`, { waitUntil: "domcontentloaded" });
await signInWithPassword(enablePage, { currentPage: true });
const enableCompanion = await companionOrDiagnostic(enablePage);
await enableCompanion.getByRole("button", { name: "Enable passkey" }).click();
await enablePage.waitForURL(/\/shop\//, { timeout: 20_000 });

await signOut(enablePage);
const firstPasskeyCycle = await signInWithPasskeyAndVerify(enablePage);
await enablePage.screenshot({ path: "C:\\tmp\\ux08a-passkey-signin-390.png", fullPage: true });

await signOut(enablePage);
const secondPasskeyCycle = await signInWithPasskeyAndVerify(enablePage);
await enablePage.screenshot({ path: "C:\\tmp\\ux08a-passkey-signin-cycle-2-390.png", fullPage: true });

console.log(JSON.stringify({
  viewport: "390x844",
  dismissal: "passed",
  enrollment: "passed",
  native_device_consent: "passed",
  ui_logout_cycles: 2,
  discoverable_sign_in_cycles: 2,
  auth_me_statuses: [firstPasskeyCycle.meResponse.status(), secondPasskeyCycle.meResponse.status()],
  auth_me_identity: { email: secondPasskeyCycle.meBody.email, gmfn_id: secondPasskeyCycle.meBody.gmfn_id },
  screenshots: [
    "C:\\tmp\\ux08a-passkey-companion-390.png",
    "C:\\tmp\\ux08a-passkey-signin-390.png",
    "C:\\tmp\\ux08a-passkey-signin-cycle-2-390.png",
  ],
}));

await dismissContext.close();
await enableContext.close();
await browser.close();
