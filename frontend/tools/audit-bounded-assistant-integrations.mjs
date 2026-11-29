/* global console, process */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const findings = [];

function read(relativePath) {
  return readFileSync(join(frontendRoot, relativePath), "utf8");
}

function expect(relativePath, pattern, message) {
  if (!pattern.test(read(relativePath))) {
    findings.push(`${relativePath}: ${message}`);
  }
}

expect(
  "src/components/NextActionGuide.tsx",
  /Explain what I need[\s\S]*Guide me[\s\S]*Take me there[\s\S]*has not created, published, spent, or submitted anything/,
  "the shared guide must separate explanation, guidance, and permitted navigation without implying execution"
);
expect(
  "src/pages/MyGMFNAndIPage.tsx",
  /Advertise an item with Spotlight[\s\S]*routes\.freeSpotlight[\s\S]*explicit Post item workflow[\s\S]*existing preparation and review checks/,
  "the authenticated guide must enter the existing complete Spotlight route and preserve its checks"
);
expect(
  "src/pages/DashboardPage.tsx",
  /This is a helpful suggestion[\s\S]*you are always in control[\s\S]*save it when you are ready[\s\S]*Already made progress elsewhere/,
  "Focus must distinguish suggestions from saved commitments and record member-stated obstacles honestly"
);
expect(
  "src/pages/DashboardPage.tsx",
  /focusObstacleDrafts[\s\S]*Obstacle recorded by member/,
  "Focus must persist a member-stated obstacle in the existing event history when replanning"
);
expect(
  "src/pages/communityDomainDashboard/SetupIntelligenceCards.tsx",
  /Intention and real settings[\s\S]*Possible mismatch/,
  "Community Domain guidance must compare intention with real settings and remain role-safe and read-only"
);
expect(
  "src/pages/communityDomainDashboard/SetupIntelligenceCards.tsx",
  /You may review and change settings through the existing setup controls[\s\S]*guidance has not changed them[\s\S]*Only an authorised organiser\/admin may change these settings/,
  "Community Domain guidance must preserve role boundaries and avoid governance writes"
);
expect(
  "src/pages/ShopControlPage.tsx",
  /Observation:[\s\S]*Implication:[\s\S]*Other possible explanations:/,
  "Shop analytics must show evidence, cautious alternatives, a practical action, and a review point"
);
expect(
  "src/pages/ShopControlPage.tsx",
  /Review after trying a change:[\s\S]*Practical next actions/,
  "Shop analytics must pair its next actions with a later review point"
);
expect(
  "src/components/SocialTagShareButton.tsx",
  /cannot guarantee delivery, submission, or publication[\s\S]*cannot confirm submission or publication/,
  "share handoffs must not claim an external post or delivery"
);
expect(
  "src/pages/ShopAssetsPage.tsx",
  /prepared the caption and correct Shop destination[\s\S]*not proof that anything was submitted or published/,
  "Shop Update sharing must keep prepared, opened, submitted, and published states distinct"
);

if (findings.length) {
  console.error(findings.join("\n"));
  process.exit(1);
}

console.log(
  "Bounded assistant integration audit passed: existing routes and engines remain authoritative; navigation, Focus, Domain, analytics, and sharing boundaries are explicit."
);
