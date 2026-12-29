import { chromium } from "playwright";

const baseUrl = process.env.UX08_BASE_URL ?? "http://localhost:5174";
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();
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

await page.goto(`${baseUrl}/login?force=1`, { waitUntil: "domcontentloaded" });
await page.getByLabel("Phone number, email, or GSN ID").fill("admin@test.com");
  await page.getByRole("textbox", { name: "Password" }).fill("pass1234");
await page.getByRole("button", { name: "Sign in to GSN" }).click();
await page.waitForURL(/\/app\//, { timeout: 20_000 });

await page.goto(`${baseUrl}/app/identity`, { waitUntil: "domcontentloaded" });
const passkeyPanel = page.locator('[data-identity-integrity-secondary-section="passkeys"]');
await passkeyPanel.waitFor({ state: "attached", timeout: 60_000 });
const securityDetails = passkeyPanel.locator("xpath=ancestor::details[1]");
if (!(await securityDetails.getAttribute("open"))) {
  await securityDetails.locator("summary").click();
}
await passkeyPanel.waitFor({ state: "visible", timeout: 60_000 });
await passkeyPanel.getByRole("button", { name: "Manage" }).click();
await passkeyPanel.getByRole("button", { name: "Add a passkey" }).click();
await page.getByText("Passkey added.").waitFor({ timeout: 20_000 });
await page.screenshot({ path: "C:\\tmp\\ux08-passkey-390-enrol.png", fullPage: true });

await page.evaluate(() => window.localStorage.clear());
await page.goto(`${baseUrl}/login?force=1`, { waitUntil: "domcontentloaded" });
const meResponsePromise = page.waitForResponse(
  (response) => response.url().includes("/auth/me") && response.status() === 200,
  { timeout: 20_000 }
);
await page.getByRole("button", { name: "Sign in with passkey" }).click();
const meResponse = await meResponsePromise;
await page.waitForURL(/\/app\//, { timeout: 20_000 });
await page.goto(`${baseUrl}/app/identity`, { waitUntil: "domcontentloaded" });
const signedInPasskeyPanel = page.locator('[data-identity-integrity-secondary-section="passkeys"]');
await signedInPasskeyPanel.waitFor({ state: "attached", timeout: 60_000 });
const signedInSecurityDetails = signedInPasskeyPanel.locator("xpath=ancestor::details[1]");
if (!(await signedInSecurityDetails.getAttribute("open"))) {
  await signedInSecurityDetails.locator("summary").click();
}
await page.getByText("Passkeys", { exact: true }).waitFor({ timeout: 20_000 });
await signedInPasskeyPanel.scrollIntoViewIfNeeded();
await page.screenshot({ path: "C:\\tmp\\ux08-passkey-390-signin.png", fullPage: true });

console.log(JSON.stringify({
  viewport: "390x844",
  enrollment: "passed",
  discoverable_sign_in: "passed",
  auth_me_status: meResponse.status(),
  protected_page: "passed",
  screenshots: ["C:\\tmp\\ux08-passkey-390-enrol.png", "C:\\tmp\\ux08-passkey-390-signin.png"],
}));

await browser.close();
