/* global console, process */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const file = "src/pages/PayoutDetailsPage.tsx";
const text = readFileSync(join(frontendRoot, file), "utf8");
const findings = [];

function assertContains(pattern, message) {
  if (!pattern.test(text)) {
    findings.push({
      message,
      text: "Expected payout-details protocol pattern was not found.",
    });
  }
}

function assertNotContains(pattern, message) {
  if (pattern.test(text)) {
    findings.push({
      message,
      text: "Forbidden payout-details protocol pattern was found.",
    });
  }
}

assertContains(
  /import \{ GsnLegacyIcon, type GsnIconName \} from "\.\.\/components\/GsnLegacyIcon";/,
  "Payout Details must use the shared 3D GSN icon wrapper instead of emoji, bare text-only controls, or legacy SVG marks."
);

assertContains(
  /type PayoutForm = \{[\s\S]*?sort_code: string;[\s\S]*?\};[\s\S]*?function normalizeSortCode[\s\S]*?function buildPayoutNote\(form: PayoutForm\)[\s\S]*?UK Sort code:[\s\S]*?function buildPayoutSummary\([\s\S]*?form: PayoutForm[\s\S]*?\): string[\s\S]*?UK Sort Code:[\s\S]*?buildGsnPaymentInstructionPackage[\s\S]*?detailLines: lines/,
  "Payout Details must keep UK sort code in state, note payload, and copied summary until a dedicated backend field exists."
);

assertContains(
  /sort_code: normalizeSortCode\(form\.sort_code\) \|\| undefined,[\s\S]*?bank_sort_code: normalizeSortCode\(form\.sort_code\) \|\| undefined,[\s\S]*?const saved = await updateWithdrawalDestination\(payload\);/,
  "Payout Details must send sort code as real API fields and use the server upsert path so existing destinations do not fall back to local-only saves."
);

assertContains(
  /params\.get\("return"\) !== "demand-trade"[\s\S]*?positiveRouteId\(params\.get\("demand_id"\)\)[\s\S]*?focus: "conversation"[\s\S]*?trade: "1"[\s\S]*?APP_ROUTES\.DEMAND_BOX/,
  "Payout Details must accept only the validated Demand Box sale return contract and reconstruct the internal route from a positive request ID."
);

assertContains(
  /const saved = await updateWithdrawalDestination\(payload\);[\s\S]*?setDemandTradeReturnReady\(Boolean\(demandTradeReturnPath\)\)[\s\S]*?handlePrimaryPayoutAction[\s\S]*?navigate\(demandTradeReturnPath, \{ replace: true \}\)[\s\S]*?Return to this sale/,
  "A successful server save from a sale detour must expose one explicit return action to the exact conversation."
);

assertNotContains(
  /return_to|returnUrl|return_url/,
  "Payout Details must not accept an arbitrary return URL from query state."
);

assertContains(
  /server\?\.sort_code[\s\S]*?server\?\.bank_sort_code[\s\S]*?local\?\.sort_code[\s\S]*?extractSortCodeFromNote\(server\?\.note\)/,
  "Payout Details must read sort code from future server fields, local fallback, or the current note fallback."
);

assertContains(
  /debugId="payout-details\.save"[\s\S]*?debugId="payout-details\.copy-summary"[\s\S]*?debugId="payout-details\.clear-local"[\s\S]*?\{err \? <div style=\{\{ \.\.\.feedbackCard\(false\), marginTop: 14 \}\}>\{err\}<\/div> : null\}[\s\S]*?\{msg \? <div style=\{\{ \.\.\.feedbackCard\(true\), marginTop: 14 \}\}>\{msg\}<\/div> : null\}/,
  "Payout save/copy/clear responses must render directly under the action row where the action happened."
);

assertContains(
  /function actionText\(name: GsnIconName, label: string\)[\s\S]*?whiteSpace: "nowrap"[\s\S]*?<GsnLegacyIcon name=\{name\} size=\{26\} \/>[\s\S]*?debugId="payout-details\.save"[\s\S]*?stableHeight=\{52\}[\s\S]*?actionText\("navigation", "Return to this sale"\)[\s\S]*?actionText\("check", "Save details"\)[\s\S]*?debugId="payout-details\.copy-summary"[\s\S]*?stableHeight=\{52\}[\s\S]*?\{actionText\("copy", "Copy summary"\)\}[\s\S]*?debugId="payout-details\.clear-local"[\s\S]*?stableHeight=\{52\}[\s\S]*?\{actionText\("refresh", "Clear local"\)\}[\s\S]*?debugId="payout-details\.open-money-out"[\s\S]*?stableHeight=\{52\}[\s\S]*?\{actionText\("wallet", "Money Out"\)\}[\s\S]*?debugId="payout-details\.open-loans"[\s\S]*?stableHeight=\{52\}[\s\S]*?\{actionText\("briefcase", "Loan Support"\)\}/,
  "Payout Details action rows must keep compact 3D icon-led no-wrap labels and stable heights for phone testing."
);

assertContains(
  /Record only[\s\S]*?No money moves here/,
  "Payout Details must keep one concise custody boundary statement."
);

assertContains(
  /Source: \{loadedFromServer \? "System record" : loadedFromLocal \? "Only on this phone" : "Profile defaults"\}[\s\S]*?loadedFromLocal && !loadedFromServer[\s\S]*?data-gsn-payout-local-only="true"[\s\S]*?These details are only saved on this phone\. Tap Save details before using them in Demand Box Trade Records\./,
  "Payout Details must warn when visible details exist only on this phone and cannot yet be used by server-backed Trade Records."
);

assertContains(
  /Review the payout destination record for the Money Out page\. This record does not approve or execute a withdrawal\./,
  "Payout copied summary must state that payout destination records do not approve or execute withdrawals."
);

assertContains(
  /This destination record is ready for the Money Out process, but it does not approve or execute a withdrawal\./,
  "Payout ready state must not sound like withdrawal approval or payout execution."
);

assertNotContains(
  /import ExplainToggle|<ExplainToggle|Why this matters|GSN does not hold funds|Money Out route/,
  "Payout Details must not restore the wordy top explainer, repeated why-this-matters card, or repeated custody paragraph."
);

assertNotContains(
  /Review the payout destination saved for approved withdrawals\.|This destination is ready for approved withdrawals\.|Use Withdrawal Instructions when approval is ready\.|Save the destination for approved withdrawals\./,
  "Payout Details must not make a saved destination sound like approved withdrawal status."
);

assertNotContains(
  /[\u{1F300}-\u{1FAFF}]/u,
  "Payout Details must not use emoji as primary app icons."
);

assertNotContains(
  /Save Payout Details|Clear Local Details|Open Withdrawal Instructions|Return to Loan Support/,
  "Payout Details must not restore long action labels that wrap on phone."
);

if (findings.length > 0) {
  console.error("Payout Details protocol audit failed:");
  for (const finding of findings) {
    console.error(`- ${file}: ${finding.message}\n  ${finding.text}`);
  }
  process.exit(1);
}

console.log("Payout Details protocol audit passed.");
