/* global console, process */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = join(frontendRoot, "..");

const files = {
  communityNotices: {
    path: "gmfn_backend/app/api/routes/community_notices.py",
    source: readFileSync(
      join(repoRoot, "gmfn_backend", "app", "api", "routes", "community_notices.py"),
      "utf8"
    ),
  },
  communityDomains: {
    path: "gmfn_backend/app/api/routes/community_domains.py",
    source: readFileSync(
      join(repoRoot, "gmfn_backend", "app", "api", "routes", "community_domains.py"),
      "utf8"
    ),
  },
  webPushRoute: {
    path: "gmfn_backend/app/api/routes/web_push.py",
    source: readFileSync(
      join(repoRoot, "gmfn_backend", "app", "api", "routes", "web_push.py"),
      "utf8"
    ),
  },
  webPushService: {
    path: "gmfn_backend/app/services/web_push_service.py",
    source: readFileSync(
      join(repoRoot, "gmfn_backend", "app", "services", "web_push_service.py"),
      "utf8"
    ),
  },
  backendRequirements: {
    path: "gmfn_backend/requirements.txt",
    source: readFileSync(join(repoRoot, "gmfn_backend", "requirements.txt"), "utf8"),
  },
  backendProductionEnvExample: {
    path: "gmfn_backend/.env.production.example",
    source: readFileSync(
      join(repoRoot, "gmfn_backend", ".env.production.example"),
      "utf8"
    ),
  },
  webPushRunbook: {
    path: "docs/WEB_PUSH_PRODUCTION_RUNBOOK.md",
    source: readFileSync(join(repoRoot, "docs", "WEB_PUSH_PRODUCTION_RUNBOOK.md"), "utf8"),
  },
  vapidGenerator: {
    path: "gmfn_backend/tools/generate_vapid_keys.py",
    source: readFileSync(
      join(repoRoot, "gmfn_backend", "tools", "generate_vapid_keys.py"),
      "utf8"
    ),
  },
  notificationService: {
    path: "gmfn_backend/app/services/notification_service.py",
    source: readFileSync(
      join(repoRoot, "gmfn_backend", "app", "services", "notification_service.py"),
      "utf8"
    ),
  },
  serviceWorker: {
    path: "frontend/public/sw.js",
    source: readFileSync(join(frontendRoot, "public", "sw.js"), "utf8"),
  },
  webPushClient: {
    path: "frontend/src/lib/webPush.ts",
    source: readFileSync(join(frontendRoot, "src", "lib", "webPush.ts"), "utf8"),
  },
  companionSettingsPanel: {
    path: "frontend/src/components/CompanionSettingsPanel.tsx",
    source: readFileSync(
      join(frontendRoot, "src", "components", "CompanionSettingsPanel.tsx"),
      "utf8"
    ),
  },
  companionLayer: {
    path: "frontend/src/components/CompanionLayer.tsx",
    source: readFileSync(
      join(frontendRoot, "src", "components", "CompanionLayer.tsx"),
      "utf8"
    ),
  },
  communityNoticeModal: {
    path: "frontend/src/components/CommunityNoticeModal.tsx",
    source: readFileSync(
      join(frontendRoot, "src", "components", "CommunityNoticeModal.tsx"),
      "utf8"
    ),
  },
  communityPage: {
    path: "frontend/src/pages/CommunityHomePage.tsx",
    source: readFileSync(
      join(frontendRoot, "src", "pages", "CommunityHomePage.tsx"),
      "utf8"
    ),
  },
  demandBoxPage: {
    path: "frontend/src/pages/DemandBoxPage.tsx",
    source: readFileSync(
      join(frontendRoot, "src", "pages", "DemandBoxPage.tsx"),
      "utf8"
    ),
  },
  marketplacePage: {
    path: "frontend/src/pages/MarketplacePage.tsx",
    source: readFileSync(
      join(frontendRoot, "src", "pages", "MarketplacePage.tsx"),
      "utf8"
    ),
  },
  communityDomainPage: {
    path: "frontend/src/pages/CommunityDomainDashboardPage.tsx",
    source: readFileSync(
      join(frontendRoot, "src", "pages", "CommunityDomainDashboardPage.tsx"),
      "utf8"
    ),
  },
  communityDomainSetupOverviewPanel: {
    path: "frontend/src/pages/communityDomainDashboard/SetupOverviewPanel.tsx",
    source: readFileSync(
      join(
        frontendRoot,
        "src",
        "pages",
        "communityDomainDashboard",
        "SetupOverviewPanel.tsx"
      ),
      "utf8"
    ),
  },
  api: {
    path: "frontend/src/lib/api.ts",
    source: readFileSync(join(frontendRoot, "src", "lib", "api.ts"), "utf8"),
  },
  communityNoticeTests: {
    path: "gmfn_backend/tests/test_community_notices.py",
    source: readFileSync(
      join(repoRoot, "gmfn_backend", "tests", "test_community_notices.py"),
      "utf8"
    ),
  },
  communityDomainTests: {
    path: "gmfn_backend/tests/test_community_domains.py",
    source: readFileSync(
      join(repoRoot, "gmfn_backend", "tests", "test_community_domains.py"),
      "utf8"
    ),
  },
};

