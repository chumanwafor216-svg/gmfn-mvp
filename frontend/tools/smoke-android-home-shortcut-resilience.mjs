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
  const lightweight = page.locator('[data-gsn-lightweight-shortcut-setup="true"]');
  await lightweight.waitFor();
  const handoff = lightweight.locator('[data-gsn-shortcut-home-screen-handoff="true"]');
  await handoff.waitFor();

  const text = await lightweight.innerText();
  for (const required of [
    "This light page helps slower phones",
    "Chrome slow or not responding?",
    "does not appear in All Apps",
    "Already have two GSN icons",
    "Removing a shortcut does not remove your GSN account",
  ]) {
    if (!text.includes(required)) {
      throw new Error(`Canonical shortcut handoff is missing: ${required}`);
    }
  }

  const returnPath = await page.evaluate(() =>
    window.sessionStorage.getItem("gsn.shortcut.returnTo"),
  );
  if (returnPath !== null) {
    throw new Error("The lightweight helper did not consume its temporary return path.");
  }

  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.getByText("Shortcut added? Press Home now.", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Continue to GSN" }).click();
  await page.waitForURL(`${baseUrl}/login`);
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "deviceMemory", {
      configurable: true,
      get: () => 2,
    });
    Object.defineProperty(Navigator.prototype, "hardwareConcurrency", {
      configurable: true,
      get: () => 4,
    });
  });
  await page.goto(`${baseUrl}/cover?entry=general`, { waitUntil: "networkidle" });
  await page.locator('[data-gsn-cover-effects="reduced"]').waitFor();


  console.log("Android home-shortcut resilience smoke test passed.");
  await context.close();
} finally {
  await browser.close();
  await server.close();
}