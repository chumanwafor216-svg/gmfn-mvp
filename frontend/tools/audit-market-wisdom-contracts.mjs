/* global console, process */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = join(frontendRoot, "..");
const findings = [];

function readRepo(relativePath) {
  return readFileSync(join(repoRoot, relativePath), "utf8");
}

function lineAt(source, index) {
  return source.slice(0, index).split(/\r?\n/).length;
}

function assertContains(file, pattern, message) {
  const text = readRepo(file);

  if (pattern.test(text)) return;

  findings.push({
    file,
    line: 1,
    message,
    text: "Expected Market Wisdom contract pattern was not found.",
  });
}

function assertNotContains(file, pattern, message) {
  const text = readRepo(file);
  let match;

  while ((match = pattern.exec(text))) {
    findings.push({
      file,
      line: lineAt(text, match.index),
      message,
      text: text.slice(match.index, match.index + 180).replace(/\s+/g, " "),
    });

    if (!pattern.global) break;
  }
}

assertContains(
  "gmfn_backend/app/services/daily_insight_service.py",
  /MARKET_WISDOM_FEEDBACK_OPTIONS[\s\S]*?"helpful"[\s\S]*?"already_doing"[\s\S]*?"not_relevant"[\s\S]*?"wrong_context"[\s\S]*?def _build_market_wisdom_mentorship_context[\s\S]*?"observation"[\s\S]*?"lesson"[\s\S]*?"reflection_question"[\s\S]*?"action"[\s\S]*?"presentation_mapping"[\s\S]*?"feedback"[\s\S]*?def record_market_wisdom_feedback[\s\S]*?MarketWisdomExposure\.id == int\(exposure_id\)[\s\S]*?MarketWisdomExposure\.user_id == user_id/,
  "Market Wisdom mentorship must select one bounded observation/lesson/question/action package and bind optional feedback to the signed-in user's exact exposure."
);

assertContains(
  "gmfn_backend/app/services/daily_insight_service.py",
  /commerce_signal\.get\("state"\)\) != "shop_paused"[\s\S]*?feedback_preferences\["suppressed"\][\s\S]*?Selected as a reviewed fallback[\s\S]*?"mentorship_context": mentorship_context/,
  "Paused shops must not become repeated corrective mentorship prompts, and suppression must return another reviewed entry in the same response contract."
);