files.marketplacePage.source = files.marketplacePage.source.replace(
  /<MarketplaceBoardSection[\s\S]*?\/>/,
  readFileSync(
    join(frontendRoot, "src", "pages", "marketplace", "MarketplaceBoardSection.tsx"),
    "utf8"
  )
);

files.communityDomainPage.source = files.communityDomainPage.source.replace(
  /<CommunityDomainRealLifeRecordPanel[\s\S]*?\/>/,
  readFileSync(
    join(
      frontendRoot,
      "src",
      "pages",
      "communityDomainDashboard",
      "RealLifeRecordPanel.tsx"
    ),
    "utf8"
  )
);

const communityDomainNoticeSurface = {
  path: `${files.communityDomainPage.path} + ${files.communityDomainSetupOverviewPanel.path}`,
  source: `${files.communityDomainPage.source}\n${files.communityDomainSetupOverviewPanel.source}`,
};

const findings = [];

function lineAt(source, index) {
  return source.slice(0, index).split(/\r?\n/).length;
}

function assertContains(file, pattern, message) {
  const { source, path } = file;
  const match = source.match(pattern);
  if (match) return;
  findings.push({
    path,
    line: 1,
    message,
    text: "Expected notice-board phone notification contract pattern was not found.",
  });
}

function assertDoesNotContain(file, pattern, message) {
  const { source, path } = file;
  const match = pattern.exec(source);
  if (!match) return;
  findings.push({
    path,
    line: lineAt(source, match.index),
    message,
    text: match[0].replace(/\s+/g, " ").slice(0, 220),
  });
}

assertContains(
  files.communityNotices,
  /from app\.services\.notification_service import create_notification[\s\S]*?from app\.services\.web_push_service import dispatch_web_push_for_notifications[\s\S]*?COMMUNITY_NOTICE_EVENT = "community\.notice\.posted"/,
  "Marketplace/community official notices must keep using the dedicated community.notice.posted notification kind."
);

