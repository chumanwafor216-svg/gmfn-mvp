import React, { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import NextActionGuide, {
  type NextActionGuideItem,
} from "../components/NextActionGuide";
import GsnInstallPrompt from "../components/GsnInstallPrompt";
import MemberCommerceProfileCard from "../components/MemberCommerceProfileCard";
import MyPipelineCreditsSection from "../components/MyPipelineCreditsSection";
import PageTopNav from "../components/PageTopNav";
import {
  PrimaryButton,
  SecondaryButton,
  StableCtaLink,
  StableDisclosureSummary,
} from "../components/StableButton";
import {
  GsnLegacyIcon,
  type GsnIconName,
} from "../components/GsnLegacyIcon";
import {
  getCurrentClan,
  getMe,
  getMySettings,
  getSelectedClanId,
  updateMyProfile,
} from "../lib/api";
import { APP_ROUTES } from "../lib/appRoutes";
import { resolveCtaTarget, type CtaIntent } from "../lib/ctaTargets";
import {
  brandHelperText,
  brandInnerCard,
  brandPageCard,
  brandSectionLabel,
  brandSoftCard,
  gmfnBrand,
} from "../styles/gmfnBrand";
import {
  GMFN_CAPABILITIES,
  getGmfnCapabilityReleaseState,
} from "../lib/gmfnCapabilities";
import { buildIdentityEvidenceCompletion } from "../lib/identityEvidenceCompletion";
import { buildTrustPassportViewModel } from "../lib/trustPassportViewModel";
import { resolveSharedProfileImage } from "../lib/profileImage";
import { isIosManualInstallTarget } from "../lib/pwaInstall";
import {
  authenticatedStaticNeonAction,
  authenticatedStaticNeonFrame,
} from "../design/authenticatedNeon";
import * as api from "../lib/api";

const CompanionSettingsPanel = lazy(
  () => import("../components/CompanionSettingsPanel")
);
type SettingsState = {
  notificationsMode: "summary" | "detailed";
  unreadFirst: boolean;
  openActionsDirectly: boolean;
  whatsappAlertsEnabled: boolean;
  demandOpportunityAlertsEnabled: boolean;
  tonePreset: "balanced-default" | "cooperative-warm" | "enterprise-green";
  preferredCurrency: string;
};

type NoticeTone = "success" | "error";
type CapabilityMapCategory =
  | "Identity & Verification"
  | "Trust & Evidence"
  | "Buying & Selling"
  | "Community & Membership"
  | "Finance & Support"
  | "Visibility & Opportunity"
  | "Security & Privacy";

type CapabilityMapDetail = {
  category: CapabilityMapCategory;
  realWorld: string;
  danger: string;
  decision: string;
  tools: string;
  where: string;
  evidence: string;
  summary: string;
};

const CAPABILITY_BENEFICIARIES: Record<number, string> = {
  1: "Community founders, leaders, members, and public readers who need to know which group they are dealing with.",
  2: "Owners, admins, members, visitors, and community administrators who need access to follow responsibility.",
  3: "New members, guests, leaders, and setup teams who need a reliable route into the intended surface.",
  4: "Community leaders and members who need official notices and follow-up to remain distinguishable from ordinary chat.",
  5: "Leaders, meeting participants, action owners, and future administrators who depend on decision memory.",
  6: "Members, communities, and people reviewing bounded identity or trust evidence before acting.",
  7: "Shop owners, sellers, service providers, and buyers using the authenticated marketplace and protected commercial paths.",
  8: "People making or answering community needs, with public guest access remaining restricted to the approved pilot boundary.",
  9: "Members, supporters, welfare teams, and community administrators reviewing support and contribution responsibility.",
  10: "Community and shop operators who need to interpret activity signals without treating them as guaranteed outcomes.",
  11: "Owners, admins, members, and approved recipients who need the correct document or bridge without opening a private door.",
  12: "Current and future leaders, administrators, members, and handover teams preserving institutional memory.",
};

type DemandSummaryRow = {
  id?: number | string | null;
  clan_id?: number | string | null;
  community_id?: number | string | null;
  marketplace_id?: number | string | null;
  title?: string | null;
  description?: string | null;
  category?: string | null;
  urgency?: string | null;
  status?: string | null;
  requester_display_name?: string | null;
  requester_name?: string | null;
  requester_nickname?: string | null;
  requester_gmfn_id?: string | null;
  requester_user_id?: number | string | null;
  user_id?: number | string | null;
  created_by_id?: number | string | null;
  created_by_user_id?: number | string | null;
  is_tagged_for_me?: boolean | null;
  is_mine?: boolean | null;
  mine?: boolean | null;
  queue_keys?: string[] | null;
  clan_name?: string | null;
  community_name?: string | null;
  marketplace_name?: string | null;
  source_label?: string | null;
  need_type?: string | null;
  visibility_scope?: string | null;
};

type SpotlightSummaryRow = {
  id?: number | string | null;
  clan_id?: number | string | null;
  source_clan_id?: number | string | null;
  community_id?: number | string | null;
  shop_id?: number | string | null;
  source_shop_id?: number | string | null;
  marketplace_shop_id?: number | string | null;
  source_product_id?: number | string | null;
  product_id?: number | string | null;
  request_id?: number | string | null;
  event_id?: number | string | null;
  action_url?: string | null;
  visibility_scope?: string | null;
  visibilityScope?: string | null;
  message?: string | null;
  content?: string | null;
  text?: string | null;
  spotlight_title?: string | null;
  spotlightTitle?: string | null;
  spotlight_description?: string | null;
  spotlightDescription?: string | null;
  source_product_title?: string | null;
  sourceProductTitle?: string | null;
  source_shop_name?: string | null;
  sourceShopName?: string | null;
  clan_name?: string | null;
  community_name?: string | null;
  marketplace_name?: string | null;
  created_at?: string | null;
};

type MemberOpportunitySource =
  | "communities"
  | "myOpenRequests"
  | "myClosedRequests"
  | "visibleRequests"
  | "spotlights"
  | "myShop";

type MemberOpportunityModel = {
  communities: any[];
  visibleRequests: DemandSummaryRow[];
  myOpenRequests: DemandSummaryRow[];
  myClosedRequests: DemandSummaryRow[];
  spotlights: SpotlightSummaryRow[];
  myShop: any | null;
  loaded: boolean;
  error: string;
  partialUnavailable: boolean;
  unavailableSources: MemberOpportunitySource[];
};

type MemberFinanceCurrencySummary = {
  currency: string;
  availableNow: number;
  heldForGuarantees: number;
};

type MemberFinanceSummary = {
  currencies: MemberFinanceCurrencySummary[];
};

const SETTINGS_STORAGE_KEY = "gmfn.myGmfnAndI.settings.v2";
const SLOW_WORKSPACE_SETTINGS_LOAD_MS = 8000;
const GSN_PUBLIC_WEBSITE_URL = "https://globalsupportnetwork.org";
const OFFICIAL_GSN_LINKS = [
  {
    label: "Website",
    url: GSN_PUBLIC_WEBSITE_URL,
    debugId: "my-gmfn.official.website",
  },
  {
    label: "LinkedIn",
    url: "https://www.linkedin.com/company/global-support-network",
    debugId: "my-gmfn.official.linkedin",
  },
  {
    label: "Facebook",
    url: "https://www.facebook.com/people/GSN-Global-Support-Network/61594363752798/",
    debugId: "my-gmfn.official.facebook",
  },
  {
    label: "Instagram",
    url: "https://www.instagram.com/globalsupportnetwork/",
    debugId: "my-gmfn.official.instagram",
  },
] as const;

const EMPTY_MEMBER_OPPORTUNITY_MODEL: MemberOpportunityModel = {
  communities: [],
  visibleRequests: [],
  myOpenRequests: [],
  myClosedRequests: [],
  spotlights: [],
  myShop: null,
  loaded: false,
  error: "",
  partialUnavailable: false,
  unavailableSources: [],
};

const DEFAULT_SETTINGS: SettingsState = {
  notificationsMode: "summary",
  unreadFirst: true,
  openActionsDirectly: true,
  whatsappAlertsEnabled: false,
  demandOpportunityAlertsEnabled: false,
  tonePreset: "balanced-default",
  preferredCurrency: "NGN",
};

function safeStr(x: any): string {
  return String(x ?? "").trim();
}

function firstTruthy(...values: any[]): string {
  for (const value of values) {
    const text = safeStr(value);
    if (text) return text;
  }
  return "";
}

function truthyEvidence(...values: any[]): boolean {
  for (const value of values) {
    if (value === true) return true;
    const text = safeStr(value).toLowerCase();
    if (
      [
        "true",
        "yes",
        "recorded",
        "verified",
        "active",
        "confirmed",
        "complete",
        "completed",
      ].includes(text)
    ) {
      return true;
    }
  }

  return false;
}

function firstPositiveNumber(...values: any[]): number {
  for (const value of values) {
    const n = Number(value || 0);
    if (Number.isFinite(n) && n > 0) return n;
  }

  return 0;
}

function moneyNumber(value: any): number {
  const amount = Number(safeStr(value).replace(/,/g, ""));
  return Number.isFinite(amount) ? amount : 0;
}

function formatMoneyAmount(value: number, currency: string): string {
  const code = safeStr(currency).toUpperCase() || "NGN";

  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: code,
      minimumFractionDigits: value % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${value.toLocaleString(undefined, {
      minimumFractionDigits: value % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    })} ${code}`;
  }
}

function rowsOf<T = any>(input: any): T[] {
  if (Array.isArray(input)) return input as T[];
  if (Array.isArray(input?.items)) return input.items as T[];
  if (Array.isArray(input?.data?.items)) return input.data.items as T[];
  if (Array.isArray(input?.results)) return input.results as T[];
  if (Array.isArray(input?.data)) return input.data as T[];
  return [];
}

function queueKeysOf(row: DemandSummaryRow): string[] {
  return Array.isArray(row?.queue_keys)
    ? row.queue_keys.map((key) => safeStr(key).toLowerCase()).filter(Boolean)
    : [];
}

function isTaggedDemand(row: DemandSummaryRow): boolean {
  return row?.is_tagged_for_me === true || queueKeysOf(row).includes("tagged_for_me");
}

function isMineDemand(row: DemandSummaryRow, me: any): boolean {
  const meGmfnId = safeStr(me?.gmfn_id).toLowerCase();
  const requesterGmfnId = safeStr(row?.requester_gmfn_id).toLowerCase();
  const meId = firstPositiveNumber(me?.id, me?.user_id);
  const requesterId = firstPositiveNumber(row?.requester_user_id, row?.user_id, row?.created_by_id, row?.created_by_user_id);
  return Boolean(
    row?.is_mine === true ||
      row?.mine === true ||
      (meGmfnId && requesterGmfnId && meGmfnId === requesterGmfnId) ||
      (meId && requesterId && meId === requesterId)
  );
}

function spotlightHasConcreteContext(row: SpotlightSummaryRow): boolean {
  const durableLinkId = firstPositiveNumber(
    row?.shop_id,
    row?.source_shop_id,
    row?.marketplace_shop_id,
    row?.source_product_id,
    row?.product_id,
    row?.request_id,
    row?.event_id
  );
  const authorisedActionUrl = firstTruthy(row?.action_url);
  const visibilityScope = safeStr(row?.visibility_scope || row?.visibilityScope).toLowerCase();

  return Boolean(
    durableLinkId ||
      authorisedActionUrl ||
      (visibilityScope === "marketplace_repost" && durableLinkId)
  );
}

function appendRouteQuery(path: string, entries: Record<string, string | number | boolean | undefined | null>): string {
  const [pathAndSearch, hash = ""] = String(path || "").split("#");
  const [basePath, search = ""] = pathAndSearch.split("?");
  const params = new URLSearchParams(search);
  Object.entries(entries).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    params.set(key, String(value));
  });
  const query = params.toString();
  return `${basePath}${query ? `?${query}` : ""}${hash ? `#${hash}` : ""}`;
}

function normalizeIdentityTrustSlip(raw: any): any | null {
  if (!raw) return null;

  const src = raw?.item || raw?.summary || raw?.trust_slip || raw?.data || raw;
  if (!src || typeof src !== "object") return null;

  return src;
}

function pageCard(bg = "#FFFFFF"): React.CSSProperties {
  return brandPageCard(bg);
}

function softCard(bg = "#F8FBFF"): React.CSSProperties {
  return brandSoftCard(bg);
}

function innerCard(bg = "#FFFFFF"): React.CSSProperties {
  return brandInnerCard(bg);
}

function routeTile(primary = false): React.CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    gap: 14,
    minHeight: 92,
    borderRadius: 18,
    border: primary
      ? "1px solid rgba(214,170,69,0.28)"
      : "1px solid rgba(15,23,42,0.08)",
    background: primary
      ? "linear-gradient(180deg, rgba(239,246,255,0.98) 0%, rgba(255,255,255,0.995) 100%)"
      : "linear-gradient(180deg, rgba(255,255,255,0.995) 0%, rgba(250,252,255,0.99) 100%)",
    padding: 14,
    textDecoration: "none",
    boxSizing: "border-box",
    touchAction: "manipulation",
    WebkitTapHighlightColor: "transparent",
    overflowAnchor: "none",
    transition: "none",
    flexShrink: 0,
    boxShadow: primary
      ? "0 16px 32px rgba(11,99,209,0.10), inset 0 1px 0 rgba(255,255,255,0.98)"
      : "0 14px 28px rgba(15,23,42,0.07), inset 0 1px 0 rgba(255,255,255,0.96)",
  };
}

function capabilityVisualRail(): React.CSSProperties {
  return {
    display: "grid",
    justifyItems: "center",
    gap: 8,
    minWidth: 0,
  };
}

function appGuideMiniIconBubble(): React.CSSProperties {
  return {
    width: 32,
    height: 32,
    borderRadius: 12,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    color: "#7A4A00",
    background: "rgba(255,255,255,0.97)",
    border: "1px solid rgba(226,192,106,0.34)",
    boxShadow:
      "0 8px 16px rgba(8,24,42,0.08), inset 0 1px 0 rgba(255,255,255,0.96)",
  };
}

function capabilityCardTop(): React.CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    minWidth: 0,
  };
}

function sectionLabel(): React.CSSProperties {
  return brandSectionLabel();
}

function helperText(): React.CSSProperties {
  return brandHelperText();
}

function memberHomeSectionTitle(): React.CSSProperties {
  return {
    margin: 0,
    color: "#07172C",
    fontSize: 16,
    lineHeight: 1.15,
    fontWeight: 1000,
    letterSpacing: 0,
  };
}

function memberHomeCard(compact = false, accent = false): React.CSSProperties {
  return {
    minHeight: compact ? 98 : 112,
    borderRadius: compact ? 16 : 18,
    border: accent ? "1px solid rgba(214,170,69,0.34)" : "1px solid rgba(15,23,42,0.08)",
    background: accent
      ? "linear-gradient(180deg, rgba(255,250,235,0.98) 0%, rgba(255,255,255,0.995) 100%)"
      : "linear-gradient(180deg, rgba(255,255,255,0.995) 0%, rgba(248,251,255,0.99) 100%)",
    padding: compact ? 12 : 14,
    boxSizing: "border-box",
    boxShadow: "0 12px 24px rgba(15,23,42,0.07), inset 0 1px 0 rgba(255,255,255,0.98)",
    minWidth: 0,
    overflow: "hidden",
  };
}

function memberHomeIconBadge(
  icon: GsnIconName,
  compact = false,
  accent = false
) {
  return (
    <span
      aria-hidden="true"
      style={{
        flex: "0 0 auto",
        width: compact ? 44 : 52,
        height: compact ? 44 : 52,
        borderRadius: compact ? 16 : 18,
        display: "inline-grid",
        placeItems: "center",
        background: accent
          ? "linear-gradient(145deg, #FFF8DF 0%, #FFFFFF 76%)"
          : "linear-gradient(145deg, #EEF6FF 0%, #FFFFFF 78%)",
        border: accent
          ? "1px solid rgba(214,170,69,0.34)"
          : "1px solid rgba(13,95,168,0.14)",
        boxShadow:
          "0 10px 20px rgba(8,24,42,0.10), inset 0 1px 0 rgba(255,255,255,0.98)",
      }}
    >
      <GsnLegacyIcon name={icon} size={compact ? 30 : 36} decorative />
    </span>
  );
}

function memberHomeSectionKicker(
  icon: GsnIconName,
  label: React.ReactNode,
  compact = false,
  accent = false
) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: compact ? 9 : 11,
        minWidth: 0,
      }}
    >
      {memberHomeIconBadge(icon, compact, accent)}
      <div style={{ minWidth: 0 }}>
        <div style={sectionLabel()}>{label}</div>
      </div>
    </div>
  );
}

function memberHomePointerLink(compact = false, primary = false): React.CSSProperties {
  return {
    minHeight: compact ? 52 : 98,
    borderRadius: compact ? 16 : 18,
    justifyContent: compact ? "center" : "flex-start",
    alignItems: "center",
    textAlign: compact ? "center" : "left",
    padding: compact ? "10px 12px" : "14px",
    fontSize: compact ? 13 : 14,
    lineHeight: 1.3,
    overflow: "hidden",
    gap: 8,
    borderColor: primary ? "rgba(214,170,69,0.48)" : undefined,
    color: primary ? "#FFFFFF" : undefined,
    background: primary
      ? "linear-gradient(180deg, #0B63D1 0%, #064C9E 100%)"
      : undefined,
    boxShadow: primary
      ? "0 14px 28px rgba(11,99,209,0.20), inset 0 1px 0 rgba(255,255,255,0.22)"
      : undefined,
  };
}

function memberHomeCompactActionLink(primary = false): React.CSSProperties {
  return {
    minHeight: 52,
    borderRadius: 16,
    justifyContent: "center",
    textAlign: "center",
    padding: "10px 12px",
    fontSize: 13,
    lineHeight: 1.2,
    overflow: "hidden",
    gap: 7,
    borderColor: primary ? "rgba(214,170,69,0.48)" : undefined,
    color: primary ? "#FFFFFF" : undefined,
    background: primary
      ? "linear-gradient(180deg, #0B63D1 0%, #064C9E 100%)"
      : undefined,
    boxShadow: primary
      ? "0 14px 28px rgba(11,99,209,0.20), inset 0 1px 0 rgba(255,255,255,0.22)"
      : undefined,
  };
}
function memberHomeSectionShell(accent = false): React.CSSProperties {
  return {
    ...innerCard("rgba(255,255,255,0.98)"),
    border: accent ? "1px solid rgba(214,170,69,0.30)" : "1px solid rgba(15,23,42,0.08)",
    boxShadow:
      "0 22px 46px rgba(7,20,36,0.13), 0 0 0 1px rgba(255,255,255,0.72), inset 0 1px 0 rgba(255,255,255,0.98)",
  };
}
function appGuidePanel(compact = false): React.CSSProperties {
  return {
    borderRadius: compact ? 20 : 24,
    border: "1px solid rgba(15,23,42,0.08)",
    background: "#FFFFFF",
    boxShadow:
      compact
        ? "0 12px 26px rgba(15,23,42,0.07), inset 0 1px 0 rgba(255,255,255,0.98)"
        : "0 18px 38px rgba(15,23,42,0.08), inset 0 1px 0 rgba(255,255,255,0.98)",
    padding: compact ? 14 : 16,
    boxSizing: "border-box",
  };
}

function appGuideDisclosureShell(): React.CSSProperties {
  return {
    borderRadius: 20,
    overflow: "hidden",
  };
}

function appGuideDisclosureSummary(compact = false): React.CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    padding: compact ? "12px 14px" : "14px 16px",
    color: "#07172C",
    fontSize: compact ? 15 : 17,
    fontWeight: 1000,
    background:
      "linear-gradient(180deg, rgba(255,255,255,0.995) 0%, rgba(247,250,255,0.98) 100%)",
    borderRadius: 20,
    border: "1px solid rgba(15,23,42,0.08)",
    boxShadow:
      "0 12px 26px rgba(15,23,42,0.07), inset 0 1px 0 rgba(255,255,255,0.98)",
  };
}

function appGuideDisclosureBody(compact = false): React.CSSProperties {
  return {
    paddingTop: compact ? 12 : 14,
    display: "grid",
    gap: compact ? 10 : 12,
  };
}

function appGuideDisclosureChevron(): React.CSSProperties {
  return {
    color: "#A7B0BE",
    fontSize: 22,
    fontWeight: 1000,
    lineHeight: 1,
    flex: "0 0 auto",
  };
}

function appNavyCard(compact = false): React.CSSProperties {
  return {
    borderRadius: compact ? 18 : 20,
    border: "1px solid rgba(255,255,255,0.10)",
    background:
      "radial-gradient(circle at 84% 22%, rgba(214,170,69,0.18) 0%, rgba(214,170,69,0) 22%), radial-gradient(circle at 92% 76%, rgba(79,128,178,0.18) 0%, rgba(79,128,178,0) 32%), linear-gradient(180deg, #071C31 0%, #082846 100%)",
    boxShadow:
      compact
        ? "0 14px 26px rgba(8,24,42,0.15), inset 0 1px 0 rgba(255,255,255,0.08)"
        : "0 18px 34px rgba(8,24,42,0.18), inset 0 1px 0 rgba(255,255,255,0.08)",
    padding: compact ? 16 : 18,
    color: "#F8FBFF",
    boxSizing: "border-box",
  };
}

function appGuideIconBox(active = false, compact = false): React.CSSProperties {
  return {
    width: compact ? 44 : 54,
    height: compact ? 44 : 54,
    borderRadius: 12,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    flex: "0 0 auto",
    background: active
      ? "linear-gradient(180deg, #071C31 0%, #082846 100%)"
      : "linear-gradient(180deg, #08233A 0%, #061827 100%)",
    border: "1px solid rgba(214,170,69,0.24)",
    color: "#F2C766",
    fontWeight: 1000,
    boxShadow:
      "0 10px 20px rgba(8,24,42,0.13), inset 0 1px 0 rgba(255,255,255,0.08)",
  };
}

function appGuideNumber(): React.CSSProperties {
  return {
    width: 24,
    height: 24,
    borderRadius: 999,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    background:
      "linear-gradient(180deg, #F2C766 0%, #D6AA45 100%)",
    color: "#08233A",
    fontSize: 11,
    fontWeight: 1000,
    flex: "0 0 auto",
    boxShadow: "0 8px 16px rgba(214,170,69,0.22)",
  };
}

function selectStyle(): React.CSSProperties {
  return {
    width: "100%",
    minHeight: 44,
    borderRadius: 14,
    border: `1px solid ${gmfnBrand.colors.lineStrong}`,
    background: gmfnBrand.colors.panel,
    padding: "11px 12px",
    fontSize: 14,
    color: gmfnBrand.colors.ink,
    outline: "none",
    boxSizing: "border-box",
    touchAction: "manipulation",
    WebkitTapHighlightColor: "transparent",
  };
}

function capabilityPagerButton(primary = false): React.CSSProperties {
  return {
    minHeight: 44,
    borderRadius: 999,
    border: primary
      ? "1px solid rgba(214,170,69,0.34)"
      : `1px solid ${gmfnBrand.colors.lineStrong}`,
    background: primary
      ? "linear-gradient(180deg, #F2C766 0%, #D6AA45 100%)"
      : "linear-gradient(180deg, #FFFFFF 0%, #EEF4FA 100%)",
    color: primary ? "#07172C" : "#12314D",
    padding: "10px 13px",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    fontSize: 13,
    fontWeight: 1000,
    lineHeight: 1,
    cursor: "pointer",
    touchAction: "manipulation",
    WebkitTapHighlightColor: "transparent",
    boxShadow: primary
      ? "0 12px 22px rgba(214,170,69,0.18)"
      : "0 8px 18px rgba(15,23,42,0.06)",
  };
}

function checkboxRow(): React.CSSProperties {
  return {
    display: "flex",
    gap: 10,
    alignItems: "flex-start",
    color: gmfnBrand.colors.ink,
    fontSize: 14,
    lineHeight: 1.6,
  };
}

function noticeCard(tone: NoticeTone): React.CSSProperties {
  return {
    ...softCard(tone === "success" ? "#F3FBF5" : "#FEF2F2"),
    color: tone === "success" ? "#166534" : "#991B1B",
    border:
      tone === "success"
        ? "1px solid rgba(34,197,94,0.16)"
        : "1px solid rgba(239,68,68,0.16)",
    fontWeight: 800,
  };
}

function routeTarget(intent: CtaIntent, communityId: number, debugId: string): string {
  return resolveCtaTarget(intent, { communityId, debugId }).to as string;
}

function publicGuideShell(): React.CSSProperties {
  return {
    minHeight: "100vh",
    padding: "14px 12px 18px",
    boxSizing: "border-box",
    background:
      "radial-gradient(circle at 16% 0%, rgba(201,154,39,0.13) 0%, rgba(201,154,39,0) 26%), radial-gradient(circle at 92% 8%, rgba(83,132,178,0.15) 0%, rgba(83,132,178,0) 28%), linear-gradient(180deg, #07131F 0%, #12304A 36%, #D9E4EF 36.1%, #EEF3F8 100%)",
    color: "#F8FBFF",
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
  };
}

function publicGuideFrame(): React.CSSProperties {
  return {
    width: "min(100%, 1160px)",
    margin: "0 auto",
    display: "grid",
    gap: 10,
  };
}

function publicGuideHeader(): React.CSSProperties {
  return {
    borderRadius: 18,
    border: "1px solid rgba(214,228,242,0.22)",
    background:
      "linear-gradient(180deg, rgba(13,31,50,0.92) 0%, rgba(7,20,35,0.98) 100%)",
    boxShadow:
      "0 18px 38px rgba(1,9,22,0.28), inset 0 1px 0 rgba(255,255,255,0.08)",
    padding: "15px",
  };
}

function publicCapabilityCard(category: string): React.CSSProperties {
  const accent =
    category === "trade"
      ? "#C8A85C"
      : category === "visibility"
      ? "#5E8CB7"
      : category === "finance"
      ? "#5E9C84"
      : category === "support"
      ? "#8B9BB0"
      : category === "community"
      ? "#6F87AD"
      : category === "identity"
      ? "#A8775B"
      : category === "work"
      ? "#7E8C9C"
      : "#1D4D76";

  return {
    position: "relative",
    overflow: "hidden",
    minHeight: 150,
    borderRadius: 16,
    border: "1px solid rgba(11,31,51,0.13)",
    background:
      `linear-gradient(90deg, ${accent} 0%, ${accent} 1%, rgba(255,255,255,0) 1.01%), radial-gradient(circle at 14% 10%, rgba(18,49,77,0.045) 0%, rgba(18,49,77,0) 30%), linear-gradient(180deg, rgba(255,255,255,0.995) 0%, rgba(242,247,252,0.985) 100%)`,
    boxShadow:
      "0 12px 24px rgba(8,24,42,0.11), inset 0 1px 0 rgba(255,255,255,0.96), inset 0 -1px 0 rgba(8,24,42,0.04)",
    padding: "15px",
  };
}

function publicCapabilityCardIos(category: string): React.CSSProperties {
  return {
    ...publicCapabilityCard(category),
    minHeight: "auto",
    padding: "13px",
    borderRadius: 16,
  };
}

function publicCapabilityIcon(): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 58,
    height: 58,
    borderRadius: 18,
    background: "rgba(255,255,255,0.97)",
    border: "1px solid rgba(226,192,106,0.34)",
    boxShadow:
      "0 12px 22px rgba(8,24,42,0.09), inset 0 1px 0 rgba(255,255,255,0.96)",
    color: "#7A4A00",
    fontSize: 27,
    lineHeight: 1,
  };
}

function publicCapabilityIconIos(): React.CSSProperties {
  return {
    ...publicCapabilityIcon(),
    width: 44,
    height: 44,
    borderRadius: 15,
  };
}

const PUBLIC_CAPABILITY_LINES: Record<number, string> = {
  1: "Gives a real group a recognised GSN identity beyond WhatsApp names, paper lists, and one person's phone.",
  2: "Separates leaders, admins, members, visitors, and public readers so access follows responsibility.",
  3: "Uses invite and QR paths so people can enter the right setup, member, document, or community flow without typing links.",
  4: "Keeps official notices, acknowledgement, availability, and follow-up evidence from being buried in chat noise.",
  5: "Connects meetings, attendance, decisions, files, action owners, and handover memory into one readable trail.",
  6: "Lets members carry bounded TrustPassport, TrustSlip, credential, identity, and verification context without calling trust automatic proof.",
  7: "Gives shops, services, products, media, Spotlight, contacts, and verification entry points one organised public home.",
  8: "Routes needs, offers, requests, and local demand into DemandBox while keeping official bulletin space protected.",
  9: "Makes welfare, support, contribution, repayment, and responsibility records easier to review without turning GSN into a bank.",
  10: "Helps leaders read attention, demand, participation, Spotlight movement, shop activity, and opportunity as bounded evidence records, not verdicts.",
  11: "Packages setup papers, QR download sheets, public links, private files, and approved bridges so people receive the right material.",
  12: "Keeps community identity, roles, documents, decisions, evidence, setup history, and handover usable after leaders or devices change.",
};

const CAPABILITY_ICON_NAMES: Record<number, GsnIconName> = {
  1: "home",
  2: "shield",
  3: "qr",
  4: "document",
  5: "check",
  6: "id",
  7: "shop",
  8: "search",
  9: "wallet",
  10: "chart",
  11: "document",
  12: "community",
};

const CAPABILITY_MAP_CATEGORIES: readonly CapabilityMapCategory[] = [
  "Identity & Verification",
  "Trust & Evidence",
  "Buying & Selling",
  "Community & Membership",
  "Finance & Support",
  "Visibility & Opportunity",
  "Security & Privacy",
];

const CAPABILITY_MAP_DETAILS: Record<number, CapabilityMapDetail> = {
  1: {
    category: "Community & Membership",
    realWorld: "Communities often exist as WhatsApp names, paper lists, informal leaders, and records kept on one person's phone.",
    danger: "When the phone, leader, or chat changes, authority, membership, public claims, and history become unclear.",
    decision: "GSN gives the group a recognised identity space before announcements, meetings, shops, support, or public claims depend on it.",
    tools: "Community Domain -> Community Profile -> Public Community Record -> Setup Pack -> Handover Notes.",
    where: "Community -> Community Home / Community Domain; Profile -> My GSN and I; Setup Pack -> Core capabilities.",
    evidence: "Community name, owner context, member boundary, setup material, public identity, and handover trail.",
    summary: "Gives a real group a recognised GSN identity beyond WhatsApp names, paper lists, and one person's phone.",
  },
  2: {
    category: "Identity & Verification",
    realWorld: "Open groups collect strangers, duplicate names, silent members, admins with too much power, and visitors nobody can place.",
    danger: "If everyone looks the same, official notices, private evidence, role authority, and member safety become weak.",
    decision: "GSN separates leaders, admins, members, visitors, and public readers so access follows responsibility.",
    tools: "Join Path -> Invite/QR Entry -> Member Review -> Admin Tools -> Role-Aware Surfaces.",
    where: "Community -> Join / Members / Admin; Profile -> My Communities.",
    evidence: "Entry path, membership status, role context, approval posture, and visible action boundary.",
    summary: "Separates leaders, admins, members, visitors, and public readers so access follows responsibility.",
  },
  3: {
    category: "Community & Membership",
    realWorld: "Manual onboarding makes people type links, search for files, ask the same questions, or enter the wrong flow.",
    danger: "Bad links and manual transfer create confusion before the community can even trust the setup process.",
    decision: "GSN uses invite and QR paths so people can enter the intended setup, member, document, or community flow quickly.",
    tools: "Invite Links -> QR Entry -> QR Download Index -> Public/Member Link Boundary.",
    where: "Community -> Invite / Join; Setup Pack -> QR Download Index; Public links -> Member entry.",
    evidence: "Invite path, QR target, document target, audience label, and access boundary.",
    summary: "Uses invite and QR paths so people can enter the right setup, member, document, or community flow without typing links.",
  },
  4: {
    category: "Community & Membership",
    realWorld: "Important notices disappear under greetings, jokes, debates, repeats, and private replies.",
    danger: "Leaders may not know who saw the announcement, who is coming, who is available, or who needs follow-up.",
    decision: "GSN keeps official notices and response evidence in a clearer lane instead of mixing them with ordinary chat noise.",
    tools: "Official Bulletin -> Acknowledgement -> Availability -> Response Signals -> Follow-Up Path.",
    where: "Community -> Bulletin / Ask Community; Dashboard -> What Matters Now.",
    evidence: "Notice source, acknowledgement, availability, response path, timestamp, and follow-up need.",
    summary: "Keeps official notices, acknowledgement, availability, and follow-up evidence from being buried in chat noise.",
  },
  5: {
    category: "Community & Membership",
    realWorld: "Meetings lose agenda, attendance, decisions, files, action owners, and reasons for past choices.",
    danger: "New leaders repeat old work, members argue from memory, and serious decisions become impossible to trace.",
    decision: "GSN connects meetings, attendance, decisions, files, action owners, and handover memory into one readable trail.",
    tools: "Meeting Notice -> Attendance / Sign-In -> Minutes -> Action Owners -> Document Links -> Handover Record.",
    where: "Community -> Meetings / Bulletin / Documents; Setup Pack -> Route and recovery map.",
    evidence: "Attendance, meeting record, decision notes, document links, action ownership, and handover context.",
    summary: "Connects meetings, attendance, decisions, files, action owners, and handover memory into one readable trail.",
  },
  6: {
    category: "Trust & Evidence",
    realWorld: "People may be known locally but still need to present bounded identity and trust context outside that circle.",
    danger: "Screenshots, nicknames, and informal introductions can expose too much private information or prove too little.",
    decision: "GSN lets members carry bounded TrustPassport, TrustSlip, credential, identity, and verification context without calling trust automatic proof.",
    tools: "GSN ID -> TrustPassport -> TrustSlip -> Community Credential -> Verification Boundary.",
    where: "Trust -> Trust Passport / TrustSlip; Community -> Member Verify; Profile -> Identity.",
    evidence: "GSN ID, credential, TrustSlip code, TrustPassport context, community source, and current verification limit.",
    summary: "Lets members carry bounded TrustPassport, TrustSlip, credential, identity, and verification context without calling trust automatic proof.",
  },
  7: {
    category: "Buying & Selling",
    realWorld: "Buyers, sellers, suppliers, and service providers often meet through messages, referrals, or marketplace posts with thin identity context.",
    danger: "A good-looking offer can hide a weak seller, a false buyer, an unreliable supplier, or a trade that leaves no usable record afterwards.",
    decision: "GSN lets both sides read shop identity, member context, TrustSlip evidence, and trade history before committing.",
    tools: "Public Shop -> Merchant Verification -> TrustSlip -> Merchant Release Rail -> Shop Diary -> Vault.",
    where: "Marketplace -> Members & Trade; Shop -> Public Shop / Vault; Trust -> TrustSlip.",
    evidence: "Shop identity, shelf activity, followers, trade records, verification links, and public shop record.",
    summary: "Lets both sides read shop identity, member context, TrustSlip evidence, and trade history before committing.",
  },
  8: {
    category: "Visibility & Opportunity",
    realWorld: "People need work, goods, services, buyers, stock, or help before the right person sees the request.",
    danger: "Opportunity is missed when demand stays hidden in private chats or gets pushed into the official bulletin.",
    decision: "GSN routes needs, offers, requests, and local demand into DemandBox while keeping official bulletin space protected.",
    tools: "Ask Community -> DemandBox -> Marketplace Needs -> Public Shop -> Response Path.",
    where: "Marketplace -> DemandBox; Community -> Ask Community; Dashboard -> What Matters Now.",
    evidence: "Need or offer post, requester context, placement, response path, timestamp, and evidence boundary.",
    summary: "Routes needs, offers, requests, and local demand into DemandBox while keeping official bulletin space protected.",
  },
  9: {
    category: "Finance & Support",
    realWorld: "Communities support members, collect contributions, back requests, run welfare, and sometimes manage savings-circle expectations.",
    danger: "Without records, help becomes pressure, repayment becomes hearsay, and contribution history disappears when decisions matter.",
    decision: "GSN makes welfare, support, contribution, repayment, and responsibility records easier to review without turning GSN into a bank.",
    tools: "ROSCA Desk -> Contribution Cycle -> Payout Record -> Member Evidence.",
    where: "Marketplace -> ROSCA; Finance -> Community Money.",
    evidence: "Amount, purpose, duration, supporter responsibility, contribution event, repayment context, and community source.",
    summary: "Makes welfare, support, contribution, repayment, and responsibility records easier to review without turning GSN into a bank.",
  },
  10: {
    category: "Visibility & Opportunity",
    realWorld: "Leaders see activity, shop interest, member response, demand, and public attention, but those signals are easy to misread.",
    danger: "A view, click, chat, or busy screen can be mistaken for a buyer, sale, approval, or guaranteed opportunity.",
    decision: "GSN helps leaders read attention, demand, participation, Spotlight movement, shop activity, and opportunity as bounded evidence records, not verdicts.",
    tools: "Shop Control -> Spotlight Attention -> DemandBox -> Market Wisdom -> Opportunity Engine -> Analytics Summaries.",
    where: "Shop -> Analytics / Shop Control; Dashboard -> Market Wisdom; Marketplace -> DemandBox.",
    evidence: "Views, contact taps, demand signals, participation records, shop movement, analytics reading, and visible limits.",
    summary: "Helps leaders read attention, demand, participation, Spotlight movement, shop activity, and opportunity as bounded evidence records, not verdicts.",
  },
  11: {
    category: "Security & Privacy",
    realWorld: "Communities need to distribute constitutions, guides, handover notes, QR packs, forms, and links without sending the wrong material.",
    danger: "A private file can become public, an admin note can go to members, or a useful guide can be lost before people open it.",
    decision: "GSN packages setup papers, QR download sheets, public links, private files, and approved bridges so people receive the right material.",
    tools: "Setup Pack -> QR Download Index -> Document Links -> Bulletin Bridge -> Public/Private Boundary.",
    where: "Community Setup Pack; Community -> Documents / Bulletin; Public links -> Download or verification pages.",
    evidence: "Document title, document date, QR target, audience label, public/private status, and authenticity mark.",
    summary: "Packages setup papers, QR download sheets, public links, private files, and approved bridges so people receive the right material.",
  },
  12: {
    category: "Community & Membership",
    realWorld: "Leaders change, phones get lost, documents move, and members forget why old decisions were made.",
    danger: "The community restarts from memory, loses evidence, or becomes dependent on one admin's device and personality.",
    decision: "GSN keeps community identity, roles, documents, decisions, evidence, setup history, and handover usable after leaders or devices change.",
    tools: "Community Domain -> Setup Pack -> Handover Map -> Route/Recovery Map -> Evidence Surfaces -> Source-Controlled Docs.",
    where: "Community -> Domain / Home; Profile -> My GSN and I; Setup Pack -> Handover materials.",
    evidence: "Role structure, document trail, setup history, handover notes, community memory, and current route state.",
    summary: "Keeps community identity, roles, documents, decisions, evidence, setup history, and handover usable after leaders or devices change.",
  },
};

function publicCapabilityLine(item: (typeof GMFN_CAPABILITIES)[number]) {
  return PUBLIC_CAPABILITY_LINES[item.id] || item.gmfn || item.proverb;
}

function capabilityIconName(item: (typeof GMFN_CAPABILITIES)[number]): GsnIconName {
  return CAPABILITY_ICON_NAMES[item.id] || "spark";
}

function capabilityMapDetail(
  item: (typeof GMFN_CAPABILITIES)[number]
): CapabilityMapDetail {
  return (
    CAPABILITY_MAP_DETAILS[item.id] || {
      category: "Trust & Evidence",
      realWorld: item.proverb,
      danger: "The decision is weaker when the reader cannot see the identity, community, or behaviour evidence behind the claim.",
      decision: publicCapabilityLine(item),
      tools: item.title,
      where: "Profile -> GSN Decision Guide.",
      evidence: item.gmfn,
      summary: publicCapabilityLine(item),
    }
  );
}

function publicKeyChip(kind: "category" | "tone" = "category"): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    minHeight: 24,
    padding: "4px 8px",
    borderRadius: 999,
    border:
      kind === "category"
        ? "1px solid rgba(18,49,77,0.13)"
        : "1px solid rgba(201,154,39,0.22)",
    background:
      kind === "category"
        ? "rgba(18,49,77,0.07)"
        : "rgba(201,154,39,0.10)",
    color: kind === "category" ? "#12314D" : "#76591D",
    fontSize: 10,
    fontWeight: 1000,
    letterSpacing: 0,
    textTransform: "uppercase",
    whiteSpace: "nowrap",
  };
}

function publicCloseButton(primary = false): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: primary ? 44 : 38,
    padding: primary ? "11px 16px" : "9px 13px",
    borderRadius: 999,
    border: primary
      ? "1px solid rgba(255,255,255,0.78)"
      : "1px solid rgba(201,154,39,0.32)",
    background: primary
      ? "linear-gradient(180deg, #FFFFFF 0%, #EEF4FA 64%, #DCE7F2 100%)"
      : "linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.05) 100%)",
    color: primary ? "#10253B" : "#F3D06A",
    fontSize: primary ? 14 : 12.5,
    fontWeight: 1000,
    cursor: "pointer",
    textDecoration: "none",
    boxShadow: primary
      ? "0 12px 22px rgba(1,13,32,0.21), inset 0 1px 0 rgba(255,255,255,0.90)"
      : "0 8px 16px rgba(1,13,32,0.13), inset 0 1px 0 rgba(255,255,255,0.10)",
    touchAction: "manipulation",
    WebkitTapHighlightColor: "transparent",
  };
}

function publicGuideLightButton(primary = false): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: primary ? 44 : 38,
    padding: primary ? "11px 16px" : "9px 13px",
    borderRadius: 999,
    border: primary
      ? "1px solid rgba(214,170,69,0.46)"
      : "1px solid rgba(18,49,77,0.16)",
    background: primary
      ? "linear-gradient(180deg, #F2C766 0%, #D6AA45 100%)"
      : "linear-gradient(180deg, #FFFFFF 0%, #EEF4FA 100%)",
    color: primary ? "#07172C" : "#12314D",
    fontSize: primary ? 14 : 12.5,
    fontWeight: 1000,
    cursor: "pointer",
    textDecoration: "none",
    boxShadow: primary
      ? "0 12px 22px rgba(214,170,69,0.20)"
      : "0 8px 16px rgba(8,24,42,0.08)",
    touchAction: "manipulation",
    WebkitTapHighlightColor: "transparent",
  };
}

const PUBLIC_GSN_CAPABILITY_ORDER = [7, 10, 8, 1, 6, 9, 2, 3, 4, 5, 11, 12];
const PUBLIC_GSN_CAPABILITIES = PUBLIC_GSN_CAPABILITY_ORDER.map((id) =>
  GMFN_CAPABILITIES.find((item) => item.id === id)
).filter((item): item is (typeof GMFN_CAPABILITIES)[number] => Boolean(item));

const PUBLIC_GSN_OUTCOMES = [
  {
    title: "Buy and sell",
    detail: "Find trusted shops, services, requests, and offers in your communities.",
    icon: "shop",
    category: "trade",
  },
  {
    title: "Grow your shop",
    detail: "Help more people discover what you sell while keeping community context visible.",
    icon: "chart",
    category: "visibility",
  },
  {
    title: "Keep community trust visible",
    detail: "Keep identity, support, and community records easier to understand and review.",
    icon: "shield",
    category: "identity",
  },
] as const;

function PublicCapabilitiesGuidePage({
  compact,
  ios,
  onClose,
}: {
  compact: boolean;
  ios: boolean;
  onClose: () => void;
}) {
  const useIosSingleColumn = compact;

  return (
    <main style={publicGuideShell()}>
      <div style={publicGuideFrame()}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
            marginBottom: 8,
          }}
        >
          <SecondaryButton
            onClick={onClose}
            debugId="my-gmfn.public.close-top"
            style={publicCloseButton(false)}
          >
            <span aria-hidden="true">{"<"}</span>
            Back
          </SecondaryButton>
        </div>

        <section style={publicGuideHeader()}>
          <div
            style={{
              color: "#C8A85C",
              fontSize: 11,
              fontWeight: 1000,
              letterSpacing: 2.2,
              textTransform: "uppercase",
            }}
          >
            About GSN &amp; I
          </div>

          <h1
            style={{
              margin: "8px 0 0",
              color: "#F8FBFF",
              fontSize: useIosSingleColumn ? 25 : compact ? 29 : 42,
              lineHeight: 1.05,
              fontWeight: 1000,
              letterSpacing: 0,
            }}
          >
            Buy, sell, grow, and build trusted records with your communities.
          </h1>

          <div
            style={{
              marginTop: 8,
              color: "#D6E3F0",
              fontSize: useIosSingleColumn ? 13 : 14,
              lineHeight: useIosSingleColumn ? 1.42 : 1.55,
              maxWidth: 760,
            }}
          >
            GSN helps people trade, promote local work, organise support, and keep useful
            community records together.
          </div>
        </section>

        <section
          aria-label="What GSN helps you do"
          data-my-gmfn-public-outcomes="true"
          style={{
            display: "grid",
            gridTemplateColumns: useIosSingleColumn ? "1fr" : "repeat(3, minmax(0, 1fr))",
            gap: 10,
          }}
        >
          {PUBLIC_GSN_OUTCOMES.map((outcome) => (
            <article
              key={outcome.title}
              style={{
                ...(useIosSingleColumn
                  ? publicCapabilityCardIos(outcome.category)
                  : publicCapabilityCard(outcome.category)),
                minHeight: "auto",
              }}
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: useIosSingleColumn
                    ? "44px minmax(0, 1fr)"
                    : "54px minmax(0, 1fr)",
                  gap: 11,
                  alignItems: "start",
                }}
              >
                <span
                  style={
                    useIosSingleColumn
                      ? publicCapabilityIconIos()
                      : { ...publicCapabilityIcon(), width: 54, height: 54, borderRadius: 16 }
                  }
                  aria-hidden="true"
                >
                  <GsnLegacyIcon
                    name={outcome.icon}
                    size={useIosSingleColumn ? 32 : 38}
                    decorative
                  />
                </span>
                <div style={{ minWidth: 0 }}>
                  <h2
                    style={{
                      margin: 0,
                      color: "#071D33",
                      fontSize: useIosSingleColumn ? 16 : 18,
                      lineHeight: 1.18,
                      fontWeight: 1000,
                    }}
                  >
                    {outcome.title}
                  </h2>
                  <p
                    style={{
                      margin: "7px 0 0",
                      color: "#40556A",
                      fontSize: useIosSingleColumn ? 12.5 : 13,
                      lineHeight: 1.42,
                      fontWeight: 680,
                    }}
                  >
                    {outcome.detail}
                  </p>
                </div>
              </div>
            </article>
          ))}
        </section>

        <details
          data-my-gmfn-public-capabilities="collapsed"
          style={{
            borderRadius: 18,
            border: "1px solid rgba(18,49,77,0.14)",
            background: "rgba(255,255,255,0.94)",
            boxShadow: "0 12px 26px rgba(8,24,42,0.09)",
            overflow: "hidden",
          }}
        >
          <StableDisclosureSummary
            debugId="my-gmfn.public.toggle-all-capabilities"
            stableHeight={useIosSingleColumn ? 56 : 60}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              padding: useIosSingleColumn ? "13px 14px" : "15px 17px",
              color: "#102A43",
              fontSize: useIosSingleColumn ? 14 : 15,
              fontWeight: 950,
              cursor: "pointer",
            }}
          >
            <span>See everything GSN can help with</span>
            <span
              aria-label={`${PUBLIC_GSN_CAPABILITIES.length} areas`}
              style={{
                flex: "0 0 auto",
                color: "#76591D",
                fontSize: 11,
                fontWeight: 1000,
              }}
            >
              {PUBLIC_GSN_CAPABILITIES.length} areas
            </span>
          </StableDisclosureSummary>

          <section
            aria-label="All GSN capabilities"
            style={{
              display: "grid",
              gridTemplateColumns: useIosSingleColumn
                ? "1fr"
                : "repeat(2, minmax(0, 1fr))",
              gap: 9,
              padding: useIosSingleColumn ? "0 10px 10px" : "0 12px 12px",
            }}
          >
            {PUBLIC_GSN_CAPABILITIES.map((item) => {
              const line = publicCapabilityLine(item);
              const releaseState = getGmfnCapabilityReleaseState(item.id);

              return (
                <article
                  key={item.id}
                  style={{
                    ...(useIosSingleColumn
                      ? publicCapabilityCardIos(item.category)
                      : publicCapabilityCard(item.category)),
                    minHeight: "auto",
                  }}
                >
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: useIosSingleColumn
                        ? "44px minmax(0, 1fr)"
                        : "48px minmax(0, 1fr)",
                      gap: 10,
                      alignItems: "start",
                      minWidth: 0,
                    }}
                  >
                    <span
                      style={
                        useIosSingleColumn
                          ? publicCapabilityIconIos()
                          : { ...publicCapabilityIcon(), width: 48, height: 48, borderRadius: 15 }
                      }
                      aria-hidden="true"
                    >
                      <GsnLegacyIcon
                        name={capabilityIconName(item)}
                        size={useIosSingleColumn ? 32 : 34}
                        decorative
                      />
                    </span>

                    <div style={{ minWidth: 0 }}>
                      <h2
                        style={{
                          margin: 0,
                          color: "#071D33",
                          fontSize: useIosSingleColumn ? 15 : 16,
                          lineHeight: 1.2,
                          fontWeight: 1000,
                          letterSpacing: 0,
                          paddingTop: 2,
                        }}
                      >
                        {item.title}
                      </h2>

                      <div
                        style={{
                          marginTop: 8,
                          color: "#32465C",
                          fontSize: 12.5,
                          lineHeight: 1.42,
                          fontWeight: 680,
                        }}
                      >
                        {line}
                      </div>
                      <div
                        style={{
                          marginTop: 9,
                          color: releaseState.enabled === "enabled" ? "#35624A" : "#76591D",
                          fontSize: 11,
                          lineHeight: 1.35,
                          fontWeight: 900,
                        }}
                      >
                        Current status: {releaseState.enabled}. {releaseState.note}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        </details>

        {ios ? (
          <GsnInstallPrompt
            tone="dark"
            compact={compact}
            surface="my-gsn-and-i-ios"
          />
        ) : null}

        <div style={{ display: "flex", justifyContent: "center", marginTop: 6 }}>
          <PrimaryButton
            onClick={onClose}
            debugId="my-gmfn.public.continue-bottom"
            style={{
              ...publicGuideLightButton(true),
              width: useIosSingleColumn ? "100%" : "min(100%, 280px)",
            }}
          >
            Continue
          </PrimaryButton>
        </div>
      </div>
    </main>
  );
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

function writeLocalJSON(key: string, value: any) {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

function normalizeSettings(raw: any): SettingsState {
  const tone = safeStr(raw?.tonePreset || raw?.tone_preset);

  return {
    notificationsMode:
      safeStr(raw?.notificationsMode || raw?.notifications_mode) === "detailed"
        ? "detailed"
        : "summary",
    unreadFirst: Boolean(raw?.unreadFirst ?? raw?.unread_first ?? true),
    openActionsDirectly: Boolean(
      raw?.openActionsDirectly ?? raw?.open_actions_directly ?? true
    ),
    whatsappAlertsEnabled: Boolean(
      raw?.whatsappAlertsEnabled ?? raw?.whatsapp_alerts_enabled ?? false
    ),
    demandOpportunityAlertsEnabled: Boolean(
      raw?.demandOpportunityAlertsEnabled ??
        raw?.demand_opportunity_alerts_enabled ??
        false
    ),
    tonePreset:
      tone === "cooperative-warm" || tone === "enterprise-green"
        ? (tone as SettingsState["tonePreset"])
        : "balanced-default",
    preferredCurrency:
      safeStr(raw?.preferredCurrency || raw?.preferred_currency).toUpperCase() ||
      "NGN",
  };
}

async function callFirstAvailable<T = any>(
  names: string[],
  argsSets: any[][]
): Promise<T | null> {
  for (const name of names) {
    const fn = (api as any)[name];
    if (typeof fn !== "function") continue;

    for (const args of argsSets) {
      try {
        const result = await fn(...args);
        if (result) return result as T;
      } catch {
        // try next signature
      }
    }
  }

  return null;
}

async function callMemberOpportunitySource<T = any>(
  names: string[],
  argsSets: any[][]
): Promise<{ value: T | null; failed: boolean }> {
  let sawCallable = false;
  let sawFailure = false;

  for (const name of names) {
    const fn = (api as any)[name];
    if (typeof fn !== "function") continue;
    sawCallable = true;

    for (const args of argsSets) {
      try {
        const result = await fn(...args);
        return { value: (result || null) as T | null, failed: false };
      } catch {
        sawFailure = true;
      }
    }
  }

  return { value: null, failed: sawCallable && sawFailure };
}

export default function MyGMFNAndIPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const isAppRoute = location.pathname.startsWith("/app/");
  const selectedClanId = Number(getSelectedClanId() || 0);
  const routes = useMemo(
    () => ({
      dashboard: routeTarget("dashboard", selectedClanId, "my-gmfn.route.dashboard-target"),
      community: routeTarget("communityHome", selectedClanId, "my-gmfn.route.community-target"),
      marketplace: routeTarget("marketplace", selectedClanId, "my-gmfn.route.marketplace-target"),
      finance: routeTarget("finance", selectedClanId, "my-gmfn.route.finance-target"),
      loans: routeTarget("loans", selectedClanId, "my-gmfn.route.loans-target"),
      guide: appendRouteQuery(APP_ROUTES.GUIDE, {
        community: selectedClanId || undefined,
        tab: "guide",
      }),
      settings: routeTarget("settings", selectedClanId, "my-gmfn.route.settings-target"),
      trust: routeTarget("trust", selectedClanId, "my-gmfn.route.trust-target"),
      demandBox: routeTarget("demandBox", selectedClanId, "my-gmfn.route.demand-box-target"),
      shop: routeTarget("shop", selectedClanId, "my-gmfn.route.shop-target"),
      freeSpotlight: routeTarget("freeSpotlight", selectedClanId, "my-gmfn.route.free-spotlight-target"),
    }),
    [selectedClanId]
  );
  const routeState = (location.state || {}) as { returnTo?: string };
  const publicReturnTo = safeStr(routeState.returnTo) || "/cover";

  const [isCompact, setIsCompact] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.innerWidth <= 980;
  });
  const [isIosTarget, setIsIosTarget] = useState<boolean>(() =>
    isIosManualInstallTarget()
  );

  const [loading, setLoading] = useState(true);
  const [slowLoad, setSlowLoad] = useState(false);
  const [saving, setSaving] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [professionalProfileSaving, setProfessionalProfileSaving] = useState(false);
  const [notice, setNotice] = useState<{
    tone: NoticeTone;
    text: string;
  } | null>(null);

  const [me, setMe] = useState<any>(null);
  const [currentClan, setCurrentClan] = useState<any>(null);
  const [trustSlipSummary, setTrustSlipSummary] = useState<any | null>(null);
  const [selectedCapabilityId, setSelectedCapabilityId] = useState<number>(1);
  const [capabilitySearch, setCapabilitySearch] = useState<string>("");
  const [capabilityCategory, setCapabilityCategory] = useState<
    CapabilityMapCategory | "All"
  >("All");
  const [settings, setSettings] = useState<SettingsState>(() =>
    readLocalJSON(SETTINGS_STORAGE_KEY, DEFAULT_SETTINGS)
  );
  const [profileDisplayName, setProfileDisplayName] = useState("");
  const [professionalHeadline, setProfessionalHeadline] = useState("");
  const [professionalSummary, setProfessionalSummary] = useState("");
  const [publicProfessionalProfileEnabled, setPublicProfessionalProfileEnabled] = useState(false);
  const [memberOpportunity, setMemberOpportunity] = useState<MemberOpportunityModel>(
    EMPTY_MEMBER_OPPORTUNITY_MODEL
  );
  const [memberOpportunityLoading, setMemberOpportunityLoading] = useState(false);
  const [memberFinanceSummary, setMemberFinanceSummary] =
    useState<MemberFinanceSummary | null>(null);
  const [communitiesOpen, setCommunitiesOpen] = useState(false);
  const [officialLinksOpen, setOfficialLinksOpen] = useState(false);
  const [memberHomeMoreOpen, setMemberHomeMoreOpen] = useState(false);

  const requestedTab = useMemo(() => {
    if (!isAppRoute) return "guide";
    const params = new URLSearchParams(location.search);
    return safeStr(params.get("tab")).toLowerCase();
  }, [isAppRoute, location.search]);
  const activeTab = requestedTab === "settings" ? "settings" : requestedTab === "guide" ? "guide" : "home";
  const showMemberHomeSummary =
    isAppRoute && activeTab === "home";
  const showIdentityGuideSurface =
    isAppRoute && activeTab === "guide";
  const flattenCompactMemberHomeFrame = isCompact && showMemberHomeSummary;


  useEffect(() => {
    if (typeof window === "undefined") return;

    function handleResize() {
      setIsCompact(window.innerWidth <= 980);
      setIsIosTarget(isIosManualInstallTarget());
    }

    handleResize();
    window.addEventListener("resize", handleResize);

    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    writeLocalJSON(SETTINGS_STORAGE_KEY, settings);
  }, [settings]);

  useEffect(() => {
    if (
      loading ||
      activeTab !== "settings" ||
      !["#public-professional-profile", "#member-capabilities"].includes(location.hash)
    ) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      document
        .getElementById(location.hash.slice(1))
        ?.scrollIntoView({ behavior: "auto", block: "start" });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [activeTab, loading, location.hash]);

  useEffect(() => {
    if (!notice) return;

    const timer = window.setTimeout(() => {
      setNotice(null);
    }, 2400);

    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!loading || !isAppRoute) {
      setSlowLoad(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setSlowLoad(true);
    }, SLOW_WORKSPACE_SETTINGS_LOAD_MS);

    return () => window.clearTimeout(timer);
  }, [loading, isAppRoute]);

  useEffect(() => {
    let alive = true;

    (async () => {
      if (!isAppRoute) {
        setLoading(false);
        return;
      }

      setLoading(true);

      try {
        const [meRes, clanRes] = await Promise.all([
          getMe().catch(() => null),
          getCurrentClan().catch(() => null),
        ]);

        if (!alive) return;

        setMe(meRes || null);
        setProfileDisplayName(
          firstTruthy(
            meRes?.display_name,
            meRes?.nickname,
            meRes?.name,
            meRes?.first_name
          )
        );
        setProfessionalHeadline(safeStr(meRes?.professional_headline));
        setProfessionalSummary(safeStr(meRes?.professional_summary));
        setPublicProfessionalProfileEnabled(
          meRes?.public_professional_profile_enabled === true
        );
        setCurrentClan(clanRes || null);
        setLoading(false);

        const [settingsRes, trustSlipRes] = await Promise.all([
          getMySettings().catch(() => null),
          callFirstAvailable(
            [
              "getMyTrustSlipSummary",
              "getTrustSlipSummary",
              "getTrustSlipMeSummary",
              "getMyTrustSlip",
            ],
            [[], [{ clan_id: selectedClanId || undefined }]]
          ),
        ]);

        if (!alive) return;

        const localSettings = readLocalJSON(SETTINGS_STORAGE_KEY, DEFAULT_SETTINGS);

        setTrustSlipSummary(normalizeIdentityTrustSlip(trustSlipRes));
        setSettings(
          settingsRes ? normalizeSettings(settingsRes) : normalizeSettings(localSettings)
        );
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [isAppRoute, selectedClanId]);

  useEffect(() => {
    let alive = true;

    if (!isAppRoute || activeTab !== "home") {
      setMemberFinanceSummary(null);
      return () => {
        alive = false;
      };
    }

    const getSummary = (api as any).getPoolMeSummary;
    if (typeof getSummary !== "function") {
      setMemberFinanceSummary(null);
      return () => {
        alive = false;
      };
    }

    void getSummary(settings.preferredCurrency, {
      include_all_currencies: true,
    })
      .then((response: any) => {
        if (!alive) return;

        const source = response?.item || response?.data || response || {};
        const preferredCurrency = safeStr(
          settings.preferredCurrency
        ).toUpperCase();
        const currencyRows = rowsOf<any>(source?.currency_summaries)
          .map((row) => {
            const totals = row?.totals || {};
            return {
              currency: firstTruthy(row?.currency).toUpperCase(),
              availableNow: moneyNumber(
                firstTruthy(
                  totals?.effective_available,
                  totals?.available_balance
                )
              ),
              heldForGuarantees: moneyNumber(
                totals?.guarantee_locked_as_guarantor
              ),
            };
          })
          .filter(
            (row) =>
              row.currency &&
              (row.availableNow > 0 || row.heldForGuarantees > 0)
          )
          .sort((left, right) => {
            if (left.currency === preferredCurrency) return -1;
            if (right.currency === preferredCurrency) return 1;
            return left.currency.localeCompare(right.currency);
          });

        if (currencyRows.length === 0) {
          setMemberFinanceSummary(null);
          return;
        }

        setMemberFinanceSummary({
          currencies: currencyRows,
        });
      })
      .catch(() => {
        if (alive) setMemberFinanceSummary(null);
      });

    return () => {
      alive = false;
    };
  }, [activeTab, isAppRoute, settings.preferredCurrency]);

  useEffect(() => {
    let alive = true;

    (async () => {
      if (!isAppRoute) {
        setMemberOpportunity(EMPTY_MEMBER_OPPORTUNITY_MODEL);
        return;
      }

      setMemberOpportunityLoading(true);
      try {
        const [communitiesRes, myOpenRes, myClosedRes, visibleRes, spotlightsRes, myShopRes] =
          await Promise.all([
            callMemberOpportunitySource(["listMyClans"], [[{ timeoutMs: 8000 }], []]),
            callMemberOpportunitySource(["listMarketplaceRequests", "getMarketplaceRequests"], [
              [{ clan_id: null, mine_only: true, status: "open", limit: 12, offset: 0 }],
            ]),
            callMemberOpportunitySource(["listMarketplaceRequests", "getMarketplaceRequests"], [
              [{ clan_id: null, mine_only: true, status: "closed", limit: 12, offset: 0 }],
            ]),
            callMemberOpportunitySource(["listMarketplaceRequests", "getMarketplaceRequests"], [
              [{ clan_id: null, mine_only: false, status: "open", limit: 24, offset: 0 }],
            ]),
            callMemberOpportunitySource(["getMarketplaceBroadcasts", "listMarketplaceBroadcasts"], [
              [{ clan_id: null, active_only: true, limit: 24 }],
            ]),
            callMemberOpportunitySource(["getMyMarketplaceShop"], [
              [{ clan_id: selectedClanId || undefined, product_limit: 4 }],
              [],
            ]),
          ]);

        if (!alive) return;

        const unavailableSources: MemberOpportunitySource[] = [];
        if (communitiesRes.failed) unavailableSources.push("communities");
        if (myOpenRes.failed) unavailableSources.push("myOpenRequests");
        if (myClosedRes.failed) unavailableSources.push("myClosedRequests");
        if (visibleRes.failed) unavailableSources.push("visibleRequests");
        if (spotlightsRes.failed) unavailableSources.push("spotlights");
        if (myShopRes.failed) unavailableSources.push("myShop");

        setMemberOpportunity({
          communities: rowsOf<any>(communitiesRes.value),
          myOpenRequests: rowsOf<DemandSummaryRow>(myOpenRes.value),
          myClosedRequests: rowsOf<DemandSummaryRow>(myClosedRes.value),
          visibleRequests: rowsOf<DemandSummaryRow>(visibleRes.value),
          spotlights: rowsOf<SpotlightSummaryRow>(spotlightsRes.value),
          myShop: myShopRes.value || null,
          loaded: true,
          error: unavailableSources.length
            ? "Some information couldn't be loaded right now."
            : "",
          partialUnavailable: unavailableSources.length > 0,
          unavailableSources,
        });
      } catch {
        if (!alive) return;
        setMemberOpportunity({
          ...EMPTY_MEMBER_OPPORTUNITY_MODEL,
          loaded: true,
          error: "Some information couldn't be loaded right now.",
          partialUnavailable: true,
          unavailableSources: [
            "communities",
            "myOpenRequests",
            "myClosedRequests",
            "visibleRequests",
            "spotlights",
            "myShop",
          ],
        });
      } finally {
        if (alive) setMemberOpportunityLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [isAppRoute, selectedClanId]);

  const displayName = useMemo(() => {
    return (
      firstTruthy(
        trustSlipSummary?.display_name,
        trustSlipSummary?.identity_context?.display_name,
        trustSlipSummary?.identity_context?.name,
        me?.display_name,
        me?.nickname,
        me?.name,
        me?.first_name,
        me?.email
      ) || "Member"
    );
  }, [me, trustSlipSummary]);

  const gmfnIdValue = useMemo(() => {
    return firstTruthy(
      trustSlipSummary?.gmfn_id,
      trustSlipSummary?.identity_context?.gmfn_id,
      me?.gmfn_id
    );
  }, [me, trustSlipSummary]);

  const gmfnId = gmfnIdValue || "Not issued yet";

  const hasGsnId = useMemo(() => {
    const text = safeStr(gmfnIdValue);
    return Boolean(text && text.toLowerCase() !== "not issued yet");
  }, [gmfnIdValue]);

  const gsnHandle = useMemo(() => safeStr(gmfnIdValue).toUpperCase(), [gmfnIdValue]);

  const communityLabel = useMemo(() => {
    return (
      firstTruthy(
        trustSlipSummary?.community,
        trustSlipSummary?.community_context?.community,
        trustSlipSummary?.community_context?.name,
        trustSlipSummary?.community_context?.marketplace_name,
        currentClan?.marketplace_name,
        currentClan?.name,
        currentClan?.display_name,
        currentClan?.title
      ) || "No current community"
    );
  }, [currentClan, trustSlipSummary]);

  const activeCommunityCount = useMemo(() => {
    const footprintCount = Array.isArray(trustSlipSummary?.community_footprint)
      ? trustSlipSummary.community_footprint.length
      : 0;
    return firstPositiveNumber(
      trustSlipSummary?.active_clan_count,
      trustSlipSummary?.community_context?.active_clan_count,
      trustSlipSummary?.community_context?.community_footprint_count,
      footprintCount,
      me?.active_clan_count,
      me?.active_membership_count,
      me?.communities_count,
      me?.community_count,
      currentClan ? 1 : ""
    );
  }, [currentClan, me, trustSlipSummary]);

  const phoneRecorded = truthyEvidence(
    trustSlipSummary?.phone_recorded,
    trustSlipSummary?.phone_verified,
    trustSlipSummary?.identity_context?.phone_recorded,
    trustSlipSummary?.identity_context?.phone_verified,
    trustSlipSummary?.merchant_summary?.phone_recorded,
    trustSlipSummary?.merchant_summary?.phone_verified,
    me?.phone_recorded,
    me?.phone_verified
  );
  const phoneVerified = truthyEvidence(
    trustSlipSummary?.phone_verified,
    trustSlipSummary?.identity_context?.phone_verified,
    trustSlipSummary?.merchant_summary?.phone_verified,
    me?.phone_verified
  );
  const bankRecorded = truthyEvidence(
    trustSlipSummary?.bank_details_recorded,
    trustSlipSummary?.bank_verified,
    trustSlipSummary?.identity_context?.bank_details_recorded,
    trustSlipSummary?.identity_context?.bank_verified,
    trustSlipSummary?.merchant_summary?.bank_details_recorded,
    trustSlipSummary?.merchant_summary?.bank_verified,
    me?.bank_details_recorded,
    me?.bank_recorded
  );
  const bankVerified = trustSlipSummary?.bank_verified === true ||
    trustSlipSummary?.identity_context?.bank_verified === true ||
    trustSlipSummary?.merchant_summary?.bank_verified === true
    ? true
    : null;
  const officialIdRecorded = truthyEvidence(
    trustSlipSummary?.official_id_recorded,
    trustSlipSummary?.official_id_verified,
    trustSlipSummary?.passport_recorded,
    trustSlipSummary?.passport_verified,
    trustSlipSummary?.identity_context?.official_id_recorded,
    trustSlipSummary?.identity_context?.official_id_verified,
    trustSlipSummary?.identity_context?.passport_recorded,
    trustSlipSummary?.merchant_summary?.official_id_recorded,
    trustSlipSummary?.merchant_summary?.passport_recorded,
    me?.official_id_recorded,
    me?.passport_recorded
  );
  const officialIdVerified = truthyEvidence(
    trustSlipSummary?.official_id_verified,
    trustSlipSummary?.passport_verified,
    trustSlipSummary?.identity_context?.official_id_verified,
    trustSlipSummary?.identity_context?.passport_verified,
    trustSlipSummary?.merchant_summary?.official_id_verified,
    me?.official_id_verified,
    me?.passport_verified
  );
  const profilePhotoRecorded = truthyEvidence(
    trustSlipSummary?.photo_recorded,
    trustSlipSummary?.identity_context?.photo_recorded,
    trustSlipSummary?.identity_context?.photo_evidence_recorded,
    trustSlipSummary?.merchant_summary?.photo_recorded,
    trustSlipSummary?.profile_image_url,
    trustSlipSummary?.identity_context?.profile_image_url,
    me?.profile_image_url,
    me?.profile_photo_url,
    me?.photo_url,
    me?.avatar_url,
    me?.photo_recorded,
    me?.selfie_recorded
  );
  const communityIdentityConfirmed = truthyEvidence(
    trustSlipSummary?.community_identity_confirmed,
    trustSlipSummary?.identity_context?.community_identity_confirmed,
    trustSlipSummary?.community_context?.current_user_is_active_member,
    currentClan ? "confirmed" : ""
  );
  const communityActivityCount = firstPositiveNumber(
    trustSlipSummary?.community_activity_count,
    trustSlipSummary?.merchant_summary?.community_activity_count,
    trustSlipSummary?.community_context?.community_activity_count,
    activeCommunityCount
  );

  const identityEvidence = useMemo(() => {
    const backendSummary =
      trustSlipSummary?.identity_evidence_summary ||
      trustSlipSummary?.identity_context?.identity_evidence_summary ||
      trustSlipSummary?.merchant_summary?.identity_evidence_summary ||
      null;
    const local = buildIdentityEvidenceCompletion({
      detailsDone: Boolean(displayName !== "Member" || hasGsnId),
      phoneDone: phoneRecorded,
      photoRecorded: profilePhotoRecorded,
      bankRecorded,
      officialIdRecorded,
      countReadyAsProgress: false,
    });
    if (!backendSummary || typeof backendSummary !== "object") return local;
    return {
      ...local,
      score: Number(backendSummary.score ?? local.score),
      degrees: Number(backendSummary.degrees ?? local.degrees),
      label: firstTruthy(backendSummary.label, local.label),
      status: firstTruthy(backendSummary.status, local.status) as typeof local.status,
      next: firstTruthy(backendSummary.institutional_note, local.next),
    };
  }, [
    bankRecorded,
    displayName,
    hasGsnId,
    officialIdRecorded,
    phoneRecorded,
    profilePhotoRecorded,
    trustSlipSummary,
  ]);

  const sourceIdentityStatusLabel = useMemo(
    () =>
      firstTruthy(
        trustSlipSummary?.identity_status_label,
        trustSlipSummary?.identity_context?.identity_status_label
      ),
    [trustSlipSummary]
  );

  const passportVm = useMemo(
    () =>
      buildTrustPassportViewModel({
        displayName,
        profileImageUrl: firstTruthy(
          trustSlipSummary?.profile_image_url,
          trustSlipSummary?.identity_context?.profile_image_url,
          me?.profile_image_url,
          me?.profile_photo_url,
          me?.photo_url,
          me?.avatar_url
        ),
        gmfnId,
        communityName: communityLabel,
        communityId: firstTruthy(
          trustSlipSummary?.community_global_id,
          trustSlipSummary?.community_code,
          trustSlipSummary?.community_context?.community_global_id,
          trustSlipSummary?.community_context?.community_code,
          currentClan?.community_code,
          currentClan?.id
        ),
        holderRole: firstTruthy(
          trustSlipSummary?.holder_role,
          trustSlipSummary?.community_context?.holder_role,
          "member"
        ),
        activeMemberCount: firstTruthy(
          trustSlipSummary?.active_member_count,
          trustSlipSummary?.community_member_count,
          trustSlipSummary?.community_context?.active_member_count,
          activeCommunityCount
        ),
        phoneRecorded,
        phoneVerified,
        bankRecorded,
        bankVerified,
        bankVerificationLabel: firstTruthy(
          trustSlipSummary?.bank_verification_label,
          trustSlipSummary?.merchant_summary?.bank_verification_label,
          trustSlipSummary?.identity_context?.bank_verification_label
        ),
        passportRecorded: officialIdRecorded,
        officialIdRecorded,
        passportVerified: officialIdVerified,
        passportVerificationLabel: firstTruthy(
          trustSlipSummary?.passport_verification_label,
          trustSlipSummary?.merchant_summary?.passport_verification_label,
          trustSlipSummary?.identity_context?.passport_verification_label,
          trustSlipSummary?.official_id_label,
          trustSlipSummary?.identity_context?.official_id_label
        ),
        identityEvidenceScore: identityEvidence.score,
        identityEvidenceLabel: identityEvidence.label,
        communityIdentityConfirmed,
        communityIdentityLabel: firstTruthy(
          trustSlipSummary?.community_identity_label,
          trustSlipSummary?.merchant_summary?.community_identity_label,
          trustSlipSummary?.identity_context?.community_identity_label
        ),
        communityActivityCount,
        communityActivityLabel: firstTruthy(
          trustSlipSummary?.community_activity_label,
          trustSlipSummary?.merchant_summary?.community_activity_label,
          trustSlipSummary?.community_context?.community_activity_label
        ),
        membershipCurrentnessLabel: firstTruthy(
          trustSlipSummary?.membership_currentness_label,
          trustSlipSummary?.community_context?.membership_currentness_label
        ),
        membershipCurrentnessScope: firstTruthy(
          trustSlipSummary?.membership_currentness_scope,
          trustSlipSummary?.community_context?.membership_currentness_scope
        ),
        identityVerified:
          trustSlipSummary?.identity_verified ??
          trustSlipSummary?.identity_context?.identity_verified,
        identityStatusLabel: sourceIdentityStatusLabel,
        hasSelectedCommunity: Boolean(currentClan || selectedClanId),
        band: firstTruthy(
          trustSlipSummary?.band,
          trustSlipSummary?.level,
          trustSlipSummary?.level_label,
          "Evidence building"
        ),
        score: firstTruthy(
          trustSlipSummary?.standing_score,
          trustSlipSummary?.trust_score,
          "0"
        ),
        eventCount: firstTruthy(
          trustSlipSummary?.event_count,
          trustSlipSummary?.community_activity_count,
          communityActivityCount
        ),
        activeClans: activeCommunityCount,
        counterparties: trustSlipSummary?.unique_counterparties,
        sponsorCount: trustSlipSummary?.sponsor_count,
        riskLevel: trustSlipSummary?.risk_level,
        riskFlags: Array.isArray(trustSlipSummary?.risk_flags)
          ? trustSlipSummary.risk_flags
          : [],
        trustSlipStatus: firstTruthy(
          trustSlipSummary?.status,
          trustSlipSummary?.active === true ? "active" : ""
        ),
        trustSlipCode: firstTruthy(
          trustSlipSummary?.code,
          trustSlipSummary?.verification_code,
          trustSlipSummary?.token
        ),
        verifyUrl: firstTruthy(trustSlipSummary?.public_verify_url),
      }),
    [
      activeCommunityCount,
      bankRecorded,
      bankVerified,
      communityActivityCount,
      communityIdentityConfirmed,
      communityLabel,
      currentClan,
      displayName,
      gmfnId,
      identityEvidence,
      me,
      officialIdRecorded,
      officialIdVerified,
      phoneRecorded,
      phoneVerified,
      selectedClanId,
      sourceIdentityStatusLabel,
      trustSlipSummary,
    ]
  );

  const identityStatus = useMemo(() => {
    if (sourceIdentityStatusLabel) {
      return sourceIdentityStatusLabel;
    }
    if (passportVm.identity.identityVerified === true) return "Identity recorded";
    if (identityEvidence.score >= 55) return `${identityEvidence.label} recorded`;
    if (identityEvidence.score > 0) return `${identityEvidence.label} building`;
    return "Evidence not recorded yet";
  }, [identityEvidence, passportVm, sourceIdentityStatusLabel]);

  const trustPassportStatus = useMemo(() => {
    if (passportVm.identity.identityVerified === true) return "Identity verified";
    if (identityEvidence.score >= 55) return `${identityEvidence.label} record`;
    if (
      identityEvidence.score >= 35 &&
      passportVm.verdict.evidenceLabel !== "Evidence still building"
    ) {
      return passportVm.verdict.evidenceLabel;
    }
    if (identityEvidence.score >= 35) return "Evidence record building";
    return "Evidence building";
  }, [identityEvidence.label, identityEvidence.score, passportVm]);

  const profilePhotoStatus = profilePhotoRecorded
    ? "Photo/selfie recorded"
    : "Photo/selfie needed";
  const accountPhoneRecorded = truthyEvidence(
    phoneRecorded,
    me?.phone_recorded,
    me?.phone_verified,
    me?.phone,
    me?.phone_number,
    me?.phone_e164,
    me?.mobile_phone,
    me?.mobile_number
  );
  const accountPhoneVerified = truthyEvidence(
    phoneVerified,
    me?.phone_verified
  );
  const accountPhoneStatus = accountPhoneVerified
    ? "Phone verified"
    : accountPhoneRecorded
      ? "Phone recorded"
      : "Phone not recorded";

  const filteredCapabilities = useMemo(() => {
    const query = safeStr(capabilitySearch).toLowerCase();
    return GMFN_CAPABILITIES.filter((item) => {
      const detail = capabilityMapDetail(item);
      const categoryOk =
        capabilityCategory === "All" || detail.category === capabilityCategory;
      if (!categoryOk) return false;
      if (!query) return true;
      return [
        item.title,
        detail.category,
        detail.realWorld,
        detail.danger,
        detail.decision,
        detail.tools,
        detail.where,
        detail.evidence,
        detail.summary,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
  }, [capabilityCategory, capabilitySearch]);
  const selectedCapability = useMemo(
    () =>
      filteredCapabilities.find((item) => item.id === selectedCapabilityId) ||
      filteredCapabilities[0] ||
      GMFN_CAPABILITIES.find((item) => item.id === selectedCapabilityId) ||
      GMFN_CAPABILITIES[0],
    [filteredCapabilities, selectedCapabilityId]
  );
  const selectedCapabilityDetail = useMemo(
    () => capabilityMapDetail(selectedCapability),
    [selectedCapability]
  );
  const selectedCapabilityIndex = useMemo(() => {
    const list = filteredCapabilities.length ? filteredCapabilities : GMFN_CAPABILITIES;
    const index = list.findIndex((item) => item.id === selectedCapability?.id);
    return index >= 0 ? index : 0;
  }, [filteredCapabilities, selectedCapability?.id]);
  function stepCapability(direction: -1 | 1) {
    setSelectedCapabilityId((currentId) => {
      const list = filteredCapabilities.length ? filteredCapabilities : GMFN_CAPABILITIES;
      const currentIndex = list.findIndex((item) => item.id === currentId);
      const safeIndex = currentIndex >= 0 ? currentIndex : 0;
      const nextIndex =
        (safeIndex + direction + list.length) %
        list.length;
      return list[nextIndex]?.id || GMFN_CAPABILITIES[0]?.id || 1;
    });
  }

  const memberCommunities = memberOpportunity.communities;
  const memberCommunityRows = useMemo(() => {
    const rows = memberCommunities.length ? memberCommunities : currentClan ? [currentClan] : [];
    const seenKeys = new Set<string>();

    return rows.map((community, index) => {
      const id = firstPositiveNumber(
        community?.id,
        community?.clan_id,
        community?.community_id,
        community?.marketplace_id
      );
      const routeId = id || selectedClanId || undefined;
      const name =
        firstTruthy(
          community?.marketplace_name,
          community?.name,
          community?.display_name,
          community?.title,
          community?.clan_name,
          community?.community_name
        ) || `Community ${index + 1}`;
      const stableId = firstTruthy(
        community?.community_code,
        community?.global_id,
        community?.global_community_id,
        community?.gmfn_id,
        community?.gsn_id,
        community?.public_id,
        routeId ? `#${routeId}` : ""
      );
      const roleStatus =
        [
          firstTruthy(community?.membership_role, community?.role, community?.member_role),
          firstTruthy(community?.membership_status, community?.status, community?.verification_status),
        ]
          .filter(Boolean)
          .join(" / ") || "Member";
      const isSelected = Boolean(
        selectedClanId && routeId && String(selectedClanId) === String(routeId)
      );
      const baseKey = String(routeId || stableId || name || `community-${index + 1}`);
      const key = seenKeys.has(baseKey) ? `${baseKey}-${index + 1}` : baseKey;
      seenKeys.add(baseKey);
      const actionKey =
        key
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "") || `community-${index + 1}`;

      return { id: routeId, name, stableId, roleStatus, isSelected, key, actionKey };
    });
  }, [currentClan, memberCommunities, selectedClanId]);
  const memberCommunityCount = memberCommunities.length || activeCommunityCount;
  const memberHomeHasMultipleCommunities = Math.max(memberCommunityRows.length, memberCommunityCount) > 1;
  const selectedOrFirstCommunityId =
    selectedClanId ||
    firstPositiveNumber(currentClan?.id, currentClan?.clan_id, memberCommunities[0]?.id, memberCommunities[0]?.clan_id);
  const selectedCommunityForShop =
    memberCommunityRows.find((community) => community.isSelected) || memberCommunityRows[0];
  const selectedCommunityName =
    firstTruthy(
      selectedCommunityForShop?.name,
      currentClan?.marketplace_name,
      currentClan?.name,
      currentClan?.clan_name,
      currentClan?.community_name
    ) || "this community";
  const profileImageUrl = resolveSharedProfileImage(
    me,
    passportVm.identity.profileImageUrl
  );
  const profileInitials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "GS";
  const profileStatus = !hasGsnId
    ? {
        label: "GSN ID preparing",
        detail: "Your identity record is still being prepared.",
        tone: "progress" as const,
      }
    : !accountPhoneVerified
      ? {
          label: accountPhoneRecorded ? "Confirm your phone" : "Add your phone",
          detail: accountPhoneStatus,
          tone: "attention" as const,
        }
      : !selectedCommunityForShop
        ? {
            label: "Choose a community",
            detail: "Your identity is ready for a community.",
            tone: "attention" as const,
          }
        : {
            label: "Profile active",
            detail: accountPhoneStatus,
            tone: "ready" as const,
          };
  const profilePrimaryAction = !hasGsnId || !accountPhoneVerified
    ? {
        label: !hasGsnId
          ? "Check identity"
          : accountPhoneRecorded
            ? "Confirm phone"
            : "Add phone",
        to: APP_ROUTES.CCI,
      }
    : !selectedCommunityForShop
      ? {
          label: "Choose community",
          to: routes.community,
        }
      : {
          label: "Open community",
          to: communityRouteFor(selectedCommunityForShop.id),
        };
  const ownShopRecord =
    memberOpportunity.myShop?.shop || memberOpportunity.myShop?.item || memberOpportunity.myShop;
  const hasOwnShop = Boolean(
    firstPositiveNumber(ownShopRecord?.id, ownShopRecord?.shop_id) ||
      firstTruthy(ownShopRecord?.name, ownShopRecord?.shop_name, ownShopRecord?.title)
  );
  const ownShopName = firstTruthy(ownShopRecord?.name, ownShopRecord?.shop_name, ownShopRecord?.title) || "Shop tools";
  const visibleRequests = memberOpportunity.visibleRequests.filter((row) => !isMineDemand(row, me));
  const taggedRequestCount = visibleRequests.filter(isTaggedDemand).length;
  const myOpenRequestCount = memberOpportunity.myOpenRequests.length;
  const myClosedRequestCount = memberOpportunity.myClosedRequests.length;
  const concreteSpotlightCount = memberOpportunity.spotlights.filter(spotlightHasConcreteContext).length;
  const memberOpportunityStillLoading =
    memberOpportunityLoading || (!memberOpportunity.loaded && isAppRoute);
  const memberOpportunityPartialUnavailable =
    memberOpportunity.partialUnavailable || Boolean(memberOpportunity.error);

  function memberOpportunitySourceUnavailable(...sources: MemberOpportunitySource[]): boolean {
    return sources.some((source) => memberOpportunity.unavailableSources.includes(source));
  }

  const attentionSignalCount = taggedRequestCount + myOpenRequestCount;
  const attentionSourceUnavailable = memberOpportunitySourceUnavailable(
    "visibleRequests",
    "myOpenRequests"
  );
  const shouldShowAttentionSummary =
    memberOpportunityStillLoading || attentionSourceUnavailable || attentionSignalCount > 0;

  function demandBoxRouteFor(communityId = selectedOrFirstCommunityId, mode?: string): string {
    return appendRouteQuery(
      routeTarget("demandBox", communityId || selectedClanId, "my-gmfn.member-home.demand-box"),
      {
        clan_id: communityId || undefined,
        mode,
      }
    );
  }


  function shopRouteFor(communityId = selectedOrFirstCommunityId): string {
    return routeTarget("shop", communityId || selectedClanId, "my-gmfn.member-home.shop");
  }

  const attentionStatus = memberOpportunityStillLoading
    ? "Checking"
    : attentionSourceUnavailable
      ? "Source unavailable"
      : attentionSignalCount > 0
        ? `${attentionSignalCount} waiting`
        : "Nothing urgent here";
  const demandStatus = memberOpportunityStillLoading
    ? "Checking"
    : memberOpportunitySourceUnavailable("myOpenRequests") && myOpenRequestCount <= 0
      ? "Unavailable"
      : myOpenRequestCount > 0
        ? `${myOpenRequestCount} open need${myOpenRequestCount === 1 ? "" : "s"}`
        : "No open need";
  const opportunityStatus = memberOpportunityStillLoading
    ? "Checking"
    : memberOpportunitySourceUnavailable("visibleRequests", "spotlights")
      ? "Could not load"
      : taggedRequestCount + concreteSpotlightCount > 0
        ? `${taggedRequestCount + concreteSpotlightCount} signal${taggedRequestCount + concreteSpotlightCount === 1 ? "" : "s"}`
        : "Open to check";
  const communityStatus = memberOpportunityStillLoading
    ? "Checking"
    : memberOpportunitySourceUnavailable("communities") && memberCommunityCount <= 0
      ? "Unavailable"
      : memberCommunityCount > 0
        ? `${memberCommunityCount} active`
        : "No active community";
  const closedActivityStatus = memberOpportunityStillLoading
    ? "Checking"
    : memberOpportunitySourceUnavailable("myClosedRequests") && myClosedRequestCount <= 0
      ? "Unavailable"
      : `${myClosedRequestCount} closed request${myClosedRequestCount === 1 ? "" : "s"}`;

  const shopScopeLabel = selectedOrFirstCommunityId
    ? `Your shop in ${selectedCommunityName}`
    : "Choose a community first";
  const trustSlipStatus = firstTruthy(passportVm.outputs.trustSlipStatus, "Not issued yet");
  const trustEvidenceStatus = `${trustPassportStatus} / TrustSlip ${trustSlipStatus}`;
  const settingsScopeStatus = "Device preferences stay on this device; display name saves to account";
  const memberHomeIdentityFacts: Array<[GsnIconName, string, string]> = [
    ["id", "GSN ID", gmfnId || "Not issued yet"],
    ["copy", "Handle", gsnHandle ? `@${gsnHandle}` : "Not issued yet"],
    ["phone", "Phone", accountPhoneStatus],
  ];

  function communityRouteFor(communityId = selectedOrFirstCommunityId): string {
    return routeTarget("communityHome", communityId || selectedClanId, "my-gmfn.member-home.community-row");
  }

  function renderMemberCommunityRows() {
    if (!memberCommunityRows.length) {
      return (
        <div style={{ ...memberHomeCard(true), minHeight: 78 }}>
          <div style={{ color: "#07172C", fontSize: 14, fontWeight: 1000 }}>
            No community to show yet
          </div>
          <div style={{ marginTop: 6, ...helperText(), color: "#526174" }}>
            Create or join a community to see it here.
          </div>
        </div>
      );
    }

    return memberCommunityRows.map((community) => (
      <div
        key={community.key}
        data-my-gsn-community-row="true"
        style={{
          borderRadius: 16,
          border: community.isSelected
            ? "1px solid rgba(214,170,69,0.42)"
            : "1px solid rgba(15,23,42,0.08)",
          background: community.isSelected ? "rgba(255,249,232,0.94)" : "#FFFFFF",
          padding: isCompact ? 10 : 12,
          display: "grid",
          gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1fr) 150px",
          gap: 9,
          alignItems: "center",
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              color: "#07172C",
              fontSize: isCompact ? 13.5 : 14.5,
              fontWeight: 1000,
              lineHeight: 1.2,
              overflowWrap: "anywhere",
            }}
          >
            {community.name}
          </div>
          <div
            style={{
              marginTop: 5,
              color: "#64748B",
              fontSize: 11.5,
              fontWeight: 850,
              lineHeight: 1.3,
              overflowWrap: "anywhere",
            }}
          >
            {community.roleStatus}
            {community.stableId ? ` / ${community.stableId}` : ""}
            {community.isSelected ? " / Selected" : ""}
          </div>
        </div>
        <StableCtaLink
          to={communityRouteFor(community.id)}
          kind={community.isSelected ? "primary" : "secondary"}
          debugId={`my-gmfn.community-row.${community.actionKey}`}
          style={{
            minHeight: 42,
            borderRadius: 999,
            justifyContent: "center",
            fontSize: 12.5,
          }}
        >
          Open
        </StableCtaLink>
      </div>
    ));
  }

  const topNavHomeTo = isAppRoute ? routes.dashboard : "/cover";
  const topNavHomeLabel = isAppRoute ? "Dashboard" : "Cover";
  const topNavTitle = isAppRoute
    ? showIdentityGuideSurface
      ? "My GSN Identity"
      : "My GSN"
    : "GSN Guide";
  const topNavSubtitle = isAppRoute
    ? showIdentityGuideSurface
      ? "Your identity, trust records, communities, shops, and opportunity guide."
      : "See your identity, communities, shop, trust, and account."
    : `See what GSN can do before you sign in, create a community, or join one.`;
  const publicGuideEntryItems = useMemo<NextActionGuideItem[]>(
    () => [
      {
        id: "open-cover",
        label: "Open GSN cover",
        detail:
          "Start from the public front door when you want the broadest entry view before choosing a path.",
        to: "/cover",
        keywords: ["cover", "entry", "front door", "open gsn"],
        tone: "secondary",
      },
      {
        id: "create-or-join",
        label: "Create or join a community",
        detail:
          "Use the entry page when the next job is entering, building, or joining a real community path.",
        to: "/welcome",
        keywords: ["welcome", "join", "create", "community"],
        tone: "primary",
      },
      {
        id: "sign-in",
        label: "Sign in to open your account",
        detail:
          "Sign in when you already have an account and want to open your dashboard, marketplace, loans, trust, or other member pages.",
        to: "/login",
        keywords: ["login", "sign in", "dashboard", "member", "protected"],
        tone: "secondary",
      },
    ],
    []
  );
  const appGuideRoutes = useMemo(
    () => [
      {
        label: "Dashboard",
        detail: "Start here for your next step.",
        icon: "chart" as GsnIconName,
        to: routes.dashboard,
        debugId: "my-gmfn.route.dashboard",
      },
      {
        label: "Community Home",
        detail: "Open and work inside one community.",
        icon: "home" as GsnIconName,
        to: routes.community,
        debugId: "my-gmfn.route.community",
      },
      {
        label: "Marketplace",
        detail: "Buying, selling, and visibility.",
        icon: "shop" as GsnIconName,
        to: routes.marketplace,
        debugId: "my-gmfn.route.marketplace",
      },
      {
        label: "Finance",
        detail: "Money records and payment evidence.",
        icon: "financeInstitution" as GsnIconName,
        to: routes.finance,
        debugId: "my-gmfn.route.finance",
      },
      {
        label: "Loan Support",
        detail: "Support actions and community-backed loans.",
        icon: "wallet" as GsnIconName,
        to: routes.loans,
        debugId: "my-gmfn.route.loans",
      },
      {
        label: "Trust Passport",
        detail: "Deeper trust identity and evidence.",
        icon: "shield" as GsnIconName,
        to: routes.trust,
        debugId: "my-gmfn.route.trust",
      },
      {
        label: "DemandBox",
        detail: "Needs and opportunities.",
        icon: "document" as GsnIconName,
        to: routes.demandBox,
        debugId: "my-gmfn.route.demand-box",
      },
      {
        label: "My GSN",
        detail: "See your identity, communities, settings, and help.",
        icon: "user" as GsnIconName,
        to: routes.guide,
        debugId: "my-gmfn.route.my-gmfn",
        active: true,
      },
    ],
    [routes]
  );
  const appGuidedActionItems = useMemo<NextActionGuideItem[]>(
    () => [
      {
        id: "prepare-spotlight",
        label: "Advertise an item with Spotlight",
        detail:
          "Open the existing Spotlight workflow for your selected community and Shop. You will still choose the product, prepare media, review the message, and publish explicitly.",
        technical: "Free Spotlight",
        to: routes.freeSpotlight,
        keywords: ["advertise", "promotion", "spotlight", "promote item", "shop advert"],
        tone: "primary",
      },
      {
        id: "open-shop",
        label: "Work on my Shop",
        detail: "Open the existing Shop controls, products, services, and updates.",
        to: routes.shop,
        keywords: ["shop", "product", "service", "update"],
      },
      {
        id: "open-demand-box",
        label: "Open Demand Box",
        detail: "Review needs, matches, purchase requests, and private conversations.",
        to: routes.demandBox,
        keywords: ["demand", "request", "buy", "sell", "need"],
      },
    ],
    [routes]
  );

  function showNotice(tone: NoticeTone, text: string) {
    setNotice({ tone, text });
  }

  function copyGsnHandle() {
    if (!gsnHandle) {
      showNotice("error", "Your GSN ID is not issued yet.");
      return;
    }
    void navigator.clipboard?.writeText(`@${gsnHandle}`);
    showNotice("success", "GSN handle copied.");
  }

  function renderCopyHandleAction(compact = false) {
    return (
      <SecondaryButton
        type="button"
        stableHeight={44}
        disabled={!gsnHandle}
        debugId="my-gmfn.identity.copy-handle"
        onClick={copyGsnHandle}
        style={{
          width: compact ? "auto" : "100%",
          minWidth: compact ? 86 : undefined,
          justifyContent: "center",
          paddingInline: compact ? 12 : undefined,
        }}
      >
        <GsnLegacyIcon name="copy" size={20} decorative />
        {compact ? "Copy" : "Copy handle"}
      </SecondaryButton>
    );
  }

  async function saveSettings() {
    setSaving(true);

    try {
      const payload = {
        notificationsMode: settings.notificationsMode,
        notifications_mode: settings.notificationsMode,
        unreadFirst: settings.unreadFirst,
        unread_first: settings.unreadFirst,
        openActionsDirectly: settings.openActionsDirectly,
        open_actions_directly: settings.openActionsDirectly,
        whatsappAlertsEnabled: settings.whatsappAlertsEnabled,
        demandOpportunityAlertsEnabled: settings.demandOpportunityAlertsEnabled,
        tonePreset: settings.tonePreset,
        tone_preset: settings.tonePreset,
      };

      const saved = await callFirstAvailable(
        [
          "updateMySettings",
          "saveMySettings",
          "updateSettings",
          "saveSettings",
          "setMySettings",
        ],
        [[payload]]
      );

      writeLocalJSON(SETTINGS_STORAGE_KEY, settings);

      if (saved) {
        showNotice("success", "Device preferences saved.");
      } else {
        showNotice(
          "success",
          "Device preferences saved on this device."
        );
      }
    } catch (err: any) {
      showNotice(
        "error",
        safeStr(err?.message) || "Settings could not be saved right now."
      );
    } finally {
      setSaving(false);
    }
  }

  async function saveProfileName() {
    const cleanName = profileDisplayName.trim();
    if (cleanName.length < 2) {
      showNotice("error", "Enter the name or street name people know you by.");
      return;
    }

    setProfileSaving(true);

    try {
      const updated = await updateMyProfile({ display_name: cleanName });
      const savedName = firstTruthy(updated?.display_name, cleanName);
      setMe(updated || me);
      setProfileDisplayName(savedName);
      if (typeof window !== "undefined") {
        window.localStorage.setItem("gmfn_profile_name", savedName);
      }
      showNotice(
        "success",
        "Display name saved. Admin Tools and trust pages can now use it."
      );
    } catch (err: any) {
      showNotice(
        "error",
        safeStr(err?.message) || "GSN could not save this name right now."
      );
    } finally {
      setProfileSaving(false);
    }
  }

  async function saveProfessionalProfile() {
    const cleanName = profileDisplayName.trim();
    const cleanHeadline = professionalHeadline.trim();
    const cleanSummary = professionalSummary.trim();
    if (cleanName.length < 2) {
      showNotice("error", "Save your display name before publishing a public profile.");
      return;
    }
    if (publicProfessionalProfileEnabled && cleanHeadline.length < 2) {
      showNotice("error", "Add a professional headline before making this profile public.");
      return;
    }

    setProfessionalProfileSaving(true);
    try {
      const updated = await updateMyProfile({
        display_name: cleanName,
        professional_headline: cleanHeadline,
        professional_summary: cleanSummary,
        public_professional_profile_enabled: publicProfessionalProfileEnabled,
      });
      setMe(updated || me);
      setProfessionalHeadline(firstTruthy(updated?.professional_headline, cleanHeadline));
      setProfessionalSummary(firstTruthy(updated?.professional_summary, cleanSummary));
      setPublicProfessionalProfileEnabled(
        updated?.public_professional_profile_enabled === true
      );
      showNotice(
        "success",
        updated?.public_professional_profile_enabled === true
          ? "Your minimal professional profile is now available from your shared GSN ID."
          : "Your professional details are saved but not public."
      );
    } catch (err: any) {
      showNotice(
        "error",
        safeStr(err?.message) || "GSN could not save your public profile right now."
      );
    } finally {
      setProfessionalProfileSaving(false);
    }
  }

  function resetSettings() {
    setSettings(DEFAULT_SETTINGS);
    showNotice("success", "Device preferences reset to the calmer defaults.");
  }

  function closePublicGuide() {
    navigate(publicReturnTo, { replace: false });
  }

  if (!isAppRoute) {
    return (
      <PublicCapabilitiesGuidePage
        compact={isCompact}
        ios={isIosTarget}
        onClose={closePublicGuide}
      />
    );
  }

  if (loading) {
    return (
      <div
        style={{
          maxWidth: 1180,
          margin: "0 auto",
          paddingBottom: 40,
          display: "grid",
          gap: 18,
        }}
      >
        <PageTopNav
          sectionLabel={topNavTitle}
          title={topNavTitle}
          subtitle={isAppRoute ? "Loading your device preferences..." : "Loading the public guide..."}
          homeTo={topNavHomeTo}
          homeLabel={topNavHomeLabel}
          backTo={topNavHomeTo}
        />

        <section style={pageCard()}>
          <div style={{ color: "#64748B", lineHeight: 1.8, fontWeight: 800 }}>
            {slowLoad
              ? "This is taking longer than expected."
              : "Loading device preferences..."}
          </div>
          {slowLoad ? (
            <p
              style={{
                margin: "10px 0 0",
                color: "#617085",
                fontSize: 14,
                lineHeight: 1.65,
                maxWidth: 680,
              }}
            >
              Your guide can still open from Dashboard after the connection
              settles. Wait here, or use the Dashboard link above and come back.
            </p>
          ) : null}
        </section>
      </div>
    );
  }

  return (
    <div
      style={{
        maxWidth: 1180,
        margin: "0 auto",
        paddingBottom: isCompact ? 28 : 40,
        display: "grid",
        gap: isCompact ? 14 : 18,
        WebkitTextSizeAdjust: "100%",
      }}
    >
      {!isCompact ? (
        <PageTopNav
          sectionLabel={topNavTitle}
          title={topNavTitle}
          subtitle={topNavSubtitle}
          homeTo={topNavHomeTo}
          homeLabel={topNavHomeLabel}
          backTo={topNavHomeTo}
        />
      ) : null}

      {notice ? <div style={noticeCard(notice.tone)}>{notice.text}</div> : null}

      <section
        data-my-gsn-member-frame={flattenCompactMemberHomeFrame ? "flat-phone" : "full"}
        style={{
          ...appGuidePanel(isCompact),
          ...(flattenCompactMemberHomeFrame
            ? {
                padding: 0,
                border: "none",
                background: "transparent",
                boxShadow: "none",
              }
            : {}),
          display: showMemberHomeSummary || showIdentityGuideSurface ? "grid" : "none",
        }}
      >
        <div
          data-my-gsn-navy-frame={flattenCompactMemberHomeFrame ? "compact" : "full"}
          style={{
            ...appNavyCard(isCompact),
            ...(flattenCompactMemberHomeFrame ? { padding: 12 } : {}),
          }}
        >
          {!isCompact || showIdentityGuideSurface ? (
          <div
            data-my-gsn-route-heading="true"
            style={{
              display: "grid",
              gridTemplateColumns: isCompact ? "48px minmax(0, 1fr)" : "60px minmax(0, 1fr)",
              alignItems: "center",
              gap: isCompact ? 10 : 14,
            }}
          >
            <span style={appGuideIconBox(true, isCompact)}>
              <GsnLegacyIcon
                name="id"
                size={isCompact ? 38 : 46}
                decorative
              />
            </span>
            <div style={{ minWidth: 0 }}>
              {!isCompact ? (
                <div
                  style={{
                    color: "#C8A85C",
                    fontSize: 11,
                    fontWeight: 1000,
                    letterSpacing: 1.8,
                    textTransform: "uppercase",
                  }}
                >
                  {showIdentityGuideSurface ? "Personal command centre" : "My GSN"}
                </div>
              ) : null}
              <h1
                style={{
                  margin: "5px 0 0",
                  fontSize: isCompact ? 24 : 34,
                  lineHeight: 1.05,
                  fontWeight: 1000,
                  letterSpacing: 0,
                }}
              >
                {showIdentityGuideSurface
                  ? "My GSN Identity"
                  : "My GSN"}
              </h1>
              {!isCompact || showIdentityGuideSurface ? (
                <div
                  style={{
                    marginTop: 7,
                    color: "#DCEBFA",
                    fontSize: isCompact ? 13 : 15,
                    lineHeight: 1.4,
                    fontWeight: 750,
                    maxWidth: 780,
                  }}
                >
                  {showIdentityGuideSurface
                    ? "Your identity, trust records, communities, shops, and opportunities in one place."
                    : "See your identity, communities, shop, trust, and account in one place."}
                </div>
              ) : null}
            </div>
          </div>
          ) : null}

          {showMemberHomeSummary ? (
            <div
              data-my-gsn-member-home="true"
              data-my-gsn-member-home-mode="personal-orientation"
              style={{
                marginTop: isCompact ? 0 : 18,
                display: "grid",
                gap: isCompact ? 12 : 14,
              }}
            >
              <div
                data-my-gsn-personal-orientation="true"
                style={{
                  display: "grid",
                  gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 0.82fr) minmax(0, 1.18fr)",
                  gap: 12,
                }}
              >
                <div
                  style={
                    isCompact
                      ? {
                          borderRadius: 26,
                          border: "1px solid rgba(214,170,69,0.42)",
                          background:
                            "radial-gradient(circle at 92% 16%, rgba(51,132,219,0.34) 0%, rgba(51,132,219,0) 34%), radial-gradient(circle at 12% 100%, rgba(214,170,69,0.22) 0%, rgba(214,170,69,0) 36%), linear-gradient(145deg, #061827 0%, #0B2D4A 58%, #0B63D1 132%)",
                          boxShadow:
                            "0 24px 48px rgba(4,18,32,0.28), inset 0 1px 0 rgba(255,255,255,0.16)",
                          padding: 16,
                          minWidth: 0,
                          overflow: "hidden",
                          boxSizing: "border-box",
                          ...authenticatedStaticNeonFrame(
                            "cyanViolet",
                            "vivid"
                          ),
                        }
                      : memberHomeSectionShell(true)
                  }
                  data-my-gsn-identity-first="true"
                  data-gsn-neon-surface={
                    isCompact ? "profile-identity" : undefined
                  }
                >
                  {isCompact ? (
                    <>
                      <div
                        data-my-gsn-profile-status-hero="true"
                        style={{
                          display: "grid",
                          gridTemplateColumns: "84px minmax(0, 1fr)",
                          gap: 14,
                          alignItems: "center",
                        }}
                      >
                        <div
                          data-my-gsn-profile-photo={profileImageUrl ? "image" : "initials"}
                          style={{
                            width: 84,
                            height: 84,
                            borderRadius: 28,
                            display: "grid",
                            placeItems: "center",
                            position: "relative",
                            background:
                              "linear-gradient(145deg, #082846 0%, #0B63D1 100%)",
                            border: "3px solid rgba(255,255,255,0.92)",
                            boxShadow:
                              "0 14px 28px rgba(0,0,0,0.28), 0 0 0 3px rgba(214,170,69,0.58)",
                            color: "#FFFFFF",
                            fontSize: 24,
                            fontWeight: 1000,
                          }}
                        >
                          {profileImageUrl ? (
                            <img
                              src={profileImageUrl}
                              alt=""
                              style={{
                                width: "100%",
                                height: "100%",
                                objectFit: "cover",
                                borderRadius: 25,
                                display: "block",
                              }}
                            />
                          ) : (
                            <span aria-hidden="true">{profileInitials}</span>
                          )}
                          {profileStatus.tone === "ready" ? (
                            <span
                              data-my-gsn-profile-ready-mark="true"
                              aria-hidden="true"
                              style={{
                                position: "absolute",
                                right: -3,
                                bottom: -3,
                                width: 28,
                                height: 28,
                                borderRadius: 999,
                                display: "grid",
                                placeItems: "center",
                                background: "#22A447",
                                border: "3px solid #FFFFFF",
                                color: "#FFFFFF",
                                fontSize: 16,
                                fontWeight: 1000,
                                lineHeight: 1,
                                boxShadow: "0 8px 16px rgba(3,80,36,0.28)",
                              }}
                            >
                              ✓
                            </span>
                          ) : null}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <h2
                            style={{
                              ...memberHomeSectionTitle(),
                              color: "#FFFFFF",
                              fontSize: 25,
                              lineHeight: 1.05,
                              overflowWrap: "anywhere",
                            }}
                          >
                            {displayName}
                          </h2>
                          <div
                            data-my-gsn-profile-id="true"
                            style={{
                              marginTop: 7,
                              color: "#E7F1FB",
                              fontSize: 12.5,
                              fontWeight: 900,
                              lineHeight: 1.25,
                              overflowWrap: "anywhere",
                            }}
                          >
                            GSN ID: {gmfnId}
                          </div>
                          <div
                            style={{
                              marginTop: 10,
                              display: "flex",
                              flexWrap: "wrap",
                              gap: 7,
                              alignItems: "center",
                            }}
                          >
                            <span
                              data-my-gsn-profile-status={profileStatus.tone}
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                minHeight: 29,
                                padding: "5px 10px",
                                borderRadius: 999,
                                border:
                                  profileStatus.tone === "ready"
                                    ? "1px solid rgba(134,239,172,0.48)"
                                    : "1px solid rgba(242,199,102,0.54)",
                                background:
                                  profileStatus.tone === "ready"
                                    ? "rgba(22,101,52,0.88)"
                                    : "rgba(122,74,0,0.78)",
                                color: "#FFFFFF",
                                fontSize: 11.5,
                                fontWeight: 1000,
                                lineHeight: 1.15,
                              }}
                            >
                              {profileStatus.label}
                            </span>
                            {accountPhoneVerified ? (
                              <span
                                data-my-gsn-phone-verified="true"
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  minHeight: 29,
                                  padding: "5px 10px",
                                  borderRadius: 999,
                                  border: "1px solid rgba(147,197,253,0.56)",
                                  background: "rgba(11,99,209,0.82)",
                                  color: "#FFFFFF",
                                  fontSize: 11.5,
                                  fontWeight: 1000,
                                  lineHeight: 1.15,
                                }}
                              >
                                Phone verified
                              </span>
                            ) : null}
                          </div>
                          {profileStatus.tone !== "ready" ? (
                            <div
                              data-my-gsn-profile-status-detail="true"
                              style={{
                                marginTop: 8,
                                color: "#DCEBFA",
                                fontSize: 11.5,
                                fontWeight: 800,
                                lineHeight: 1.25,
                              }}
                            >
                              {profileStatus.detail}
                            </div>
                          ) : null}
                        </div>
                      </div>
                      {!selectedCommunityForShop || profileStatus.tone !== "ready" ? (
                        <StableCtaLink
                          to={profilePrimaryAction.to}
                          kind="primary"
                          debugId="my-gmfn.profile.primary-action"
                          style={{
                            marginTop: 14,
                            minHeight: 50,
                            borderRadius: 16,
                            justifyContent: "center",
                            fontSize: 14,
                            background: "linear-gradient(180deg, #0B63D1 0%, #064C9E 100%)",
                            borderColor: "rgba(255,255,255,0.30)",
                            boxShadow: "0 14px 28px rgba(0,0,0,0.22), inset 0 1px 0 rgba(255,255,255,0.24)",
                            ...authenticatedStaticNeonAction("cyanViolet"),
                          }}
                        >
                          {profilePrimaryAction.label}
                        </StableCtaLink>
                      ) : null}
                    </>
                  ) : (
                    <>
                    <div data-my-gsn-identity-heading="full">
                      {memberHomeSectionKicker("id", "My identity", false, true)}
                    </div>
                  <h2 style={{ ...memberHomeSectionTitle(), marginTop: 8 }}>
                    {displayName}
                  </h2>
                  <div style={{ marginTop: 8, ...helperText(), color: "#526174" }}>
                    {hasGsnId ? "Your stable GSN identity follows you across communities." : "Your GSN ID is still being prepared."}
                  </div>
                  <div
                    style={{
                      marginTop: 12,
                      display: "grid",
                      gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                      gap: 8,
                    }}
                  >
                    {memberHomeIdentityFacts.map(([icon, label, value]) => (
                      <div key={label} data-my-gsn-identity-fact={label} style={{ ...memberHomeCard(false), minHeight: 90 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                          {memberHomeIconBadge(icon, true, label === "GSN ID")}
                          <div style={{ minWidth: 0, flex: "1 1 auto" }}>
                            <div style={{ color: "#64748B", fontSize: 10.5, fontWeight: 1000, textTransform: "uppercase" }}>
                              {label}
                            </div>
                            <div data-my-gsn-identity-value={label} style={{ marginTop: 4, color: "#07172C", fontSize: 14, fontWeight: 1000, lineHeight: 1.2, overflowWrap: "break-word", wordBreak: "normal" }}>
                              {value}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div style={{ marginTop: 10 }}>{renderCopyHandleAction()}</div>
                    </>
                  )}
                </div>

                <div
                  style={{
                    ...memberHomeSectionShell(),
                    ...(isCompact
                      ? {
                          borderRadius: 24,
                          border: "1px solid rgba(214,170,69,0.30)",
                          padding: 14,
                          boxShadow:
                            "0 18px 36px rgba(7,28,49,0.15), inset 0 1px 0 rgba(255,255,255,0.98)",
                          ...authenticatedStaticNeonFrame(
                            "cyanGold",
                            "vivid"
                          ),
                        }
                      : {}),
                  }}
                  data-my-gsn-community-portfolio="true"
                  data-gsn-neon-surface={
                    isCompact ? "profile-community" : undefined
                  }
                >
                  {isCompact ? (
                    <>
                      <div
                        data-my-gsn-selected-community-card="true"
                        data-my-gsn-selected-community-mode="premium-card"
                        style={{
                          display: "grid",
                          gridTemplateColumns: "52px minmax(0, 1fr)",
                          alignItems: "center",
                          gap: 12,
                          minWidth: 0,
                        }}
                      >
                        {memberHomeIconBadge("community", true, true)}
                        <div style={{ minWidth: 0 }}>
                          <div style={sectionLabel()}>My community</div>
                          <h2
                            style={{
                              ...memberHomeSectionTitle(),
                              marginTop: 5,
                              fontSize: 18,
                              overflowWrap: "anywhere",
                            }}
                          >
                            {selectedCommunityForShop?.name || communityStatus}
                          </h2>
                          {selectedCommunityForShop ? (
                            <div
                              style={{
                                marginTop: 6,
                                display: "flex",
                                flexWrap: "wrap",
                                gap: 6,
                                alignItems: "center",
                                color: "#526174",
                                fontSize: 11.5,
                                fontWeight: 850,
                                lineHeight: 1.3,
                              }}
                            >
                              <span>
                                {selectedCommunityForShop.roleStatus}
                                {selectedCommunityForShop.stableId
                                  ? ` / ${selectedCommunityForShop.stableId}`
                                  : ""}
                              </span>
                              {memberHomeHasMultipleCommunities ? (
                                <span
                                  data-my-gsn-community-count="true"
                                  style={{
                                    minHeight: 24,
                                    display: "inline-flex",
                                    alignItems: "center",
                                    padding: "3px 8px",
                                    borderRadius: 999,
                                    background: "#EEF6FF",
                                    border: "1px solid rgba(11,99,209,0.16)",
                                    color: "#0B4F92",
                                    fontSize: 10.5,
                                    fontWeight: 1000,
                                  }}
                                >
                                  {communityStatus}
                                </span>
                              ) : null}
                            </div>
                          ) : (
                            <div style={{ marginTop: 6, ...helperText(), color: "#64748B" }}>
                              Create or join a community to see it here.
                            </div>
                          )}
                        </div>
                      </div>
                      {selectedCommunityForShop && profileStatus.tone === "ready" ? (
                        <StableCtaLink
                          to={profilePrimaryAction.to}
                          kind="primary"
                          debugId="my-gmfn.profile.primary-action"
                          style={{
                            marginTop: 12,
                            minHeight: 50,
                            borderRadius: 16,
                            justifyContent: "center",
                            fontSize: 14,
                            background: "linear-gradient(180deg, #0B63D1 0%, #064C9E 100%)",
                            boxShadow:
                              "0 14px 28px rgba(11,99,209,0.22), inset 0 1px 0 rgba(255,255,255,0.24)",
                            ...authenticatedStaticNeonAction("cyanViolet"),
                          }}
                        >
                          <GsnLegacyIcon name="community" size={21} decorative />
                          {profilePrimaryAction.label}
                        </StableCtaLink>
                      ) : null}
                    </>
                  ) : (
                    <>
                      {memberHomeSectionKicker("community", "My communities", false)}
                      <h2 data-my-gsn-community-count="true" style={{ ...memberHomeSectionTitle(), marginTop: 8 }}>
                        {communityStatus}
                      </h2>
                      <div style={{ marginTop: 8, ...helperText(), color: "#526174" }}>
                        Open your community list when you need it. Use Community Home to work inside the selected community.
                      </div>
                      {selectedCommunityForShop ? (
                        <>
                          <div
                            data-my-gsn-selected-community-card="true"
                            data-my-gsn-selected-community-mode="card"
                            style={{
                              ...memberHomeCard(true),
                              marginTop: 12,
                              minHeight: 92,
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                              {memberHomeIconBadge("community", true, true)}
                              <div style={{ minWidth: 0 }}>
                                <div style={{ color: "#64748B", fontSize: 10.5, fontWeight: 1000, textTransform: "uppercase" }}>
                                  Selected community
                                </div>
                                <div style={{ marginTop: 4, color: "#07172C", fontSize: 14.5, fontWeight: 1000, lineHeight: 1.2, overflowWrap: "anywhere" }}>
                                  {selectedCommunityForShop.name}
                                </div>
                                <div style={{ marginTop: 5, color: "#64748B", fontSize: 11.5, fontWeight: 850, lineHeight: 1.3, overflowWrap: "anywhere" }}>
                                  {selectedCommunityForShop.roleStatus}{selectedCommunityForShop.stableId ? ` / ${selectedCommunityForShop.stableId}` : ""}
                                </div>
                              </div>
                            </div>
                          </div>
                          <StableCtaLink
                            to={communityRouteFor(selectedCommunityForShop.id)}
                            kind="primary"
                            debugId="my-gmfn.selected-community.open"
                            style={{ marginTop: 10, minHeight: 48, borderRadius: 999, justifyContent: "center" }}
                          >
                            Open community
                          </StableCtaLink>
                        </>
                      ) : null}
                      <SecondaryButton
                        type="button"
                        stableHeight={44}
                        debugId="my-gmfn.communities.toggle"
                        onClick={() => setCommunitiesOpen((value) => !value)}
                        style={{ marginTop: 10, width: "100%", justifyContent: "center", borderRadius: 999 }}
                        aria-expanded={communitiesOpen}
                      >
                        <GsnLegacyIcon name="community" size={20} decorative />
                        {communitiesOpen
                          ? "Hide communities"
                          : `Show communities (${memberCommunityRows.length || memberCommunityCount || 0})`}
                      </SecondaryButton>
                      {communitiesOpen ? (
                        <div style={{ marginTop: 12, display: "grid", gap: 9 }}>
                          {renderMemberCommunityRows()}
                        </div>
                      ) : null}
                    </>
                  )}
                </div>
              </div>

              <div
                data-my-gsn-canonical-pointers="true"
                data-my-gsn-phase1-order="attention-shop-trust-settings"
                data-my-gsn-phase2-attention="conditional"
                style={{
                  display: "grid",
                  gridTemplateColumns: isCompact ? "1fr" : "repeat(2, minmax(0, 1fr))",
                  gap: 12,
                }}
              >
                {shouldShowAttentionSummary ? (
                  <details
                    data-my-gsn-attention-summary="true"
                    data-my-gsn-attention-disclosure={isCompact ? "compact" : "desktop-open"}
                    open={isCompact ? undefined : true}
                    style={{
                      ...memberHomeSectionShell(),
                      ...(isCompact
                        ? {
                            borderRadius: 22,
                            padding: 12,
                            border: "1px solid rgba(200,58,58,0.18)",
                            boxShadow:
                              "0 16px 32px rgba(7,28,49,0.12), inset 0 1px 0 rgba(255,255,255,0.98)",
                          }
                        : {}),
                    }}
                  >
                    <StableDisclosureSummary
                      debugId="my-gmfn.attention.toggle"
                      stableHeight={64}
                      style={{
                        display: isCompact ? "grid" : "none",
                        gridTemplateColumns: "44px minmax(0, 1fr) auto auto",
                        alignItems: "center",
                        gap: 10,
                        minHeight: 64,
                        listStyle: "none",
                        cursor: "pointer",
                        color: "#07172C",
                      }}
                    >
                      {memberHomeIconBadge("alert", true)}
                      <span style={{ minWidth: 0 }}>
                        <span style={{ display: "block", fontSize: 16, fontWeight: 1000, lineHeight: 1.1 }}>
                          Attention
                        </span>
                        <span style={{ display: "block", marginTop: 4, color: "#64748B", fontSize: 11.5, fontWeight: 850, lineHeight: 1.2 }}>
                          {memberOpportunityStillLoading
                            ? "Checking for anything that needs you"
                            : attentionSourceUnavailable
                              ? "Some information could not load"
                              : "Action needed"}
                        </span>
                      </span>
                      <span
                        data-my-gsn-attention-status="true"
                        style={{
                          minHeight: 30,
                          display: "inline-flex",
                          alignItems: "center",
                          padding: "5px 10px",
                          borderRadius: 999,
                          border: attentionSourceUnavailable
                            ? "1px solid rgba(214,170,69,0.28)"
                            : "1px solid rgba(200,58,58,0.16)",
                          background: attentionSourceUnavailable ? "#FFF8DF" : "#FFF0F0",
                          color: attentionSourceUnavailable ? "#7A4A00" : "#A91D1D",
                          fontSize: 11.5,
                          fontWeight: 1000,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {attentionStatus}
                      </span>
                      <span aria-hidden="true" style={{ color: "#0B2D4A", fontSize: 24, fontWeight: 900, lineHeight: 1 }}>
                        ›
                      </span>
                    </StableDisclosureSummary>
                    <div style={{ marginTop: isCompact ? 10 : 0 }}>
                    {!isCompact ? (
                      <>
                        {memberHomeSectionKicker("alert", "What needs my attention", false)}
                        <h2 style={{ ...memberHomeSectionTitle(), marginTop: 8 }}>
                          {attentionStatus}
                        </h2>
                        <div style={{ marginTop: 8, ...helperText(), color: "#526174" }}>
                          This is a short summary. Open Notifications to see and act on every item.
                        </div>
                      </>
                    ) : null}
                    <div style={{ marginTop: isCompact ? 0 : 12, display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
                      {([
                        ["megaphone", "DemandBox", demandStatus],
                        ["spark", "Signals", opportunityStatus],
                      ] as Array<[GsnIconName, string, string]>).map(([icon, label, value]) => (
                        <div key={label} style={{ ...memberHomeCard(true), minHeight: 78 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                            {memberHomeIconBadge(icon, true)}
                            <div style={{ minWidth: 0 }}>
                              <div style={{ color: "#64748B", fontSize: 10.5, fontWeight: 1000, textTransform: "uppercase" }}>{label}</div>
                              <div style={{ marginTop: 4, color: "#07172C", fontSize: 13, fontWeight: 1000, lineHeight: 1.18 }}>{value}</div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
                      <StableCtaLink to={APP_ROUTES.NOTIFICATIONS} kind="primary" debugId="my-gmfn.attention.notifications" style={memberHomePointerLink(isCompact, true)}>
                        <GsnLegacyIcon name="alert" size={20} decorative />
                        {isCompact ? "Notifications" : "Open Notifications"}
                      </StableCtaLink>
                      <StableCtaLink to={demandBoxRouteFor(selectedOrFirstCommunityId, "ask_community")} kind="secondary" debugId="my-gmfn.attention.demand-box" style={memberHomePointerLink(isCompact, false)}>
                        <GsnLegacyIcon name="megaphone" size={20} decorative />
                        {isCompact ? "DemandBox" : "Open DemandBox"}
                      </StableCtaLink>
                    </div>
                    </div>
                  </details>
                ) : null}

                {!isCompact ? (
                <MyPipelineCreditsSection
                  isCompact={isCompact}
                  selectedCommunityId={selectedOrFirstCommunityId || null}
                />
                ) : null}

                <details
                  data-my-gsn-more="secondary"
                  open={!isCompact || memberHomeMoreOpen}
                  onToggle={(event) => {
                    if (isCompact) setMemberHomeMoreOpen(event.currentTarget.open);
                  }}
                  style={
                    isCompact
                      ? {
                          ...memberHomeSectionShell(),
                          borderRadius: 22,
                          padding: 12,
                          boxShadow:
                            "0 16px 32px rgba(7,28,49,0.12), inset 0 1px 0 rgba(255,255,255,0.98)",
                        }
                      : { display: "contents" }
                  }
                >
                  <StableDisclosureSummary
                    debugId="my-gmfn.more.toggle"
                    stableHeight={64}
                    style={{
                      display: isCompact ? "grid" : "none",
                      gridTemplateColumns: "44px minmax(0, 1fr) auto",
                      minHeight: 64,
                      alignItems: "center",
                      gap: 10,
                      cursor: "pointer",
                      color: "#07172C",
                      listStyle: "none",
                    }}
                  >
                    {memberHomeIconBadge("id", true, true)}
                    <span style={{ minWidth: 0 }}>
                      <span
                        data-my-gsn-more-title="true"
                        style={{ display: "block", fontSize: 15.5, fontWeight: 1000, lineHeight: 1.1 }}
                      >
                        More profile details
                      </span>
                      <span
                        data-my-gsn-more-summary="true"
                        style={{
                          display: "block",
                          marginTop: 4,
                          color: "#64748B",
                          fontSize: 11.5,
                          fontWeight: 850,
                          lineHeight: 1.2,
                        }}
                      >
                        Shop, money, trust, credits, settings & help
                      </span>
                    </span>
                    <span
                      aria-hidden="true"
                      style={{
                        width: 30,
                        height: 30,
                        borderRadius: 999,
                        display: "grid",
                        placeItems: "center",
                        background: "#EEF6FF",
                        color: "#0B4F92",
                        fontSize: 19,
                        fontWeight: 1000,
                        lineHeight: 1,
                      }}
                    >
                      {memberHomeMoreOpen ? "−" : "+"}
                    </span>
                  </StableDisclosureSummary>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: isCompact
                        ? "1fr"
                        : "repeat(2, minmax(0, 1fr))",
                      gap: 12,
                      marginTop: isCompact ? 10 : 0,
                    }}
                  >
                {isCompact && memberHomeHasMultipleCommunities ? (
                  <div
                    data-my-gsn-more-communities="covered"
                    style={{ ...memberHomeCard(true), minHeight: 0 }}
                  >
                    <div style={sectionLabel()}>Other communities</div>
                    <SecondaryButton
                      type="button"
                      stableHeight={44}
                      debugId="my-gmfn.communities.toggle"
                      onClick={() => setCommunitiesOpen((value) => !value)}
                      style={{
                        marginTop: 8,
                        width: "100%",
                        justifyContent: "center",
                        borderRadius: 14,
                      }}
                      aria-expanded={communitiesOpen}
                    >
                      <GsnLegacyIcon name="community" size={20} decorative />
                      {communitiesOpen
                        ? "Hide communities"
                        : `Switch community (${memberCommunityRows.length || memberCommunityCount || 0})`}
                    </SecondaryButton>
                    {communitiesOpen ? (
                      <div style={{ marginTop: 10, display: "grid", gap: 9 }}>
                        {renderMemberCommunityRows()}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {isCompact ? (
                  <div data-my-gsn-pipeline-credits="covered">
                    <MyPipelineCreditsSection
                      isCompact
                      selectedCommunityId={selectedOrFirstCommunityId || null}
                    />
                  </div>
                ) : null}

                {memberFinanceSummary ? (
                  <div
                    style={memberHomeSectionShell(true)}
                    data-my-gsn-finance-summary="conditional"
                  >
                    {memberHomeSectionKicker(
                      "financeInstitution",
                      "Finance across GSN",
                      isCompact,
                      true
                    )}
                    <h2 style={{ ...memberHomeSectionTitle(), marginTop: 8 }}>
                      {memberFinanceSummary.currencies.length === 1
                        ? `${memberFinanceSummary.currencies[0].currency} money recorded`
                        : `${memberFinanceSummary.currencies.length} currencies recorded`}
                    </h2>
                    <div
                      data-my-gsn-finance-currencies="separate"
                      style={{ marginTop: 8, display: "grid", gap: 7 }}
                    >
                      {memberFinanceSummary.currencies.map((row) => (
                        <div
                          key={row.currency}
                          style={{
                            borderRadius: 12,
                            border: "1px solid rgba(11,99,209,0.12)",
                            background: "#F7FAFF",
                            padding: "8px 10px",
                            display: "grid",
                            gridTemplateColumns: "52px minmax(0, 1fr)",
                            gap: 8,
                            alignItems: "center",
                          }}
                        >
                          <strong style={{ color: "#0B2D4A" }}>
                            {row.currency}
                          </strong>
                          <span style={{ ...helperText(), color: "#526174" }}>
                            Available{" "}
                            {formatMoneyAmount(row.availableNow, row.currency)}
                            {row.heldForGuarantees > 0
                              ? ` · Held ${formatMoneyAmount(
                                  row.heldForGuarantees,
                                  row.currency
                                )}`
                              : ""}
                          </span>
                        </div>
                      ))}
                    </div>
                    <StableCtaLink
                      to={routes.finance}
                      kind="primary"
                      debugId="my-gmfn.finance.open"
                      style={{ ...memberHomeCompactActionLink(true), width: "100%", marginTop: 10 }}
                    >
                      <GsnLegacyIcon name="financeInstitution" size={20} decorative />
                      Open Finance
                    </StableCtaLink>
                  </div>
                ) : null}

                <div style={memberHomeSectionShell()} data-my-gsn-shop-business="true">
                  {memberHomeSectionKicker("shop", isCompact ? "Shop & trust" : "Shop / TrustSlip", isCompact)}
                  <h2 style={{ ...memberHomeSectionTitle(), marginTop: 8 }}>
                    {hasOwnShop ? ownShopName : "Shop and trust"}
                  </h2>
                  {!isCompact ? (
                    <div style={{ marginTop: 8, ...helperText(), color: "#526174" }}>
                      {hasOwnShop
                        ? `${shopScopeLabel}. Use Shop Control to change products, Spotlight, Vault, diary, and analytics.`
                        : "Open Shop Control when you are ready to set up or manage your shop."}
                    </div>
                  ) : null}
                  <div data-my-gsn-trust-evidence="true" style={{ marginTop: 8, ...helperText(), color: "#526174" }}>
                    {trustEvidenceStatus}{isCompact ? "" : ". Use Trust Passport for your private record and TrustSlip for a shareable check."}
                  </div>
                  <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: isCompact ? "repeat(2, minmax(0, 1fr))" : "repeat(3, minmax(0, 1fr))", gap: 8 }}>
                    <StableCtaLink to={shopRouteFor(selectedOrFirstCommunityId)} kind="secondary" debugId="my-gmfn.shop.manage" style={memberHomeCompactActionLink(false)}>
                      <GsnLegacyIcon name="shop" size={20} decorative />
                      {isCompact ? "Shop" : "Manage shop"}
                    </StableCtaLink>
                    <StableCtaLink to={APP_ROUTES.TRUST_SLIP} kind="secondary" debugId="my-gmfn.evidence.trustslip" style={memberHomeCompactActionLink(false)}>
                      <GsnLegacyIcon name="certificate" size={20} decorative />
                      TrustSlip
                    </StableCtaLink>
                    <StableCtaLink to={routes.trust} kind="primary" debugId="my-gmfn.evidence.trust-passport" style={{ ...memberHomeCompactActionLink(true), gridColumn: isCompact ? "1 / -1" : undefined }}>
                      <GsnLegacyIcon name="shield" size={20} decorative />
                      Trust Passport
                    </StableCtaLink>
                  </div>
                </div>

                <div style={memberHomeSectionShell()} data-my-gsn-settings-account="true">
                  {memberHomeSectionKicker("shield", isCompact ? "Account" : "Settings / Official GSN", isCompact)}
                  <h2 style={{ ...memberHomeSectionTitle(), marginTop: 8 }}>
                    {isCompact ? "Settings and links" : "Account settings and GSN links"}
                  </h2>
                  {!isCompact ? (
                    <div style={{ marginTop: 8, ...helperText(), color: "#526174" }}>
                      {settingsScopeStatus}
                    </div>
                  ) : null}
                  {isCompact ? (
                    <div
                      data-my-gsn-handle-utility="secondary"
                      style={{
                        ...memberHomeCard(true),
                        marginTop: 10,
                        minHeight: 64,
                        display: "grid",
                        gridTemplateColumns: "minmax(0, 1fr) auto",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ color: "#64748B", fontSize: 10.5, fontWeight: 1000, textTransform: "uppercase" }}>
                          GSN handle
                        </div>
                        <div style={{ marginTop: 4, color: "#07172C", fontSize: 13.5, fontWeight: 1000, lineHeight: 1.2, overflowWrap: "break-word" }}>
                          {gsnHandle ? `@${gsnHandle}` : "Not issued yet"}
                        </div>
                      </div>
                      {renderCopyHandleAction(true)}
                    </div>
                  ) : null}
                  <div data-my-gsn-official-links="true" style={{ marginTop: 10, display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
                    <StableCtaLink to={routes.settings} kind="secondary" debugId="my-gmfn.settings.open" style={memberHomeCompactActionLink(false)}>
                      <GsnLegacyIcon name="pen" size={20} decorative />
                      {isCompact ? "Settings" : "Open settings"}
                    </StableCtaLink>
                    <StableCtaLink to={routes.guide} kind="secondary" debugId="my-gmfn.guide.open" style={memberHomeCompactActionLink(false)}>
                      <GsnLegacyIcon name="spark" size={20} decorative />
                      Help
                    </StableCtaLink>
                    <SecondaryButton
                      type="button"
                      stableHeight={52}
                      debugId="my-gmfn.official-links.toggle"
                      onClick={() => setOfficialLinksOpen((value) => !value)}
                      style={{ gridColumn: "1 / -1", justifyContent: "center", borderRadius: 16, fontSize: 13 }}
                      aria-expanded={officialLinksOpen}
                    >
                      <GsnLegacyIcon name="globe" size={20} decorative />
                      {officialLinksOpen ? (isCompact ? "Hide links" : "Hide channels") : (isCompact ? "GSN links" : "Confirmed channels")}
                    </SecondaryButton>
                  </div>
                  {officialLinksOpen ? (
                    <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
                      {OFFICIAL_GSN_LINKS.map((link) => (
                        <SecondaryButton
                          key={link.label}
                          type="button"
                          stableHeight={42}
                          debugId={link.debugId}
                          onClick={() => window.open(link.url, "_blank", "noopener,noreferrer")}
                          style={{ justifyContent: "center", fontSize: 12.5 }}
                        >
                          <GsnLegacyIcon name="navigation" size={18} decorative />
                          {link.label}
                        </SecondaryButton>
                      ))}
                    </div>
                  ) : null}
                </div>
                  </div>
                </details>
              </div>

              {memberOpportunityPartialUnavailable ? (
                <div
                  data-my-gsn-member-opportunity-partial="true"
                  style={{
                    borderRadius: 16,
                    border: "1px solid rgba(214,170,69,0.28)",
                    background: "rgba(255,249,232,0.96)",
                    padding: isCompact ? "10px 12px" : "12px 14px",
                    color: "#7A4A00",
                    fontSize: isCompact ? 12 : 13,
                    fontWeight: 850,
                    lineHeight: 1.35,
                  }}
                >
                  Some information couldn't be loaded right now. Open the related page if you need the full details.
                </div>
              ) : null}

              <div style={{ ...memberHomeSectionShell(), display: isCompact ? "none" : "block" }} data-my-gsn-activity-note="quiet">
                {memberHomeSectionKicker("document", "My activity", isCompact)}
                <h2 style={{ ...memberHomeSectionTitle(), marginTop: 8 }}>
                  {closedActivityStatus}
                </h2>
                <p style={{ margin: "8px 0 0", ...helperText(), color: "#526174" }}>
                  Closed requests are shown here only as past activity. They do not change your Trust Passport or prove quality.
                </p>
              </div>
            </div>
          ) : null}
          {showIdentityGuideSurface ? (
            <>
          <div
            style={{ marginTop: isCompact ? 14 : 18, color: "#9FB5CA", fontSize: 11, fontWeight: 1000, letterSpacing: 1.2, textTransform: "uppercase" }}
          >
            Identity snapshot
          </div>

          <div
            data-my-gsn-identity-status-grid="true"
            style={{
              marginTop: isCompact ? 14 : 18,
              display: "grid",
              gridTemplateColumns: isCompact
                ? "repeat(2, minmax(0, 1fr))"
                : "repeat(3, minmax(0, 1fr))",
              gap: 9,
            }}
          >
            {[
              ["GSN ID", gmfnId],
              ["Identity evidence", identityStatus],
              [
                "Active communities",
                activeCommunityCount > 0
                  ? String(activeCommunityCount)
                  : "No active community",
              ],
              ["Trust Passport", trustPassportStatus],
              ["Photo/selfie", profilePhotoStatus],
              ["Main context", communityLabel],
            ].map(([label, value]) => (
              <div
                key={label}
                style={{
                  minHeight: isCompact ? 66 : 72,
                  borderRadius: 16,
                  border: "1px solid rgba(255,255,255,0.13)",
                  background: "rgba(255,255,255,0.075)",
                  padding: isCompact ? 10 : 12,
                  boxSizing: "border-box",
                  minWidth: 0,
                }}
              >
                <div
                  style={{
                    color: "#9FB5CA",
                    fontSize: 10.5,
                    fontWeight: 1000,
                    letterSpacing: 0.7,
                    textTransform: "uppercase",
                  }}
                >
                  {label}
                </div>
                <div
                  style={{
                    marginTop: 5,
                    color: "#F8FBFF",
                    fontSize: isCompact ? 12.5 : 14,
                    fontWeight: 950,
                    lineHeight: 1.18,
                    overflowWrap: "anywhere",
                  }}
                >
                  {value}
                </div>
              </div>
            ))}
          </div>

          <StableCtaLink
            to={routes.dashboard}
            kind="secondary"
            debugId="my-gmfn.secondary.dashboard"
            style={{
              marginTop: isCompact ? 14 : 18,
              minHeight: isCompact ? 54 : 58,
              borderRadius: 18,
              justifyContent: "center",
              fontSize: isCompact ? 14 : 15,
            }}
          >
            Open dashboard overview
            <span aria-hidden="true">{">"}</span>
          </StableCtaLink>

          <div
            style={{
              marginTop: isCompact ? 12 : 14,
              display: "grid",
              gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1fr) minmax(0, 1fr)",
              gap: 10,
            }}
          >
            <div style={innerCard("rgba(255,255,255,0.96)")}>
              <div style={sectionLabel()}>GSN public website</div>
              <div style={{ marginTop: 8, ...helperText(), color: "#405168" }}>
                Share the official Global Support Network website when someone asks what GSN is.
              </div>
              <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <SecondaryButton
                  type="button"
                  stableHeight={44}
                  debugId="my-gmfn.public-website.open"
                  onClick={() => window.open(GSN_PUBLIC_WEBSITE_URL, "_blank", "noopener,noreferrer")}
                >
                  <GsnLegacyIcon name="navigation" size={20} decorative />
                  Open site
                </SecondaryButton>
                <SecondaryButton
                  type="button"
                  stableHeight={44}
                  debugId="my-gmfn.public-website.copy"
                  onClick={() => {
                    void navigator.clipboard?.writeText(GSN_PUBLIC_WEBSITE_URL);
                    setNotice({ tone: "success", text: "GSN website link copied." });
                  }}
                >
                  <GsnLegacyIcon name="copy" size={20} decorative />
                  Copy link
                </SecondaryButton>
              </div>
            </div>

            <div style={innerCard("rgba(255,255,255,0.96)")}>
              <div style={sectionLabel()}>Your GSN handle</div>
              <div style={{ marginTop: 8, ...helperText(), color: "#405168" }}>
                Use this reference when people need to tag or reach you inside GSN without your phone number.
              </div>
              <div
                style={{
                  marginTop: 10,
                  borderRadius: 14,
                  border: "1px solid rgba(15,23,42,0.10)",
                  background: "#F8FBFF",
                  padding: "10px 12px",
                  color: "#07172C",
                  fontWeight: 1000,
                  overflowWrap: "anywhere",
                }}
              >
                {gsnHandle ? `@${gsnHandle}` : "GSN ID not issued yet"}
              </div>
              <SecondaryButton
                type="button"
                stableHeight={44}
                disabled={!gsnHandle}
                debugId="my-gmfn.gsn-handle.copy"
                onClick={() => {
                  if (!gsnHandle) {
                    setNotice({ tone: "error", text: "Your GSN ID is not issued yet." });
                    return;
                  }
                  void navigator.clipboard?.writeText(`@${gsnHandle}`);
                  setNotice({ tone: "success", text: "GSN handle copied." });
                }}
                style={{ marginTop: 10, width: "100%", justifyContent: "center" }}
              >
                <GsnLegacyIcon name="copy" size={20} decorative />
                Copy handle
              </SecondaryButton>
            </div>
          </div>
            </>
          ) : null}
        </div>

        <div
          style={{
            marginTop: isCompact ? 12 : 16,
            display: isCompact ? "none" : "grid",
            gridTemplateColumns: isCompact ? "repeat(2, minmax(0, 1fr))" : "180px 180px minmax(0, 1fr)",
            gap: 10,
            alignItems: "stretch",
          }}
        >
          <StableCtaLink
            to={routes.guide}
            kind={activeTab === "guide" ? "primary" : "secondary"}
            debugId="my-gmfn.tab.guide"
            style={{
              minHeight: isCompact ? 46 : 52,
              borderRadius: 999,
              padding: isCompact ? "10px 12px" : undefined,
              fontSize: isCompact ? 14 : undefined,
              gap: 7,
            }}
          >
            <GsnLegacyIcon name="spark" size={24} decorative />
            Guide / Help
          </StableCtaLink>

          <StableCtaLink
            to={routes.settings}
            kind={activeTab === "settings" ? "primary" : "secondary"}
            debugId="my-gmfn.tab.settings"
            style={{
              minHeight: isCompact ? 46 : 52,
              borderRadius: 999,
              padding: isCompact ? "10px 12px" : undefined,
              fontSize: isCompact ? 14 : undefined,
            }}
          >
            Settings
          </StableCtaLink>

          <StableCtaLink
            to={routes.trust}
            kind="secondary"
            debugId="my-gmfn.quick-guide.trust"
            style={{
              gridColumn: isCompact ? "1 / -1" : undefined,
              minHeight: isCompact ? 72 : 82,
              borderRadius: 18,
              justifyContent: "flex-start",
              padding: isCompact ? "12px 14px" : "14px 16px",
              textAlign: "left",
              fontSize: isCompact ? 13.5 : undefined,
              lineHeight: 1.35,
            }}
          >
            <span style={appGuideMiniIconBubble()}>
              <GsnLegacyIcon name="spark" size={24} decorative />
            </span>
            <span>
              <strong>Evidence handoff</strong>
              <br />
              {profilePhotoRecorded
                ? "Review your Trust Passport and TrustSlip evidence before sharing a public record."
                : "Strengthen your identity evidence. Add a clear photo/selfie to keep your Trust Passport and TrustSlip strong."}
            </span>
          </StableCtaLink>
        </div>
      </section>

      {activeTab === "guide" ? (
        <>
          <section
            data-my-gmfn-capabilities-shell="collapsed"
            style={appGuidePanel(isCompact)}
          >
            <details style={appGuideDisclosureShell()}>
              <StableDisclosureSummary
                debugId="my-gmfn.profile.gsn-capabilities"
                stableHeight={isCompact ? 64 : 70}
                style={appGuideDisclosureSummary(isCompact)}
              >
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 10,
                    minWidth: 0,
                  }}
                >
                  <span style={appGuideMiniIconBubble()}>
                    <GsnLegacyIcon name="shield" size={26} decorative />
                  </span>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: "block" }}>GSN Core Capabilities</span>
                    {!isCompact ? (
                      <span
                        style={{
                          display: "block",
                          marginTop: 2,
                          color: "#64748B",
                          fontSize: 12,
                          fontWeight: 760,
                          lineHeight: 1.2,
                        }}
                      >
                        Open the stable core set; keep the full bank for setup work only.
                      </span>
                    ) : null}
                  </span>
                </span>
                <span aria-hidden="true" style={appGuideDisclosureChevron()}>
                  {">"}
                </span>
              </StableDisclosureSummary>

              <div data-my-gmfn-capabilities-body="true" style={appGuideDisclosureBody(isCompact)}>
                {selectedCapability ? (
              <div
                data-my-gmfn-selected-capability="true"
                style={{
                  borderRadius: isCompact ? 18 : 22,
                  border: "1px solid rgba(15,23,42,0.08)",
                  background:
                    "linear-gradient(180deg, rgba(255,255,255,0.998) 0%, rgba(247,250,255,0.99) 100%)",
                  boxShadow:
                    "0 14px 28px rgba(15,23,42,0.07), inset 0 1px 0 rgba(255,255,255,0.98)",
                  padding: isCompact ? 14 : 16,
                  minHeight: 0,
                }}
              >
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: isCompact ? "1fr" : "64px minmax(0, 1fr)",
                    gap: 12,
                    alignItems: "start",
                  }}
                >
                  <div style={isCompact ? capabilityCardTop() : capabilityVisualRail()}>
                    <span style={appGuideNumber()}>{selectedCapability.id}</span>
                    <span style={appGuideMiniIconBubble()}>
                      <GsnLegacyIcon
                        name={capabilityIconName(selectedCapability)}
                        size={isCompact ? 24 : 30}
                        decorative
                      />
                    </span>
                  </div>
                  <div style={{ minWidth: 0 }}>
                    {(() => {
                      const releaseState = getGmfnCapabilityReleaseState(selectedCapability.id);
                      return (
                        <div
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            gap: 7,
                            alignItems: "center",
                          }}
                        >
                          <span style={publicKeyChip("category")}>Current status: {releaseState.enabled}</span>
                          <span style={{ color: "#64748B", fontSize: 11.5, fontWeight: 800 }}>
                            {releaseState.note}
                          </span>
                        </div>
                      );
                    })()}
                    <span style={publicKeyChip("category")}>
                      {selectedCapabilityDetail.category}
                    </span>
                    <h2
                      style={{
                        margin: "9px 0 0",
                        color: "#07172C",
                        fontSize: isCompact ? 20 : 24,
                        fontWeight: 1000,
                        lineHeight: 1.08,
                        letterSpacing: 0,
                        overflowWrap: "normal",
                      }}
                    >
                      {selectedCapability.title}
                    </h2>
                    <div
                      style={{
                        marginTop: 8,
                        color: "#425466",
                        fontSize: isCompact ? 13 : 14,
                        fontWeight: 760,
                        lineHeight: 1.45,
                      }}
                    >
                      {selectedCapabilityDetail.summary}
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    marginTop: 14,
                    display: "grid",
                    gridTemplateColumns: isCompact ? "1fr" : "repeat(2, minmax(0, 1fr))",
                    gap: 10,
                  }}
                >
                  {[
                    ["Who benefits", CAPABILITY_BENEFICIARIES[selectedCapability.id]],
                    ["The real-world problem", selectedCapabilityDetail.realWorld],
                    ["Why it is dangerous", selectedCapabilityDetail.danger],
                    ["How GSN changes the decision", selectedCapabilityDetail.decision],
                    ["Which GSN tools cooperate", selectedCapabilityDetail.tools],
                    ["Where you use them", selectedCapabilityDetail.where],
                    ["Evidence created", selectedCapabilityDetail.evidence],
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      style={{
                        borderRadius: 16,
                        border: "1px solid rgba(15,23,42,0.07)",
                        background: "#FFFFFF",
                        padding: 12,
                        minHeight: isCompact ? 0 : 112,
                        boxSizing: "border-box",
                      }}
                    >
                      <div
                        style={{
                          color: "#526579",
                          fontSize: 11,
                          fontWeight: 1000,
                          letterSpacing: 0.7,
                          textTransform: "uppercase",
                        }}
                      >
                        {label}
                      </div>
                      <div
                        style={{
                          marginTop: 7,
                          color: "#10253B",
                          fontSize: isCompact ? 13 : 13.5,
                          fontWeight: 760,
                          lineHeight: 1.42,
                        }}
                      >
                        {value}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <details
              data-my-gmfn-decision-guide-tools="collapsed"
              style={{
                borderRadius: 18,
                border: "1px solid rgba(37,78,119,0.12)",
                background:
                  "linear-gradient(180deg, rgba(248,251,255,0.96) 0%, rgba(255,255,255,0.995) 100%)",
                boxShadow:
                  "0 10px 22px rgba(15,23,42,0.05), inset 0 1px 0 rgba(255,255,255,0.98)",
                overflow: "hidden",
              }}
            >
              <StableDisclosureSummary
                debugId="my-gmfn.profile.decision-guide-tools"
                stableHeight={isCompact ? 56 : 60}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  padding: isCompact ? "11px 13px" : "12px 15px",
                  color: "#07172C",
                  fontSize: isCompact ? 13.5 : 14,
                  fontWeight: 1000,
                  background: "transparent",
                }}
              >
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 9,
                    minWidth: 0,
                  }}
                >
                  <span style={appGuideMiniIconBubble()}>
                    <GsnLegacyIcon name="search" size={24} decorative />
                  </span>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: "block" }}>Find another decision</span>
                    {!isCompact ? (
                      <span
                        style={{
                          display: "block",
                          marginTop: 2,
                          color: "#64748B",
                          fontSize: 12,
                          fontWeight: 760,
                          lineHeight: 1.2,
                        }}
                      >
                        Search or filter the core set; use the setup pack for the deeper bank.
                      </span>
                    ) : null}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  style={{
                    width: 10,
                    height: 10,
                    borderRight: "2px solid #64748B",
                    borderBottom: "2px solid #64748B",
                    transform: "rotate(45deg)",
                    flex: "0 0 auto",
                    marginRight: 4,
                  }}
                />
              </StableDisclosureSummary>

              <div
                style={{
                  padding: isCompact ? "0 13px 13px" : "0 15px 15px",
                  display: "grid",
                  gap: 12,
                }}
              >
                <div
                  style={{
                    color: "#07172C",
                    fontSize: isCompact ? 18 : 22,
                    fontWeight: 1000,
                    lineHeight: 1.08,
                  }}
                >
                  GSN Decision Guide
                </div>

                <div
                  style={{
                    color: "#64748B",
                    fontSize: isCompact ? 12.5 : 13.5,
                    fontWeight: 700,
                    lineHeight: 1.42,
                  }}
                >
                  Read each capability as a decision story: what happens in real
                  life, why the decision is dangerous, how GSN changes the question,
                  which tools cooperate, and what evidence remains afterwards. This
                  guide explains capability; it is not proof that any one member,
                  shop, payout, paid verification, or protected trade release is
                  already approved.
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1fr) minmax(220px, 0.55fr)",
                    gap: 10,
                  }}
                >
                  <div style={{ display: "grid", gap: 8 }}>
                    <label
                      htmlFor="my-gmfn-capability-search"
                      style={{
                        ...sectionLabel(),
                        color: "#425466",
                        fontSize: 12,
                      }}
                    >
                      Search by decision
                    </label>
                    <input
                      id="my-gmfn-capability-search"
                      aria-label="Search GSN capabilities by decision, risk, tool, location, or evidence"
                      value={capabilitySearch}
                      onChange={(event) => setCapabilitySearch(event.target.value)}
                      placeholder="Search decision, risk, tool, page, or evidence"
                      style={selectStyle()}
                    />
                  </div>
                  <div style={{ display: "grid", gap: 8 }}>
                    <label
                      htmlFor="my-gmfn-capability-category"
                      style={{
                        ...sectionLabel(),
                        color: "#425466",
                        fontSize: 12,
                      }}
                    >
                      Category filter
                    </label>
                    <select
                      id="my-gmfn-capability-category"
                      aria-label="Filter GSN capabilities by category"
                      value={capabilityCategory}
                      onChange={(event) =>
                        setCapabilityCategory(
                          event.target.value === "All"
                            ? "All"
                            : (event.target.value as CapabilityMapCategory)
                        )
                      }
                      style={selectStyle()}
                    >
                      <option value="All">All categories</option>
                      {CAPABILITY_MAP_CATEGORIES.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div
                  style={{
                    display: "grid",
                    gap: 8,
                  }}
                >
                  <label
                    htmlFor="my-gmfn-capability-select"
                    style={{
                      ...sectionLabel(),
                      color: "#425466",
                      fontSize: 12,
                    }}
                  >
                    Choose capability
                  </label>
                  <select
                    id="my-gmfn-capability-select"
                    aria-label="Choose GSN capability"
                    value={selectedCapability?.id || selectedCapabilityId}
                    onChange={(event) =>
                      setSelectedCapabilityId(Number(event.target.value) || 1)
                    }
                    style={selectStyle()}
                  >
                    {(filteredCapabilities.length ? filteredCapabilities : GMFN_CAPABILITIES).map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.id}. {item.title}
                      </option>
                    ))}
                  </select>
                  <div
                    aria-label="Move through GSN capabilities"
                    style={{
                      display: "grid",
                      gridTemplateColumns: isCompact
                        ? "minmax(0, 1fr) minmax(0, 1fr)"
                        : "140px minmax(0, 1fr) 140px",
                      gap: 8,
                      alignItems: "center",
                    }}
                  >
                    <SecondaryButton
                      type="button"
                      debugId="my-gmfn.profile.previous-capability"
                      onClick={() => stepCapability(-1)}
                      aria-label="Show previous GSN capability"
                      style={capabilityPagerButton(false)}
                    >
                      <span aria-hidden="true">{"<"}</span>
                      Previous
                    </SecondaryButton>
                    {!isCompact ? (
                      <div
                        style={{
                          minHeight: 44,
                          borderRadius: 999,
                          border: "1px solid rgba(37,78,119,0.12)",
                          background: "rgba(248,251,255,0.92)",
                          color: "#526579",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          padding: "10px 12px",
                          fontSize: 12,
                          fontWeight: 950,
                          lineHeight: 1.2,
                          textAlign: "center",
                        }}
                      >
                        {selectedCapabilityIndex + 1} of{" "}
                        {(filteredCapabilities.length
                          ? filteredCapabilities
                          : GMFN_CAPABILITIES
                        ).length}
                      </div>
                    ) : null}
                    <SecondaryButton
                      type="button"
                      debugId="my-gmfn.profile.next-capability"
                      onClick={() => stepCapability(1)}
                      aria-label="Show next GSN capability"
                      style={capabilityPagerButton(true)}
                    >
                      Next
                      <span aria-hidden="true">{">"}</span>
                    </SecondaryButton>
                  </div>
                </div>
              </div>
            </details>
              </div>
            </details>
          </section>

          <section
            data-my-gmfn-setup-pack-shell="collapsed"
            style={appGuidePanel(isCompact)}
          >
            <details style={appGuideDisclosureShell()}>
              <StableDisclosureSummary
                debugId="my-gmfn.profile.setup-pack"
                stableHeight={isCompact ? 64 : 70}
                style={appGuideDisclosureSummary(isCompact)}
              >
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 10,
                    minWidth: 0,
                  }}
                >
                  <span style={appGuideMiniIconBubble()}>
                    <GsnLegacyIcon name="qr" size={26} decorative />
                  </span>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: "block" }}>GSN Setup Pack</span>
                    {!isCompact ? (
                      <span
                        style={{
                          display: "block",
                          marginTop: 2,
                          color: "#64748B",
                          fontSize: 12,
                          fontWeight: 760,
                          lineHeight: 1.2,
                        }}
                      >
                        Controlled handover material, QR downloads, and the full capability bank.
                      </span>
                    ) : null}
                  </span>
                </span>
                <span aria-hidden="true" style={appGuideDisclosureChevron()}>
                  {">"}
                </span>
              </StableDisclosureSummary>

              <div
                data-my-gmfn-setup-pack-body="true"
                style={{
                  padding: isCompact ? "0 13px 13px" : "0 15px 15px",
                  display: "grid",
                  gap: 12,
                }}
              >
                <div
                  style={{
                    color: "#07172C",
                    fontSize: isCompact ? 18 : 22,
                    fontWeight: 1000,
                    lineHeight: 1.08,
                  }}
                >
                  Full bank stays behind the setup pack
                </div>
                <div
                  style={{
                    color: "#64748B",
                    fontSize: isCompact ? 12.5 : 13.5,
                    fontWeight: 700,
                    lineHeight: 1.42,
                  }}
                >
                  The public guide shows the stable GSN Core Capabilities. The larger GSN in Real Life bank is for setup, client handover, audience selection, and controlled rollout conversations.
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: isCompact ? "1fr" : "repeat(3, minmax(0, 1fr))",
                    gap: 10,
                  }}
                >
                  {([
                    [
                      "QR download index",
                      "Scan or send the phone-friendly pack index.",
                      "https://raw.githubusercontent.com/chumanwafor216-svg/gmfn-mvp/main/docs/community-setup-pack/GSN_COMMUNITY_SETUP_QR_DOWNLOAD_INDEX_2026-09-14.pdf",
                      "my-gmfn.setup-pack.qr-download-index",
                    ],
                    [
                      "Core capability source",
                      "Use the stable core set for public and app-facing explanation.",
                      "https://raw.githubusercontent.com/chumanwafor216-svg/gmfn-mvp/main/docs/community-setup-pack/GSN_CORE_CAPABILITY_SET_2026-09-14.pdf",
                      "my-gmfn.setup-pack.core-capability-source",
                    ],
                    [
                      "Full capability bank",
                      "Open only for setup teams and people who need the deeper 44-module map.",
                      "https://raw.githubusercontent.com/chumanwafor216-svg/gmfn-mvp/main/docs/gsn-user-guide/real-life-capability-bank/GSN_IN_REAL_LIFE_MASTER_CAPABILITY_BANK.pdf",
                      "my-gmfn.setup-pack.full-capability-bank",
                    ],
                  ] as const).map(([label, description, href, debugId]) => (
                    <StableCtaLink
                      key={label}
                      to={href}
                      kind="secondary"
                      debugId={debugId}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        ...innerCard(),
                        display: "grid",
                        gap: 8,
                        textDecoration: "none",
                        minHeight: 122,
                      }}
                    >
                      <span style={sectionLabel()}>{label}</span>
                      <span
                        style={{
                          color: "#10253B",
                          fontSize: isCompact ? 13 : 13.5,
                          fontWeight: 820,
                          lineHeight: 1.38,
                        }}
                      >
                        {description}
                      </span>
                      <span
                        style={{
                          color: "#76591D",
                          fontSize: 12,
                          fontWeight: 1000,
                        }}
                      >
                        Open pack
                      </span>
                    </StableCtaLink>
                  ))}
                </div>

                <div style={helperText()}>
                  Boundary: these links depend on the repository or public mirror being reachable. Do not send the full bank to ordinary members when a smaller audience copy is enough.
                </div>
              </div>
            </details>
          </section>
          <section
            data-my-gmfn-major-domains-shell="collapsed"
            style={appGuidePanel(isCompact)}
          >
            <details style={appGuideDisclosureShell()}>
              <StableDisclosureSummary
                debugId="my-gmfn.profile.major-domains"
                stableHeight={isCompact ? 64 : 70}
                style={appGuideDisclosureSummary(isCompact)}
              >
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 10,
                    minWidth: 0,
                  }}
                >
                  <span style={appGuideMiniIconBubble()}>
                    <GsnLegacyIcon name="home" size={26} decorative />
                  </span>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: "block" }}>Major Domains</span>
                    {!isCompact ? (
                      <span
                        style={{
                          display: "block",
                          marginTop: 2,
                          color: "#64748B",
                          fontSize: 12,
                          fontWeight: 760,
                          lineHeight: 1.2,
                        }}
                      >
                        Open the app areas that carry identity, trade, finance, support, and trust.
                      </span>
                    ) : null}
                  </span>
                </span>
                <span aria-hidden="true" style={appGuideDisclosureChevron()}>
                  {">"}
                </span>
              </StableDisclosureSummary>

              <div data-my-gmfn-major-domains-body="true" style={appGuideDisclosureBody(isCompact)}>
            <div
              style={{
                color: "#07172C",
                fontSize: isCompact ? 21 : 27,
                fontWeight: 1000,
                lineHeight: 1.1,
              }}
            >
              {isAppRoute
                ? "Where You See These In The App"
                : "How To Move Into The Live Product"}
            </div>

            <div
              style={{
                marginTop: 8,
                color: "#64748B",
                fontSize: isCompact ? 13 : 14,
                fontWeight: 700,
                lineHeight: 1.45,
              }}
            >
              {isAppRoute
                ? "Different pages carry different parts of the system."
                : "Choose the page that matches where you are now."}
            </div>

            {isAppRoute ? (
              <div style={{ marginTop: 18, display: "grid", gap: 12 }}>
                <NextActionGuide
                  compact={isCompact}
                  defaultOpen={false}
                  storageKey="gmfn.my-gsn.guided-actions.v1"
                  eyebrow="Guided next step"
                  title="What do you want GSN to help you do?"
                  intro="Choose a supported action. GSN can explain it, show the first useful step, or open the existing permitted workflow. Guidance alone never publishes or spends."
                  placeholder="Try: advertise my item, open my Shop, check a request..."
                  items={appGuidedActionItems}
                  resolveSelection={(item) => ({
                    title: item.label,
                    detail: item.detail,
                    firstStep:
                      item.id === "prepare-spotlight"
                        ? "Confirm the selected community and Shop, then choose an existing product or use the explicit Post item workflow. Your Spotlight draft remains subject to the existing preparation and review checks."
                        : item.detail,
                    continueLabel: `Open ${item.label}`,
                    continueTone: item.tone,
                  })}
                  onSelect={(item) => {
                    if (!item.to) return;
                    window.location.assign(item.to);
                  }}
                />
                {appGuideRoutes.map((item) => (
                  <StableCtaLink
                    key={item.label}
                    to={item.to}
                    kind={item.active ? "primary" : "secondary"}
                    debugId={item.debugId}
                    style={{
                      ...routeTile(Boolean(item.active)),
                      minHeight: isCompact ? 76 : 92,
                      padding: isCompact ? 12 : 14,
                      gap: isCompact ? 11 : 14,
                    }}
                  >
                    <span style={appGuideIconBox(Boolean(item.active), isCompact)}>
                      <GsnLegacyIcon
                        name={item.icon}
                        size={isCompact ? 38 : 44}
                        decorative
                      />
                    </span>
                    <span
                      style={{
                        flex: 1,
                        minWidth: 0,
                        textAlign: "left",
                      }}
                    >
                      <span
                        style={{
                          display: "block",
                          color: "#07172C",
                          fontSize: isCompact ? 13.8 : 15,
                          fontWeight: 1000,
                          lineHeight: 1.2,
                        }}
                      >
                        {item.label}
                      </span>
                      <span
                        style={{
                          display: "block",
                          marginTop: 5,
                          color: "#64748B",
                          fontSize: isCompact ? 11.8 : 12.5,
                          fontWeight: 700,
                          lineHeight: 1.38,
                        }}
                      >
                        {item.detail}
                      </span>
                    </span>
                    <span
                      aria-hidden="true"
                      style={{
                        color: item.active ? "#C99B3B" : "#A7B0BE",
                        fontSize: 22,
                        fontWeight: 900,
                        lineHeight: 1,
                      }}
                    >
                      {">"}
                    </span>
                  </StableCtaLink>
                ))}
              </div>
            ) : (
              <div style={{ marginTop: 16 }}>
                <NextActionGuide
                  compact={isCompact}
                  defaultOpen
                  eyebrow="Public next step"
                  title="Which public door should you use next?"
                  intro="Choose the page that matches where you are: broad orientation, community entry, or reopening your protected member work."
                  items={publicGuideEntryItems}
                  onSelect={(item) => {
                    if (!item.to) return;
                    window.location.assign(item.to);
                  }}
                />
              </div>
            )}

            <details
              data-my-gmfn-page-guide="collapsed"
              style={{
                marginTop: 14,
                borderRadius: 18,
                border: "1px solid rgba(214,170,69,0.18)",
                background:
                  "linear-gradient(180deg, rgba(255,249,232,0.90) 0%, rgba(255,253,246,0.98) 100%)",
                overflow: "hidden",
              }}
            >
              <StableDisclosureSummary
                debugId="my-gmfn.profile.page-guide"
                stableHeight={isCompact ? 56 : 60}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  padding: isCompact ? "11px 13px" : "12px 15px",
                  color: "#07172C",
                  fontSize: isCompact ? 13.5 : 14,
                  fontWeight: 1000,
                  background: "transparent",
                }}
              >
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 9,
                    minWidth: 0,
                  }}
                >
                  <span style={appGuideMiniIconBubble()}>
                    <GsnLegacyIcon name="document" size={24} decorative />
                  </span>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: "block" }}>Page Guide</span>
                    {!isCompact ? (
                      <span
                        style={{
                          display: "block",
                          marginTop: 2,
                          color: "#64748B",
                          fontSize: 12,
                          fontWeight: 760,
                          lineHeight: 1.2,
                        }}
                      >
                        Open only if you need help reading this guide.
                      </span>
                    ) : null}
                  </span>
                </span>
                <span aria-hidden="true" style={appGuideDisclosureChevron()}>
                  {">"}
                </span>
              </StableDisclosureSummary>

              <div style={{ padding: isCompact ? "0 13px 13px" : "0 15px 15px", display: "grid", gap: 12 }}>
                  {[
                  "Read the real-world decision.",
                  "Check the GSN evidence path.",
                  "Open the page that creates or reviews evidence.",
                ].map((step, index) => (
                  <div
                    key={step}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "32px minmax(0, 1fr)",
                      gap: 12,
                      alignItems: "center",
                      color: "#243247",
                      fontSize: isCompact ? 13 : 14,
                      fontWeight: 850,
                    }}
                  >
                    <span style={appGuideNumber()}>{index + 1}</span>
                    {step}
                  </div>
                ))}
              </div>
            </details>
              </div>
            </details>
          </section>
        </>
      ) : activeTab === "settings" || !isCompact ? (
        <>
          <section data-my-gsn-settings-editor="true" style={pageCard()}>
            {!isCompact ? (
              <div data-my-gsn-settings-intro="desktop-only">
                <div style={sectionLabel()}>Device preferences and account name</div>
                <div style={{ marginTop: 10, ...helperText(), maxWidth: 860 }}>
                  These reading preferences are saved on this device and may not follow you to another phone. Your display name saves to your GSN account.
                </div>
              </div>
            ) : null}

            <div
              style={{
                marginTop: isCompact ? 0 : 16,
                display: "grid",
                gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1.05fr) 320px",
                gap: 16,
                alignItems: "start",
              }}
            >
              <div style={{ display: "grid", gap: 14 }}>
                <div style={innerCard()}>
                  <div style={sectionLabel()}>Profile display name</div>

                  <div
                    data-my-gsn-profile-name-help={isCompact ? "compact" : "full"}
                    style={{ marginTop: 8, ...helperText() }}
                  >
                    {isCompact
                      ? "The name people see across GSN."
                      : "This is the name GSN should show on account, Admin Tools, TrustSlip, and profile surfaces instead of your login identifier."}
                  </div>

                  <div style={{ marginTop: 12 }}>
                    <input
                      value={profileDisplayName}
                      onChange={(e) => setProfileDisplayName(e.target.value)}
                      placeholder="Name or street name people know you by"
                      style={selectStyle()}
                    />
                  </div>

                  <div style={{ marginTop: 12 }}>
                    <PrimaryButton
                      onClick={() => void saveProfileName()}
                      busy={profileSaving}
                      busyLabel="Saving..."
                      disabled={profileSaving}
                      debugId="my-gmfn.profile-name.save"
                    >
                      Save Display Name
                    </PrimaryButton>
                  </div>
                </div>

                <div
                  id="public-professional-profile"
                  data-my-gsn-public-professional-profile="opt-in"
                  style={innerCard()}
                >
                  <div style={sectionLabel()}>Public professional profile</div>
                  <div style={{ marginTop: 8, ...helperText() }}>
                    Add only the short professional details you want people opening your shared GSN ID to see. Your phone, email, named communities, and private evidence stay hidden.
                  </div>
                  <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
                    <input
                      value={professionalHeadline}
                      onChange={(event) => setProfessionalHeadline(event.target.value)}
                      maxLength={120}
                      placeholder="Professional headline, role, or service"
                      aria-label="Professional headline"
                      style={selectStyle()}
                    />
                    <textarea
                      value={professionalSummary}
                      onChange={(event) => setProfessionalSummary(event.target.value)}
                      maxLength={500}
                      rows={4}
                      placeholder="A short professional introduction"
                      aria-label="Professional summary"
                      style={{ ...selectStyle(), resize: "vertical", minHeight: 110 }}
                    />
                    <label style={checkboxRow()}>
                      <input
                        type="checkbox"
                        checked={publicProfessionalProfileEnabled}
                        onChange={(event) =>
                          setPublicProfessionalProfileEnabled(event.target.checked)
                        }
                      />
                      <span>
                        <strong>Show this profile from my shared GSN ID</strong>
                        <span style={{ display: "block", marginTop: 3, color: "#64748B", fontSize: 12 }}>
                          Off by default. Turn it on only when these details are ready for public viewing.
                        </span>
                      </span>
                    </label>
                  </div>
                  <div style={{ marginTop: 12 }}>
                    <PrimaryButton
                      onClick={() => void saveProfessionalProfile()}
                      busy={professionalProfileSaving}
                      busyLabel="Saving..."
                      disabled={professionalProfileSaving}
                      debugId="my-gmfn.public-professional-profile.save"
                    >
                      Save Public Profile
                    </PrimaryButton>
                  </div>
                </div>

                <div id="member-capabilities" data-my-gsn-member-capabilities="true" style={innerCard()}>
                  <div style={sectionLabel()}>What do you do?</div>
                  <div style={{ marginTop: 8, ...helperText() }}>
                    Tell GSN what you make, sell, or provide. A shop is not required. Add recurring needs only if they are useful to you.
                  </div>
                  <div style={{ marginTop: 14 }}>
                    <MemberCommerceProfileCard
                      clanId={selectedClanId || undefined}
                      compact={isCompact}
                    />
                  </div>
                </div>

                <div style={innerCard()}>
                  <div style={sectionLabel()}>Notification reading mode</div>

                  {!isCompact ? (
                    <div data-my-gsn-reading-mode-help="desktop-only" style={{ marginTop: 8, ...helperText() }}>
                      Choose whether the inbox and related pages should feel shorter or fuller.
                    </div>
                  ) : null}

                  <div style={{ marginTop: 12 }}>
                    <select
                      value={settings.notificationsMode}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          notificationsMode: e.target.value as SettingsState["notificationsMode"],
                        }))
                      }
                      style={selectStyle()}
                    >
                      <option value="summary">Summary</option>
                      <option value="detailed">Detailed</option>
                    </select>
                  </div>

                  <div style={{ marginTop: 16, display: "grid", gap: 12 }}>
                    <label style={checkboxRow()}>
                      <input
                        type="checkbox"
                        checked={settings.unreadFirst}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            unreadFirst: e.target.checked,
                          }))
                        }
                      />
                      <span data-my-gsn-unread-label={isCompact ? "compact" : "full"}>
                        {isCompact
                          ? "Show unread items first"
                          : "Put unread items first so the most unread work rises to the top."}
                      </span>
                    </label>

                    <label style={checkboxRow()}>
                      <input
                        type="checkbox"
                        checked={settings.openActionsDirectly}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            openActionsDirectly: e.target.checked,
                          }))
                        }
                      />
                      <span data-my-gsn-direct-action-label={isCompact ? "compact" : "full"}>
                        {isCompact
                          ? "Open the destination directly"
                          : "Open the destination page directly from the primary action instead of reviewing it here first."}
                      </span>
                    </label>
                    <label style={checkboxRow()}>
                      <input
                        type="checkbox"
                        checked={settings.whatsappAlertsEnabled}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            whatsappAlertsEnabled: e.target.checked,
                          }))
                        }
                      />
                      <span data-my-gsn-whatsapp-alerts-label={isCompact ? "compact" : "full"}>
                        {isCompact
                          ? "WhatsApp GSN alerts"
                          : "Send a WhatsApp alert if an important DemandBox or accepted General Chat notification is still unread after a short delay. Requires a verified phone number."}
                      </span>
                    </label>
                    <label style={checkboxRow()}>
                      <input
                        type="checkbox"
                        checked={settings.demandOpportunityAlertsEnabled}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            demandOpportunityAlertsEnabled: e.target.checked,
                          }))
                        }
                      />
                      <span data-my-gsn-demand-opportunity-alerts-label={isCompact ? "compact" : "full"}>
                        {isCompact
                          ? "Notify me about work I offer"
                          : "Notify me when someone needs what I offer. This is separate from being available to work."}
                      </span>
                    </label>
                  </div>

                  <div style={{ marginTop: 18 }}>
                    <div style={sectionLabel()}>Tone preset</div>
                    {!isCompact ? (
                      <div data-my-gsn-tone-help="desktop-only" style={{ marginTop: 8, ...helperText() }}>
                        Choose how the guidance language should sound.
                      </div>
                    ) : null}

                    <div style={{ marginTop: 12 }}>
                      <select
                        value={settings.tonePreset}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            tonePreset: e.target.value as SettingsState["tonePreset"],
                          }))
                        }
                        style={selectStyle()}
                      >
                        <option value="balanced-default">Balanced default</option>
                        <option value="cooperative-warm">Cooperative warm</option>
                        <option value="enterprise-green">Enterprise direct</option>
                      </select>
                    </div>
                  </div>

                  <div
                    style={{
                      marginTop: 18,
                      display: "flex",
                      gap: 10,
                      flexWrap: "wrap",
                    }}
                  >
                    <PrimaryButton
                      onClick={() => void saveSettings()}
                      busy={saving}
                      busyLabel="Saving..."
                      debugId="my-gmfn.settings.save"
                    >
                      Save Preferences
                    </PrimaryButton>

                    <SecondaryButton
                      onClick={resetSettings}
                      debugId="my-gmfn.settings.reset"
                    >
                      Reset Preferences
                    </SecondaryButton>
                  </div>
                </div>
              </div>

              {!isCompact ? (
              <div data-my-gsn-current-reading="desktop-summary" style={softCard()}>
                <div style={sectionLabel()}>Current reading</div>

                <div style={{ marginTop: 10, display: "grid", gap: 10 }}>
                  <div style={innerCard()}>
                    <div style={sectionLabel()}>Notification mode</div>
                    <div
                      style={{
                        marginTop: 8,
                        color: "#F8FBFF",
                        fontWeight: 900,
                        fontSize: 16,
                      }}
                    >
                      {settings.notificationsMode === "detailed"
                        ? "Detailed"
                        : "Summary"}
                    </div>
                  </div>

                  <div style={innerCard()}>
                    <div style={sectionLabel()}>Unread ordering</div>
                    <div
                      style={{
                        marginTop: 8,
                        color: "#F8FBFF",
                        fontWeight: 900,
                        fontSize: 16,
                      }}
                    >
                      {settings.unreadFirst ? "Unread first" : "Latest first"}
                    </div>
                  </div>

                  <div style={innerCard()}>
                    <div style={sectionLabel()}>Primary action style</div>
                    <div
                      style={{
                        marginTop: 8,
                        color: "#F8FBFF",
                        fontWeight: 900,
                        fontSize: 16,
                      }}
                    >
                      {settings.openActionsDirectly ? "Open directly" : "Review first"}
                    </div>
                  </div>

                  <div style={innerCard()}>
                    <div style={sectionLabel()}>Tone</div>
                    <div
                      style={{
                        marginTop: 8,
                        color: "#F8FBFF",
                        fontWeight: 900,
                        fontSize: 16,
                      }}
                    >
                      {settings.tonePreset === "cooperative-warm"
                        ? "Cooperative warm"
                        : settings.tonePreset === "enterprise-green"
                        ? "Enterprise direct"
                        : "Balanced default"}
                    </div>
                  </div>
                </div>
              </div>
              ) : null}
            </div>
          </section>

          <Suspense fallback={null}>
            <CompanionSettingsPanel compact={isCompact} />
          </Suspense>
        </>
      ) : null}
    </div>
  );
}
