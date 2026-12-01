import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const root = process.cwd();

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), "utf8");
}

function assertContains(source, value, message) {
  if (!source.includes(value)) {
    throw new Error(message);
  }
}

const watermark = read("src/components/GsnFaintWatermarkField.tsx");
const composer = read("src/components/UnifiedVoiceTextComposer.tsx");
const notice = read("src/components/CommunityNoticeModal.tsx");
const demand = read("src/pages/DemandBoxPage.tsx");
const tools = read("src/components/dashboard/DashboardToolsSection.tsx");

assertContains(watermark, 'shapeRendering: "geometricPrecision"', "Watermarks must use crisp vector rendering.");
if (/blur|filter:/i.test(watermark)) {
  throw new Error("Watermarks must not use blur or visual filters.");
}

const opacityValues = [...watermark.matchAll(/opacity:\s*(0\.\d+)/g)].map((match) => Number(match[1]));
if (opacityValues.length < 3 || opacityValues.some((value) => value < 0.045 || value > 0.07)) {
  throw new Error("Watermark opacity must remain faint and bounded between 4.5% and 7%.");
}

assertContains(composer, '<GsnFaintWatermarkField variant="composer" />', "The shared voice/text composer must carry the approved watermark field.");
assertContains(composer, 'zIndex: 2', "Composer actions must remain above watermarks.");
assertContains(notice, '<GsnFaintWatermarkField variant="single" />', "Community Announcement must carry one outer watermark.");
assertContains(demand, '<GsnFaintWatermarkField variant="single" />', "Demand Box creation must carry one outer watermark.");
assertContains(tools, '<GsnFaintWatermarkField variant="panel" />', "Dashboard tools must carry the approved panel watermark field.");
assertContains(tools, 'zIndex: 1', "Dashboard tool content must remain above watermarks.");

console.log("Sharp faint GSN watermark audit passed.");
