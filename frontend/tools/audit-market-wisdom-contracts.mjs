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
  /setMarketWisdomMentorshipContext[\s\S]*?const legacyLesson = useMemo[\s\S]*?marketWisdomMentorshipLesson[\s\S]*?activeWisdom as any\)\?\.explanation[\s\S]*?marketWisdomMentorshipAction[\s\S]*?<DashboardMarketWisdomFeedback[\s\S]*?onSubmit=\{submitMarketWisdomFeedback\}/,
  "Dashboard must build one visible lesson from the selected governed title, main idea, explanation and action, while keeping bounded feedback attached to the exact exposure."
);

assertContains(
  "frontend/src/components/dashboard/DashboardMarketWisdomFeedback.tsx",
  /data-dashboard-market-wisdom-feedback="optional"[\s\S]*?Was this lesson useful\?[\s\S]*?not a public like count[\s\S]*?dashboard\.market-wisdom\.feedback\.helpful[\s\S]*?Choose a different response/,
  "Legacy feedback must expose one simple Useful choice, keep other responses secondary, and explain that feedback is private guidance selection rather than a public like count."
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
  /MARKET_WISDOM_STATUSES[\s\S]*?"review_required"[\s\S]*?MARKET_WISDOM_SOURCE_TYPES[\s\S]*?"cultural_tradition"[\s\S]*?"faith_tradition"[\s\S]*?"gsn_activity"[\s\S]*?"named_source"[\s\S]*?"research_field"[\s\S]*?"general_practical_wisdom"[\s\S]*?def get_daily_market_wisdom\(db: Optional\[Session\] = None\) -> Dict\[str, Any\]:[\s\S]*?"date":[\s\S]*?"text":[\s\S]*?"source"/,
  "Backend Legacy service must preserve Market Wisdom compatibility fields while enforcing governed statuses and all approved source streams."
);

assertContains(
  "gmfn_backend/app/services/daily_insight_service.py",
  /LEGACY_DEPARTMENTS[\s\S]*?Business & Enterprise[\s\S]*?Economics & Finance[\s\S]*?Leadership & Management[\s\S]*?Psychology & Personal Growth[\s\S]*?Community, Society & Values[\s\S]*?LEGACY_SOURCE_STREAMS[\s\S]*?def _legacy_structure[\s\S]*?"product_name": "Legacy"[\s\S]*?"tagline": "Bridging the Gap"[\s\S]*?"legacy_structure": _legacy_structure\(entry\)/,
  "Legacy must expose the five approved departments and source streams without a database migration."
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
  /trusted_seed = _safe_str\(payload\.get\("generation_method"\)\) == "seeded_governed_library"[\s\S]*?if \(similar_entries or mentor_review_reasons\) and suggested_status == "approved" and not trusted_seed/,
  "Curated governed seed entries must still pass exact/prohibited validation while avoiding accidental similarity or mentor-language demotion."
);

