/* global console, process */

import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = resolve(frontendRoot, "..");
const findings = [];

function read(relativePath) {
  return readFileSync(join(repoRoot, relativePath), "utf8");
}

function requireText(file, value, message) {
  if (!read(file).includes(value)) findings.push({ file, message, expected: value });
}

function rejectText(file, value, message) {
  if (read(file).includes(value)) findings.push({ file, message, forbidden: value });
}

const component = "frontend/src/components/MyPipelineCreditsSection.tsx";
const api = "frontend/src/lib/api.ts";
const page = "frontend/src/pages/MyGMFNAndIPage.tsx";
const acquisition = "gmfn_backend/app/services/pipeline_credit_acquisition_service.py";

requireText(page, 'import MyPipelineCreditsSection from "../components/MyPipelineCreditsSection";', "My GSN must own the compact personal-credit section.");
requireText(page, "<MyPipelineCreditsSection", "My GSN must render the approved in-place section.");
requireText(component, 'data-my-pipeline-credits="true"', "The personal-credit section must remain a collapsed in-place disclosure.");
requireText(component, "Buy Pipeline Credits by bank transfer", "Profile must expose the regional bank-transfer PC purchase path.");
requireText(component, "data-pipeline-credit-bank-instruction=\"true\"", "Profile must render the persisted bank instruction state.");
requireText(component, "Reopen instructions", "Pending bank instructions must remain recoverable after reopening the app.");
requireText(component, "no receipt upload or manual confirmation can award PC", "Unverified customer claims must not award PC.");
requireText(component, "Your bank/provider must report the transfer to GSN", "The UI must distinguish bank confirmation from client actions.");
requireText(component, "data-legacy-member-credits=\"true\"", "The old member-credit entitlement must remain visible separately.");
requireText(component, "not migrated, duplicated or consumed by bank-acquired PC", "The two credit ledgers must remain separate.");
requireText(component, "getMyMemberCredits(20)", "Profile must continue reading the legacy member-credit account and history.");
requireText(api, 'httpJson("/pipeline-credits/acquisitions/customer"', "The frontend must use the existing customer acquisition endpoint.");
requireText(api, "/pipeline-credits/acquisitions/customer${buildQuery({ limit })}", "The frontend must reload persisted customer instructions.");
requireText(api, "country?: string", "Regional settlement lookup must not use a global account fallback.");
requireText(acquisition, "settlement_binding_required", "The existing acquisition engine must bind a receiving account snapshot.");
requireText(acquisition, "reference_max_length", "The existing acquisition engine must expose the bank-compatible reference boundary.");
rejectText(component, "pack_version_id: 1", "The frontend must not hardcode a pack identifier.");
rejectText(component, "setStatus(\"awarded\")", "The client must never claim that bank confirmation awarded credits.");

if (findings.length) {
  console.error(JSON.stringify(findings, null, 2));
  process.exit(1);
}

console.log("My Pipeline Credits contract audit passed.");
