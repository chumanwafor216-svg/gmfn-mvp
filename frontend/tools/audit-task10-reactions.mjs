import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const panel = fs.readFileSync(path.join(root, "src/components/DemandResponsePanel.tsx"), "utf8");
const api = fs.readFileSync(path.join(root, "src/lib/api.ts"), "utf8");
const backend = fs.readFileSync(path.join(root, "../gmfn_backend/app/api/routes/demand_box_interactions.py"), "utf8");
const schema = fs.readFileSync(path.join(root, "../gmfn_backend/app/schemas/marketplace_requests.py"), "utf8");
const migration = fs.readFileSync(path.join(root, "../gmfn_backend/alembic/versions/20261212_message_response_reactions.py"), "utf8");

const checks = [
  [api, /setMarketplaceRequestResponseReaction[\s\S]*?"PUT"[\s\S]*?\/reaction/, "the frontend must use the authoritative reaction PUT contract"],
  [api, /removeMarketplaceRequestResponseReaction[\s\S]*?\/reaction[\s\S]*?"DELETE"/, "the frontend must use the authoritative reaction DELETE contract"],
  [api, /reactions\?: MarketplaceRequestResponseReaction\[\]/, "message retrieval must carry reaction summaries"],
  [panel, /messageLongPressTimerRef/, "mobile long-press must select a message"],
  [panel, /onContextMenu=\{\(event\) => handleMessageContextMenu/, "desktop context selection must remain available"],
  [panel, /data-gsn-message-reaction-toolbar/, "selected messages must expose a compact reaction toolbar"],
  [panel, /Choose another reaction/, "the existing emoji picker must provide additional reactions"],
  [panel, /Remove my reaction/, "members must be able to remove their own reaction"],
  [panel, /Saving…/, "reaction persistence must show truthful pending feedback"],
  [panel, /applyAuthoritativeReactionRow\(updated\)/, "the UI must apply the server response rather than assume success"],
  [panel, /loadSequenceRef\.current \+= 1/, "a reaction mutation must invalidate an older in-flight poll"],
  [backend, /MarketplaceRequestResponseReaction/, "the backend must use the additive reaction model"],
  [backend, /_require_response_reaction_access/, "reaction mutation must reuse message access and participant checks"],
  [backend, /@router\.put\([\s\S]*?\/responses\/\{response_id\}\/reaction/, "reaction replacement must be an authenticated PUT"],
  [backend, /@router\.delete\([\s\S]*?\/responses\/\{response_id\}\/reaction/, "reaction removal must be an authenticated DELETE"],
  [schema, /class MarketplaceRequestResponseReactionUpdate[\s\S]*?unicodedata\.category/, "the API must validate reaction input"],
  [schema, /reactions: list\[MarketplaceRequestResponseReactionOut\]/, "the response schema must expose current reactions"],
  [migration, /UniqueConstraint\([\s\S]*?response_id[\s\S]*?user_id/, "the migration must enforce one reaction per member/message"],
  [migration, /down_revision = "20261211_message_receipts"/, "the migration must follow the authoritative current head"],
];

const failures = checks
  .filter(([source, pattern]) => !pattern.test(source))
  .map(([, , message]) => message);

if (failures.length) {
  console.error("Task 10 reaction contract audit failed:");
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

console.log(`Task 10 reaction contract audit passed (${checks.length} checks).`);