assertContains(
  "gmfn_backend/app/services/daily_insight_service.py",
  /seed_payloads_by_id = \{[\s\S]*?_sync_governed_seed_copy\(entry, seed_payloads_by_id\[entry\.public_id\]\)[\s\S]*?missing_seed_payloads = \[[\s\S]*?if not missing_seed_payloads and updated_count == 0:[\s\S]*?seeded\["generation_reason"\] = "Curated governed Legacy mentor library\."/,
  "Market Wisdom seeding must add missing curated entries and refresh only older versioned governed seed copy."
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
  "frontend/src/lib/legacyTaxonomy.ts",
  /LEGACY_DEPARTMENTS[\s\S]*?business-enterprise[\s\S]*?economics-finance[\s\S]*?leadership-management[\s\S]*?psychology-personal-growth[\s\S]*?community-society-values[\s\S]*?LEGACY_SOURCE_STREAMS[\s\S]*?gsn-activity[\s\S]*?practical-knowledge[\s\S]*?research-knowledge[\s\S]*?cultural-wisdom[\s\S]*?faith-wisdom[\s\S]*?legacyStructureForWisdom/,
  "Frontend Legacy fallback classification must mirror the five approved departments and source streams."
);

assertContains(
  "frontend/src/lib/marketWisdom.ts",
  /function buildPreferredCategories\([\s\S]*?!hasGmfnId[\s\S]*?pendingRequests > 0[\s\S]*?unread > 3[\s\S]*?trustTone === "red" \|\| trustTone === "yellow"[\s\S]*?hasSpotlight[\s\S]*?hour >= 5/,
  "Smart Market Wisdom must stay weighted by identity, support pressure, unread activity, trust pressure, Spotlight, and time of day."
);

assertContains(
  "frontend/src/pages/DashboardPage.tsx",
  /const day = new Date\(\)\.toISOString\(\)\.slice\(0, 10\);[\s\S]*?const backendWisdom = marketWisdomPairFromDailyInsight\(insight\);[\s\S]*?const locked = legacyLessonLockRef\.current[\s\S]*?if \(backendWisdom\)[\s\S]*?locked\?\.day === day && locked\.backend[\s\S]*?setActiveWisdom\(backendWisdom\)[\s\S]*?if \(locked\?\.day === day\) return;[\s\S]*?const fallback = getSmartMarketWisdomPair\(\{[\s\S]*?unread: notices\.filter\(\(n\) => !n\?\.is_read\)\.length[\s\S]*?previousId: locked\?\.id[\s\S]*?setActiveWisdom\(fallback\)/,
  "Dashboard must prefer one backend-governed Legacy lesson for the day while keeping a stable smart local fallback. Spotlight remains owned by Shop Control."
);

assertContains(
  "frontend/src/pages/DashboardPage.tsx",
  /useEffect\(\(\) => \{[\s\S]*?let alive = true;[\s\S]*?getDailyInsight\(\)[\s\S]*?marketWisdomPairFromDailyInsight\(insightRes\)[\s\S]*?setInsight\(insightRes\)[\s\S]*?return \(\) => \{[\s\S]*?alive = false;[\s\S]*?\};[\s\S]*?\}, \[\]\);/,
  "Dashboard daily Market Wisdom must load independently from heavier authenticated startup reads."
);

assertContains(
  "frontend/src/pages/DashboardPage.tsx",
  /const marketWisdomSignals = useMemo\([\s\S]*?key: "market"[\s\S]*?label: "Lesson"[\s\S]*?key: "gsn"[\s\S]*?label: "GSN connection"[\s\S]*?key: "guide"[\s\S]*?label: "Mentor's guide"[\s\S]*?key: "now"[\s\S]*?label: "Try this now"[\s\S]*?key: "capability"[\s\S]*?label: "GSN in practice"[\s\S]*?const legacyLesson = useMemo/,
  "Legacy must keep the five approved mentoring roles as internal composition rather than five competing rotating messages."
);

assertContains(
  "frontend/src/pages/DashboardPage.tsx",
  /data-dashboard-legacy-identity="learning-and-mentorship"[\s\S]*?dashboardLegacyLearning[\s\S]*?>Legacy<\/div>[\s\S]*?activeLegacyStructure\.department\.name[\s\S]*?Bridging the Gap[\s\S]*?legacyLesson\.title[\s\S]*?Today's lesson[\s\S]*?data-dashboard-legacy-message="one-coherent-lesson"[\s\S]*?data-dashboard-legacy-summary="visible"[\s\S]*?legacyLesson\.mainIdea[\s\S]*?data-dashboard-legacy-action="visible"[\s\S]*?Try this today:[\s\S]*?legacyLesson\.action[\s\S]*?debugId="dashboard\.market-wisdom\.listen"[\s\S]*?borderLeft: "13px solid #07548F"[\s\S]*?\[8, 14, 22, 16, 26, 18, 12, 20, 10\][\s\S]*?data-dashboard-legacy-details="closed-by-default"[\s\S]*?Open explanation and tools[\s\S]*?data-dashboard-legacy-secondary="collapsed"[\s\S]*?In simple words:[\s\S]*?Why this helps:[\s\S]*?How GSN helps:[\s\S]*?Audio setting[\s\S]*?Share this lesson/,
  "Dashboard Legacy must keep the approved visible order of title, one unified takeaway/action/audio teaching panel and one closed drawer for explanation, reasons, voice, sharing and practice."
);

assertContains(
  "frontend/src/pages/DashboardPage.tsx",
  /dashboardLegacyDestination[\s\S]*?dashboard-legacy-bridging-same-owner-v2\.webp[\s\S]*?dashboardLegacyLearning[\s\S]*?dashboardLegacyTakeawayLight[\s\S]*?dashboardLegacyTarget[\s\S]*?data-dashboard-legacy-shell="single-boundary"[\s\S]*?data-dashboard-legacy-edge="focus-disciplined"[\s\S]*?rgba\(83,211,244,0\.88\)[\s\S]*?0 0 16px rgba\(31,197,239,0\.46\)[\s\S]*?0 0 44px rgba\(215,181,90,0\.16\)[\s\S]*?data-dashboard-legacy-neon-rim="visible"[\s\S]*?2px solid rgba\(89,218,247,0\.84\)[\s\S]*?linear-gradient\(90deg, #123E70 0%, #1A78B6 42%, #78CDE8 70%, #D7B55A 100%\)[\s\S]*?data-dashboard-legacy-hero="learning-library"[\s\S]*?<img[\s\S]*?dashboardLegacyDestination[\s\S]*?same woman grows from selling at a small market table[\s\S]*?data-dashboard-legacy-identity="learning-and-mentorship"[\s\S]*?dashboardLegacyLearning[\s\S]*?data-dashboard-legacy-reading="beginner-first"[\s\S]*?data-dashboard-legacy-summary="visible"[\s\S]*?dashboardLegacyTakeawayLight[\s\S]*?data-dashboard-legacy-action="visible"[\s\S]*?dashboardLegacyTarget[\s\S]*?debugId="dashboard\.market-wisdom\.listen"/,
  "Dashboard Legacy must keep one crisp Focus-disciplined outer boundary with a visible restrained static cyan-and-gold neon rim, the approved same-owner bridge-journey hero and one unified books-and-light takeaway, target action and real-audio teaching panel."
);

assertContains(
  "gmfn_backend/app/services/daily_insight_service.py",
  /LEGACY_MENTOR_VISIBLE_FIELDS[\s\S]*?MARKET_WISDOM_SEED_COPY_VERSION = 3[\s\S]*?Give the Buyer the Missing Facts[\s\S]*?A buyer feels safer when the seller explains the item clearly\.[\s\S]*?_sync_governed_seed_copy[\s\S]*?beginner_mentor_copy/,
  "All governed Legacy seeds must use beginner mentor copy and refresh older stored seed versions without a migration."
);

assertContains(
  "gmfn_backend/app/services/daily_insight_service.py",
  /LEGACY_THINK_APPLY_MOVE_CHALLENGES[\s\S]*?LEGACY_THINK_APPLY_CATEGORY_CHALLENGES[\s\S]*?LEGACY_THINK_APPLY_ENTRY_CHALLENGES[\s\S]*?def _legacy_think_apply[\s\S]*?"evaluation_available": False[\s\S]*?"think_apply": _legacy_think_apply\(entry\)/,
  "Every Legacy mentorship package must include one deterministic real-life Think & Apply challenge without claiming live evaluation."
);

assertContains(
  "frontend/src/components/dashboard/DashboardLegacyThinkApply.tsx",
  /data-dashboard-legacy-think-apply="one-scenario-question"[\s\S]*?Try the lesson with a real example[\s\S]*?What the mentor would point out:[\s\S]*?data-dashboard-legacy-reasoning-draft="local-only"[\s\S]*?Copy or share my answer[\s\S]*?does not send, save, or grade/,
  "Legacy practice must keep one real-life question, a local-only answer, an explicit user-chosen share action and an honest no-save/no-grade boundary."
);

assertNotContains(
  "frontend/src/components/dashboard/DashboardLegacyThinkApply.tsx",
  /fetch\(|httpJson|sendMarketWisdom|evaluate.*reasoning/gi,
  "Legacy must not silently add a provider call or pretend to evaluate reasoning before approval."
);
assertContains(
  "gmfn_backend/app/services/daily_insight_service.py",
  /"action_prompt": "Open \{module\} and check the last three times this happened\."[\s\S]*?"action_reason": _market_wisdom_action_reason\(entry\)[\s\S]*?"reason": _market_wisdom_action_reason\(entry\)/,
  "Every reviewed Market Wisdom action must carry a plain-language reason through the public and mentorship contracts."
);

assertContains(
  "frontend/src/lib/marketWisdom.ts",
  /marketWisdomSourceLine[\s\S]*?replace\(\/\^source context:[\s\S]*?actionReason[\s\S]*?marketWisdomSourceLine\(attribution\)/,
  "Frontend Market Wisdom must avoid duplicated source labels and retain the backend action reason."
);

assertContains(
  "frontend/src/pages/DashboardPage.tsx",
  /const legacyLesson = useMemo[\s\S]*?const mainIdea =[\s\S]*?activeWisdom as any\)\?\.explanation[\s\S]*?businessApplication[\s\S]*?const action =[\s\S]*?const reason =[\s\S]*?const challengeScenario =[\s\S]*?mentorExplanation[\s\S]*?const challengeQuestion =[\s\S]*?const audioSections =[\s\S]*?The takeaway is:[\s\S]*?Let us use a real situation[\s\S]*?experienced mentor would point out[\s\S]*?In your business:[\s\S]*?Try this today:[\s\S]*?Why this helps:[\s\S]*?One caution:[\s\S]*?Here is the question[\s\S]*?const transcript = audioSections\.join/,
  "The single Legacy transcript must teach through a real situation, mentor explanation, business application, action, caution and the final learner question."
);

assertContains(
  "frontend/src/pages/DashboardPage.tsx",
  /legacyVoiceUserSelectedRef[\s\S]*?isLegacyNigerianEnglishVoice[\s\S]*?isLegacyMentorStyleVoice[\s\S]*?legacyHasNigerianEnglishVoice[\s\S]*?legacyHasMentorStyleVoice[\s\S]*?legacySpeechRunRef\.current \+= 1[\s\S]*?const speakSection = \(index: number\): void[\s\S]*?SpeechSynthesisUtterance\(section\)[\s\S]*?utterance\.rate = 0\.92[\s\S]*?utterance\.volume = 1[\s\S]*?isLegacyMentorStyleVoice\(selectedVoice\) \? 0\.94 : 0\.98[\s\S]*?speakSection\(index \+ 1\)[\s\S]*?window\.speechSynthesis\.speak\(utterance\)[\s\S]*?speakSection\(0\)[\s\S]*?Full lesson and real-life question[\s\S]*?device provides neither Nigerian English/,
  "Legacy audio must read one device-voice section at a time through the final question, use headroom and a clarity-safe pitch, prefer Nigerian English, then a plausibly mentor-style installed voice, while stating truthfully that the device controls the actual age and sound."
);

assertNotContains(
  "frontend/src/pages/DashboardPage.tsx",
  /shaping (?:the current|this) reading|current reading is being shaped|MARKET_WISDOM_ROTATION_MS|marketWisdomSignalIndex/g,
  "Legacy must not use computer-like context language or rapidly rotate the visible lesson."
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
  /const legacyPractice = useMemo[\s\S]*?Use this in Marketplace[\s\S]*?marketWisdomGoalChoiceSupported \? \([\s\S]*?debugId="dashboard\.market-wisdom\.open-focus-commitments"[\s\S]*?focus-commitments[\s\S]*?debugId="dashboard\.market-wisdom\.use-in-gsn"/,
  "Legacy must route the practical action to the relevant existing GSN surface, preserving the explicit Focus Commitments action when the governed lesson supports it."
);

assertContains(
  "frontend/src/pages/DashboardPage.tsx",
  /async function shareLegacyLesson\(\)[\s\S]*?publicShopSocialPreviewUrl\(\{ gmfnId \}\)[\s\S]*?Click the shop card to open Products & Services\.[\s\S]*?GSN Legacy: \$\{legacyLesson\.title\}[\s\S]*?Today's message: \$\{legacyLesson\.mainIdea\}[\s\S]*?Try this today: \$\{legacyLesson\.action\}[\s\S]*?const fallbackShareText = \[[\s\S]*?Click here to open Products & Services:[\s\S]*?shopProductsLink[\s\S]*?text: shareText[\s\S]*?url: shopProductsLink[\s\S]*?const copyText = fallbackShareText[\s\S]*?Your Shop link was not added because your GSN ID is not ready/,
  "Legacy native sharing must send one preview URL through the URL field, keep raw URLs out of the message text, and retain one openable fallback link only for copy or direct WhatsApp fallback."
);

assertNotContains(
  "frontend/src/pages/DashboardPage.tsx",
  /const shareText = \[[\s\S]{0,180}?shopProductsLink\s*,/,
  "Legacy native share text must not repeat the shop URL that is already supplied through navigator.share URL."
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
  /debugId="dashboard\.market-wisdom\.(?!(?:listen|open-lesson|share|use-in-gsn|open-focus-commitments|feedback|open-commerce-action|open-decision-case|reveal-decision-outcome))[^\"]+"/g,
  "Legacy must not gain route actions beyond approved audio, closed lesson disclosure, value-first share, relevant GSN practice, feedback and commerce handoffs without an intentional audit update."
);

assertNotContains(
  "frontend/src/components/dashboard/DashboardCommerceAnalyticsCard.tsx",
  /debugId="dashboard\.market-wisdom\.(?!(?:open-commerce-action))[^"]+"/g,
  "The compact Shop Analytics card must keep exactly the approved commerce handoff action."
);
assertNotContains(
  "frontend/src/lib/marketWisdom.ts",
  /["'](?:proof|guarantee|credit approval|release instruction|automatic approval)["']/i,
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
  "Legacy contract audit passed: beginner mentor copy, one daily lesson, Think & Apply, exact transcript audio, bounded commerce mentorship, feedback, and approved action scope are caged."
);
