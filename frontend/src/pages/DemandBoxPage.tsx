import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import PageTopNav from "../components/PageTopNav";
import DemandResponsePanel from "../components/DemandResponsePanel";
import PostPurchaseSupplyCompanionModal from "../components/PostPurchaseSupplyCompanionModal";
import DemandHistoryCard from "../components/DemandHistoryCard";
import SocialPublicationControls, { type SocialPublicationSource } from "../components/SocialPublicationControls";
import SimpleCommunityInviteCard from "../components/SimpleCommunityInviteCard";
import ProtectedVoiceNotePlayer from "../components/ProtectedVoiceNotePlayer";
import ProtectedDemandMedia from "../components/ProtectedDemandMedia";
import UnifiedVoiceTextComposer from "../components/UnifiedVoiceTextComposer";
import GsnFaintWatermarkField from "../components/GsnFaintWatermarkField";
import { GsnLegacyIcon, type GsnIconName } from "../components/GsnLegacyIcon";
import {
  PrimaryButton,
  SecondaryButton,
  StableCtaLink,
  StableDisclosureSummary,
  SubtleButton,
} from "../components/StableButton";
import {
  institutionalInnerCard,
  institutionalPageCard,
  institutionalSoftCard,
} from "../lib/institutionalSurface";
import {
  createDemandMediaAttachment,
  createDemandSupplyPurchaseIntention,
  createMarketplaceRequest,
  createMarketplaceVoiceRequest,
  createMarketplaceRequestRelayRun,
  getDemandSupplyMatches,
  getDemandSupplySellerContact,
  getDemandResponseUnreadSummary,
  getMarketplaceRelayPolicy,
  getMarketplaceRequestRelayCandidates,
  getCurrentClan,
  getMe,
  getSelectedClanId,
  listMyClans,
  listMyCommunityDomains,
  listMarketplaceRequests,
  listProtectedTrades,
  repostMarketplaceRequest,
  recordMarketplaceAttentionEvent,
  listClanMembers,
  selectClan,
  setSelectedClanId as persistSelectedClanId,
  safeCopy,
  setMarketplaceRequestRelayConsent,
  updateMarketplaceRequestStatus,
  updateMarketplaceRelayPolicy,
  type MarketplaceRelayPolicy,
  type DemandSupplyMatchItem,
  type DemandSupplySellerContactResponse,
} from "../lib/api";
import { resolveProfileImageUrl } from "../lib/profileImage";
import { resolveCtaTarget, type CtaIntent } from "../lib/ctaTargets";
import { buildGsnSnapshotPaper } from "../lib/gsnSnapshotPaper";
import {
  communityDomainFeatureIsOff,
  communityDomainFeatureModeFromPayload,
  communityDomainFeatureOffMessage,
} from "../lib/communityDomainFeaturePolicy";
import { revealElementWithoutJump } from "../lib/mobileRevealStability";
import {
  clearPublicDiscoveryDemandDraft,
  readPublicDiscoveryDemandDraft,
} from "../lib/publicBuyerContinuation";
import {
  buildWhatsAppChatUrl,
  normalizeWhatsAppRecipient,
} from "../lib/whatsappLinks";
import { getContextualEvidencePosture } from "../lib/trustBandLanguage";
import demandBoxOpportunityHero from "../assets/dashboard/demand-box-opportunity-hero-v2.webp";

const CommunityNoticeModal = lazy(
  () => import("../components/CommunityNoticeModal")
);

type DemandRow = {
  id?: number;
  user_id?: number | string | null;
  title?: string | null;
  description?: string | null;
  category?: string | null;
  urgency?: string | null;
  area?: string | null;
  whatsapp_number?: string | null;
  payment_mode?: string | null;
  allow_trust_credit?: boolean;
  external_publication_authorized?: boolean;
  relay_consent_granted?: boolean;
  relay_consent_version?: number;
  relay_consent_scope?: string | null;
  status?: string | null;
  created_at?: string | null;
  expires_at?: string | null;
  requester_display_name?: string | null;
  requester_name?: string | null;
  requester_nickname?: string | null;
  requester_gmfn_id?: string | null;
  requester_email?: string | null;
  requester_profile_image_url?: string | null;
  requester_trust_score?: number | null;
  requester_trust_band?: string | null;
  is_mine?: boolean;
  mine?: boolean;
  clan_name?: string | null;
  marketplace_name?: string | null;
  source?: string | null;
  source_label?: string | null;
  need_type?: string | null;
  queue_keys?: string[] | null;
  mentioned_handles?: string[] | null;
  mentioned_member_count?: number | null;
  is_tagged_for_me?: boolean | null;
  routing_status?: string | null;
  routing_hint?: string | null;
  visibility_scope?: string | null;
  reposted_from_request_id?: number | null;
  audio_attachment_id?: number | null;
  audio_duration_seconds?: number | null;
  audio_deleted_at?: string | null;
  product_context?: {
    product_id: number;
    shop_id: number;
    product_title: string;
    shop_name: string;
    listed_price?: string | null;
    currency?: string | null;
    shop_path?: string | null;
  } | null;
  commercial_intent?: {
    intent_type: "buy_now" | "book_now" | "request_quote" | "notify_me";
    quantity: number;
    fulfilment_method: "collection" | "delivery" | "on_request";
    origin_source: "shop" | "spotlight" | "vault" | "demand_box" | "business_demand";
    status: string;
    unit_price?: string | null;
    currency?: string | null;
  } | null;
  media_attachments?: Array<{
    id: number;
    kind: string;
    url: string;
    original_filename?: string | null;
    mime_type?: string | null;
    byte_size?: number | null;
    duration_seconds?: number | null;
    created_by_user_id: number;
    created_at: string;
  }>;
};

type NoticeTone = "success" | "error";
type DemandMatchState = {
  loading: boolean;
  loaded: boolean;
  count: number;
  matches: DemandSupplyMatchItem[];
  error?: string | null;
};
type DemandSellerHandoffState = DemandSupplySellerContactResponse & {
  shopPath: string;
};
type DemandMatchPurchaseDraft = {
  demandId: number;
  productId: number;
  shopId: number;
  intentType: "buy_now" | "request_quote";
  quantity: number;
  fulfilmentMethod: "collection" | "delivery" | "on_request";
  clientRequestId: string;
};

type DemandPaperScope = "owner" | "community";
type DemandNoticeExpiryPolicy = "standard" | "urgent" | "event" | "pinned";
type DemandQueueLane = "open" | "tagged" | "for_me" | "mine" | "ask_community" | "urgent" | "categories";
type DemandTagMember = { userId: number; gsnId: string; label: string; role: string };
type DemandVisibilityScope = "community_visible" | "protected_target";

const DEMAND_BOX_PAGE_SIZE = 200;
const DEMAND_VISIBILITY_COMMUNITY: DemandVisibilityScope = "community_visible";
const DEMAND_VISIBILITY_PROTECTED: DemandVisibilityScope = "protected_target";
const DEMAND_CATEGORY_CHOICES: Array<{
  value: string;
  label: string;
  title: string;
  icon: GsnIconName;
}> = [
  { value: "Transport", label: "Transport", title: "Transport needed", icon: "navigation" },
  { value: "Repairs", label: "Repairs", title: "Repair help needed", icon: "briefcase" },
  { value: "Food", label: "Food", title: "Food needed", icon: "cart" },
  { value: "Books", label: "Books", title: "Books needed", icon: "document" },
  { value: "Housing", label: "Housing", title: "Housing needed", icon: "home" },
  { value: "Personal care", label: "Personal care", title: "Personal care needed", icon: "user" },
  { value: "Home services", label: "Home services", title: "Home service needed", icon: "home" },
  { value: "Work & business", label: "Work & business", title: "Work or business help needed", icon: "briefcase" },
  { value: "General", label: "Other need", title: "Help needed", icon: "megaphone" },
];

function demandClientKey(prefix: string): string {
  const random =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}-${random}`;
}

function demandCategoryChoice(value: unknown) {
  const normalized = safeStr(value).toLowerCase();
  return (
    DEMAND_CATEGORY_CHOICES.find(
      (choice) => choice.value.toLowerCase() === normalized
    ) || DEMAND_CATEGORY_CHOICES[DEMAND_CATEGORY_CHOICES.length - 1]
  );
}

function demandInitials(value: unknown): string {
  const parts = safeStr(value).split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "M";
}

function safeStr(x: any): string {
  return String(x ?? "").trim();
}

function positiveNumber(value: any): number {
  const n = Number(value || 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function firstTruthy(...values: any[]): string {
  for (const value of values) {
    const text = safeStr(value);
    if (text) return text;
  }
  return "";
}

function rowsOf<T = any>(input: any): T[] {
  if (Array.isArray(input)) return input as T[];
  if (Array.isArray(input?.items)) return input.items as T[];
  if (Array.isArray(input?.data?.items)) return input.data.items as T[];
  if (Array.isArray(input?.results)) return input.results as T[];
  if (Array.isArray(input?.rows)) return input.rows as T[];
  return [];
}

function pageCard(bg = "#FFFFFF"): React.CSSProperties {
  return {
    ...institutionalPageCard(bg),
    border: "1px solid rgba(20,52,83,0.24)",
    padding: 20,
    boxShadow:
      "0 30px 62px rgba(7,20,36,0.14), 0 10px 22px rgba(8,40,72,0.08), inset 0 1px 0 rgba(255,255,255,0.88), inset 0 -14px 28px rgba(18,52,86,0.06)",
  };
}

function softCard(bg = "#F8FBFF"): React.CSSProperties {
  return {
    ...institutionalSoftCard(bg),
    border: "1px solid rgba(20,52,83,0.20)",
  };
}

function innerCard(bg = "#FFFFFF"): React.CSSProperties {
  return {
    ...institutionalInnerCard(bg),
    border: "1px solid rgba(20,52,83,0.18)",
  };
}

function detailsShell(): React.CSSProperties {
  return {
    borderRadius: 18,
    border: "1px solid rgba(13,95,168,0.12)",
    background: "linear-gradient(180deg, #FFFFFF 0%, #FBFDFF 100%)",
    boxShadow:
      "0 14px 28px rgba(7,24,39,0.06), inset 0 1px 0 rgba(255,255,255,0.88)",
    overflow: "hidden",
  };
}

function detailsSummary(): React.CSSProperties {
  return {
    padding: "16px 18px",
    fontWeight: 900,
    color: "#0B1F33",
    fontSize: 16,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  };
}

function inputStyle(): React.CSSProperties {
  return {
    width: "100%",
    minHeight: 44,
    borderRadius: 14,
    border: "1px solid rgba(13,95,168,0.11)",
    background: "linear-gradient(180deg, #FFFFFF 0%, #FCFEFF 100%)",
    padding: "11px 12px",
    fontSize: 14,
    color: "#0B1F33",
    outline: "none",
    boxSizing: "border-box",
    boxShadow:
      "inset 0 1px 0 rgba(255,255,255,0.92), 0 8px 18px rgba(15,23,42,0.025)",
  };
}

function textAreaStyle(): React.CSSProperties {
  return {
    ...inputStyle(),
    minHeight: 82,
    resize: "vertical" as const,
    lineHeight: 1.6,
  };
}

function sectionLabel(): React.CSSProperties {
  return {
    fontSize: 12,
    color: "#4E6680",
    fontWeight: 900,
    letterSpacing: 0.55,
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
      ? "linear-gradient(180deg, rgba(11,99,209,0.14) 0%, rgba(11,99,209,0.08) 100%)"
      : "linear-gradient(180deg, rgba(100,116,139,0.12) 0%, rgba(100,116,139,0.08) 100%)",
    color: primary ? "#0B63D1" : "#31506D",
    fontSize: 12,
    fontWeight: 900,
    whiteSpace: "normal",
    border: primary
      ? "1px solid rgba(11,99,209,0.14)"
      : "1px solid rgba(148,163,184,0.14)",
    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.72)",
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

function purchaseContinuationStageLabel(value: unknown): string {
  const labels: Record<string, string> = {
    purchase_requested: "Purchase request open",
    draft: "Seller preparing terms",
    awaiting_buyer_acceptance: "Waiting for buyer acceptance",
    amendment_requested: "Changes requested",
    agreed: "Terms agreed; payment not yet confirmed",
    payment_instructed: "Seller payment instructions available",
    payment_claimed: "Buyer reported payment",
    payment_under_review: "Payment report under seller review",
    payment_received: "Seller acknowledged receipt",
    credit_risk_accepted: "Seller accepted release-before-payment risk",
    release_pending: "Fulfilment release requested",
    released: "Seller recorded fulfilment release",
    received: "Buyer confirmed receipt",
    not_received: "Buyer reported not received",
    disputed: "Dispute open",
    closed: "Transaction closed",
    cancelled: "Transaction cancelled",
  };
  const key = safeStr(value).toLowerCase();
  return labels[key] || "Existing transaction open";
}

function purchaseContinuationFulfilmentLabel(value: unknown): string {
  const key = safeStr(value).toLowerCase();
  if (key === "collection") return "Collection";
  if (key === "delivery") return "Delivery";
  return "To be agreed";
}

function demandBrandShell(): React.CSSProperties {
  return {
    borderRadius: 26,
    border: "1px solid rgba(148,163,184,0.18)",
    background:
      "radial-gradient(circle at top left, rgba(11,99,209,0.35) 0%, rgba(11,99,209,0.00) 30%), linear-gradient(180deg, #08111F 0%, #0B1F33 54%, #102A43 100%)",
    padding: 20,
    boxShadow:
      "0 22px 48px rgba(2,12,27,0.24), inset 0 1px 0 rgba(255,255,255,0.10)",
    overflow: "hidden",
  };
}

function demandHumanHeroShell(isCompact: boolean): React.CSSProperties {
  return {
    ...demandBrandShell(),
    minHeight: isCompact ? 222 : 250,
    padding: isCompact ? 18 : 24,
    display: "flex",
    alignItems: "flex-end",
    backgroundImage: isCompact
      ? `linear-gradient(90deg, rgba(3,17,31,0.96) 0%, rgba(3,17,31,0.78) 52%, rgba(3,17,31,0.10) 100%), linear-gradient(0deg, rgba(3,17,31,0.74) 0%, rgba(3,17,31,0.02) 72%), url("${demandBoxOpportunityHero}")`
      : `linear-gradient(90deg, rgba(3,17,31,0.97) 0%, rgba(3,17,31,0.78) 44%, rgba(3,17,31,0.08) 78%), url("${demandBoxOpportunityHero}")`,
    backgroundPosition: isCompact ? "58% center" : "center right",
    backgroundSize: "cover",
    backgroundRepeat: "no-repeat",
  };
}

function communityChoiceStyle(active: boolean): React.CSSProperties {
  return {
    height: 58,
    minHeight: 58,
    maxHeight: 58,
    justifyContent: "space-between",
    textAlign: "left",
    borderRadius: 16,
    padding: "0 13px",
    lineHeight: 1.24,
    border: active ? "1px solid rgba(11,99,209,0.24)" : undefined,
    background: active
      ? "linear-gradient(180deg, #FFFFFF 0%, #E7EFFA 100%)"
      : undefined,
    color: active ? "#123055" : undefined,
    fontWeight: active ? 900 : undefined,
    overflow: "hidden",
    overflowAnchor: "none",
    transition: "none",
  };
}

function demandActionRowStyle(
  isCompact: boolean,
  height = 54,
  minColumn = 156,
  marginTop = 0
): React.CSSProperties {
  return {
    marginTop,
    display: "grid",
    gridTemplateColumns: isCompact
      ? "1fr"
      : `repeat(auto-fit, minmax(${minColumn}px, 1fr))`,
    gridAutoRows: `${height}px`,
    gap: 10,
    alignItems: "stretch",
    justifyContent: "stretch",
    minHeight: height,
    overflowAnchor: "none",
    transition: "none",
  };
}

function demandActionStyle(height = 54): React.CSSProperties {
  return {
    width: "100%",
    height,
    minHeight: height,
    maxHeight: height,
    padding: "0 13px",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: 900,
    lineHeight: 1.16,
    textAlign: "center",
    whiteSpace: "nowrap",
    overflow: "hidden",
    overflowWrap: "normal",
    wordBreak: "normal",
    hyphens: "none",
    textOverflow: "ellipsis",
    flexShrink: 0,
    overflowAnchor: "none",
    transition: "none",
  };
}

function demandCreateCardStyle(isCompact: boolean): React.CSSProperties {
  return {
    ...pageCard(
      "radial-gradient(circle at 8% 2%, rgba(111,216,255,0.22) 0%, rgba(111,216,255,0) 28%), radial-gradient(circle at 96% 24%, rgba(190,105,255,0.14) 0%, rgba(190,105,255,0) 30%), linear-gradient(180deg, rgba(255,255,255,0.998) 0%, rgba(239,246,255,0.994) 100%)"
    ),
    padding: isCompact ? 10 : 24,
    width: "100%",
    minWidth: 0,
    maxWidth: "100%",
    boxSizing: "border-box",
    position: "relative",
    isolation: "isolate",
    overflow: "hidden",
    borderRadius: isCompact ? 22 : 32,
    border: "2px solid rgba(112,217,255,0.88)",
    boxShadow:
      "0 0 0 2px rgba(255,255,255,0.72) inset, 0 0 24px rgba(25,207,255,0.68), 0 0 52px rgba(121,61,255,0.46), 0 28px 62px rgba(0,8,28,0.48)",
  };
}

function demandCreateHeroStyle(isCompact: boolean): React.CSSProperties {
  return {
    position: "relative",
    zIndex: 1,
    minHeight: isCompact ? 68 : 108,
    padding: isCompact ? "0 2px 6px" : "10px 10px 16px",
    borderRadius: isCompact ? 22 : 26,
    border: "none",
    background: "transparent",
    boxShadow: "none",
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    alignItems: "start",
    overflow: "hidden",
  };
}

function demandCreateShellStyle(isCompact: boolean): React.CSSProperties {
  return {
    maxWidth: isCompact ? "none" : 1180,
    margin: isCompact ? "0 -16px -40px" : "0 auto",
    padding: isCompact ? "18px 16px 54px" : "24px",
    paddingBottom: isCompact ? 54 : 56,
    minHeight: isCompact ? "calc(100dvh - 84px)" : undefined,
    display: "grid",
    gap: isCompact ? 16 : 18,
    background:
      "radial-gradient(circle at 100% 26%, rgba(229,34,255,0.78) 0%, rgba(139,35,255,0.30) 12%, rgba(139,35,255,0) 31%), radial-gradient(circle at 0% 44%, rgba(0,214,255,0.68) 0%, rgba(0,128,255,0.28) 16%, rgba(0,128,255,0) 35%), linear-gradient(145deg, #03111F 0%, #062D62 46%, #15035D 100%)",
    boxShadow: isCompact ? "inset 0 18px 38px rgba(0,0,0,0.32)" : undefined,
  };
}

function demandCreateInputStyle(): React.CSSProperties {
  return {
    ...inputStyle(),
    minHeight: 58,
    borderRadius: 18,
    border: "1px solid rgba(79,139,211,0.24)",
    padding: "14px 16px",
    fontSize: 16,
    color: "#0B1F33",
    background: "linear-gradient(180deg, #FFFFFF 0%, #F8FBFF 100%)",
    boxShadow:
      "0 10px 22px rgba(22,76,132,0.11), inset 0 1px 0 rgba(255,255,255,0.96)",
  };
}

function demandCreateFieldLabel(label: string): React.ReactElement {
  return (
    <span
      data-gsn-demand-field-label="text-only"
      style={{
        display: "inline-flex",
        alignItems: "center",
        ...sectionLabel(),
        color: "#172B49",
        fontSize: 13,
      }}
    >
      <span>{label}</span>
    </span>
  );
}

function demandVisibilityChoiceStyle(active: boolean): React.CSSProperties {
  return {
    ...demandActionStyle(58),
    borderRadius: 18,
    border: active
      ? "2px solid rgba(32,184,241,0.78)"
      : "1px solid rgba(20,52,83,0.16)",
    background: active
      ? "linear-gradient(180deg, #FFFFFF 0%, #D7EDFF 100%)"
      : "linear-gradient(180deg, #FFFFFF 0%, #F5F8FC 100%)",
    color: active ? "#0B4FA8" : "#243E57",
    boxShadow: active
      ? "0 10px 22px rgba(11,99,209,0.18), 0 0 14px rgba(31,203,255,0.18), inset 0 1px 0 rgba(255,255,255,0.96)"
      : "0 8px 18px rgba(7,24,39,0.06), inset 0 1px 0 rgba(255,255,255,0.90)",
  };
}

function demandDockStyle(columnCount: number): React.CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
    gap: 6,
    alignItems: "stretch",
  };
}

function demandDockButtonStyle(
  tone: "success" | "danger" | "neutral" = "neutral"
): React.CSSProperties {
  const toneStyle =
    tone === "success"
      ? {
          color: "#125B2A",
          border: "1px solid rgba(34,197,94,0.20)",
          background: "linear-gradient(180deg, #F2FFF4 0%, #E3F9E8 100%)",
        }
      : tone === "danger"
        ? {
            color: "#991B1B",
            border: "1px solid rgba(239,68,68,0.18)",
            background: "linear-gradient(180deg, #FFF9F9 0%, #FDEBEC 100%)",
          }
        : {
            color: "#0B1F33",
            border: "1px solid rgba(148,163,184,0.20)",
            background: "linear-gradient(180deg, #FFFFFF 0%, #F4F7FB 100%)",
          };

  return {
    ...toneStyle,
    width: "100%",
    minWidth: 0,
    height: 82,
    minHeight: 82,
    maxHeight: 82,
    padding: "7px 3px",
    borderRadius: 16,
    fontSize: 10,
    fontWeight: 900,
    lineHeight: 1.08,
    whiteSpace: "normal",
    overflow: "hidden",
    boxShadow: "0 8px 18px rgba(15,23,42,0.07), inset 0 1px 0 rgba(255,255,255,0.88)",
  };
}

function demandDockIconText(
  name: GsnIconName,
  label: React.ReactNode
): React.ReactElement {
  return (
    <span
      style={{
        display: "grid",
        justifyItems: "center",
        alignContent: "center",
        gap: 4,
        width: "100%",
        minWidth: 0,
      }}
    >
      <GsnLegacyIcon name={name} size={25} />
      <span style={{ minWidth: 0, whiteSpace: "normal" }}>{label}</span>
    </span>
  );
}

function demandDisplayTitle(row: DemandRow): string {
  const title = firstTruthy(row?.title, "Need");
  return title ? `${title.charAt(0).toUpperCase()}${title.slice(1)}` : "Need";
}

function demandStatusLabel(row: DemandRow): string {
  const status = safeStr(row?.status).toLowerCase();
  if (!status || status === "open") return "Open request";
  return `${status.charAt(0).toUpperCase()}${status.slice(1)} request`;
}

function demandIconText(
  name: GsnIconName,
  label: React.ReactNode,
  size = 22
): React.ReactElement {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        minWidth: 0,
        maxWidth: "100%",
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
      }}
    >
      <GsnLegacyIcon
        name={name}
        size={size}
        style={{ flex: "0 0 auto" }}
      />
      <span
        style={{
          minWidth: 0,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {label}
      </span>
    </span>
  );
}

function demandEmptyStateIcon(name: GsnIconName): React.ReactElement {
  return (
    <GsnLegacyIcon
      name={name}
      size={42}
      style={{
        flex: "0 0 auto",
        filter: "drop-shadow(0 12px 18px rgba(8,32,54,0.12))",
      }}
    />
  );
}

function demandHeroActionRowStyle(isCompact: boolean): React.CSSProperties {
  return {
    marginTop: isCompact ? 14 : 18,
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gridAutoRows: isCompact ? "52px" : "54px",
    gap: 10,
    alignItems: "stretch",
    overflowAnchor: "none",
    transition: "none",
  };
}

function demandHeroPrimaryActionStyle(isCompact: boolean): React.CSSProperties {
  return {
    ...demandActionStyle(isCompact ? 52 : 54),
  };
}

function recordCard(): React.CSSProperties {
  return {
    ...innerCard("#FCFEFF"),
    border: "1px solid rgba(11,99,209,0.11)",
    boxShadow:
      "0 14px 28px rgba(15,23,42,0.055), inset 0 1px 0 rgba(255,255,255,0.84)",
  };
}

function helperText(): React.CSSProperties {
  return {
    color: "#466078",
    fontSize: 14,
    lineHeight: 1.75,
  };
}

function urgencyLabel(value?: string | null): string {
  const v = safeStr(value).toLowerCase();
  if (v === "high") return "Urgent";
  if (v === "low") return "Low pressure";
  return "Normal";
}

function isUrgentDemand(row: DemandRow): boolean {
  if (queueKeysOf(row).includes("urgent")) return true;
  if (safeStr(row?.urgency).toLowerCase() === "high") return true;

  const expiresAt = safeStr(row?.expires_at);
  if (!expiresAt) return false;

  const time = new Date(expiresAt).getTime();
  if (!Number.isFinite(time)) return false;

  const hoursLeft = (time - Date.now()) / 3600000;
  return hoursLeft > 0 && hoursLeft <= 24;
}

function categoryLabel(row: DemandRow): string {
  return firstTruthy(row?.need_type, row?.category, row?.area, "General");
}

function queueKeysOf(row: DemandRow): string[] {
  return Array.isArray(row?.queue_keys)
    ? row.queue_keys.map((key) => safeStr(key).toLowerCase()).filter(Boolean)
    : [];
}

function mentionedHandlesOf(row: DemandRow): string[] {
  return Array.isArray(row?.mentioned_handles)
    ? row.mentioned_handles.map(safeStr).filter(Boolean).slice(0, 3)
    : [];
}

function isDemandQuotaError(value: any): boolean {
  return safeStr(value?.message || value)
    .toLowerCase()
    .includes("active demandbox requests");
}

function isTaggedForMe(row: DemandRow): boolean {
  return row?.is_tagged_for_me === true || queueKeysOf(row).includes("tagged_for_me");
}
function demandVisibilityScope(row: DemandRow): DemandVisibilityScope {
  const raw = safeStr(row?.visibility_scope).toLowerCase().replace(/[-\s]+/g, "_");
  if (raw === DEMAND_VISIBILITY_PROTECTED || queueKeysOf(row).includes("protected_target")) {
    return DEMAND_VISIBILITY_PROTECTED;
  }
  return DEMAND_VISIBILITY_COMMUNITY;
}

function isProtectedTargetDemand(row: DemandRow): boolean {
  return demandVisibilityScope(row) === DEMAND_VISIBILITY_PROTECTED;
}

function routingLabel(row: DemandRow): string {
  const status = safeStr(row?.routing_status).toLowerCase();
  if (isProtectedTargetDemand(row) && isTaggedForMe(row)) return "Private for you";
  if (isProtectedTargetDemand(row)) return "Private target";
  if (isTaggedForMe(row)) return "Tagged for you";
  if (status === "protected_member_targeted") return "Private target";
  if (status === "member_tagged") return "Tagged member";
  if (mentionedHandlesOf(row).length > 0) return "Handle typed";
  if (isAskCommunityDemand(row)) return "Ask lane";
  return "Community queue";
}

function isAskCommunityDemand(row: DemandRow): boolean {
  const queueKeys = queueKeysOf(row);
  const source = safeStr(row?.source).toLowerCase();
  const category = safeStr(row?.category).toLowerCase();
  const description = safeStr(row?.description).toLowerCase();
  return (
    queueKeys.includes("ask_community") ||
    source === "ask_community" ||
    category === "community ask" ||
    category === "ask community" ||
    description.includes("community ask posted through demandbox")
  );
}

function uniqueDemandRows(rows: DemandRow[]): DemandRow[] {
  const seen = new Set<string>();
  const out: DemandRow[] = [];

  for (const row of rows) {
    const key =
      safeStr(row?.id) ||
      [row?.title, row?.created_at, row?.requester_gmfn_id]
        .map(safeStr)
        .join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }

  return out;
}
function safeDateTime(x: any): string {
  const raw = safeStr(x);
  if (!raw) return "";
  const d = new Date(raw);
  if (!Number.isFinite(d.getTime())) return raw;
  return d.toLocaleString();
}

function safeDate(x: any): string {
  const raw = safeStr(x);
  if (!raw) return "";
  const d = new Date(raw);
  if (!Number.isFinite(d.getTime())) return raw;
  return d.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function communityName(currentClan: any, selectedClanId: number): string {
  return (
    firstTruthy(
      currentClan?.marketplace_name,
      currentClan?.name,
      currentClan?.display_name,
      currentClan?.title
    ) || (selectedClanId ? `Community ${selectedClanId}` : "No community selected")
  );
}

function marketplaceCommunityName(name: string): string {
  const cleanName = safeStr(name).trim();
  if (!cleanName) return "Marketplace";
  return /\bmarketplace$/i.test(cleanName)
    ? cleanName
    : `${cleanName} Marketplace`;
}

function requesterTrustPostureLabel(row?: DemandRow | null): string {
  const band = safeStr(row?.requester_trust_band);
  if (!band) return "";

  const label = getContextualEvidencePosture(null, band).shortLabel;

  return label && label !== "Not shown" ? label : "";
}

function normalizeGsnMention(value: string): string {
  const handle = safeStr(value)
    .replace(/^@+/, "")
    .split(/\s+/)[0]
    .replace(/[^A-Za-z0-9_.-]/g, "");

  return handle ? `@${handle}` : "";
}

function normalizeDemandTagMember(raw: any): DemandTagMember | null {
  const userId = positiveNumber(raw?.user_id || raw?.userId || raw?.id);
  const gsnId = safeStr(raw?.gmfn_id || raw?.gsn_id || raw?.gmfnId || raw?.gsnId).toUpperCase();
  if (!gsnId) return null;

  return {
    userId,
    gsnId,
    label: firstTruthy(raw?.display_name, raw?.name, gsnId),
    role: firstTruthy(raw?.role, raw?.membership_role),
  };
}
function demandTaggedHandleLine(targetHandle: string): string {
  const mention = normalizeGsnMention(targetHandle);
  return mention ? `Tagged GSN handle: ${mention}.` : "";
}

function buildDemandDescription(
  description: string,
  responseEvidence: string,
  targetHandle: string
): string | undefined {
  const body = safeStr(description);
  const evidence = safeStr(responseEvidence);
  const taggedHandle = demandTaggedHandleLine(targetHandle);
  const parts = body ? [body] : [];

  if (taggedHandle) {
    parts.push(taggedHandle);
  }

  if (evidence) {
    parts.push(`Response evidence expected: ${evidence}.`);
  }

  return parts.join("\n\n") || undefined;
}

function demandTitleFromAskCommunity(body: string): string {
  const text = safeStr(body);
  if (text.length <= 170) return text;
  return `${text.slice(0, 167).trim()}...`;
}

function demandExpiryHoursFromAskCommunity(options?: {
  expiry_policy?: DemandNoticeExpiryPolicy;
  expires_at?: string;
}): number {
  const explicitExpiry = safeStr(options?.expires_at);
  if (explicitExpiry) {
    const expiresAt = new Date(explicitExpiry).getTime();
    const now = Date.now();
    if (Number.isFinite(expiresAt) && expiresAt > now) {
      return Math.min(168, Math.max(1, Math.ceil((expiresAt - now) / 3600000)));
    }
  }

  if (options?.expiry_policy === "urgent") return 48;
  if (options?.expiry_policy === "pinned") return 168;
  return 72;
}

function buildAskCommunityDemandDescription(
  body: string,
  targetHandle: string,
  options?: {
    full_body?: string | null;
    attachment_url?: string | null;
    attachment_label?: string | null;
    attachment_kind?: "link" | "video" | "poster" | "document" | null;
  }
): string {
  const parts = [
    "Community Ask posted through DemandBox. Responses should stay in DemandBox or the requester's approved private contact path, not on the Community Bulletin.",
  ];
  const fullBody = safeStr(options?.full_body);
  if (fullBody && fullBody !== safeStr(body)) {
    parts.push(fullBody);
  }

  const taggedHandle = demandTaggedHandleLine(targetHandle);
  if (taggedHandle) {
    parts.push(taggedHandle);
  }

  const attachmentUrl = safeStr(options?.attachment_url);
  if (attachmentUrl) {
    const attachmentLabel = firstTruthy(options?.attachment_label, options?.attachment_kind, "attachment");
    parts.push(`Attachment: ${attachmentLabel} - ${attachmentUrl}`);
  }

  return parts.join("\n\n");
}

function demandContactMessage(row: DemandRow, currentCommunityName: string): string {
  return [
    `Hello ${requesterName(row)}.`,
    `I saw your GSN DemandBox request: ${firstTruthy(row?.title, "Community demand request")}.`,
    `Community: ${currentCommunityName}.`,
  ].join("\n");
}

function demandReadyWhatsAppRecipient(row: DemandRow): string {
  const raw = safeStr(row?.whatsapp_number);
  if (!raw) return "";

  const lower = raw.toLowerCase();
  if (lower.includes("@") || lower.includes(".local")) return "";

  const normalized = normalizeWhatsAppRecipient(raw);
  if (normalized.length < 8) return "";

  return normalized;
}

function demandHasReadyWhatsApp(row: DemandRow): boolean {
  return Boolean(demandReadyWhatsAppRecipient(row));
}

function reliableDemandMatches(matchState: DemandMatchState | null): DemandSupplyMatchItem[] {
  if (!matchState?.matches?.length) return [];
  return matchState.matches.filter((match) =>
    Array.isArray(match?.reason_codes) && match.reason_codes.includes("RELEVANCE_RELIABLE")
  );
}

function uniqueDemandShopMatches(matches: DemandSupplyMatchItem[]): DemandSupplyMatchItem[] {
  const seenShopKeys = new Set<string>();
  return matches.filter((match) => {
    const shopId = positiveNumber(match.shop_id);
    const shopName = safeStr(match.shop_name).toLowerCase();
    const shopKey = shopId
      ? `shop:${shopId}`
      : shopName
        ? `name:${shopName}`
        : `product:${positiveNumber(match.product_id)}`;
    if (seenShopKeys.has(shopKey)) return false;
    seenShopKeys.add(shopKey);
    return true;
  });
}

function demandMatchStateForRow(
  state: Record<string, DemandMatchState>,
  row: DemandRow
): DemandMatchState | null {
  const rowId = positiveNumber(row?.id);
  if (!rowId) return null;
  return state[String(rowId)] || null;
}
function requesterName(row: DemandRow): string {
  return (
    firstTruthy(
      row?.requester_display_name,
      row?.requester_name,
      row?.requester_nickname,
      row?.requester_gmfn_id
    ) || "Member"
  );
}

function DemandSenderIdentity({
  row,
  dark = false,
  prominent = false,
}: {
  row: DemandRow;
  dark?: boolean;
  prominent?: boolean;
}) {
  const name = requesterName(row);
  const imageUrl = resolveProfileImageUrl(row?.requester_profile_image_url);
  const portraitSize = prominent ? 54 : 38;
  return (
    <div
      data-gsn-demand-sender-identity="true"
      style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}
    >
      {imageUrl ? (
        <img
          src={imageUrl}
          alt=""
          style={{
            width: portraitSize,
            height: portraitSize,
            borderRadius: 999,
            objectFit: "cover",
            border: dark
              ? "2px solid rgba(255,255,255,0.78)"
              : "2px solid rgba(13,95,168,0.16)",
          }}
        />
      ) : (
        <span
          aria-hidden="true"
          style={{
            width: portraitSize,
            height: portraitSize,
            borderRadius: 999,
            display: "grid",
            placeItems: "center",
            color: dark ? "#FFFFFF" : "#0B4FA8",
            background: dark ? "rgba(255,255,255,0.18)" : "#DCEBFA",
            border: dark
              ? "1px solid rgba(255,255,255,0.34)"
              : "1px solid rgba(13,95,168,0.12)",
            fontSize: prominent ? 15 : 12,
            fontWeight: 950,
          }}
        >
          {demandInitials(name)}
        </span>
      )}
      <div style={{ minWidth: 0 }}>
        <div
          style={{
            color: dark ? "#FFFFFF" : "#0B1F33",
            fontSize: prominent ? 14 : 13,
            fontWeight: 950,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {name}
        </div>
        {safeStr(row?.requester_gmfn_id) ? (
          <div
            style={{
              marginTop: 2,
              color: dark ? "rgba(255,255,255,0.78)" : "#64748B",
              fontSize: 10,
              fontWeight: 800,
            }}
          >
            {safeStr(row?.requester_gmfn_id)}
          </div>
        ) : null}
      </div>
    </div>
  );
}
function isMineRow(row: DemandRow, me: any): boolean {
  if (row?.is_mine === true || row?.mine === true) return true;

  const myUserId = positiveNumber(me?.id || me?.user_id || me?.userId);
  const rowUserId = positiveNumber(row?.user_id);
  if (myUserId && rowUserId && myUserId === rowUserId) return true;

  const myGmfnId = safeStr(me?.gmfn_id).toUpperCase();
  const rowGmfnId = safeStr(row?.requester_gmfn_id).toUpperCase();

  if (myGmfnId && rowGmfnId && myGmfnId === rowGmfnId) return true;

  return false;
}
function routeTarget(
  intent: CtaIntent,
  communityId: number,
  debugId: string,
  extra: { hash?: string } = {}
): string {
  return String(resolveCtaTarget(intent, { communityId, debugId, ...extra }).to);
}

function appendRouteQueryParam(to: string, key: string, value: string): string {
  const [baseAndQuery, hash = ""] = to.split("#");
  const separator = baseAndQuery.includes("?") ? "&" : "?";
  const query = `${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
  return `${baseAndQuery}${separator}${query}${hash ? `#${hash}` : ""}`;
}

