/* global console, process */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const repositoryRoot = process.cwd();
const failures = [];

const requiredFiles = [
  "AGENTS.md",
  "README.md",
  "docs/PROJECT_PROTOCOL.md",
  "docs/FREEZE_POLICY.md",
  "docs/HANDOFF_NOTES.md",
  "docs/GSN_ENGINEERING_CONSTITUTION_CHANGE_CONTROL_IMPLEMENTATION_ORDER_PROTOCOL_2026-06-30.md",
  "docs/GSN_PRODUCTION_POLISH_STANDARD.md",
];

const ignoredDirectoryNames = new Set([
  ".git",
  ".codex",
  ".codex-checkouts",
  ".codex-isolated",
  ".codex-worktrees",
  ".worktrees",
  "worktrees",
  "node_modules",
  "dist",
  ".vite",
  "tmp",
  "uploads",
  "test_uploads",
  "_QUARANTINE_STORE",
  "__pycache__",
  ".pytest_cache",
  ".venv",
  "venv",
]);

const instructionFileNames = new Set(["AGENTS.md", "AGENTS.override.md"]);
function readRepositoryFile(relativePath) {
  const absolutePath = join(repositoryRoot, relativePath);
  if (!existsSync(absolutePath)) {
    failures.push(`Missing required repository file: ${relativePath}`);
    return "";
  }
  return readFileSync(absolutePath, "utf8");
}

function findInstructionFiles(directoryPath, results = []) {
  let entries;
  try {
    entries = readdirSync(directoryPath, { withFileTypes: true });
  } catch {
    return results;
  }

  for (const entry of entries) {
    if (entry.isDirectory() && ignoredDirectoryNames.has(entry.name)) continue;

    const entryPath = join(directoryPath, entry.name);
    if (entry.isFile() && instructionFileNames.has(entry.name)) {
      results.push(entryPath);
      continue;
    }
    if (entry.isDirectory()) findInstructionFiles(entryPath, results);
  }
  return results;
}

function requireMarker(source, marker, description) {
  if (!source.includes(marker)) {
    failures.push(`Missing ${description}: ${marker}`);
  }
}

function requireNormalizedMarker(source, marker, description) {
  const normalizedSource = source.replace(/\s+/g, " ");
  if (!normalizedSource.includes(marker)) {
    failures.push("Missing " + description + ": " + marker);
  }
}
const rootInstructions = readRepositoryFile("AGENTS.md");
const engineeringStandard = readRepositoryFile(
  "docs/GSN_ENGINEERING_CONSTITUTION_CHANGE_CONTROL_IMPLEMENTATION_ORDER_PROTOCOL_2026-06-30.md"
);

for (const requiredFile of requiredFiles) readRepositoryFile(requiredFile);

requireMarker(
  rootInstructions,
  "## Mandatory repository-wide pre-task protocol",
  "root pre-task protocol"
);
requireMarker(
  rootInstructions,
  "node tools/preflight-repository-engineering.mjs",
  "root preflight command"
);
requireMarker(
  engineeringStandard,
  "## 2.1 Mandatory pre-task investigation and declaration",
  "engineering-standard pre-task protocol"
);
requireMarker(
  engineeringStandard,
  "Before undertaking any GSN engineering task",
  "universal Protocol 16 engineering precondition"
);
requireMarker(
  engineeringStandard,
  "6. Verification and regression plan.",
  "six-field preflight declaration"
);
requireMarker(
  engineeringStandard,
  "Every implementation report must identify:",
  "implementation-report accountability"
);
const productionPolishStandard = readRepositoryFile(
  "docs/GSN_PRODUCTION_POLISH_STANDARD.md"
);
requireMarker(
  productionPolishStandard,
  "## Engineering precondition",
  "Production Polish Standard Protocol 16 cross-reference"
);

requireMarker(
  rootInstructions,
  "## CRDAP 2.0-R1 decision assurance boundary",
  "root CRDAP decision-assurance boundary"
);
requireMarker(
  rootInstructions,
  "Protocol 16 section 2.2",
  "root Protocol 16 CRDAP cross-reference"
);
requireMarker(
  engineeringStandard,
  "## 2.3 Fresh-session behavioral validation programme",
  "fresh-session behavioral validation programme"
);
requireMarker(
  engineeringStandard,
  "## 2.2 CRDAP 2.0-R1 decision assurance extension",
  "Protocol 16 CRDAP extension"
);
for (const marker of [
  "The strongest credible objection",
  "Technical debt and recurring failure causes",
  "Preventive measures addressing foreseeable problems at their systemic root",
  "Remaining uncertainty, blockers, and limitations",
  "Live verified",
  "Physically accepted",
]) {
  requireNormalizedMarker(
    engineeringStandard,
    marker,
    "CRDAP assurance marker: " + marker
  );
}
requireMarker(
  productionPolishStandard,
  "CRDAP 2.0-R1, as implemented for GSN by Protocol 16",
  "Production Polish Standard CRDAP cross-reference"
);
const instructionFiles = findInstructionFiles(repositoryRoot);
for (const instructionFile of instructionFiles) {
  const relativePath = relative(repositoryRoot, instructionFile).replaceAll("\\", "/");
  if (relativePath === "AGENTS.md") continue;

  const source = readFileSync(instructionFile, "utf8");
  const acknowledgesRootProtocol =
    source.includes("repository-wide pre-task protocol") ||
    source.includes("root `AGENTS.md`") ||
    source.includes("root AGENTS.md");

  if (!acknowledgesRootProtocol) {
    failures.push(
      `Nested instruction file must acknowledge the root repository-wide protocol: ${relativePath}`
    );
  }
}

if (failures.length > 0) {
  console.error("Repository engineering preflight failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log("Repository engineering preflight passed.");
console.log("Checked root instructions, required standards, handoff files, and nested instruction acknowledgements.");
console.log("Architecture reuse, production behaviour, functional correctness, and physical acceptance still require evidence-based review.");