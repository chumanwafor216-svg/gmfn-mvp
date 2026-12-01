/* global console, process */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const marketplaceFile = "src/pages/MarketplacePage.tsx";
const marketplaceMembersFile = "src/pages/marketplace/MarketplaceMembersSection.tsx";
const marketplaceToolsFile = "src/pages/marketplace/MarketplaceToolsSection.tsx";
const marketplaceTradeEvidenceFile = "src/pages/marketplace/MarketplaceTradeEvidenceSection.tsx";
const demandBoxFile = "src/pages/DemandBoxPage.tsx";
const packageFile = "package.json";
const protocolFile = "../docs/GUIDED_WORK_SURFACE_PROTOCOL.md";
const marketplacePageSource = readFileSync(join(frontendRoot, marketplaceFile), "utf8");
const marketplaceMembersSource = readFileSync(join(frontendRoot, marketplaceMembersFile), "utf8");
const marketplaceToolsSource = readFileSync(join(frontendRoot, marketplaceToolsFile), "utf8");
const marketplaceTradeEvidenceSource = readFileSync(join(frontendRoot, marketplaceTradeEvidenceFile), "utf8");
const demandBoxSource = readFileSync(join(frontendRoot, demandBoxFile), "utf8");
const packageSource = readFileSync(join(frontendRoot, packageFile), "utf8");
const protocolSource = readFileSync(join(frontendRoot, protocolFile), "utf8");
const marketplaceSource = marketplacePageSource
  .replace(/<MarketplaceToolsSection\b[\s\S]*?\n\s*\/>/, marketplaceToolsSource)
  .replace(/<MarketplaceTradeEvidenceSection\b[\s\S]*?\n\s*\/>/, marketplaceTradeEvidenceSource);
const findings = [];

function lineAt(source, index) {
  return source.slice(0, index).split(/\r?\n/).length;
}

function addFinding(file, source, index, message, text = "Expected pattern was not found.") {
  findings.push({
    file,
    line: index >= 0 ? lineAt(source, index) : 1,
    message,
    text: text.replace(/\s+/g, " ").slice(0, 260),
  });
}

function assertContains(file, source, pattern, message) {
  if (pattern.test(source)) return;
  addFinding(file, source, -1, message);
}

function assertNotContains(file, source, pattern, message) {
  let match;
  while ((match = pattern.exec(source))) {
    addFinding(file, source, match.index, message, match[0]);
  }
}

const emojiPattern = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu;
let emojiMatch;
while ((emojiMatch = emojiPattern.exec(marketplaceSource))) {
  addFinding(
    marketplaceFile,
    marketplaceSource,
    emojiMatch.index,
    "Marketplace page must not use emoji-style marks for core marketplace lanes.",
    emojiMatch[0]
  );
}

[
  "pool",
  "rosca",
  "trade",
  "support",
  "links",
  "notice",
  "spark",
  "trust",
  "demand",
].forEach((name) => {
  assertContains(
    marketplaceFile,
    marketplaceSource,
    new RegExp(`${name}: "[^"]+"`),
    `MarketplaceGlyph must map ${name} to a deterministic 3D GSN icon.`
  );
});

assertContains(
  marketplaceFile,
  marketplaceSource,
  /import \{ GsnLegacyIcon, type GsnIconName \} from "\.\.\/components\/GsnLegacyIcon";[\s\S]*?MARKETPLACE_GLYPH_ICON_MAP[\s\S]*?satisfies Record<MarketplaceGlyphName, GsnIconName>[\s\S]*?function MarketplaceGlyph[\s\S]*?<GsnLegacyIcon/,
  "MarketplaceGlyph must render through the shared 3D GSN icon adapter."
);

