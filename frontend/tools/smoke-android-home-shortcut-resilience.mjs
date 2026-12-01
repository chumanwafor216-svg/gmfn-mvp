/* global console */

import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { preview } from "vite";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
if (!existsSync(join(frontendRoot, "dist", "index.html"))) {
  throw new Error("Build frontend/dist before running the Android shortcut smoke test.");
}

const server = await preview({
  root: frontendRoot,
  preview: { host: "127.0.0.1", port: 0, strictPort: false },
});
const address = server.httpServer.address();
const port = typeof address === "object" && address ? address.port : 4173;
const baseUrl = `http://127.0.0.1:${port}`;
const browser = await chromium.launch({ headless: true });

try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    userAgent:
      "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36",
  });
  const page = await context.newPage();

  await page.goto(`${baseUrl}/login`, { waitUntil: "networkidle" });
  const setupButton = page.getByRole("button", { name: "Open phone shortcut setup" });
  await setupButton.waitFor();
  await setupButton.click();

  await page.waitForURL(`${baseUrl}/cover?source=pwa`);
  const handoff = page.locator('[data-gsn-shortcut-home-screen-handoff="true"]');
  await handoff.waitFor();

  const text = await handoff.innerText();
  for (const required of [
    "does not appear in All Apps",
    "Already have two GSN icons",
    "Removing a shortcut does not remove your GSN account",
  ]) {
    if (!text.includes(required)) {
      throw new Error(`Canonical shortcut handoff is missing: ${required}`);
    }
  }

  const setupFlag = await page.evaluate(() =>
    window.sessionStorage.getItem("gsn.shortcut.setup.requested"),
  );
  if (setupFlag !== null) {
    throw new Error("Canonical Cover did not consume the temporary shortcut setup flag.");
  }

  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.getByText("Shortcut added? Press Home now.", { exact: true }).waitFor();

  console.log("Android home-shortcut resilience smoke test passed.");
  await context.close();
} finally {
  await browser.close();
  await server.close();
}