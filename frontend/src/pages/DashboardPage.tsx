import React, { useEffect, useMemo, useRef, useState } from "react";
import GSNBrandMark from "../components/GSNBrandMark";
import { GsnLegacyIcon, type GsnIconName } from "../components/GsnLegacyIcon";
import PictureFrameToolsControl from "../components/PictureFrameToolsControl";
import DashboardCompactIdentityHero from "../components/dashboard/DashboardCompactIdentityHero";
import DashboardCommerceAnalyticsCard from "../components/dashboard/DashboardCommerceAnalyticsCard";
import DashboardLegacyThinkApply from "../components/dashboard/DashboardLegacyThinkApply";
import DashboardMarketWisdomFeedback, {
  type MarketWisdomFeedbackOption,
  type MarketWisdomFeedbackValue,
} from "../components/dashboard/DashboardMarketWisdomFeedback";
import {
  AUTHENTICATED_STATIC_NEON_STAGE,
  authenticatedStaticNeonAction,
  authenticatedStaticNeonFrame,
} from "../design/authenticatedNeon";
import { StableButton, StableDisclosureSummary } from "../components/StableButton";
import dashboardDemandMarket from "../assets/dashboard/dashboard-demand-market.jpg";
import dashboardFocusGrowth from "../assets/dashboard/dashboard-focus-growth.jpg";
import dashboardLegacyDestination from "../assets/dashboard/dashboard-legacy-bridging-same-owner-v2.webp";
import dashboardLegacyLearning from "../assets/gsn-icons/icon-legacy-learning-mentorship-3d.webp";
import dashboardLegacyTakeawayLight from "../assets/dashboard/dashboard-legacy-takeaway-light-v1.webp";
import dashboardLegacyTarget from "../assets/dashboard/dashboard-legacy-target-v1.webp";
import dashboardTrustSlipVerification from "../assets/dashboard/dashboard-trustslip-verification.jpg";
import { useLocation, useNavigate } from "react-router-dom";
import { navigateWithOrigin } from "../lib/nav";
import {
  getCommunityJoinRequests,
  getClanTrustScoreExplained,
  getCurrentClan,
  getDailyInsight,
  getMarketWisdomRecommendation,
  getMe,
  getMyAttentionSpine,
  getMyNotifications,
  getMyPipelineCreditServiceBalance,
  getMyRoscaObligations,
  getMyTrustSlip,
  getSelectedClanId,
  getStoredGmfnId,
  setSelectedClanId,
  listMarketplaceRequests,
  markNotificationRead,
  removeMyProfileImage,
  recordMarketWisdomExposure,
  recordFocusCommitmentTrustEvent,
  sendMarketWisdomFeedback,
  uploadMyProfileImageFile,
} from "../lib/api";
import { publicShopSocialPreviewUrl } from "../lib/publicLinks";
import {
  buildGuidanceSnapshot,
  type GuidanceSnapshot,
} from "../lib/guidance";
import { resolveCtaTarget, type CtaIntent } from "../lib/ctaTargets";
import {
  getFeaturedGmfnCapability,
  getGmfnCapability,
  getGmfnCapabilityGuideLine,
} from "../lib/gmfnCapabilities";
import {
  getSmartMarketWisdomPair,
  marketWisdomPairFromDailyInsight,
  type MarketWisdomPair,
} from "../lib/marketWisdom";
import { legacyStructureForWisdom } from "../lib/legacyTaxonomy";
import {
  buildDashboardNextRouteCopy,
  buildDashboardTrustAttentionCore,
  buildDashboardTrustNoticeCopy,
  getDashboardRouteSurfaceLabel,
} from "../lib/dashboardUserGuidance";
import {
  readDashboardAppUsage,
  sortAppUsageRows,
  type AppUseRecord,
} from "../lib/dashboardAppUsage";
import {
  buildAttentionSpineSummary,
  type AttentionSpineSignal,
  type AttentionSpineUrgency,
} from "../lib/attentionSpine";
import {
  buildDashboardAttentionSignal,
  type DashboardAttentionStoredState,
  defaultDashboardAttentionStoredState,
  markDashboardAttentionActed,
  markDashboardAttentionDismissed,
  markDashboardAttentionShown,
  normalizeDashboardAttentionStoredState,
} from "../lib/dashboardAttentionEngine";
import {
  classifyDashboardTrustEvidence,
  dashboardNotificationRequiresAttention,
  reconcileDashboardGuidanceNotification,
} from "../lib/dashboardTrustSemantics";
import { prepareSpotlightImageFile as prepareDashboardAvatarImageFile } from "../lib/spotlightMediaPrep";


import { getContextualEvidencePosture } from "../lib/trustBandLanguage";

const DashboardToolsSection = React.lazy(() =>
  import("../components/dashboard/DashboardToolsSection")
);
const DashboardInboxSection = React.lazy(() =>
  import("../components/dashboard/DashboardInboxSection")
);

type JoinRequestItem = {
  id?: number;
  clan_id?: number;
  clan_name?: string | null;
  applicant_email?: string | null;
  status?: string | null;
  approvals?: number;
  required_approvals?: number;
};

type DemandItem = {
  id?: number;
  user_id?: number | string | null;
  is_mine?: boolean;
  mine?: boolean;
  requester_user_id?: number | string | null;
  title?: string;
  description?: string | null;
  status?: string;
  urgency?: string | null;
  area?: string | null;
  payment_mode?: string | null;
  requester_trust_band?: string | null;
  requester_display_name?: string | null;
  requester_name?: string | null;
  requester_nickname?: string | null;
  requester_email?: string | null;
  requester_gmfn_id?: string | null;
  clan_id?: number | string | null;
  clan_name?: string | null;
  marketplace_name?: string | null;
  created_at?: string | null;
  allow_trust_credit?: boolean;
};
type NoticeItem = {
  id?: number;
  kind?: string;
  title?: string;
  message?: string;
  action_url?: string | null;
  action_label?: string | null;
  is_read?: boolean;
  created_at?: string | null;
  attention_actionable?: boolean;
};

type ReadingState = {
  classText: string;
  postureSource: string;
  tone: "green" | "yellow" | "red" | "neutral";
  statusText: string;
  whyText: string;
};

type DashboardUIState = {
  routesExpanded: boolean;
  appsExpanded: boolean;
  inboxExpanded: boolean;
  pulseExpanded: boolean;
  trustExpanded: boolean;
};

type DashboardToolsLaneKey = "evidence" | "work" | "community";

type DashboardToolsLane = {
  key: DashboardToolsLaneKey;
  label: string;
  detail: string;
  items: {
    label: string;
    to: string;
  }[];
};

type DashboardNoticeItem = {
  id: string;
  notificationId?: number;
  kind?: string;
  title: string;
  detail: string;
  ctaLabel: string;
  ctaTo: string;
  unread: boolean;
  source: string;
  bucket: "actNow" | "dueSoon" | "watch";
  score: number;
  attentionActionable: boolean;
};

type DashboardNoticeSummary = {
  allRows: DashboardNoticeItem[];
  actNow: DashboardNoticeItem[];
  dueSoon: DashboardNoticeItem[];
  watch: DashboardNoticeItem[];
  unread: DashboardNoticeItem[];
  counts: {
    actNow: number;
    dueSoon: number;
    watch: number;
    unread: number;
    actionable: number;
  };
};

type DashboardNoticePreviewTone = "red" | "yellow" | "blue" | "slate";

type DashboardNoticeSourceGroup = {
  key: string;
  title: string;
  detail: string;
  count: number;
  unreadCount: number;
  actNowCount: number;
  dueSoonCount: number;
  watchCount: number;
  to: string;
  ctaLabel: string;
  tone: DashboardNoticePreviewTone;
  rows: DashboardNoticeItem[];
};

type DashboardNoticeQuickGroupKey = "act-now" | "due-soon" | "unread";

type UserOperationalClass =
  | "repair"
  | "approval"
  | "setup"
  | "seller"
  | "demand"
  | "steady";

type IntelligentRoute = {
  key: string;
  label: string;
  detail: string;
  to: string;
  reason?: string;
};

type FocusCommitmentCategory =
  | "savings"
  | "business"
  | "sales"
  | "inventory"
  | "service"
  | "repayment"
  | "community"
  | "volunteer"
  | "payment"
  | "delivery"
  | "followup"
  | "project"
  | "attendance";

type FocusCommitmentCadence = "weekly" | "monthly";

type FocusCommitmentStatus = "onTrack" | "watch" | "behind" | "completed";

type FocusCommitmentDueIntelligence = {
  status: FocusCommitmentStatus;
  label: string;
  detail: string;
  urgencyRank: number;
  dueIn: number | null;
  reviewIn: number | null;
};

type FocusCommitmentPrivacyLevel =
  | "private"
  | "community-admin"
  | "evidence-ready";

type FocusCommitment = {
  id: string;
  title: string;
  category: FocusCommitmentCategory;
  targetValue: number | null;
  currentValue: number | null;
  unit: string;
  startDate: string;
  dueDate: string;
  cadence: FocusCommitmentCadence;
  nextCheckInDate: string;
  note?: string;
  responsibleParty?: string;
  externalLink?: string;
  privacyLevel?: FocusCommitmentPrivacyLevel;
  createdAt: string;
  updatedAt: string;
  completedAt?: string | null;
  archived?: boolean;
};

type FocusCommitmentEventKind =
  | "created"
  | "checkin"
  | "milestone"
  | "replan"
  | "complete"
  | "missed-reported";

type FocusCommitmentEvent = {
  id: string;
  commitmentId: string;
  kind: FocusCommitmentEventKind;
  createdAt: string;
  progressValue?: number | null;
  note?: string;
};

type FocusCommitmentDraft = {
  title: string;
  category: FocusCommitmentCategory;
  targetValue: string;
  unit: string;
  dueDate: string;
  cadence: FocusCommitmentCadence;
  note: string;
  responsibleParty: string;
  externalLink: string;
  privacyLevel: FocusCommitmentPrivacyLevel;
};

type FocusCommitmentSummary = {
  active: FocusCommitment[];
  onTrackCount: number;
  watchCount: number;
  behindCount: number;
  completedCount: number;
  nextReviewLabel: string;
  disciplineLine: string;
};

type RoscaFocusObligation = {
  id: number;
  kind?: string;
  source?: string;
  clan_id?: number;
  cycle_id?: string;
  cycle_title?: string;
  round_number?: number;
  total_rounds?: number;
  amount?: string;
  currency?: string;
  remaining_amount?: string;
  due_at?: string | null;
  reference_display?: string;
  status?: string;
  status_group?: "on_track" | "watch" | "behind" | "partial" | string;
  action_url?: string;
  action_label?: string;
  plain_language?: string;
  writes_commitment_trust_event?: boolean;
};

const DASHBOARD_UI_STORAGE_KEY = "gmfn.dashboard.ui.v8";
const DASHBOARD_AVATAR_STORAGE_KEY = "gmfn.member.avatar";
const DASHBOARD_AVATAR_LOCAL_FALLBACK_STORAGE_KEY =
  "gmfn.member.avatar.localFallback";
const DASHBOARD_ATTENTION_STORAGE_KEY = "gmfn.dashboard.attention.v2";
const DASHBOARD_FOCUS_COMMITMENTS_STORAGE_KEY =
  "gmfn.dashboard.focus-commitments.v1";
const DASHBOARD_FOCUS_EVENTS_STORAGE_KEY =
  "gmfn.dashboard.focus-events.v1";
const DASHBOARD_AVATAR_MAX_BYTES = 360 * 1024;
const DASHBOARD_AVATAR_MAX_DIMENSION = 1280;
const DASHBOARD_PHOTO_TEXT_SCRIM =
  "linear-gradient(90deg, rgba(255,255,255,0.98) 0%, rgba(255,255,255,0.94) 28%, rgba(255,255,255,0.44) 42%, rgba(255,255,255,0.06) 55%, rgba(255,255,255,0) 68%)";
const PUBLIC_ROUTE_PREFIXES = [
  "guide",
  "create",
  "join",
  "pending-approval",
  "join-request",
  "join-approval",
  "approved",
  "activate",
  "activate-membership",
  "existing",
  "founder",
  "public-create",
  "register",
  "finance",
  "finances",
  "financials",
  "open-finance",
];

const PRE_AUTH_ROUTE_PREFIXES = ["cover", "welcome", "login"];

const DASHBOARD_TARGETS = {
  DASHBOARD: "/app/dashboard",
  COMMUNITY: "/app/community",
  MARKETPLACE: "/app/marketplace",
  FINANCE: "/app/finance",
  COMMITMENTS: "/app/commitments",
  MONEY_IN: "/app/payment/pool",
  MONEY_OUT: "/app/withdrawal-instructions",
  TRUST: "/app/trust",
  TRUST_SLIP: "/app/trust-slip",
  TRUST_SLIP_VERIFY: "/app/trust-slip/verify",
  CCI: "/app/identity",
  WHAT_MATTERS_NOW: "/app/notifications",
  DEMAND_BOX: "/app/demand-box",
  LOANS: "/app/loans",
  LOAN_READINESS: "/app/loan-readiness",
  LOAN_SUGGESTIONS: "/app/loan-suggestions",
  LOAN_WORKBENCH: "/app/loan-workbench",
  GUIDE: "/app/my-gmfn-and-i",
  SETTINGS: "/app/my-gmfn-and-i?tab=settings",
  BUILD_FIRST_CIRCLE: "/app/build-first-circle",
  SHOP_ME: "/app/shop/me",
  COMMAND_CENTER: "/app/command-center",
  GUARANTOR_EARNINGS: "/app/guarantor-earnings",
} as const;

const EXACT_TARGET_ALIASES: Record<string, string> = {
  dashboard: DASHBOARD_TARGETS.DASHBOARD,
  home: DASHBOARD_TARGETS.DASHBOARD,
  "main-dashboard": DASHBOARD_TARGETS.DASHBOARD,
  "member-home": DASHBOARD_TARGETS.DASHBOARD,

  notifications: DASHBOARD_TARGETS.WHAT_MATTERS_NOW,
  "action-inbox": DASHBOARD_TARGETS.WHAT_MATTERS_NOW,
  inbox: DASHBOARD_TARGETS.WHAT_MATTERS_NOW,

  finance: DASHBOARD_TARGETS.FINANCE,
  finances: DASHBOARD_TARGETS.FINANCE,
  financials: DASHBOARD_TARGETS.FINANCE,
  "open-finance": DASHBOARD_TARGETS.FINANCE,
  "finance-overview": DASHBOARD_TARGETS.FINANCE,
  "finance-meter": DASHBOARD_TARGETS.FINANCE,

  commitments: DASHBOARD_TARGETS.COMMITMENTS,
  "focus-commitments": DASHBOARD_TARGETS.COMMITMENTS,
  "my-commitments": DASHBOARD_TARGETS.COMMITMENTS,

  "money-in": DASHBOARD_TARGETS.MONEY_IN,
  "payment/pool": DASHBOARD_TARGETS.MONEY_IN,

  "money-out": DASHBOARD_TARGETS.MONEY_OUT,
  withdrawal: DASHBOARD_TARGETS.MONEY_OUT,
  "withdrawal-instructions": DASHBOARD_TARGETS.MONEY_OUT,

  marketplace: DASHBOARD_TARGETS.MARKETPLACE,
  market: DASHBOARD_TARGETS.MARKETPLACE,
  "open-marketplace": DASHBOARD_TARGETS.MARKETPLACE,

  community: DASHBOARD_TARGETS.COMMUNITY,
  "community-home": DASHBOARD_TARGETS.COMMUNITY,
  "community-tools": DASHBOARD_TARGETS.COMMUNITY,
  "community-tool": DASHBOARD_TARGETS.COMMUNITY,
  "control-room": DASHBOARD_TARGETS.COMMUNITY,
  "command-room": DASHBOARD_TARGETS.COMMUNITY,
  "open-community": DASHBOARD_TARGETS.COMMUNITY,
  "open-community-home": DASHBOARD_TARGETS.COMMUNITY,

  trust: DASHBOARD_TARGETS.TRUST,
  "trust-passport": DASHBOARD_TARGETS.TRUST,
  "open-trust": DASHBOARD_TARGETS.TRUST,

  "trust-slip": DASHBOARD_TARGETS.TRUST_SLIP,
  "app/trust-slip": DASHBOARD_TARGETS.TRUST_SLIP,
  trustslip: DASHBOARD_TARGETS.TRUST_SLIP,
  "app/trustslip": DASHBOARD_TARGETS.TRUST_SLIP,
  "open-trust-slip": DASHBOARD_TARGETS.TRUST_SLIP,
  "app/open-trust-slip": DASHBOARD_TARGETS.TRUST_SLIP,
  "merchant-verify": DASHBOARD_TARGETS.TRUST_SLIP,
  "verify-merchant": DASHBOARD_TARGETS.TRUST_SLIP,
  "trust-slip/verify": DASHBOARD_TARGETS.TRUST_SLIP_VERIFY,
  "app/trust-slip/verify": DASHBOARD_TARGETS.TRUST_SLIP_VERIFY,

  identity: DASHBOARD_TARGETS.CCI,
  "identity-integrity": DASHBOARD_TARGETS.CCI,
  cci: DASHBOARD_TARGETS.CCI,

  "demand-box": DASHBOARD_TARGETS.DEMAND_BOX,
  demands: DASHBOARD_TARGETS.DEMAND_BOX,
  "open-demand": DASHBOARD_TARGETS.DEMAND_BOX,

  loans: DASHBOARD_TARGETS.LOANS,
  money: DASHBOARD_TARGETS.LOANS,
  support: DASHBOARD_TARGETS.LOANS,
  "support-path": DASHBOARD_TARGETS.LOANS,
  "loan-support": DASHBOARD_TARGETS.LOANS,
  "loans-support": DASHBOARD_TARGETS.LOANS,

  "loan-readiness": DASHBOARD_TARGETS.LOAN_READINESS,
  readiness: DASHBOARD_TARGETS.LOAN_READINESS,

  "loan-suggestions": DASHBOARD_TARGETS.LOAN_SUGGESTIONS,
  suggestions: DASHBOARD_TARGETS.LOAN_SUGGESTIONS,

  "loan-workbench": DASHBOARD_TARGETS.LOAN_WORKBENCH,
  workbench: DASHBOARD_TARGETS.LOAN_WORKBENCH,

  "my-gmfn-and-i": DASHBOARD_TARGETS.GUIDE,
  guide: DASHBOARD_TARGETS.GUIDE,
  "member-guide": DASHBOARD_TARGETS.GUIDE,
  settings: DASHBOARD_TARGETS.SETTINGS,
  "workspace-settings": DASHBOARD_TARGETS.SETTINGS,
  "my-gmfn-and-i/settings": DASHBOARD_TARGETS.SETTINGS,

  "build-first-circle": DASHBOARD_TARGETS.BUILD_FIRST_CIRCLE,
  "first-circle": DASHBOARD_TARGETS.BUILD_FIRST_CIRCLE,
  "grow-your-circle": DASHBOARD_TARGETS.BUILD_FIRST_CIRCLE,
  circle: DASHBOARD_TARGETS.BUILD_FIRST_CIRCLE,
  "circle-builder": DASHBOARD_TARGETS.BUILD_FIRST_CIRCLE,

  shop: DASHBOARD_TARGETS.SHOP_ME,
  "my-shop": DASHBOARD_TARGETS.SHOP_ME,
  "shop-gallery": DASHBOARD_TARGETS.SHOP_ME,
  "open-shop": DASHBOARD_TARGETS.SHOP_ME,

  "shop-control": "/app/shop-control",
  "shop-manager": "/app/shop-control",

  "command-center": DASHBOARD_TARGETS.COMMAND_CENTER,
  "trust-command-centre": DASHBOARD_TARGETS.COMMAND_CENTER,
  "trust-analytics": "/app/command-center/trust-analytics",
  "system-operations": "/app/command-center/system-operations",
  "admin/exposure": "/app/command-center/exposure",
  "admin/trust-graph": "/app/command-center/trust-graph",

  earnings: DASHBOARD_TARGETS.GUARANTOR_EARNINGS,
  "guarantor-earnings": DASHBOARD_TARGETS.GUARANTOR_EARNINGS,
};

const DASHBOARD_BRAND = {
  pageWash:
    "radial-gradient(circle at top, rgba(47,103,196,0.16) 0%, rgba(16,37,59,0.00) 22%), linear-gradient(180deg, #F5FAFF 0%, #EEF5FD 42%, #F8FBFF 100%)",
  heroField:
    "radial-gradient(circle at top, rgba(47,103,196,0.16) 0%, rgba(16,37,59,0.00) 32%), linear-gradient(180deg, #10243A 0%, #173654 62%, #26527C 100%)",
  heroGlass:
    "linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.06) 100%)",
  summaryPanel:
    "linear-gradient(180deg, rgba(248,251,255,0.98) 0%, rgba(230,239,252,0.96) 58%, rgba(212,226,246,0.92) 100%)",
  summaryButton:
    "linear-gradient(180deg, rgba(255,255,255,0.92) 0%, rgba(229,237,249,0.96) 100%)",
  softPanel: "linear-gradient(180deg, #F8FBFF 0%, #EEF5FF 100%)",
  raisedPanel: "linear-gradient(180deg, #FFFFFF 0%, #F4F9FF 100%)",
  quietPanel: "linear-gradient(180deg, #FFFFFF 0%, #FCFEFF 100%)",
  cardBorder: "rgba(16,37,59,0.10)",
  cardBorderStrong: "rgba(16,37,59,0.14)",
  ink: "#10253B",
  subInk: "#35516B",
  helper: "#4A6580",
  label: "#355A86",
  accentDeep: "#123055",
  goldText: "#8A651E",
};

const DASHBOARD_NEON_SURFACE_SHADOW =
  "0 0 0 1px rgba(255,255,255,0.72), 0 0 17px rgba(31,203,255,0.28), 0 0 30px rgba(117,73,255,0.14), 0 16px 32px rgba(7,34,66,0.12), inset 0 1px 0 rgba(255,255,255,0.94)";

const DASHBOARD_NEON_BUTTON_SHADOW =
  "0 0 0 1px rgba(255,255,255,0.82), 0 0 11px rgba(31,203,255,0.26), 0 0 18px rgba(117,73,255,0.10), 0 8px 18px rgba(7,34,66,0.09), inset 0 1px 0 rgba(255,255,255,0.96)";

function pageCard(bg = "#FFFFFF"): React.CSSProperties {
  return {
    borderRadius: 26,
    border: `1px solid ${DASHBOARD_BRAND.cardBorderStrong}`,
    background: bg,
    padding: 20,
    boxShadow:
      "0 20px 44px rgba(10,24,49,0.08), inset 0 1px 0 rgba(255,255,255,0.72)",
    overflow: "hidden",
  };
}

function softCard(bg = "#F8FBFF"): React.CSSProperties {
  return {
    borderRadius: 18,
    border: `1px solid ${DASHBOARD_BRAND.cardBorder}`,
    background: bg,
    padding: 16,
    boxShadow:
      "inset 0 1px 0 rgba(255,255,255,0.86), 0 12px 26px rgba(10,24,49,0.05)",
  };
}

function innerCard(bg = "#FFFFFF"): React.CSSProperties {
  return {
    borderRadius: 18,
    border: `1px solid ${DASHBOARD_BRAND.cardBorderStrong}`,
    background: bg,
    padding: 16,
    boxShadow:
      "inset 0 1px 0 rgba(255,255,255,0.84), 0 14px 28px rgba(10,24,49,0.05)",
  };
}

function statTile(
  bg = "#FFFFFF",
  border = "1px solid rgba(11,31,51,0.08)"
): React.CSSProperties {
  return {
    borderRadius: 16,
    border,
    background: bg,
    padding: 14,
    boxShadow:
      "inset 0 1px 0 rgba(255,255,255,0.72), 0 8px 18px rgba(10,24,49,0.04)",
  };
}

function primaryBtn(disabled = false): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    padding: "10px 14px",
    borderRadius: 13,
    border: `1px solid ${DASHBOARD_BRAND.cardBorderStrong}`,
    background: disabled
      ? "linear-gradient(180deg, #E2E8F0 0%, #CBD5E1 100%)"
      : "linear-gradient(180deg, #1B4B78 0%, #2B6599 56%, #3B78AE 100%)",
    color: disabled ? "#64748B" : "#FFFFFF",
    fontWeight: 900,
    fontSize: 13,
    textDecoration: "none",
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.85 : 1,
    whiteSpace: "normal",
    textAlign: "center",
    lineHeight: 1.18,
    maxWidth: "100%",
    boxSizing: "border-box",
    overflow: "hidden",
    overflowWrap: "normal",
    wordBreak: "normal",
    hyphens: "none",
    flexShrink: 0,
    overflowAnchor: "none",
    touchAction: "manipulation",
    userSelect: "none",
    WebkitUserSelect: "none",
    WebkitTapHighlightColor: "transparent",
    transform: "none",
    transition: "none",
    appearance: "none",
    WebkitAppearance: "none",
    boxShadow: disabled
      ? "none"
      : "0 16px 30px rgba(10,24,49,0.16), inset 0 1px 0 rgba(255,255,255,0.16)",
  };
}

function secondaryBtn(disabled = false): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    padding: "10px 14px",
    borderRadius: 13,
    border: `1px solid ${DASHBOARD_BRAND.cardBorderStrong}`,
    background: disabled
      ? "linear-gradient(180deg, #F8FAFC 0%, #E2E8F0 100%)"
      : DASHBOARD_BRAND.summaryButton,
    color: disabled ? "#94A3B8" : DASHBOARD_BRAND.accentDeep,
    fontWeight: 800,
    fontSize: 13,
    textDecoration: "none",
    cursor: disabled ? "not-allowed" : "pointer",
    whiteSpace: "normal",
    textAlign: "center",
    lineHeight: 1.18,
    maxWidth: "100%",
    boxSizing: "border-box",
    overflow: "hidden",
    overflowWrap: "normal",
    wordBreak: "normal",
    hyphens: "none",
    flexShrink: 0,
    overflowAnchor: "none",
    touchAction: "manipulation",
    userSelect: "none",
    WebkitUserSelect: "none",
    WebkitTapHighlightColor: "transparent",
    transform: "none",
    transition: "none",
    appearance: "none",
    WebkitAppearance: "none",
    boxShadow: disabled
      ? "none"
      : "0 10px 22px rgba(10,24,49,0.08), inset 0 1px 0 rgba(255,255,255,0.82)",
  };
}

function subtleBtn(disabled = false): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 40,
    padding: "8px 12px",
    borderRadius: 11,
    border: `1px solid ${DASHBOARD_BRAND.cardBorder}`,
    background: disabled
      ? "linear-gradient(180deg, #F8FAFC 0%, #E2E8F0 100%)"
      : DASHBOARD_BRAND.quietPanel,
    color: disabled ? "#94A3B8" : DASHBOARD_BRAND.subInk,
    fontWeight: 800,
    fontSize: 12,
    cursor: disabled ? "not-allowed" : "pointer",
    whiteSpace: "normal",
    textAlign: "center",
    lineHeight: 1.16,
    maxWidth: "100%",
    boxSizing: "border-box",
    overflow: "hidden",
    overflowWrap: "normal",
    wordBreak: "normal",
    hyphens: "none",
    flexShrink: 0,
    overflowAnchor: "none",
    touchAction: "manipulation",
    userSelect: "none",
    WebkitUserSelect: "none",
    WebkitTapHighlightColor: "transparent",
    transform: "none",
    transition: "none",
    appearance: "none",
    WebkitAppearance: "none",
    boxShadow: disabled
      ? "none"
      : "0 8px 18px rgba(10,24,49,0.06), inset 0 1px 0 rgba(255,255,255,0.82)",
  };
}

function sectionLabel(): React.CSSProperties {
  return {
    fontSize: 12,
    color: DASHBOARD_BRAND.label,
    fontWeight: 900,
    letterSpacing: 0.35,
    textTransform: "uppercase",
  };
}

function badge(primary = false): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    minHeight: 30,
    borderRadius: 999,
    padding: "6px 10px",
    background: primary
      ? "linear-gradient(180deg, rgba(243,208,106,0.22) 0%, rgba(243,208,106,0.12) 100%)"
      : "linear-gradient(180deg, rgba(255,255,255,0.94) 0%, rgba(240,246,255,0.92) 100%)",
    color: primary ? DASHBOARD_BRAND.goldText : DASHBOARD_BRAND.label,
    fontSize: 12,
    fontWeight: 900,
    whiteSpace: "normal",
    border: primary
      ? "1px solid rgba(145,103,19,0.18)"
      : `1px solid ${DASHBOARD_BRAND.cardBorder}`,
  };
}

function dashboardPulseChipStyle(tone: AttentionSpineUrgency): React.CSSProperties {
  const palette =
    tone === "red"
      ? { bg: "#FFF5F5", border: "1px solid rgba(239,68,68,0.16)", text: "#991B1B" }
      : tone === "yellow"
      ? { bg: "#FFFBEF", border: "1px solid rgba(245,158,11,0.18)", text: "#92400E" }
      : { bg: "#F3FBF5", border: "1px solid rgba(34,197,94,0.16)", text: "#166534" };

  return {
    ...statTile(palette.bg, palette.border),
    minHeight: 44,
    display: "grid",
    alignContent: "center",
    justifyItems: "center",
    gap: 2,
    padding: "6px 8px",
    color: palette.text,
    textAlign: "center",
  };
}

function dashboardPulseSourceLabel(source: AttentionSpineSignal["source"]): string {
  switch (source) {
    case "action_inbox":
      return "Action Inbox";
    case "bulletin":
      return "Community Bulletin";
    case "commitment":
      return "Focus Commitments";
    case "market_wisdom":
      return "Legacy";
    case "meeting":
      return "Meeting Pack";
    default:
      return "GSN";
  }
}

function dashboardPulseUrgencyLabel(tone: AttentionSpineUrgency): string {
  if (tone === "red") return "Now";
  if (tone === "yellow") return "72h";
  return "Clear";
}

function dashboardPulseTonePalette(tone: AttentionSpineUrgency) {
  if (tone === "red") {
    return { bg: "#FFF5F5", border: "rgba(239,68,68,0.18)", text: "#991B1B" };
  }
  if (tone === "yellow") {
    return { bg: "#FFFBEF", border: "rgba(245,158,11,0.20)", text: "#92400E" };
  }
  return { bg: "#F3FBF5", border: "rgba(34,197,94,0.18)", text: "#166534" };
}

function helperText(): React.CSSProperties {
  return {
    color: DASHBOARD_BRAND.helper,
    fontSize: 14,
    lineHeight: 1.75,
  };
}

type DashboardSignalName =
  | "marketplace"
  | "demand"
  | "trust"
  | "community"
  | "shop"
  | "alerts"
  | "identity"
  | "compass"
  | "package"
  | "target"
  | "calendar"
  | "user"
  | "check"
  | "add"
  | "time"
  | "dot";

function dashboardActionSignal(label: string): DashboardSignalName {
  switch (label) {
    case "Your Marketplace":
    case "Marketplace":
      return "marketplace";
    case "Create Demand":
    case "Create Your Demand":
      return "demand";
    case "Your Trust Events":
    case "Trust Events":
      return "trust";
    case "Your Community":
    case "Community":
      return "community";
    case "Your Shop":
    case "Shop":
      return "shop";
    case "Your Alerts":
    case "What Matters Now":
      return "alerts";
    case "Your Identity":
    case "My Identity":
      return "identity";
    case "Trust":
      return "trust";
    case "CCI":
    case "Wider":
    case "Wider consistency":
      return "community";
    case "TrustSlip":
      return "identity";
    default:
      return "dot";
  }
}

function dashboardSectionSignal(label: string): DashboardSignalName {
  switch (label) {
    case "Tools and verification":
      return "compass";
    case "Your Identity Passport":
      return "trust";
    case "Your DemandBox":
      return "package";
    case "What needs your attention":
    case "What Matters Now":
      return "alerts";
    case "Legacy":
      return "compass";
    case "Your Focus Commitments":
      return "target";
    case "Your community":
      return "community";
    case "Posted":
      return "calendar";
    case "Seller GSN ID":
      return "user";
    case "Actions":
      return "check";
    case "Your new commitment":
      return "add";
    case "Your next review":
      return "calendar";
    case "Days left":
      return "time";
    case "Your execution signal":
      return "check";
    case "Your Commitment Builder":
      return "target";
    default:
      return "dot";
  }
}

function DashboardSignalIcon({
  name,
  size = 22,
  strokeWidth: _strokeWidth = 2.1,
}: {
  name: DashboardSignalName;
  size?: number;
  strokeWidth?: number;
}) {
  void _strokeWidth;

  const iconMap: Record<DashboardSignalName, GsnIconName> = {
    marketplace: "marketplace",
    demand: "document",
      trust: "shield",
    community: "community",
    shop: "shop",
    alerts: "alert",
    identity: "id",
    compass: "globe",
    package: "briefcase",
    target: "check",
    calendar: "calendar",
    user: "user",
    check: "check",
    add: "join-person-plus",
    time: "calendar",
    dot: "proof",
  };

  return (
    <GsnLegacyIcon
      name={iconMap[name]}
      size={Math.max(22, Math.round(size * 1.16))}
      decorative
      style={{ flex: "0 0 auto" }}
    />
  );
}

function DashboardPassportFeatureIcon({
  name,
  size = 18,
}: {
  name: "eye" | "briefcase" | "check";
  size?: number;
}) {
  const iconMap: Record<"eye" | "briefcase" | "check", GsnIconName> = {
    eye: "globe",
    briefcase: "certificate",
    check: "shield",
  };

  return (
    <GsnLegacyIcon
      name={iconMap[name]}
      size={Math.max(22, Math.round(size * 1.16))}
      decorative
      style={{ flex: "0 0 auto" }}
    />
  );
}

function DashboardChevronIcon({ expanded }: { expanded: boolean }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      style={{
        display: "block",
        transform: expanded ? "rotate(90deg)" : "rotate(0deg)",
        transition: "none",
      }}
    >
      <path
        d="m9 6 6 6-6 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function DashboardSectionLabel({
  label,
  signal,
  style,
}: {
  label: string;
  signal?: DashboardSignalName;
  style?: React.CSSProperties;
}) {
  return (
    <div
      style={{
        ...sectionLabel(),
        display: "inline-flex",
        alignItems: "center",
        gap: 7,
        ...style,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: 22,
          height: 22,
          borderRadius: 999,
          background:
            "linear-gradient(180deg, rgba(235,244,255,0.98) 0%, rgba(221,234,250,0.88) 100%)",
          border: "1px solid rgba(11,99,209,0.14)",
          boxShadow: "inset 0 1px 0 rgba(255,255,255,0.88)",
          fontSize: 13,
          lineHeight: 1,
          letterSpacing: 0,
          textTransform: "none",
          flexShrink: 0,
          color: DASHBOARD_BRAND.accentDeep,
        }}
      >
        <DashboardSignalIcon name={signal || dashboardSectionSignal(label)} size={15} />
      </span>
      <span>{label}</span>
    </div>
  );
}

function fieldInputStyle(): React.CSSProperties {
  return {
    width: "100%",
    minHeight: 42,
    borderRadius: 12,
    border: `1px solid ${DASHBOARD_BRAND.cardBorderStrong}`,
    background: DASHBOARD_BRAND.quietPanel,
    padding: "10px 12px",
    fontSize: 14,
    color: DASHBOARD_BRAND.ink,
    outline: "none",
    boxShadow:
      "inset 0 1px 0 rgba(255,255,255,0.86), 0 6px 14px rgba(10,24,49,0.04)",
  };
}

function fieldTextareaStyle(): React.CSSProperties {
  return {
    ...fieldInputStyle(),
    minHeight: 84,
    resize: "vertical",
  };
}

function stopDashboardPointerEvent(
  event?: React.SyntheticEvent<HTMLElement>
) {
  event?.stopPropagation();
}

function safeStr(x: unknown): string {
  return String(x ?? "").trim();
}

const LEGACY_MENTOR_VOICE_NAME =
  /David|Daniel|James|Mark|Richard|Thomas|Edward|Arthur|Male|Grandpa|Elder|Google.*English|English.*Male/i;
const LEGACY_AVOIDED_VOICE_NAME = /Microsoft\s+George/i;

function isLegacyNigerianEnglishVoice(voice: SpeechSynthesisVoice): boolean {
  return /^en[-_]NG$/i.test(voice.lang) || /Nigerian|Nigeria/i.test(voice.name);
}

function isLegacyMentorStyleVoice(voice: SpeechSynthesisVoice): boolean {
  return LEGACY_MENTOR_VOICE_NAME.test(voice.name);
}

function splitLegacySpeechSection(section: string): string[] {
  const normalized = section.replace(/\s+/g, " ").trim();
  if (!normalized) return [];

  const sentences = normalized.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) || [
    normalized,
  ];
  const units: string[] = [];
  let current = "";

  for (const sentence of sentences) {
    const next = current ? `${current} ${sentence.trim()}` : sentence.trim();
    if (current && next.length > 280) {
      units.push(current);
      current = sentence.trim();
    } else {
      current = next;
    }
  }

  if (current) units.push(current);
  return units;
}

function formatPipelineCreditAmount(value: unknown): string {
  const amount = Math.max(0, Number(safeStr(value).replace(/,/g, "")) || 0);
  return new Intl.NumberFormat(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

function normalizeDashboardServerAttentionSignals(value: unknown): AttentionSpineSignal[] {
  if (!Array.isArray(value)) return [];

  const validUrgencies = new Set<AttentionSpineUrgency>(["red", "yellow", "green"]);
  const validSources = new Set([
    "action_inbox",
    "bulletin",
    "commitment",
    "market_wisdom",
    "meeting",
  ]);
  const validScopes = new Set(["admin", "community", "personal"]);
  const validKinds = new Set(["action", "condition", "opportunity"]);

  return value
    .map((item): AttentionSpineSignal | null => {
      if (!item || typeof item !== "object") return null;
      const raw = item as Record<string, unknown>;
      const urgency = safeStr(raw.urgency) as AttentionSpineUrgency;
      const source = safeStr(raw.source);
      const scope = safeStr(raw.scope);
      const kind = safeStr(raw.kind);
      const summary = safeStr(raw.summary);

      if (
        !summary ||
        !validUrgencies.has(urgency) ||
        !validSources.has(source) ||
        !validScopes.has(scope) ||
        !validKinds.has(kind)
      ) {
        return null;
      }

      const weight = Number(raw.weight);
      const sortBoost = Number(raw.sortBoost);

      return {
        id: safeStr(raw.id) || `${source}:${summary}`,
        source: source as AttentionSpineSignal["source"],
        scope: scope as AttentionSpineSignal["scope"],
        kind: kind as AttentionSpineSignal["kind"],
        urgency,
        summary,
        detail: safeStr(raw.detail),
        actionLabel: safeStr(raw.actionLabel),
        actionTo: safeStr(raw.actionTo) || DASHBOARD_TARGETS.WHAT_MATTERS_NOW,
        groupLabel: safeStr(raw.groupLabel) || summary,
        weight: Number.isFinite(weight) ? weight : 1,
        sortBoost: Number.isFinite(sortBoost) ? sortBoost : 0,
        countInPulse: raw.countInPulse === false ? false : true,
      };
    })
    .filter((signal): signal is AttentionSpineSignal => Boolean(signal));
}

function readableTrustStatus(classText: unknown): string {
  const classValue = safeStr(classText);
  const lower = classValue.toLowerCase();
  if (!classValue) {
    return "Not shown yet";
  }

  if (
    lower === "pending" ||
    lower === "not shown yet" ||
    lower === "not_shown_yet" ||
    lower === "not measured yet" ||
    lower === "not_measured_yet" ||
    lower === "not calculated" ||
    lower === "not_calculated" ||
    lower === "unavailable" ||
    lower === "api unavailable" ||
    lower === "api_unavailable"
  ) {
    return "Not shown yet";
  }

  if (lower.includes("insufficient")) {
    return "Insufficient evidence";
  }

  if (
    lower === "needs review" ||
    lower === "needs_review" ||
    lower === "review required" ||
    lower === "review_required" ||
    lower === "requires review" ||
    lower === "requires_review"
  ) {
    return "Needs review";
  }

  switch (classValue.toUpperCase()) {
    case "A+":
    case "A":
      return "Strong";
    case "B":
      return "Established";
    case "C":
      return "Growing";
    case "D":
      return "Building";
    case "E":
      return "Developing";
    default:
      return "Not shown yet";
  }
}

function dashboardPassportSignalStrength(classText: unknown): number {
  const classValue = safeStr(classText).toUpperCase();
  if (classValue === "A+" || classValue === "A") return 5;
  if (classValue === "B") return 4;
  if (classValue === "C") return 3;
  if (classValue === "D" || classValue === "E") return 1;
  return 0;
}

function routeTarget(
  intent: CtaIntent,
  communityId: number,
  debugId: string,
  extra: { hash?: string } = {}
): string {
  return resolveCtaTarget(intent, {
    communityId,
    debugId,
    ...extra,
  }).to as string;
}

function appendDashboardQueryParam(to: string, key: string, value: string): string {
  const [baseAndQuery, hash = ""] = String(to || "").split("#");
  const separator = baseAndQuery.includes("?") ? "&" : "?";
  const query = `${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
  return `${baseAndQuery}${separator}${query}${hash ? `#${hash}` : ""}`;
}

function firstNonEmpty(...values: unknown[]): string {
  for (const value of values) {
    const text = safeStr(value);
    if (text) return text;
  }
  return "";
}

function dashboardTrustSlipErrorMessage(err: any): string {
  const direct = firstNonEmpty(
    err?.detail,
    err?.message,
    err?.title,
    err?.reason,
    err?.response?.data?.detail,
    err?.response?.data?.message,
    err?.data?.detail,
    err?.data?.message
  );
  if (direct) return direct;

  try {
    return JSON.stringify(err || {});
  } catch {
    return "";
  }
}

function dashboardTrustSlipPendingFromError(err: any): any | null {
  const status = Number(err?.status || err?.response?.status || 0);
  if (status === 401 || status === 403) return null;

  const lower = dashboardTrustSlipErrorMessage(err).toLowerCase();
  if (status >= 500 || lower.includes("http 5") || lower.includes("internal server error")) {
    return {
      ok: false,
      active: false,
      verified: false,
      status: "unavailable",
      reason: "trustslip_unavailable",
      detail: "TrustSlip unavailable",
    };
  }

  if (lower.includes("phone")) {
    return {
      ok: false,
      active: false,
      verified: false,
      status: "pending",
      reason: "phone_unverified",
      detail: "Verify phone",
    };
  }

  if (
    lower.includes("no active clan membership") ||
    lower.includes("no active community")
  ) {
    return {
      ok: false,
      active: false,
      verified: false,
      status: "pending",
      reason: "community_membership_required",
      detail: "Community needed",
    };
  }

  if (
    lower.includes("not an active member") ||
    lower.includes("selected community") ||
    lower.includes("selected clan")
  ) {
    return {
      ok: false,
      active: false,
      verified: false,
      status: "pending",
      reason: "selected_community_required",
      detail: "Choose community",
    };
  }

  return {
    ok: false,
    active: false,
    verified: false,
    status: "unavailable",
    reason: "trustslip_unavailable",
    detail: "TrustSlip unavailable",
  };
}

function storageIdentitySegment(value: unknown): string {
  const normalized = safeStr(value)
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalized || "visitor";
}

function dashboardUserStorageIdentity(user: any): string {
  return storageIdentitySegment(
    firstNonEmpty(
      user?.gmfn_id,
      user?.id,
      user?.email,
      user?.phone_number,
      user?.phone
    )
  );
}

function scopedDashboardStorageKey(baseKey: string, identity: string): string {
  return `${baseKey}.${storageIdentitySegment(identity)}`;
}

function firstNumberLike(...values: unknown[]): number | null {
  for (const value of values) {
    if (value === null || value === undefined || String(value).trim() === "") {
      continue;
    }
    const num = Number(value);
    if (!Number.isNaN(num)) return num;
  }
  return null;
}

function sumNumericRecordValues(value: unknown): number | null {
  if (!value || typeof value !== "object") return null;
  let total = 0;
  let sawNumber = false;
  for (const raw of Object.values(value as Record<string, unknown>)) {
    const num = Number(raw);
    if (!Number.isNaN(num)) {
      total += num;
      sawNumber = true;
    }
  }
  return sawNumber ? total : null;
}

function positiveNumber(value: unknown): number {
  const n = Number(value || 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function dashboardNotificationId(value: unknown): number {
  const direct = positiveNumber(value);
  if (direct) return direct;
  const match = safeStr(value).match(/(?:notification:|raw-)(\d+)$/i);
  return match ? positiveNumber(match[1]) : 0;
}

function dashboardDemandIdFromTarget(value: unknown): number {
  const target = safeStr(value);
  if (!target) return 0;
  try {
    const parsed = new URL(target, "http://dashboard.local");
    return positiveNumber(parsed.searchParams.get("demand_id"));
  } catch {
    return 0;
  }
}

function isDashboardDemandMine(item: DemandItem, user: any): boolean {
  if (item?.is_mine === true || item?.mine === true) return true;

  const requesterUserId = positiveNumber(item?.user_id || item?.requester_user_id);
  const myUserId = positiveNumber(user?.id || user?.user_id || user?.userId);
  if (requesterUserId && myUserId && requesterUserId === myUserId) return true;

  const requesterGsnId = safeStr(item?.requester_gmfn_id).toUpperCase();
  const myGsnId = safeStr(user?.gmfn_id || user?.gmfnId || user?.gsn_id).toUpperCase();
  return Boolean(requesterGsnId && myGsnId && requesterGsnId === myGsnId);
}
function uniqueDashboardDemandItems(items: DemandItem[]): DemandItem[] {
  const seen = new Set<string>();
  const out: DemandItem[] = [];

  for (const item of items) {
    const key =
      safeStr(item?.id) ||
      [
        safeStr(item?.title),
        safeStr(item?.created_at),
        safeStr(item?.requester_gmfn_id),
      ].join("|");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }

  return out;
}

function formatReadingScore(rawScore: unknown, scoreNum: number | null): string {
  if (
    rawScore === null ||
    rawScore === undefined ||
    safeStr(rawScore) === "" ||
    scoreNum === null ||
    Number.isNaN(scoreNum)
  ) {
    return "-";
  }

  if (Number.isInteger(scoreNum)) return String(scoreNum);
  return scoreNum.toFixed(2).replace(/\.?0+$/, "");
}

function cciDisplayText(cci: ReadingState): string {
  const classText = safeStr(cci.classText);
  const postureSource = safeStr(cci.postureSource);

  if (postureSource || (classText && classText !== "Not shown yet")) {
    return getContextualEvidencePosture(postureSource, classText).shortLabel;
  }

  return readableTrustStatus(classText);
}

function dashboardAvatarStorageKeysForUser(user: any): string[] {
  const identityKeys = [
    user?.gmfn_id,
    user?.id,
    user?.email,
    user?.phone_e164,
    user?.phone_number,
    user?.phone,
    "visitor",
  ]
    .map((value) => storageIdentitySegment(value))
    .filter(Boolean);

  return Array.from(new Set(identityKeys)).map((identity) =>
    scopedDashboardStorageKey(DASHBOARD_AVATAR_STORAGE_KEY, identity)
  );
}

function dashboardAvatarLocalFallbackStorageKeysForUser(user: any): string[] {
  const identityKeys = [
    user?.gmfn_id,
    user?.id,
    user?.email,
    user?.phone_e164,
    user?.phone_number,
    user?.phone,
    "visitor",
  ]
    .map((value) => storageIdentitySegment(value))
    .filter(Boolean);

  return Array.from(new Set(identityKeys)).map((identity) =>
    scopedDashboardStorageKey(DASHBOARD_AVATAR_LOCAL_FALLBACK_STORAGE_KEY, identity)
  );
}

function readStoredImage(key: string | string[]): string {
  try {
    const keys = Array.isArray(key) ? key : [key];
    for (const item of keys) {
      const value = localStorage.getItem(item) || "";
      if (value) return value;
    }
    return "";
  } catch {
    return "";
  }
}

function writeStoredImage(key: string | string[], value: string): boolean {
  try {
    const keys = Array.isArray(key) ? key : [key];
    let wrote = false;
    for (const item of Array.from(new Set(keys)).filter(Boolean)) {
      localStorage.setItem(item, value);
      wrote = true;
    }
    return wrote;
  } catch {
    return false;
  }
}

function readStoredImageExcept(
  key: string | string[],
  blockedValue: string
): string {
  const blocked = safeStr(blockedValue);
  try {
    const keys = Array.isArray(key) ? key : [key];
    for (const item of keys) {
      const value = localStorage.getItem(item) || "";
      if (value && value !== blocked) return value;
    }
    return "";
  } catch {
    return "";
  }
}

function removeStoredImageValue(key: string | string[], blockedValue: string): void {
  const blocked = safeStr(blockedValue);
  if (!blocked) return;

  try {
    const keys = Array.isArray(key) ? key : [key];
    for (const item of Array.from(new Set(keys)).filter(Boolean)) {
      if ((localStorage.getItem(item) || "") === blocked) {
        localStorage.removeItem(item);
      }
    }
  } catch {
    // Local storage can be unavailable in private or embedded browser contexts.
  }
}

function isLocalPreviewImageValue(value: string): boolean {
  const raw = safeStr(value);
  return raw.startsWith("data:") || raw.startsWith("blob:");
}

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      if (!result) {
        reject(new Error("Picture preparation failed right now."));
        return;
      }
      resolve(result);
    };
    reader.onerror = () =>
      reject(new Error("Picture preparation failed right now."));
    reader.readAsDataURL(file);
  });
}

function parseDashboardTimeMs(value: string): number {
  const ms = new Date(String(value || "")).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function latestDashboardAttentionQuietMs(
  state: DashboardAttentionStoredState
): number {
  return Math.max(
    parseDashboardTimeMs(state.lastDismissedAt),
    parseDashboardTimeMs(state.lastActedAt)
  );
}


function initialsFromName(name: string): string {
  const parts = safeStr(name).split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "M";
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0].slice(0, 1)}${parts[1].slice(0, 1)}`.toUpperCase();
}

function makeLocalId(prefix = "id"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

function isoNow(): string {
  return new Date().toISOString();
}

function dateInputValueFromNow(days = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function apiBase(): string {
  const raw =
    (typeof import.meta !== "undefined" &&
      (import.meta as any)?.env &&
      (import.meta as any).env.VITE_API_BASE_URL) ||
    "/api";
  return String(raw || "").trim().replace(/\/+$/, "");
}

function apiOrigin(): string {
  const base = apiBase();

  if (base.startsWith("http://") || base.startsWith("https://")) {
    try {
      const u = new URL(base);
      return `${u.protocol}//${u.host}`;
    } catch {
      return typeof window !== "undefined"
        ? String(window.location.origin || "").trim().replace(/\/+$/, "")
        : "";
    }
  }

  return typeof window !== "undefined"
    ? String(window.location.origin || "").trim().replace(/\/+$/, "")
    : "";
}

function resolveDashboardAssetUrl(value?: string | null): string {
  const raw = safeStr(value);
  if (!raw) return "";

  if (
    raw.startsWith("http://") ||
    raw.startsWith("https://") ||
    raw.startsWith("blob:") ||
    raw.startsWith("data:")
  ) {
    return raw;
  }

  const origin = apiOrigin();
  if (!origin) return raw;
  return `${origin}${raw.startsWith("/") ? raw : `/${raw}`}`;
}
function resolveDashboardAvatarSrc(user: any): string {
  return resolveDashboardAssetUrl(
    firstNonEmpty(
      user?.profile_image_url,
      user?.avatar_url,
      user?.avatar,
    )
  );
}

function resolveUserName(me: any): string {
  const direct =
    safeStr(me?.display_name) ||
    safeStr(me?.nickname) ||
    safeStr(me?.name) ||
    safeStr(me?.first_name);

  if (direct) return direct;

  const email = safeStr(me?.email);
  if (email.includes("@")) {
    return email.split("@")[0] || "Member";
  }

  return email || "Member";
}

function currentCommunityName(currentClan: any, selectedClanId: number): string {
  return (
    firstNonEmpty(
      currentClan?.marketplace_name,
      currentClan?.name,
      currentClan?.display_name,
      currentClan?.title
    ) || (selectedClanId ? `Community ${selectedClanId}` : "No community selected")
  );
}

function safeDateTime(x: unknown): string {
  const raw = safeStr(x);
  if (!raw) return "";
  const d = new Date(raw);
  if (!Number.isFinite(d.getTime())) return raw;
  return d.toLocaleString();
}

function toDateSafe(value: unknown): Date | null {
  const raw = safeStr(value);
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isFinite(d.getTime()) ? d : null;
}

function shiftDateInputValue(value: unknown, days: number): string {
  const d = toDateSafe(value) || new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function daysUntil(value: unknown): number | null {
  const d = toDateSafe(value);
  if (!d) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const target = new Date(d);
  target.setHours(0, 0, 0, 0);

  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

function formatDateLabel(value: unknown): string {
  const d = toDateSafe(value);
  if (!d) return "-";
  return d.toLocaleDateString();
}

function minDateInputValue(a: unknown, b: unknown): string {
  const da = toDateSafe(a);
  const db = toDateSafe(b);

  if (!da && !db) return dateInputValueFromNow(0);
  if (!da) return safeStr(b);
  if (!db) return safeStr(a);

  return da.getTime() <= db.getTime() ? safeStr(a) : safeStr(b);
}

function nextCheckInForCadence(
  cadence: FocusCommitmentCadence,
  base: unknown = new Date()
): string {
  return shiftDateInputValue(base, cadence === "weekly" ? 7 : 30);
}

function defaultFocusCommitmentDraft(): FocusCommitmentDraft {
  return {
    title: "",
    category: "savings",
    targetValue: "",
    unit: "?",
    dueDate: dateInputValueFromNow(30),
    cadence: "weekly",
    note: "",
    responsibleParty: "",
    externalLink: "",
    privacyLevel: "private",
  };
}

function focusCategoryLabel(category: FocusCommitmentCategory): string {
  if (category === "savings") return "Savings";
  if (category === "business") return "Business";
  if (category === "sales") return "Sales";
  if (category === "inventory") return "Inventory";
  if (category === "service") return "Service";
  if (category === "repayment") return "Repayment";
  if (category === "volunteer") return "Volunteer";
  if (category === "payment") return "Payment";
  if (category === "delivery") return "Delivery";
  if (category === "followup") return "Follow-up";
  if (category === "project") return "Project";
  if (category === "attendance") return "Attendance";
  return "Community";
}

function focusPrivacyLabel(level: FocusCommitmentPrivacyLevel | undefined): string {
  if (level === "community-admin") return "Admin-visible";
  if (level === "evidence-ready") return "Evidence-ready";
  return "Private";
}

function normalizeFocusExternalLink(value: unknown): string {
  const raw = safeStr(value);
  if (!raw) return "";
  if (raw.startsWith("/")) return raw;
  if (/^(https?:|mailto:|tel:|sms:|whatsapp:)/i.test(raw)) return raw;
  if (/^(www\.|wa\.me\/|chat\.whatsapp\.com\/)/i.test(raw)) {
    return `https://${raw}`;
  }
  return raw;
}

function isOpenableFocusExternalLink(value: unknown): boolean {
  const target = normalizeFocusExternalLink(value);
  return Boolean(target) &&
    (/^\//.test(target) || /^(https?:|mailto:|tel:|sms:|whatsapp:)/i.test(target));
}

function routeSurfaceLabel(route: IntelligentRoute): string {
  return getDashboardRouteSurfaceLabel({
    key: route.key,
    label: route.label,
  });
}

function buildNextRouteCopy(params: {
  userClass: UserOperationalClass;
  pendingRequestsCount: number;
  urgentDemandCount: number;
  actNowCount: number;
  openTrust: ReadingState;
  cci: ReadingState;
  trustSlipCode: string;
  primaryLabel: string;
  trustExplainer?: {
    helps?: string[];
    weakens?: string[];
    next?: string[];
  } | null;
}): {
  badge: string;
  title: string;
  detail: string;
  issueText: string;
  consequenceText: string;
  actionText: string;
  supportHint: string;
} {
  return buildDashboardNextRouteCopy(params);
}

function formatFocusProgress(
  currentValue: number | null,
  targetValue: number | null,
  unit: string
): string {
  const current =
    currentValue === null || Number.isNaN(Number(currentValue))
      ? "0"
      : String(currentValue);

  const target =
    targetValue === null || Number.isNaN(Number(targetValue))
      ? "-"
      : String(targetValue);

  if (unit === "?") {
    return `${unit}${current} / ${unit}${target}`;
  }

  return `${current} / ${target} ${unit}`.trim();
}

function splitPathSuffix(raw: string): { path: string; suffix: string } {
  const match = raw.match(/^([^?#]*)(.*)$/);
  return {
    path: safeStr(match?.[1] || ""),
    suffix: String(match?.[2] || ""),
  };
}

function matchesRoutePrefix(path: string, prefixes: string[]): boolean {
  return prefixes.some(
    (prefix) =>
      path === prefix ||
      path.startsWith(`${prefix}/`) ||
      path.startsWith(`${prefix}?`) ||
      path.startsWith(`${prefix}#`)
  );
}

function mergeAliasTarget(target: string, suffix: string): string {
  if (!suffix) return target;

  const parsed = new URL(target, "http://local");
  const hashIndex = suffix.indexOf("#");
  const queryPart = hashIndex >= 0 ? suffix.slice(0, hashIndex) : suffix;
  const hashPart = hashIndex >= 0 ? suffix.slice(hashIndex) : "";

  if (queryPart.startsWith("?")) {
    const extra = new URLSearchParams(queryPart.slice(1));
    extra.forEach((value, key) => {
      if (!parsed.searchParams.has(key)) {
        parsed.searchParams.append(key, value);
      }
    });
  }

  if (hashPart) {
    parsed.hash = hashPart;
  }

  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

function isSafeRelativeAppPath(path: string): boolean {
  const value = path.toLowerCase();

  return (
    /^payment\/loans\/[^/]+$/.test(value) ||
    /^shop\/[^/]+$/.test(value) ||
    /^open-shop\/[^/]+$/.test(value) ||
    /^shop-gallery\/[^/]+$/.test(value) ||
    /^community\/[^/]+\/join-requests$/.test(value) ||
    value === "trust-slip/verify" ||
    value.startsWith("command-center/") ||
    value.startsWith("admin/")
  );
}

function normalizeActionTargetPath(value: unknown): string {
  const raw = safeStr(value);
  if (!raw) return DASHBOARD_TARGETS.WHAT_MATTERS_NOW;

  if (/^(https?:|mailto:|tel:)/i.test(raw)) {
    return raw;
  }

  if (raw.startsWith("#")) {
    return raw;
  }

  if (raw.startsWith("/")) {
    return raw;
  }

  if (raw.startsWith("?")) {
    return `${DASHBOARD_TARGETS.DASHBOARD}${raw}`;
  }

  const { path, suffix } = splitPathSuffix(raw);
  const normalizedPath = safeStr(path).replace(/^\/+/, "");
  const lowerPath = normalizedPath.toLowerCase();

  if (!lowerPath) return DASHBOARD_TARGETS.WHAT_MATTERS_NOW;

  if (matchesRoutePrefix(lowerPath, PRE_AUTH_ROUTE_PREFIXES)) {
    return DASHBOARD_TARGETS.WHAT_MATTERS_NOW;
  }

  const aliased = EXACT_TARGET_ALIASES[lowerPath];
  if (aliased) {
    return mergeAliasTarget(aliased, suffix);
  }

  if (lowerPath === "app" || lowerPath.startsWith("app/")) {
    return `/${normalizedPath}${suffix}`;
  }

  if (matchesRoutePrefix(lowerPath, PUBLIC_ROUTE_PREFIXES)) {
    return `/${normalizedPath}${suffix}`;
  }

  if (isSafeRelativeAppPath(lowerPath)) {
    return `/app/${normalizedPath}${suffix}`;
  }

  return DASHBOARD_TARGETS.WHAT_MATTERS_NOW;
}

function getCciState(me: any, trustSlip?: any, trust?: any): ReadingState {
  const rawScore = firstNonEmpty(
    me?.cci_score,
    me?.cross_client_integrity_score,
    me?.cross_clan_integrity_score,
    me?.cross_community_integrity_score,
    trustSlip?.cci_score,
    trustSlip?.cross_client_integrity_score,
    trustSlip?.cross_clan_integrity_score,
    trustSlip?.cross_community_integrity_score,
    trust?.cci_score,
    trust?.cross_client_integrity_score,
    trust?.cross_clan_integrity_score,
    trust?.cross_community_integrity_score,
    trust?.cci?.score,
    trust?.community_cci
  );

  const rawClass = firstNonEmpty(
    me?.cci_class,
    me?.cci_band,
    me?.cross_client_integrity_class,
    me?.cross_client_integrity_band,
    me?.cross_clan_integrity_class,
    me?.cross_clan_integrity_band,
    me?.cross_community_integrity_class,
    me?.cross_community_integrity_band,
    trustSlip?.cci_class,
    trustSlip?.cci_band,
    trustSlip?.cross_client_integrity_class,
    trustSlip?.cross_client_integrity_band,
    trustSlip?.cross_clan_integrity_class,
    trustSlip?.cross_clan_integrity_band,
    trustSlip?.cross_community_integrity_class,
    trustSlip?.cross_community_integrity_band,
    trust?.cci_class,
    trust?.cci_band,
    trust?.cross_client_integrity_class,
    trust?.cross_client_integrity_band,
    trust?.cross_clan_integrity_class,
    trust?.cross_clan_integrity_band,
    trust?.cross_community_integrity_class,
    trust?.cross_community_integrity_band,
    trust?.cci?.class,
    trust?.cci?.band
  );

  const rawWhy = firstNonEmpty(
    me?.cci_reason,
    me?.cross_client_integrity_reason,
    me?.cross_clan_integrity_reason,
    me?.cross_community_integrity_reason,
    trustSlip?.cci_reason,
    trustSlip?.cci_explainer,
    trustSlip?.cross_client_integrity_reason,
    trustSlip?.cross_clan_integrity_reason,
    trustSlip?.cross_community_integrity_reason,
    trust?.cci_reason,
    trust?.cci_explainer,
    trust?.cross_client_integrity_reason,
    trust?.cross_clan_integrity_reason,
    trust?.cross_community_integrity_reason,
    trust?.cci?.reason,
    trust?.cci?.explainer
  );

  const scoreNum =
    rawScore === null || rawScore === undefined || String(rawScore).trim() === ""
      ? null
      : Number(rawScore);

  const classText = String(rawClass || "").trim().toUpperCase();
  const cciRequiresAttention = me?.cci_requires_attention;

  if (classText) {
    if (classText === "A" || classText === "A+") {
      return {
        classText,
        postureSource:
          scoreNum === null || Number.isNaN(scoreNum)
            ? "-"
            : formatReadingScore(rawScore, scoreNum),
        tone: "green",
        statusText: "Healthy across visible communities",
        whyText: String(rawWhy || "Your visible community evidence is steady right now."),
      };
    }

    if (classText === "B") {
      return {
        classText,
        postureSource:
          scoreNum === null || Number.isNaN(scoreNum)
            ? "-"
            : formatReadingScore(rawScore, scoreNum),
        tone: "green",
        statusText: "Stable and growing",
        whyText: String(
          rawWhy || "Keep consistent positive actions across communities."
        ),
      };
    }

    if (classText === "C") {
      return {
        classText,
        postureSource:
          scoreNum === null || Number.isNaN(scoreNum)
            ? "-"
            : formatReadingScore(rawScore, scoreNum),
        tone: "yellow",
        statusText: "Needs attention",
        whyText: String(
          rawWhy || "A few clearer recent actions can strengthen the visible evidence."
        ),
      };
    }

    if (
      (classText === "D" || classText === "E") &&
      cciRequiresAttention === false
    ) {
      return {
        classText,
        postureSource:
          scoreNum === null || Number.isNaN(scoreNum)
            ? "-"
            : formatReadingScore(rawScore, scoreNum),
        tone: "neutral",
        statusText: "Cross-community evidence is building",
        whyText: String(
          rawWhy ||
            "GSN does not show default or volatility pressure. The wider record is still too thin for a strong reading."
        ),
      };
    }

    return {
      classText,
      postureSource:
        scoreNum === null || Number.isNaN(scoreNum)
          ? "-"
          : formatReadingScore(rawScore, scoreNum),
      tone: "red",
      statusText: "At risk",
      whyText: String(rawWhy || "The visible community evidence needs action and repair."),
    };
  }

  if (scoreNum !== null && !Number.isNaN(scoreNum)) {
    if (scoreNum >= 75) {
      return {
        classText: "A",
        postureSource: formatReadingScore(rawScore, scoreNum),
        tone: "green",
        statusText: "Healthy across visible communities",
        whyText: String(rawWhy || "Visible cross-community evidence is looking strong."),
      };
    }

    if (scoreNum >= 55) {
      return {
        classText: "B",
        postureSource: formatReadingScore(rawScore, scoreNum),
        tone: "green",
        statusText: "Stable and growing",
        whyText: String(
          rawWhy || "Keep consistent actions to strengthen the visible evidence."
        ),
      };
    }

    if (scoreNum >= 35) {
      return {
        classText: "C",
        postureSource: formatReadingScore(rawScore, scoreNum),
        tone: "yellow",
        statusText: "Needs attention",
        whyText: String(
          rawWhy || "Some recent actions may have weakened the visible evidence."
        ),
      };
    }

    return {
      classText: "D",
      postureSource: formatReadingScore(rawScore, scoreNum),
      tone: "red",
      statusText: "At risk",
      whyText: String(rawWhy || "The visible community evidence needs urgent improvement."),
    };
  }

  return {
    classText: "Not shown yet",
    postureSource: "-",
    tone: "neutral",
    statusText: "No cross-community consistency reading yet",
    whyText:
      "Complete identity and community activity first. The fuller consistency reading across communities will appear here when it is available.",
  };
}

function getOpenTrustState(
  me: any,
  _trustSlip: any,
  trustExplanation: any,
  hasSelectedCommunity: boolean
): ReadingState {
  const computed = trustExplanation?.computed || trustExplanation?.trust || {};
  const explanationUnavailable = Boolean(
    trustExplanation?.unavailable ||
      trustExplanation?.status === "unavailable" ||
      trustExplanation?.status === "api_unavailable"
  );
  const evidenceCount = firstNumberLike(
    trustExplanation?.event_count,
    trustExplanation?.events_count,
    trustExplanation?.evidence_count,
    trustExplanation?.identity_confidence?.event_count,
    computed?.event_count,
    computed?.events_count,
    computed?.evidence_count,
    sumNumericRecordValues(trustExplanation?.counts),
    sumNumericRecordValues(computed?.counts)
  );

  const rawClass = firstNonEmpty(
    trustExplanation?.trust_band,
    trustExplanation?.band,
    trustExplanation?.trust_class,
    trustExplanation?.class,
    trustExplanation?.open_trust_class,
    trustExplanation?.open_trust_band,
    trustExplanation?.community_trust_class,
    trustExplanation?.community_trust_band,
    computed?.trust_band,
    computed?.band,
    computed?.trust_class,
    computed?.class,
    me?.open_trust_class,
    me?.open_trust_band,
    me?.current_community_trust_class,
    me?.current_community_trust_band,
    me?.community_trust_class,
    me?.community_trust_band,
    me?.selected_clan_trust_class,
    me?.selected_clan_trust_band,
    me?.trust_class,
    me?.trust_band
  ).toUpperCase();

  const rawScore = firstNumberLike(
    trustExplanation?.trust_score,
    trustExplanation?.standing_score,
    trustExplanation?.score,
    trustExplanation?.open_trust_score,
    trustExplanation?.community_trust_score,
    computed?.trust_score,
    computed?.standing_score,
    computed?.score,
    me?.open_trust_score,
    me?.current_community_trust_score,
    me?.community_trust_score,
    me?.selected_clan_trust_score,
    me?.trust_score
  );

  const rawWhy = firstNonEmpty(
    trustExplanation?.latest_reason,
    trustExplanation?.reason,
    trustExplanation?.explanation,
    trustExplanation?.summary,
    trustExplanation?.policy_note,
    computed?.latest_reason,
    computed?.reason,
    computed?.explanation,
    me?.open_trust_reason,
    me?.current_community_trust_reason,
    me?.community_trust_reason,
    me?.selected_clan_trust_reason,
    me?.trust_reason
  );

  const trustEvidenceState = classifyDashboardTrustEvidence({
    rawClass,
    trustExplanation,
  });

  if (rawClass) {
    const rawClassLower = rawClass.toLowerCase();
    if (
      rawClassLower.includes("insufficient") ||
      rawClassLower === "not_measured_yet" ||
      rawClassLower === "not measured yet" ||
      rawClassLower === "not_calculated" ||
      rawClassLower === "not calculated"
    ) {
      return {
        classText: "Insufficient evidence",
        postureSource: "-",
        tone: "neutral",
        statusText: "Insufficient evidence",
        whyText:
          rawWhy ||
          "GSN has not measured enough community evidence to show a trust reading yet.",
      };
    }

    if (
      rawClassLower === "unavailable" ||
      rawClassLower === "api_unavailable" ||
      rawClassLower === "api unavailable"
    ) {
      return {
        classText: "Unavailable",
        postureSource: "-",
        tone: "neutral",
        statusText: "Trust reading unavailable right now",
        whyText: "Some trust information couldn't be loaded right now.",
      };
    }

    if (
      rawClassLower === "needs_review" ||
      rawClassLower === "needs review" ||
      rawClassLower === "review_required" ||
      rawClassLower === "review required" ||
      rawClassLower === "requires_review" ||
      rawClassLower === "requires review"
    ) {
      return {
        classText: "Needs review",
        postureSource:
          rawScore === null || Number.isNaN(rawScore)
            ? "-"
            : String(Math.round(rawScore)),
        tone: "yellow",
        statusText: "Needs review",
        whyText: rawWhy || "This trust reading has been marked for review.",
      };
    }

    if (rawClass === "A" || rawClass === "A+") {
      return {
        classText: rawClass,
        postureSource:
          rawScore === null || Number.isNaN(rawScore)
            ? "-"
            : String(Math.round(rawScore)),
        tone: "green",
        statusText: "Strong in your current community",
        whyText: rawWhy || "Your present community reading is strong.",
      };
    }

    if (rawClass === "B") {
      return {
        classText: rawClass,
        postureSource:
          rawScore === null || Number.isNaN(rawScore)
            ? "-"
            : String(Math.round(rawScore)),
        tone: "green",
        statusText: "Stable in your current community",
        whyText:
          rawWhy || "Your current community reading looks steady right now.",
      };
    }

    if (rawClass === "C") {
      return {
        classText: rawClass,
        postureSource:
          rawScore === null || Number.isNaN(rawScore)
            ? "-"
            : String(Math.round(rawScore)),
        tone: "yellow",
        statusText: "Needs attention in your current community",
        whyText:
          rawWhy ||
          "Your current community reading suggests some areas need attention.",
      };
    }

    if (
      trustEvidenceState === "starter_building" ||
      trustEvidenceState === "insufficient"
    ) {
      const starterBuilding = trustEvidenceState === "starter_building";
      return {
        classText: rawClass,
        postureSource:
          rawScore === null || Number.isNaN(rawScore)
            ? "-"
            : String(Math.round(rawScore)),
        tone: "neutral",
        statusText: starterBuilding
          ? "Starter evidence is building"
          : "Not enough scored evidence yet",
        whyText:
          rawWhy ||
          (starterBuilding
            ? "Recorded starter evidence is building your community record. No adverse evidence is currently shown."
            : "GSN does not yet have enough scored evidence to describe this as an adverse reading."),
      };
    }

    return {
      classText: rawClass,
      postureSource:
        rawScore === null || Number.isNaN(rawScore)
          ? "-"
          : String(Math.round(rawScore)),
      tone: "red",
      statusText: "At risk in your current community",
      whyText:
        rawWhy ||
        "Your current community reading shows pressure that needs attention.",
    };
  }

  if (rawScore !== null && !Number.isNaN(rawScore)) {
    if (rawScore >= 75) {
      return {
        classText: "A",
        postureSource: String(Math.round(rawScore)),
        tone: "green",
        statusText: "Strong in your current community",
        whyText: rawWhy || "Your current community reading is strong.",
      };
    }

    if (rawScore >= 55) {
      return {
        classText: "B",
        postureSource: String(Math.round(rawScore)),
        tone: "green",
        statusText: "Stable in your current community",
        whyText:
          rawWhy || "Your current community reading looks steady right now.",
      };
    }

    if (rawScore >= 35) {
      return {
        classText: "C",
        postureSource: String(Math.round(rawScore)),
        tone: "yellow",
        statusText: "Needs attention in your current community",
        whyText:
          rawWhy ||
          "Your current community reading suggests some areas need attention.",
      };
    }

    return {
      classText: "D",
      postureSource: String(Math.round(rawScore)),
      tone: "red",
      statusText: "At risk in your current community",
      whyText:
        rawWhy ||
        "Your current community reading shows pressure that needs attention.",
    };
  }

  if (explanationUnavailable) {
    return {
      classText: "Unavailable",
      postureSource: "-",
      tone: "neutral",
      statusText: "Trust reading unavailable right now",
      whyText: "Some trust information couldn't be loaded right now.",
    };
  }

  if (trustExplanation && evidenceCount !== null && evidenceCount <= 0) {
    return {
      classText: "Insufficient evidence",
      postureSource: "-",
      tone: "neutral",
      statusText: "Insufficient evidence",
      whyText:
        rawWhy ||
        "GSN has not measured enough community evidence to show a trust reading yet.",
    };
  }

  if (!hasSelectedCommunity) {
    return {
      classText: "Not shown yet",
      postureSource: "-",
      tone: "neutral",
      statusText: "Select your community to view local evidence",
      whyText:
        "Your local community evidence belongs to the community you are using right now. It is separate from the wider cross-community consistency reading.",
    };
  }

  return {
    classText: "Not shown yet",
    postureSource: "-",
    tone: "neutral",
    statusText: "No local community reading yet",
    whyText:
      "Your local community evidence reflects the record in the community you are using now. Select or use a community first, then this reading will appear here.",
  };
}

function textContainsAny(text: string, tokens: string[]): boolean {
  const lower = safeStr(text).toLowerCase();
  return tokens.some((token) => lower.includes(token));
}

function dashboardNoticeSource(text: string, target: string): string {
  const joined = `${safeStr(text)} ${safeStr(target)}`.toLowerCase();
  const to = safeStr(target).toLowerCase();

  if (
    textContainsAny(joined, [
      "join request",
      "join approval",
      "invite link",
      "join link",
      "pending approval",
      "membership request",
    ]) ||
    to.includes("/join-requests")
  ) {
    return "Join Links";
  }

  if (
    textContainsAny(joined, [
      "vote",
      "voting",
      "ballot",
      "poll",
      "community decision",
      "council decision",
    ])
  ) {
    return "Community Voting";
  }

  if (
    textContainsAny(joined, [
      "trust passport",
      "trustslip",
      "trust slip",
      "merchant verify",
      "verify merchant",
      "identity",
      "cci",
      "trust event",
    ]) ||
    to.includes("/app/trust") ||
    to.includes("/app/identity") ||
    to.includes("/app/trust-slip")
  ) {
    return "Your Trust Events";
  }

  if (
    textContainsAny(joined, [
      "demand box",
      "open demand",
      "market demand",
      "buyer need",
      "request for goods",
      "request for item",
      "demand",
    ]) ||
    to.includes("/app/demand-box")
  ) {
    return "Your DemandBox";
  }

  if (
    textContainsAny(joined, [
      "broadcast",
    ])
  ) {
    return "Your Shop";
  }

  if (
    textContainsAny(joined, [
      "finance",
      "payment",
      "pool",
      "withdrawal",
      "deposit",
      "money in",
      "money out",
      "open finance",
    ]) ||
    to.includes("/app/finance") ||
    to.includes("/app/payment/pool") ||
    to.includes("/app/withdrawal-instructions")
  ) {
    return "Your Finance";
  }

  if (
    textContainsAny(joined, [
      "loan",
      "guarantor",
      "support path",
      "loan readiness",
      "loan suggestions",
      "loan workbench",
    ]) ||
    to.includes("/app/loans") ||
    to.includes("/app/loan-")
  ) {
    return "Your Support Path";
  }

  if (
    textContainsAny(joined, [
      "focus commitment",
      "checkpoint",
      "check in",
      "replan",
      "savings target",
      "repayment target",
      "business target",
      "review due",
      "commitment",
    ]) ||
    to.includes("#focus-commitments") ||
    to.includes("#trust-journey")
  ) {
    return "Your Focus Commitments";
  }

  if (to.includes("/app/marketplace") || to.includes("/app/shop/")) {
    return "Your Marketplace";
  }

  return "General";
} 
function dashboardNoticeScore(
  bucket: "actNow" | "dueSoon" | "watch",
  unread: boolean,
  source: string
): number {
  const bucketScore =
    bucket === "actNow" ? 300 : bucket === "dueSoon" ? 200 : 100;
  const unreadScore = unread ? 25 : 0;
  const sourceScore =
    source === "Join Links" ||
    source === "Trust Events" ||
    source === "Your Trust Events" ||
    source === "Community Voting"
      ? 20
      : source === "DemandBox" ||
        source === "Your DemandBox" ||
        source === "Open Finance" ||
        source === "Your Finance" ||
        source === "Support Path" ||
        source === "Your Support Path" ||
        source === "Focus Commitments" ||
        source === "Your Focus Commitments"
      ? 12
      : 0;

  return bucketScore + unreadScore + sourceScore;
}

function dashboardNoticeSourceKey(source: string): string {
  return (
    safeStr(source)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "general"
  );
}

function sortDashboardNoticeItems(rows: DashboardNoticeItem[]): DashboardNoticeItem[] {
  return [...rows].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (Number(b.unread) !== Number(a.unread)) {
      return Number(b.unread) - Number(a.unread);
    }
    return safeStr(a.title).localeCompare(safeStr(b.title));
  });
}

function defaultDashboardUIState(): DashboardUIState {
  return {
    routesExpanded: false,
    appsExpanded: false,
    inboxExpanded: false,
    pulseExpanded: false,
    trustExpanded: false,
  };
}

function readLocalJSON<T>(key: string, fallback: T): T {
  try {
    if (typeof window === "undefined") return fallback;
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJSON(key: string, value: unknown) {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

function normalizeDashboardUIState(raw: unknown): DashboardUIState {
  const base = defaultDashboardUIState();
  const src = (raw ?? {}) as Partial<DashboardUIState>;

  return {
    routesExpanded: Boolean(src.routesExpanded ?? base.routesExpanded),
    appsExpanded: Boolean(src.appsExpanded ?? base.appsExpanded),
    inboxExpanded: Boolean(src.inboxExpanded ?? base.inboxExpanded),
    pulseExpanded: Boolean(src.pulseExpanded ?? base.pulseExpanded),
    trustExpanded: Boolean(src.trustExpanded ?? base.trustExpanded),
  };
}

function focusRelativeDateLabel(days: number | null, noun: string): string {
  if (days === null) return `${noun} date not set`;
  if (days < 0) {
    const count = Math.abs(days);
    return `${noun} overdue by ${count} day${count === 1 ? "" : "s"}`;
  }
  if (days === 0) return `${noun} today`;
  if (days === 1) return `${noun} tomorrow`;
  return `${noun} in ${days} days`;
}

function getFocusCommitmentDueIntelligence(
  item: FocusCommitment
): FocusCommitmentDueIntelligence {
  const target = Number(item.targetValue || 0);
  const current = Number(item.currentValue || 0);
  const dueIn = daysUntil(item.dueDate);
  const reviewIn = daysUntil(item.nextCheckInDate);

  if (item.completedAt || (target > 0 && current >= target)) {
    return {
      status: "completed",
      label: "Done",
      detail: "Completed commitment",
      urgencyRank: 99,
      dueIn,
      reviewIn,
    };
  }

  if ((dueIn !== null && dueIn <= 1) || (reviewIn !== null && reviewIn <= 0)) {
    const detail =
      reviewIn !== null && reviewIn <= 0
        ? `${focusRelativeDateLabel(reviewIn, "Review")} - follow up now`
        : `${focusRelativeDateLabel(dueIn, "Due")} - follow up now`;

    return {
      status: "behind",
      label: dueIn !== null && dueIn === 1 ? "Due tomorrow" : "Due now",
      detail,
      urgencyRank: 0,
      dueIn,
      reviewIn,
    };
  }

  if ((dueIn !== null && dueIn <= 7) || (reviewIn !== null && reviewIn <= 3)) {
    const detail =
      reviewIn !== null && reviewIn <= 3 && (dueIn === null || reviewIn < dueIn)
        ? `${focusRelativeDateLabel(reviewIn, "Review")} - getting close`
        : `${focusRelativeDateLabel(dueIn, "Due")} - getting close`;

    return {
      status: "watch",
      label: "Getting close",
      detail,
      urgencyRank: 1,
      dueIn,
      reviewIn,
    };
  }

  return {
    status: "onTrack",
    label: "Still clear",
    detail: `${focusRelativeDateLabel(dueIn, "Due")} - keep moving`,
    urgencyRank: 2,
    dueIn,
    reviewIn,
  };
}

function getFocusCommitmentStatus(
  item: FocusCommitment
): FocusCommitmentStatus {
  return getFocusCommitmentDueIntelligence(item).status;
}

function focusStatusMeta(status: FocusCommitmentStatus) {
  if (status === "completed") {
    return {
      label: "Completed",
      bg: "#F3FBF5",
      border: "1px solid rgba(34,197,94,0.16)",
      text: "#166534",
    };
  }

  if (status === "behind") {
    return {
      label: "Behind",
      bg: "#FFF5F5",
      border: "1px solid rgba(239,68,68,0.16)",
      text: "#991B1B",
    };
  }

  if (status === "watch") {
    return {
      label: "Watch",
      bg: "#FFFBEF",
      border: "1px solid rgba(245,158,11,0.16)",
      text: "#92400E",
    };
  }

  return {
    label: "On track",
    bg: "#F3FBF5",
    border: "1px solid rgba(34,197,94,0.16)",
    text: "#166534",
  };
}

function buildMostUsedAppFallback(params: {
  userClass: UserOperationalClass;
  myShopLink: string;
}): AppUseRecord[] {
  const catalog: Record<string, AppUseRecord> = {
    community: {
      key: "community",
      label: "Community",
      detail: "Your community page.",
      to: DASHBOARD_TARGETS.COMMUNITY,
      count: 0,
      lastOpenedAt: "",
    },
    marketplace: {
      key: "marketplace",
      label: "Your Marketplace",
      detail: "See goods, services, and evidence-backed trade around you.",
      to: DASHBOARD_TARGETS.MARKETPLACE,
      count: 0,
      lastOpenedAt: "",
    },
    finance: {
      key: "finance",
      label: "Finance",
      detail: "Pool, locks, support, and money events.",
      to: DASHBOARD_TARGETS.FINANCE,
      count: 0,
      lastOpenedAt: "",
    },
    support: {
      key: "support",
      label: "Loan Support",
      detail: "Loan support, readiness, suggestions, workbench, and support paths.",
      to: DASHBOARD_TARGETS.LOANS,
      count: 0,
      lastOpenedAt: "",
    },
    "money-in": {
      key: "money-in",
      label: "Money In",
      detail: "Add money into the pool path.",
      to: DASHBOARD_TARGETS.MONEY_IN,
      count: 0,
      lastOpenedAt: "",
    },
    "money-out": {
      key: "money-out",
      label: "Money Out",
      detail: "Open the Money Out page.",
      to: DASHBOARD_TARGETS.MONEY_OUT,
      count: 0,
      lastOpenedAt: "",
    },
    notifications: {
      key: "notifications",
      label: "Your Alerts",
      detail: "See what needs your attention now.",
      to: DASHBOARD_TARGETS.WHAT_MATTERS_NOW,
      count: 0,
      lastOpenedAt: "",
    },
    shop: {
      key: "shop",
      label: "Shop",
      detail: "Your public trade page.",
      to: params.myShopLink,
      count: 0,
      lastOpenedAt: "",
    },
    trust: {
      key: "trust",
      label: "Trust",
      detail: "Read trust movement and repair paths.",
      to: DASHBOARD_TARGETS.TRUST,
      count: 0,
      lastOpenedAt: "",
    },
    cci: {
      key: "cci",
      label: "Wider consistency",
      detail: "Cross-community consistency reading.",
      to: DASHBOARD_TARGETS.CCI,
      count: 0,
      lastOpenedAt: "",
    },
    "trust-slip": {
      key: "trust-slip",
      label: "TrustSlip",
      detail: "Portable verification for merchants and institutions.",
      to: DASHBOARD_TARGETS.TRUST_SLIP,
      count: 0,
      lastOpenedAt: "",
    },
    "demand-box": {
      key: "demand-box",
      label: "Your DemandBox",
      detail: "Ask for goods, service, support, or follow-up.",
      to: DASHBOARD_TARGETS.DEMAND_BOX,
      count: 0,
      lastOpenedAt: "",
    },
    guide: {
      key: "guide",
      label: "My GSN and I",
      detail: "Plain-language guide and settings path.",
      to: DASHBOARD_TARGETS.GUIDE,
      count: 0,
      lastOpenedAt: "",
    },
  };

  const order =
    params.userClass === "repair"
      ? [
          "trust",
          "cci",
          "notifications",
          "support",
          "trust-slip",
          "community",
          "finance",
          "money-in",
          "money-out",
        ]
      : params.userClass === "approval"
      ? [
          "community",
          "notifications",
          "support",
          "trust",
          "finance",
          "marketplace",
          "money-in",
          "money-out",
          "guide",
        ]
      : params.userClass === "setup"
      ? [
          "trust-slip",
          "trust",
          "community",
          "support",
          "guide",
          "notifications",
          "finance",
          "marketplace",
          "money-in",
        ]
      : params.userClass === "demand"
      ? [
          "demand-box",
          "support",
          "marketplace",
          "notifications",
          "finance",
          "community",
          "money-in",
          "money-out",
          "shop",
        ]
      : params.userClass === "seller"
      ? [
          "shop",
          "marketplace",
          "support",
          "finance",
          "money-in",
          "money-out",
          "trust-slip",
          "notifications",
          "community",
        ]
      : [
          "notifications",
          "community",
          "marketplace",
          "support",
          "finance",
          "money-in",
          "money-out",
          "trust",
          "shop",
        ];

  return order.map((key) => catalog[key]).filter(Boolean);
}

function getUserOperationalClass(params: {
  openTrustTone: ReadingState["tone"];
  cciTone: ReadingState["tone"];
  trustSlipCode: string;
  pendingRequestsCount: number;
  demandItems: DemandItem[];
  gmfnId: string;
  dashboardNoticeSummary: DashboardNoticeSummary;
}): UserOperationalClass {
  if (params.openTrustTone === "red" || params.cciTone === "red") {
    return "repair";
  }

  if (params.pendingRequestsCount > 0) {
    return "approval";
  }

  if (!safeStr(params.trustSlipCode) || !safeStr(params.gmfnId)) {
    return "setup";
  }

  const urgentDemandCount = params.demandItems.filter(
    (item) => safeStr(item.urgency).toLowerCase() === "high"
  ).length;

  if (
    urgentDemandCount > 0 ||
    params.demandItems.length > 0
  ) {
    return "demand";
  }

  if (safeStr(params.gmfnId)) {
    return "seller";
  }

  return "steady";
}

function buildPriorityRoutes(params: {
  userClass: UserOperationalClass;
  selectedClanId: number;
  myShopLink: string;
  openTrustTone: ReadingState["tone"];
  pendingRequestsCount: number;
  demandItems: DemandItem[];
  dashboardNoticeSummary: DashboardNoticeSummary;
  trustSlipCode: string;
}): {
  title: string;
  detail: string;
  primaryRoute: IntelligentRoute;
  supportingRoutes: IntelligentRoute[];
} {
  const joinRequestsTo = params.selectedClanId
    ? routeTarget(
        "communityJoinRequests",
        params.selectedClanId,
        "dashboard.join-requests.target"
      )
    : DASHBOARD_TARGETS.COMMUNITY;

  const urgentDemandCount = params.demandItems.filter(
    (item) => safeStr(item.urgency).toLowerCase() === "high"
  ).length;

  if (params.userClass === "repair") {
    const trustPrimary = params.openTrustTone === "red";

    return {
      title: "Fix evidence first",
      detail:
        "Your current evidence reading is under pressure. Protect tomorrow's options before chasing more visibility or movement.",
      primaryRoute: trustPrimary
        ? {
            key: "trust",
            label: "Open Trust Passport",
            detail: "Review the evidence pressure in your community.",
            to: DASHBOARD_TARGETS.TRUST,
            reason: "Evidence pressure should be handled before new exposure.",
          }
        : {
            key: "cci",
            label: "Open wider consistency",
            detail: "Review the cross-community consistency pressure.",
            to: DASHBOARD_TARGETS.CCI,
            reason: "Integrity pressure should be handled before new exposure.",
          },
      supportingRoutes: [
        trustPrimary
          ? {
              key: "cci",
              label: "Open wider consistency",
              detail: "Review the cross-community consistency reading.",
              to: DASHBOARD_TARGETS.CCI,
            }
          : {
              key: "trust",
              label: "Open Trust Passport",
              detail: "Read what is weakening the evidence reading now.",
              to: DASHBOARD_TARGETS.TRUST,
            },
        {
          key: "trust-slip",
          label: "Open your TrustSlip",
          detail: "Check whether your verification record is ready.",
          to: DASHBOARD_TARGETS.TRUST_SLIP,
        },
        {
          key: "notifications",
          label: "Open your alerts",
          detail: "Review the actions waiting for you now.",
            to: DASHBOARD_TARGETS.WHAT_MATTERS_NOW,
          },
      ],
    };
  }

  if (params.userClass === "approval") {
    return {
      title: "Clear what others are waiting on",
      detail: `${params.pendingRequestsCount} join request${
        params.pendingRequestsCount === 1 ? "" : "s"
      } ${params.pendingRequestsCount === 1 ? "is" : "are"} waiting. Delay here slows movement for the whole community path.`,
      primaryRoute: {
        key: "join-requests",
        label: "Open Join Requests",
        detail: "Review pending community approvals directly.",
        to: joinRequestsTo,
        reason: "Highest-value response waiting on you right now.",
      },
      supportingRoutes: [
        {
          key: "community",
          label: "Open your Community",
          detail: "Manage the wider operating room around membership.",
          to: DASHBOARD_TARGETS.COMMUNITY,
        },
        {
          key: "notifications",
          label: "Open your alerts",
          detail: "Keep your action queue clean.",
          to: DASHBOARD_TARGETS.WHAT_MATTERS_NOW,
        },
        {
          key: "trust",
          label: "Open Trust Passport",
          detail: "Protect the credibility of your response discipline.",
          to: DASHBOARD_TARGETS.TRUST,
        },
      ],
    };
  }

  if (params.userClass === "setup") {
    return {
      title: "Complete the base operating setup",
      detail:
        "Identity, verification, and stable footing come before expansion. Finish the core setup cleanly.",
      primaryRoute: {
        key: "trust-slip",
        label: "Open your TrustSlip",
        detail: safeStr(params.trustSlipCode)
          ? "Review your verification record."
          : "Complete your verification record.",
        to: DASHBOARD_TARGETS.TRUST_SLIP,
        reason: "A weak setup creates friction everywhere else.",
      },
      supportingRoutes: [
        {
          key: "trust",
          label: "Open your Trust Passport",
          detail: "Understand the evidence path clearly.",
          to: DASHBOARD_TARGETS.TRUST,
        },
        {
          key: "community",
          label: "Open your Community",
          detail: "Stabilise your operating base.",
          to: DASHBOARD_TARGETS.COMMUNITY,
        },
        {
          key: "guide",
          label: "Open My GSN and I",
          detail: "Use the plain-language guide to complete the basics.",
          to: DASHBOARD_TARGETS.GUIDE,
        },
      ],
    };
  }

  if (params.userClass === "demand") {
    return {
      title: "Work the active signals while the window is open",
      detail:
        urgentDemandCount > 0
          ? `${urgentDemandCount} urgent demand signal${
              urgentDemandCount === 1 ? "" : "s"
            } need attention.`
          : `${params.dashboardNoticeSummary.counts.actNow} act-now signal${
              params.dashboardNoticeSummary.counts.actNow === 1 ? "" : "s"
            } are waiting in the queue.`,
      primaryRoute: {
        key: "demand-box",
        label: "Open your DemandBox",
        detail: "Respond to visible need signals before they drift.",
        to: DASHBOARD_TARGETS.DEMAND_BOX,
        reason: "Opportunity and responsibility are both gathering here.",
      },
      supportingRoutes: [
        {
          key: "marketplace",
          label: "Open your Marketplace",
          detail: "Match supply and demand with context.",
          to: DASHBOARD_TARGETS.MARKETPLACE,
        },
        {
          key: "finance",
          label: "Open your Finance",
          detail: "Review money readiness and movement.",
          to: DASHBOARD_TARGETS.FINANCE,
        },
        {
          key: "notifications",
          label: "Open your alerts",
          detail: "Keep your action queue visible.",
          to: DASHBOARD_TARGETS.WHAT_MATTERS_NOW,
        },
      ],
    };
  }

  if (params.userClass === "seller") {
    return {
      title: "Use your trade pages deliberately",
      detail:
        "Your trust, shop, and marketplace presence should work together rather than compete for attention.",
      primaryRoute: {
        key: "shop",
        label: "Open your Shop",
        detail: "Start from the seller page first.",
        to: params.myShopLink,
        reason: "Your trade page is the clearest value signal right now.",
      },
      supportingRoutes: [
        {
          key: "marketplace",
          label: "Open your Marketplace",
          detail: "See wider movement around your goods and services.",
          to: DASHBOARD_TARGETS.MARKETPLACE,
        },
        {
          key: "trust-slip",
          label: "Open your TrustSlip",
          detail: "Keep merchant verification ready.",
          to: DASHBOARD_TARGETS.TRUST_SLIP,
        },
        {
          key: "finance",
          label: "Open your Finance",
          detail: "Connect visibility with money discipline.",
          to: DASHBOARD_TARGETS.FINANCE,
        },
      ],
    };
  }

  return {
    title: "Keep the system calm and well ordered",
    detail:
      "No major pressure is dominating the dashboard. Use the cleanest next step and keep momentum disciplined.",
    primaryRoute: {
      key: "notifications",
      label: "Open your alerts",
      detail: "Review your organised queue first.",
      to: DASHBOARD_TARGETS.WHAT_MATTERS_NOW,
      reason: "The cleanest operating choice is to review the queue before branching.",
    },
    supportingRoutes: [
      {
        key: "community",
        label: "Open your Community",
        detail: "Keep the operating room in shape.",
        to: DASHBOARD_TARGETS.COMMUNITY,
      },
      {
        key: "marketplace",
        label: "Open your Marketplace",
        detail: "Watch visible opportunity.",
        to: DASHBOARD_TARGETS.MARKETPLACE,
      },
      {
        key: "finance",
        label: "Open your Finance",
        detail: "Check money discipline and exposure.",
        to: DASHBOARD_TARGETS.FINANCE,
      },
    ],
  };
}

function summarizeFocusCommitments(
  commitments: FocusCommitment[],
  events: FocusCommitmentEvent[]
): FocusCommitmentSummary {
  const active = commitments
    .filter((item) => !item.archived && !item.completedAt)
    .sort((a, b) => {
      const aIntel = getFocusCommitmentDueIntelligence(a);
      const bIntel = getFocusCommitmentDueIntelligence(b);
      if (aIntel.urgencyRank !== bIntel.urgencyRank) {
        return aIntel.urgencyRank - bIntel.urgencyRank;
      }
      const aDays = aIntel.reviewIn ?? aIntel.dueIn ?? 999999;
      const bDays = bIntel.reviewIn ?? bIntel.dueIn ?? 999999;
      return aDays - bDays;
    })
    .slice(0, 2);

  let onTrackCount = 0;
  let watchCount = 0;
  let behindCount = 0;
  let completedCount = 0;

  for (const item of commitments.filter((row) => !row.archived)) {
    const status = getFocusCommitmentStatus(item);

    if (status === "completed") completedCount += 1;
    if (status === "onTrack") onTrackCount += 1;
    if (status === "watch") watchCount += 1;
    if (status === "behind") behindCount += 1;
  }

  const nextReview = active[0];

  const recentEvents = [...events]
    .sort((a, b) => safeStr(b.createdAt).localeCompare(safeStr(a.createdAt)))
    .slice(0, 8);

  const checkins = recentEvents.filter((row) => row.kind === "checkin").length;
  const milestones = recentEvents.filter((row) => row.kind === "milestone").length;
  const completions = recentEvents.filter((row) => row.kind === "complete").length;
  const replans = recentEvents.filter((row) => row.kind === "replan").length;
  const misses = recentEvents.filter(
    (row) => row.kind === "missed-reported"
  ).length;

  const disciplineLine =
    completions > 0
      ? `${completions} recent completion${
          completions === 1 ? "" : "s"
        } visible`
      : misses > 0 && checkins === 0 && milestones === 0
      ? "Discipline is under pressure and needs visible follow-through"
      : checkins > 0 || milestones > 0
      ? `${checkins + milestones} recent execution update${
          checkins + milestones === 1 ? "" : "s"
        } kept${
          replans > 0
            ? `, ${replans} honest replan${replans === 1 ? "" : "s"}`
            : ""
        }`
      : "No recent execution signal is visible yet";

  return {
    active,
    onTrackCount,
    watchCount,
    behindCount,
    completedCount,
    nextReviewLabel: nextReview
      ? `${nextReview.title} review ${
          daysUntil(nextReview.nextCheckInDate) === 0
            ? "today"
            : daysUntil(nextReview.nextCheckInDate) === 1
            ? "tomorrow"
            : `on ${formatDateLabel(nextReview.nextCheckInDate)}`
        }`
      : "",
    disciplineLine,
  };
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const routeSelectedClanId = useMemo(() => {
    const query = new URLSearchParams(location.search);
    return positiveNumber(
      query.get("community") ||
        query.get("clan_id") ||
        query.get("community_id")
    );
  }, [location.search]);
  const selectedClanId = routeSelectedClanId || Number(getSelectedClanId() || 0);

  const [isCompact, setIsCompact] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.innerWidth <= 980;
  });
  const [isPhone, setIsPhone] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.innerWidth <= 560;
  });

  const [uiState, setUiState] = useState<DashboardUIState>(() => {
    const stored = normalizeDashboardUIState(
      readLocalJSON(DASHBOARD_UI_STORAGE_KEY, defaultDashboardUIState())
    );

    if (typeof window !== "undefined" && window.innerWidth <= 560) {
      return defaultDashboardUIState();
    }

    return stored;
  });
  const [toolsLane, setToolsLane] =
    useState<DashboardToolsLaneKey>("evidence");

  const [me, setMe] = useState<any>(null);
  const [pipelineCreditBalance, setPipelineCreditBalance] = useState<string | null>(null);
  const [currentClan, setCurrentClan] = useState<any>(null);
  const [trustSlip, setTrustSlip] = useState<any>(null);
  const [trustExplanation, setTrustExplanation] = useState<any>(null);
  const [insight, setInsight] = useState<any>(null);

  const [guidance, setGuidance] = useState<GuidanceSnapshot | null>(null);
  const [guidanceLoading, setGuidanceLoading] = useState<boolean>(false);
  const [guidanceError, setGuidanceError] = useState<string>("");

  useEffect(() => {
    if (routeSelectedClanId > 0) {
      setSelectedClanId(routeSelectedClanId);
    }
  }, [routeSelectedClanId]);

  const dashboardStorageIdentity = useMemo(
    () => dashboardUserStorageIdentity(me),
    [me]
  );
  const dashboardIdentityReady = dashboardStorageIdentity !== "visitor";
  const dashboardAttentionStorageKey = useMemo(
    () =>
      scopedDashboardStorageKey(
        DASHBOARD_ATTENTION_STORAGE_KEY,
        dashboardStorageIdentity
      ),
    [dashboardStorageIdentity]
  );
  const dashboardAvatarStorageKey = useMemo(
    () =>
      scopedDashboardStorageKey(
        DASHBOARD_AVATAR_STORAGE_KEY,
        dashboardStorageIdentity
      ),
    [dashboardStorageIdentity]
  );
  const dashboardAvatarStorageKeys = useMemo(() => {
    const keys = dashboardAvatarStorageKeysForUser(me);
    return Array.from(
      new Set([
        DASHBOARD_AVATAR_STORAGE_KEY,
        dashboardAvatarStorageKey,
        ...keys,
      ])
    );
  }, [dashboardAvatarStorageKey, me]);
  const dashboardAvatarLocalFallbackStorageKey = useMemo(
    () =>
      scopedDashboardStorageKey(
        DASHBOARD_AVATAR_LOCAL_FALLBACK_STORAGE_KEY,
        dashboardStorageIdentity
      ),
    [dashboardStorageIdentity]
  );
  const dashboardAvatarLocalFallbackStorageKeys = useMemo(() => {
    const keys = dashboardAvatarLocalFallbackStorageKeysForUser(me);
    return Array.from(
      new Set([
        DASHBOARD_AVATAR_LOCAL_FALLBACK_STORAGE_KEY,
        dashboardAvatarLocalFallbackStorageKey,
        ...keys,
      ])
    );
  }, [dashboardAvatarLocalFallbackStorageKey, me]);
  const dashboardAttentionStorageKeyRef = useRef(dashboardAttentionStorageKey);

  const [pendingRequests, setPendingRequests] = useState<JoinRequestItem[]>([]);
  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [noticesLoading, setNoticesLoading] = useState<boolean>(false);
  const [serverAttentionSignals, setServerAttentionSignals] = useState<
    AttentionSpineSignal[]
  >([]);
  const [noticeSourceOpenKey, setNoticeSourceOpenKey] = useState<string>("");

  const [demandItems, setDemandItems] = useState<DemandItem[]>([]);

  const [marketWisdomIndex, setMarketWisdomIndex] = useState<number>(0);
  const [marketWisdomSignalIndex, setMarketWisdomSignalIndex] =
    useState<number>(0);
  const [activeWisdom, setActiveWisdom] = useState<MarketWisdomPair | null>(null);
  const [marketWisdomCaseRevealed, setMarketWisdomCaseRevealed] =
    useState<boolean>(false);
  const [marketWisdomCaseChoice, setMarketWisdomCaseChoice] =
    useState<string>("");
  const [marketWisdomCommerceSignal, setMarketWisdomCommerceSignal] =
    useState<any>(null);
  const [marketWisdomMentorshipContext, setMarketWisdomMentorshipContext] =
    useState<any>(null);
  const [legacyAudioState, setLegacyAudioState] = useState<
    "idle" | "playing" | "paused"
  >("idle");
  const [legacyVoices, setLegacyVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [legacyVoiceName, setLegacyVoiceName] = useState("");
  const legacyVoiceUserSelectedRef = useRef(false);
  const [legacyShareStatus, setLegacyShareStatus] = useState("");
  const legacySpeechRef = useRef<SpeechSynthesisUtterance | null>(null);
  const legacySpeechRunRef = useRef(0);
  const [marketWisdomExposure, setMarketWisdomExposure] = useState<{
    id: number;
    key: string;
  } | null>(null);
  const [marketWisdomFeedbackRefresh, setMarketWisdomFeedbackRefresh] =
    useState<number>(0);
  const marketWisdomExposureRef = useRef<string>("");
  const marketWisdomRecommendationKeyRef = useRef<string>("");
  const legacyLessonLockRef = useRef<{
    day: string;
    id: string;
    backend: boolean;
  } | null>(null);
  const [demandGuideOpen] = useState<boolean>(false);

  const [avatarSrc, setAvatarSrc] = useState<string>("");
  const [failedAvatarSrc, setFailedAvatarSrc] = useState<string>("");
  const [avatarStatus, setAvatarStatus] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);
  const [passportPictureToolsOpen, setPassportPictureToolsOpen] =
    useState<boolean>(false);
  const [pictureToolsOpen, setPictureToolsOpen] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [appUsage] = useState<AppUseRecord[]>(() => readDashboardAppUsage());
  const [focusCommitments, setFocusCommitments] = useState<FocusCommitment[]>(
    () => readLocalJSON(DASHBOARD_FOCUS_COMMITMENTS_STORAGE_KEY, [])
  );
  const [focusEvents, setFocusEvents] = useState<FocusCommitmentEvent[]>(() =>
    readLocalJSON(DASHBOARD_FOCUS_EVENTS_STORAGE_KEY, [])
  );
  const [focusComposerOpen, setFocusComposerOpen] = useState<boolean>(false);
  const [focusDraft, setFocusDraft] = useState<FocusCommitmentDraft>(() =>
    defaultFocusCommitmentDraft()
  );
  const [focusProgressDrafts, setFocusProgressDrafts] = useState<
    Record<string, string>
  >({});
  const [focusObstacleDrafts, setFocusObstacleDrafts] = useState<
    Record<string, string>
  >({});
  const [roscaObligations, setRoscaObligations] = useState<
    RoscaFocusObligation[]
  >([]);
  const [roscaObligationsLoading, setRoscaObligationsLoading] =
    useState<boolean>(false);
  const [attentionState, setAttentionState] = useState(() =>
    normalizeDashboardAttentionStoredState(
      readLocalJSON(
        dashboardAttentionStorageKey,
        defaultDashboardAttentionStoredState()
      )
    )
  );
  const [attentionPopupVisible, setAttentionPopupVisible] =
    useState<boolean>(false);
  const [attentionClockMs, setAttentionClockMs] = useState<number>(() =>
    Date.now()
  );
  const dashboardTapLockUntilRef = useRef<number>(0);
  useEffect(() => {
    if (typeof window === "undefined") return;

    function handleResize() {
      setIsCompact(window.innerWidth <= 980);
      setIsPhone(window.innerWidth <= 560);
    }

    handleResize();
    window.addEventListener("resize", handleResize);

    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    writeLocalJSON(DASHBOARD_UI_STORAGE_KEY, uiState);
  }, [uiState]);

  useEffect(() => {
    writeLocalJSON(DASHBOARD_FOCUS_COMMITMENTS_STORAGE_KEY, focusCommitments);
  }, [focusCommitments]);

  useEffect(() => {
    writeLocalJSON(DASHBOARD_FOCUS_EVENTS_STORAGE_KEY, focusEvents);
  }, [focusEvents]);

  useEffect(() => {
    if (dashboardAttentionStorageKeyRef.current === dashboardAttentionStorageKey) {
      return;
    }

    dashboardAttentionStorageKeyRef.current = dashboardAttentionStorageKey;
    setAttentionPopupVisible(false);
    setAttentionState(
      normalizeDashboardAttentionStoredState(
        readLocalJSON(
          dashboardAttentionStorageKey,
          defaultDashboardAttentionStoredState()
        )
      )
    );
  }, [dashboardAttentionStorageKey]);

  useEffect(() => {
    writeLocalJSON(dashboardAttentionStorageKey, attentionState);
  }, [dashboardAttentionStorageKey, attentionState]);

  useEffect(() => {
    const backendAvatar = resolveDashboardAvatarSrc(me);
    const usableBackendAvatar =
      backendAvatar && backendAvatar !== failedAvatarSrc ? backendAvatar : "";
    const storedAvatar = readStoredImageExcept(
      dashboardAvatarStorageKeys,
      failedAvatarSrc
    );
    const storedLocalFallbackAvatar = readStoredImageExcept(
      dashboardAvatarLocalFallbackStorageKeys,
      failedAvatarSrc
    );
    const nextAvatar = usableBackendAvatar || storedAvatar || storedLocalFallbackAvatar;
    setAvatarSrc(nextAvatar);

    if (usableBackendAvatar) {
      writeStoredImage(dashboardAvatarStorageKeys, usableBackendAvatar);
    }

    if (nextAvatar && !readStoredImage(dashboardAvatarStorageKey)) {
      writeStoredImage(dashboardAvatarStorageKey, nextAvatar);
    }
    if (
      isLocalPreviewImageValue(nextAvatar) &&
      !readStoredImage(dashboardAvatarLocalFallbackStorageKey)
    ) {
      writeStoredImage(dashboardAvatarLocalFallbackStorageKey, nextAvatar);
    }
  }, [
    dashboardAvatarLocalFallbackStorageKey,
    dashboardAvatarLocalFallbackStorageKeys,
    dashboardAvatarStorageKey,
    dashboardAvatarStorageKeys,
    failedAvatarSrc,
    me,
  ]);

  useEffect(() => {
    if (!failedAvatarSrc || typeof window === "undefined") return;

    function retryAvatarWhenVisible() {
      if (
        typeof document !== "undefined" &&
        document.visibilityState &&
        document.visibilityState !== "visible"
      ) {
        return;
      }

      setFailedAvatarSrc("");
    }

    window.addEventListener("focus", retryAvatarWhenVisible);
    window.addEventListener("online", retryAvatarWhenVisible);
    document.addEventListener("visibilitychange", retryAvatarWhenVisible);

    return () => {
      window.removeEventListener("focus", retryAvatarWhenVisible);
      window.removeEventListener("online", retryAvatarWhenVisible);
      document.removeEventListener("visibilitychange", retryAvatarWhenVisible);
    };
  }, [failedAvatarSrc]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    function refreshAttentionClock() {
      setAttentionClockMs(Date.now());
    }

    refreshAttentionClock();

    const timer = window.setInterval(refreshAttentionClock, 60000);
    window.addEventListener("focus", refreshAttentionClock);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshAttentionClock);
    };
  }, []);

  useEffect(() => {
    let alive = true;

    void getMyPipelineCreditServiceBalance("global")
      .then((response) => {
        if (!alive) return;
        setPipelineCreditBalance(
          formatPipelineCreditAmount(response?.account?.balance ?? "0.00")
        );
      })
      .catch(() => {
        if (alive) setPipelineCreditBalance(null);
      });

    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    (async () => {
      const [meRes, clanRes, trustSlipRes, trustExplanationRes] =
        await Promise.all([
          getMe().catch(() => null),
          getCurrentClan().catch(() => null),
          getMyTrustSlip().catch(dashboardTrustSlipPendingFromError),
          selectedClanId
            ? getClanTrustScoreExplained({
                clan_id: selectedClanId,
                limit: 8,
              }).catch(() => ({
                status: "unavailable",
                unavailable: true,
              }))
            : Promise.resolve(null),
        ]);

      setMe(meRes);
      setCurrentClan(clanRes);
      setTrustSlip(trustSlipRes);
      setTrustExplanation(trustExplanationRes);
    })();
  }, [selectedClanId]);

  useEffect(() => {
    let alive = true;

    getDailyInsight()
      .then((insightRes) => {
        if (!alive) return;
        if (marketWisdomPairFromDailyInsight(insightRes)) {
          setInsight(insightRes);
        }
      })
      .catch(() => undefined);

    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;

    (async () => {
      setGuidanceLoading(true);
      setGuidanceError("");

      try {
        const snapshot = await buildGuidanceSnapshot();
        if (!alive) return;
        setGuidance(snapshot);
      } catch (err: any) {
        if (!alive) return;
        setGuidanceError(
          safeStr(err?.message) ||
            "Guided dashboard focus could not be prepared right now."
        );
      } finally {
        if (alive) {
          setGuidanceLoading(false);
        }
      }
    })();

    return () => {
      alive = false;
    };
  }, [selectedClanId]);

  useEffect(() => {
    let alive = true;
    let refreshTimer: number | null = null;

    async function refreshPendingRequests() {
      if (!alive) return;

      if (!selectedClanId) {
        setPendingRequests([]);
        return;
      }

      try {
        const res = await getCommunityJoinRequests(selectedClanId).catch(() => ({
          items: [],
        }));

        if (!alive) return;

        const rows: JoinRequestItem[] = Array.isArray(res)
          ? res
          : Array.isArray((res as any)?.items)
          ? (res as any).items
          : [];

        const pending = rows.filter(
          (r) => String(r?.status || "").toLowerCase() === "pending"
        );

        setPendingRequests(pending);
      } catch {
        if (alive) {
          setPendingRequests([]);
        }
      }
    }

    void refreshPendingRequests();

    function handleVisibilityRefresh() {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }

      void refreshPendingRequests();
    }

    if (typeof window !== "undefined") {
      window.addEventListener("focus", handleVisibilityRefresh);
      refreshTimer = window.setInterval(() => {
        void refreshPendingRequests();
      }, 15000);
    }

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityRefresh);
    }

    return () => {
      alive = false;

      if (typeof window !== "undefined") {
        window.removeEventListener("focus", handleVisibilityRefresh);
        if (refreshTimer !== null) {
          window.clearInterval(refreshTimer);
        }
      }

      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityRefresh);
      }
    };
  }, [selectedClanId]);

  useEffect(() => {
    let alive = true;
    let refreshTimer: number | null = null;

    async function refreshRoscaObligations() {
      if (!alive) return;
      setRoscaObligationsLoading(true);

      try {
        const res = await getMyRoscaObligations({
          clan_id: selectedClanId || undefined,
          limit: 12,
        }).catch(() => ({ obligations: [] }));

        if (!alive) return;

        const rows = Array.isArray((res as any)?.obligations)
          ? ((res as any).obligations as RoscaFocusObligation[])
          : [];
        setRoscaObligations(rows);
      } finally {
        if (alive) setRoscaObligationsLoading(false);
      }
    }

    refreshRoscaObligations();

    if (typeof window !== "undefined") {
      const handleVisibilityRefresh = () => {
        if (document.visibilityState === "visible") refreshRoscaObligations();
      };

      window.addEventListener("focus", refreshRoscaObligations);
      document.addEventListener("visibilitychange", handleVisibilityRefresh);
      refreshTimer = window.setInterval(refreshRoscaObligations, 60000);

      return () => {
        alive = false;
        window.removeEventListener("focus", refreshRoscaObligations);
        document.removeEventListener("visibilitychange", handleVisibilityRefresh);
        if (refreshTimer) window.clearInterval(refreshTimer);
      };
    }

    return () => {
      alive = false;
    };
  }, [selectedClanId]);

  useEffect(() => {
    let alive = true;
    let refreshTimer: number | null = null;

    async function refreshNotices(fresh = false) {
      if (!alive) return;

      setNoticesLoading(true);

      try {
        const res = await getMyNotifications(
          20,
          false,
          fresh ? { fresh: true } : undefined
        ).catch(() => ({ items: [] }));

        if (!alive) return;

        const rows: NoticeItem[] = Array.isArray((res as any)?.items)
          ? (res as any).items
          : Array.isArray(res)
          ? res
          : [];

        setNotices(rows);
      } finally {
        if (alive) {
          setNoticesLoading(false);
        }
      }
    }

    void refreshNotices();

    function handleVisibilityRefresh() {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }

      void refreshNotices(true);
    }

    if (typeof window !== "undefined") {
      window.addEventListener("focus", handleVisibilityRefresh);
      refreshTimer = window.setInterval(() => {
        void refreshNotices(true);
      }, 15000);
    }

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityRefresh);
    }

    return () => {
      alive = false;

      if (typeof window !== "undefined") {
        window.removeEventListener("focus", handleVisibilityRefresh);
        if (refreshTimer !== null) {
          window.clearInterval(refreshTimer);
        }
      }

      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityRefresh);
      }
    };
  }, []);

  useEffect(() => {
    let alive = true;
    let refreshTimer: number | null = null;

    async function refreshAttentionSpine() {
      const res = await getMyAttentionSpine({
        clan_id: selectedClanId || undefined,
        limit: 24,
      }).catch(() => null);

      if (!alive) return;

      setServerAttentionSignals(
        normalizeDashboardServerAttentionSignals((res as any)?.signals)
      );
    }

    void refreshAttentionSpine();

    function handleVisibilityRefresh() {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }

      void refreshAttentionSpine();
    }

    if (typeof window !== "undefined") {
      window.addEventListener("focus", handleVisibilityRefresh);
      refreshTimer = window.setInterval(() => {
        void refreshAttentionSpine();
      }, 30000);
    }

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityRefresh);
    }

    return () => {
      alive = false;

      if (typeof window !== "undefined") {
        window.removeEventListener("focus", handleVisibilityRefresh);
        if (refreshTimer !== null) {
          window.clearInterval(refreshTimer);
        }
      }

      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityRefresh);
      }
    };
  }, [selectedClanId]);

  useEffect(() => {
    let alive = true;
    let refreshTimer: number | null = null;

    async function refreshDemandItems(fresh = false) {
      const [visibleRows, myRows] = await Promise.all([
        listMarketplaceRequests({
          clan_id: selectedClanId || undefined,
          status: "open",
          mine_only: false,
          limit: 200,
          fresh,
        }).catch(() => []),
        listMarketplaceRequests({
          clan_id: selectedClanId || undefined,
          status: "open",
          mine_only: true,
          limit: 200,
          fresh,
        }).catch(() => []),
      ]);

      if (!alive) return;

      setDemandItems(
        uniqueDashboardDemandItems([
          ...(Array.isArray(myRows) ? myRows : []),
          ...(Array.isArray(visibleRows) ? visibleRows : []),
        ])
      );
    }

    void refreshDemandItems();

    function handleVisibilityRefresh() {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }

      void refreshDemandItems(true);
    }

    if (typeof window !== "undefined") {
      window.addEventListener("focus", handleVisibilityRefresh);
      refreshTimer = window.setInterval(() => {
        void refreshDemandItems(true);
      }, 15000);
    }

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityRefresh);
    }

    return () => {
      alive = false;

      if (typeof window !== "undefined") {
        window.removeEventListener("focus", handleVisibilityRefresh);
        if (refreshTimer !== null) {
          window.clearInterval(refreshTimer);
        }
      }

      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityRefresh);
      }
    };
  }, [selectedClanId]);

  const cci = useMemo(
    () => getCciState(me, trustSlip, trustExplanation),
    [me, trustSlip, trustExplanation]
  );
  const openTrust = useMemo(
    () => getOpenTrustState(me, trustSlip, trustExplanation, Boolean(selectedClanId)),
    [me, trustSlip, trustExplanation, selectedClanId]
  );

  useEffect(() => {
    const hour = new Date().getHours();
    const day = new Date().toISOString().slice(0, 10);
    const backendWisdom = marketWisdomPairFromDailyInsight(insight);
    const locked = legacyLessonLockRef.current;

    if (backendWisdom) {
      if (locked?.day === day && locked.backend) return;
      legacyLessonLockRef.current = {
        day,
        id: backendWisdom.id,
        backend: true,
      };
      setActiveWisdom(backendWisdom);
      return;
    }
    if (locked?.day === day) return;

    const fallback = getSmartMarketWisdomPair({
      hour,
      unread: notices.filter((n) => !n?.is_read).length,
      pendingRequests: pendingRequests.length,
      hasGmfnId: Boolean(me?.gmfn_id),
      trustTone: cci.tone,
      previousId: locked?.id,
    });
    legacyLessonLockRef.current = {
      day,
      id: fallback.id,
      backend: false,
    };
    setActiveWisdom(fallback);
  }, [
    insight,
    notices,
    pendingRequests.length,
    me,
    cci.tone,
  ]);

  useEffect(() => {
    setMarketWisdomCaseRevealed(false);
    setMarketWisdomCaseChoice("");
  }, [activeWisdom?.id]);

  useEffect(() => {
    const publicId = safeStr(activeWisdom?.publicId);
    if (!publicId) return;
    const exposureKey = publicId + "|" + String(selectedClanId || "general");
    if (marketWisdomExposureRef.current === exposureKey) return;
    marketWisdomExposureRef.current = exposureKey;
    setMarketWisdomExposure(null);

    recordMarketWisdomExposure({
      public_id: publicId,
      action: "shown",
      clan_id: selectedClanId || undefined,
    })
      .then((response) => {
        const exposureId = Number((response as any)?.exposure_id || 0);
        if (
          marketWisdomExposureRef.current === exposureKey &&
          Number.isInteger(exposureId) &&
          exposureId > 0
        ) {
          setMarketWisdomExposure({ id: exposureId, key: exposureKey });
        }
      })
      .catch(() => undefined);
  }, [activeWisdom?.publicId, selectedClanId]);

  const greetingName = useMemo(() => resolveUserName(me), [me]);
  const profileInitials = useMemo(
    () => initialsFromName(resolveUserName(me)),
    [me]
  );

  const gmfnId = safeStr(me?.gmfn_id || getStoredGmfnId());
  const visibleGsnId = gmfnId ? gmfnId.replace(/^GMF[MN]/i, "GSN") : "Not issued yet";
  const dashboardMembershipLabel =
    safeStr(currentClan?.membership_status).toLowerCase() === "active"
      ? "Active member"
      : selectedClanId
      ? "Community selected"
      : "Choose community";
  const globalIdParts = /^([A-Za-z]+-[A-Za-z]+-)(.+)$/.exec(visibleGsnId);
  const passportGlobalIdDisplay = useMemo(() => {
    if (!gmfnId) return visibleGsnId;

    const parts = visibleGsnId
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, "")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .split("-")
      .filter(Boolean);

    if (parts[0] === "GSN") {
      return ["G S N", ...parts.slice(1)].join(" - ");
    }

    return parts.join(" - ");
  }, [gmfnId, visibleGsnId]);
  const trustSlipCode = safeStr(
    trustSlip?.code ||
      trustSlip?.trust_slip_code ||
      trustSlip?.verification_code ||
      trustSlip?.verification_token ||
      trustSlip?.token ||
      ""
  );
  const trustSlipIssueReason = safeStr(
    trustSlip?.reason || trustSlip?.issue_reason || trustSlip?.blocker_reason
  );
  const trustSlipIssueDetail = safeStr(
    trustSlip?.detail || trustSlip?.issue_detail || trustSlip?.blocker_detail
  );
  const trustSlipUnavailable =
    trustSlipIssueReason === "trustslip_unavailable" ||
    safeStr(trustSlip?.status).toLowerCase() === "unavailable";
  const trustSlipPendingValue = trustSlipUnavailable
    ? "Unavailable"
    : trustSlipIssueReason || trustSlip?.ok === false
    ? "Setup needed"
    : "Not issued yet";
  const trustSlipPendingDetail = trustSlipUnavailable
    ? trustSlipIssueDetail || "Try again shortly"
    : trustSlipIssueDetail ||
    (trustSlipIssueReason === "phone_unverified"
      ? "Verify phone"
      : trustSlipIssueReason === "community_membership_required"
      ? "Community needed"
      : trustSlipIssueReason === "selected_community_required"
      ? "Choose community"
      : trustSlipIssueReason
      ? "Open TrustSlip"
      : "Open TrustSlip");
  const avatarInputId = "dashboard-avatar-upload-input";

  function trustWhiteBtn(minHeight = 34, fontSize = 13): React.CSSProperties {
    return {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      minHeight,
      padding: "6px 10px",
      borderRadius: 11,
      border: "1px solid rgba(11,99,209,0.14)",
      background:
        "linear-gradient(180deg, #FFFFFF 0%, #F4F8FC 100%)",
      color: "#123055",
      fontWeight: 900,
      fontSize,
      textDecoration: "none",
      cursor: "pointer",
      whiteSpace: "normal",
      textAlign: "center",
      boxSizing: "border-box",
      overflow: "hidden",
      overflowAnchor: "none",
      touchAction: "manipulation",
      userSelect: "none",
      WebkitUserSelect: "none",
      WebkitTapHighlightColor: "transparent",
      transform: "none",
      transition: "none",
      flexShrink: 0,
      boxShadow:
        "0 10px 20px rgba(10,24,49,0.08), inset 0 1px 0 rgba(255,255,255,0.86)",
      letterSpacing: 0.08,
    };
  }

  const trustMetricTile = (
    primary = false,
    accent: "gold" | "blue" | "steel" = "steel"
  ): React.CSSProperties => ({
    display: "grid",
    alignContent: "center",
    gap: isPhone ? 2 : 4,
    minHeight: isPhone ? 46 : 50,
    minWidth: 0,
    borderRadius: isPhone ? 12 : 14,
    padding: isPhone ? "6px 7px" : "8px 10px",
    background: primary
      ? "linear-gradient(180deg, rgba(246,215,122,0.22) 0%, rgba(225,185,72,0.14) 100%)"
      : accent === "blue"
      ? "linear-gradient(180deg, rgba(226,239,252,0.16) 0%, rgba(147,197,253,0.08) 100%)"
      : "linear-gradient(180deg, rgba(255,255,255,0.13) 0%, rgba(255,255,255,0.06) 100%)",
    border: primary
      ? "1px solid rgba(212,175,55,0.28)"
      : "1px solid rgba(255,255,255,0.14)",
    color: "#F8FBFF",
    boxShadow:
      "inset 0 1px 0 rgba(255,255,255,0.08), 0 8px 16px rgba(2,12,27,0.10)",
  });

  const trustMetricLabel = (): React.CSSProperties => ({
    color: "rgba(226,232,240,0.68)",
    fontSize: isPhone ? 8.8 : 10,
    fontWeight: 900,
    letterSpacing: 0,
    textTransform: "uppercase",
    whiteSpace: "nowrap",
  });

  const trustMetricValue = (primary = false): React.CSSProperties => ({
    color: primary ? "#F6D77A" : "#FFFFFF",
    fontSize: isPhone ? 10.2 : 13.5,
    fontWeight: 950,
    lineHeight: 1.12,
    overflowWrap: "anywhere",
    wordBreak: "break-word",
  });

  const trustActionButton = (): React.CSSProperties =>
    dashboardFillButton(trustWhiteBtn(isPhone ? 34 : 30, isPhone ? 10.5 : 11), {
      minHeight: isPhone ? 34 : 30,
      padding: isPhone ? "5px 6px" : "6px 10px",
      borderRadius: isPhone ? 10 : 11,
      lineHeight: 1.08,
    });

  const myShopLink = DASHBOARD_TARGETS.SHOP_ME;

  const unreadCount = useMemo(
    () => notices.filter((n) => !n?.is_read).length,
    [notices]
  );

  const trustExplainer = (guidance as any)?.trustChangeExplainer || null;
  const actionInbox = (guidance as any)?.actionInboxSummary || null;

  const focusSummary = useMemo(
    () => summarizeFocusCommitments(focusCommitments, focusEvents),
    [focusCommitments, focusEvents]
  );
  const roscaFocusSummary = useMemo(() => {
    const active = roscaObligations.filter((item) => {
      const status = safeStr(item.status).toLowerCase();
      return status !== "confirmed" && status !== "cancelled";
    });

    return {
      active,
      onTrackCount: active.filter((item) => item.status_group === "on_track")
        .length,
      watchCount: active.filter(
        (item) => item.status_group === "watch" || item.status_group === "partial"
      ).length,
      behindCount: active.filter((item) => item.status_group === "behind")
        .length,
    };
  }, [roscaObligations]);

  const dashboardNoticeSummary = useMemo<DashboardNoticeSummary>(() => {
    const items: DashboardNoticeItem[] = [];

    function pushItem(item: DashboardNoticeItem | null) {
      if (!item) return;
      items.push(item);
    }

    function makeItem(params: {
      id: string;
      notificationId?: number;
      kind?: string;
      title: string;
      detail: string;
      ctaLabel: string;
      ctaTo: string;
      unread?: boolean;
      source: string;
      bucket: "actNow" | "dueSoon" | "watch";
      scoreBoost?: number;
      attentionActionable?: boolean;
    }): DashboardNoticeItem {
      const unread = Boolean(params.unread);
      const normalizedTarget = normalizeActionTargetPath(params.ctaTo);

      return {
        id: params.id,
        notificationId: positiveNumber(params.notificationId) || undefined,
        kind: safeStr(params.kind) || undefined,
        title: safeStr(params.title || "Update"),
        detail: safeStr(
          params.detail || "Review this update and continue from the right page."
        ),
        ctaLabel: safeStr(params.ctaLabel || "Open"),
        ctaTo: normalizedTarget,
        unread,
        source: safeStr(params.source || "General"),
        bucket: params.bucket,
        attentionActionable:
          params.attentionActionable ?? params.bucket === "actNow",
        score:
          dashboardNoticeScore(params.bucket, unread, params.source) +
          Number(params.scoreBoost || 0),
      };
    }

    const currentNotificationsById = new Map<number, NoticeItem>();
    for (const notice of notices) {
      const notificationId = positiveNumber(notice.id);
      if (notificationId) {
        currentNotificationsById.set(notificationId, notice);
      }
    }

    function currentGuidanceNotice(item: any) {
      const notificationId = dashboardNotificationId(item?.id);
      const currentNotification = notificationId
        ? currentNotificationsById.get(notificationId)
        : undefined;
      return reconcileDashboardGuidanceNotification(item, currentNotification);
    }

    for (const guidanceItem of actionInbox?.actNow || []) {
      const item = currentGuidanceNotice(guidanceItem);
      const text = [item.title, item.detail, item.kind, item.ctaLabel].join(" ");
      const source = dashboardNoticeSource(text, item.ctaTo);

      pushItem(
        makeItem({
          id: `guidance-act-${safeStr(item.id) || safeStr(item.title)}`,
          notificationId: dashboardNotificationId(item.id),
          kind: safeStr(item.kind),
          title: item.title,
          detail: item.detail,
          ctaLabel: item.ctaLabel,
          ctaTo: item.ctaTo,
          unread: item.unread,
          source,
          bucket: "actNow",
          attentionActionable: dashboardNotificationRequiresAttention(
            item,
            "actNow"
          ),
        })
      );
    }

    for (const guidanceItem of actionInbox?.dueSoon || []) {
      const item = currentGuidanceNotice(guidanceItem);
      const text = [item.title, item.detail, item.kind, item.ctaLabel].join(" ");
      const source = dashboardNoticeSource(text, item.ctaTo);

      pushItem(
        makeItem({
          id: `guidance-due-${safeStr(item.id) || safeStr(item.title)}`,
          notificationId: dashboardNotificationId(item.id),
          kind: safeStr(item.kind),
          title: item.title,
          detail: item.detail,
          ctaLabel: item.ctaLabel,
          ctaTo: item.ctaTo,
          unread: item.unread,
          source,
          bucket: "dueSoon",
        })
      );
    }

    for (const guidanceItem of [
      ...(actionInbox?.watchAndWait || []),
      ...(actionInbox?.generalUpdates || []),
    ]) {
      const item = currentGuidanceNotice(guidanceItem);
      const text = [item.title, item.detail, item.kind, item.ctaLabel].join(" ");
      const source = dashboardNoticeSource(text, item.ctaTo);

      pushItem(
        makeItem({
          id: `guidance-watch-${safeStr(item.id) || safeStr(item.title)}`,
          notificationId: dashboardNotificationId(item.id),
          kind: safeStr(item.kind),
          title: item.title,
          detail: item.detail,
          ctaLabel: item.ctaLabel,
          ctaTo: item.ctaTo,
          unread: item.unread,
          source,
          bucket: "watch",
        })
      );
    }

    for (const item of notices) {
      if (
        safeStr(item.kind).toLowerCase() === "approval_request" &&
        item.attention_actionable === false
      ) {
        continue;
      }

      const title = safeStr(item.title || item.kind || "Update");
      const detail = safeStr(
        item.message || "Review this update and continue from the right page."
      );
      const ctaLabel = safeStr(item.action_label || "Open");
      const ctaTo = normalizeActionTargetPath(
        item.action_url || DASHBOARD_TARGETS.WHAT_MATTERS_NOW
      );
      const text = [title, detail, item.kind, ctaLabel].join(" ");
      const source = dashboardNoticeSource(text, ctaTo);
      const lower = text.toLowerCase();

      const bucket =
        source === "Join Links" ||
        source === "Community Voting" ||
        textContainsAny(lower, [
          "urgent",
          "act now",
          "waiting on you",
          "approve",
          "verify",
          "confirm",
          "complete now",
          "response required",
        ])
          ? "actNow"
          : source === "DemandBox" ||
            source === "Your DemandBox" ||
            source === "Open Finance" ||
            source === "Your Finance" ||
            source === "Support Path" ||
            source === "Your Support Path" ||
            source === "Trust Events" ||
            source === "Your Trust Events" ||
            textContainsAny(lower, [
              "due",
              "soon",
              "reminder",
              "review",
              "pending",
              "follow up",
              "expiring",
            ])
          ? "dueSoon"
          : "watch";

      pushItem(
        makeItem({
          id: `raw-${safeStr(item.id) || title}`,
          notificationId: dashboardNotificationId(item.id),
          kind: safeStr(item.kind),
          title,
          detail,
          ctaLabel,
          ctaTo,
          unread: !item.is_read,
          source,
          bucket,
          attentionActionable: dashboardNotificationRequiresAttention(
            item,
            bucket
          ),
        })
      );
    }

    if (selectedClanId && pendingRequests.length > 0) {
      pushItem(
        makeItem({
          id: `synthetic-join-${selectedClanId}`,
          title: `${pendingRequests.length} join request${
            pendingRequests.length === 1 ? "" : "s"
          } waiting`,
          detail:
            "Community join links are active and approvals are still waiting. Open Join Requests to review them directly.",
          ctaLabel: "Open Join Requests",
          ctaTo: routeTarget(
            "communityJoinRequests",
            selectedClanId,
            "dashboard.notice.join-requests"
          ),
          source: "Join Links",
          bucket: "watch",
          scoreBoost: 2,
          attentionActionable: false,
        })
      );
    }

    if (demandItems.length > 0) {
      const urgentCount = demandItems.filter(
        (item) => safeStr(item.urgency).toLowerCase() === "high"
      ).length;

      pushItem(
        makeItem({
          id: "synthetic-demand-box",
          title:
            urgentCount > 0
              ? `${urgentCount} urgent demand signal${
                  urgentCount === 1 ? "" : "s"
                } visible`
              : `${demandItems.length} open demand signal${
                  demandItems.length === 1 ? "" : "s"
                } visible`,
          detail:
            urgentCount > 0
              ? "Urgent requests are active in your DemandBox. Review the highest-pressure requests before they drift further."
              : "Open requests are active in your DemandBox. Review what is moving and decide whether you need to respond.",
          ctaLabel: "Open your DemandBox",
          ctaTo: DASHBOARD_TARGETS.DEMAND_BOX,
          source: "Your DemandBox",
          bucket: urgentCount > 0 ? "actNow" : "dueSoon",
          scoreBoost: urgentCount > 0 ? 14 : 8,
          // A community-wide urgent request is context, not a personal duty.
          // Direct demand_tagged notifications own personal attention.
          attentionActionable: false,
        })
      );
    }

    const trustNotice = buildDashboardTrustNoticeCopy({
      openTrust,
      cci,
      trustSlipCode,
      trustExplainer,
    });

    if (trustNotice) {
      pushItem(
        makeItem({
          id:
            trustNotice.bucket === "actNow"
              ? "synthetic-trust-risk"
              : "synthetic-trust-review",
          title: trustNotice.title,
          detail: trustNotice.detail,
          ctaLabel: trustNotice.ctaLabel,
          ctaTo:
            trustNotice.ctaRouteKey === "trust"
              ? DASHBOARD_TARGETS.TRUST
              : trustNotice.ctaRouteKey === "cci"
              ? DASHBOARD_TARGETS.CCI
              : DASHBOARD_TARGETS.TRUST_SLIP,
          source: "Your Trust Events",
          bucket: trustNotice.bucket,
          scoreBoost: trustNotice.bucket === "actNow" ? 16 : 10,
        })
      );
    }

    pushItem(
      makeItem({
        id: "synthetic-finance-review",
        title: "Your finance record is ready to review",
        detail:
          "Open your Finance to review pool position, money-in events, money-out movement, locks, and support needs.",
        ctaLabel: "Open your Finance",
        ctaTo: DASHBOARD_TARGETS.FINANCE,
        source: "Your Finance",
        bucket: "watch",
        scoreBoost: -10,
        attentionActionable: false,
      })
    );

    if (focusSummary.behindCount > 0) {
      pushItem(
        makeItem({
          id: "synthetic-focus-behind",
          title: `${focusSummary.behindCount} focus commitment${
            focusSummary.behindCount === 1 ? "" : "s"
          } behind`,
          detail:
            "Your focus checkpoint or due date has slipped. Open your Focus Commitments to check in, replan honestly, or complete the target before execution discipline weakens further.",
          ctaLabel: "Open your Focus Commitments",
          ctaTo: `${DASHBOARD_TARGETS.DASHBOARD}#focus-commitments`,
          source: "Your Focus Commitments",
          bucket: "actNow",
          scoreBoost: 14,
        })
      );
    } else if (focusSummary.watchCount > 0) {
      pushItem(
        makeItem({
          id: "synthetic-focus-watch",
          title: `${focusSummary.watchCount} focus commitment${
            focusSummary.watchCount === 1 ? "" : "s"
          } due for closer review`,
          detail: focusSummary.nextReviewLabel
            ? `${focusSummary.nextReviewLabel}. Keep the next checkpoint visible before it drifts into pressure.`
            : "Keep the next checkpoint visible before it drifts into pressure.",
          ctaLabel: "Review commitments",
          ctaTo: `${DASHBOARD_TARGETS.DASHBOARD}#focus-commitments`,
          source: "Your Focus Commitments",
          bucket: "dueSoon",
          scoreBoost: 10,
        })
      );
    } else if (focusSummary.active.length > 0) {
      pushItem(
        makeItem({
          id: "synthetic-focus-steady",
          title: "Your focus commitments are active",
          detail: focusSummary.nextReviewLabel
            ? `${focusSummary.nextReviewLabel}. ${focusSummary.disciplineLine}.`
            : focusSummary.disciplineLine,
          ctaLabel: "Open your commitments",
          ctaTo: `${DASHBOARD_TARGETS.DASHBOARD}#focus-commitments`,
          source: "Your Focus Commitments",
          bucket: "watch",
          scoreBoost: 4,
        })
      );
    }

    const deduped = new Map<string, DashboardNoticeItem>();

    for (const item of items) {
      const key = [
        safeStr(item.title).toLowerCase(),
        safeStr(item.ctaTo).toLowerCase(),
        safeStr(item.source).toLowerCase(),
      ].join("|");

      const existing = deduped.get(key);

      if (!existing || item.score > existing.score) {
        deduped.set(key, item);
        continue;
      }

      if (existing && item.unread && !existing.unread) {
        deduped.set(key, {
          ...existing,
          notificationId: existing.notificationId || item.notificationId,
          kind: existing.kind || item.kind,
          unread: true,
          score: existing.score + 5,
        });
        continue;
      }

      if (existing && !existing.notificationId && item.notificationId) {
        deduped.set(key, {
          ...existing,
          notificationId: item.notificationId,
          kind: existing.kind || item.kind,
        });
      }
    }

    const allRows = sortDashboardNoticeItems([...deduped.values()]);

    const actNow = allRows.filter((item) => item.bucket === "actNow");
    const dueSoon = allRows.filter((item) => item.bucket === "dueSoon");
    const watch = allRows.filter((item) => item.bucket === "watch");
    const unread = sortDashboardNoticeItems(
      allRows.filter((item) => item.unread)
    );
    const actionable = allRows.filter((item) => item.attentionActionable);

    return {
      allRows,
      actNow: actNow.slice(0, 3),
      dueSoon: dueSoon.slice(0, 3),
      watch: watch.slice(0, 3),
      unread: unread.slice(0, 3),
      counts: {
        actNow: actNow.length,
        dueSoon: dueSoon.length,
        watch: watch.length,
        unread: Math.max(unread.length, unreadCount),
        actionable: actionable.length,
      },
    };
  }, [
    actionInbox,
    notices,
    unreadCount,
    pendingRequests,
    demandItems,
    openTrust,
    cci,
    trustExplainer,
    trustSlipCode,
    selectedClanId,
    focusSummary,
  ]);

  const dashboardNoticeSourceGroups = useMemo<DashboardNoticeSourceGroup[]>(() => {
    const grouped = new Map<string, DashboardNoticeItem[]>();

    for (const item of dashboardNoticeSummary.allRows) {
      const key = dashboardNoticeSourceKey(item.source);
      const bucket = grouped.get(key) || [];
      bucket.push(item);
      grouped.set(key, bucket);
    }

    return [...grouped.entries()]
      .map(([key, rows]) => {
        const sortedRows = sortDashboardNoticeItems(rows);
        const first = sortedRows[0] || null;
        const actNowCount = sortedRows.filter((item) => item.bucket === "actNow").length;
        const dueSoonCount = sortedRows.filter((item) => item.bucket === "dueSoon").length;
        const watchCount = sortedRows.filter((item) => item.bucket === "watch").length;
        const unreadCount = sortedRows.filter((item) => item.unread).length;
        const detailParts: string[] = [];
        const tone: DashboardNoticePreviewTone =
          actNowCount > 0
            ? "red"
            : dueSoonCount > 0
            ? "yellow"
            : watchCount > 0 || unreadCount > 0
            ? "blue"
            : "slate";

        if (actNowCount > 0) {
          detailParts.push(
            `${actNowCount} ${actNowCount === 1 ? "needs" : "need"} action now`
          );
        }

        if (dueSoonCount > 0) {
          detailParts.push(`${dueSoonCount} due soon`);
        }

        if (unreadCount > 0) {
          detailParts.push(`${unreadCount} unread`);
        }

        if (detailParts.length === 0) {
          detailParts.push(
            `${sortedRows.length} alert${sortedRows.length === 1 ? "" : "s"} ready for you`
          );
        }

        return {
          key: `source-${key}`,
          title: safeStr(first?.source || "General"),
          detail: detailParts.join(" | "),
          count: sortedRows.length,
          unreadCount,
          actNowCount,
          dueSoonCount,
          watchCount,
          to: first?.ctaTo || DASHBOARD_TARGETS.WHAT_MATTERS_NOW,
          ctaLabel:
            sortedRows.length === 1
              ? safeStr(first?.ctaLabel || "Open your alert")
              : safeStr(first?.source || "General") === "General"
              ? "Open your alerts"
              : `Open ${safeStr(first?.source || "screen")}`,
          tone,
          rows: sortedRows,
        };
      })
      .sort((a, b) => {
        const aScore =
          a.actNowCount * 100 +
          a.dueSoonCount * 60 +
          a.unreadCount * 20 +
          a.watchCount * 10 +
          a.count;
        const bScore =
          b.actNowCount * 100 +
          b.dueSoonCount * 60 +
          b.unreadCount * 20 +
          b.watchCount * 10 +
          b.count;

        if (bScore !== aScore) return bScore - aScore;
        return a.title.localeCompare(b.title);
      });
  }, [dashboardNoticeSummary]);

  const dashboardNoticeQuickGroups = useMemo<DashboardNoticeSourceGroup[]>(() => {
    const makeGroup = (
      key: DashboardNoticeQuickGroupKey,
      title: string,
      rows: DashboardNoticeItem[],
      tone: DashboardNoticePreviewTone,
      emptyDetail: string
    ): DashboardNoticeSourceGroup => {
      const sortedRows = sortDashboardNoticeItems(rows);
      const first = sortedRows[0] || null;
      const actNowCount = sortedRows.filter((item) => item.bucket === "actNow").length;
      const dueSoonCount = sortedRows.filter((item) => item.bucket === "dueSoon").length;
      const watchCount = sortedRows.filter((item) => item.bucket === "watch").length;
      const unreadCount = sortedRows.filter((item) => item.unread).length;

      return {
        key: `quick-${key}`,
        title,
        detail:
          sortedRows.length > 0
            ? first?.title ||
              `${sortedRows.length} alert${sortedRows.length === 1 ? "" : "s"} ready for you`
            : emptyDetail,
        count: sortedRows.length,
        unreadCount,
        actNowCount,
        dueSoonCount,
        watchCount,
        to: first?.ctaTo || DASHBOARD_TARGETS.WHAT_MATTERS_NOW,
        ctaLabel: first?.ctaLabel || "Open your alerts",
        tone,
        rows: sortedRows,
      };
    };

    return [
      makeGroup(
        "act-now",
        "Act now",
        dashboardNoticeSummary.allRows.filter((item) => item.bucket === "actNow"),
        "red",
        "Nothing needs immediate action right now."
      ),
      makeGroup(
        "due-soon",
        "Due soon",
        dashboardNoticeSummary.allRows.filter((item) => item.bucket === "dueSoon"),
        "yellow",
        "Nothing important is drifting right now."
      ),
      makeGroup(
        "unread",
        "Unread",
        dashboardNoticeSummary.allRows.filter((item) => item.unread),
        "blue",
        "No unread alert is waiting for you right now."
      ),
    ].filter((group) => group.count > 0);
  }, [dashboardNoticeSummary]);

  const dashboardNoticePanels = useMemo(
    () => [...dashboardNoticeQuickGroups, ...dashboardNoticeSourceGroups],
    [dashboardNoticeQuickGroups, dashboardNoticeSourceGroups]
  );

  const dashboardNoticeTotalCount = useMemo(
    () =>
      dashboardNoticeSourceGroups.reduce((sum, group) => sum + group.count, 0),
    [dashboardNoticeSourceGroups]
  );

  const dashboardNoticeSummaryLine = useMemo(() => {
    if (dashboardNoticeTotalCount === 0) {
      return "No new alert is waiting for you right now.";
    }

    const visibleSources = dashboardNoticeSourceGroups
      .slice(0, 3)
      .map((group) => group.title);
    const moreSources = Math.max(dashboardNoticeSourceGroups.length - visibleSources.length, 0);
    const sourceLine =
      visibleSources.length === 1
        ? visibleSources[0]
        : visibleSources.length === 2
        ? `${visibleSources[0]} and ${visibleSources[1]}`
        : `${visibleSources.slice(0, -1).join(", ")}, and ${
            visibleSources[visibleSources.length - 1]
          }`;

    return `You have ${dashboardNoticeTotalCount} alert${
      dashboardNoticeTotalCount === 1 ? "" : "s"
    } from ${sourceLine}${
      moreSources > 0
        ? ` and ${moreSources} more place${moreSources === 1 ? "" : "s"}`
        : ""
    }.`;
  }, [dashboardNoticeSourceGroups, dashboardNoticeTotalCount]);
  const dashboardNoticePhoneSummaryLine = useMemo(() => {
    if (dashboardNoticeTotalCount === 0) {
      return "No new alert is waiting for you right now.";
    }

    const firstSource = safeStr(
      dashboardNoticeSummary.actNow[0]?.source ||
        dashboardNoticeSummary.dueSoon[0]?.source ||
        dashboardNoticeSummary.unread[0]?.source ||
        dashboardNoticeSummary.allRows[0]?.source ||
        dashboardNoticeSourceGroups[0]?.title ||
        ""
    );
    const otherScreens = Math.max(dashboardNoticeSourceGroups.length - 1, 0);

    return `${dashboardNoticeTotalCount} alert${
      dashboardNoticeTotalCount === 1 ? "" : "s"
    } waiting${
      firstSource ? `. First: ${firstSource}` : ""
    }${
      otherScreens > 0
        ? ` + ${otherScreens} screen${otherScreens === 1 ? "" : "s"}`
        : ""
    }.`;
  }, [dashboardNoticeSourceGroups, dashboardNoticeSummary, dashboardNoticeTotalCount]);
  const dashboardNoticeLeadItem = useMemo(
    () =>
      dashboardNoticeSummary.actNow[0] ||
      dashboardNoticeSummary.dueSoon[0] ||
      dashboardNoticeSummary.unread[0] ||
      dashboardNoticeSummary.allRows[0] ||
      null,
    [dashboardNoticeSummary]
  );
  const dashboardNoticeLeadGroup = dashboardNoticeSourceGroups[0] || null;
  const dashboardNoticePrimaryActionTo =
    dashboardNoticeLeadItem?.ctaTo || DASHBOARD_TARGETS.WHAT_MATTERS_NOW;
  const dashboardNoticePrimaryActionLabel =
    dashboardNoticeLeadItem?.ctaLabel || "Open your alerts";
  const notificationSurfaceChrome = useMemo(() => {
    if (dashboardNoticeSummary.counts.actNow > 0) {
      return {
        shellBg:
          "radial-gradient(circle at top left, rgba(245,158,11,0.12) 0%, rgba(245,158,11,0.00) 28%), linear-gradient(180deg, #F8FBFF 0%, #EEF5FD 54%, #DCEBFA 100%)",
        shellBorder: "1px solid rgba(11,99,209,0.14)",
        accent:
          "linear-gradient(90deg, #1B4B78 0%, #2B6599 58%, #D4AF37 100%)",
        leadBg:
          "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(247,251,255,0.97) 52%, rgba(234,243,253,0.95) 100%)",
        leadBorder: "1px solid rgba(11,99,209,0.12)",
        leadShadow:
          "0 14px 30px rgba(11,99,209,0.06), inset 0 1px 0 rgba(255,255,255,0.84)",
        statusBg: "rgba(245,158,11,0.14)",
        statusText: "#8A651E",
        chipBg:
          "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(244,248,252,0.96) 100%)",
        chipBorder: "1px solid rgba(11,99,209,0.12)",
        chipSelectedBorder: "1px solid rgba(212,175,55,0.24)",
        itemBg:
          "linear-gradient(180deg, rgba(252,254,255,0.98) 0%, rgba(244,249,255,0.96) 100%)",
        itemBorder: "1px solid rgba(11,99,209,0.12)",
      };
    }

    return {
      shellBg:
        "radial-gradient(circle at top left, rgba(11,99,209,0.10) 0%, rgba(11,99,209,0.00) 28%), linear-gradient(180deg, #F8FBFF 0%, #EEF5FD 54%, #DCEBFA 100%)",
      shellBorder: "1px solid rgba(11,99,209,0.14)",
      accent: "linear-gradient(90deg, #1B4B78 0%, #2B6599 58%, #D4AF37 100%)",
      leadBg:
        "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(247,251,255,0.97) 52%, rgba(234,243,253,0.95) 100%)",
      leadBorder: "1px solid rgba(11,99,209,0.12)",
      leadShadow:
        "0 14px 30px rgba(11,99,209,0.06), inset 0 1px 0 rgba(255,255,255,0.84)",
      statusBg: "rgba(11,99,209,0.10)",
      statusText: "#123055",
      chipBg:
        "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(244,248,252,0.96) 100%)",
      chipBorder: "1px solid rgba(11,99,209,0.12)",
      chipSelectedBorder: "1px solid rgba(11,99,209,0.20)",
      itemBg:
        "linear-gradient(180deg, rgba(252,254,255,0.98) 0%, rgba(244,249,255,0.96) 100%)",
      itemBorder: "1px solid rgba(11,99,209,0.12)",
    };
  }, [dashboardNoticeSummary.counts.actNow]);

  useEffect(() => {
    if (!noticeSourceOpenKey) return;

    const currentStillExists = dashboardNoticePanels.some(
      (group) => group.key === noticeSourceOpenKey
    );

    if (!currentStillExists) {
      setNoticeSourceOpenKey("");
    }
  }, [dashboardNoticePanels, noticeSourceOpenKey]);

  const dashboardNoticeSourceTitles = useMemo(
    () => dashboardNoticeSourceGroups.map((group) => safeStr(group.title)).filter(Boolean),
    [dashboardNoticeSourceGroups]
  );

  const dashboardAttentionActionableRows = useMemo(
    () =>
      dashboardNoticeSummary.allRows.filter(
        (item) => item.attentionActionable
      ),
    [dashboardNoticeSummary.allRows]
  );
  const dashboardAttentionLeadItem =
    dashboardAttentionActionableRows[0] || null;
  const pendingJoinReviewActionCount = useMemo(
    () =>
      dashboardAttentionActionableRows.filter(
        (item) => safeStr(item.kind).toLowerCase() === "approval_request"
      ).length,
    [dashboardAttentionActionableRows]
  );

  const targetedDemandAttentionItem = useMemo(
    () =>
      dashboardAttentionActionableRows.find(
        (item) => safeStr(item.kind).toLowerCase() === "demand_tagged"
      ) || null,
    [dashboardAttentionActionableRows]
  );

  const targetedDemandRequest = useMemo(() => {
    if (!targetedDemandAttentionItem) return null;

    const directDemandId = dashboardDemandIdFromTarget(
      targetedDemandAttentionItem.ctaTo
    );
    if (directDemandId) {
      const directMatch = demandItems.find(
        (item) => positiveNumber(item.id) === directDemandId
      );
      if (directMatch) return directMatch;
    }

    const notificationText = [
      targetedDemandAttentionItem.title,
      targetedDemandAttentionItem.detail,
    ]
      .join(" ")
      .toLowerCase();

    return (
      demandItems.find((item) => {
        const title = safeStr(item.title).toLowerCase();
        return Boolean(title && notificationText.includes(title));
      }) || null
    );
  }, [demandItems, targetedDemandAttentionItem]);

  const targetedDemandAttentionTo = useMemo(() => {
    if (!targetedDemandAttentionItem) return "";
    const demandId = positiveNumber(targetedDemandRequest?.id);
    if (!demandId || dashboardDemandIdFromTarget(targetedDemandAttentionItem.ctaTo)) {
      return targetedDemandAttentionItem.ctaTo;
    }
    return appendDashboardQueryParam(
      targetedDemandAttentionItem.ctaTo,
      "demand_id",
      String(demandId)
    );
  }, [targetedDemandAttentionItem, targetedDemandRequest]);

  const urgentDemandItems = useMemo(
    () =>
      demandItems.filter(
        (item) => safeStr(item.urgency).toLowerCase() === "high"
      ),
    [demandItems]
  );
  const myOpenDemandItems = useMemo(
    () => demandItems.filter((item) => isDashboardDemandMine(item, me)),
    [demandItems, me]
  );
  const responderDemandItems = useMemo(
    () => demandItems.filter((item) => !isDashboardDemandMine(item, me)),
    [demandItems, me]
  );

  const currentDemandItem = demandItems[0] || null;

  const demandSummaryLine = useMemo(() => {
    if (demandItems.length === 0) {
      return "No demand is waiting right now.";
    }

    if (urgentDemandItems.length > 0) {
      return `You have ${demandItems.length} demand request${
        demandItems.length === 1 ? "" : "s"
      }. ${urgentDemandItems.length} need attention now.`;
    }

    if (myOpenDemandItems.length > 0 && responderDemandItems.length === 0) {
      return `Your ${myOpenDemandItems.length === 1 ? "demand is" : "demands are"} open in DemandBox.`;
    }

    if (myOpenDemandItems.length > 0 && responderDemandItems.length > 0) {
      return `You have ${myOpenDemandItems.length} open demand${
        myOpenDemandItems.length === 1 ? "" : "s"
      } and ${responderDemandItems.length} community request${
        responderDemandItems.length === 1 ? "" : "s"
      } waiting.`;
    }

    return `You have ${responderDemandItems.length} community demand request${
      responderDemandItems.length === 1 ? "" : "s"
    } waiting now.`;
  }, [demandItems.length, myOpenDemandItems.length, responderDemandItems.length, urgentDemandItems.length]);

  const demandSummarySubline = useMemo(() => {
    if (currentDemandItem) {
      const rowCommunityName = firstNonEmpty(
        currentDemandItem.marketplace_name,
        currentDemandItem.clan_name,
        currentCommunityName(currentClan, selectedClanId)
      );
      return `${rowCommunityName}${safeDateTime(currentDemandItem.created_at) ? `, ${safeDateTime(currentDemandItem.created_at)}` : ""}`;
    }

    return "Choose the community or marketplace this demand should come from before you create it.";
  }, [currentClan, currentDemandItem, selectedClanId]);

  const demandBoxQueueTo = appendDashboardQueryParam(
    routeTarget("demandBox", selectedClanId, "dashboard.demand.queue-target"),
    "queue",
    "open"
  );
  const demandPrimaryActionTo =
    demandItems.length === 0
      ? appendDashboardQueryParam(
          routeTarget("demandBox", selectedClanId, "dashboard.demand.create-target"),
          "mode",
          "create"
        )
      : demandBoxQueueTo;
  const demandPrimaryActionLabel =
    demandItems.length === 0
      ? "Create your demand"
      : urgentDemandItems.length > 0
      ? "Open urgent demand"
      : "Open your DemandBox";

  const demandGuideTitle = demandItems.length
    ? myOpenDemandItems.length > 0 && responderDemandItems.length === 0
      ? "Your demand is live in DemandBox."
      : "A demand request is live in your community."
    : "Create your demand when you need help.";
  const demandGuideBody =
    "State the need, community, payment terms, TrustSlip expectations, and GSN evidence signal before work starts.";

  const demandSurfaceChrome = useMemo(() => {
    if (urgentDemandItems.length > 0) {
      return {
        shellBg:
          "radial-gradient(circle at top left, rgba(245,158,11,0.14) 0%, rgba(245,158,11,0.00) 24%), linear-gradient(180deg, #F7FBFF 0%, #EEF5FF 52%, #E4EEF9 100%)",
        shellBorder: "1px solid rgba(11,99,209,0.12)",
        accent:
          "linear-gradient(90deg, #0B63D1 0%, #3B82F6 54%, #F59E0B 100%)",
        leadBg:
          "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(243,248,255,0.97) 52%, rgba(227,237,248,0.95) 100%)",
        leadBorder: "1px solid rgba(11,99,209,0.12)",
        leadShadow:
          "0 16px 34px rgba(11,99,209,0.08), inset 0 1px 0 rgba(255,255,255,0.82)",
        statusBg: "rgba(245,158,11,0.14)",
        statusText: "#9A4D04",
        chipBg:
          "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(245,249,255,0.96) 100%)",
        chipBorder: "1px solid rgba(15,59,116,0.10)",
        chipSelectedBg:
          "linear-gradient(180deg, rgba(230,239,252,1.00) 0%, rgba(210,225,244,0.98) 100%)",
        chipSelectedBorder: "1px solid rgba(11,99,209,0.22)",
        detailBg:
          "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(247,250,255,0.96) 100%)",
        detailBorder: "1px solid rgba(11,99,209,0.12)",
        itemBg:
          "linear-gradient(180deg, rgba(252,254,255,0.98) 0%, rgba(242,247,253,0.96) 100%)",
        itemBorder: "1px solid rgba(15,59,116,0.10)",
      };
    }

    if (demandItems.length > 0) {
      return {
        shellBg:
          "radial-gradient(circle at top left, rgba(59,130,246,0.12) 0%, rgba(59,130,246,0.00) 26%), linear-gradient(180deg, #F8FBFF 0%, #F1F7FF 52%, #E7F0FB 100%)",
        shellBorder: "1px solid rgba(11,99,209,0.12)",
        accent:
          "linear-gradient(90deg, #0B63D1 0%, #60A5FA 60%, #93C5FD 100%)",
        leadBg:
          "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(245,249,255,0.97) 52%, rgba(232,240,250,0.95) 100%)",
        leadBorder: "1px solid rgba(11,99,209,0.12)",
        leadShadow:
          "0 16px 34px rgba(11,99,209,0.07), inset 0 1px 0 rgba(255,255,255,0.84)",
        statusBg: "rgba(11,99,209,0.10)",
        statusText: "#0B63D1",
        chipBg:
          "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(246,250,255,0.96) 100%)",
        chipBorder: "1px solid rgba(15,59,116,0.10)",
        chipSelectedBg:
          "linear-gradient(180deg, rgba(226,238,255,0.98) 0%, rgba(212,226,246,0.96) 100%)",
        chipSelectedBorder: "1px solid rgba(11,99,209,0.22)",
        detailBg:
          "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(248,251,255,0.96) 100%)",
        detailBorder: "1px solid rgba(11,99,209,0.12)",
        itemBg:
          "linear-gradient(180deg, rgba(252,254,255,0.98) 0%, rgba(245,249,255,0.96) 100%)",
        itemBorder: "1px solid rgba(15,59,116,0.10)",
      };
    }

    return {
      shellBg:
        "radial-gradient(circle at top left, rgba(11,99,209,0.12) 0%, rgba(11,99,209,0.00) 28%), linear-gradient(180deg, #F8FBFF 0%, #EEF5FD 54%, #DCEBFA 100%)",
      shellBorder: "1px solid rgba(11,99,209,0.14)",
      accent:
        "linear-gradient(90deg, #1B4B78 0%, #2B6599 58%, #D4AF37 100%)",
      leadBg:
        "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(247,251,255,0.97) 52%, rgba(234,243,253,0.95) 100%)",
      leadBorder: "1px solid rgba(11,99,209,0.12)",
      leadShadow:
        "0 14px 30px rgba(11,99,209,0.06), inset 0 1px 0 rgba(255,255,255,0.84)",
      statusBg: "rgba(11,99,209,0.10)",
      statusText: "#123055",
      chipBg:
        "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(244,248,252,0.96) 100%)",
      chipBorder: "1px solid rgba(11,99,209,0.12)",
      chipSelectedBg:
        "linear-gradient(180deg, rgba(236,244,255,0.98) 0%, rgba(218,233,250,0.96) 100%)",
      chipSelectedBorder: "1px solid rgba(11,99,209,0.20)",
      detailBg:
        "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(248,251,255,0.96) 100%)",
      detailBorder: "1px solid rgba(11,99,209,0.12)",
      itemBg:
        "linear-gradient(180deg, rgba(252,254,255,0.98) 0%, rgba(244,249,255,0.96) 100%)",
      itemBorder: "1px solid rgba(11,99,209,0.12)",
    };
  }, [demandItems.length, urgentDemandItems.length]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!me) return;

    const unreadCount = notices.filter((n) => !n?.is_read).length;
    const signals = [
      unreadCount > 0 ? "unread-community-notices" : "",
      pendingRequests.length > 0 ? "pending-community-review" : "",
      !me?.gmfn_id ? "missing-gsn-id" : "",
      cci.tone === "yellow" || cci.tone === "red" ? `trust-${cci.tone}` : "",
      demandItems.length > 0 ? "open-demand" : "",
      urgentDemandItems.length > 0 ? "urgent-demand" : "",
    ].filter(Boolean);
    const context = [
      "dashboard",
      selectedClanId ? `community-${selectedClanId}` : "no-community",
      signals.join(",") || "general",
    ].join("|");
    const key = [
      context,
      unreadCount,
      pendingRequests.length,
      false,
      safeStr(cci.tone),
      demandItems.length,
      urgentDemandItems.length,
      "feedback-" + marketWisdomFeedbackRefresh,
    ].join("|");

    if (marketWisdomRecommendationKeyRef.current === key) return;
    marketWisdomRecommendationKeyRef.current = key;
    setMarketWisdomCommerceSignal(null);
    setMarketWisdomMentorshipContext(null);

    const timer = window.setTimeout(() => {
      getMarketWisdomRecommendation({
        context,
        clan_id: selectedClanId || undefined,
        signals,
      })
        .then((res) => {
          if (marketWisdomRecommendationKeyRef.current !== key) return;
          setMarketWisdomCommerceSignal(
            (res as any)?.commerce_signal || null
          );
          const recommendation = (res as any)?.recommendation || res;
          const mentorshipContext = (res as any)?.mentorship_context || null;
          setMarketWisdomMentorshipContext(
            safeStr(mentorshipContext?.public_id) ===
              safeStr(recommendation?.public_id)
              ? mentorshipContext
              : null
          );
          if (marketWisdomPairFromDailyInsight(recommendation)) {
            setInsight(recommendation);
          }
        })
        .catch(() => {
          if (marketWisdomRecommendationKeyRef.current === key) {
            setMarketWisdomCommerceSignal(null);
            setMarketWisdomMentorshipContext(null);
          }
        });
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [
    cci.tone,
    demandItems.length,
    marketWisdomFeedbackRefresh,
    me,
    notices,
    pendingRequests.length,
    selectedClanId,
    urgentDemandItems.length,
  ]);

  const activeWisdomCapability = safeStr((activeWisdom as any)?.capability || "");
  const activeWisdomTitle = safeStr((activeWisdom as any)?.title || "");
  const marketWisdomCaseStatus = safeStr((activeWisdom as any)?.caseStatus || "");
  const marketWisdomDecisionPrompt = safeStr(
    (activeWisdom as any)?.decisionPrompt || ""
  );
  const marketWisdomDecisionChoices = Array.isArray(
    (activeWisdom as any)?.decisionChoices
  )
    ? (activeWisdom as any).decisionChoices
    : [];
  const isDecisionCase = Boolean(
    marketWisdomCaseStatus &&
      marketWisdomDecisionPrompt &&
      marketWisdomDecisionChoices.length > 0
  );
  const legacyCaseTitle = isDecisionCase
    ? "Read the story and make the decision"
    : "Open today's Legacy lesson";
  const legacyToolsTitle = isDecisionCase
    ? "More explanation and tools"
    : "Open explanation and tools";
  const legacyToolsSubtitle = isDecisionCase
    ? "Extra context, sharing and practice"
    : "Why it helps, examples and practice";
  const activeWisdomPublicId = safeStr((activeWisdom as any)?.publicId || "");
  const activeMentorshipContext =
    activeWisdomPublicId &&
    activeWisdomPublicId === safeStr(marketWisdomMentorshipContext?.public_id)
      ? marketWisdomMentorshipContext
      : null;
  const marketWisdomMentorshipObservation = safeStr(
    activeMentorshipContext?.observation
  );
  const marketWisdomMentorshipLesson = safeStr(activeMentorshipContext?.lesson);
  const marketWisdomMentorshipQuestion = safeStr(
    activeMentorshipContext?.reflection_question
  );
  const marketWisdomMentorshipAction = safeStr(
    activeMentorshipContext?.action?.text
  );
  const marketWisdomMentorshipActionReason = safeStr(
    activeMentorshipContext?.action?.reason
  );
  const legacyThinkApplyChallenge = activeMentorshipContext?.think_apply || {
    label: "Try the lesson",
    title: "A real-life example",
    scenario_label: "Here is the situation",
    scenario:
      "Someone must make a decision today, but one important fact is missing.",
    mentor_explanation:
      "A good first step is to name the missing fact, explain it honestly, and let the other person decide without pressure.",
    question:
      "What fact would you check first, what would you do next, and why would that help?",
    evaluation_dimensions: [
      "Name the problem",
      "Use today's lesson",
      "Choose one first step",
      "Explain why it helps",
    ],
    evaluation_available: false,
    evaluation_boundary:
      "Your answer stays on this screen. GSN does not send, save, or grade it. You can copy or share it only when you choose to.",
  };
  const marketWisdomGoalChoiceSupported =
    Boolean(activeMentorshipContext?.goal_choice?.supported) &&
    safeStr(activeMentorshipContext?.goal_choice?.route) ===
      "/app/dashboard#focus-commitments";
  const marketWisdomFeedbackOptions = Array.isArray(
    activeMentorshipContext?.feedback?.options
  )
    ? (activeMentorshipContext.feedback.options as MarketWisdomFeedbackOption[])
    : [];
  const marketWisdomFeedbackBoundary = safeStr(
    activeMentorshipContext?.feedback?.boundary
  );
  const marketWisdomFeedbackContextKey = safeStr(
    activeMentorshipContext?.feedback?.context_key
  );
  const marketWisdomExposureKey =
    activeWisdomPublicId + "|" + String(selectedClanId || "general");
  const marketWisdomFeedbackReady =
    Boolean(marketWisdomExposure?.id) &&
    marketWisdomExposure?.key === marketWisdomExposureKey &&
    marketWisdomFeedbackOptions.length > 0 &&
    Boolean(marketWisdomFeedbackContextKey);

  async function submitMarketWisdomFeedback(
    feedback: MarketWisdomFeedbackValue
  ) {
    if (!marketWisdomFeedbackReady || !marketWisdomExposure) {
      throw new Error("Market Wisdom exposure is not ready.");
    }
    const response = await sendMarketWisdomFeedback({
      exposure_id: marketWisdomExposure.id,
      public_id: activeWisdomPublicId,
      clan_id: selectedClanId || undefined,
      feedback,
      outcome_signal: marketWisdomFeedbackContextKey,
    });
    if (feedback !== "helpful") {
      legacyLessonLockRef.current = null;
      setMarketWisdomFeedbackRefresh((current) => current + 1);
    }
    return response;
  }

  const signalText = safeStr(
    (activeWisdom as any)?.proverb ||
      (guidance as any)?.marketWisdomCard?.text ||
      (insight as any)?.text ||
      "Stay visible, stay trustworthy, and move one clear step at a time."
  );

  const signalSupport = safeStr(
    (activeWisdom as any)?.gmfn ||
      (!activeWisdom && (guidance as any)?.marketWisdomCard?.title
        ? (guidance as any).marketWisdomCard.title
        : "")
  );
  const activeWisdomActionPrompt = safeStr(
    (activeWisdom as any)?.actionPrompt
  );
  const activeWisdomActionReason = safeStr(
    (activeWisdom as any)?.actionReason
  );

  const activeWisdomCategory = safeStr((activeWisdom as any)?.category || "");
  const activeLegacyStructure = useMemo(
    () => legacyStructureForWisdom(activeWisdom || { category: activeWisdomCategory }),
    [activeWisdom, activeWisdomCategory]
  );
  const marketWisdomCommerceAvailable = Boolean(
    marketWisdomCommerceSignal?.available
  );
  const marketWisdomCommerceState = safeStr(
    marketWisdomCommerceSignal?.state
  );
  const marketWisdomCommerceMentorshipAvailable =
    marketWisdomCommerceAvailable && marketWisdomCommerceState !== "shop_paused";
  const marketWisdomCommerceHeadline = marketWisdomCommerceMentorshipAvailable
    ? safeStr(marketWisdomCommerceSignal?.headline)
    : "";
  const marketWisdomCommerceWhy = marketWisdomCommerceMentorshipAvailable
    ? safeStr(marketWisdomCommerceSignal?.why_it_matters)
    : "";
  const marketWisdomCommerceActionLabel = marketWisdomCommerceAvailable
    ? safeStr(marketWisdomCommerceSignal?.first_action_label)
    : "";
  const marketWisdomCommerceActionRouteCandidate =
    marketWisdomCommerceAvailable
      ? safeStr(marketWisdomCommerceSignal?.first_action_route)
      : "";
  const marketWisdomCommerceActionRoute =
    marketWisdomCommerceActionRouteCandidate.startsWith("/app/")
      ? marketWisdomCommerceActionRouteCandidate
      : "";
  const activeWisdomGuideCapability = useMemo(() => {
    const seed = [activeWisdomTitle, activeWisdomCategory].join("|");

    return (
      getGmfnCapability(activeWisdomCapability) ||
      getFeaturedGmfnCapability(seed)
    );
  }, [
    activeWisdomCapability,
    activeWisdomCategory,
    activeWisdomTitle,
  ]);

  const marketWisdomExplainedCapability = activeWisdomGuideCapability;

  const marketWisdomCapabilityLine = useMemo(() => {
    switch (activeWisdomCategory) {
      case "trade":
        return "GSN keeps the shop, item, seller, and contact details together so you can check them before you act.";
      case "visibility":
        return "GSN shows where people looked or asked for help. It does not pretend that attention is a sale.";
      case "finance":
        return "GSN helps you keep the amount, purpose, promise, and payment record together.";
      case "support":
        return "GSN gives you one place to see who needs help, what they need, and what should happen next.";
      case "community":
        return "GSN keeps important community messages, decisions, and next jobs in one place.";
      case "identity":
        return "GSN helps you check who a person is and what can safely be shared before you decide.";
      case "work":
        return "GSN helps you write down the job, the person doing it, and when it should be finished.";
      default:
        return "GSN keeps the useful facts together so you can check them before you take the next step.";
    }
  }, [activeWisdomCategory]);

  const marketWisdomCapabilityNextStep = safeStr(
    marketWisdomExplainedCapability?.decisionGuideLine
  );
  const marketWisdomCapabilityNextStepReason = safeStr(
    marketWisdomExplainedCapability?.whyItMatters
  );
  const marketWisdomGuideNextStep = safeStr(
    activeWisdomGuideCapability?.decisionGuideLine
  );
  const marketWisdomGuideNextStepReason = safeStr(
    activeWisdomGuideCapability?.whyItMatters
  );

  const activeWisdomCategoryLabel = useMemo(() => {
    switch (activeWisdomCategory) {
      case "trade":
        return "Trade";
      case "visibility":
        return "Visibility";
      case "finance":
        return "Finance";
      case "support":
        return "Support";
      case "community":
        return "Community";
      case "identity":
        return "Identity";
      case "work":
        return "Work";
      case "operating":
        return "Operating";
      default:
        return "Market";
    }
  }, [activeWisdomCategory]);

  const marketWisdomNowLine = useMemo(() => {
    if (urgentDemandItems.length > 0) {
      return "Urgent demand is live. Check timing and response now.";
    }

    if (demandItems.length > 0) {
      return "Your DemandBox is active. Read the current need before you act.";
    }

    if (marketWisdomCommerceHeadline) {
      return marketWisdomCommerceHeadline;
    }

    if (pendingRequests.length > 0) {
      return "Support requests are waiting. Review and respond when ready.";
    }

    if (focusSummary.behindCount > 0) {
      return "A focus commitment has slipped. Replan or complete it before the next move.";
    }

    if (focusSummary.watchCount > 0) {
      return "A focus commitment is close. Check the promise before it becomes pressure.";
    }

    if (dashboardNoticeSummary.counts.unread > 0) {
      return "New signals are waiting. Open the screen that needs you next.";
    }

    if (openTrust.tone === "red" || cci.tone === "red") {
      return "Trust is under pressure. Read risk before the next move.";
    }

    if (openTrust.tone === "yellow" || cci.tone === "yellow") {
      return "Trust needs steadier handling today. Move with care.";
    }

    switch (activeWisdomCategory) {
      case "trade":
        return "Use this before trade, pricing, or the next seller decision.";
      case "visibility":
        return "Use this before display, promotion, or seller-reach decisions.";
      case "finance":
        return "Use this before contribution, borrowing, or repayment decisions.";
      case "support":
        return "Use this before helping, approving, or reviewing another member.";
      case "community":
        return "Use this before a wider group decision or a shared next step.";
      case "identity":
        return "Use this before trust, access, or verification decisions.";
      case "work":
        return "Use this before offering service, hiring, or taking on the next task.";
      default:
        return "Use this to steady the next move before you act.";
    }
  }, [
    activeWisdomCategory,
    cci.tone,
    dashboardNoticeSummary.counts.unread,
    demandItems.length,
    focusSummary.behindCount,
    focusSummary.watchCount,
    openTrust.tone,
    pendingRequests.length,
    urgentDemandItems.length,
    marketWisdomCommerceHeadline,
  ]);

  const marketWisdomGuideLine = useMemo(() => {
    const seed = [activeWisdomTitle, activeWisdomCategory].join("|");
    const guideLine = getGmfnCapabilityGuideLine(
      activeWisdomGuideCapability?.id,
      seed
    );

    if (activeWisdomGuideCapability) {
      return guideLine;
    }

    return "Use this guide to steady the next decision before you act.";
  }, [
    activeWisdomCategory,
    activeWisdomGuideCapability,
    activeWisdomTitle,
  ]);

  const marketWisdomAttentionState = useMemo(() => {

    if (urgentDemandItems.length > 0) {
      return {
        label: "Urgent demand",
        detail: "An urgent request needs a timely response.",
        accent: "#B91C1C",
        border: "rgba(220,38,38,0.18)",
        background:
          "linear-gradient(180deg, rgba(254,226,226,0.88) 0%, rgba(255,255,255,0.96) 100%)",
      };
    }

    if (marketWisdomCommerceHeadline) {
      return {
        label: "Shop activity",
        detail:
          marketWisdomCommerceWhy ||
          "Your recent Shop activity gives this lesson practical context.",
        accent: "#0F766E",
        border: "rgba(15,118,110,0.16)",
        background:
          "linear-gradient(180deg, rgba(220,252,231,0.88) 0%, rgba(255,255,255,0.96) 100%)",
      };
    }

    if (pendingRequests.length > 0) {
      return {
        label: "Support waiting",
        detail: "A community support request is waiting for review.",
        accent: "#B45309",
        border: "rgba(217,119,6,0.18)",
        background:
          "linear-gradient(180deg, rgba(254,243,199,0.90) 0%, rgba(255,255,255,0.96) 100%)",
      };
    }

    if (focusSummary.behindCount > 0) {
      return {
        label: "Commitment pressure",
        detail: "A promise has slipped and needs a smaller recovery step.",
        accent: "#B91C1C",
        border: "rgba(220,38,38,0.18)",
        background:
          "linear-gradient(180deg, rgba(254,226,226,0.88) 0%, rgba(255,255,255,0.96) 100%)",
      };
    }

    if (focusSummary.watchCount > 0) {
      return {
        label: "Commitment watch",
        detail: "A promise is due soon and needs a quick check.",
        accent: "#B45309",
        border: "rgba(217,119,6,0.18)",
        background:
          "linear-gradient(180deg, rgba(254,243,199,0.90) 0%, rgba(255,255,255,0.96) 100%)",
      };
    }

    if (dashboardNoticeSummary.counts.unread > 0) {
      return {
        label: "New signal",
        detail: "New activity is waiting for your attention.",
        accent: "#1D4ED8",
        border: "rgba(29,78,216,0.16)",
        background:
          "linear-gradient(180deg, rgba(219,234,254,0.90) 0%, rgba(255,255,255,0.96) 100%)",
      };
    }

    if (openTrust.tone === "red" || cci.tone === "red") {
      return {
        label: "Evidence warning",
        detail: "Your current evidence needs careful review before the next decision.",
        accent: "#B91C1C",
        border: "rgba(220,38,38,0.18)",
        background:
          "linear-gradient(180deg, rgba(254,226,226,0.88) 0%, rgba(255,255,255,0.96) 100%)",
      };
    }

    if (openTrust.tone === "yellow" || cci.tone === "yellow") {
      return {
        label: "Trust watch",
        detail: "Move carefully until the trust concern is clearer.",
        accent: "#B45309",
        border: "rgba(217,119,6,0.18)",
        background:
          "linear-gradient(180deg, rgba(254,243,199,0.90) 0%, rgba(255,255,255,0.96) 100%)",
      };
    }

    return {
      label: `${activeWisdomCategoryLabel} focus`,
      detail: "Use this lesson to make the next decision simpler.",
      accent: "#1D4ED8",
      border: "rgba(29,78,216,0.16)",
      background:
        "linear-gradient(180deg, rgba(219,234,254,0.90) 0%, rgba(255,255,255,0.96) 100%)",
    };
  }, [
    activeWisdomCategoryLabel,
    cci.tone,
    dashboardNoticeSummary.counts.unread,
    focusSummary.behindCount,
    focusSummary.watchCount,
    marketWisdomCommerceHeadline,
    marketWisdomCommerceWhy,
    openTrust.tone,
    pendingRequests.length,
    urgentDemandItems.length,
  ]);

  const marketWisdomSignals = useMemo(
    () => {
      const selectedLessonStep =
        marketWisdomMentorshipAction ||
        activeWisdomActionPrompt ||
        marketWisdomGuideNextStep ||
        "Choose one useful step you can finish today.";
      const selectedLessonReason =
        marketWisdomMentorshipActionReason ||
        activeWisdomActionReason ||
        "This helps you turn the lesson into one clear action you can check.";
      const guideStep = marketWisdomGuideNextStep || selectedLessonStep;
      const guideReason =
        marketWisdomGuideNextStepReason || selectedLessonReason;
      const nowStep = selectedLessonStep;
      const nowReason = selectedLessonReason;
      const capabilityStep =
        marketWisdomCapabilityNextStep ||
        "Open the relevant GSN feature and check the first required fact.";
      const capabilityReason =
        marketWisdomCapabilityNextStepReason ||
        "This helps you use the feature for the purpose it was designed to serve.";

      return [
      {
        key: "market",
        label: "Lesson",
        title: activeWisdomTitle || "Today's lesson",
        detail: `${activeLegacyStructure.department.name} - ${activeLegacyStructure.sourceStream.name}`,
        text: marketWisdomMentorshipObservation || signalText,
        nextStep: selectedLessonStep,
        nextStepReason: selectedLessonReason,
        accent: "#1D4ED8",
        border: "rgba(29,78,216,0.16)",
        background:
          "linear-gradient(180deg, rgba(219,234,254,0.88) 0%, rgba(255,255,255,0.96) 100%)",
      },
      {
        key: "gsn",
        label: "GSN connection",
        title: "How this connects to GSN",
        detail: "GSN connects the lesson to a practical decision.",
        text:
          signalSupport ||
          "GSN keeps identity, trust, and community readable before movement.",
        nextStep: guideStep,
        nextStepReason: guideReason,
        accent: "#0F766E",
        border: "rgba(15,118,110,0.16)",
        background:
          "linear-gradient(180deg, rgba(220,252,231,0.88) 0%, rgba(255,255,255,0.96) 100%)",
      },
      {
        key: "guide",
        label: "Mentor's guide",
        title: "What your mentor recommends",
        detail:
          marketWisdomMentorshipQuestion ||
          "The guide turns this reading into one careful decision rule.",
        text: marketWisdomMentorshipLesson || marketWisdomGuideLine,
        nextStep: guideStep,
        nextStepReason: guideReason,
        accent: DASHBOARD_BRAND.goldText,
        border: "rgba(184,137,45,0.18)",
        background:
          "linear-gradient(180deg, rgba(254,243,199,0.90) 0%, rgba(255,255,255,0.96) 100%)",
      },
      {
        key: "now",
        label: "Try this now",
        title: marketWisdomAttentionState.label,
        detail: marketWisdomAttentionState.detail,
        text: marketWisdomMentorshipAction || marketWisdomNowLine,
        nextStep: nowStep,
        nextStepReason: nowReason,
        accent: marketWisdomAttentionState.accent,
        border: marketWisdomAttentionState.border,
        background: marketWisdomAttentionState.background,
      },
      {
        key: "capability",
        label: "GSN in practice",
        title:
          marketWisdomExplainedCapability?.title ||
          "What GSN can help you do",
        detail: "One useful GSN capability, explained in everyday language.",
        text: marketWisdomCapabilityLine,
        nextStep: capabilityStep,
        nextStepReason: capabilityReason,
        accent: "#6D28D9",
        border: "rgba(109,40,217,0.18)",
        background:
          "linear-gradient(180deg, rgba(237,233,254,0.90) 0%, rgba(255,255,255,0.96) 100%)",
      },
      ];
    },
    [
      activeWisdomActionPrompt,
      activeWisdomActionReason,
      activeWisdomGuideCapability?.title,
      activeWisdomCategoryLabel,
      activeLegacyStructure.department.name,
      activeLegacyStructure.sourceStream.name,
      activeWisdomTitle,
      marketWisdomAttentionState,
      marketWisdomCapabilityLine,
      marketWisdomMentorshipAction,
      marketWisdomMentorshipActionReason,
      marketWisdomMentorshipLesson,
      marketWisdomMentorshipObservation,
      marketWisdomMentorshipQuestion,
      marketWisdomExplainedCapability?.id,
      marketWisdomExplainedCapability?.title,
      marketWisdomGuideLine,
      marketWisdomGuideNextStep,
      marketWisdomGuideNextStepReason,
      marketWisdomNowLine,
      marketWisdomCapabilityNextStep,
      marketWisdomCapabilityNextStepReason,
      signalSupport,
      signalText,
    ]
  );

  const legacyLesson = useMemo(() => {
    const title = activeWisdomTitle || "One clear lesson for today";
    const mainIdea =
      marketWisdomMentorshipLesson ||
      signalText ||
      "Take one useful step, then check what happened.";
    const explanation =
      safeStr((activeWisdom as any)?.explanation) ||
      "This lesson explains one everyday idea in simple words.";
    const story = safeStr((activeWisdom as any)?.story);
    const businessApplication =
      safeStr((activeWisdom as any)?.businessApplication) || explanation;
    const warning = safeStr((activeWisdom as any)?.warning);
    const whenToApply = safeStr((activeWisdom as any)?.whenToApply);
    const action =
      marketWisdomMentorshipAction ||
      activeWisdomActionPrompt ||
      "Choose one small step you can finish today.";
    const reason =
      marketWisdomMentorshipActionReason ||
      activeWisdomActionReason ||
      "This turns the lesson into one small action you can see and check.";
    const source = safeStr((activeWisdom as any)?.sourceAttribution)
      .replace(/^source context:\s*/i, "")
      .replace(/^inspired by\s*/i, "");
    const capability = marketWisdomCapabilityLine;
    const challengeScenario = safeStr(legacyThinkApplyChallenge?.scenario);
    const mentorExplanation = safeStr(
      legacyThinkApplyChallenge?.mentor_explanation
    );
    const challengeQuestion = safeStr(legacyThinkApplyChallenge?.question);
    const decisionChoicesText = marketWisdomDecisionChoices
      .map((choice: any) => safeStr(choice?.label))
      .filter(Boolean)
      .join(" Or ");
    const audioSections = [
      `Today's Legacy lesson is ${title}.`,
      story ? `Here is the story behind today's lesson. ${story}` : "",
      story ? "Now let us slow down and decide what should happen next." : "",
      `The takeaway is: ${mainIdea}`,
      challengeScenario ? `Let us use a real situation. ${challengeScenario}` : "",
      mentorExplanation
        ? `What an experienced mentor would point out is this. ${mentorExplanation}`
        : `In simple words: ${explanation}`,
      `In your business: ${businessApplication}`,
      whenToApply ? `Use this lesson when: ${whenToApply}` : "",
      `Try this today: ${action}`,
      `Why this helps: ${reason}`,
      warning ? `One caution: ${warning}` : "",
      capability ? `How GSN can help: ${capability}` : "",
      marketWisdomDecisionPrompt ? `Here is the decision. ${marketWisdomDecisionPrompt}` : "",
      decisionChoicesText ? `The choices are: ${decisionChoicesText}` : "",
      challengeQuestion ? `Here is the question. ${challengeQuestion}` : "",
    ].filter(Boolean);
    const transcript = audioSections.join(" ");

    return {
      title,
      mainIdea,
      explanation,
      story,
      businessApplication,
      warning,
      whenToApply,
      mentorExplanation,
      action,
      reason,
      source,
      capability,
      audioSections,
      transcript,
    };
  }, [
    activeWisdom,
    activeWisdomActionPrompt,
    activeWisdomActionReason,
    activeWisdomTitle,
    marketWisdomCapabilityLine,
    marketWisdomMentorshipAction,
    marketWisdomMentorshipActionReason,
    marketWisdomMentorshipLesson,
    marketWisdomDecisionChoices,
    marketWisdomDecisionPrompt,
    legacyThinkApplyChallenge?.question,
    legacyThinkApplyChallenge?.mentor_explanation,
    legacyThinkApplyChallenge?.scenario,
    signalText,
  ]);

  const legacyPractice = useMemo(() => {
    switch (activeWisdomCategory) {
      case "trade":
        return { label: "Use this in Marketplace", to: DASHBOARD_TARGETS.MARKETPLACE };
      case "visibility":
        return { label: "Use this in my Shop", to: DASHBOARD_TARGETS.SHOP_ME };
      case "finance":
        return { label: "Use this in Finance", to: DASHBOARD_TARGETS.FINANCE };
      case "community":
      case "support":
        return { label: "Use this in Community", to: DASHBOARD_TARGETS.COMMUNITY };
      case "identity":
        return { label: "Use this with Trust", to: DASHBOARD_TARGETS.TRUST };
      default:
        return { label: "Use this in a Commitment", to: DASHBOARD_TARGETS.COMMITMENTS };
    }
  }, [activeWisdomCategory]);

  const legacyAudioSupported =
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof SpeechSynthesisUtterance !== "undefined";

  useEffect(() => {
    if (!legacyAudioSupported) {
      setLegacyVoices([]);
      setLegacyVoiceName("");
      return;
    }

    function voicePriority(voice: SpeechSynthesisVoice) {
      const isNigerianEnglish = isLegacyNigerianEnglishVoice(voice);
      const isMentorStyle = isLegacyMentorStyleVoice(voice);
      const isEnglish = /^en(?:-|_)/i.test(voice.lang);

      if (LEGACY_AVOIDED_VOICE_NAME.test(voice.name)) return 8;

      if (isNigerianEnglish && isMentorStyle) return 0;
      if (isNigerianEnglish) return 1;
      if (isEnglish && isMentorStyle) return 2;
      if (isEnglish) return 3;
      return 4;
    }

    function loadVoices() {
      const voices = [...window.speechSynthesis.getVoices()].sort(
        (left, right) => voicePriority(left) - voicePriority(right)
      );
      const preferredVoice =
        voices.find(
          (voice) =>
            isLegacyNigerianEnglishVoice(voice) && isLegacyMentorStyleVoice(voice)
        ) ||
        voices.find(isLegacyNigerianEnglishVoice) ||
        voices.find(
          (voice) =>
            /^en(?:-|_)/i.test(voice.lang) && isLegacyMentorStyleVoice(voice)
        ) ||
        voices.find((voice) => /^en(?:-|_)/i.test(voice.lang)) ||
        voices[0];

      setLegacyVoices(voices);
      setLegacyVoiceName((current) =>
        legacyVoiceUserSelectedRef.current &&
        current &&
        voices.some((voice) => voice.name === current)
          ? current
          : preferredVoice?.name || ""
      );
    }

    loadVoices();
    window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
    return () =>
      window.speechSynthesis.removeEventListener("voiceschanged", loadVoices);
  }, [legacyAudioSupported]);

  const legacyHasNigerianEnglishVoice = legacyVoices.some(
    isLegacyNigerianEnglishVoice
  );
  const legacyHasMentorStyleVoice = legacyVoices.some(isLegacyMentorStyleVoice);

  function toggleLegacyAudio() {
    if (!legacyAudioSupported) return;

    if (legacyAudioState === "playing") {
      window.speechSynthesis.pause();
      setLegacyAudioState("paused");
      return;
    }

    if (legacyAudioState === "paused") {
      window.speechSynthesis.resume();
      setLegacyAudioState("playing");
      return;
    }

    const sections = legacyLesson.audioSections.flatMap(splitLegacySpeechSection);
    if (sections.length === 0) return;

    legacySpeechRunRef.current += 1;
    const speechRun = legacySpeechRunRef.current;
    window.speechSynthesis.cancel();
    const selectedVoice = legacyVoices.find(
      (voice) => voice.name === legacyVoiceName
    );
    let playbackFailed = false;

    const speakSection = (index: number): void => {
      if (speechRun !== legacySpeechRunRef.current || playbackFailed) return;

      const section = sections[index];
      if (!section) return;

      const utterance = new SpeechSynthesisUtterance(section);
      if (selectedVoice) {
        utterance.voice = selectedVoice;
        utterance.lang = selectedVoice.lang;
      }
      utterance.rate = 0.92;
      utterance.volume = 1;
      utterance.pitch =
        selectedVoice && isLegacyMentorStyleVoice(selectedVoice) ? 0.94 : 0.98;
      utterance.onstart = () => {
        if (speechRun !== legacySpeechRunRef.current) return;
        legacySpeechRef.current = utterance;
      };
      utterance.onend = () => {
        if (speechRun !== legacySpeechRunRef.current || playbackFailed) return;

        if (index === sections.length - 1) {
          legacySpeechRef.current = null;
          setLegacyAudioState("idle");
          return;
        }

        speakSection(index + 1);
      };
      utterance.onerror = () => {
        if (speechRun !== legacySpeechRunRef.current || playbackFailed) return;
        playbackFailed = true;
        legacySpeechRunRef.current += 1;
        window.speechSynthesis.cancel();
        legacySpeechRef.current = null;
        setLegacyAudioState("idle");
      };
      window.speechSynthesis.speak(utterance);
    };

    setLegacyAudioState("playing");
    speakSection(0);
  }

  async function shareLegacyLesson() {
    const shopProductsLink = gmfnId
      ? publicShopSocialPreviewUrl({ gmfnId })
      : "";
    const shareText = [
      shopProductsLink
        ? "Click the shop card to open Products & Services."
        : "",
      `GSN Legacy: ${legacyLesson.title}`,
      `Today's message: ${legacyLesson.mainIdea}`,
      `Try this today: ${legacyLesson.action}`,
      "Shared from GSN Legacy - Bridging the Gap.",
    ]
      .filter(Boolean)
      .join("\n\n");
    const fallbackShareText = [
      shopProductsLink ? "Click here to open Products & Services:" : "",
      shopProductsLink,
      shareText,
    ]
      .filter(Boolean)
      .join("\n\n");

    setLegacyShareStatus("");
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({
          title: shopProductsLink
            ? `GSN Shop and Legacy: ${legacyLesson.title}`
            : legacyLesson.title,
          text: shareText,
          ...(shopProductsLink ? { url: shopProductsLink } : {}),
        });
        setLegacyShareStatus(
          shopProductsLink
            ? "Your GSN Shop link and today's Legacy message were shared."
            : "Today's Legacy message was shared. Your Shop link was not added because your GSN ID is not ready."
        );
        return;
      }
      const copyText = fallbackShareText;
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(copyText);
        setLegacyShareStatus(
          shopProductsLink
            ? "Your GSN Shop link and today's Legacy message were copied. You can paste them into WhatsApp or another app."
            : "Today's Legacy message was copied. Your Shop link was not added because your GSN ID is not ready."
        );
        return;
      }
      window.open(
        `https://wa.me/?text=${encodeURIComponent(copyText)}`,
        "_blank",
        "noopener,noreferrer"
      );
      setLegacyShareStatus("WhatsApp opened with the lesson ready to share.");
    } catch (error) {
      if ((error as Error)?.name !== "AbortError") {
        setLegacyShareStatus("The lesson was not shared. Please try again.");
      }
    }
  }

  useEffect(() => {
    legacySpeechRunRef.current += 1;
    setLegacyAudioState("idle");
    setLegacyShareStatus("");
    return () => {
      legacySpeechRunRef.current += 1;
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      legacySpeechRef.current = null;
    };
  }, [legacyLesson.transcript]);

  const activeFocusCount = useMemo(
    () =>
      focusCommitments.filter((item) => !item.archived && !item.completedAt)
        .length,
    [focusCommitments]
  );
  const activeRoscaObligationCount = roscaFocusSummary.active.length;
  const combinedFocusOnTrackCount =
    focusSummary.onTrackCount + roscaFocusSummary.onTrackCount;
  const combinedFocusWatchCount =
    focusSummary.watchCount + roscaFocusSummary.watchCount;
  const combinedFocusBehindCount =
    focusSummary.behindCount + roscaFocusSummary.behindCount;

  const dashboardPulseSummary = useMemo(() => {
    const signals: AttentionSpineSignal[] = [...serverAttentionSignals];
    const hasServerActionInboxAction = serverAttentionSignals.some(
      (signal) =>
        signal.source === "action_inbox" && signal.kind === "action"
    );

    if (
      !hasServerActionInboxAction &&
      dashboardNoticeSummary.counts.actionable > 0
    ) {
      signals.push({
        id: "action-inbox:act-now",
        source: "action_inbox",
        scope: "personal",
        kind: "action",
        urgency: "red",
        summary: "Action waiting",
        detail: "Action Inbox has items that need a clear response.",
        actionLabel: "Open Action Inbox",
        actionTo: DASHBOARD_TARGETS.WHAT_MATTERS_NOW,
        groupLabel: "action waiting",
        weight: dashboardNoticeSummary.counts.actionable,
        sortBoost: 16,
      });
    }

    if (!hasServerActionInboxAction && dashboardNoticeSummary.counts.dueSoon > 0) {
      signals.push({
        id: "action-inbox:due-soon",
        source: "action_inbox",
        scope: "personal",
        kind: "condition",
        urgency: "yellow",
        summary: "Due-soon alert",
        detail: "Action Inbox has items due soon.",
        actionLabel: "Open Action Inbox",
        actionTo: DASHBOARD_TARGETS.WHAT_MATTERS_NOW,
        groupLabel: "due-soon alert",
        weight: dashboardNoticeSummary.counts.dueSoon,
        sortBoost: 10,
      });
    }

    if (!hasServerActionInboxAction && dashboardNoticeSummary.counts.unread > 0) {
      signals.push({
        id: "action-inbox:unread",
        source: "action_inbox",
        scope: "personal",
        kind: "condition",
        urgency: dashboardNoticeSummary.counts.actionable > 0 ? "red" : "yellow",
        summary: "Unread alert",
        detail: "New alerts are waiting in Action Inbox.",
        actionLabel: "Open Action Inbox",
        actionTo: DASHBOARD_TARGETS.WHAT_MATTERS_NOW,
        groupLabel: "unread alert",
        weight: dashboardNoticeSummary.counts.unread,
        countInPulse: dashboardNoticeSummary.counts.actionable === 0,
        sortBoost: 6,
      });
    }

    if (combinedFocusBehindCount > 0) {
      signals.push({
        id: "commitment:behind",
        source: "commitment",
        scope: "personal",
        kind: "action",
        urgency: "red",
        summary: "Commitment pressure",
        detail: "A promise or ROSCA-linked responsibility has slipped.",
        actionLabel: "Open commitments",
        actionTo: `${DASHBOARD_TARGETS.DASHBOARD}#focus-commitments`,
        groupLabel: "commitment behind",
        weight: combinedFocusBehindCount,
        sortBoost: 14,
      });
    } else if (combinedFocusWatchCount > 0) {
      signals.push({
        id: "commitment:watch",
        source: "commitment",
        scope: "personal",
        kind: "action",
        urgency: "yellow",
        summary: "Commitment watch",
        detail: focusSummary.nextReviewLabel || "A promise needs review before it becomes pressure.",
        actionLabel: "Review commitments",
        actionTo: `${DASHBOARD_TARGETS.DASHBOARD}#focus-commitments`,
        groupLabel: "commitment due soon",
        weight: combinedFocusWatchCount,
        sortBoost: 12,
      });
    }

    if (activeWisdom) {
      signals.push({
        id: `market-wisdom:${activeWisdom.id}`,
        source: "market_wisdom",
        scope: "personal",
        kind: "opportunity",
        urgency: dashboardNoticeSummary.counts.actNow > 0 || combinedFocusBehindCount > 0 ? "yellow" : "green",
        summary: "Legacy",
        detail: legacyLesson.action,
        actionLabel: "Open Legacy",
        actionTo: DASHBOARD_TARGETS.DASHBOARD,
        groupLabel: "legacy lesson",
        countInPulse: dashboardNoticeSummary.counts.actNow === 0 && combinedFocusBehindCount === 0,
      });
    }

    return buildAttentionSpineSummary(signals, {
      quietHeadline: "My pulse steady",
      quietDetail: "No urgent personal follow-up.",
    });
  }, [
    activeWisdom,
    combinedFocusBehindCount,
    combinedFocusWatchCount,
    dashboardNoticeSummary.counts.actNow,
    dashboardNoticeSummary.counts.actionable,
    dashboardNoticeSummary.counts.dueSoon,
    dashboardNoticeSummary.counts.unread,
    focusSummary.nextReviewLabel,
    legacyLesson.action,
    serverAttentionSignals,
  ]);

  const dashboardPulsePrimarySignal = dashboardPulseSummary.nextSignal;
  const dashboardPulseVisibleSignals = useMemo(
    () =>
      dashboardPulseSummary.signals
        .filter((signal) => signal.countInPulse !== false)
        .slice(0, 12),
    [dashboardPulseSummary.signals]
  );
  const dashboardPulsePrimaryTo =
    dashboardPulsePrimarySignal?.actionTo &&
    dashboardPulsePrimarySignal.actionTo !== DASHBOARD_TARGETS.DASHBOARD
      ? dashboardPulsePrimarySignal.actionTo
      : DASHBOARD_TARGETS.WHAT_MATTERS_NOW;
  const dashboardPulsePrimaryLabel =
    dashboardPulsePrimarySignal?.actionLabel ||
    dashboardNoticePrimaryActionLabel ||
    "Open next item";
  const dashboardPulseSecondaryTo =
    dashboardPulsePrimaryTo === DASHBOARD_TARGETS.WHAT_MATTERS_NOW
      ? ""
      : DASHBOARD_TARGETS.WHAT_MATTERS_NOW;
  const dashboardPulseSecondaryLabel = dashboardPulseSecondaryTo
    ? "What Matters Now"
    : "";
  const dashboardPulseInlineItemsVisible =
    uiState.pulseExpanded && dashboardPulsePrimaryTo === "";
  const dashboardAttentionQueueVisible =
    uiState.inboxExpanded && dashboardPulsePrimaryTo === "";
  const dashboardHasActionableAttention =
    dashboardPulseSummary.workCount > 0 &&
    dashboardPulsePrimarySignal?.kind === "action" &&
    dashboardPulsePrimaryTo !== "";
  const dashboardAttentionOrder = dashboardHasActionableAttention ? 10 : 40;
  const dashboardIdentityOrder = dashboardHasActionableAttention ? 20 : 10;
  const dashboardToolsOrder = dashboardHasActionableAttention ? 30 : 20;
  const dashboardIdentityCompact = isPhone && dashboardHasActionableAttention;
  const userOperationalClass = useMemo(
    () =>
      getUserOperationalClass({
        openTrustTone: openTrust.tone,
        cciTone: cci.tone,
        trustSlipCode,
        pendingRequestsCount: pendingJoinReviewActionCount,
        demandItems,
      gmfnId,
        dashboardNoticeSummary,
      }),
    [
      openTrust.tone,
      cci.tone,
      trustSlipCode,
      pendingJoinReviewActionCount,
      demandItems,
      gmfnId,
      dashboardNoticeSummary,
    ]
  );

  const priorityRoutes = useMemo(
    () =>
      buildPriorityRoutes({
        userClass: userOperationalClass,
        selectedClanId,
        myShopLink,
        openTrustTone: openTrust.tone,
        pendingRequestsCount: pendingJoinReviewActionCount,
        demandItems,
        dashboardNoticeSummary,
        trustSlipCode,
      }),
    [
      userOperationalClass,
      selectedClanId,
      myShopLink,
      openTrust.tone,
      pendingJoinReviewActionCount,
      demandItems,
      dashboardNoticeSummary,
      trustSlipCode,
    ]
  );

  const urgentDemandCount = useMemo(
    () =>
      demandItems.filter((item) => safeStr(item.urgency).toLowerCase() === "high")
        .length,
    [demandItems]
  );

  // Keep all priority-route-derived values below this block so later dashboard
  // tweaks do not accidentally reintroduce TDZ/HMR ordering errors.
  const nextRouteCopy = useMemo(
    () =>
      buildNextRouteCopy({
        userClass: userOperationalClass,
        pendingRequestsCount: pendingJoinReviewActionCount,
        urgentDemandCount,
        actNowCount: dashboardNoticeSummary.counts.actNow,
        openTrust,
        cci,
        trustSlipCode,
        primaryLabel: routeSurfaceLabel(priorityRoutes.primaryRoute),
        trustExplainer,
      }),
    [
      userOperationalClass,
      pendingJoinReviewActionCount,
      urgentDemandCount,
      dashboardNoticeSummary.counts.actNow,
      openTrust,
      cci,
      trustSlipCode,
      priorityRoutes.primaryRoute,
      trustExplainer,
    ]
  );

  const attentionSignal = useMemo(
    () => {
      const useTargetedDemand =
        priorityRoutes.primaryRoute.key === "demand-box" &&
        Boolean(targetedDemandAttentionItem);
      const useExactActionableItem =
        !useTargetedDemand && Boolean(dashboardAttentionLeadItem);
      const exactDemandTitle = safeStr(targetedDemandRequest?.title);
      const actionableRouteLabel = safeStr(
        dashboardAttentionLeadItem?.ctaLabel ||
          dashboardAttentionLeadItem?.source ||
          "notification"
      ).replace(/^Open\s+(?:your\s+)?/i, "");

      return buildDashboardAttentionSignal({
        userClass: userOperationalClass,
        nextRouteKey: useExactActionableItem
          ? "notifications"
          : priorityRoutes.primaryRoute.key,
        nextRouteLabel: useExactActionableItem
          ? actionableRouteLabel || "notification"
          : routeSurfaceLabel(priorityRoutes.primaryRoute),
        nextRouteTo:
          useTargetedDemand && targetedDemandAttentionTo
            ? targetedDemandAttentionTo
            : useExactActionableItem
            ? dashboardAttentionLeadItem?.ctaTo ||
              DASHBOARD_TARGETS.WHAT_MATTERS_NOW
            : priorityRoutes.primaryRoute.to,
        nextRouteCopy,
        totalNotifications: dashboardNoticeTotalCount,
        actNowCount: dashboardNoticeSummary.counts.actNow,
        unreadCount: dashboardNoticeSummary.counts.unread,
        actionableCount: dashboardNoticeSummary.counts.actionable,
        demandActionable: Boolean(targetedDemandAttentionItem),
        issueKeys: dashboardAttentionActionableRows.map((item) => item.id),
        issueTitle: useTargetedDemand
          ? exactDemandTitle
            ? `Request for you: ${exactDemandTitle}`
            : targetedDemandAttentionItem?.title
          : useExactActionableItem
          ? dashboardAttentionLeadItem?.title
          : undefined,
        issueDetail: useTargetedDemand
          ? exactDemandTitle
            ? "This was sent directly to you. Open it to decide whether you can help; you are not committed until you answer."
            : targetedDemandAttentionItem?.detail
          : useExactActionableItem
          ? dashboardAttentionLeadItem?.detail
          : undefined,
        scopeKey: [
          selectedClanId || "no-community",
          openTrust.classText,
          openTrust.tone,
          openTrust.whyText,
          cci.classText,
          cci.tone,
          cci.whyText,
        ].join("|"),
        sourceTitles: dashboardNoticeSourceTitles,
        focusBehindCount: focusSummary.behindCount,
        focusWatchCount: focusSummary.watchCount,
        focusNextReviewLabel: focusSummary.nextReviewLabel,
        focusRouteTo: `${DASHBOARD_TARGETS.DASHBOARD}#focus-commitments`,
        notificationsTo: DASHBOARD_TARGETS.WHAT_MATTERS_NOW,
        nowMs: attentionClockMs,
        storedState: attentionState,
      });
    },
    [
      userOperationalClass,
      priorityRoutes.primaryRoute,
      nextRouteCopy,
      dashboardNoticeTotalCount,
      dashboardNoticeSummary.counts.actNow,
      dashboardNoticeSummary.counts.unread,
      dashboardNoticeSummary.counts.actionable,
      dashboardAttentionActionableRows,
      dashboardAttentionLeadItem,
      targetedDemandAttentionItem,
      targetedDemandRequest,
      targetedDemandAttentionTo,
      selectedClanId,
      openTrust,
      cci,
      dashboardNoticeSourceTitles,
      focusSummary.behindCount,
      focusSummary.watchCount,
      focusSummary.nextReviewLabel,
      attentionClockMs,
      attentionState,
    ]
  );

  const trustAttentionCore = useMemo(
    () =>
      buildDashboardTrustAttentionCore({
        openTrust,
        cci,
        trustSlipCode,
        trustExplainer,
        pendingRequestsCount: pendingJoinReviewActionCount,
        unreadCount: dashboardNoticeSummary.counts.unread,
        actNowCount: dashboardNoticeSummary.counts.actNow,
        urgentDemandCount,
        focusBehindCount: focusSummary.behindCount,
        focusWatchCount: focusSummary.watchCount,
        focusOnTrackCount: focusSummary.onTrackCount,
        focusCompletedCount: focusSummary.completedCount,
        primaryLabel: routeSurfaceLabel(priorityRoutes.primaryRoute),
      }),
    [
      openTrust,
      cci,
      trustSlipCode,
      trustExplainer,
      pendingJoinReviewActionCount,
      dashboardNoticeSummary.counts.unread,
      dashboardNoticeSummary.counts.actNow,
      urgentDemandCount,
      focusSummary.behindCount,
      focusSummary.watchCount,
      focusSummary.onTrackCount,
      focusSummary.completedCount,
      priorityRoutes.primaryRoute,
    ]
  );

  const attentionDisplaySignal = useMemo(() => {
    if (!attentionSignal.active || attentionSignal.sourceKind !== "repair") {
      return attentionSignal;
    }

    return {
      ...attentionSignal,
      problemText: trustAttentionCore.problemText,
      consequenceText: trustAttentionCore.consequenceText,
      actionText: trustAttentionCore.actionText,
    };
  }, [attentionSignal, trustAttentionCore]);

  const attentionQuietUntilMs = useMemo(() => {
    const lastQuietMs = latestDashboardAttentionQuietMs(attentionState);
    if (!lastQuietMs || !attentionDisplaySignal.active) return 0;
    return lastQuietMs + attentionDisplaySignal.intervalHours * 3600000;
  }, [
    attentionDisplaySignal.active,
    attentionDisplaySignal.intervalHours,
    attentionState,
  ]);

  const attentionQuietActive =
    attentionQuietUntilMs > 0 && attentionQuietUntilMs > attentionClockMs;
  const attentionAutoOpenAllowed = [
    "demand",
    "notifications",
    "approval",
    "focus",
  ].includes(attentionDisplaySignal.sourceKind);

  const attentionSurfaceVisible =
    attentionDisplaySignal.active &&
    (attentionPopupVisible ||
      (!attentionAutoOpenAllowed && !attentionQuietActive) ||
      (attentionDisplaySignal.shouldShow && !attentionQuietActive));

  const attentionPillShouldPulse =
    !attentionPopupVisible &&
    attentionDisplaySignal.shouldShow &&
    !attentionQuietActive;

  const mostUsedAppFallback = useMemo(
    () =>
      buildMostUsedAppFallback({
        userClass: userOperationalClass,
        myShopLink,
      }),
    [userOperationalClass, myShopLink]
  );

  const actualMostUsedApps = useMemo(
    () => sortAppUsageRows(appUsage).filter((row) => row.count > 0),
    [appUsage]
  );
  const mostUsedAppSurface = useMemo(
    () =>
      (actualMostUsedApps.length > 0
        ? actualMostUsedApps
        : mostUsedAppFallback
      ).slice(0, 4),
    [actualMostUsedApps, mostUsedAppFallback]
  );

  const dashboardToolsLanes = useMemo<DashboardToolsLane[]>(
    () => [
      {
        key: "evidence",
        label: "Evidence checks",
        detail: "Trust, identity, TrustSlip, and public verification checks.",
        items: [
          { label: "TrustSlip", to: DASHBOARD_TARGETS.TRUST_SLIP },
          { label: "Trust Passport", to: DASHBOARD_TARGETS.TRUST },
          { label: "Identity", to: DASHBOARD_TARGETS.CCI },
          { label: "Verify code", to: DASHBOARD_TARGETS.TRUST_SLIP_VERIFY },
        ],
      },
      {
        key: "work",
        label: "Work and demand",
        detail: "Find work, ask for service, promote, or open your shop face.",
        items: [
          { label: "Marketplace", to: DASHBOARD_TARGETS.MARKETPLACE },
          { label: "DemandBox", to: DASHBOARD_TARGETS.DEMAND_BOX },
          { label: "Shop", to: DASHBOARD_TARGETS.SHOP_ME },
        ],
      },
      {
        key: "community",
        label: "Community and money",
        detail: "Return to the community room, alerts, finance, or money-in path.",
        items: [
          { label: "Community", to: DASHBOARD_TARGETS.COMMUNITY },
          { label: "Alerts", to: DASHBOARD_TARGETS.WHAT_MATTERS_NOW },
          { label: "Finance", to: DASHBOARD_TARGETS.FINANCE },
          { label: "Money In", to: DASHBOARD_TARGETS.MONEY_IN },
        ],
      },
    ],
    []
  );

  const activeToolsLane = useMemo(
    () =>
      dashboardToolsLanes.find((lane) => lane.key === toolsLane) ||
      dashboardToolsLanes[0],
    [dashboardToolsLanes, toolsLane]
  );

  useEffect(() => {
    if (attentionSignal.active) return;

    setAttentionPopupVisible(false);
    setAttentionState((prev) =>
      prev.signature
        ? defaultDashboardAttentionStoredState()
        : prev
    );
  }, [attentionSignal.active]);

  useEffect(() => {
    if (!dashboardIdentityReady) return;
    if (!attentionSignal.active || !attentionSignal.shouldShow) return;
    if (attentionQuietActive) return;
    if (isPhone) return;
    if (!attentionAutoOpenAllowed) {
      return;
    }
    if (
      typeof document !== "undefined" &&
      document.visibilityState !== "visible"
    ) {
      return;
    }

    if (
      attentionPopupVisible &&
      attentionState.signature === attentionSignal.signature
    ) {
      return;
    }

    const nowIso = new Date(attentionClockMs).toISOString();
    setAttentionPopupVisible(true);
    setAttentionState(markDashboardAttentionShown(attentionSignal.state, nowIso));
  }, [
    attentionSignal.active,
    attentionSignal.shouldShow,
    attentionSignal.signature,
    attentionSignal.state,
    attentionPopupVisible,
    attentionState.signature,
    attentionClockMs,
    attentionQuietActive,
    attentionAutoOpenAllowed,
    dashboardIdentityReady,
    isPhone,
  ]);


  function toggleUiStateFlag(key: keyof DashboardUIState) {
    setUiState((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }

  function dismissAttentionPopup() {
    const nowIso = new Date().toISOString();
    setAttentionPopupVisible(false);
    setAttentionState(markDashboardAttentionDismissed(attentionSignal.state, nowIso));
  }

  function consumeDashboardPointerEvent(
    event?: React.SyntheticEvent<HTMLElement>
  ) {
    stopDashboardPointerEvent(event);
  }

  function consumeDashboardButtonEvent(
    event?: React.SyntheticEvent<HTMLElement>
  ) {
    event?.preventDefault();
    event?.stopPropagation();
  }

  function openDashboardRoute(
    event: React.SyntheticEvent<HTMLElement> | undefined,
    to: string
  ) {
    consumeDashboardButtonEvent(event);
    if (Date.now() < dashboardTapLockUntilRef.current) return;
    navigateWithOrigin(navigate, to, location);
  }

  function openFocusExternalLink(
    event: React.SyntheticEvent<HTMLElement> | undefined,
    item: FocusCommitment
  ) {
    consumeDashboardButtonEvent(event);
    if (Date.now() < dashboardTapLockUntilRef.current) return;

    const target = normalizeFocusExternalLink(item.externalLink);
    if (!isOpenableFocusExternalLink(target)) return;

    if (target.startsWith("/")) {
      navigateWithOrigin(navigate, target, location);
      return;
    }

    window.open(target, "_blank", "noopener,noreferrer");
  }

  function runDashboardUiMutation(
    event: React.SyntheticEvent<HTMLElement> | undefined,
    action: () => void,
    durationMs = 520
  ) {
    consumeDashboardButtonEvent(event);
    action();
    dashboardTapLockUntilRef.current = Date.now() + durationMs;
  }

  function openAttentionTarget(
    event: React.SyntheticEvent<HTMLElement> | undefined,
    to: string
  ) {
    consumeDashboardButtonEvent(event);
    if (Date.now() < dashboardTapLockUntilRef.current) return;
    const nowIso = new Date().toISOString();
    setAttentionPopupVisible(false);
    setAttentionState(markDashboardAttentionActed(attentionSignal.state, nowIso));

    const notificationId =
      attentionDisplaySignal.sourceKind === "demand"
        ? positiveNumber(targetedDemandAttentionItem?.notificationId)
        : 0;
    if (notificationId) {
      setNotices((current) =>
        current.map((item) =>
          positiveNumber(item.id) === notificationId
            ? { ...item, is_read: true }
            : item
        )
      );
      void markNotificationRead(notificationId).catch(() => undefined);
    }

    navigateWithOrigin(navigate, to, location);
  }

  function openTrustJourneyFromAttention(
    event?: React.SyntheticEvent<HTMLElement>
  ) {
    consumeDashboardButtonEvent(event);
    if (Date.now() < dashboardTapLockUntilRef.current) return;
    const nowIso = new Date().toISOString();
    setAttentionPopupVisible(false);
    setAttentionState(markDashboardAttentionActed(attentionSignal.state, nowIso));
    navigateWithOrigin(
      navigate,
      routeTarget("trust", selectedClanId, "dashboard.attention.trust-journey", {
        hash: "trust-journey",
      }),
      location
    );
  }

  function openTrackedApp(app: AppUseRecord) {
    if (Date.now() < dashboardTapLockUntilRef.current) return;
    navigateWithOrigin(navigate, app.to, location);
  }

  function openTrustSlipPage(
    event?: React.SyntheticEvent<HTMLElement>
  ) {
    const query = trustSlipCode
      ? `?code=${encodeURIComponent(trustSlipCode)}`
      : "";
    openDashboardRoute(event, `/app/trust-slip${query}`);
  }

  function handleAvatarImageError() {
    const failed = safeStr(avatarSrc);
    if (!failed) return;

    setFailedAvatarSrc(failed);
    if (isLocalPreviewImageValue(failed)) {
      removeStoredImageValue(dashboardAvatarStorageKeys, failed);
      removeStoredImageValue(dashboardAvatarLocalFallbackStorageKeys, failed);
    }
    const fallback = readStoredImageExcept(
      [...dashboardAvatarStorageKeys, ...dashboardAvatarLocalFallbackStorageKeys],
      failed
    );
    setAvatarSrc(fallback);
  }

  function explainMissingAvatarForRemoval(
    event?: React.SyntheticEvent<HTMLElement>
  ) {
    consumeDashboardButtonEvent(event);
    setAvatarStatus({
      tone: "error",
      text:
        "There is no saved profile picture to remove yet. Use Upload or Change first, then Remove will clear it from your GSN profile.",
    });
  }

  async function removeAvatar(event?: React.SyntheticEvent<HTMLElement>) {
    consumeDashboardButtonEvent(event);

    try {
      const updated = await removeMyProfileImage();
      for (const key of [
        ...dashboardAvatarStorageKeys,
        ...dashboardAvatarLocalFallbackStorageKeys,
      ]) {
        try {
          localStorage.removeItem(key);
        } catch {
          // Storage can be unavailable in private browsing; the backend clear still wins.
        }
      }

      setAvatarSrc("");
      setMe((previous: any) => ({
        ...(previous || {}),
        ...(updated || {}),
        profile_image_url: null,
      }));
      setAvatarStatus({
        tone: "success",
        text: "Picture removed from your GSN profile and dashboard.",
      });
    } catch (error) {
      setAvatarStatus({
        tone: "error",
        text:
          error instanceof Error
            ? error.message
            : "Picture could not be removed right now.",
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function onAvatarSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];

    if (!file) {
      input.value = "";
      return;
    }

    try {
      const prepared = await prepareDashboardAvatarImageFile(file, {
        maxBytes: DASHBOARD_AVATAR_MAX_BYTES,
        maxDimension: DASHBOARD_AVATAR_MAX_DIMENSION,
      });
      const localPreview = await readFileAsDataUrl(prepared.file);
      writeStoredImage(dashboardAvatarStorageKeys, localPreview);
      writeStoredImage(dashboardAvatarLocalFallbackStorageKeys, localPreview);
      setAvatarSrc(localPreview);

      const uploaded = await uploadMyProfileImageFile(prepared.file);
      const persistedAvatar = resolveDashboardAvatarSrc(uploaded);

      if (!persistedAvatar) {
        throw new Error(
          "Picture uploaded, but the profile save response did not include the saved image."
        );
      }

      writeStoredImage(dashboardAvatarStorageKeys, persistedAvatar);
      writeStoredImage(dashboardAvatarLocalFallbackStorageKeys, localPreview);
      setAvatarSrc(persistedAvatar);
      setMe((previous: any) => ({ ...(previous || {}), ...(uploaded || {}) }));
      setAvatarStatus({
        tone: "success",
        text:
          prepared.message ||
          "Picture saved to your GSN profile and ready across your dashboard.",
      });
    } catch (error) {
      setAvatarStatus({
        tone: "error",
        text:
          error instanceof Error
            ? error.message
            : "Picture could not be prepared right now. The previous dashboard picture is still safe.",
      });
    } finally {
      input.value = "";
    }
  }

  function resetFocusDraft() {
    setFocusDraft(defaultFocusCommitmentDraft());
  }

  function prefillFocusDraft(kind: "savings" | "business" | "repayment") {
    if (kind === "savings") {
      setFocusDraft({
        ...defaultFocusCommitmentDraft(),
        title: "Savings target",
        category: "savings",
        targetValue: "",
        unit: "?",
        dueDate: dateInputValueFromNow(30),
        cadence: "weekly",
        note: "Protect cash discipline and visible follow-through.",
      });
    } else if (kind === "repayment") {
      setFocusDraft({
        ...defaultFocusCommitmentDraft(),
        title: "Repayment target",
        category: "repayment",
        targetValue: "",
        unit: "?",
        dueDate: dateInputValueFromNow(30),
        cadence: "weekly",
        note: "Keep the repayment path visible and disciplined.",
      });
    } else {
      setFocusDraft({
        ...defaultFocusCommitmentDraft(),
        title: "Business target",
        category: "business",
        targetValue: "",
        unit: "units",
        dueDate: dateInputValueFromNow(30),
        cadence: "weekly",
        note: "Define the next real business milestone.",
      });
    }

    setFocusComposerOpen(true);
  }

  function syncFocusCommitmentTrustEvent(
    item: FocusCommitment,
    event: FocusCommitmentEvent
  ) {
    if (!dashboardIdentityReady) return;

    void recordFocusCommitmentTrustEvent({
      clan_id: selectedClanId || undefined,
      local_commitment_id: item.id,
      local_event_id: event.id,
      event_kind: event.kind,
      title: item.title,
      category: item.category,
      target_value: item.targetValue,
      current_value: item.currentValue,
      progress_value: event.progressValue,
      unit: item.unit,
      due_date: item.dueDate,
      cadence: item.cadence,
      note: event.note || item.note || null,
    }).catch(() => {
      // Keep local commitment usable; backend sync can be retried by a later check-in.
    });
  }

  function saveFocusCommitment() {
    const title = safeStr(focusDraft.title);

    if (!title) return;
    if (activeFocusCount >= 2) return;

    const parsedTarget = safeStr(focusDraft.targetValue)
      ? Number(focusDraft.targetValue)
      : null;

    const targetValue =
      parsedTarget !== null && Number.isFinite(parsedTarget)
        ? parsedTarget
        : null;

    const dueDate = safeStr(focusDraft.dueDate) || dateInputValueFromNow(30);
    const cadence = focusDraft.cadence;
    const now = isoNow();

    const item: FocusCommitment = {
      id: makeLocalId("focus"),
      title,
      category: focusDraft.category,
      targetValue,
      currentValue: 0,
      unit:
        safeStr(focusDraft.unit) ||
        (focusDraft.category === "savings" || focusDraft.category === "repayment"
          ? "?"
          : "units"),
      startDate: dateInputValueFromNow(0),
      dueDate,
      cadence,
      nextCheckInDate: minDateInputValue(
        dueDate,
        nextCheckInForCadence(cadence, new Date())
      ),
      note: safeStr(focusDraft.note),
      responsibleParty: safeStr(focusDraft.responsibleParty),
      externalLink: normalizeFocusExternalLink(focusDraft.externalLink),
      privacyLevel: focusDraft.privacyLevel,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
      archived: false,
    };

    setFocusCommitments((prev) => [item, ...prev].slice(0, 24));

    const createdEvent: FocusCommitmentEvent = {
      id: makeLocalId("focus-event"),
      commitmentId: item.id,
      kind: "created",
      createdAt: now,
      progressValue: 0,
      note: item.note || `Created ${focusCategoryLabel(item.category)} commitment`,
    };

    setFocusEvents((prev) => [createdEvent, ...prev].slice(0, 120));
    syncFocusCommitmentTrustEvent(item, createdEvent);

    setFocusComposerOpen(false);
    setFocusDraft(defaultFocusCommitmentDraft());
  }

  function submitFocusCheckIn(commitmentId: string) {
    const item = focusCommitments.find((row) => row.id === commitmentId);
    if (!item) return;

    const rawValue = safeStr(focusProgressDrafts[commitmentId]);
    if (!rawValue) return;

    const nextValue = Number(rawValue);
    if (!Number.isFinite(nextValue) || nextValue < 0) return;

    const now = isoNow();
    const completed =
      item.targetValue !== null && Number(nextValue) >= Number(item.targetValue);

    const eventKind: FocusCommitmentEventKind = completed
      ? "complete"
      : item.targetValue !== null &&
        nextValue > Number(item.currentValue || 0)
      ? "milestone"
      : "checkin";
    const checkInEvent: FocusCommitmentEvent = {
      id: makeLocalId("focus-event"),
      commitmentId,
      kind: eventKind,
      createdAt: now,
      progressValue: nextValue,
      note: completed
        ? "Commitment completed"
        : `Progress updated to ${nextValue}`,
    };

    setFocusCommitments((prev) =>
      prev.map((row) =>
        row.id !== commitmentId
          ? row
          : {
              ...row,
              currentValue: nextValue,
              updatedAt: now,
              nextCheckInDate: completed
                ? row.nextCheckInDate
                : minDateInputValue(
                    row.dueDate,
                    nextCheckInForCadence(row.cadence, new Date())
                  ),
              completedAt: completed ? now : row.completedAt || null,
            }
      )
    );

    setFocusEvents((prev) => [checkInEvent, ...prev].slice(0, 120));
    syncFocusCommitmentTrustEvent(
      { ...item, currentValue: nextValue, completedAt: completed ? now : item.completedAt || null },
      checkInEvent
    );

    setFocusProgressDrafts((prev) => ({
      ...prev,
      [commitmentId]: "",
    }));
  }

  function replanFocusCommitment(commitmentId: string) {
    const item = focusCommitments.find((row) => row.id === commitmentId);
    if (!item) return;

    const now = isoNow();
    const obstacle = safeStr(focusObstacleDrafts[commitmentId]);
    const proposedNextCheckIn = nextCheckInForCadence(item.cadence, new Date());
    const dueIn = daysUntil(item.dueDate);
    const nextDueDate =
      dueIn !== null && dueIn < 0 ? proposedNextCheckIn : item.dueDate;

    const eventKind: FocusCommitmentEventKind =
      (daysUntil(item.nextCheckInDate) ?? 0) < 0 ? "missed-reported" : "replan";
    const replanEvent: FocusCommitmentEvent = {
      id: makeLocalId("focus-event"),
      commitmentId,
      kind: eventKind,
      createdAt: now,
      progressValue: null,
      note:
        [
          eventKind === "missed-reported"
            ? "Reported a missed checkpoint and moved the review"
            : "Replanned the next review date",
          obstacle ? `Obstacle recorded by member: ${obstacle}` : "",
        ]
          .filter(Boolean)
          .join(". "),
    };

    setFocusCommitments((prev) =>
      prev.map((row) =>
        row.id !== commitmentId
          ? row
          : {
              ...row,
              dueDate: nextDueDate,
              nextCheckInDate: minDateInputValue(
                nextDueDate,
                proposedNextCheckIn
              ),
              updatedAt: now,
            }
      )
    );

    setFocusEvents((prev) => [replanEvent, ...prev].slice(0, 120));
    setFocusObstacleDrafts((prev) => ({
      ...prev,
      [commitmentId]: "",
    }));
    syncFocusCommitmentTrustEvent(
      { ...item, dueDate: nextDueDate, nextCheckInDate: minDateInputValue(nextDueDate, proposedNextCheckIn), updatedAt: now },
      replanEvent
    );
  }

  function completeFocusCommitment(commitmentId: string) {
    const item = focusCommitments.find((row) => row.id === commitmentId);
    if (!item) return;

    const now = isoNow();

    setFocusCommitments((prev) =>
      prev.map((row) =>
        row.id !== commitmentId
          ? row
          : {
              ...row,
              currentValue:
                row.targetValue !== null
                  ? Number(row.targetValue)
                  : Number(row.currentValue || 0),
              completedAt: now,
              updatedAt: now,
            }
      )
    );

    const completedEvent: FocusCommitmentEvent = {
      id: makeLocalId("focus-event"),
      commitmentId,
      kind: "complete",
      createdAt: now,
      progressValue:
        item.targetValue !== null
          ? Number(item.targetValue)
          : Number(item.currentValue || 0),
      note: "Marked as completed",
    };

    setFocusEvents((prev) => [completedEvent, ...prev].slice(0, 120));
    syncFocusCommitmentTrustEvent(
      {
        ...item,
        currentValue:
          item.targetValue !== null
            ? Number(item.targetValue)
            : Number(item.currentValue || 0),
        completedAt: now,
        updatedAt: now,
      },
      completedEvent
    );
  }

  const attentionPopupTone =
    attentionDisplaySignal.sourceKind === "focus" ||
    attentionDisplaySignal.stage === "persistent"
      ? {
          border: "1px solid rgba(220,38,38,0.18)",
          bar: "linear-gradient(90deg, #991B1B 0%, #DC2626 60%, #FCA5A5 100%)",
          shadow: "0 28px 54px rgba(153,27,27,0.20)",
          labelBg: "rgba(220,38,38,0.10)",
          labelColor: "#991B1B",
        }
      : attentionDisplaySignal.stage === "followup"
      ? {
          border: "1px solid rgba(245,158,11,0.18)",
          bar: "linear-gradient(90deg, #92400E 0%, #F59E0B 60%, #FCD34D 100%)",
          shadow: "0 28px 54px rgba(146,64,14,0.18)",
          labelBg: "rgba(245,158,11,0.12)",
          labelColor: "#92400E",
        }
      : {
          border: "1px solid rgba(11,99,209,0.18)",
          bar: "linear-gradient(90deg, #0F3B74 0%, #0B63D1 60%, #93C5FD 100%)",
          shadow: "0 28px 54px rgba(11,99,209,0.18)",
          labelBg: "rgba(11,99,209,0.10)",
          labelColor: "#0F3B74",
        };

  const attentionPopupChrome =
    attentionDisplaySignal.sourceKind === "focus" ||
    attentionDisplaySignal.stage === "persistent"
      ? {
          shellBg:
            "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(255,244,244,0.98) 100%)",
          heroBg:
            "radial-gradient(circle at top left, rgba(252,165,165,0.18) 0%, rgba(153,27,27,0) 36%), linear-gradient(135deg, #10243A 0%, #3B1020 42%, #7F1D1D 100%)",
          heroBorder: "1px solid rgba(252,165,165,0.18)",
          heroTitle: "#FFF7F7",
          heroBody: "rgba(255,241,242,0.90)",
          heroLabel: "rgba(255,228,230,0.82)",
          stageBg:
            "linear-gradient(180deg, rgba(255,255,255,0.20) 0%, rgba(255,255,255,0.10) 100%)",
          stageBorder: "1px solid rgba(255,228,230,0.24)",
          stageText: "#FFF4F4",
          bodyBg:
            "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(255,249,249,0.94) 100%)",
          panelBg: "#FFFFFF",
          panelBorder: "1px solid rgba(220,38,38,0.10)",
          actionBg:
            "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(255,244,244,0.96) 100%)",
          connectBg:
            "linear-gradient(180deg, rgba(255,247,247,0.98) 0%, rgba(255,255,255,0.98) 100%)",
          connectBorder: "1px solid rgba(220,38,38,0.10)",
          reminderBg:
            "linear-gradient(180deg, rgba(255,255,255,0.96) 0%, rgba(255,245,245,0.94) 100%)",
          reminderText: "#681A1A",
        }
      : attentionDisplaySignal.stage === "followup"
      ? {
          shellBg:
            "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(255,251,243,0.98) 100%)",
          heroBg:
            "radial-gradient(circle at top left, rgba(252,211,77,0.18) 0%, rgba(146,64,14,0) 34%), linear-gradient(135deg, #10243A 0%, #4B2A0D 48%, #A16207 100%)",
          heroBorder: "1px solid rgba(252,211,77,0.18)",
          heroTitle: "#FFFBF0",
          heroBody: "rgba(255,247,225,0.88)",
          heroLabel: "rgba(255,241,204,0.84)",
          stageBg:
            "linear-gradient(180deg, rgba(255,255,255,0.20) 0%, rgba(255,255,255,0.10) 100%)",
          stageBorder: "1px solid rgba(253,230,138,0.24)",
          stageText: "#FFF8E4",
          bodyBg:
            "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(255,252,246,0.94) 100%)",
          panelBg: "#FFFFFF",
          panelBorder: "1px solid rgba(245,158,11,0.10)",
          actionBg:
            "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(255,249,239,0.96) 100%)",
          connectBg:
            "linear-gradient(180deg, rgba(255,251,243,0.98) 0%, rgba(255,255,255,0.98) 100%)",
          connectBorder: "1px solid rgba(245,158,11,0.10)",
          reminderBg:
            "linear-gradient(180deg, rgba(255,255,255,0.96) 0%, rgba(255,251,241,0.94) 100%)",
          reminderText: "#6C4407",
        }
      : {
          shellBg:
            "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(244,249,255,0.98) 100%)",
          heroBg:
            "radial-gradient(circle at top left, rgba(147,197,253,0.22) 0%, rgba(11,99,209,0) 34%), linear-gradient(135deg, #10243A 0%, #15395B 44%, #1F5F95 100%)",
          heroBorder: "1px solid rgba(147,197,253,0.18)",
          heroTitle: "#F8FBFF",
          heroBody: "rgba(225,238,252,0.90)",
          heroLabel: "rgba(217,231,245,0.84)",
          stageBg:
            "linear-gradient(180deg, rgba(255,255,255,0.20) 0%, rgba(255,255,255,0.10) 100%)",
          stageBorder: "1px solid rgba(191,219,254,0.24)",
          stageText: "#F3F9FF",
          bodyBg:
            "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(246,250,255,0.94) 100%)",
          panelBg: "#FFFFFF",
          panelBorder: "1px solid rgba(11,99,209,0.10)",
          actionBg:
            "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(243,248,255,0.96) 100%)",
          connectBg:
            "linear-gradient(180deg, rgba(244,249,255,0.98) 0%, rgba(255,255,255,0.98) 100%)",
          connectBorder: "1px solid rgba(11,99,209,0.10)",
          reminderBg:
            "linear-gradient(180deg, rgba(255,255,255,0.96) 0%, rgba(241,247,255,0.94) 100%)",
          reminderText: "#123055",
        };

  const attentionStageLabel =
    attentionDisplaySignal.stage === "persistent"
      ? "Urgent now"
      : attentionDisplaySignal.stage === "followup"
      ? "Follow-up"
      : "Active guide";

  const attentionStageDot =
    attentionDisplaySignal.stage === "persistent"
      ? "#FCA5A5"
      : attentionDisplaySignal.stage === "followup"
      ? "#FCD34D"
      : "#93C5FD";

  const dashboardPhoneButton: React.CSSProperties = isPhone
    ? {
        minHeight: 40,
        padding: "8px 12px",
        borderRadius: 11,
        fontSize: 12,
      }
    : {};
  const dashboardPhoneHelper: React.CSSProperties = isPhone
    ? {
        fontSize: 12.5,
        lineHeight: 1.48,
      }
    : {};
  const dashboardActionGrid = (
    minWidth = isCompact ? 112 : 132
  ): React.CSSProperties => ({
    display: "grid",
    gridTemplateColumns: isPhone
      ? "1fr"
      : `repeat(auto-fit, minmax(${minWidth}px, 1fr))`,
    gap: isPhone ? 7 : 8,
    alignItems: "stretch",
    justifyContent: "stretch",
    overflowAnchor: "none",
    transition: "none",
  });
  const dashboardStableActionFrame = (
    style: React.CSSProperties
  ): React.CSSProperties => {
    const stableHeight = style.height ?? style.minHeight;

    return {
      ...style,
      ...(stableHeight
        ? {
            height: stableHeight,
            minHeight: stableHeight,
            maxHeight: style.maxHeight ?? stableHeight,
          }
        : {}),
      boxSizing: "border-box",
      overflow: "hidden",
      overflowAnchor: "none",
      transform: "none",
      flexShrink: 0,
      transition: "none",
      touchAction: "manipulation",
      userSelect: "none",
      WebkitUserSelect: "none",
      WebkitTapHighlightColor: "transparent",
      whiteSpace: style.whiteSpace ?? "normal",
      overflowWrap: "normal",
      wordBreak: "normal",
      hyphens: "none",
    };
  };
  const dashboardFillButton = (
    base: React.CSSProperties,
    overrides: React.CSSProperties = {}
  ): React.CSSProperties =>
    dashboardStableActionFrame({
      ...base,
      width: "100%",
      minWidth: 0,
      maxWidth: "100%",
      ...overrides,
    });
  const dashboardWhiteButton = (
    overrides: React.CSSProperties = {}
  ): React.CSSProperties =>
    dashboardFillButton(
      {
        ...secondaryBtn(false),
        minHeight: isPhone ? 46 : 40,
        padding: isPhone ? "10px 12px" : "8px 14px",
        borderRadius: isPhone ? 15 : 15,
        background:
          "linear-gradient(180deg, #FFFFFF 0%, #F4F8FC 100%)",
        border: isPhone
          ? "1px solid rgba(35,184,241,0.48)"
          : "1px solid rgba(11,99,209,0.14)",
        color: "#123055",
        fontWeight: 900,
        userSelect: "none",
        touchAction: "manipulation",
        boxShadow:
          "0 10px 20px rgba(10,24,49,0.06), inset 0 1px 0 rgba(255,255,255,0.86)",
        ...(isPhone ? authenticatedStaticNeonAction("cyanViolet") : {}),
      },
      overrides
    );
  const focusCommitmentButton = (
    overrides: React.CSSProperties = {}
  ): React.CSSProperties =>
    dashboardFillButton(
      {
        ...secondaryBtn(false),
        minHeight: isPhone ? 44 : 40,
        padding: isPhone ? "9px 10px" : "8px 12px",
        borderRadius: isPhone ? 15 : 14,
        background: "linear-gradient(180deg, #FFFFFF 0%, #F3F7FC 100%)",
        border: isPhone
          ? "1px solid rgba(35,184,241,0.48)"
          : "1px solid rgba(11,99,209,0.14)",
        color: DASHBOARD_BRAND.accentDeep,
        fontWeight: 900,
        fontSize: isPhone ? 12.5 : 13,
        lineHeight: 1.08,
        whiteSpace: "nowrap",
        userSelect: "none",
        touchAction: "manipulation",
        boxShadow:
          "0 10px 20px rgba(10,24,49,0.07), inset 0 1px 0 rgba(255,255,255,0.88)",
        ...(isPhone ? authenticatedStaticNeonAction("cyanViolet") : {}),
      },
      overrides
    );
  const focusMetricLabelStyle: React.CSSProperties = {
    ...sectionLabel(),
    fontSize: isPhone ? 10.5 : 12,
    letterSpacing: isPhone ? 0.12 : 0.35,
    lineHeight: 1.05,
    whiteSpace: "nowrap",
  };
  const dashboardAccordionButtonStyle = (
    border: string,
    background: string
  ): React.CSSProperties => {
    const height = isPhone ? 74 : 76;

    return dashboardStableActionFrame({
      width: "100%",
      height,
      minHeight: height,
      maxHeight: height,
      display: "grid",
      gridTemplateColumns: isPhone
        ? "auto minmax(0, 1fr) auto"
        : "auto minmax(0, 1fr) auto auto",
      gap: isPhone ? 10 : 13,
      alignItems: "center",
      padding: isPhone ? "0 12px" : "0 15px",
      borderRadius: isPhone ? 20 : 22,
      border: isPhone ? "1px solid rgba(52,211,255,0.68)" : border,
      background,
      color: DASHBOARD_BRAND.ink,
      boxShadow:
        "0 14px 26px rgba(10,24,49,0.065), inset 0 1px 0 rgba(255,255,255,0.94)",
      ...(isPhone ? authenticatedStaticNeonAction("cyanViolet") : {}),
      cursor: "pointer",
      textAlign: "left",
      fontFamily: "inherit",
      overflow: "hidden",
      transition: "none",
    });
  };
  const dashboardAccordionIconStyle = (
    background = "linear-gradient(180deg, rgba(235,244,255,0.96) 0%, rgba(221,234,250,0.86) 100%)",
    border = "1px solid rgba(11,99,209,0.16)",
    color: string | undefined = undefined
  ): React.CSSProperties => ({
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: isPhone ? 42 : 44,
    height: isPhone ? 42 : 44,
    borderRadius: 999,
    background,
    border,
    color: color || DASHBOARD_BRAND.accentDeep,
    boxShadow:
      "0 10px 18px rgba(10,24,49,0.09), inset 0 1px 0 rgba(255,255,255,0.92)",
    lineHeight: 1,
    flexShrink: 0,
  });
  const dashboardAccordionTitleStyle: React.CSSProperties = {
    minWidth: 0,
    display: "-webkit-box",
    WebkitLineClamp: 1,
    WebkitBoxOrient: "vertical",
    overflow: "hidden",
    color: DASHBOARD_BRAND.ink,
    fontSize: isPhone ? 16 : 21,
    fontWeight: 900,
    lineHeight: 1.12,
    letterSpacing: 0,
    textRendering: "geometricPrecision",
    overflowWrap: "normal",
    wordBreak: "normal",
    hyphens: "none",
  };
  const dashboardAccordionSummaryStyle: React.CSSProperties = {
    minWidth: 0,
    display: "-webkit-box",
    WebkitLineClamp: 1,
    WebkitBoxOrient: "vertical",
    marginTop: 5,
    color: DASHBOARD_BRAND.helper,
    fontSize: isPhone ? 12.2 : 13.4,
    fontWeight: 700,
    lineHeight: 1.32,
    letterSpacing: 0,
    overflow: "hidden",
    overflowWrap: "normal",
    wordBreak: "normal",
    hyphens: "none",
  };
  const dashboardPhotoLabelStyle: React.CSSProperties = isPhone
    ? {
        position: "absolute",
        top: 7,
        left: 7,
        zIndex: 2,
        minWidth: 0,
        maxWidth: "calc(100% - 40px)",
        width: "fit-content",
        minHeight: 28,
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "4px 7px",
        borderRadius: 999,
        border: "1px solid rgba(52,211,255,0.68)",
        background: "rgba(255,255,255,0.90)",
        boxShadow:
          "0 0 9px rgba(31,203,255,0.28), 0 5px 14px rgba(4,24,39,0.16)",
        backdropFilter: "blur(4px)",
        overflow: "hidden",
      }
    : { minWidth: 0 };
  const dashboardPhotoTitleStyle: React.CSSProperties = isPhone
    ? {
        ...dashboardAccordionTitleStyle,
        display: "block",
        flex: "0 1 auto",
        fontSize: 11.5,
        lineHeight: 1,
        whiteSpace: "nowrap",
        textOverflow: "ellipsis",
      }
    : dashboardAccordionTitleStyle;
  const dashboardPhotoSummaryStyle: React.CSSProperties = isPhone
    ? {
        ...dashboardAccordionSummaryStyle,
        display: "block",
        flex: "0 1 auto",
        marginTop: 0,
        color: "#42546A",
        fontSize: 9.8,
        lineHeight: 1,
        whiteSpace: "nowrap",
        textOverflow: "ellipsis",
      }
    : dashboardAccordionSummaryStyle;
  const dashboardPhotoChevronStyle = (
    expanded: boolean
  ): React.CSSProperties =>
    isPhone
      ? {
          ...dashboardAccordionChevronStyle(expanded),
          position: "absolute",
          top: 7,
          right: 7,
          zIndex: 2,
          width: 30,
          height: 30,
          minWidth: 30,
          minHeight: 30,
          color: "#08233A",
          border: "1px solid rgba(52,211,255,0.72)",
          background: "rgba(255,255,255,0.90)",
          boxShadow:
            "0 0 10px rgba(31,203,255,0.30), 0 5px 14px rgba(4,24,39,0.16)",
          backdropFilter: "blur(4px)",
        }
      : dashboardAccordionChevronStyle(expanded);
  const dashboardAccordionChevronStyle = (
    expanded: boolean
  ): React.CSSProperties => ({
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: isPhone ? 32 : 34,
    height: isPhone ? 32 : 34,
    borderRadius: 999,
    border: "1px solid rgba(15,59,116,0.12)",
    color: expanded ? DASHBOARD_BRAND.goldText : DASHBOARD_BRAND.accentDeep,
    background: "rgba(255,255,255,0.72)",
    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.86)",
    flexShrink: 0,
  });
  const dashboardAccordionStatusStyle = (
    background: string,
    color: string,
    border: string
  ): React.CSSProperties => ({
    ...badge(false),
    minHeight: isPhone ? 26 : 36,
    minWidth: isPhone ? 0 : 104,
    justifyContent: "center",
    padding: isPhone ? "4px 8px" : "8px 12px",
    background,
    color,
    border,
    fontSize: isPhone ? 10.5 : undefined,
    lineHeight: 1.05,
    whiteSpace: "nowrap",
  });
  const attentionPopupLabelStyle = (
    color = DASHBOARD_BRAND.label
  ): React.CSSProperties => ({
    ...sectionLabel(),
    color,
    fontSize: isPhone ? 9.6 : 12,
    letterSpacing: isPhone ? 0.5 : 0.35,
    lineHeight: 1.05,
  });
  const attentionPhoneCardTight: React.CSSProperties = isPhone
    ? {
        borderRadius: 13,
        padding: 8,
        boxShadow:
          "inset 0 1px 0 rgba(255,255,255,0.78), 0 8px 16px rgba(10,24,49,0.04)",
      }
    : {};
  return (
    <div
      style={{
        minHeight: isPhone ? "auto" : "100%",
        margin: "0 -16px",
        padding: isPhone ? "18px 16px 12px" : "18px 16px 40px",
        background: isPhone
          ? AUTHENTICATED_STATIC_NEON_STAGE
          : DASHBOARD_BRAND.pageWash,
        WebkitFontSmoothing: "antialiased",
        MozOsxFontSmoothing: "grayscale",
        textRendering: "geometricPrecision",
        letterSpacing: 0,
      }}
    >
      {attentionSurfaceVisible ? (
        <>
          <style>
            {`
              @keyframes dashboardAttentionPopupSlide {
                0% {
                  opacity: 0;
                  transform: translateY(-14px) scale(0.98);
                }
                100% {
                  opacity: 1;
                  transform: translateY(0) scale(1);
                }
              }

              @keyframes dashboardAttentionPillPulse {
                0%, 100% {
                  box-shadow: 0 12px 28px rgba(15, 59, 116, 0.16);
                }
                50% {
                  box-shadow: 0 18px 34px rgba(15, 59, 116, 0.26);
                }
              }
            `}
          </style>

          {attentionPopupVisible ? (
            <div
              onPointerDown={consumeDashboardPointerEvent}
              onMouseDown={consumeDashboardPointerEvent}
              onClick={consumeDashboardPointerEvent}
              style={{
                position: "fixed",
                top: isPhone ? 8 : isCompact ? 12 : 18,
                right: isPhone ? 10 : isCompact ? 12 : 18,
                left: isPhone ? 10 : isCompact ? 12 : "auto",
                width: isCompact ? "auto" : 452,
                zIndex: isPhone ? 2300 : 1200,
                borderRadius: isPhone ? 20 : 22,
                overflow: "hidden",
                border: attentionPopupTone.border,
                background: attentionPopupChrome.shellBg,
                boxShadow: attentionPopupTone.shadow,
                animation: "dashboardAttentionPopupSlide 240ms ease-out",
                backdropFilter: "blur(14px)",
                maxHeight: isPhone ? "calc(100dvh - 16px)" : undefined,
                overflowY: isPhone ? "auto" : undefined,
                pointerEvents: "auto",
                isolation: "isolate",
                touchAction: "manipulation",
                WebkitTapHighlightColor: "transparent",
                overscrollBehavior: isPhone ? "contain" : undefined,
              }}
            >
              <div
                style={{
                  height: 4,
                  background: attentionPopupTone.bar,
                }}
              />

              <div
                style={{
                  padding: isPhone ? 11 : isCompact ? 14 : 16,
                  background: attentionPopupChrome.heroBg,
                  borderBottom: attentionPopupChrome.heroBorder,
                }}
              >
                <div
                  style={{
                    display: isPhone ? "grid" : "flex",
                    justifyContent: "space-between",
                    gap: isPhone ? 8 : 10,
                    alignItems: "flex-start",
                    flexWrap: "wrap",
                  }}
                >
                  <div style={{ flex: "1 1 260px", minWidth: 0 }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: isPhone ? 6 : 8,
                        flexWrap: "wrap",
                      }}
                    >
                      <div
                        style={{
                          ...attentionPopupLabelStyle(
                            attentionPopupChrome.heroLabel
                          ),
                        }}
                      >
                        Attention Guide
                      </div>

                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: isPhone ? 5 : 6,
                          minHeight: isPhone ? 22 : 26,
                          padding: isPhone ? "3px 8px" : "4px 9px",
                          borderRadius: 999,
                          background: attentionPopupChrome.stageBg,
                          border: attentionPopupChrome.stageBorder,
                          color: attentionPopupChrome.stageText,
                          fontSize: isPhone ? 9.6 : 10.5,
                          fontWeight: 900,
                          letterSpacing: 0.18,
                          textTransform: "uppercase",
                          boxShadow:
                            "inset 0 1px 0 rgba(255,255,255,0.18), 0 10px 20px rgba(7,16,28,0.12)",
                        }}
                      >
                        <span
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: 999,
                            background: attentionStageDot,
                            flexShrink: 0,
                          }}
                        />
                        {attentionStageLabel}
                      </span>
                    </div>

                    <div
                      style={{
                        marginTop: 8,
                        color: attentionPopupChrome.heroTitle,
                        fontSize: isPhone ? 16.5 : isCompact ? 18 : 20,
                        fontWeight: 900,
                        lineHeight: isPhone ? 1.12 : 1.18,
                        maxWidth: 500,
                        textWrap: "balance",
                      }}
                    >
                      {attentionDisplaySignal.title}
                    </div>

                    <div
                      style={{
                        marginTop: 8,
                        color: attentionPopupChrome.heroBody,
                        fontSize: isPhone ? 12 : 13,
                        lineHeight: isPhone ? 1.36 : 1.58,
                        fontWeight: 700,
                        maxWidth: 520,
                      }}
                    >
                      {attentionDisplaySignal.intro}
                    </div>
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: isPhone
                        ? "1fr"
                        : "1fr",
                      gap: isPhone ? 7 : 6,
                      alignItems: "center",
                      justifyContent: isPhone ? "start" : undefined,
                      justifyItems: isPhone ? "end" : isCompact ? "start" : "end",
                    }}
                  >
                    <StableButton
                      debugId="dashboard.attention-popup.dismiss"
                      type="button"
                      onClick={(event) =>
                        runDashboardUiMutation(event, dismissAttentionPopup, 260)
                      }
                      onPointerDown={consumeDashboardPointerEvent}
                      style={dashboardStableActionFrame({
                        ...subtleBtn(false),
                        minHeight: isPhone ? 26 : 32,
                        padding: isPhone ? "4px 9px" : "5px 10px",
                        fontSize: isPhone ? 10.3 : 11.5,
                        borderRadius: 12,
                        border: "1px solid rgba(255,255,255,0.18)",
                        background:
                          "linear-gradient(180deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.08) 100%)",
                        color: attentionPopupChrome.stageText,
                        boxShadow:
                          "inset 0 1px 0 rgba(255,255,255,0.14), 0 10px 20px rgba(7,16,28,0.10)",
                      })}
                    >
                      {isPhone ? "Not now" : "Hide for now"}
                    </StableButton>
                  </div>
                </div>

              </div>

              <div
                style={{
                  padding: isPhone ? 9 : 10,
                  background: attentionPopupChrome.bodyBg,
                }}
              >
                <div
                  style={{
                    marginTop: 0,
                    ...innerCard("linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(247,250,255,0.96) 100%)"),
                    ...attentionPhoneCardTight,
                    padding: isPhone ? 6 : 8,
                    border: attentionPopupChrome.connectBorder,
                    ...(isPhone
                      ? {
                          display: "grid",
                          gridTemplateColumns: "1fr",
                          gap: 6,
                          alignItems: "stretch",
                        }
                      : dashboardActionGrid(isCompact ? 108 : 124)),
                  }}
                >
                  <StableButton
                    debugId="dashboard.attention-popup.primary"
                    type="button"
                    onClick={(event) =>
                      openAttentionTarget(event, attentionDisplaySignal.ctaTo)
                    }
                    onPointerDown={consumeDashboardPointerEvent}
                    style={{
                      ...dashboardFillButton(primaryBtn(false), {
                        minHeight: isPhone ? 42 : isCompact ? 34 : 36,
                        padding: isPhone
                          ? "8px 12px"
                          : isCompact
                          ? "7px 10px"
                          : "8px 12px",
                        fontSize: isPhone ? 12.4 : isCompact ? 11.5 : 12.25,
                        borderRadius: isPhone ? 12 : isCompact ? 11 : 13,
                      }),
                      background:
                        "linear-gradient(180deg, #103B70 0%, #0B63D1 60%, #3B82F6 100%)",
                      boxShadow:
                        "inset 0 1px 0 rgba(255,255,255,0.22), 0 16px 26px rgba(11,99,209,0.18)",
                    }}
                  >
                    {attentionDisplaySignal.ctaLabel}
                  </StableButton>

                  {!isPhone &&
                  attentionDisplaySignal.secondaryCtaLabel &&
                  attentionDisplaySignal.secondaryCtaTo ? (
                    <StableButton
                      debugId="dashboard.attention-popup.secondary"
                      type="button"
                      onClick={(event) =>
                        openAttentionTarget(
                          event,
                          attentionDisplaySignal.secondaryCtaTo || ""
                        )
                      }
                      onPointerDown={consumeDashboardPointerEvent}
                      onMouseDown={consumeDashboardPointerEvent}
                      style={{
                        ...dashboardFillButton(secondaryBtn(false), {
                          minHeight: isPhone ? 30 : isCompact ? 34 : 36,
                          padding: isPhone
                            ? "5px 6px"
                            : isCompact
                            ? "7px 10px"
                            : "8px 12px",
                          fontSize: isPhone
                            ? 10.1
                            : isCompact
                            ? 11.5
                            : 12.25,
                          borderRadius: isPhone ? 10 : isCompact ? 11 : 13,
                        }),
                        background: DASHBOARD_BRAND.summaryButton,
                        border: `1px solid ${DASHBOARD_BRAND.cardBorderStrong}`,
                        color: DASHBOARD_BRAND.accentDeep,
                        boxShadow:
                          "inset 0 1px 0 rgba(255,255,255,0.86), 0 14px 24px rgba(10,24,49,0.08)",
                      }}
                    >
                      {attentionDisplaySignal.secondaryCtaLabel}
                    </StableButton>
                  ) : null}

                  {!isPhone ? (
                    <StableButton
                      debugId="dashboard.attention-popup.trust-journey"
                      type="button"
                      onClick={openTrustJourneyFromAttention}
                      onPointerDown={consumeDashboardPointerEvent}
                      onMouseDown={consumeDashboardPointerEvent}
                      style={{
                        ...dashboardFillButton(secondaryBtn(false), {
                          minHeight: isCompact ? 34 : 36,
                          padding: isCompact ? "7px 10px" : "8px 12px",
                          fontSize: isCompact ? 11.5 : 12.25,
                          borderRadius: isCompact ? 11 : 13,
                        }),
                        background:
                          "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(244,249,255,0.96) 100%)",
                        border: "1px solid rgba(184,137,45,0.20)",
                        color: DASHBOARD_BRAND.goldText,
                        boxShadow:
                          "inset 0 1px 0 rgba(255,255,255,0.88), 0 14px 24px rgba(10,24,49,0.08)",
                      }}
                    >
                      Trust Journey
                    </StableButton>
                  ) : null}
                </div>
              </div>
            </div>
          ) : (
            <StableButton
              debugId="dashboard.attention-reminder.open"
              type="button"
              onClick={(event) =>
                runDashboardUiMutation(event, () => setAttentionPopupVisible(true), 260)
              }
              onPointerDown={consumeDashboardPointerEvent}
              onPointerUp={(event) =>
                runDashboardUiMutation(event, () => setAttentionPopupVisible(true), 260)
              }
              onMouseDown={consumeDashboardPointerEvent}
              style={dashboardStableActionFrame({
                position: "fixed",
                top: isPhone ? "auto" : isCompact ? 12 : 18,
                bottom: isPhone ? 86 : undefined,
                right: isCompact ? 12 : 18,
                zIndex: isPhone ? 2300 : 1190,
                borderRadius: 16,
                border: attentionPopupTone.border,
                background: attentionPopupChrome.reminderBg,
                color: attentionPopupChrome.reminderText,
                minHeight: 42,
                padding: "8px 12px",
                display: "inline-flex",
                alignItems: "center",
                gap: 9,
                fontWeight: 900,
                fontSize: 12,
                boxShadow: "0 12px 28px rgba(15,59,116,0.16)",
                animation: attentionPillShouldPulse
                  ? "dashboardAttentionPillPulse 1.8s ease-in-out infinite"
                  : undefined,
                backdropFilter: "blur(12px)",
                pointerEvents: "auto",
                touchAction: "manipulation",
                WebkitTapHighlightColor: "transparent",
                appearance: "none",
                WebkitAppearance: "none",
                isolation: "isolate",
                overflow: "hidden",
              })}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 999,
                  background:
                    attentionDisplaySignal.stage === "persistent"
                      ? "#DC2626"
                      : attentionDisplaySignal.stage === "followup"
                      ? "#F59E0B"
                      : "#0B63D1",
                  flexShrink: 0,
                }}
              />
              <span
                style={{
                  display: "grid",
                  gap: 1,
                  textAlign: "left",
                  lineHeight: 1.15,
                }}
              >
                <span
                  style={{
                    fontSize: 10.5,
                    letterSpacing: 0.18,
                    textTransform: "uppercase",
                    opacity: 0.72,
                  }}
                >
                  Attention Guide
                </span>
                <span style={{ fontSize: 12 }}>{attentionStageLabel}</span>
              </span>
            </StableButton>
          )}
        </>
      ) : null}

      <div
        style={{
          maxWidth: 1180,
          margin: "0 auto",
          display: "grid",
          gridTemplateColumns: isPhone ? "repeat(2, minmax(0, 1fr))" : "1fr",
          gap: isPhone ? 8 : 18,
        }}
      >
        <DashboardCompactIdentityHero
              order={dashboardIdentityOrder}
              name={greetingName}
              avatarSrc={avatarSrc}
              initials={profileInitials}
              gsnId={visibleGsnId}
              membershipLabel={dashboardMembershipLabel}
              pipelineCreditBalance={pipelineCreditBalance}
              readings={[
                {
                  label: "Trust",
                  value: readableTrustStatus(openTrust.classText),
                  to: DASHBOARD_TARGETS.TRUST,
                },
                {
                  label: "Wider",
                  value: cciDisplayText(cci),
                  detail: "Cross-community signal",
                  to: DASHBOARD_TARGETS.CCI,
                },
                {
                  label: "TrustSlip",
                  value: trustSlipCode || trustSlipPendingValue,
                  detail: trustSlipCode ? "" : trustSlipPendingDetail,
                  to: trustSlipCode
                    ? `${DASHBOARD_TARGETS.TRUST_SLIP_VERIFY}?code=${encodeURIComponent(trustSlipCode)}`
                    : DASHBOARD_TARGETS.TRUST_SLIP_VERIFY,
                },
              ]}
              photoToolsOpen={passportPictureToolsOpen}
              avatarInputId={avatarInputId}
              fileInputRef={fileInputRef}
              onAvatarImageError={handleAvatarImageError}
              onAvatarSelected={onAvatarSelected}
              onTogglePhotoTools={(event) =>
                runDashboardUiMutation(event, () => {
                  setPictureToolsOpen(false);
                  setPassportPictureToolsOpen((open) => !open);
                })
              }
              onRemoveAvatar={removeAvatar}
              onMissingAvatar={explainMissingAvatarForRemoval}
              onOpenCard={(event) =>
                openDashboardRoute(
                  event,
                  `${DASHBOARD_TARGETS.CCI}?view=card&display=card-only`
                )
              }
              onOpenReading={openDashboardRoute}
              onPointerDown={consumeDashboardPointerEvent}
              onDisclosurePointerDown={stopDashboardPointerEvent}
          />
        {false ? (
        <section
          data-dashboard-passport-reference="gsn-trust-card"
          data-dashboard-neon-surface="identity"
          style={{
            ...pageCard(
              "radial-gradient(circle at 18% 0%, rgba(11,99,209,0.12) 0%, rgba(11,99,209,0) 34%), linear-gradient(180deg, #F4FAFF 0%, #EAF3FF 100%)"
            ),
            order: dashboardIdentityOrder,
            width: "100%",
            maxWidth: isPhone ? "100%" : 520,
            margin: "0 auto",
            padding: dashboardIdentityCompact ? 8 : isPhone ? 12 : 16,
            borderRadius: dashboardIdentityCompact ? 20 : isPhone ? 28 : 34,
            border: "1px solid rgba(255,255,255,0.82)",
            display: "grid",
            boxShadow: dashboardIdentityCompact
              ? "0 12px 28px rgba(10,24,49,0.08), inset 0 1px 0 rgba(255,255,255,0.94)"
              : "0 24px 54px rgba(10,24,49,0.12), inset 0 1px 0 rgba(255,255,255,0.94)",
            ...authenticatedStaticNeonFrame("cyanViolet", "soft"),
          }}
        >
          <div
            style={{
              position: "relative",
              order: 10,
              display: "grid",
              gridTemplateColumns: dashboardIdentityCompact
                ? "minmax(0, 1fr) 96px"
                : isPhone
                ? "minmax(0, 1fr) minmax(112px, 132px)"
                : "minmax(0, 1fr) 170px",
              gap: dashboardIdentityCompact ? 9 : isPhone ? 12 : 18,
              alignItems: "start",
              padding: dashboardIdentityCompact
                ? "10px 10px 5px"
                : isPhone
                ? "16px 14px 7px"
                : "22px 22px 9px",
              borderRadius: dashboardIdentityCompact
                ? "16px 16px 0 0"
                : isPhone
                ? "20px 20px 0 0"
                : "24px 24px 0 0",
              border: "1px solid rgba(16,37,59,0.08)",
              borderBottom: "0",
              background:
                "linear-gradient(180deg, rgba(255,255,255,0.99) 0%, rgba(248,251,255,0.98) 100%)",
              boxShadow:
                "0 18px 36px rgba(10,24,49,0.09), inset 0 1px 0 rgba(255,255,255,0.96)",
              overflow: "visible",
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  display: "flex",
                  gap: 8,
                  alignItems: "center",
                  color: DASHBOARD_BRAND.label,
                  fontSize: isPhone ? 9.5 : 11,
                  fontWeight: 1000,
                  letterSpacing: 0,
                  textTransform: "uppercase",
                }}
              >
                <GSNBrandMark width={isPhone ? 18 : 23} height={isPhone ? 23 : 29} />
                <span>Identity Passport</span>
              </div>
              <div
                style={{
                  marginTop: dashboardIdentityCompact ? 6 : isPhone ? 10 : 12,
                  color: DASHBOARD_BRAND.ink,
                  fontSize: dashboardIdentityCompact ? 20 : isPhone ? 30 : 39,
                  fontWeight: 1000,
                  lineHeight: dashboardIdentityCompact ? 1.05 : 1.02,
                  textWrap: "balance",
                  maxWidth: dashboardIdentityCompact ? 150 : isPhone ? 188 : 360,
                }}
              >
                <span style={{ display: "block" }}>Your trust</span>
                <span style={{ display: "block" }}>is the</span>
                <span
                  style={{
                    display: "block",
                    color: DASHBOARD_BRAND.goldText,
                  }}
                >
                  first currency
                </span>
              </div>
            </div>

            <div
              style={{
                marginTop: isPhone ? 9 : 12,
                borderRadius: 14,
                border: "1px solid rgba(11,99,209,0.12)",
                background: "linear-gradient(180deg, #F8FBFF 0%, #EEF6FF 100%)",
                padding: isPhone ? "9px 10px" : "10px 12px",
                ...helperText(),
                fontSize: isPhone ? 12 : 13,
              }}
            >
              This is a helpful suggestion, and you are always in control. Choose a step that feels right for you, then save it when you are ready. Already made progress elsewhere? Add a quick update so GSN can support your next step.
            </div>

            <div
              style={{
                alignSelf: "center",
                display: "grid",
                gap: isPhone ? 6 : 8,
                position: "relative",
                width: "100%",
                minWidth: 0,
                zIndex: 2,
              }}
            >
              <div
                style={{
                  width: "100%",
                  aspectRatio: isPhone ? "1.12 / 1" : "1.15 / 1",
                  borderRadius: isPhone ? 18 : 22,
                  border: "5px solid rgba(255,255,255,0.94)",
                  background:
                    "linear-gradient(180deg, rgba(235,244,255,0.96) 0%, rgba(218,232,248,0.96) 100%)",
                  boxShadow:
                    "0 18px 34px rgba(10,24,49,0.15), inset 0 1px 0 rgba(255,255,255,0.92)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  position: "relative",
                  overflow: "visible",
                }}
              >
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    borderRadius: isPhone ? 13 : 19,
                    overflow: "hidden",
                  }}
                >
                  {avatarSrc ? (
                    <img
                      src={avatarSrc}
                      alt="Profile"
                      onError={handleAvatarImageError}
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        objectPosition: "center 18%",
                        display: "block",
                      }}
                    />
                  ) : (
                    <span
                      style={{
                        width: "100%",
                        height: "100%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: DASHBOARD_BRAND.accentDeep,
                        fontSize: isPhone ? 24 : 42,
                        fontWeight: 1000,
                      }}
                    >
                      {profileInitials}
                    </span>
                  )}
                </div>

              </div>

              <PictureFrameToolsControl
                open={passportPictureToolsOpen}
                label="Frame tools"
                ariaLabel="Open passport picture frame tools"
                triggerContent={
                  <span
                    aria-hidden="true"
                    style={{
                      width: "100%",
                      minWidth: 0,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 7,
                      pointerEvents: "none",
                    }}
                  >
                    <span
                      style={{
                        width: 26,
                        height: 26,
                        minWidth: 26,
                        borderRadius: 8,
                        overflow: "hidden",
                        display: "grid",
                        placeItems: "center",
                        border: "1px solid rgba(11,99,209,0.18)",
                        background:
                          "linear-gradient(180deg, rgba(239,246,255,0.98) 0%, rgba(219,234,254,0.96) 100%)",
                        color: DASHBOARD_BRAND.accentDeep,
                        fontSize: 9.5,
                        fontWeight: 1000,
                        letterSpacing: 0.3,
                        boxSizing: "border-box",
                      }}
                    >
                      {avatarSrc ? (
                        <img
                          src={avatarSrc}
                          alt=""
                          onError={handleAvatarImageError}
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: "cover",
                            objectPosition: "center 16%",
                            display: "block",
                          }}
                        />
                      ) : (
                        profileInitials
                      )}
                    </span>
                    <span
                      style={{
                        minWidth: 0,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      Edit photo
                    </span>
                  </span>
                }
                onToggle={(event) =>
                  runDashboardUiMutation(event, () => {
                    setPictureToolsOpen(false);
                    setPassportPictureToolsOpen((open) => !open);
                  })
                }
                slotStyle={{
                  marginTop: isPhone ? -9 : -11,
                  marginLeft: 0,
                  height: isPhone ? 40 : 42,
                  minHeight: isPhone ? 40 : 42,
                  maxHeight: isPhone ? 40 : 42,
                  width: isPhone ? 108 : 116,
                  minWidth: isPhone ? 108 : 116,
                  maxWidth: isPhone ? 108 : 116,
                  display: "block",
                  flex: "0 0 auto",
                  justifySelf: "center",
                  zIndex: 240,
                }}
                buttonStyle={{
                  ...dashboardFillButton(subtleBtn(false)),
                  width: "100%",
                  minWidth: 0,
                  maxWidth: "100%",
                  height: isPhone ? 40 : 42,
                  minHeight: isPhone ? 40 : 42,
                  maxHeight: isPhone ? 40 : 42,
                  padding: isPhone ? "0 7px" : "0 8px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxSizing: "border-box",
                  borderRadius: 999,
                  fontSize: isPhone ? 11.5 : 12.5,
                  fontWeight: 1000,
                  lineHeight: 1,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  transition: "none",
                  background:
                    "linear-gradient(180deg, rgba(255,255,255,0.99) 0%, rgba(245,249,255,0.98) 100%)",
                  border: "1px solid rgba(16,37,59,0.08)",
                  boxShadow:
                    "0 12px 22px rgba(10,24,49,0.12), inset 0 1px 0 rgba(255,255,255,0.92)",
                }}
                railGap={8}
                railColumns="repeat(3, minmax(0, 1fr))"
                railMinWidth={isPhone ? 286 : 300}
                triggerHeight={isPhone ? 40 : 42}
                zIndex={3200}
                railStyle={{
                  gap: 8,
                  alignItems: "stretch",
                  borderRadius: 18,
                  padding: 8,
                  background:
                    "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(239,246,255,0.96) 100%)",
                  border: "1px solid rgba(11,99,209,0.12)",
                  boxShadow: "0 18px 30px rgba(10,24,49,0.16)",
                  transition: "none",
                }}
                actions={[
                  {
                    label: "Upload",
                    inputId: avatarInputId,
                    style: {
                      ...dashboardFillButton(subtleBtn(false)),
                      minHeight: isPhone ? 44 : 42,
                      height: isPhone ? 44 : 42,
                      maxHeight: isPhone ? 44 : 42,
                      padding: isPhone ? "9px 8px" : "8px 12px",
                      fontSize: isPhone ? 11 : 12,
                      lineHeight: 1,
                      whiteSpace: "nowrap",
                      transition: "none",
                    },
                  },
                  {
                    label: "Change",
                    inputId: avatarInputId,
                    style: {
                      ...dashboardFillButton(subtleBtn(false)),
                      minHeight: isPhone ? 44 : 42,
                      height: isPhone ? 44 : 42,
                      maxHeight: isPhone ? 44 : 42,
                      padding: isPhone ? "9px 8px" : "8px 12px",
                      fontSize: isPhone ? 11 : 12,
                      lineHeight: 1,
                      whiteSpace: "nowrap",
                      transition: "none",
                    },
                  },
                  {
                    label: "Remove",
                    disabled: !avatarSrc,
                    onDisabledClick: explainMissingAvatarForRemoval,
                    onClick: removeAvatar,
                    style: {
                      ...dashboardFillButton(subtleBtn(!avatarSrc)),
                      minHeight: isPhone ? 44 : 42,
                      height: isPhone ? 44 : 42,
                      maxHeight: isPhone ? 44 : 42,
                      padding: isPhone ? "9px 8px" : "8px 12px",
                      fontSize: isPhone ? 11 : 12,
                      lineHeight: 1,
                      whiteSpace: "nowrap",
                      transition: "none",
                    },
                  },
                ]}
              />

              <input
                id={avatarInputId}
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={onAvatarSelected}
                style={{
                  position: "absolute",
                  width: 1,
                  height: 1,
                  opacity: 0,
                  overflow: "hidden",
                  pointerEvents: "none",
                }}
              />
            </div>
          </div>

          <div
            aria-label="GSN Global Support Network connector"
            style={{
              order: 15,
              display: "grid",
              gridTemplateColumns: "minmax(64px, 1fr) auto minmax(64px, 1fr)",
              alignItems: "center",
              gap: 0,
              padding: isPhone ? "6px 8px 9px" : "7px 14px 11px",
              background:
                "linear-gradient(180deg, rgba(255,255,255,0.99) 0%, rgba(248,251,255,0.98) 100%)",
              borderLeft: "1px solid rgba(16,37,59,0.08)",
              borderRight: "1px solid rgba(16,37,59,0.08)",
              borderBottom: "1px solid rgba(16,37,59,0.06)",
              position: "relative",
              overflow: "hidden",
            }}
          >
            <span
              aria-hidden="true"
              style={{
                display: "block",
                minWidth: 0,
                height: isPhone ? 38 : 44,
                marginRight: isPhone ? -7 : -10,
              }}
            >
              <svg
                width="100%"
                height={isPhone ? 38 : 44}
                viewBox="0 0 132 44"
                role="presentation"
                focusable="false"
                style={{ display: "block", overflow: "visible" }}
              >
                <defs>
                  <linearGradient id="passport-chain-left" x1="0" x2="1" y1="0" y2="0">
                    <stop offset="0" stopColor="#FDF3C6" stopOpacity="0.2" />
                    <stop offset="0.45" stopColor="#D7AC45" stopOpacity="0.9" />
                    <stop offset="1" stopColor="#C99A27" stopOpacity="0.62" />
                  </linearGradient>
                  <filter id="passport-chain-glow-left" x="-30%" y="-50%" width="160%" height="200%">
                    <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#916713" floodOpacity="0.14" />
                  </filter>
                </defs>
                <path
                  d="M4 23 C17 12 23 13 32 22"
                  fill="none"
                  stroke="url(#passport-chain-left)"
                  strokeWidth="9"
                  strokeLinecap="round"
                  opacity="0.9"
                  filter="url(#passport-chain-glow-left)"
                />
                <g
                  fill="none"
                  stroke="#D6AA45"
                  strokeLinecap="round"
                  strokeWidth="3.1"
                  filter="url(#passport-chain-glow-left)"
                >
                  <ellipse cx="36" cy="22" rx="16" ry="9" transform="rotate(-5 36 22)" />
                  <ellipse cx="58" cy="22" rx="16" ry="9" transform="rotate(7 58 22)" />
                  <ellipse cx="80" cy="22" rx="16" ry="9" transform="rotate(-6 80 22)" />
                </g>
                <path
                  d="M92 22 H132"
                  fill="none"
                  stroke="#D6AA45"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  opacity="0.72"
                />
              </svg>
            </span>
            <span
              style={{
                display: "grid",
                justifyItems: "center",
                gap: 2,
                minWidth: isPhone ? 92 : 110,
                position: "relative",
                zIndex: 2,
              }}
            >
              <span
                style={{
                  display: "inline-flex",
                  minHeight: isPhone ? 40 : 46,
                  minWidth: isPhone ? 82 : 100,
                  alignItems: "center",
                  justifyContent: "center",
                  padding: isPhone ? "5px 16px" : "6px 22px",
                  borderRadius: 999,
                  background:
                    "radial-gradient(circle at 32% 18%, rgba(255,255,255,0.98) 0%, rgba(255,247,218,0.96) 22%, rgba(238,194,79,0.98) 58%, rgba(211,153,38,0.97) 100%)",
                  border: "1px solid rgba(145,103,19,0.38)",
                  color: "#3B2400",
                  fontSize: isPhone ? 18 : 21,
                  fontWeight: 1000,
                  letterSpacing: 0,
                  boxShadow:
                    "0 12px 22px rgba(145,103,19,0.16), 0 0 0 3px rgba(255,255,255,0.72), inset 0 1px 0 rgba(255,255,255,0.9), inset 0 -2px 0 rgba(145,103,19,0.16)",
                }}
              >
                GSN
              </span>
              <span
                style={{
                  color: "rgba(53,81,107,0.7)",
                  fontSize: isPhone ? 7.4 : 8.5,
                  fontWeight: 850,
                  lineHeight: 1.1,
                  whiteSpace: "nowrap",
                }}
              >
                Global Support Network
              </span>
            </span>
            <span
              aria-hidden="true"
              style={{
                display: "block",
                minWidth: 0,
                height: isPhone ? 38 : 44,
                marginLeft: isPhone ? -7 : -10,
              }}
            >
              <svg
                width="100%"
                height={isPhone ? 38 : 44}
                viewBox="0 0 132 44"
                role="presentation"
                focusable="false"
                style={{ display: "block", overflow: "visible" }}
              >
                <defs>
                  <linearGradient id="passport-chain-right" x1="0" x2="1" y1="0" y2="0">
                    <stop offset="0" stopColor="#C99A27" stopOpacity="0.62" />
                    <stop offset="0.55" stopColor="#D7AC45" stopOpacity="0.9" />
                    <stop offset="1" stopColor="#FDF3C6" stopOpacity="0.2" />
                  </linearGradient>
                  <filter id="passport-chain-glow-right" x="-30%" y="-50%" width="160%" height="200%">
                    <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#916713" floodOpacity="0.14" />
                  </filter>
                </defs>
                <path
                  d="M0 22 H40"
                  fill="none"
                  stroke="#D6AA45"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  opacity="0.72"
                />
                <g
                  fill="none"
                  stroke="#D6AA45"
                  strokeLinecap="round"
                  strokeWidth="3.1"
                  filter="url(#passport-chain-glow-right)"
                >
                  <ellipse cx="50" cy="22" rx="16" ry="9" transform="rotate(6 50 22)" />
                  <ellipse cx="72" cy="22" rx="16" ry="9" transform="rotate(-7 72 22)" />
                  <ellipse cx="94" cy="22" rx="16" ry="9" transform="rotate(5 94 22)" />
                </g>
                <path
                  d="M98 22 C107 13 115 12 130 23"
                  fill="none"
                  stroke="url(#passport-chain-right)"
                  strokeWidth="9"
                  strokeLinecap="round"
                  opacity="0.9"
                  filter="url(#passport-chain-glow-right)"
                />
              </svg>
            </span>
          </div>

          {pipelineCreditBalance !== null ? (
            <div
              data-debug-id="dashboard.identity.pipeline-credit-balance"
              style={{
                order: 18,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                padding: "10px 16px",
                borderLeft: "1px solid rgba(16,37,59,0.08)",
                borderRight: "1px solid rgba(16,37,59,0.08)",
                borderBottom: "1px solid rgba(16,37,59,0.08)",
                background: "linear-gradient(90deg, #EEF6FF 0%, #FFF8E7 100%)",
              }}
            >
              <span style={{ color: "#52677C", fontSize: 12, fontWeight: 900 }}>
                Your Pipeline Credits
              </span>
              <span style={{ color: "#0B4F86", fontSize: 15, fontWeight: 1000 }}>
                {pipelineCreditBalance}
              </span>
            </div>
          ) : null}

          <div
            style={{
              marginTop: 0,
              order: 20,
              display: "grid",
              gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
              minHeight: isPhone ? 104 : 116,
              alignItems: "stretch",
              borderRadius: 0,
              border: "1px solid rgba(15,59,116,0.10)",
              borderTop: "0",
              background:
                "radial-gradient(circle at 50% 0%, rgba(214,170,69,0.08) 0%, rgba(214,170,69,0) 42%), linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(248,251,255,0.95) 100%)",
              boxShadow:
                "0 14px 26px rgba(10,24,49,0.07), inset 0 1px 0 rgba(255,255,255,0.92)",
              overflow: "hidden",
              position: "relative",
            }}
          >
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                left: "16%",
                right: "16%",
                top: isPhone ? 29 : 34,
                height: 1,
                background:
                  "linear-gradient(90deg, rgba(214,170,69,0), rgba(214,170,69,0.62) 18%, rgba(214,170,69,0.62) 82%, rgba(214,170,69,0))",
                zIndex: 0,
              }}
            />
            {[33.333, 66.666].map((left) => (
              <span
                aria-hidden="true"
                key={left}
                style={{
                  position: "absolute",
                  left: `${left}%`,
                  top: isPhone ? 24 : 29,
                  width: isPhone ? 11 : 13,
                  height: isPhone ? 11 : 13,
                  borderRadius: 999,
                  transform: "translateX(-50%)",
                  background:
                    "radial-gradient(circle at 38% 35%, #FFFFFF 0%, #F6E7B3 35%, #D6AA45 100%)",
                  border: "1px solid rgba(201,154,39,0.46)",
                  boxShadow:
                    "0 4px 8px rgba(145,103,19,0.10), inset 0 1px 0 rgba(255,255,255,0.9)",
                  zIndex: 1,
                }}
              />
            ))}
            {[
              {
                icon: "eye" as const,
                label: "Visible",
              },
              {
                icon: "briefcase" as const,
                label: "Portable",
              },
              {
                icon: "check" as const,
                label: "Usable",
              },
            ].map((item, index) => {
              const helper =
                item.label === "Visible"
                  ? "Verifiable identity you can see"
                  : item.label === "Portable"
                  ? "Your identity, anytime, anywhere"
                  : "Accepted with evidence where it matters";

              return (
                <div
                  data-debug-id={`dashboard.passport-feature.${item.label.toLowerCase()}.status`}
                  data-dashboard-passport-feature-status="true"
                  key={item.label}
                  aria-label={`${item.label}: Trust Passport status`}
                  onClick={(event) => event.stopPropagation()}
                  onMouseDown={(event) => event.stopPropagation()}
                  onPointerDown={(event) => event.stopPropagation()}
                  style={dashboardStableActionFrame({
                    display: "grid",
                    gridTemplateRows: "auto auto 1fr",
                    alignItems: "start",
                    justifyItems: "center",
                    gap: isPhone ? 4 : 6,
                    minWidth: 0,
                    padding: isPhone ? "13px 6px 11px" : "15px 10px 13px",
                    borderLeft:
                      index === 0 ? "0" : "1px solid rgba(15,59,116,0.10)",
                    color: "#173654",
                    textAlign: "center",
                    lineHeight: 1,
                    position: "relative",
                    zIndex: 2,
                    cursor: "default",
                  })}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      width: isPhone ? 34 : 40,
                      height: isPhone ? 34 : 40,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      borderRadius: 999,
                      background:
                        "linear-gradient(180deg, rgba(255,255,255,0.99) 0%, rgba(240,247,255,0.95) 100%)",
                      border: "1px solid rgba(16,37,59,0.08)",
                      boxShadow:
                        "0 10px 18px rgba(10,24,49,0.08), 0 0 0 4px rgba(255,255,255,0.86), 0 0 0 5px rgba(214,170,69,0.12), inset 0 1px 0 rgba(255,255,255,0.94)",
                      color: "#0D3A63",
                      lineHeight: 1,
                    }}
                  >
                    <DashboardPassportFeatureIcon
                      name={item.icon}
                      size={isPhone ? 24 : 28}
                    />
                  </span>
                  <span
                    style={{
                      color: DASHBOARD_BRAND.ink,
                      fontSize: isPhone ? 12 : 14,
                      fontWeight: 1000,
                      lineHeight: 1.05,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {item.label}
                  </span>
                  <span
                    style={{
                      color: DASHBOARD_BRAND.helper,
                      fontSize: isPhone ? 9.4 : 11,
                      fontWeight: 750,
                      lineHeight: 1.22,
                      maxWidth: isPhone ? 106 : 126,
                      overflowWrap: "break-word",
                    }}
                  >
                    {helper}
                  </span>
                </div>
              );
            })}
          </div>

          <div
            style={{
              marginTop: 0,
              order: 30,
              display: "grid",
              gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
              background:
                "radial-gradient(circle at 14% 0%, rgba(214,170,69,0.18) 0%, rgba(214,170,69,0) 34%), radial-gradient(circle at 92% 18%, rgba(11,99,209,0.12) 0%, rgba(11,99,209,0) 35%), linear-gradient(180deg, rgba(253,254,255,0.99) 0%, rgba(238,246,255,0.97) 100%)",
              border: "1px solid rgba(15,59,116,0.11)",
              borderTop: "0",
              borderRadius: 0,
              overflow: "hidden",
              boxShadow:
                "0 14px 24px rgba(10,24,49,0.07), inset 0 1px 0 rgba(255,255,255,0.82)",
              position: "relative",
            }}
          >
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: 0,
                height: 2,
                background:
                  "linear-gradient(90deg, rgba(214,170,69,0), rgba(214,170,69,0.42), rgba(214,170,69,0))",
                zIndex: 0,
              }}
            />
            {[
              {
                label: "Trust",
                value: readableTrustStatus(openTrust.classText),
                detail: "",
                strength: dashboardPassportSignalStrength(openTrust.classText),
                to: DASHBOARD_TARGETS.TRUST,
              },
              {
                label: "Wider",
                value: cciDisplayText(cci),
                detail: "Cross-community signal",
                strength: dashboardPassportSignalStrength(cci.classText),
                to: DASHBOARD_TARGETS.CCI,
              },
              {
                label: "TrustSlip",
                value: trustSlipCode || "Not issued yet",
                displayValue: trustSlipCode || trustSlipPendingValue,
                detail: trustSlipCode ? "" : trustSlipPendingDetail,
                strength: 0,
                to: trustSlipCode
                  ? `${DASHBOARD_TARGETS.TRUST_SLIP_VERIFY}?code=${encodeURIComponent(trustSlipCode)}`
                  : DASHBOARD_TARGETS.TRUST_SLIP_VERIFY,
              },
            ].map((item, index) => (
              <StableButton
                debugId={`dashboard.passport-signal.${item.label.toLowerCase()}`}
                key={item.label}
                type="button"
                onClick={(event) => openDashboardRoute(event, item.to)}
                onPointerDown={consumeDashboardPointerEvent}
                style={dashboardStableActionFrame({
                  minWidth: 0,
                  minHeight: isPhone ? 102 : 122,
                  display: "grid",
                  gridTemplateRows: "auto auto auto 1fr",
                  gap: isPhone ? 4 : 6,
                  alignItems: "start",
                  justifyItems: "center",
                  padding: isPhone ? "13px 4px 10px" : "16px 12px 13px",
                  border: "1px solid rgba(255,255,255,0.48)",
                  borderLeft:
                    index === 0 ? "0" : "1px solid rgba(15,59,116,0.10)",
                  borderTop: "0",
                  borderBottom: "0",
                  background:
                    "linear-gradient(180deg, rgba(255,255,255,0.52) 0%, rgba(247,251,255,0.22) 100%)",
                  color: DASHBOARD_BRAND.ink,
                  cursor: "pointer",
                  textAlign: "center",
                  position: "relative",
                  zIndex: 1,
                })}
              >
                <DashboardSignalIcon
                  name={dashboardActionSignal(item.label)}
                  size={isPhone ? 25 : 30}
                  strokeWidth={2.4}
                />
                <span
                  style={{
                    color: DASHBOARD_BRAND.ink,
                    fontSize: isPhone ? 13.8 : 17,
                    fontWeight: 1000,
                    lineHeight: 1.05,
                    whiteSpace: "nowrap",
                  }}
                >
                  {item.label}
                </span>
                <span
                  style={{
                    color: DASHBOARD_BRAND.goldText,
                    fontSize:
                      item.label === "TrustSlip"
                        ? isPhone
                          ? 11.6
                          : 15
                        : isPhone
                        ? 11.8
                        : 14,
                    fontWeight: 1000,
                    lineHeight: 1.08,
                    overflowWrap: "anywhere",
                    wordBreak: "break-word",
                    maxWidth: "100%",
                  }}
                >
                  {(item as any).displayValue || item.value}
                </span>
                {item.detail ? (
                  <span
                    style={{
                      color: DASHBOARD_BRAND.label,
                      fontSize: isPhone ? 8.8 : 11,
                      fontWeight: 800,
                      lineHeight: 1.12,
                      maxWidth: "100%",
                      overflowWrap: "break-word",
                    }}
                  >
                    {item.detail}
                  </span>
                ) : (
                  <span
                    aria-hidden="true"
                    style={{
                      minHeight: isPhone ? 11 : 13,
                      display: "block",
                    }}
                  />
                )}
                {item.strength > 0 ? (
                  <span
                    aria-hidden="true"
                    style={{
                      alignSelf: "end",
                      display: "grid",
                      gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
                      gap: isPhone ? 3 : 4,
                      width: "72%",
                      minHeight: 5,
                    }}
                  >
                    {Array.from({ length: 5 }).map((_, barIndex) => (
                      <span
                        key={barIndex}
                        style={{
                          height: isPhone ? 4 : 5,
                          borderRadius: 999,
                          background:
                            barIndex < item.strength
                              ? DASHBOARD_BRAND.goldText
                              : "rgba(15,59,116,0.14)",
                        }}
                      />
                    ))}
                  </span>
                ) : (
                  <span aria-hidden="true" />
                )}
              </StableButton>
            ))}
          </div>

          <StableButton
            debugId="dashboard.passport-gsn-id-card"
            type="button"
            aria-label="Open your GSN ID Card"
            onClick={(event) =>
              openDashboardRoute(
                event,
                `${DASHBOARD_TARGETS.CCI}?view=card&display=card-only`
              )
            }
            onPointerDown={consumeDashboardPointerEvent}
            style={{
              marginTop: 0,
              order: 40,
              width: "100%",
              minHeight: isPhone ? 142 : 156,
              display: "grid",
              gridTemplateColumns: isPhone
                ? "52px minmax(0, 1fr)"
                : "66px minmax(0, 1fr)",
              gridTemplateRows: "auto auto",
              gap: isPhone ? "8px 10px" : "10px 14px",
              alignItems: "center",
              padding: isPhone ? "13px 12px" : "16px 18px",
              borderRadius: isPhone ? "0 0 18px 18px" : "0 0 22px 22px",
              background:
                "radial-gradient(circle at 94% 18%, rgba(201,154,39,0.08) 0%, rgba(201,154,39,0) 30%), linear-gradient(180deg, rgba(255,255,255,0.99) 0%, rgba(248,251,255,0.98) 100%)",
              border: "1px solid rgba(16,37,59,0.14)",
              borderTop: "0",
              boxShadow:
                "0 18px 30px rgba(10,24,49,0.12), inset 0 1px 0 rgba(255,255,255,0.96)",
              color: DASHBOARD_BRAND.ink,
              textAlign: "left",
              overflow: "hidden",
              boxSizing: "border-box",
              overflowAnchor: "none",
              transition: "none",
              position: "relative",
              cursor: "pointer",
              font: "inherit",
            }}
          >
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                right: isPhone ? -10 : 8,
                top: isPhone ? 28 : 24,
                width: isPhone ? 96 : 122,
                height: isPhone ? 96 : 122,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                opacity: 0.07,
                transform: "rotate(-8deg)",
                pointerEvents: "none",
              }}
            >
              <GSNBrandMark width={isPhone ? 70 : 90} height={isPhone ? 86 : 110} />
            </span>

            <span
              aria-hidden="true"
              style={{
                width: isPhone ? 46 : 58,
                height: isPhone ? 46 : 58,
                borderRadius: 999,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                justifySelf: "center",
                background:
                  "radial-gradient(circle at 30% 24%, rgba(255,255,255,0.96) 0%, rgba(255,239,177,0.94) 18%, rgba(211,161,48,0.96) 44%, rgba(13,49,84,0.98) 72%, rgba(7,21,38,0.99) 100%)",
                border: "2px solid rgba(245,215,123,0.72)",
                boxShadow:
                  "0 14px 24px rgba(10,24,49,0.18), inset 0 2px 0 rgba(255,255,255,0.66), inset 0 0 0 4px rgba(6,24,39,0.12), inset 0 -4px 10px rgba(56,33,0,0.24)",
                color: "#F6D77A",
                zIndex: 1,
              }}
            >
              <svg
                width={isPhone ? 42 : 54}
                height={isPhone ? 42 : 54}
                viewBox="0 0 64 64"
                role="presentation"
                focusable="false"
                style={{
                  display: "block",
                  filter: "drop-shadow(0 2px 2px rgba(0,0,0,0.2))",
                }}
              >
                <circle cx="32" cy="32" r="29" fill="rgba(7,21,38,0.82)" />
                <circle cx="32" cy="32" r="25" fill="rgba(13,49,84,0.72)" stroke="#F8E7A3" strokeWidth="1.2" />
                <path
                  d="M19 43 C11 34 13 21 24 14"
                  fill="none"
                  stroke="#F8E7A3"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M45 43 C53 34 51 21 40 14"
                  fill="none"
                  stroke="#F8E7A3"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                {[0, 1, 2, 3].map((leaf) => (
                  <g key={`left-${leaf}`} transform={`translate(${17 + leaf * 2.2} ${38 - leaf * 5.2}) rotate(${-42 + leaf * 8})`}>
                    <ellipse cx="0" cy="0" rx="2.1" ry="4.2" fill="#F8E7A3" opacity="0.9" />
                  </g>
                ))}
                {[0, 1, 2, 3].map((leaf) => (
                  <g key={`right-${leaf}`} transform={`translate(${47 - leaf * 2.2} ${38 - leaf * 5.2}) rotate(${42 - leaf * 8})`}>
                    <ellipse cx="0" cy="0" rx="2.1" ry="4.2" fill="#F8E7A3" opacity="0.9" />
                  </g>
                ))}
                <text
                  x="32"
                  y="38"
                  textAnchor="middle"
                  fill="#F8E7A3"
                  fontSize="16"
                  fontWeight="1000"
                  fontFamily="ui-sans-serif, system-ui, sans-serif"
                >
                  GSN
                </text>
                <circle cx="32" cy="17" r="1.8" fill="#F8E7A3" />
                <circle cx="26" cy="19" r="1.2" fill="#F8E7A3" opacity="0.86" />
                <circle cx="38" cy="19" r="1.2" fill="#F8E7A3" opacity="0.86" />
              </svg>
            </span>

            <span
              style={{
                display: "grid",
                gap: isPhone ? 4 : 5,
                alignContent: "center",
                minWidth: 0,
                justifyItems: "start",
                textAlign: "left",
                zIndex: 1,
              }}
            >
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  color: DASHBOARD_BRAND.ink,
                  fontSize: isPhone ? 18 : 24,
                  fontWeight: 1000,
                  lineHeight: 1.05,
                  overflowWrap: "break-word",
                }}
              >
                <span>GSN ID Card</span>
                <DashboardSignalIcon name="trust" size={isPhone ? 14 : 16} strokeWidth={2.2} />
              </span>
              <span
                style={{
                  color: DASHBOARD_BRAND.label,
                  fontSize: isPhone ? 11 : 13,
                  fontWeight: 800,
                  lineHeight: 1.24,
                  maxWidth: isPhone ? 210 : 360,
                }}
              >
                Open your official GSN identity card
              </span>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  color: DASHBOARD_BRAND.accentDeep,
                  fontSize: isPhone ? 10 : 11.5,
                  fontWeight: 1000,
                  lineHeight: 1.1,
                }}
              >
                Open card <span aria-hidden="true">&gt;</span>
              </span>
            </span>

            <span
              style={{
                gridColumn: "1 / -1",
                display: "grid",
                gap: isPhone ? 7 : 8,
                alignContent: "center",
                justifyItems: "stretch",
                minWidth: 0,
                textAlign: "center",
                zIndex: 1,
              }}
            >
              <span
                style={{
                  color: DASHBOARD_BRAND.ink,
                  display: "block",
                  width: "100%",
                  padding: isPhone ? "9px 8px" : "10px 12px",
                  borderRadius: 11,
                  border: "1px solid rgba(201,154,39,0.5)",
                  background:
                    "linear-gradient(180deg, rgba(255,253,247,0.99) 0%, rgba(255,255,255,0.97) 100%)",
                  boxShadow:
                    "inset 0 1px 0 rgba(255,255,255,0.96), 0 8px 14px rgba(10,24,49,0.05), 0 0 0 3px rgba(214,170,69,0.06)",
                  fontFamily:
                    'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
                  fontSize: isPhone ? 15 : 18,
                  fontWeight: 1000,
                  lineHeight: 1.18,
                  letterSpacing: 0,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  boxSizing: "border-box",
                }}
              >
                {globalIdParts ? (
                  <span>{passportGlobalIdDisplay}</span>
                ) : (
                  <span>{passportGlobalIdDisplay}</span>
                )}
              </span>
              <span
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  color: DASHBOARD_BRAND.helper,
                  fontSize: isPhone ? 10 : 11.5,
                  fontWeight: 850,
                  lineHeight: 1.2,
                  textAlign: "left",
                  flexWrap: "wrap",
                }}
              >
                <span>Issued by GSN</span>
                <span>
                  Status:{" "}
                  <span style={{ color: gmfnId ? "#047857" : "#8A651E" }}>
                    {gmfnId ? "Active" : "Not issued yet"}
                  </span>
                </span>
              </span>
            </span>
          </StableButton>
        </section>
        ) : null}

      <section
        style={{
          ...pageCard(DASHBOARD_BRAND.heroField),
          display: "none",
          padding: isPhone ? 10 : isCompact ? 16 : 18,
          border: "1px solid rgba(255,255,255,0.14)",
          boxShadow:
            "0 28px 60px rgba(7,16,28,0.14), inset 0 1px 0 rgba(255,255,255,0.08)",
        }}
      >
        <div
          style={{
            ...innerCard(
              "linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.05) 100%)"
            ),
            border: "1px solid rgba(255,255,255,0.14)",
            boxShadow:
              "0 20px 42px rgba(7,16,28,0.16), inset 0 1px 0 rgba(255,255,255,0.12)",
            padding: isPhone ? 9 : isCompact ? 14 : 16,
            borderRadius: isPhone ? 20 : 28,
            backdropFilter: "blur(14px)",
          }}
        >
          <div
              style={{
                ...softCard(
                  "radial-gradient(circle at 12% 16%, rgba(243,208,106,0.30) 0%, rgba(243,208,106,0) 32%), radial-gradient(circle at 92% 20%, rgba(11,99,209,0.20) 0%, rgba(11,99,209,0) 34%), linear-gradient(135deg, rgba(252,254,255,0.98) 0%, rgba(235,244,255,0.96) 42%, rgba(218,232,248,0.94) 100%)"
                ),
                border: "1px solid rgba(255,255,255,0.62)",
                boxShadow:
                  "0 24px 50px rgba(5,16,38,0.20), inset 0 1px 0 rgba(255,255,255,0.92), inset 0 -1px 0 rgba(11,99,209,0.08)",
              color: DASHBOARD_BRAND.ink,
              padding: isPhone ? 7 : isCompact ? 14 : 16,
              borderRadius: isPhone ? 14 : 24,
            }}
          >
            <div
              style={{
                position: "relative",
                display: "grid",
                gridTemplateColumns: isPhone
                  ? "minmax(0, 1fr)"
                  : undefined,
                gap: isPhone ? 5 : 8,
                alignItems: isPhone ? "center" : undefined,
                justifyItems: "center",
                marginBottom: isPhone ? 0 : 6,
                minHeight: isPhone ? 78 : isCompact ? 56 : 60,
              }}
            >
              <div
                style={{
                  textAlign: "center",
                  fontSize: isPhone ? 17 : isCompact ? 24 : 31,
                  fontWeight: 900,
                  lineHeight: isPhone ? 1.05 : 1.04,
                  padding: isPhone ? 0 : "0 44px",
                  color: DASHBOARD_BRAND.ink,
                  overflowWrap: "normal",
                  wordBreak: "normal",
                  hyphens: "none",
                  textWrap: "balance",
                }}
              >
                {isPhone ? (
                  <span
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 5,
                      justifyItems: "center",
                      alignItems: "center",
                      width: "100%",
                    }}
                  >
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 7,
                        color: DASHBOARD_BRAND.ink,
                        letterSpacing: 0.1,
                        textShadow: "0 1px 0 rgba(255,255,255,0.62)",
                        maxWidth: "100%",
                      }}
                    >
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          width: 28,
                          height: 28,
                          flex: "0 0 auto",
                          borderRadius: 999,
                          background:
                            "radial-gradient(circle at 30% 22%, rgba(255,255,255,0.96) 0%, rgba(255,255,255,0.58) 36%, rgba(224,237,252,0.46) 100%)",
                          border: "1px solid rgba(255,255,255,0.70)",
                          boxShadow:
                            "0 12px 20px rgba(10,24,49,0.14), inset 0 1px 0 rgba(255,255,255,0.96)",
                          overflow: "hidden",
                        }}
                      >
                        <GSNBrandMark width={15} height={19} />
                      </span>
                      <span
                        style={{
                          display: "inline-block",
                          maxWidth: 210,
                          fontSize: 18,
                          lineHeight: 1.06,
                          textAlign: "left",
                          textWrap: "balance",
                        }}
                      >
                        Trust is{" "}
                        <span style={{ color: DASHBOARD_BRAND.goldText }}>
                          the first currency
                        </span>
                      </span>
                    </span>
                    <span
                      style={{
                        display: "grid",
                        justifyItems: "center",
                        gap: 4,
                        width: "100%",
                        maxWidth: "100%",
                      }}
                    >
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          minHeight: 17,
                          padding: "2px 8px",
                          borderRadius: 999,
                          background:
                            "linear-gradient(180deg, rgba(255,249,225,0.98) 0%, rgba(239,207,113,0.92) 100%)",
                          border: "1px solid rgba(145,103,19,0.22)",
                          color: "#6B4300",
                          fontSize: 8.5,
                          letterSpacing: 0.7,
                          textTransform: "uppercase",
                          boxShadow:
                            "inset 0 1px 0 rgba(255,255,255,0.88), 0 8px 14px rgba(145,103,19,0.10)",
                        }}
                      >
                        GSN
                      </span>
                      <span
                        style={{
                          color: "rgba(16,37,59,0.58)",
                          display: "inline-block",
                          maxWidth: "100%",
                          padding: "0 8px",
                          fontSize: 10.2,
                          fontWeight: 850,
                          letterSpacing: 0.16,
                          lineHeight: 1.15,
                          whiteSpace: "normal",
                          textAlign: "center",
                          textWrap: "balance",
                        }}
                      >
                        Visible. Portable. Usable.
                      </span>
                    </span>
                  </span>
                ) : (
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 12,
                      flexWrap: "wrap",
                    }}
                  >
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        width: isCompact ? 42 : 50,
                        height: isCompact ? 42 : 50,
                        borderRadius: 999,
                        background:
                          "radial-gradient(circle at 30% 22%, rgba(255,255,255,0.98) 0%, rgba(255,255,255,0.62) 38%, rgba(224,237,252,0.48) 100%)",
                        border: "1px solid rgba(255,255,255,0.70)",
                        boxShadow:
                          "0 16px 28px rgba(10,24,49,0.14), inset 0 1px 0 rgba(255,255,255,0.96)",
                        overflow: "hidden",
                      }}
                    >
                      <GSNBrandMark
                        width={isCompact ? 22 : 27}
                        height={isCompact ? 27 : 33}
                      />
                    </span>
                    <span>Trust is the first currency</span>
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        minHeight: 26,
                        padding: "3px 10px",
                        borderRadius: 999,
                        background:
                          "linear-gradient(180deg, rgba(255,249,225,0.98) 0%, rgba(239,207,113,0.92) 100%)",
                        border: "1px solid rgba(145,103,19,0.22)",
                        color: "#6B4300",
                        fontSize: isCompact ? 11 : 12,
                        fontWeight: 1000,
                        letterSpacing: 1,
                        textTransform: "uppercase",
                        boxShadow:
                          "inset 0 1px 0 rgba(255,255,255,0.88), 0 10px 18px rgba(145,103,19,0.12)",
                      }}
                    >
                      GSN
                    </span>
                  </span>
                )}
              </div>

              <div
                style={{
                  gridColumn: isPhone ? "1 / -1" : undefined,
                  display: isPhone ? "none" : undefined,
                  textAlign: isPhone ? "left" : "center",
                  fontSize: isPhone ? 12.5 : isCompact ? 13 : 14.5,
                  lineHeight: isPhone ? 1.45 : 1.68,
                  color: "rgba(16,37,59,0.88)",
                  maxWidth: 760,
                  padding: isPhone ? "0 2px" : "0 18px",
                }}
              >
                GSN makes it visible, portable, and usable before trade,
                support, or decision.
              </div>

              <div
                style={{
                  gridColumn: isPhone ? "3" : undefined,
                  gridRow: isPhone ? "1" : undefined,
                  display: "none",
                  alignItems: "center",
                  justifyContent: "center",
                  justifySelf: isPhone ? "end" : "center",
                  alignSelf: "center",
                  minHeight: isPhone ? 36 : isCompact ? 40 : 44,
                  minWidth: isPhone ? 36 : undefined,
                  padding: isPhone ? 0 : isCompact ? "0 18px" : "0 22px",
                  borderRadius: 999,
                  background:
                    isPhone
                      ? "linear-gradient(180deg, rgba(255,255,255,0.62) 0%, rgba(233,240,250,0.32) 100%)"
                      : "linear-gradient(180deg, rgba(255,255,255,0.50) 0%, rgba(233,240,250,0.18) 100%)",
                  border: "1px solid rgba(255,255,255,0.42)",
                  boxShadow:
                    isPhone
                      ? "0 8px 16px rgba(10,24,49,0.10), inset 0 1px 0 rgba(255,255,255,0.78)"
                      : "0 18px 36px rgba(10,24,49,0.12), inset 0 1px 0 rgba(255,255,255,0.78)",
                  color: DASHBOARD_BRAND.goldText,
                  fontSize: isPhone ? 11 : isCompact ? 18 : 20,
                  fontWeight: 1000,
                  letterSpacing: isPhone ? 0.8 : 4.2,
                  textTransform: "uppercase",
                }}
              >
                GSN
              </div>
            </div>
          </div>

          <div
            style={{
              marginTop: isPhone ? 8 : 18,
              display: "grid",
              gridTemplateColumns: isCompact
                ? "1fr"
                : "220px minmax(0, 1fr)",
              gap: isPhone ? 10 : 16,
              alignItems: "start",
            }}
          >
            <div
              style={{
                ...innerCard(
                  "radial-gradient(circle at 18% 12%, rgba(243,208,106,0.20) 0%, rgba(243,208,106,0) 34%), radial-gradient(circle at 90% 16%, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0) 30%), linear-gradient(180deg, rgba(245,250,255,0.18) 0%, rgba(34,78,118,0.32) 48%, rgba(10,31,51,0.48) 100%)"
                ),
                border: "1px solid rgba(255,255,255,0.22)",
                boxShadow:
                  "0 20px 40px rgba(2,12,27,0.18), inset 0 1px 0 rgba(255,255,255,0.18)",
                padding: isPhone ? 5 : isCompact ? 10 : 12,
                position: "relative",
                zIndex: 5,
              }}
            >
              <div
                style={{
                  width: "100%",
                  maxWidth: isPhone ? "100%" : isCompact ? 300 : 320,
                  margin: "0 auto",
                  borderRadius: isPhone ? 20 : 28,
                  padding: isPhone ? 3 : 6,
                  border: "1px solid rgba(255,255,255,0.24)",
                  background:
                    "radial-gradient(circle at 18% 12%, rgba(255,255,255,0.20) 0%, rgba(255,255,255,0) 34%), radial-gradient(circle at 82% 10%, rgba(243,208,106,0.18) 0%, rgba(243,208,106,0) 32%), linear-gradient(180deg, rgba(18,48,77,0.92) 0%, rgba(21,63,98,0.88) 54%, rgba(236,244,252,0.24) 100%)",
                  boxShadow:
                    "0 22px 48px rgba(2,12,27,0.26), inset 0 1px 0 rgba(255,255,255,0.22)",
                  position: "relative",
                  overflow: "visible",
                  zIndex: 6,
                }}
              >
                <div
                  style={{
                    height: isPhone ? 378 : isCompact ? 380 : 398,
                    borderRadius: isPhone ? 15 : 20,
                    overflow: "hidden",
                    border: "1px solid rgba(255,255,255,0.28)",
                    background:
                      "linear-gradient(180deg, rgba(236,244,252,0.30) 0%, rgba(30,76,116,0.66) 42%, rgba(13,45,72,0.82) 100%)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    position: "relative",
                    boxShadow:
                      "inset 0 1px 0 rgba(255,255,255,0.22), inset 0 -10px 22px rgba(2,12,27,0.18)",
                  }}
                >
                  {avatarSrc ? (
                    <img
                      src={avatarSrc}
                      alt="Profile"
                      onError={handleAvatarImageError}
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        objectPosition: "center 16%",
                        display: "block",
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: isPhone ? 72 : 92,
                        height: isPhone ? 72 : 92,
                        borderRadius: 999,
                        border: "1px solid rgba(212,175,55,0.28)",
                        background:
                          "radial-gradient(circle at 30% 30%, rgba(255,255,255,0.18) 0%, rgba(212,175,55,0.14) 26%, rgba(11,31,51,0.18) 100%)",
                        boxShadow:
                          "0 18px 40px rgba(3,10,22,0.28), inset 0 1px 0 rgba(255,255,255,0.08)",
                        color: "#F8FBFF",
                        fontWeight: 900,
                        fontSize: isPhone ? 24 : 32,
                        letterSpacing: 1.4,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {profileInitials}
                    </div>
                  )}
                </div>

                <PictureFrameToolsControl
                  open={pictureToolsOpen}
                  label="Picture frame"
                  ariaLabel="Dashboard picture frame tools"
                  onToggle={(event) =>
                    runDashboardUiMutation(event, () => {
                      setPassportPictureToolsOpen(false);
                      setPictureToolsOpen((open) => !open);
                    })
                  }
                  slotStyle={{
                    marginTop: isPhone ? 7 : 9,
                    height: isPhone ? 44 : 42,
                    minHeight: isPhone ? 44 : 42,
                    maxHeight: isPhone ? 44 : 42,
                    width: "100%",
                    minWidth: 0,
                    maxWidth: "100%",
                    display: "block",
                    flex: "0 0 auto",
                    zIndex: 240,
                  }}
                  buttonStyle={{
                      ...dashboardFillButton(subtleBtn(false)),
                      height: isPhone ? 44 : 42,
                      minHeight: isPhone ? 44 : 42,
                      maxHeight: isPhone ? 44 : 42,
                      padding: isPhone ? "0 12px" : "0 14px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      boxSizing: "border-box",
                      flex: "0 0 auto",
                      verticalAlign: "top",
                      borderRadius: 999,
                      fontSize: isPhone ? 12 : 12.5,
                      fontWeight: 900,
                      lineHeight: 1,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      transition: "none",
                      boxShadow:
                        "0 12px 22px rgba(2,12,27,0.16), inset 0 1px 0 rgba(255,255,255,0.92)",
                  }}
                  railGap={8}
                  railColumns="repeat(3, minmax(0, 1fr))"
                  railMinWidth={isPhone ? 210 : 280}
                  triggerHeight={isPhone ? 44 : 42}
                  railStyle={{
                      gap: 8,
                      alignItems: "stretch",
                      borderRadius: 16,
                      padding: 8,
                      background:
                        "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(239,246,255,0.96) 100%)",
                      border: "1px solid rgba(11,99,209,0.12)",
                      boxShadow: "0 18px 30px rgba(2,12,27,0.18)",
                      transition: "none",
                  }}
                  actions={[
                    {
                      label: "Upload",
                      inputId: avatarInputId,
                      style: {
                        ...dashboardFillButton(subtleBtn(false)),
                        minHeight: isPhone ? 44 : 42,
                        height: isPhone ? 44 : 42,
                        maxHeight: isPhone ? 44 : 42,
                        lineHeight: 1,
                        whiteSpace: "nowrap",
                        transition: "none",
                      },
                    },
                    {
                      label: "Change",
                      inputId: avatarInputId,
                      style: {
                        ...dashboardFillButton(subtleBtn(false)),
                        minHeight: isPhone ? 44 : 42,
                        height: isPhone ? 44 : 42,
                        maxHeight: isPhone ? 44 : 42,
                        lineHeight: 1,
                        whiteSpace: "nowrap",
                        transition: "none",
                      },
                    },
                    {
                      label: "Remove",
                      disabled: !avatarSrc,
                      onDisabledClick: explainMissingAvatarForRemoval,
                      onClick: removeAvatar,
                      style: {
                        ...dashboardFillButton(subtleBtn(!avatarSrc)),
                        minHeight: isPhone ? 44 : 42,
                        height: isPhone ? 44 : 42,
                        maxHeight: isPhone ? 44 : 42,
                        lineHeight: 1,
                        whiteSpace: "nowrap",
                        transition: "none",
                      },
                    },
                  ]}
                />
              </div>

              {avatarStatus ? (
                <div
                  style={{
                    marginTop: 8,
                    padding: "8px 10px",
                    borderRadius: 12,
                    border:
                      avatarStatus.tone === "error"
                        ? "1px solid rgba(185,28,28,0.18)"
                        : "1px solid rgba(11,99,209,0.14)",
                    background:
                      avatarStatus.tone === "error"
                        ? "linear-gradient(180deg, rgba(254,242,242,0.96) 0%, rgba(255,255,255,0.98) 100%)"
                        : "linear-gradient(180deg, rgba(239,246,255,0.96) 0%, rgba(255,255,255,0.98) 100%)",
                    color:
                      avatarStatus.tone === "error"
                        ? "#991B1B"
                        : "#0D4A7C",
                    fontSize: isPhone ? 11.5 : 12,
                    lineHeight: 1.45,
                    fontWeight: 700,
                  }}
                >
                  {avatarStatus.text}
                </div>
              ) : null}

            </div>

            <div>
              <div
                style={{
                  display: "grid",
                  gap: 12,
                }}
              >
                <div
                  style={{
                    ...innerCard(
                      "linear-gradient(180deg, rgba(18,48,77,0.96) 0%, rgba(11,31,51,0.98) 100%)"
                    ),
                    border: "1px solid rgba(255,255,255,0.14)",
                    boxShadow:
                      "0 18px 36px rgba(15,23,42,0.16), inset 0 1px 0 rgba(255,255,255,0.08)",
                    padding: isPhone ? 10 : isCompact ? 12 : 14,
                    borderRadius: isPhone ? 16 : 18,
                  }}
                >
                  <div
                    style={{
                      display: isPhone ? "grid" : "flex",
                      gridTemplateColumns: isPhone ? "1fr" : undefined,
                      justifyContent: isPhone ? "center" : "space-between",
                      alignItems: "center",
                      flexWrap: isPhone ? undefined : "wrap",
                      gap: isPhone ? 8 : 6,
                    }}
                  >
                    <div
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 6,
                        minWidth: 0,
                        width: isPhone ? "100%" : undefined,
                      }}
                    >
                      <div
                        style={{
                          ...sectionLabel(),
                          color: "rgba(226,232,240,0.82)",
                          textAlign: isPhone ? "center" : "left",
                          fontSize: isPhone ? 11 : 12,
                        }}
                      >
                        Trust and verification
                      </div>
                    </div>

                    <span
                      style={{
                        display: "grid",
                        justifyItems: "center",
                        alignItems: "center",
                        width: isPhone ? "100%" : "fit-content",
                        maxWidth: "100%",
                        boxSizing: "border-box",
                        gap: isPhone ? 4 : 3,
                        minHeight: isPhone ? 58 : 46,
                        padding: isPhone ? "7px 10px" : "6px 12px",
                        borderRadius: isPhone ? 11 : 9,
                        background:
                          "linear-gradient(180deg, rgba(255,248,220,0.98) 0%, rgba(243,220,152,0.96) 48%, rgba(229,196,102,0.94) 100%)",
                        color: "#6B4300",
                        border: "1px solid rgba(145,103,19,0.26)",
                        boxShadow:
                          "inset 0 1px 0 rgba(255,255,255,0.94), inset 0 -2px 0 rgba(145,103,19,0.12), 0 10px 20px rgba(15,23,42,0.16)",
                        fontWeight: 900,
                        fontSize: isPhone ? 9.5 : 10,
                        letterSpacing: 0.04,
                        whiteSpace: "nowrap",
                        textAlign: "center",
                      }}
                    >
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "baseline",
                          justifyContent: "center",
                          gap: 6,
                          color: "#4F2F00",
                          fontSize: isPhone ? 13.5 : 13,
                          lineHeight: 1,
                        }}
                      >
                        <span
                          style={{
                            opacity: 0.72,
                            fontSize: isPhone ? 9.2 : 10,
                            textTransform: "uppercase",
                          }}
                        >
                          Holder
                        </span>
                        <span>{greetingName}</span>
                      </span>
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "baseline",
                          justifyContent: "center",
                          gap: 6,
                          color: "#4F2F00",
                          fontSize: isPhone ? 13.5 : 13,
                          lineHeight: 1.05,
                          letterSpacing: isPhone ? 0.8 : 0.04,
                          maxWidth: "100%",
                          whiteSpace: "normal",
                          overflowWrap: "anywhere",
                          wordBreak: "break-word",
                        }}
                      >
                        <span
                          style={{
                            opacity: 0.72,
                            fontSize: isPhone ? 9.2 : 10,
                            letterSpacing: 0.04,
                            textTransform: "uppercase",
                            whiteSpace: "nowrap",
                          }}
                        >
                          GSN ID
                        </span>
                        <span>{visibleGsnId}</span>
                      </span>
                    </span>
                  </div>

                  <div
                    style={{
                      display: isPhone ? "none" : undefined,
                      marginTop: isPhone ? 7 : 4,
                      color: "rgba(226,232,240,0.86)",
                      fontSize: isPhone ? 11.5 : 12,
                      lineHeight: isPhone ? 1.38 : 1.45,
                      maxWidth: 560,
                    }}
                  >
                    This is the short record people can check before they trust,
                    trade, or support you.
                  </div>

                  <div
                    style={{
                      marginTop: 12,
                      ...innerCard(
                        "linear-gradient(180deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.04) 100%)"
                      ),
                      border: "1px solid rgba(212,175,55,0.16)",
                      boxShadow:
                        "inset 0 1px 0 rgba(255,255,255,0.05), 0 10px 20px rgba(2,12,27,0.08)",
                      padding: isPhone ? 8 : 12,
                      borderRadius: isPhone ? 14 : 18,
                      display: "grid",
                      gap: isPhone ? 7 : 10,
                    }}
                  >
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                        gap: isPhone ? 6 : 8,
                        alignItems: "center",
                      }}
                    >
                      <span style={trustMetricTile(true, "gold")}>
                        <span style={trustMetricLabel()}>Trust</span>
                        <span style={trustMetricValue(true)}>
                          {readableTrustStatus(openTrust.classText)}
                        </span>
                      </span>
                      <span style={trustMetricTile(false, "blue")}>
                        <span style={trustMetricLabel()}>Wider</span>
                        <span style={trustMetricValue()}>
                          {cciDisplayText(cci)}
                        </span>
                      </span>
                      <span style={trustMetricTile(false, "steel")}>
                        <span style={trustMetricLabel()}>TrustSlip</span>
                        <span
                          style={{
                            ...trustMetricValue(),
                            fontSize: isPhone ? 9.8 : 12,
                          }}
                        >
                          {trustSlipCode || "Not issued yet"}
                        </span>
                      </span>
                    </div>

                    <details
                      style={{
                        color: "rgba(226,232,240,0.86)",
                        fontSize: isPhone ? 11.8 : 13,
                        lineHeight: isPhone ? 1.45 : 1.62,
                      }}
                    >
                      <StableDisclosureSummary
                        debugId="dashboard.trust-detail.toggle"
                        onPointerDown={stopDashboardPointerEvent}
                        onMouseDown={stopDashboardPointerEvent}
                        style={{
                          color: "#F6D77A",
                          fontWeight: 900,
                          fontSize: isPhone ? 11.5 : 12,
                          letterSpacing: 0.08,
                        }}
                      >
                        More trust detail
                      </StableDisclosureSummary>
                      <div style={{ marginTop: 6 }}>
                        This is the short record people can check before they
                        trust, trade, or support you. Dashboard keeps the trust
                        signal here. The deeper trust, TrustSlip, QR, and
                        verification detail now belong in Trust Passport and
                        related trust pages.
                      </div>
                    </details>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: isPhone
                          ? "repeat(2, minmax(0, 1fr))"
                          : "repeat(4, minmax(116px, 1fr))",
                        gap: isPhone ? 6 : 8,
                        alignItems: "stretch",
                      }}
                    >
                      <StableButton
                        debugId="dashboard.trust-action.trust"
                        type="button"
                        onClick={(event) => openDashboardRoute(event, "/app/trust")}
                        onPointerDown={consumeDashboardPointerEvent}
                        style={trustActionButton()}
                      >
                        Trust
                      </StableButton>

                      <StableButton
                        debugId="dashboard.trust-action.identity"
                        type="button"
                        onClick={(event) => openDashboardRoute(event, "/app/identity")}
                        onPointerDown={consumeDashboardPointerEvent}
                        style={trustActionButton()}
                      >
                        Identity
                      </StableButton>

                      <StableButton
                        debugId="dashboard.trust-action.trust-slip"
                        type="button"
                        onClick={openTrustSlipPage}
                        onPointerDown={consumeDashboardPointerEvent}
                        style={trustActionButton()}
                      >
                        TrustSlip
                      </StableButton>

                      <StableButton
                        debugId="dashboard.trust-action.verify-code"
                        type="button"
                        onClick={(event) => openDashboardRoute(event, "/verify/trust-slip")}
                        onPointerDown={consumeDashboardPointerEvent}
                        style={trustActionButton()}
                      >
                        Verify code
                      </StableButton>
                    </div>
                  </div>
                </div>

              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        data-dashboard-neon-surface="trustslip"
        style={{
          ...pageCard(
            "linear-gradient(180deg, #FFFDF6 0%, #F8FBFF 48%, #EEF6FF 100%)"
          ),
          gridColumn: isPhone ? "1 / -1" : undefined,
          order: isPhone ? 100 : dashboardToolsOrder,
          marginTop: isPhone ? 0 : undefined,
          border: isPhone
            ? "1px solid rgba(52,211,255,0.58)"
            : "1px solid rgba(214,170,69,0.24)",
          borderRadius: isPhone ? 20 : 24,
          padding: isPhone ? 9 : 18,
          boxShadow:
            "0 16px 34px rgba(10,24,49,0.07), inset 0 1px 0 rgba(255,255,255,0.92)",
          ...authenticatedStaticNeonFrame(
            "goldViolet",
            isPhone ? "vivid" : "soft"
          ),
        }}
      >
        <StableButton
          debugId="dashboard.apps.toggle"
          data-dashboard-trustslip-verification-banner="true"
          type="button"
          aria-expanded={uiState.appsExpanded}
          onClick={(event) =>
            runDashboardUiMutation(event, () => toggleUiStateFlag("appsExpanded"))
          }
          onPointerDown={consumeDashboardPointerEvent}
          style={{
            ...dashboardAccordionButtonStyle(
              "1px solid rgba(214,170,69,0.26)",
              "linear-gradient(180deg, #FFFFFF 0%, #FFF8E6 46%, #F4F9FF 100%)"
            ),
            ...(isPhone
              ? {
                  height: 92,
                  minHeight: 92,
                  maxHeight: 92,
                  borderRadius: 16,
                  padding: "0 12px",
                }
              : {}),
            gridTemplateColumns: "minmax(0, 1fr) auto",
            gap: isPhone ? 10 : 13,
            position: "relative",
            overflow: "hidden",
            backgroundColor: "#061A2E",
            backgroundImage: `linear-gradient(90deg, rgba(3,16,31,0.98) 0%, rgba(3,16,31,0.90) 42%, rgba(3,16,31,0.30) 74%, rgba(3,16,31,0.08) 100%), url(${dashboardTrustSlipVerification})`,
            backgroundPosition: "center, center",
            backgroundRepeat: "no-repeat, no-repeat",
            backgroundSize: "cover, cover",
            border: "1px solid rgba(242,207,119,0.42)",
            boxShadow:
              "0 16px 30px rgba(3,16,31,0.16), inset 0 1px 0 rgba(255,255,255,0.14)",
            ...(isPhone
              ? authenticatedStaticNeonAction("cyanGold", "strong")
              : {}),
          }}
        >
          <span
            data-dashboard-trustslip-verification-copy="true"
            style={{
              minWidth: 0,
              position: "relative",
              zIndex: 2,
              alignSelf: "center",
              justifySelf: "stretch",
              display: "grid",
              gap: isPhone ? 4 : 5,
              paddingLeft: isPhone ? 4 : 0,
              paddingRight: isPhone ? 4 : 8,
              textAlign: "left",
            }}
          >
            <span
              style={{
                ...dashboardAccordionTitleStyle,
                color: "#FFFFFF",
                fontSize: isPhone ? 17 : 21,
                textShadow: "0 2px 10px rgba(0,0,0,0.34)",
              }}
            >
              TrustSlip &amp; verification
            </span>
            <span
              style={{
                ...dashboardAccordionSummaryStyle,
                color: "rgba(255,255,255,0.82)",
                marginTop: 0,
                textShadow: "0 2px 10px rgba(0,0,0,0.32)",
              }}
            >
              {isPhone
                ? "Trust evidence and verification tools."
                : "Open TrustSlip, identity, work, and community tools."}
            </span>
          </span>
          <span
            aria-hidden="true"
            style={{
              ...dashboardAccordionChevronStyle(uiState.appsExpanded),
              color: "#F6D77A",
              background: "rgba(3,16,31,0.58)",
              border: "1px solid rgba(242,207,119,0.34)",
              position: "relative",
              zIndex: 2,
            }}
          >
            <DashboardChevronIcon expanded={uiState.appsExpanded} />
          </span>
        </StableButton>

        {uiState.appsExpanded ? (
          <React.Suspense
            fallback={
              <div
                style={{
                  marginTop: isPhone ? 10 : 12,
                  minHeight: isPhone ? 76 : 74,
                  display: "grid",
                  placeItems: "center",
                  borderRadius: isPhone ? 16 : 18,
                  border: "1px solid rgba(214,170,69,0.18)",
                  background:
                    "linear-gradient(180deg, rgba(255,255,255,0.96) 0%, rgba(248,251,255,0.98) 100%)",
                  color: DASHBOARD_BRAND.helper,
                  fontSize: isPhone ? 12 : 13,
                  fontWeight: 800,
                }}
              >
                Opening tools...
              </div>
            }
          >
            <DashboardToolsSection
              isPhone={isPhone}
              lanes={dashboardToolsLanes}
              activeLane={activeToolsLane}
              onSelectLane={(event, laneKey) =>
                runDashboardUiMutation(event, () => setToolsLane(laneKey), 220)
              }
              onOpenRoute={openDashboardRoute}
              onPointerDown={consumeDashboardPointerEvent}
            />
          </React.Suspense>
        ) : null}
      </section>
      <section
        data-dashboard-neon-surface="demandbox"
        style={{
          ...pageCard(demandSurfaceChrome.shellBg),
          order: 50,
          border: demandSurfaceChrome.shellBorder,
          padding: isPhone ? 8 : 20,
          borderRadius: isPhone ? 20 : 26,
          boxShadow: isPhone
            ? DASHBOARD_NEON_SURFACE_SHADOW
            : undefined,
          ...authenticatedStaticNeonFrame(
            "cyanViolet",
            isPhone ? "vivid" : "soft"
          ),
        }}
      >
        <div
          style={{
            display: isPhone ? "none" : "block",
            height: 3,
            margin: isPhone ? "-2px 0 10px" : "-3px 0 14px",
            borderRadius: 999,
            background: demandSurfaceChrome.accent,
            opacity: 0.88,
          }}
        />
        <StableButton
          debugId="dashboard.demand.toggle"
          data-dashboard-photo-card="demandbox"
          data-dashboard-photo-clarity={isPhone ? "full-picture" : "clear-right"}
          data-dashboard-photo-label-position={isPhone ? "top-strip" : "standard"}
          type="button"
          aria-expanded={false}
          onClick={(event) => openDashboardRoute(event, demandPrimaryActionTo)}
          onPointerDown={consumeDashboardPointerEvent}
          style={{
            ...dashboardAccordionButtonStyle(
              demandSurfaceChrome.chipBorder,
              demandSurfaceChrome.chipBg
            ),
            ...(isPhone
              ? {
                  height: 118,
                  minHeight: 118,
                  maxHeight: 118,
                  gridTemplateColumns: "minmax(0, 1fr) auto",
                  gap: 6,
                  alignItems: "start",
                  padding: 7,
                  borderRadius: 16,
                }
              : {}),
            position: "relative",
            isolation: "isolate",
            backgroundColor: "#FFFFFF",
            backgroundImage: isPhone
              ? "none"
              : `${DASHBOARD_PHOTO_TEXT_SCRIM}, url(${dashboardDemandMarket})`,
            backgroundPosition: "center, center",
            backgroundRepeat: "no-repeat, no-repeat",
            backgroundSize: "cover, cover",
            overflow: "hidden",
          }}
        >
          {isPhone ? (
            <img
              data-dashboard-photo-image="demandbox"
              src={dashboardDemandMarket}
              alt=""
              aria-hidden="true"
              style={{
                position: "absolute",
                inset: 0,
                zIndex: 0,
                width: "100%",
                height: "100%",
                display: "block",
                objectFit: "cover",
                objectPosition: "center",
              }}
            />
          ) : null}
          <span
            aria-hidden="true"
            style={{
              ...dashboardAccordionIconStyle(
                demandSurfaceChrome.statusBg,
                demandSurfaceChrome.chipSelectedBorder,
                demandSurfaceChrome.statusText
              ),
              display: isPhone ? "none" : "inline-flex",
            }}
          >
            <DashboardSignalIcon
              name={dashboardSectionSignal("Your DemandBox")}
              size={isPhone ? 19 : 21}
              strokeWidth={2.3}
            />
          </span>

          <span
            data-dashboard-photo-label="demandbox"
            style={dashboardPhotoLabelStyle}
          >
            <span style={dashboardPhotoTitleStyle}>
              {isPhone ? "DemandBox" : "Your DemandBox"}
            </span>
            <span style={dashboardPhotoSummaryStyle}>
              {isPhone
                ? demandItems.length > 0
                  ? `${demandItems.length} open`
                  : "None open"
                : demandItems.length > 0
                ? myOpenDemandItems.length > 0 && responderDemandItems.length === 0
                  ? `${myOpenDemandItems.length} open demand${
                      myOpenDemandItems.length === 1 ? "" : "s"
                    } from you.`
                  : `${demandItems.length} demand request${
                      demandItems.length === 1 ? "" : "s"
                    } visible.`
                : "No open demand is waiting right now."}
            </span>
          </span>

          <span
            style={{
              ...dashboardAccordionStatusStyle(
                demandSurfaceChrome.statusBg,
                demandSurfaceChrome.statusText,
                demandSurfaceChrome.chipSelectedBorder
              ),
              display: isPhone ? "none" : "inline-flex",
            }}
          >
            {urgentDemandItems.length > 0
              ? "Respond"
              : demandItems.length > 0
              ? "Open"
              : "Steady"}
          </span>

          <span
            aria-hidden="true"
            style={dashboardPhotoChevronStyle(false)}
          >
            <DashboardChevronIcon expanded={false} />
          </span>
        </StableButton>

        {demandGuideOpen ? (
          <>
          <div
            style={{
              marginTop: isPhone ? 9 : 12,
              borderRadius: isPhone ? 15 : 18,
              border: "1px solid rgba(11,99,209,0.12)",
              background:
                "linear-gradient(180deg, rgba(255,255,255,0.96) 0%, rgba(242,247,253,0.95) 100%)",
              padding: isPhone ? "10px 11px" : "12px 14px",
              color: "#123055",
              boxShadow:
                "inset 0 1px 0 rgba(255,255,255,0.84), 0 10px 22px rgba(10,24,49,0.05)",
            }}
            onPointerDown={consumeDashboardPointerEvent}
          >
            <div
              style={{
                fontWeight: 900,
                fontSize: isPhone ? 13.5 : 15,
                lineHeight: 1.28,
              }}
            >
              {demandGuideTitle}
            </div>
            <div
              style={{
                marginTop: 6,
                fontSize: isPhone ? 12.2 : 13,
                lineHeight: isPhone ? 1.45 : 1.6,
                fontWeight: 700,
                color: "#49647E",
              }}
            >
              {demandGuideBody}
            </div>
          </div>

        <div
          style={{
            marginTop: isPhone ? 10 : 14,
            ...innerCard(demandSurfaceChrome.leadBg),
            border: demandSurfaceChrome.leadBorder,
            boxShadow: demandSurfaceChrome.leadShadow,
            padding: isPhone ? 9 : isCompact ? 14 : 16,
            borderRadius: isPhone ? 16 : 18,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 10,
              alignItems: "center",
              flexWrap: "wrap",
            }}
          >
            <div
              style={{
                color: "#0B1F33",
                fontWeight: 900,
                fontSize: isPhone ? 15 : 18,
                lineHeight: isPhone ? 1.22 : 1.32,
                maxWidth: 760,
              }}
            >
              {demandSummaryLine}
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {urgentDemandItems.length > 0 ? (
                <span
                  style={{
                    ...badge(true),
                    background: "rgba(245,158,11,0.16)",
                    color: "#9A4D04",
                    border: "none",
                  }}
                >
                  Act now
                </span>
              ) : demandItems.length > 0 ? (
                <span
                  style={{
                    ...badge(false),
                    background: "rgba(11,99,209,0.10)",
                    color: "#0B63D1",
                    border: "none",
                  }}
                >
                  Open queue
                </span>
              ) : (
                <span
                  style={{
                    ...badge(false),
                    background: "rgba(148,163,184,0.14)",
                    color: "#475569",
                    border: "none",
                  }}
                >
                  Steady
                </span>
              )}
            </div>
          </div>

          <div
            style={{
              marginTop: 6,
              ...helperText(),
              ...dashboardPhoneHelper,
              maxWidth: 820,
              color: "#44617D",
            }}
          >
            {demandSummarySubline}
          </div>

          <div
            style={{
              marginTop: 12,
              ...innerCard(demandSurfaceChrome.detailBg),
              border: demandSurfaceChrome.detailBorder,
              padding: isPhone ? 8 : isCompact ? 12 : 14,
              borderRadius: isPhone ? 15 : 18,
              boxShadow:
                "0 12px 28px rgba(10,24,49,0.06), inset 0 1px 0 rgba(255,255,255,0.84)",
              display: "grid",
              gap: isPhone ? 8 : 10,
            }}
          >
            {demandItems.length > 0 ? (
              <div
                style={{
                  background:
                    "linear-gradient(180deg, rgba(255,255,255,0.99) 0%, rgba(252,254,255,0.98) 100%)",
                  border: "1px solid rgba(214,170,69,0.46)",
                  padding: isPhone ? 10 : 16,
                  borderRadius: isPhone ? 18 : 22,
                  boxShadow:
                    "0 18px 36px rgba(10,24,49,0.10), inset 0 1px 0 rgba(255,255,255,0.92)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 9,
                    color: "#0B1F33",
                    fontSize: isPhone ? 11 : 12,
                    fontWeight: 1000,
                    letterSpacing: 2,
                    textTransform: "uppercase",
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      color: "#B88A1C",
                      display: "inline-flex",
                      alignItems: "center",
                    }}
                  >
                    <DashboardSignalIcon name="trust" size={isPhone ? 16 : 18} />
                  </span>
                  DemandBox queue
                </div>

                <div
                  style={{
                    marginTop: isPhone ? 8 : 10,
                    color: "#4F6073",
                    fontSize: isPhone ? 12.5 : 13.5,
                    lineHeight: 1.45,
                    fontWeight: 760,
                  }}
                >
                  Showing {demandItems.length} open request{demandItems.length === 1 ? "" : "s"}. Tap any number to see the detail and evidence guide.
                </div>

                <div
                  style={{
                    marginTop: isPhone ? 10 : 14,
                    display: "grid",
                    gap: isPhone ? 8 : 10,
                    maxHeight: isPhone ? 390 : 480,
                    overflowY: "auto",
                    paddingRight: isPhone ? 2 : 4,
                  }}
                >
                  {demandItems.map((item, itemIndex) => {
                    const itemKey =
                      safeStr(item?.id) ||
                      [
                        safeStr(item?.title),
                        safeStr(item?.created_at),
                        safeStr(item?.requester_gmfn_id),
                        String(itemIndex),
                      ].join("|");
                    const itemIsMine = isDashboardDemandMine(item, me);
                    const itemIsUrgent = safeStr(item?.urgency).toLowerCase() === "high";
                    const itemCommunityLabel = firstNonEmpty(
                      item?.marketplace_name,
                      item?.clan_name,
                      currentCommunityName(currentClan, selectedClanId)
                    );
                    const itemRequesterId = safeStr(item?.requester_gmfn_id || "");
                    const itemTrust = safeStr(item?.requester_trust_band || "");
                    const itemTrustPosture = itemTrust
                      ? getContextualEvidencePosture(null, itemTrust).shortLabel
                      : "";
                    const itemPaymentMode = safeStr(item?.payment_mode || "");
                    const itemArea = safeStr(item?.area || "");
                    const itemDate = safeDateTime(item?.created_at);
                    const itemRequesterLabel =
                      itemIsMine
                        ? "You"
                        : safeStr(
                            item?.requester_display_name ||
                              item?.requester_name ||
                              item?.requester_nickname ||
                              item?.requester_gmfn_id
                          ) || "Not shown";

                    const itemFacts = [
                      {
                        icon: "community" as const,
                        label: "Community",
                        value: itemCommunityLabel || "Not stated",
                      },
                      {
                        icon: "user" as const,
                        label: "Requested by",
                        value: itemRequesterLabel,
                      },
                      {
                        icon: "identity" as const,
                        label: "GSN ID",
                        value: itemRequesterId || (itemIsMine ? "Your GSN ID" : "Not shown"),
                      },
                      {
                        icon: "trust" as const,
                        label: "General evidence",
                        value:
                          itemTrustPosture && itemTrustPosture !== "Not shown"
                            ? itemTrustPosture
                            : "Not shown",
                      },
                      {
                        icon: "demand" as const,
                        label: "Support type / Credit line",
                        value: item?.allow_trust_credit
                          ? "Trust credit"
                          : itemPaymentMode || "Not stated",
                      },
                      {
                        icon: "marketplace" as const,
                        label: "Sender / courier location",
                        value: itemArea || "Not stated",
                      },
                    ];

                    return (
                      <details
                        key={itemKey}
                        style={{
                          borderRadius: isPhone ? 15 : 18,
                          border: itemIsUrgent
                            ? "1px solid rgba(245,158,11,0.32)"
                            : "1px solid rgba(15,59,116,0.10)",
                          background: itemIsUrgent
                            ? "linear-gradient(180deg, rgba(255,251,235,0.98) 0%, rgba(255,255,255,0.96) 100%)"
                            : "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(247,250,255,0.96) 100%)",
                          overflow: "hidden",
                        }}
                      >
                        <StableDisclosureSummary
                          debugId={`dashboard.demand.queue.item.${itemIndex + 1}`}
                          stableHeight={isPhone ? 62 : 66}
                          onPointerDown={stopDashboardPointerEvent}
                          onMouseDown={stopDashboardPointerEvent}
                          style={{
                            display: "grid",
                            gridTemplateColumns: isPhone
                              ? "38px minmax(0, 1fr)"
                              : "46px minmax(0, 1fr) auto",
                            gap: isPhone ? 9 : 12,
                            alignItems: "center",
                            padding: isPhone ? "10px 10px" : "12px 14px",
                            listStyle: "none",
                          }}
                        >
                          <span
                            aria-hidden="true"
                            style={{
                              width: isPhone ? 32 : 38,
                              height: isPhone ? 32 : 38,
                              borderRadius: 999,
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              background: itemIsUrgent ? "rgba(245,158,11,0.16)" : "rgba(234,243,255,0.96)",
                              color: itemIsUrgent ? "#9A4D04" : "#0B2D4A",
                              fontWeight: 1000,
                              fontSize: isPhone ? 13 : 14,
                            }}
                          >
                            {itemIndex + 1}
                          </span>
                          <span style={{ minWidth: 0 }}>
                            <span
                              style={{
                                display: "block",
                                color: "#0B1F33",
                                fontWeight: 1000,
                                fontSize: isPhone ? 14.5 : 16,
                                lineHeight: 1.2,
                                overflowWrap: "anywhere",
                              }}
                            >
                              {safeStr(item?.title || "Demand request")}
                            </span>
                            <span
                              style={{
                                display: "block",
                                marginTop: 3,
                                color: "#5C6D82",
                                fontWeight: 760,
                                fontSize: isPhone ? 11.8 : 12.5,
                                lineHeight: 1.25,
                                overflowWrap: "anywhere",
                              }}
                            >
                              {itemCommunityLabel || "DemandBox"}{itemDate ? `, ${itemDate}` : ""}
                            </span>
                          </span>
                          <span
                            style={{
                              ...badge(itemIsUrgent),
                              display: isPhone ? "none" : "inline-flex",
                              background: itemIsMine
                                ? "rgba(11,99,209,0.10)"
                                : itemIsUrgent
                                ? "rgba(245,158,11,0.16)"
                                : "rgba(46,155,98,0.10)",
                              color: itemIsMine
                                ? "#0B63D1"
                                : itemIsUrgent
                                ? "#9A4D04"
                                : "#166534",
                              border: "none",
                            }}
                          >
                            {itemIsMine ? "Yours" : itemIsUrgent ? "Urgent" : "Open"}
                          </span>
                        </StableDisclosureSummary>

                        <div
                          style={{
                            padding: isPhone ? "0 10px 12px" : "0 14px 14px",
                            display: "grid",
                            gap: isPhone ? 10 : 12,
                          }}
                        >
                          <div
                            style={{
                              paddingTop: isPhone ? 10 : 12,
                              borderTop: "1px solid rgba(15,59,116,0.10)",
                              color: "#4F6073",
                              fontSize: isPhone ? 13 : 14,
                              lineHeight: isPhone ? 1.42 : 1.5,
                              fontWeight: 760,
                            }}
                          >
                            Item detail: {safeStr(item?.description || "Open the full DemandBox record to read the complete request.")}
                          </div>

                          <div
                            style={{
                              borderRadius: isPhone ? 14 : 16,
                              border: "1px solid rgba(15,59,116,0.10)",
                              background: "rgba(255,255,255,0.80)",
                              overflow: "hidden",
                            }}
                          >
                            {itemFacts.map((row, rowIndex) => (
                              <div
                                key={`${itemKey}-${row.label}`}
                                style={{
                                  display: "grid",
                                  gridTemplateColumns: isPhone
                                    ? "30px minmax(88px, 0.72fr) minmax(0, 1fr)"
                                    : "38px minmax(160px, 0.62fr) minmax(0, 1fr)",
                                  gap: isPhone ? 7 : 10,
                                  alignItems: "center",
                                  padding: isPhone ? "8px 9px" : "10px 12px",
                                  borderTop:
                                    rowIndex === 0
                                      ? "none"
                                      : "1px solid rgba(15,59,116,0.08)",
                                }}
                              >
                                <span
                                  aria-hidden="true"
                                  style={{
                                    width: isPhone ? 27 : 31,
                                    height: isPhone ? 27 : 31,
                                    borderRadius: 999,
                                    display: "inline-flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    background: "rgba(234,243,255,0.96)",
                                    color: "#0B2D4A",
                                  }}
                                >
                                  <DashboardSignalIcon name={row.icon} size={isPhone ? 15 : 16} />
                                </span>
                                <span
                                  style={{
                                    color: "#66758A",
                                    fontWeight: 760,
                                    fontSize: isPhone ? 11.5 : 12.5,
                                    lineHeight: 1.2,
                                  }}
                                >
                                  {row.label}
                                </span>
                                <span
                                  style={{
                                    color: "#0B1F33",
                                    fontWeight: 900,
                                    fontSize: isPhone ? 11.8 : 13,
                                    lineHeight: 1.22,
                                    overflowWrap: "anywhere",
                                  }}
                                >
                                  {row.value}
                                </span>
                              </div>
                            ))}
                          </div>

                          <div
                            style={{
                              borderRadius: isPhone ? 14 : 16,
                              border: "1px solid rgba(214,170,69,0.34)",
                              background:
                                "linear-gradient(180deg, rgba(255,253,247,0.98) 0%, rgba(255,250,235,0.90) 100%)",
                              display: "grid",
                              gridTemplateColumns: isPhone ? "42px minmax(0, 1fr)" : "52px minmax(0, 1fr)",
                              gap: isPhone ? 10 : 12,
                              alignItems: "center",
                              padding: isPhone ? 10 : 12,
                            }}
                          >
                            <span
                              aria-hidden="true"
                              style={{
                                width: isPhone ? 38 : 46,
                                height: isPhone ? 38 : 46,
                                borderRadius: 999,
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                color: "#FFFFFF",
                                background:
                                  "linear-gradient(180deg, #F2C766 0%, #D6AA45 100%)",
                                boxShadow: "0 10px 22px rgba(214,170,69,0.20)",
                              }}
                            >
                              <DashboardSignalIcon name="check" size={isPhone ? 20 : 23} />
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div
                                style={{
                                  color: "#0B1F33",
                                  fontWeight: 1000,
                                  fontSize: isPhone ? 13 : 14,
                                  lineHeight: 1.25,
                                }}
                              >
                                Response evidence expected.
                              </div>
                              <div
                                style={{
                                  marginTop: 4,
                                  color: "#334155",
                                  fontWeight: 760,
                                  fontSize: isPhone ? 12 : 12.8,
                                  lineHeight: 1.38,
                                }}
                              >
                                Confirm GSN ID and TrustSlip before work starts.
                              </div>
                            </div>
                          </div>
                        </div>
                      </details>
                    );
                  })}
                </div>

                <div
                  style={{
                    marginTop: isPhone ? 12 : 16,
                    display: "grid",
                    gap: isPhone ? 9 : 10,
                  }}
                >
                  <StableButton
                    debugId="dashboard.demand.response.open-demand-box"
                    type="button"
                    onClick={(event) =>
                      openDashboardRoute(event, demandPrimaryActionTo)
                    }
                    onPointerDown={consumeDashboardPointerEvent}
                    style={{
                      ...primaryBtn(false),
                      width: "100%",
                      minHeight: isPhone ? 54 : 58,
                      borderRadius: isPhone ? 14 : 16,
                      background:
                        "linear-gradient(180deg, #0B2D4A 0%, #061827 100%)",
                      border: "1px solid rgba(214,170,69,0.42)",
                      color: "#FFFFFF",
                      boxShadow:
                        "0 14px 28px rgba(6,24,39,0.18), inset 0 1px 0 rgba(255,255,255,0.12)",
                      gap: 10,
                    }}
                  >
                    <DashboardSignalIcon name="package" size={isPhone ? 18 : 20} />
                    Open full DemandBox
                    <span aria-hidden="true" style={{ marginLeft: "auto", color: "#D6AA45" }}>
                      &gt;
                    </span>
                  </StableButton>

                  <StableButton
                    debugId="dashboard.demand.response.view-record"
                    type="button"
                    onClick={(event) =>
                      openDashboardRoute(event, demandPrimaryActionTo)
                    }
                    onPointerDown={consumeDashboardPointerEvent}
                    style={{
                      ...dashboardWhiteButton({
                        ...dashboardPhoneButton,
                        width: "100%",
                        minHeight: isPhone ? 50 : 54,
                        borderRadius: isPhone ? 13 : 15,
                      }),
                      gap: 10,
                    }}
                  >
                    <DashboardSignalIcon name="identity" size={isPhone ? 17 : 18} />
                    View full queue
                    <span aria-hidden="true" style={{ marginLeft: "auto", color: "#66758A" }}>
                      &gt;
                    </span>
                  </StableButton>
                </div>

                <div
                  style={{
                    marginTop: isPhone ? 14 : 18,
                    textAlign: "center",
                    color: "#0B2D4A",
                    fontSize: isPhone ? 10.5 : 12,
                    fontWeight: 1000,
                    letterSpacing: isPhone ? 4 : 5,
                    textTransform: "uppercase",
                  }}
                >
                  Trust. Verify. Move.
                  <div
                    style={{
                      marginTop: 5,
                      color: "#66758A",
                      letterSpacing: isPhone ? 3 : 4,
                      fontSize: isPhone ? 9.5 : 10,
                    }}
                  >
                    GSN / GMFN
                  </div>
                </div>
              </div>
            ) : (
              <div
                style={{
                  ...softCard(demandSurfaceChrome.itemBg),
                  border: demandSurfaceChrome.itemBorder,
                  padding: isPhone ? 10 : 12,
                  borderRadius: isPhone ? 14 : 18,
                  boxShadow:
                    "inset 0 1px 0 rgba(255,255,255,0.84), 0 8px 18px rgba(10,24,49,0.05)",
                }}
              >
                <div
                  style={{
                    color: "#0B1F33",
                    fontWeight: 800,
                    fontSize: isPhone ? 15 : undefined,
                    lineHeight: isPhone ? 1.24 : 1.3,
                  }}
                >
                  No open demand is waiting for you.
                </div>
                <div
                  style={{
                    marginTop: 5,
                    ...helperText(),
                    fontSize: isPhone ? 12.2 : 13,
                    lineHeight: isPhone ? 1.42 : 1.75,
                  }}
                >
                  Create your demand, then choose the community or marketplace
                  it should come from.
                </div>
              </div>
            )}

            <div
              style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                padding: isPhone ? "3px 0 0" : "2px 0",
              }}
            >
              <StableButton
                debugId="dashboard.demand.primary"
                type="button"
                onClick={(event) =>
                  openDashboardRoute(event, demandPrimaryActionTo)
                }
                onPointerDown={consumeDashboardPointerEvent}
                style={dashboardWhiteButton({
                  ...dashboardPhoneButton,
                  width: isPhone ? "min(100%, 230px)" : "min(100%, 260px)",
                  minWidth: isPhone ? 168 : 176,
                  flex: "0 0 auto",
                })}
              >
                {demandPrimaryActionLabel}
              </StableButton>
            </div>
          </div>
        </div>
          </>
        ) : null}
      </section>

      <section
        data-dashboard-neon-surface="pulse"
        style={{
          ...pageCard(notificationSurfaceChrome.shellBg),
          gridColumn: isPhone ? "1 / -1" : undefined,
          order: dashboardAttentionOrder,
          border: dashboardHasActionableAttention
            ? "1px solid rgba(184,137,45,0.38)"
            : isPhone
            ? "1px solid rgba(52,211,255,0.58)"
            : notificationSurfaceChrome.shellBorder,
          padding: dashboardHasActionableAttention && isPhone
            ? 14
            : isPhone
            ? 13
            : 20,
          borderRadius: dashboardHasActionableAttention && isPhone
            ? 24
            : isPhone
            ? 22
            : 26,
          boxShadow: dashboardHasActionableAttention
            ? "0 18px 38px rgba(10,24,49,0.09), inset 0 1px 0 rgba(255,255,255,0.90)"
            : isPhone
            ? DASHBOARD_NEON_SURFACE_SHADOW
            : undefined,
          ...authenticatedStaticNeonFrame(
            "cyanGold",
            isPhone ? "vivid" : "soft"
          ),
        }}
      >
        <div
          style={{
            display: isPhone ? "none" : "block",
            height: 3,
            margin: isPhone ? "-2px 0 10px" : "-3px 0 14px",
            borderRadius: 999,
            background: notificationSurfaceChrome.accent,
            opacity: 0.88,
          }}
        />
        <StableButton
          debugId="dashboard.inbox.toggle"
          type="button"
          aria-expanded={false}
          onClick={(event) => openDashboardRoute(event, DASHBOARD_TARGETS.WHAT_MATTERS_NOW)}
          onPointerDown={consumeDashboardPointerEvent}
          style={{
            ...dashboardAccordionButtonStyle(
              notificationSurfaceChrome.chipBorder,
              notificationSurfaceChrome.chipBg
            ),
            display: isPhone ? "none" : "grid",
          }}
        >
          <span
            aria-hidden="true"
            style={dashboardAccordionIconStyle(
              notificationSurfaceChrome.statusBg,
              notificationSurfaceChrome.chipSelectedBorder,
              notificationSurfaceChrome.statusText
            )}
          >
            <DashboardSignalIcon
              name={dashboardSectionSignal("What needs your attention")}
              size={isPhone ? 19 : 21}
              strokeWidth={2.3}
            />
          </span>

          <span style={{ minWidth: 0 }}>
            <span style={dashboardAccordionTitleStyle}>
              What needs your attention
            </span>
            <span style={dashboardAccordionSummaryStyle}>
              {dashboardNoticeTotalCount > 0
                ? `${dashboardNoticeTotalCount} alert${
                    dashboardNoticeTotalCount === 1 ? "" : "s"
                  } ready for you.`
                : "No new alert is waiting for you."}
            </span>
          </span>

          <span
            style={{
              ...dashboardAccordionStatusStyle(
                notificationSurfaceChrome.statusBg,
                notificationSurfaceChrome.statusText,
                notificationSurfaceChrome.chipSelectedBorder
              ),
              display: isPhone ? "none" : "inline-flex",
            }}
          >
            {dashboardNoticeSummary.counts.actNow > 0
              ? `Act now ${dashboardNoticeSummary.counts.actNow}`
              : dashboardNoticeSummary.counts.unread > 0
              ? `Unread ${dashboardNoticeSummary.counts.unread}`
              : dashboardNoticeTotalCount > 0
              ? "Waiting"
              : "Clear"}
          </span>

          <span
            aria-hidden="true"
            style={dashboardAccordionChevronStyle(false)}
          >
            <DashboardChevronIcon expanded={false} />
          </span>
        </StableButton>

        <div
          data-debug-id="dashboard.my-pulse"
          style={{
            marginTop: isPhone ? 0 : 14,
            ...innerCard("linear-gradient(180deg, #FFFFFF 0%, #F7FBFF 100%)"),
            border: isPhone ? "none" : "1px solid rgba(15,59,116,0.12)",
            padding: isPhone ? 0 : 14,
            borderRadius: isPhone ? 18 : 22,
            boxShadow: isPhone
              ? "none"
              : "inset 0 1px 0 rgba(255,255,255,0.82), 0 10px 22px rgba(10,24,49,0.05)",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            <div style={{ minWidth: 0 }}>
              <DashboardSectionLabel label="My Pulse" />
              <div
                style={{
                  marginTop: 5,
                  color: DASHBOARD_BRAND.ink,
                  fontSize: isPhone ? 15 : 16,
                  fontWeight: 950,
                  lineHeight: 1.25,
                }}
              >
                {dashboardPulseSummary.headline}
              </div>
            </div>
            <span style={badge(dashboardPulseSummary.workCount > 0)}>
              {dashboardPulseSummary.workCount > 0 ? "Follow up" : "Steady"}
            </span>
          </div>

          <div
            style={{
              marginTop: 10,
              display: "grid",
              gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
              gap: isPhone ? 6 : 8,
            }}
          >
            {(["red", "yellow", "green"] as AttentionSpineUrgency[]).map((tone) => (
              <div key={tone} style={dashboardPulseChipStyle(tone)}>
                <span style={{ fontSize: isPhone ? 17 : 18, fontWeight: 950, lineHeight: 1 }}>
                  {dashboardPulseSummary.counts[tone]}
                </span>
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 900,
                    lineHeight: 1.05,
                    textTransform: "uppercase",
                  }}
                >
                  {dashboardPulseUrgencyLabel(tone)}
                </span>
              </div>
            ))}
          </div>

          <div
            style={{
              marginTop: 10,
              color: DASHBOARD_BRAND.helper,
              fontSize: isPhone ? 12.5 : 13,
              fontWeight: 800,
              lineHeight: 1.35,
            }}
          >
            {dashboardPulseSummary.detail}
          </div>

          <div
            style={{
              marginTop: 10,
              display: "grid",
              gridTemplateColumns: dashboardPulseSecondaryTo
                ? isPhone
                  ? "1fr"
                  : "minmax(0, 1fr) auto"
                : "1fr",
              gap: 8,
              alignItems: "center",
            }}
          >
            <StableButton
              debugId="dashboard.my-pulse.primary"
              type="button"
              aria-expanded={false}
              onClick={(event) => openDashboardRoute(event, dashboardPulsePrimaryTo)}
              onPointerDown={consumeDashboardPointerEvent}
              style={{
                ...(dashboardHasActionableAttention
                  ? primaryBtn(false)
                  : secondaryBtn(false)),
                minHeight: isPhone ? 38 : 42,
                minWidth: isPhone ? 0 : 136,
                width: "100%",
                padding: "8px 11px",
                ...(isPhone
                  ? authenticatedStaticNeonAction("cyanViolet")
                  : { boxShadow: "none" }),
              }}
            >
              {dashboardPulsePrimaryLabel}
            </StableButton>
            {dashboardPulseSecondaryTo ? (
              <StableButton
                debugId="dashboard.my-pulse.secondary"
                type="button"
                onClick={(event) => openDashboardRoute(event, dashboardPulseSecondaryTo)}
                onPointerDown={consumeDashboardPointerEvent}
                style={{
                  ...subtleBtn(false),
                  minHeight: isPhone ? 38 : 42,
                  minWidth: isPhone ? 0 : 118,
                  width: isPhone ? "100%" : undefined,
                  padding: "8px 11px",
                  ...(isPhone
                    ? authenticatedStaticNeonAction("cyanViolet")
                    : { boxShadow: "none" }),
                }}
              >
                {dashboardPulseSecondaryLabel}
              </StableButton>
            ) : null}
          </div>

          {dashboardPulseInlineItemsVisible ? (
            <div
              data-debug-id="dashboard.my-pulse.items"
              style={{
                marginTop: 10,
                display: "grid",
                gap: 7,
              }}
            >
              {dashboardPulseVisibleSignals.length > 0 ? (
                dashboardPulseVisibleSignals.map((signal, index) => {
                  const tone = dashboardPulseTonePalette(signal.urgency);
                  return (
                    <div
                      key={signal.id || `pulse-${index}`}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "auto minmax(0, 1fr)",
                        gap: 9,
                        alignItems: "start",
                        padding: isPhone ? "9px 10px" : "10px 12px",
                        borderRadius: isPhone ? 14 : 16,
                        border: `1px solid ${tone.border}`,
                        background: tone.bg,
                      }}
                    >
                      <span
                        style={{
                          display: "inline-grid",
                          placeItems: "center",
                          minWidth: 40,
                          minHeight: 32,
                          borderRadius: 999,
                          background: "rgba(255,255,255,0.78)",
                          color: tone.text,
                          fontSize: 10,
                          fontWeight: 950,
                          textTransform: "uppercase",
                        }}
                      >
                        {dashboardPulseUrgencyLabel(signal.urgency)}
                      </span>
                      <span style={{ minWidth: 0 }}>
                        <span
                          style={{
                            display: "block",
                            color: DASHBOARD_BRAND.ink,
                            fontSize: isPhone ? 13 : 13.5,
                            fontWeight: 950,
                            lineHeight: 1.25,
                          }}
                        >
                          {signal.summary}
                        </span>
                        <span
                          style={{
                            display: "block",
                            marginTop: 3,
                            color: DASHBOARD_BRAND.helper,
                            fontSize: isPhone ? 11.5 : 12.5,
                            fontWeight: 760,
                            lineHeight: 1.35,
                          }}
                        >
                          {signal.detail || "GSN has found something worth checking."}
                        </span>
                        <span
                          style={{
                            display: "block",
                            marginTop: 4,
                            color: tone.text,
                            fontSize: 10.5,
                            fontWeight: 900,
                            lineHeight: 1.2,
                          }}
                        >
                          {dashboardPulseSourceLabel(signal.source)}
                          {signal.actionLabel ? ` - ${signal.actionLabel}` : ""}
                        </span>
                      </span>
                    </div>
                  );
                })
              ) : (
                <div
                  style={{
                    padding: isPhone ? 10 : 12,
                    borderRadius: isPhone ? 14 : 16,
                    border: "1px solid rgba(34,197,94,0.18)",
                    background: "#F3FBF5",
                    color: "#166534",
                    fontSize: isPhone ? 12 : 13,
                    fontWeight: 850,
                    lineHeight: 1.35,
                  }}
                >
                  Nothing is pressing right now. GSN will keep watching the signs here.
                </div>
              )}
            </div>
          ) : null}
        </div>

        {dashboardAttentionQueueVisible ? (
          <React.Suspense
            fallback={
              <div
                style={{
                  marginTop: isPhone ? 10 : 16,
                  minHeight: isPhone ? 76 : 86,
                  display: "grid",
                  placeItems: "center",
                  borderRadius: isPhone ? 16 : 18,
                  border: notificationSurfaceChrome.leadBorder,
                  background: notificationSurfaceChrome.leadBg,
                  color: DASHBOARD_BRAND.helper,
                  fontSize: isPhone ? 12 : 13,
                  fontWeight: 800,
                }}
              >
                Opening alerts...
              </div>
            }
          >
            <DashboardInboxSection
              isPhone={isPhone}
              isCompact={isCompact}
              chrome={notificationSurfaceChrome}
              totalCount={dashboardNoticeTotalCount}
              sourceGroupCount={dashboardNoticeSourceGroups.length}
              counts={dashboardNoticeSummary.counts}
              summaryLine={dashboardNoticeSummaryLine}
              phoneSummaryLine={dashboardNoticePhoneSummaryLine}
              guidanceError={guidanceError}
              guidanceLoading={guidanceLoading}
              noticesLoading={noticesLoading}
              leadItem={dashboardNoticeLeadItem}
              leadGroup={dashboardNoticeLeadGroup}
              primaryActionTo={dashboardNoticePrimaryActionTo}
              primaryActionLabel={dashboardNoticePrimaryActionLabel}
              alertsActionTo={DASHBOARD_TARGETS.WHAT_MATTERS_NOW}
              onOpenRoute={openDashboardRoute}
              onPointerDown={consumeDashboardPointerEvent}
            />
          </React.Suspense>
        ) : null}
      </section>
      <section
        data-dashboard-surface="market-wisdom"
        data-dashboard-legacy-shell="single-boundary"
        data-dashboard-legacy-edge="focus-disciplined"
        style={{
          ...pageCard("linear-gradient(180deg, #FFFDF8 0%, #F7F0E4 100%)"),
          gridColumn: isPhone ? "1 / -1" : undefined,
          order: 80,
          position: "relative",
          padding: 0,
          overflow: "hidden",
          border: "1px solid rgba(83,211,244,0.88)",
          boxShadow:
            "0 24px 52px rgba(2,18,36,0.20), 0 0 0 1px rgba(83,211,244,0.82), 0 0 16px rgba(31,197,239,0.46), 0 0 34px rgba(31,197,239,0.22), 0 0 44px rgba(215,181,90,0.16), inset 0 1px 0 rgba(255,255,255,0.92)",
        }}
      >
        <div
          aria-hidden="true"
          data-dashboard-legacy-neon-rim="visible"
          style={{
            position: "absolute",
            zIndex: 30,
            inset: 2,
            borderRadius: isPhone ? 22 : 28,
            pointerEvents: "none",
            border: "2px solid rgba(89,218,247,0.84)",
            boxShadow:
              "inset 0 0 10px rgba(31,197,239,0.34), inset 0 0 24px rgba(215,181,90,0.18), 0 0 10px rgba(31,197,239,0.28)",
          }}
        />
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            zIndex: 4,
            top: 0,
            left: 0,
            right: 0,
            height: 5,
            pointerEvents: "none",
            background:
              "linear-gradient(90deg, #123E70 0%, #1A78B6 42%, #78CDE8 70%, #D7B55A 100%)",
            boxShadow: "0 2px 12px rgba(63,184,222,0.52), 0 4px 20px rgba(215,181,90,0.22)",
          }}
        />
        <div
          data-dashboard-legacy-hero="learning-library"
          style={{
            position: "relative",
            minHeight: isPhone ? 184 : 226,
            boxSizing: "border-box",
            padding: isPhone ? "9px 14px" : "13px 20px",
            display: "flex",
            alignItems: "flex-start",
            color: "#FFFFFF",
            backgroundColor: "#071522",
            borderBottom: "1px solid rgba(223,190,102,0.44)",
            overflow: "hidden",
          }}
        >
          <img
            src={dashboardLegacyDestination}
            alt="The same woman grows from selling at a small market table into leading an organised business with trained staff, records and delivery systems."
            style={{
              position: "absolute",
              inset: 0,
              zIndex: 0,
              width: "100%",
              height: "100%",
              display: "block",
              objectFit: "cover",
              objectPosition: "center center",
            }}
          />
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              inset: 0,
              zIndex: 1,
              pointerEvents: "none",
              background:
                "radial-gradient(ellipse at 13% 15%, rgba(2,17,30,0.78) 0%, rgba(2,17,30,0.50) 28%, rgba(2,17,30,0.12) 51%, rgba(2,17,30,0) 68%), linear-gradient(180deg, rgba(1,11,22,0.08) 0%, rgba(1,11,22,0) 58%, rgba(1,11,22,0.16) 100%)",
            }}
          />
          <div
            style={{
              position: "relative",
              zIndex: 2,
              width: isPhone ? "58%" : "46%",
              maxWidth: 390,
              padding: 0,
              textShadow: "0 2px 14px rgba(0,0,0,0.78)",
            }}
          >
            <div
              data-dashboard-legacy-identity="learning-and-mentorship"
              style={{
                display: "flex",
                alignItems: "center",
                gap: isPhone ? 6 : 8,
                flexWrap: "nowrap",
              }}
            >
              <img
                src={dashboardLegacyLearning}
                alt=""
                aria-hidden="true"
                style={{
                  width: isPhone ? 29 : 36,
                  height: isPhone ? 29 : 36,
                  display: "block",
                  objectFit: "contain",
                  filter: "drop-shadow(0 5px 12px rgba(242,193,58,0.34))",
                }}
              />
              <div style={{ ...sectionLabel(), color: "#F5D36D" }}>Legacy</div>
            </div>
            <div
              style={{
                marginTop: 6,
                color: "#FFFFFF",
                fontSize: isPhone ? 21 : 30,
                fontWeight: 950,
                lineHeight: 1.06,
                letterSpacing: -0.45,
              }}
            >
              Bridging the Gap
            </div>
          </div>
        </div>

        <div
          data-dashboard-legacy-reading="beginner-first"
          style={{
            padding: isPhone ? "17px 14px 15px" : "24px 24px 22px",
            background:
              "radial-gradient(circle at 100% 0%, rgba(116,182,224,0.13) 0%, rgba(116,182,224,0) 34%), linear-gradient(180deg, #F7FBFF 0%, #EEF6FC 100%)",
          }}
        >
          <div
            style={{
              color: "#082444",
              fontSize: isPhone ? 23 : 30,
              fontWeight: 950,
              lineHeight: 1.12,
              letterSpacing: -0.45,
            }}
          >
            {legacyLesson.title}
          </div>
          <div
            style={{
              marginTop: 6,
              color: "#24639B",
              fontSize: isPhone ? 10.5 : 12,
              fontWeight: 850,
              lineHeight: 1.4,
            }}
          >
            Today's lesson {"\u00B7"} {activeLegacyStructure.sourceStream.name}
          </div>

          {activeWisdom ? (
            <div data-dashboard-legacy-message="one-coherent-lesson">
              <div
                data-dashboard-legacy-summary="visible"
                style={{
                  marginTop: 15,
                  borderRadius: 22,
                  border: "1px solid rgba(25,72,108,0.24)",
                  overflow: "hidden",
                  background: "#FFFFFF",
                  boxShadow:
                    "0 14px 30px rgba(13,45,75,0.11), 0 0 0 1px rgba(255,255,255,0.90), inset 0 1px 0 rgba(255,255,255,0.98)",
                }}
              >
                <div
                  style={{
                    minHeight: isPhone ? 108 : 122,
                    padding: isPhone ? "16px 30% 16px 15px" : "19px 35% 19px 20px",
                    backgroundColor: "#FFF9EA",
                    backgroundImage:
                      "linear-gradient(90deg, rgba(255,253,247,0.99) 0%, rgba(255,250,235,0.96) 38%, rgba(255,248,225,0.76) 47%, rgba(255,248,225,0.20) 59%, rgba(255,248,225,0) 68%), url(" +
                      dashboardLegacyTakeawayLight +
                      ")",
                    backgroundPosition: "center, right 46%",
                    backgroundRepeat: "no-repeat, no-repeat",
                    backgroundSize: isPhone ? "cover, auto 116%" : "cover, auto 112%",
                  }}
                >
                <span
                  style={{
                    display: "block",
                    color: "#8A5A0A",
                    fontSize: isPhone ? 9.5 : 10.5,
                    fontWeight: 950,
                    letterSpacing: 0.65,
                    lineHeight: 1.2,
                    textTransform: "uppercase",
                  }}
                >
                  The takeaway
                </span>
                <span
                  style={{
                    display: "block",
                    marginTop: 5,
                    color: "#092A4C",
                    fontSize: isPhone ? 15.5 : 18,
                    fontWeight: 950,
                    lineHeight: 1.31,
                    letterSpacing: -0.18,
                    textShadow: "0 1px 0 rgba(255,255,255,0.88)",
                  }}
                >
                  {legacyLesson.mainIdea}
                </span>
              </div>
              <div
                data-dashboard-legacy-action="visible"
                style={{
                  display: "grid",
                  gridTemplateColumns: "auto minmax(0, 1fr)",
                  alignItems: "center",
                  gap: 11,
                  padding: isPhone ? "12px 14px" : "14px 17px",
                  borderTop: "1px solid rgba(62,141,193,0.24)",
                  background: "linear-gradient(135deg, #EAF7FF 0%, #F8FCFF 100%)",
                  color: "#24445F",
                  fontSize: isPhone ? 12.5 : 13.8,
                  fontWeight: 750,
                  lineHeight: 1.45,
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: isPhone ? 46 : 52,
                    height: isPhone ? 46 : 52,
                    display: "grid",
                    placeItems: "center",
                    flex: "0 0 auto",
                    borderRadius: 16,
                    background: "transparent",
                  }}
                >
                  <img
                    src={dashboardLegacyTarget}
                    alt=""
                    style={{
                      width: "92%",
                      height: "92%",
                      display: "block",
                      objectFit: "contain",
                      filter: "drop-shadow(0 5px 7px rgba(91,50,16,0.18))",
                    }}
                  />
                </span>
                <span>
                  <strong style={{ color: "#B44A14", fontWeight: 950 }}>
                    {isDecisionCase ? "Try this week:" : "Try this today:"}
                  </strong>{" "}
                  {legacyLesson.action}
                </span>
              </div>
            <StableButton
              debugId="dashboard.market-wisdom.listen"
              type="button"
              aria-disabled={!legacyAudioSupported}
              aria-pressed={legacyAudioState === "playing"}
              onClick={toggleLegacyAudio}
              onPointerDown={consumeDashboardPointerEvent}
              style={dashboardStableActionFrame({
                width: "100%",
                minHeight: isPhone ? 62 : 68,
                marginTop: 0,
                padding: isPhone ? "8px 10px" : "9px 13px",
                borderRadius: "0 0 20px 20px",
                border: "none",
                borderTop: "1px solid rgba(121,212,255,0.52)",
                background: "linear-gradient(135deg, #0876C9 0%, #064C88 46%, #062C55 100%)",
                color: "#FFFFFF",
                boxShadow: "inset 0 1px 0 rgba(255,255,255,0.20), inset 0 -1px 0 rgba(1,25,48,0.26)",
                opacity: legacyAudioSupported ? 1 : 0.58,
              })}
            >
              <span
                style={{
                  width: "100%",
                  display: "grid",
                  gridTemplateColumns: "auto minmax(0, 1fr) auto auto",
                  gap: 10,
                  alignItems: "center",
                  textAlign: "left",
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: isPhone ? 40 : 46,
                    height: isPhone ? 40 : 46,
                    display: "grid",
                    placeItems: "center",
                    borderRadius: 999,
                    background: "rgba(255,255,255,0.98)",
                    boxShadow: "0 6px 18px rgba(0,0,0,0.18)",
                  }}
                >
                  {legacyAudioState === "playing" ? (
                    <span style={{ display: "flex", gap: 4 }}>
                      <span style={{ width: 4, height: 15, borderRadius: 3, background: "#07548F" }} />
                      <span style={{ width: 4, height: 15, borderRadius: 3, background: "#07548F" }} />
                    </span>
                  ) : (
                    <span
                      style={{
                        width: 0,
                        height: 0,
                        marginLeft: 3,
                        borderTop: "8px solid transparent",
                        borderBottom: "8px solid transparent",
                        borderLeft: "13px solid #07548F",
                      }}
                    />
                  )}
                </span>
                <span style={{ minWidth: 0 }}>
                  <span
                    style={{
                      display: "block",
                      color: "#FFFFFF",
                      fontSize: isPhone ? 14 : 16,
                      fontWeight: 950,
                      lineHeight: 1.2,
                    }}
                  >
                    {legacyAudioState === "playing"
                      ? "Pause message"
                      : legacyAudioState === "paused"
                        ? "Resume message"
                        : legacyAudioSupported
                          ? "Listen to the lesson"
                          : "Read-aloud unavailable"}
                  </span>
                  <span
                    style={{
                      display: "block",
                      marginTop: 3,
                      color: "rgba(255,255,255,0.78)",
                      fontSize: isPhone ? 9.5 : 10.8,
                      fontWeight: 750,
                      lineHeight: 1.25,
                    }}
                  >
                    Full lesson and real-life question {"\u00B7"} device voice
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 2,
                    height: 26,
                    color: "#79D4FF",
                  }}
                >
                  {[8, 14, 22, 16, 26, 18, 12, 20, 10].map((height, index) => (
                    <span
                      key={`${height}-${index}`}
                      style={{
                        width: 2,
                        height,
                        borderRadius: 999,
                        background: "currentColor",
                        opacity: 0.92,
                      }}
                    />
                  ))}
                </span>
                <span
                  aria-hidden="true"
                  style={{
                    display: "grid",
                    placeItems: "center",
                    width: 30,
                    height: 30,
                    borderRadius: 999,
                    border: "1px solid rgba(255,255,255,0.34)",
                    color: "#FFFFFF",
                    background: "rgba(255,255,255,0.12)",
                    fontSize: 17,
                    fontWeight: 950,
                  }}
                >
                  {legacyAudioState === "playing" ? "||" : ">"}
                </span>
              </span>
            </StableButton>
              </div>
            </div>
          ) : null}

          {isDecisionCase ? (
            <div
              data-testid="market-wisdom-decision-case"
              style={{
                marginTop: 12,
                padding: 14,
                borderRadius: 18,
                background: "linear-gradient(180deg, #FFFDF5 0%, #F7FAFF 100%)",
                border: "1px solid rgba(185, 135, 38, 0.28)",
                boxShadow: "0 14px 28px rgba(10,24,49,0.07)",
                display: "grid",
                gap: 12,
              }}
            >
              <div
                data-testid="market-wisdom-case-meta"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  flexWrap: "wrap",
                  padding: "0 2px",
                }}
              >
                <span
                  style={{
                    ...badge(false),
                    color: "#72510F",
                    background: "rgba(255, 239, 184, 0.72)",
                    border: "1px solid rgba(185, 135, 38, 0.34)",
                  }}
                >
                  {marketWisdomCaseStatus}
                </span>
                <span style={{ color: DASHBOARD_BRAND.helper, fontSize: 11.5, fontWeight: 800 }}>
                  Source: {safeStr((activeWisdom as any)?.sourceAttribution) || "GSN approved Legacy case library"}
                </span>
              </div>
              <details
                data-market-wisdom-case-details="closed-by-default"
                style={{
                  margin: "-2px",
                  border: "1px solid rgba(15,59,116,0.14)",
                  borderRadius: 14,
                  overflow: "hidden",
                  background: "rgba(255,255,255,0.52)",
                }}
              >
                <summary
                  style={{
                    cursor: "pointer",
                    listStyle: "none",
                    padding: "12px 13px",
                    color: DASHBOARD_BRAND.ink,
                    fontSize: 14,
                    fontWeight: 900,
                  }}
                >
                  {legacyCaseTitle}
                </summary>
                <div style={{ display: "grid", gap: 12, padding: "0 13px 13px" }}>
              <div>
                <div style={{ color: "#72510F", fontSize: 11.5, fontWeight: 900, letterSpacing: 0.3 }}>
                  SITUATION
                </div>
                {safeStr((activeWisdom as any)?.story) ? (
                  <div
                    data-testid="market-wisdom-story"
                    style={{
                      marginTop: 8,
                      padding: "13px 14px",
                      borderLeft: "4px solid #B8892D",
                      borderRadius: 14,
                      color: DASHBOARD_BRAND.ink,
                      background: "linear-gradient(135deg, #FFFDF7 0%, #F7FBFF 100%)",
                      fontSize: 14,
                      lineHeight: 1.62,
                    }}
                  >
                    {safeStr((activeWisdom as any)?.story)}
                  </div>
                ) : null}
              </div>

                <div style={{ display: "grid", gap: 12, padding: "0 13px 13px" }}>
                  <div>
                <div style={{ color: "#72510F", fontSize: 11.5, fontWeight: 900, letterSpacing: 0.3 }}>
                  DECISION
                </div>
                <div style={{ marginTop: 4, color: DASHBOARD_BRAND.ink, fontSize: 15, fontWeight: 800, lineHeight: 1.5 }}>
                  {marketWisdomDecisionPrompt}
                </div>
              </div>

              <div style={{ display: "grid", gap: 8 }}>
                {marketWisdomDecisionChoices.map((choice: any) => {
                  const choiceId = safeStr(choice?.id);
                  const selected = marketWisdomCaseChoice === choiceId;
                  return (
                    <button
                      key={choiceId}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setMarketWisdomCaseChoice(choiceId)}
                      style={{
                        fontFamily: "inherit",
                        textAlign: "left",
                        padding: "10px 12px",
                        borderRadius: 12,
                        color: DASHBOARD_BRAND.ink,
                        background: selected ? "rgba(224, 239, 255, 0.94)" : "rgba(255,255,255,0.82)",
                        border: selected ? "2px solid #2C83D8" : "1px solid rgba(15,59,116,0.16)",
                        fontSize: 13,
                        fontWeight: selected ? 900 : 700,
                        lineHeight: 1.4,
                        cursor: "pointer",
                      }}
                    >
                      {safeStr(choice?.label)}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setMarketWisdomCaseRevealed(true)}
                style={{
                  border: 0,
                  fontFamily: "inherit",
                  padding: "11px 14px",
                  borderRadius: 13,
                  color: "#FFFFFF",
                  background: "linear-gradient(135deg, #0D5DAA 0%, #236FB8 100%)",
                  fontSize: 14,
                  fontWeight: 900,
                  cursor: "pointer",
                }}
              >
                {marketWisdomCaseRevealed ? "Outcome revealed" : "See what happened"}
              </button>

              {marketWisdomCaseRevealed ? (
                <div
                  style={{
                    display: "grid",
                    gap: 11,
                    paddingTop: 2,
                    borderTop: "1px solid rgba(15,59,116,0.12)",
                  }}
                >
                  <div>
                    <div style={{ color: "#72510F", fontSize: 11.5, fontWeight: 900, letterSpacing: 0.3 }}>
                      SEE WHAT HAPPENED
                    </div>
                    <div style={{ marginTop: 4, color: DASHBOARD_BRAND.ink, fontSize: 13.5, lineHeight: 1.56 }}>
                      {safeStr((activeWisdom as any)?.outcome)}
                    </div>
                  </div>
                  <div>
                    <div style={{ color: "#72510F", fontSize: 11.5, fontWeight: 900, letterSpacing: 0.3 }}>
                      WHY IT HAPPENED
                    </div>
                    <div style={{ marginTop: 4, color: DASHBOARD_BRAND.ink, fontSize: 13.5, lineHeight: 1.56 }}>
                      {safeStr((activeWisdom as any)?.mechanism)}
                    </div>
                  </div>
                  {safeStr((activeWisdom as any)?.explanation) &&
                  safeStr((activeWisdom as any)?.explanation) !== safeStr((activeWisdom as any)?.mechanism) ? (
                    <div>
                      <div style={{ color: "#72510F", fontSize: 11.5, fontWeight: 900, letterSpacing: 0.3 }}>
                        WHY IT MATTERS
                      </div>
                      <div style={{ marginTop: 4, color: DASHBOARD_BRAND.ink, fontSize: 13.5, lineHeight: 1.56 }}>
                        {safeStr((activeWisdom as any)?.explanation)}
                      </div>
                    </div>
                  ) : null}
                  <div>
                    <div style={{ color: "#72510F", fontSize: 11.5, fontWeight: 900, letterSpacing: 0.3 }}>
                      PRINCIPLE
                    </div>
                    <div style={{ marginTop: 4, color: DASHBOARD_BRAND.ink, fontSize: 14, fontWeight: 800, lineHeight: 1.5 }}>
                      {safeStr((activeWisdom as any)?.principle || signalText)}
                    </div>
                  </div>
                  {safeStr((activeWisdom as any)?.proofNextWeek) ? (
                    <div>
                      <div style={{ color: "#72510F", fontSize: 11.5, fontWeight: 900, letterSpacing: 0.3 }}>
                        NEXT WEEK CHECK
                      </div>
                      <div style={{ marginTop: 4, color: DASHBOARD_BRAND.ink, fontSize: 13.5, lineHeight: 1.56 }}>
                        {safeStr((activeWisdom as any)?.proofNextWeek)}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}
                </div>
                </div>
              </details>
            </div>
          ) : null}
          <details
            key={activeWisdomPublicId || "legacy-daily-fallback"}
            data-dashboard-legacy-details="closed-by-default"
            style={{
              marginTop: 12,
              border: "1px solid rgba(57,128,177,0.20)",
              borderRadius: 17,
              overflow: "hidden",
              background: "rgba(255,255,255,0.82)",
              boxShadow: "0 10px 24px rgba(22,65,94,0.08)",
            }}
          >
            <StableDisclosureSummary
              debugId="dashboard.market-wisdom.open-lesson"
              stableHeight={isPhone ? 62 : 66}
              onPointerDown={stopDashboardPointerEvent}
              onMouseDown={stopDashboardPointerEvent}
              style={{
                padding: isPhone ? "8px 12px" : "9px 16px",
                color: "#103A60",
                background: "linear-gradient(180deg, #FFFFFF 0%, #F3F9FD 100%)",
              }}
            >
              <span
                style={{
                  width: "100%",
                  display: "grid",
                  gridTemplateColumns: "auto minmax(0, 1fr) auto",
                  gap: 10,
                  alignItems: "center",
                  textAlign: "left",
                }}
              >
                <GsnLegacyIcon name="document" size={isPhone ? 34 : 38} />
                <span style={{ minWidth: 0 }}>
                  <span
                    style={{
                      display: "block",
                      color: "#103A60",
                      fontSize: isPhone ? 12.5 : 14,
                      fontWeight: 950,
                      lineHeight: 1.2,
                    }}
                  >
                    {legacyToolsTitle}
                  </span>
                  <span
                    style={{
                      display: "block",
                      marginTop: 3,
                      color: "#60758A",
                      fontSize: isPhone ? 9.2 : 10.4,
                      fontWeight: 750,
                      lineHeight: 1.25,
                    }}
                  >
                    {legacyToolsSubtitle}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  style={{
                    color: "#0A5B97",
                    fontSize: 23,
                    fontWeight: 900,
                  }}
                >
                  +
                </span>
              </span>
            </StableDisclosureSummary>
            <div
              data-dashboard-legacy-secondary="collapsed"
              style={{
                display: "grid",
                gap: 12,
                padding: isPhone ? "14px 18px 18px" : "16px 28px 22px",
                borderTop: "1px solid rgba(184,137,45,0.16)",
              }}
            >
              {activeWisdom ? (
                <div style={{ display: "grid", gap: 12 }}>
                  {isDecisionCase ? (
                    <div
                      style={{
                        padding: "10px 0 10px 11px",
                        borderLeft: "3px solid rgba(198,146,46,0.78)",
                        background:
                          "linear-gradient(90deg, rgba(255,242,197,0.52) 0%, rgba(255,252,242,0) 88%)",
                        color: "#5B4726",
                        fontSize: 12.2,
                        lineHeight: 1.55,
                      }}
                    >
                      <strong style={{ color: "#8A5B12" }}>Why it matters:</strong>{" "}
                      {legacyLesson.explanation || legacyLesson.businessApplication || legacyLesson.reason}
                    </div>
                  ) : (
                    <>
                  <div
                    style={{
                      color: "#40566D",
                      fontSize: 12.5,
                      fontWeight: 650,
                      lineHeight: 1.58,
                    }}
                  >
                    <strong style={{ color: "#173654" }}>In simple words:</strong>{" "}
                    {legacyLesson.explanation}
                  </div>

                  <div
                    style={{
                      padding: "10px 0 10px 11px",
                      borderLeft: "3px solid rgba(37,122,98,0.72)",
                      background:
                        "linear-gradient(90deg, rgba(229,247,239,0.62) 0%, rgba(250,253,251,0) 88%)",
                      color: "#315F54",
                      fontSize: 12.2,
                      lineHeight: 1.55,
                    }}
                  >
                    <strong style={{ color: "#17614E" }}>Use it in business:</strong>{" "}
                    {legacyLesson.businessApplication}
                  </div>

                  <div
                    style={{
                      padding: "10px 0 10px 11px",
                      borderTop: "1px solid rgba(184,137,45,0.18)",
                      borderLeft: "3px solid rgba(198,146,46,0.78)",
                      background:
                        "linear-gradient(90deg, rgba(255,242,197,0.52) 0%, rgba(255,252,242,0) 88%)",
                      color: "#5B4726",
                      fontSize: 12.2,
                      lineHeight: 1.55,
                    }}
                  >
                    <strong style={{ color: "#8A5B12" }}>Why this helps:</strong>{" "}
                    {legacyLesson.reason}
                  </div>
                    </>
                  )}

                  <div
                    style={{
                      padding: "10px 0 10px 11px",
                      borderTop: "1px solid rgba(23,54,84,0.10)",
                      borderLeft: "3px solid rgba(46,125,172,0.72)",
                      background:
                        "linear-gradient(90deg, rgba(218,241,252,0.54) 0%, rgba(247,252,255,0) 88%)",
                      color: "#365E78",
                      fontSize: 11.5,
                      lineHeight: 1.5,
                    }}
                  >
                    <strong style={{ color: "#1C668F" }}>How GSN helps:</strong>{" "}
                    {legacyLesson.capability}
                  </div>

                  {legacyLesson.warning ? (
                    <div
                      style={{
                        padding: "9px 0 9px 11px",
                        borderLeft: "3px solid rgba(166,81,66,0.62)",
                        background:
                          "linear-gradient(90deg, rgba(250,231,226,0.54) 0%, rgba(255,252,250,0) 88%)",
                        color: "#765148",
                        fontSize: 11.4,
                        lineHeight: 1.5,
                      }}
                    >
                      <strong style={{ color: "#944B3D" }}>One caution:</strong>{" "}
                      {legacyLesson.warning}
                    </div>
                  ) : null}

                  <div
                    style={{
                      paddingTop: 11,
                      borderTop: "1px solid rgba(23,54,84,0.10)",
                    }}
                  >
                    <div
                      style={{
                        color: "#173654",
                        fontSize: 10.5,
                        fontWeight: 950,
                        textTransform: "uppercase",
                        letterSpacing: 0.45,
                      }}
                    >
                      Audio setting
                    </div>
                    {legacyVoices.length > 1 ? (
                      <label
                        style={{
                          display: "grid",
                          gap: 4,
                          marginTop: 7,
                          color: "#52667B",
                          fontSize: 10.5,
                          fontWeight: 800,
                        }}
                      >
                        Device voice
                        <select
                          value={legacyVoiceName}
                          onChange={(event) => {
                            legacyVoiceUserSelectedRef.current = true;
                            setLegacyVoiceName(event.target.value);
                          }}
                          disabled={legacyAudioState !== "idle"}
                          style={{
                            minWidth: 0,
                            width: "100%",
                            minHeight: 34,
                            borderRadius: 10,
                            border: "1px solid rgba(23,54,84,0.16)",
                            background: "rgba(255,255,255,0.92)",
                            color: "#173654",
                            fontSize: 10.5,
                            fontWeight: 700,
                            padding: "5px 7px",
                          }}
                        >
                          {legacyVoices.map((voice) => (
                            <option key={`${voice.name}-${voice.lang}`} value={voice.name}>
                              {voice.name} ({voice.lang})
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      <div
                        style={{
                          marginTop: 6,
                          color: "#617085",
                          fontSize: 10.5,
                          fontWeight: 750,
                          lineHeight: 1.45,
                        }}
                      >
                        Your device chooses the available voice automatically.
                      </div>
                    )}
                    <div
                      style={{
                        marginTop: 7,
                        color: legacyHasNigerianEnglishVoice ? "#1C668F" : "#617085",
                        fontSize: 10.3,
                        fontWeight: 750,
                        lineHeight: 1.45,
                      }}
                    >
                      {legacyHasNigerianEnglishVoice
                        ? "Nigerian English is available and preferred. You can still choose an older-sounding installed voice if your device offers one."
                        : legacyHasMentorStyleVoice
                          ? "This device has no Nigerian English voice, so Legacy prefers an installed mentor-style English voice. The device controls its actual age and sound."
                          : "This device provides neither Nigerian English nor a clearly named mentor-style voice. Choose the calmest installed English voice you hear."}
                    </div>
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                      gap: 8,
                    }}
                  >
                    <StableButton
                      debugId="dashboard.market-wisdom.share"
                      type="button"
                      onClick={() => void shareLegacyLesson()}
                      onPointerDown={consumeDashboardPointerEvent}
                      style={dashboardStableActionFrame({
                        ...secondaryBtn(false),
                        minHeight: 40,
                        padding: "8px 10px",
                        fontSize: 11.5,
                      })}
                    >
                      Share this lesson
                    </StableButton>
                    {marketWisdomGoalChoiceSupported ? (
                      <StableButton
                        debugId="dashboard.market-wisdom.open-focus-commitments"
                        type="button"
                        onClick={(event) =>
                          openDashboardRoute(
                            event,
                            `${DASHBOARD_TARGETS.DASHBOARD}#focus-commitments`
                          )
                        }
                        onPointerDown={consumeDashboardPointerEvent}
                        style={dashboardStableActionFrame({
                          ...secondaryBtn(false),
                          minHeight: 40,
                          padding: "8px 10px",
                          fontSize: 11.5,
                        })}
                      >
                        Open Focus Commitments
                      </StableButton>
                    ) : (
                      <StableButton
                        debugId="dashboard.market-wisdom.use-in-gsn"
                        type="button"
                        onClick={(event) => openDashboardRoute(event, legacyPractice.to)}
                        onPointerDown={consumeDashboardPointerEvent}
                        style={dashboardStableActionFrame({
                          ...secondaryBtn(false),
                          minHeight: 40,
                          padding: "8px 10px",
                          fontSize: 11.5,
                        })}
                      >
                        {legacyPractice.label}
                      </StableButton>
                    )}
                  </div>

                  <div
                    aria-live="polite"
                    style={{
                      color: "#617085",
                      fontSize: 10.5,
                      fontWeight: 700,
                      lineHeight: 1.45,
                    }}
                  >
                    {legacyShareStatus ||
                      (legacyAudioState === "playing"
                        ? "Speaking with your selected device voice."
                        : "Audio uses your device. Sharing gives value first and adds a quiet GSN invitation.")}
                  </div>

                  {legacyLesson.source ? (
                    <div
                      style={{
                        paddingTop: 8,
                        borderTop: "1px solid rgba(184,137,45,0.16)",
                        color: "#617085",
                        fontSize: 10.3,
                        lineHeight: 1.45,
                      }}
                    >
                      <strong>Source:</strong> {legacyLesson.source}
                    </div>
                  ) : null}
                </div>
              ) : null}

              <DashboardLegacyThinkApply
                key={activeWisdomPublicId || "legacy-daily-fallback"}
                challenge={legacyThinkApplyChallenge}
              />

              {marketWisdomFeedbackReady ? (
                <DashboardMarketWisdomFeedback
                  options={marketWisdomFeedbackOptions}
                  boundary={marketWisdomFeedbackBoundary}
                  onSubmit={submitMarketWisdomFeedback}
                />
              ) : null}

              {marketWisdomCommerceActionLabel && marketWisdomCommerceActionRoute ? (
                <DashboardCommerceAnalyticsCard
                  evidenceCounts={marketWisdomCommerceSignal?.evidence_counts}
                  actionLabel={marketWisdomCommerceActionLabel}
                  actionRoute={marketWisdomCommerceActionRoute}
                  isPhone={isPhone}
                  onOpenRoute={openDashboardRoute}
                  onPointerDown={consumeDashboardPointerEvent}
                />
              ) : null}
            </div>
          </details>
        </div>
      </section>

      <section
        id="most-used-apps"
        style={{
          ...pageCard(DASHBOARD_BRAND.raisedPanel),
          gridColumn: isPhone ? "1 / -1" : undefined,
          order: 70,
          display: "none",
        }}
      >
        <div
          style={{
            display: "grid",
            gap: 14,
          }}
        >
          <div
            style={{
              position: "relative",
              ...innerCard("linear-gradient(180deg, #FFFFFF 0%, #F4F9FF 100%)"),
              border: "1px solid rgba(11,99,209,0.12)",
              boxShadow: "0 16px 32px rgba(11,99,209,0.06)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                height: 4,
                background:
                  "linear-gradient(90deg, #0F3B74 0%, #0B63D1 55%, #93C5FD 100%)",
              }}
            />

            <div
              style={{
                display: "grid",
                gap: 12,
              }}
            >
              <div style={sectionLabel()}>Regular Apps</div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: isCompact
                    ? "repeat(2, minmax(0, 1fr))"
                    : "repeat(4, minmax(0, 1fr))",
                  gap: 8,
                }}
              >
                {mostUsedAppSurface.map((app, index) => (
                  <StableButton
                    debugId={`dashboard.most-used-app.${app.key}`}
                    key={`most-used-app-surface-${app.key}`}
                    type="button"
                    onClick={() => openTrackedApp(app)}
                    onPointerDown={consumeDashboardPointerEvent}
                    style={dashboardStableActionFrame({
                      width: "100%",
                      borderRadius: 12,
                      border:
                        index === 0
                          ? "1px solid rgba(29,78,216,0.18)"
                          : `1px solid ${DASHBOARD_BRAND.cardBorder}`,
                      cursor: "pointer",
                      textAlign: "center",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      minHeight: isCompact ? 34 : 36,
                      padding: isCompact ? "6px 8px" : "7px 9px",
                      boxShadow:
                        index === 0
                          ? "0 8px 16px rgba(29,78,216,0.06), inset 0 1px 0 rgba(255,255,255,0.78)"
                          : "0 6px 14px rgba(10,24,49,0.04), inset 0 1px 0 rgba(255,255,255,0.82)",
                      background:
                        index === 0
                          ? "linear-gradient(180deg, #F2F8FF 0%, #E3F0FF 100%)"
                          : DASHBOARD_BRAND.quietPanel,
                    })}
                  >
                    <div
                      style={{
                        color: "#0B1F33",
                        fontWeight: 900,
                        fontSize: isCompact ? 11.75 : 12.5,
                        lineHeight: 1.15,
                        whiteSpace: "normal",
                        overflowWrap: "anywhere",
                      }}
                    >
                      {app.label}
                    </div>
                  </StableButton>
                ))}
              </div>
            </div>
          </div>
        </div>

      </section>

      <section
        data-dashboard-neon-surface="focus"
        style={{
          gridColumn:
            isPhone && uiState.trustExpanded ? "1 / -1" : undefined,
          order: isPhone ? 60 : 90,
          marginTop: isPhone ? 0 : 14,
          ...pageCard(DASHBOARD_BRAND.raisedPanel),
          padding: isPhone ? 8 : 20,
          display: "grid",
          gap: isPhone ? 0 : 14,
          borderRadius: isPhone ? 20 : 26,
          boxShadow: isPhone
            ? DASHBOARD_NEON_SURFACE_SHADOW
            : undefined,
          ...authenticatedStaticNeonFrame(
            "cyanViolet",
            isPhone ? "vivid" : "soft"
          ),
        }}
      >
          <div
            id="focus-commitments"
            style={{
              position: "relative",
              ...innerCard("linear-gradient(180deg, #FFFFFF 0%, #F4F9FF 100%)"),
              padding: isPhone ? 0 : 16,
              border: isPhone ? "none" : "1px solid rgba(11,99,209,0.14)",
              boxShadow: isPhone
                ? "none"
                : "0 16px 34px rgba(11,99,209,0.06)",
              overflow: uiState.trustExpanded ? "visible" : "hidden",
            }}
          >
            <div
              style={{
                display: isPhone ? "none" : "block",
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                height: 4,
                background:
                  "linear-gradient(90deg, #0F3B74 0%, #0B63D1 52%, #60A5FA 100%)",
              }}
            />

            <StableButton
              debugId="dashboard.focus.toggle"
              data-dashboard-photo-card="focus"
              data-dashboard-photo-clarity={isPhone ? "full-picture" : "clear-right"}
              data-dashboard-photo-label-position={isPhone ? "top-strip" : "standard"}
              type="button"
              aria-expanded={uiState.trustExpanded}
              onClick={(event) =>
                runDashboardUiMutation(event, () =>
                  toggleUiStateFlag("trustExpanded")
                )
              }
              onPointerDown={consumeDashboardPointerEvent}
              style={{
                ...dashboardAccordionButtonStyle(
                  "1px solid rgba(11,99,209,0.14)",
                  "linear-gradient(180deg, #FFFFFF 0%, #F5F9FF 100%)"
                ),
                ...(isPhone
                  ? {
                      height: 118,
                      minHeight: 118,
                      maxHeight: 118,
                      gridTemplateColumns: "minmax(0, 1fr) auto",
                      gap: 6,
                      alignItems: "start",
                      padding: 7,
                      borderRadius: 16,
                    }
                  : {}),
                position: "relative",
                isolation: "isolate",
                backgroundColor: "#FFFFFF",
                backgroundImage: isPhone
                  ? "none"
                  : `${DASHBOARD_PHOTO_TEXT_SCRIM}, url(${dashboardFocusGrowth})`,
                backgroundPosition: "center, center",
                backgroundRepeat: "no-repeat, no-repeat",
                backgroundSize: "cover, cover",
                overflow: "hidden",
              }}
            >
              {isPhone ? (
                <img
                  data-dashboard-photo-image="focus"
                  src={dashboardFocusGrowth}
                  alt=""
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    inset: 0,
                    zIndex: 0,
                    width: "100%",
                    height: "100%",
                    display: "block",
                    objectFit: "cover",
                    objectPosition: "center",
                  }}
                />
              ) : null}
              <span
                aria-hidden="true"
                style={{
                  ...dashboardAccordionIconStyle(),
                  display: isPhone ? "none" : "inline-flex",
                }}
              >
                <DashboardSignalIcon
                  name={dashboardSectionSignal("Your Focus Commitments")}
                  size={isPhone ? 19 : 21}
                  strokeWidth={2.3}
                />
              </span>

              <span
                data-dashboard-photo-label="focus"
                style={dashboardPhotoLabelStyle}
              >
                <span style={dashboardPhotoTitleStyle}>
                  {isPhone ? "Focus" : "Your Focus Commitments"}
                </span>
                <span style={dashboardPhotoSummaryStyle}>
                  {isPhone
                    ? activeFocusCount > 0 || activeRoscaObligationCount > 0
                      ? `${activeFocusCount + activeRoscaObligationCount} active`
                      : "No active"
                    : activeFocusCount > 0 || activeRoscaObligationCount > 0
                    ? `${activeFocusCount} personal, ${activeRoscaObligationCount} ROSCA linked.`
                    : "No active commitment yet."}
                </span>
              </span>

              <span
                style={{
                  ...dashboardAccordionStatusStyle(
                    combinedFocusBehindCount > 0
                      ? "rgba(254,242,242,0.92)"
                      : combinedFocusWatchCount > 0
                      ? "rgba(255,251,235,0.94)"
                      : "rgba(240,253,244,0.92)",
                    combinedFocusBehindCount > 0
                      ? "#991B1B"
                      : combinedFocusWatchCount > 0
                      ? "#92400E"
                      : "#166534",
                    combinedFocusBehindCount > 0
                      ? "1px solid rgba(239,68,68,0.16)"
                      : combinedFocusWatchCount > 0
                      ? "1px solid rgba(245,158,11,0.16)"
                      : "1px solid rgba(34,197,94,0.16)"
                  ),
                  display: isPhone ? "none" : "inline-flex",
                }}
              >
                {combinedFocusBehindCount > 0
                  ? `Behind ${combinedFocusBehindCount}`
                  : combinedFocusWatchCount > 0
                  ? `Watch ${combinedFocusWatchCount}`
                  : "Steady"}
              </span>

              <span
                aria-hidden="true"
                style={dashboardPhotoChevronStyle(uiState.trustExpanded)}
              >
                <DashboardChevronIcon expanded={uiState.trustExpanded} />
              </span>
            </StableButton>

            {uiState.trustExpanded ? (
              <div style={{ display: "contents" }}>
            <div
              style={{
                marginTop: isPhone ? 10 : 12,
                display: isPhone ? "grid" : "flex",
                gridTemplateColumns: isPhone ? "1fr 1.25fr" : undefined,
                gap: isPhone ? 7 : 8,
                flexWrap: "wrap",
                width: isPhone ? "100%" : undefined,
              }}
            >
              {focusSummary.nextReviewLabel ? (
                <span style={badge(false)}>{focusSummary.nextReviewLabel}</span>
              ) : null}
              <span style={badge(true)}>Max 2 active</span>
              <StableButton
                debugId="dashboard.focus.composer.toggle"
                type="button"
                onClick={(event) => {
                  if (activeFocusCount >= 2) {
                    consumeDashboardButtonEvent(event);
                    setFocusComposerOpen(true);
                    return;
                  }

                  runDashboardUiMutation(event, () =>
                    setFocusComposerOpen((prev) => !prev)
                  );
                }}
                onPointerDown={consumeDashboardPointerEvent}
                aria-disabled={activeFocusCount >= 2}
                style={focusCommitmentButton(
                  activeFocusCount >= 2
                    ? {
                        opacity: 0.7,
                        cursor: "not-allowed",
                        background:
                          "linear-gradient(180deg, #F8FAFC 0%, #E2E8F0 100%)",
                      }
                    : {}
                )}
              >
                {focusComposerOpen ? "Close composer" : "Add commitment"}
              </StableButton>
              <StableButton
                debugId="dashboard.focus.open-commitments"
                type="button"
                onClick={(event) => openDashboardRoute(event, DASHBOARD_TARGETS.COMMITMENTS)}
                onPointerDown={consumeDashboardPointerEvent}
                style={focusCommitmentButton({
                  background: "linear-gradient(180deg, #EFF6FF 0%, #DBEAFE 100%)",
                  border: "1px solid rgba(37,99,235,0.18)",
                })}
              >
                Open Commitments
              </StableButton>
            </div>

            <div
              style={{
                marginTop: isPhone ? 10 : 14,
                display: "grid",
                gap: isPhone ? 8 : 10,
              }}
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                  gap: isPhone ? 6 : 8,
                }}
              >
                <div
                  style={{
                    ...statTile("#F3FBF5", "1px solid rgba(34,197,94,0.16)"),
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: isPhone ? 5 : 8,
                    padding: isPhone ? "7px 8px" : "8px 10px",
                  }}
                >
                  <div style={focusMetricLabelStyle}>On track</div>
                  <div
                    style={{
                      color: "#166534",
                      fontWeight: 900,
                      fontSize: isPhone ? 16 : 17,
                      lineHeight: 1,
                    }}
                  >
                    {combinedFocusOnTrackCount}
                  </div>
                </div>

                <div
                  style={{
                    ...statTile("#FFFBEF", "1px solid rgba(245,158,11,0.16)"),
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: isPhone ? 5 : 8,
                    padding: isPhone ? "7px 8px" : "8px 10px",
                  }}
                >
                  <div style={focusMetricLabelStyle}>Watch</div>
                  <div
                    style={{
                      color: "#92400E",
                      fontWeight: 900,
                      fontSize: isPhone ? 16 : 17,
                      lineHeight: 1,
                    }}
                  >
                    {combinedFocusWatchCount}
                  </div>
                </div>

                <div
                  style={{
                    ...statTile("#FFF5F5", "1px solid rgba(239,68,68,0.16)"),
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: isPhone ? 5 : 8,
                    padding: isPhone ? "7px 8px" : "8px 10px",
                  }}
                >
                  <div style={focusMetricLabelStyle}>Behind</div>
                  <div
                    style={{
                      color: "#991B1B",
                      fontWeight: 900,
                      fontSize: isPhone ? 16 : 17,
                      lineHeight: 1,
                    }}
                  >
                    {combinedFocusBehindCount}
                  </div>
                </div>
              </div>
            </div>

            {activeFocusCount > 0 ? (
              <div style={{ marginTop: 8, ...helperText(), fontSize: 12 }}>
                {focusSummary.disciplineLine}
              </div>
            ) : null}

            <div
              style={{
                marginTop: isPhone ? 10 : 14,
                ...innerCard("#FFFFFF"),
                border: "1px solid rgba(214,170,69,0.18)",
                display: "grid",
                gap: isPhone ? 9 : 10,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 10,
                  alignItems: "center",
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <DashboardSectionLabel label="ROSCA linked responsibilities" />
                  <div style={{ marginTop: 6, ...helperText(), fontSize: 13 }}>
                    These come from ROSCA Money In records. Focus shows them here
                    but does not create personal commitment evidence by itself.
                  </div>
                </div>
                <span style={badge(true)}>
                  {roscaObligationsLoading
                    ? "Checking"
                    : `${activeRoscaObligationCount} open`}
                </span>
              </div>

              {roscaFocusSummary.active.length > 0 ? (
                <div style={{ display: "grid", gap: 8 }}>
                  {roscaFocusSummary.active.slice(0, 4).map((item) => {
                    const statusKey = safeStr(item.status_group).toLowerCase();
                    const statusTone =
                      statusKey === "behind"
                        ? {
                            label: "Behind",
                            bg: "#FFF5F5",
                            text: "#991B1B",
                            border: "1px solid rgba(239,68,68,0.16)",
                          }
                        : statusKey === "watch" || statusKey === "partial"
                        ? {
                            label: statusKey === "partial" ? "Partial" : "Watch",
                            bg: "#FFFBEF",
                            text: "#92400E",
                            border: "1px solid rgba(245,158,11,0.16)",
                          }
                        : {
                            label: "On track",
                            bg: "#F3FBF5",
                            text: "#166534",
                            border: "1px solid rgba(34,197,94,0.16)",
                          };
                    const amountLine = `${safeStr(item.currency) || "GBP"} ${
                      safeStr(item.remaining_amount || item.amount) || "0.00"
                    }`;
                    const target = normalizeActionTargetPath(
                      item.action_url || DASHBOARD_TARGETS.MONEY_IN
                    );

                    return (
                      <div
                        key={`rosca-focus-${item.id}`}
                        style={{
                          ...statTile(statusTone.bg, statusTone.border),
                          display: "grid",
                          gridTemplateColumns: isCompact
                            ? "1fr"
                            : "minmax(0, 1fr) auto",
                          gap: isPhone ? 8 : 10,
                          alignItems: "center",
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              color: "#0B1F33",
                              fontWeight: 900,
                              fontSize: isPhone ? 14 : 15,
                              lineHeight: 1.3,
                              overflowWrap: "anywhere",
                            }}
                          >
                            {safeStr(item.cycle_title) || "ROSCA cycle"} - Round{" "}
                            {Number(item.round_number || 0) || "?"}
                          </div>
                          <div
                            style={{
                              marginTop: 6,
                              display: "flex",
                              gap: 7,
                              flexWrap: "wrap",
                              alignItems: "center",
                            }}
                          >
                            <span
                              style={{
                                ...badge(false),
                                background: statusTone.bg,
                                color: statusTone.text,
                              }}
                            >
                              {statusTone.label}
                            </span>
                            <span style={badge(false)}>{amountLine}</span>
                            {safeStr(item.due_at) ? (
                              <span style={badge(false)}>
                                Due {formatDateLabel(item.due_at || "")}
                              </span>
                            ) : null}
                          </div>
                          <div
                            style={{
                              marginTop: 7,
                              ...helperText(),
                              fontSize: 12,
                              lineHeight: 1.45,
                            }}
                          >
                            {safeStr(item.plain_language) ||
                              "Open Money In to handle this ROSCA contribution."}
                          </div>
                          {safeStr(item.reference_display) ? (
                            <div
                              style={{
                                marginTop: 6,
                                ...helperText(),
                                fontSize: 11,
                                overflowWrap: "anywhere",
                              }}
                            >
                              Ref: {safeStr(item.reference_display)}
                            </div>
                          ) : null}
                        </div>

                        <StableButton
                          debugId={`dashboard.focus.rosca.open.${item.id}`}
                          type="button"
                          onClick={(event) => openDashboardRoute(event, target)}
                          onPointerDown={consumeDashboardPointerEvent}
                          style={focusCommitmentButton({
                            minHeight: isPhone ? 42 : 40,
                            padding: isPhone ? "8px 10px" : "8px 12px",
                          })}
                        >
                          {safeStr(item.action_label) || "Open Money In"}
                        </StableButton>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={{ ...helperText(), fontSize: 13 }}>
                  {roscaObligationsLoading
                    ? "Checking open ROSCA responsibilities."
                    : "No open ROSCA responsibility right now."}
                </div>
              )}
            </div>

            {focusComposerOpen ? (
              <div
                style={{
                  marginTop: 14,
                  ...innerCard("#FFFFFF"),
                  border: "1px solid rgba(11,99,209,0.10)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 10,
                    alignItems: "center",
                    flexWrap: "wrap",
                  }}
                >
                  <div>
                    <DashboardSectionLabel label="Your new commitment" />
                    <div style={{ marginTop: 6, ...helperText(), fontSize: 13 }}>
                      Turn savings, business, repayment, or service targets into
                      visible follow-through.
                    </div>
                  </div>

                  <div style={dashboardActionGrid(isCompact ? 96 : 120)}>
                    <StableButton
                      debugId="dashboard.focus.template.savings"
                      type="button"
                      onClick={(event) =>
                        runDashboardUiMutation(event, () =>
                          prefillFocusDraft("savings")
                        )
                      }
                      onPointerDown={consumeDashboardPointerEvent}
                      style={focusCommitmentButton()}
                    >
                      Savings idea
                    </StableButton>
                    <StableButton
                      debugId="dashboard.focus.template.business"
                      type="button"
                      onClick={(event) =>
                        runDashboardUiMutation(event, () =>
                          prefillFocusDraft("business")
                        )
                      }
                      onPointerDown={consumeDashboardPointerEvent}
                      style={focusCommitmentButton()}
                    >
                      Business idea
                    </StableButton>
                    <StableButton
                      debugId="dashboard.focus.template.repayment"
                      type="button"
                      onClick={(event) =>
                        runDashboardUiMutation(event, () =>
                          prefillFocusDraft("repayment")
                        )
                      }
                      onPointerDown={consumeDashboardPointerEvent}
                      style={focusCommitmentButton()}
                    >
                      Repayment idea
                    </StableButton>
                  </div>
                </div>

                <div
                  style={{
                    marginTop: 14,
                    display: "grid",
                    gridTemplateColumns: isCompact
                      ? "1fr"
                      : "minmax(0, 1.3fr) repeat(4, minmax(120px, 1fr))",
                    gap: 10,
                  }}
                >
                  <input
                    value={focusDraft.title}
                    onChange={(event) =>
                      setFocusDraft((prev) => ({
                        ...prev,
                        title: event.target.value,
                      }))
                    }
                    placeholder="Commitment title"
                    style={fieldInputStyle()}
                  />

                  <select
                    value={focusDraft.category}
                    onChange={(event) =>
                      setFocusDraft((prev) => ({
                        ...prev,
                        category: event.target.value as FocusCommitmentCategory,
                      }))
                    }
                    style={fieldInputStyle()}
                  >
                    <option value="savings">Savings</option>
                    <option value="business">Business</option>
                    <option value="sales">Sales</option>
                    <option value="inventory">Inventory</option>
                    <option value="service">Service</option>
                    <option value="repayment">Repayment</option>
                    <option value="community">Community</option>
                    <option value="volunteer">Volunteer</option>
                    <option value="payment">Payment</option>
                    <option value="delivery">Delivery</option>
                    <option value="followup">Follow-up</option>
                    <option value="project">Project</option>
                    <option value="attendance">Attendance</option>
                  </select>

                  <input
                    type="number"
                    min="0"
                    value={focusDraft.targetValue}
                    onChange={(event) =>
                      setFocusDraft((prev) => ({
                        ...prev,
                        targetValue: event.target.value,
                      }))
                    }
                    placeholder="Target"
                    style={fieldInputStyle()}
                  />

                  <input
                    value={focusDraft.unit}
                    onChange={(event) =>
                      setFocusDraft((prev) => ({
                        ...prev,
                        unit: event.target.value,
                      }))
                    }
                    placeholder="Unit"
                    style={fieldInputStyle()}
                  />

                  <input
                    type="date"
                    value={focusDraft.dueDate}
                    onChange={(event) =>
                      setFocusDraft((prev) => ({
                        ...prev,
                        dueDate: event.target.value,
                      }))
                    }
                    style={fieldInputStyle()}
                  />
                </div>

                <div
                  style={{
                    marginTop: 10,
                    display: "grid",
                    gridTemplateColumns: isCompact
                      ? "1fr"
                      : "180px minmax(0, 1fr)",
                    gap: 10,
                  }}
                >
                  <select
                    value={focusDraft.cadence}
                    onChange={(event) =>
                      setFocusDraft((prev) => ({
                        ...prev,
                        cadence: event.target.value as FocusCommitmentCadence,
                      }))
                    }
                    style={fieldInputStyle()}
                  >
                    <option value="weekly">Weekly review</option>
                    <option value="monthly">Monthly review</option>
                  </select>

                  <textarea
                    value={focusDraft.note}
                    onChange={(event) =>
                      setFocusDraft((prev) => ({
                        ...prev,
                        note: event.target.value,
                      }))
                    }
                    placeholder="What was promised and why it matters"
                    style={fieldTextareaStyle()}
                  />
                </div>

                <div
                  style={{
                    marginTop: 10,
                    display: "grid",
                    gridTemplateColumns: isCompact
                      ? "1fr"
                      : "minmax(0, 1fr) 180px minmax(0, 1fr)",
                    gap: 10,
                  }}
                >
                  <input
                    value={focusDraft.responsibleParty}
                    onChange={(event) =>
                      setFocusDraft((prev) => ({
                        ...prev,
                        responsibleParty: event.target.value,
                      }))
                    }
                    placeholder="Who promised"
                    style={fieldInputStyle()}
                  />

                  <select
                    value={focusDraft.privacyLevel}
                    onChange={(event) =>
                      setFocusDraft((prev) => ({
                        ...prev,
                        privacyLevel: event.target
                          .value as FocusCommitmentPrivacyLevel,
                      }))
                    }
                    style={fieldInputStyle()}
                  >
                    <option value="private">Private</option>
                    <option value="community-admin">Admin-visible</option>
                    <option value="evidence-ready">Evidence-ready</option>
                  </select>

                  <input
                    value={focusDraft.externalLink}
                    onChange={(event) =>
                      setFocusDraft((prev) => ({
                        ...prev,
                        externalLink: event.target.value,
                      }))
                    }
                    placeholder="WhatsApp, sheet, or tool link"
                    style={fieldInputStyle()}
                  />
                </div>

                <div
                  style={{
                    marginTop: 12,
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 10,
                    alignItems: "center",
                    flexWrap: "wrap",
                  }}
                >
                  <div style={{ ...helperText(), fontSize: 13 }}>
                    {activeFocusCount >= 2
                      ? "You already have 2 active commitments. Complete or archive one before adding another."
                      : "Two active commitments maximum keeps execution clear and reviewable."}
                  </div>

                  <div style={dashboardActionGrid(isCompact ? 118 : 136)}>
                    <StableButton
                      debugId="dashboard.focus.composer.cancel"
                      type="button"
                      onClick={(event) =>
                        runDashboardUiMutation(event, () => {
                          resetFocusDraft();
                          setFocusComposerOpen(false);
                        })
                      }
                      onPointerDown={consumeDashboardPointerEvent}
                      style={focusCommitmentButton()}
                    >
                      Cancel
                    </StableButton>

                    <StableButton
                      debugId="dashboard.focus.composer.save"
                      type="button"
                      onClick={(event) => {
                        if (!safeStr(focusDraft.title) || activeFocusCount >= 2) {
                          consumeDashboardButtonEvent(event);
                          return;
                        }

                        runDashboardUiMutation(event, saveFocusCommitment);
                      }}
                      onPointerDown={consumeDashboardPointerEvent}
                      aria-disabled={
                        !safeStr(focusDraft.title) || activeFocusCount >= 2
                      }
                      style={focusCommitmentButton(
                        !safeStr(focusDraft.title) || activeFocusCount >= 2
                          ? {
                              opacity: 0.7,
                              cursor: "not-allowed",
                              background:
                                "linear-gradient(180deg, #F8FAFC 0%, #E2E8F0 100%)",
                            }
                          : {
                              background:
                                "linear-gradient(180deg, #FFFFFF 0%, #F3F7FC 100%)",
                          }
                      )}
                    >
                      Save commitment
                    </StableButton>
                  </div>
                </div>
              </div>
            ) : null}

            <div style={{ marginTop: 14, display: "grid", gap: 12 }}>
              {focusSummary.active.length > 0 ? (
                focusSummary.active.map((item) => {
                  const dueIntel = getFocusCommitmentDueIntelligence(item);
                  const status = dueIntel.status;
                  const meta = focusStatusMeta(status);

                  return (
                    <div
                      key={`focus-commitment-${item.id}`}
                      style={{
                        ...innerCard("#FFFFFF"),
                        border: meta.border,
                        background:
                          status === "onTrack"
                            ? "linear-gradient(180deg, #FFFFFF 0%, #F7FCF8 100%)"
                            : status === "watch"
                            ? "linear-gradient(180deg, #FFFFFF 0%, #FFFBEF 100%)"
                            : status === "behind"
                            ? "linear-gradient(180deg, #FFFFFF 0%, #FFF5F5 100%)"
                            : "linear-gradient(180deg, #FFFFFF 0%, #F3FBF5 100%)",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          gap: 10,
                          alignItems: "center",
                          flexWrap: "wrap",
                        }}
                      >
                        <div>
                          <div
                            style={{
                              color: "#0B1F33",
                              fontWeight: 900,
                              fontSize: 18,
                              lineHeight: 1.3,
                            }}
                          >
                            {item.title}
                          </div>

                          <div
                            style={{
                              marginTop: 8,
                              display: "flex",
                              gap: 8,
                              flexWrap: "wrap",
                            }}
                          >
                            <span style={badge(true)}>
                              {focusCategoryLabel(item.category)}
                            </span>
                            <span
                              style={{
                                ...badge(false),
                                background: meta.bg,
                                color: meta.text,
                              }}
                            >
                              {meta.label}
                            </span>
                            <span
                              style={{
                                ...badge(false),
                                background: meta.bg,
                                color: meta.text,
                              }}
                            >
                              {dueIntel.label}
                            </span>
                            <span style={badge(false)}>
                              {item.cadence === "weekly" ? "Weekly" : "Monthly"} review
                            </span>
                            {safeStr(item.responsibleParty) ? (
                              <span style={badge(false)}>
                                Who: {safeStr(item.responsibleParty)}
                              </span>
                            ) : null}
                            <span style={badge(false)}>
                              {focusPrivacyLabel(item.privacyLevel)}
                            </span>
                            {isOpenableFocusExternalLink(item.externalLink) ? (
                              <span style={badge(false)}>Linked tool</span>
                            ) : null}
                          </div>
                        </div>

                        <div
                          style={{
                            display: "grid",
                            gap: 6,
                            textAlign: isCompact ? "left" : "right",
                          }}
                        >
                          <div
                            style={{
                              color: "#0B1F33",
                              fontWeight: 900,
                              fontSize: 15,
                              lineHeight: 1.25,
                            }}
                          >
                            {formatFocusProgress(
                              item.currentValue,
                              item.targetValue,
                              item.unit
                            )}
                          </div>
                          <div
                            style={{
                              ...helperText(),
                              color: meta.text,
                              fontSize: 12,
                              fontWeight: 800,
                            }}
                          >
                            {dueIntel.detail}
                          </div>
                        </div>
                      </div>

                      {safeStr(item.note) ? (
                        <div style={{ marginTop: 10, ...helperText() }}>{item.note}</div>
                      ) : null}

                      <div
                        style={{
                          marginTop: 12,
                          display: "grid",
                          gridTemplateColumns: isCompact
                            ? "1fr"
                            : "repeat(3, minmax(0, 1fr))",
                          gap: 10,
                        }}
                      >
                        <div
                          style={statTile(
                            "#F8FBFF",
                            "1px solid rgba(11,99,209,0.08)"
                          )}
                        >
                          <DashboardSectionLabel label="Your next review" />
                          <div
                            style={{
                              marginTop: 8,
                              color: "#0B1F33",
                              fontWeight: 900,
                              lineHeight: 1.32,
                            }}
                          >
                            {formatDateLabel(item.nextCheckInDate)}
                          </div>
                        </div>

                        <div
                          style={statTile(
                            "#FFFFFF",
                            "1px solid rgba(11,31,51,0.08)"
                          )}
                        >
                          <DashboardSectionLabel label="Days left" />
                          <div
                            style={{
                              marginTop: 8,
                              color: "#0B1F33",
                              fontWeight: 900,
                              lineHeight: 1.32,
                            }}
                          >
                            {focusRelativeDateLabel(dueIntel.dueIn, "Due")}
                          </div>
                        </div>

                        <div style={statTile(meta.bg, meta.border)}>
                          <DashboardSectionLabel label="Your execution signal" />
                          <div
                            style={{
                              marginTop: 8,
                              color: meta.text,
                              fontWeight: 900,
                              lineHeight: 1.32,
                            }}
                          >
                            {dueIntel.label}
                          </div>
                        </div>
                      </div>

                      <div
                        style={{
                          marginTop: 12,
                          display: "grid",
                          gridTemplateColumns: isCompact
                            ? "repeat(2, minmax(0, 1fr))"
                            : "minmax(0, 180px) repeat(4, auto)",
                          gap: 8,
                          alignItems: "center",
                        }}
                      >
                        <input
                          value={focusObstacleDrafts[item.id] ?? ""}
                          onChange={(event) =>
                            setFocusObstacleDrafts((prev) => ({
                              ...prev,
                              [item.id]: event.target.value,
                            }))
                          }
                          placeholder="Optional: what is blocking or slowing this?"
                          style={{
                            ...fieldInputStyle(),
                            minHeight: 38,
                            gridColumn: "1 / -1",
                          }}
                        />
                        <input
                          type="number"
                          min="0"
                          value={focusProgressDrafts[item.id] ?? ""}
                          onChange={(event) =>
                            setFocusProgressDrafts((prev) => ({
                              ...prev,
                              [item.id]: event.target.value,
                            }))
                          }
                          placeholder={`Update ${item.unit}`}
                          style={{
                            ...fieldInputStyle(),
                            minHeight: 38,
                            gridColumn: isCompact ? "1 / -1" : undefined,
                          }}
                        />

                        <StableButton
                          debugId={`dashboard.focus.check-in.${item.id}`}
                          type="button"
                          onClick={(event) =>
                            runDashboardUiMutation(event, () =>
                              submitFocusCheckIn(item.id)
                            )
                          }
                          onPointerDown={consumeDashboardPointerEvent}
                          style={focusCommitmentButton()}
                        >
                          Check in
                        </StableButton>

                        <StableButton
                          debugId={`dashboard.focus.replan.${item.id}`}
                          type="button"
                          onClick={(event) =>
                            runDashboardUiMutation(event, () =>
                              replanFocusCommitment(item.id)
                            )
                          }
                          onPointerDown={consumeDashboardPointerEvent}
                          style={focusCommitmentButton()}
                        >
                          Replan
                        </StableButton>

                        <StableButton
                          debugId={`dashboard.focus.complete.${item.id}`}
                          type="button"
                          onClick={(event) =>
                            runDashboardUiMutation(event, () =>
                              completeFocusCommitment(item.id)
                            )
                          }
                          onPointerDown={consumeDashboardPointerEvent}
                          style={focusCommitmentButton()}
                        >
                          Complete
                        </StableButton>

                        {isOpenableFocusExternalLink(item.externalLink) ? (
                          <StableButton
                            debugId={`dashboard.focus.open-linked-tool.${item.id}`}
                            type="button"
                            onClick={(event) => openFocusExternalLink(event, item)}
                            onPointerDown={consumeDashboardPointerEvent}
                            style={focusCommitmentButton()}
                          >
                            Open linked tool
                          </StableButton>
                        ) : null}
                      </div>
                    </div>
                  );
                })
              ) : (
                  <div
                    style={{
                      ...innerCard(
                        "radial-gradient(circle at top right, rgba(96,165,250,0.16) 0%, rgba(96,165,250,0) 34%), linear-gradient(180deg, #08111F 0%, #0B1F33 52%, #102A43 100%)"
                      ),
                      padding: isPhone ? 14 : 16,
                      border: "1px solid rgba(96,165,250,0.18)",
                      boxShadow:
                        "0 16px 34px rgba(10,24,49,0.18), inset 0 1px 0 rgba(255,255,255,0.08)",
                    }}
                  >
                    <div
                      style={{
                        color: "#F8FBFF",
                        fontWeight: 900,
                        fontSize: isPhone ? 17 : 18,
                        lineHeight: 1.22,
                    }}
                  >
                    No active commitment yet.
                  </div>

                  <div
                    style={{
                      marginTop: isPhone ? 6 : 8,
                      ...helperText(),
                      color: "#F8FBFF",
                      fontSize: isPhone ? 13 : 14,
                      lineHeight: isPhone ? 1.45 : 1.75,
                      maxWidth: 640,
                    }}
                  >
                    Start one or two real targets and keep them visible.
                  </div>

                  <div
                    style={{
                      marginTop: isPhone ? 12 : 14,
                      display: "grid",
                      gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                      gap: isPhone ? 7 : 8,
                    }}
                  >
                    <StableButton
                      debugId="dashboard.focus.empty-template.savings"
                      type="button"
                      onClick={(event) =>
                        runDashboardUiMutation(event, () =>
                          prefillFocusDraft("savings")
                        )
                      }
                      onPointerDown={consumeDashboardPointerEvent}
                      style={focusCommitmentButton({
                        minHeight: isPhone ? 42 : 40,
                        padding: isPhone ? "8px 7px" : "8px 12px",
                        fontSize: isPhone ? 12 : 13,
                      })}
                    >
                      Savings
                    </StableButton>

                    <StableButton
                      debugId="dashboard.focus.empty-template.business"
                      type="button"
                      onClick={(event) =>
                        runDashboardUiMutation(event, () =>
                          prefillFocusDraft("business")
                        )
                      }
                      onPointerDown={consumeDashboardPointerEvent}
                      style={focusCommitmentButton({
                        minHeight: isPhone ? 42 : 40,
                        padding: isPhone ? "8px 7px" : "8px 12px",
                        fontSize: isPhone ? 12 : 13,
                      })}
                    >
                      Business
                    </StableButton>

                    <StableButton
                      debugId="dashboard.focus.empty-template.repayment"
                      type="button"
                      onClick={(event) =>
                        runDashboardUiMutation(event, () =>
                          prefillFocusDraft("repayment")
                        )
                      }
                      onPointerDown={consumeDashboardPointerEvent}
                      style={focusCommitmentButton({
                        minHeight: isPhone ? 42 : 40,
                        padding: isPhone ? "8px 7px" : "8px 12px",
                        fontSize: isPhone ? 12 : 13,
                      })}
                    >
                      Repayment
                    </StableButton>
                  </div>
                </div>
              )}
            </div>
              </div>
            ) : null}
          </div>
      </section>

      </div>
    </div>
  );
}
