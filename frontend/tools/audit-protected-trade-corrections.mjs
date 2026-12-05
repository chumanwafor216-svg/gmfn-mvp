import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const panel = fs.readFileSync(path.join(root, "src/components/DemandResponsePanel.tsx"), "utf8");
const document = fs.readFileSync(path.join(root, "src/components/GsnTradeRecordDocument.tsx"), "utf8");
const snapshot = fs.readFileSync(path.join(root, "src/lib/protectedTradeSnapshot.ts"), "utf8");

assert.match(document, /const dispatchRecorded =/);
assert.match(document, /\["released", "recorded", "approved"\]\.includes\(releaseStatus\)/);
assert.doesNotMatch(document, /if \(releaseStatus \|\|/);
assert.match(document, /buildProtectedTradeSnapshot\(trade, details\)/);
assert.match(snapshot, /total: clean\(trade\.amount/);
assert.match(panel, /data-gsn-demand-payment-preview="true"/);
assert.match(panel, /Cancel review/);
assert.match(panel, /setTradeDocumentOpen\(true\)/);
assert.match(panel, /<GsnTradeRecordDocument/);

console.log("protected trade correction source audit passed");
