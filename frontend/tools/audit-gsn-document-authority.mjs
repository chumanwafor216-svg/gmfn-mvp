import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const toolDirectory = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(toolDirectory, "..");
const repositoryRoot = path.resolve(frontendRoot, "..");
const docsRoot = path.join(repositoryRoot, "docs");

function read(relativePath) {
  const absolutePath = path.join(repositoryRoot, relativePath);
  if (!fs.existsSync(absolutePath)) {
    throw new Error(`Missing required documentation authority: ${relativePath}`);
  }
  return fs.readFileSync(absolutePath, "utf8");
}

function requireText(relativePath, expected) {
  const content = read(relativePath);
  if (!content.includes(expected)) {
    throw new Error(`${relativePath} is missing required authority text: ${expected}`);
  }
}

function markdownFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolutePath = path.join(directory, entry.name);
    if (entry.isDirectory()) return markdownFiles(absolutePath);
    return entry.isFile() && entry.name.endsWith(".md") ? [absolutePath] : [];
  });
}

const requiredAuthorities = [
  "docs/GSN_CURRENT_SOURCE_INDEX_2026-11-17.md",
  "docs/GSN_DOCUMENT_AUTHORITY_AND_HISTORICAL_AUDIT_2026-12-01.md",
  "docs/GSN_CANONICAL_PRODUCT_LANGUAGE_2026-09-13.md",
  "docs/GSN_TRUSTSLIP_FIRST_POSITIONING_PROTOCOL_2026-09-21.md",
  "docs/GSN_TRUSTED_COMMUNITY_COMMERCE_POSITIONING_PROTOCOL_2026-09-28.md",
  "docs/GSN_FOUNDERS_INSIGHT_AND_EVIDENCE_BANK_2026-11-17.md",
  "docs/GSN_TRUSTSLIP_CURRENT_RESEARCH_AND_INNOVATION_VOUCHER_POSITION_2026-11-17.md",
  "docs/GSN_MENTOR_KNOWLEDGE_REGISTRY.md",
  "docs/GSN_CAPABILITY_LAYER_AND_MENTOR_DISCLOSURE_PROTOCOL_2026-12-01.md",
];

for (const authority of requiredAuthorities) read(authority);

const readme = read("README.md");
const readmeDocumentReferences = [
  ...readme.matchAll(/`(docs\/[^`]+\.md)`/g),
].map((match) => match[1]);
for (const reference of new Set(readmeDocumentReferences)) read(reference);

requireText("README.md", "docs/GSN_CURRENT_SOURCE_INDEX_2026-11-17.md");
requireText("README.md", "docs/GSN_CAPABILITY_LAYER_AND_MENTOR_DISCLOSURE_PROTOCOL_2026-12-01.md");
requireText("docs/PROJECT_PROTOCOL.md", "docs/GSN_CURRENT_SOURCE_INDEX_2026-11-17.md");
requireText("docs/PROJECT_PROTOCOL.md", "docs/GSN_CAPABILITY_LAYER_AND_MENTOR_DISCLOSURE_PROTOCOL_2026-12-01.md");
requireText("docs/GSN_CURRENT_SOURCE_INDEX_2026-11-17.md", "GSN means Global Support Network");
requireText("docs/GSN_CURRENT_SOURCE_INDEX_2026-11-17.md", "Its flagship product is TrustSlip");
requireText(
  "docs/GSN_CANONICAL_PRODUCT_LANGUAGE_2026-09-13.md",
  "TrustSlip = the portable, shareable trust-evidence snapshot and flagship product wedge.",
);
requireText(
  "docs/GSN_PHILOSOPHY_AND_DECISION_REGISTER_CURRENT.md",
  "Founder-approved product-definition hierarchy",
);
requireText(
  "docs/whitepaper_variants/README.md",
  "GSN_WHITE_PAPER_PACKET_CURRENT_ADDENDUM_2026-11-17.md",
);
requireText(
  "frontend/src/components/GsnMentorPublicRegistry.ts",
  "trusted-community commerce and community trust infrastructure",
);
requireText(
  "frontend/src/components/GsnMentorPublicRegistry.ts",
  "Its flagship product is TrustSlip",
);
requireText(
  "frontend/src/components/GsnFeatureGuide.ts",
  "Its flagship product is TrustSlip",
);
requireText(
  "docs/GSN_CAPABILITY_LAYER_AND_MENTOR_DISCLOSURE_PROTOCOL_2026-12-01.md",
  "A composed workflow may not claim a stronger status than its weakest essential component.",
);
requireText(
  "docs/GSN_CAPABILITY_LAYER_AND_MENTOR_DISCLOSURE_PROTOCOL_2026-12-01.md",
  "the Mentor should give only these broad outcome families",
);
requireText(
  "frontend/src/components/GsnMentorPublicRegistry.ts",
  "GsnMentorCapabilityLayer",
);
requireText(
  "frontend/src/components/GsnMentorPublicRegistry.ts",
  "A native GSN video-call service is not verified as a live member feature yet.",
);

const historicalDocuments = [
  "docs/AMARA_STORYLINE_AUDIT_2026-05-29.md",
  "docs/GSN_REFRAME_WORKSHOP_AND_MARKET_ENTRY_PLAYBOOK_2026-06-18.md",
  "docs/GSN_RGU_APP_PROOF_PATH_AUDIT.md",
  "docs/GSN_RGU_PHONE_PROOF_PATH_CHECKLIST.md",
  "docs/INNOVATION_POLICY_LOGIC_2026-04-20.md",
];

for (const historicalDocument of historicalDocuments) {
  requireText(historicalDocument, "Document authority notice — 1 December 2026");
}

const currentSource = read("docs/GSN_CURRENT_SOURCE_INDEX_2026-11-17.md");
if (currentSource.includes("could not be safely rewritten during this session")) {
  throw new Error("The current source index still contains the superseded sandbox disclaimer.");
}

const canonicalLanguage = read("docs/GSN_CANONICAL_PRODUCT_LANGUAGE_2026-09-13.md");
if (canonicalLanguage.includes("fuller accumulated trust story")) {
  throw new Error("Canonical language still exposes the superseded TrustPassport phrase.");
}

const markdownCount = markdownFiles(docsRoot).length;
if (markdownCount < 250) {
  throw new Error(`Documentation inventory unexpectedly fell to ${markdownCount} Markdown files.`);
}

console.log(
  `GSN document authority audit passed across ${markdownCount} worktree Markdown files: current source precedence, capability layers, public Mentor disclosure, live Mentor wording, TrustSlip-first definition, TrustPassport boundary, white-paper warning and historical notices are intact.`,
);
