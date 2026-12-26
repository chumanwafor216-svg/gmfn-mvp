/* global console, process */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const toolDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(toolDir, "..", "..");
const findings = [];

function read(relativePath) {
  return readFileSync(join(repoRoot, relativePath), "utf8");
}

function assertContains(file, pattern, message) {
  const text = read(file);
  if (!pattern.test(text)) {
    findings.push({
      file,
      line: 1,
      message,
      text: "Expected pattern was not found.",
    });
  }
}

function assertLineNotContains(file, pattern, message) {
  const text = read(file);
  const lines = text.split(/\r?\n/);

  lines.forEach((line, index) => {
    if (pattern.test(line)) {
      findings.push({
        file,
        line: index + 1,
        message,
        text: line.trim(),
      });
    }
  });
}

function assertNotContains(file, pattern, message) {
  const text = read(file);
  if (pattern.test(text)) {
    findings.push({
      file,
      line: 1,
      message,
      text: "Forbidden pattern was found.",
    });
  }
}

assertContains(
  "gmfn_backend/app/api/routes/marketplace.py",
  /if shop is not None:[\s\S]*?if priority_mode != SPOTLIGHT_PAID and visibility_scope == "direct_communities":[\s\S]*?target_clan_ids = \[[\s\S]*?_get_active_spotlight_clan_ids_for_user\([\s\S]*?user_id=int\(current_user\.id\)[\s\S]*?if _shop_is_visible_in_clan\(db, shop=shop, clan_id=int\(clan_id\)\)/,
  "Free shop Spotlight must target every active community where the one-shop owner is visible, not only the shop's original or selected community."
);

assertContains(
  "gmfn_backend/app/api/routes/marketplace.py",
  /FREE_SPOTLIGHT_DAILY_LIMIT_PER_AUTHOR = 1[\s\S]*?def _count_free_spotlight_runs_for_author_today\([\s\S]*?MarketplaceBroadcast\.author_user_id == int\(author_user_id\)[\s\S]*?MarketplaceBroadcast\.priority_mode != SPOTLIGHT_PAID[\s\S]*?MarketplaceBroadcast\.created_at >= start[\s\S]*?MarketplaceBroadcast\.created_at < end/,
  "Free Spotlight quota must be checked by global member identity per UTC day, not by per-community capacity."
);

assertContains(
  "gmfn_backend/app/api/routes/marketplace.py",
  /daily_free_spotlight_count = _count_free_spotlight_runs_for_author_today\([\s\S]*?author_user_id=int\(current_user\.id\)[\s\S]*?if daily_free_spotlight_count >= FREE_SPOTLIGHT_DAILY_LIMIT_PER_AUTHOR:[\s\S]*?Your free Spotlight for today has already been used/,
  "Free Spotlight publish must block a second same-day run for the same global member identity."
);

assertContains(
  "gmfn_backend/app/api/routes/marketplace.py",
  /def _count_active_spotlights_for_clan\([\s\S]*?MarketplaceBroadcast\.priority_mode != SPOTLIGHT_PAID[\s\S]*?\.count\(\)/,
  "Free community quota must ignore paid Spotlight and repost rows."
);

assertContains(
  "gmfn_backend/app/api/routes/marketplace.py",
  /def _count_active_paid_spotlights_for_shop\([\s\S]*?MarketplaceBroadcast\.priority_mode == SPOTLIGHT_PAID[\s\S]*?MarketplaceBroadcast\.visibility_scope != "marketplace_repost"[\s\S]*?\.count\(\)/,
  "Network Repost must not count as an active direct paid Subscription Spotlight for the same shop."
);

assertNotContains(
  "frontend/src/pages/DashboardPage.tsx",
  /getMarketplaceBroadcasts|activeSpotlight|buildSpotlightRotationQueue|SPOTLIGHT_PILOT_REFRESH_MS|SPOTLIGHT_PILOT_ROTATION_MS|synthetic-spotlight|dashboard\.spotlight\./,
  "Dashboard must not fetch, rotate, render, or synthesize Spotlight now that Spotlight belongs to the Shop ecosystem."
);
assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /const currentLiveSpotlightIsPaid =[\s\S]*?currentActiveSpotlight\?\.priority_mode[\s\S]*?const replacingHeldContent =[\s\S]*?!replacingHeldContent[\s\S]*?spotlightPriorityMode !== "paid"[\s\S]*?currentActiveSpotlight[\s\S]*?!currentLiveSpotlightIsPaid[\s\S]*?take down the live Spotlight first[\s\S]*?return;/,
  "Shop Control must stop free Spotlight replacement attempts before uploading media when a free Spotlight is already live."
);
assertLineNotContains(
  "frontend/src/pages/DashboardPage.tsx",
  /getMarketplaceBroadcasts\(\{[^}]*clan_id:\s*selectedClanId/,
  "Dashboard must not reintroduce selected-community Spotlight feed fetches."
);

assertContains(
  "frontend/src/pages/shopControl/ShopControlSpotlightWorkflow.tsx",
  /const liveImageUrl = resolveSpotlightMediaSrc\([\s\S]*?currentActiveSpotlight\?\.image_url[\s\S]*?currentActiveSpotlight\?\.source_product_image_url[\s\S]*?const liveVideoUrl = resolveSpotlightMediaSrc\([\s\S]*?currentActiveSpotlight\?\.video_url[\s\S]*?currentActiveSpotlight\?\.source_product_video_url[\s\S]*?data-spotlight-owner-frame="rich-live"[\s\S]*?<SpotlightMediaFrame[\s\S]*?imageUrl=\{liveImageUrl\}[\s\S]*?videoUrl=\{liveVideoUrl\}[\s\S]*?audioUnlockLabel="Sound on"[\s\S]*?debugId="shop-control\.spotlight\.live\.preview-shop"[\s\S]*?debugId="shop-control\.spotlight\.live\.correct"[\s\S]*?debugId="shop-control\.spotlight\.live\.take-down"/,
  "Shop Control must own the rich owner-facing live Spotlight frame with media, sound control, public shop preview, correction, and take-down."
);

assertContains(
  "frontend/src/pages/shopControl/ShopControlSpotlightWorkflow.tsx",
  /function resolveSpotlightMediaSrc\([\s\S]*?publicApiOrigin\(\)[\s\S]*?const resolvedPreviewImageUrl = resolveSpotlightMediaSrc\(spotlightImagePreviewUrl\)[\s\S]*?const resolvedPreviewVideoUrl = resolveSpotlightMediaSrc\(spotlightVideoPreviewUrl\)[\s\S]*?imageUrl=\{resolvedPreviewImageUrl\}[\s\S]*?videoUrl=\{resolvedPreviewVideoUrl\}/,
  "Shop Control Spotlight media must resolve backend /uploads URLs before rendering live and preview frames."
);
assertLineNotContains(
  "frontend/src/pages/DashboardPage.tsx",
  /\["Marketplace", spotlightMarketplaceName\]|\["Shop", spotlightShopName\]/,
  "Dashboard must not restore visible Spotlight Marketplace/Shop source fact tiles."
);

assertNotContains(
  "frontend/src/pages/CommunityHomePage.tsx",
  /getMarketplaceBroadcasts|ActiveCommunitySpotlight|SpotlightMediaFrame|SPOTLIGHT_PILOT_REFRESH_MS|SPOTLIGHT_PILOT_ROTATION_MS|activeCommunitySpotlight/,
  "Community Home must not fetch, rotate, or render live Spotlight data now that Spotlight ownership lives in Shop."
);

assertContains(
  "frontend/src/pages/ShopGalleryPage.tsx",
  /import \{[\s\S]*?getMarketplaceBroadcasts,[\s\S]*?getMarketplaceShopSpotlightStatus,[\s\S]*?\} from "\.\.\/lib\/api";/,
  "Public Shop must import both the visitor feed and the authenticated owner status read."
);

assertContains(
  "frontend/src/pages/ShopGalleryPage.tsx",
  /function applyPublicShop\([\s\S]*?ownerInspection\?: OwnerSpotlightInspection \| null[\s\S]*?ownerInspectionOccurrenceKey[\s\S]*?ownerInspectionCanEnterRotation[\s\S]*?spotlightConsumedOwnerInspectionKeysRef\.current\.has[\s\S]*?const spotlightRequestFailed = viewerSpotlightRows === undefined[\s\S]*?const viewerBroadcasts = spotlightRequestFailed[\s\S]*?const spotlightBroadcasts = ownerSpotlightInspectionMode[\s\S]*?ownerInspectionCanEnterRotation \? ownerInspectionBroadcast : null[\s\S]*?\.\.\.viewerBroadcasts/,
  "Public Shop must merge the authenticated non-delivery owner item with the governed viewer feed instead of replacing other members' Spotlights."
);

assertContains(
  "frontend/src/pages/ShopGalleryPage.tsx",
  /function loadPublicShopSpotlightPresentationCycle\([\s\S]*?existingCycle\?\.promise[\s\S]*?getPublicShopSpotlightOpportunity\(\s*cleanedGmfnId,\s*requestId,\s*0\s*\)[\s\S]*?publicShopSpotlightCycleIsAuthoritative/,
  "Signed-in Public Shop Spotlight must use one guarded canonical presentation selector per request cycle."
);

assertContains(
  "frontend/src/pages/ShopGalleryPage.tsx",
  /async function loadViewerSpotlightRows\(cleanedGmfnId: string\)[\s\S]*?if \(!getAccessToken\(\)\) return null;[\s\S]*?loadPublicShopSpotlightPresentationCycle\(\s*cleanedGmfnId\s*\)[\s\S]*?const res = await getMarketplaceBroadcasts\(\{[\s\S]*?clan_id: null,[\s\S]*?active_only: true,[\s\S]*?limit: 24,[\s\S]*?\}\)/,
  "Signed-in Public Shop Spotlight must request the guarded canonical opportunity selector first and keep the all-active-communities broadcast feed as the legacy fallback."
);

assertContains(
  "gmfn_backend/app/api/routes/marketplace.py",
  /def get_shop_spotlight_status\([\s\S]*?Only the shop owner can view Spotlight status[\s\S]*?owner_campaign = \([\s\S]*?SpotlightCampaign\.owner_user_id == int\(shop\.owner_user_id\)[\s\S]*?owner_spotlight_item = _broadcast_out[\s\S]*?"counts_as_delivery": False[\s\S]*?"counts_as_exposure": False/,
  "Owner Spotlight inspection must remain owner-authenticated, direct, status-aware, and explicitly outside delivery/exposure accounting."
);

assertContains(
  "frontend/src/pages/ShopGalleryPage.tsx",
  /const ownerShopAnalyticsPath = routeWithCommunity\([\s\S]*?APP_ROUTES\.SHOP_ME[\s\S]*?OWNER_SHOP_HASHES\.summary/,
  "Public Shop owner analytics shortcut must route to the Shop Control summary hash."
);

assertContains(
  "frontend/src/pages/ShopGalleryPage.tsx",
  /const shopOptionsOwner = signedInOwnsShop \|\| shopFollowState\.isOwner;[\s\S]*?shopOptionsOwner \? \([\s\S]*?<StableCtaLink[\s\S]*?to=\{ownerShopAnalyticsPath\}[\s\S]*?debugId="shop-gallery\.owner\.shop-analytics"/,
  "Public Shop owner analytics shortcut must remain hidden unless the signed-in viewer is the shop owner."
);
assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /label="Followers"[\s\S]*?value=\{shopFollowerCount\}[\s\S]*?Notification audience/,
  "Shop Control analytics must keep follower count visible as a notification audience metric."
);

assertContains(
  "gmfn_backend/app/api/routes/marketplace_analytics.py",
  /"followers": \{[\s\S]*?"follower_count": follower_count[\s\S]*?"boundary_label": "Followers are repeat audience, not buyers or payment evidence\."/,
  "Shop owner analytics API must expose follower count with truthful boundary wording."
);
assertContains(
  "gmfn_backend/app/api/routes/marketplace_analytics.py",
  /def _opportunity_engine_summary\([\s\S]*?"label": "DemandBox"[\s\S]*?"aggregator_ready": True[\s\S]*?"output_cards": output_cards[\s\S]*?"capture_checklist": capture_checklist[\s\S]*?"review_cadence": review_cadence[\s\S]*?"boundary_label": "Computed owner analytics only\. This is not a saved reviewed report/,
  "Shop owner analytics API must expose an owner-only Opportunity Engine computed summary without returning planning-only scaffolding or claiming saved reviewed report, external context, billing, or sales proof."
);
assertLineNotContains(
  "gmfn_backend/app/api/routes/marketplace_analytics.py",
  /"field_coverage":|"advanced_lanes": advanced_lanes|"feature_touchpoints": feature_touchpoints|"commercial_checkpoints": commercial_checkpoints|"access_model": access_model|"report_readiness": report_readiness|"claim_ladder": claim_ladder/,
  "Shop owner analytics API must not return internal Opportunity Engine planning scaffolding."
);
assertContains(
  "gmfn_backend/app/api/routes/marketplace_analytics.py",
  /output_cards = \[[\s\S]*?"lens": "Signals"[\s\S]*?"lens": "Market"[\s\S]*?"lens": "Trust and risk"[\s\S]*?"human_review": "Owner reviews before acting or publishing\."[\s\S]*?"output_cards": output_cards/,
  "Shop owner analytics API must expose deterministic Opportunity Engine output cards using the reviewed output-card contract."
);
assertContains(
  "gmfn_backend/app/api/routes/marketplace_analytics.py",
  /unit_economics_readiness = \{[\s\S]*?"unit_economics_readiness": unit_economics_readiness/,
  "Shop owner analytics API must keep unit-economics readiness bounded without claiming true business return metrics."
);
assertContains(
  "gmfn_backend/app/api/routes/marketplace_analytics.py",
  /measurement_plan = \[[\s\S]*?"step": "Capture promotion effort"[\s\S]*?"metric": "Promotion-cost input"[\s\S]*?"step": "Connect value outcomes"[\s\S]*?"metric": "Repeat-value input"[\s\S]*?"step": "Review sample quality"[\s\S]*?not a business model[\s\S]*?"measurement_plan": measurement_plan/,
  "Shop owner analytics API must expose a promotion and repeat-value plan before claiming real business return metrics."
);
assertContains(
  "gmfn_backend/app/api/routes/marketplace_analytics.py",
  /experiment_plan = \[[\s\S]*?"title": "One-offer clarity test"[\s\S]*?"metric": "Product opens to contact taps"[\s\S]*?"title": "DemandBox fit check"[\s\S]*?"title": "Protected outcome close-loop"[\s\S]*?"title": "Cost note discipline"[\s\S]*?not accounting[\s\S]*?"experiment_plan": experiment_plan/,
  "Shop owner analytics API must expose small experiment plans without claiming guaranteed demand or ROI."
);
assertContains(
  "gmfn_backend/app/api/routes/marketplace_analytics.py",
  /capture_checklist = \[[\s\S]*?"category": "Promotion cost"[\s\S]*?cash spend[\s\S]*?not free[\s\S]*?"category": "Serious contact"[\s\S]*?not a buyer[\s\S]*?"category": "Repeat value"[\s\S]*?long-term value[\s\S]*?"capture_checklist": capture_checklist/,
  "Shop owner analytics API must expose evidence capture tasks before claiming return calculation, repeat value, or retention are measurable."
);
assertContains(
  "gmfn_backend/app/api/routes/marketplace_analytics.py",
  /review_cadence = \[[\s\S]*?"cadence": "Every shop push"[\s\S]*?Do not call views efficient[\s\S]*?"cadence": "7-day review"[\s\S]*?One week is a learning window[\s\S]*?"cadence": "30-day review"[\s\S]*?Estimate return patterns only[\s\S]*?"cadence": "90-day review"[\s\S]*?forecast or guarantee[\s\S]*?"review_cadence": review_cadence/,
  "Shop owner analytics API must expose experiment review cadence before upgrading return-pattern or demand claims."
);
assertContains(
  "gmfn_backend/app/api/routes/marketplace_analytics.py",
  /evidence_ledger = \[[\s\S]*?"source": "Marketplace and Shop Diary"[\s\S]*?"source": "DemandBox"[\s\S]*?"source": "TrustPassport, TrustSlip, Trust Graph"[\s\S]*?"source": "External context"[\s\S]*?"status": "Blocked"[\s\S]*?"evidence_ledger": evidence_ledger/,
  "Shop owner analytics API must expose the Opportunity Engine evidence ledger without wiring private trust or external context prematurely."
);
assertContains(
  "frontend/src/lib/shopAnalyticsWisdom.ts",
  /spotlightSeen === 0 \|\| spotlightSeen < 5 \|\| spotlightIsFresh[\s\S]*?diagnosisCode: "GATHERING_DATA"[\s\S]*?headline: "distribution is still low; conversion cannot yet be judged\."/,
  "Shop Market Intelligence must treat fresh or tiny-sample spotlight data as gathering data, not product failure."
);

assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /Market Intelligence[\s\S]*?Observation:[\s\S]*?Reading:[\s\S]*?Recheck:[\s\S]*?Why this advice\?/,
  "Shop Control analytics must show explainable Market Intelligence inside the owner analytics board."
);
assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /Evidence dashboard[\s\S]*?Opportunity flow[\s\S]*?Context coverage[\s\S]*?Review windows[\s\S]*?Opportunity lenses[\s\S]*?Opportunity reading[\s\S]*?Business return readiness[\s\S]*?Promotion and outcome plan[\s\S]*?Evidence capture checklist[\s\S]*?Experiment review cadence[\s\S]*?Current evidence snapshot[\s\S]*?Reviewed signal cards[\s\S]*?Small experiment plan/,
  "Shop Control Advanced Analytics must keep the owner-facing evidence, review, and experiment surface."
);
assertLineNotContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /Forecast windows|shop-control\.opportunity-engine\.(field-map|advanced-lanes|feature-touchpoints|commercial-checkpoints|access-model|report-readiness|claim-ladder|build-gaps)|Build gaps before full engine|Total GSN field map|Commercial readiness checkpoints|Free vs paid access model|Saved report readiness|Claim ladder/,
  "Shop Control Advanced Analytics must not expose internal Opportunity Engine scaffolding on the owner screen."
);
assertLineNotContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /AI interpretation|CAC\/LTV|Customer acquisition cost|Lifetime value|customer acquisition cost|lifetime value|Effort\/repeat|Promotion effort|Repeat value|repeat-value/,
  "Shop Control Opportunity Engine must not expose AI-interpretation or CAC/LTV modelling language in this pilot slice."
);
assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /function opportunityPilotPattern\(parts: string\[\]\): RegExp \{[\s\S]*?parts\.join\(""\)[\s\S]*?function opportunityPilotText\(value: unknown\): string \{[\s\S]*?opportunityPilotPattern\(\["CAC", "\\\\\/", "LTV"\]\)[\s\S]*?opportunityPilotList[\s\S]*?opportunityPilotRow[\s\S]*?backendUnitEconomicsReadiness[\s\S]*?opportunityPilotText\(firstTruthy\(backendUnitEconomicsReadiness\.summary/,
  "Shop Control must sanitize older backend Opportunity Engine wording before rendering the pilot screen."
);
assertLineNotContains(
  "frontend/src/lib/shopAnalyticsWisdom.ts",
  /AI interpretation|CAC\/LTV|Customer acquisition cost|Lifetime value|customer acquisition cost|lifetime value|Effort\/repeat|Promotion effort|Repeat value|repeat-value/,
  "Shared shop analytics wisdom must not reintroduce removed pilot Opportunity Engine labels."
);
assertContains(
  "frontend/src/lib/shopAnalyticsWisdom.ts",
  /export type OpportunityEngineFieldMapItem[\s\S]*?export function buildShopOpportunityEngineFieldMap[\s\S]*?Marketplace and Shop Diary[\s\S]*?DemandBox[\s\S]*?TrustPassport and TrustSlip[\s\S]*?People interaction[\s\S]*?Finance, support, and outside context/,
  "Shop Opportunity Engine field map must describe the total GSN operating field without becoming a separate screen."
);
assertContains(
  "frontend/src/lib/shopAnalyticsWisdom.ts",
  /export type OpportunityEngineWisdomSnapshot[\s\S]*?export function buildShopOpportunityEngineWisdomSnapshot[\s\S]*?Market Wisdom snapshot[\s\S]*?Snapshot only\. It is not an automatic decision/,
  "Shop Opportunity Engine must expose a reviewed wisdom snapshot contract without claiming automatic decisions or sales proof."
);
assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /buildShopOpportunityEngineWisdomSnapshot\([\s\S]*?opportunityEngineWisdomSnapshot\.title[\s\S]*?review before publishing[\s\S]*?opportunityEngineWisdomSnapshot\.boundary/,
  "Shop Control analytics must render the Opportunity Engine snapshot feed inside Advanced Analytics, not the frozen dashboard Market Wisdom UI."
);
assertContains(
  "frontend/src/lib/shopAnalyticsWisdom.ts",
  /export type OpportunityEngineUnitEconomicsReadiness[\s\S]*?export function buildShopOpportunityEngineUnitEconomicsReadiness[\s\S]*?Business return readiness[\s\S]*?Readiness only\. This is not a return calculation, profit claim, or investor-grade business economics yet\./,
  "Shop Opportunity Engine must expose business return readiness without claiming true business return metrics."
);
assertContains(
  "frontend/src/lib/shopAnalyticsWisdom.ts",
  /export type OpportunityEngineLensRow[\s\S]*?export function buildShopOpportunityEngineLensRows[\s\S]*?Economic demand[\s\S]*?Social movement[\s\S]*?Trust and safety[\s\S]*?Governance and outside context[\s\S]*?No political, health, legal, or external-market conclusion/,
  "Shop Opportunity Engine must expose local analysis lenses while blocking unwired external-context overclaims."
);
assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /buildShopOpportunityEngineUnitEconomicsReadiness[\s\S]*?Business return readiness[\s\S]*?Promotion trail[\s\S]*?Outcome trail[\s\S]*?shop-control\.opportunity-engine\.unit-economics[\s\S]*?Business return evidence[\s\S]*?opportunityEngineUnitEconomicsReadiness\.boundary/,
  "Shop Control must render business return readiness inside Advanced Analytics without claiming the ratio is calculated."
);
assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /unit_economics_readiness\?:[\s\S]*?backendUnitEconomicsReadiness = shopAttentionSummary\?\.opportunity_engine\?\.unit_economics_readiness[\s\S]*?localOpportunityEngineUnitEconomicsReadiness[\s\S]*?current_evidence[\s\S]*?missing_evidence[\s\S]*?opportunityEngineUnitEconomicsReadiness\.boundary/,
  "Shop Control must sanitize backend readiness wording while keeping the local readiness fallback."
);
assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /measurement_plan\?: Array[\s\S]*?opportunityEngineMeasurementPlanRows[\s\S]*?shop-control\.opportunity-engine\.measurement-plan[\s\S]*?Promotion and outcome plan[\s\S]*?Owner action:[\s\S]*?This is preparation, not a final return calculation\./,
  "Shop Control must render the backend promotion and outcome plan as a collapsed detail."
);
assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /experiment_plan\?: Array[\s\S]*?opportunityEngineExperimentPlanRows[\s\S]*?shop-control\.opportunity-engine\.experiment-plan[\s\S]*?Small experiment plan[\s\S]*?Hypothesis:[\s\S]*?Stop rule:[\s\S]*?This is a test, not a guarantee\./,
  "Shop Control must render backend Opportunity Engine experiments as collapsed measurable tests, not broad advice."
);
assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /capture_checklist\?: Array[\s\S]*?opportunityEngineCaptureChecklistRows[\s\S]*?shop-control\.opportunity-engine\.capture-checklist[\s\S]*?Evidence capture checklist[\s\S]*?Capture now:[\s\S]*?Later source:[\s\S]*?Capture discipline is not proof of business return or future outcome\./,
  "Shop Control must render the evidence capture checklist as an Advanced Analytics detail without claiming business-return proof."
);
assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /review_cadence\?: Array[\s\S]*?opportunityEngineReviewCadenceRows[\s\S]*?shop-control\.opportunity-engine\.review-cadence[\s\S]*?Experiment review cadence[\s\S]*?Review now:[\s\S]*?Evidence required:[\s\S]*?Upgrade rule:[\s\S]*?Review cadence is not business-return proof or a forecast\./,
  "Shop Control must render the experiment review cadence without claiming business-return proof or a forecast."
);
assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /evidence_ledger\?: Array[\s\S]*?opportunityEngineEvidenceLedgerRows[\s\S]*?shop-control\.opportunity-engine\.evidence-ledger[\s\S]*?Evidence ledger[\s\S]*?privacy_boundary/,
  "Shop Control must render the backend Opportunity Engine evidence ledger as a collapsed detail."
);
assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /opportunity_engine\?:[\s\S]*?aggregator_ready\?: boolean[\s\S]*?output_cards\?: Array[\s\S]*?shopAttentionSummary\?\.opportunity_engine\?\.snapshot[\s\S]*?shopAttentionSummary\.opportunity_engine\.boundary_label/,
  "Shop Control must type and render the backend Opportunity Engine owner-summary snapshot when present."
);
assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /opportunityEngineBackendOutputCards[\s\S]*?shop-control\.opportunity-engine\.output-cards[\s\S]*?Reviewed signal cards[\s\S]*?Signal:[\s\S]*?Evidence:[\s\S]*?Reading:[\s\S]*?Opportunity:[\s\S]*?Risk:[\s\S]*?Time horizon:[\s\S]*?Owner reviews before acting or publishing\./,
  "Shop Control must render Opportunity Engine output cards as collapsed reviewed evidence cards without backend wording."
);
assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /buildShopOpportunityEngineLensRows\([\s\S]*?Opportunity lenses[\s\S]*?local GSN reading[\s\S]*?opportunityEngineLensRows\.map[\s\S]*?item\.boundary/,
  "Shop Control analytics must render Opportunity Engine lenses inside the existing Advanced Analytics panel."
);
assertContains(
  "frontend/src/lib/shopAnalyticsWisdom.ts",
  /export type ShopOpportunityEngineSignalTile[\s\S]*?export function buildShopOpportunityEngineSignalTiles[\s\S]*?Shop and Marketplace[\s\S]*?Spotlight attention[\s\S]*?DemandBox[\s\S]*?Wider trust[\s\S]*?outside-context signals stay blocked/,
  "Shop Opportunity Engine signal readiness tiles must live in shared analytics logic and keep total-GSN next-wiring boundaries."
);
assertContains(
  "frontend/src/lib/shopAnalyticsWisdom.ts",
  /export type OpportunityEngineGuidanceRow[\s\S]*?export function buildShopOpportunityEngineGuidanceRows[\s\S]*?DemandBox[\s\S]*?TrustPassport[\s\S]*?TrustSlip[\s\S]*?Use this as guidance, not certainty/,
  "Shop Opportunity Engine guidance must live in shared analytics logic and keep cautious DemandBox, TrustPassport, and TrustSlip boundaries."
);
assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /Opportunity Engine[\s\S]*?Advanced Analytics \/ Market Intelligence[\s\S]*?shop-control\.opportunity-engine\.panel\.\$\{panel\.key\}[\s\S]*?Economic overview[\s\S]*?Evidence dashboard[\s\S]*?Opportunity flow[\s\S]*?Context coverage[\s\S]*?Opportunity reading[\s\S]*?may change as evidence changes/,
  "Shop Control analytics must render the compact Opportunity Engine lane selector and reading inside the existing Market Intelligence lane."
);
assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /recordMarketplaceAttentionEvent[\s\S]*?"recommendation_actioned"[\s\S]*?shop_market_intelligence[\s\S]*?shop-control\.market-intelligence\.actioned[\s\S]*?Mark tried[\s\S]*?Advice action trail[\s\S]*?\{recommendationActionBoundary\}/,
  "Shop Control Market Intelligence must record owner advice actions through the existing attention-event engine with a truthful boundary."
);

assertContains(
  "frontend/src/lib/shopAnalyticsWisdom.ts",
  /buildAttentionSpineSummary[\s\S]*?buildShopMarketIntelligenceSignal[\s\S]*?source: "market_wisdom"[\s\S]*?engine: "attention_spine_configured_market_intelligence"/,
  "Shop Market Intelligence must reuse the shared Attention Spine signal engine instead of duplicating a separate priority engine."
);
assertContains(
  "frontend/src/lib/shopAnalyticsWisdom.ts",
  /CONTACTS_NOT_PROTECTED[\s\S]*?TRADE_RECORD_PRESSURE[\s\S]*?OUTCOME_EVIDENCE_BUILDING[\s\S]*?tradeRecords\?: number \| null[\s\S]*?Protected Trade is the existing evidence engine/,
  "Shop Market Intelligence must read protected trade outcome metrics without creating a sales or conversion engine."
);
assertContains(
  "frontend/src/lib/shopAnalyticsWisdom.ts",
  /export type ShopSellerHelper[\s\S]*?whatIsHappening: string[\s\S]*?whyItMatters: string[\s\S]*?tryFirst: string[\s\S]*?reassurance: string[\s\S]*?export function buildShopSellerHelper[\s\S]*?SHOP_SETUP_GAP[\s\S]*?LOW_EXPOSURE[\s\S]*?LOW_CONTACT_INTENT[\s\S]*?STRONG_MOMENTUM[\s\S]*?Small data should make you patient, not discouraged/,
  "Shop Market Intelligence must translate analytics into a plain small-seller helper without adding a coaching engine."
);

assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /buildShopSellerHelper\(shopAnalyticsWisdom\)[\s\S]*?Your next step[\s\S]*?debugId="shop-control\.market-intelligence\.primary-action"[\s\S]*?Small Seller Helper[\s\S]*?What is happening[\s\S]*?Why it matters[\s\S]*?Try first/,
  "Shop Control Market Intelligence must show one routed next step before the deeper small-seller helper and evidence."
);

assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /buildShopAnalyticsWisdom\([\s\S]*?tradeRecords: tradeOutcomeRecords7Days[\s\S]*?releasedTradeRecords: tradeOutcomeReleasedRecords[\s\S]*?unresolvedTradeRecords: tradeOutcomeUnresolvedRecords/,
  "Shop Control must feed protected trade outcome counts into the existing Market Intelligence helper."
);

assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /marketIntelligencePrimaryAction = useMemo\([\s\S]*?SHOP_SETUP_GAP[\s\S]*?routes\.shopAssets[\s\S]*?LOW_EXPOSURE[\s\S]*?routes\.freeSpotlight[\s\S]*?LOW_CONTACT_INTENT[\s\S]*?routes\.shopDetails[\s\S]*?CONTACTS_NOT_PROTECTED[\s\S]*?routes\.tradeEvidence[\s\S]*?STRONG_MOMENTUM[\s\S]*?routes\.shopGallery[\s\S]*?debugId="shop-control\.market-intelligence\.primary-action"/,
  "Shop Control Market Intelligence must route each diagnosis to an existing shop, spotlight, gallery, or trade-evidence lane."
);
assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /buildShopMarketIntelligenceSummary\([\s\S]*?shopAnalyticsWisdom[\s\S]*?OWNER_SHOP_HASHES\.summary[\s\S]*?Market reading: \{shopMarketIntelligenceSummary\.headline\}/,
  "Shop Control must consume the configured shared-engine Market Intelligence summary."
);

assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /listMarketplaceRequests\([\s\S]*?status: "open"[\s\S]*?mine_only: false[\s\S]*?limit: 12/,
  "Shop Control Market Intelligence must read DemandBox records from the existing marketplace request lane."
);

assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /direct request, not community-wide demand[\s\S]*?Community Needs[\s\S]*?not buyer proof, sales proof, or automatic product matching[\s\S]*?to=\{routes\.askCommunity\}[\s\S]*?shop-control\.market-intelligence\.ask-community[\s\S]*?to=\{routes\.demandBox\}[\s\S]*?shop-control\.market-intelligence\.demand-box/,
  "Shop Control Community Needs must route to DemandBox while avoiding buyer, sales, or community-wide demand claims."
);

assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /SHOP_DEMAND_CONTEXT_STOP_WORDS[\s\S]*?SHOP_SENSITIVE_DEMAND_TERMS[\s\S]*?DIRECT_DEMAND_MATCH[\s\S]*?INSUFFICIENT_EVIDENCE[\s\S]*?buildShopCommunityNeedOpportunities[\s\S]*?one request, not a trend[\s\S]*?sensitive or support-related request/,
  "Shop Control Community Needs must reuse DemandBox records, label individual requests, and filter sensitive needs from commercial opportunity guidance."
);
assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /askCommunity: appendRouteQueryParam[\s\S]*?routeTarget\([\s\S]*?"demandBox"[\s\S]*?"shop-control\.route\.ask-community"[\s\S]*?"mode"[\s\S]*?"ask_community"/,
  "Shop Control Ask Community must route into DemandBox question mode, while reusing the existing market need pulse engine."
);
assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /SHOP_ANALYTICS_PANELS[\s\S]*?key: "key-metrics"[\s\S]*?key: "view-contact"[\s\S]*?key: "visitor-activity"[\s\S]*?key: "trade-outcomes"[\s\S]*?key: "traffic-sources"[\s\S]*?key: "market-intelligence"[\s\S]*?activeAnalyticsPanel[\s\S]*?shop-control\.analytics-panel\.\$\{panel\.key\}/,
  "Shop Analytics must expose six compact section buttons instead of dumping every analytics board at once."
);

assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /Open one analytics section at a time[\s\S]*?display: activeAnalyticsPanel === "key-metrics"[\s\S]*?display: activeAnalyticsPanel === "view-contact"[\s\S]*?display: activeAnalyticsPanel === "visitor-activity"[\s\S]*?display: activeAnalyticsPanel === "trade-outcomes"[\s\S]*?display: activeAnalyticsPanel === "traffic-sources"[\s\S]*?display: activeAnalyticsPanel === "market-intelligence"/,
  "Shop Analytics sections must stay independently collapsible so phone users read one block at a time."
);

assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /shopAnalyticsMetricLabelStyle[\s\S]*?label\.length > 8[\s\S]*?overflowWrap: "normal"[\s\S]*?wordBreak: "keep-all"[\s\S]*?hyphens: "none"[\s\S]*?<div style=\{shopAnalyticsMetricLabelStyle\(label\)\}>\{label\}<\/div>/,
  "Shop Analytics metric card labels must stay readable on narrow phones without character-by-character word breaks."
);

assertContains(
  "frontend/src/pages/MarketplacePage.tsx",
  /routeAskMarketPulse[\s\S]*?ask_market[\s\S]*?market_need_pulse[\s\S]*?marketplace-official-board[\s\S]*?setMarketplaceNoticeModalMode\("market_need_pulse"\)[\s\S]*?setMarketplaceNoticeModalOpen\(true\)/,
  "Marketplace must open the existing Community Notice composer in market need pulse mode from the governed routeback."
);

assertContains(
  "gmfn_backend/app/api/routes/community_notices.py",
  /NOTICE_MODE_MARKET_NEED_PULSE[\s\S]*?CommunityNoticeIn[\s\S]*?notice_mode: Literal\["notice", "market_need_pulse"\][\s\S]*?availability_enabled = bool\(payload\.availability_enabled\) or is_market_need_pulse[\s\S]*?COMMUNITY_NOTICE_EVENT[\s\S]*?market_need_pulse[\s\S]*?market_need_pulse_response/,
  "Market need pulses must reuse Community Notice posting and availability-response engines, not a new demand engine."
);

assertContains(
  "gmfn_backend/app/api/routes/marketplace_analytics.py",
  /ProtectedTradeRecord[\s\S]*?def _protected_trade_outcome_summary\([\s\S]*?protected_trade_records linked by shop_id or seller_user_id within the last 7 days\.[\s\S]*?trade_outcomes = _protected_trade_outcome_summary[\s\S]*?"trade_outcomes": trade_outcomes/,
  "Shop owner analytics API must summarize protected trade outcome records through the existing Protected Trade engine."
);

assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /trade_outcomes\?:[\s\S]*?tradeOutcomeRecords7Days[\s\S]*?label="Trade records"[\s\S]*?Recorded trade outcomes[\s\S]*?Protected trade evidence linked to this shop or seller\.[\s\S]*?\{tradeOutcomeBoundary\}/,
  "Shop Control analytics must show protected trade outcome context with a truthful evidence-only boundary."
);

assertContains(
  "gmfn_backend/tests/test_marketplace_public_shop.py",
  /protected_trade_records[\s\S]*?trade_outcomes = body\["trade_outcomes"\][\s\S]*?released_records"\] == 1[\s\S]*?not automatic sales/,
  "Backend analytics tests must lock protected trade outcome counts and boundaries."
);
assertContains(
  "gmfn_backend/app/api/routes/marketplace_analytics.py",
  /def _source_breakdown_summary\([\s\S]*?MarketplaceAttentionEvent\.source[\s\S]*?MarketplaceAttentionEvent\.event_type[\s\S]*?event_type\.notin_\([\s\S]*?EVENT_SHARE_ACTION[\s\S]*?EVENT_RECOMMENDATION_ACTIONED[\s\S]*?Source counts show where attention was recorded, not who bought or paid\.[\s\S]*?"source_breakdown": _source_breakdown_summary/,
  "Shop owner analytics API must summarize existing attention-event sources without creating a duplicate traffic engine."
);

assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /source_breakdown\?: ShopAttentionSourceBreakdown\[\][\s\S]*?attentionSourceBreakdownRows[\s\S]*?Traffic sources[\s\S]*?Source counts show where attention was recorded, not who bought or paid\./,
  "Shop Control analytics must show attention source breakdown with the truthful buyer-proof boundary."
);

assertContains(
  "gmfn_backend/tests/test_marketplace_public_shop.py",
  /source_breakdown = body\["source_breakdown"\][\s\S]*?source_rows\["public_shop"\]\["shop_visits"\] == 1[\s\S]*?source_rows\["public_shop_spotlight"\]\["spotlight_impressions"\] == 1[\s\S]*?not who bought/,
  "Backend tests must lock shop, spotlight, product, and contact source breakdown counts."
);
assertContains(
  "gmfn_backend/app/api/routes/marketplace_analytics.py",
  /SHOP_FOLLOWER_NOTICE_KINDS[\s\S]*?def _shop_follower_notice_summary[\s\S]*?"follower_notifications": _shop_follower_notice_summary/,
  "Shop owner analytics API must summarize follower notices from the existing notification engine."
);

assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /follower_notifications\?:[\s\S]*?followerNotices7Days[\s\S]*?followerNoticeBoundary[\s\S]*?not views, purchases, or push-delivery proof[\s\S]*?label="Follower notices"[\s\S]*?Follower notice trail[\s\S]*?\{followerNoticeBoundary\}/,
  "Shop Control analytics must show follower notice counts with the push-delivery truth boundary."
);

assertContains(
  "gmfn_backend/tests/test_marketplace_public_shop.py",
  /follower_notifications = body\["follower_notifications"\][\s\S]*?last_7_days"\] == 1[\s\S]*?year_to_date"\] == 1[\s\S]*?not views/,
  "Backend analytics tests must lock follower notice distribution counts and boundaries."
);
assertContains(
  "gmfn_backend/app/api/routes/marketplace.py",
  /def _shop_notice_action_url[\s\S]*?gsn_source=shop_follower_notice[\s\S]*?gsn_notice=\{quote[\s\S]*?attributed_action_url = _shop_notice_action_url/,
  "Shop follower notice links must carry existing attention-engine attribution tags."
);

assertContains(
  "gmfn_backend/app/api/routes/marketplace_analytics.py",
  /def _follower_notification_response_summary[\s\S]*?gsn_source"\) != "shop_follower_notice"[\s\S]*?"follower_notification_response": _follower_notification_response_summary/,
  "Shop owner analytics API must summarize follower notice click-back response through source_path attribution."
);

assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /follower_notification_response\?:[\s\S]*?followerNoticeResponseVisitors[\s\S]*?not buyer, payment, delivery, push-display, or sales proof[\s\S]*?label="Notice visits"[\s\S]*?Follower notice response/,
  "Shop Control analytics must show follower notice response separately from notice distribution."
);

assertContains(
  "gmfn_backend/tests/test_marketplace_public_shop.py",
  /gsn_source=shop_follower_notice[\s\S]*?follower_response = body\["follower_notification_response"\][\s\S]*?shop_visits"\] == 1[\s\S]*?product_opens"\] == 1[\s\S]*?gsn_source=shop_follower_notice/,
  "Backend analytics tests must lock follower notice attribution tags and click-back response counts."
);
assertContains(
  "gmfn_backend/app/api/routes/marketplace_analytics.py",
  /EVENT_SHARE_ACTION = "share_action"[\s\S]*?EVENT_RECOMMENDATION_ACTIONED = "recommendation_actioned"[\s\S]*?def _share_action_summary[\s\S]*?event_type=share_action[\s\S]*?def _recommendation_action_summary[\s\S]*?event_type=recommendation_actioned[\s\S]*?def _share_response_summary[\s\S]*?source_path includes share attribution parameters[\s\S]*?recommendation_actions = _recommendation_action_summary[\s\S]*?"share_actions": _share_action_summary[\s\S]*?"share_response": _share_response_summary[\s\S]*?"recommendation_actions": recommendation_actions/,
  "Shop owner analytics API must summarize tracked share attempts and owner advice actions through the existing attention-event engine."
);

assertContains(
  "frontend/src/lib/api.ts",
  /recordMarketplaceAttentionEvent[\s\S]*?\| "share_action"[\s\S]*?\| "recommendation_actioned"/,
  "Frontend API typing must allow share_action and recommendation_actioned attention events."
);

assertContains(
  "frontend/src/pages/ShopGalleryPage.tsx",
  /appendShopShareAttribution[\s\S]*?gsn_share[\s\S]*?trackShopShareAction[\s\S]*?"share_action"[\s\S]*?"share_shop"[\s\S]*?share_product/,
  "Public Shop share and copy actions must add campaign attribution and record share attempts without creating a duplicate analytics engine."
);

assertContains(
  "frontend/src/pages/ShopControlPage.tsx",
  /share_actions\?:[\s\S]*?share_response\?:[\s\S]*?recommendation_actions\?:[\s\S]*?shareActions7Days[\s\S]*?shareResponseVisits[\s\S]*?recommendationActions7Days[\s\S]*?label="Shared links"[\s\S]*?Share action trail[\s\S]*?Share response[\s\S]*?Advice action trail/,
  "Shop Control analytics must show share attempts with the recipient-open truth boundary."
);

assertContains(
  "gmfn_backend/tests/test_marketplace_public_shop.py",
  /"event_type": "share_action"[\s\S]*?gsn_share=copy_shop_link[\s\S]*?"event_type": "recommendation_actioned"[\s\S]*?recommendation_actions = body\["recommendation_actions"\][\s\S]*?Opened DemandBox[\s\S]*?"shop_gallery_share" not in source_rows[\s\S]*?"shop_market_intelligence" not in source_rows/,
  "Backend analytics tests must lock share attribution, recommendation action logging, and boundary wording."
);
assertContains(
  "gmfn_backend/tests/test_marketplace_public_shop.py",
  /opportunity_engine = body\["opportunity_engine"\][\s\S]*?opportunity_engine\["aggregator_ready"\] is True[\s\S]*?internal_only_keys = \{[\s\S]*?"field_coverage"[\s\S]*?assert internal_only_keys\.isdisjoint\(opportunity_engine\.keys\(\)\)[\s\S]*?opportunity_engine\["signal_groups"\]\[2\]\["label"\] == "DemandBox"[\s\S]*?len\(opportunity_engine\["output_cards"\]\) == 3[\s\S]*?"must not be presented as market size"[\s\S]*?unit_economics = opportunity_engine\["unit_economics_readiness"\][\s\S]*?"not a return calculation"[\s\S]*?measurement_plan = opportunity_engine\["measurement_plan"\][\s\S]*?"Capture promotion effort"[\s\S]*?"Mark repeat value"[\s\S]*?experiment_plan = opportunity_engine\["experiment_plan"\][\s\S]*?"One-offer clarity test"[\s\S]*?"Cost note discipline"[\s\S]*?capture_checklist = opportunity_engine\["capture_checklist"\][\s\S]*?"Promotion cost"[\s\S]*?"Serious contact"[\s\S]*?"Repeat value"[\s\S]*?review_cadence = opportunity_engine\["review_cadence"\][\s\S]*?"Every shop push"[\s\S]*?"7-day review"[\s\S]*?"30-day review"[\s\S]*?"90-day review"[\s\S]*?ledger_rows = opportunity_engine\["evidence_ledger"\][\s\S]*?"External context"[\s\S]*?"Blocked"[\s\S]*?"not a saved reviewed report"/,
  "Backend analytics tests must lock the Opportunity Engine computed-summary boundary."
);
assertContains(
  "gmfn_backend/app/api/routes/marketplace.py",
  /dispatch_web_push_for_notifications[\s\S]*?def _notify_shop_followers\([\s\S]*?-> list\[Notification\][\s\S]*?action_label="Open post"[\s\S]*?dispatch_web_push_for_notifications\(db, follower_notification_rows\)/,
  "Shop follower notices must reuse the existing web-push batch dispatcher and route followers directly to the posted item."
);

assertContains(
  "gmfn_backend/app/services/web_push_service.py",
  /"marketplace\.shop\.broadcast_created"[\s\S]*?"marketplace\.shop\.product_created"[\s\S]*?"marketplace\.shop\.product_updated"[\s\S]*?"marketplace\.shop\.spotlight_created"/,
  "Web Push allow-list must include shop follower product, update, broadcast, and spotlight notices."
);

assertContains(
  "gmfn_backend/tests/test_marketplace_public_shop.py",
  /pushed_batches[\s\S]*?dispatch_web_push_for_notifications[\s\S]*?Visible Follow Shop posted Follower Rice[\s\S]*?"action_label": "Open post"/,
  "Backend tests must lock follower Action Inbox notices and the post-commit web-push dispatch call."
);

assertContains(
  "gmfn_backend/tests/test_web_push_notifications.py",
  /test_shop_follower_notifications_are_web_push_allowed[\s\S]*?marketplace\.shop\.product_created[\s\S]*?marketplace\.shop\.spotlight_created/,
  "Web Push tests must lock shop follower notice kinds as allowed push notifications."
);
assertContains(
  "gmfn_backend/tests/test_marketplace_public_shop.py",
  /test_shop_spotlight_publish_targets_all_eligible_owner_communities[\s\S]*?assert body\["propagated_count"\] == 2[\s\S]*?assert body\["item"\]\["source_product_title"\] == "Fresh spotlight"[\s\S]*?assert body\["item"\]\["source_product_description"\] == "Available today for delivery"[\s\S]*?assert body\["item"\]\["source_product_category"\] == "Spotlight update"[\s\S]*?assert \[int\(row\[0\]\) for row in rows\] == \[1, 2\]/,
  "Backend tests must lock one-shop Spotlight placement and visible product information across all eligible owner communities."
);

assertContains(
  "gmfn_backend/tests/test_marketplace_public_shop.py",
  /test_shop_spotlight_publish_ignores_community_capacity_but_blocks_second_daily_free_run[\s\S]*?assert body\["propagated_clan_ids"\] == \[1, 2\][\s\S]*?assert body\["free_spotlight_daily_limit_per_author"\] == 1[\s\S]*?Second free spotlight[\s\S]*?assert second_res\.status_code == 400/,
  "Backend tests must lock pilot fairness: community fullness no longer blocks the first free run, but same-day second free runs are blocked per identity."
);

assertContains(
  "gmfn_backend/tests/test_marketplace_public_shop.py",
  /test_network_repost_does_not_block_direct_subscription_spotlight[\s\S]*?"visibility_scope"[\s\S]*?"marketplace_repost"[\s\S]*?active_paid_spotlights[\s\S]*?== 0[\s\S]*?can_publish_paid_spotlight[\s\S]*?is True[\s\S]*?"Direct paid spotlight"/,
  "Backend tests must lock Network Repost and direct paid Subscription Spotlight as separate paid lanes."
);

assertContains(
  "gmfn_backend/app/api/routes/marketplace.py",
  /SPOTLIGHT_STANDARD_ROTATION_WEIGHT = 1[\s\S]*?SPOTLIGHT_PAID_ROTATION_WEIGHT = 3[\s\S]*?def _spotlight_rotation_weight[\s\S]*?"rotation_weight": _spotlight_rotation_weight\(item\)[\s\S]*?priority_rank = case\([\s\S]*?MarketplaceBroadcast\.priority_mode == SPOTLIGHT_PAID/,
  "Backend Spotlight feed must keep explicit paid rotation metadata and paid-first active ordering."
);

assertContains(
  "frontend/src/lib/spotlightPilot.ts",
  /SPOTLIGHT_PILOT_ROTATION_MS = 12000[\s\S]*?SPOTLIGHT_PREMIUM_MAX_VIDEO_SECONDS = 12[\s\S]*?SPOTLIGHT_PAID_ROTATION_WEIGHT = 3[\s\S]*?function spotlightRotationWeight[\s\S]*?export function buildSpotlightRotationQueue/,
  "Frontend Spotlight pilot controls must keep ten-second media rotation and the shared paid rotation queue helper."
);

assertNotContains(
  "frontend/src/pages/DashboardPage.tsx",
  /buildSpotlightRotationQueue|spotlightRotationWeight|setSpotlights\(/,
  "Dashboard must not keep Spotlight rotation state after the ownership transfer."
);
assertContains(
  "frontend/src/pages/ShopGalleryPage.tsx",
  /rotationWeight\?: number[\s\S]*?dedupePublicShopSpotlightRows[\s\S]*?seenCanonicalCampaignIds[\s\S]*?ownerInspectionCanEnterRotation[\s\S]*?const ownerInspectionSpotlight =[\s\S]*?ownerSpotlightInspectionMode[\s\S]*?ownerInspectionCanEnterRotation[\s\S]*?const viewerRotationBroadcasts = normalizedBroadcasts\.filter[\s\S]*?const rotationBroadcasts = ownerSpotlightPreviewAuthorized[\s\S]*?\? ownerInspectionSpotlight[\s\S]*?\? \[ownerInspectionSpotlight\][\s\S]*?: \[\][\s\S]*?: ownerInspectionSpotlight[\s\S]*?\? \[ownerInspectionSpotlight, \.\.\.orderedViewerRotationBroadcasts\][\s\S]*?: orderedViewerRotationBroadcasts[\s\S]*?setCommunitySpotlights\(rotationBroadcasts\)[\s\S]*?spotlightConsumedOwnerInspectionKeysRef\.current\.add/,
  "Canonical Public Shop rows must be campaign-deduped and single-occurrence while ordinary owner inspection and explicit Preview remain intact."
);

assertContains(
  "frontend/src/pages/ShopGalleryPage.tsx",
  /const canRequestCanonicalPresentation =[\s\S]*?!ownerSpotlightPreviewAuthorized[\s\S]*?viewerSpotlightRows = await loadViewerSpotlightRowsWithFeedback\([\s\S]*?cleanedGmfnId[\s\S]*?miniSpotlightIsOwnerInspection[\s\S]*?qualifySpotlightPresentation/,
  "An ordinary owner must request and qualify other members' governed presentations, while the owner's own inspection item remains excluded."
);

assertContains(
  "gmfn_backend/tests/test_marketplace_public_shop.py",
  /test_marketplace_broadcast_feed_prioritizes_paid_rotation_metadata[\s\S]*?assert \[item\["id"\] for item in items\] == \[2, 1\][\s\S]*?SPOTLIGHT_PAID_ROTATION_WEIGHT/,
  "Backend tests must lock paid-first Spotlight ordering and rotation metadata."
);
if (findings.length > 0) {
  console.error("Spotlight system feed audit failed:");
  for (const finding of findings) {
    console.error(
      `- ${finding.file}:${finding.line} ${finding.message}\n  ${finding.text}`
    );
  }
  process.exit(1);
}

console.log(
  "Spotlight system feed audit passed: shop-owned placement, daily identity quota, paid/repost separation, Dashboard absence, and Public Shop visitor parity are caged."
);
