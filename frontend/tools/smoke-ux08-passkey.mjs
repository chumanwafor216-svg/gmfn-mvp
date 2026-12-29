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

const recoveryToken = await page.evaluate(async () => {
  const token = localStorage.getItem("access_token");
  const headers = { Accept: "application/json", Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const setup = await fetch("/api/identity-risk/recovery/setup", {
    method: "POST",
    headers,
    body: JSON.stringify({ questions: [
      { prompt: "Passkey test one", answer: "answer one" },
      { prompt: "Passkey test two", answer: "answer two" },
      { prompt: "Passkey test three", answer: "answer three" },
    ] }),
  });
  if (!setup.ok) throw new Error(`Recovery setup failed: ${await setup.text()}`);
  const verified = await fetch("/api/identity-risk/recovery/verify", {
    method: "POST",
    headers,
    body: JSON.stringify({ answers: ["answer one", "answer two", "answer three"], operation: "passkey_management" }),
  });
  const body = await verified.json();
  if (!verified.ok || !body.passkey_reverification_token) throw new Error(`Fresh recovery verification failed: ${JSON.stringify(body)}`);
  sessionStorage.setItem("gsn.passkey.reverification", body.passkey_reverification_token);
  return body.passkey_reverification_token;
});
if (!recoveryToken) throw new Error("No fresh passkey re-verification token was issued.");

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
const meBody = await meResponse.json();
if (String(meBody?.email || "").toLowerCase() !== "admin@test.com") {
  throw new Error(`Passkey authenticated the wrong account: ${JSON.stringify(meBody)}`);
}
if (!String(meBody?.gmfn_id || "").trim()) {
  throw new Error("Passkey authenticated without the expected GSN identity.");
}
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
  auth_me_identity: { email: meBody.email, gmfn_id: meBody.gmfn_id },
  protected_page: "passed",
  screenshots: ["C:\\tmp\\ux08-passkey-390-enrol.png", "C:\\tmp\\ux08-passkey-390-signin.png"],
}));

await browser.close();
