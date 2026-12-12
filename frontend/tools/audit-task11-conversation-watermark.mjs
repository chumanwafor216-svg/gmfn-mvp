import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const watermark = fs.readFileSync(path.join(root, "src/components/GsnFaintWatermarkField.tsx"), "utf8");
const panel = fs.readFileSync(path.join(root, "src/components/DemandResponsePanel.tsx"), "utf8");

if (!/type WatermarkVariant = [^;]*"conversation"/.test(watermark)) {
  throw new Error("The shared watermark component must expose a conversation variant.");
}
if (!/conversation: Array\.from\(\{ length: 24 \}/.test(watermark)) {
  throw new Error("Conversation threads must retain the approved repeated 24-mark watermark field.");
}
if (!/variant === "conversation" \? "grid"/.test(watermark)) {
  throw new Error("Conversation watermarks must use a responsive grid rather than fixed absolute coordinates.");
}
if (!/pointerEvents: "none"/.test(watermark)) {
  throw new Error("Conversation watermarks must not intercept message or touch events.");
}
if ((panel.match(/<GsnFaintWatermarkField variant="conversation"/g) || []).length < 2) {
  throw new Error("Both populated and empty shared conversation states must carry the conversation watermark field.");
}

console.log("Task 11 conversation watermark audit passed.");
