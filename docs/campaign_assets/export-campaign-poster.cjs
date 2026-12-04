const { chromium } = require("../../frontend/node_modules/playwright");
const { readFileSync } = require("node:fs");
const path = require("node:path");

const campaignId = process.argv[2] || "GSN-SM-20260921-001";
const sourceName = `${campaignId}-community-value-record-poster.svg`;
const outputName = `${campaignId}-community-value-record-poster.png`;
const assetsDir = __dirname;
const sourcePath = path.join(assetsDir, sourceName);
const outputPath = path.join(assetsDir, outputName);
const svg = readFileSync(sourcePath, "utf8");

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      html, body { margin: 0; width: 1080px; height: 1350px; overflow: hidden; background: #061827; }
      svg { display: block; width: 1080px; height: 1350px; }
    </style>
  </head>
  <body>${svg}</body>
</html>`, { waitUntil: "domcontentloaded" });
  const size = await page.locator("svg").evaluate((node) => {
    const box = node.getBoundingClientRect();
    return { width: Math.round(box.width), height: Math.round(box.height) };
  });
  if (size.width !== 1080 || size.height !== 1350) {
    throw new Error(`Unexpected rendered SVG box: ${size.width}x${size.height}`);
  }
  await page.screenshot({ path: outputPath, clip: { x: 0, y: 0, width: 1080, height: 1350 }, animations: "disabled" });
  await browser.close();
  console.log(outputPath);
})().catch(async (error) => {
  console.error(error);
  process.exit(1);
});