assertContains(
  marketplaceFile,
  marketplaceSource,
  /const MARKETPLACE_GLYPH_ICON_MAP = \{[\s\S]*?bank: "financeInstitution"[\s\S]*?chart: "financeInstitution"[\s\S]*?ledger: "evidence"[\s\S]*?payment: "repaymentSchedule"[\s\S]*?pool: "financeInstitution"[\s\S]*?rosca: "repaymentSchedule"[\s\S]*?shop: "marketplace"[\s\S]*?support: "repaymentSchedule"[\s\S]*?trade: "marketplace"[\s\S]*?verify: "evidence"/,
  "Marketplace semantic icons must use the market stall, finance institution, repayment schedule, and certificate/evidence meanings for front-page lanes."
);

assertContains(
  marketplaceFile,
  marketplaceSource,
  /parsedMarketplaceErrorDetail[\s\S]*err\?\.detail[\s\S]*err\?\.response\?\.data\?\.detail[\s\S]*JSON\.parse\(message\)[\s\S]*marketplaceErrorMessage[\s\S]*detail\?\.message[\s\S]*detail\?\.error[\s\S]*detail\?\.reason[\s\S]*err\?\.message[\s\S]*loadMarketplaceRepostTargetSuggestions[\s\S]*marketplaceErrorMessage[\s\S]*preparePublicShopLink[\s\S]*marketplaceErrorMessage[\s\S]*createMarketplaceRepostPaymentInstruction[\s\S]*marketplaceErrorMessage[\s\S]*submitMarketplaceRepost[\s\S]*marketplaceErrorMessage/,
  "Marketplace high-touch action failures must parse structured backend error detail before falling back to plain route copy."
);

assertNotContains(
  marketplaceFile,
  marketplaceSource,
  /safeStr\(err\?\.message\)\s*\|\|/g,
  "Marketplace action failures must not use raw err.message fallbacks directly; use marketplaceErrorMessage instead."
);

assertContains(
  marketplaceFile,
  marketplaceSource,
  /refresh before repeating any save or publish action/,
  "Marketplace network failures must replace raw browser errors with safe refresh-before-retry guidance."
);

assertContains(
  marketplaceFile,
  marketplaceSource,
  /function marketplaceOsRowIconStyle\(bg: string, isCompact = false\): React\.CSSProperties \{[\s\S]*?background:\s*"linear-gradient\(180deg, rgba\(255,255,255,0\.98\)[\s\S]*?border: "1px solid rgba\(13,95,168,0\.12\)"[\s\S]*?inset 4px 0 0 rgba\(214,170,69,0\.16\)/,
  "Marketplace row icons must use light embossed tiles by default, not heavy color shields."
);

assertContains(
  marketplaceFile,
  marketplaceSource,
  /marketplaceHeroShellStyle[\s\S]*?MARKETPLACE[\s\S]*?activeCommunityName[\s\S]*?One community\. Choose one job at a time\.[\s\S]*?marketplaceHeroStatsStyle[\s\S]*?marketplaceFrontSummaryGridStyle[\s\S]*?Your recorded money here[\s\S]*?marketplaceFinanceSummaryValue[\s\S]*?See money details[\s\S]*?Total you owe[\s\S]*?Held for guarantees[\s\S]*?Guarantee earnings/,
  "Marketplace front package must use a premium identity hero with local Trust/CCI stats and one finance summary disclosure."
);

assertContains(
  marketplaceFile,
  marketplaceSource,
  /const marketplaceStats = \[[\s\S]*?label: "Trust"[\s\S]*?value: marketplaceTrustDisplay[\s\S]*?label: "Wider view"[\s\S]*?value: marketplaceCciDisplay[\s\S]*?detail: "Across other communities"/,
  "Marketplace hero stats must carry local Trust and CCI-backed wider posture without exposing the internal CCI acronym."
);

assertContains(
  marketplaceFile,
  marketplaceSource,
  /getMyTrustSlip[\s\S]*?const \[trustSlip, setTrustSlip\][\s\S]*?getMyTrustSlip\(\)\.catch\(\(\) => null\)[\s\S]*?setTrustSlip\(trustSlipRes \|\| null\)[\s\S]*?marketplaceCciLabel\([\s\S]*?trustSlip[\s\S]*?marketplaceTrustLabel\([\s\S]*?trustSlip[\s\S]*?marketplaceTrustEventCount\(marketplaceTrust, me, trustSlip\)/,
  "Marketplace Trust and CCI must read the same TrustSlip source used by Dashboard before falling back to community-only data."
);

assertNotContains(
  marketplaceFile,
  marketplaceSource,
  /Quick Actions|debugId="marketplace\.tile\.trust"|debugId="marketplace\.tile\.demand"|Trust preparing/g,
  "Marketplace front package must not expose the removed Quick Actions card, old Trust tile, DemandBox tile, or Trust preparing fallback."
);

assertContains(
  marketplaceFile,
  marketplaceSource,
  /Opening your Marketplace[\s\S]*?Start with a community[\s\S]*?Choose a community to use Marketplace[\s\S]*?Choose community/,
  "Marketplace loading and no-community states must tell a first-time member exactly what to do."
);

assertContains(
  marketplaceFile,
  marketplaceSource,
  /More things you can do[\s\S]*?Links to share[\s\S]*?Promote a shop[\s\S]*?Your recorded money here[\s\S]*?Your recorded money position in this community[\s\S]*?See money details/,
  "Marketplace secondary tools and money summary must use direct task language."
);

assertNotContains(
  marketplaceFile,
  marketplaceSource,
  /Live DemandBox requests|Request lifecycle|Relevant provider|Possible provider|No relevant provider|More provider connections|Providers for other needs|Visible shop faces|Public Shop owns the details|more in directory|Finance Summary|local net position|scoped to this selected marketplace|More marketplace tools|>Access links<|>Marketing tools</g,
  "Marketplace member-facing copy must not restore the retired internal or abstract wording."
);

assertContains(
  marketplaceFile,
  marketplaceSource,
  /data-gmfn-debug-id="marketplace\.live-market-front"[\s\S]*?What people here need[\s\S]*?Use DemandBox to add or manage a request[\s\S]*?<ExistingWorkflowPlusLink[\s\S]*?to=\{demandBoxCreatePath\}[\s\S]*?label="Add request"[\s\S]*?debugId="marketplace\.job\.add-request-shortcut"[\s\S]*?Open requests/,
  "Marketplace front must lead with live DemandBox needs and expose one authorised add-request shortcut to canonical DemandBox."
);

assertContains(
  marketplaceFile,
  marketplaceSource,
  /import marketplaceCommunityHeroImage.+?data-gmfn-debug-id="marketplace[.]identity".+?backgroundImage:.+?marketplaceCommunityHeroImage.+?Buy, sell, support and grow together in our community[.]/s,
  "Marketplace phone identity must use the approved photo-led community hero and friendly community-commerce message."
);

assertContains(
  marketplaceFile,
  marketplaceSource,
  /isCompactAppViewport.+?orientationchange.+?pageshow.+?visualViewport.+?addEventListener.+?resize.+?marketplace[.]front[.]invite-someone.+?marketplace[.]front[.]needs.+?Demand Box.+?Post a need.+?All requests.+?My requests.+?marketplace[.]front[.]shops.+?Shops & Services.+?marketplace[.]job[.]find-people-services.+?Open directory.+?marketplace[.]progressive[.]support-members.+?Support members.+?marketplace[.]progressive[.]share-resource.+?Share a resource.+?marketplace[.]front[.]suggested-next-step/s,
  "Marketplace phone front must stay foldable-aware and preserve the approved identity, invite, needs, single shop-directory entry, two secondary actions, and suggested-step order."
);

assertContains(
  marketplaceFile,
  marketplaceSource,
  /visibleMarketNeeds = marketplaceNeedRows\.slice\(0, isCompact \? 1 : 4\)[\s\S]*?marketplace\.front\.need-provider[\s\S]*?\.open-shop[\s\S]*?\.buy-now[\s\S]*?\.chat[\s\S]*?data-gmfn-debug-id="marketplace\.front\.needs-queues"[\s\S]*?marketplace\.front\.needs\.all-requests[\s\S]*?marketplace\.front\.needs\.my-requests/,
  "Marketplace mobile Demand Box must keep one concise request, real queue links, and Open shop, Buy now, and Chat actions."
);
assertContains(
  marketplaceFile,
  marketplaceSource,
  /function marketplaceCompactDemandCardStyle[\s\S]*?function marketplaceCompactDemandTabStyle[\s\S]*?color: active \? "#24713A" : "#202331"[\s\S]*?data-gmfn-debug-id="marketplace\.front\.needs-title"[\s\S]*?fontSize: 30[\s\S]*?Post a need or see what people in your community need[\s\S]*?debugId="marketplace\.job\.add-need-shortcut"[\s\S]*?width: "100%"[\s\S]*?style=\{marketplaceCompactDemandTabStyle\(true\)\}[\s\S]*?style=\{marketplaceCompactDemandTabStyle\(false\)\}/,
  "Marketplace phone Demand Box must match the approved concise title, full-width primary action, and readable underline tabs."
);
assertContains(
  marketplaceFile,
  marketplaceSource,
  /hiddenNeedProviderMatches\.length && isCompact[\s\S]*?to=\{demandBoxAllRequestsPath\}[\s\S]*?debugId="marketplace\.front\.needs\.more-matches"[\s\S]*?data-gmfn-debug-id="marketplace\.progressive-tools"[\s\S]*?<StableDisclosureSummary[\s\S]*?marketplace\.progressive-tools\.phone-toggle/,
  "Marketplace phone must hand extra matches back to DemandBox and keep secondary tools collapsed until requested."
);

assertContains(
  demandBoxFile,
  demandBoxSource,
  /directDemandFocus[\s\S]*?params\.get\("focus"\)[\s\S]*?directDemandFocus !== "conversation"[\s\S]*?setFocusedConversationRequestId\(directDemandId\)/,
  "Marketplace Chat must deep-link into the selected DemandBox conversation instead of behaving like a decorative button."
);
assertNotContains(
  marketplaceFile,
  marketplaceSource,
  /data-gmfn-debug-id="marketplace[.]front[.]shop-previews"|marketplace[.]progressive[.]browse-shops/g,
  "Marketplace front must not permanently expose individual shop previews or a duplicate Browse shops entry point."
);
assertContains(
  marketplaceFile,
  marketplaceSource,
  /listMarketplaceRequests\(\{[\s\S]*?clan_id: activeCommunityId[\s\S]*?status: "open"[\s\S]*?getDemandSupplyMatches\(requestId, \{ limit: 3 \}\)[\s\S]*?setMarketplaceMatchRows\(matchSets\.flat\(\)\.slice\(0, 12\)\)/,
  "Marketplace front must read existing DemandBox requests and matches without owning the DemandBox lifecycle."
);

assertContains(
  marketplaceFile,
  marketplaceSource,
  /Who can provide something[\s\S]*?Browse eligible shops and service providers in this community[\s\S]*?debugId="marketplace\.job\.find-people-services"[\s\S]*?openMarketplaceSection\(event, "members", "marketplace-members-shops"\)[\s\S]*?Open directory/,
  "Marketplace front must expose one neutral entry into the authorised Shops & Services directory."
);
assertContains(
  marketplaceFile,
  marketplaceSource,
  /listSavedMarketplaceProducts[\s\S]*?normalizeSavedMarketplaceProduct[\s\S]*?visibilityMode === "vault_private"[\s\S]*?data-marketplace-saved-products="true"[\s\S]*?data-marketplace-saved-products-list="true"[\s\S]*?Private to you\.[\s\S]*?savedMarketplaceProductPath\(product\)/,
  "Marketplace Shops and Services must offer compact private saved-product retrieval without exposing Vault products or creating another page."
);
assertContains(
  marketplaceFile,
  marketplaceSource,
  /getSpotlightAdvertPreferences[\s\S]*?normalizeSavedSpotlightAdvert[\s\S]*?savedSpotlightAdverts[\s\S]*?Saved Spotlight adverts[\s\S]*?data-marketplace-saved-spotlight-advert-id/,
  "Marketplace saved items must also retrieve private standalone commercial adverts."
);

assertContains(
  marketplaceFile,
  marketplaceSource,
  /marketplaceRequestDetailLabel[\s\S]*?marketplaceRequestVisibilityLabel[\s\S]*?Request details[\s\S]*?Posted by \{requesterLabel\}[\s\S]*?Community: \{needCommunity\}[\s\S]*?Posted \{needCreated\}[\s\S]*?\{visibilityText\}/,
  "Marketplace request metadata must use plain labels and stay behind an optional Request details disclosure."
);

assertContains(
  marketplaceFile,
  marketplaceSource,
  /marketplaceMatchesByNeedId\.get\(needId\)[\s\S]*?primaryProvider[\s\S]*?Community need[\s\S]*?visibleProviders\.map\(\(item, matchIndex\) =>[\s\S]*?renderNeedProviderMatch\(item, matchIndex, "need"\)[\s\S]*?Open request in DemandBox/,
  "Marketplace needs must show contextual relevant providers, hand off to Public Shop, and keep no-match wording community-scoped."
);
assertContains(
  marketplaceFile,
  marketplaceSource,
  /May be able to help[\s\S]*?debugId=\{`marketplace\.front\.need-provider\.\$\{requestId \|\| "unknown"\}\.\$\{productId \|\| index\}\.open-shop`\}[\s\S]*?openMarketplaceRoute\(event, publicShopPath\)[\s\S]*?>\s*Open shop\s*<\/StableButton>/,
  "Marketplace relevant provider rows must use neutral wording and open the canonical Public Shop path."
);

assertContains(
  marketplaceFile,
  marketplaceSource,
  /hiddenNeedProviderMatches[\s\S]*?More possible matches[\s\S]*?Shops for other requests[\s\S]*?renderNeedProviderMatch\(item, index, "overflow"\)/,
  "Marketplace must avoid duplicating visible need-provider rows and keep any separate provider block for overflow needs only."
);

assertNotContains(
  marketplaceFile,
  marketplaceSource,
  /visibleMarketplaceMatches|debugId="marketplace\.front\.match\.open-supply"|Open supply|Needs with possible supply/g,
  "Marketplace must not restore the obsolete generic relevant-matches block after contextual need-provider rows replace it."
);

assertContains(
  marketplaceFile,
  marketplaceSource,
  /debugId="marketplace\.progressive\.community-board"[\s\S]*?openMarketplaceSection\(event, "board", "marketplace-board"\)[\s\S]*?Community board/,
  "Marketplace board must be demoted to secondary marketplace tools."
);

assertNotContains(
  marketplaceFile,
  marketplaceSource,
  /debugId="marketplace\.job\.community-board"/g,
  "Community board must not return as a primary Marketplace front card."
);

assertNotContains(
  marketplaceFile,
  marketplaceSource,
  /debugId="marketplace\.tile\.trade-evidence"/g,
  "Trade Evidence must not stay as a duplicate front card after being grouped under Marketing Tools."
);

assertNotContains(
  marketplaceFile,
  marketplaceSource,
  /debugId="marketplace\.progressive\.trade-evidence"|>\s*Record a trade\s*</g,
  "Trade Records must start inside the private DemandBox conversation, not from the Marketplace front surface."
);

assertContains(
  marketplaceTradeEvidenceFile,
  marketplaceTradeEvidenceSource,
  /id="marketplace-trade-evidence"[\s\S]*?Trade Records archive[\s\S]*?Read-only history[\s\S]*?data-gsn-trade-archive="read-only"[\s\S]*?Historical Trade Records[\s\S]*?archive cannot create or change a transaction[\s\S]*?marketplace\.protected-trade\.archive\.refresh[\s\S]*?Choose a saved record[\s\S]*?Trade Record paper[\s\S]*?Event history/,
  "Historical Trade Records must remain a read-only archive reached from explicit Shop Control context."
);

assertNotContains(
  marketplaceTradeEvidenceFile,
  marketplaceTradeEvidenceSource,
  /marketplace\.protected-trade\.(?:outcome\.|create|start-another|record-update)|Confirm outcome|Issue Trade Record|Record update|<textarea/,
  "The historical Trade Records archive must not create, amend, or confirm a live transaction."
);
assertContains(
  marketplaceMembersFile,
  marketplaceMembersSource,
  /getMarketplaceShopDirectory\(\{[\s\S]*?clan_id: activeCommunityId[\s\S]*?limit: 20[\s\S]*?id="marketplace-members-shops"[\s\S]*?Shops & Services Directory[\s\S]*?marketplaceCommunityDomainRows[\s\S]*?marketplace\.members\.visible-members-module[\s\S]*?Find a shop or service[\s\S]*?marketplaceFieldTouchProps\("marketplace\.members\.search"\)[\s\S]*?Relevant to current need[\s\S]*?Open shop/,
  "Shops & Services Directory must render as the community-bound shop/service discovery lane."
);

assertNotContains(
  marketplaceMembersFile,
  marketplaceMembersSource,
  /id="marketplace-members-shops"[\s\S]*?Trade Evidence Record/,
  "Trade Evidence Record must not be embedded inside the Members & Shops lane."
);

assertContains(
  marketplaceFile,
  marketplaceSource,
  /id: "demand"[\s\S]*?intent: "demandBox"[\s\S]*?visible: false/,
  "DemandBox must remain searchable but hidden from the visible More button grid."
);

assertContains(
  marketplaceFile,
  marketplaceSource,
  /const canCreateMarketplaceDemand = Boolean\([\s\S]*?activeCommunityId &&[\s\S]*?me &&[\s\S]*?memberCommunityIds\.includes\(activeCommunityId\) &&[\s\S]*?!demandBoxFeatureOff[\s\S]*?<ExistingWorkflowPlusLink[\s\S]*?to=\{demandBoxCreatePath\}[\s\S]*?label="Add request"[\s\S]*?shortcut="demand-box"/,
  "The add-request shortcut must require an authenticated member, selected community, and enabled DemandBox policy before routing to the existing form."
);

assertContains(
  marketplaceFile,
  marketplaceSource,
  /currentHash !== "marketplace-demand-box"[\s\S]*?clearCurrentMarketplaceHashEntry\(\)[\s\S]*?resolveCtaTarget\("demandBox", \{[\s\S]*?communityId: activeCommunityId/,
  "Legacy Marketplace Demand deep links must hand off to canonical DemandBox with selected-community context."
);

assertNotContains(
  marketplaceFile,
  marketplaceSource,
  /MarketplaceDemandSection|id="marketplace-demand-box"|debugId="marketplace\.demand\.|openMarketplaceSection\(event, "demand", "marketplace-demand-box"\)|sectionsOpen\.demand/g,
  "Marketplace must not render or own a duplicate full DemandBox lane."
);

assertNotContains(
  marketplaceFile,
  marketplaceSource,
  /debugId="marketplace\.members\.demand-box"|Post a local need or offer request for this marketplace/,
  "DemandBox must not be embedded inside the Trade Evidence lane."
);

assertContains(
  marketplaceFile,
  marketplaceSource,
  /data-gmfn-debug-id="marketplace\.live-market-front"[\s\S]*?debugId="marketplace\.job\.add-request-shortcut"[\s\S]*?Community need[\s\S]*?Shops & Services[\s\S]*?debugId="marketplace\.job\.find-people-services"[\s\S]*?Open directory[\s\S]*?data-marketplace-wisdom-lens="true"/,
  "Marketplace front package must keep live needs, one shop-directory entry, and the compact next-step order."
);

assertContains(
  marketplaceFile,
  marketplaceSource,
  /getDailyInsight[\s\S]*?marketWisdomPairFromDailyInsight[\s\S]*?isMarketplaceRelevantWisdom[\s\S]*?getMarketWisdomRecommendation\(\{[\s\S]*?context: "marketplace"[\s\S]*?signals: \[[\s\S]*?"marketplace"[\s\S]*?"shop"[\s\S]*?"trade"[\s\S]*?"support"[\s\S]*?"demand"[\s\S]*?"rosca"[\s\S]*?MARKETPLACE_WISDOM_FALLBACK[\s\S]*?recordMarketWisdomExposure[\s\S]*?data-marketplace-wisdom-lens="true"[\s\S]*?Suggested next step[\s\S]*?Best next move[\s\S]*?debugId="marketplace\.row\.wisdom-action"[\s\S]*?openMarketplaceWisdomLens/,
  "Marketplace Wisdom Lens must reuse governed Market Wisdom, request a governed marketplace recommendation before static fallback, record exposure, and keep one compact front-package action."
);

[
  "audit:marketplace-money-pool-lane",
  "audit:marketplace-rosca-lane",
  "audit:marketplace-support-lane",
  "audit:marketplace-trusted-trade-lane",
  "audit:marketplace-records-links-lane",
  "audit:marketplace-more-tools-lane",
  "audit:marketplace-trust-pill",
  "audit:marketplace-demand-box-lane",
  "audit:marketplace-department-boundaries",
  "audit:marketplace-front-package",
  "smoke:marketplace-hero",
].forEach((scriptName) => {
  assertContains(
    packageFile,
    packageSource,
    new RegExp(`"${scriptName}"`),
    `${scriptName} must stay registered as a package script.`
  );
});

assertContains(
  protocolFile,
  protocolSource,
  /Marketplace front package closeout[\s\S]*?audit:marketplace-front-package/,
  "Guided work protocol must require the Marketplace front package closeout audit before owner phone-check."
);

if (findings.length > 0) {
  console.error("Marketplace front package audit failed:");
  for (const finding of findings) {
    console.error(
      `- ${finding.file}:${finding.line} ${finding.message}\n  ${finding.text}`
    );
  }
  process.exit(1);
}

console.log("Marketplace front package audit passed.");
