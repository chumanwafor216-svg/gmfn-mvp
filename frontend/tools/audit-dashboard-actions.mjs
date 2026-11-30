/* global console, process */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

function read(relativePath) {
  return readFileSync(join(frontendRoot, relativePath), "utf8");
}

const findings = [];
const dashboardFile = "src/pages/DashboardPage.tsx";
const dashboardSectionFiles = [
  "src/components/dashboard/DashboardCompactIdentityHero.tsx",
  "src/components/dashboard/DashboardCommerceAnalyticsCard.tsx",
  "src/components/dashboard/DashboardToolsSection.tsx",
  "src/components/dashboard/DashboardInboxSection.tsx",
];
const attentionEngineFile = "src/lib/dashboardAttentionEngine.ts";
const trustSemanticsFile = "src/lib/dashboardTrustSemantics.ts";
const dashboardText = read(dashboardFile);
const dashboardSectionTexts = dashboardSectionFiles.map((file) => [
  file,
  read(file),
]);
const dashboardCompositeText = [dashboardText, ...dashboardSectionTexts.map(([, text]) => text)].join("\n");
const attentionEngineText = read(attentionEngineFile);
const trustSemanticsText = read(trustSemanticsFile);

function assertContains(pattern, message) {
  if (!pattern.test(dashboardCompositeText)) {
    findings.push({
      file: dashboardFile,
      line: 1,
      message,
      text: "Expected pattern was not found.",
    });
  }
}

function assertEngineContains(pattern, message) {
  if (pattern.test(attentionEngineText)) return;
  findings.push({
    file: attentionEngineFile,
    line: 1,
    message,
    text: "Expected Dashboard attention engine pattern was not found.",
  });
}

function assertEngineNotContains(pattern, message) {
  if (!pattern.test(attentionEngineText)) return;
  findings.push({
    file: attentionEngineFile,
    line: 1,
    message,
    text: "Forbidden Dashboard attention engine pattern was found.",
  });
}

function assertNotContains(pattern, message) {
  if (pattern.test(dashboardCompositeText)) {
    findings.push({
      file: dashboardFile,
      line: 1,
      message,
      text: "Forbidden pattern was found.",
    });
  }
}

function assertStableActionsHaveDebugIds() {
  const actionPattern =
    /<(?:PrimaryButton|SecondaryButton|SubtleButton|DangerButton|StableButton|StableCtaLink|StableDisclosureSummary)\b/g;

  for (const [file, text] of [[dashboardFile, dashboardText], ...dashboardSectionTexts]) {
    let match;

    while ((match = actionPattern.exec(text))) {
      const preview = text.slice(match.index, match.index + 1100);
      if (!/debugId=/.test(preview)) {
        findings.push({
          file,
          line: text.slice(0, match.index).split(/\r?\n/).length,
          message:
            "Dashboard stable actions must have debugId so phone misroutes can be traced to the exact control.",
          text: preview.replace(/\s+/g, " ").slice(0, 220),
        });
      }
    }
  }
}

