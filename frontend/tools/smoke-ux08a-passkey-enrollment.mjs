import { chromium } from "playwright";

const baseUrl = process.env.UX08A_BASE_URL ?? "http://localhost:5173";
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

const companion = page.locator('[data-gsn-passkey-enrollment-companion]');
try {
  await companion.waitFor({ state: "visible", timeout: 20_000 });
} catch (error) {
  await page.screenshot({ path: "C:\\tmp\\ux08a-passkey-companion-failure-390.png", fullPage: true });
  const grant = await page.evaluate(async () => {
    const token = localStorage.getItem("access_token");
    const response = await fetch("/api/auth/passkeys/enrollment/grant", {
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
    });
    return { status: response.status, bodyLength: (await response.text()).length };
  });
  throw new Error(`Companion not visible at ${page.url()}; grant=${JSON.stringify(grant)}; screenshot=C:\\tmp\\ux08a-passkey-companion-failure-390.png; ${error.message}`);
}
await page.screenshot({ path: "C:\\tmp\\ux08a-passkey-companion-390.png", fullPage: true });

if (!(await companion.getByRole("button", { name: "Enable passkey" }).isVisible())) {
  throw new Error("The enrollment companion did not expose its primary action.");
}
if (!(await companion.getByRole("button", { name: "Not now" }).isVisible())) {
  throw new Error("The enrollment companion did not expose dismissal.");
}

await companion.getByRole("button", { name: "Not now" }).click();
await page.waitForURL(/\/app\//, { timeout: 20_000 });

console.log(JSON.stringify({
  viewport: "390x844",
  companion: "visible_after_password_sign_in",
  dismissal: "navigated_to_existing_destination",
  screenshot: "C:\\tmp\\ux08a-passkey-companion-390.png",
}));

await browser.close();