export default function DemandBoxPage() {
  const location = useLocation();
  const [purchaseCompanionDismissed, setPurchaseCompanionDismissed] = useState(false);
  const [settledPurchaseCompanion, setSettledPurchaseCompanion] = useState<{
    demandId: number;
    productId: number;
    productTitle: string;
    clanId: number;
    demandArea?: string | null;
  } | null>(null);
  const purchaseCompanion = useMemo(() => {
    if (!location.state || typeof location.state !== "object") return null;
    const raw = (location.state as any).purchaseCompanion;
    const demandId = positiveNumber(raw?.demandId);
    const productId = positiveNumber(raw?.productId);
    const clanId = positiveNumber(raw?.clanId);
    const shopId = positiveNumber(raw?.shopId);
    if (!demandId || !productId || !clanId || !safeStr(raw?.productTitle)) return null;
    return {
      demandId,
      productId,
      clanId,
      shopId,
      demandArea: safeStr(raw?.demandArea) || null,
      productTitle: safeStr(raw.productTitle),
    };
  }, [location.state]);
  useEffect(() => {
    setPurchaseCompanionDismissed(false);
    setSettledPurchaseCompanion(null);
  }, [purchaseCompanion?.demandId, purchaseCompanion?.productId, purchaseCompanion?.clanId]);
  useEffect(() => {
    let active = true;
    const companion = purchaseCompanion;
    if (!companion) return () => { active = false; };
    const sessionKey = `gsn:post-purchase-companion:${companion.demandId}:${companion.productId}:${companion.clanId}`;
    try {
      if (window.sessionStorage.getItem(sessionKey) === "shown") {
        return () => { active = false; };
      }
    } catch {
    }

    const checkSettlement = async () => {
      try {
        const [trades, me] = await Promise.all([
          listProtectedTrades({ limit: 50 }),
          getMe(),
        ]);
        const currentUserId = positiveNumber(me?.id);
        const settled = trades.find(
          (trade) => {
            const mutuallyConfirmed =
              String(trade.derived_outcome_state || "").trim().toUpperCase() ===
              "MUTUALLY_CONFIRMED";
            return (
              mutuallyConfirmed &&
              trade.is_financially_settled === true &&
              Number(trade.buyer_user_id || 0) === currentUserId &&
              Number(trade.meta?.source_demand_id || 0) === companion.demandId &&
              Number(trade.product_id || 0) === companion.productId &&
              (!companion.shopId || Number(trade.shop_id || 0) === companion.shopId)
            );
          }
        );
        if (!active || !settled) return;
        setSettledPurchaseCompanion({
          demandId: companion.demandId,
          productId: companion.productId,
          productTitle: companion.productTitle,
          clanId: companion.clanId,
          demandArea: companion.demandArea,
        });
      } catch {
      }
    };

    void checkSettlement();
    const timer = window.setInterval(() => void checkSettlement(), 2000);
    const timeout = window.setTimeout(() => window.clearInterval(timer), 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.clearTimeout(timeout);
    };
  }, [purchaseCompanion]);
  const purchaseContinuation = useMemo(() => {
    if (!location.state || typeof location.state !== "object") return null;
    const raw = (location.state as any).purchaseContinuation;
    const quantity = positiveNumber(raw?.quantity);
    if (!raw || !quantity) return null;
    return {
      productTitle: safeStr(raw.productTitle) || "Shop product",
      quantity,
      fulfilmentMethod: purchaseContinuationFulfilmentLabel(
        raw.fulfilmentMethod
      ),
      currentStage: purchaseContinuationStageLabel(raw.currentStage),
      originSource: safeStr(raw.originSource).toLowerCase(),
    };
  }, [location.state]);
  const routeSelectedClanId = useMemo(() => {
    const query = new URLSearchParams(location.search);
    return positiveNumber(
      query.get("clan_id") ||
        query.get("community") ||
        query.get("community_id")
    );
  }, [location.search]);
  const [selectedClanId, setSelectedClanIdState] = useState<number>(() =>
    routeSelectedClanId || Number(getSelectedClanId() || 0)
  );
  const routes = useMemo(
    () => ({
      dashboard: routeTarget("dashboard", selectedClanId, "demand-box.nav.dashboard"),
      community: routeTarget("communityHome", selectedClanId, "demand-box.open-community"),
      marketplace: routeTarget("marketplace", selectedClanId, "demand-box.return"),
      askCommunity: appendRouteQueryParam(
        routeTarget("demandBox", selectedClanId, "demand-box.ask-community"),
        "mode",
        "ask_community"
      ),
    }),
    [selectedClanId]
  );

  const [isCompact, setIsCompact] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.innerWidth <= 980;
  });

  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ tone: NoticeTone; text: string } | null>(
    null
  );

  const [me, setMe] = useState<any>(null);
  const [currentClan, setCurrentClan] = useState<any>(null);
  const [communities, setCommunities] = useState<any[]>([]);
  const [communityDomainPolicyPayload, setCommunityDomainPolicyPayload] =
    useState<any>(null);
  const [myOpenRows, setMyOpenRows] = useState<DemandRow[]>([]);
  const [myClosedRows, setMyClosedRows] = useState<DemandRow[]>([]);
  const [visibleRows, setVisibleRows] = useState<DemandRow[]>([]);
  const [visibleRowsRawLoaded, setVisibleRowsRawLoaded] = useState(0);
  const [hasMoreVisibleRows, setHasMoreVisibleRows] = useState(false);
  const [loadingMoreVisibleRows, setLoadingMoreVisibleRows] = useState(false);
  const [tagMembers, setTagMembers] = useState<DemandTagMember[]>([]);
  const [activeQueueLane, setActiveQueueLane] = useState<DemandQueueLane>("open");
  const [demandMatchesById, setDemandMatchesById] = useState<Record<string, DemandMatchState>>({});
  const [preparingSellerContactKey, setPreparingSellerContactKey] = useState("");
  const [matchedPurchaseDraft, setMatchedPurchaseDraft] = useState<DemandMatchPurchaseDraft | null>(null);
  const [matchedPurchaseBusy, setMatchedPurchaseBusy] = useState(false);
  const [sellerContactHandoff, setSellerContactHandoff] = useState<DemandSellerHandoffState | null>(null);
  const [focusedProductContact, setFocusedProductContact] = useState<DemandSupplySellerContactResponse | null>(null);
  const [openDemandRecordKey, setOpenDemandRecordKey] = useState("");
  const [focusedConversationRequestId, setFocusedConversationRequestId] = useState(0);
  const [focusedConversationTab, setFocusedConversationTab] = useState<"conversation" | "details">("conversation");
  const [focusedTradeRequestId, setFocusedTradeRequestId] = useState(0);
  const [focusedMatchRequestId, setFocusedMatchRequestId] = useState(0);
  const [showMoreQueueRows, setShowMoreQueueRows] = useState(false);
  const [requestSearch, setRequestSearch] = useState("");
  const [unreadByRequest, setUnreadByRequest] = useState<Record<string, number>>({});

  useEffect(() => {
    setFocusedConversationRequestId(0);
    setFocusedConversationTab("conversation");
    setFocusedTradeRequestId(0);
    setFocusedMatchRequestId(0);
    setMatchedPurchaseDraft(null);
    setSellerContactHandoff(null);
    setFocusedProductContact(null);
  }, [openDemandRecordKey]);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [urgency, setUrgency] = useState("normal");
  const [area, setArea] = useState("");
  const [category, setCategory] = useState("");
  const [targetHandle, setTargetHandle] = useState("");
  const [visibilityScope, setVisibilityScope] = useState<DemandVisibilityScope>(DEMAND_VISIBILITY_COMMUNITY);
  const [expiresInHours, setExpiresInHours] = useState("72");
  const [paymentMode, setPaymentMode] = useState("");
  const [responseEvidence, setResponseEvidence] = useState("");
  const [allowTrustCredit, setAllowTrustCredit] = useState(false);
  const [allowOneHopRelay, setAllowOneHopRelay] = useState(false);
  const [voiceFile, setVoiceFile] = useState<File | null>(null);
  const [requestMediaFile, setRequestMediaFile] = useState<File | null>(null);
  const [requestMediaLink, setRequestMediaLink] = useState("");
  const [requestMediaKind, setRequestMediaKind] = useState<"image" | "video">("image");
  const [voiceRecording, setVoiceRecording] = useState(false);
  const [showSenderPhoto, setShowSenderPhoto] = useState(true);
  const [relayPolicy, setRelayPolicy] = useState<MarketplaceRelayPolicy | null>(null);
  const [savingRelayPolicy, setSavingRelayPolicy] = useState(false);
  const [updatingRelayRequestId, setUpdatingRelayRequestId] = useState(0);

  const [creating, setCreating] = useState(false);
  const [marketNeedPulseOpen, setMarketNeedPulseOpen] = useState(false);
  const [marketNeedPulsePosting, setMarketNeedPulsePosting] = useState(false);
  const [createPanelOpen, setCreatePanelOpen] = useState(false);
  const [demandDetailsOpen, setDemandDetailsOpen] = useState(false);
  const [selectingClanId, setSelectingClanId] = useState<number>(0);
  const [updatingDemandId, setUpdatingDemandId] = useState<number>(0);
  const [repostingDemandId, setRepostingDemandId] = useState<number>(0);
  const [createCommunityConfirmed, setCreateCommunityConfirmed] =
    useState(() => routeSelectedClanId > 0);
  const demandCreateRevealRef = useRef<number | null>(null);
  const demandMountedRef = useRef(true);
  const publicDiscoveryDraftAppliedRef = useRef(false);
  const demandLoadSeqRef = useRef(0);
  const demandQueueIntentAppliedRef = useRef(false);
  const demandLoadContextRef = useRef("");

  useEffect(() => {
    if (routeSelectedClanId <= 0) return;
    persistSelectedClanId(routeSelectedClanId);
    setSelectedClanIdState(routeSelectedClanId);
    setCreateCommunityConfirmed(true);
  }, [routeSelectedClanId]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    function handleResize() {
      setIsCompact(window.innerWidth <= 980);
    }

    handleResize();
    window.addEventListener("resize", handleResize);

    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    if (!notice) return;

    const timer = window.setTimeout(() => {
      setNotice(null);
    }, notice.tone === "error" ? 12000 : 2800);

    return () => window.clearTimeout(timer);
  }, [notice]);

  const loadPage = useCallback(async (clanId = selectedClanId) => {
    const effectiveClanId = Number(clanId || 0);
    const contextKey = `community:${effectiveClanId || "none"}`;
    const loadSeq = demandLoadSeqRef.current + 1;
    demandLoadSeqRef.current = loadSeq;
    demandLoadContextRef.current = contextKey;

    function isCurrentDemandLoad() {
      return (
        demandMountedRef.current &&
        demandLoadSeqRef.current === loadSeq &&
        demandLoadContextRef.current === contextKey
      );
    }

    setLoading(true);
    setCurrentClan(null);
    setCommunityDomainPolicyPayload(null);
    setLoadingMoreVisibleRows(false);
    setTagMembers([]);

    try {
      const [
        meRes,
        currentClanRes,
        clansRes,
        domainsRes,
        myRes,
        myClosedRes,
        visibleRes,
        visibleProbeRes,
        membersRes,
      ] = await Promise.all([
        getMe().catch(() => null),
        getCurrentClan().catch(() => null),
        listMyClans().catch(() => []),
        listMyCommunityDomains().catch(() => null),
        listMarketplaceRequests({
          clan_id: null,
          mine_only: true,
          status: "open",
          limit: DEMAND_BOX_PAGE_SIZE,
          offset: 0,
        }).catch(() => []),
        listMarketplaceRequests({
          clan_id: null,
          mine_only: true,
          status: "closed",
          limit: 30,
          offset: 0,
        }).catch(() => []),
        listMarketplaceRequests({
          clan_id: effectiveClanId || undefined,
          mine_only: false,
          status: "open",
          limit: DEMAND_BOX_PAGE_SIZE,
          offset: 0,
        }).catch(() => []),
        effectiveClanId
          ? listMarketplaceRequests({
              clan_id: effectiveClanId,
              mine_only: false,
              status: "open",
              limit: 1,
              offset: DEMAND_BOX_PAGE_SIZE,
            }).catch(() => [])
          : Promise.resolve([]),
        effectiveClanId
          ? listClanMembers(effectiveClanId).catch(() => ({ items: [] }))
          : Promise.resolve({ items: [] }),
      ]);

      const communityRows = rowsOf<any>(clansRes);
      const selectedCommunity =
        communityRows.find(
          (row) => Number(row?.id || row?.clan_id || 0) === effectiveClanId
        ) || currentClanRes || null;
      const myRows = rowsOf<DemandRow>(myRes);
      const myClosed = rowsOf<DemandRow>(myClosedRes);
      const visibleAll = rowsOf<DemandRow>(visibleRes);
      const visibleProbeRows = rowsOf<DemandRow>(visibleProbeRes);
      const availableTagMembers = rowsOf<any>(membersRes)
        .map(normalizeDemandTagMember)
        .filter(Boolean) as DemandTagMember[];

      const filteredVisible = visibleAll.filter(
        (row) => !isMineRow(row, meRes || null)
      );

      if (!isCurrentDemandLoad()) return;

      setMe(meRes || null);
      setCurrentClan(selectedCommunity);
      setCommunities(communityRows);
      setCommunityDomainPolicyPayload(domainsRes);
      setMyOpenRows(myRows);
      setMyClosedRows(myClosed);
      setVisibleRows(filteredVisible);
      setVisibleRowsRawLoaded(visibleAll.length);
      setHasMoreVisibleRows(visibleProbeRows.length > 0);
      setTagMembers(availableTagMembers);
    } finally {
      if (isCurrentDemandLoad()) setLoading(false);
    }
  }, [selectedClanId]);

  useEffect(() => {
    void loadPage(selectedClanId);
  }, [loadPage, selectedClanId]);

  useEffect(() => {
    if (!selectedClanId) return;

    let alive = true;
    let requestSequence = 0;

    async function refreshVisibleDemandRows() {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }

      const requestId = requestSequence + 1;
      requestSequence = requestId;
      const [myRes, visibleRes, visibleProbeRes] = await Promise.all([
        listMarketplaceRequests({
          clan_id: null,
          mine_only: true,
          status: "open",
          limit: DEMAND_BOX_PAGE_SIZE,
          offset: 0,
          fresh: true,
        }).catch(() => []),
        listMarketplaceRequests({
          clan_id: selectedClanId,
          mine_only: false,
          status: "open",
          limit: DEMAND_BOX_PAGE_SIZE,
          offset: 0,
          fresh: true,
        }).catch(() => []),
        listMarketplaceRequests({
          clan_id: selectedClanId,
          mine_only: false,
          status: "open",
          limit: 1,
          offset: DEMAND_BOX_PAGE_SIZE,
          fresh: true,
        }).catch(() => []),
      ]);

      if (!alive || requestId !== requestSequence) return;

      const visibleAll = rowsOf<DemandRow>(visibleRes);
      setMyOpenRows(rowsOf<DemandRow>(myRes));
      setVisibleRows(visibleAll.filter((row) => !isMineRow(row, me)));
      setVisibleRowsRawLoaded(visibleAll.length);
      setHasMoreVisibleRows(rowsOf<DemandRow>(visibleProbeRes).length > 0);
    }

    const refreshTimer = window.setInterval(() => {
      void refreshVisibleDemandRows();
    }, 30000);

    window.addEventListener("focus", refreshVisibleDemandRows);
    document.addEventListener("visibilitychange", refreshVisibleDemandRows);

    return () => {
      alive = false;
      window.clearInterval(refreshTimer);
      window.removeEventListener("focus", refreshVisibleDemandRows);
      document.removeEventListener("visibilitychange", refreshVisibleDemandRows);
    };
  }, [me, selectedClanId]);

  useEffect(() => {
    if (!selectedClanId) {
      setRelayPolicy(null);
      return;
    }
    void getMarketplaceRelayPolicy(selectedClanId)
      .then(setRelayPolicy)
      .catch(() => setRelayPolicy(null));
  }, [selectedClanId]);

  const showNotice = useCallback((tone: NoticeTone, text: string) => {
    setNotice({ tone, text });
  }, []);

  const refreshUnreadSummary = useCallback(async () => {
    try {
      const summary = await getDemandResponseUnreadSummary();
      const next: Record<string, number> = {};
      for (const row of summary?.requests || []) {
        const requestId = positiveNumber(row.marketplace_request_id);
        const unreadCount = positiveNumber(row.unread_count);
        if (requestId && unreadCount) next[String(requestId)] = unreadCount;
      }
      setUnreadByRequest(next);
    } catch {
      // The request list remains usable if unread reconciliation is temporarily unavailable.
    }
  }, []);

  useEffect(() => {
    void refreshUnreadSummary();
    const refresh = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      void refreshUnreadSummary();
    };
    const timer = window.setInterval(refresh, 10000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [refreshUnreadSummary]);

  const loadOlderVisibleDemandRows = useCallback(async () => {
    const effectiveClanId = Number(selectedClanId || 0);
    if (!effectiveClanId || loadingMoreVisibleRows || !hasMoreVisibleRows) return;

    setLoadingMoreVisibleRows(true);
    try {
      const nextRes = await listMarketplaceRequests({
        clan_id: effectiveClanId,
        mine_only: false,
        status: "open",
        limit: DEMAND_BOX_PAGE_SIZE,
        offset: visibleRowsRawLoaded,
      });
      const nextRawRows = rowsOf<DemandRow>(nextRes);
      const nextVisibleRows = nextRawRows.filter((row) => !isMineRow(row, me));
      const nextOffset = visibleRowsRawLoaded + nextRawRows.length;
      const nextProbeRows =
        nextRawRows.length === DEMAND_BOX_PAGE_SIZE
          ? rowsOf<DemandRow>(
              await listMarketplaceRequests({
                clan_id: effectiveClanId,
                mine_only: false,
                status: "open",
                limit: 1,
                offset: nextOffset,
              })
            )
          : [];

      setVisibleRows((currentRows) =>
        uniqueDemandRows([...currentRows, ...nextVisibleRows])
      );
      setVisibleRowsRawLoaded(nextOffset);
      setHasMoreVisibleRows(nextProbeRows.length > 0);

      if (nextRawRows.length === 0) {
        showNotice("success", "No older open requests found for this community.");
      }
    } catch (err: any) {
      showNotice(
        "error",
        safeStr(err?.message) || "Older DemandBox requests could not be loaded."
      );
    } finally {
      setLoadingMoreVisibleRows(false);
    }
  }, [
    hasMoreVisibleRows,
    loadingMoreVisibleRows,
    me,
    showNotice,
    selectedClanId,
    visibleRowsRawLoaded,
  ]);

  function openDemandWhatsAppChat(row: DemandRow) {
    const readyRecipient = demandReadyWhatsAppRecipient(row);
    const chatUrl = buildWhatsAppChatUrl(
      readyRecipient,
      demandContactMessage(row, currentCommunityName)
    );

    if (!chatUrl || typeof window === "undefined") {
      showNotice(
        "error",
        "This request does not have a ready WhatsApp contact path yet."
      );
      return;
    }

    window.open(chatUrl, "_blank", "noopener,noreferrer");
    showNotice("success", "WhatsApp chat opened for this DemandBox request.");
  }

  function buildDemandRequestPaper(
    row: DemandRow,
    scope: DemandPaperScope
  ): string {
    const rowId = Number(row?.id || 0);
    const requester =
      scope === "owner" ? memberName : requesterName(row);
    const requesterGsnId =
      scope === "owner"
        ? safeStr(me?.gmfn_id)
        : safeStr(row?.requester_gmfn_id);
    const details = [
      `Request title: ${firstTruthy(row?.title, "Community demand request")}`,
      row?.description ? `Request detail: ${safeStr(row.description)}` : "",
      row?.category ? `Category: ${safeStr(row.category)}` : "",
      isProtectedTargetDemand(row)
        ? "Visibility: protected Ask Person request, visible only to requester and matched target."
        : "Visibility: community DemandBox queue.",
      `Urgency: ${urgencyLabel(row?.urgency)}`,
      row?.area ? `Area: ${safeStr(row.area)}` : "",
      row?.payment_mode ? `Terms preference: ${safeStr(row.payment_mode)}` : "",
      row?.allow_trust_credit
        ? "Trust-credit openness is a request preference, not approval to release goods, credit, or money."
        : "",
      demandHasReadyWhatsApp(row)
        ? "Public contact path: WhatsApp contact is available from this DemandBox request."
        : "",
      requesterTrustPostureLabel(row)
        ? `General evidence posture: ${requesterTrustPostureLabel(row)}`
        : "",
      row?.status ? `Request status: ${safeStr(row.status)}` : "",
      row?.created_at ? `Created: ${safeDateTime(row.created_at)}` : "",
      row?.expires_at ? `Expires: ${safeDateTime(row.expires_at)}` : "",
      "Reader boundary: confirm identity evidence, TrustSlip context, price, availability, and fit before acting.",
      "Do not treat this request paper as release authority for goods, money, credit, or service.",
    ];

    return buildGsnSnapshotPaper({
      title: "GSN Demand Request Paper",
      purpose:
        "Keep a community demand request with its visible requester and community context.",
      reference: rowId ? `Demand #${rowId}` : requesterGsnId,
      context: [
        { label: "Requester", value: requester },
        { label: "Requester GSN ID", value: requesterGsnId },
        { label: "Community", value: currentCommunityName },
        { label: "Community ID", value: selectedClanId || "" },
        { label: "Page", value: "DemandBox" },
        { label: "Audience", value: scope === "owner" ? "request owner" : "community responder" },
      ],
      bodyLines: details,
      privacyNote:
        isProtectedTargetDemand(row)
          ? "Privacy: this is a protected targeted DemandBox request. Do not forward it as a community-visible request."
          : "Privacy: only request facts already visible on this DemandBox page are shown.",
      limitationNote:
        "Limitation: request evidence only. Not approval to release goods, credit, money, or service, not a bank guarantee, and not proof that the request was fulfilled.",
    });
  }

  async function handleCopyDemandPaper(
    row: DemandRow,
    scope: DemandPaperScope
  ) {
    const copied = await safeCopy(buildDemandRequestPaper(row, scope));
    showNotice(
      copied ? "success" : "error",
      copied
        ? "GSN demand request paper copied."
        : "Clipboard copy was blocked. Use the request details shown here."
    );
  }

  function demandPaperAction(
    row: DemandRow,
    scope: DemandPaperScope,
    debugId: string
  ): React.ReactElement {
    return (
      <SubtleButton
        onClick={() => void handleCopyDemandPaper(row, scope)}
        debugId={debugId}
        stableHeight={isCompact ? 44 : 54}
        style={isCompact ? demandActionStyle(44) : demandActionStyle(54)}
      >
        {isCompact
          ? demandIconText("copy", "Copy request", 17)
          : demandIconText("copy", "Copy paper", 20)}
      </SubtleButton>
    );
  }

  const revealDemandCreate = useCallback((attempt = 0) => {
    if (typeof document === "undefined" || typeof window === "undefined") return;

    if (demandCreateRevealRef.current !== null) {
      window.cancelAnimationFrame(demandCreateRevealRef.current);
      demandCreateRevealRef.current = null;
    }

    const target = document.getElementById("demand-box-create");
    if (!target) {
      if (attempt >= 6) return;
      demandCreateRevealRef.current = window.requestAnimationFrame(() => {
        revealDemandCreate(attempt + 1);
      });
      return;
    }

    revealElementWithoutJump(target, {
      surface: "demand-box",
      targetId: "demand-box-create",
      reason: "create-reveal",
    });

    demandCreateRevealRef.current = null;
  }, []);

  const openCreateDemandPanel = useCallback(() => {
    setCreatePanelOpen(true);

    if (typeof window === "undefined") {
      return;
    }

    demandCreateRevealRef.current = window.requestAnimationFrame(() => {
      revealDemandCreate();
    });
  }, [revealDemandCreate]);

  async function handleChooseDemandCommunity(community: any) {
    const clanId = Number(community?.id || community?.clan_id || 0);
    if (!clanId) {
      showNotice("error", "This community cannot be selected yet.");
      return;
    }

    setSelectingClanId(clanId);

    try {
      await selectClan(clanId);
      setSelectedClanIdState(clanId);
      setCurrentClan(community);
      if (isCreateMode) {
        setCreateCommunityConfirmed(true);
      }
      showNotice(
        "success",
        `${communityName(community, clanId)} selected for this demand.`
      );
    } catch (err: any) {
      showNotice(
        "error",
        safeStr(err?.message) || "Could not select that community."
      );
    } finally {
      setSelectingClanId(0);
    }
  }

  async function handleCreateDemand() {
    if (voiceRecording) {
      showNotice(
        "error",
        "Tap Stop and wait for Voice note ready before posting your need."
      );
      return;
    }
    if (!selectedClanId) {
      showNotice("error", "Select a community first before creating a demand.");
      return;
    }

    if (demandBoxFeatureOff) {
      showNotice("error", demandBoxFeatureOffText);
      return;
    }

    const selectedCategory = demandCategoryChoice(category);

    if (!safeStr(title) && !voiceFile) {
      showNotice("error", "Record a voice note or add your need.");
      return;
    }

    if (visibilityScope === DEMAND_VISIBILITY_PROTECTED && !selectedTagMember) {
      showNotice(
        "error",
        "Choose a matched GSN handle before posting a private Ask Person request."
      );
      return;
    }

    setCreating(true);

    try {
      const enteredNeed = safeStr(title).trim();
      const needLines = enteredNeed.split(/\r?\n/);
      const needHeadline = safeStr(needLines.shift()).trim();
      const needDetails = [needLines.join("\n").trim(), safeStr(description).trim()]
        .filter(Boolean)
        .join("\n");
      const payload = {
        title: needHeadline || selectedCategory.title,
        description: buildDemandDescription(needDetails, responseEvidence, targetHandle),
        category: selectedCategory.value,
        urgency: safeStr(urgency) || undefined,
        area: safeStr(area) || undefined,
        expires_in_hours: Number(expiresInHours || 0) > 0 ? Number(expiresInHours) : undefined,
        payment_mode: safeStr(paymentMode) || undefined,
        allow_trust_credit: allowTrustCredit,
        allow_one_hop_relay:
          visibilityScope === DEMAND_VISIBILITY_COMMUNITY && allowOneHopRelay,
        visibility_scope: visibilityScope,
        client_request_id: demandClientKey("demand-request"),
        show_sender_photo: Boolean(showSenderPhoto && safeStr(me?.profile_image_url)),
        clan_id: selectedClanId,
      };
      const created = voiceFile
        ? await createMarketplaceVoiceRequest(payload, voiceFile)
        : await createMarketplaceRequest(payload);
      if (publicDiscoverySource) {
        clearPublicDiscoveryDemandDraft();
      }
      let attachmentError = "";
      if (requestMediaFile || requestMediaLink.trim()) {
        try {
          await createDemandMediaAttachment("request", Number(created.id), {
            kind: requestMediaLink.trim() ? "link" : requestMediaKind,
            file: requestMediaFile,
            link: requestMediaLink.trim() || undefined,
          });
        } catch (attachmentErr: any) {
          attachmentError = safeStr(attachmentErr?.message) || "The attachment could not be added.";
        }
      }

      setActiveQueueLane("mine");
      setMyOpenRows((currentRows) => uniqueDemandRows([created, ...currentRows]));

      setTitle("");
      setDescription("");
      setUrgency("normal");
      setArea("");
      setCategory("");
      setTargetHandle("");
      setVisibilityScope(DEMAND_VISIBILITY_COMMUNITY);
      setExpiresInHours("72");
      setPaymentMode("");
      setResponseEvidence("");
      setAllowTrustCredit(false);
      setAllowOneHopRelay(false);
      setVoiceFile(null);
      setRequestMediaFile(null);
      setRequestMediaLink("");
      setShowSenderPhoto(true);
      setDemandDetailsOpen(false);

      await loadPage();
      setCreatePanelOpen(false);
      showNotice(
        attachmentError ? "error" : "success",
        attachmentError
          ? `Demand posted, but the attachment was not added: ${attachmentError}`
          : visibilityScope === DEMAND_VISIBILITY_PROTECTED
            ? "Private Ask Person request routed to the matched member."
            : `Demand posted in ${currentCommunityName}. It appears in DemandBox, not the Community Bulletin.`
      );
    } catch (err: any) {
      const errorText = safeStr(err?.message) || "Demand could not be created.";
      if (isDemandQuotaError(err)) {
        setActiveQueueLane("mine");
        await loadPage();
        showNotice(
          "error",
          `${errorText} Review Mine below and mark one fulfilled or cancel it before posting another.`
        );
      } else {
        showNotice("error", errorText);
      }
    } finally {
      setCreating(false);
    }
  }

  async function handleRepostDemand(row: DemandRow) {
    const demandId = positiveNumber(row?.id);
    if (!demandId) return;
    setRepostingDemandId(demandId);
    try {
      await repostMarketplaceRequest(
        demandId,
        demandClientKey("demand-repost")
      );
      await loadPage();
      setActiveQueueLane("mine");
      showNotice(
        "success",
        "Request posted again. Photo sharing and wider-search consent were reset."
      );
    } catch (err: any) {
      showNotice("error", safeStr(err?.message) || "Request could not be posted again.");
    } finally {
      setRepostingDemandId(0);
    }
  }

  async function handleUpdateDemandStatus(
    row: DemandRow,
    status: "fulfilled" | "cancelled"
  ) {
    const demandId = Number(row?.id || 0);
    if (!demandId) {
      showNotice("error", "This demand does not have a usable ID.");
      return;
    }

    setUpdatingDemandId(demandId);

    try {
      await updateMarketplaceRequestStatus(demandId, status);
      await loadPage();
      showNotice(
        "success",
        status === "fulfilled"
          ? "Demand marked as fulfilled."
          : "Demand cancelled."
      );
    } catch (err: any) {
      showNotice(
        "error",
        safeStr(err?.message) || "Demand status could not be updated."
      );
    } finally {
      setUpdatingDemandId(0);
    }
  }

  async function handleRelayConsent(row: DemandRow, granted: boolean) {
    const demandId = positiveNumber(row?.id);
    if (!demandId) return;
    setUpdatingRelayRequestId(demandId);
    try {
      await setMarketplaceRequestRelayConsent(demandId, granted);
      await loadPage();
      showNotice(
        "success",
        granted
          ? "One-hop relay is allowed for this request. Community policies still apply."
          : "Relay consent withdrawn. New relay serving has stopped."
      );
    } catch (err: any) {
      showNotice("error", safeStr(err?.message) || "Relay consent could not be updated.");
    } finally {
      setUpdatingRelayRequestId(0);
    }
  }

  async function handleExpandSearch(row: DemandRow) {
    const demandId = positiveNumber(row?.id);
    if (!demandId) return;
    setUpdatingRelayRequestId(demandId);
    let consentWasAdded = false;
    try {
      if (!row?.relay_consent_granted) {
        await setMarketplaceRequestRelayConsent(demandId, true);
        consentWasAdded = true;
      }
      const candidates = await getMarketplaceRequestRelayCandidates(demandId);
      if (!candidates?.has_relay_candidate) {
        await loadPage();
        showNotice(
          "error",
          "No permitted receiving community has a current bridge and plausible supply yet. " +
            "Expanded-search permission remains on for this request."
        );
        return;
      }
      await createMarketplaceRequestRelayRun(demandId);
      await loadPage();
      showNotice(
        "success",
        "Expanded search started. GSN has asked an authorised community bridge without exposing a receiving identity."
      );
    } catch (err: any) {
      if (consentWasAdded) await loadPage();
      const errorText = safeStr(err?.message);
      showNotice(
        "error",
        errorText.includes("outbound opportunity relay")
          ? "Your permission was saved, but this community has not enabled outward search. A community owner or admin must enable it first."
          : errorText || "Expanded search could not be started."
      );
    } finally {
      setUpdatingRelayRequestId(0);
    }
  }

  async function handleSaveRelayPolicy(
    outboundEnabled: boolean,
    inboundEnabled: boolean
  ) {
    if (!selectedClanId) return;
    setSavingRelayPolicy(true);
    try {
      const updated = await updateMarketplaceRelayPolicy(selectedClanId, {
        outbound_enabled: outboundEnabled,
        inbound_enabled: inboundEnabled,
      });
      setRelayPolicy(updated);
      showNotice("success", "Community relay policy recorded with a new version.");
    } catch (err: any) {
      showNotice("error", safeStr(err?.message) || "Relay policy could not be updated.");
    } finally {
      setSavingRelayPolicy(false);
    }
  }

  const currentCommunityName = useMemo(
    () => communityName(currentClan, selectedClanId),
    [currentClan, selectedClanId]
  );
  const currentMarketplaceName = useMemo(
    () => marketplaceCommunityName(currentCommunityName),
    [currentCommunityName]
  );
  const currentCommunityRole = safeStr(
    currentClan?.membership_role || currentClan?.role
  ).toLowerCase();
  const canManageRelayPolicy =
    safeStr(me?.role).toLowerCase() === "admin" ||
    ["admin", "owner", "founder"].includes(currentCommunityRole);
  const demandBoxDomainFeatureMatch = useMemo(
    () =>
      communityDomainFeatureModeFromPayload(
        communityDomainPolicyPayload,
        selectedClanId,
        "demand_box"
      ),
    [communityDomainPolicyPayload, selectedClanId]
  );
  const demandBoxFeatureOff = communityDomainFeatureIsOff(
    demandBoxDomainFeatureMatch
  );
  const demandBoxFeatureOffText = communityDomainFeatureOffMessage(
    "DemandBox",
    demandBoxDomainFeatureMatch?.domainName || currentCommunityName
  );

  const openMarketNeedPulse = useCallback(() => {
    if (!selectedClanId) {
      showNotice("error", "Select a community first before asking the community.");
      return;
    }

    if (demandBoxFeatureOff) {
      showNotice("error", demandBoxFeatureOffText);
      return;
    }

    setMarketNeedPulseOpen(true);
  }, [demandBoxFeatureOff, demandBoxFeatureOffText, selectedClanId, showNotice]);

  async function submitMarketNeedPulse(
    body: string,
    options?: {
      expiry_policy?: DemandNoticeExpiryPolicy;
      expires_at?: string;
      public_qr_enabled?: boolean;
      availability_enabled?: boolean;
      full_body?: string | null;
      attachment_url?: string | null;
      attachment_label?: string | null;
      attachment_kind?: "link" | "video" | "poster" | "document" | null;
      notice_mode?: "notice" | "market_need_pulse";
    }
  ) {
    if (!selectedClanId) {
      showNotice("error", "Select a community first before asking the community.");
      return;
    }

    if (demandBoxFeatureOff) {
      showNotice("error", demandBoxFeatureOffText);
      return;
    }

    const questionTitle = demandTitleFromAskCommunity(body);
    if (!questionTitle) {
      showNotice("error", "Add the community question first.");
      return;
    }

    setMarketNeedPulsePosting(true);
    try {
      const created = await createMarketplaceRequest({
        clan_id: selectedClanId,
        title: questionTitle,
        description: buildAskCommunityDemandDescription(body, targetHandle, options),
        category: "Community Ask",
        urgency: "medium",
        expires_in_hours: demandExpiryHoursFromAskCommunity(options),
      });
      setActiveQueueLane("ask_community");
      setMyOpenRows((currentRows) => uniqueDemandRows([created, ...currentRows]));
      setMarketNeedPulseOpen(false);
      setTargetHandle("");
      await loadPage();
      showNotice("success", "Community question posted in DemandBox.");
    } catch (err: any) {
      const errorText = safeStr(err?.message) || "Community question could not be posted in DemandBox.";
      if (isDemandQuotaError(err)) {
        setActiveQueueLane("mine");
        await loadPage();
        showNotice(
          "error",
          `${errorText} Review Mine below and mark one fulfilled or cancel it before posting another.`
        );
      } else {
        showNotice("error", errorText);
      }
      throw err;
    } finally {
      setMarketNeedPulsePosting(false);
    }
  }

  function demandContactActions(
    row: DemandRow,
    debugBase: string,
    inCompactPanel = false
  ) {
    const hasContact = demandHasReadyWhatsApp(row);
    const useDockStyle = isCompact && !inCompactPanel;
    const actionHeight = useDockStyle ? 82 : 52;
    return (
      <>
        <SecondaryButton
          onClick={() => openDemandWhatsAppChat(row)}
          debugId={`${debugBase}.whatsapp`}
          stableHeight={actionHeight}
          style={useDockStyle ? demandDockButtonStyle() : demandActionStyle(actionHeight)}
        >
          {useDockStyle
            ? demandDockIconText("phone", hasContact ? "WhatsApp" : "WhatsApp unavailable")
            : demandIconText("phone", hasContact ? "WhatsApp" : "WhatsApp unavailable", 20)}
        </SecondaryButton>
      </>
    );
  }

  function renderQueueEmptyState(
    icon: GsnIconName,
    titleText: string,
    bodyText: string
  ): React.ReactElement {
    return (
      <div
        style={{
          ...recordCard(),
          display: "flex",
          gap: 12,
          alignItems: "flex-start",
        }}
      >
        {demandEmptyStateIcon(icon)}
        <div style={{ minWidth: 0 }}>
          <div style={{ color: "#0B1F33", fontWeight: 900 }}>{titleText}</div>
          <div style={{ marginTop: 8, ...helperText() }}>{bodyText}</div>
        </div>
      </div>
    );
  }


  function trackDemandMatchAttention(
    eventType: "matches_opened" | "supply_opened",
    match: DemandSupplyMatchItem,
    demandId: number
  ) {
    void recordMarketplaceAttentionEvent({
      event_type: eventType,
      shop_id: match.shop_id,
      product_id: match.product_id,
      clan_id: match.clan_id,
      source: "demand_box_intelligence",
      source_path: `/app/demand-box?demand_id=${demandId}`,
      client_event_id: `demand-${eventType}-${demandId}-${match.product_id}`,
    }).catch(() => null);
  }

  function demandMatchSupplyPath(row: DemandRow, match: DemandSupplyMatchItem): string {
    const basePath = safeStr(match.public_shop_path) || routes.marketplace;
    if (!isMineRow(row, me)) return basePath;

    const [pathAndSearch, hash = ""] = basePath.split("#", 2);
    const [path, existingSearch = ""] = pathAndSearch.split("?", 2);
    const params = new URLSearchParams();
    new URLSearchParams(existingSearch).forEach((value, key) => params.set(key, value));
    const clanId = positiveNumber(match.clan_id);
    const demandId = positiveNumber(row?.id || match.demand_id);
    const productId = positiveNumber(match.product_id);
    const shopId = positiveNumber(match.shop_id);
    if (clanId) params.set("community", String(clanId));
    if (demandId) params.set("source_demand_id", String(demandId));
    if (productId) params.set("source_match_product_id", String(productId));
    if (shopId) params.set("source_match_shop_id", String(shopId));
    params.set("trade_source", "demand_supply_match");
    const reasonCodes = Array.isArray(match.reason_codes)
      ? match.reason_codes.filter(Boolean).join(",")
      : "";
    if (reasonCodes) params.set("source_match_reason_codes", reasonCodes);
    const query = params.toString();
    return `${path}${query ? `?${query}` : ""}${hash ? `#${hash}` : ""}`;
  }


  function openMatchedPurchase(row: DemandRow, match: DemandSupplyMatchItem) {
    const demandId = positiveNumber(row?.id || match.demand_id);
    const productId = positiveNumber(match.product_id);
    const shopId = positiveNumber(match.shop_id);
    if (!demandId || !productId || !shopId || !isMineRow(row, me)) {
      showNotice("error", "Only the requester can confirm this matched Shop product.");
      return;
    }
    const intentType = safeStr(match.listed_price) ? "buy_now" : "request_quote";
    setMatchedPurchaseDraft((current) =>
      current &&
      current.demandId === demandId &&
      current.productId === productId &&
      current.shopId === shopId &&
      current.intentType === intentType
        ? current
        : {
            demandId,
            productId,
            shopId,
            intentType,
            quantity: 1,
            fulfilmentMethod: intentType === "request_quote" ? "on_request" : "collection",
            clientRequestId: demandClientKey(`demand-match-purchase-${demandId}`),
          }
    );
    setSellerContactHandoff(null);
  }

  function updateMatchedPurchaseDraft(
    update: Partial<Pick<DemandMatchPurchaseDraft, "quantity" | "fulfilmentMethod">>
  ) {
    setMatchedPurchaseDraft((current) => (current ? { ...current, ...update } : current));
  }

  async function submitMatchedPurchase(row: DemandRow, match: DemandSupplyMatchItem) {
    const draft = matchedPurchaseDraft;
    const demandId = positiveNumber(row?.id || match.demand_id);
    const productId = positiveNumber(match.product_id);
    const shopId = positiveNumber(match.shop_id);
    if (
      !draft ||
      matchedPurchaseBusy ||
      !isMineRow(row, me) ||
      draft.demandId !== demandId ||
      draft.productId !== productId ||
      draft.shopId !== shopId
    ) {
      showNotice("error", "GSN could not revalidate this match. Close the check and open it again.");
      return;
    }

    setMatchedPurchaseBusy(true);
    try {
      const created = await createDemandSupplyPurchaseIntention(demandId, productId, {
        shop_id: shopId,
        client_request_id: draft.clientRequestId,
        intent_type: draft.intentType,
        quantity: draft.quantity,
        fulfilment_method: draft.fulfilmentMethod,
      });
      setMatchedPurchaseDraft(null);
      setFocusedProductContact(null);
      setSellerContactHandoff(null);
      await loadPage(selectedClanId);
      setFocusedMatchRequestId(0);
      focusProductConversation(demandId, false);
      showNotice(
        "success",
        created.purchase_continuation?.reused_existing
          ? "Your saved purchase request is open. New selections did not replace its terms."
          : "Purchase request recorded. Continue privately with the seller."
      );
    } catch (error: any) {
      showNotice(
        "error",
        `${safeStr(error?.message) || "GSN could not record this purchase request right now."} Your choices are still here; try again.`
      );
    } finally {
      setMatchedPurchaseBusy(false);
    }
  }
  async function askMatchedSeller(row: DemandRow, match: DemandSupplyMatchItem, shopPath: string) {
    const demandId = positiveNumber(row?.id || match.demand_id);
    const productId = positiveNumber(match.product_id);
    const shopId = positiveNumber(match.shop_id);
    if (!demandId || !productId || !shopId || !isMineRow(row, me)) {
      showNotice("error", "Only the requester can contact a matched seller from this request.");
      return;
    }

    const contactKey = `${demandId}:${productId}:${shopId}`;
    if (preparingSellerContactKey) return;
    if (
      sellerContactHandoff?.demand_id === demandId &&
      sellerContactHandoff?.product_id === productId &&
      sellerContactHandoff?.shop_id === shopId
    ) {
      setSellerContactHandoff(null);
      return;
    }

    setMatchedPurchaseDraft(null);
    setPreparingSellerContactKey(contactKey);
    try {
      const contact = await getDemandSupplySellerContact(demandId, productId, {
        shop_id: shopId,
      });
      setFocusedProductContact(null);
      setFocusedConversationRequestId(0);
      setFocusedTradeRequestId(0);
      setSellerContactHandoff({ ...contact, shopPath });
    } catch (error: any) {
      showNotice(
        "error",
        String(error?.message || "This seller contact could not be prepared safely.")
      );
    } finally {
      setPreparingSellerContactKey("");
    }
  }

  function focusProductConversation(demandId: number, openTradeRecords: boolean) {
    setSellerContactHandoff(null);
    setFocusedMatchRequestId(0);
    setFocusedTradeRequestId(openTradeRecords ? demandId : 0);
    setFocusedConversationRequestId(demandId);
    if (typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        const target = document.querySelector<HTMLElement>(`[data-gsn-demand-conversation-request-id="${demandId}"]`);
        if (target) {
          revealElementWithoutJump(target, {
            surface: "demand-box",
            targetId: `conversation-${demandId}`,
            reason: "seller-conversation-open",
          });
        }
      });
    }
  }

  async function openProductConversation(row: DemandRow, openTradeRecords: boolean) {
    const demandId = positiveNumber(row?.id);
    const productId = positiveNumber(row?.product_context?.product_id);
    const shopId = positiveNumber(row?.product_context?.shop_id);
    if (!demandId || !productId || !shopId || !isMineRow(row, me)) {
      showNotice("error", "Only the requester can open this seller conversation.");
      return;
    }

    if (
      focusedProductContact?.demand_id === demandId &&
      focusedProductContact?.product_id === productId &&
      focusedProductContact?.shop_id === shopId
    ) {
      focusProductConversation(demandId, openTradeRecords);
      return;
    }

    const contactKey = `${demandId}:${productId}:${shopId}`;
    if (preparingSellerContactKey) return;
    setMatchedPurchaseDraft(null);
    setPreparingSellerContactKey(contactKey);
    try {
      const contact = await getDemandSupplySellerContact(demandId, productId, {
        shop_id: shopId,
      });
      setFocusedProductContact(contact);
      focusProductConversation(demandId, openTradeRecords);
    } catch (error: any) {
      showNotice(
        "error",
        String(error?.message || "This seller conversation could not be prepared safely.")
      );
    } finally {
      setPreparingSellerContactKey("");
    }
  }

  function openMatchedSellerWhatsApp(contact: DemandSellerHandoffState) {
    const chatUrl = buildWhatsAppChatUrl(contact.whatsapp_number, contact.prepared_message);
    if (!contact.contact_available || !chatUrl || typeof window === "undefined") {
      showNotice("error", "This seller has not authorised WhatsApp contact for this listing.");
      return;
    }
    window.open(chatUrl, "_blank", "noopener,noreferrer");
    showNotice("success", "WhatsApp opened as an alternative. No message was sent by GSN.");
  }
  function renderDemandMatchPanel(
    row: DemandRow,
    matchState: DemandMatchState | null,
    debugBase: string
  ): React.ReactNode {
    const rowId = positiveNumber(row?.id);
    const reliableMatches = reliableDemandMatches(matchState);
    if (!rowId || !matchState?.loaded || reliableMatches.length <= 0) {
      return null;
    }

    const shownMatches = uniqueDemandShopMatches(reliableMatches).slice(0, 3);
    const selectedMatchKey = positiveNumber(sellerContactHandoff?.demand_id) === rowId
      ? `${positiveNumber(sellerContactHandoff?.product_id)}:${positiveNumber(sellerContactHandoff?.shop_id)}`
      : "";
    const visibleMatches = selectedMatchKey
      ? shownMatches.filter(
          (match) => `${positiveNumber(match.product_id)}:${positiveNumber(match.shop_id)}` === selectedMatchKey
        )
      : shownMatches;

    return (
      <details
        data-gsn-demand-supply-intelligence="true"
        data-gsn-demand-supply-request-id={rowId}
        open={!isCompact || Boolean(selectedMatchKey) || focusedMatchRequestId === rowId ? true : undefined}
        onToggle={(event) => {
          if (!isCompact) return;
          const nextOpen = event.currentTarget.open;
          setFocusedMatchRequestId((current) =>
            nextOpen ? rowId : current === rowId ? 0 : current
          );
        }}
        style={{ ...detailsShell(), marginTop: 10 }}
      >
        <StableDisclosureSummary
          style={{ ...detailsSummary(), padding: "10px 12px", fontSize: 14 }}
          stableHeight={44}
          debugId={`${debugBase}.possible-matches`}
        >
          <span>Possible matches ({shownMatches.length})</span>
          <span style={{ color: "#64748B", fontSize: 11.5 }}>Availability not confirmed</span>
        </StableDisclosureSummary>
        <div style={{ padding: "0 10px 10px", display: "grid", gap: 7 }}>
        <div data-gsn-demand-match-list="compact" style={{ display: "grid", gap: 6 }}>
          {visibleMatches.map((match) => {
            const to = demandMatchSupplyPath(row, match);
            const title = firstTruthy(match.product_title, "Possible listing");
            const shopName = firstTruthy(match.shop_name, "Marketplace shop");
            const canAskSeller = isMineRow(row, me);
            const contactKey = `${rowId}:${positiveNumber(match.product_id)}:${positiveNumber(match.shop_id)}`;
            const preparingContact = preparingSellerContactKey === contactKey;
            const linkedPurchase = Boolean(
              row?.commercial_intent &&
              positiveNumber(row?.product_context?.product_id) === positiveNumber(match.product_id) &&
              positiveNumber(row?.product_context?.shop_id) === positiveNumber(match.shop_id)
            );
            const selectedPurchase =
              matchedPurchaseDraft?.demandId === rowId &&
              matchedPurchaseDraft?.productId === positiveNumber(match.product_id) &&
              matchedPurchaseDraft?.shopId === positiveNumber(match.shop_id)
                ? matchedPurchaseDraft
                : null;
            const purchaseLabel = safeStr(match.listed_price) ? "Request to buy" : "Request quote";
            const selectedContact =
              sellerContactHandoff?.demand_id === rowId &&
              sellerContactHandoff?.product_id === positiveNumber(match.product_id) &&
              sellerContactHandoff?.shop_id === positiveNumber(match.shop_id)
                ? sellerContactHandoff
                : null;
            return (
              <div
                key={`${match.product_id}-${match.shop_id}`}
                data-gsn-demand-reliable-match="true"
                data-gsn-demand-match-row="compact"
                style={{
                  borderRadius: 14,
                  background: "#FFFFFF",
                  border: "1px solid rgba(13,95,168,0.10)",
                  display: "grid",
                  gridTemplateColumns: isCompact ? "minmax(0, 1fr)" : "minmax(0, 1fr) auto",
                  alignItems: isCompact ? "stretch" : "center",
                  gap: 8,
                  minHeight: isCompact ? 84 : 88,
                  padding: isCompact ? "9px 9px 9px 11px" : "11px 12px",
                }}
              >
                <div data-gsn-demand-match-description-card="true" style={{ minWidth: 0, display: "grid", gap: 4 }}>
                  <div
                    data-gsn-demand-match-title="true"
                    style={{
                      color: "#0B1F33",
                      fontSize: 14,
                      fontWeight: 900,
                      lineHeight: 1.2,
                      overflowWrap: "anywhere",
                    }}
                  >
                    {title}
                  </div>
                  <div
                    data-gsn-demand-match-shop="true"
                    style={{
                      color: "#31516F",
                      fontSize: 12.5,
                      fontWeight: 800,
                      lineHeight: 1.2,
                      overflowWrap: "anywhere",
                    }}
                  >
                    Shop: {shopName}
                  </div>
                  {safeStr(match.listed_price) ? (
                    <div style={{ color: "#0757BC", fontSize: 12.5, fontWeight: 900 }}>
                      {[safeStr(match.currency), safeStr(match.listed_price)].filter(Boolean).join(" ")}
                    </div>
                  ) : (
                    <div style={{ color: "#64748B", fontSize: 12, fontWeight: 800 }}>
                      Price to be agreed
                    </div>
                  )}
                  <StableCtaLink
                    to={to}
                    onClick={() => trackDemandMatchAttention("supply_opened", match, rowId)}
                    debugId={`${debugBase}.supply.${match.product_id}`}
                    aria-label={`View Shop: ${title} from ${shopName}`}
                    data-gsn-demand-match-action="compact"
                    stableHeight={44}
                    style={{
                      justifySelf: "end",
                      minWidth: 96,
                      borderRadius: 12,
                      padding: "8px 10px",
                      fontSize: 12,
                      fontWeight: 900,
                    }}
                  >
                    View shop
                  </StableCtaLink>
                </div>
                {canAskSeller ? (
                <div
                  data-gsn-demand-match-actions="compact"
                  style={{
                    display: "grid",
                    gridTemplateColumns: "minmax(0, 1fr)",
                    gap: 6,
                    minWidth: isCompact ? 0 : 152,
                  }}
                >
                  <PrimaryButton
                    type="button"
                    onClick={() => {
                      if (linkedPurchase) {
                        focusProductConversation(rowId, false);
                      } else {
                        openMatchedPurchase(row, match);
                      }
                    }}
                    debugId={`${debugBase}.purchase.${match.product_id}`}
                    data-gsn-demand-match-purchase="validated"
                    stableHeight={44}
                    minWidth={0}
                    fullWidth
                    style={{ borderRadius: 12, padding: "8px 9px", fontSize: 12 }}
                  >
                    {linkedPurchase ? "Open purchase conversation" : purchaseLabel}
                  </PrimaryButton>
                  {!linkedPurchase ? (
                    <SubtleButton
                      type="button"
                      onClick={() => void askMatchedSeller(row, match, to)}
                      disabled={Boolean(preparingSellerContactKey) && !preparingContact}
                      busy={preparingContact}
                      busyLabel="Opening..."
                      debugId={`${debugBase}.ask-seller.${match.product_id}`}
                      data-gsn-demand-ask-seller="validated"
                      stableHeight={42}
                      minWidth={0}
                      fullWidth
                      style={{ borderRadius: 12, padding: "7px 9px", fontSize: 12 }}
                    >
                      Ask seller
                    </SubtleButton>
                  ) : null}
                </div>
                ) : null}
                {selectedPurchase ? (
                  <div
                    data-gsn-demand-match-purchase-card="true"
                    style={{
                      gridColumn: "1 / -1",
                      padding: 11,
                      borderRadius: 14,
                      border: "1px solid rgba(11,108,227,0.20)",
                      background: "#F6FAFF",
                      display: "grid",
                      gap: 9,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                      <div style={{ display: "grid", gap: 2 }}>
                        <strong>{purchaseLabel}</strong>
                        <span style={{ color: "#52677C", fontSize: 11.5, fontWeight: 760 }}>
                          Check this matched Shop product before sending one private request.
                        </span>
                      </div>
                      <SecondaryButton
                        type="button"
                        onClick={() => setMatchedPurchaseDraft(null)}
                        minWidth={0}
                        stableHeight={38}
                        debugId={`${debugBase}.purchase.close.${match.product_id}`}
                        aria-label="Close purchase request check"
                        style={{ width: 38, minHeight: 38, borderRadius: 999, padding: 0 }}
                      >
                        {"\u00D7"}
                      </SecondaryButton>
                    </div>
                    <div style={{ display: "grid", gap: 2 }}>
                      <strong>{title}</strong>
                      <span style={{ color: "#0757BC", fontSize: 13, fontWeight: 900 }}>
                        {safeStr(match.listed_price)
                          ? [safeStr(match.currency), safeStr(match.listed_price)].filter(Boolean).join(" ")
                          : "Price to be agreed"}
                      </span>
                    </div>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
                        gap: 8,
                      }}
                    >
                      <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 850 }}>
                        Quantity
                        <input
                          type="number"
                          min={1}
                          max={99}
                          value={selectedPurchase.quantity}
                          onChange={(event) =>
                            updateMatchedPurchaseDraft({
                              quantity: Math.min(99, Math.max(1, positiveNumber(event.target.value) || 1)),
                            })
                          }
                          data-gsn-demand-match-purchase-field="quantity"
                          style={{ minWidth: 0, minHeight: 42, borderRadius: 12, padding: "8px 10px" }}
                        />
                      </label>
                      <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 850 }}>
                        Fulfilment
                        <select
                          value={selectedPurchase.fulfilmentMethod}
                          onChange={(event) =>
                            updateMatchedPurchaseDraft({
                              fulfilmentMethod: event.target.value as DemandMatchPurchaseDraft["fulfilmentMethod"],
                            })
                          }
                          data-gsn-demand-match-purchase-field="fulfilment"
                          style={{ minWidth: 0, minHeight: 42, borderRadius: 12, padding: "8px 10px" }}
                        >
                          <option value="collection">Collection</option>
                          <option value="delivery">Delivery</option>
                          <option value="on_request">To be agreed</option>
                        </select>
                      </label>
                    </div>
                    <div style={{ color: "#52677C", fontSize: 11.5, lineHeight: 1.4 }}>
                      Sending this request is not an agreement. Any later agreement is not payment,
                      and a payment report is not bank verification.
                    </div>
                    <PrimaryButton
                      type="button"
                      onClick={() => void submitMatchedPurchase(row, match)}
                      disabled={matchedPurchaseBusy}
                      busy={matchedPurchaseBusy}
                      busyLabel="Recording..."
                      debugId={`${debugBase}.purchase.confirm.${match.product_id}`}
                      stableHeight={46}
                      minWidth={0}
                      fullWidth
                      style={{ borderRadius: 12 }}
                    >
                      Confirm request
                    </PrimaryButton>
                  </div>
                ) : null}
                {selectedContact ? (
                  <div
                    data-gsn-demand-ask-seller-card="expanded"
                    data-gsn-demand-seller-contact-result={selectedContact.contact_available ? "prepared" : "unavailable"}
                    style={{
                      gridColumn: "1 / -1",
                      padding: 10,
                      borderRadius: 14,
                      border: "1px solid rgba(11,108,227,0.18)",
                      background: "#F6FAFF",
                      display: "grid",
                      gap: 9,
                      minWidth: 0,
                    }}
                  >
                    <div>
                      <div style={{ color: "#0B1F33", fontSize: 14, fontWeight: 950 }}>
                        Ask {selectedContact.shop_name}
                      </div>
                      <div style={{ marginTop: 2, color: "#587087", fontSize: 11.5, lineHeight: 1.35 }}>
                        Chat on GSN is recommended. Contact does not confirm availability, agreement, payment, or protection.
                      </div>
                    </div>
                    <div
                      data-gsn-demand-contact-channel="gsn-primary"
                      style={{ color: "#0B4FA8", fontSize: 12, fontWeight: 900 }}
                    >
                      GSN conversation (recommended)
                    </div>
                    {selectedContact.contact_available ? (
                      <SecondaryButton
                        type="button"
                        onClick={() => openMatchedSellerWhatsApp(selectedContact)}
                        debugId={`${debugBase}.seller-contact.whatsapp`}
                        data-gsn-demand-contact-channel="whatsapp-alternative"
                        stableHeight={44}
                        style={{ borderRadius: 12, fontSize: 12 }}
                      >
                        Continue on WhatsApp (Alternative)
                      </SecondaryButton>
                    ) : null}
                    <DemandResponsePanel
                      requestId={rowId}
                      ownerUserId={positiveNumber(row?.user_id)}
                      currentUser={me}
                      isOwner
                      compact
                      embedded
                      communityId={positiveNumber(selectedClanId)}
                      preferredRecipientUserId={positiveNumber(selectedContact.seller_user_id)}
                      preferredRecipientName={selectedContact.shop_name}
                      supplyProductId={positiveNumber(match.product_id)}
                      supplyShopId={positiveNumber(match.shop_id)}
                      requestTitle={safeStr(row?.title)}
                      transactionContext={{
                        productTitle: row?.product_context?.product_title || match.product_title,
                        shopName: row?.product_context?.shop_name || selectedContact.shop_name,
                        buyerName: safeStr(
                          row?.requester_display_name ||
                          row?.requester_name ||
                          row?.requester_nickname ||
                          "Requesting buyer"
                        ),
                        sellerName: selectedContact.shop_name,
                        quantity: positiveNumber(row?.commercial_intent?.quantity),
                        fulfilmentMethod: row?.commercial_intent?.fulfilment_method,
                        unitPrice: row?.commercial_intent?.unit_price || row?.product_context?.listed_price,
                        currency: row?.commercial_intent?.currency || row?.product_context?.currency,
                        shopPath: selectedContact.public_shop_path || selectedContact.shopPath,
                        originSource: row?.commercial_intent?.origin_source,
                      }}
                      onUnreadChanged={refreshUnreadSummary}
                    />

                    {selectedContact.seller_is_gsn_member === false ? (
                      <SimpleCommunityInviteCard
                        communityId={positiveNumber(selectedClanId)}
                        communityName={currentCommunityName}
                        inviterName={safeStr(me?.display_name || me?.full_name || me?.name)}
                        recipientName={selectedContact.shop_name}
                        compact
                        embedded
                        hero
                        heroPresentation="identity"
                      />
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
        </div>
      </details>
    );
  }
  function renderExpandedSearchPanel(
    row: DemandRow,
    matchState: DemandMatchState | null,
    debugBase: string
  ): React.ReactNode {
    const rowId = positiveNumber(row?.id);
    const canOfferExpandedSearch =
      rowId > 0 &&
      isMineRow(row, me) &&
      !isProtectedTargetDemand(row) &&
      matchState?.loaded === true &&
      !matchState.error &&
      reliableDemandMatches(matchState).length === 0;

    if (!canOfferExpandedSearch) return null;

    const busy = updatingRelayRequestId === rowId;
    const consentActive = Boolean(row?.relay_consent_granted);

    return (
      <div
        data-gsn-demand-expand-search="true"
        style={{
          marginTop: isCompact ? 16 : 12,
          ...innerCard(isCompact ? "transparent" : "#F8FBFF"),
          border: isCompact
            ? "none"
            : "1px solid rgba(13,95,168,0.16)",
          borderTop: isCompact
            ? "1px solid rgba(148,163,184,0.34)"
            : undefined,
          display: "grid",
          gap: isCompact ? 9 : 10,
          padding: isCompact ? "18px 0 0" : undefined,
          borderRadius: isCompact ? 0 : undefined,
          boxShadow: isCompact ? "none" : undefined,
        }}
      >
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          {demandEmptyStateIcon("community")}
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                color: "#0B1F33",
                fontWeight: 900,
                fontSize: isCompact ? 16 : undefined,
                lineHeight: 1.18,
              }}
            >
              No matches yet
            </div>
            <div style={{ marginTop: 5, ...helperText(), fontSize: 13 }}>
              {isCompact
                ? "Check one more permitted community."
                : "Check one more permitted community. People stay hidden until an authorised bridge accepts."}
            </div>
          </div>
        </div>

        <div style={demandActionRowStyle(isCompact, 50, 164, 0)}>
          <SecondaryButton
            onClick={() => void handleExpandSearch(row)}
            disabled={busy}
            busy={busy}
            busyLabel="Checking..."
            debugId={`${debugBase}.expand-search`}
            style={demandActionStyle(50)}
          >
            {demandIconText(
              "search",
              isCompact
                ? "Search one more community"
                : consentActive
                  ? "Search again"
                  : "Expand search",
              18
            )}
          </SecondaryButton>
          {consentActive ? (
            <SubtleButton
              onClick={() => void handleRelayConsent(row, false)}
              disabled={busy}
              busy={busy}
              busyLabel="Updating..."
              debugId={`${debugBase}.stop-expanded-search`}
              style={demandActionStyle(50)}
            >
              {demandIconText("lock", "Stop expanded search", 18)}
            </SubtleButton>
          ) : null}
        </div>

        <div
          style={{
            ...helperText(),
            fontSize: isCompact ? 11 : 12,
            lineHeight: isCompact ? 1.35 : undefined,
            padding: isCompact ? "8px 10px" : undefined,
            borderRadius: isCompact ? 14 : undefined,
            background: isCompact ? "#EFF6FF" : undefined,
            display: isCompact ? "flex" : undefined,
            gap: isCompact ? 8 : undefined,
            alignItems: isCompact ? "flex-start" : undefined,
          }}
        >
          {isCompact ? <GsnLegacyIcon name="alert" size={20} /> : null}
          <span>
            {isCompact
              ? "One community only. Not public or guaranteed. You can stop anytime."
              : "This authorises one-hop community search for this request only. It is not public, radius-based, paid, or guaranteed search, and permission can be withdrawn."}
          </span>
        </div>
      </div>
    );
  }

  function renderDemandRecord(
    row: DemandRow,
    scope: DemandPaperScope,
    debugBase: string,
    options: { canClose?: boolean; index?: number } = {}
  ): React.ReactElement {
    const fallbackIndex = Number(options.index || 0);
    const index = fallbackIndex;
    const debugIndex = `${debugBase}.${fallbackIndex}`;
    const rowKey = safeStr(row?.id) || debugIndex;
    const rowId = Number(row?.id || 0);
    const unreadCount = rowId ? Number(unreadByRequest[String(rowId)] || 0) : 0;
    const sellerConversationExpanded =
      positiveNumber(sellerContactHandoff?.demand_id) === rowId;
    const conversationFocused =
      isCompact && focusedConversationRequestId === rowId;
    const focusedRequestDetailsOpen = conversationFocused && focusedConversationTab === "details";
    const focusedContact =
      positiveNumber(focusedProductContact?.demand_id) === rowId
        ? focusedProductContact
        : null;
    const busy = updatingDemandId === rowId;
    const canClose = options.canClose === true;
    const trustPosture = requesterTrustPostureLabel(row);
    const fromAskCommunity = isAskCommunityDemand(row);
    const protectedTarget = isProtectedTargetDemand(row);
    const compactProductEnquiry = Boolean(
      isCompact &&
        protectedTarget &&
        row?.product_context &&
        !row?.commercial_intent
    );
    const mergeCommercialIntentCard = Boolean(
      isCompact && row?.commercial_intent && row?.product_context
    );
    const compactProductPrice = row?.product_context?.listed_price
      ? [safeStr(row.product_context.currency), safeStr(row.product_context.listed_price)]
          .filter(Boolean)
          .join(" ")
      : "";
    const sourceLabel = firstTruthy(row?.source_label, protectedTarget ? "Ask Person" : fromAskCommunity ? "Ask Community" : "DemandBox");
    const mentionedHandles = mentionedHandlesOf(row);
    const matchedTagCount = positiveNumber(row?.mentioned_member_count);
    const ownedCopyDebugId = `demand-box.request.${row?.id || index}.copy-paper`;
    const ownedFallbackCopyDebugId = `demand-box.request.${row?.id || debugIndex}.copy-paper`;
    const visibleCopyDebugId = `demand-box.visible-request.${row?.id || index}.copy-paper`;
    const visibleFallbackCopyDebugId = `demand-box.visible-request.${row?.id || debugIndex}.copy-paper`;
    const copyDebugId =
      scope === "owner"
        ? rowId
          ? ownedCopyDebugId
          : ownedFallbackCopyDebugId
        : rowId
          ? visibleCopyDebugId
          : visibleFallbackCopyDebugId;
    const matchState = demandMatchStateForRow(demandMatchesById, row);
    const recordOpen = !isCompact || openDemandRecordKey === rowKey;
    const toggleDemandRecord = () => {
      if (recordOpen) {
        setOpenDemandRecordKey(recordOpen ? "" : rowKey);
        if (rowId) {
          setFocusedConversationRequestId((current) => (current === rowId ? 0 : current));
          setFocusedTradeRequestId((current) => (current === rowId ? 0 : current));
        }
        return;
      }
      setSellerContactHandoff(null);
      setFocusedProductContact(null);
      setFocusedMatchRequestId(0);
      setFocusedTradeRequestId(0);
      setFocusedConversationRequestId(0);
      setOpenDemandRecordKey(recordOpen ? "" : rowKey);
    };
    const handleClosedRecordKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (!isCompact || recordOpen || (event.key !== "Enter" && event.key !== " ")) return;
      event.preventDefault();
      toggleDemandRecord();
    };
    return (
      <div
        key={rowKey}
        id={rowId ? `demand-request-${rowId}` : undefined}
        data-gsn-demand-record={recordOpen ? "open" : "closed"}
        data-gsn-demand-request-preview={!recordOpen && isCompact ? "message-first" : undefined}
        data-gsn-demand-preview-style={!recordOpen && isCompact ? "neon-paper" : undefined}
        data-gsn-demand-open-presentation={conversationFocused ? "conversation-focus" : isCompact && recordOpen ? "compact-summary" : "standard"}
        style={{
          ...recordCard(),
          padding: isCompact && recordOpen ? 0 : isCompact ? 12 : 18,
          overflow: isCompact && recordOpen ? "hidden" : undefined,
          ...(isCompact && !recordOpen
            ? {
                borderRadius: 26,
                border: "2px solid #67E8FF",
                background:
                  "radial-gradient(circle at 96% 8%, rgba(255,214,119,0.18) 0%, rgba(255,214,119,0) 34%), linear-gradient(180deg, #FFFFFF 0%, #FFF9EE 100%)",
                boxShadow:
                  "0 0 0 2px rgba(255,255,255,0.70) inset, -3px 0 13px rgba(0,224,255,0.86), 3px 0 15px rgba(221,43,255,0.78), 0 0 28px rgba(98,69,255,0.42), 0 22px 42px rgba(0,0,0,0.28)",
              }
            : {}),
        }}
      >
        {isCompact && recordOpen ? (
          <div
            data-gsn-demand-request-hero="request"
            style={{
              minHeight: 0,
              position: "relative",
              display: "flex",
              alignItems: "stretch",
              color: "#0B1F33",
              backgroundImage:
                "radial-gradient(circle at 92% 2%, rgba(29,120,217,0.12) 0%, rgba(29,120,217,0.00) 34%), linear-gradient(180deg, #FFFFFF 0%, #F8FBFF 100%)",
              backgroundPosition: "center",
              backgroundSize: "cover",
              backgroundRepeat: "no-repeat",
              borderBottom: mergeCommercialIntentCard ? "none" : "1px solid rgba(13,95,168,0.10)",
            }}
          >
            <SecondaryButton
              type="button"
              aria-label="Close request"
              onClick={toggleDemandRecord}
              debugId={debugBase + ".open"}
              stableHeight={36}
              style={{
                position: "absolute",
                top: 10,
                right: 10,
                zIndex: 2,
                width: 36,
                minWidth: 36,
                padding: 0,
                borderRadius: 999,
                color: "#0B1F33",
                background: "rgba(255,255,255,0.94)",
                border: "1px solid rgba(255,255,255,0.72)",
                boxShadow: "0 8px 18px rgba(2,12,27,0.24)",
              }}
            >
              {"\u00D7"}
            </SecondaryButton>

            <div
              style={{
                width: "100%",
                padding: "10px 12px 12px",
                display: "grid",
                alignContent: "start",
                gap: 6,
                minWidth: 0,
              }}
            >
              <div
                style={{
                  minHeight: 40,
                  paddingRight: 44,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                }}
              >
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 7,
                    padding: "6px 10px",
                    borderRadius: 999,
                    color: "#17652B",
                    background: "#D9FAD8",
                    fontSize: 11,
                    fontWeight: 900,
                    lineHeight: 1,
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{ width: 8, height: 8, borderRadius: 999, background: "#22A447" }}
                  />
                  {demandStatusLabel(row)}
                </span>
                {unreadCount > 0 ? (
                  <span
                    data-gsn-demand-unread-count={unreadCount}
                    style={{
                      minHeight: 28,
                      padding: "6px 9px",
                      borderRadius: 999,
                      color: "#FFFFFF",
                      background: "#0B6CE3",
                      fontSize: 11,
                      fontWeight: 950,
                    }}
                  >
                    {unreadCount} unread
                  </span>
                ) : null}
                <span
                  aria-hidden="true"
                  data-gsn-demand-request-icon="compact"
                  style={{
                    width: 40,
                    height: 40,
                    flex: "0 0 40px",
                    borderRadius: 14,
                    display: "grid",
                    placeItems: "center",
                    background: "#EAF3FC",
                    border: "1px solid rgba(13,95,168,0.12)",
                    boxShadow: "0 8px 18px rgba(15,23,42,0.08)",
                  }}
                >
                  <GsnLegacyIcon
                    name={
                      fromAskCommunity
                        ? "community"
                        : demandCategoryChoice(row?.category).icon
                    }
                    size={27}
                  />
                </span>
              </div>

              <DemandSenderIdentity row={row} />

              <div
                style={{
                  color: "#0B1F33",
                  fontSize: 21,
                  fontWeight: 950,
                  lineHeight: 1.08,
                  letterSpacing: "-0.02em",
                  display: "-webkit-box",
                  WebkitBoxOrient: "vertical",
                  WebkitLineClamp: 2,
                  overflow: "hidden",
                }}
              >
                {demandDisplayTitle(row)}
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap",
                  color: "#536A81",
                  fontSize: 12,
                  fontWeight: 800,
                  lineHeight: 1.2,
                }}
              >
                {safeStr(row?.area) ? (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                    <GsnLegacyIcon name="navigation" size={17} />
                    {safeStr(row?.area)}
                  </span>
                ) : null}
                {safeStr(row?.created_at) ? (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                    <GsnLegacyIcon name="calendar" size={17} />
                    {safeDate(row?.created_at)}
                  </span>
                ) : null}
              </div>
              {conversationFocused && row.product_context?.shop_path ? (
                <StableCtaLink
                  to={row.product_context.shop_path}
                  debugId={`${debugBase}.focused.view-shop`}
                  stableHeight={52}
                  style={{
                    width: "100%",
                    minHeight: 52,
                    borderRadius: 18,
                    border: "2px solid #2B68C9",
                    background: "linear-gradient(180deg, #F8FBFF 0%, #EAF2FF 100%)",
                    color: "#0B1F33",
                    boxShadow: "0 8px 18px rgba(13,95,168,0.10)",
                    fontSize: 16,
                    fontWeight: 950,
                  }}
                >
                  <GsnLegacyIcon name="shop" size={24} decorative />
                  View Shop
                </StableCtaLink>
              ) : null}
              {conversationFocused ? (
                <>
                  <div
                    data-gsn-demand-focused-tabs="true"
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: 5,
                      marginTop: 4,
                      padding: 4,
                      borderRadius: 18,
                      background: "#EEF2F8",
                    }}
                  >
                    <PrimaryButton
                      type="button"
                      aria-pressed={focusedConversationTab === "conversation"}
                      onClick={() => setFocusedConversationTab("conversation")}
                      debugId={`${debugBase}.focused.conversation`}
                      stableHeight={48}
                      style={{ borderRadius: 14, fontSize: 14 }}
                    >
                      Conversation
                    </PrimaryButton>
                    <SecondaryButton
                      type="button"
                      aria-pressed={focusedConversationTab === "details"}
                      onClick={() => setFocusedConversationTab("details")}
                      debugId={`${debugBase}.focused.details`}
                      stableHeight={48}
                      style={{ borderRadius: 14, fontSize: 14 }}
                    >
                      Details
                    </SecondaryButton>
                  </div>
                  {focusedRequestDetailsOpen ? (
                    <div
                      data-gsn-demand-focused-details="true"
                      style={{
                        display: "grid",
                        gap: 9,
                        padding: 13,
                        borderRadius: 16,
                        border: "1px solid rgba(13,95,168,0.14)",
                        background: "#F7FAFD",
                        color: "#29445E",
                        fontSize: 12,
                        lineHeight: 1.4,
                      }}
                    >
                      <strong style={{ color: "#0B1F33", fontSize: 14 }}>Request details</strong>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                        <span style={badge(false)}>Status: {demandStatusLabel(row)}</span>
                        {row.commercial_intent?.quantity ? <span style={badge(false)}>Qty: {row.commercial_intent.quantity}</span> : null}
                        {row.commercial_intent?.fulfilment_method ? <span style={badge(false)}>{row.commercial_intent.fulfilment_method === "delivery" ? "Delivery" : row.commercial_intent.fulfilment_method === "collection" ? "Collection" : "To be agreed"}</span> : null}
                        {compactProductPrice ? <span style={badge(false)}>Budget: {compactProductPrice}</span> : null}
                        {safeStr(row.area) ? <span style={badge(false)}>Area: {safeStr(row.area)}</span> : null}
                      </div>
                      <span>Purchase availability, final price and fulfilment terms remain for the private conversation to confirm.</span>
                    </div>
                  ) : null}
                </>
              ) : null}              {compactProductEnquiry && row.product_context ? (
                <div
                  data-gsn-demand-product-enquiry-summary="merged"
                  style={{
                    display: "grid",
                    gap: 9,
                    marginTop: 2,
                    padding: "10px 11px",
                    borderRadius: 14,
                    border: "1px solid rgba(13,95,168,0.14)",
                    background: "#F6FAFF",
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        color: "#17324A",
                        fontSize: 13,
                        fontWeight: 900,
                        lineHeight: 1.25,
                        overflowWrap: "anywhere",
                      }}
                    >
                      {row.product_context.shop_name}
                    </div>
                    {compactProductPrice ? (
                      <div style={{ marginTop: 3, color: "#587087", fontSize: 11.5, fontWeight: 800 }}>
                        Listed price {compactProductPrice}
                      </div>
                    ) : null}
                  </div>
                  {rowId ? (
                    <div
                      data-gsn-demand-product-actions="complete-journey"
                      style={{
                        display: "grid",
                        gridTemplateColumns: isMineRow(row, me)
                          ? "repeat(3, minmax(0, 1fr))"
                          : "minmax(0, 1fr)",
                        gap: 6,
                        minWidth: 0,
                      }}
                    >
                      <PrimaryButton
                        type="button"
                        onClick={() => {
                          setSellerContactHandoff(null);
                          setFocusedProductContact(null);
                          setFocusedConversationRequestId(0);
                          setFocusedTradeRequestId(0);
                          setFocusedMatchRequestId(rowId);
                          if (typeof window !== "undefined") {
                            window.requestAnimationFrame(() => {
                              const target = document.querySelector<HTMLElement>(`[data-gsn-demand-supply-request-id="${rowId}"]`);
                              if (target) {
                                revealElementWithoutJump(target, {
                                  surface: "demand-box",
                                  targetId: `supply-request-${rowId}`,
                                  reason: "possible-match-open",
                                });
                              }
                            });
                          }
                        }}
                        debugId={`${debugBase}.product-enquiry.possible-match`}
                        data-gsn-demand-product-match-action="true"
                        stableHeight={42}
                        style={{
                          minWidth: 0,
                          padding: "8px 5px",
                          borderRadius: 12,
                          fontSize: 11.5,
                          fontWeight: 900,
                          whiteSpace: "nowrap",
                        }}
                      >
                        Possible match
                      </PrimaryButton>
                      {isMineRow(row, me) ? (
                        <>
                          <SecondaryButton
                            type="button"
                            onClick={() => void openProductConversation(row, true)}
                            disabled={Boolean(preparingSellerContactKey)}
                            busy={preparingSellerContactKey === `${rowId}:${positiveNumber(row.product_context?.product_id)}:${positiveNumber(row.product_context?.shop_id)}`}
                            busyLabel="Opening..."
                            debugId={`${debugBase}.product-enquiry.buy-now`}
                            data-gsn-demand-product-buy-action="trade-record"
                            stableHeight={42}
                            style={{ minWidth: 0, padding: "8px 5px", borderRadius: 12, fontSize: 11.5, fontWeight: 900, whiteSpace: "nowrap" }}
                          >
                            Buy now
                          </SecondaryButton>
                          <SecondaryButton
                            type="button"
                            onClick={() => void openProductConversation(row, false)}
                            disabled={Boolean(preparingSellerContactKey)}
                            busy={preparingSellerContactKey === `${rowId}:${positiveNumber(row.product_context?.product_id)}:${positiveNumber(row.product_context?.shop_id)}`}
                            busyLabel="Opening..."
                            debugId={`${debugBase}.product-enquiry.chat`}
                            data-gsn-demand-product-chat-action="gsn-complete"
                            stableHeight={42}
                            style={{ minWidth: 0, padding: "8px 5px", borderRadius: 12, fontSize: 11.5, fontWeight: 900, whiteSpace: "nowrap" }}
                          >
                            Chat
                          </SecondaryButton>
                        </>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: isCompact
              ? "minmax(0, 1fr)"
              : "minmax(0, 1fr) auto",
            gap: isCompact ? 14 : 10,
            alignItems: "center",
          }}
        >
          <div
            style={{
              minWidth: 0,
            }}
            role={isCompact && !recordOpen ? "button" : undefined}
            tabIndex={isCompact && !recordOpen ? 0 : undefined}
            onClick={isCompact && !recordOpen ? toggleDemandRecord : undefined}
            onKeyDown={isCompact && !recordOpen ? handleClosedRecordKeyDown : undefined}
          >
            {scope === "community" ? (
              <div style={{ marginBottom: 9 }}>
                <DemandSenderIdentity row={row} />
              </div>
            ) : null}
            {isCompact ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 7,
                  marginBottom: 12,
                  color: "#15803D",
                  fontSize: 12,
                  fontWeight: 900,
                  lineHeight: 1.1,
                }}
              >
                <span
                  aria-hidden="true"
                  style={{ width: 7, height: 7, borderRadius: 999, background: "#22A447" }}
                />
                <span>{demandStatusLabel(row)}</span>
                {unreadCount > 0 ? (
                  <span
                    data-gsn-demand-unread-count={unreadCount}
                    style={{
                      padding: "4px 8px",
                      borderRadius: 999,
                      background: "#0B6CE3",
                      color: "#FFFFFF",
                      fontSize: 10,
                      fontWeight: 950,
                    }}
                  >
                    {unreadCount} unread
                  </span>
                ) : null}
                <span aria-hidden="true" style={{ color: "#9AAABD" }}>{"\u00B7"}</span>
                <span>{scope === "community" ? requesterName(row) : "Your request"}</span>
              </div>
            ) : null}
            <div
              style={{
                color: "#0B1F33",
                fontWeight: 900,
                fontSize: isCompact ? 21 : 17,
                lineHeight: isCompact ? 1.02 : 1.28,
                letterSpacing: isCompact ? "-0.035em" : undefined,
                display: "-webkit-box",
                WebkitBoxOrient: "vertical",
                WebkitLineClamp: isCompact ? 2 : recordOpen ? 3 : 2,
                overflow: "hidden",
              }}
            >
              {firstTruthy(row?.title, "Need")}
            </div>
            <div
              style={{
                marginTop: isCompact ? 7 : 5,
                display: isCompact ? "grid" : "flex",
                gap: isCompact ? 10 : 7,
                flexWrap: "wrap",
                color: "#587087",
                fontSize: isCompact ? 11 : 12,
                fontWeight: 800,
                lineHeight: 1.35,
              }}
            >
              {!isCompact ? <span>{scope === "community" ? requesterName(row) : "Your request"}</span> : null}
              {safeStr(row?.area) ? (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                  {isCompact ? <GsnLegacyIcon name="navigation" size={15} /> : <span>{"\u00B7"}</span>}
                  {safeStr(row?.area)}
                </span>
              ) : null}
              {safeStr(row?.created_at) ? (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                  {isCompact ? <GsnLegacyIcon name="calendar" size={15} /> : <span>{"\u00B7"}</span>}
                  {safeDate(row?.created_at)}
                </span>
              ) : null}
            </div>
          </div>

          <div
            style={{
              display: "grid",
              justifyItems: isCompact ? "stretch" : "end",
              gap: 7,
              minWidth: 0,
            }}
          >
            {isUrgentDemand(row) ? (
              <span style={badge(true)}>Urgent</span>
            ) : null}
            {!isCompact && recordOpen && safeStr(row?.status) ? (
              <span style={badge(false)}>{safeStr(row?.status)}</span>
            ) : null}
            {!isCompact && recordOpen && trustPosture && scope === "community" ? (
              <span style={badge(false)}>General evidence: {trustPosture}</span>
            ) : null}
            {isCompact ? (
              <PrimaryButton
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  toggleDemandRecord();
                }}
                debugId={debugBase + ".open"}
                stableHeight={44}
                style={{
                  ...demandActionStyle(44),
                  padding: "0 14px",
                  borderRadius: 14,
                  fontSize: 14,
                  border: "1px solid #55E8FF",
                  boxShadow:
                    "0 0 9px rgba(0,224,255,0.74), 0 0 16px rgba(221,43,255,0.48), inset 0 1px 0 rgba(255,255,255,0.24)",
                }}
              >
                Open request
              </PrimaryButton>
            ) : null}
          </div>
        </div>
        )}

        {recordOpen ? (
        <>
          {!sellerConversationExpanded ? (
          <>
          {!focusedRequestDetailsOpen && (!compactProductEnquiry ||
            positiveNumber(row?.audio_attachment_id) ||
            row?.audio_deleted_at ||
            row?.media_attachments?.length) ? (
          <div
            data-gsn-demand-primary-message="true"
            style={{
              margin: mergeCommercialIntentCard ? 0 : isCompact ? "12px 12px 0" : "10px 0 0",
              padding: mergeCommercialIntentCard ? "0 12px 14px" : isCompact ? 14 : 0,
              borderRadius: mergeCommercialIntentCard ? 0 : isCompact ? 18 : undefined,
              background: mergeCommercialIntentCard ? "linear-gradient(180deg, #F8FBFF 0%, #FFFFFF 100%)" : isCompact ? "#F8FBFF" : undefined,
              border: mergeCommercialIntentCard ? "none" : isCompact ? "1px solid rgba(13,95,168,0.12)" : undefined,
              color: "#17324A",
              fontSize: isCompact ? 15 : 14,
              lineHeight: 1.55,
              whiteSpace: "pre-wrap",
              display: "block",
            }}
          >
            {row?.commercial_intent && row?.product_context ? (
              <div
                data-gsn-demand-commercial-intent="true"
                style={{
                  display: "grid",
                  gap: 8,
                  padding: mergeCommercialIntentCard ? 0 : isCompact ? 12 : 14,
                  borderRadius: mergeCommercialIntentCard ? 0 : 16,
                  border: mergeCommercialIntentCard ? "none" : "1px solid rgba(13,95,168,0.20)",
                  background: mergeCommercialIntentCard ? "transparent" : "#FFFFFF",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <strong>
                    {row.commercial_intent.intent_type === "book_now"
                      ? "Booking request"
                      : row.commercial_intent.intent_type === "request_quote"
                      ? "Quote request"
                      : row.commercial_intent.intent_type === "notify_me"
                      ? "Availability request"
                      : "Purchase request"}
                  </strong>
                  <span style={badge(true)}>Private</span>
                </div>
                <div>
                  <strong>{row.product_context.product_title}</strong>
                  <div style={{ marginTop: 3, color: "#52677C", fontSize: 13 }}>
                    {row.product_context.shop_name}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <span style={badge(false)}>
                    Quantity {row.commercial_intent.quantity}
                  </span>
                  <span style={badge(false)}>
                    {row.commercial_intent.fulfilment_method === "collection"
                      ? "Collection"
                      : row.commercial_intent.fulfilment_method === "delivery"
                      ? "Delivery"
                      : "Terms to be agreed"}
                  </span>
                  {row.commercial_intent.unit_price ? (
                    <span style={badge(false)}>
                      Listed price {row.commercial_intent.currency || ""} {row.commercial_intent.unit_price}
                    </span>
                  ) : null}
                </div>
                <div style={{ color: "#52677C", fontSize: 12, lineHeight: 1.45 }}>
                  Purchase intention recorded. This is not payment, confirmed availability, or a completed order.
                </div>
              </div>
            ) : !compactProductEnquiry && safeStr(row?.description) ? (
              <div>{safeStr(row?.description)}</div>
            ) : null}
            {positiveNumber(row?.audio_attachment_id) || row?.audio_deleted_at ? (
              <div style={{ marginTop: 8 }}>
                <ProtectedVoiceNotePlayer
                  attachmentId={positiveNumber(row?.audio_attachment_id)}
                  durationSeconds={row?.audio_duration_seconds}
                  deletedAt={row?.audio_deleted_at}
                  canDelete={
                    scope === "owner" && positiveNumber(row?.audio_attachment_id) > 0
                  }
                  debugId={`${debugBase}.listen`}
                  label="Voice detail"
                />
              </div>
            ) : null}
            {row?.media_attachments?.length ? (
              <div
                data-gsn-demand-request-media="true"
                style={{ display: "grid", gap: 8, marginTop: 8 }}
              >
                {row.media_attachments.map((attachment) => (
                  <ProtectedDemandMedia key={attachment.id} attachment={attachment} compact={isCompact} />
                ))}
              </div>
            ) : null}
            {!compactProductEnquiry &&
            !row?.commercial_intent &&
            !safeStr(row?.description) &&
            !positiveNumber(row?.audio_attachment_id) &&
            !row?.audio_deleted_at &&
            !row?.media_attachments?.length ? (
              <span>No details yet.</span>
            ) : null}
          </div>
          ) : null}

          {!isCompact ? (
          <details style={{ ...detailsShell(), marginTop: 12 }}>
            <StableDisclosureSummary
              style={{ ...detailsSummary(), padding: "12px 14px", fontSize: 14 }}
              stableHeight={48}
              debugId={debugBase + ".request-details"}
            >
              <span>Request details</span>
              <span style={{ color: "#64748B", fontSize: 12 }}>Privacy</span>
            </StableDisclosureSummary>
            <div
              style={{
                padding: "0 14px 14px",
                display: "flex",
                gap: 8,
                flexWrap: "wrap",
              }}
            >
          <span style={badge(fromAskCommunity || protectedTarget)}>
            Source: {sourceLabel}
          </span>
          {protectedTarget ? (
            <span data-gsn-demand-protected-target-chip="true" style={badge(true)}>Private to matched person</span>
          ) : null}
          <span style={badge(false)}>Need type: {categoryLabel(row)}</span>
          <span data-gsn-demand-routing-chip="true" style={badge(mentionedHandles.length > 0)}>
            Route: {routingLabel(row)}
          </span>
          {mentionedHandles.length > 0 ? (
            <span style={badge(false)}>Typed tag: {mentionedHandles.join(", ")}</span>
          ) : null}
          {matchedTagCount > 0 ? (
            <span data-gsn-demand-matched-tag-chip="true" style={badge(true)}>
              Matched tags: {matchedTagCount}
            </span>
          ) : mentionedHandles.length > 0 ? (
            <span data-gsn-demand-matched-tag-chip="true" style={badge(false)}>
              No matched member yet
            </span>
          ) : null}
          {scope === "community" ? (
            <span style={badge(false)}>By: {requesterName(row)}</span>
          ) : null}
          {safeStr(row?.requester_gmfn_id) && scope === "community" ? (
            <span style={badge(false)}>GSN ID {safeStr(row?.requester_gmfn_id)}</span>
          ) : null}
          {firstTruthy(row?.marketplace_name, row?.clan_name) ? (
            <span style={badge(false)}>Community: {firstTruthy(row?.marketplace_name, row?.clan_name)}</span>
          ) : null}
          {safeStr(row?.area) ? (
            <span style={badge(false)}>Area: {safeStr(row?.area)}</span>
          ) : null}
          {safeStr(row?.payment_mode) ? (
            <span style={badge(false)}>Terms: {safeStr(row?.payment_mode)}</span>
          ) : null}
          {row?.allow_trust_credit ? (
            <span style={badge(false)}>Trust-credit openness only</span>
          ) : null}
          {scope === "owner" ? (
            <span style={badge(Boolean(row?.relay_consent_granted))}>
              {row?.relay_consent_granted
                ? "Relay allowed"
                : "Community only"}
            </span>
          ) : null}
          {safeStr(row?.created_at) ? (
            <span style={badge(false)}>{safeDateTime(row?.created_at)}</span>
          ) : null}
            </div>
          </details>
          ) : null}
          </>
          ) : null}

          <div style={{ padding: isCompact ? "0 12px 12px" : undefined }}>
          {!conversationFocused ? renderDemandMatchPanel(row, matchState, debugBase) : null}
          {!conversationFocused && !sellerConversationExpanded ? renderExpandedSearchPanel(row, matchState, debugBase) : null}

          {rowId && !sellerConversationExpanded && !focusedRequestDetailsOpen && (!isCompact || conversationFocused) ? (
            <details
              data-gsn-demand-conversations="integrated"
              open={!isCompact || conversationFocused ? true : undefined}
              onToggle={(event) => {
                if (!isCompact) return;
                const nextOpen = event.currentTarget.open;
                setFocusedConversationRequestId((current) =>
                  nextOpen ? rowId : current === rowId ? 0 : current
                );
                if (nextOpen) {
                  setSellerContactHandoff(null);
                } else {
                  setFocusedTradeRequestId(0);
                }
              }}
              data-gsn-demand-conversation-flow="single-page"
              style={{
                ...(isCompact
                  ? {
                      marginTop: 0,
                      borderRadius: 0,
                      border: "none",
                      background: "transparent",
                      boxShadow: "none",
                      overflow: "visible",
                    }
                  : { ...detailsShell(), marginTop: 12 }),
              }}
            >
              {!isCompact ? (
                <StableDisclosureSummary
                  style={{ ...detailsSummary(), padding: "12px 14px", fontSize: 14 }}
                  stableHeight={48}
                  debugId={`${debugBase}.conversations`}
                >
                  <span>Conversations</span>
                  <span style={{ color: unreadCount > 0 ? "#0B6CE3" : "#64748B", fontSize: 12, fontWeight: 900 }}>
                    {unreadCount > 0 ? `${unreadCount} unread` : "Private messages"}
                  </span>
                </StableDisclosureSummary>
              ) : null}
              <div
                data-gsn-demand-respond-in-place="true"
                data-gsn-demand-conversation-zone="primary"
                data-gsn-demand-conversation-request-id={rowId}
                style={{
                  padding: conversationFocused
                    ? "0 6px 6px"
                    : isCompact
                      ? "0 12px 12px"
                      : "0 12px 12px",
                }}
              >
                <DemandResponsePanel
                  requestId={rowId}
                  ownerUserId={positiveNumber(row?.user_id)}
                  currentUser={me}
                  isOwner={scope === "owner"}
                  compact={isCompact}
                  embedded
                  communityId={positiveNumber(selectedClanId)}
                  preferredRecipientUserId={positiveNumber(focusedContact?.seller_user_id)}
                  preferredRecipientName={focusedContact?.shop_name || row?.product_context?.shop_name || "Seller"}
                  supplyProductId={positiveNumber(row?.product_context?.product_id)}
                  supplyShopId={positiveNumber(row?.product_context?.shop_id)}
                  requestTitle={safeStr(row?.title)}
                  transactionContext={{
                    productTitle: row?.product_context?.product_title,
                    shopName: row?.product_context?.shop_name,
                    buyerName: safeStr(
                      row?.requester_display_name ||
                      row?.requester_name ||
                      row?.requester_nickname ||
                      "Requesting buyer"
                    ),
                    sellerName: focusedContact?.shop_name || row?.product_context?.shop_name,
                    quantity: positiveNumber(row?.commercial_intent?.quantity),
                    fulfilmentMethod: row?.commercial_intent?.fulfilment_method,
                    unitPrice: row?.commercial_intent?.unit_price || row?.product_context?.listed_price,
                    currency: row?.commercial_intent?.currency || row?.product_context?.currency,
                    shopPath: row?.product_context?.shop_path || focusedContact?.public_shop_path,
                    originSource: row?.commercial_intent?.origin_source,
                  }}
                  presentationMode={conversationFocused ? "focused" : undefined}
                  allowFocusedParticipantSelection={Boolean(conversationFocused && directConversationMode)}
                  conversationScrollMode="page"
                  openTradeRecords={focusedTradeRequestId === rowId}
                  onUnreadChanged={refreshUnreadSummary}
                />
                {!conversationFocused && isMineRow(row, me) && row?.product_context ? (
                  <div
                    data-gsn-demand-conversation-commerce="after-conversation"
                    style={{ display: "grid", gap: 7, marginTop: 8 }}
                  >
                    <StableCtaLink
                      to={safeStr(row.product_context.shop_path) || routes.marketplace}
                      debugId={`${debugBase}.conversation.view-shop`}
                      stableHeight={42}
                      style={{ borderRadius: 12, fontSize: 12 }}
                    >
                      View shop
                    </StableCtaLink>
                  </div>
                ) : null}
              </div>
            </details>
          ) : null}

          {!conversationFocused && !sellerConversationExpanded && (!isCompact || !compactProductEnquiry) ? (
            isCompact ? (
              <details
                data-gsn-demand-request-options="compact"
                style={{ ...detailsShell(), marginTop: 10 }}
              >
                <StableDisclosureSummary
                  style={{ ...detailsSummary(), padding: "10px 12px", fontSize: 13 }}
                  stableHeight={44}
                  debugId={`${debugBase}.request-options`}
                >
                  <span>Request options</span>
                  <span style={{ color: "#64748B", fontSize: 11.5 }}>Fulfil, cancel or copy</span>
                </StableDisclosureSummary>
                <div
                  style={{
                    padding: "0 10px 10px",
                    display: "grid",
                    gridTemplateColumns: canClose ? "repeat(3, minmax(0, 1fr))" : "minmax(0, 1fr)",
                    gap: 7,
                  }}
                >
                  {canClose ? (
                    <>
                      <SecondaryButton
                        onClick={() => handleUpdateDemandStatus(row, "fulfilled")}
                        disabled={busy}
                        busy={busy}
                        busyLabel="Updating..."
                        debugId={`${debugBase}.fulfilled`}
                        stableHeight={44}
                        style={demandActionStyle(44)}
                      >
                        {demandIconText("check", "Fulfilled", 16)}
                      </SecondaryButton>
                      <SubtleButton
                        onClick={() => handleUpdateDemandStatus(row, "cancelled")}
                        disabled={busy}
                        busy={busy}
                        busyLabel="Updating..."
                        debugId={`${debugBase}.cancelled`}
                        stableHeight={44}
                        style={demandActionStyle(44)}
                      >
                        {demandIconText("lock", "Cancel", 16)}
                      </SubtleButton>
                    </>
                  ) : null}
                  {demandPaperAction(row, scope, copyDebugId)}
                </div>
              </details>
            ) : (
              <div
                data-gsn-demand-action-dock="standard"
                style={demandActionRowStyle(false, 54, 156, 12)}
              >
                {canClose ? (
                  <>
                    <SecondaryButton
                      onClick={() => handleUpdateDemandStatus(row, "fulfilled")}
                      disabled={busy}
                      busy={busy}
                      busyLabel="Updating..."
                      debugId={`${debugBase}.fulfilled`}
                      stableHeight={54}
                      style={demandActionStyle(54)}
                    >
                      {demandIconText("check", "Fulfilled", 20)}
                    </SecondaryButton>
                    <SubtleButton
                      onClick={() => handleUpdateDemandStatus(row, "cancelled")}
                      disabled={busy}
                      busy={busy}
                      busyLabel="Updating..."
                      debugId={`${debugBase}.cancelled`}
                      stableHeight={54}
                      style={demandActionStyle(54)}
                    >
                      {demandIconText("lock", "Cancel", 20)}
                    </SubtleButton>
                  </>
                ) : null}
                {demandPaperAction(row, scope, copyDebugId)}
                {demandContactActions(row, debugBase + ".contact")}
              </div>
            )
          ) : null}
          </div>
        </>
        ) : null}
      </div>
    );
  }
  const memberName = useMemo(() => {
    return (
      firstTruthy(
        me?.display_name,
        me?.nickname,
        me?.name,
        me?.first_name,
        me?.email
      ) || "Member"
    );
  }, [me]);
  const tagHandleOptions = useMemo(() => {
    const myGsnId = safeStr(me?.gmfn_id).toUpperCase();
    const seen = new Set<string>();

    return tagMembers
      .filter((member) => member.gsnId && member.gsnId !== myGsnId)
      .filter((member) => {
        const key = member.gsnId.toUpperCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => a.label.localeCompare(b.label))
      .slice(0, 40);
  }, [me, tagMembers]);
  const normalizedTargetHandle = useMemo(
    () => normalizeGsnMention(targetHandle),
    [targetHandle]
  );
  const selectedTagMember = useMemo(() => {
    const targetKey = normalizedTargetHandle.replace(/^@/, "").toUpperCase();
    if (!targetKey) return null;

    return (
      tagHandleOptions.find(
        (member) => member.gsnId.toUpperCase() === targetKey
      ) || null
    );
  }, [normalizedTargetHandle, tagHandleOptions]);

  const demandMode = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return safeStr(params.get("mode") || "").toLowerCase();
  }, [location.search]);
  const publicDiscoverySource = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return params.get("source") === "public-discovery";
  }, [location.search]);
  const directDemandId = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return positiveNumber(params.get("demand_id"));
  }, [location.search]);
  const directDemandFocus = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return safeStr(params.get("focus")).toLowerCase();
  }, [location.search]);
  const directTradeRecords = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return ["1", "true", "open"].includes(
      safeStr(params.get("trade")).toLowerCase()
    );
  }, [location.search]);
  const explicitQueueMode = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return safeStr(params.get("queue") || "").toLowerCase();
  }, [location.search]);
  const shouldOpenDemandQueues = useMemo(() => {
    return ["open", "queue", "all", "tagged", "for_me", "community", "mine", "ask_community", "ask-community", "urgent", "categories"].includes(explicitQueueMode);
  }, [explicitQueueMode]);
  const allOpenRows = useMemo(() => {
    const relevant = visibleRows.filter(isTaggedForMe);
    return uniqueDemandRows([...relevant, ...visibleRows, ...myOpenRows]);
  }, [myOpenRows, visibleRows]);
  const directConversationMode = Boolean(
    directDemandId && directDemandFocus === "conversation"
  );
  const directConversationRow = useMemo(
    () =>
      directDemandId
        ? allOpenRows.find(
            (row) => positiveNumber(row?.id) === directDemandId
          ) || null
        : null,
    [allOpenRows, directDemandId]
  );
  const urgentRows = useMemo(() => allOpenRows.filter(isUrgentDemand), [allOpenRows]);
  const askCommunityRows = useMemo(
    () => allOpenRows.filter(isAskCommunityDemand),
    [allOpenRows]
  );
  const taggedRows = useMemo(
    () => allOpenRows.filter(isTaggedForMe),
    [allOpenRows]
  );
  const categoryBuckets = useMemo(() => {
    const buckets = new Map<string, DemandRow[]>();

    for (const row of allOpenRows) {
      const label = categoryLabel(row);
      const rows = buckets.get(label) || [];
      rows.push(row);
      buckets.set(label, rows);
    }

    return Array.from(buckets.entries())
      .map(([label, rows]) => ({
        label,
        rows,
        urgentCount: rows.filter(isUrgentDemand).length,
      }))
      .sort((a, b) => b.rows.length - a.rows.length || a.label.localeCompare(b.label));
  }, [allOpenRows]);
  const queueLaneRows = useMemo<Record<DemandQueueLane, DemandRow[]>>(() => {
    const prioritiseDirectDemand = (rows: DemandRow[]) => {
      if (!directDemandId) return rows;
      const directIndex = rows.findIndex(
        (row) => positiveNumber(row?.id) === directDemandId
      );
      if (directIndex <= 0) return rows;
      return [rows[directIndex], ...rows.slice(0, directIndex), ...rows.slice(directIndex + 1)];
    };

    return {
      open: prioritiseDirectDemand(allOpenRows),
      tagged: prioritiseDirectDemand(taggedRows),
      for_me: prioritiseDirectDemand(visibleRows),
      mine: prioritiseDirectDemand(myOpenRows),
      ask_community: prioritiseDirectDemand(askCommunityRows),
      urgent: prioritiseDirectDemand(urgentRows),
      categories: prioritiseDirectDemand(allOpenRows),
    };
  }, [allOpenRows, askCommunityRows, directDemandId, myOpenRows, taggedRows, urgentRows, visibleRows]);
  const queueLanes = useMemo<Array<{ key: DemandQueueLane; label: string; count: number; icon: GsnIconName; detail: string }>>(
    () => [
      { key: "open", label: "All requests", count: allOpenRows.length, icon: "briefcase", detail: "Open requests, with relevant needs first" },
      { key: "tagged", label: "Tagged", count: taggedRows.length, icon: "tag", detail: "Requests mentioning your GSN handle" },
      { key: "for_me", label: "Relevant to me", count: visibleRows.length, icon: "community", detail: "Community requests you can answer" },
      { key: "mine", label: "My requests", count: myOpenRows.length, icon: "user", detail: "Needs you posted" },
      { key: "ask_community", label: "Questions", count: askCommunityRows.length, icon: "community", detail: "Questions posted through DemandBox" },
      { key: "urgent", label: "Urgent", count: urgentRows.length, icon: "alert", detail: "Needs time attention" },
      { key: "categories", label: "Need types", count: categoryBuckets.length, icon: "tag", detail: "Grouped by need type" },
    ],
    [allOpenRows.length, askCommunityRows.length, categoryBuckets.length, myOpenRows.length, taggedRows.length, urgentRows.length, visibleRows.length]
  );
  const activeQueueRows = useMemo(() => {
    const rows = queueLaneRows[activeQueueLane] || [];
    const query = requestSearch.trim().toLowerCase();
    if (!query) return rows;
    return rows.filter((row) =>
      [
        row.title,
        row.description,
        row.category,
        row.area,
        row.requester_display_name,
        row.requester_name,
        row.marketplace_name,
        row.clan_name,
      ].some((value) => safeStr(value).toLowerCase().includes(query))
    );
  }, [activeQueueLane, queueLaneRows, requestSearch]);
  const visibleRowsForDemandIntelligence = useMemo(() => {
    if (activeQueueLane === "categories") {
      return categoryBuckets.flatMap((bucket) => bucket.rows.slice(0, 4)).slice(0, isCompact ? 12 : 24);
    }
    return (queueLaneRows[activeQueueLane] || []).slice(0, isCompact ? 12 : 24);
  }, [activeQueueLane, categoryBuckets, isCompact, queueLaneRows]);

  useEffect(() => {
    const rowIds = visibleRowsForDemandIntelligence
      .map((row) => positiveNumber(row?.id))
      .filter((id) => id > 0);
    const missingIds = rowIds.filter((id) => !demandMatchesById[String(id)]);
    if (!missingIds.length) return;

    setDemandMatchesById((current) => {
      const next = { ...current };
      for (const id of missingIds) {
        next[String(id)] = { loading: true, loaded: false, count: 0, matches: [] };
      }
      return next;
    });

    for (const requestId of missingIds) {
      void getDemandSupplyMatches(requestId, { limit: 6 })
        .then((result) => {
          const matches = Array.isArray(result?.matches) ? result.matches : [];
          setDemandMatchesById((current) => ({
            ...current,
            [String(requestId)]: {
              loading: false,
              loaded: true,
              count: Number(result?.count || matches.length || 0),
              matches,
            },
          }));
          const firstMatch = matches[0];
          if (firstMatch) {
            void recordMarketplaceAttentionEvent({
              event_type: "match_available",
              shop_id: firstMatch.shop_id,
              product_id: firstMatch.product_id,
              clan_id: firstMatch.clan_id,
              source: "demand_box_intelligence",
              source_path: `/app/demand-box?demand_id=${requestId}`,
              client_event_id: `demand-match-available-${requestId}-${firstMatch.product_id}`,
            }).catch(() => null);
          }
        })
        .catch(() => {
          setDemandMatchesById((current) => ({
            ...current,
            [String(requestId)]: {
              loading: false,
              loaded: true,
              count: 0,
              matches: [],
              error: "unavailable",
            },
          }));
        });
    }
  }, [demandMatchesById, visibleRowsForDemandIntelligence]);
  useEffect(() => {
    const directLanes: DemandQueueLane[] = ["open", "tagged", "for_me", "mine", "ask_community", "urgent", "categories"];
    const normalizedQueueMode = explicitQueueMode === "ask-community" || explicitQueueMode === "community" || explicitQueueMode === "queue" || explicitQueueMode === "all" ? "open" : explicitQueueMode;

    if (directLanes.includes(normalizedQueueMode as DemandQueueLane)) {
      demandQueueIntentAppliedRef.current = true;
      setActiveQueueLane(normalizedQueueMode === "for_me" ? "open" : normalizedQueueMode as DemandQueueLane);
      return;
    }

    if (shouldOpenDemandQueues) {
      demandQueueIntentAppliedRef.current = true;
      setActiveQueueLane("open");
    }
  }, [explicitQueueMode, shouldOpenDemandQueues]);
  useEffect(() => {
    if (!directDemandId) return;
    const directRow = allOpenRows.find(
      (row) => positiveNumber(row?.id) === directDemandId
    );
    if (!directRow) return;
    demandQueueIntentAppliedRef.current = true;
    setActiveQueueLane(
      myOpenRows.some((row) => positiveNumber(row?.id) === directDemandId)
        ? "mine"
        : "open"
    );
    setShowMoreQueueRows(false);
    setOpenDemandRecordKey(String(directDemandId));
  }, [allOpenRows, directDemandId, myOpenRows, visibleRows]);
  useEffect(() => {
    if (!directDemandId || directDemandFocus !== "conversation") return;
    if (openDemandRecordKey !== String(directDemandId)) return;
    setFocusedConversationRequestId(directDemandId);
    setFocusedTradeRequestId(directTradeRecords ? directDemandId : 0);
  }, [directDemandFocus, directDemandId, directTradeRecords, openDemandRecordKey]);
  useEffect(() => {
    if (loading || demandQueueIntentAppliedRef.current) return;
    if (directDemandId || shouldOpenDemandQueues) return;
    demandQueueIntentAppliedRef.current = true;
    setActiveQueueLane("open");
  }, [directDemandId, loading, myOpenRows.length, shouldOpenDemandQueues, visibleRows.length]);
  const routeAskCommunityMode = ["ask_community", "ask-community", "market_need_pulse"].includes(demandMode);
  const hasLegacyCreateHash = location.hash === "#demand-box-create";
  const isCreateMode = demandMode === "create" || routeAskCommunityMode || hasLegacyCreateHash;
  const showCreateWorkSurface = isCreateMode || createPanelOpen;
  const currentPath = `${location.pathname}${location.search}${
    hasLegacyCreateHash ? location.hash : ""
  }`;
  const originPath = useMemo(() => {
    if (!location.state || typeof location.state !== "object") return "";
    return safeStr(
      (location.state as any).originPath || (location.state as any).from || ""
    );
  }, [location.state]);
  const demandReturnTo =
    originPath && originPath !== currentPath ? originPath : routes.marketplace;
  const demandReturnLabel =
    originPath && originPath !== currentPath ? "Back to source" : "Marketplace";

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (loading) return;
    if (!isCreateMode) return;
    if (communities.length > 1 && !createCommunityConfirmed) return;

    revealDemandCreate();
    if (routeAskCommunityMode) {
      openMarketNeedPulse();
    }

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(location.search);
      if (params.get("mode") === "create" || routeAskCommunityMode) {
        params.delete("mode");
      }
      const nextSearch = params.toString();
      const cleanUrl = `${location.pathname}${
        nextSearch ? `?${nextSearch}` : ""
      }`;
      window.history.replaceState(window.history.state, "", cleanUrl);
    }
  }, [
    communities.length,
    createCommunityConfirmed,
    isCreateMode,
    loading,
    location.pathname,
    location.search,
    openMarketNeedPulse,
    revealDemandCreate,
    routeAskCommunityMode,
  ]);

  useEffect(() => {
    if (
      loading ||
      !isCreateMode ||
      !publicDiscoverySource ||
      publicDiscoveryDraftAppliedRef.current
    ) {
      return;
    }
    publicDiscoveryDraftAppliedRef.current = true;
    const draft = readPublicDiscoveryDemandDraft();
    if (!draft) return;

    const suggestedNeed = [
      draft.query,
      draft.category ? "Category: " + draft.category : "",
    ]
      .filter(Boolean)
      .join("\n");
    setTitle((current) => current.trim() || suggestedNeed);
    setArea((current) => current.trim() || draft.area);
    showNotice(
      "success",
      "Your public search is ready here. Check the words, then tap Post need. Nothing has been posted yet."
    );
  }, [isCreateMode, loading, publicDiscoverySource]);

  useEffect(() => {
    demandMountedRef.current = true;

    return () => {
      demandMountedRef.current = false;
      demandLoadSeqRef.current += 1;

      if (
        typeof window !== "undefined" &&
        demandCreateRevealRef.current !== null
      ) {
        window.cancelAnimationFrame(demandCreateRevealRef.current);
      }
    };
  }, []);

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
          sectionLabel="DemandBox"
          title="DemandBox"
          subtitle="Loading DemandBox..."
          homeTo={routes.dashboard}
          homeLabel="Dashboard"
          backTo={demandReturnTo}
          backLabel={demandReturnLabel}
        />

        <section style={pageCard("#FFFFFF")}>
          <div
            style={{
              color: "#64748B",
              lineHeight: 1.8,
              display: "inline-flex",
              alignItems: "center",
              gap: 10,
              fontWeight: 900,
            }}
          >
            <GsnLegacyIcon name="refresh" size={30} />
            <span>Loading DemandBox...</span>
          </div>
        </section>
      </div>
    );
  }

  if (!selectedClanId) {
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
          sectionLabel="DemandBox"
          title="DemandBox"
          subtitle="Choose the community before posting your personal request."
          homeTo={routes.dashboard}
          homeLabel="Dashboard"
          backTo={demandReturnTo}
          backLabel={demandReturnLabel}
        />

        {notice ? <div style={noticeCard(notice.tone)}>{notice.text}</div> : null}

        <section style={demandBrandShell()}>
          <div style={{ ...sectionLabel(), color: "#C9D7E8" }}>
            Choose community first
          </div>

          <div
            style={{
              marginTop: 12,
              color: "#F8FBFF",
              fontSize: 28,
              fontWeight: 900,
              lineHeight: 1.15,
              maxWidth: 760,
            }}
          >
            Open Community Home first, then choose the community where this need belongs.
          </div>

          <div
            style={{
              marginTop: 12,
              ...helperText(),
              color: "#D7E3F1",
              maxWidth: 860,
            }}
          >
            Pick the community first. That helps people know where your request
            is coming from before they answer.
          </div>

          <div
            style={{
              marginTop: 18,
              display: "grid",
              gap: 10,
            }}
          >
            {communities.length > 0 ? (
              communities.map((community, index) => {
                const clanId = Number(community?.id || community?.clan_id || 0);
                const busy = selectingClanId === clanId;

                return (
                  <SecondaryButton
                    key={`${clanId || index}`}
                    onClick={() => handleChooseDemandCommunity(community)}
                    disabled={busy || !clanId}
                    busy={busy}
                    busyLabel={
                      <>
                        <span>{communityName(community, clanId)}</span>
                        <span style={{ opacity: 0.76 }}>Selecting...</span>
                      </>
                    }
                    fullWidth
                    stableHeight={58}
                    debugId={`demand-box.community-missing.${clanId || index}`}
                    style={communityChoiceStyle(false)}
                  >
                    <span>{communityName(community, clanId)}</span>
                    <span style={{ opacity: 0.76 }}>
                      Choose
                    </span>
                  </SecondaryButton>
                );
              })
            ) : (
              <div style={{ color: "#D7E3F1", lineHeight: 1.8 }}>
                No community is available yet. Create or join a community first,
                then return to DemandBox.
              </div>
            )}

            <div style={demandActionRowStyle(isCompact, 54, 168)}>
              <StableCtaLink
                to={routes.community}
                debugId="demand-box.open-community"
                stableHeight={54}
                style={demandActionStyle(54)}
              >
                {demandIconText("community", "Community", 20)}
              </StableCtaLink>
              <StableCtaLink
                to={routes.dashboard}
                debugId="demand-box.missing-community-dashboard"
                stableHeight={54}
                style={demandActionStyle(54)}
              >
                {demandIconText("home", "Dashboard", 20)}
              </StableCtaLink>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (isCreateMode && communities.length > 1 && !createCommunityConfirmed) {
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
          sectionLabel="DemandBox"
          title="Choose community"
          subtitle="Community Home holds all your communities. Pick the one this demand should come from."
          homeTo={routes.dashboard}
          homeLabel="Dashboard"
          backTo={demandReturnTo}
          backLabel={demandReturnLabel}
        />

        {notice ? <div style={noticeCard(notice.tone)}>{notice.text}</div> : null}

        <section style={demandBrandShell()}>
          <div style={{ ...sectionLabel(), color: "#C9D7E8" }}>
            Demand flow
          </div>

          <div
            style={{
              marginTop: 12,
              color: "#F8FBFF",
              fontSize: isCompact ? 28 : 34,
              fontWeight: 900,
              lineHeight: 1.12,
              maxWidth: 780,
            }}
          >
            Choose the community for this demand.
          </div>

          <div
            style={{
              marginTop: 12,
              ...helperText(),
              color: "#D7E3F1",
              maxWidth: 860,
            }}
          >
            Your request is personal. The community gives it the right trusted
            context. After you choose, GSN opens that community's marketplace
            demand form.
          </div>

          <div
            style={{
              marginTop: 14,
              display: "flex",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            <span style={badge(false)}>Step 1: choose community</span>
            <span style={badge(false)}>Step 2: fill request</span>
            <span style={badge(false)}>Step 3: post demand</span>
          </div>

          <div
            style={{
              marginTop: 18,
              display: "grid",
              gridTemplateColumns: isCompact
                ? "1fr"
                : "repeat(auto-fit, minmax(240px, 1fr))",
              gap: 10,
            }}
          >
            {communities.map((community, index) => {
              const clanId = Number(community?.id || community?.clan_id || 0);
              const active = clanId > 0 && clanId === selectedClanId;
              const busy = selectingClanId === clanId;
              const ChoiceButton = active ? PrimaryButton : SecondaryButton;

              return (
                <ChoiceButton
                  key={`${clanId || index}`}
                  onClick={() => handleChooseDemandCommunity(community)}
                  disabled={busy || !clanId}
                  busy={busy}
                  busyLabel={
                    <>
                      <span>{communityName(community, clanId)}</span>
                      <span style={{ opacity: 0.82 }}>Opening...</span>
                    </>
                  }
                  fullWidth
                  stableHeight={58}
                  debugId={`demand-box.create-community.${clanId || index}`}
                  style={communityChoiceStyle(active)}
                >
                  <span>{communityName(community, clanId)}</span>
                  <span style={{ opacity: 0.82 }}>
                    {active ? "Use this" : "Choose"}
                  </span>
                </ChoiceButton>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div
      data-gsn-demand-create-shell={showCreateWorkSurface ? "reference" : undefined}
      data-gsn-demand-landing={isCompact && !showCreateWorkSurface ? "neon" : undefined}
      style={
        showCreateWorkSurface
          ? demandCreateShellStyle(isCompact)
          : {
              maxWidth: 1180,
              margin: isCompact ? "0 -16px -16px" : "0 auto",
              padding: isCompact ? "10px 16px 24px" : undefined,
              paddingBottom: isCompact ? 24 : 40,
              display: "grid",
              gap: isCompact ? 12 : 18,
              background: isCompact
                ? "radial-gradient(circle at 0% 30%, rgba(0,219,255,0.10) 0%, rgba(0,219,255,0) 34%), radial-gradient(circle at 100% 58%, rgba(220,38,255,0.12) 0%, rgba(220,38,255,0) 36%), #02182B"
                : undefined,
            }
      }
    >
      {showCreateWorkSurface || !isCompact ? (
        <PageTopNav
          sectionLabel="DemandBox"
          title={
            isCreateMode
              ? `${currentMarketplaceName} DemandBox`
              : "DemandBox"
          }
          subtitle={
            isCreateMode
              ? `You are posting from ${currentMarketplaceName}.`
              : "Ask for what you need, from the right community, with trust attached."
          }
          homeTo={routes.dashboard}
          homeLabel="Dashboard"
          backTo={demandReturnTo}
          backLabel={demandReturnLabel}
        />
      ) : null}

      {notice ? <div style={noticeCard(notice.tone)}>{notice.text}</div> : null}
      {myOpenRows.some((row) => row.visibility_scope === "public" && row.external_publication_authorized === true) ? (
        <SocialPublicationControls
          compact={isCompact}
          sources={[
            { key: "public-shop", source_type: "public_shop", label: "My GSN Shop", description: "The rich public shop preview." },
            ...myOpenRows
              .filter((row) => row.visibility_scope === "public" && row.external_publication_authorized === true && Number(row.id || 0) > 0)
              .map<SocialPublicationSource>((row) => ({
                key: `demand-box:${row.id}`,
                source_type: "demand_box",
                source_id: Number(row.id),
                label: `Public DemandBox: ${safeStr(row.title) || `Request ${row.id}`}`,
                description: "Externally publishable only while public, authorised and open.",
              })),
          ]}
          onNotice={(tone, text) => showNotice(tone === "error" ? "error" : "success", text)}
        />
      ) : null}
      {purchaseContinuation ? (
        <div
          data-demand-box-purchase-continuation="reused"
          style={{
            ...noticeCard("success"),
            display: "grid",
            gap: 5,
          }}
        >
          <strong>Existing private request reopened</strong>
          <span>
            Saved terms: {purchaseContinuation.productTitle}, quantity{" "}
            {purchaseContinuation.quantity}, {purchaseContinuation.fulfilmentMethod}.
          </span>
          <span>Current stage: {purchaseContinuation.currentStage}.</span>
          <span>
            New selections made in the Shop did not amend these saved terms.
            Continue in this conversation to agree any change.
          </span>
          {purchaseContinuation.originSource === "spotlight" ? (
            <span>The original Spotlight source remains attached.</span>
          ) : null}
        </div>
      ) : null}
      {settledPurchaseCompanion && !purchaseCompanionDismissed ? (
        <PostPurchaseSupplyCompanionModal
          productId={settledPurchaseCompanion.productId}
          productTitle={settledPurchaseCompanion.productTitle}
          clanId={settledPurchaseCompanion.clanId}
          demandArea={settledPurchaseCompanion.demandArea}
          onClose={() => {
            setPurchaseCompanionDismissed(true);
            try {
              window.sessionStorage.setItem(
                `gsn:post-purchase-companion:${settledPurchaseCompanion.demandId}:${settledPurchaseCompanion.productId}:${settledPurchaseCompanion.clanId}`,
                "shown"
              );
            } catch {
            }
          }}
        />
      ) : null}

      {marketNeedPulseOpen ? (
        <Suspense fallback={null}>
          <CommunityNoticeModal
            open
            communityName={currentCommunityName}
            busy={marketNeedPulsePosting}
            mode="market_need_pulse"
            pulseDestination="demand_box"
            clanId={selectedClanId}
            onClose={() => setMarketNeedPulseOpen(false)}
            onSubmit={submitMarketNeedPulse}
          />
        </Suspense>
      ) : null}

      {!showCreateWorkSurface && !directConversationMode ? (
      <section
        data-gsn-demand-front-door="simple"
        style={isCompact ? { display: "grid", gap: 12 } : demandHumanHeroShell(false)}
      >
        {isCompact ? (
          <>
            <StableCtaLink
              to={routes.community}
              kind="soft"
              debugId="demand-box.community-selector"
              stableHeight={52}
              style={{
                width: "100%",
                minHeight: 52,
                padding: "0 14px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                borderRadius: 17,
                color: "#F8FBFF",
                background: "linear-gradient(180deg, rgba(6,45,77,0.96) 0%, rgba(3,29,51,0.98) 100%)",
                border: "1px solid #FFD36E",
                boxShadow:
                  "0 0 0 1px rgba(255,255,255,0.10) inset, 0 0 10px rgba(255,201,76,0.72), 0 0 20px rgba(255,184,44,0.28)",
                fontSize: 16,
                fontWeight: 900,
              }}
            >
              <span style={{ minWidth: 0, display: "flex", alignItems: "center", gap: 9 }}>
                <GsnLegacyIcon name="community" size={27} />
                <span style={{ minWidth: 0, display: "grid", gap: 1, overflow: "hidden" }}>
                  <span style={{ color: "#587087", fontSize: 9, fontWeight: 900, letterSpacing: "0.06em", textTransform: "uppercase" }}>
                    Selected community
                  </span>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {currentMarketplaceName}
                  </span>
                </span>
                <span aria-hidden="true" style={{ color: "#587087", fontSize: 18, lineHeight: 1 }}>?</span>
              </span>
              <span aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }}>{"\u203A"}</span>
            </StableCtaLink>

            <div
              data-gsn-demand-human-hero="market"
              style={{
                minHeight: 154,
                position: "relative",
                overflow: "hidden",
                backgroundImage: `linear-gradient(90deg, rgba(2,18,32,0.60) 0%, rgba(2,18,32,0.12) 72%), url("${demandBoxOpportunityHero}")`,
                backgroundPosition: "center 42%",
                backgroundSize: "cover",
                boxShadow: "0 14px 30px rgba(0,0,0,0.26)",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  left: 20,
                  bottom: 20,
                  color: "#FFFFFF",
                  textShadow: "0 3px 12px rgba(0,0,0,0.70)",
                }}
              >
                <div style={{ fontSize: 30, fontWeight: 950, fontStyle: "italic", letterSpacing: "-0.05em" }}>
                  GSN
                </div>
                <div style={{ marginTop: -2, fontSize: 13, fontWeight: 900 }}>
                  People helping people
                </div>
              </div>
            </div>
          </>
        ) : null}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr",
            gap: 12,
            alignItems: "start",
            width: "100%",
            maxWidth: isCompact ? "none" : 650,
          }}
        >
          <div>
            <div style={{ ...sectionLabel(), color: "#F1C96A", display: isCompact ? "none" : undefined }}>
              DemandBox
            </div>

            <div
              style={{
                marginTop: 8,
                display: isCompact ? "none" : undefined,
                color: "#F8FBFF",
                fontWeight: 900,
                fontSize: isCompact ? 29 : 38,
                lineHeight: 1.06,
                textShadow: "0 3px 14px rgba(0,0,0,0.34)",
              }}
            >
              Find what you need
            </div>

            <div
              style={{
                marginTop: 8,
                display: isCompact ? "none" : undefined,
                maxWidth: 520,
                color: "#E6EEF7",
                fontSize: isCompact ? 14 : 16,
                fontWeight: 700,
                lineHeight: 1.45,
                textShadow: "0 2px 10px rgba(0,0,0,0.36)",
              }}
            >
              Ask, request or get help from people in {currentCommunityName}.
            </div>

            <div data-gsn-demand-hero-actions="post-search" style={demandHeroActionRowStyle(isCompact)}>
              <PrimaryButton
                onClick={() => {
                  openCreateDemandPanel();
                }}
                debugId="demand-box.create"
                stableHeight={isCompact ? 52 : 54}
                style={{
                  ...demandHeroPrimaryActionStyle(isCompact),
                  ...(isCompact
                    ? {
                        borderRadius: 20,
                        border: "1px solid #55E8FF",
                        boxShadow:
                          "0 0 9px rgba(0,224,255,0.82), 0 0 18px rgba(221,43,255,0.50), inset 0 1px 0 rgba(255,255,255,0.26)",
                      }
                    : {}),
                }}
              >
                {isCompact ? (
                  <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 9 }}>
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      width="22"
                      height="22"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="8" y="3" width="8" height="12" rx="4" />
                      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M8.5 21h7" />
                    </svg>
                    <span>Post a need</span>
                  </span>
                ) : (
                  demandIconText("document", "Post a need", 20)
                )}
              </PrimaryButton>
              {isCompact ? (
                <label
                  data-gsn-demand-request-search="compact"
                  style={{
                    minWidth: 0,
                    minHeight: isCompact ? 52 : 54,
                    display: "grid",
                    gridTemplateColumns: "auto minmax(0, 1fr)",
                    alignItems: "center",
                    gap: isCompact ? 6 : 8,
                    padding: isCompact ? "0 10px" : "0 12px",
                    borderRadius: isCompact ? 20 : 16,
                    border: "1px solid rgba(94,217,255,0.62)",
                    background: isCompact ? "rgba(2,28,50,0.88)" : "#F8FBFF",
                    color: isCompact ? "#F8FBFF" : "#29445E",
                    boxShadow: isCompact
                      ? "0 0 8px rgba(0,224,255,0.42), inset 0 1px 0 rgba(255,255,255,0.10)"
                      : undefined,
                  }}
                >
                  <GsnLegacyIcon name="search" size={isCompact ? 18 : 20} />
                  <input
                    type="search"
                    value={requestSearch}
                    onChange={(event) => {
                      setRequestSearch(event.target.value);
                      setShowMoreQueueRows(true);
                    }}
                    placeholder={isCompact ? "Search" : "Search requests"}
                    aria-label="Search requests"
                    style={{
                      width: "100%",
                      minWidth: 0,
                      minHeight: isCompact ? 50 : 52,
                      border: 0,
                      outline: 0,
                      background: "transparent",
                      color: "inherit",
                      font: "inherit",
                      fontSize: isCompact ? 14 : undefined,
                    }}
                  />
                </label>
              ) : null}
            </div>

            <div
              style={{
                marginTop: 10,
                display: isCompact ? "none" : "flex",
                gap: 8,
                flexWrap: "wrap",
              }}
              data-gsn-demand-facts="compact"
            >
              <span
                style={{
                  ...badge(false),
                  background: "rgba(3,17,31,0.68)",
                  color: "#F8FBFF",
                  border: "1px solid rgba(255,255,255,0.18)",
                }}
              >
                All {allOpenRows.length} {"\u00B7"} Mine {myOpenRows.length}
              </span>
            </div>
          </div>
        </div>
      </section>
      ) : null}

      {!showCreateWorkSurface && selectedClanId && canManageRelayPolicy && !isCompact ? (
        <details style={detailsShell()}>
          <StableDisclosureSummary
            style={detailsSummary()}
            stableHeight={52}
            debugId="demand-box.relay-policy.summary"
          >
            <span>Community search settings</span>
            <span style={{ color: "#64748B", fontSize: 13 }}>
              {relayPolicy?.outbound_enabled || relayPolicy?.inbound_enabled
                ? "Configured"
                : "Off"}
            </span>
          </StableDisclosureSummary>
          <div style={{ padding: "0 18px 18px", display: "grid", gap: 12 }}>
            <div style={helperText()}>
              Relay is one hop only. The requester must opt in, this community must
              allow requests to leave, and the receiving community must allow them in.
              Private Ask Person requests are never relayed.
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <span style={badge(Boolean(relayPolicy?.outbound_enabled))}>
                Outbound {relayPolicy?.outbound_enabled ? "on" : "off"}
              </span>
              <span style={badge(Boolean(relayPolicy?.inbound_enabled))}>
                Inbound {relayPolicy?.inbound_enabled ? "on" : "off"}
              </span>
              <span style={badge(false)}>Policy version {relayPolicy?.version || 0}</span>
            </div>
            {canManageRelayPolicy ? (
              <div style={demandActionRowStyle(isCompact, 52, 180, 0)}>
                <SecondaryButton
                  onClick={() =>
                    void handleSaveRelayPolicy(
                      !relayPolicy?.outbound_enabled,
                      Boolean(relayPolicy?.inbound_enabled)
                    )
                  }
                  disabled={savingRelayPolicy}
                  busy={savingRelayPolicy}
                  busyLabel="Saving..."
                  debugId="demand-box.relay-policy.outbound"
                  style={demandActionStyle(52)}
                >
                  {relayPolicy?.outbound_enabled ? "Turn outbound off" : "Allow outbound"}
                </SecondaryButton>
                <SecondaryButton
                  onClick={() =>
                    void handleSaveRelayPolicy(
                      Boolean(relayPolicy?.outbound_enabled),
                      !relayPolicy?.inbound_enabled
                    )
                  }
                  disabled={savingRelayPolicy}
                  busy={savingRelayPolicy}
                  busyLabel="Saving..."
                  debugId="demand-box.relay-policy.inbound"
                  style={demandActionStyle(52)}
                >
                  {relayPolicy?.inbound_enabled ? "Turn inbound off" : "Allow inbound"}
                </SecondaryButton>
              </div>
            ) : null}
          </div>
        </details>
      ) : null}

      {showCreateWorkSurface ? (
      <section
        id="demand-box-create"
        data-gsn-demand-create-card="premium"
        style={demandCreateCardStyle(isCompact)}
      >
        <GsnFaintWatermarkField variant="single" />
        <div
          data-gsn-demand-create-hero="text-first"
          style={demandCreateHeroStyle(isCompact)}
        >
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                minHeight: 28,
                padding: "4px 12px",
                borderRadius: 999,
                color: "#FFFFFF",
                background: "linear-gradient(180deg, #51B9F4 0%, #2087D8 100%)",
                boxShadow: "0 7px 16px rgba(20,132,216,0.24)",
                fontSize: 12,
                fontWeight: 900,
                letterSpacing: 0.5,
                textTransform: "uppercase",
              }}
            >
              Post a need
            </div>
            <div
              style={{
                marginTop: 8,
                color: "#07182F",
                fontSize: isCompact ? 22 : 30,
                fontWeight: 900,
                lineHeight: 1.04,
                textWrap: "balance",
              }}
            >
              {"What do you need?"}
            </div>
            <div
              style={{
                marginTop: 9,
                color: "#405A76",
                fontSize: isCompact ? 13 : 15,
                fontWeight: 800,
                lineHeight: 1.4,
              }}
            >
              Write or record.
            </div>
          </div>
        </div>

        {!isCreateMode ? (
          <div
            style={{
              marginTop: 4,
              display: "flex",
              alignItems: "center",
              gap: 6,
              flexWrap: "wrap",
            }}
          >
            <SecondaryButton
              type="button"
              aria-label="Close"
              debugId="demand-box.create.close"
              onClick={() => setCreatePanelOpen(false)}
              stableHeight={36}
              style={{
                ...demandActionStyle(36),
                width: 36,
                minWidth: 36,
                padding: 0,
                borderRadius: 999,
                fontSize: 24,
                lineHeight: 1,
                fontWeight: 700,
              }}
            >
              <span aria-hidden="true">{"\u00D7"}</span>
            </SecondaryButton>
            <details
              data-gsn-demand-community-context="selected"
              style={{
                flex: "1 1 210px",
                minWidth: 0,
                border: "1px solid rgba(79,139,211,0.20)",
                borderRadius: 14,
                background: "#F8FBFF",
                overflow: "hidden",
              }}
            >
              <StableDisclosureSummary
                style={{
                  ...detailsSummary(),
                  minWidth: 0,
                  padding: "0 10px",
                  fontSize: 12,
                }}
                stableHeight={36}
                debugId="demand-box.change-community.summary"
              >
                <span style={{ minWidth: 0, display: "grid", gap: 1, overflow: "hidden" }}>
                  <span style={{ color: "#587087", fontSize: 9, fontWeight: 900, letterSpacing: "0.06em", textTransform: "uppercase" }}>
                    Selected community
                  </span>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {currentMarketplaceName}
                  </span>
                </span>
                <span aria-hidden="true" style={{ color: "#587087", fontSize: 18, lineHeight: 1 }}>?</span>
              </StableDisclosureSummary>

          <div
            style={{
              padding: "0 14px 14px",
              display: "grid",
              gridTemplateColumns: isCompact
                ? "1fr"
                : "repeat(auto-fit, minmax(220px, 1fr))",
              gap: 10,
            }}
          >
            {communities.length > 0 ? (
              communities.map((community, index) => {
                const clanId = Number(community?.id || community?.clan_id || 0);
                const active = clanId > 0 && clanId === selectedClanId;
                const busy = selectingClanId === clanId;
                const ChoiceButton = active ? PrimaryButton : SecondaryButton;

                return (
                  <ChoiceButton
                    key={`${clanId || index}`}
                    onClick={() => handleChooseDemandCommunity(community)}
                    disabled={busy || !clanId}
                    busy={busy}
                    busyLabel={
                      <>
                        <span>{communityName(community, clanId)}</span>
                        <span style={{ opacity: 0.82 }}>Selecting...</span>
                      </>
                    }
                    fullWidth
                    stableHeight={58}
                    debugId={`demand-box.form-community.${clanId || index}`}
                    style={communityChoiceStyle(active)}
                  >
                    <span>{communityName(community, clanId)}</span>
                    <span style={{ opacity: 0.82 }}>
                      {active ? "Selected" : "Choose"}
                    </span>
                  </ChoiceButton>
                );
              })
            ) : (
              <div style={{ color: "#64748B", lineHeight: 1.8 }}>
                No community is available yet. Create or join one first.
              </div>
            )}
          </div>
        </details>
          </div>
        ) : null}

        {demandBoxFeatureOff ? (
          <div
            style={{
              marginTop: 12,
              ...noticeCard("error"),
            }}
          >
            {demandBoxFeatureOffText} Existing DemandBox requests can still be
            reviewed or closed; new requests are paused by this domain policy.
          </div>
        ) : null}

        <div
          data-gsn-demand-create-form="simple"
          style={{
            position: "relative",
            zIndex: 1,
            marginTop: isCompact ? 8 : 18,
            width: "100%",
            minWidth: 0,
            maxWidth: "100%",
            boxSizing: "border-box",
            display: "grid",
            gridTemplateColumns: "1fr",
            gap: isCompact ? 10 : 18,
            alignItems: "start",
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                minWidth: 0,
                display: "grid",
                gridTemplateColumns: isCompact ? "1fr" : "1fr 1fr",
                gap: isCompact ? 8 : 12,
              }}
            >
              <div style={{ gridColumn: isCompact ? "auto" : "1 / span 2", order: 1 }}>
                <div style={{ marginBottom: 8 }}>
                  {demandCreateFieldLabel("Say or type what you need")}
                </div>
                <UnifiedVoiceTextComposer
                  text={title}
                  onTextChange={(value) => {
                    setTitle(value);
                    setDescription("");
                  }}
                  voiceFile={voiceFile}
                  onVoiceChange={setVoiceFile}
                  onVoiceRecordingChange={setVoiceRecording}
                  voiceRecording={voiceRecording}
                  debugPrefix="demand-box.request"
                  placeholder="Tell us what you need and any useful detail"
                  textareaLabel="What do you need?"
                  startLabel="Record your need"
                  disabled={creating}
                  attachmentOpen={demandDetailsOpen}
                  attachmentLabel="Add details, privacy or a photo"
                  onAttachmentToggle={() => setDemandDetailsOpen((current) => !current)}
                  minHeight={isCompact ? 168 : 184}
                />
                <div
                  data-gsn-demand-default-audience="true"
                  style={{
                    marginTop: 9,
                    width: "100%",
                    minWidth: 0,
                    maxWidth: "100%",
                    boxSizing: "border-box",
                    minHeight: 42,
                    padding: "8px 11px",
                    borderRadius: 14,
                    border: "1px solid rgba(79,139,211,0.18)",
                    background: "rgba(255,255,255,0.76)",
                    color: "#31506D",
                    display: "grid",
                    gridTemplateColumns: "minmax(0, 1fr) auto",
                    alignItems: "center",
                    gap: 10,
                    fontSize: 12.5,
                    fontWeight: 850,
                  }}
                >
                  <span style={{ display: "block", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {visibilityScope === DEMAND_VISIBILITY_PROTECTED
                      ? "Private - one community member"
                      : "Community - " + currentMarketplaceName}
                  </span>
                  <span style={{ color: "#587087", whiteSpace: "nowrap", flexShrink: 0 }}>
                    Change
                  </span>
                </div>
              </div>
              <details
                open={demandDetailsOpen}
                onToggle={(event) => setDemandDetailsOpen(event.currentTarget.open)}
                style={{
                  ...detailsShell(),
                  width: "100%",
                  minWidth: 0,
                  maxWidth: "100%",
                  boxSizing: "border-box",
                  gridColumn: isCompact ? "auto" : "1 / span 2",
                  order: 2,
                  borderRadius: 20,
                  border: "1px solid rgba(79,139,211,0.20)",
                  boxShadow: "0 12px 24px rgba(22,76,132,0.10)",
                }}
              >
                <StableDisclosureSummary
                  style={{
                    ...detailsSummary(),
                    width: "100%",
                    minWidth: 0,
                    maxWidth: "100%",
                    boxSizing: "border-box",
                    padding: isCompact ? "0 12px" : "0 14px",
                    display: "grid",
                    gridTemplateColumns: "minmax(0, 1fr) auto",
                  }}
                  stableHeight={58}
                  debugId="demand-box.more-options"
                >
                  <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    Add details
                  </span>
                  <span
                    style={{
                      maxWidth: "100%",
                      justifySelf: "end",
                      padding: isCompact ? "5px 8px" : "5px 10px",
                      borderRadius: 999,
                      color: "#3F5570",
                      background: "#EDF4FC",
                      border: "1px solid rgba(79,139,211,0.18)",
                      fontSize: isCompact ? 11 : 12,
                      fontWeight: 900,
                      whiteSpace: "nowrap",
                    }}
                  >
                    Optional
                  </span>
                </StableDisclosureSummary>
                <div
                  style={{
                    minWidth: 0,
                    padding: "0 18px 18px",
                    display: "grid",
                    gridTemplateColumns: isCompact ? "1fr" : "1fr 1fr",
                    gap: 12,
                  }}
                >
                <div>
                  <label htmlFor="demand-box-category" style={sectionLabel()}>Need type</label>
                  <select
                    id="demand-box-category"
                    data-gsn-demand-category-selector="true"
                    aria-label="Need type"
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                    style={{ ...inputStyle(), marginTop: 8 }}
                  >
                    <option value="">Let GSN use my words</option>
                    {DEMAND_CATEGORY_CHOICES.map((choice) => (
                      <option key={choice.value} value={choice.value}>
                        {choice.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="demand-box-area" style={sectionLabel()}>Area</label>
                  <input
                    id="demand-box-area"
                    value={area}
                    onChange={(event) => setArea(event.target.value)}
                    placeholder="Optional area"
                    style={{ ...inputStyle(), marginTop: 8 }}
                  />
                </div>

                <div style={{ gridColumn: isCompact ? "auto" : "1 / span 2" }}>
                  <div style={sectionLabel()}>Who can see it?</div>
                  <div
                    data-gsn-demand-privacy-route="true"
                    style={{
                      marginTop: 8,
                      display: "grid",
                      gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                      gap: 10,
                    }}
                  >
                    <SecondaryButton
                      type="button"
                      debugId="demand-box.visibility.community"
                      stableHeight={48}
                      aria-pressed={visibilityScope === DEMAND_VISIBILITY_COMMUNITY}
                      style={demandVisibilityChoiceStyle(
                        visibilityScope === DEMAND_VISIBILITY_COMMUNITY
                      )}
                      onClick={() => setVisibilityScope(DEMAND_VISIBILITY_COMMUNITY)}
                    >
                      {demandIconText("community", "Community", 20)}
                    </SecondaryButton>
                    <SecondaryButton
                      type="button"
                      debugId="demand-box.visibility.protected-target"
                      stableHeight={48}
                      aria-pressed={visibilityScope === DEMAND_VISIBILITY_PROTECTED}
                      style={demandVisibilityChoiceStyle(
                        visibilityScope === DEMAND_VISIBILITY_PROTECTED
                      )}
                      onClick={() => setVisibilityScope(DEMAND_VISIBILITY_PROTECTED)}
                    >
                      {demandIconText("lock", "One person", 20)}
                    </SecondaryButton>
                  </div>
                  <div style={{ marginTop: 7, ...helperText(), fontSize: 12 }}>
                    {visibilityScope === DEMAND_VISIBILITY_PROTECTED
                      ? "Only you and the chosen person can see it."
                      : "Members in this community can see it."}
                  </div>
                </div>

                {visibilityScope === DEMAND_VISIBILITY_PROTECTED ? (
                  <div style={{ gridColumn: isCompact ? "auto" : "1 / span 2" }}>
                    <label htmlFor="demand-box-person" style={sectionLabel()}>Choose person</label>
                    <input
                      id="demand-box-person"
                      value={targetHandle}
                      onChange={(event) => setTargetHandle(event.target.value)}
                      placeholder="@GSN-U-RESPONDER"
                      list="demand-box-gsn-member-handles"
                      autoCapitalize="characters"
                      style={{ ...inputStyle(), marginTop: 8 }}
                    />
                    {tagHandleOptions.length > 0 ? (
                      <datalist id="demand-box-gsn-member-handles">
                        {tagHandleOptions.map((member) => (
                          <option key={member.gsnId} value={member.gsnId}>
                            {member.label}
                            {member.role ? " - " + member.role : ""}
                          </option>
                        ))}
                      </datalist>
                    ) : null}
                    <div style={{ marginTop: 6, ...helperText(), fontSize: 12 }}>
                      Choose a GSN member. Do not enter a phone number.
                    </div>
                    {normalizedTargetHandle ? (
                      <div
                        data-gsn-demand-tag-preview="true"
                        style={{
                          marginTop: 8,
                          padding: "10px 11px",
                          borderRadius: 12,
                          border: selectedTagMember
                            ? "1px solid rgba(18, 107, 75, 0.26)"
                            : "1px solid rgba(153, 105, 20, 0.28)",
                          background: selectedTagMember
                            ? "rgba(18, 107, 75, 0.07)"
                            : "rgba(153, 105, 20,0.07)",
                        }}
                      >
                        <span style={badge(Boolean(selectedTagMember))}>
                          {selectedTagMember ? "Matched community member" : "Handle check"}
                        </span>
                        <div style={{ marginTop: 7, ...helperText(), fontSize: 12 }}>
                          {selectedTagMember
                            ? "Ready to send this privately to " + selectedTagMember.label + " (" + selectedTagMember.gsnId + ")."
                            : normalizedTargetHandle + " must match an active member's GSN handle or ID in this community."}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <div>
                <label htmlFor="demand-box-urgency" style={sectionLabel()}>Urgency</label>
                <select
                  id="demand-box-urgency"
                  value={urgency}
                  onChange={(e) => setUrgency(e.target.value)}
                  style={{ ...inputStyle(), marginTop: 8 }}
                >
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="low">Low</option>
                </select>
              </div>

              <div>
                <label htmlFor="demand-box-payment" style={sectionLabel()}>Payment</label>
                <select
                  id="demand-box-payment"
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                  style={{ ...inputStyle(), marginTop: 8 }}
                >
                  <option value="">Choose if needed</option>
                  <option value="Pay now">Pay now</option>
                  <option value="Pay later">Pay later</option>
                  <option value="Trust credit">Trust credit</option>
                  <option value="Negotiable">Negotiable</option>
                  <option value="Support / no payment">Support / no payment</option>
                </select>
              </div>

              <div>
                <label htmlFor="demand-box-evidence" style={sectionLabel()}>Proof needed</label>
                <select
                  id="demand-box-evidence"
                  value={responseEvidence}
                  onChange={(e) => setResponseEvidence(e.target.value)}
                  style={{ ...inputStyle(), marginTop: 8 }}
                >
                  <option value="">Choose if needed</option>
                  <option value="Please share your GSN ID before work starts">
                    Share GSN ID first
                  </option>
                  <option value="Please share your TrustSlip before work starts">
                    Share TrustSlip first
                  </option>
                  <option value="Please confirm GSN ID and TrustSlip before work starts">
                    GSN ID and TrustSlip
                  </option>
                  <option value="No extra evidence needed before response">
                    No extra evidence
                  </option>
                </select>
              </div>
              <div style={{ gridColumn: isCompact ? "auto" : "1 / span 2" }}>
                <label style={sectionLabel()}>Attachments</label>
                <div style={{ marginTop: 8, display: "grid", gap: 8 }}>
                  <input
                    type="file"
                    data-gmfn-action-root="true"
                    data-cta-id="demand-box.request.attachment-file"
                    accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
                    style={{ width: "100%", maxWidth: "100%", minWidth: 0, boxSizing: "border-box" }}
                    onChange={(event) => {
                      const selected = event.target.files?.[0] || null;
                      setRequestMediaFile(selected);
                      setRequestMediaLink("");
                      setRequestMediaKind(selected?.type.startsWith("video/") ? "video" : "image");
                    }}
                  />
                  <input
                    type="url"
                    value={requestMediaLink}
                    onChange={(event) => {
                      setRequestMediaLink(event.target.value);
                      if (event.target.value) setRequestMediaFile(null);
                    }}
                    placeholder="Optional link"
                    aria-label="Attachment link"
                    style={{ ...inputStyle(), marginTop: 0 }}
                  />
                  <span style={{ ...helperText(), fontSize: 12 }}>
                    Optional: add one photo, short video or link.
                  </span>
                  {requestMediaFile ? <span style={{ color: "#587087", fontSize: 12 }}>{requestMediaFile.name}</span> : null}
                </div>
              </div>

              <div>
                <label htmlFor="demand-box-expiry" style={sectionLabel()}>Hours open</label>
                <input
                  id="demand-box-expiry"
                  type="number"
                  min="1"
                  max="168"
                  value={expiresInHours}
                  onChange={(e) => setExpiresInHours(e.target.value)}
                  placeholder="72 hours"
                  style={{ ...inputStyle(), marginTop: 8 }}
                />
              </div>

              <div style={{ ...innerCard("#F8FBFF"), gridColumn: isCompact ? "auto" : "1 / span 2" }}>
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    color: "#0B1F33",
                    fontWeight: 800,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={allowTrustCredit}
                    onChange={(e) => setAllowTrustCredit(e.target.checked)}
                  />
                  Trust credit may be discussed
                </label>
              </div>

              {safeStr(me?.profile_image_url) ? (
                <div
                  data-gsn-demand-photo-consent="true"
                  style={{ ...innerCard("#F8FBFF"), gridColumn: isCompact ? "auto" : "1 / span 2" }}
                >
                  <label
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 10,
                      color: "#0B1F33",
                      fontWeight: 800,
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={showSenderPhoto}
                      onChange={(e) => setShowSenderPhoto(e.target.checked)}
                    />
                    <img
                      src={resolveProfileImageUrl(me?.profile_image_url)}
                      alt=""
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: 999,
                        objectFit: "cover",
                        border: "1px solid rgba(13,95,168,0.16)",
                      }}
                    />
                    <span>
                      Include my current profile photo beside this request.
                      <span style={{ display: "block", marginTop: 5, color: "#587087", fontSize: 12, fontWeight: 700 }}>
                        Included by default. Turn this off before posting if you do not want to share it. A photo helps recognition but does not prove reliability.
                      </span>
                    </span>
                  </label>
                </div>
              ) : null}

              <div style={{ ...innerCard("#F8FBFF"), gridColumn: isCompact ? "auto" : "1 / span 2" }}>
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    color: "#0B1F33",
                    fontWeight: 800,
                    cursor:
                      visibilityScope === DEMAND_VISIBILITY_COMMUNITY
                        ? "pointer"
                        : "not-allowed",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={allowOneHopRelay}
                    disabled={visibilityScope !== DEMAND_VISIBILITY_COMMUNITY}
                    onChange={(e) => setAllowOneHopRelay(e.target.checked)}
                  />
                  Search one more community if needed
                </label>
                <div style={{ marginTop: 8, ...helperText(), fontSize: 12 }}>
                  GSN checks only one permitted community. You can stop it later.
                </div>
              </div>
                </div>
              </details>
            </div>

            <div style={demandActionRowStyle(isCompact, 64, 180, 16)}>
              <PrimaryButton
                onClick={() => handleCreateDemand()}
                disabled={creating || voiceRecording}
                busy={creating}
                busyLabel="Posting..."
                fullWidth
                stableHeight={64}
                debugId="demand-box.post"
                style={{
                  ...demandActionStyle(64),
                  borderRadius: 24,
                  border: "3px solid rgba(242,199,102,0.92)",
                  background:
                    "linear-gradient(180deg, #1685F0 0%, #0756C7 56%, #043C9B 100%)",
                  boxShadow:
                    "0 16px 30px rgba(4,62,156,0.34), 0 0 16px rgba(31,203,255,0.20), inset 0 2px 0 rgba(255,255,255,0.28)",
                  fontSize: 18,
                }}
              >
                {demandIconText(
                  "megaphone",
                  voiceRecording ? "Stop recording first" : "Post need",
                  24
                )}
              </PrimaryButton>
            </div>
            {voiceRecording ? (
              <div style={{ ...helperText(), fontSize: 12, textAlign: "center" }}>
                Tap Stop above. Post need unlocks when your voice note is ready.
              </div>
            ) : null}
          </div>
        </div>
      </section>
      ) : null}

      {!showCreateWorkSurface && directConversationMode ? (
        <section
          data-gsn-demand-direct-continuation="conversation"
          style={
            isCompact
              ? {
                  display: "grid",
                  gap: 12,
                  padding: 12,
                  borderRadius: 22,
                  background: "#F8FBFF",
                  border: "1px solid rgba(94,217,255,0.72)",
                  boxShadow:
                    "0 0 10px rgba(0,224,255,0.52), 0 0 22px rgba(221,43,255,0.28)",
                }
              : { ...pageCard("#FFFFFF"), padding: 20, display: "grid", gap: 14 }
          }
        >
          {isCompact ? (
            <header
              data-gsn-demand-focused-header="true"
              style={{
                display: "grid",
                gridTemplateColumns: "auto minmax(0, 1fr) auto",
                alignItems: "center",
                gap: 6,
                margin: "-2px -2px 0",
                padding: "2px 0 0",
                color: "#F8FBFF",
              }}
            >
              <StableCtaLink
                to={routes.dashboard}
                kind="soft"
                debugId="demand-box.focused.menu"
                stableHeight={42}
                style={{ minWidth: 72, borderRadius: 12, fontSize: 11.5, fontWeight: 900 }}
              >
                {"\u2630"} Menu
              </StableCtaLink>
              <div style={{ minWidth: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, fontSize: 17, fontWeight: 950, letterSpacing: "-0.03em" }}>
                <GsnLegacyIcon name="briefcase" size={22} decorative />
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Demand Box</span>
              </div>
              <StableCtaLink
                to={routes.marketplace}
                kind="soft"
                debugId="demand-box.focused.tools"
                stableHeight={42}
                style={{ minWidth: 72, borderRadius: 12, fontSize: 11.5, fontWeight: 900 }}
              >
                {"\u2692"} Tools
              </StableCtaLink>
            </header>
          ) : null}
          <div style={{ display: "grid", gap: 5 }}>
            <div style={sectionLabel()}>Private purchase conversation</div>
            <div
              style={{
                color: "#0B1F33",
                fontSize: isCompact ? 25 : 30,
                fontWeight: 950,
                lineHeight: 1.08,
              }}
            >
              Continue with the seller
            </div>
            <div style={{ ...helperText(), color: "#49647D" }}>
              Agree the price, payment and delivery in this private conversation.
            </div>
          </div>

          {directConversationRow ? (
            renderDemandRecord(
              directConversationRow,
              isMineRow(directConversationRow, me) ? "owner" : "community",
              `demand-box.direct.${directDemandId}`,
              {
                canClose: isMineRow(directConversationRow, me),
                index: 0,
              }
            )
          ) : (
            <div style={{ ...innerCard("#F8FBFF"), display: "grid", gap: 10 }}>
              <strong style={{ color: "#0B1F33" }}>
                GSN could not reopen this request.
              </strong>
              <span style={{ ...helperText(), color: "#49647D" }}>
                Open your requests and choose the saved conversation.
              </span>
              <StableCtaLink
                to="/app/demand-box?queue=mine"
                fullWidth
                stableHeight={48}
                debugId="demand-box.direct.recover"
              >
                Open my requests
              </StableCtaLink>
            </div>
          )}

          <StableCtaLink
            to={demandReturnTo}
            fullWidth
            stableHeight={48}
            debugId="demand-box.direct.back"
          >
            {demandReturnLabel}
          </StableCtaLink>
        </section>
      ) : null}

      {!showCreateWorkSurface && !directConversationMode ? (
        <section
          id="demand-box-queue-board"
          data-gsn-demand-queue="simple"
          style={
            isCompact
              ? { padding: 0, background: "transparent" }
              : { ...pageCard("#FFFFFF"), padding: 20 }
          }
        >
          {!isCompact ? (
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 12,
                flexWrap: "wrap",
                alignItems: "flex-start",
              }}
            >
              <div style={{ minWidth: 0, flex: "1 1 320px" }}>
                <div style={sectionLabel()}>Needs</div>
                <div
                  style={{
                    marginTop: 8,
                    color: "#0B1F33",
                    fontSize: 30,
                    fontWeight: 900,
                    lineHeight: 1.12,
                  }}
                >
                  Can you help?
                </div>
              </div>
            </div>
          ) : null}

          {!isCompact ? (
            <label
              data-gsn-demand-request-search="desktop"
              style={{
                marginTop: 14,
                minHeight: 46,
                display: "grid",
                gridTemplateColumns: "auto minmax(0, 1fr)",
                alignItems: "center",
                gap: 8,
                padding: "0 12px",
                borderRadius: 16,
                border: "1px solid rgba(94,217,255,0.42)",
                background: "#F8FBFF",
                color: "#29445E",
              }}
            >
              <GsnLegacyIcon name="search" size={20} />
              <input
                type="search"
                value={requestSearch}
                onChange={(event) => {
                  setRequestSearch(event.target.value);
                  setShowMoreQueueRows(true);
                }}
                placeholder="Search requests"
                aria-label="Search requests"
                style={{
                  width: "100%",
                  minWidth: 0,
                  minHeight: 44,
                  border: 0,
                  outline: 0,
                  background: "transparent",
                  color: "inherit",
                  font: "inherit",
                }}
              />
            </label>
          ) : null}
          <div
            data-gsn-demand-queue-lanes="true"
            style={{
              marginTop: 10,
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              gap: isCompact ? 0 : 10,
              padding: isCompact ? 3 : undefined,
              borderRadius: isCompact ? 19 : undefined,
              background: isCompact ? "rgba(2,28,50,0.90)" : undefined,
              border: isCompact ? "1px solid rgba(94,217,255,0.72)" : undefined,
              boxShadow: isCompact
                ? "0 0 9px rgba(0,224,255,0.52), 0 0 17px rgba(221,43,255,0.34)"
                : undefined,
            }}
          >
            {queueLanes.filter((lane) => ["open", "mine"].includes(lane.key)).map((lane) => {
              const active = activeQueueLane === lane.key;
              const Button = active ? PrimaryButton : SecondaryButton;

              return (
                <Button
                  key={lane.key}
                  aria-pressed={active}
                  onClick={() => {
                    setActiveQueueLane(lane.key);
                    setShowMoreQueueRows(false);
                    setOpenDemandRecordKey("");
                  }}
                  debugId={`demand-box.queue-lane.${lane.key}`}
                  style={{
                    minHeight: isCompact ? 44 : 54,
                    height: isCompact ? 44 : 54,
                    alignItems: "center",
                    justifyContent: "center",
                    textAlign: "center",
                    padding: isCompact ? "7px 6px" : "8px",
                    gap: isCompact ? 0 : 6,
                    whiteSpace: "nowrap",
                    lineHeight: 1.2,
                    borderRadius: 999,
                    fontSize: isCompact ? 12 : undefined,
                    ...(isCompact
                      ? {
                          color: active ? "#FFFFFF" : "#E4EEF7",
                          background: active
                            ? "linear-gradient(135deg, #0B6CE3 0%, #1C49D5 100%)"
                            : "transparent",
                          border: active ? "1px solid #5CEAFF" : "1px solid transparent",
                          boxShadow: active
                            ? "0 0 9px rgba(0,224,255,0.62), 0 0 15px rgba(221,43,255,0.38)"
                            : "none",
                        }
                      : {}),
                  }}
                >
                  {!isCompact ? <GsnLegacyIcon name={lane.icon} size={22} /> : null}
                  <span style={{ fontWeight: 900 }}>{lane.label} {lane.count}</span>
                </Button>
              );
            })}
          </div>

          <details
            data-gsn-demand-more-filters="true"
            style={{
              ...detailsShell(),
              marginTop: isCompact ? 10 : 14,
              ...(isCompact
                ? {
                    color: "#F8FBFF",
                    background: "transparent",
                    border: "none",
                    boxShadow: "none",
                  }
                : {}),
            }}
          >
            <StableDisclosureSummary
              style={{
                ...detailsSummary(),
                padding: isCompact ? "11px 14px" : "16px 18px",
                fontSize: isCompact ? 13 : 16,
                ...(isCompact
                  ? {
                      color: "#F8FBFF",
                      background: "rgba(2,28,50,0.76)",
                      borderBottom: "1px solid rgba(99,211,255,0.22)",
                    }
                  : {}),
              }}
              stableHeight={isCompact ? 46 : 54}
              debugId="demand-box.more-filters"
            >
              <span>{isCompact ? "Filters" : "More filters"}</span>
              <span style={{ color: isCompact ? "#E6F0F8" : "#64748B", fontSize: 13 }}>
                {isCompact
                  ? `Community search: ${relayPolicy?.outbound_enabled || relayPolicy?.inbound_enabled ? "On" : "Off"}`
                  : queueLanes.find((lane) => lane.key === activeQueueLane)?.label || "All"}
              </span>
            </StableDisclosureSummary>
            <div
              style={{
                padding: "0 14px 14px",
                display: "grid",
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                gap: 10,
              }}
            >
              {queueLanes.filter((lane) => ["for_me", "tagged", "ask_community", "urgent", "categories"].includes(lane.key)).map((lane) => {
                const active = activeQueueLane === lane.key;
                const Button = active ? PrimaryButton : SecondaryButton;
                return (
                  <Button
                    key={lane.key}
                    aria-pressed={active}
                    onClick={() => {
                      setActiveQueueLane(lane.key);
                      setShowMoreQueueRows(false);
                      setOpenDemandRecordKey("");
                    }}
                    debugId={`demand-box.queue-lane.${lane.key}`}
                    stableHeight={52}
                    style={demandActionStyle(52)}
                  >
                    {demandIconText(lane.icon, lane.label + " " + lane.count, 18)}
                  </Button>
                );
              })}
              {isCompact && selectedClanId && canManageRelayPolicy ? (
                <div
                  data-gsn-demand-relay-controls="compact"
                  style={{ gridColumn: "1 / -1", display: "grid", gap: 10 }}
                >
                  <div style={{ ...helperText(), color: "#DCEAF5", fontSize: 12 }}>
                    Community search is one hop only. The requester must opt in, and private Ask Person requests are never relayed.
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
                    <SecondaryButton
                      onClick={() =>
                        void handleSaveRelayPolicy(
                          !relayPolicy?.outbound_enabled,
                          Boolean(relayPolicy?.inbound_enabled)
                        )
                      }
                      disabled={savingRelayPolicy}
                      busy={savingRelayPolicy}
                      busyLabel="Saving..."
                      debugId="demand-box.relay-policy.outbound"
                      stableHeight={48}
                    >
                      {relayPolicy?.outbound_enabled ? "Outbound off" : "Allow outbound"}
                    </SecondaryButton>
                    <SecondaryButton
                      onClick={() =>
                        void handleSaveRelayPolicy(
                          Boolean(relayPolicy?.outbound_enabled),
                          !relayPolicy?.inbound_enabled
                        )
                      }
                      disabled={savingRelayPolicy}
                      busy={savingRelayPolicy}
                      busyLabel="Saving..."
                      debugId="demand-box.relay-policy.inbound"
                      stableHeight={48}
                    >
                      {relayPolicy?.inbound_enabled ? "Inbound off" : "Allow inbound"}
                    </SecondaryButton>
                  </div>
                </div>
              ) : null}
            </div>
          </details>

          {activeQueueLane === "categories" ? (
            <div
              data-gsn-demand-category-buckets="true"
              style={{ marginTop: 14, display: "grid", gap: 12 }}
            >
              {categoryBuckets.length === 0
                ? renderQueueEmptyState(
                    "tag",
                    "No demand category is open right now.",
                    "When requests arrive, GSN will group them by the need type already recorded on the request."
                  )
                : categoryBuckets.map((bucket, bucketIndex) => (
                    <details
                      key={bucket.label}
                      open={bucketIndex === 0 && !isCompact ? true : undefined}
                      style={detailsShell()}
                    >
                      <StableDisclosureSummary
                        style={detailsSummary()}
                        stableHeight={54}
                        debugId={`demand-box.category.${bucketIndex}.summary`}
                      >
                        <span>{bucket.label}</span>
                        <span style={{ color: "#64748B", fontSize: 13 }}>
                          {bucket.rows.length} open{bucket.urgentCount > 0 ? `, ${bucket.urgentCount} urgent` : ""}
                        </span>
                      </StableDisclosureSummary>

                      <div style={{ padding: "0 14px 14px", display: "grid", gap: 10 }}>
                        {bucket.rows.slice(0, 12).map((row, rowIndex) =>
                          renderDemandRecord(
                            row,
                            isMineRow(row, me) ? "owner" : "community",
                            `demand-box.category.${bucketIndex}.${row?.id || rowIndex}`,
                            { canClose: isMineRow(row, me), index: rowIndex }
                          )
                        )}
                      </div>
                    </details>
                  ))}
            </div>
          ) : (
            <div
              data-gsn-demand-queue-results="true"
              style={{ marginTop: 14, display: "grid", gap: 12 }}
            >
              {activeQueueRows.length === 0
                ? renderQueueEmptyState(
                    activeQueueLane === "mine" ? "document" : activeQueueLane === "urgent" ? "alert" : activeQueueLane === "tagged" ? "tag" : "community",
                    activeQueueLane === "mine"
                      ? "You have no open demand right now."
                      : activeQueueLane === "urgent"
                        ? "No urgent demand is waiting right now."
                        : activeQueueLane === "tagged"
                          ? "No tagged demand is waiting right now."
                          : activeQueueLane === "for_me"
                            ? "No responder-facing demand is waiting right now."
                            : "No open demand is waiting right now.",
                    activeQueueLane === "mine"
                      ? "Create one clear request when you need goods, service, support, or help."
                      : activeQueueLane === "tagged"
                        ? "When a request mentions your GSN ID and matches your community record, it appears here."
                        : activeQueueLane === "for_me"
                          ? "Use All open when you need to see every loaded community request."
                          : "When someone in this community asks for help, their request will appear here."
                  )
                : activeQueueRows
                    .slice(0, isCompact ? (showMoreQueueRows ? 12 : 1) : 24)
                    .map((row, index) =>
                      renderDemandRecord(
                        row,
                        activeQueueLane === "mine" || isMineRow(row, me) ? "owner" : "community",
                        `demand-box.queue.${activeQueueLane}.${row?.id || index}`,
                        {
                          canClose: activeQueueLane === "mine" || isMineRow(row, me),
                          index,
                        }
                      )
                    )}
              {isCompact && activeQueueRows.length > 1 ? (
                <SecondaryButton
                  type="button"
                  onClick={() => {
                    setShowMoreQueueRows((current) => !current);
                    setOpenDemandRecordKey("");
                  }}
                  fullWidth
                  stableHeight={44}
                  debugId="demand-box.queue.view-more"
                  style={{ ...demandActionStyle(44), marginTop: 0, borderRadius: 14, fontSize: 13 }}
                >
                  {showMoreQueueRows ? "Show fewer needs" : "View more needs"}
                </SecondaryButton>
              ) : null}
              {activeQueueRows.length > (isCompact ? 12 : 24) ? (
                <div style={{ ...helperText(), ...innerCard("#F8FBFF") }}>
                  Showing the first {isCompact ? 12 : 24} rows in this lane. Use
                  Need types, Urgent, or Tagged to narrow the queue, or load older community requests if more are available.
                </div>
              ) : null}
            </div>
          )}

          {hasMoreVisibleRows ? (
            <div
              data-gsn-demand-load-older="true"
              style={{ marginTop: 14, display: "grid", gap: 8 }}
            >
              <SecondaryButton
                onClick={loadOlderVisibleDemandRows}
                disabled={loadingMoreVisibleRows}
                busy={loadingMoreVisibleRows}
                busyLabel="Loading older requests..."
                fullWidth
                stableHeight={54}
                debugId="demand-box.queue.load-older"
              >
                {demandIconText("refresh", "Load older requests", 20)}
              </SecondaryButton>
              <div style={{ ...helperText(), textAlign: "center" }}>
                GSN loads DemandBox in batches so large communities stay readable.
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {!directConversationMode && myClosedRows.length > 0 ? (
        <section
          data-gsn-demand-past-requests="true"
          style={
            isCompact
              ? {
                  padding: 0,
                  color: "#F8FBFF",
                  background: "rgba(3,31,54,0.94)",
                  borderRadius: 14,
                  border: "1px solid rgba(98,211,255,0.34)",
                }
              : { ...pageCard("#FFFFFF"), padding: 18 }
          }
        >
          <details
            style={{
              ...detailsShell(),
              ...(isCompact
                ? {
                    color: "#F8FBFF",
                    background: "transparent",
                    border: "none",
                    boxShadow: "none",
                  }
                : {}),
            }}
          >
            <StableDisclosureSummary
              style={{
                ...detailsSummary(),
                ...(isCompact
                  ? {
                      color: "#F8FBFF",
                      background: "transparent",
                      padding: "10px 12px",
                      fontSize: 14,
                    }
                  : {}),
              }}
              stableHeight={44}
              debugId="demand-box.history.open"
            >
              <span>Past requests</span>
              <span style={{ color: "#64748B", fontSize: 12 }}>
                {myClosedRows.length} saved
              </span>
            </StableDisclosureSummary>
            <div style={{ padding: "0 12px 12px", display: "grid", gap: 10 }}>
              {myClosedRows.slice(0, 12).map((row) =>
                positiveNumber(row?.id) ? (
                  <DemandHistoryCard
                    key={positiveNumber(row?.id)}
                    row={row as any}
                    busy={repostingDemandId === positiveNumber(row?.id)}
                    onRepost={() => void handleRepostDemand(row)}
                  />
                ) : null
              )}
            </div>
          </details>
        </section>
      ) : null}
    </div>
  );
}
