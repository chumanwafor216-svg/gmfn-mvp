import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const panel = fs.readFileSync(path.join(root, "src/components/DemandResponsePanel.tsx"), "utf8");
const document = fs.readFileSync(path.join(root, "src/components/GsnTradeRecordDocument.tsx"), "utf8");
const snapshot = fs.readFileSync(path.join(root, "src/lib/protectedTradeSnapshot.ts"), "utf8");
const parser = fs.readFileSync(path.join(root, "src/lib/protectedTradeAgreementMessage.ts"), "utf8");

// 1. Agreement acceptance must carry the card version, and the backend regression
// rejects both stale and absent versions in test_protected_trade_corrections.py.
assert.match(panel, /agreement_version: accepted \? agreement\.agreementVersion \|\| null : null/);
assert.match(parser, /agreementVersion: String\(trade\?\.agreement_version \|\| meta\.agreement_version/);
assert.match(parser, /agreementVersion: agreementVersion \|\| undefined/);
assert.match(panel, /created = await getProtectedTrade\(Number\(matchedProtectedTrade\.id\)\)/);
assert.match(panel, /currentAgreementVersion[\s\S]*acceptedAgreementVersion[\s\S]*sameAcceptedVersion/);

// 2. Dispatch is evidence-gated; not_requested cannot claim dispatch.
assert.match(document, /const dispatchRecorded =/);
assert.match(document, /\["released", "recorded", "approved"\]\.includes\(releaseStatus\)/);
assert.doesNotMatch(document, /if \(releaseStatus \|\|/);

// 3. The prepared preview and full record both use the canonical agreed total.
assert.match(document, /buildProtectedTradeSnapshot\(trade, details\)/);
assert.match(snapshot, /total: clean\(trade\.amount/);
assert.match(panel, /matchedTradeSnapshot\.currency\} \{matchedTradeSnapshot\.total\}/);

// 4. Preview full record opens the actual disclosure, not only the summary.
assert.match(panel, /function openTradeRecordPanel\(\)[\s\S]*setTradeDocumentOpen\(true\)/);
assert.match(panel, /<GsnTradeRecordDocument/);

// 5. Payment preview is reversible and the send path cannot proceed without it.
assert.match(panel, /data-gsn-demand-payment-preview="true"/);
assert.match(panel, /Cancel review/);
assert.match(panel, /if \(!paymentRequestPreview\)[\s\S]*await prepareSellerPaymentDetails\(\);[\s\S]*return;/);
assert.match(panel, /paymentRequestPreview \? "Send payment request" : "Review payment request"/);
assert.match(panel, /paymentRequestPreview && !attachmentsOpen[\s\S]*data-gsn-demand-account-details="seller-direct-reference"/);


// 6. Owner-side attachment actions retain the selected recipient during the
// participant-selection render transition instead of posting with recipient 0.
assert.match(panel, /target\\.recipientUserId[\\s\\S]*activePeerUserId[\\s\\S]*selectedParticipant\\?\\.id[\\s\\S]*preferredRecipientUserId/);

console.log("protected trade correction source audit passed: 6 findings covered");