assertContains(
  files.communityNotices,
  /def _active_notice_recipient_ids\([\s\S]*?ClanMembership\.left_at\.is_\(None\)[\s\S]*?if user_id == int\(poster_user_id\) or user_id in seen:[\s\S]*?recipient_ids\.append\(user_id\)/,
  "Marketplace/community notice recipients must stay limited to active members of the selected community, excluding the poster."
);

assertContains(
  files.communityNotices,
  /create_notification\([\s\S]*?kind=COMMUNITY_NOTICE_EVENT[\s\S]*?action_url=f"\/app\/marketplace\?clan_id=\{int\(clan_id\)\}#marketplace-official-board"[\s\S]*?action_label="Open Official Board"[\s\S]*?commit=False/,
  "Marketplace/community notice notifications must deep-link to the selected Marketplace Official Board."
);

assertContains(
  files.communityNotices,
  /db\.commit\(\)[\s\S]*?dispatch_web_push_for_notifications\(db, notification_rows\)/,
  "Marketplace/community notice batches must dispatch Web Push only after the notification rows commit."
);

assertContains(
  files.communityNotices,
  /"notification_kind": COMMUNITY_NOTICE_EVENT[\s\S]*?"notifications_created": int\(notifications_created\)/,
  "Marketplace/community notice responses must report notification creation and the no-broadcast boundary."
);

assertContains(
  files.communityNotices,
  /"The notice belongs to this selected community or marketplace only\.[\s\S]*?"community; it does not broadcast to other marketplaces, communities,/,
  "Marketplace/community notice responses must state that notices do not broadcast beyond the selected marketplace/community."
);

assertContains(
  files.communityNotices,
  /MarketplaceRequest[\s\S]*?def _notice_board_demand_signals[\s\S]*?"demand_signals_enabled": True[\s\S]*?"demand_signal_count"[\s\S]*?"demand_signals"[\s\S]*?"Responding stays in DemandBox/,
  "Marketplace/community notice-list responses must include read-only DemandBox signals without turning them into notices."
);

assertContains(
  files.communityNotices,
  /NOTICE_EXPIRY_STANDARD = "standard"[\s\S]*?NOTICE_EXPIRY_URGENT = "urgent"[\s\S]*?NOTICE_EXPIRY_EVENT = "event"[\s\S]*?NOTICE_EXPIRY_PINNED = "pinned"[\s\S]*?def _notice_effective_expires_at\([\s\S]*?created \+ timedelta\(days=NOTICE_STANDARD_VISIBLE_DAYS\)[\s\S]*?def _notice_is_expired\([\s\S]*?archived_notice_count/,
  "Marketplace/community notices must keep active-board expiry metadata, legacy created-at expiry fallback, active filtering, and Community Memory preservation."
);

assertContains(
  files.communityNotices,
  /def list_notices\([\s\S]*?limit: int = Query\(default=10, ge=1, le=10\)[\s\S]*?scope: Literal\["selected", "my_communities"\][\s\S]*?"notices": notices\[: int\(limit\)\]/,
  "Community Bulletin list responses must default to 10 live announcements, cap caller requests at 10, and support selected/all-my-communities read scopes."
);

assertContains(
  files.communityNotices,
  /def _active_notice_read_clan_ids[\s\S]*?ClanMembership\.user_id == int\(current_user\.id\)[\s\S]*?ClanMembership\.left_at\.is_\(None\)[\s\S]*?"source_community_count": len\(read_clan_ids\)/,
  "All-communities Bulletin reading must stay limited to active memberships for the signed-in member."
);

assertContains(
  files.api,
  /export async function listCommunityNotices\(params: \{[\s\S]*?scope\?: "selected" \| "my_communities"[\s\S]*?`\/community-notices\$\{buildQuery\(\{[\s\S]*?limit: params\.limit \?\? 10[\s\S]*?scope: params\.scope/,
  "Frontend Community Bulletin helper must request up to 10 announcements and carry the selected/all-my-communities scope."
);
assertContains(
  files.communityNotices,
  /Expired notices leave the active board[\s\S]*?remain in Community Memory/,
  "Marketplace/community notice response must explain that expired notices leave the board without being deleted."
);

assertContains(
  files.communityDomains,
  /from app\.services\.notification_service import create_notification[\s\S]*?from app\.services\.web_push_service import dispatch_web_push_for_notifications[\s\S]*?COMMUNITY_DOMAIN_NOTICE_EVENT = "community_domain\.notice\.posted"/,
  "Community Domain official notices must keep using the dedicated community_domain.notice.posted notification kind."
);

assertContains(
  files.communityDomains,
  /def _active_community_domain_notice_recipient_ids\([\s\S]*?CommunityDomainMembership\.status == "active"[\s\S]*?if user_id == int\(poster_user_id\) or user_id in seen:[\s\S]*?recipient_ids\.append\(user_id\)/,
  "Community Domain notice recipients must stay limited to active members of the selected domain, excluding the poster."
);

assertContains(
  files.communityDomains,
  /create_notification\([\s\S]*?kind=COMMUNITY_DOMAIN_NOTICE_EVENT[\s\S]*?action_url=f"\/app\/community-domain\/\{int\(domain\.id\)\}#community-domain-official-board"[\s\S]*?action_label="Open Notice Board"[\s\S]*?commit=False/,
  "Community Domain notice notifications must deep-link to the selected domain board."
);

assertContains(
  files.communityDomains,
  /db\.commit\(\)[\s\S]*?dispatch_web_push_for_notifications\(db, notification_rows\)/,
  "Community Domain notice batches must dispatch Web Push only after the notification rows commit."
);

assertContains(
  files.communityDomains,
  /"notifications_created": int\(notifications_created\)[\s\S]*?"notification_kind": COMMUNITY_DOMAIN_NOTICE_EVENT/,
  "Community Domain notice responses must report notification creation and the no-broadcast boundary."
);

assertContains(
  files.communityDomains,
  /"The notice belongs to this selected Community Domain only\.[\s\S]*?"Community Domain; it does not broadcast to other domains or communities\./,
  "Community Domain notice responses must state that notices do not broadcast beyond the selected domain."
);

assertContains(
  files.companionLayer,
  /const PHONE_TRIGGER_NOTIFICATION_KINDS = new Set\(\[[\s\S]*?"community\.notice\.posted"[\s\S]*?"community_domain\.notice\.posted"[\s\S]*?\]\)/,
  "CompanionLayer must treat both notice-board notification kinds as phone-facing triggers."
);

assertContains(
  files.companionLayer,
  /kind === "community\.notice\.posted"[\s\S]*?\? "community-notice-board"[\s\S]*?: kind === "community_domain\.notice\.posted"[\s\S]*?\? "community-domain-notice-board"[\s\S]*?: "notification-feed"/,
  "CompanionLayer must preserve notice-board source labels for phone-facing cycles."
);

assertContains(
  files.webPushService,
  /WEB_PUSH_NOTIFICATION_KINDS = \{[\s\S]*?"community\.notice\.posted"[\s\S]*?"community\.notice\.submitted"[\s\S]*?"community\.notice\.review_decided"[\s\S]*?"community_domain\.notice\.posted"[\s\S]*?\}[\s\S]*?def dispatch_web_push_for_notification\([\s\S]*?kind not in WEB_PUSH_NOTIFICATION_KINDS[\s\S]*?web_push_runtime_status\(\)[\s\S]*?_send_web_push_payload/,
  "Web Push delivery must stay limited to official notice-board and Community Records review notification kinds."
);

assertContains(
  files.backendRequirements,
  /^pywebpush\s*$/m,
  "Backend production requirements must install pywebpush for real Web Push delivery."
);

assertContains(
  files.backendProductionEnvExample,
  /GSN_WEB_PUSH_PUBLIC_KEY=[\s\S]*?GSN_WEB_PUSH_PRIVATE_KEY=[\s\S]*?GSN_WEB_PUSH_SUBJECT=mailto:/,
  "Backend production env example must document the VAPID keys required for live Web Push."
);

assertContains(
  files.webPushRunbook,
  /python gmfn_backend\\tools\\generate_vapid_keys\.py[\s\S]*?GET \/web-push\/status[\s\S]*?If `configured` is `false`, do not claim live phone push\.[\s\S]*?Do not add more notification kinds to Web Push without an explicit product/,
  "Web Push production runbook must document key generation, status verification, and the push expansion boundary."
);

assertContains(
  files.vapidGenerator,
  /ec\.generate_private_key\(ec\.SECP256R1\(\)\)[\s\S]*?GSN_WEB_PUSH_PUBLIC_KEY=[\s\S]*?GSN_WEB_PUSH_PRIVATE_KEY=[\s\S]*?GSN_WEB_PUSH_SUBJECT=/,
  "Backend VAPID helper must generate P-256 Web Push keys without storing secrets."
);

assertContains(
  files.notificationService,
  /create_notification\([\s\S]*?db\.commit\(\)[\s\S]*?dispatch_web_push_for_notification\(db, row\)[\s\S]*?Push delivery is best-effort; the GSN notification row is the truth\./,
  "Committed notification creation must attempt best-effort Web Push without making push delivery the source of truth."
);

assertContains(
  files.webPushRoute,
  /APIRouter\(prefix="\/web-push"[\s\S]*?@router\.get\("\/status"\)[\s\S]*?@router\.post\("\/subscriptions"\)[\s\S]*?@router\.delete\("\/subscriptions"\)[\s\S]*?@router\.post\("\/test"\)[\s\S]*?dispatch_web_push_test_to_user\(db, user_id=int\(current_user\.id\)\)/,
  "Web Push API must remain limited to authenticated status/register/unregister plus current-user self-test endpoints."
);

assertContains(
  files.webPushService,
  /def dispatch_web_push_test_to_user\(db: Session, \*, user_id: int\)[\s\S]*?\.filter\(WebPushSubscription\.user_id == int\(user_id\)\)[\s\S]*?\.filter\(WebPushSubscription\.is_active\.is_\(True\)\)[\s\S]*?"kind": "web_push\.test"[\s\S]*?_send_web_push_payload/,
  "Web Push self-test must send only to the signed-in user's own active subscriptions."
);

assertContains(
  files.serviceWorker,
  /self\.addEventListener\("push"[\s\S]*?action_url[\s\S]*?showNotification\(title[\s\S]*?self\.addEventListener\("notificationclick"[\s\S]*?actionUrl[\s\S]*?clients\.openWindow/,
  "Service worker must display pushed GSN notifications and deep-link clicks."
);

assertContains(
  files.webPushClient,
  /syncGsnWebPushSubscription[\s\S]*?Notification\.permission[\s\S]*?getWebPushStatus\(\)[\s\S]*?registration\.pushManager\.subscribe[\s\S]*?registerWebPushSubscription/,
  "Frontend Web Push helper must subscribe through the service worker and register the subscription with GSN."
);

assertContains(
  files.companionSettingsPanel,
  /systemPushEnabled[\s\S]*?requestCompanionNotificationPermission\(\)[\s\S]*?syncGsnWebPushSubscription\(\)[\s\S]*?unregisterCurrentWebPushSubscription\(\)/,
  "Companion settings must keep Web Push registration tied to the user's system-notification opt-in."
);

assertContains(
  files.marketplacePage,
  /id="marketplace-official-board"[\s\S]*?Official notices for this selected marketplace\/community only\.[\s\S]*?not broadcast to your other marketplaces/,
  "Marketplace must keep the Official Board anchored and scoped to the selected marketplace/community."
);

assertContains(
  files.marketplacePage,
  /DemandBox signals[\s\S]*?read-only\s+[\s\S]*?pointers[\s\S]*?responding, contact, terms, and closure stay[\s\S]*?inside[\s\S]*?DemandBox[\s\S]*?Respond in DemandBox/,
  "Marketplace Official Board must show DemandBox signals as read-only pointers, not as a second response surface."
);

assertContains(
  files.communityDomainPage,
  /id="community-domain-official-board"/,
  "Community Domain dashboard must keep the Official Board anchored and scoped to the selected domain."
);

assertContains(
  communityDomainNoticeSurface,
  /Official Board[\s\S]*?Notices for this Community Domain only\.[\s\S]*?limited\s+to[\s\S]*?active members of this selected\s+Community Domain/,
  "Community Domain dashboard must state that notices stay inside the selected domain."
);

assertContains(
  communityDomainNoticeSurface,
  /function officialBoardHeaderStyle\(\)[\s\S]*?gridTemplateColumns:\s*"repeat\(auto-fit, minmax\(min\(100%, 260px\), 1fr\)\)"[\s\S]*?<div style=\{officialBoardHeaderStyle\(\)\}>[\s\S]*?Notices for this Community Domain only\./,
  "Community Domain Official Board header must keep the responsive grid that prevents phone text from collapsing into one-word columns."
);

assertContains(
  files.communityDomains,
  /COMMUNITY_DOMAIN_NOTICE_EXPIRY_STANDARD = "standard"[\s\S]*?COMMUNITY_DOMAIN_NOTICE_EXPIRY_URGENT = "urgent"[\s\S]*?COMMUNITY_DOMAIN_NOTICE_EXPIRY_EVENT = "event"[\s\S]*?COMMUNITY_DOMAIN_NOTICE_EXPIRY_PINNED = "pinned"[\s\S]*?def _community_domain_notice_effective_expires_at\([\s\S]*?created \+ timedelta\(days=COMMUNITY_DOMAIN_NOTICE_STANDARD_VISIBLE_DAYS\)[\s\S]*?def _community_domain_notice_is_expired\([\s\S]*?archived_notice_count/,
  "Community Domain notices must keep active-board expiry metadata, legacy created-at expiry fallback, active filtering, and Community Memory preservation."
);

assertContains(
  files.communityDomains,
  /Expired notices leave the active board[\s\S]*?remain in Community Memory/,
  "Community Domain notice response must explain that expired notices leave the board without being deleted."
);

assertContains(
  files.communityNoticeModal,
  /Expired notices leave[\s\S]*?Community Memory[\s\S]*?Active board time[\s\S]*?Normal - 7 days[\s\S]*?Urgent - 48 hours[\s\S]*?Until event date[\s\S]*?Pinned until admin changes it/,
  "Community notice modal must let posters choose a clear active-board lifetime."
);

assertContains(
  files.communityNoticeModal,
  /createPortal\(dialog, document\.body\)/,
  "Community notice modal must render through a viewport portal."
);
assertContains(
  files.communityNoticeModal,
  /const overlayStyle[\s\S]*?zIndex:\s*5600[\s\S]*?alignItems:\s*"center"[\s\S]*?padding:\s*"max\(14px, env\(safe-area-inset-top\)\) 14px max\(22px, env\(safe-area-inset-bottom\)\)"[\s\S]*?overflowX:\s*"hidden"/,
  "Community notice modal overlay must stay inside the phone viewport and safe areas."
);
assertContains(
  files.communityNoticeModal,
  /const modalStyle[\s\S]*?maxHeight:\s*"calc\(100dvh - max\(36px, env\(safe-area-inset-top\) \+ env\(safe-area-inset-bottom\)\)\)"[\s\S]*?paddingBottom:\s*0[\s\S]*?overflowX:\s*"hidden"/,
  "Community notice modal must scroll vertically without horizontal overflow."
);
assertContains(
  files.communityNoticeModal,
  /const composerTextareaStyle[\s\S]*?minHeight:\s*74[\s\S]*?maxHeight:\s*190[\s\S]*?resize:\s*"none"/,
  "Community notice composer must grow naturally within a bounded phone height."
);
assertContains(
  files.communityNoticeModal,
  /const actionsStyle[\s\S]*?position:\s*"sticky"[\s\S]*?padding:\s*"10px 16px max\(14px, env\(safe-area-inset-bottom\)\)"[\s\S]*?gridTemplateColumns:\s*"minmax\(0, 0\.82fr\) minmax\(0, 1\.18fr\)"/,
  "Community notice actions must remain reachable above the phone bottom navigation."
);

assertContains(
  files.communityPage,
  /function noticeEmbeddedEventDate[\s\S]*?NOTICE_EMBEDDED_DATE_RE[\s\S]*?function noticeEffectiveExpiresAt[\s\S]*?createdAt\.getTime\(\) \+ ttlMs[\s\S]*?function isNoticeVisibleOnBoard[\s\S]*?active_board_status[\s\S]*?No new announcement\./,
  "Community Home bulletin must defensively hide legacy expired notices and use the agreed no-new-announcement empty state."
);
assertContains(
  files.communityNotices,
  /NOTICE_PREVIOUS_ANNOUNCEMENT_LIMIT = 10[\s\S]*?CENTRAL_DOMAIN_NOTICE_EVENT = "community_domain\.notice\.posted"[\s\S]*?def _central_notice_visible_domain_map[\s\S]*?CommunityDomain\.clan_id == int\(clan_id\)[\s\S]*?CENTRAL_DOMAIN_FEATURE_MODE_OFF[\s\S]*?domain_notice_rows[\s\S]*?previous_announcements[\s\S]*?previous_announcement_limit/,
  "Community notices API must remain the central board feed for ordinary community notices plus eligible linked Community Domain notices, with a 10-item previous-announcement trail."
);

assertContains(
  files.communityPage,
  /function isCommunityDomainNotice[\s\S]*?community_domain_notice_board[\s\S]*?scope === "community_domain"[\s\S]*?kind\.includes\("domain"\)[\s\S]*?function noticeKindLabel[\s\S]*?isCommunityDomainNotice\(item\)[\s\S]*?Official domain[\s\S]*?source_domain_name[\s\S]*?source_domain_code[\s\S]*?`\$\{domainName\} \(\$\{domainCode\}\)`/,
  "Community Home must label linked Community Domain notices as official-domain items on the shared Bulletin."
);

assertContains(
  files.communityPage,
  /communityPreviousAnnouncements[\s\S]*?previous_announcements[\s\S]*?communityPreviousAnnouncementItems[\s\S]*?Bulletin history \(\$\{communityPreviousAnnouncementItems\.length\}\)[\s\S]*?Previous announcements[\s\S]*?Last \{communityPreviousAnnouncementItems\.length\}\/10/,
  "Community Home must render expired board items in a compact previous-announcements trail capped at 10."
);

assertContains(
  files.communityPage,
  /Announcement sent to \$\{selectedClanName\} for admin approval\.[\s\S]*?Announcement posted in \$\{selectedClanName\}\. Only members of this community can see it\./,
  "Community Bulletin posting must confirm the exact destination community and its member-only visibility boundary."
);

assertContains(
  files.demandBoxPage,
  /Demand posted in \$\{currentCommunityName\}\. It appears in DemandBox, not the Community Bulletin\./,
  "DemandBox posting must not let a voice request look like a Community Bulletin announcement."
);

assertContains(
  files.communityDomainSetupOverviewPanel,
  /function noticeEmbeddedEventDate[\s\S]*?NOTICE_EMBEDDED_DATE_RE[\s\S]*?function noticeEffectiveExpiresAt[\s\S]*?createdAt\.getTime\(\) \+ ttlMs[\s\S]*?function noticeIsVisible[\s\S]*?active_board_status[\s\S]*?visibleDomainNotices[\s\S]*?No new announcement\.[\s\S]*?Community Memory/,
  "Community Domain Official Board must defensively hide stale notice rows and use the agreed no-new-announcement empty state."
);

assertContains(
  files.api,
  /export async function sendWebPushTestNotification\(\): Promise<any> \{[\s\S]*?httpJson\("\/web-push\/test", "POST", undefined, \{ quiet: true \}\)/,
  "Frontend API must expose only the authenticated current-user Web Push self-test call."
);

assertContains(
  files.companionSettingsPanel,
  /sendWebPushTestNotification[\s\S]*?debugId="companion-settings\.push\.test"[\s\S]*?Test phone notification/,
  "Companion settings must expose a user-triggered test phone notification button."
);

assertContains(
  files.api,
  /export async function listCommunityNotices\([\s\S]*?\/community-notices[\s\S]*?export async function createCommunityNotice\([\s\S]*?httpJson\("\/community-notices", "POST", payload\)/,
  "Frontend API helpers must keep the marketplace/community notice-board calls."
);

assertContains(
  files.api,
  /export async function listCommunityDomainNotices\([\s\S]*?\/community-domains\/\$\{encodeURIComponent\([\s\S]*?\)\}\/notices[\s\S]*?export async function createCommunityDomainNotice\([\s\S]*?\/community-domains\/\$\{encodeURIComponent\(String\(communityDomainId\)\)\}\/notices/,
  "Frontend API helpers must keep the Community Domain notice-board calls."
);

assertContains(
  files.communityNoticeTests,
  /notification_kind"\] == "community\.notice\.posted"[\s\S]*?notifications_created"\] == 1[\s\S]*?\/app\/marketplace\?clan_id=1#marketplace-official-board[\s\S]*?Open Official Board/,
  "Marketplace/community notice tests must assert notification kind, count, and board CTA."
);
assertContains(
  files.communityNoticeTests,
  /test_community_notice_board_includes_linked_domain_notices_and_previous_trail[\s\S]*?community_domain\.notice\.posted[\s\S]*?community_domain_notice_board[\s\S]*?notice_scope"\] == "community_domain"[\s\S]*?previous_announcement_limit"\] == 10[\s\S]*?len\(payload\["previous_announcements"\]\) == 10/,
  "Community notice backend tests must prove the shared board aggregates linked Community Domain notices and caps previous announcements."
);

assertContains(
  files.communityDomainTests,
  /notification_kind"\] == "community_domain\.notice\.posted"[\s\S]*?notifications_created"\] == 1[\s\S]*?\/app\/community-domain\/\{domain_id\}#community-domain-official-board[\s\S]*?Open Notice Board/,
  "Community Domain notice tests must assert notification kind, count, and board CTA."
);

assertDoesNotContain(
  files.communityNotices,
  /kind=["']assistant\.nudge["']|kind=["']broadcast/i,
  "Marketplace/community official board notices must not be downgraded into generic nudges or broadcasts."
);

assertDoesNotContain(
  files.communityDomains,
  /kind=["']assistant\.nudge["']|kind=["']broadcast/i,
  "Community Domain official board notices must not be downgraded into generic nudges or broadcasts."
);

if (findings.length > 0) {
  console.error("Notice-board phone notification audit failed:");
  for (const finding of findings) {
    console.error(
      `- ${finding.path}:${finding.line} ${finding.message}\n  ${finding.text}`
    );
  }
  process.exit(1);
}

console.log(
  "Notice-board phone notification audit passed: scoped notice boards create notification rows, trigger Web Push delivery when configured, and still feed Companion phone-facing fallback."
);