function assertNoSignedInPublicEntryLinks() {
  const text = dashboardText;
  const lines = text.split(/\r?\n/);
  lines.forEach((line, index) => {
    if (/openDashboardRoute\([^)]*["`]\/(?:cover|welcome)\b/.test(line)) {
      findings.push({
        file: dashboardFile,
        line: index + 1,
        message:
          "Dashboard signed-in actions must not route directly to public entry pages.",
        text: line.trim(),
      });
    }
  });
}

function assertDashboardSliceStaysInert(label, startNeedle, endNeedle) {
  const start = dashboardText.indexOf(startNeedle);
  const end = start === -1 ? -1 : dashboardText.indexOf(endNeedle, start);

  if (start === -1 || end === -1) {
    findings.push({
      file: dashboardFile,
      line: 1,
      message: `${label} could not be located for inert-surface auditing.`,
      text: "Expected Dashboard source anchors were not found.",
    });
    return;
  }

  const slice = dashboardText.slice(start, end);
  const forbidden =
    /(?:<StableButton\b|<SubtleButton\b|openDashboardRoute\(|onClick=|onPointerDown=|role="button"|data-cta-id|data-gmfn-action-root)/;

  if (forbidden.test(slice)) {
    findings.push({
      file: dashboardFile,
      line: dashboardText.slice(0, start).split(/\r?\n/).length,
      message: `${label} must remain an inert display surface, not a route/action hitbox.`,
      text: slice.replace(/\s+/g, " ").slice(0, 240),
    });
  }
}

assertStableActionsHaveDebugIds();
assertNoSignedInPublicEntryLinks();

assertContains(
  /getMyPipelineCreditServiceBalance\("global"\)[\s\S]*?pipelineCreditBalance=\{pipelineCreditBalance\}[\s\S]*?data-debug-id="dashboard\.identity\.pipeline-credit-balance"/,
  "Dashboard Identity Passport must own the authenticated global Pipeline Credit balance on phone and desktop."
);
assertNotContains(
  /<(?:StableButton|button)\b[^>]*(?:debugId|data-debug-id)="dashboard\.identity\.pipeline-credit-balance"/,
  "Dashboard Pipeline Credit balance must remain a non-clickable status until a dedicated acquisition workflow exists."
);

assertNotContains(
  /dashboard\.hidden-back\.community/,
  "Dashboard must not keep hidden route buttons mounted inside picture/hero surfaces."
);

assertDashboardSliceStaysInert(
  "Dashboard passport photo surface",
  'alignSelf: "center"',
  "<PictureFrameToolsControl"
);

assertDashboardSliceStaysInert(
  "Dashboard main picture-frame display",
  "height: isPhone ? 378 : isCompact ? 380 : 398",
  "<PictureFrameToolsControl"
);

[
  "dashboard.attention-popup.dismiss",
  "dashboard.attention-popup.primary",
  "dashboard.attention-popup.secondary",
  "dashboard.attention-popup.trust-journey",
  "dashboard.attention-reminder.open",
  "dashboard.trust-detail.toggle",
  "dashboard.trust-action.trust-slip",
  "dashboard.apps.toggle",
  "dashboard.demand.toggle",
  "dashboard.demand.primary",
  "dashboard.inbox.toggle",
  "dashboard.inbox.open-alerts",
  "dashboard.market-wisdom.open-focus-commitments",
  "dashboard.focus.toggle",
  "dashboard.focus.composer.toggle",
  "dashboard.focus.composer.save",
  "dashboard.focus.open-commitments",
].forEach((debugId) => {
  assertContains(
    new RegExp(`debugId="${debugId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`),
    `Dashboard must keep stable action debug id ${debugId}.`
  );
});

assertContains(
  /buildDashboardAttentionSignal\(\{[\s\S]*?notificationsTo: DASHBOARD_TARGETS\.WHAT_MATTERS_NOW/,
  "Dashboard attention signal must keep the notifications route wired to What Matters Now."
);

assertContains(
  /debugId="dashboard\.attention-reminder\.open"[\s\S]*?onClick=\{\(event\) =>[\s\S]*?runDashboardUiMutation\(event, \(\) => setAttentionPopupVisible\(true\), 260\)[\s\S]*?onPointerUp=\{\(event\) =>[\s\S]*?runDashboardUiMutation\(event, \(\) => setAttentionPopupVisible\(true\), 260\)[\s\S]*?position: "fixed"[\s\S]*?top: isPhone \? "auto" : isCompact \? 12 : 18[\s\S]*?bottom: isPhone \? 86 : undefined[\s\S]*?zIndex: isPhone \? 2300 : 1190[\s\S]*?display: "inline-flex"/,
  "Dashboard attention reminder must stay visible above the phone bottom nav and open from both click and pointer-up instead of being mounted as a hidden or inert Companion-covered button."
);

assertContains(
  /attentionPopupVisible \? \([\s\S]*?position: "fixed"[\s\S]*?zIndex: isPhone \? 2300 : 1200/,
  "Dashboard opened attention popup must sit above Companion on phone so its primary action remains tappable."
);

assertContains(
  /gridTemplateColumns: isPhone[\s\S]*?\? "1fr"[\s\S]*?\{isPhone \? "Not now" : "Hide for now"\}[\s\S]*?debugId="dashboard\.attention-popup\.primary"/,
  "Dashboard Attention Guide must keep a simple dismissal and one obvious primary action."
);

assertNotContains(
  /How it connects|>Problem<|Do this now|Every \{attentionDisplaySignal\.intervalHours\} hour|attentionDisplaySignal\.sourceLine/,
  "Dashboard Attention Guide must not restore repeated explanation cards, cadence, or source metadata."
);

assertContains(
  /debugId="dashboard\.attention-popup\.primary"[\s\S]*?!isPhone &&[\s\S]*?debugId="dashboard\.attention-popup\.secondary"[\s\S]*?!isPhone \? \([\s\S]*?debugId="dashboard\.attention-popup\.trust-journey"/,
  "Dashboard Attention Guide must keep one phone action and the existing desktop secondary destinations."
);

assertContains(
  /if \(!dashboardIdentityReady\) return;[\s\S]*?if \(!attentionSignal\.active \|\| !attentionSignal\.shouldShow\) return;[\s\S]*?if \(attentionQuietActive\) return;[\s\S]*?if \(!attentionAutoOpenAllowed\) \{\s*return;\s*\}/,
  "Dashboard disabled auto-open mode must not force-close an attention popup that the user opened manually."
);

assertContains(
  /if \(!dashboardIdentityReady\) return;[\s\S]*?if \(!attentionSignal\.active \|\| !attentionSignal\.shouldShow\) return;[\s\S]*?if \(attentionQuietActive\) return;[\s\S]*?if \(isPhone\) return;[\s\S]*?setAttentionPopupVisible\(true\)/,
  "Dashboard Attention Guide must stay collapsed on phone until the user opens it."
);

assertContains(
  /debugId="dashboard\.attention-popup\.secondary"[\s\S]*?openAttentionTarget\([\s\S]*?event,[\s\S]*?attentionDisplaySignal\.secondaryCtaTo \|\| ""[\s\S]*?\)[\s\S]*?\{attentionDisplaySignal\.secondaryCtaLabel\}/,
  "Dashboard attention popup secondary CTA must keep routing through openAttentionTarget with the engine-provided notifications target."
);

assertEngineContains(
  /const notificationsSecondary =[\s\S]*?input\.nextRouteKey !== "notifications" && input\.totalNotifications > 0[\s\S]*?secondaryCtaLabel: "Open notifications"[\s\S]*?secondaryCtaTo: input\.notificationsTo/,
  "Dashboard attention engine must keep a secondary Open notifications CTA when the primary next step is not notifications."
);

assertContains(
  /actionableCount: dashboardNoticeSummary\.counts\.actionable[\s\S]*?issueKeys: dashboardAttentionActionableRows\.map/,
  "Dashboard attention must activate from explicitly actionable rows, not notification volume."
);

assertContains(
  /const dashboardAttentionLeadItem =[\s\S]*?dashboardAttentionActionableRows\[0\][\s\S]*?const useExactActionableItem =[\s\S]*?nextRouteKey: useExactActionableItem[\s\S]*?dashboardAttentionLeadItem\?\.ctaTo[\s\S]*?dashboardAttentionLeadItem\?\.title[\s\S]*?dashboardAttentionLeadItem\?\.detail/,
  "Dashboard Attention Guide must carry the first real actionable item's route, title, and explanation instead of falling back to a generic seller route."
);

assertContains(
  /SHOP_ME: "\/app\/shop\/me"[\s\S]*?const myShopLink = DASHBOARD_TARGETS\.SHOP_ME/,
  "Dashboard Open Shop guidance must open the signed-in member's Public Shop, not Shop Control."
);

assertContains(
  /targetedDemandAttentionItem[\s\S]*?kind\)\.toLowerCase\(\) === "demand_tagged"[\s\S]*?dashboardDemandIdFromTarget[\s\S]*?appendDashboardQueryParam\([\s\S]*?"demand_id"/,
  "Dashboard must reserve personal demand attention for tagged requests and route historic notices to the exact matching request when possible."
);

assertContains(
  /id: "synthetic-demand-box"[\s\S]*?bucket: urgentCount > 0 \? "actNow" : "dueSoon"[\s\S]*?attentionActionable: false/,
  "Community-wide urgent demand may stay visible as context but must not become a personal Attention Guide obligation."
);

assertContains(
  /function openAttentionTarget\([\s\S]*?attentionDisplaySignal\.sourceKind === "demand"[\s\S]*?markNotificationRead\(notificationId\)[\s\S]*?navigateWithOrigin/,
  "Opening a tagged demand from the Attention Guide must retire the originating notification before continuing to the request."
);

assertEngineContains(
  /input\.demandActionable &&[\s\S]*?input\.nextRouteKey === "demand-box"[\s\S]*?title: issueTitle \|\| "A request was sent directly to you\."[\s\S]*?ctaLabel: "Open exact request"/,
  "Demand attention must require a direct tagged request, explain that answering is optional, and open the exact request."
);

assertContains(
  /const currentNotificationsById = new Map<number, NoticeItem>\(\);[\s\S]*?function currentGuidanceNotice\(item: any\)[\s\S]*?reconcileDashboardGuidanceNotification\(item, currentNotification\)[\s\S]*?for \(const guidanceItem of actionInbox\?\.actNow \|\| \[\]\)[\s\S]*?attentionActionable: dashboardNotificationRequiresAttention\([\s\S]*?item,[\s\S]*?"actNow"/,
  "Dashboard must reconcile stale guidance copies against the current notification read state before opening Attention Guide."
);

assertContains(
  /item\.kind\)\.toLowerCase\(\) === "approval_request"[\s\S]*?item\.attention_actionable === false[\s\S]*?continue;[\s\S]*?id: `synthetic-join-\$\{selectedClanId\}`[\s\S]*?bucket: "watch"[\s\S]*?attentionActionable: false/,
  "Answered join reviews and globally pending committee decisions must not become personal Attention Guide work."
);

assertContains(
  /const pendingJoinReviewActionCount = useMemo\([\s\S]*?item\.kind\)\.toLowerCase\(\) === "approval_request"[\s\S]*?pendingRequestsCount: pendingJoinReviewActionCount/,
  "Dashboard approval guidance must count only join reviews still waiting on the signed-in reviewer."
);

assertContains(
  /const hasServerActionInboxAction = serverAttentionSignals\.some[\s\S]*?signal\.kind === "action"[\s\S]*?dashboardNoticeSummary\.counts\.actionable > 0/,
  "Dashboard pulse fallback must only promote real Action Inbox work."
);

assertContains(
  /cciRequiresAttention === false[\s\S]*?tone: "neutral"[\s\S]*?Cross-community evidence is building/,
  "Dashboard must not turn thin cross-community evidence into an adverse warning."
);

assertEngineContains(
  /const active =[\s\S]*?input\.focusBehindCount > 0 \|\|[\s\S]*?input\.actionableCount > 0/,
  "Dashboard attention engine must require a real actionable item or missed focus commitment."
);

assertEngineContains(
  /const scopeFingerprint =[\s\S]*?sourceKind === "notifications" \? "" : cleanText[\s\S]*?scopeFingerprint[\s\S]*?if \(sourceKind === "notifications"\)[\s\S]*?issueTitle \|\| pickByShowCount[\s\S]*?issueDetail \|\|[\s\S]*?const hasShownBefore = Boolean\(lastTouchMs\)/,
  "Notification attention must explain the exact issue, ignore unrelated trust-scope copy changes, and treat shown, dismissed, or acted touches as quieting the same issue."
);

assertEngineNotContains(
  /if \(ageHours >= 96\)[\s\S]*?stage: "persistent"/,
  "Dashboard attention must not infer a persistent urgent problem from elapsed time alone."
);

if (!/marketplace\.shop\.broadcast_created[\s\S]*?demand_new[\s\S]*?demand_posted/.test(trustSemanticsText)) {
  findings.push({
    file: trustSemanticsFile,
    line: 1,
    message: "Marketplace broadcasts, product announcements, general demand notices, and demand posts must stay informational.",
    text: "Expected informational notification kinds were not found.",
  });
}

assertEngineContains(
  /if \(sourceKind === "notifications"\) \{[\s\S]*?ctaTo: input\.nextRouteTo[\s\S]*?secondaryCtaLabel: "Open notifications"[\s\S]*?secondaryCtaTo: input\.notificationsTo/,
  "Dashboard attention engine must keep notifications-source alerts tied back to the notifications page."
);

assertNotContains(
  /dashboard\.spotlight\.|activeSpotlight|getMarketplaceBroadcasts|synthetic-spotlight/,
  "Dashboard must not keep a visible, hidden, fetched, or synthetic Spotlight surface after Spotlight moved to the Shop ecosystem."
);
assertContains(
  /const dashboardHasActionableAttention =[\s\S]*?dashboardPulseSummary\.workCount > 0[\s\S]*?dashboardPulsePrimarySignal\?\.kind === "action"[\s\S]*?dashboardPulsePrimaryTo !== ""[\s\S]*?const dashboardAttentionOrder = dashboardHasActionableAttention \? 10 : 40[\s\S]*?const dashboardIdentityOrder = dashboardHasActionableAttention \? 20 : 10[\s\S]*?const dashboardToolsOrder = dashboardHasActionableAttention \? 30 : 20/,
  "Dashboard first-view hierarchy must let a genuine actionable Attention item outrank identity/status/tools without treating quiet states as urgent."
);

assertContains(
  /order: dashboardAttentionOrder,[\s\S]*?data-debug-id="dashboard\.my-pulse"[\s\S]*?\.\.\.\(dashboardHasActionableAttention[\s\S]*?\? primaryBtn\(false\)[\s\S]*?: secondaryBtn\(false\)\)/,
  "Dashboard actionable Attention pointer must be visually primary only when real work exists."
);

assertContains(
  /data-dashboard-passport-reference="gsn-trust-card"[\s\S]*?order: dashboardIdentityOrder,[\s\S]*?padding: dashboardIdentityCompact \? 8 : isPhone \? 12 : 16/,
  "Dashboard identity/trust pack must demote to compact orientation when an actionable Attention item leads."
);
assertNotContains(
  /source_shop_whatsapp_number|openSpotlightWhatsApp|buildWhatsAppChatUrl|debugId="dashboard\.spotlight\./,
  "Dashboard must not keep dormant Spotlight contact or action code after Spotlight ownership moved to Shop Control."
);
assertContains(
  /debugId=\{`dashboard\.passport-signal\.\$\{item\.label\.toLowerCase\(\)\}`\}/,
  "Dashboard passport signal buttons must keep dynamic debug IDs."
);

assertContains(
  /function readableTrustStatus\(classText: unknown\): string \{[\s\S]*?return "Not shown yet"[\s\S]*?return "Needs review"[\s\S]*?return "Strong"[\s\S]*?return "Building"[\s\S]*?return "Developing"/,
  "Dashboard passport trust language must stay plain-language and non-numeric."
);

assertContains(
  /function getCciState\(me: any, trustSlip\?: any, trust\?: any\)[\s\S]*?trustSlip\?\.cci_score[\s\S]*?trust\?\.cci\?\.score[\s\S]*?trustSlip\?\.cci_band[\s\S]*?trust\?\.cci\?\.band/,
  "Dashboard CCI must read the same /me, TrustSlip, and trust-explanation evidence ladder as Marketplace."
);
assertContains(
  /function dashboardTrustSlipPendingFromError\(err: any\): any \| null \{[\s\S]*?status >= 500[\s\S]*?reason: "trustslip_unavailable"[\s\S]*?detail: "TrustSlip unavailable"[\s\S]*?return \{[\s\S]*?status: "unavailable"[\s\S]*?reason: "trustslip_unavailable"[\s\S]*?const trustSlipUnavailable =[\s\S]*?trustSlipIssueReason === "trustslip_unavailable"[\s\S]*?const trustSlipPendingValue = trustSlipUnavailable[\s\S]*?\? "Unavailable"/,
  "Dashboard must show backend/server TrustSlip failures as unavailable, not as setup-needed prerequisite states."
);

assertContains(
  /const routeSelectedClanId = useMemo\(\(\) => \{[\s\S]*?new URLSearchParams\(location\.search\)[\s\S]*?query\.get\("community"\)[\s\S]*?query\.get\("clan_id"\)[\s\S]*?query\.get\("community_id"\)[\s\S]*?const selectedClanId = routeSelectedClanId \|\| Number\(getSelectedClanId\(\) \|\| 0\)/,
  "Dashboard must honor route community/clan ids before falling back to stored selected community."
);

assertContains(
  /useEffect\(\(\) => \{[\s\S]*?if \(routeSelectedClanId > 0\) \{[\s\S]*?setSelectedClanId\(routeSelectedClanId\)/,
  "Dashboard must persist route-selected community ids for follow-on trust and CCI reads."
);

assertContains(
  /function cciDisplayText\(cci: ReadingState\)[\s\S]*?const postureSource = safeStr\(cci\.postureSource\)[\s\S]*?getContextualEvidencePosture\(postureSource, classText\)\.shortLabel[\s\S]*?return readableTrustStatus\(classText\)/,
  "Dashboard CCI display must use descriptive evidence posture language instead of numeric human scoring."
);

assertNotContains(
  /return `\$\{classText\} \/ \$\{postureSource\}`|return postureSource;/g,
  "Dashboard CCI display must not expose raw numeric CCI readings."
);

assertNotContains(
  /classText: "Pending"/,
  "Dashboard CCI/Open Trust fallbacks must not make uncalculated evidence look like a pending identity state."
);

assertEngineContains(
  /evidence concern[\s\S]*?affecting the evidence reading[\s\S]*?the evidence reading can fall[\s\S]*?evidence concerns/,
  "Dashboard attention engine must frame verified unresolved work as evidence concerns, not trust verdicts."
);
assertEngineNotContains(
  /trust issue|trust problems|affecting trust|weakening trust|hurting trust|trust warning|trust can fall|trust it can cost|hurt trust|live issue to trust/i,
  "Dashboard attention engine must not frame unresolved tasks as trust issues or trust warnings."
);
assertContains(
  /classText: "Not shown yet"[\s\S]*?No cross-community consistency reading yet[\s\S]*?classText: "Not shown yet"[\s\S]*?Select your community to view local evidence[\s\S]*?classText: "Not shown yet"[\s\S]*?No local community reading yet/,
  "Dashboard CCI/Open Trust missing-reading states must use honest not-shown-yet language."
);
assertNotContains(
  /Your trust position|trust strength|current trust position|Fix trust first|Open your Trust"|trust pressure|Trust pressure|Trust warning|trust signals around this seller|GSN trust signal|weakening trust|weakens trust|TrustSlip story|Local trust is how|local community trust|local trust|trust path clearly/g,
  "Dashboard must frame early trust/CCI warnings as evidence readings, not trust-position or trust-signal verdicts."
);

assertContains(
  /Your visible community evidence is steady[\s\S]*?Fix evidence first[\s\S]*?current evidence reading is under pressure[\s\S]*?Open Trust Passport[\s\S]*?evidence pressure in your community[\s\S]*?Evidence pressure should be handled before new exposure[\s\S]*?GSN evidence signal[\s\S]*?Evidence warning[\s\S]*?Your current evidence needs careful review before the next decision/,
  "Dashboard must keep evidence-reading language across CCI fallback, repair notice, demand, and warning cards."
);

assertContains(
  /Understand the evidence path clearly/,
  "Dashboard setup route guidance must frame Trust Passport as an evidence path, not a trust path."
);

assertContains(
  /label: "Wider"[\s\S]*?value: cciDisplayText\(cci\)[\s\S]*?detail: "Cross-community signal"[\s\S]*?label: "TrustSlip"[\s\S]*?value: trustSlipCode \|\| "Not issued yet"/,
  "Dashboard passport signals must keep the approved Trust, wider consistency, and TrustSlip readings without exposing the internal CCI acronym."
);

assertContains(
  /order: 30,[\s\S]*?display: "grid"[\s\S]*?label: "Trust"[\s\S]*?label: "Wider"[\s\S]*?label: "TrustSlip"/,
  "Dashboard passport Trust / Wider / TrustSlip strip must remain visibly restored inside the passport pack."
);

assertContains(
  /<PictureFrameToolsControl[\s\S]*?open=\{passportPictureToolsOpen\}[\s\S]*?label="Frame tools"[\s\S]*?triggerHeight=\{isPhone \? 40 : 42\}[\s\S]*?label: "Upload"[\s\S]*?inputId: avatarInputId[\s\S]*?label: "Change"[\s\S]*?inputId: avatarInputId[\s\S]*?label: "Remove"[\s\S]*?disabled: !avatarSrc/,
  "Dashboard passport must keep one Frame tools button hiding active file-backed Upload, Change, and Remove actions."
);

assertContains(
  /label: "Visible"[\s\S]*?label: "Portable"[\s\S]*?label: "Usable"[\s\S]*?data-dashboard-passport-feature-status="true"[\s\S]*?aria-label=\{`\$\{item\.label\}: Trust Passport status`\}[\s\S]*?onClick=\{\(event\) => event\.stopPropagation\(\)\}[\s\S]*?onPointerDown=\{\(event\) => event\.stopPropagation\(\)\}[\s\S]*?cursor: "default"/,
  "Dashboard Visible, Portable, and Usable passport features must render as passive status surfaces."
);

assertNotContains(
  /label: "Visible"[\s\S]*?to: DASHBOARD_TARGETS\.TRUST[\s\S]*?label: "Portable"[\s\S]*?to: DASHBOARD_TARGETS\.TRUST[\s\S]*?label: "Usable"[\s\S]*?to: DASHBOARD_TARGETS\.TRUST|debugId=\{`dashboard\.passport-feature\.\$\{item\.label\.toLowerCase\(\)\}`\}[\s\S]*?openDashboardRoute\(event, item\.to\)|aria-label=\{`\$\{item\.label\}: open Trust Passport`\}/,
  "Dashboard Visible, Portable, and Usable passport features must not open Trust Passport when tapped."
);

assertContains(
  /DASHBOARD_AVATAR_LOCAL_FALLBACK_STORAGE_KEY[\s\S]*?dashboardAvatarLocalFallbackStorageKeysForUser[\s\S]*?dashboardAvatarLocalFallbackStorageKeys[\s\S]*?storedLocalFallbackAvatar[\s\S]*?usableBackendAvatar \|\| storedAvatar \|\| storedLocalFallbackAvatar[\s\S]*?readStoredImageExcept\(\s*\[\.\.\.dashboardAvatarStorageKeys,\s*\.\.\.dashboardAvatarLocalFallbackStorageKeys\][\s\S]*?writeStoredImage\(dashboardAvatarLocalFallbackStorageKeys,\s*localPreview\)/,
  "Dashboard profile picture must keep a local fallback copy so a Render upload URL failure does not blank the same-phone dashboard."
);

assertContains(
  /label: "TrustSlip"[\s\S]*?to: trustSlipCode[\s\S]*?DASHBOARD_TARGETS\.TRUST_SLIP_VERIFY[\s\S]*?encodeURIComponent\(trustSlipCode\)[\s\S]*?: DASHBOARD_TARGETS\.TRUST_SLIP_VERIFY/,
  "Dashboard passport TrustSlip surface must route to the TrustSlip Verify decoder, prefilled when a code exists."
);

assertContains(
  /data-dashboard-passport-reference="gsn-trust-card"[\s\S]*?Your trust[\s\S]*?first currency[\s\S]*?Frame tools[\s\S]*?aria-label="GSN Global Support Network connector"[\s\S]*?Global Support Network[\s\S]*?Verifiable identity you can see[\s\S]*?Your identity, anytime, anywhere[\s\S]*?Accepted with evidence where it matters[\s\S]*?<GSNBrandMark width=\{isPhone \? 70 : 90\}[\s\S]*?GSN ID Card[\s\S]*?Issued by GSN[\s\S]*?Status:/,
  "Dashboard passport must keep the supplied GSN trust-card reference treatment: framed headline, floating Frame tools, central GSN connector, light evidence icons, watermark, and truthful issued/status metadata."
);

assertContains(
  /passportGlobalIdDisplay[\s\S]*?debugId="dashboard\.passport-gsn-id-card"[\s\S]*?aria-label="Open your GSN ID Card"[\s\S]*?DASHBOARD_TARGETS\.CCI\}\?view=card&display=card-only[\s\S]*?GSN ID Card[\s\S]*?Open your official GSN identity card[\s\S]*?\{passportGlobalIdDisplay\}/,
  "Dashboard passport must make the visible GSN ID Card a direct, accessible card-only entry."
);

assertNotContains(
  /dashboard\.passport-global-id\.copy|Tap to copy|copyGlobalId|globalIdCopyStatus/,
  "Dashboard passport Global ID card must not expose the removed copy affordance."
);

assertContains(
  /debugId=\{`dashboard\.apps\.lane\.\$\{lane\.key\}`\}[\s\S]*?debugId=\{`dashboard\.apps\.tool\.\$\{(?:activeToolsLane|activeLane)\.key\}\.\$\{item\.label/,
  "Dashboard app launcher lanes and tool rows must keep dynamic debug IDs."
);

assertContains(
  /debugId=\{`dashboard\.focus\.check-in\.\$\{item\.id\}`\}[\s\S]*?debugId=\{`dashboard\.focus\.replan\.\$\{item\.id\}`\}[\s\S]*?debugId=\{`dashboard\.focus\.complete\.\$\{item\.id\}`\}/,
  "Dashboard focus commitment row actions must keep item-specific debug IDs."
);

assertContains(
  /const dashboardStableActionFrame = \([\s\S]*?height: stableHeight,[\s\S]*?minHeight: stableHeight,[\s\S]*?maxHeight: style\.maxHeight \?\? stableHeight[\s\S]*?transition: "none"[\s\S]*?const dashboardFillButton = \([\s\S]*?dashboardStableActionFrame\(\{/,
  "Dashboard route-local action helpers must turn min-height actions into fixed-height no-transition tap surfaces."
);

assertContains(
  /const dashboardAccordionButtonStyle = \([\s\S]*?const height = isPhone \? 74 : 76;[\s\S]*?return dashboardStableActionFrame\(\{[\s\S]*?height,[\s\S]*?minHeight: height,[\s\S]*?maxHeight: height[\s\S]*?transition: "none"[\s\S]*?const dashboardAccordionTitleStyle[\s\S]*?WebkitLineClamp: 1[\s\S]*?const dashboardAccordionSummaryStyle[\s\S]*?WebkitLineClamp: 1/,
  "Dashboard accordion buttons must keep fixed heights, no transition movement, and clamped title/summary text."
);

assertContains(
  /function dashboardLauncherButtonStyle\(isPhone: boolean\): React\.CSSProperties \{[\s\S]*?const height = isPhone \? 76 : 74;[\s\S]*?return dashboardStableActionFrame\(\{[\s\S]*?height,[\s\S]*?minHeight: height,[\s\S]*?maxHeight: height/,
  "Dashboard app launcher buttons must reserve fixed phone-safe heights."
);

if (findings.length > 0) {
  console.error("Dashboard action audit failed:");
  for (const finding of findings) {
    console.error(
      `- ${finding.file}:${finding.line} ${finding.message}\n  ${finding.text}`
    );
  }
  process.exit(1);
}

console.log("Dashboard action audit passed.");
