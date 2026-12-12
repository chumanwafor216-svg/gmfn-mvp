import fs from "node:fs";

function read(path) {
  return fs.readFileSync(path, "utf8");
}

const panel = read("src/components/DemandResponsePanel.tsx");
const media = read("src/components/ProtectedDemandMedia.tsx");
const api = read("src/lib/api.ts");
const backend = read("../gmfn_backend/app/api/routes/demand_box_interactions.py");

const checks = [
  [
    panel,
    /const loadSequenceRef = useRef\(0\)/,
    "conversation loading must have a monotonic request sequence",
  ],
  [
    panel,
    /loadSequenceRef\.current !== loadSequence/,
    "stale conversation responses must not overwrite the latest state",
  ],
  [
    panel,
    /mountedRef\.current = false/,
    "conversation loading must stop applying state after unmount",
  ],
  [
    panel,
    /setRows\(\[\]\)[\s\S]*?rowsRef\.current = \[\]/,
    "opening a different conversation must clear the previous thread before replacement",
  ],
  [
    media,
    /retryToken/,
    "failed protected media must expose a retry path",
  ],
  [
    media,
    /Retry/,
    "failed protected media must label the retry action truthfully",
  ],
  [
    api,
    /cache: "no-store"/,
    "protected media retrieval must avoid stale browser cache results",
  ],
  [
    backend,
    /DemandMediaAttachment\.response_id == int\(response_id\)/,
    "response media must remain associated with its response row",
  ],
  [
    backend,
    /author_profile_image_url=\([\s\S]*?if bool\(getattr\(row, "show_sender_photo", False\)\)/,
    "backend profile photos must remain controlled by per-message consent",
  ],
  [
    backend,
    /query\.order_by\([\s\S]*MarketplaceRequestResponse\.created_at\.asc\(\)[\s\S]*MarketplaceRequestResponse\.id\.asc\(\)/,
    "conversation retrieval must keep deterministic chronological ordering",
  ],
];

const failures = checks
  .filter(([source, pattern]) => !pattern.test(source))
  .map(([, , message]) => message);

if (failures.length) {
  console.error("Task 13 conversation reliability audit failed:");
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

console.log(`Task 13 conversation reliability audit passed (${checks.length} checks).`);