assertContains(
  "frontend/src/pages/DashboardPage.tsx",
  /setMarketWisdomMentorshipContext\([\s\S]*?marketWisdomMentorshipObservation \|\| signalText[\s\S]*?marketWisdomMentorshipLesson \|\| marketWisdomGuideLine[\s\S]*?marketWisdomMentorshipAction \|\| marketWisdomNowLine[\s\S]*?<DashboardMarketWisdomFeedback[\s\S]*?onSubmit=\{submitMarketWisdomFeedback\}/,
  "Dashboard must map the server mentorship package into the existing Market, Guide and Now readings and keep feedback inside one optional disclosure."
);

assertContains(
  "frontend/src/components/dashboard/DashboardMarketWisdomFeedback.tsx",
  /data-dashboard-market-wisdom-feedback="optional"[\s\S]*?StableDisclosureSummary[\s\S]*?dashboard\.market-wisdom\.feedback[\s\S]*?changes guidance selection,[\s\S]*?not your standing/,
  "Market Wisdom feedback must stay collapsed, stable, optional and explicit about its limited effect."
);

assertNotContains(
  "frontend/src/components/dashboard/DashboardMarketWisdomFeedback.tsx",
  /\/app\//g,
  "Market Wisdom feedback must not introduce another route action or bypass the existing commerce and Focus Commitments handoffs."
);

assertContains(
  "frontend/src/lib/api.ts",
  /export async function getDailyInsight\(\): Promise<any> \{[\s\S]*?httpJsonPaths\([\s\S]*?"\/public\/daily-insight"[\s\S]*?"\/daily-insight"[\s\S]*?"GET"[\s\S]*?includeAuth: false,[\s\S]*?quiet: true,[\s\S]*?source: "GSN Market Wisdom"/,
  "Frontend daily insight must read the backend public Market Wisdom route before using the local fallback."
);

assertContains(
  "gmfn_backend/app/api/routes/daily_insight.py",
  /@router\.get\("\/public\/daily-insight"\)[\s\S]*?def daily_insight\([\s\S]*?db: Session = Depends\(get_db\)[\s\S]*?return get_daily_market_wisdom\(db\)/,
  "Backend must keep the public daily insight route wired to the Market Wisdom service."
);

assertContains(
  "gmfn_backend/app/api/router.py",
  /from app\.api\.routes\.daily_insight import router as daily_insight_router[\s\S]*?api_router\.include_router\(daily_insight_router\)/,
  "Backend Market Wisdom route must be mounted in the central API router."
);

assertContains(
  "gmfn_backend/app/services/daily_insight_service.py",
  /MARKET_WISDOM_STATUSES[\s\S]*?"review_required"[\s\S]*?MARKET_WISDOM_SOURCE_TYPES[\s\S]*?"named_source"[\s\S]*?"research_field"[\s\S]*?"general_practical_wisdom"[\s\S]*?def get_daily_market_wisdom\(db: Optional\[Session\] = None\) -> Dict\[str, Any\]:[\s\S]*?"date":[\s\S]*?"text":[\s\S]*?"source"/,
  "Backend Market Wisdom service must return compatibility fields while enforcing governed statuses and source types."
);

assertContains(
  "gmfn_backend/app/services/market_wisdom_commerce_signal_service.py",
  /def build_market_wisdom_commerce_signal[\s\S]*?viewer: Optional\[User\][\s\S]*?MarketplaceShop\.owner_user_id == int\(user_id\)[\s\S]*?community_mismatch[\s\S]*?MarketplaceProduct\.is_active\.is_\(True\)[\s\S]*?MarketplaceAttentionEvent\.created_at >= attention_since[\s\S]*?visible_open_request_count\([\s\S]*?current_user=viewer[\s\S]*?"demand_visibility": demand_visibility\.as_dict\(\)[\s\S]*?"boundaries": \[/,
  "Market Wisdom commerce input must remain viewer-authorized, owner-scoped, selected-community-safe, persisted, bounded, and explicit about protected DemandBox evidence limits."
);

assertContains(
  "gmfn_backend/app/services/daily_insight_service.py",
  /commerce_signal = build_market_wisdom_commerce_signal\([\s\S]*?commerce_signal\.get\("ranking_signals"\)[\s\S]*?"signal_basis"[\s\S]*?"commerce_signal": commerce_signal/,
  "Market Wisdom recommendation must rank approved guidance with the bounded server commerce signal and return that signal in the existing response."
);

assertContains(
  "gmfn_backend/app/services/daily_insight_service.py",
  /resolved_clan_id = _resolve_market_wisdom_community_scope\([\s\S]*?requested_clan_id=clan_id[\s\S]*?ensure_seed_market_wisdom\(db\)[\s\S]*?viewer=user[\s\S]*?clan_id=resolved_clan_id/,
  "Market Wisdom must authorize explicit or inferred community scope before seed work, commerce reads, cooldown reads, or exposure writes."
);

assertContains(
  "gmfn_backend/app/api/routes/marketplace_analytics.py",
  /visible_open_request_count\([\s\S]*?current_user=viewer[\s\S]*?demand_available = demand_visibility\.available[\s\S]*?"status": "Live" if demand_available[\s\S]*?"demand_visibility": demand_visibility\.as_dict\(\)[\s\S]*?viewer=current_user/,
  "Shop Opportunity Engine must use the actual viewer's protected DemandBox visibility and preserve unavailable as distinct from zero."
);

assertContains(
  "gmfn_backend/app/services/daily_insight_service.py",
  /PILOT_WISDOM_DOMAIN_SEEDS[\s\S]*?PILOT_WISDOM_MOVE_SEEDS[\s\S]*?SEED_WISDOM_ENTRIES\.extend\([\s\S]*?for domain in PILOT_WISDOM_DOMAIN_SEEDS[\s\S]*?for move in PILOT_WISDOM_MOVE_SEEDS/,
  "Backend Market Wisdom must keep the curated pilot library generator instead of shrinking back to the compact seed list."
);

assertContains(
  "gmfn_backend/app/services/daily_insight_service.py",
  /trusted_seed = _safe_str\(payload\.get\("generation_method"\)\) == "seeded_governed_library"[\s\S]*?if similar_entries and suggested_status == "approved" and not trusted_seed/,
  "Curated governed seed entries must still pass exact/prohibited validation while avoiding accidental similarity demotion."
);

assertContains(
  "gmfn_backend/app/services/daily_insight_service.py",
  /existing_public_ids = \{[\s\S]*?missing_seed_payloads = \[[\s\S]*?if not missing_seed_payloads:[\s\S]*?return[\s\S]*?seeded\["generation_reason"\] = "Curated governed Market Wisdom pilot library\."/,
  "Market Wisdom seeding must add missing curated entries by public_id without overwriting existing database rows."
);

assertContains(
  "gmfn_backend/app/db/models.py",
  /class MarketWisdomEntry\(Base\):[\s\S]*?__tablename__ = "market_wisdom_entries"[\s\S]*?originality_hash[\s\S]*?semantic_fingerprint[\s\S]*?class MarketWisdomExposure\(Base\):[\s\S]*?shown_at[\s\S]*?opened_at[\s\S]*?dismissed_at[\s\S]*?acted_on_at[\s\S]*?feedback/,
  "Market Wisdom must have governed entry storage and exposure/feedback storage."
);

assertContains(
  "frontend/src/lib/marketWisdom.ts",
  /const CAPABILITY_WISDOM: MarketWisdomPair\[\] = GMFN_CAPABILITIES\.map[\s\S]*?const LEGACY_WISDOM: MarketWisdomPair\[\][\s\S]*?export function getSmartMarketWisdomPair[\s\S]*?export function marketWisdomPairFromDailyInsight/,
  "Smart Market Wisdom must keep the GSN capability pool as fallback while accepting backend-governed wisdom."
);

assertContains(
  "frontend/src/lib/marketWisdom.ts",
  /function buildPreferredCategories\([\s\S]*?!hasGmfnId[\s\S]*?pendingRequests > 0[\s\S]*?unread > 3[\s\S]*?trustTone === "red" \|\| trustTone === "yellow"[\s\S]*?hasSpotlight[\s\S]*?hour >= 5/,
  "Smart Market Wisdom must stay weighted by identity, support pressure, unread activity, trust pressure, Spotlight, and time of day."
);

assertContains(
  "frontend/src/pages/DashboardPage.tsx",
  /const backendWisdom = marketWisdomPairFromDailyInsight\(insight\);[\s\S]*?setActiveWisdom\(\(prev\) =>[\s\S]*?backendWisdom \|\|[\s\S]*?getSmartMarketWisdomPair\(\{[\s\S]*?hour,[\s\S]*?unread: notices\.filter\(\(n\) => !n\?\.is_read\)\.length,[\s\S]*?pendingRequests: pendingRequests\.length,[\s\S]*?hasGmfnId: Boolean\(me\?\.gmfn_id\),[\s\S]*?trustTone: cci\.tone,[\s\S]*?previousId: \(prev as any\)\?\.id/,
  "Dashboard must prefer backend-governed Market Wisdom while keeping the current smart local fallback signals. Spotlight remains owned by Shop Control."
);

assertContains(
  "frontend/src/pages/DashboardPage.tsx",
  /useEffect\(\(\) => \{[\s\S]*?let alive = true;[\s\S]*?getDailyInsight\(\)[\s\S]*?marketWisdomPairFromDailyInsight\(insightRes\)[\s\S]*?setInsight\(insightRes\)[\s\S]*?return \(\) => \{[\s\S]*?alive = false;[\s\S]*?\};[\s\S]*?\}, \[\]\);/,
  "Dashboard daily Market Wisdom must load independently from heavier authenticated startup reads."
);

assertContains(
  "frontend/src/pages/DashboardPage.tsx",
  /const MARKET_WISDOM_SIGNAL_COUNT = 5;[\s\S]*?const marketWisdomExplainedCapability = useMemo\(\(\) => \{[\s\S]*?Math\.floor\([\s\S]*?marketWisdomIndex \/ MARKET_WISDOM_SIGNAL_COUNT[\s\S]*?GMFN_CAPABILITIES\[[\s\S]*?completedCycles % GMFN_CAPABILITIES\.length[\s\S]*?const marketWisdomCapabilityLine = useMemo[\s\S]*?whatItIs[\s\S]*?Why this helps:[\s\S]*?const marketWisdomSignals = useMemo\([\s\S]*?key: "market"[\s\S]*?key: "gsn"[\s\S]*?key: "guide"[\s\S]*?title: "Decision guide"[\s\S]*?key: "now"[\s\S]*?key: "capability"[\s\S]*?label: "GSN capability"[\s\S]*?text: marketWisdomCapabilityLine[\s\S]*?const activeMarketWisdomSignal/,
  "Dashboard Market Wisdom must keep the approved five-signal order and explain one canonical GSN capability per completed rotation."
);

assertContains(
  "frontend/src/pages/DashboardPage.tsx",
  /\{activeMarketWisdomSignal\.detail\}/,
  "Dashboard Market Wisdom context detail must follow the active rotating signal instead of always showing the Now-state detail."
);

assertContains(
  "gmfn_backend/app/services/daily_insight_service.py",
  /"action_prompt": "Review the last three related records in \{module\}\."[\s\S]*?"action_reason": _market_wisdom_action_reason\(entry\)[\s\S]*?"reason": _market_wisdom_action_reason\(entry\)/,
  "Every reviewed Market Wisdom action must carry a plain-language reason through the public and mentorship contracts."
);

assertContains(
  "frontend/src/lib/marketWisdom.ts",
  /marketWisdomSourceLine[\s\S]*?replace\(\/\^source context:[\s\S]*?actionReason[\s\S]*?marketWisdomSourceLine\(attribution\)/,
  "Frontend Market Wisdom must avoid duplicated source labels and retain the backend action reason."
);

assertContains(
  "frontend/src/pages/DashboardPage.tsx",
  /const selectedLessonStep[\s\S]*?const guideStep[\s\S]*?const nowStep[\s\S]*?const capabilityStep[\s\S]*?nextStep: selectedLessonStep[\s\S]*?nextStep: guideStep[\s\S]*?nextStep: nowStep[\s\S]*?nextStep: capabilityStep[\s\S]*?<strong>Next practical step:<\/strong>[\s\S]*?<strong>Why:<\/strong>/,
  "The existing five-reading card must show a contextual practical step and reason instead of copying one action across unrelated readings."
);

assertContains(
  "frontend/src/pages/DashboardPage.tsx",
  /marketWisdomCapabilityNextStep = safeStr\([\s\S]*?decisionGuideLine[\s\S]*?marketWisdomCapabilityNextStepReason = safeStr\([\s\S]*?whyItMatters/,
  "GSN capability readings must use their own approved decision guide and reason."
);

assertContains(
  "gmfn_backend/app/services/daily_insight_service.py",
  /MW-ROOTS-WEST-AFRICA[\s\S]*?MW-REGION-EAST-AFRICA[\s\S]*?MW-REGION-SOUTH-ASIA[\s\S]*?MW-REGION-JAPAN[\s\S]*?MW-ECON-INFORMATION-GAP[\s\S]*?MW-ECON-BEHAVIOUR[\s\S]*?MW-ECON-OPPORTUNITY-COST[\s\S]*?MW-GSN-MOTIVATION-SMALL-FINISH/,
  "The reviewed base must include rooted, regional, contemporary economic, and short motivational guidance."
);

assertContains(
  "gmfn_backend/app/services/daily_insight_service.py",
  /REVIEWED_CONTEXT_WISDOM_WEEKDAYS_UTC = frozenset\(\{1, 3, 6\}\)[\s\S]*?_select_reviewed_context_wisdom_entry[\s\S]*?Today's reading brings a reviewed regional, economic, or practical lesson into GSN\./,
  "Reviewed context lessons must have a bounded visible cadence and truthful selection explanation."
);

assertContains(
  "frontend/src/pages/DashboardPage.tsx",
  /debugId="dashboard\.market-wisdom\.open-focus-commitments"[\s\S]*?openDashboardRoute\([\s\S]*?`\$\{DASHBOARD_TARGETS\.DASHBOARD\}#focus-commitments`[\s\S]*?Open Focus Commitments/,
  "Market Wisdom Commitment Builder action must stay scoped to Dashboard Focus Commitments."
);

assertContains(
  "frontend/src/pages/DashboardPage.tsx",
  /setMarketWisdomCommerceSignal\([\s\S]*?\(res as any\)\?\.commerce_signal[\s\S]*?const marketWisdomCommerceActionRoute[\s\S]*?startsWith\("\/app\/"\)[\s\S]*?marketWisdomCommerceHeadline[\s\S]*?<DashboardCommerceAnalyticsCard[\s\S]*?evidenceCounts=\{marketWisdomCommerceSignal\?\.evidence_counts\}[\s\S]*?actionLabel=\{marketWisdomCommerceActionLabel\}[\s\S]*?actionRoute=\{marketWisdomCommerceActionRoute\}/,
  "The approved commerce handoff must consume only the server signal, reuse the Now reading, validate the app route, and pass the real evidence into one contextual analytics card."
);

assertContains(
  "frontend/src/components/dashboard/DashboardCommerceAnalyticsCard.tsx",
  /shop_visits_7d[\s\S]*?product_opens_7d[\s\S]*?spotlight_shop_clicks_7d[\s\S]*?contact_taps_7d[\s\S]*?data-dashboard-shop-analytics="real-commerce-signal"[\s\S]*?Recorded attention, not sales\.[\s\S]*?debugId="dashboard\.market-wisdom\.open-commerce-action"[\s\S]*?onOpenRoute\(event, actionRoute\)/,
  "Dashboard Shop Analytics must render only the existing owner commerce evidence, preserve its boundary, and keep the server-selected action route."
);

assertNotContains(
  "frontend/src/pages/DashboardPage.tsx",
  /debugId="dashboard\.market-wisdom\.(?!(?:open-focus-commitments|open-commerce-action))[^"]+"/g,
  "Frozen Market Wisdom must not gain route actions beyond the approved Focus Commitments and commerce handoffs without an intentional audit update."
);

assertNotContains(
  "frontend/src/components/dashboard/DashboardCommerceAnalyticsCard.tsx",
  /debugId="dashboard\.market-wisdom\.(?!(?:open-commerce-action))[^"]+"/g,
  "The compact Shop Analytics card must keep exactly the approved commerce handoff action."
);
assertNotContains(
  "frontend/src/lib/marketWisdom.ts",
  /proof|guarantee|credit approval|release instruction|automatic approval/i,
  "Market Wisdom copy must not imply proof, guarantees, credit approval, release instruction, or automatic approval."
);

if (findings.length > 0) {
  console.error("Market Wisdom contract audit failed:");
  for (const finding of findings) {
    console.error(
      `- ${finding.file}:${finding.line} ${finding.message}\n  ${finding.text}`
    );
  }
  process.exit(1);
}

console.log(
  "Market Wisdom contract audit passed: backend source, bounded commerce mentorship, exact-exposure feedback, five-signal capability display, and approved action scope are caged."
);
