import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import DomainIntroToggle from "../components/DomainIntroToggle";
import GSNBrandMark from "../components/GSNBrandMark";
import { RealLifeMeaningGuide } from "../components/RealLifeMeaningGuide";
import { GsnLegacyIcon, type GsnIconName } from "../components/GsnLegacyIcon";
import {
  compactJoinInviteUrl,
  joinInvitePreviewOnlyMessage,
  joinInviteSocialPreviewUrl,
  normalizedJoinInviteUrl,
  personalizedJoinInviteUrl,
} from "../lib/joinLinks";
import { shareJoinInviteWithBillboard } from "../lib/joinInviteShare";
import { navigateWithOrigin } from "../lib/nav";
import ExistingWorkflowPlusLink from "../components/ExistingWorkflowPlusLink";
import {
  navigateToCta,
  resolveCtaTarget,
  type CtaIntent,
} from "../lib/ctaTargets";
import { APP_ROUTES, routeWithCommunity } from "../lib/appRoutes";
import { isCompactAppViewport } from "../lib/responsiveLayout";
import { gsnGovernanceErrorMessage } from "../lib/structuredErrors";
import marketplaceCommunityHeroImage from "../assets/marketplace/marketplace-community-appliances-hero.jpg";
import {
  buildGsnCommunityVerifyLinkMessage,
  buildGsnInviteLinkMessage,
  buildGsnPublicShopLinkMessage,
} from "../lib/gsnSnapshotPaper";
import {
  publicApiUrl,
  publicFrontendUrl,
  publicShopBlockUrl,
  publicShopPath,
  publicShopSharePath,
  publicShopShareUrl,
  publicShopSocialPreviewUrl,
  publicShopUrl,
} from "../lib/publicLinks";
import { useLocation, useNavigate } from "react-router-dom";
import { StableButton, StableCtaLink } from "../components/StableButton";
import { StableDisclosureSummary } from "../components/StableButton";
import {
  addLoanGuarantorRequest,
  cancelLoanRequest,
  createCommunityPackagePaymentInstruction,
  createMarketplaceRepost,
  createMarketplaceShop,
  decideMarketplaceListingReviewSubmission,
  createRoscaCycle,
  createSpotlightPaymentInstruction,
  createClanInvite,
  createLoanRequest,
  createProtectedTrade,
  addProtectedTradeEvent,
  getDailyInsight,
  getDemandSupplyMatches,
  getDemandSupplyTradeHandoff,
  getMarketWisdomRecommendation,
  getCommunityPackageStatus,
  getMarketplaceRepostTargetSuggestions,
  getMarketplaceShopSpotlightStatus,
  getClanTrustScoreExplained,
  getClanInviteLink,
  getCurrentClan,
  getLoanGuarantorSuggestions,
  getLoanSummary,
  getMarketplaceProducts,
  getSpotlightAdvertPreferences,
  listSavedMarketplaceProducts,
  getMarketplaceShopDirectory,
  listMarketplaceListingReviewQueue,
  getProtectedTrade,
  getMarketplaceShopByGmfnId,
  getMyMarketplaceShop,
  getMyTrustSlip,
  getMarketplaceShops,
  getMe,
  getRoscaCycles,
  getSelectedClanId,
  getStoredGmfnId,
  listMyPaymentInstructionExpectedPayments,
  listProtectedTrades,
  recordRoscaCyclePayout,
  selectClan,
  setSelectedClanId,
  listClanMembers,
  listCommunityNotices,
  listMarketplaceRequests,
  listMyClans,
  listMyCommunityDomains,
  listMyLoans,
  createCommunityNotice,
  updateCommunityNoticeSettings,
  recordMarketWisdomExposure,
  safeCopy,
  type ClanInviteRelationshipEvidencePayload,
  type DemandSupplyMatchItem,
  type DemandSupplyTradeHandoffResponse,
  type MarketplaceRequestItem,
  type ProtectedTradeEventRecord,
  type ProtectedTradeRecord,
} from "../lib/api";
import { buildWhatsAppChatUrl } from "../lib/whatsappLinks";
import {
  communityPayInReady,
  getCommunityMoneySurface,
  saveCommunityPayInSettlement,
  type CommunityMoneySurface,
} from "../lib/communityMoney";
import {
  communityDomainFeatureIsOff,
  communityDomainFeatureModeFromPayload,
  communityDomainFeatureOffMessage,
} from "../lib/communityDomainFeaturePolicy";
import {
  marketplaceSectionStyle,
  scrollElementToMarketplaceLanding,
  traceMarketplaceLanding,
} from "../lib/marketplaceActionStability";
import type {
  LoanDraftSummary,
  LoanSupportItem,
  MarketplaceDepartmentTone,
  MarketplaceSectionKey,
  MarketplaceSupportSectionData,
  SuggestedSupporter,
  SupportDeskMode,
} from "./marketplace/MarketplaceSupportTypes";
import {
  marketWisdomPairFromDailyInsight,
  type MarketWisdomPair,
} from "../lib/marketWisdom";
import { getRealLifeTrustGuidance } from "../lib/realLifeTrustGuidance";
import { getContextualEvidencePosture } from "../lib/trustBandLanguage";
import {
  AUTHENTICATED_STATIC_NEON_STAGE,
  authenticatedStaticNeonAction,
  authenticatedStaticNeonFrame,
} from "../design/authenticatedNeon";
const MarketplaceBoardSection = lazy(
  () => import("./marketplace/MarketplaceBoardSection")
);

const MarketplaceMembersSection = lazy(
  () => import("./marketplace/MarketplaceMembersSection")
);

const MarketplaceSupportSection = lazy(
  () => import("./marketplace/MarketplaceSupportSection")
);

const MarketplaceMoneySection = lazy(
  () => import("./marketplace/MarketplaceMoneySection")
);


const MarketplaceRoscaSection = lazy(
  () => import("./marketplace/MarketplaceRoscaSection")
);

const MarketplaceToolsSection = lazy(
  () => import("./marketplace/MarketplaceToolsSection")
);

const MarketplaceTradeEvidenceSection = lazy(
  () => import("./marketplace/MarketplaceTradeEvidenceSection")
);

const CommunityNoticeModal = lazy(
  () => import("../components/CommunityNoticeModal")
);




type CommunityRow = {
  id?: number;
  clan_id?: number;
  name?: string | null;
  display_name?: string | null;
  title?: string | null;
  description?: string | null;
  marketplace_name?: string | null;
  marketplace_description?: string | null;
  clan_name?: string | null;
  invite_code?: string | null;
  invite_link?: string | null;
  invite_url?: string | null;
  community_global_id?: string | null;
  global_id?: string | null;
  community_id?: string | null;
  community_code?: string | null;
  marketplace_id?: string | null;
  gmfn_id?: string | null;
  clan_code?: string | null;
  code?: string | null;
  image_url?: string | null;
  profile_image_url?: string | null;
  community_image_url?: string | null;
  marketplace_image_url?: string | null;
  cover_image_url?: string | null;
  banner_url?: string | null;
  logo_url?: string | null;
  trust_band?: string | null;
  trust_class?: string | null;
  trust_score?: string | null;
  community_trust_band?: string | null;
  community_trust_score?: string | null;
  reputation_band?: string | null;
  community_finance_health?: string | null;
  finance_health?: string | null;
  finance_band?: string | null;
  member_count?: number | null;
  members_count?: number | null;
  community_standing?: any;
  community_strength?: string | null;
  status?: string | null;
  role?: string | null;
  member_role?: string | null;
  membership_role?: string | null;
  participant_role?: string | null;
  notice_posting_policy?: string | null;
  community?: any;
  profile?: any;
  marketplace?: any;
  clan?: any;
  meta?: any;
};

type ClanMember = {
  id?: number;
  user_id?: number;
  gmfn_id?: string | null;
  role?: string | null;
  display_name?: string | null;
  nickname?: string | null;
  first_name?: string | null;
  surname?: string | null;
  email?: string | null;
  phone_e164?: string | null;
  profile_image_url?: string | null;
  profile_photo_url?: string | null;
  avatar_url?: string | null;
  photo_url?: string | null;
  membership_role?: string | null;
  member_role?: string | null;
  membership_status?: string | null;
  marketplace_shop?: MarketplaceShop | null;
};

type ShopVisibilityMode = "community_visible" | "vault_private";

export type MarketplaceShop = {
  id?: number;
  clan_id?: number | null;
  user_id?: number;
  owner_user_id?: number;
  gmfn_id?: string | null;
  owner_gmfn_id?: string | null;
  owner_name?: string | null;
  owner_display_name?: string | null;
  name?: string | null;
  description?: string | null;
  whatsapp_number?: string | null;
  telegram_handle?: string | null;
  image_url?: string | null;
  photo_url?: string | null;
  cover_image_url?: string | null;
  banner_url?: string | null;
  logo_url?: string | null;
  shop_logo_url?: string | null;
  marketplace_name?: string | null;
  clan_name?: string | null;
  community_name?: string | null;
  visibility_mode?: string | null;
  shop_visibility_mode?: string | null;
  mode?: string | null;
  shop_mode?: string | null;
  shop_type?: string | null;
  visibility?: string | null;
  type?: string | null;
  is_active?: boolean | null;
  is_vault?: boolean | null;
  vault_private?: boolean | null;
  is_private?: boolean | null;
  created_at?: string | null;
  listing_review_required?: boolean | null;
  listing_review_due_at?: string | null;
  listing_review_status?: string | null;
  listing_expiry_enforced?: boolean | null;
  shop_product_slots_total?: number | string | null;
  follower_count?: number | string | null;
  followers_count?: number | string | null;
  shop_follower_count?: number | string | null;
  contact_ready?: boolean | null;
  offer_count?: number | string | null;
};

type MarketplaceDirectoryProduct = {
  id: number;
  shopId: number;
  sellerGmfnId: string;
  title: string;
  description: string;
  price: string;
  currency: string;
  imageUrl: string;
  videoUrl: string;
  visibilityMode: string;
  createdAt: string;
};

type SavedMarketplaceProduct = {
  id: number;
  sellerGmfnId: string;
  title: string;
  shopName: string;
  price: string;
  currency: string;
  blockNumber: number;
};

type SavedSpotlightAdvert = {
  campaignId: number;
  title: string;
  description: string;
  advertiser: string;
  community: string;
};

export type RepostProductOption = {
  id: number;
  originShopId: number;
  originCommunityId: number;
  blockNumber: number;
  title: string;
  description: string;
  price: string;
  currency: string;
  imageUrl: string;
  videoUrl: string;
  originShopName: string;
  sellerGmfnId: string;
  whatsappNumber: string;
  visibilityMode: ShopVisibilityMode;
  remainingSlots: number;
  repostsUsed: number;
};

type PaidRepostHandoff = {
  version?: number;
  source?: string;
  createdAt?: string;
  productId?: number;
  blockNumber?: number;
  title?: string;
  description?: string;
  priceText?: string;
  currency?: string;
  imageUrl?: string;
  videoUrl?: string;
  shopId?: number;
  ownerShopId?: number;
  originShopId?: number;
  originShopName?: string;
  sellerGmfnId?: string;
  whatsappNumber?: string;
  originCommunityId?: number;
  ownerCommunityId?: number;
  publicShopUrl?: string;
};

const PAID_REPOST_HANDOFF_STORAGE_KEY = "gmfn_paid_repost_handoff_v1";

export type ProtectedTradeDraft = {
  role: "seller";
  counterpartUserId: string;
  itemTitle: string;
  amount: string;
  currency: string;
  termsSummary: string;
  evidencePacketNote: string;
  sourceDemandId?: string;
  sourceMatchProductId?: string;
  sourceMatchShopId?: string;
  sourceMatchReasonCodes?: string[];
  sourceMatchLabel?: string;
};

export type ProtectedTradeUserSide = "buyer" | "seller" | "participant";

export type ProtectedTradeOutcomeAction = {
  key: "good" | "blocked" | "issue";
  eventType: string;
  label: string;
  detail: string;
  note: string;
  success: string;
  tone: "primary" | "secondary";
  disabled?: boolean;
};

export type ProtectedTradeEventOption = {
  value: string;
  label: string;
  detail: string;
};

const PROTECTED_TRADE_EVENT_OPTIONS = [
  {
    value: "terms.agreed",
    label: "Agreement accepted",
    detail: "Buyer accepts the seller-issued item, quantity, amount, and terms.",
  },
  {
    value: "terms.amendment_requested",
    label: "Agreement changes requested",
    detail: "Buyer asks the seller to correct the Trade Record before continuing.",
  },
  {
    value: "payment.claimed",
    label: "Payment claimed",
    detail: "Someone says payment was sent. This is not bank confirmation.",
  },
  {
    value: "payment.recorded",
    label: "Payment note recorded",
    detail: "Record payment evidence seen by the parties, not automatic payout.",
  },
  {
    value: "payment.received",
    label: "Seller acknowledged payment",
    detail: "Seller confirms receipt of the buyer's money; this is the seller's acknowledgement.",
  },
  {
    value: "payment.under_review",
    label: "Payment under review",
    detail: "Record a payment concern without calling it bank-confirmed.",
  },
  {
    value: "release.requested",
    label: "Release requested",
    detail: "Ask for goods or service release after checking current evidence.",
  },
  {
    value: "release.recorded",
    label: "Release recorded",
    detail: "Record that the seller says goods or service were released.",
  },
  {
    value: "release.declined",
    label: "Release declined",
    detail: "Record that release was refused or paused.",
  },
  {
    value: "receipt.confirmed",
    label: "Receipt confirmed",
    detail: "Record that the buyer says goods or service were received.",
  },
  {
    value: "receipt.not_received",
    label: "Not received",
    detail: "Record that the buyer says goods or service were not received.",
  },
  {
    value: "dispute.opened",
    label: "Dispute opened",
    detail: "Record a problem that needs community or party review.",
  },
  {
    value: "dispute.resolved",
    label: "Dispute resolved",
    detail: "Record that the parties/community resolved the problem.",
  },
  {
    value: "evidence.attached",
    label: "Supporting evidence note",
    detail: "Record a supporting reference. Dispatch and tracking are handled inside Merchant Verification.",
  },
  {
    value: "trade.closed",
    label: "Close record",
    detail: "Close the trade record after the parties are done.",
  },
] as const satisfies readonly ProtectedTradeEventOption[];

function protectedTradeUserSide(
  trade: ProtectedTradeRecord | null | undefined,
  currentUserId: number
): ProtectedTradeUserSide {
  if (!trade || !currentUserId) return "participant";
  if (positiveNumber(trade.buyer_user_id) === currentUserId) return "buyer";
  if (positiveNumber(trade.seller_user_id) === currentUserId) return "seller";
  return "participant";
}

function protectedTradeOutcomeActions(
  side: ProtectedTradeUserSide,
  trade: ProtectedTradeRecord | null | undefined
): Record<ProtectedTradeOutcomeAction["key"], ProtectedTradeOutcomeAction> {
  const status = safeStr(trade?.status).toLowerCase();
  const paymentStatus = safeStr(trade?.payment_status).toLowerCase();
  const waitingAction = (label: string, detail: string): ProtectedTradeOutcomeAction => ({
    key: "good",
    eventType: "community.note_added",
    label,
    detail,
    note: detail,
    success: detail,
    tone: "secondary",
    disabled: true,
  });
  const issueAction: ProtectedTradeOutcomeAction = {
    key: "issue",
    eventType: "dispute.opened",
    label: "Open issue",
    detail: "There is a problem with the item, payment, service, or agreement.",
    note: "A party opened an issue for this Trade Record.",
    success: "Issue opened.",
    tone: "secondary",
  };

  if (side === "buyer" && status === "awaiting_buyer_acceptance") {
    return {
      good: {
        key: "good",
        eventType: "terms.agreed",
        label: "Accept agreement",
        detail: "Accept the seller's item, quantity, amount, and terms.",
        note: "Buyer accepted the seller's Trade Record agreement.",
        success: "Trade Record agreement accepted.",
        tone: "primary",
      },
      blocked: {
        key: "blocked",
        eventType: "terms.amendment_requested",
        label: "Request changes",
        detail: "Ask the seller to correct the agreement before payment or dispatch.",
        note: "Buyer requested changes to the Trade Record agreement.",
        success: "Changes requested.",
        tone: "secondary",
      },
      issue: issueAction,
    };
  }

  if (side === "seller") {
    if (paymentStatus === "claimed") {
      return {
        good: {
          key: "good",
          eventType: "payment.received",
          label: "Payment received",
          detail: "Acknowledge that the buyer's money reached you.",
          note: "Seller acknowledged receipt of the buyer's payment.",
          success: "Payment receipt acknowledged.",
          tone: "primary",
        },
        blocked: {
          key: "blocked",
          eventType: "payment.under_review",
          label: "Payment issue",
          detail: "Payment needs checking before fulfilment continues.",
          note: "Seller recorded that payment needs review.",
          success: "Payment issue recorded.",
          tone: "secondary",
        },
        issue: issueAction,
      };
    }
    if (paymentStatus === "seller_confirmed_received" || status === "payment_received") {
      return {
        good: {
          key: "good",
          eventType: "release.recorded",
          label: "Released / done",
          detail: "Record that the goods or service left the seller's side.",
          note: "Seller recorded that the item or service was released or completed.",
          success: "Release outcome recorded.",
          tone: "primary",
        },
        blocked: {
          key: "blocked",
          eventType: "release.declined",
          label: "Release paused",
          detail: "Record why dispatch or completion is paused.",
          note: "Seller recorded that release is paused.",
          success: "Release pause recorded.",
          tone: "secondary",
        },
        issue: issueAction,
      };
    }
    const waiting = waitingAction(
      status === "amendment_requested" ? "Amend in conversation" : "Waiting for buyer",
      status === "amendment_requested"
        ? "Agree the correction in the DemandBox conversation and reissue the Trade Record."
        : "The buyer must accept the Trade Record before payment continues."
    );
    return { good: waiting, blocked: { ...waiting, key: "blocked" }, issue: issueAction };
  }

  if (["released", "received", "not_received"].includes(status)) {
    return {
      good: {
        key: "good",
        eventType: "receipt.confirmed",
        label: "Received and OK",
        detail: "The item or service arrived and is acceptable.",
        note: "Buyer confirmed receipt and acceptance.",
        success: "Receipt outcome recorded.",
        tone: "primary",
      },
      blocked: {
        key: "blocked",
        eventType: "receipt.not_received",
        label: "Not received",
        detail: "The item or service has not arrived.",
        note: "Buyer recorded that the item or service was not received.",
        success: "Not-received outcome recorded.",
        tone: "secondary",
      },
      issue: issueAction,
    };
  }

  if (["agreed", "payment_instructed"].includes(status)) {
    return {
      good: {
        key: "good",
        eventType: "payment.claimed",
        label: "I have paid",
        detail: "Record that money was sent or handed to the seller; seller acknowledgement still follows.",
        note: "Buyer recorded that payment was sent or handed to the seller.",
        success: "Payment recorded as sent.",
        tone: "primary",
      },
      blocked: {
        key: "blocked",
        eventType: "payment.under_review",
        label: "Payment issue",
        detail: "Record a payment concern without calling it bank-confirmed.",
        note: "Buyer recorded a payment concern.",
        success: "Payment issue recorded.",
        tone: "secondary",
      },
      issue: issueAction,
    };
  }

  const waiting = waitingAction("Waiting for seller", "The seller must acknowledge payment or release before the next buyer confirmation.");
  return { good: waiting, blocked: { ...waiting, key: "blocked" }, issue: issueAction };
}

export type ExpectedPaymentRecord = {
  id?: number | string | null;
  expected_type?: string | null;
  amount?: string | number | null;
  currency?: string | null;
  due_at?: string | null;
  reference?: string | null;
  reference_display?: string | null;
  status?: string | null;
  confirmed_at?: string | null;
  meta?: any;
  meta_json?: any;
  settlement?: any;
};

type SpotlightStatusRecord = {
  available_paid_credits?: number | string | null;
  active_paid_spotlights?: number | string | null;
  can_publish_paid_spotlight?: boolean | null;
};

type CommunityPackageStatusItem = {
  package_code?: string | null;
  feature_code?: string | null;
  title?: string | null;
  unit_label?: string | null;
  active_remaining?: number | string | null;
  engine_ready?: boolean | null;
  message?: string | null;
  latest_payment?: ExpectedPaymentRecord | null;
};

type RoscaRoundSummary = {
  round_number?: number | null;
  payout_user_id?: number | null;
  payout_amount?: string | null;
  due_at?: string | null;
  expected_count?: number | null;
  confirmed_count?: number | null;
  ready_for_payout?: boolean | null;
  payout_recorded?: boolean | null;
  status?: string | null;
};

type RoscaCycleSummary = {
  cycle_id?: string | null;
  title?: string | null;
  status?: string | null;
  currency?: string | null;
  contribution_amount?: string | null;
  interval_days?: number | null;
  total_rounds?: number | null;
  total_expected_contributions?: number | null;
  total_confirmed_contributions?: number | null;
  total_recorded_payouts?: number | null;
  member_user_ids?: number[] | null;
  payout_order_user_ids?: number[] | null;
  rounds?: RoscaRoundSummary[];
};

export type RepostTargetSuggestion = {
  community_id?: number | string | null;
  community_code?: string | null;
  marketplace_name?: string | null;
  public_name?: string | null;
  score?: number | string | null;
  confidence?: string | null;
  reasons?: string[] | null;
  matched_terms?: string[] | null;
  active_public_blocks?: number | string | null;
  community_signal?: string | null;
  active_spotlights?: number | string | null;
  max_spotlights?: number | string | null;
};


type PayInAccountDraft = {
  accountName: string;
  bankName: string;
  accountNumber: string;
  sortCode: string;
  country: string;
  currency: string;
  note: string;
};


export type NoticeTone = "success" | "error";
type MarketplaceNoticeModalMode = "notice" | "market_need_pulse";

type SectionState = Record<MarketplaceSectionKey, boolean>;

type MarketplaceWisdomAction = {
  key?: keyof SectionState;
  intent?: CtaIntent;
  sectionId: string;
  label: string;
  detail: string;
  glyph: MarketplaceGlyphName;
  color: string;
  background: string;
};

export type LinkCenterTool =
  | "join"
  | "verify"
  | "shopFace"
  | "repost";

type MarketplaceIntentItem = {
  id: string;
  label: string;
  detail: string;
  technical: string;
  to: string;
  intent?: CtaIntent;
  tone: "primary" | "secondary" | "soft";
  keywords: string[];
  visible?: boolean;
};

type MarketplaceNoticeItem = {
  notice_id?: string | number | null;
  meeting_id?: string | number | null;
  body?: string | null;
  title?: string | null;
  purpose?: string | null;
  scheduled_at?: string | null;
  status?: string | null;
  created_at?: string | null;
  source?: string | null;
  posting_policy?: string | null;
  expiry_policy?: string | null;
  expires_at?: string | null;
  sender_whatsapp_number?: string | null;
  sender_whatsapp_label?: string | null;
  sender_contact_ready?: boolean;
};

type MarketplaceListingReviewSubmission = {
  submission_event_id?: number | string | null;
  listing_type?: string | null;
  listing_payload?: Record<string, unknown> | null;
  summary?: string | null;
  created_at?: string | null;
  submitted_by_user_id?: number | string | null;
  submitted_by_role?: string | null;
  review_status?: string | null;
};
type MarketplaceDemandSignal = {
  request_id?: number | null;
  source?: string | null;
  title?: string | null;
  category?: string | null;
  urgency?: string | null;
  area?: string | null;
  status?: string | null;
  created_at?: string | null;
  expires_at?: string | null;
  requester_gmfn_id?: string | null;
  requester_trust_score?: number | null;
  requester_trust_band?: string | null;
};

type MarketplaceMatchPreview = {
  request: MarketplaceRequestItem;
  match: DemandSupplyMatchItem;
};

type MarketplaceCommunityDomainRow = {
  key: string;
  id: number;
  name: string;
  code: string;
  role: string;
  status: string;
  verification: string;
  clanId: number;
  marketplaceReady: boolean;
  dashboardPath: string;
  marketplacePath: string;
};

function normalizeNoticePostingPolicy(value: unknown): "members" | "admins" {
  return safeStr(value).toLowerCase() === "admins" ? "admins" : "members";
}

type PersistedWithdrawalTask = {
  amountInput: string;
  noteInput: string;
  latestWithdrawalResult: any | null;
  handoffMode?: string;
  supportGap?: string;
  updatedAt?: string;
};

const DEFAULT_SECTION_STATE: SectionState = {
  board: false,
  money: false,
  rosca: false,
  tools: false,
  members: false,
  trade: false,
  support: false,
};

const MARKETPLACE_WISDOM_FALLBACK: MarketWisdomPair = {
  id: "mw-marketplace-lens-fallback",
  title: "Trust Before Trade",
  proverb: "Before people buy, make the record easy to read.",
  gmfn:
    "Use one marketplace action to reduce uncertainty before the next conversation starts.",
  category: "trade",
  tone: "focus",
  priority: 8,
  actionPrompt: "Open one trade, shop, demand, or support lane and complete the clearest record.",
};

const MARKETPLACE_SECTION_ANCHORS: Record<keyof SectionState, string> = {
  board: "marketplace-official-board",
  money: "marketplace-money-routes",
  rosca: "marketplace-rosca",
  tools: "marketplace-owned-links",
  members: "marketplace-members-shops",
  trade: "marketplace-trade-evidence",
  support: "marketplace-loans-support",
};

function focusedMarketplaceSectionState(key: keyof SectionState): SectionState {
  return {
    board: key === "board",
    money: key === "money",
    rosca: key === "rosca",
    tools: key === "tools",
    members: key === "members",
    trade: key === "trade",
    support: key === "support",
  };
}

function touchedMarketplaceSectionState(
  prev: SectionState,
  key: keyof SectionState
): SectionState {
  return {
    ...prev,
    [key]: true,
  };
}

function normalizeMarketplaceSectionState(
  state: SectionState | null | undefined
): SectionState {
  if (!state) return DEFAULT_SECTION_STATE;
  if (state.support) return focusedMarketplaceSectionState("support");
  if (state.trade) return focusedMarketplaceSectionState("trade");
  if (state.rosca) return focusedMarketplaceSectionState("rosca");
  if (state.members) return focusedMarketplaceSectionState("members");
  if (state.tools) return focusedMarketplaceSectionState("tools");
  if (state.board) return focusedMarketplaceSectionState("board");
  if (state.money) return focusedMarketplaceSectionState("money");
  return DEFAULT_SECTION_STATE;
}

const JOIN_RELATIONSHIP_OPTIONS = [
  { value: "family", label: "Family / blood relation" },
  { value: "school", label: "School days" },
  { value: "marketplace_trade", label: "Marketplace / trade" },
  { value: "work_business", label: "Work / business" },
  { value: "faith_association", label: "Faith or association" },
  { value: "neighbour_area", label: "Neighbour / same area" },
  { value: "friendship", label: "Friendship" },
  { value: "community_contact", label: "Community contact" },
  { value: "other", label: "Other known relationship" },
];

const JOIN_KNOWN_DURATION_OPTIONS = [
  { value: "under_6_months", label: "Less than 6 months" },
  { value: "6_to_12_months", label: "6 to 12 months" },
  { value: "1_to_3_years", label: "1 to 3 years" },
  { value: "3_to_5_years", label: "3 to 5 years" },
  { value: "over_5_years", label: "More than 5 years" },
  { value: "childhood_or_family", label: "Childhood / long family knowledge" },
];

const MARKETPLACE_INTENT_ITEMS: MarketplaceIntentItem[] = [
  {
    id: "money-in",
    label: "Add money",
    detail: "Pay into this marketplace or community pool.",
    technical: "Money In",
    to: "",
    intent: "moneyIn",
    tone: "primary",
    keywords: ["add", "deposit", "pay", "pay in", "money in", "fund", "top up"],
    visible: false,
  },
  {
    id: "money-out",
    label: "Take money out",
    detail: "Start the withdrawal or payout page.",
    technical: "Money Out",
    to: "",
    intent: "moneyOut",
    tone: "secondary",
    keywords: ["withdraw", "cash out", "money out", "payout", "take out"],
    visible: false,
  },
  {
    id: "finance",
    label: "Check money record",
    detail: "Review the money picture for this selected marketplace.",
    technical: "Finance",
    to: "",
    intent: "finance",
    tone: "secondary",
    keywords: ["finance", "balance", "pool", "record", "account", "money"],
    visible: false,
  },
  {
    id: "rosca",
    label: "Open ROSCA",
    detail: "Start or check this community contribution cycle.",
    technical: "ROSCA",
    to: "#marketplace-rosca",
    tone: "secondary",
    keywords: ["rosca", "cycle", "ajo", "susu", "contribution", "rotation"],
    visible: false,
  },
  {
    id: "support",
    label: "Ask for support",
    detail: "Start or continue a support request.",
    technical: "Borrow / Lend / Support",
    to: "#marketplace-loans-support",
    tone: "secondary",
    keywords: ["loan", "borrow", "support", "lend", "help", "guarantor"],
    visible: false,
  },
  {
    id: "shop",
    label: "Show my shop",
    detail: "Open the shop connected to your GSN ID.",
    technical: "Shop Gallery",
    to: "",
    tone: "secondary",
    keywords: ["shop", "gallery", "sell", "market", "store", "product"],
    visible: false,
  },
  {
    id: "invite",
    label: "Invite people",
    detail: "Open links owned by this marketplace.",
    technical: "Marketplace links",
    to: "#marketplace-owned-links",
    tone: "soft",
    keywords: ["invite", "join", "link", "bring", "people", "share"],
  },
  {
    id: "trust",
    label: "Check trust or ID",
    detail: "Open your broader trust reading.",
    technical: "Trust Passport",
    to: "",
    intent: "trust",
    tone: "soft",
    keywords: ["trust", "score", "passport"],
  },
  {
    id: "identity",
    label: "Check identity",
    detail: "Open identity and continuity checks.",
    technical: "Identity",
    to: "",
    intent: "cci",
    tone: "soft",
    keywords: ["id", "identity", "continuity"],
  },
  {
    id: "trustslip",
    label: "Show evidence",
    detail: "Open TrustSlip evidence.",
    technical: "TrustSlip",
    to: "",
    intent: "trustSlip",
    tone: "soft",
    keywords: ["trustslip", "slip", "evidence", "verify"],
  },
  {
    id: "demand",
    label: "Post a need",
    detail: "Tell this marketplace what is needed.",
    technical: "DemandBox",
    to: "",
    intent: "demandBox",
    tone: "soft",
    keywords: ["need", "demand", "request", "post", "supply", "want"],
    visible: false,
  },
  {
    id: "community",
    label: "Switch community",
    detail: "Return to Community Home and choose another group.",
    technical: "Community Home",
    to: "",
    intent: "communityHome",
    tone: "soft",
    keywords: ["community", "group", "clan", "choose", "switch", "home"],
  },
  {
    id: "messages",
    label: "Check messages",
    detail: "See alerts, requests, and unfinished items.",
    technical: "Notifications",
    to: "",
    intent: "notifications",
    tone: "soft",
    keywords: ["message", "messages", "notification", "alert", "notice"],
  },
];

const FINAL_LOAN_STATUSES = new Set([
  "approved",
  "repaid",
  "closed",
  "completed",
  "cancelled",
  "defaulted",
]);

const WITHDRAWAL_TASK_STORAGE_KEY_PREFIXES = [
  "gmfn.withdrawal.task.v5",
  "gmfn.withdrawal.task.v4",
];

function safeStr(x: any): string {
  return String(x ?? "").trim();
}

function safeTextParts(...values: any[]): string {
  return values
    .flatMap((value) => (Array.isArray(value) ? value : [value]))
    .map((value) => safeStr(value).toLowerCase())
    .filter(Boolean)
    .join(" ");
}

function isMarketplaceRelevantWisdom(raw: any, pair: MarketWisdomPair): boolean {
  const text = safeTextParts(
    raw?.context_tags,
    raw?.audience_tags,
    raw?.related_gsn_modules,
    raw?.category,
    raw?.subcategory,
    raw?.title,
    raw?.short_message,
    raw?.action_prompt,
    pair.category,
    pair.title,
    pair.proverb
  );

  return [
    "market",
    "shop",
    "trade",
    "merchant",
    "buyer",
    "customer",
    "delivery",
    "service",
    "demand",
    "opportunity",
    "spotlight",
    "marketing",
    "repost",
    "loan",
    "support",
    "rosca",
    "savings",
    "contribution",
  ].some((word) => text.includes(word));
}

function marketplaceWisdomRecommendationEntry(raw: any): any | null {
  const candidate = raw?.recommendation || raw?.entry || raw?.market_wisdom || raw;
  const pair = marketWisdomPairFromDailyInsight(candidate);
  return pair ? candidate : null;
}

function marketplaceWisdomActionFor(
  raw: any,
  pair: MarketWisdomPair,
  opts: {
    hasVisibleProducts: boolean;
    hasVisibleShops: boolean;
    hasActiveSupport: boolean;
    hasRosca: boolean;
  }
): MarketplaceWisdomAction {
  const text = safeTextParts(
    raw?.context_tags,
    raw?.audience_tags,
    raw?.related_gsn_modules,
    raw?.category,
    raw?.subcategory,
    raw?.title,
    raw?.short_message,
    raw?.action_prompt,
    pair.category,
    pair.title,
    pair.proverb,
    pair.actionPrompt
  );

  const makeAction = (
    key: keyof SectionState,
    sectionId: string,
    label: string,
    detail: string,
    glyph: MarketplaceGlyphName,
    color: string,
    background: string
  ): MarketplaceWisdomAction => ({
    key,
    sectionId,
    label,
    detail,
    glyph,
    color,
    background,
  });

  const makeCtaAction = (
    intent: CtaIntent,
    sectionId: string,
    label: string,
    detail: string,
    glyph: MarketplaceGlyphName,
    color: string,
    background: string
  ): MarketplaceWisdomAction => ({
    intent,
    sectionId,
    label,
    detail,
    glyph,
    color,
    background,
  });

  if (
    text.includes("support") ||
    text.includes("loan") ||
    opts.hasActiveSupport
  ) {
    return makeAction(
      "support",
      "marketplace-loans-support",
      "Open Support",
      "Use the support lane to make the need, amount, and backing evidence clear.",
      "support",
      "#1D6D46",
      "#E5F4EC"
    );
  }

  if (
    text.includes("rosca") ||
    text.includes("savings") ||
    text.includes("contribution") ||
    opts.hasRosca
  ) {
    return makeAction(
      "rosca",
      "marketplace-rosca",
      "Open ROSCA",
      "Keep contribution members, timing, and payout records explicit.",
      "rosca",
      "#805A0F",
      "#F7EED8"
    );
  }

  if (
    text.includes("demand") ||
    text.includes("buyer") ||
    text.includes("request") ||
    text.includes("opportunity")
  ) {
    return makeCtaAction(
      "demandBox",
      "marketplace-demand-box",
      "Open DemandBox",
      "Turn the market need into one clear local request or offer.",
      "demand",
      "#8A5A08",
      "#FFF4D7"
    );
  }

  if (
    text.includes("trade") ||
    text.includes("delivery") ||
    text.includes("dispute") ||
    text.includes("negotiation")
  ) {
    return makeCtaAction(
      "demandBox",
      "marketplace-demand-box",
      "Open DemandBox",
      "Continue the private conversation, agreement, coded payment, and dispatch there.",
      "demand",
      "#0B4EA2",
      "#E7F1FE"
    );
  }

  if (
    text.includes("shop") ||
    text.includes("merchant") ||
    text.includes("customer") ||
    text.includes("spotlight") ||
    text.includes("marketing") ||
    text.includes("repost") ||
    opts.hasVisibleProducts ||
    opts.hasVisibleShops
  ) {
    return makeAction(
      "tools",
      "marketplace-owned-links",
      "Open Shop Tools",
      "Use shop, link, or repost tools to make the marketplace offer easier to trust.",
      "shop",
      "#805A0F",
      "#F7EED8"
    );
  }

  return makeAction(
    "members",
    "marketplace-members-shops",
    "View Members & Shops",
    "Read the visible members and shops before choosing the next marketplace move.",
    "members",
    "#173750",
    "#EEF3F7"
  );
}

function firstTruthy(...values: any[]): string {
  for (const value of values) {
    const text = safeStr(value);
    if (text) return text;
  }
  return "";
}

type MarketplaceErrorDetail = Record<string, unknown>;

function marketplaceErrorDetailRecord(value: unknown): MarketplaceErrorDetail | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as MarketplaceErrorDetail)
    : null;
}

function parsedMarketplaceErrorDetail(err: any): MarketplaceErrorDetail | null {
  const directDetail = marketplaceErrorDetailRecord(err?.detail);
  if (directDetail) return directDetail;

  const responseDetail = marketplaceErrorDetailRecord(err?.response?.data?.detail);
  if (responseDetail) return responseDetail;

  const message = safeStr(err?.message);
  if (!message.startsWith("{") || !message.endsWith("}")) return null;

  try {
    const parsed = JSON.parse(message);
    const parsedRecord = marketplaceErrorDetailRecord(parsed);
    if (!parsedRecord) return null;
    return marketplaceErrorDetailRecord(parsedRecord.detail) || parsedRecord;
  } catch {
    return null;
  }
}

function marketplaceErrorMessage(err: any, fallback: string): string {
  const detail = parsedMarketplaceErrorDetail(err);
  const message = firstTruthy(
    gsnGovernanceErrorMessage(err, ""),
    detail?.message,
    detail?.error,
    detail?.reason,
    detail?.title,
    detail?.detail,
    err?.message,
    fallback
  );
  if (/failed to fetch|networkerror|load failed/i.test(message)) {
    return "GSN could not reach the server. Check your connection, then refresh before repeating any save or publish action so you can confirm whether it already completed.";
  }
  return message;
}

function normalizeIntentText(value: any): string {
  return safeStr(value)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function findMarketplaceIntent(value: string): MarketplaceIntentItem | null {
  const text = normalizeIntentText(value);
  if (!text) return null;

  return (
    MARKETPLACE_INTENT_ITEMS.find((item) =>
      item.keywords.some((keyword) => {
        const normalizedKeyword = normalizeIntentText(keyword);
        return (
          text === normalizedKeyword ||
          text.includes(normalizedKeyword) ||
          normalizedKeyword.includes(text)
        );
      })
    ) || null
  );
}

function displayGsnLabel(value: any): string {
  const text = safeStr(value);
  return text.replace(/^GMF[MN]/i, "GSN");
}

function isPublicIdentityFallback(value: any): boolean {
  const text = safeStr(value);
  if (!text) return true;

  const lowered = text.toLowerCase();
  if (lowered.includes("@")) return true;
  if (lowered.endsWith(".local")) return true;
  if (/^(?:gmf[MN]|gsn)-/i.test(text)) return true;
  if (/^(?:gmf[MN]|gsn)-/.test(text)) return true;

  const compact = text.replace(/\s+/g, "");
  const digits = compact.replace(/\D/g, "");
  if (digits.length >= 7 && digits.length >= compact.length - 2) return true;

  return false;
}

function firstPublicIdentity(...values: any[]): string {
  for (const value of values) {
    const text = safeStr(value);
    if (!text || isPublicIdentityFallback(text)) continue;
    return text;
  }

  return "";
}

function firstDefined(...values: any[]): any {
  for (const value of values) {
    if (value === undefined || value === null) continue;
    if (typeof value === "string" && value.trim() === "") continue;
    return value;
  }
  return undefined;
}

function rowsOf<T = any>(input: any): T[] {
  if (Array.isArray(input)) return input as T[];
  if (Array.isArray(input?.items)) return input.items as T[];
  if (Array.isArray(input?.data?.items)) return input.data.items as T[];
  if (Array.isArray(input?.results)) return input.results as T[];
  if (Array.isArray(input?.rows)) return input.rows as T[];
  return [];
}

function positiveNumber(value: any): number {
  const n = Number(value || 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function paymentQuantity(payment?: ExpectedPaymentRecord | null): number {
  const meta = payment?.meta || payment?.meta_json || {};
  const value = Number(firstDefined((payment as any)?.quantity_total, meta?.quantity_total, 1));
  return Number.isFinite(value) && value > 0 ? value : 1;
}

function isConfirmedPayment(payment?: ExpectedPaymentRecord | null): boolean {
  const status = safeStr(payment?.status).toLowerCase();
  return Boolean(payment?.confirmed_at) || status === "confirmed" || status === "matched";
}

function spotlightCreditAmount(creditCount: unknown): number {
  const credits = Math.max(1, Math.floor(Number(creditCount || 1)));
  const bundleCount = Math.floor(credits / 6);
  const remainder = credits % 6;
  return bundleCount * 5 + remainder;
}

function formatRailMoney(amount: unknown, currency = "GBP"): string {
  const code = safeStr(currency || "GBP").toUpperCase() || "GBP";
  const n = Number(amount);
  if (!Number.isFinite(n)) {
    const text = safeStr(amount);
    return text ? `${code} ${text}` : "";
  }
  return `${code} ${n.toFixed(Math.abs(n % 1) > 0 ? 2 : 0)}`;
}

function moneyNumber(value: unknown): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }
  const text = safeStr(value).replace(/,/g, "");
  if (!text) return 0;
  const n = Number(text);
  return Number.isFinite(n) ? n : 0;
}

function signedFinanceText(amount: number, currency: string): string {
  const code = safeStr(currency || "NGN").toUpperCase() || "NGN";
  const prefix = amount > 0 ? "+" : amount < 0 ? "-" : "";
  return `${prefix}${Math.abs(amount).toFixed(2)} ${code}`;
}

function financeText(amount: number, currency: string): string {
  const code = safeStr(currency || "NGN").toUpperCase() || "NGN";
  return `${amount.toFixed(2)} ${code}`;
}

function mergeFirstVisible(...rows: any[]): any {
  const out: any = {};

  for (const row of rows) {
    if (!row || typeof row !== "object") continue;

    for (const [key, value] of Object.entries(row)) {
      const existing = out[key];
      const existingVisible =
        existing !== undefined &&
        existing !== null &&
        !(typeof existing === "string" && existing.trim() === "");

      const valueVisible =
        value !== undefined &&
        value !== null &&
        !(typeof value === "string" && String(value).trim() === "");

      if (!existingVisible && valueVisible) {
        out[key] = value;
      }
    }
  }

  return out;
}

function getRowId(row: any): number {
  return positiveNumber(row?.id || row?.clan_id || row?.community_id);
}

function buildSelectedCommunity(
  currentClan: any,
  clanRows: any[],
  preferredClanId = 0
): CommunityRow | null {
  const preferredId = positiveNumber(preferredClanId);
  const currentId = getRowId(currentClan);
  const currentClanMatchesPreferred = !preferredId || currentId === preferredId;
  const preferredRow =
    preferredId > 0
      ? clanRows.find((row: any) => getRowId(row) === preferredId) || null
      : null;
  const matchedRow =
    preferredRow ||
    (currentClanMatchesPreferred
      ? clanRows.find((row: any) => getRowId(row) === currentId) || null
      : null);
  const firstRow = preferredId ? null : clanRows[0] || null;
  const currentSource = currentClanMatchesPreferred ? currentClan : null;

  const merged = {
    ...mergeFirstVisible(currentSource, matchedRow, firstRow),
    community: mergeFirstVisible(
      currentSource?.community,
      matchedRow?.community,
      firstRow?.community
    ),
    profile: mergeFirstVisible(
      currentSource?.profile,
      matchedRow?.profile,
      firstRow?.profile
    ),
    marketplace: mergeFirstVisible(
      currentSource?.marketplace,
      matchedRow?.marketplace,
      firstRow?.marketplace
    ),
    clan: mergeFirstVisible(currentSource?.clan, matchedRow?.clan, firstRow?.clan),
    meta: mergeFirstVisible(currentSource?.meta, matchedRow?.meta, firstRow?.meta),
  };

  if (getRowId(merged)) return merged as CommunityRow;

  return preferredId
    ? ({
        id: preferredId,
        clan_id: preferredId,
        name: `Community ${preferredId}`,
      } as CommunityRow)
    : null;
}

function getMemberName(member: ClanMember): string {
  return (
    firstPublicIdentity(
      member?.display_name,
      member?.nickname,
      [safeStr(member?.first_name), safeStr(member?.surname)]
        .filter((part) => !isPublicIdentityFallback(part))
        .join(" ")
    ) || "GSN member"
  );
}

function getMemberGmfnId(member: ClanMember): string {
  return firstTruthy(member?.gmfn_id);
}

function getShopForMember(
  member: ClanMember,
  shops: MarketplaceShop[]
): MarketplaceShop | null {
  if (member?.marketplace_shop && member.marketplace_shop.is_active !== false) {
    return member.marketplace_shop;
  }

  const memberGmfnId = safeStr(member?.gmfn_id || "").toUpperCase();
  const memberUserId = Number(member?.user_id || member?.id || 0);

  for (const shop of shops) {
    const shopGmfn = safeStr(
      shop?.gmfn_id || shop?.owner_gmfn_id || ""
    ).toUpperCase();
    const shopUserId = Number(shop?.user_id || shop?.owner_user_id || 0);

    if (memberGmfnId && shopGmfn && memberGmfnId === shopGmfn) {
      return shop;
    }

    if (memberUserId > 0 && shopUserId > 0 && memberUserId === shopUserId) {
      return shop;
    }
  }

  return null;
}


function getInviteUrl(payload: any): string {
  return normalizedJoinInviteUrl(payload);
}

function communityName(row: CommunityRow | null | undefined): string {
  return (
    firstTruthy(
      row?.marketplace_name,
      row?.marketplace?.marketplace_name,
      row?.community?.marketplace_name,
      row?.clan?.marketplace_name,
      row?.display_name,
      row?.name,
      row?.clan_name,
      row?.community?.display_name,
      row?.community?.name,
      row?.clan?.name,
      row?.title
    ) || "Selected community"
  );
}

function communityDomainNeedsSetup(domain: any): boolean {
  const status = safeStr(domain?.status).toLowerCase();
  if (!positiveNumber(domain?.clan_id)) return true;
  return (
    status.includes("draft") ||
    status.includes("quote") ||
    status.includes("pending") ||
    status.includes("waiting") ||
    status.includes("suspended") ||
    status.includes("closed") ||
    status.includes("expired")
  );
}

function baseCommunityName(row: CommunityRow | null | undefined): string {
  return (
    firstTruthy(
      row?.display_name,
      row?.name,
      row?.clan_name,
      row?.community?.display_name,
      row?.community?.name,
      row?.clan?.name,
      row?.title,
      row?.marketplace_name
    ) || "Selected community"
  );
}

function communityCode(row: CommunityRow | null | undefined): string {
  return firstTruthy(
    row?.community_code,
    row?.community?.community_code,
    row?.profile?.community_code,
    row?.marketplace?.community_code,
    row?.clan?.community_code,
    row?.meta?.community_code
  );
}

function normalizeMarketplaceShopVisibility(raw: any): ShopVisibilityMode {
  const src = raw?.item || raw?.shop || raw || {};

  const modeText = firstTruthy(
    src?.visibility_mode,
    src?.shop_visibility_mode,
    src?.mode,
    src?.shop_mode,
    src?.shop_type,
    src?.visibility,
    src?.type
  ).toLowerCase();

  if (
    modeText.includes("vault") ||
    modeText.includes("lock") ||
    modeText.includes("private") ||
    src?.is_vault === true ||
    src?.vault_private === true ||
    src?.is_private === true
  ) {
    return "vault_private";
  }

  return "community_visible";
}

function normalizeMarketplaceShop(raw: any): MarketplaceShop | null {
  if (!raw) return null;

  const src = raw?.item || raw?.shop || raw;
  const imageUrl = firstTruthy(
    src?.image_url,
    src?.imageUrl,
    src?.photo_url,
    src?.cover_image_url,
    src?.banner_url,
    src?.logo_url,
    src?.shop_logo_url
  );

  return {
    id: positiveNumber(firstDefined(src?.id, src?.shop_id)) || undefined,
    clan_id: positiveNumber(firstDefined(src?.clan_id, src?.community_id)) || null,
    user_id: positiveNumber(firstDefined(src?.user_id)),
    owner_user_id: positiveNumber(
      firstDefined(src?.owner_user_id, src?.owner_id)
    ),
    gmfn_id: firstTruthy(src?.gmfn_id, src?.gmfnId),
    owner_gmfn_id: firstTruthy(
      src?.owner_gmfn_id,
      src?.owner_gmfn,
      src?.ownerGmfnId
    ),
    owner_name: firstPublicIdentity(
      src?.owner_name,
      src?.owner_display_name,
      src?.owner_nickname
    ),
    owner_display_name: firstPublicIdentity(
      src?.owner_display_name,
      src?.owner_name,
      src?.owner_nickname
    ),
    name: firstPublicIdentity(src?.name, src?.shop_name, src?.title),
    description: firstTruthy(
      src?.description,
      src?.shop_description,
      src?.about,
      src?.summary
    ),
    whatsapp_number: firstTruthy(
      src?.whatsapp_number,
      src?.whatsapp,
      src?.phone_whatsapp
    ),
    telegram_handle: firstTruthy(
      src?.telegram_handle,
      src?.telegram,
      src?.telegram_username
    ),
    image_url: imageUrl,
    photo_url: imageUrl,
    cover_image_url: imageUrl,
    banner_url: imageUrl,
    logo_url: imageUrl,
    shop_logo_url: imageUrl,
    marketplace_name: firstTruthy(src?.marketplace_name),
    clan_name: firstTruthy(src?.clan_name),
    community_name: firstTruthy(src?.community_name),
    visibility_mode: firstTruthy(src?.visibility_mode),
    shop_visibility_mode: firstTruthy(src?.shop_visibility_mode),
    mode: firstTruthy(src?.mode),
    shop_mode: firstTruthy(src?.shop_mode),
    shop_type: firstTruthy(src?.shop_type),
    visibility: firstTruthy(src?.visibility),
    type: firstTruthy(src?.type),
    is_active: src?.is_active ?? null,
    is_vault: src?.is_vault ?? null,
    vault_private: src?.vault_private ?? null,
    is_private: src?.is_private ?? null,
    created_at: firstTruthy(src?.created_at, src?.createdAt),
    listing_review_required: Boolean(src?.listing_review_required),
    listing_review_due_at: firstTruthy(
      src?.listing_review_due_at,
      src?.listingReviewDueAt
    ),
    listing_review_status: firstTruthy(
      src?.listing_review_status,
      src?.listingReviewStatus
    ),
    listing_expiry_enforced: Boolean(src?.listing_expiry_enforced),
    shop_product_slots_total: firstDefined(
      src?.shop_product_slots_total,
      src?.product_slots_total,
      src?.public_slots_total
    ),
    follower_count: firstDefined(src?.follower_count, src?.followers_count),
    contact_ready: Boolean(src?.contact_ready),
    offer_count: firstDefined(src?.offer_count, src?.product_count),
    followers_count: firstDefined(src?.followers_count, src?.follower_count),
    shop_follower_count: firstDefined(src?.shop_follower_count, src?.follower_count),
  };
}

function stripPublicBlockMetadata(description: any): string {
  return safeStr(description)
    .replace(/\[BLOCK:\s*\d+\]/gi, "")
    .replace(/\[LABEL:\s*[^\]]+\]/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function normalizeMarketplaceDirectoryProduct(
  raw: any
): MarketplaceDirectoryProduct | null {
  const src = raw?.item || raw?.product || raw;
  const id = positiveNumber(firstDefined(src?.id, src?.product_id));
  if (!id) return null;

  const visibilityMode = firstTruthy(src?.visibility_mode, src?.visibilityMode);
  if (visibilityMode === "vault_private") return null;

  return {
    id,
    shopId: positiveNumber(
      firstDefined(src?.shop_id, src?.shopId, src?.origin_shop_id, src?.shop?.id)
    ),
    sellerGmfnId: firstTruthy(src?.seller_gmfn_id, src?.sellerGmfnId),
    title: firstTruthy(src?.name, src?.title, `Public item ${id}`),
    description: stripPublicBlockMetadata(src?.description),
    price: firstTruthy(src?.price, src?.price_text, src?.amount),
    currency: firstTruthy(src?.currency),
    imageUrl: firstTruthy(src?.image_url, src?.imageUrl),
    videoUrl: firstTruthy(src?.video_url, src?.videoUrl),
    visibilityMode: visibilityMode || "community_visible",
    createdAt: firstTruthy(src?.created_at, src?.createdAt),
  };
}

function normalizeSavedMarketplaceProduct(
  raw: any
): SavedMarketplaceProduct | null {
  const src = raw?.item || raw?.product || raw;
  const id = positiveNumber(firstDefined(src?.id, src?.product_id));
  const sellerGmfnId = firstTruthy(src?.seller_gmfn_id, src?.sellerGmfnId);
  const visibilityMode = firstTruthy(
    src?.visibility_mode,
    src?.visibilityMode,
    "community_visible"
  );
  if (!id || !sellerGmfnId || visibilityMode === "vault_private") return null;

  return {
    id,
    sellerGmfnId,
    title: firstTruthy(src?.name, src?.title, `Saved product ${id}`),
    shopName: firstPublicIdentity(
      src?.origin_shop_name,
      src?.shop_name,
      src?.shop?.name
    ),
    price: firstTruthy(src?.price, src?.price_text, src?.amount),
    currency: firstTruthy(src?.currency),
    blockNumber: positiveNumber(
      firstDefined(
        src?.public_block_number,
        src?.slot_number,
        src?.display_block_number
      )
    ),
  };
}

function savedMarketplaceProductPath(product: SavedMarketplaceProduct): string {
  const basePath = publicShopPath(product.sellerGmfnId);
  if (!basePath) return "";
  const params = new URLSearchParams({
    product_id: String(product.id),
    source: "saved-products",
  });
  if (product.blockNumber > 0) {
    params.set("block", String(product.blockNumber));
  }
  return `${basePath}?${params.toString()}`;
}

function normalizeSavedSpotlightAdvert(raw: any): SavedSpotlightAdvert | null {
  const src = raw?.item || raw?.advert || raw;
  const campaignId = positiveNumber(
    firstDefined(src?.spotlight_campaign_id, src?.campaign_id, src?.campaignId)
  );
  if (!campaignId) return null;
  return {
    campaignId,
    title: firstTruthy(
      src?.source_product_title,
      src?.spotlight_title,
      src?.message,
      `Saved Spotlight advert ${campaignId}`
    ),
    description: firstTruthy(
      src?.source_product_description,
      src?.spotlight_description
    ),
    advertiser: firstPublicIdentity(
      src?.source_shop_name,
      src?.spotlight_owner,
      src?.author_name
    ),
    community: firstTruthy(
      src?.source_clan_name,
      src?.spotlight_community
    ),
  };
}

function normalizeRepostProductOption(raw: any): RepostProductOption | null {
  const src = raw?.item || raw?.product || raw;
  const id = positiveNumber(src?.id || src?.product_id);
  if (!id) return null;

  const visibilityMode =
    firstTruthy(src?.visibility_mode, src?.visibilityMode) === "vault_private"
      ? "vault_private"
      : "community_visible";

  const title = firstTruthy(src?.name, src?.title, `Public block ${id}`);
  const description = stripPublicBlockMetadata(src?.description);

  return {
    id,
    originShopId: positiveNumber(
      firstDefined(src?.shop_id, src?.shopId, src?.origin_shop_id, src?.shop?.id)
    ),
    originCommunityId: positiveNumber(
      firstDefined(
        src?.clan_id,
        src?.clanId,
        src?.community_id,
        src?.origin_clan_id,
        src?.source_clan_id,
        src?.shop?.clan_id,
        src?.shop?.community_id
      )
    ),
    blockNumber: positiveNumber(
      firstDefined(
        src?.public_block_number,
        src?.slot_number,
        src?.slotNumber,
        src?.block,
        src?.block_number
      )
    ),
    title,
    description,
    price: firstTruthy(src?.price, src?.amount, src?.display_price),
    currency: firstTruthy(src?.currency, src?.currency_code, "NGN"),
    imageUrl: firstTruthy(
      src?.image_url,
      src?.imageUrl,
      src?.thumbnail_url,
      src?.poster_url,
      src?.media?.image_url,
      src?.media?.thumbnail_url
    ),
    videoUrl: firstTruthy(
      src?.video_url,
      src?.videoUrl,
      src?.media?.video_url,
      src?.media?.url
    ),
    originShopName: firstPublicIdentity(
      src?.origin_shop_name,
      src?.shop_name,
      src?.shop?.name,
      src?.marketplace_shop_name
    ),
    sellerGmfnId: firstTruthy(
      src?.seller_gmfn_id,
      src?.owner_gmfn_id,
      src?.gmfn_id,
      src?.shop?.owner_gmfn_id,
      src?.shop?.gmfn_id
    ),
    whatsappNumber: firstTruthy(
      src?.whatsapp_number,
      src?.shop_whatsapp_number,
      src?.owner_whatsapp_number,
      src?.shop?.whatsapp_number
    ),
    visibilityMode,
    remainingSlots: positiveNumber(
      firstDefined(
        src?.distribution_slots_remaining,
        src?.remaining_distribution_slots,
        src?.remainingSlots
      )
    ),
    repostsUsed: positiveNumber(firstDefined(src?.reposts_used, src?.repostsUsed)),
  };
}

function normalizePaidRepostHandoff(raw: PaidRepostHandoff | null): RepostProductOption | null {
  if (!raw) return null;
  const id = positiveNumber(raw.productId);
  const blockNumber = positiveNumber(raw.blockNumber);
  if (!id && !blockNumber) return null;

  const priceText = firstTruthy(raw.priceText);
  const currency = firstTruthy(raw.currency, "NGN");
  const price = priceText
    ? priceText.replace(new RegExp(`\\s+${currency}$`, "i"), "").trim()
    : "";

  return {
    id: id || blockNumber,
    originShopId: positiveNumber(
      firstDefined(raw.shopId, raw.ownerShopId, raw.originShopId)
    ),
    originCommunityId: positiveNumber(
      firstDefined(raw.originCommunityId, raw.ownerCommunityId)
    ),
    blockNumber,
    title: firstTruthy(raw.title, `Public block ${blockNumber || id || "?"}`),
    description: stripPublicBlockMetadata(raw.description),
    price,
    currency,
    imageUrl: firstTruthy(raw.imageUrl),
    videoUrl: firstTruthy(raw.videoUrl),
    originShopName: firstPublicIdentity(raw.originShopName),
    sellerGmfnId: firstTruthy(raw.sellerGmfnId),
    whatsappNumber: firstTruthy(raw.whatsappNumber),
    visibilityMode: "community_visible",
    remainingSlots: 0,
    repostsUsed: 0,
  };
}

function readPaidRepostHandoff(
  routeProductId: number,
  routeBlockNumber: number,
  routeSource: string
): RepostProductOption | null {
  if (typeof window === "undefined") return null;
  if (
    routeSource &&
    routeSource !== "shop-diaries" &&
    routeSource !== "shop-control-gallery"
  ) {
    return null;
  }

  try {
    const text = window.sessionStorage.getItem(PAID_REPOST_HANDOFF_STORAGE_KEY);
    if (!text) return null;
    const raw = JSON.parse(text) as PaidRepostHandoff;
    const handoffProductId = positiveNumber(raw.productId);
    const handoffBlockNumber = positiveNumber(raw.blockNumber);
    if (routeProductId && handoffProductId && routeProductId !== handoffProductId) {
      return null;
    }
    if (
      routeBlockNumber &&
      handoffBlockNumber &&
      routeBlockNumber !== handoffBlockNumber
    ) {
      return null;
    }
    return normalizePaidRepostHandoff(raw);
  } catch {
    return null;
  }
}

function resolveRepostAssetSrc(raw: any): string {
  const text = safeStr(raw);
  if (!text) return "";
  if (/^(?:https?:|data:|blob:)/i.test(text)) return text;
  return publicApiUrl(text);
}

function repostProductLabel(product: RepostProductOption | null): string {
  if (!product) return "Choose public block";
  const blockPrefix = product.blockNumber ? `Block #${product.blockNumber} - ` : "";
  return product.description
    ? `${blockPrefix}${product.title} - ${product.description}`
    : `${blockPrefix}${product.title}`;
}

function repostProductPriceLabel(product: RepostProductOption | null): string {
  if (!product?.price) return "";
  const price = safeStr(product.price);
  const currency = safeStr(product.currency || "NGN");
  if (!currency) return price;
  if (new RegExp(`(?:^|\\s)${currency}$`, "i").test(price)) return price;
  return `${price} ${currency}`;
}

function uniqRepostProductOptions(items: RepostProductOption[]): RepostProductOption[] {
  const seen = new Set<number>();
  const result: RepostProductOption[] = [];

  items.forEach((item) => {
    if (!item?.id || seen.has(item.id)) return;
    seen.add(item.id);
    result.push(item);
  });

  return result.sort((a, b) => {
    const aBlock = a.blockNumber || Number.MAX_SAFE_INTEGER;
    const bBlock = b.blockNumber || Number.MAX_SAFE_INTEGER;
    if (aBlock !== bBlock) return aBlock - bBlock;
    return a.id - b.id;
  });
}

let marketplaceLastFieldInteractionAt = 0;

function markMarketplaceFieldInteraction() {
  marketplaceLastFieldInteractionAt =
    typeof performance !== "undefined" ? performance.now() : Date.now();
}

function marketplaceRecentlyInteractedWithField(ms = 2400): boolean {
  if (!marketplaceLastFieldInteractionAt) return false;
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  return now - marketplaceLastFieldInteractionAt <= ms;
}

function marketplaceFieldTouchProps(debugId: string) {
  const rememberMarketplaceFieldPointer = () => {
    markMarketplaceFieldInteraction();
  };
  const rememberMarketplaceFieldFocus = () => {
    markMarketplaceFieldInteraction();
  };

  return {
    "data-gmfn-field-root": "true",
    "data-gmfn-debug-id": debugId,
    onPointerDownCapture: rememberMarketplaceFieldPointer,
    onFocusCapture: rememberMarketplaceFieldFocus,
  };
}

function marketplaceSurfaceTouchProps(debugId: string) {
  return {
    "data-gmfn-surface-root": "true",
    "data-gmfn-debug-id": debugId,
  };
}

function marketplaceActiveElementIsEditable(): boolean {
  if (typeof document === "undefined") return false;
  const active = document.activeElement;
  if (!active) return false;
  const tagName = active.tagName.toLowerCase();

  return (
    tagName === "input" ||
    tagName === "textarea" ||
    tagName === "select" ||
    active.getAttribute("contenteditable") === "true"
  );
}

function communityIdentity(row: CommunityRow | null | undefined): string {
  const raw = firstTruthy(
    row?.community_global_id,
    row?.global_id,
    row?.community_code,
    row?.community_id,
    row?.marketplace_id,
    row?.gmfn_id,
    row?.clan_code,
    row?.code,
    row?.community?.community_global_id,
    row?.community?.global_id,
    row?.community?.community_code,
    row?.community?.community_id,
    row?.profile?.community_global_id,
    row?.profile?.global_id,
    row?.profile?.community_code,
    row?.marketplace?.community_global_id,
    row?.marketplace?.global_id,
    row?.marketplace?.community_code,
    row?.marketplace?.marketplace_id,
    row?.clan?.community_global_id,
    row?.clan?.global_id,
    row?.clan?.community_code,
    row?.clan?.clan_code,
    row?.meta?.community_global_id,
    row?.meta?.global_id,
    row?.meta?.community_code,
    getRowId(row) ? `COMM-${getRowId(row)}` : ""
  );

  return raw ? displayGsnLabel(raw) : "No community ID yet";
}

function protectedTradeStatusLabel(value: unknown, fallback = "not recorded"): string {
  return (safeStr(value) || fallback).replace(/_/g, " ");
}

function protectedTradeAmountLabel(
  trade: ProtectedTradeRecord | null | undefined
): string {
  const amount = safeStr(trade?.amount);
  if (!amount) return "No amount recorded";
  const currency = safeStr(trade?.currency || "NGN").toUpperCase() || "NGN";
  return `${currency} ${amount}`;
}

function protectedTradeEventLabel(eventType: unknown): string {
  const key = safeStr(eventType)
    .toLowerCase()
    .replace(/^protected_trade\./, "");
  const option = PROTECTED_TRADE_EVENT_OPTIONS.find(
    (item) => item.value === key
  );
  return option?.label || protectedTradeStatusLabel(key, "Trade event");
}

function protectedTradeEventLine(event: ProtectedTradeEventRecord): string {
  const label = protectedTradeEventLabel(event?.event_type);
  const note = safeStr(event?.note);
  const createdAt = safeStr(event?.created_at);
  const suffix = note ? ` - ${note}` : "";
  return `${createdAt || "Time not recorded"}: ${label}${suffix}`;
}

function protectedTradeTimelineLines(
  trade: ProtectedTradeRecord | null | undefined,
  maxCount = 5
): string[] {
  const events = Array.isArray(trade?.events) ? trade?.events || [] : [];
  if (!events.length) {
    return ["Event trail: no detailed events loaded yet."];
  }

  return events
    .slice(-maxCount)
    .reverse()
    .map((event) => `Event trail: ${protectedTradeEventLine(event)}`);
}

function buildProtectedTradeEvidencePaperText({
  trade,
  community,
  communityLabel,
  generatedAt,
  actionPath,
}: {
  trade: ProtectedTradeRecord | null | undefined;
  community: CommunityRow | null | undefined;
  communityLabel: string;
  generatedAt: string;
  actionPath: string;
}): string {
  if (!trade) return "";

  const tradeCode = safeStr(trade.trade_code) || "Trade evidence record";
  const itemTitle = safeStr(trade.item_title) || "Item or service not named";
  const termsSummary =
    safeStr(trade.terms_summary) || "No terms summary recorded yet.";
  const tradeMeta = trade.meta && typeof trade.meta === "object" ? trade.meta : {};
  const minimumPacket = tradeMeta.minimum_trade_packet || null;
  const quantity = safeStr(tradeMeta.quantity) || "Not recorded";
  const paymentTiming = safeStr(tradeMeta.payment_timing) === "deferred_credit"
    ? "Deferred payment / credit"
    : "Payment due now";
  const paymentReference = safeStr(tradeMeta.payment_reference) || "Not generated yet";
  const minimumPacketNote = safeStr(minimumPacket?.evidence_packet_note);
  const minimumPacketContext =
    safeStr(minimumPacket?.trade_context) || "gsn_gsn";
  const createdAt = safeStr(trade.created_at) || "Not recorded";
  const updatedAt = safeStr(trade.updated_at) || "Not recorded";
  const boundaryNote =
    safeStr(trade.boundary_note) ||
    "Non-custodial evidence record only. GSN does not hold money, guarantee delivery, or release funds automatically.";
  const timelineLines = protectedTradeTimelineLines(trade, 5);

  return [
    "GLOBAL SUPPORT NETWORK (GSN)",
    "Title: GSN Trade Record",
    "Purpose: Recorded trade evidence. GSN does not hold money or release funds.",
    `Generated (UTC): ${generatedAt}`,
    `Record code: ${tradeCode}`,
    "Public record context",
    `Community: ${communityLabel || "Selected community"}`,
    `Community ID: ${communityIdentity(community)}`,
    `Trade code: ${tradeCode}`,
    `Trade status: ${protectedTradeStatusLabel(trade.status, "draft")}`,
    `Payment status: ${protectedTradeStatusLabel(trade.payment_status)}`,
    `Release evidence status: ${protectedTradeStatusLabel(trade.release_status)}`,
    `Receipt status: ${protectedTradeStatusLabel(trade.receipt_status)}`,
    `Dispute status: ${protectedTradeStatusLabel(trade.dispute_status)}`,
    `Amount: ${protectedTradeAmountLabel(trade)}`,
    "What you need to know",
    `Item or service: ${itemTitle}`,
    `Quantity: ${quantity}`,
    `Basic terms: ${termsSummary}`,
    `Payment timing: ${paymentTiming}`,
    `Payment code: ${paymentReference}`,
    "Minimum trade packet",
    `Trade shape: ${minimumPacketContext === "gsn_gsn" ? "GSN + GSN" : minimumPacketContext}`,
    `Invoice / product / agreement / payment references: ${
      minimumPacketNote || "No minimum packet note recorded yet."
    }`,
    "Conversation boundary: GSN keeps the agreed Trade Record. Dispatch and tracking belong inside Merchant Verification.",
    `Created in GSN: ${createdAt}`,
    `Last updated in GSN: ${updatedAt}`,
    ...timelineLines,
    `Boundary: ${boundaryNote}`,
    "Signed-in evidence only for people who can already see this Marketplace record.",
    `Open this record: ${actionPath} (signed-in Marketplace record only)`,
    "Security note: Keep the GSN mark, record code, generated time, privacy note, and limitation note with any copy.",
    "Privacy: private trade record. Do not forward as public verification unless GSN provides a public link for this exact record.",
    "Limitation: evidence only. Not escrow, payout approval, bank confirmation, or delivery guarantee.",
  ].join("\n");
}

function marketplaceTrustLabel(
  row: CommunityRow | null | undefined,
  trust: any,
  me?: any,
  trustSlip?: any
): string {
  const band = firstTruthy(
    me?.open_trust_class,
    me?.open_trust_band,
    me?.current_community_trust_class,
    me?.current_community_trust_band,
    me?.community_trust_class,
    me?.community_trust_band,
    me?.selected_clan_trust_class,
    me?.selected_clan_trust_band,
    me?.trust_class,
    me?.trust_band,
    trustSlip?.open_trust_class,
    trustSlip?.open_trust_band,
    trustSlip?.community_trust_class,
    trustSlip?.community_trust_band,
    trustSlip?.trust_class,
    trustSlip?.trust_band,
    trust?.band,
    trust?.trust_band,
    row?.community_trust_band,
    row?.trust_band,
    row?.trust_class,
    row?.reputation_band,
    row?.community?.community_trust_band,
    row?.community?.trust_band,
    row?.marketplace?.community_trust_band,
    row?.marketplace?.trust_band,
    row?.clan?.community_trust_band,
    row?.clan?.trust_band,
    row?.community_standing?.community_trust_band,
    row?.community_standing?.trust_band
  );
  const score = firstTruthy(
    me?.open_trust_score,
    me?.current_community_trust_score,
    me?.community_trust_score,
    me?.selected_clan_trust_score,
    me?.trust_score,
    trustSlip?.open_trust_score,
    trustSlip?.community_trust_score,
    trustSlip?.trust_score,
    trust?.score,
    trust?.trust_score,
    row?.community_trust_score,
    row?.trust_score,
    row?.community?.community_trust_score,
    row?.community?.trust_score,
    row?.marketplace?.community_trust_score,
    row?.marketplace?.trust_score,
    row?.clan?.community_trust_score,
    row?.clan?.trust_score,
    row?.community_standing?.community_trust_score,
    row?.community_standing?.trust_score
  );

  if (band || score) return getContextualEvidencePosture(score, band).shortLabel;
  return "No trust value yet";
}

function marketplaceTrustEventCount(
  trust: any,
  me?: any,
  trustSlip?: any
): string {
  const counts =
    trust?.counts && typeof trust.counts === "object" ? trust.counts : {};
  const countTotal = Object.values(counts).reduce<number>((sum, value) => {
    const n = Number(value || 0);
    return Number.isFinite(n) && n > 0 ? sum + n : sum;
  }, 0);

  if (countTotal > 0) return `${countTotal} trust events`;

  const passportReading = firstTruthy(
    me?.open_trust_class,
    me?.open_trust_band,
    me?.current_community_trust_class,
    me?.current_community_trust_band,
    me?.community_trust_class,
    me?.community_trust_band,
    me?.selected_clan_trust_class,
    me?.selected_clan_trust_band,
    me?.trust_class,
    me?.trust_band,
    trustSlip?.open_trust_class,
    trustSlip?.open_trust_band,
    trustSlip?.community_trust_class,
    trustSlip?.community_trust_band,
    trustSlip?.trust_class,
    trustSlip?.trust_band,
    me?.open_trust_score,
    me?.current_community_trust_score,
    me?.community_trust_score,
    me?.selected_clan_trust_score,
    me?.trust_score,
    trustSlip?.open_trust_score,
    trustSlip?.community_trust_score,
    trustSlip?.trust_score
  );
  if (passportReading) return "Trust Passport reading";

  const reason = firstTruthy(
    me?.open_trust_reason,
    me?.current_community_trust_reason,
    me?.community_trust_reason,
    me?.selected_clan_trust_reason,
    me?.trust_reason,
    trustSlip?.open_trust_reason,
    trustSlip?.community_trust_reason,
    trustSlip?.trust_reason
  );
  if (reason) return "Trust Passport reading";

  const lastEvents = Array.isArray(trust?.last_events)
    ? trust.last_events.length
    : 0;
  return lastEvents > 0 ? `${lastEvents} recent events` : "No trust events yet";
}

function marketplaceCciLabel(
  row: CommunityRow | null | undefined,
  trust: any,
  me?: any,
  trustSlip?: any
): string {
  const cciValue = firstTruthy(
    me?.cci_score,
    me?.cross_client_integrity_score,
    me?.cross_clan_integrity_score,
    me?.cross_community_integrity_score,
    trustSlip?.cci_score,
    trustSlip?.cross_client_integrity_score,
    trustSlip?.cross_clan_integrity_score,
    trustSlip?.cross_community_integrity_score,
    trust?.cci_score,
    trust?.cci?.score,
    trust?.community_cci,
    (row as any)?.cci_score,
    (row as any)?.community_standing?.cci_score,
    (row as any)?.marketplace?.cci_score,
    (row as any)?.clan?.cci_score
  );
  const cciBand = firstTruthy(
    me?.cci_class,
    me?.cross_client_integrity_class,
    me?.cross_clan_integrity_class,
    me?.cross_community_integrity_class,
    trustSlip?.cci_class,
    trustSlip?.cross_client_integrity_class,
    trustSlip?.cross_clan_integrity_class,
    trustSlip?.cross_community_integrity_class,
    trust?.cci_band,
    trust?.cci?.band,
    (row as any)?.cci_band,
    (row as any)?.community_standing?.cci_band,
    (row as any)?.marketplace?.cci_band,
    (row as any)?.clan?.cci_band
  );

  if (cciBand || cciValue) {
    return getContextualEvidencePosture(cciValue, cciBand).shortLabel;
  }
  return "Not shown yet";
}

function communityFinanceLabel(row: CommunityRow | null | undefined): string {
  return (
    firstTruthy(
      row?.community_finance_health,
      row?.finance_health,
      row?.finance_band,
      row?.community_standing?.community_finance_health,
      row?.community_standing?.finance_health,
      row?.community_standing?.finance_band,
      row?.community?.community_finance_health,
      row?.community?.finance_health,
      row?.community?.finance_band,
      row?.marketplace?.community_finance_health,
      row?.marketplace?.finance_health,
      row?.marketplace?.finance_band,
      row?.clan?.community_finance_health,
      row?.clan?.finance_health,
      row?.clan?.finance_band,
      "Marketplace finance preparing"
    )
  );
}

function normalizeLoan(raw: any): LoanSupportItem | null {
  if (!raw) return null;

  const src = raw?.item || raw?.loan || raw;

  return {
    id: positiveNumber(firstDefined(src?.id, src?.loan_id)) || undefined,
    clan_id: positiveNumber(firstDefined(src?.clan_id, src?.community_id)) || undefined,
    title: firstTruthy(
      src?.title,
      src?.purpose,
      src?.name,
      src?.loan_title,
      src?.description
    ),
    purpose: firstTruthy(src?.purpose, src?.title, src?.loan_title),
    status: firstTruthy(src?.status, src?.loan_status, src?.state, "Open"),
    amount: firstDefined(
      src?.amount,
      src?.principal_amount,
      src?.loan_amount,
      src?.outstanding_amount,
      src?.requested_amount
    ),
    currency: firstTruthy(src?.currency, src?.currency_code, "NGN"),
    borrower_name: firstTruthy(
      src?.borrower_name,
      src?.member_name,
      src?.requester_name
    ),
    guarantor_name: firstTruthy(
      src?.guarantor_name,
      src?.supporter_name,
      src?.guarantee_name
    ),
    created_at: firstTruthy(src?.created_at, src?.requested_at),
    role: firstTruthy(
      src?.role,
      src?.my_role,
      src?.participant_role,
      src?.is_guarantor ? "Supporter" : "",
      src?.is_borrower ? "Borrower" : ""
    ),
  };
}

function normalizeLoanSummary(raw: any): LoanDraftSummary | null {
  if (!raw) return null;

  const src = raw?.item || raw?.loan || raw;

  return {
    id: positiveNumber(firstDefined(src?.id, src?.loan_id)) || undefined,
    status: firstTruthy(src?.status),
    amount: firstDefined(src?.amount),
    currency: firstTruthy(src?.currency, "NGN"),
    service_fee: firstDefined(src?.service_fee),
    net_disbursed_amount: firstDefined(src?.net_disbursed_amount),
    guarantor_pool: firstDefined(src?.guarantor_pool),
    platform_revenue: firstDefined(src?.platform_revenue),
    remaining_amount: firstDefined(src?.remaining_amount),
    guarantors_required: positiveNumber(src?.guarantors_required) || undefined,
    approved_guarantors: positiveNumber(src?.approved_guarantors) || undefined,
    guarantors_total: positiveNumber(src?.guarantors_total) || undefined,
    due_at: firstTruthy(src?.due_at),
    decision_at: firstTruthy(src?.decision_at),
  };
}

function normalizeSuggestedSupporter(raw: any): SuggestedSupporter | null {
  if (!raw) return null;

  const src = raw?.item || raw?.member || raw?.user || raw?.candidate || raw;

  const userId = positiveNumber(
    firstDefined(src?.user_id, src?.member_user_id, src?.id, src?.member_id)
  );
  const gmfnId = firstTruthy(
    src?.gmfn_id,
    src?.member_gmfn_id,
    src?.owner_gmfn_id
  );
  const name = firstTruthy(
    src?.display_name,
    src?.name,
    src?.nickname,
    [safeStr(src?.first_name), safeStr(src?.surname)].filter(Boolean).join(" "),
    gmfnId,
    userId ? `Member ${userId}` : ""
  );
  const reason = firstTruthy(src?.reason, src?.note, src?.detail, src?.why);
  const recommendedPledge = firstTruthy(
    src?.recommended_pledge_amount,
    src?.pledge_amount,
    src?.suggested_amount,
    src?.amount
  );

  if (!userId && !gmfnId && !name) return null;

  const key = userId > 0 ? `u-${userId}` : `g-${safeStr(gmfnId).toUpperCase()}`;

  return {
    key,
    userId: userId || undefined,
    gmfnId: gmfnId || undefined,
    name,
    reason: reason || undefined,
    recommendedPledge: recommendedPledge || undefined,
  };
}

function extractSuggestedSupporters(raw: any): SuggestedSupporter[] {
  const buckets = [
    raw?.items,
    raw?.suggestions,
    raw?.guarantors,
    raw?.candidates,
    raw?.recommended,
    raw?.data?.items,
    raw?.data?.suggestions,
  ];

  for (const bucket of buckets) {
    if (!Array.isArray(bucket)) continue;

    const rows = bucket
      .map((row: any) => normalizeSuggestedSupporter(row))
      .filter(Boolean) as SuggestedSupporter[];

    if (rows.length > 0) return rows;
  }

  return [];
}

function extractSuggestionMessage(raw: any): string {
  return firstTruthy(
    raw?.decision_message,
    raw?.message,
    raw?.summary?.message,
    raw?.summary?.note,
    raw?.borrower_message,
    raw?.liquidity_message,
    raw?.note,
    raw?.detail
  );
}

function extractGuaranteeTarget(
  suggestionRaw: any,
  loanSummary: LoanDraftSummary | null,
  fallbackAmount: string
): number {
  const candidates = [
    suggestionRaw?.guarantee_gap,
    suggestionRaw?.required_gap,
    suggestionRaw?.coverage_gap,
    suggestionRaw?.summary?.guarantee_gap,
    suggestionRaw?.summary?.required_gap,
    suggestionRaw?.loan?.guarantee_gap,
    loanSummary?.remaining_amount,
    loanSummary?.amount,
    fallbackAmount,
  ];

  for (const candidate of candidates) {
    const n = Number(candidate);
    if (Number.isFinite(n) && n > 0) return n;
  }

  return 0;
}

function computePerGuarantorPledge(total: number, count: number): string {
  if (!Number.isFinite(total) || total <= 0 || count <= 0) return "0";
  const value = total / count;
  return value.toFixed(2);
}

function getLoanAmountText(item: LoanSupportItem): string {
  const value = safeStr(item?.amount);
  const currency = safeStr(item?.currency);

  if (!value && !currency) return "No amount recorded yet";
  if (value && currency) return `${value} ${currency}`;
  return value || currency || "No amount recorded yet";
}

function safeDateTime(x: any): string {
  const raw = safeStr(x);
  if (!raw) return "";
  const d = new Date(raw);
  if (!Number.isFinite(d.getTime())) return raw;
  return d.toLocaleString();
}

function marketplaceRequestDetailLabel(value: unknown): string {
  const text = safeStr(value).trim().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  if (!text) return "";
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function marketplaceRequestVisibilityLabel(value: unknown): string {
  const normalized = safeStr(value).trim().toLowerCase();
  if (!normalized) return "";
  if (normalized === "community_visible" || normalized === "community") {
    return "Visible in this community";
  }
  if (normalized === "protected_target") {
    return "Shared only with the intended person";
  }
  return marketplaceRequestDetailLabel(normalized);
}

function marketplaceRouteWithQuery(
  path: string,
  entries: Record<string, string | number | null | undefined>
): string {
  const [pathAndSearch, hash = ""] = path.split("#", 2);
  const [base, search = ""] = pathAndSearch.split("?", 2);
  const params = new URLSearchParams(search);

  Object.entries(entries).forEach(([key, value]) => {
    const text = safeStr(value);
    if (text) params.set(key, text);
  });

  const query = params.toString();
  return `${base}${query ? `?${query}` : ""}${hash ? `#${hash}` : ""}`;
}

function supportCadenceLabel(value: any): string {
  const cadence = safeStr(value).toLowerCase();
  if (cadence === "weekly") return "Weekly";
  if (cadence === "biweekly") return "Every 2 weeks";
  if (cadence === "monthly") return "Monthly";
  return "Choose a plan";
}

function supportDueDateLabel(durationDays: number): string {
  if (!durationDays) return "After duration is set";
  const due = new Date();
  due.setDate(due.getDate() + durationDays);
  return due.toLocaleDateString();
}

function supportFeePreview(amount: number, guarantorsRequired: number) {
  const rate = guarantorsRequired > 0 ? 0.05 : 0.02;
  const fee = Math.round(amount * rate * 100) / 100;
  const net = Math.max(0, Math.round((amount - fee) * 100) / 100);
  return {
    fee: fee.toFixed(2),
    net: net.toFixed(2),
    rateLabel: guarantorsRequired > 0 ? "5%" : "2%",
  };
}

function marketplaceSurface(bg: string): string {
  if (bg === "#FFFFFF") {
    return "linear-gradient(180deg, var(--gsn-white) 0%, var(--gsn-blue-50) 54%, var(--gsn-surface-blue) 100%)";
  }

  if (bg === "#FCFEFF") {
    return "linear-gradient(180deg, var(--gsn-off-white) 0%, var(--gsn-blue-50) 100%)";
  }

  if (bg === "#F8FBFF") {
    return "linear-gradient(180deg, var(--gsn-blue-50) 0%, var(--gsn-surface-blue) 100%)";
  }

  return bg;
}

function pageCard(bg = "#FFFFFF"): React.CSSProperties {
  return {
    borderRadius: "var(--radius-lg)",
    border: "1px solid var(--gsn-border)",
    background: marketplaceSurface(bg),
    padding: 18,
    boxShadow: "var(--shadow-card)",
    backdropFilter: "blur(8px)",
    overflow: "hidden",
    overflowAnchor: "none",
  };
}

function marketplaceProfileBackground(): string {
  return "linear-gradient(180deg, var(--gsn-white) 0%, var(--gsn-blue-50) 54%, var(--gsn-surface-blue) 100%)";
}

function marketplaceProfileStatStyle(): React.CSSProperties {
  return {
    borderRadius: 15,
    border: "1px solid var(--gsn-border)",
    background:
      "linear-gradient(180deg, var(--gsn-white) 0%, var(--gsn-blue-50) 100%)",
    padding: 13,
    minHeight: 82,
    boxShadow: "var(--shadow-soft)",
  };
}

function marketplaceShellStyle(isCompact: boolean): React.CSSProperties {
  return {
    position: "relative",
    maxWidth: 1180,
    margin: "0 auto",
    padding: isCompact ? 11 : 20,
    paddingBottom: isCompact ? 26 : 40,
    display: "grid",
    gap: isCompact ? 13 : 17,
    borderRadius: isCompact ? "var(--radius-lg)" : "var(--radius-xl)",
    border: "1px solid var(--gsn-border-strong)",
    isolation: "isolate",
    background: isCompact ? AUTHENTICATED_STATIC_NEON_STAGE : "var(--page-bg)",
    boxShadow: "var(--shadow-card)",
    overflow: "hidden",
  };
}

function marketplaceAuraStyle(isCompact: boolean): React.CSSProperties {
  return {
    position: "absolute",
    inset: isCompact ? "-7% -38%" : "-10% -18%",
    zIndex: 0,
    pointerEvents: "none",
    opacity: 0,
    background: "none",
    transform: "none",
    animation: "none",
    willChange: "auto",
  };
}

function marketplaceWatermarkStyle(isCompact: boolean): React.CSSProperties {
  return {
    position: "absolute",
    right: isCompact ? -28 : 20,
    top: isCompact ? 70 : 88,
    zIndex: 0,
    opacity: isCompact ? 0.045 : 0.065,
    pointerEvents: "none",
    filter: "drop-shadow(0 18px 30px rgba(16,36,58,0.14))",
  };
}

function marketplaceContentStyle(isCompact: boolean): React.CSSProperties {
  return {
    position: "relative",
    zIndex: 1,
    display: "grid",
    gap: isCompact ? 10 : 18,
  };
}

function MarketplaceShellLayers({ isCompact }: { isCompact: boolean }) {
  return (
    <>
      <style>
        {`
          @keyframes marketplaceAuraShift {
            0% {
              transform: translate3d(-1.2%, -0.6%, 0) scale(1);
              opacity: 0.62;
            }
            50% {
              transform: translate3d(1%, 1%, 0) scale(1.025);
              opacity: 0.76;
            }
            100% {
              transform: translate3d(1.8%, -0.4%, 0) scale(1.015);
              opacity: 0.68;
            }
          }

          @media (prefers-reduced-motion: reduce) {
            .marketplace-aura-shift {
              animation: none !important;
              transform: none !important;
            }
          }
        `}
      </style>
      <div
        aria-hidden="true"
        className="marketplace-aura-shift"
        style={marketplaceAuraStyle(isCompact)}
      />
      <div style={marketplaceWatermarkStyle(isCompact)} aria-hidden="true">
        <GSNBrandMark
          width={isCompact ? 180 : 260}
          height={isCompact ? 218 : 315}
        />
      </div>
    </>
  );
}

function MarketplaceShell({
  children,
  isCompact,
}: {
  children: React.ReactNode;
  isCompact: boolean;
}) {
  return (
    <main className="gsn-page theme-marketplace">
      <div style={marketplaceShellStyle(isCompact)} data-gsn-neon-page="marketplace">
        <MarketplaceShellLayers isCompact={isCompact} />
        <div style={marketplaceContentStyle(isCompact)}>{children}</div>
      </div>
    </main>
  );
}

function softCard(bg = "#F8FBFF"): React.CSSProperties {
  return {
    borderRadius: 17,
    border: "1px solid var(--gsn-border)",
    background: marketplaceSurface(bg),
    padding: 15,
    boxShadow: "var(--shadow-soft)",
    backdropFilter: "blur(6px)",
    overflowAnchor: "none",
  };
}

function innerCard(bg = "#FFFFFF"): React.CSSProperties {
  return {
    borderRadius: 15,
    border: "1px solid var(--gsn-border)",
    background: marketplaceSurface(bg),
    padding: 13,
    boxShadow: "var(--shadow-soft)",
    backdropFilter: "blur(5px)",
    overflowAnchor: "none",
  };
}


function marketplaceDepartmentShellStyle(
  tone: MarketplaceDepartmentTone,
  isCompact: boolean
): React.CSSProperties {
  const toneMap: Record<
    MarketplaceDepartmentTone,
    { border: string; background: string; shadow: string }
  > = {
    trade: {
      border: "1px solid rgba(13,95,168,0.22)",
      background:
        "linear-gradient(180deg, rgba(248,251,255,0.99) 0%, rgba(235,244,253,0.96) 100%)",
      shadow: "0 16px 34px rgba(13,95,168,0.10)",
    },
    members: {
      border: "1px solid rgba(37,166,90,0.20)",
      background:
        "linear-gradient(180deg, rgba(255,255,255,0.99) 0%, rgba(241,250,245,0.95) 100%)",
      shadow: "0 16px 34px rgba(37,166,90,0.09)",
    },
    support: {
      border: "1px solid rgba(37,166,90,0.20)",
      background:
        "linear-gradient(180deg, rgba(248,253,250,0.99) 0%, rgba(231,246,238,0.95) 100%)",
      shadow: "0 16px 34px rgba(37,166,90,0.09)",
    },
    rosca: {
      border: "1px solid rgba(184,135,30,0.24)",
      background:
        "linear-gradient(180deg, rgba(255,253,247,0.99) 0%, rgba(248,239,212,0.95) 100%)",
      shadow: "0 16px 34px rgba(184,135,30,0.10)",
    },
    neutral: {
      border: "1px solid rgba(16,37,59,0.10)",
      background:
        "linear-gradient(180deg, rgba(255,255,255,0.99) 0%, rgba(248,251,255,0.96) 100%)",
      shadow: "0 16px 34px rgba(10,24,49,0.08)",
    },
  };
  const toneStyle = toneMap[tone];

  return {
    marginTop: isCompact ? 14 : 16,
    borderRadius: isCompact ? 18 : 22,
    border: toneStyle.border,
    background: toneStyle.background,
    padding: isCompact ? 12 : 14,
    boxShadow: toneStyle.shadow,
    display: "grid",
    gap: isCompact ? 10 : 12,
    overflow: "hidden",
    overflowAnchor: "none",
  };
}

function marketplaceDepartmentHeaderStyle(
  isCompact: boolean
): React.CSSProperties {
  return {
    display: "flex",
    justifyContent: "space-between",
    gap: isCompact ? 8 : 10,
    alignItems: "center",
    flexWrap: "wrap",
    paddingBottom: isCompact ? 8 : 10,
    borderBottom: "1px solid rgba(16,37,59,0.08)",
  };
}

function sectionLabel(): React.CSSProperties {
  return {
    fontSize: 12,
    color: "#173750",
    fontWeight: 900,
    letterSpacing: 0,
    textTransform: "uppercase",
  };
}

function badgeStyle(primary = false): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    minHeight: 28,
    borderRadius: 999,
    padding: "6px 10px",
    border: primary
      ? "1px solid rgba(34,82,120,0.10)"
      : "1px solid rgba(16,37,59,0.08)",
    background: primary
      ? "linear-gradient(180deg, rgba(224,236,248,0.96) 0%, rgba(208,224,239,0.92) 100%)"
      : "linear-gradient(180deg, rgba(236,243,250,0.94) 0%, rgba(222,233,244,0.9) 100%)",
    color: primary ? "#1E4868" : "#42596F",
    fontSize: 12,
    fontWeight: 900,
    whiteSpace: "normal",
    boxShadow:
      "inset 0 1px 0 rgba(255,255,255,0.72), 0 6px 14px rgba(10,24,49,0.05)",
  };
}

// alias kept to match existing component usage
function badge(primary = false): React.CSSProperties {
  return badgeStyle(primary);
}

function compactStatusPillStyle(primary = false): React.CSSProperties {
  return {
    ...badgeStyle(primary),
    maxWidth: "100%",
    overflowWrap: "normal",
    wordBreak: "normal",
    hyphens: "none",
  };
}

function stableStatusPillStyle(primary = false): React.CSSProperties {
  return {
    ...badgeStyle(primary),
    height: 34,
    minHeight: 34,
    maxHeight: 34,
    maxWidth: "100%",
    overflow: "hidden",
    whiteSpace: "nowrap",
    textOverflow: "ellipsis",
  };
}

function publicShopActionUnavailableMessage(
  isPreparing: boolean,
  fallbackText: string
) {
  return isPreparing
    ? "Public shop link is already refreshing."
    : fallbackText;
}

function marketplaceActionStyle(
  kind: "primary" | "secondary" | "soft" = "secondary",
  disabled = false
): React.CSSProperties {
  if (kind === "primary") {
    return {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      height: 56,
      minHeight: 56,
      maxHeight: 56,
      padding: "0 15px",
      borderRadius: 14,
      border: disabled
        ? "1px solid rgba(66,87,106,0.42)"
        : "1px solid rgba(255,255,255,0.18)",
      background: disabled
        ? "linear-gradient(180deg, #DDE8F1 0%, #C5D6E4 58%, #AFC3D3 100%)"
        : "linear-gradient(180deg, var(--primary-accent) 0%, #0b5f43 100%)",
      color: disabled ? "#34495F" : "var(--gsn-text-inverse)",
      fontWeight: 900,
      fontSize: 13,
      lineHeight: 1.15,
      textAlign: "center",
      textDecoration: "none",
      cursor: disabled ? "not-allowed" : "pointer",
      whiteSpace: "nowrap",
      overflowWrap: "normal",
      wordBreak: "normal",
      hyphens: "none",
      textOverflow: "ellipsis",
      opacity: 1,
      boxShadow:
        disabled
          ? "0 10px 18px rgba(8,35,58,0.12), inset 0 1px 0 rgba(255,255,255,0.70), inset 0 -2px 0 rgba(8,35,58,0.14)"
          : "0 14px 24px rgba(22,130,84,0.22), inset 0 1px 0 rgba(255,255,255,0.20), inset 0 -2px 0 rgba(3,16,31,0.16)",
      touchAction: "manipulation",
      WebkitTapHighlightColor: "transparent",
      userSelect: "none",
      WebkitUserSelect: "none",
      boxSizing: "border-box",
      appearance: "none",
      WebkitAppearance: "none",
      pointerEvents: "auto",
      overflow: "hidden",
      transform: "none",
      translate: "none",
      scale: "none",
      flexShrink: 0,
      overflowAnchor: "none",
      transition: "none",
    };
  }

  if (kind === "soft") {
    return {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      height: 56,
      minHeight: 56,
      maxHeight: 56,
      padding: "0 14px",
      borderRadius: 13,
      border: disabled
        ? "1px solid rgba(66,87,106,0.40)"
        : "1px solid rgba(8,35,58,0.34)",
      background:
        disabled
          ? "linear-gradient(180deg, #E0EAF2 0%, #CBDCE8 52%, #B5C9DA 100%)"
          : "linear-gradient(180deg, #EFF6FB 0%, #D8E8F5 46%, #BFD7EA 100%)",
      color: disabled ? "#34495F" : "#08233A",
      fontWeight: 900,
      fontSize: 12,
      lineHeight: 1.15,
      textAlign: "center",
      textDecoration: "none",
      cursor: disabled ? "not-allowed" : "pointer",
      whiteSpace: "nowrap",
      overflowWrap: "normal",
      wordBreak: "normal",
      hyphens: "none",
      textOverflow: "ellipsis",
      opacity: 1,
      boxShadow:
        disabled
          ? "0 9px 16px rgba(8,35,58,0.10), inset 0 1px 0 rgba(255,255,255,0.76), inset 0 -2px 0 rgba(8,35,58,0.12)"
          : "0 10px 18px rgba(8,35,58,0.10), inset 0 1px 0 rgba(255,255,255,0.84), inset 0 -2px 0 rgba(8,35,58,0.12)",
      touchAction: "manipulation",
      WebkitTapHighlightColor: "transparent",
      userSelect: "none",
      WebkitUserSelect: "none",
      boxSizing: "border-box",
      appearance: "none",
      WebkitAppearance: "none",
      pointerEvents: "auto",
      overflow: "hidden",
      transform: "none",
      translate: "none",
      scale: "none",
      flexShrink: 0,
      overflowAnchor: "none",
      transition: "none",
    };
  }

  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    height: 56,
    minHeight: 56,
    maxHeight: 56,
    padding: "0 15px",
    borderRadius: 14,
    border: disabled
      ? "1px solid rgba(66,87,106,0.42)"
      : "1px solid rgba(6,24,39,0.42)",
    background:
      disabled
        ? "linear-gradient(180deg, #DDE8F1 0%, #C5D6E4 58%, #AFC3D3 100%)"
        : "linear-gradient(180deg, #0B2D4A 0%, #08233A 62%, #061827 100%)",
    color: disabled ? "#34495F" : "#FFFFFF",
    fontWeight: 900,
    fontSize: 13,
    lineHeight: 1.15,
    textAlign: "center",
    textDecoration: "none",
    cursor: disabled ? "not-allowed" : "pointer",
    whiteSpace: "nowrap",
    overflowWrap: "normal",
    wordBreak: "normal",
    hyphens: "none",
    textOverflow: "ellipsis",
    opacity: 1,
    boxShadow:
      disabled
        ? "0 10px 18px rgba(8,35,58,0.12), inset 0 1px 0 rgba(255,255,255,0.70), inset 0 -2px 0 rgba(8,35,58,0.14)"
        : "0 13px 22px rgba(6,24,39,0.22), inset 0 1px 0 rgba(255,255,255,0.14), inset 0 -2px 0 rgba(0,0,0,0.18)",
    touchAction: "manipulation",
    WebkitTapHighlightColor: "transparent",
    userSelect: "none",
    WebkitUserSelect: "none",
    boxSizing: "border-box",
    appearance: "none",
    WebkitAppearance: "none",
    pointerEvents: "auto",
    overflow: "hidden",
    transform: "none",
    translate: "none",
    scale: "none",
    flexShrink: 0,
    overflowAnchor: "none",
    transition: "none",
  };
}

function maskedLinkCode(url: string): string {
  if (!url) return "";

  try {
    const parsed = new URL(url);
    const pathParts = parsed.pathname.split("/").filter(Boolean);
    const tail = pathParts[pathParts.length - 1] || "";
    if (!tail) return "";
    if (tail.length <= 12) return tail;
    return `${tail.slice(0, 6)}...${tail.slice(-4)}`;
  } catch {
    if (url.length <= 16) return url;
    return `${url.slice(0, 8)}...${url.slice(-4)}`;
  }
}

function buildMaskedLinkLabel(
  url: string,
  kind: "join" | "marketplace" | "shop",
  subject: string
): string {
  if (!url) return "";

  const code = maskedLinkCode(url);
  const cleanedSubject = safeStr(subject) || "GSN";
  const suffix = (label: string) => (code ? ` - ${label} ${code}` : "");

  if (kind === "join") {
    return `Secure GSN join link for ${cleanedSubject}${suffix("code")}`;
  }

  if (kind === "marketplace") {
    return `Community verification record for ${cleanedSubject}${suffix("ref")}`;
  }

  return `Public shop face${suffix("ref")}`;

}

function cleanMaskedLinkLabel(label: string): string {
  return label.replace(/\s+[^ -~]+\s+/g, " - ");
}

function shareMessageCardStyle(isCompact = false): React.CSSProperties {
  return {
    marginTop: 10,
    borderRadius: 14,
    border: "1px solid rgba(16,37,59,0.14)",
    background:
      "linear-gradient(180deg, rgba(248,251,255,0.99) 0%, rgba(232,241,249,0.95) 100%)",
    boxShadow:
      "0 12px 20px rgba(10,24,49,0.07), inset 0 1px 0 rgba(255,255,255,0.9)",
    padding: "10px 12px",
    minHeight: isCompact ? 146 : 132,
    maxHeight: isCompact ? 146 : 164,
    overflow: "hidden",
    overflowAnchor: "none",
  };
}

function joinShareMessageCardStyle(isCompact: boolean): React.CSSProperties {
  return {
    ...shareMessageCardStyle(isCompact),
    height: isCompact ? 146 : 132,
    minHeight: isCompact ? 146 : 132,
    maxHeight: isCompact ? 146 : 132,
  };
}

function linkReserveTextStyle(): React.CSSProperties {
  return {
    ...marketplaceLinkSummaryStyle(true),
    height: 66,
    minHeight: 66,
    maxHeight: 66,
    overflow: "hidden",
  };
}

function marketplaceLinkSummaryStyle(isCompact: boolean): React.CSSProperties {
  return {
    marginTop: isCompact ? 8 : 10,
    minHeight: isCompact ? 36 : 48,
    borderRadius: isCompact ? 14 : 16,
    border: "1px solid rgba(11,45,74,0.10)",
    background:
      "linear-gradient(180deg, rgba(246,250,255,0.98) 0%, rgba(233,242,250,0.94) 100%)",
    color: "#334B61",
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: isCompact ? "7px 10px" : "9px 12px",
    fontSize: isCompact ? 12 : 13,
    fontWeight: 820,
    lineHeight: 1.18,
    overflow: "hidden",
    overflowWrap: "break-word",
    wordBreak: "normal",
    hyphens: "none",
  };
}

function marketplaceLinkHeroStyle(isCompact: boolean): React.CSSProperties {
  return {
    marginTop: isCompact ? 8 : 14,
    borderRadius: isCompact ? 16 : 26,
    border: "1px solid rgba(16,37,59,0.10)",
    background:
      "linear-gradient(180deg, rgba(255,255,255,0.99) 0%, rgba(247,250,255,0.98) 100%)",
    boxShadow:
      "0 18px 34px rgba(10,24,49,0.09), inset 0 1px 0 rgba(255,255,255,0.9)",
    overflow: "hidden",
    display: "grid",
    gridTemplateColumns: isCompact ? "58px minmax(0, 1fr)" : "128px minmax(0, 1fr)",
    minHeight: isCompact ? 82 : 126,
  };
}

function marketplaceLinkHeroIconStyle(isCompact: boolean): React.CSSProperties {
  return {
    minHeight: "100%",
    display: "grid",
    placeItems: "center",
    color: "#0B2D4A",
    background:
      "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(246,250,255,0.96) 100%)",
    borderRight: "1px solid rgba(13,95,168,0.10)",
    boxShadow:
      "inset 5px 0 0 rgba(214,170,69,0.24), inset 0 1px 0 rgba(255,255,255,0.96)",
    fontSize: isCompact ? 36 : 46,
  };
}

function marketplaceLinkHeroBodyStyle(isCompact: boolean): React.CSSProperties {
  return {
    minWidth: 0,
    padding: isCompact ? "9px 10px" : "18px 22px",
    display: "grid",
    gap: isCompact ? 7 : 10,
    alignContent: "center",
  };
}

function marketplaceLinkHeroTitleStyle(isCompact: boolean): React.CSSProperties {
  return {
    color: "#07172C",
    fontSize: isCompact ? 20 : 32,
    lineHeight: 1.05,
    fontWeight: 950,
    letterSpacing: 0,
    overflowWrap: "break-word",
  };
}

function marketplaceLinkHeroSubtitleStyle(isCompact: boolean): React.CSSProperties {
  return {
    color: "#4A6178",
    fontSize: isCompact ? 12.5 : 17,
    lineHeight: 1.2,
    fontWeight: 760,
  };
}

function marketplaceLinkHeroPillRowStyle(): React.CSSProperties {
  return {
    display: "flex",
    gap: 8,
    flexWrap: "wrap",
    alignItems: "center",
  };
}

function marketplaceLinkHeroPillStyle(): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    minHeight: 28,
    borderRadius: 12,
    padding: "0 9px",
    border: "1px solid rgba(11,45,74,0.11)",
    background:
      "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(236,244,255,0.96) 100%)",
    color: "#173750",
    fontSize: 11.5,
    fontWeight: 900,
    whiteSpace: "nowrap",
    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.88)",
  };
}

function marketplaceLinkChooserGridStyle(isCompact: boolean): React.CSSProperties {
  return {
    marginTop: 14,
    display: "grid",
    gridTemplateColumns: isCompact ? "1fr" : "repeat(3, minmax(0, 1fr))",
    gap: isCompact ? 9 : 12,
    width: "100%",
    maxWidth: "100%",
    overflow: "hidden",
    overflowAnchor: "none",
    transition: "none",
  };
}

function marketplaceLinkChooserButtonStyle(
  isCompact: boolean,
  primary = false
): React.CSSProperties {
  return {
    ...marketplaceActionStyle(primary ? "primary" : "soft"),
    width: "100%",
    minWidth: 0,
    height: isCompact ? 68 : 88,
    minHeight: isCompact ? 68 : 88,
    maxHeight: isCompact ? 68 : 88,
    borderRadius: isCompact ? 18 : 20,
    padding: isCompact ? "9px 10px" : "12px 13px",
    display: "grid",
    gridTemplateColumns: isCompact ? "44px minmax(0, 1fr)" : "58px minmax(0, 1fr)",
    gap: 9,
    alignItems: "center",
    justifyContent: "stretch",
    textAlign: "left",
    overflow: "hidden",
    overflowAnchor: "none",
    transition: "none",
  };
}

function marketplaceLinkChooserTextStyle(): React.CSSProperties {
  return {
    minWidth: 0,
    maxWidth: "100%",
    display: "grid",
    gap: 3,
    overflow: "hidden",
  };
}

function marketplaceLinkChooserTitleStyle(isCompact: boolean): React.CSSProperties {
  return {
    minWidth: 0,
    maxWidth: "100%",
    color: "#07172C",
    fontSize: isCompact ? 15 : 17,
    lineHeight: 1.08,
    fontWeight: 950,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  };
}

function marketplaceLinkChooserDetailStyle(isCompact: boolean): React.CSSProperties {
  return {
    minWidth: 0,
    maxWidth: "100%",
    color: "#516579",
    fontSize: isCompact ? 11.5 : 12.5,
    lineHeight: 1.18,
    fontWeight: 760,
    display: "-webkit-box",
    WebkitLineClamp: 2,
    WebkitBoxOrient: "vertical",
    overflow: "hidden",
  };
}

function marketplaceLinkToolHeaderStyle(isCompact: boolean): React.CSSProperties {
  return {
    marginTop: 14,
    borderRadius: isCompact ? 18 : 20,
    border: "1px solid rgba(11,45,74,0.10)",
    background:
      "linear-gradient(180deg, rgba(247,251,255,0.99) 0%, rgba(236,245,255,0.96) 100%)",
    padding: isCompact ? 9 : 12,
    display: "grid",
    gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1fr) 180px",
    gap: 10,
    alignItems: "center",
    overflow: "hidden",
    overflowAnchor: "none",
    transition: "none",
  };
}

function marketplaceLinkActiveToolStackStyle(): React.CSSProperties {
  return {
    marginTop: 12,
    display: "grid",
    gap: 12,
    width: "100%",
    maxWidth: "100%",
    minWidth: 0,
    overflow: "visible",
    overflowAnchor: "none",
    transition: "none",
  };
}

function marketplaceLinkRowStyle(isCompact: boolean, expanded = false): React.CSSProperties {
  return {
    width: "100%",
    maxWidth: "100%",
    minWidth: 0,
    boxSizing: "border-box",
    borderRadius: isCompact ? 20 : 22,
    border: expanded
      ? "1.5px solid rgba(27,102,210,0.45)"
      : "1px solid rgba(16,37,59,0.10)",
    background:
      "linear-gradient(180deg, rgba(255,255,255,0.99) 0%, rgba(248,251,255,0.98) 100%)",
    boxShadow:
      expanded
        ? "0 16px 32px rgba(27,102,210,0.10), inset 0 1px 0 rgba(255,255,255,0.9)"
        : "0 12px 24px rgba(10,24,49,0.065), inset 0 1px 0 rgba(255,255,255,0.9)",
    padding: isCompact ? 9 : 14,
    display: "grid",
    gap: isCompact ? 8 : expanded ? 12 : 10,
    overflow: expanded ? "visible" : "hidden",
    overflowAnchor: "none",
    transition: "none",
  };
}

function marketplaceLinkRowHeaderStyle(isCompact: boolean): React.CSSProperties {
  return {
    width: "100%",
    maxWidth: "100%",
    minWidth: 0,
    boxSizing: "border-box",
    display: "grid",
    gridTemplateColumns: isCompact
      ? "44px minmax(0, 1fr)"
      : "58px minmax(0, 1fr) auto",
    gridTemplateRows: isCompact ? "auto auto" : undefined,
    gap: isCompact ? 8 : 14,
    alignItems: "center",
    overflow: "hidden",
  };
}

function marketplaceLinkRowIconStyle(
  tone: "blue" | "gold" | "green" | "purple" | "navy",
  isCompact: boolean
): React.CSSProperties {
  const accents = {
    blue: "rgba(27,102,210,0.22)",
    gold: "rgba(214,170,69,0.24)",
    green: "rgba(37,166,90,0.18)",
    purple: "rgba(106,68,216,0.17)",
    navy: "rgba(11,45,74,0.16)",
  };

  return {
    width: isCompact ? 44 : 58,
    height: isCompact ? 44 : 58,
    borderRadius: isCompact ? 13 : 16,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    color: "#0B2D4A",
    background:
      "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(247,251,255,0.96) 100%)",
    border: "1px solid rgba(13,95,168,0.12)",
    boxShadow:
      `0 12px 22px rgba(10,24,49,0.10), inset 4px 0 0 ${accents[tone]}, inset 0 1px 0 rgba(255,255,255,0.96)`,
    flexShrink: 0,
  };
}

function marketplaceLinkRowTitleStyle(isCompact: boolean): React.CSSProperties {
  return {
    minWidth: 0,
    maxWidth: "100%",
    color: "#07172C",
    fontSize: isCompact ? 17 : 23,
    lineHeight: 1.08,
    fontWeight: 950,
    display: "-webkit-box",
    WebkitLineClamp: 2,
    WebkitBoxOrient: "vertical",
    overflow: "hidden",
    overflowWrap: "break-word",
    wordBreak: "normal",
    hyphens: "none",
  };
}

function marketplaceLinkRowSubStyle(isCompact: boolean): React.CSSProperties {
  return {
    minWidth: 0,
    maxWidth: "100%",
    marginTop: 3,
    color: "#516579",
    fontSize: isCompact ? 12 : 15,
    lineHeight: 1.18,
    fontWeight: 760,
    display: "-webkit-box",
    WebkitLineClamp: isCompact ? 2 : 3,
    WebkitBoxOrient: "vertical",
    overflow: "hidden",
    overflowWrap: "break-word",
    wordBreak: "normal",
    hyphens: "none",
  };
}

function marketplaceLinkRowStatusStyle(
  tone: "ready" | "warn" | "idle" = "ready",
  isCompact = false
): React.CSSProperties {
  const colors = {
    ready: {
      color: "#12633F",
      bg: "linear-gradient(180deg, #EEFBF4 0%, #D9F0E3 100%)",
      border: "1px solid rgba(46,155,98,0.18)",
    },
    warn: {
      color: "#8A5A05",
      bg: "linear-gradient(180deg, #FFF9E8 0%, #F6E6C3 100%)",
      border: "1px solid rgba(214,170,69,0.28)",
    },
    idle: {
      color: "#45586C",
      bg: "linear-gradient(180deg, #F5F8FC 0%, #E9EEF6 100%)",
      border: "1px solid rgba(16,37,59,0.08)",
    },
  };

  return {
    ...stableStatusPillStyle(tone === "ready"),
    height: isCompact ? 28 : 30,
    minHeight: isCompact ? 28 : 30,
    maxHeight: isCompact ? 28 : 30,
    padding: "0 9px",
    color: colors[tone].color,
    background: colors[tone].bg,
    border: colors[tone].border,
    justifyContent: "center",
    gridColumn: isCompact ? "2 / 3" : undefined,
    justifySelf: isCompact ? "start" : undefined,
    maxWidth: isCompact ? "100%" : undefined,
    whiteSpace: "nowrap",
  };
}

function marketplaceLinkMiniIconStyle(): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 7,
    flexShrink: 0,
  };
}

function buildGsnEmailSubject(
  kind: "join" | "marketplace" | "shop",
  communityName: string
): string {
  const cleanedCommunity = safeStr(communityName) || "this GSN community";

  if (kind === "join") {
    return `GSN community join link for ${cleanedCommunity}`;
  }

  if (String(kind) === "marketplace") {
    return `GSN community verification link for ${cleanedCommunity}`;
  }

  if (kind === "marketplace") {
    return `GSN marketplace link for ${cleanedCommunity}`;
  }

  return "GSN public shop link";
}

function marketplaceInlineActionsStyle(
  isCompact: boolean
): React.CSSProperties {
  return {
    width: "100%",
    maxWidth: "100%",
    minWidth: 0,
    boxSizing: "border-box",
    marginTop: isCompact ? 8 : 12,
    display: "grid",
    gridTemplateColumns: isCompact
      ? "repeat(2, minmax(0, 1fr))"
      : "repeat(auto-fit, minmax(168px, 1fr))",
    gridAutoRows: isCompact ? "56px" : "58px",
    gap: 8,
    alignItems: "stretch",
    alignContent: "start",
    justifyItems: "stretch",
    overflow: "hidden",
    overflowAnchor: "none",
    transition: "none",
  };
}

function marketplaceJoinActionsStyle(
  isCompact: boolean
): React.CSSProperties {
  return {
    ...marketplaceInlineActionsStyle(isCompact),
    gridTemplateColumns: isCompact ? "1fr" : "repeat(auto-fit, minmax(168px, 1fr))",
  };
}

function marketplaceInlineActionStyle(
  kind: "primary" | "secondary" | "soft",
  disabled: boolean,
  _isCompact: boolean
): React.CSSProperties {
  return {
    ...marketplaceActionStyle(kind, disabled),
    width: "100%",
    maxWidth: "100%",
    minWidth: 0,
    boxSizing: "border-box",
    height: _isCompact ? 56 : 58,
    minHeight: _isCompact ? 56 : 58,
    maxHeight: _isCompact ? 56 : 58,
    padding: _isCompact ? "0 10px" : "0 11px",
    pointerEvents: "auto",
    touchAction: "manipulation",
    overflowAnchor: "none",
    whiteSpace: "normal",
    overflow: "hidden",
    textOverflow: "clip",
    overflowWrap: "normal",
    wordBreak: "normal",
    hyphens: "none",
    transition: "none",
    fontSize: _isCompact ? 12.5 : undefined,
    lineHeight: 1.08,
  };
}

function intentGuideCardStyle(): React.CSSProperties {
  return {
    marginTop: 14,
    borderRadius: 20,
    border: "1px solid rgba(16,37,59,0.10)",
    background: "linear-gradient(180deg, #FFFFFF 0%, #F4F8FB 100%)",
    padding: 14,
    boxShadow:
      "0 12px 22px rgba(10,24,49,0.055), inset 0 1px 0 rgba(255,255,255,0.76)",
  };
}

function intentChoiceStyle(
  tone: MarketplaceIntentItem["tone"]
): React.CSSProperties {
  return {
    ...marketplaceActionStyle(tone),
    height: 82,
    minHeight: 82,
    maxHeight: 82,
    alignItems: "flex-start",
    flexDirection: "column",
    justifyContent: "center",
    gap: 4,
    padding: "10px 12px",
    textAlign: "left",
    overflow: "hidden",
    overflowAnchor: "none",
    transition: "none",
  };
}

function marketplaceOsSectionStyle(isCompact: boolean): React.CSSProperties {
  return {
    ...pageCard(isCompact ? "rgba(3,20,38,0.78)" : "#FFFFFF"),
    order: 2,
    padding: isCompact ? "20px 14px 14px" : 18,
    border: isCompact
      ? "1px solid rgba(91,226,255,0.16)"
      : "1px solid var(--gsn-border)",
  };
}

function marketplaceOsIconStyle(bg: string, isCompact = false): React.CSSProperties {
  return {
    gridArea: "icon",
    width: isCompact ? 46 : 62,
    height: isCompact ? 46 : 62,
    borderRadius: isCompact ? 15 : 19,
    margin: isCompact ? 0 : "0 auto",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    background:
      "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(247,251,255,0.96) 100%)",
    border: "1px solid rgba(13,95,168,0.12)",
    color: "#0B2D4A",
    fontSize: isCompact ? 26 : 30,
    boxShadow:
      "0 12px 22px rgba(10,24,49,0.10), inset 4px 0 0 rgba(214,170,69,0.18), inset 0 1px 0 rgba(255,255,255,0.96)",
    outline: `1px solid ${bg.includes("#25A65A") ? "rgba(46,155,98,0.10)" : "rgba(214,170,69,0.08)"}`,
    outlineOffset: -2,
  };
}

function marketplaceOsRowStyle(isCompact: boolean): React.CSSProperties {
  return {
    width: "100%",
    height: isCompact ? 116 : 96,
    minHeight: isCompact ? 116 : 96,
    maxHeight: isCompact ? 116 : 96,
    borderRadius: isCompact ? 18 : 16,
    border: "1px solid var(--gsn-border)",
    background:
      "linear-gradient(180deg, var(--gsn-white) 0%, var(--gsn-blue-50) 100%)",
    padding: isCompact ? 12 : 13,
    display: "grid",
    gridTemplateColumns: isCompact
      ? "42px minmax(0, 1fr) 18px"
      : "46px minmax(0, 1fr) 20px",
    gap: isCompact ? 10 : 12,
    alignItems: "center",
    color: "var(--gsn-text-main)",
    textAlign: "left",
    boxShadow: "var(--shadow-soft)",
    cursor: "pointer",
    touchAction: "manipulation",
    WebkitTapHighlightColor: "transparent",
    userSelect: "none",
    appearance: "none",
    WebkitAppearance: "none",
    boxSizing: "border-box",
    overflow: "hidden",
    overflowAnchor: "none",
    transform: "none",
    flexShrink: 0,
    transition: "none",
  };
}

function marketplaceFrontLaneCardStyle(isCompact: boolean): React.CSSProperties {
  return {
    ...marketplaceOsRowStyle(isCompact),
    minHeight: isCompact ? 76 : 116,
    height: isCompact ? 76 : "auto",
    maxHeight: isCompact ? 76 : "none",
    borderRadius: isCompact ? 20 : 22,
    gridTemplateColumns: isCompact
      ? "36px minmax(0, 1fr) 16px"
      : "64px minmax(0, 1fr) 20px",
    padding: isCompact ? 7 : 16,
    gap: isCompact ? 6 : 16,
    background:
      "linear-gradient(180deg, rgba(255,255,255,0.995) 0%, rgba(250,253,255,0.98) 100%)",
  };
}

function marketplaceFrontLaneIconStyle(
  bg: string,
  isCompact = false
): React.CSSProperties {
  return {
    ...marketplaceOsRowIconStyle(bg, isCompact),
    width: isCompact ? 36 : 64,
    height: isCompact ? 36 : 64,
    borderRadius: isCompact ? 12 : 20,
  };
}

function marketplaceFrontTagRowStyle(isCompact = false): React.CSSProperties {
  return {
    display: "flex",
    gap: isCompact ? 5 : 7,
    flexWrap: isCompact ? "nowrap" : "wrap",
    alignItems: "center",
    minWidth: 0,
    overflow: isCompact ? "hidden" : undefined,
  };
}

function marketplaceFrontTagStyle(
  color: string,
  background: string,
  isCompact = false
): React.CSSProperties {
  return {
    borderRadius: 999,
    background,
    color,
    padding: isCompact ? "4px 7px" : "6px 10px",
    fontSize: isCompact ? 10 : 12,
    fontWeight: 950,
    lineHeight: 1.15,
    whiteSpace: "nowrap",
    maxWidth: "100%",
    overflow: "hidden",
    textOverflow: "ellipsis",
  };
}

function marketplaceLiveMarketGridStyle(isCompact: boolean): React.CSSProperties {
  return {
    marginTop: 12,
    display: "grid",
    gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1.05fr) minmax(0, 0.95fr)",
    gap: isCompact ? 10 : 12,
    alignItems: "stretch",
  };
}

function marketplaceLiveMarketCardStyle(tone: "needs" | "shops" | "matches", isCompact: boolean): React.CSSProperties {
  const accent =
    tone === "needs"
      ? "rgba(11,99,209,0.20)"
      : tone === "shops"
      ? "rgba(214,170,69,0.22)"
      : "rgba(37,166,90,0.18)";
  return {
    borderRadius: isCompact ? 20 : 20,
    border: `1px solid ${accent}`,
    background: isCompact
      ? "rgba(255,255,255,0.96)"
      : tone === "needs"
      ? "linear-gradient(180deg, rgba(247,251,255,0.99) 0%, rgba(234,243,255,0.96) 100%)"
      : tone === "shops"
      ? "linear-gradient(180deg, rgba(255,253,247,0.99) 0%, rgba(247,251,255,0.96) 100%)"
      : "linear-gradient(180deg, rgba(248,255,250,0.99) 0%, rgba(240,247,255,0.96) 100%)",
    padding: isCompact ? 12 : 14,
    boxShadow: "0 14px 28px rgba(10,24,49,0.07), inset 0 1px 0 rgba(255,255,255,0.92)",
    overflow: "hidden",
    ...authenticatedStaticNeonFrame(
      tone === "needs"
        ? "cyanViolet"
        : tone === "shops"
        ? "goldViolet"
        : "cyanGold",
      isCompact ? "vivid" : "soft"
    ),
    overflowAnchor: "none",
    minWidth: 0,
  };
}

function marketplaceCompactDemandCardStyle(): React.CSSProperties {
  return {
    ...marketplaceLiveMarketCardStyle("needs", true),
    borderRadius: 24,
    padding: "22px 18px 18px",
    background: "linear-gradient(180deg, #FFFFFF 0%, #FBFDFB 100%)",
    border: "1px solid rgba(104, 218, 240, 0.74)",
    boxShadow:
      "0 0 0 1px rgba(255,255,255,0.92), 0 0 18px rgba(83,219,244,0.30), 0 18px 36px rgba(7,23,44,0.12)",
  };
}

function marketplaceCompactDemandTabStyle(active: boolean): React.CSSProperties {
  return {
    minWidth: 0,
    minHeight: 50,
    border: 0,
    borderBottom: active ? "3px solid #24713A" : "3px solid transparent",
    borderRadius: 0,
    background: "transparent",
    color: active ? "#24713A" : "#202331",
    boxShadow: "none",
    fontSize: 17,
    fontWeight: 950,
    lineHeight: 1.1,
  };
}

function marketplaceLiveRowStyle(isCompact: boolean): React.CSSProperties {
  return {
    borderRadius: 14,
    border: "1px solid rgba(16,37,59,0.08)",
    background: "rgba(255,255,255,0.86)",
    padding: isCompact ? 10 : 11,
    display: "grid",
    gap: 6,
    minWidth: 0,
    overflow: "hidden",
  };
}

function marketplaceLiveCardTitleStyle(isCompact: boolean): React.CSSProperties {
  return {
    color: "#07172C",
    fontSize: isCompact ? 16 : 19,
    fontWeight: 1000,
    lineHeight: 1.12,
    overflowWrap: isCompact ? "normal" : "break-word",
    whiteSpace: isCompact ? "nowrap" : "normal",
  };
}

function marketplaceLiveMetaStyle(isCompact: boolean): React.CSSProperties {
  return {
    color: "#52677C",
    fontSize: isCompact ? 12.3 : 13,
    fontWeight: 800,
    lineHeight: 1.35,
    overflowWrap: "break-word",
  };
}

function marketplaceHeroShellStyle(isCompact: boolean): React.CSSProperties {
  return {
    position: "relative",
    width: "100%",
    maxWidth: "100%",
    minWidth: 0,
    boxSizing: "border-box",
    borderRadius: isCompact ? 20 : 28,
    border: "1px solid rgba(214,170,69,0.24)",
    background:
      "linear-gradient(135deg, rgba(6,24,39,0.98) 0%, rgba(9,43,74,0.98) 58%, rgba(6,24,39,0.98) 100%)",
    padding: isCompact ? "14px 14px 12px" : 20,
    minHeight: isCompact ? 184 : undefined,
    marginTop: isCompact ? 2 : 0,
    color: "#FFFFFF",
    boxShadow:
      "0 20px 42px rgba(6,24,39,0.18), inset 0 1px 0 rgba(255,255,255,0.14)",
    overflow: "hidden",
    ...authenticatedStaticNeonFrame(
      "cyanViolet",
      isCompact ? "vivid" : "soft"
    ),
    overflowAnchor: "none",
  };
}

function marketplaceHeroIdentityStyle(isCompact: boolean): React.CSSProperties {
  return {
    position: "relative",
    zIndex: 1,
    display: "grid",
    gridTemplateColumns: isCompact
      ? "58px minmax(0, 1fr)"
      : "104px minmax(0, 1fr) 72px",
    gap: isCompact ? 10 : 18,
    alignItems: isCompact ? "end" : "center",
    minHeight: isCompact ? 154 : undefined,
    minWidth: 0,
  };
}

function marketplaceHeroImageShellStyle(isCompact: boolean): React.CSSProperties {
  return {
    width: isCompact ? 56 : 96,
    height: isCompact ? 56 : 96,
    borderRadius: 999,
    display: "grid",
    placeItems: "center",
    background:
      "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(230,239,249,0.94) 100%)",
    border: "3px solid rgba(255,255,255,0.82)",
    boxShadow:
      "0 16px 28px rgba(0,0,0,0.22), inset 0 1px 0 rgba(255,255,255,0.98)",
    overflow: "hidden",
  };
}

function marketplaceHeroTitleStyle(isCompact: boolean): React.CSSProperties {
  return {
    color: "#FFFFFF",
    fontSize: isCompact ? 22 : 32,
    fontWeight: 950,
    lineHeight: isCompact ? 1.06 : 1.02,
    letterSpacing: 0,
    overflowWrap: "break-word",
  };
}

function marketplaceHeroPillStyle(
  tone: "market" | "status" | "id"
): React.CSSProperties {
  const palette = {
    market: {
      color: "#DCEBFF",
      background: "rgba(78,129,232,0.24)",
      border: "1px solid rgba(220,235,255,0.16)",
    },
    status: {
      color: "#DFF7E9",
      background: "rgba(46,155,98,0.22)",
      border: "1px solid rgba(181,236,205,0.18)",
    },
    id: {
      color: "#F7E7B8",
      background: "rgba(214,170,69,0.16)",
      border: "1px solid rgba(242,199,102,0.20)",
    },
  }[tone];

  return {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    minHeight: 28,
    borderRadius: 999,
    padding: "5px 9px",
    fontSize: 11,
    fontWeight: 950,
    lineHeight: 1.05,
    whiteSpace: "nowrap",
    maxWidth: "100%",
    overflow: "hidden",
    textOverflow: "ellipsis",
    ...palette,
  };
}

function marketplaceHeroStatsStyle(isCompact: boolean): React.CSSProperties {
  return {
    position: "relative",
    zIndex: 1,
    width: "100%",
    maxWidth: "100%",
    minWidth: 0,
    boxSizing: "border-box",
    marginTop: isCompact ? 12 : 18,
    borderRadius: isCompact ? 18 : 20,
    background: "rgba(255,255,255,0.98)",
    border: "1px solid rgba(255,255,255,0.76)",
    display: "grid",
    gridTemplateColumns: isCompact
      ? "repeat(2, minmax(0, 1fr))"
      : "repeat(4, minmax(0, 1fr))",
    gap: 0,
    boxShadow:
      "0 14px 28px rgba(0,0,0,0.16), inset 0 1px 0 rgba(255,255,255,0.96)",
    overflow: "hidden",
  };
}

function marketplaceHeroStatCellStyle(isCompact: boolean): React.CSSProperties {
  return {
    minWidth: 0,
    minHeight: isCompact ? 78 : 82,
    padding: isCompact ? "8px 6px" : "13px 14px",
    display: "grid",
    gridTemplateColumns: isCompact ? "28px minmax(0, 1fr)" : "40px minmax(0, 1fr)",
    gap: isCompact ? 5 : 10,
    alignItems: "center",
    borderRight: "1px solid rgba(16,37,59,0.08)",
    borderBottom: isCompact ? "1px solid rgba(16,37,59,0.06)" : undefined,
    overflow: "hidden",
  };
}

function marketplaceHeroStatIconStyle(
  bg: string,
  isCompact: boolean
): React.CSSProperties {
  return {
    ...marketplaceFrontLaneIconStyle(bg, true),
    width: isCompact ? 28 : 40,
    height: isCompact ? 28 : 40,
    borderRadius: isCompact ? 10 : 14,
  };
}

function marketplaceHeroStatTextStackStyle(): React.CSSProperties {
  return {
    display: "grid",
    gap: 2,
    minWidth: 0,
    maxWidth: "100%",
    overflow: "hidden",
  };
}

function marketplaceHeroStatValueStyle(
  isCompact: boolean,
  value: string
): React.CSSProperties {
  const text = String(value || "");
  const compactLongValue = isCompact && text.length > 8;
  const compactVeryLongValue = isCompact && text.length > 11;

  return {
    display: "block",
    marginTop: 3,
    color: "#07172C",
    fontSize: isCompact ? (compactVeryLongValue ? 12.5 : compactLongValue ? 14 : 20) : 24,
    fontWeight: 950,
    lineHeight: compactLongValue ? 1.02 : 1.05,
    letterSpacing: 0,
    maxWidth: "100%",
    whiteSpace: "normal",
    overflowWrap: compactLongValue ? "break-word" : "anywhere",
    wordBreak: "break-word",
  };
}

function marketplaceFrontSummaryGridStyle(isCompact: boolean): React.CSSProperties {
  return {
    marginTop: 14,
    display: "grid",
    gridTemplateColumns: "1fr",
    gap: isCompact ? 10 : 12,
  };
}

function marketplaceFrontSummaryCardStyle(
  isCompact: boolean
): React.CSSProperties {
  const color = "rgba(46,155,98,0.18)";
  return {
    borderRadius: isCompact ? 18 : 20,
    border: `1px solid ${color}`,
    background:
      "linear-gradient(180deg, rgba(255,255,255,0.995) 0%, rgba(248,251,255,0.98) 100%)",
    padding: isCompact ? 12 : 14,
    minHeight: isCompact ? 112 : 154,
    minWidth: 0,
    boxShadow:
      "0 12px 24px rgba(10,24,49,0.07), inset 0 1px 0 rgba(255,255,255,0.92)",
    overflow: "hidden",
    overflowAnchor: "none",
  };
}

function marketplaceFrontLaneGridStyle(isCompact: boolean): React.CSSProperties {
  return {
    marginTop: 14,
    display: "grid",
    gridTemplateColumns: isCompact
      ? "1fr"
      : "repeat(3, minmax(190px, 1fr))",
    gap: isCompact ? 8 : 12,
  };
}

function marketplaceOsRowIconStyle(bg: string, isCompact = false): React.CSSProperties {
  return {
    width: isCompact ? 42 : 46,
    height: isCompact ? 42 : 46,
    borderRadius: isCompact ? 14 : 15,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    background:
      "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(248,251,255,0.96) 100%)",
    border: "1px solid rgba(13,95,168,0.12)",
    color: "#0B2D4A",
    fontSize: isCompact ? 20 : 22,
    boxShadow:
      "0 10px 18px rgba(10,24,49,0.09), inset 4px 0 0 rgba(214,170,69,0.16), inset 0 1px 0 rgba(255,255,255,0.96)",
    outline: `1px solid ${bg.includes("#25A65A") ? "rgba(46,155,98,0.10)" : "rgba(214,170,69,0.08)"}`,
    outlineOffset: -2,
  };
}

function marketplaceOsRowTextStackStyle(): React.CSSProperties {
  return {
    minWidth: 0,
    maxWidth: "100%",
    display: "grid",
    gap: 4,
    alignContent: "center",
    overflow: "hidden",
  };
}

function marketplaceOsRowTitleStyle(isCompact: boolean): React.CSSProperties {
  return {
    minWidth: 0,
    display: "-webkit-box",
    WebkitLineClamp: 2,
    WebkitBoxOrient: "vertical",
    overflow: "hidden",
    color: "var(--gsn-text-main)",
    fontSize: isCompact ? 16 : 18,
    fontWeight: 950,
    lineHeight: 1.12,
    overflowWrap: "break-word",
    wordBreak: "normal",
    hyphens: "none",
  };
}

function marketplaceOsRowDetailStyle(isCompact: boolean): React.CSSProperties {
  return {
    minWidth: 0,
    display: isCompact ? "none" : "-webkit-box",
    WebkitLineClamp: isCompact ? 3 : 2,
    WebkitBoxOrient: "vertical",
    overflow: "hidden",
    color: "#4A6178",
    fontSize: isCompact ? 12 : 13,
    fontWeight: 750,
    lineHeight: 1.25,
    overflowWrap: "break-word",
    wordBreak: "normal",
    hyphens: "none",
  };
}

function marketplaceOsArrowStyle(): React.CSSProperties {
  return {
    color: "#173750",
    width: 18,
    minWidth: 18,
    height: 18,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
  };
}

export type MarketplaceGlyphName =
  | "bank"
  | "card"
  | "cash"
  | "chart"
  | "chevron"
  | "chevronUp"
  | "control"
  | "copy"
  | "cycle"
  | "demand"
  | "email"
  | "eye"
  | "heart"
  | "join"
  | "ledger"
  | "links"
  | "members"
  | "notice"
  | "open"
  | "payment"
  | "pool"
  | "refresh"
  | "repost"
  | "rosca"
  | "shop"
  | "spark"
  | "support"
  | "target"
  | "trade"
  | "trust"
  | "verify"
  | "whatsapp";

const MARKETPLACE_GLYPH_ICON_MAP = {
  bank: "financeInstitution",
  card: "card",
  cash: "wallet",
  chart: "financeInstitution",
  chevron: "navigation",
  chevronUp: "navigation",
  control: "vault",
  copy: "copy",
  cycle: "refresh",
  demand: "marketplace",
  email: "phone",
  eye: "eye",
  heart: "shield",
  join: "join-person-plus",
  ledger: "evidence",
  links: "qr",
  members: "community",
  notice: "evidence",
  open: "navigation",
  payment: "repaymentSchedule",
  pool: "financeInstitution",
  refresh: "refresh",
  repost: "megaphone",
  rosca: "repaymentSchedule",
  shop: "marketplace",
  spark: "spark",
  support: "repaymentSchedule",
  target: "qr",
  trade: "marketplace",
  trust: "shield",
  verify: "evidence",
  whatsapp: "phone",
} satisfies Record<MarketplaceGlyphName, GsnIconName>;

function MarketplaceGlyph({
  name,
  size = 24,
}: {
  name: MarketplaceGlyphName;
  size?: number;
}) {
  return (
    <GsnLegacyIcon
      name={MARKETPLACE_GLYPH_ICON_MAP[name]}
      size={Math.max(size, Math.round(size * 1.15))}
      decorative
      style={{ display: "inline-grid", flex: "0 0 auto" }}
    />
  );
}

function inputStyle(): React.CSSProperties {
  return {
    width: "100%",
    minHeight: 44,
    borderRadius: 14,
    border: "1px solid rgba(11,31,51,0.10)",
    background: "#FFFFFF",
    padding: "11px 12px",
    fontSize: 14,
    color: "#0B1F33",
    outline: "none",
    boxSizing: "border-box",
    pointerEvents: "auto",
    touchAction: "auto",
    position: "relative",
    zIndex: 2,
  };
}

function textAreaStyle(): React.CSSProperties {
  return {
    ...inputStyle(),
    minHeight: 96,
    resize: "vertical",
    lineHeight: 1.45,
    fontFamily: "inherit",
    overflowY: "hidden",
    whiteSpace: "pre-wrap",
  };
}

function marketplaceJoinFieldLabelStyle(
  isCompact: boolean
): React.CSSProperties {
  return {
    ...helperText(),
    fontSize: 12,
    fontWeight: 900,
    lineHeight: 1.18,
    minHeight: isCompact ? 28 : 30,
    maxHeight: isCompact ? 28 : 30,
    display: "flex",
    alignItems: "center",
    overflow: "hidden",
    whiteSpace: "nowrap",
    textOverflow: "ellipsis",
    overflowWrap: "normal",
    wordBreak: "normal",
    hyphens: "none",
  };
}

function marketplaceJoinFieldShellStyle(
  isCompact: boolean
): React.CSSProperties {
  const shellHeight = isCompact ? 78 : 82;

  return {
    display: "grid",
    gap: 6,
    alignContent: "start",
    minWidth: 0,
    overflow: "visible",
    overflowAnchor: "none",
    transition: "none",
    height: shellHeight,
    minHeight: shellHeight,
    maxHeight: shellHeight,
  };
}

function marketplaceJoinFixedFieldStyle(
  isCompact: boolean
): React.CSSProperties {
  return {
    ...inputStyle(),
    height: isCompact ? 44 : 46,
    minHeight: isCompact ? 44 : 46,
    maxHeight: isCompact ? 44 : 46,
    fontSize: 16,
    lineHeight: 1.2,
    overflow: "hidden",
    transition: "none",
  };
}

function noticeCard(tone: NoticeTone, isCompact = false): React.CSSProperties {
  return {
    ...softCard(tone === "success" ? "#F3FBF5" : "#FEF2F2"),
    position: "fixed",
    left: "50%",
    bottom: isCompact
      ? "calc(104px + env(safe-area-inset-bottom, 0px))"
      : 18,
    transform: "translateX(-50%)",
    width: isCompact ? "min(520px, calc(100vw - 24px))" : "min(720px, calc(100vw - 32px))",
    zIndex: 320,
    pointerEvents: "auto",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    color: tone === "success" ? "#166534" : "#991B1B",
    border:
      tone === "success"
        ? "1px solid rgba(34,197,94,0.16)"
        : "1px solid rgba(239,68,68,0.16)",
    fontWeight: 800,
    boxShadow:
      "0 18px 42px rgba(10,24,49,0.20), inset 0 1px 0 rgba(255,255,255,0.82)",
  };
}

function noticeCloseButtonStyle(tone: NoticeTone): React.CSSProperties {
  return {
    width: 34,
    height: 34,
    minWidth: 34,
    borderRadius: 999,
    border:
      tone === "success"
        ? "1px solid rgba(22,101,52,0.18)"
        : "1px solid rgba(153,27,27,0.18)",
    background: "rgba(255,255,255,0.72)",
    color: tone === "success" ? "#166534" : "#991B1B",
    fontWeight: 950,
    fontSize: 16,
    lineHeight: 1,
    cursor: "pointer",
  };
}

function helperText(): React.CSSProperties {
  return {
    color: "#4A6178",
    fontSize: 14,
    lineHeight: 1.55,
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

function writeLocalJSON(key: string, value: any) {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

function communitySectionsStorageKey(communityId: number): string {
  return `gmfn.marketplace.sections.v4.${communityId}`;
}

function joinInviteDraftStorageKey(communityId: number): string {
  return `gmfn.marketplace.joinInviteDraft.v1.${communityId || "unknown"}`;
}

function readWithdrawalTask(clanId: number, gmfnId: string): PersistedWithdrawalTask | null {
  if (!clanId || !gmfnId) return null;

  for (const prefix of WITHDRAWAL_TASK_STORAGE_KEY_PREFIXES) {
    const key = `${prefix}.${gmfnId || "me"}.${clanId || 0}`;
    const value = readLocalJSON<PersistedWithdrawalTask | null>(key, null);
    if (value) return value;
  }

  return null;
}

export default function MarketplacePage() {
  const navigate = useNavigate();
  const location = useLocation();

  const [isCompact, setIsCompact] = useState<boolean>(() => {
    return isCompactAppViewport();
  });

  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ tone: NoticeTone; text: string } | null>(
    null
  );

  const [me, setMe] = useState<any>(null);
  const [selectedCommunity, setSelectedCommunity] = useState<CommunityRow | null>(
    null
  );
  const [memberCommunityIds, setMemberCommunityIds] = useState<number[]>([]);
  const [members, setMembers] = useState<ClanMember[]>([]);
  const [shops, setShops] = useState<MarketplaceShop[]>([]);
  const [marketplaceShopDirectoryTotal, setMarketplaceShopDirectoryTotal] =
    useState(0);
  const [marketplaceDirectoryProducts, setMarketplaceDirectoryProducts] = useState<
    MarketplaceDirectoryProduct[]
  >([]);
  const [savedMarketplaceProducts, setSavedMarketplaceProducts] = useState<
    SavedMarketplaceProduct[]
  >([]);
  const [savedMarketplaceProductsLoading, setSavedMarketplaceProductsLoading] =
    useState(false);
  const [savedMarketplaceProductsLoaded, setSavedMarketplaceProductsLoaded] =
    useState(false);
  const [savedMarketplaceProductsError, setSavedMarketplaceProductsError] =
    useState("");
  const [savedSpotlightAdverts, setSavedSpotlightAdverts] = useState<
    SavedSpotlightAdvert[]
  >([]);
  const [marketplaceTrust, setMarketplaceTrust] = useState<any>(null);
  const [trustSlip, setTrustSlip] = useState<any>(null);
  const [marketplaceWisdom, setMarketplaceWisdom] = useState<{
    raw: any;
    pair: MarketWisdomPair;
    fallback: boolean;
  } | null>(null);
  const [marketplaceNotices, setMarketplaceNotices] = useState<MarketplaceNoticeItem[]>([]);
  const [marketplaceDemandSignals, setMarketplaceDemandSignals] = useState<
    MarketplaceDemandSignal[]
  >([]);
  const [marketplaceDemandSignalCount, setMarketplaceDemandSignalCount] =
    useState(0);
  const [marketplaceNeedRows, setMarketplaceNeedRows] = useState<
    MarketplaceRequestItem[]
  >([]);
  const [marketplaceNeedsLoading, setMarketplaceNeedsLoading] = useState(false);
  const [marketplaceNeedsError, setMarketplaceNeedsError] = useState("");
  const [marketplaceMatchRows, setMarketplaceMatchRows] = useState<
    MarketplaceMatchPreview[]
  >([]);
  const [marketplaceMatchesLoading, setMarketplaceMatchesLoading] = useState(false);
  const [marketplaceNoticesLoading, setMarketplaceNoticesLoading] = useState(false);
  const [marketplaceNoticePostingPolicy, setMarketplaceNoticePostingPolicy] =
    useState<"members" | "admins">("members");
  const [marketplaceNoticeSettingsSaving, setMarketplaceNoticeSettingsSaving] =
    useState(false);
  const [marketplaceNoticeModalOpen, setMarketplaceNoticeModalOpen] = useState(false);
  const [marketplaceNoticeModalMode, setMarketplaceNoticeModalMode] =
    useState<MarketplaceNoticeModalMode>("notice");
  const [marketplaceNoticePosting, setMarketplaceNoticePosting] = useState(false);
  const [marketplaceListingReviewSubmissions, setMarketplaceListingReviewSubmissions] = useState<
    MarketplaceListingReviewSubmission[]
  >([]);
  const [marketplaceListingReviewLoading, setMarketplaceListingReviewLoading] = useState(false);
  const [marketplaceListingReviewBusyId, setMarketplaceListingReviewBusyId] = useState<string | null>(null);
  const [inviteLink, setInviteLink] = useState<string>("");
  const [joinSenderName, setJoinSenderName] = useState("");
  const [joinRecipientName, setJoinRecipientName] = useState("");
  const [joinInviteNote, setJoinInviteNote] = useState("");
  const [joinRelationshipType, setJoinRelationshipType] = useState("");
  const [joinKnownDuration, setJoinKnownDuration] = useState("");
  const [joinRelationshipContext, setJoinRelationshipContext] = useState("");
  const [joinRelationshipEvidenceRecordedKey, setJoinRelationshipEvidenceRecordedKey] =
    useState("");
  const [creatingInviteLink, setCreatingInviteLink] = useState(false);
  const joinInviteAutoPrepareKeyRef = useRef("");
  const joinInviteDraftRestoredKeyRef = useRef("");
  const [joinInviteManualCopyMessage, setJoinInviteManualCopyMessage] =
    useState("");
  const [activeLinkCenterTool, setActiveLinkCenterTool] =
    useState<LinkCenterTool | null>(null);
  const [publicShopRecord, setPublicShopRecord] =
    useState<MarketplaceShop | null>(null);
  const [preparingPublicShopLink, setPreparingPublicShopLink] = useState(false);
  const [repostProducts, setRepostProducts] = useState<RepostProductOption[]>([]);
  const [loadingRepostProducts, setLoadingRepostProducts] = useState(false);
  const [selectedRepostProductId, setSelectedRepostProductId] = useState(0);
  const [repostTargetMarketplaceId, setRepostTargetMarketplaceId] = useState("");
  const [repostDurationDays, setRepostDurationDays] = useState("1");
  const [placingMarketplaceRepost, setPlacingMarketplaceRepost] = useState(false);
  const [repostSpotlightStatus, setRepostSpotlightStatus] =
    useState<SpotlightStatusRecord | null>(null);
  const [repostExpectedPayments, setRepostExpectedPayments] = useState<
    ExpectedPaymentRecord[]
  >([]);
  const [createdRepostInstruction, setCreatedRepostInstruction] =
    useState<ExpectedPaymentRecord | null>(null);
  const [loadingRepostCredits, setLoadingRepostCredits] = useState(false);
  const [creatingRepostPaymentInstruction, setCreatingRepostPaymentInstruction] =
    useState(false);
  const [repostTargetSuggestions, setRepostTargetSuggestions] = useState<
    RepostTargetSuggestion[]
  >([]);
  const [loadingRepostTargetSuggestions, setLoadingRepostTargetSuggestions] =
    useState(false);
  const [repostTargetSuggestionError, setRepostTargetSuggestionError] =
    useState("");
  const [communityPackageItems, setCommunityPackageItems] = useState<
    CommunityPackageStatusItem[]
  >([]);
  const [createdRoscaPackageInstruction, setCreatedRoscaPackageInstruction] =
    useState<ExpectedPaymentRecord | null>(null);
  const [roscaCycles, setRoscaCycles] = useState<RoscaCycleSummary[]>([]);
  const [roscaTitle, setRoscaTitle] = useState("Community ROSCA cycle");
  const [roscaContributionAmount, setRoscaContributionAmount] = useState("25.00");
  const [roscaCurrency, setRoscaCurrency] = useState("GBP");
  const [roscaIntervalDays, setRoscaIntervalDays] = useState("30");
  const [selectedRoscaMemberIds, setSelectedRoscaMemberIds] = useState<number[]>([]);
  const [creatingRoscaPackage, setCreatingRoscaPackage] = useState(false);
  const [startingRoscaCycle, setStartingRoscaCycle] = useState(false);
  const [recordingRoscaPayoutKey, setRecordingRoscaPayoutKey] =
    useState<string | null>(null);
  const selectedRepostProductIdRef = useRef<number | null>(null);
  const routeRepostSelectionTokenRef = useRef("");
  const repostTargetSuggestionRequestRef = useRef(0);
  const [loans, setLoans] = useState<LoanSupportItem[]>([]);
  const [protectedTrades, setProtectedTrades] = useState<ProtectedTradeRecord[]>(
    []
  );
  const [protectedTradeDraft, setProtectedTradeDraft] =
    useState<ProtectedTradeDraft>({
      role: "seller",
      counterpartUserId: "",
      itemTitle: "",
      amount: "",
      currency: "NGN",
      termsSummary: "",
      evidencePacketNote: "",
    });
  const [selectedProtectedTradeId, setSelectedProtectedTradeId] = useState("");
  const [protectedTradeEventType, setProtectedTradeEventType] =
    useState("payment.claimed");
  const [protectedTradeEventNote, setProtectedTradeEventNote] = useState("");
  const [protectedTradeCreateOpen, setProtectedTradeCreateOpen] = useState(false);
  const [recordingProtectedTradeOutcome, setRecordingProtectedTradeOutcome] =
    useState<ProtectedTradeOutcomeAction["key"] | null>(null);
  const [creatingProtectedTrade, setCreatingProtectedTrade] = useState(false);
  const [recordingProtectedTradeEvent, setRecordingProtectedTradeEvent] =
    useState(false);
  const [loadingProtectedTrades, setLoadingProtectedTrades] = useState(false);
  const [selectedProtectedTradeDetail, setSelectedProtectedTradeDetail] =
    useState<ProtectedTradeRecord | null>(null);
  const [loadingProtectedTradeDetail, setLoadingProtectedTradeDetail] =
    useState(false);
  const [moneySurface, setMoneySurface] = useState<CommunityMoneySurface | null>(
    null
  );
  const [communityDomainPolicyPayload, setCommunityDomainPolicyPayload] =
    useState<any>(null);
  const [payInEditorOpen, setPayInEditorOpen] = useState(false);
  const [savingPayInAccount, setSavingPayInAccount] = useState(false);
  const [payInAccountDraft, setPayInAccountDraft] = useState<PayInAccountDraft>({
    accountName: "",
    bankName: "",
    accountNumber: "",
    sortCode: "",
    country: "",
    currency: "GBP",
    note: "",
  });

  const [loanAmount, setLoanAmount] = useState("");
  const [loanDurationDays, setLoanDurationDays] = useState("");
  const [loanRepaymentCadence, setLoanRepaymentCadence] = useState("weekly");
  const [loanPurpose, setLoanPurpose] = useState("");
  const [selectedSupporters, setSelectedSupporters] = useState<SuggestedSupporter[]>(
    []
  );
  const [suggestedSupporters, setSuggestedSupporters] = useState<SuggestedSupporter[]>(
    []
  );
  const [loanDraftId, setLoanDraftId] = useState<number>(0);
  const [loanDraftSummary, setLoanDraftSummary] =
    useState<LoanDraftSummary | null>(null);
  const [loanSuggestionRaw, setLoanSuggestionRaw] = useState<any>(null);

  const [startingLoanDraft, setStartingLoanDraft] = useState(false);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [sendingGuarantorRequests, setSendingGuarantorRequests] =
    useState(false);
  const [cancellingLoanDraft, setCancellingLoanDraft] = useState(false);

  const [sectionsOpen, setSectionsOpen] =
    useState<SectionState>(DEFAULT_SECTION_STATE);
  const [sectionsTouched, setSectionsTouched] =
    useState<SectionState>(DEFAULT_SECTION_STATE);
  const [supportDeskMode, setSupportDeskMode] =
    useState<SupportDeskMode>("choices");
  const [intentQuery, setIntentQuery] = useState("");
  const [intentGuideOpen] = useState(false);

  const roscaSectionRef = useRef<HTMLElement | null>(null);
  const supportSectionRef = useRef<HTMLElement | null>(null);
  const scrollFrameRef = useRef<number | null>(null);
  const scrollTimeoutRefs = useRef<number[]>([]);
  const pendingMarketplaceSectionRef = useRef("");
  const pendingMarketplaceSectionForceRef = useRef(false);
  const routeHashLandingAppliedRef = useRef("");
  const sectionsUserTouchedCommunityRef = useRef(0);
  const demandTradeHandoffAppliedRef = useRef("");
  const withdrawalHandoffAppliedRef = useRef("");
  const publicShopPrepareInFlightRef = useRef(false);
  const loadPageRequestRef = useRef(0);
  const moneySurfaceRequestRef = useRef<{
    key: string;
    promise: Promise<CommunityMoneySurface | null>;
  } | null>(null);
  const marketplaceWisdomExposureKeyRef = useRef("");

  const routeSelectedClanId = useMemo(() => {
    const query = new URLSearchParams(location.search);
    return positiveNumber(
      query.get("community") ||
        query.get("clan_id") ||
        query.get("community_id")
    );
  }, [location.search]);
  const routeRepostProductId = useMemo(() => {
    const query = new URLSearchParams(location.search);
    return positiveNumber(
      query.get("repost_product_id") ||
        query.get("product_id") ||
        query.get("product")
    );
  }, [location.search]);
  const routeRepostBlockNumber = useMemo(() => {
    const query = new URLSearchParams(location.search);
    return positiveNumber(query.get("block") || query.get("slot"));
  }, [location.search]);
  const routeRepostSource = useMemo(() => {
    const query = new URLSearchParams(location.search);
    return safeStr(query.get("source")).toLowerCase();
  }, [location.search]);
  const routeSupportFlow = useMemo(() => {
    const query = new URLSearchParams(location.search);
    return safeStr(
      query.get("support_flow") || query.get("supportFlow")
    ).toLowerCase();
  }, [location.search]);
  const routeFocus = useMemo(() => {
    const query = new URLSearchParams(location.search);
    return safeStr(query.get("focus")).toLowerCase();
  }, [location.search]);
  const routeAskMarketPulse = useMemo(() => {
    const query = new URLSearchParams(location.search);
    return ["1", "true", "yes", "market_need_pulse"].includes(
      safeStr(query.get("ask_market") || query.get("market_need_pulse")).toLowerCase()
    );
  }, [location.search]);
  const routeProtectedTradeId = useMemo(() => {
    const query = new URLSearchParams(location.search);
    return positiveNumber(query.get("protected_trade_id"));
  }, [location.search]);
  const routeProtectedTradeFocus = useMemo(() => {
    const query = new URLSearchParams(location.search);
    const focus = safeStr(query.get("trade_focus")).toLowerCase();
    return ["record", "tracking", "confirmation"].includes(focus)
      ? focus
      : "";
  }, [location.search]);
  const routeDemandTradeHandoff = useMemo(() => {
    const query = new URLSearchParams(location.search);
    const source = safeStr(query.get("trade_source")).toLowerCase();
    if (source !== "demand_supply_match") return null;
    const demandId = positiveNumber(query.get("source_demand_id"));
    const productId = positiveNumber(query.get("source_match_product_id"));
    const shopId = positiveNumber(query.get("source_match_shop_id"));
    if (!demandId || !productId || !shopId) return null;
    const reasonCodes = safeStr(query.get("source_match_reason_codes"))
      .split(",")
      .map((item) => safeStr(item).toUpperCase())
      .filter(Boolean)
      .slice(0, 12);
    return { demandId, productId, shopId, reasonCodes };
  }, [location.search]);
  const routeRepostHandoffProduct = useMemo(
    () =>
      readPaidRepostHandoff(
        routeRepostProductId,
        routeRepostBlockNumber,
        routeRepostSource
      ),
    [routeRepostBlockNumber, routeRepostProductId, routeRepostSource]
  );
  const selectedClanId = routeSelectedClanId || Number(getSelectedClanId() || 0);
  const currentGmfnId = firstTruthy(me?.gmfn_id, getStoredGmfnId());
  const publicShopOwnerId = firstTruthy(
    publicShopRecord?.owner_gmfn_id,
    publicShopRecord?.gmfn_id,
    currentGmfnId
  );

  const activeCommunityId = useMemo(() => {
    return positiveNumber(
      selectedCommunity?.id || selectedCommunity?.clan_id || selectedClanId
    );
  }, [selectedCommunity, selectedClanId]);

  useEffect(() => {
    let alive = true;

    if (!activeCommunityId) {
      setMarketplaceWisdom(null);
      return () => {
        alive = false;
      };
    }

    (async () => {
      const raw = await getDailyInsight().catch(() => null);
      const backendPair = marketWisdomPairFromDailyInsight(raw);
      let selectedRaw = raw;
      let pair =
        backendPair && isMarketplaceRelevantWisdom(raw, backendPair)
          ? backendPair
          : null;

      if (!pair) {
        const recommendation = await getMarketWisdomRecommendation({
          context: "marketplace",
          clan_id: activeCommunityId,
          signals: [
            "marketplace",
            "shop",
            "trade",
            "support",
            "demand",
            "rosca",
          ],
        }).catch(() => null);
        const recommendedRaw = marketplaceWisdomRecommendationEntry(recommendation);
        const recommendedPair = marketWisdomPairFromDailyInsight(recommendedRaw);
        if (
          recommendedPair &&
          isMarketplaceRelevantWisdom(recommendedRaw, recommendedPair)
        ) {
          selectedRaw = recommendedRaw;
          pair = recommendedPair;
        }
      }

      const resolvedPair = pair || MARKETPLACE_WISDOM_FALLBACK;

      if (alive) {
        setMarketplaceWisdom({
          raw: selectedRaw,
          pair: resolvedPair,
          fallback: resolvedPair === MARKETPLACE_WISDOM_FALLBACK,
        });
      }
    })();

    return () => {
      alive = false;
    };
  }, [activeCommunityId]);

  useEffect(() => {
    let alive = true;
    if (!activeCommunityId) {
      setCommunityDomainPolicyPayload(null);
      return () => {
        alive = false;
      };
    }

    (async () => {
      const payload = await listMyCommunityDomains().catch(() => null);
      if (alive) setCommunityDomainPolicyPayload(payload);
    })();

    return () => {
      alive = false;
    };
  }, [activeCommunityId]);

  const marketplaceMoneyOutTo = useMemo(
    () => {
      const target = resolveCtaTarget("moneyOut", {
        communityId: activeCommunityId,
        debugId: "marketplace.route.moneyOut",
      }).to;
      return typeof target === "string" ? target : APP_ROUTES.MONEY_OUT;
    },
    [activeCommunityId]
  );

  const myShopTo = useMemo(() => {
    return currentGmfnId ? publicShopPath(currentGmfnId) : "";
  }, [currentGmfnId]);

  useEffect(() => {
    if (routeSelectedClanId > 0) {
      setSelectedClanId(routeSelectedClanId);
    }
  }, [routeSelectedClanId]);

  const marketplaceIntentItems = useMemo(() => {
    return MARKETPLACE_INTENT_ITEMS.map((item) =>
      item.id === "shop" ? { ...item, to: myShopTo } : item
    );
  }, [myShopTo]);

  const matchedIntent = useMemo(() => {
    const match = findMarketplaceIntent(intentQuery);
    if (!match) return null;
    return marketplaceIntentItems.find((item) => item.id === match.id) || match;
  }, [intentQuery, marketplaceIntentItems]);

  const publicCommunityWorkspaceLink = useMemo(() => {
    if (!activeCommunityId) return "";
    return publicFrontendUrl(
      `/verify/community/${encodeURIComponent(String(activeCommunityId))}`
    );
  }, [activeCommunityId]);
  const marketplaceCommunityDomainRows = useMemo<MarketplaceCommunityDomainRow[]>(() => {
    const selectedId = positiveNumber(activeCommunityId);
    return rowsOf<any>(communityDomainPolicyPayload)
      .map((item) => {
        const domain = item?.community_domain || item?.domain || item || {};
        const domainId = positiveNumber(domain?.id || item?.community_domain_id);
        const clanId = positiveNumber(
          domain?.clan_id || domain?.community_id || item?.clan_id || item?.community_id
        );
        const dashboardPath =
          firstTruthy(item?.dashboard_path, domain?.dashboard_path) ||
          (domainId ? `/app/community-domain/${domainId}` : "/app/community-domain");
        const marketplaceReady = !communityDomainNeedsSetup({
          ...domain,
          clan_id: clanId,
        });

        if (!domainId && !firstTruthy(domain?.domain_name, domain?.display_name)) {
          return null;
        }

        return {
          key: firstTruthy(domainId, domain?.domain_name, dashboardPath),
          id: domainId,
          name: firstTruthy(domain?.display_name, domain?.domain_name, "Community Domain"),
          code: firstTruthy(domain?.domain_name, "domain code pending"),
          role: firstTruthy(item?.membership?.role, item?.viewer?.can_admin ? "admin" : "member"),
          status: firstTruthy(domain?.status, "status pending"),
          verification: firstTruthy(domain?.verification_status, "unverified"),
          clanId,
          marketplaceReady,
          dashboardPath,
          marketplacePath: clanId
            ? routeWithCommunity(APP_ROUTES.MARKETPLACE, clanId)
            : dashboardPath,
        };
      })
      .filter((row): row is MarketplaceCommunityDomainRow => Boolean(row))
      .filter((row) => row.clanId > 0 && (!selectedId || row.clanId === selectedId));
  }, [activeCommunityId, communityDomainPolicyPayload]);
  const publicShopViewLink = useMemo(() => {
    if (!publicShopOwnerId || !publicShopRecord) return "";
    return publicShopUrl(publicShopOwnerId);
  }, [publicShopOwnerId, publicShopRecord]);

  const publicShopPosterLink = useMemo(() => {
    if (!publicShopOwnerId || !publicShopRecord) return "";
    return publicShopShareUrl({ gmfnId: publicShopOwnerId });
  }, [publicShopOwnerId, publicShopRecord]);
  const marketplaceShopsDomainFeatureMatch = useMemo(
    () =>
      communityDomainFeatureModeFromPayload(
        communityDomainPolicyPayload,
        activeCommunityId,
        "marketplace_shops"
      ),
    [activeCommunityId, communityDomainPolicyPayload]
  );
  const marketplaceShopsFeatureOff = communityDomainFeatureIsOff(
    marketplaceShopsDomainFeatureMatch
  );
  const marketplaceShopsFeatureOffText = communityDomainFeatureOffMessage(
    "Marketplace Shops",
    marketplaceShopsDomainFeatureMatch?.domainName ||
      communityName(selectedCommunity) ||
      "this Community Domain"
  );
  const spotlightDomainFeatureMatch = useMemo(
    () =>
      communityDomainFeatureModeFromPayload(
        communityDomainPolicyPayload,
        activeCommunityId,
        "spotlight"
      ),
    [activeCommunityId, communityDomainPolicyPayload]
  );
  const spotlightFeatureOff = communityDomainFeatureIsOff(spotlightDomainFeatureMatch);
  const spotlightFeatureOffText = communityDomainFeatureOffMessage(
    "Spotlight",
    spotlightDomainFeatureMatch?.domainName ||
      communityName(selectedCommunity) ||
      "this Community Domain"
  );
  const demandBoxDomainFeatureMatch = useMemo(
    () =>
      communityDomainFeatureModeFromPayload(
        communityDomainPolicyPayload,
        activeCommunityId,
        "demand_box"
      ),
    [activeCommunityId, communityDomainPolicyPayload]
  );
  const demandBoxFeatureOff = communityDomainFeatureIsOff(
    demandBoxDomainFeatureMatch
  );
  const demandBoxRootPath = useMemo(() => {
    const target = resolveCtaTarget("demandBox", {
      communityId: activeCommunityId,
      debugId: "marketplace.route.demandBox",
    }).to;
    return typeof target === "string" ? target : APP_ROUTES.DEMAND_BOX;
  }, [activeCommunityId]);
  const demandBoxCreatePath = useMemo(
    () => marketplaceRouteWithQuery(demandBoxRootPath, { mode: "create" }),
    [demandBoxRootPath]
  );
  const demandBoxAllRequestsPath = useMemo(
    () => marketplaceRouteWithQuery(demandBoxRootPath, { queue: "open" }),
    [demandBoxRootPath]
  );
  const demandBoxMyRequestsPath = useMemo(
    () => marketplaceRouteWithQuery(demandBoxRootPath, { queue: "mine" }),
    [demandBoxRootPath]
  );
  const canCreateMarketplaceDemand = Boolean(
    activeCommunityId &&
      me &&
      memberCommunityIds.includes(activeCommunityId) &&
      !demandBoxFeatureOff
  );
  const publicShopActionsLocked =
    !currentGmfnId ||
    !activeCommunityId ||
    preparingPublicShopLink ||
    marketplaceShopsFeatureOff;

  const publicShopUnavailableText = !currentGmfnId
    ? "Your GSN ID is not ready yet."
    : marketplaceShopsFeatureOff
    ? marketplaceShopsFeatureOffText
    : "Prepare your public shop link first so it is connected to an active shop before you send it.";

  const sourceRepostShopId = positiveNumber(
    routeRepostHandoffProduct?.originShopId || publicShopRecord?.id
  );
  const sourceRepostCommunityId = positiveNumber(
    routeRepostHandoffProduct?.originCommunityId ||
      publicShopRecord?.clan_id ||
      activeCommunityId
  );

  const loadMarketplaceRepostCredits = useCallback(
    async (background = false) => {
      const shopId = positiveNumber(sourceRepostShopId);
      const clanId = positiveNumber(sourceRepostCommunityId);

      if (!shopId || !clanId) {
        setRepostSpotlightStatus(null);
        setRepostExpectedPayments([]);
        return;
      }

      if (!background) setLoadingRepostCredits(true);
      try {
        const [statusRes, expectedRes] = await Promise.all([
          getMarketplaceShopSpotlightStatus(shopId).catch(() => null),
          listMyPaymentInstructionExpectedPayments({
            clan_id: clanId,
            expected_type: "spotlight_subscription",
            limit: 100,
          }).catch(() => ({ items: [] })),
        ]);

        setRepostSpotlightStatus((statusRes || null) as SpotlightStatusRecord | null);
        setRepostExpectedPayments(rowsOf<ExpectedPaymentRecord>(expectedRes));
      } finally {
        if (!background) setLoadingRepostCredits(false);
      }
    },
    [sourceRepostCommunityId, sourceRepostShopId]
  );

  useEffect(() => {
    void loadMarketplaceRepostCredits(true);
  }, [loadMarketplaceRepostCredits]);

  useEffect(() => {
    const shopId = positiveNumber(publicShopRecord?.id);
    if (!shopId) {
      setRepostProducts([]);
      setSelectedRepostProductId(0);
      return;
    }

    let alive = true;
    setLoadingRepostProducts(true);

    const clanId = positiveNumber(activeCommunityId || publicShopRecord?.clan_id);
    const enrichWithShop = (row: any) => ({
      ...(row || {}),
      shop_id: firstDefined(row?.shop_id, row?.shopId, row?.shop?.id, shopId),
      clan_id: firstDefined(
        row?.clan_id,
        row?.clanId,
        row?.community_id,
        row?.shop?.clan_id,
        row?.shop?.community_id,
        clanId
      ),
      shop_name: firstTruthy(
        row?.shop_name,
        row?.marketplace_shop_name,
        row?.shop?.name,
        publicShopRecord?.name
      ),
      owner_gmfn_id: firstTruthy(
        row?.owner_gmfn_id,
        row?.gmfn_id,
        row?.shop?.owner_gmfn_id,
        row?.shop?.gmfn_id,
        publicShopOwnerId,
        currentGmfnId
      ),
      whatsapp_number: firstTruthy(
        row?.whatsapp_number,
        row?.shop_whatsapp_number,
        row?.owner_whatsapp_number,
        row?.shop?.whatsapp_number,
        publicShopRecord?.whatsapp_number
      ),
    });

    Promise.all([
      getMarketplaceProducts({
        shop_id: shopId,
        only_active: true,
        include_reposted: false,
        include_private_manage: true,
        limit: 120,
        header_clan_id: clanId || undefined,
      }).catch(() => ({ items: [] })),
      getMyMarketplaceShop({
        clan_id: clanId || undefined,
        header_clan_id: clanId || undefined,
        product_limit: 300,
      }).catch(() => null),
    ])
      .then(([productsRes, myShopRes]) => {
        if (!alive) return;
        const directRows = rowsOf<any>(productsRes);
        const ownerRows = Array.isArray((myShopRes as any)?.products)
          ? ((myShopRes as any).products as any[])
          : rowsOf<any>((myShopRes as any)?.products);
        const options = uniqRepostProductOptions(
          [...directRows, ...ownerRows]
            .map(enrichWithShop)
            .map(normalizeRepostProductOption)
            .filter((item): item is RepostProductOption => {
              return Boolean(
                item &&
                  item.visibilityMode === "community_visible"
              );
            })
        );
        setRepostProducts(options);
        setSelectedRepostProductId((current) =>
          options.some((item) => item.id === current) ? current : options[0]?.id || 0
        );
      })
      .catch(() => {
        if (!alive) return;
        setRepostProducts([]);
      })
      .finally(() => {
        if (alive) setLoadingRepostProducts(false);
      });

    return () => {
      alive = false;
    };
  }, [
    activeCommunityId,
    currentGmfnId,
    publicShopOwnerId,
    publicShopRecord?.clan_id,
    publicShopRecord?.id,
    publicShopRecord?.name,
    publicShopRecord?.whatsapp_number,
  ]);

  const visibleRepostProducts = useMemo(() => {
    return uniqRepostProductOptions(
      [
        ...repostProducts,
        routeRepostHandoffProduct,
      ].filter((item): item is RepostProductOption => Boolean(item))
    );
  }, [repostProducts, routeRepostHandoffProduct]);

  const selectedRepostProduct = useMemo(() => {
    return (
      visibleRepostProducts.find((product) => product.id === selectedRepostProductId) ||
      visibleRepostProducts[0] ||
      null
    );
  }, [visibleRepostProducts, selectedRepostProductId]);

  const selectedRepostProductVideoSrc = useMemo(() => {
    return resolveRepostAssetSrc(selectedRepostProduct?.videoUrl);
  }, [selectedRepostProduct?.videoUrl]);

  const selectedRepostProductImageSrc = useMemo(() => {
    return resolveRepostAssetSrc(selectedRepostProduct?.imageUrl);
  }, [selectedRepostProduct?.imageUrl]);

  const selectedRepostProductPublicLink = useMemo(() => {
    if (!publicShopOwnerId || !selectedRepostProduct?.id) return "";
    return publicShopBlockUrl({
      gmfnId: publicShopOwnerId,
      productId: selectedRepostProduct.id,
      block: selectedRepostProduct.blockNumber || undefined,
    });
  }, [
    publicShopOwnerId,
    selectedRepostProduct?.blockNumber,
    selectedRepostProduct?.id,
  ]);

  useEffect(() => {
    selectedRepostProductIdRef.current =
      positiveNumber(selectedRepostProduct?.id) || null;
    repostTargetSuggestionRequestRef.current += 1;
    setRepostTargetSuggestions([]);
    setRepostTargetSuggestionError("");
    setLoadingRepostTargetSuggestions(false);
  }, [selectedRepostProduct?.id]);

  async function loadMarketplaceRepostTargetSuggestions(background = false) {
    const productId = positiveNumber(selectedRepostProduct?.id);

    if (!productId) {
      setRepostTargetSuggestionError(
        "Choose one public block before asking GSN for target community IDs."
      );
      showNotice("error", "Choose one public block before finding target IDs.");
      return;
    }

    const requestId = repostTargetSuggestionRequestRef.current + 1;
    repostTargetSuggestionRequestRef.current = requestId;

    if (!background) setLoadingRepostTargetSuggestions(true);
    setRepostTargetSuggestionError("");
    try {
      const res = await getMarketplaceRepostTargetSuggestions(productId, { limit: 6 });
      const items = rowsOf<RepostTargetSuggestion>(res);
      if (
        requestId !== repostTargetSuggestionRequestRef.current ||
        selectedRepostProductIdRef.current !== productId
      ) {
        return;
      }
      setRepostTargetSuggestions(items);
      if (!background) {
        showNotice(
          items.length ? "success" : "error",
          items.length
            ? "GSN found target community IDs for this block."
            : "No target community suggestions are ready yet. You can still enter a community ID manually."
        );
      }
    } catch (err: any) {
      const message = marketplaceErrorMessage(
        err,
        "GSN could not read target community suggestions right now."
      );
      if (
        requestId !== repostTargetSuggestionRequestRef.current ||
        selectedRepostProductIdRef.current !== productId
      ) {
        return;
      }
      setRepostTargetSuggestions([]);
      setRepostTargetSuggestionError(message);
      if (!background) showNotice("error", message);
    } finally {
      if (!background && requestId === repostTargetSuggestionRequestRef.current) {
        setLoadingRepostTargetSuggestions(false);
      }
    }
  }

  const resolvedRepostTargetMarketplaceId = positiveNumber(repostTargetMarketplaceId);
  const resolvedRepostTargetCommunityInput = safeStr(repostTargetMarketplaceId);
  const resolvedRepostDurationDays = Math.max(
    1,
    Math.min(365, positiveNumber(repostDurationDays) || 1)
  );
  const requiredMarketplaceRepostCredits = resolvedRepostDurationDays;
  const confirmedMarketplaceRepostCredits = useMemo(
    () =>
      repostExpectedPayments
        .filter(isConfirmedPayment)
        .reduce((total, item) => total + paymentQuantity(item), 0),
    [repostExpectedPayments]
  );
  const statusMarketplaceRepostCredits = Number(
    repostSpotlightStatus?.available_paid_credits
  );
  const availableMarketplaceRepostCredits =
    Number.isFinite(statusMarketplaceRepostCredits) &&
    statusMarketplaceRepostCredits >= 0
      ? statusMarketplaceRepostCredits
      : confirmedMarketplaceRepostCredits;
  const missingMarketplaceRepostCredits = Math.max(
    0,
    requiredMarketplaceRepostCredits - availableMarketplaceRepostCredits
  );
  const requiredMarketplaceRepostAmount = spotlightCreditAmount(
    requiredMarketplaceRepostCredits
  );
  const createdRepostReference = firstTruthy(
    createdRepostInstruction?.reference_display,
    createdRepostInstruction?.reference
  );
  const latestRepostPayment =
    (createdRepostReference
      ? repostExpectedPayments.find(
          (item) =>
            firstTruthy(item.reference_display, item.reference) === createdRepostReference
        )
      : null) ||
    repostExpectedPayments[0] ||
    createdRepostInstruction ||
    null;
  const latestRepostPaymentReference = firstTruthy(
    latestRepostPayment?.reference_display,
    latestRepostPayment?.reference
  );
  const latestRepostPaymentAmount = formatRailMoney(
    latestRepostPayment?.amount,
    latestRepostPayment?.currency || "GBP"
  );
  const latestRepostPaymentStatus = firstTruthy(
    latestRepostPayment?.status,
    latestRepostPayment ? "awaiting payment" : ""
  );
  const canPlaceMarketplaceRepost =
    availableMarketplaceRepostCredits >= requiredMarketplaceRepostCredits;
  const marketplaceRepostLocked =
    loadingRepostProducts ||
    placingMarketplaceRepost ||
    !selectedRepostProduct ||
    !resolvedRepostTargetCommunityInput ||
    !canPlaceMarketplaceRepost;

  useEffect(() => {
    if (typeof window === "undefined") return;

    function handleViewportChange() {
      setIsCompact(isCompactAppViewport());
    }

    handleViewportChange();
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("orientationchange", handleViewportChange);
    window.addEventListener("pageshow", handleViewportChange);
    window.visualViewport?.addEventListener("resize", handleViewportChange);

    return () => {
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("orientationchange", handleViewportChange);
      window.removeEventListener("pageshow", handleViewportChange);
      window.visualViewport?.removeEventListener("resize", handleViewportChange);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;

    const timer = window.setTimeout(() => {
      setNotice(null);
    }, 2800);

    return () => window.clearTimeout(timer);
  }, [notice]);

  const showNotice = useCallback((tone: NoticeTone, text: string) => {
    setNotice({ tone, text });
  }, []);

  const loadMarketplaceNotices = useCallback(async (background = false) => {
    if (!activeCommunityId) {
      setMarketplaceNotices([]);
      setMarketplaceDemandSignals([]);
      setMarketplaceDemandSignalCount(0);
      setMarketplaceNoticePostingPolicy("members");
      setMarketplaceNoticesLoading(false);
      return;
    }

    if (!background) {
      setMarketplaceNoticesLoading(true);
    }
    try {
      const res = await listCommunityNotices({
        clan_id: activeCommunityId,
        limit: 3,
      }).catch(() => null);
      const rows = Array.isArray(res?.notices) ? res.notices : [];
      const demandSignals = Array.isArray(res?.demand_signals)
        ? res.demand_signals
        : [];
      setMarketplaceNotices(rows);
      setMarketplaceDemandSignals(demandSignals);
      setMarketplaceDemandSignalCount(Number(res?.demand_signal_count || demandSignals.length || 0));
      setMarketplaceNoticePostingPolicy(
        normalizeNoticePostingPolicy(
          firstTruthy(res?.posting_policy, selectedCommunity?.notice_posting_policy)
        )
      );
    } finally {
      if (!background) {
        setMarketplaceNoticesLoading(false);
      }
    }
  }, [activeCommunityId, selectedCommunity]);

  useEffect(() => {
    void loadMarketplaceNotices();
  }, [loadMarketplaceNotices]);

  useEffect(() => {
    if (!activeCommunityId) return;

    function refreshVisibleMarketplaceNotices() {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      void loadMarketplaceNotices(true);
    }

    const refreshTimer = window.setInterval(
      refreshVisibleMarketplaceNotices,
      15000
    );
    window.addEventListener("focus", refreshVisibleMarketplaceNotices);
    document.addEventListener(
      "visibilitychange",
      refreshVisibleMarketplaceNotices
    );

    return () => {
      window.clearInterval(refreshTimer);
      window.removeEventListener("focus", refreshVisibleMarketplaceNotices);
      document.removeEventListener(
        "visibilitychange",
        refreshVisibleMarketplaceNotices
      );
    };
  }, [activeCommunityId, loadMarketplaceNotices]);

  const loadMarketplaceNeeds = useCallback(async (background = false) => {
    if (!activeCommunityId) {
      setMarketplaceNeedRows([]);
      setMarketplaceMatchRows([]);
      setMarketplaceNeedsError("");
      setMarketplaceNeedsLoading(false);
      setMarketplaceMatchesLoading(false);
      return;
    }

    if (!background) {
      setMarketplaceNeedsLoading(true);
      setMarketplaceMatchesLoading(true);
    }
    setMarketplaceNeedsError("");

    try {
      const rows = await listMarketplaceRequests({
        clan_id: activeCommunityId,
        status: "open",
        limit: 6,
        fresh: background,
      });
      const needRows = rowsOf<MarketplaceRequestItem>(rows).filter((row) =>
        Boolean(positiveNumber(row?.id))
      );
      setMarketplaceNeedRows(needRows);

      const matchSets = await Promise.all(
        needRows.slice(0, 3).map(async (request) => {
          const requestId = positiveNumber(request.id);
          if (!requestId) return [] as MarketplaceMatchPreview[];
          const res = await getDemandSupplyMatches(requestId, { limit: 3 }).catch(
            () => null
          );
          return rowsOf<DemandSupplyMatchItem>((res as any)?.matches)
            .filter((match) => positiveNumber(match?.product_id) > 0)
            .map((match) => ({ request, match }));
        })
      );
      setMarketplaceMatchRows(matchSets.flat().slice(0, 12));
    } catch (err: any) {
      setMarketplaceNeedRows([]);
      setMarketplaceMatchRows([]);
      setMarketplaceNeedsError(
        marketplaceErrorMessage(
          err,
          "Marketplace needs could not be loaded right now."
        )
      );
    } finally {
      if (!background) {
        setMarketplaceNeedsLoading(false);
        setMarketplaceMatchesLoading(false);
      }
    }
  }, [activeCommunityId]);

  useEffect(() => {
    void loadMarketplaceNeeds();
  }, [loadMarketplaceNeeds]);

  useEffect(() => {
    if (!activeCommunityId) return;

    function refreshVisibleMarketplaceNeeds() {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      void loadMarketplaceNeeds(true);
    }

    const refreshTimer = window.setInterval(
      refreshVisibleMarketplaceNeeds,
      30000
    );
    window.addEventListener("focus", refreshVisibleMarketplaceNeeds);
    document.addEventListener(
      "visibilitychange",
      refreshVisibleMarketplaceNeeds
    );

    return () => {
      window.clearInterval(refreshTimer);
      window.removeEventListener("focus", refreshVisibleMarketplaceNeeds);
      document.removeEventListener(
        "visibilitychange",
        refreshVisibleMarketplaceNeeds
      );
    };
  }, [activeCommunityId, loadMarketplaceNeeds]);

  function toggleSection(key: keyof SectionState) {
    if (activeCommunityId) {
      sectionsUserTouchedCommunityRef.current = activeCommunityId;
    }
    setSectionsTouched((prev) => touchedMarketplaceSectionState(prev, key));
    setSectionsOpen((prev) =>
      prev[key]
        ? {
            ...prev,
            [key]: false,
          }
        : focusedMarketplaceSectionState(key)
    );
  }

  function toggleSectionFromButton(
    event: React.SyntheticEvent<HTMLElement> | undefined,
    key: keyof SectionState
  ) {
    consumeMarketplaceButtonEvent(event);
    clearMarketplaceHash();
    const willOpen = !sectionsOpen[key];
    if (key === "support" && willOpen) {
      setSupportDeskMode("choices");
    }
    toggleSection(key);
    if (willOpen) {
      scheduleMarketplaceSectionScroll(MARKETPLACE_SECTION_ANCHORS[key]);
    } else {
      pendingMarketplaceSectionRef.current = "";
      cancelMarketplaceSectionScroll();
    }
  }

  function consumeMarketplaceButtonEvent(
    event?: React.SyntheticEvent<HTMLElement>
  ) {
    if (!event) return;
    event.preventDefault();
    event.stopPropagation();
  }

  function runMarketplaceAction(
    event: React.SyntheticEvent<HTMLElement> | undefined,
    action: () => void
  ) {
    consumeMarketplaceButtonEvent(event);
    action();
  }

  async function submitMarketplaceNotice(
    body: string,
    options?: {
      expiry_policy?: "standard" | "urgent" | "event" | "pinned";
      expires_at?: string;
      notice_mode?: MarketplaceNoticeModalMode;
      availability_enabled?: boolean;
    }
  ) {
    if (!activeCommunityId) {
      showNotice("error", "Select a marketplace before posting a notice.");
      return;
    }

    setMarketplaceNoticePosting(true);
    try {
      const res = await createCommunityNotice({ clan_id: activeCommunityId, body, ...options });
      await loadMarketplaceNotices();
      setMarketplaceNoticeModalOpen(false);
      showNotice("success", safeStr(res?.message) || "Marketplace announcement posted.");
    } catch (err: any) {
      showNotice(
        "error",
        marketplaceErrorMessage(err, "Official notice could not be posted.")
      );
      throw err;
    } finally {
      setMarketplaceNoticePosting(false);
    }
  }

  async function decideMarketplaceListingReview(
    event: React.SyntheticEvent<HTMLElement>,
    submissionEventId: number | string | null | undefined,
    decision: "approve" | "reject"
  ) {
    consumeMarketplaceButtonEvent(event);

    const cleanSubmissionId = safeStr(submissionEventId);
    if (!activeCommunityId || !cleanSubmissionId) {
      showNotice("error", "Marketplace listing review is not ready yet.");
      return;
    }

    if (marketplaceListingReviewBusyId) {
      showNotice(
        "error",
        "Marketplace listing review is already saving. Wait for that decision to finish."
      );
      return;
    }

    setMarketplaceListingReviewBusyId(`${cleanSubmissionId}:${decision}`);
    try {
      const res = await decideMarketplaceListingReviewSubmission(cleanSubmissionId, {
        clan_id: activeCommunityId,
        decision,
      });
      setNotice({
        tone: "success",
        text:
          safeStr(res?.message) ||
          (decision === "approve"
            ? "Marketplace listing approved."
            : "Marketplace listing rejected."),
      });
      await loadPage();
    } catch (err: any) {
      setNotice({
        tone: "error",
        text: marketplaceErrorMessage(
          err,
          "Marketplace listing review decision could not be saved."
        ),
      });
    } finally {
      setMarketplaceListingReviewBusyId(null);
    }
  }
  async function updateMarketplaceNoticePolicy(
    event: React.SyntheticEvent<HTMLElement>,
    postingPolicy: "members" | "admins"
  ) {
    consumeMarketplaceButtonEvent(event);

    if (!activeCommunityId || !canManageMarketplaceNoticeSettings) {
      showNotice(
        "error",
        "Only a community officer can change who may post announcements."
      );
      return;
    }
    if (marketplaceNoticeSettingsSaving) {
      showNotice("success", "Saving this notice board setting now.");
      return;
    }
    if (activeNoticePostingPolicy === postingPolicy) {
      showNotice(
        "success",
        postingPolicy === "members"
          ? "Notice board is already open to active members."
          : "Notice board is already admin-only."
      );
      return;
    }

    setMarketplaceNoticeSettingsSaving(true);
    try {
      const res = await updateCommunityNoticeSettings(activeCommunityId, {
        posting_policy: postingPolicy,
      });
      const nextPolicy = normalizeNoticePostingPolicy(res?.posting_policy);
      setMarketplaceNoticePostingPolicy(nextPolicy);
      showNotice(
        "success",
        nextPolicy === "members"
          ? "Notice board is open to active members."
          : "Notice board is admin-only now."
      );
    } catch (err: any) {
      showNotice(
        "error",
        marketplaceErrorMessage(err, "This notice board setting could not be saved.")
      );
    } finally {
      setMarketplaceNoticeSettingsSaving(false);
    }
  }

  function openMarketplaceNoticeSenderWhatsApp(
    event: React.SyntheticEvent<HTMLElement>,
    noticeItem: MarketplaceNoticeItem
  ) {
    consumeMarketplaceButtonEvent(event);
    const contact = firstTruthy(noticeItem?.sender_whatsapp_number);
    const chatUrl = buildWhatsAppChatUrl(
      contact,
      `Hi ${firstTruthy(noticeItem?.sender_whatsapp_label, "there")}. I saw your GSN marketplace announcement for ${activeCommunityName}.`
    );

    if (!chatUrl || typeof window === "undefined") {
      showNotice(
        "error",
        "This announcement sender has not published a WhatsApp contact."
      );
      return;
    }

    window.open(chatUrl, "_blank", "noopener,noreferrer");
    showNotice("success", "WhatsApp opened for this announcement sender.");
  }

  function clearStaleMarketplaceHash(activeSectionId: string) {
    if (typeof window === "undefined") return;
    const currentHash = safeStr(window.location.hash).replace(/^#/, "");
    if (!currentHash || currentHash === activeSectionId) return;

    clearMarketplaceHash();
  }

  function clearMarketplaceHash() {
    if (typeof window === "undefined") return;
    const currentHash = safeStr(window.location.hash).replace(/^#/, "");
    if (!currentHash) return;
    if (!Object.values(MARKETPLACE_SECTION_ANCHORS).includes(currentHash)) {
      return;
    }

    window.history.replaceState(
      window.history.state,
      "",
      `${window.location.pathname}${window.location.search}`
    );
  }

  function clearCurrentMarketplaceHashEntry() {
    if (typeof window === "undefined") return;
    const currentHash = safeStr(window.location.hash).replace(/^#/, "");
    if (!currentHash) return;

    window.history.replaceState(
      window.history.state,
      "",
      `${window.location.pathname}${window.location.search}`
    );
  }

  function openMarketplaceRoute(
    event: React.SyntheticEvent<HTMLElement> | undefined,
    to: string
  ) {
    consumeMarketplaceButtonEvent(event);
    const target = to.startsWith("/app/")
      ? routeWithCommunity(to, activeCommunityId)
      : to;
    navigateWithOrigin(navigate, target, location);
  }

  async function openMarketplaceCommunityDomain(
    event: React.SyntheticEvent<HTMLElement> | undefined,
    row: MarketplaceCommunityDomainRow
  ) {
    consumeMarketplaceButtonEvent(event);

    if (!row.marketplaceReady) {
      showNotice(
        "error",
        "This Community Domain still needs setup or activation before it can open as a marketplace."
      );
      navigateWithOrigin(navigate, row.dashboardPath, location);
      return;
    }

    if (!row.clanId) {
      showNotice(
        "error",
        "This Community Domain is active, but its marketplace community is not linked yet."
      );
      navigateWithOrigin(navigate, row.dashboardPath, location);
      return;
    }

    try {
      await selectClan(row.clanId);
      navigateWithOrigin(navigate, row.marketplacePath, location);
    } catch (err: any) {
      showNotice(
        "error",
        marketplaceErrorMessage(
          err,
          "This Community Domain marketplace could not be selected right now."
        )
      );
    }
  }

  function openMarketplaceCta(
    event: React.SyntheticEvent<HTMLElement> | undefined,
    intent: CtaIntent
  ) {
    consumeMarketplaceButtonEvent(event);
    navigateToCta(
      navigate,
      location,
      resolveCtaTarget(intent, {
        communityId: activeCommunityId,
        debugId: `marketplace.route.${intent}`,
      })
    );
  }

  useEffect(() => {
    const currentHash = safeStr(location.hash).replace(/^#/, "");
    if (currentHash !== "marketplace-demand-box") return;

    clearCurrentMarketplaceHashEntry();
    navigateToCta(
      navigate,
      {
        pathname: location.pathname,
        search: location.search,
        hash: "",
      },
      resolveCtaTarget("demandBox", {
        communityId: activeCommunityId,
        debugId: "marketplace.route.demandBox.deep-link",
      })
    );
  }, [activeCommunityId, location.hash, location.pathname, location.search, navigate]);

  const cancelMarketplaceSectionScroll = useCallback(() => {
    if (scrollFrameRef.current !== null) {
      window.cancelAnimationFrame(scrollFrameRef.current);
      scrollFrameRef.current = null;
    }
    scrollTimeoutRefs.current.forEach((timeoutId) => {
      window.clearTimeout(timeoutId);
    });
    scrollTimeoutRefs.current = [];
  }, []);

  const scrollToMarketplaceSection = useCallback(function scrollToMarketplaceSection(
    id: string,
    attempt = 0,
    force = false
  ) {
    if (
      !force &&
      (marketplaceActiveElementIsEditable() ||
        marketplaceRecentlyInteractedWithField())
    ) {
      pendingMarketplaceSectionRef.current = "";
      traceMarketplaceLanding({
        surface: "marketplace",
        targetId: id,
        reason: marketplaceActiveElementIsEditable()
          ? "section-scroll-skipped-field-focus"
          : "section-scroll-skipped-recent-field-touch",
        attempt,
        skipped: true,
      });
      return;
    }

    if (attempt === 0 && scrollFrameRef.current !== null) {
      window.cancelAnimationFrame(scrollFrameRef.current);
      scrollFrameRef.current = null;
    }

    const target =
      document.getElementById(id) ||
      (id === "marketplace-rosca"
        ? roscaSectionRef.current
        : id === "marketplace-loans-support"
          ? supportSectionRef.current
          : null);
    if (target) {
      scrollElementToMarketplaceLanding(target as HTMLElement, {
        surface: "marketplace",
        targetId: id,
        reason: "section-open",
        attempt,
      });
      return;
    }
    traceMarketplaceLanding({
      surface: "marketplace",
      targetId: id,
      reason: "section-target-missing",
      attempt,
    });
    if (attempt >= 7) return;
    scrollFrameRef.current = window.requestAnimationFrame(() => {
      scrollFrameRef.current = null;
      scrollToMarketplaceSection(id, attempt + 1, force);
    });
  }, []);

  useEffect(() => {
    return () => {
      cancelMarketplaceSectionScroll();
    };
  }, [cancelMarketplaceSectionScroll]);

  const scheduleMarketplaceSectionScroll = useCallback(
    function scheduleMarketplaceSectionScroll(
      sectionId: string,
      opts?: { force?: boolean }
    ) {
      if (typeof window === "undefined") return;
      const force = Boolean(opts?.force);
      cancelMarketplaceSectionScroll();
      if (
        !force &&
        (marketplaceActiveElementIsEditable() ||
          marketplaceRecentlyInteractedWithField())
      ) {
        pendingMarketplaceSectionRef.current = "";
        pendingMarketplaceSectionForceRef.current = false;
        traceMarketplaceLanding({
          surface: "marketplace",
          targetId: sectionId,
          reason: marketplaceActiveElementIsEditable()
            ? "section-schedule-skipped-field-focus"
            : "section-schedule-skipped-recent-field-touch",
          skipped: true,
        });
        return;
      }
      pendingMarketplaceSectionRef.current = sectionId;
      pendingMarketplaceSectionForceRef.current = force;

      scrollFrameRef.current = window.requestAnimationFrame(() => {
        scrollFrameRef.current = window.requestAnimationFrame(() => {
          scrollFrameRef.current = null;
          scrollToMarketplaceSection(sectionId, 0, force);
          if (pendingMarketplaceSectionRef.current === sectionId) {
            pendingMarketplaceSectionRef.current = "";
            pendingMarketplaceSectionForceRef.current = false;
          }
        });
      });
    },
    [cancelMarketplaceSectionScroll, scrollToMarketplaceSection]
  );

  useEffect(() => {
    const sectionId = pendingMarketplaceSectionRef.current;
    if (!sectionId) return;
    scheduleMarketplaceSectionScroll(sectionId, {
      force: pendingMarketplaceSectionForceRef.current,
    });
  }, [sectionsOpen, scheduleMarketplaceSectionScroll]);

  const handleTradeEvidenceLanding = useCallback(
    (node: HTMLElement | null) => {
      if (!node) return;
      const openedFromTradeLauncher =
        routeRepostSource === "shop-control" ||
        routeRepostSource === "community-shop-control" ||
        Boolean(routeDemandTradeHandoff);
      if (!openedFromTradeLauncher) return;

      pendingMarketplaceSectionRef.current = "";
      pendingMarketplaceSectionForceRef.current = false;
      scrollElementToMarketplaceLanding(node, {
        surface: "marketplace",
        targetId: "marketplace-trade-evidence",
        reason: "focused-trade-task-mounted",
        attempt: 0,
      });
    },
    [routeDemandTradeHandoff, routeRepostSource]
  );

  useEffect(() => {
    if (sectionsOpen.tools) return;
    setActiveLinkCenterTool(null);
  }, [sectionsOpen.tools]);

  function openMarketplaceIntent(
    event: React.SyntheticEvent<HTMLElement> | undefined,
    item: MarketplaceIntentItem | null
  ) {
    consumeMarketplaceButtonEvent(event);

    if (!item) {
      showNotice(
        "error",
        "Type what you want to do, like loan, deposit, withdraw, shop, invite, or trust."
      );
      return;
    }

    if (item.id === "support") {
      setSectionsTouched((prev) => touchedMarketplaceSectionState(prev, "support"));
      setSectionsOpen(focusedMarketplaceSectionState("support"));
      setSupportDeskMode("choices");
      clearStaleMarketplaceHash("marketplace-loans-support");
      scheduleMarketplaceSectionScroll("marketplace-loans-support");
      return;
    }

    if (item.id === "rosca") {
      setSectionsTouched((prev) => touchedMarketplaceSectionState(prev, "rosca"));
      setSectionsOpen(focusedMarketplaceSectionState("rosca"));
      clearStaleMarketplaceHash("marketplace-rosca");
      scheduleMarketplaceSectionScroll("marketplace-rosca");
      return;
    }

    if (item.id === "invite") {
      setSectionsTouched((prev) => touchedMarketplaceSectionState(prev, "tools"));
      setSectionsOpen(focusedMarketplaceSectionState("tools"));
      setActiveLinkCenterTool("join");
      clearStaleMarketplaceHash("marketplace-owned-links");
      scheduleMarketplaceSectionScroll("marketplace-owned-links");
      return;
    }

    if (item.id === "shop" && !item.to) {
      showNotice("error", "Your shop page is not ready yet.");
      return;
    }

    if (item.intent) {
      openMarketplaceCta(undefined, item.intent);
      return;
    }

    if (!item.to) {
      showNotice("error", "That page is not ready yet.");
      return;
    }

    openMarketplaceRoute(undefined, item.to);
  }

  function handleIntentSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();

    const match = matchedIntent;
    if (!match) {
      showNotice(
        "error",
        "I could not match that yet. Try loan, deposit, withdraw, shop, invite, trust, or group."
      );
      return;
    }

    openMarketplaceIntent(undefined, match);
  }

  async function loadLoanDraftContext(loanId: number, communityId: number) {
    const [summaryRes, suggestionsRes] = await Promise.all([
      getLoanSummary(loanId).catch(() => null),
      getLoanGuarantorSuggestions(loanId, {
        clan_id: communityId,
        limit: 8,
      }).catch(() => null),
    ]);

    const normalizedSummary = normalizeLoanSummary(summaryRes);
    const normalizedSuggestions = extractSuggestedSupporters(suggestionsRes);

    setLoanDraftId(loanId);
    setLoanDraftSummary(normalizedSummary);
    setLoanSuggestionRaw(suggestionsRes);
    setSuggestedSupporters(normalizedSuggestions);

    return {
      summary: normalizedSummary,
      suggestions: normalizedSuggestions,
      suggestionMessage: extractSuggestionMessage(suggestionsRes),
    };
  }

  function resetLoanTaskState(opts?: { clearInputs?: boolean }) {
    setSelectedSupporters([]);
    setSuggestedSupporters([]);
    setLoanDraftId(0);
    setLoanDraftSummary(null);
    setLoanSuggestionRaw(null);

    if (opts?.clearInputs) {
      setLoanAmount("");
      setLoanDurationDays("");
      setLoanRepaymentCadence("weekly");
      setLoanPurpose("");
    }
  }

  const loadPage = useCallback(async () => {
    const requestId = loadPageRequestRef.current + 1;
    loadPageRequestRef.current = requestId;
    setLoading(true);
    setMarketplaceListingReviewLoading(true);

    try {
      const [meRes, currentClanRes, clanListRes, trustSlipRes] = await Promise.all([
        getMe().catch(() => null),
        getCurrentClan().catch(() => null),
        listMyClans().catch(() => ({ items: [] })),
        getMyTrustSlip().catch(() => null),
      ]);

      const clanRows = rowsOf<any>(clanListRes);
      const resolvedCommunity = buildSelectedCommunity(
        currentClanRes,
        clanRows,
        selectedClanId
      );
      const currentCommunityId =
        positiveNumber(resolvedCommunity?.id || resolvedCommunity?.clan_id) ||
        selectedClanId;

      const currentMemberGmfnId = safeStr(meRes?.gmfn_id || "");

      if (requestId !== loadPageRequestRef.current) return;

      setMe(meRes || null);
      setSelectedCommunity(resolvedCommunity);
      setMemberCommunityIds(
        clanRows.map((row: any) => getRowId(row)).filter((id: number) => id > 0)
      );
      setTrustSlip(trustSlipRes || null);
      setLoading(false);

      const [
        membersRes,
        shopsRes,
        productsRes,
        ownerShopRes,
        inviteRes,
        loansRes,
        trustRes,
        packageStatusRes,
        roscaCyclesRes,
        protectedTradesRes,
        listingReviewRes,
      ] =
        await Promise.all([
          currentCommunityId
            ? listClanMembers(currentCommunityId).catch(() => ({ items: [] }))
            : Promise.resolve({ items: [] }),
          currentCommunityId
            ? getMarketplaceShopDirectory({
                clan_id: currentCommunityId,
                limit: 50,
              }).catch(() => ({ items: [], total: 0 }))
            : Promise.resolve({ items: [], total: 0 }),
          Promise.resolve({ items: [] }),
          currentMemberGmfnId
            ? getMyMarketplaceShop({
                clan_id: currentCommunityId || undefined,
                header_clan_id: currentCommunityId || undefined,
                product_limit: 300,
              })
                .catch(() =>
                  getMarketplaceShopByGmfnId(currentMemberGmfnId, {
                    clan_id: currentCommunityId || undefined,
                    header_clan_id: currentCommunityId || undefined,
                  })
                )
                .catch(() => null)
            : Promise.resolve(null),

          currentCommunityId
            ? getClanInviteLink(currentCommunityId, {
                qr_policy_key: "open_marketplace",
              }).catch(() => null)
            : Promise.resolve(null),
          currentCommunityId
            ? listMyLoans({ clan_id: currentCommunityId }).catch(() => [])
            : Promise.resolve([]),
          currentCommunityId
            ? getClanTrustScoreExplained({
                clan_id: currentCommunityId,
                limit: 8,
              }).catch(() => null)
            : Promise.resolve(null),
          currentCommunityId
            ? getCommunityPackageStatus({
                clan_id: currentCommunityId,
              }).catch(() => null)
            : Promise.resolve(null),
          currentCommunityId
            ? getRoscaCycles({
                clan_id: currentCommunityId,
              }).catch(() => null)
            : Promise.resolve(null),
          currentCommunityId
            ? listProtectedTrades({ limit: 30 }).catch(() => [])
            : Promise.resolve([]),
          currentCommunityId
            ? listMarketplaceListingReviewQueue({
                clan_id: currentCommunityId,
                limit: 20,
              }).catch(() => null)
            : Promise.resolve(null),
        ]);

      if (requestId !== loadPageRequestRef.current) return;

      const memberRows = rowsOf<ClanMember>(membersRes);
      const shopRows = rowsOf<any>(shopsRes)
        .map((row) => normalizeMarketplaceShop(row))
        .filter(Boolean)
        .filter(
          (row) => normalizeMarketplaceShopVisibility(row) !== "vault_private"
        ) as MarketplaceShop[];

      const directoryProductRows = rowsOf<any>(productsRes)
        .map((row) => normalizeMarketplaceDirectoryProduct(row))
        .filter(Boolean) as MarketplaceDirectoryProduct[];

      const normalizedLoans = rowsOf<any>(loansRes)
        .map((row) => normalizeLoan(row))
        .filter(Boolean) as LoanSupportItem[];

      const filteredLoans = normalizedLoans.filter((item) => {
        const loanClanId = Number(item?.clan_id || 0);
        return loanClanId <= 0 || loanClanId === currentCommunityId;
      });

      const listingReviewRows = rowsOf<MarketplaceListingReviewSubmission>(
        (listingReviewRes as any)?.submissions || listingReviewRes
      );

      const filteredProtectedTrades = rowsOf<ProtectedTradeRecord>(
        protectedTradesRes
      )
        .filter((item) => {
          const tradeClanId = Number(item?.clan_id || 0);
          return tradeClanId <= 0 || tradeClanId === currentCommunityId;
        })
        .slice(0, 8);

      setMe(meRes || null);
      setSelectedCommunity(resolvedCommunity);
      setMembers(memberRows);
      setShops(shopRows);
      setMarketplaceShopDirectoryTotal(
        Math.max(0, Number((shopsRes as any)?.total || shopRows.length))
      );
      setMarketplaceDirectoryProducts(directoryProductRows);
      setPublicShopRecord(normalizeMarketplaceShop(ownerShopRes));
      setMarketplaceTrust(trustRes || null);
      setTrustSlip(trustSlipRes || null);
      setInviteLink(getInviteUrl(inviteRes));
      setLoans(filteredLoans);
      setProtectedTrades(filteredProtectedTrades);
      setMarketplaceListingReviewSubmissions(listingReviewRows);
      setMarketplaceListingReviewLoading(false);
      setCommunityPackageItems(
        Array.isArray(packageStatusRes?.packages)
          ? (packageStatusRes.packages as CommunityPackageStatusItem[])
          : []
      );
      setRoscaCycles(
        Array.isArray(roscaCyclesRes?.cycles)
          ? (roscaCyclesRes.cycles as RoscaCycleSummary[])
          : []
      );
    } finally {
      if (requestId === loadPageRequestRef.current) {
        setLoading(false);
        setMarketplaceListingReviewLoading(false);
      }
    }
  }, [selectedClanId]);

  useEffect(() => {
    void loadPage();
  }, [loadPage, selectedClanId]);

  const loadSavedMarketplaceProducts = useCallback(async () => {
    if (savedMarketplaceProductsLoading) return;
    setSavedMarketplaceProductsLoading(true);
    setSavedMarketplaceProductsError("");
    try {
      const [productResponse, advertResponse] = await Promise.all([
        listSavedMarketplaceProducts(),
        getSpotlightAdvertPreferences(),
      ]);
      const products = rowsOf<any>(productResponse?.products || productResponse)
        .map(normalizeSavedMarketplaceProduct)
        .filter((item): item is SavedMarketplaceProduct => Boolean(item));
      const adverts = rowsOf<any>(advertResponse?.saved_adverts)
        .map(normalizeSavedSpotlightAdvert)
        .filter((item): item is SavedSpotlightAdvert => Boolean(item));
      setSavedMarketplaceProducts(products);
      setSavedSpotlightAdverts(adverts);
      setSavedMarketplaceProductsLoaded(true);
    } catch {
      setSavedMarketplaceProductsError(
        "Saved items could not be loaded. Your existing saves were not changed."
      );
    } finally {
      setSavedMarketplaceProductsLoading(false);
    }
  }, [savedMarketplaceProductsLoading]);

  const refreshMarketplaceDirectory = useCallback(async () => {
    if (!activeCommunityId) return;

    const directoryRes = await getMarketplaceShopDirectory({
      clan_id: activeCommunityId,
      limit: 50,
    }).catch(() => ({ items: [], total: 0 }));

    const shopRows = rowsOf<any>(directoryRes)
      .map((row) => normalizeMarketplaceShop(row))
      .filter(Boolean)
      .filter(
        (row) => normalizeMarketplaceShopVisibility(row) !== "vault_private"
      ) as MarketplaceShop[];

    setShops(shopRows);
    setMarketplaceShopDirectoryTotal(
      Math.max(0, Number((directoryRes as any)?.total || shopRows.length))
    );
    setMarketplaceDirectoryProducts([]);
  }, [activeCommunityId]);
  useEffect(() => {
    if (!activeCommunityId) return;

    function refreshVisibleMarketplaceDirectory() {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      void refreshMarketplaceDirectory();
    }

    const refreshTimer = window.setInterval(
      refreshVisibleMarketplaceDirectory,
      30000
    );
    window.addEventListener("focus", refreshVisibleMarketplaceDirectory);
    document.addEventListener(
      "visibilitychange",
      refreshVisibleMarketplaceDirectory
    );

    return () => {
      window.clearInterval(refreshTimer);
      window.removeEventListener("focus", refreshVisibleMarketplaceDirectory);
      document.removeEventListener(
        "visibilitychange",
        refreshVisibleMarketplaceDirectory
      );
    };
  }, [activeCommunityId, refreshMarketplaceDirectory]);

  async function preparePublicShopLink(): Promise<string> {
    if (publicShopPrepareInFlightRef.current) {
      setNotice({
        tone: "error",
        text: publicShopActionUnavailableMessage(
          true,
          publicShopUnavailableText
        ),
      });
      return publicShopViewLink;
    }

    if (!activeCommunityId) {
      setNotice({
        tone: "error",
        text: "Select a community before preparing the public shop link.",
      });
      return "";
    }

    if (!currentGmfnId) {
      setNotice({ tone: "error", text: "Your GSN ID is not ready yet." });
      return "";
    }

    if (marketplaceShopsFeatureOff) {
      setNotice({
        tone: "error",
        text: marketplaceShopsFeatureOffText,
      });
      return "";
    }

    publicShopPrepareInFlightRef.current = true;
    setPreparingPublicShopLink(true);
    try {
      const displayName = firstPublicIdentity(me?.display_name, me?.name, me?.nickname);
      const shopName =
        firstPublicIdentity(publicShopRecord?.name) ||
        displayName ||
        "Public GSN Shop";
      const created = await createMarketplaceShop({
        clan_id: activeCommunityId,
        name: shopName,
        description:
          publicShopRecord?.description ||
          "Public GSN shop face for the owner's active shop blocks.",
      });

      if ((created as any)?.submitted_for_review) {
        setNotice({
          tone: "success",
          text:
            safeStr((created as any)?.message) ||
            "Public shop details were sent for community admin review.",
        });
        await loadPage();
        return "";
      }

      const normalized = normalizeMarketplaceShop(created);
      setPublicShopRecord(normalized);
      await loadPage();
      const ownerId = firstTruthy(
        normalized?.owner_gmfn_id,
        normalized?.gmfn_id,
        currentGmfnId
      );
      const link = ownerId ? publicShopUrl(ownerId) : "";
      setNotice({
        tone: "success",
        text: link
          ? "Public shop link is connected to an active shop."
          : "Public shop refreshed, but the owner ID is still not ready.",
      });
      return link;
    } catch (err: any) {
      setNotice({
        tone: "error",
        text: marketplaceErrorMessage(
          err,
          "Public shop link could not be prepared right now."
        ),
      });
      return "";
    } finally {
      publicShopPrepareInFlightRef.current = false;
      setPreparingPublicShopLink(false);
    }
  }

  async function getFreshPublicShopLink(): Promise<string> {
    if (publicShopViewLink) return publicShopViewLink;
    return preparePublicShopLink();
  }

  function buildPublicShopLinkMessage(link: string): string {
    return buildGsnPublicShopLinkMessage({
      shopName: firstPublicIdentity(publicShopRecord?.name) || "Public GSN Shop",
      ownerName: memberName,
      gsnId: publicShopOwnerId || currentGmfnId,
      communityName: activeCommunityName,
      shopLink: link,
    });
  }

  async function copyFreshPublicShopLink() {
    const freshLink = await getFreshPublicShopLink();
    if (!freshLink && !publicShopViewLink) {
      copyMarketplaceLink("", "", publicShopUnavailableText);
      return;
    }
    const link =
      publicShopPosterLink ||
      (publicShopOwnerId || currentGmfnId
        ? publicShopShareUrl({ gmfnId: publicShopOwnerId || currentGmfnId })
        : freshLink);
    copyMarketplaceLink(
      link,
      "Public shop package refreshed and copied.",
      publicShopUnavailableText,
      buildPublicShopLinkMessage(link)
    );
  }

  async function emailFreshPublicShopLink() {
    const freshLink = await getFreshPublicShopLink();
    if (!freshLink && !publicShopViewLink) {
      openMarketplaceEmail("", "", "", publicShopUnavailableText);
      return;
    }
    const link =
      publicShopPosterLink ||
      (publicShopOwnerId || currentGmfnId
        ? publicShopShareUrl({ gmfnId: publicShopOwnerId || currentGmfnId })
        : freshLink);
    openMarketplaceEmail(
      shopEmailSubject,
      buildPublicShopLinkMessage(link),
      link,
      publicShopUnavailableText
    );
  }

  function openReadyPublicShopLink() {
    const link = publicShopPosterLink || publicShopViewLink;
    if (!link) {
      showNotice(
        "error",
        "Refresh the public shop link first. Then tap Open Shop Face again."
      );
      return;
    }

    if (typeof window !== "undefined") {
      window.location.assign(link);
    }
  }

  async function createMarketplaceRepostPaymentInstruction() {
    const shopId = positiveNumber(
      selectedRepostProduct?.originShopId || publicShopRecord?.id
    );
    const clanId = positiveNumber(
      selectedRepostProduct?.originCommunityId ||
        publicShopRecord?.clan_id ||
        activeCommunityId
    );
    const requiredCredits = requiredMarketplaceRepostCredits;

    if (loadingRepostProducts) {
      showNotice(
        "error",
        "Public blocks are still loading. Wait a moment, then generate the payment code."
      );
      return;
    }

    if (!shopId || !clanId) {
      showNotice(
        "error",
        "Shop and community context must be ready before GSN can generate this payment code."
      );
      return;
    }

    if (!selectedRepostProduct?.id) {
      showNotice("error", "Choose one public block before generating the payment code.");
      return;
    }

    if (spotlightFeatureOff) {
      showNotice("error", spotlightFeatureOffText);
      return;
    }

    setCreatingRepostPaymentInstruction(true);
    try {
      const result = await createSpotlightPaymentInstruction({
        clan_id: clanId,
        shop_id: shopId,
        quantity_total: requiredCredits,
        currency: "GBP",
        visibility_scope: "marketplace_repost",
      });
      setCreatedRepostInstruction(result as ExpectedPaymentRecord);
      const reference = firstTruthy(result?.reference_display, result?.reference);
      if (reference) {
        safeCopy(reference);
      }
      await loadMarketplaceRepostCredits(true);
      showNotice(
        "success",
        `Payment code generated for ${requiredCredits} Network Spotlight day${
          requiredCredits === 1 ? "" : "s"
        }. Use the exact code in the transfer.`
      );
    } catch (err: any) {
      showNotice(
        "error",
        marketplaceErrorMessage(
          err,
          "Network Spotlight payment code could not be generated."
        )
      );
    } finally {
      setCreatingRepostPaymentInstruction(false);
    }
  }

  async function refreshMarketplaceRepostCredits() {
    await loadMarketplaceRepostCredits(false);
    showNotice("success", "Network Spotlight payment status refreshed.");
  }

  async function submitMarketplaceRepost() {
    const product = selectedRepostProduct;
    const targetCommunityInput = resolvedRepostTargetCommunityInput;
    const targetMarketplaceId = resolvedRepostTargetMarketplaceId;
    const durationDays = resolvedRepostDurationDays;

    if (loadingRepostProducts) {
      showNotice(
        "error",
        "Public blocks are still loading. Wait a moment, then place the block."
      );
      return;
    }

    if (placingMarketplaceRepost) {
      showNotice(
        "error",
        "GSN is already placing this block into Network Spotlight."
      );
      return;
    }

    if (!product?.id) {
      showNotice("error", "Choose one public block before placing it into Network Spotlight.");
      return;
    }

    if (!targetCommunityInput) {
      showNotice("error", "Enter the target community ID where this block should appear.");
      return;
    }

    if (availableMarketplaceRepostCredits < durationDays) {
      showNotice(
        "error",
        `This placement needs ${durationDays} paid Spotlight credit${
          durationDays === 1 ? "" : "s"
        }. ${availableMarketplaceRepostCredits} ${
          availableMarketplaceRepostCredits === 1 ? "is" : "are"
        } ready. Generate the exact payment code here first.`
      );
      return;
    }

    setPlacingMarketplaceRepost(true);
    try {
      const res = await createMarketplaceRepost({
        product_id: product.id,
        target_clan_id: targetMarketplaceId || undefined,
        target_community_code: targetMarketplaceId ? undefined : targetCommunityInput,
        duration_days: durationDays,
      });
      const remaining = positiveNumber(
        firstDefined(
          res?.product?.distribution_slots_remaining,
          res?.product?.remaining_distribution_slots,
          product.remainingSlots - 1
        )
      );
      setRepostProducts((prev) =>
        prev
          .map((item) =>
            item.id === product.id
              ? {
                  ...item,
                  remainingSlots: Math.max(0, remaining),
                  repostsUsed: item.repostsUsed + 1,
                }
              : item
          )
      );
      setRepostTargetMarketplaceId("");
      setRepostDurationDays("1");
      await loadMarketplaceRepostCredits(true);
      const targetLabel = safeStr(
        firstDefined(
          res?.target_community?.community_code,
          res?.target_community?.name,
          targetCommunityInput
        )
      );
      showNotice(
        "success",
        `${product.title} entered ${targetLabel} Network Spotlight for ${durationDays} day${
          durationDays === 1 ? "" : "s"
        }. ${durationDays} paid Spotlight credit${durationDays === 1 ? "" : "s"} used.`
      );
    } catch (err: any) {
      showNotice(
        "error",
        marketplaceErrorMessage(
          err,
          "Paid Repost could not complete. Check the target community ID and Spotlight credit."
        )
      );
    } finally {
      setPlacingMarketplaceRepost(false);
    }
  }

  useEffect(() => {
    let alive = true;

    if (!activeCommunityId || !currentGmfnId) {
      setMoneySurface(null);
      return () => {
        alive = false;
      };
    }

    (async () => {
      const requestKey = `${activeCommunityId}:${currentGmfnId}:NGN`;
      const cachedRequest = moneySurfaceRequestRef.current;
      const promise =
        cachedRequest?.key === requestKey
          ? cachedRequest.promise
          : getCommunityMoneySurface(
              activeCommunityId,
              currentGmfnId,
              "NGN"
            ).catch(() => null);

      moneySurfaceRequestRef.current = { key: requestKey, promise };
      const surface = await promise;

      if (!alive || moneySurfaceRequestRef.current?.key !== requestKey) return;
      setMoneySurface(surface);
    })();

    return () => {
      alive = false;
    };
  }, [activeCommunityId, currentGmfnId]);

  useEffect(() => {
    const settlement = moneySurface?.communitySettlement || null;
    if (!communityPayInReady(settlement)) return;

    setPayInAccountDraft((prev) => ({
      accountName: firstTruthy(settlement?.accountName, prev.accountName),
      bankName: firstTruthy(settlement?.bankName, prev.bankName),
      accountNumber: firstTruthy(settlement?.accountNumber, prev.accountNumber),
      sortCode: firstTruthy(settlement?.sortCode, prev.sortCode),
      country: firstTruthy(settlement?.country, prev.country),
      currency: firstTruthy((settlement as any)?.currency, prev.currency, "GBP"),
      note: prev.note,
    }));
  }, [moneySurface?.communitySettlement]);

  useEffect(() => {
    if (!activeCommunityId) {
      setSectionsOpen(DEFAULT_SECTION_STATE);
      return;
    }
    if (sectionsUserTouchedCommunityRef.current === activeCommunityId) return;

    const savedSections = readLocalJSON<SectionState | null>(
      communitySectionsStorageKey(activeCommunityId),
      null
    );

    setSectionsOpen(normalizeMarketplaceSectionState(savedSections));
  }, [activeCommunityId]);

  useEffect(() => {
    if (!activeCommunityId) return;
    writeLocalJSON(communitySectionsStorageKey(activeCommunityId), sectionsOpen);
  }, [sectionsOpen, activeCommunityId]);

  useEffect(() => {
    if (!loanDraftId) return;
    setSectionsTouched((prev) => touchedMarketplaceSectionState(prev, "support"));
    setSectionsOpen(focusedMarketplaceSectionState("support"));
    setSupportDeskMode("loan");
  }, [loanDraftId]);

  useEffect(() => {
    const hash = safeStr(location.hash).replace(/^#/, "");
    if (hash !== "marketplace-members-shops" && routeFocus !== "members") return;
    const landingToken = `${location.pathname}${location.search}#marketplace-members-shops:${activeCommunityId || ""}`;
    if (routeHashLandingAppliedRef.current === landingToken) return;
    routeHashLandingAppliedRef.current = landingToken;
    setSectionsTouched((prev) => touchedMarketplaceSectionState(prev, "members"));
    setSectionsOpen(focusedMarketplaceSectionState("members"));
    scheduleMarketplaceSectionScroll("marketplace-members-shops", { force: true });
    clearMarketplaceHash();
  }, [
    activeCommunityId,
    location.hash,
    location.pathname,
    location.search,
    routeFocus,
    scheduleMarketplaceSectionScroll,
  ]);

  useEffect(() => {
    const hash = safeStr(location.hash).replace(/^#/, "");
    if (hash !== "marketplace-listing-review-panel") return;
    const landingToken = `${location.pathname}${location.search}#${hash}:${
      activeCommunityId || ""
    }`;
    if (routeHashLandingAppliedRef.current === landingToken) return;
    routeHashLandingAppliedRef.current = landingToken;

    setSectionsTouched((prev) => touchedMarketplaceSectionState(prev, "board"));
    setSectionsOpen(focusedMarketplaceSectionState("board"));

    scheduleMarketplaceSectionScroll("marketplace-listing-review-panel", {
      force: true,
    });
    clearMarketplaceHash();
  }, [
    location.hash,
    location.pathname,
    location.search,
    activeCommunityId,
    scheduleMarketplaceSectionScroll,
  ]);
  useEffect(() => {
    const hash = safeStr(location.hash).replace(/^#/, "");
    if (hash !== "marketplace-money-routes") return;
    const landingToken = `${location.pathname}${location.search}#${hash}:${
      activeCommunityId || ""
    }`;
    if (routeHashLandingAppliedRef.current === landingToken) return;
    routeHashLandingAppliedRef.current = landingToken;

    setSectionsTouched((prev) => touchedMarketplaceSectionState(prev, "money"));
    setSectionsOpen(focusedMarketplaceSectionState("money"));

    scrollToMarketplaceSection("marketplace-money-routes");
    clearMarketplaceHash();
  }, [
    location.hash,
    location.pathname,
    location.search,
    activeCommunityId,
    scrollToMarketplaceSection,
  ]);

  useEffect(() => {
    const hash = safeStr(location.hash).replace(/^#/, "");
    const isMoneyOutSupportFlow =
      routeSupportFlow === "money-out" && routeFocus === "support";
    if (hash !== "marketplace-loans-support" && !isMoneyOutSupportFlow) return;
    const landingTarget = "marketplace-loans-support";
    const landingToken = `${location.pathname}${location.search}#${landingTarget}:${
      activeCommunityId || ""
    }`;
    if (routeHashLandingAppliedRef.current === landingToken) return;
    routeHashLandingAppliedRef.current = landingToken;

    setSectionsTouched((prev) => touchedMarketplaceSectionState(prev, "support"));
    setSectionsOpen(focusedMarketplaceSectionState("support"));
    setSupportDeskMode("loan");

    if (activeCommunityId && currentGmfnId) {
      const token = `${activeCommunityId}:${currentGmfnId}:${landingTarget}`;
      if (withdrawalHandoffAppliedRef.current !== token) {
        const storedWithdrawalTask = readWithdrawalTask(
          activeCommunityId,
          currentGmfnId
        );

        const storedAmount = safeStr(storedWithdrawalTask?.amountInput);
        const storedNote = safeStr(storedWithdrawalTask?.noteInput);
        const defaultPurpose = storedAmount ? "Withdrawal support" : "";

        if (storedAmount) {
          setLoanAmount((prev) => (safeStr(prev) ? prev : storedAmount));
        }

        if (storedNote || defaultPurpose) {
          setLoanPurpose((prev) =>
            safeStr(prev) ? prev : storedNote || defaultPurpose
          );
        }

        withdrawalHandoffAppliedRef.current = token;
      }
    }

    scheduleMarketplaceSectionScroll("marketplace-loans-support", {
      force: true,
    });
    clearMarketplaceHash();
  }, [
    location.hash,
    location.pathname,
    location.search,
    activeCommunityId,
    currentGmfnId,
    routeFocus,
    routeSupportFlow,
    scheduleMarketplaceSectionScroll,
  ]);

  useEffect(() => {
    const hash = safeStr(location.hash).replace(/^#/, "");
    if (hash !== "marketplace-rosca") return;
    const landingToken = `${location.pathname}${location.search}#${hash}:${
      activeCommunityId || ""
    }`;
    if (routeHashLandingAppliedRef.current === landingToken) return;
    routeHashLandingAppliedRef.current = landingToken;

    setSectionsTouched((prev) => touchedMarketplaceSectionState(prev, "rosca"));
    setSectionsOpen(focusedMarketplaceSectionState("rosca"));

    scrollToMarketplaceSection("marketplace-rosca");
    clearMarketplaceHash();
  }, [
    location.hash,
    location.pathname,
    location.search,
    activeCommunityId,
    scrollToMarketplaceSection,
  ]);

  useEffect(() => {
    const hash = safeStr(location.hash).replace(/^#/, "");
    if (hash !== "marketplace-owned-links") return;
    const landingToken = `${location.pathname}${location.search}#${hash}:${
      activeCommunityId || ""
    }`;
    if (routeHashLandingAppliedRef.current === landingToken) return;
    routeHashLandingAppliedRef.current = landingToken;

    setSectionsTouched((prev) => touchedMarketplaceSectionState(prev, "tools"));
    setSectionsOpen(focusedMarketplaceSectionState("tools"));
    setActiveLinkCenterTool(null);

    scrollToMarketplaceSection("marketplace-owned-links");
    clearMarketplaceHash();
  }, [
    location.hash,
    location.pathname,
    location.search,
    activeCommunityId,
    scrollToMarketplaceSection,
  ]);

  useEffect(() => {
    const hash = safeStr(location.hash).replace(/^#/, "");
    if (hash !== "marketplace-trade-evidence") return;

    const openedFromTradeLauncher =
      routeRepostSource === "shop-control" ||
      routeRepostSource === "community-shop-control" ||
      Boolean(routeDemandTradeHandoff);
    if (!openedFromTradeLauncher) return;

    const landingToken = `${location.pathname}${location.search}#${hash}:${
      activeCommunityId || ""
    }`;
    if (routeHashLandingAppliedRef.current === landingToken) return;
    routeHashLandingAppliedRef.current = landingToken;

    setSectionsTouched((prev) => touchedMarketplaceSectionState(prev, "trade"));
    setSectionsOpen(focusedMarketplaceSectionState("trade"));
    scheduleMarketplaceSectionScroll("marketplace-trade-evidence", {
      force: true,
    });
    clearMarketplaceHash();
  }, [
    activeCommunityId,
    location.hash,
    location.pathname,
    location.search,
    routeDemandTradeHandoff,
    routeRepostSource,
    scheduleMarketplaceSectionScroll,
  ]);

  useEffect(() => {
    const hash = safeStr(location.hash).replace(/^#/, "");
    const hasRepostContext = Boolean(
      routeRepostSource ||
        routeRepostProductId ||
        routeRepostBlockNumber
    );
    const openedFromShopBlock =
      hash === "marketplace-paid-network-placement" &&
      hasRepostContext &&
      (routeRepostSource === "shop-diaries" ||
        routeRepostSource === "shop-control-gallery" ||
        routeRepostSource === "shop-control" ||
        routeRepostSource === "community-shop-control" ||
        Boolean(routeRepostProductId || routeRepostBlockNumber));
    if (!openedFromShopBlock) return;

    setSectionsTouched((prev) => touchedMarketplaceSectionState(prev, "tools"));
    setSectionsOpen(focusedMarketplaceSectionState("tools"));
    setActiveLinkCenterTool("repost");

    const matchedProduct =
      (routeRepostProductId
        ? visibleRepostProducts.find((product) => product.id === routeRepostProductId)
        : null) ||
      (routeRepostBlockNumber
        ? visibleRepostProducts.find(
            (product) => product.blockNumber === routeRepostBlockNumber
          )
        : null);

    if (matchedProduct) {
      const routeToken = [
        location.search,
        location.hash,
        matchedProduct.id,
        matchedProduct.blockNumber,
      ].join("|");
      if (routeRepostSelectionTokenRef.current !== routeToken) {
        routeRepostSelectionTokenRef.current = routeToken;
        setSelectedRepostProductId(matchedProduct.id);
        showNotice(
          "success",
          `Block #${matchedProduct.blockNumber || routeRepostBlockNumber || "?"} is loaded for Paid Repost.`
        );
      } else if (selectedRepostProductId !== matchedProduct.id) {
        setSelectedRepostProductId(matchedProduct.id);
      }
    }

    scrollToMarketplaceSection("marketplace-paid-network-placement");
  }, [
    location.search,
    location.hash,
    routeRepostBlockNumber,
    routeRepostProductId,
    routeRepostSource,
    scrollToMarketplaceSection,
    selectedRepostProductId,
    showNotice,
    visibleRepostProducts,
  ]);

  const profileMemberName = useMemo(() => {
    return firstPublicIdentity(
      me?.display_name,
      me?.nickname,
      me?.name,
      me?.first_name
    );
  }, [me]);

  const memberName = profileMemberName || "GSN member";

  useEffect(() => {
    if (!profileMemberName || safeStr(joinSenderName)) return;
    setJoinSenderName(profileMemberName);
  }, [profileMemberName, joinSenderName]);

  const activeCommunityName = useMemo(() => {
    return communityName(selectedCommunity);
  }, [selectedCommunity]);
  const roscaDomainFeatureMatch = useMemo(
    () =>
      communityDomainFeatureModeFromPayload(
        communityDomainPolicyPayload,
        activeCommunityId,
        "rosca_cycles"
      ),
    [activeCommunityId, communityDomainPolicyPayload]
  );
  const roscaCyclesFeatureOff = communityDomainFeatureIsOff(roscaDomainFeatureMatch);
  const roscaCyclesFeatureOffText = communityDomainFeatureOffMessage(
    "ROSCA / rotating contributions",
    roscaDomainFeatureMatch?.domainName || activeCommunityName || "this Community Domain"
  );

  const marketplaceHeroImageSrc = useMemo(() => {
    return resolveRepostAssetSrc(
      firstTruthy(
        selectedCommunity?.marketplace_image_url,
        selectedCommunity?.cover_image_url,
        selectedCommunity?.banner_url,
        selectedCommunity?.community_image_url,
        selectedCommunity?.profile_image_url,
        selectedCommunity?.image_url,
        selectedCommunity?.logo_url
      )
    );
  }, [selectedCommunity]);

  const moneyOutSupportTask = useMemo(() => {
    if (!activeCommunityId || !currentGmfnId) return null;
    const stored = readWithdrawalTask(activeCommunityId, currentGmfnId);
    const hasMoneyOutRoute =
      routeSupportFlow === "money-out" && routeFocus === "support";
    const isMoneyOutHandoff =
      safeStr(stored?.handoffMode) === "withdrawal-support";

    return hasMoneyOutRoute || isMoneyOutHandoff ? stored : null;
  }, [activeCommunityId, currentGmfnId, routeFocus, routeSupportFlow]);

  const moneyOutSupportAmountText = safeStr(moneyOutSupportTask?.amountInput);
  const moneyOutSupportGapText = safeStr(moneyOutSupportTask?.supportGap);
  const hasMoneyOutSupportTask = Boolean(moneyOutSupportTask);

  const activeJoinCommunityName = useMemo(() => {
    return baseCommunityName(selectedCommunity);
  }, [selectedCommunity]);

  const activeJoinCommunityCode = useMemo(() => {
    return communityCode(selectedCommunity);
  }, [selectedCommunity]);

  const joinRelationshipReady = useMemo(() => {
    return Boolean(safeStr(joinRelationshipType) && safeStr(joinKnownDuration));
  }, [joinRelationshipType, joinKnownDuration]);

  const joinRecipientReady = useMemo(() => {
    return Boolean(safeStr(joinRecipientName));
  }, [joinRecipientName]);

  const joinSenderDisplayName = useMemo(() => {
    return safeStr(joinSenderName);
  }, [joinSenderName]);

  const joinSenderReady = useMemo(() => {
    return Boolean(joinSenderDisplayName);
  }, [joinSenderDisplayName]);

  const joinRelationshipEvidenceKey = useMemo(() => {
    return [
      safeStr(joinRelationshipType),
      safeStr(joinKnownDuration),
      safeStr(joinRelationshipContext),
    ].join("|");
  }, [joinRelationshipType, joinKnownDuration, joinRelationshipContext]);

  const joinInviteTrustReady = useMemo(() => {
    return Boolean(
      inviteLink &&
        joinSenderReady &&
        joinRecipientReady &&
        joinRelationshipReady &&
        joinRelationshipEvidenceRecordedKey &&
        joinRelationshipEvidenceRecordedKey === joinRelationshipEvidenceKey
    );
  }, [
    inviteLink,
    joinSenderReady,
    joinRecipientReady,
    joinRelationshipReady,
    joinRelationshipEvidenceKey,
    joinRelationshipEvidenceRecordedKey,
  ]);

  const joinInviteShareReady = useMemo(() => {
    return Boolean(
      inviteLink && joinSenderReady && joinRecipientReady && joinRelationshipReady
    );
  }, [inviteLink, joinSenderReady, joinRecipientReady, joinRelationshipReady]);

  const joinRelationshipStatusText = useMemo(() => {
    if (!joinSenderReady) return "Sender needed";
    if (!joinRecipientReady) return "Name needed";
    if (!joinRelationshipReady) return "Relationship needed";
    if (creatingInviteLink) return "Preparing";
    return joinInviteShareReady ? "Ready" : "Auto";
  }, [
    creatingInviteLink,
    joinInviteShareReady,
    joinRecipientReady,
    joinRelationshipReady,
    joinSenderReady,
  ]);

  const personalizedInviteLink = useMemo(() => {
    const canonicalLink = personalizedJoinInviteUrl(inviteLink, {
      inviterName: joinSenderDisplayName,
      recipientName: joinRecipientName,
      communityCode: activeJoinCommunityCode,
      communityName: activeJoinCommunityName,
      marketplaceName: activeCommunityName,
      message: joinInviteNote,
    }) || inviteLink;
    return joinInviteSocialPreviewUrl(canonicalLink) || canonicalLink;
  }, [
    inviteLink,
    joinSenderDisplayName,
    joinRecipientName,
    activeJoinCommunityCode,
    activeJoinCommunityName,
    activeCommunityName,
    joinInviteNote,
  ]);

  const personalizedInviteMaskedLabel = useMemo(() => {
    return cleanMaskedLinkLabel(
      buildMaskedLinkLabel(personalizedInviteLink, "join", activeCommunityName)
    );
  }, [personalizedInviteLink, activeCommunityName]);

  const compactInviteLink = useMemo(() => {
    const compactLink = compactJoinInviteUrl(personalizedInviteLink) || personalizedInviteLink;
    return joinInviteSocialPreviewUrl(compactLink) || compactLink;
  }, [personalizedInviteLink]);

  const maskedMarketplaceFaceLabel = useMemo(() => {
    return cleanMaskedLinkLabel(
      buildMaskedLinkLabel(
        publicCommunityWorkspaceLink,
        "marketplace",
        activeCommunityName
      )
    );
  }, [publicCommunityWorkspaceLink, activeCommunityName]);

  const joinInviteDoorwayMessage = useMemo(() => {
    if (!compactInviteLink) return "";
    return buildGsnInviteLinkMessage({
      senderName: joinSenderDisplayName,
      senderGsnId: currentGmfnId,
      communityName: activeJoinCommunityName,
      inviteLink: compactInviteLink,
      note: joinInviteNote || "Open this invite to request access.",
    });
  }, [
    compactInviteLink,
    joinSenderDisplayName,
    currentGmfnId,
    activeJoinCommunityName,
    joinInviteNote,
  ]);

  const joinEmailSubject = useMemo(() => {
    return buildGsnEmailSubject("join", activeCommunityName);
  }, [activeCommunityName]);

  const marketplaceEmailSubject = useMemo(() => {
    return buildGsnEmailSubject("marketplace", activeCommunityName);
  }, [activeCommunityName]);

  const marketplaceEmailMessage = useMemo(() => {
    if (!publicCommunityWorkspaceLink) return "";
    return buildGsnCommunityVerifyLinkMessage({
      communityName: activeCommunityName,
      communityId: activeCommunityId ? String(activeCommunityId) : "",
      status: "Ready",
      verifyLink: publicCommunityWorkspaceLink,
    });
  }, [activeCommunityName, activeCommunityId, publicCommunityWorkspaceLink]);

  const shopEmailSubject = useMemo(() => {
    return buildGsnEmailSubject("shop", activeCommunityName);
  }, [activeCommunityName]);

  const publicShopSocialLink = useMemo(() => {
    return (
      publicShopPosterLink ||
      (publicShopOwnerId || currentGmfnId
        ? publicShopShareUrl({ gmfnId: publicShopOwnerId || currentGmfnId })
        : publicShopViewLink)
    );
  }, [currentGmfnId, publicShopOwnerId, publicShopPosterLink, publicShopViewLink]);

  const publicShopSocialPreviewLink = useMemo(() => {
    return publicShopOwnerId || currentGmfnId
      ? publicShopSocialPreviewUrl({ gmfnId: publicShopOwnerId || currentGmfnId })
      : "";
  }, [currentGmfnId, publicShopOwnerId]);

  const publicShopSocialPackage = useMemo(() => {
    if (!publicShopSocialLink) return "";
    return buildGsnPublicShopLinkMessage({
      shopName: firstPublicIdentity(publicShopRecord?.name) || "Public GSN Shop",
      ownerName: memberName,
      gsnId: publicShopOwnerId || currentGmfnId,
      communityName: activeCommunityName,
      shopLink: publicShopSocialLink,
    });
  }, [
    activeCommunityName,
    currentGmfnId,
    memberName,
    publicShopOwnerId,
    publicShopRecord?.name,
    publicShopSocialLink,
  ]);

  const poolCurrency = safeStr(moneySurface?.poolCurrency || "NGN");
  const visiblePoolAmount = safeStr(moneySurface?.poolAmount || "-");
  const visiblePoolCurrency = poolCurrency;

  const communitySettlementReady = communityPayInReady(
    moneySurface?.communitySettlement || null
  );

  const payoutReady = Boolean(
    safeStr(moneySurface?.payoutDestination?.destinationName) &&
      safeStr(moneySurface?.payoutDestination?.bankName) &&
      safeStr(moneySurface?.payoutDestination?.accountNumber)
  );

  const selectedSupporterKeys = useMemo(() => {
    return new Set(selectedSupporters.map((item) => item.key));
  }, [selectedSupporters]);

  const memberRows = useMemo(() => {
    const rows = members.map((member) => {
      const shop = getShopForMember(member, shops);
      const gmfn = getMemberGmfnId(member);
      const userId = positiveNumber(member?.user_id || member?.id);
      const visibleShopName = firstPublicIdentity(shop?.name);
      const ownerName = firstPublicIdentity(
        shop?.owner_display_name,
        shop?.owner_name,
        getMemberName(member)
      );
      const memberDisplayName = visibleShopName || getMemberName(member);
      const membershipStatus = firstTruthy(member?.membership_status, "active").toLowerCase();
      const supportKey =
        userId > 0 ? `u-${userId}` : gmfn ? `g-${gmfn.toUpperCase()}` : "";
      const shopId = positiveNumber(shop?.id);
      const shopGmfn = safeStr(shop?.gmfn_id || shop?.owner_gmfn_id || gmfn).toUpperCase();
      const shopProducts = marketplaceDirectoryProducts
        .filter((product) => {
          const productShopId = positiveNumber(product.shopId);
          const productSellerGmfn = safeStr(product.sellerGmfnId).toUpperCase();
          return (
            (shopId > 0 && productShopId === shopId) ||
            (shopGmfn && productSellerGmfn && productSellerGmfn === shopGmfn)
          );
        })
        .slice(0, 6);
      const productTitles = shopProducts
        .map((product) => firstTruthy(product.title))
        .filter(Boolean)
        .slice(0, 4);
      const productDescriptions = shopProducts
        .map((product) => firstTruthy(product.description))
        .filter(Boolean)
        .slice(0, 3);
      const demandMatchTitles = marketplaceMatchRows
        .filter((item) => {
          const matchShopId = positiveNumber(item.match?.shop_id);
          const matchShopName = firstTruthy(item.match?.shop_name).toLowerCase();
          return (
            (shopId > 0 && matchShopId === shopId) ||
            (visibleShopName && matchShopName === visibleShopName.toLowerCase())
          );
        })
        .map((item) => firstTruthy(item.request?.title, item.match?.product_title))
        .filter(Boolean)
        .slice(0, 3);
      const description = firstTruthy(shop?.description);
      const serviceSummary = firstTruthy(
        description,
        productTitles.length ? productTitles.slice(0, 2).join(" | ") : "",
        shop ? "Shop details are light; open the Public Shop to see current offers." : ""
      );
      const communityNameText = firstTruthy(
        shop?.marketplace_name,
        shop?.clan_name,
        shop?.community_name,
        activeCommunityName
      );
      const searchText = [
        memberDisplayName,
        visibleShopName,
        ownerName,
        gmfn,
        description,
        communityNameText,
        ...productTitles,
        ...productDescriptions,
        ...demandMatchTitles,
      ]
        .filter(Boolean)
        .join(" ");

      return {
        member,
        name: memberDisplayName,
        gmfnId: gmfn,
        userId,
        membershipRole: firstTruthy(
          member?.role,
          member?.membership_role,
          member?.member_role
        ),
        profileImageUrl: firstTruthy(
          member?.profile_image_url,
          member?.profile_photo_url,
          member?.avatar_url,
          member?.photo_url
        ),
        supportKey,
        ownerName,
        description,
        communityName: communityNameText,
        imageUrl: firstTruthy(
          shop?.image_url,
          shop?.photo_url,
          shop?.cover_image_url,
          shop?.banner_url,
          shop?.logo_url,
          shop?.shop_logo_url
        ),
        contactAvailable: Boolean(
          shop?.contact_ready ||
            firstTruthy(shop?.whatsapp_number, shop?.telegram_handle)
        ),
        membershipStatus,
        activeState: membershipStatus === "active" ? "Active" : "Inactive",
        chatAvailable: Boolean(
          membershipStatus === "active" &&
            gmfn &&
            (!currentGmfnId || gmfn.toUpperCase() !== currentGmfnId.toUpperCase())
        ),
        createdAt: firstTruthy(shop?.created_at),
        productCount: Math.max(shopProducts.length, positiveNumber(shop?.offer_count)),
        productTitles,
        productDescriptions,
        serviceSummary,
        searchText,
        demandMatchTitles,
        shopName: shop
          ? firstTruthy(visibleShopName, "Public shop active")
          : "Shop not visible yet",
        listingReviewRequired: Boolean(shop?.listing_review_required),
        listingReviewDueAt: firstTruthy(shop?.listing_review_due_at),
        listingReviewStatus: firstTruthy(shop?.listing_review_status),
        listingExpiryEnforced: Boolean(shop?.listing_expiry_enforced),
        shopTo:
          shop && gmfn
            ? publicShopSharePath({
                gmfnId: gmfn,
                clanId: activeCommunityId || undefined,
              })
            : "",
      };
    });

    rows.sort((a, b) => a.name.localeCompare(b.name));
    return rows;
  }, [
    activeCommunityId,
    activeCommunityName,
    currentGmfnId,
    marketplaceDirectoryProducts,
    marketplaceMatchRows,
    members,
    shops,
  ]);

  const currentUserId = positiveNumber(
    firstDefined(me?.id, me?.user_id, me?.account_id)
  );

  const protectedTradeCounterpartOptions = useMemo(() => {
    return memberRows
      .filter((row) => positiveNumber(row.userId) > 0)
      .filter((row) => !currentUserId || row.userId !== currentUserId)
      .slice(0, 24);
  }, [currentUserId, memberRows]);

  const recentProtectedTrades = useMemo(() => {
    return protectedTrades.slice(0, isCompact ? 3 : 5);
  }, [isCompact, protectedTrades]);

  const selectedProtectedTradeNumericId = useMemo(() => {
    return (
      positiveNumber(selectedProtectedTradeId) ||
      positiveNumber(recentProtectedTrades[0]?.id)
    );
  }, [recentProtectedTrades, selectedProtectedTradeId]);

  const selectedProtectedTrade = useMemo(() => {
    const selectedId = selectedProtectedTradeNumericId;
    const summaryTrade =
      protectedTrades.find((trade) => positiveNumber(trade.id) === selectedId) ||
      recentProtectedTrades[0] ||
      null;
    const detailMatches =
      selectedProtectedTradeDetail &&
      positiveNumber(selectedProtectedTradeDetail.id) ===
        positiveNumber(summaryTrade?.id || selectedId);

    return detailMatches
      ? selectedProtectedTradeDetail
      : summaryTrade;
  }, [
    protectedTrades,
    recentProtectedTrades,
    selectedProtectedTradeDetail,
    selectedProtectedTradeNumericId,
  ]);

  const selectedProtectedTradeEvents = useMemo(() => {
    return Array.isArray(selectedProtectedTrade?.events)
      ? selectedProtectedTrade.events || []
      : [];
  }, [selectedProtectedTrade]);

  const recentProtectedTradeEvents = useMemo(() => {
    return selectedProtectedTradeEvents.slice(-4).reverse();
  }, [selectedProtectedTradeEvents]);

  const selectedProtectedTradeHasDetail =
    Boolean(selectedProtectedTrade?.id) &&
    positiveNumber(selectedProtectedTradeDetail?.id) ===
      positiveNumber(selectedProtectedTrade?.id);
  const selectedProtectedTradeUserSide = protectedTradeUserSide(
    selectedProtectedTrade,
    currentUserId
  );
  const selectedProtectedTradeOutcomeActions = protectedTradeOutcomeActions(
    selectedProtectedTradeUserSide,
    selectedProtectedTrade
  );
  const showProtectedTradeCreateForm =
    !recentProtectedTrades.length || protectedTradeCreateOpen;

  useEffect(() => {
    const tradeId = selectedProtectedTradeNumericId;
    if (!tradeId) {
      setSelectedProtectedTradeDetail(null);
      setLoadingProtectedTradeDetail(false);
      return;
    }

    let cancelled = false;
    setLoadingProtectedTradeDetail(true);
    getProtectedTrade(tradeId)
      .then((detail) => {
        if (cancelled) return;
        setSelectedProtectedTradeDetail(detail);
        setProtectedTrades((prev) =>
          prev.map((trade) =>
            positiveNumber(trade.id) === tradeId ? { ...trade, ...detail } : trade
          )
        );
      })
      .catch(() => {
        if (!cancelled) {
          setSelectedProtectedTradeDetail(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingProtectedTradeDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedProtectedTradeNumericId]);

  const selectedProtectedTradeEventOption =
    PROTECTED_TRADE_EVENT_OPTIONS.find(
      (option) => option.value === protectedTradeEventType
    ) || PROTECTED_TRADE_EVENT_OPTIONS[0];

  const protectedTradeEvidencePaperText = useMemo(() => {
    if (!selectedProtectedTrade) return "";
    return buildProtectedTradeEvidencePaperText({
      trade: selectedProtectedTrade,
      community: selectedCommunity,
      communityLabel: activeCommunityName,
      generatedAt: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
      actionPath: routeWithCommunity(APP_ROUTES.MARKETPLACE, activeCommunityId),
    });
  }, [
    activeCommunityId,
    activeCommunityName,
    selectedCommunity,
    selectedProtectedTrade,
  ]);

  useEffect(() => {
    if (selectedProtectedTradeId) {
      const stillAvailable = protectedTrades.some(
        (trade) => positiveNumber(trade.id) === positiveNumber(selectedProtectedTradeId)
      );
      if (stillAvailable) return;
    }

    const firstId = positiveNumber(protectedTrades[0]?.id);
    setSelectedProtectedTradeId(firstId ? String(firstId) : "");
  }, [protectedTrades, selectedProtectedTradeId]);

  useEffect(() => {
    if (!routeProtectedTradeId) return;
    const routeTradeAvailable = protectedTrades.some(
      (trade) => positiveNumber(trade.id) === routeProtectedTradeId
    );
    if (!routeTradeAvailable) return;
    setSelectedProtectedTradeId(String(routeProtectedTradeId));
    setProtectedTradeCreateOpen(false);
    if (routeProtectedTradeFocus === "tracking") {
      setProtectedTradeEventType("evidence.attached");
    }
  }, [protectedTrades, routeProtectedTradeFocus, routeProtectedTradeId]);

  const roscaSelectableMembers = useMemo(() => {
    return memberRows
      .filter((row) => positiveNumber(row.userId) > 0)
      .map((row) => ({
        userId: positiveNumber(row.userId),
        name: row.name,
        gmfnId: row.gmfnId,
        role: safeStr(row.member?.role || "member"),
      }));
  }, [memberRows]);

  const selectedRoscaMemberSet = useMemo(() => {
    return new Set(selectedRoscaMemberIds);
  }, [selectedRoscaMemberIds]);

  const selectedRoscaMembers = useMemo(() => {
    return roscaSelectableMembers.filter((row) =>
      selectedRoscaMemberSet.has(row.userId)
    );
  }, [roscaSelectableMembers, selectedRoscaMemberSet]);

  useEffect(() => {
    const availableIds = new Set(roscaSelectableMembers.map((row) => row.userId));
    setSelectedRoscaMemberIds((prev) =>
      prev.filter((userId) => availableIds.has(userId))
    );
  }, [roscaSelectableMembers]);

  async function refreshProtectedTrades() {
    if (!activeCommunityId) return;
    setLoadingProtectedTrades(true);
    try {
      const rows = await listProtectedTrades({ limit: 30 });
      const visibleRows = rows
        .filter((item) => {
          const tradeClanId = Number(item?.clan_id || 0);
          return tradeClanId <= 0 || tradeClanId === activeCommunityId;
        })
        .slice(0, 8);
      const detailTradeId =
        positiveNumber(selectedProtectedTradeId) ||
        positiveNumber(visibleRows[0]?.id);
      let selectedDetail: ProtectedTradeRecord | null = null;
      if (detailTradeId) {
        try {
          selectedDetail = await getProtectedTrade(detailTradeId);
          setSelectedProtectedTradeDetail(selectedDetail);
        } catch {
          setSelectedProtectedTradeDetail(null);
        }
      } else {
        setSelectedProtectedTradeDetail(null);
      }
      setProtectedTrades(
        visibleRows.map((item) =>
          selectedDetail && positiveNumber(item.id) === detailTradeId
            ? { ...item, ...selectedDetail }
            : item
        )
      );
      showNotice("success", "Trade Records refreshed.");
    } catch (err: any) {
      showNotice(
        "error",
        marketplaceErrorMessage(
          err,
          "Trade Records could not load."
        )
      );
    } finally {
      setLoadingProtectedTrades(false);
    }
  }

  async function handleCreateProtectedTrade(
    event?: React.SyntheticEvent<HTMLElement>
  ) {
    consumeMarketplaceButtonEvent(event);

    if (!activeCommunityId) {
      showNotice("error", "Choose a community before issuing a Trade Record.");
      return;
    }

    const sourceDemandId = positiveNumber(protectedTradeDraft.sourceDemandId);
    const sourceProductId = positiveNumber(protectedTradeDraft.sourceMatchProductId);
    const sourceShopId = positiveNumber(protectedTradeDraft.sourceMatchShopId);
    const hasDemandSupplyHandoff = Boolean(sourceDemandId && sourceProductId && sourceShopId);
    const counterpartUserId = positiveNumber(
      protectedTradeDraft.counterpartUserId
    );
    if (!counterpartUserId && !hasDemandSupplyHandoff) {
      showNotice("error", "Choose the buyer on the other side.");
      return;
    }

    const itemTitle = safeStr(protectedTradeDraft.itemTitle);
    if (!itemTitle) {
      showNotice("error", "Name the goods or service before recording trade.");
      return;
    }

    const termsSummary = safeStr(protectedTradeDraft.termsSummary);
    if (!termsSummary) {
      showNotice(
        "error",
        "Write the basic terms first so the record has useful evidence."
      );
      return;
    }

    setCreatingProtectedTrade(true);
    try {
      const created = await createProtectedTrade({
        clan_id: activeCommunityId,
        participant_role: "seller",
        seller_user_id: undefined,
        buyer_user_id: hasDemandSupplyHandoff ? undefined : counterpartUserId,
        shop_id: hasDemandSupplyHandoff ? sourceShopId : undefined,
        product_id: hasDemandSupplyHandoff ? sourceProductId : undefined,
        source_demand_id: hasDemandSupplyHandoff ? sourceDemandId : undefined,
        source_match_product_id: hasDemandSupplyHandoff ? sourceProductId : undefined,
        source_match_shop_id: hasDemandSupplyHandoff ? sourceShopId : undefined,
        source_match_reason_codes: hasDemandSupplyHandoff ? protectedTradeDraft.sourceMatchReasonCodes || [] : undefined,
        item_title: itemTitle,
        terms_summary: termsSummary,
        amount: safeStr(protectedTradeDraft.amount) || undefined,
        currency: safeStr(protectedTradeDraft.currency || "NGN").toUpperCase(),
        meta: {
          source: hasDemandSupplyHandoff ? "demand_supply_match" : "marketplace_trusted_trade_lane",
          community_name: communityName(selectedCommunity),
          minimum_trade_packet: {
            trade_context: "gsn_gsn",
            evidence_packet_note: safeStr(protectedTradeDraft.evidencePacketNote) || null,
            conversation_system_of_record: "gsn_marketplace_or_parties",
            gsn_record_scope: "minimum_structured_evidence_packet",
            evidence_slots: {
              invoice_product_agreement_courier_payment: Boolean(
                safeStr(protectedTradeDraft.evidencePacketNote)
              ),
            },
            privacy_boundary:
              "Record only the final evidence references needed for judgement. Keep unnecessary private chat, addresses, bank details, and third-party details outside this record.",
          },
          boundary:
            "Non-custodial record only. Not escrow, not automatic payout, not a delivery guarantee.",
          minimum_trade_packet_enabled: true,
          not_escrow: true,
          not_money_custody: true,
          not_payout: true,
          not_bank_confirmation: true,
          not_delivery_guarantee: true,
          not_release_authority: true,
          not_recommendation: hasDemandSupplyHandoff ? true : undefined,
          not_endorsement: hasDemandSupplyHandoff ? true : undefined,
          not_payment_proof: hasDemandSupplyHandoff ? true : undefined,
        },
      });

      setProtectedTrades((prev) => [created, ...prev].slice(0, 8));
      if (positiveNumber(created?.id)) {
        setSelectedProtectedTradeId(String(positiveNumber(created.id)));
      }
      setProtectedTradeCreateOpen(false);
      setProtectedTradeDraft((prev) => ({
        ...prev,
        itemTitle: "",
        amount: "",
        termsSummary: "",
        evidencePacketNote: "",
        sourceDemandId: "",
        sourceMatchProductId: "",
        sourceMatchShopId: "",
        sourceMatchReasonCodes: [],
        sourceMatchLabel: "",
      }));
      showNotice("success", "Trade Record issued.");
    } catch (err: any) {
      showNotice(
        "error",
        marketplaceErrorMessage(
          err,
          "Trade Record could not be issued."
        )
      );
    } finally {
      setCreatingProtectedTrade(false);
    }
  }

  async function handleConfirmProtectedTradeOutcome(
    event: React.SyntheticEvent<HTMLElement> | undefined,
    outcome: ProtectedTradeOutcomeAction
  ) {
    consumeMarketplaceButtonEvent(event);
    if (outcome.disabled) return;

    const tradeId = positiveNumber(selectedProtectedTrade?.id);
    if (!tradeId) {
      showNotice("error", "Start or choose a trade record first.");
      return;
    }

    setRecordingProtectedTradeOutcome(outcome.key);
    try {
      await addProtectedTradeEvent(tradeId, {
        event_type: outcome.eventType,
        note: outcome.note,
        meta: {
          source: "marketplace_trade_outcome_panel",
          outcome_key: outcome.key,
          user_side: selectedProtectedTradeUserSide,
          trade_code: selectedProtectedTrade?.trade_code || null,
          not_star_rating: true,
          not_person_review: true,
          trust_event_backed: true,
          boundary:
            "Outcome evidence only. Not a public review, not a personal label, not escrow, not automatic payout, not a bank guarantee, not a delivery guarantee.",
        },
      });

      const rows = await listProtectedTrades({ limit: 30 });
      const detail = await getProtectedTrade(tradeId);
      setSelectedProtectedTradeDetail(detail);
      setProtectedTrades(
        rows
          .filter((item) => {
            const tradeClanId = Number(item?.clan_id || 0);
            return tradeClanId <= 0 || tradeClanId === activeCommunityId;
          })
          .map((item) =>
            positiveNumber(item.id) === tradeId ? { ...item, ...detail } : item
          )
          .slice(0, 8)
      );
      showNotice("success", outcome.success);
    } catch (err: any) {
      showNotice(
        "error",
        marketplaceErrorMessage(err, "Trade outcome could not be recorded.")
      );
    } finally {
      setRecordingProtectedTradeOutcome(null);
    }
  }

  async function handleRecordProtectedTradeEvent(
    event?: React.SyntheticEvent<HTMLElement>
  ) {
    consumeMarketplaceButtonEvent(event);

    const tradeId = positiveNumber(selectedProtectedTrade?.id);
    if (!tradeId) {
      showNotice("error", "Choose a Trade Record first.");
      return;
    }

    const note = safeStr(protectedTradeEventNote);
    if (!note) {
      showNotice(
        "error",
        "Add a short note so this trade update is useful evidence."
      );
      return;
    }

    setRecordingProtectedTradeEvent(true);
    try {
      await addProtectedTradeEvent(tradeId, {
        event_type: protectedTradeEventType,
        note,
        meta: {
          source: "marketplace_trusted_trade_lane",
          trade_code: selectedProtectedTrade?.trade_code || null,
          boundary:
            "Evidence update only. Not escrow, not automatic payout, not a bank guarantee, not a delivery guarantee.",
        },
      });

      const rows = await listProtectedTrades({ limit: 30 });
      const detail = await getProtectedTrade(tradeId);
      setSelectedProtectedTradeDetail(detail);
      setProtectedTrades(
        rows
          .filter((item) => {
            const tradeClanId = Number(item?.clan_id || 0);
            return tradeClanId <= 0 || tradeClanId === activeCommunityId;
          })
          .map((item) =>
            positiveNumber(item.id) === tradeId ? { ...item, ...detail } : item
          )
          .slice(0, 8)
      );
      setProtectedTradeEventNote("");
      showNotice("success", "Trade Record update saved.");
    } catch (err: any) {
      showNotice(
        "error",
        marketplaceErrorMessage(
          err,
          "Trade Record update could not be saved."
        )
      );
    } finally {
      setRecordingProtectedTradeEvent(false);
    }
  }

  const activeLoanCount = useMemo(() => {
    return loans.filter((item) => {
      const status = safeStr(item?.status).toLowerCase();
      return !FINAL_LOAN_STATUSES.has(status);
    }).length;
  }, [loans]);
  const localOwingTotal = useMemo(() => {
    return loans.reduce((sum, item) => {
      const status = safeStr(item?.status).toLowerCase();
      if (FINAL_LOAN_STATUSES.has(status)) return sum;

      const role = safeStr(item?.role).toLowerCase();
      if (role.includes("support") || role.includes("guarant")) return sum;
      const isBorrowerSide =
        role.includes("borrow") ||
        role.includes("request") ||
        role.includes("applicant") ||
        !safeStr(item?.guarantor_name);

      return isBorrowerSide ? sum + moneyNumber(item?.amount) : sum;
    }, 0);
  }, [loans]);
  const localPoolBalance = moneyNumber(moneySurface?.poolAmount);
  const localLockedGuaranteeTotal = moneyNumber(
    moneySurface?.guarantorExposure?.totalLocked
  );
  const currentGuaranteeEarningAmount = moneyNumber(
    firstDefined(
      (moneySurface?.guarantorExposure as any)?.currentEarning,
      (moneySurface?.guarantorExposure as any)?.current_earning,
      (moneySurface?.guarantorExposure as any)?.pendingEarning,
      (moneySurface?.guarantorExposure as any)?.pending_earning,
      (moneySurface?.guarantorExposure as any)?.activeEarning,
      (moneySurface?.guarantorExposure as any)?.active_earning,
      (moneySurface?.guarantorExposure as any)?.currentGuaranteeEarning,
      (moneySurface?.guarantorExposure as any)?.current_guarantee_earning,
      (moneySurface?.guarantorExposure as any)?.expectedEarning,
      (moneySurface?.guarantorExposure as any)?.expected_earning,
      (moneySurface as any)?.currentGuaranteeEarning,
      (moneySurface as any)?.current_guarantee_earning,
      (moneySurface as any)?.pendingGuaranteeEarning,
      (moneySurface as any)?.pending_guarantee_earning
    )
  );
  const currentGuaranteeEarningText =
    currentGuaranteeEarningAmount > 0
      ? financeText(currentGuaranteeEarningAmount, visiblePoolCurrency)
      : "Not shown yet";
  const localNetPosition =
    localPoolBalance - localOwingTotal - localLockedGuaranteeTotal;
  const marketplaceCciDisplay = marketplaceCciLabel(
    selectedCommunity,
    marketplaceTrust,
    me,
    trustSlip
  );
  const localFinanceStandingTone =
    localNetPosition > 0
      ? "Positive"
      : localNetPosition < 0
      ? "Owing"
      : "Balanced";

  useEffect(() => {
    const handoff = routeDemandTradeHandoff;
    if (!handoff) return;
    if (!sectionsOpen.trade || !showProtectedTradeCreateForm) return;

    const token = `${handoff.demandId}:${handoff.productId}:${handoff.shopId}:${activeCommunityId || ""}`;
    if (demandTradeHandoffAppliedRef.current === token) return;
    demandTradeHandoffAppliedRef.current = token;

    let alive = true;

    getDemandSupplyTradeHandoff(handoff.demandId, handoff.productId, {
      shop_id: handoff.shopId,
    })
      .then((serverHandoff: DemandSupplyTradeHandoffResponse) => {
        if (!alive) return;
        const itemTitle = safeStr(serverHandoff.item_title || serverHandoff.product_title);
        const reasonCodes = Array.isArray(serverHandoff.reason_codes)
          ? serverHandoff.reason_codes.map((item) => safeStr(item).toUpperCase()).filter(Boolean)
          : handoff.reasonCodes;
        setProtectedTradeDraft((prev) => ({
          ...prev,
          role: "seller",
          counterpartUserId: "",
          itemTitle: itemTitle || prev.itemTitle,
          currency: safeStr(prev.currency || "NGN").toUpperCase(),
          sourceDemandId: String(serverHandoff.demand_id || handoff.demandId),
          sourceMatchProductId: String(serverHandoff.product_id || handoff.productId),
          sourceMatchShopId: String(serverHandoff.shop_id || handoff.shopId),
          sourceMatchReasonCodes: reasonCodes,
          sourceMatchLabel: `${safeStr(serverHandoff.shop_name) || "Matched shop"} - provider resolved by GSN`,
        }));
        showNotice("success", "The DemandBox agreement is ready for the seller to issue as a Trade Record.");
      })
      .catch((err: any) => {
        if (!alive) return;
        setProtectedTradeDraft((prev) => ({
          ...prev,
          sourceDemandId: "",
          sourceMatchProductId: "",
          sourceMatchShopId: "",
          sourceMatchReasonCodes: [],
          sourceMatchLabel: "",
        }));
        showNotice(
          "error",
          marketplaceErrorMessage(err, "DemandBox match could not prepare the Trade Record.")
        );
      });

    return () => {
      alive = false;
    };
  }, [activeCommunityId, routeDemandTradeHandoff, sectionsOpen.trade, showNotice, showProtectedTradeCreateForm]);
  const currentMemberRole = useMemo(() => {
    const currentUserId = positiveNumber(me?.id || me?.user_id);
    const currentGmfn = safeStr(currentGmfnId).toUpperCase();
    const currentMember = members.find((member) => {
      const memberUserId = positiveNumber(member?.user_id || member?.id);
      const memberGmfn = safeStr(member?.gmfn_id).toUpperCase();

      if (currentUserId > 0 && memberUserId === currentUserId) return true;
      return Boolean(currentGmfn && memberGmfn && currentGmfn === memberGmfn);
    });

    return safeStr(
      firstDefined(
        currentMember?.role,
        selectedCommunity?.membership_role,
        selectedCommunity?.member_role,
        selectedCommunity?.role
      )
    ).toLowerCase();
  }, [currentGmfnId, me, members, selectedCommunity]);

  const canManageMarketplaceLinks = Boolean(
    activeCommunityId &&
      (currentMemberRole ||
        positiveNumber(me?.id) ||
        safeStr(me?.gmfn_id) ||
        safeStr(me?.role).toLowerCase() === "admin")
  );
  const moneyRailManagerRoles = ["admin", "owner", "founder", "creator"];
  const isMarketplaceNoticeOfficer = Boolean(
    moneyRailManagerRoles.includes(safeStr(me?.role).toLowerCase()) ||
      moneyRailManagerRoles.includes(currentMemberRole)
  );
  const activeNoticePostingPolicy = normalizeNoticePostingPolicy(
    firstTruthy(marketplaceNoticePostingPolicy, selectedCommunity?.notice_posting_policy)
  );
  const canPostMarketplaceNotice = Boolean(
    activeCommunityId &&
      (activeNoticePostingPolicy === "members" || isMarketplaceNoticeOfficer)
  );

  useEffect(() => {
    const hash = safeStr(location.hash).replace(/^#/, "");
    if (hash !== "marketplace-official-board") return;
    const landingToken = `${location.pathname}${location.search}#${hash}:${
      activeCommunityId || ""
    }`;
    if (routeHashLandingAppliedRef.current === landingToken) return;
    routeHashLandingAppliedRef.current = landingToken;

    setSectionsTouched((prev) => touchedMarketplaceSectionState(prev, "board"));
    setSectionsOpen(focusedMarketplaceSectionState("board"));

    if (routeAskMarketPulse && canPostMarketplaceNotice) {
      setMarketplaceNoticeModalMode("market_need_pulse");
      setMarketplaceNoticeModalOpen(true);
    }

    scheduleMarketplaceSectionScroll("marketplace-official-board", {
      force: true,
    });
    clearMarketplaceHash();
  }, [
    location.hash,
    location.pathname,
    location.search,
    activeCommunityId,
    canPostMarketplaceNotice,
    routeAskMarketPulse,
    scheduleMarketplaceSectionScroll,
  ]);
  const canManageMarketplaceNoticeSettings = Boolean(
    activeCommunityId && isMarketplaceNoticeOfficer
  );
  const canManagePayInAccount = Boolean(
    activeCommunityId &&
      (moneyRailManagerRoles.includes(safeStr(me?.role).toLowerCase()) ||
        moneyRailManagerRoles.includes(currentMemberRole))
  );
  const marketplaceJoinLinkMissingMessage = canManageMarketplaceLinks
    ? "GSN is preparing the reusable join link. Try again in a moment."
    : "Join links are available to active members after community selection.";
  const marketplaceJoinLinkGuidance = canManageMarketplaceLinks
    ? "Add the invite names and relationship evidence. GSN will prepare the reusable join link automatically."
    : "Select an active community first. Every join request still goes through community review.";
  const marketplaceJoinPreviewPendingMessage = canManageMarketplaceLinks
    ? "The join message preview appears after GSN prepares the reusable link."
    : "The invite message appears after the community is selected.";
  const marketplaceJoinRefreshBlockedMessage =
    "Select an active community before preparing a join link. Every request still goes through community review.";

  function updatePayInAccountDraft<K extends keyof PayInAccountDraft>(
    key: K,
    value: PayInAccountDraft[K]
  ) {
    setPayInAccountDraft((prev) => ({
      ...prev,
      [key]: value,
    }));
  }

  async function savePayInAccount() {
    if (!activeCommunityId || !canManagePayInAccount) {
      setNotice({
        tone: "error",
        text: "Only a community admin can save the pay-in account.",
      });
      return;
    }

    setSavingPayInAccount(true);
    try {
      const saved = await saveCommunityPayInSettlement({
        clanId: activeCommunityId,
        accountName: payInAccountDraft.accountName,
        bankName: payInAccountDraft.bankName,
        accountNumber: payInAccountDraft.accountNumber,
        sortCode: payInAccountDraft.sortCode,
        country: payInAccountDraft.country,
        currency: payInAccountDraft.currency,
        note: payInAccountDraft.note,
      });

      const refreshed = await getCommunityMoneySurface(
        activeCommunityId,
        currentGmfnId,
        firstTruthy(saved?.currency, moneySurface?.poolCurrency, "GBP")
      ).catch(() => null);

      if (refreshed) {
        setMoneySurface(refreshed);
      } else if (saved) {
        setMoneySurface((prev) =>
          prev
            ? {
                ...prev,
                communitySettlement: saved,
                depositRoute: prev.depositRoute
                  ? { ...prev.depositRoute, settlement: saved }
                  : prev.depositRoute,
              }
            : prev
        );
      }

      setPayInEditorOpen(false);
      setNotice({
        tone: "success",
        text: "Pay-in account saved for this marketplace.",
      });
    } catch {
      setNotice({
        tone: "error",
        text: "Pay-in account could not be saved.",
      });
    } finally {
      setSavingPayInAccount(false);
    }
  }

  const marketplaceTrustDisplay = marketplaceTrustLabel(
    selectedCommunity,
    marketplaceTrust,
    me,
    trustSlip
  );
  const marketplaceTrustEvidenceLabel =
    marketplaceTrustEventCount(marketplaceTrust, me, trustSlip);
  const communityPackageByCode = useMemo(() => {
    const map = new Map<string, CommunityPackageStatusItem>();
    communityPackageItems.forEach((item) => {
      const code = firstTruthy(item?.package_code);
      if (code) map.set(code, item);
    });
    return map;
  }, [communityPackageItems]);
  const roscaPackage = communityPackageByCode.get("rosca_cycle") || null;
  const roscaYearlyActive =
    positiveNumber(roscaPackage?.active_remaining) > 0;
  const latestRoscaPackagePayment =
    createdRoscaPackageInstruction || roscaPackage?.latest_payment || null;
  const latestRoscaCycle = useMemo(() => {
    if (!roscaCycles.length) return null;
    return roscaCycles[roscaCycles.length - 1] || null;
  }, [roscaCycles]);
  const nextRoscaPayoutRound = useMemo(() => {
    const rounds = Array.isArray(latestRoscaCycle?.rounds)
      ? latestRoscaCycle.rounds
      : [];
    return (
      rounds.find((round) => round?.ready_for_payout && !round?.payout_recorded) ||
      null
    );
  }, [latestRoscaCycle]);
  const hasMarketplaceMoneySupportContext =
    hasMoneyOutSupportTask ||
    activeLoanCount > 0 ||
    Boolean(nextRoscaPayoutRound) ||
    roscaYearlyActive ||
    localNetPosition < 0;
  function openMarketplaceSection(
    event: React.SyntheticEvent<HTMLElement> | undefined,
    key: keyof SectionState,
    sectionId: string
  ) {
    if (activeCommunityId) {
      sectionsUserTouchedCommunityRef.current = activeCommunityId;
    }
    consumeMarketplaceButtonEvent(event);
    setSectionsTouched((prev) => touchedMarketplaceSectionState(prev, key));
    setSectionsOpen(focusedMarketplaceSectionState(key));
    if (key === "support") {
      setSupportDeskMode("choices");
    }
    clearStaleMarketplaceHash(sectionId);
    scheduleMarketplaceSectionScroll(sectionId);
  }

  function openMarketplaceWisdomLens(
    event: React.SyntheticEvent<HTMLElement> | undefined
  ) {
    if (marketplaceWisdomPublicId && activeCommunityId) {
      void recordMarketWisdomExposure({
        public_id: marketplaceWisdomPublicId,
        action: "acted_on",
        clan_id: activeCommunityId,
        outcome_signal: `marketplace_lens_${marketplaceWisdomAction.key || marketplaceWisdomAction.intent}`,
      }).catch(() => null);
    }

    if (marketplaceWisdomAction.intent) {
      openMarketplaceCta(event, marketplaceWisdomAction.intent);
      return;
    }

    if (!marketplaceWisdomAction.key) {
      showNotice("error", "This marketplace action is not ready yet.");
      return;
    }

    openMarketplaceSection(
      event,
      marketplaceWisdomAction.key,
      marketplaceWisdomAction.sectionId
    );
  }

  async function createRoscaYearlyInstruction() {
    if (!activeCommunityId) {
      showNotice("error", "Select a community first.");
      return;
    }
    if (roscaCyclesFeatureOff) {
      showNotice("error", roscaCyclesFeatureOffText);
      return;
    }
    if (creatingRoscaPackage) {
      showNotice("error", "ROSCA yearly payment request is already running.");
      return;
    }

    setCreatingRoscaPackage(true);
    try {
      const result = await createCommunityPackagePaymentInstruction({
        clan_id: activeCommunityId,
        package_code: "rosca_cycle",
        quantity_total: 1,
        currency: "GBP",
      });

      setCreatedRoscaPackageInstruction(result as ExpectedPaymentRecord);
      await loadPage();
      const reference = firstTruthy(result?.reference_display, result?.reference);
      if (reference) {
        await safeCopy(reference);
      }
      showNotice(
        "success",
        reference
          ? "ROSCA yearly payment request created. Reference copied."
          : "ROSCA yearly payment request created. Copy the reference from the payment record."
      );
    } catch (err: any) {
      showNotice(
        "error",
        marketplaceErrorMessage(
          err,
          "ROSCA yearly payment request could not be created."
        )
      );
    } finally {
      setCreatingRoscaPackage(false);
    }
  }

  async function startMarketplaceRoscaCycle() {
    const amount = Number(roscaContributionAmount || 0);
    const interval = Number(roscaIntervalDays || 30);
    if (!activeCommunityId) {
      showNotice("error", "Select a community first.");
      return;
    }
    if (roscaCyclesFeatureOff) {
      showNotice("error", roscaCyclesFeatureOffText);
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      showNotice("error", "Enter a ROSCA contribution amount above zero.");
      return;
    }
    if (selectedRoscaMemberIds.length < 2) {
      showNotice(
        "error",
        "Choose at least two members for this ROSCA cycle. Do not start it for the whole community by accident."
      );
      return;
    }

    setStartingRoscaCycle(true);
    try {
      const result = await createRoscaCycle({
        clan_id: activeCommunityId,
        title: safeStr(roscaTitle) || "Community ROSCA cycle",
        contribution_amount: amount.toFixed(2),
        currency: safeStr(roscaCurrency).toUpperCase() || "GBP",
        interval_days:
          Number.isFinite(interval) && interval > 0 ? Math.floor(interval) : 30,
        member_user_ids: selectedRoscaMemberIds,
        note: "Started from Marketplace ROSCA desk.",
      });

      await loadPage();
      showNotice(
        "success",
        firstTruthy(
          result?.message,
          "ROSCA cycle started. Member contribution references are ready."
        )
      );
    } catch (err: any) {
      showNotice(
        "error",
        marketplaceErrorMessage(err, "ROSCA cycle could not be started.")
      );
    } finally {
      setStartingRoscaCycle(false);
    }
  }

  async function recordMarketplaceRoscaPayout(
    cycleId: string,
    roundNumber: number
  ) {
    if (!activeCommunityId || !cycleId || !roundNumber) {
      showNotice("error", "ROSCA payout status is not ready yet.");
      return;
    }

    const busyKey = `${cycleId}:${roundNumber}`;
    setRecordingRoscaPayoutKey(busyKey);
    try {
      const result = await recordRoscaCyclePayout({
        clan_id: activeCommunityId,
        cycle_id: cycleId,
        round_number: roundNumber,
        note: "Recorded from Marketplace after confirmed contributions.",
      });

      await loadPage();
      showNotice(
        "success",
        firstTruthy(
          result?.message,
          "ROSCA payout recorded. GSN did not execute an external payout."
        )
      );
    } catch (err: any) {
      showNotice(
        "error",
        marketplaceErrorMessage(err, "ROSCA payout could not be recorded.")
      );
    } finally {
      setRecordingRoscaPayoutKey(null);
    }
  }

  const handleCreateInviteLink = useCallback(async (opts?: {
    quiet?: boolean;
    force?: boolean;
  }): Promise<boolean> => {
    const quiet = Boolean(opts?.quiet);

    if (!opts?.force && joinInviteTrustReady) {
      if (!quiet) showNotice("success", "Reusable join link is ready.");
      return true;
    }

    if (!activeCommunityId) {
      if (!quiet) showNotice("error", "Select a community first.");
      return false;
    }

    if (creatingInviteLink) {
      if (!quiet) showNotice("error", "Join link preparation is already running.");
      return false;
    }

    if (!canManageMarketplaceLinks) {
      if (!quiet) showNotice("error", marketplaceJoinRefreshBlockedMessage);
      return false;
    }

    if (!safeStr(joinSenderDisplayName)) {
      if (!quiet) showNotice("error", "Add your sender name before preparing the join link.");
      return false;
    }

    if (!safeStr(joinRecipientName)) {
      if (!quiet) showNotice("error", "Add the receiver name before preparing the join link.");
      return false;
    }

    const relationshipType = safeStr(joinRelationshipType);
    const knownDuration = safeStr(joinKnownDuration);

    if (!relationshipType || !knownDuration) {
      if (!quiet) {
        showNotice(
          "error",
          "Add how you know this person and how long you have known them before preparing the join link."
        );
      }
      return false;
    }

    setCreatingInviteLink(true);

    try {
      const relationshipEvidence: ClanInviteRelationshipEvidencePayload = {
        evidence_source: "marketplace_join_invite",
        invitation_context: "existing_community_join_invite",
        relationship_type: relationshipType,
        known_duration: knownDuration,
        confidence_level: "declared_by_inviter",
        relationship_context: safeStr(joinRelationshipContext) || null,
      };
      const inviteRes = await createClanInvite(activeCommunityId, {
        relationship_evidence: relationshipEvidence,
      });
      const nextInviteLink = getInviteUrl(inviteRes);

      if (!nextInviteLink) {
        showNotice("error", "Invite link is not ready yet.");
        return false;
      }

      setInviteLink(nextInviteLink);
      setJoinRelationshipEvidenceRecordedKey(joinRelationshipEvidenceKey);
      const retiredCount = Number(inviteRes?.retired_live_invites || 0);
      if (!quiet) {
        showNotice(
          "success",
          retiredCount > 0
            ? "Reusable join invite prepared. The old live link stays harmless; copy this one from here."
            : "Reusable join invite prepared. Copy it from here."
        );
      }
      return true;
    } catch (err: any) {
      showNotice(
        "error",
        marketplaceErrorMessage(
          err,
          "GSN could not prepare the join link yet. Please try again."
        )
      );
      return false;
    } finally {
      setCreatingInviteLink(false);
    }
  }, [
    activeCommunityId,
    canManageMarketplaceLinks,
    creatingInviteLink,
    joinInviteTrustReady,
    joinKnownDuration,
    joinRecipientName,
    joinRelationshipContext,
    joinRelationshipEvidenceKey,
    joinRelationshipType,
    joinSenderDisplayName,
    marketplaceJoinRefreshBlockedMessage,
    showNotice,
  ]);

  useEffect(() => {
    if (!activeCommunityId) return;

    const draftKey = joinInviteDraftStorageKey(activeCommunityId);
    if (joinInviteDraftRestoredKeyRef.current === draftKey) return;

    joinInviteDraftRestoredKeyRef.current = draftKey;
    const draft = readLocalJSON<{
      senderName?: string;
      recipientName?: string;
      inviteNote?: string;
      relationshipType?: string;
      knownDuration?: string;
      relationshipContext?: string;
    } | null>(draftKey, null);

    if (!draft) return;

    const hasDraftValue = [
      draft.senderName,
      draft.recipientName,
      draft.inviteNote,
      draft.relationshipType,
      draft.knownDuration,
      draft.relationshipContext,
    ].some((value) => safeStr(value));

    if (!hasDraftValue) return;

    if (!safeStr(joinSenderName)) setJoinSenderName(safeStr(draft.senderName));
    if (!safeStr(joinRecipientName)) setJoinRecipientName(safeStr(draft.recipientName));
    if (!safeStr(joinInviteNote)) setJoinInviteNote(safeStr(draft.inviteNote));
    if (!safeStr(joinRelationshipType)) {
      setJoinRelationshipType(safeStr(draft.relationshipType));
    }
    if (!safeStr(joinKnownDuration)) {
      setJoinKnownDuration(safeStr(draft.knownDuration));
    }
    if (!safeStr(joinRelationshipContext)) {
      setJoinRelationshipContext(safeStr(draft.relationshipContext));
    }
    setActiveLinkCenterTool("join");
  }, [
    activeCommunityId,
    joinInviteNote,
    joinKnownDuration,
    joinRecipientName,
    joinRelationshipContext,
    joinRelationshipType,
    joinSenderName,
  ]);

  useEffect(() => {
    if (!activeCommunityId) return;

    const hasDraftValue = [
      joinSenderName,
      joinRecipientName,
      joinInviteNote,
      joinRelationshipType,
      joinKnownDuration,
      joinRelationshipContext,
    ].some((value) => safeStr(value));

    if (!hasDraftValue) return;

    writeLocalJSON(joinInviteDraftStorageKey(activeCommunityId), {
      senderName: joinSenderName,
      recipientName: joinRecipientName,
      inviteNote: joinInviteNote,
      relationshipType: joinRelationshipType,
      knownDuration: joinKnownDuration,
      relationshipContext: joinRelationshipContext,
      updatedAt: new Date().toISOString(),
    });
  }, [
    activeCommunityId,
    joinInviteNote,
    joinKnownDuration,
    joinRecipientName,
    joinRelationshipContext,
    joinRelationshipType,
    joinSenderName,
  ]);

  useEffect(() => {
    if (activeLinkCenterTool !== "join") return;
    if (!activeCommunityId || !canManageMarketplaceLinks || creatingInviteLink) return;
    if (!joinSenderReady || !joinRecipientReady || !joinRelationshipReady) return;
    if (!joinRelationshipEvidenceKey) return;
    if (
      inviteLink &&
      joinRelationshipEvidenceRecordedKey === joinRelationshipEvidenceKey
    ) {
      return;
    }

    const autoPrepareKey = [
      activeCommunityId,
      joinRelationshipEvidenceKey,
    ].join("|");
    if (joinInviteAutoPrepareKeyRef.current === autoPrepareKey) return;

    joinInviteAutoPrepareKeyRef.current = autoPrepareKey;
    const timer = window.setTimeout(() => {
      void handleCreateInviteLink({ quiet: true }).then((ok) => {
        if (!ok && joinInviteAutoPrepareKeyRef.current === autoPrepareKey) {
          joinInviteAutoPrepareKeyRef.current = "";
        }
      });
    }, 3200);

    return () => window.clearTimeout(timer);
  }, [
    activeCommunityId,
    activeLinkCenterTool,
    canManageMarketplaceLinks,
    creatingInviteLink,
    handleCreateInviteLink,
    inviteLink,
    joinInviteAutoPrepareKeyRef,
    joinRecipientReady,
    joinRelationshipEvidenceKey,
    joinRelationshipEvidenceRecordedKey,
    joinRelationshipReady,
    joinSenderReady,
  ]);

  function requireJoinInviteTrustEvidence(): boolean {
    if (!joinSenderReady) {
      showNotice("error", "Add your sender name before sending the invite.");
      return false;
    }

    if (!joinRecipientReady) {
      showNotice("error", "Add the receiver name before sending the invite.");
      return false;
    }

    if (!joinRelationshipReady) {
      showNotice(
        "error",
        "Add how you know this person and how long you have known them before sending the invite."
      );
      return false;
    }

    if (!inviteLink) {
      showNotice(
        "error",
        "GSN is preparing the join link. Use Prepare Link first if this takes too long."
      );
      return false;
    }

    return true;
  }

  async function copyJoinInviteMessage() {
    if (!requireJoinInviteTrustEvidence()) return;

    const message = safeStr(joinInviteDoorwayMessage);
    if (!message || !personalizedInviteLink) {
      showNotice("error", marketplaceJoinLinkMissingMessage);
      return;
    }

    const copied = await safeCopy(message);
    if (copied) {
      setJoinInviteManualCopyMessage("");
      showNotice("success", "GSN join invite message copied.");
      return;
    }

    setJoinInviteManualCopyMessage(message);
    showNotice(
      "error",
      "Clipboard copy was blocked. The invite text is shown below so you can still send it."
    );
  }

  async function shareJoinInviteToWhatsApp() {
    if (!requireJoinInviteTrustEvidence()) return;

    const message = safeStr(joinInviteDoorwayMessage);
    if (!message || !personalizedInviteLink) {
      showNotice("error", marketplaceJoinLinkMissingMessage);
      return;
    }

    const result = await shareJoinInviteWithBillboard({
      link: personalizedInviteLink,
      text: message,
      title: joinEmailSubject,
    });

    if (result === "cancelled") return;
    if (result === "billboard") {
      showNotice("success", "Invite billboard attached. Choose WhatsApp to send it.");
      return;
    }
    if (result === "link") {
      showNotice("success", "Invite share opened. Choose WhatsApp to send it.");
      return;
    }

    openMarketplaceExternalLink(
      `https://wa.me/?text=${encodeURIComponent(
        joinInvitePreviewOnlyMessage(personalizedInviteLink)
      )}`,
      marketplaceJoinLinkMissingMessage
    );
  }
  async function copyMarketplaceLink(
    url: string,
    successText: string,
    missingText: string,
    packageText?: string
  ) {
    if (!url) {
      showNotice("error", missingText);
      return;
    }

    const copied = await safeCopy(safeStr(packageText) || url);
    showNotice(
      copied ? "success" : "error",
      copied
        ? successText
        : "Clipboard copy was blocked. The old clipboard may still contain another app page."
    );
  }

  function openMarketplaceEmail(
    subject: string,
    body: string,
    url: string,
    missingText: string
  ) {
    if (!url || !safeStr(body)) {
      showNotice("error", missingText);
      return;
    }

    if (typeof window !== "undefined") {
      showNotice("success", "Opening email now.");
      window.location.href = `mailto:?subject=${encodeURIComponent(
        subject
      )}&body=${encodeURIComponent(body)}`;
    }
  }

  function openMarketplaceExternalLink(url: string, missingText: string) {
    if (!url) {
      showNotice("error", missingText);
      return;
    }

    if (typeof window !== "undefined") {
      if (/^https:\/\/wa\.me\//i.test(url)) {
        showNotice("success", "Opening WhatsApp now.");
        window.location.href = url;
        return;
      }

      const opened = window.open(url, "_blank", "noopener,noreferrer");
      if (!opened) {
        showNotice("error", "The browser blocked that window. Copy the link and open it yourself.");
        return;
      }
      showNotice("success", "Opening link now.");
    }
  }

  async function handleStartLoanDraft() {
    if (startingLoanDraft) return;

    if (!activeCommunityId) {
      showNotice("error", "Select a community before starting a support request.");
      return;
    }

    const amount = safeStr(loanAmount);
    const durationDays = positiveNumber(loanDurationDays);

    if (!amount || Number(amount) <= 0) {
      showNotice("error", "Enter a valid support amount.");
      return;
    }

    if (!durationDays) {
      showNotice("error", "Enter how long you need the support for.");
      return;
    }

    if (!safeStr(loanRepaymentCadence)) {
      showNotice("error", "Choose how you plan to repay.");
      return;
    }

    if (!safeStr(loanPurpose)) {
      showNotice("error", "State what the support is for.");
      return;
    }

    setStartingLoanDraft(true);

    try {
      const createRes = await createLoanRequest({
        amount,
        currency: poolCurrency,
        clan_id: activeCommunityId,
        duration_days: durationDays,
        repayment_cadence: safeStr(loanRepaymentCadence),
        purpose: safeStr(loanPurpose),
        note: safeStr(loanPurpose),
      });

      const createdLoanId = positiveNumber(
        firstDefined(
          createRes?.id,
          createRes?.loan_id,
          createRes?.item?.id,
          createRes?.item?.loan_id,
          createRes?.data?.id,
          createRes?.data?.loan_id
        )
      );

      if (!createdLoanId) {
        throw new Error(
          "Support request started, but the system did not return a usable loan ID."
        );
      }

      await loadLoanDraftContext(createdLoanId, activeCommunityId);
      await loadPage();

      setSectionsTouched((prev) => touchedMarketplaceSectionState(prev, "support"));
      setSectionsOpen(focusedMarketplaceSectionState("support"));
      setSupportDeskMode("loan");

      showNotice(
        "success",
        "Support request created. Review planning evidence, choose supporters yourself, then send requests."
      );
    } catch (err: any) {
      showNotice(
        "error",
        marketplaceErrorMessage(err, "Support request could not be started.")
      );
    } finally {
      setStartingLoanDraft(false);
    }
  }

  async function handleRefreshSuggestions() {
    if (loadingSuggestions) return;

    if (!loanDraftId || !activeCommunityId) {
      showNotice("error", "Start the support request first.");
      return;
    }

    setLoadingSuggestions(true);

    try {
      const loaded = await loadLoanDraftContext(loanDraftId, activeCommunityId);

      if ((loaded?.suggestions || []).length === 0) {
        showNotice(
          "error",
          "No supporter planning evidence is available for this amount right now."
        );
      } else {
        showNotice("success", "Support planning evidence refreshed.");
      }
    } catch (err: any) {
      showNotice(
        "error",
        marketplaceErrorMessage(err, "Suggestions could not be refreshed.")
      );
    } finally {
      setLoadingSuggestions(false);
    }
  }

  function toggleSuggestedSupporter(item: SuggestedSupporter) {
    setSelectedSupporters((prev) => {
      const exists = prev.some((entry) => entry.key === item.key);
      if (exists) {
        return prev.filter((entry) => entry.key !== item.key);
      }
      return [...prev, item];
    });
  }

  async function handleSendGuarantorRequests() {
    if (sendingGuarantorRequests) return;

    if (!activeCommunityId) {
      showNotice("error", "Select a community first.");
      return;
    }

    if (!loanDraftId) {
      showNotice("error", "Start the support request first.");
      return;
    }

    const requiredGuarantorCount = positiveNumber(
      loanDraftSummary?.guarantors_required
    );

    if (requiredGuarantorCount <= 0) {
      showNotice("error", "This support draft does not currently need supporters.");
      return;
    }

    if (selectedSupporters.length < requiredGuarantorCount) {
      showNotice(
        "error",
        `Select ${requiredGuarantorCount} supporter${
          requiredGuarantorCount === 1 ? "" : "s"
        } before sending requests.`
      );
      return;
    }

    setSendingGuarantorRequests(true);

    try {
      const targetAmount = extractGuaranteeTarget(
        loanSuggestionRaw,
        loanDraftSummary,
        loanAmount
      );

      const fallbackSplit = computePerGuarantorPledge(
        targetAmount > 0 ? targetAmount : Number(loanAmount || 0),
        selectedSupporters.length
      );

      for (const guarantor of selectedSupporters.slice(0, requiredGuarantorCount)) {
        const pledgeAmount = safeStr(guarantor.recommendedPledge) || fallbackSplit;

        if (!guarantor.userId) {
          throw new Error(
            `Selected supporter '${guarantor.name}' does not have a usable user ID for request delivery.`
          );
        }

        await addLoanGuarantorRequest({
          loan_id: loanDraftId,
          guarantor_user_id: guarantor.userId,
          pledge_amount: pledgeAmount,
          clan_id: activeCommunityId,
        });
      }

      await loadLoanDraftContext(loanDraftId, activeCommunityId);
      await loadPage();
      setSelectedSupporters([]);

      showNotice(
        "success",
        "Support requests sent successfully. Wait for responses."
      );
    } catch (err: any) {
      showNotice(
        "error",
        marketplaceErrorMessage(err, "Support requests could not be sent.")
      );
    } finally {
      setSendingGuarantorRequests(false);
    }
  }

  async function handleCancelLoanDraft() {
    if (cancellingLoanDraft) return;

    if (!loanDraftId) {
      resetLoanTaskState({ clearInputs: true });
      showNotice("success", "Support draft cleared.");
      return;
    }

    setCancellingLoanDraft(true);

    try {
      await cancelLoanRequest(loanDraftId, {
        clan_id: activeCommunityId || undefined,
      }).catch(() => null);

      await loadPage();
      resetLoanTaskState({ clearInputs: true });

      showNotice(
        "success",
        "Support draft cancelled. You can start again when ready."
      );
    } catch (err: any) {
      showNotice(
        "error",
        marketplaceErrorMessage(err, "Support draft could not be cancelled.")
      );
    } finally {
      setCancellingLoanDraft(false);
    }
  }

  const loanStatusLower = safeStr(loanDraftSummary?.status).toLowerCase();
  const requiredGuarantorCount = positiveNumber(
    loanDraftSummary?.guarantors_required
  );
  const approvedGuarantorCount = positiveNumber(
    loanDraftSummary?.approved_guarantors
  );
  const sentGuarantorCount = positiveNumber(loanDraftSummary?.guarantors_total);
  const agreementAmount = positiveNumber(loanDraftSummary?.amount || loanAmount);
  const agreementDurationDays = positiveNumber(loanDurationDays);
  const feePreview = supportFeePreview(agreementAmount, requiredGuarantorCount);
  const agreementServiceFee = safeStr(loanDraftSummary?.service_fee || feePreview.fee);
  const agreementNetAmount = safeStr(
    loanDraftSummary?.net_disbursed_amount || feePreview.net
  );
  const agreementDueAt = safeStr(loanDraftSummary?.due_at)
    ? safeDateTime(loanDraftSummary?.due_at)
    : supportDueDateLabel(agreementDurationDays);
  const agreementRepaymentCadence = supportCadenceLabel(loanRepaymentCadence);
  const supportProcessBusy =
    startingLoanDraft ||
    loadingSuggestions ||
    sendingGuarantorRequests ||
    cancellingLoanDraft;
  const supportDraftStillOpen =
    !loanDraftId ||
    loanStatusLower === "pending" ||
    loanStatusLower === "incomplete" ||
    !loanStatusLower;
  const supportProcessMessage =
    supportProcessBusy
      ? "GSN is working on this support step now. Other support actions are held until this response finishes."
      : loanStatusLower === "incomplete"
      ? "Support is not complete yet. Review the visible planning evidence, send the next request yourself, or cancel the draft if it should stop."
      : loanStatusLower === "approved"
      ? "Support is approved. Finance/admin still prepares the withdrawal instruction before money moves."
      : loanDraftId
      ? "Support is open. Keep the draft, suggestions, selected supporters, and next response together here."
      : "Start one support request first. After it starts, GSN will show the next required response in this same lane.";
  const supportLoanDeskOpen =
    sectionsOpen.support &&
    (supportDeskMode === "loan" || hasMoneyOutSupportTask || Boolean(loanDraftId));

  const visibleSelectedSupporters = useMemo(
    () =>
      selectedSupporters.slice(
        0,
        requiredGuarantorCount || selectedSupporters.length
      ),
    [selectedSupporters, requiredGuarantorCount]
  );
  const guarantorRequestsBlocked =
    sendingGuarantorRequests ||
    requiredGuarantorCount <= 0 ||
    visibleSelectedSupporters.length < requiredGuarantorCount ||
    !supportDraftStillOpen ||
    loanStatusLower === "approved";

  const visibleTradeMemberRows = memberRows.slice(0, isCompact ? 6 : 8);
  const hiddenTradeMemberRows = memberRows.slice(visibleTradeMemberRows.length);
  const visibleTradeShopCount = Math.max(
    marketplaceShopDirectoryTotal,
    memberRows.filter((row) => row.shopTo).length
  );
  const visibleMarketNeeds = marketplaceNeedRows.slice(0, isCompact ? 1 : 4);
  const visibleNeedIds = new Set(
    visibleMarketNeeds
      .map((need) => positiveNumber(need?.id))
      .filter((id) => id > 0)
  );
  const marketplaceMatchesByNeedId = useMemo(() => {
    const grouped = new Map<number, MarketplaceMatchPreview[]>();
    marketplaceMatchRows.forEach((item) => {
      const requestId = positiveNumber(item.request?.id || item.match?.demand_id);
      if (!requestId) return;
      const list = grouped.get(requestId) || [];
      list.push(item);
      grouped.set(requestId, list);
    });
    return grouped;
  }, [marketplaceMatchRows]);
  const hiddenNeedProviderMatches = marketplaceMatchRows
    .filter((item) => !visibleNeedIds.has(positiveNumber(item.request?.id || item.match?.demand_id)))
    .slice(0, isCompact ? 0 : 3);
  const marketplaceStats = [
    {
      label: "Members",
      value: `${members.length}`,
      detail: members.length === 1 ? "Visible member" : "Visible members",
      glyph: "members" as MarketplaceGlyphName,
      tone: "linear-gradient(180deg, #D7A22D 0%, #805A0F 100%)",
    },
    {
      label: "Shops",
      value: `${marketplaceShopDirectoryTotal}`,
      detail: marketplaceShopDirectoryTotal === 1 ? "Public shop" : "Public shops",
      glyph: "shop" as MarketplaceGlyphName,
      tone: "linear-gradient(180deg, #0B63D1 0%, #08264B 100%)",
    },
    {
      label: "Trust",
      value: marketplaceTrustDisplay,
      detail: marketplaceTrustEvidenceLabel,
      glyph: "trust" as MarketplaceGlyphName,
      tone: "linear-gradient(180deg, #25A65A 0%, #0B5A34 100%)",
    },
    {
      label: "Wider view",
      value: marketplaceCciDisplay,
      detail: "Across other communities",
      glyph: "chart" as MarketplaceGlyphName,
      tone: "linear-gradient(180deg, #B98921 0%, #6E4B08 100%)",
    },
  ];
  const renderNeedProviderMatch = (
    item: MarketplaceMatchPreview,
    index: number,
    context: "need" | "overflow" = "need"
  ) => {
    const requestId = positiveNumber(item.request?.id || item.match?.demand_id);
    const productId = positiveNumber(item.match?.product_id);
    const shopId = positiveNumber(item.match?.shop_id);
    const publicShopPath = firstTruthy(item.match?.public_shop_path, APP_ROUTES.MARKETPLACE);
    const buyNowPath = marketplaceRouteWithQuery(publicShopPath, {
      product_id: productId,
      source_demand_id: requestId,
      source_match_shop_id: shopId,
      source: "demand-box-match",
    });
    const chatPath = marketplaceRouteWithQuery(demandBoxRootPath, {
      demand_id: requestId,
      focus: "conversation",
    });

    if (isCompact) {
      return (
        <div
          key={`${context}:${requestId || "need"}:${productId || index}`}
          data-gmfn-debug-id={`marketplace.front.need-provider.${requestId || "unknown"}.${productId || index}.actions`}
          style={{
            borderTop: "1px solid rgba(16,37,59,0.10)",
            paddingTop: 10,
            display: "grid",
            gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
            gap: 6,
            minWidth: 0,
          }}
        >
          <StableButton
            type="button"
            debugId={`marketplace.front.need-provider.${requestId || "unknown"}.${productId || index}.open-shop`}
            onClick={(event) => openMarketplaceRoute(event, publicShopPath)}
            stableHeight={44}
            style={{
              ...marketplaceInlineActionStyle("primary", false, true),
              minWidth: 0,
              padding: "7px 5px",
              borderRadius: 12,
              fontSize: 10.5,
              gap: 4,
            }}
          >
            <MarketplaceGlyph name="shop" size={16} />
            Open shop
          </StableButton>
          <StableButton
            type="button"
            debugId={`marketplace.front.need-provider.${requestId || "unknown"}.${productId || index}.buy-now`}
            onClick={(event) => openMarketplaceRoute(event, buyNowPath)}
            stableHeight={44}
            style={{
              ...marketplaceInlineActionStyle("secondary", false, true),
              minWidth: 0,
              padding: "7px 5px",
              borderRadius: 12,
              fontSize: 10.5,
              gap: 4,
            }}
          >
            <MarketplaceGlyph name="payment" size={16} />
            Buy now
          </StableButton>
          <StableButton
            type="button"
            debugId={`marketplace.front.need-provider.${requestId || "unknown"}.${productId || index}.chat`}
            onClick={(event) => openMarketplaceRoute(event, chatPath)}
            stableHeight={44}
            style={{
              ...marketplaceInlineActionStyle("secondary", false, true),
              minWidth: 0,
              padding: "7px 5px",
              borderRadius: 12,
              fontSize: 10.5,
              gap: 4,
            }}
          >
            <MarketplaceGlyph name="email" size={16} />
            Chat
          </StableButton>
        </div>
      );
    }

    return (
      <div
        key={`${context}:${requestId || "need"}:${productId || index}`}
        style={{
          borderRadius: 13,
          border: "1px solid rgba(37,166,90,0.16)",
          background:
            "linear-gradient(180deg, rgba(248,255,250,0.98) 0%, rgba(241,249,245,0.96) 100%)",
          padding: 10,
          display: "grid",
          gridTemplateColumns: "minmax(0, 1fr) auto",
          gap: 8,
          alignItems: "center",
          overflow: "hidden",
        }}
      >
        <div style={{ minWidth: 0, display: "grid", gap: 4 }}>
          <div style={{ ...sectionLabel(), color: "#0B6B3B" }}>
            May be able to help
          </div>
          <div
            style={{
              color: "#07172C",
              fontSize: 14.5,
              fontWeight: 950,
              lineHeight: 1.18,
              overflowWrap: "break-word",
            }}
          >
            {firstTruthy(item.match?.shop_name, "Marketplace shop")}
          </div>
          <div style={marketplaceLiveMetaStyle(false)}>
            {firstTruthy(item.match?.product_title, "Possible match")}
          </div>
          {context === "overflow" ? (
            <div style={marketplaceLiveMetaStyle(false)}>
              For: {firstTruthy(item.request?.title, "community need")}
            </div>
          ) : null}
        </div>
        <StableButton
          type="button"
          debugId={`marketplace.front.need-provider.${requestId || "unknown"}.${productId || index}.open-shop`}
          onClick={(event) => openMarketplaceRoute(event, publicShopPath)}
          style={{
            ...marketplaceInlineActionStyle("secondary", false, false),
            minWidth: 118,
          }}
        >
          Open shop
        </StableButton>
      </div>
    );
  };
  const marketplaceWisdomPair =
    marketplaceWisdom?.pair || MARKETPLACE_WISDOM_FALLBACK;
  const marketplaceWisdomPublicId = marketplaceWisdom?.fallback
    ? ""
    : safeStr(marketplaceWisdom?.pair?.publicId || marketplaceWisdom?.raw?.public_id);
  const marketplaceWisdomAction = useMemo(
    () =>
      marketplaceWisdomActionFor(
        marketplaceWisdom?.raw,
        marketplaceWisdomPair,
        {
          hasVisibleProducts: visibleRepostProducts.length > 0,
          hasVisibleShops: shops.length > 0,
          hasActiveSupport: activeLoanCount > 0,
          hasRosca: roscaCycles.length > 0,
        }
      ),
    [
      activeLoanCount,
      marketplaceWisdom?.raw,
      marketplaceWisdomPair,
      roscaCycles.length,
      shops.length,
      visibleRepostProducts.length,
    ]
  );

  useEffect(() => {
    if (!activeCommunityId || !marketplaceWisdomPublicId) return;

    const key = `${activeCommunityId}:${marketplaceWisdomPublicId}:shown`;
    if (marketplaceWisdomExposureKeyRef.current === key) return;

    marketplaceWisdomExposureKeyRef.current = key;
    void recordMarketWisdomExposure({
      public_id: marketplaceWisdomPublicId,
      action: "shown",
      clan_id: activeCommunityId,
      outcome_signal: "marketplace_lens_shown",
    }).catch(() => null);
  }, [activeCommunityId, marketplaceWisdomPublicId]);

  const marketplaceFinanceSummaryValue =
    moneySurface || visiblePoolAmount !== "-"
      ? signedFinanceText(localNetPosition, visiblePoolCurrency)
      : communityFinanceLabel(selectedCommunity);
  function showGuarantorRequestBlockedNotice() {
    if (sendingGuarantorRequests) {
      showNotice("error", "GSN is already sending these support requests.");
      return;
    }

    if (requiredGuarantorCount <= 0) {
      showNotice(
        "error",
        "Start or refresh the support draft first so GSN can show how many supporters are needed."
      );
      return;
    }

    if (visibleSelectedSupporters.length < requiredGuarantorCount) {
      showNotice(
        "error",
        `Choose ${requiredGuarantorCount} supporter${
          requiredGuarantorCount === 1 ? "" : "s"
        } before sending requests.`
      );
      return;
    }

    if (!supportDraftStillOpen || loanStatusLower === "approved") {
      showNotice(
        "error",
        "This support draft is no longer open for support requests."
      );
      return;
    }

    showNotice(
      "error",
      "This support request step is not ready yet. Check the draft status first."
    );
  }

  if (loading) {
    return (
      <MarketplaceShell isCompact={isCompact}>
        <section
          style={pageCard(marketplaceProfileBackground())}
        >
          <div style={sectionLabel()}>Marketplace</div>
          <div
            style={{
              marginTop: 10,
              color: "#0B1F33",
              fontSize: isCompact ? 30 : 40,
              fontWeight: 900,
              lineHeight: 1.08,
            }}
          >
            Opening your Marketplace
          </div>
          <div style={{ marginTop: 12, ...helperText(), color: "#50667A" }}>
            Loading your current community...
          </div>
        </section>
      </MarketplaceShell>
    );
  }

  if (!activeCommunityId || !selectedCommunity) {
    return (
      <MarketplaceShell isCompact={isCompact}>
        {notice ? (
          <MarketplaceNoticeToast
            isCompact={isCompact}
            notice={notice}
            onClose={() => setNotice(null)}
          />
        ) : null}

        <DomainIntroToggle
          title="Marketplace"
          eyebrow="Start with a community"
          body="Marketplace shows one community at a time. Choose the community you want to use, then come back here."
          bullets={[
            "See requests and shops from the community you choose.",
            "Open its money, support, and trust information when you need it.",
            "You can change community later.",
          ]}
          note="First choose a community. Then Marketplace will show what belongs to it."
          tone="blue"
        />

        <section
          style={pageCard(marketplaceProfileBackground())}
        >
          <div style={sectionLabel()}>Marketplace</div>

          <div
            style={{
              marginTop: 10,
              color: "#0B1F33",
              fontSize: isCompact ? 30 : 40,
              fontWeight: 900,
              lineHeight: 1.08,
              maxWidth: 760,
            }}
          >
            Choose a community to use Marketplace
          </div>

          <div style={{ marginTop: 12, ...helperText(), color: "#50667A", maxWidth: 860 }}>
            Marketplace works with one community at a time. Open Community Home,
            choose one, then return here.
          </div>

          <RealLifeMeaningGuide
            compact={isCompact}
            guidance={getRealLifeTrustGuidance("marketplace-access")}
            style={{ marginTop: 16, maxWidth: 900 }}
          />

          <div
            style={{
              marginTop: 18,
              display: "flex",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            <StableButton
              type="button"
              debugId="marketplace.empty.community-home"
              onClick={(event) => openMarketplaceCta(event, "communityHome")}
              style={marketplaceActionStyle("primary")}
            >
              Choose community
            </StableButton>
            <StableButton
              type="button"
              debugId="marketplace.empty.dashboard"
              onClick={(event) => openMarketplaceCta(event, "dashboard")}
              style={marketplaceActionStyle("secondary")}
            >
              Dashboard
            </StableButton>
          </div>
        </section>
      </MarketplaceShell>
    );
  }

  return (
    <MarketplaceShell isCompact={isCompact}>
      {notice ? (
        <MarketplaceNoticeToast
          isCompact={isCompact}
          notice={notice}
          onClose={() => setNotice(null)}
        />
      ) : null}

      {marketplaceNoticeModalOpen ? (
        <Suspense fallback={null}>
          <CommunityNoticeModal
            open
            communityName={activeCommunityName}
            busy={marketplaceNoticePosting}
            postingPolicy={activeNoticePostingPolicy}
            mode={marketplaceNoticeModalMode}
            onClose={() => setMarketplaceNoticeModalOpen(false)}
            onSubmit={submitMarketplaceNotice}
          />
        </Suspense>
      ) : null}

      <section
        data-gsn-marketplace-front={isCompact && sectionsOpen.members ? "stepped-back" : "active"}
        hidden={isCompact && sectionsOpen.members}
        style={marketplaceOsSectionStyle(isCompact)}
      >
        <div
          data-gmfn-debug-id="marketplace.identity"
          data-gsn-neon-surface="identity"
          style={{
            ...marketplaceHeroShellStyle(isCompact),
            ...(isCompact
              ? {
                  backgroundImage: `linear-gradient(180deg, rgba(4,18,32,0.12) 0%, rgba(4,18,32,0.38) 52%, rgba(4,18,32,0.90) 100%), url("${marketplaceCommunityHeroImage}")`,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                }
              : {}),
          }}
        >
          {!isCompact ? (
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                right: -28,
                top: -34,
                width: 260,
                height: 260,
                borderRadius: 999,
                border: "1px solid rgba(220,235,255,0.14)",
                background:
                  "repeating-linear-gradient(140deg, rgba(220,235,255,0.12) 0 1px, transparent 1px 18px)",
                opacity: 0.72,
              }}
            />
          ) : null}
          <div style={marketplaceHeroIdentityStyle(isCompact)}>
            <div style={marketplaceHeroImageShellStyle(isCompact)}>
              {marketplaceHeroImageSrc ? (
                <img
                  src={marketplaceHeroImageSrc}
                  alt=""
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    display: "block",
                  }}
                />
              ) : (
                <MarketplaceGlyph name="shop" size={isCompact ? 38 : 58} />
              )}
            </div>

            <div style={{ minWidth: 0 }}>
              {!isCompact ? (
                <div style={marketplaceHeroPillStyle("market")}>MARKETPLACE</div>
              ) : null}
              <div
                style={{
                  marginTop: isCompact ? 0 : 8,
                  ...marketplaceHeroTitleStyle(isCompact),
                  textShadow: isCompact ? "0 2px 12px rgba(0,0,0,0.62)" : undefined,
                }}
              >
                {activeCommunityName}
              </div>
              <div
                style={{
                  marginTop: 7,
                  display: "flex",
                  gap: 7,
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                <span style={marketplaceHeroPillStyle("id")}>
                  {communityIdentity(selectedCommunity)}
                </span>
                <span style={marketplaceHeroPillStyle("status")}>
                  <MarketplaceGlyph name="verify" size={14} />
                  Active
                </span>
              </div>
              <div
                style={{
                  marginTop: 8,
                  color: "rgba(255,255,255,0.94)",
                  fontSize: isCompact ? 12.5 : 14,
                  fontWeight: 800,
                  lineHeight: 1.35,
                  textShadow: isCompact ? "0 2px 10px rgba(0,0,0,0.72)" : undefined,
                }}
              >
                {isCompact
                  ? "Buy, sell, support and grow together in our community."
                  : "One community. Choose one job at a time."}
              </div>
            </div>

            {!isCompact ? (
              <div
                aria-hidden="true"
                style={{
                  width: 68,
                  height: 68,
                  borderRadius: 22,
                  display: "grid",
                  placeItems: "center",
                  background: "rgba(255,255,255,0.12)",
                  border: "1px solid rgba(255,255,255,0.16)",
                  boxShadow: "inset 0 1px 0 rgba(255,255,255,0.18)",
                }}
              >
                <GSNBrandMark width={46} height={58} />
              </div>
            ) : null}
          </div>
          {!isCompact ? (
            <div style={marketplaceHeroStatsStyle(isCompact)}>
            {marketplaceStats.map((item) => (
              <div key={item.label} style={marketplaceHeroStatCellStyle(isCompact)}>
                <span
                  aria-hidden="true"
                  style={marketplaceHeroStatIconStyle(item.tone, isCompact)}
                >
                  <MarketplaceGlyph name={item.glyph} size={isCompact ? 20 : 24} />
                </span>
                <span style={marketplaceHeroStatTextStackStyle()}>
                  <span
                    style={{
                      display: "block",
                      color: "#4A6178",
                      fontSize: 10.5,
                      fontWeight: 950,
                      textTransform: "uppercase",
                      lineHeight: 1.05,
                      maxWidth: "100%",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {item.label}
                  </span>
                  <span
                    data-marketplace-hero-stat-value={item.label.toLowerCase()}
                    style={marketplaceHeroStatValueStyle(isCompact, item.value)}
                  >
                    {item.value}
                  </span>
                  <span
                    style={{
                      display: "block",
                      marginTop: 2,
                      color: "#617085",
                      fontSize: 11,
                      fontWeight: 800,
                      lineHeight: 1.15,
                      maxWidth: "100%",
                      overflowWrap: "break-word",
                    }}
                  >
                    {item.detail}
                  </span>
                </span>
              </div>
            ))}
            </div>
          ) : null}
        </div>

        <StableButton
          type="button"
          debugId="marketplace.front.invite-someone"
          aria-label={`Invite someone to ${activeCommunityName}`}
          onClick={(event) =>
            openMarketplaceIntent(
              event,
              marketplaceIntentItems.find((item) => item.id === "invite") || null
            )
          }
          stableHeight={isCompact ? 52 : 58}
          style={{
            ...marketplaceInlineActionStyle("secondary", false, isCompact),
            marginTop: 10,
            width: "100%",
            ...(isCompact
              ? {
                  color: "#FFFFFF",
                  background:
                    "linear-gradient(135deg, #0B4F86 0%, #062A49 72%, #0A3B65 100%)",
                  border: "1px solid rgba(255,255,255,0.16)",
                  boxShadow: "0 10px 22px rgba(6,42,73,0.18)",
                }
              : {}),
            ...(isCompact
              ? authenticatedStaticNeonAction("cyanViolet")
              : {}),
          }}
        >
          <span
            aria-hidden="true"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              marginRight: 8,
            }}
          >
            <MarketplaceGlyph name="join" size={20} />
          </span>
          Invite someone
          {isCompact ? (
            <span aria-hidden="true" style={{ marginLeft: 10, fontSize: 22, lineHeight: 1 }}>
              &rarr;
            </span>
          ) : null}
        </StableButton>

        <StableButton
          type="button"
          debugId="marketplace.front.chat-member"
          aria-label="Chat with a member"
          onClick={(event) => openMarketplaceRoute(event, APP_ROUTES.CHAT)}
          stableHeight={isCompact ? 52 : 58}
          style={{
            ...marketplaceInlineActionStyle("secondary", false, isCompact),
            marginTop: 8,
            width: "100%",
            color: "#173750",
            background: isCompact
              ? "rgba(255,255,255,0.96)"
              : undefined,
          }}
        >
          Chat with a member
        </StableButton>

        <div
          data-gmfn-debug-id="marketplace.live-market-front"
          style={marketplaceLiveMarketGridStyle(isCompact)}
        >
          <div
            data-gmfn-debug-id="marketplace.front.needs"
            style={
              isCompact
                ? marketplaceCompactDemandCardStyle()
                : marketplaceLiveMarketCardStyle("needs", false)
            }
          >
            <div
              data-gmfn-debug-id="marketplace.front.needs-header"
              style={{
                display: isCompact ? "block" : "grid",
                gridTemplateColumns: isCompact ? undefined : "minmax(0, 1fr) auto",
                gap: isCompact ? undefined : 10,
                alignItems: isCompact ? undefined : "center",
                minWidth: 0,
              }}
            >
              <div
                style={{
                  minWidth: 0,
                  display: "grid",
                  gridTemplateColumns: isCompact ? "1fr" : "auto minmax(0, 1fr)",
                  gap: 10,
                  alignItems: "center",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  {!isCompact ? (
                    <div style={{ ...sectionLabel(), color: "#0B4EA2" }}>Needs</div>
                  ) : null}
                  <div
                    data-gmfn-debug-id="marketplace.front.needs-title"
                    style={{
                      marginTop: isCompact ? 0 : 6,
                      ...marketplaceLiveCardTitleStyle(isCompact),
                      ...(isCompact
                        ? {
                            fontSize: 30,
                            lineHeight: 1.05,
                            letterSpacing: "-0.03em",
                          }
                        : {}),
                    }}
                  >
                    {isCompact ? "Demand Box" : "What people here need"}
                  </div>
                  <div
                    style={{
                      marginTop: isCompact ? 9 : 3,
                      ...marketplaceLiveMetaStyle(isCompact),
                      ...(isCompact
                        ? {
                            color: "#202331",
                            fontSize: 16,
                            fontWeight: 650,
                            lineHeight: 1.45,
                          }
                        : {}),
                    }}
                  >
                    {isCompact
                      ? "Post a need or see what people in your community need."
                      : "Open requests from this community. Use DemandBox to add or manage a request."}
                  </div>
                </div>
              </div>
              {canCreateMarketplaceDemand ? (
                isCompact ? (
                  <StableCtaLink
                    to={demandBoxCreatePath}
                    debugId="marketplace.job.add-need-shortcut"
                    aria-label="Post a need"
                    stableHeight={58}
                    style={{
                      marginTop: 18,
                      width: "100%",
                      minWidth: 0,
                      minHeight: 58,
                      padding: "14px 18px",
                      border: "1px solid rgba(36,113,58,0.72)",
                      borderRadius: 16,
                      background: "linear-gradient(180deg, #2E7C43 0%, #1F6835 100%)",
                      color: "#FFFFFF",
                      fontSize: 20,
                      fontWeight: 950,
                      boxShadow:
                        "inset 0 1px 0 rgba(255,255,255,0.18), 0 9px 20px rgba(31,104,53,0.18)",
                    }}
                  >
                    Post a need
                  </StableCtaLink>
                ) : (
                  <ExistingWorkflowPlusLink
                    to={demandBoxCreatePath}
                    label="Add request"
                    debugId="marketplace.job.add-request-shortcut"
                    shortcut="demand-box"
                    style={{ flexShrink: 0 }}
                  />
                )
              ) : null}
            </div>

            {isCompact ? (
              <nav
                data-gmfn-debug-id="marketplace.front.needs-queues"
                aria-label="Demand Box request lists"
                style={{
                  marginTop: 16,
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  borderRadius: 0,
                  border: 0,
                  borderBottom: "2px solid #DDE3E7",
                  background: "transparent",
                  padding: 0,
                  overflow: "hidden",
                }}
              >
                <StableCtaLink
                  to={demandBoxAllRequestsPath}
                  debugId="marketplace.front.needs.all-requests"
                  stableHeight={40}
                  style={marketplaceCompactDemandTabStyle(true)}
                >
                  All requests
                </StableCtaLink>
                <StableCtaLink
                  to={demandBoxMyRequestsPath}
                  debugId="marketplace.front.needs.my-requests"
                  stableHeight={40}
                  style={marketplaceCompactDemandTabStyle(false)}
                >
                  My requests
                </StableCtaLink>
              </nav>
            ) : null}
            {!isCompact ? (
              <div
                style={{
                  marginTop: 10,
                  display: "flex",
                  gap: 7,
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                <span style={marketplaceFrontTagStyle("#0B4EA2", "#E7F1FE", isCompact)}>
                  DemandBox
                </span>
                <span style={marketplaceFrontTagStyle("#075064", "#E3F5F8", isCompact)}>
                  Open requests
                </span>
                <span style={marketplaceFrontTagStyle("#173750", "#EEF3F7", isCompact)}>
                  {marketplaceNeedsLoading ? "Loading" : `${marketplaceNeedRows.length} open`}
                </span>
              </div>
            ) : null}
            <div style={{ marginTop: 12, display: "grid", gap: 8 }}>
              {marketplaceNeedsLoading ? (
                <div style={marketplaceLiveRowStyle(isCompact)}>
                  <div style={marketplaceLiveMetaStyle(isCompact)}>
                    Loading visible needs for this marketplace.
                  </div>
                </div>
              ) : marketplaceNeedsError ? (
                <div style={marketplaceLiveRowStyle(isCompact)}>
                  <div style={marketplaceLiveMetaStyle(isCompact)}>
                    {marketplaceNeedsError}
                  </div>
                </div>
              ) : visibleMarketNeeds.length ? (
                visibleMarketNeeds.map((need, index) => {
                  const needId = positiveNumber(need?.id);
                  const providerMatches = marketplaceMatchesByNeedId.get(needId) || [];
                  const visibleProviders = providerMatches.slice(0, isCompact ? 1 : 2);
                  const primaryProvider = visibleProviders[0] || null;
                  const extraProviderCount = Math.max(0, providerMatches.length - visibleProviders.length);
                  const needStatus = firstTruthy(need.status, "open");
                  const requesterLabel = firstPublicIdentity(
                    need.requester_display_name,
                    need.requester_name,
                    need.requester_nickname
                  );
                  const needCommunity = firstTruthy(
                    need.marketplace_name,
                    need.clan_name,
                    activeCommunityName
                  );
                  const needDescription = firstTruthy(need.description);
                  const needMeta =
                    [
                      firstTruthy(need.category, need.need_type),
                      firstTruthy(need.area),
                      firstTruthy(need.urgency),
                    ]
                      .map(marketplaceRequestDetailLabel)
                      .filter(Boolean)
                      .join(" · ") || "Open request";
                  const needCreated = safeDateTime(need.created_at);
                  const visibilityText = marketplaceRequestVisibilityLabel(
                    need.visibility_scope
                  );
                  const providerShopName = firstTruthy(
                    primaryProvider?.match?.shop_name,
                    need.product_context?.shop_name
                  );
                  const providerProductTitle = firstTruthy(
                    primaryProvider?.match?.product_title,
                    need.product_context?.product_title,
                    need.area,
                    needMeta
                  );
                  const directRequestPath = marketplaceRouteWithQuery(demandBoxRootPath, {
                    demand_id: needId,
                  });

                  return (
                    <div
                      key={need.id || index}
                      style={{
                        ...marketplaceLiveRowStyle(isCompact),
                        ...(isCompact
                          ? {
                              padding: 12,
                              gap: 10,
                              borderRadius: 17,
                              background: "rgba(255,255,255,0.96)",
                            }
                          : {}),
                      }}
                    >
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "minmax(0, 1fr) auto",
                          gap: isCompact ? 10 : 8,
                          alignItems: "start",
                        }}
                      >
                        <div style={{ minWidth: 0, display: "grid", gap: 4 }}>
                          {!isCompact ? (
                            <div style={{ ...sectionLabel(), color: "#0B4EA2" }}>
                              Community need
                            </div>
                          ) : null}
                          <div
                            style={{
                              color: "#07172C",
                              fontSize: isCompact ? 15 : 15.5,
                              fontWeight: 950,
                              lineHeight: 1.18,
                              overflowWrap: "break-word",
                            }}
                          >
                            {firstTruthy(need.title, "Community need")}
                          </div>
                          {isCompact && providerShopName ? (
                            <div
                              style={{
                                color: "#405A73",
                                fontSize: 12,
                                fontWeight: 900,
                                lineHeight: 1.25,
                                overflowWrap: "break-word",
                              }}
                            >
                              {providerShopName}
                            </div>
                          ) : null}
                          <div
                            style={{
                              ...marketplaceLiveMetaStyle(isCompact),
                              display: "flex",
                              alignItems: "center",
                              gap: 5,
                            }}
                          >
                            {isCompact ? <MarketplaceGlyph name="target" size={14} /> : null}
                            <span>{isCompact ? providerProductTitle : needMeta}</span>
                          </div>
                        </div>
                        <span style={stableStatusPillStyle(needStatus.toLowerCase() === "open")}>
                          {marketplaceRequestDetailLabel(needStatus)}
                        </span>
                      </div>

                      {!isCompact && needDescription ? (
                        <div
                          style={{
                            ...marketplaceLiveMetaStyle(false),
                            display: "-webkit-box",
                            WebkitLineClamp: 3,
                            WebkitBoxOrient: "vertical",
                            overflow: "hidden",
                          }}
                        >
                          {needDescription}
                        </div>
                      ) : null}

                      {!isCompact && (requesterLabel || needCommunity || needCreated || visibilityText) ? (
                        <details
                          data-gmfn-debug-id={`marketplace.front.need.${needId || index}.details`}
                          style={{
                            borderRadius: 12,
                            border: "1px solid rgba(16,37,59,0.10)",
                            background: "rgba(247,250,253,0.82)",
                            padding: "0 10px",
                            overflow: "hidden",
                          }}
                        >
                          <StableDisclosureSummary
                            debugId={`marketplace.front.need.${needId || index}.details-toggle`}
                            stableHeight={40}
                            style={{
                              color: "#34506A",
                              fontSize: 12,
                              fontWeight: 900,
                            }}
                          >
                            Request details
                          </StableDisclosureSummary>
                          <div
                            style={{
                              padding: "0 0 10px",
                              display: "flex",
                              gap: 6,
                              flexWrap: "wrap",
                              alignItems: "center",
                            }}
                          >
                            {requesterLabel ? (
                              <span style={marketplaceFrontTagStyle("#173750", "#EEF3F7", false)}>
                                Posted by {requesterLabel}
                              </span>
                            ) : null}
                            {needCommunity ? (
                              <span style={marketplaceFrontTagStyle("#173750", "#EEF3F7", false)}>
                                Community: {needCommunity}
                              </span>
                            ) : null}
                            {needCreated ? (
                              <span style={marketplaceFrontTagStyle("#173750", "#EEF3F7", false)}>
                                Posted {needCreated}
                              </span>
                            ) : null}
                            {visibilityText ? (
                              <span style={marketplaceFrontTagStyle("#173750", "#EEF3F7", false)}>
                                {visibilityText}
                              </span>
                            ) : null}
                          </div>
                        </details>
                      ) : null}

                      <div style={{ display: "grid", gap: 7 }}>
                        {marketplaceMatchesLoading ? (
                          <div style={marketplaceLiveMetaStyle(isCompact)}>
                            Looking for shops that may be able to help.
                          </div>
                        ) : visibleProviders.length ? (
                          <>
                            {visibleProviders.map((item, matchIndex) =>
                              renderNeedProviderMatch(item, matchIndex, "need")
                            )}
                            {extraProviderCount ? (
                              <div
                                style={{
                                  ...marketplaceLiveMetaStyle(isCompact),
                                  textAlign: isCompact ? "center" : "left",
                                  fontWeight: 900,
                                }}
                              >
                                +{extraProviderCount} more possible match{extraProviderCount === 1 ? "" : "es"} in DemandBox.
                              </div>
                            ) : null}
                          </>
                        ) : (
                          <StableCtaLink
                            to={directRequestPath}
                            debugId={`marketplace.front.need.${needId || index}.open-request`}
                            stableHeight={42}
                            style={{
                              ...marketplaceInlineActionStyle("secondary", false, isCompact),
                              borderRadius: 12,
                              fontSize: isCompact ? 11 : 12,
                            }}
                          >
                            Open request in DemandBox
                          </StableCtaLink>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div
                  data-gmfn-debug-id="marketplace.front.needs-empty"
                  style={{
                    ...marketplaceLiveRowStyle(isCompact),
                    ...(isCompact
                      ? {
                          position: "relative",
                          display: "block",
                          minHeight: 128,
                          padding: "20px 18px",
                          border: 0,
                          borderRadius: 16,
                          background:
                            "linear-gradient(135deg, rgba(247,252,247,0.98) 0%, rgba(235,246,236,0.96) 100%)",
                          overflow: "hidden",
                        }
                      : {}),
                  }}
                >
                  <div style={{ position: "relative", zIndex: 1, maxWidth: "84%" }}>
                    <div
                      style={{
                        ...marketplaceLiveMetaStyle(isCompact),
                        ...(isCompact
                          ? {
                              color: "#07172C",
                              fontSize: 21,
                              fontWeight: 1000,
                              lineHeight: 1.15,
                            }
                          : {}),
                      }}
                    >
                      {isCompact
                        ? "No open requests yet"
                        : "No open requests are showing in this community yet."}
                    </div>
                    {isCompact ? (
                      <div
                        style={{
                          marginTop: 9,
                          color: "#202331",
                          fontSize: 16,
                          fontWeight: 650,
                          lineHeight: 1.45,
                        }}
                      >
                        Be the first to post a need in this community.
                      </div>
                    ) : null}
                  </div>
                  {isCompact ? (
                    <span
                      aria-hidden="true"
                      style={{
                        position: "absolute",
                        right: 10,
                        bottom: -7,
                        color: "rgba(43,113,59,0.08)",
                        fontSize: 58,
                        fontWeight: 1000,
                        letterSpacing: "-0.06em",
                        lineHeight: 1,
                        userSelect: "none",
                      }}
                    >
                      GSN
                    </span>
                  ) : null}
                </div>
              )}
              {isCompact && marketplaceNeedRows.length > visibleMarketNeeds.length ? (
                <StableCtaLink
                  to={demandBoxAllRequestsPath}
                  debugId="marketplace.front.needs.more-requests"
                  stableHeight={40}
                  style={{
                    border: 0,
                    background: "transparent",
                    color: "#29445E",
                    fontSize: 11.5,
                    fontWeight: 900,
                    boxShadow: "none",
                  }}
                >
                  +{marketplaceNeedRows.length - visibleMarketNeeds.length} more request{marketplaceNeedRows.length - visibleMarketNeeds.length === 1 ? "" : "s"} in DemandBox
                </StableCtaLink>
              ) : null}
            </div>
          </div>

          <div
            data-gmfn-debug-id="marketplace.front.shops"
            style={marketplaceLiveMarketCardStyle("shops", isCompact)}
          >
            <div
              data-gmfn-debug-id="marketplace.front.shops-header"
              style={{
                display: "grid",
                gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1fr) auto",
                gap: 10,
                alignItems: "center",
              }}
            >
              <div style={{ minWidth: 0, display: "flex", gap: 10, alignItems: "center" }}>
                {isCompact ? (
                  <span
                    aria-hidden="true"
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 14,
                      display: "grid",
                      placeItems: "center",
                      flex: "0 0 auto",
                      color: "#16824A",
                      background: "#E7F6EA",
                    }}
                  >
                    <MarketplaceGlyph name="shop" size={23} />
                  </span>
                ) : null}
                <div style={{ minWidth: 0 }}>
                  {!isCompact ? (
                    <div style={{ ...sectionLabel(), color: "#805A0F" }}>Shops & Services</div>
                  ) : null}
                  <div
                    style={{
                      marginTop: isCompact ? 0 : 6,
                      ...marketplaceLiveCardTitleStyle(isCompact),
                    }}
                  >
                    {isCompact ? "Shops & Services" : "Who can provide something"}
                  </div>
                  <div style={{ marginTop: 3, ...marketplaceLiveMetaStyle(isCompact) }}>
                    {isCompact
                      ? "Browse eligible shops and service providers in this community."
                      : "Open the community directory to find eligible shops and service providers."}
                  </div>
                </div>
              </div>
              <StableButton
                type="button"
                debugId="marketplace.job.find-people-services"
                aria-label="Open Shops and Services in this marketplace"
                onClick={(event) =>
                  openMarketplaceSection(event, "members", "marketplace-members-shops")
                }
                stableHeight={isCompact ? 42 : 46}
                style={{
                  ...marketplaceActionStyle("secondary"),
                  width: isCompact ? "100%" : 176,
                  padding: isCompact ? "8px 10px" : undefined,
                  fontSize: isCompact ? 11.5 : undefined,
                  color: isCompact ? "#0B6B3B" : undefined,
                  background: isCompact ? "#F2FAF4" : undefined,
                  ...(isCompact
                    ? authenticatedStaticNeonAction("cyanGold")
                    : {}),
                }}
              >
                Open directory &rarr;
              </StableButton>
            </div>

            {!isCompact ? (
              <div
                style={{
                  marginTop: 10,
                  display: "flex",
                  gap: 7,
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                <span style={marketplaceFrontTagStyle("#805A0F", "#F7EED8", isCompact)}>
                  Public shops
                </span>
                <span style={marketplaceFrontTagStyle("#173750", "#EEF3F7", isCompact)}>
                  {marketplaceShopDirectoryTotal.toLocaleString()} visible
                </span>
              </div>
            ) : null}

            <details
              data-marketplace-saved-products="true"
              onToggle={(event) => {
                if (event.currentTarget.open) {
                  void loadSavedMarketplaceProducts();
                }
              }}
              style={{
                marginTop: 10,
                borderTop: "1px solid rgba(11,107,59,0.14)",
                paddingTop: 8,
              }}
            >
              <StableDisclosureSummary
                debugId="marketplace.saved-products.toggle"
                stableHeight={40}
                style={{
                  color: "#0B6B3B",
                  fontSize: 12.5,
                  fontWeight: 950,
                }}
              >
                Saved items
              </StableDisclosureSummary>
              <div
                data-marketplace-saved-products-list="true"
                style={{
                  marginTop: 8,
                  display: "grid",
                  gap: 8,
                  maxHeight: isCompact ? 260 : 320,
                  overflowY: "auto",
                  overscrollBehavior: "contain",
                }}
              >
                <div style={{ ...marketplaceLiveMetaStyle(isCompact), fontSize: 11.5 }}>
                  Private to you. Products and commercial adverts are never shown as public counts.
                </div>
                {savedMarketplaceProductsLoading ? (
                  <div style={marketplaceLiveRowStyle(isCompact)}>
                    <div style={marketplaceLiveMetaStyle(isCompact)}>
                      Loading your saved items.
                    </div>
                  </div>
                ) : savedMarketplaceProductsError ? (
                  <div style={marketplaceLiveRowStyle(isCompact)}>
                    <div style={marketplaceLiveMetaStyle(isCompact)}>
                      {savedMarketplaceProductsError}
                    </div>
                    <StableButton
                      type="button"
                      debugId="marketplace.saved-products.retry"
                      onClick={() => void loadSavedMarketplaceProducts()}
                      stableHeight={40}
                      style={{
                        ...marketplaceActionStyle("secondary"),
                        marginTop: 8,
                        width: "100%",
                      }}
                    >
                      Try again
                    </StableButton>
                  </div>
                ) : savedMarketplaceProductsLoaded &&
                  !savedMarketplaceProducts.length &&
                  !savedSpotlightAdverts.length ? (
                  <div style={marketplaceLiveRowStyle(isCompact)}>
                    <div style={marketplaceLiveMetaStyle(isCompact)}>
                      You have no saved products or Spotlight adverts yet.
                    </div>
                  </div>
                ) : (
                  <>
                    {savedMarketplaceProducts.length ? (
                      <div style={{ ...marketplaceLiveMetaStyle(isCompact), fontWeight: 900 }}>
                        Saved products
                      </div>
                    ) : null}
                    {savedMarketplaceProducts.map((product) => {
                      const priceText = [product.currency, product.price]
                        .filter(Boolean)
                        .join(" ");
                      return (
                      <div
                        key={product.id}
                        data-marketplace-saved-product-id={product.id}
                        style={marketplaceLiveRowStyle(isCompact)}
                      >
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "minmax(0, 1fr) auto",
                            gap: 8,
                            alignItems: "center",
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div
                              style={{
                                color: "#07172C",
                                fontSize: isCompact ? 13.5 : 14.5,
                                fontWeight: 950,
                                lineHeight: 1.2,
                                overflowWrap: "break-word",
                              }}
                            >
                              {product.title}
                            </div>
                            <div style={{ marginTop: 3, ...marketplaceLiveMetaStyle(isCompact) }}>
                              {[product.shopName, priceText].filter(Boolean).join(" · ") ||
                                "Saved product"}
                            </div>
                          </div>
                          <StableCtaLink
                            to={savedMarketplaceProductPath(product)}
                            debugId={`marketplace.saved-products.${product.id}.open`}
                            aria-label={`Open saved product ${product.title}`}
                            stableHeight={40}
                            style={{
                              ...marketplaceActionStyle("secondary"),
                              minWidth: 84,
                              padding: "7px 9px",
                              fontSize: 11.5,
                            }}
                          >
                            Open
                          </StableCtaLink>
                        </div>
                      </div>
                      );
                    })}
                    {savedSpotlightAdverts.length ? (
                      <div style={{ ...marketplaceLiveMetaStyle(isCompact), fontWeight: 900 }}>
                        Saved Spotlight adverts
                      </div>
                    ) : null}
                    {savedSpotlightAdverts.map((advert) => (
                      <div
                        key={advert.campaignId}
                        data-marketplace-saved-spotlight-advert-id={advert.campaignId}
                        style={marketplaceLiveRowStyle(isCompact)}
                      >
                        <div
                          style={{
                            color: "#07172C",
                            fontSize: isCompact ? 13.5 : 14.5,
                            fontWeight: 950,
                            lineHeight: 1.2,
                            overflowWrap: "break-word",
                          }}
                        >
                          {advert.title}
                        </div>
                        <div style={{ marginTop: 3, ...marketplaceLiveMetaStyle(isCompact) }}>
                          {[advert.advertiser, advert.community]
                            .filter(Boolean)
                            .join(" · ") || "Saved commercial advert"}
                        </div>
                        {advert.description ? (
                          <div
                            style={{
                              marginTop: 5,
                              ...marketplaceLiveMetaStyle(isCompact),
                              display: "-webkit-box",
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: "vertical",
                              overflow: "hidden",
                            }}
                          >
                            {advert.description}
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </>
                )}
              </div>
            </details>
          </div>

          {hiddenNeedProviderMatches.length && isCompact ? (
            <StableCtaLink
              to={demandBoxAllRequestsPath}
              debugId="marketplace.front.needs.more-matches"
              stableHeight={44}
              style={{
                ...marketplaceLiveMarketCardStyle("matches", true),
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                padding: "10px 12px",
                color: "#173750",
                fontSize: 12.5,
                fontWeight: 950,
                textAlign: "left",
              }}
            >
              <span>
                {hiddenNeedProviderMatches.length} more possible match
                {hiddenNeedProviderMatches.length === 1 ? "" : "es"}
              </span>
              <span aria-hidden="true">&rarr;</span>
            </StableCtaLink>
          ) : hiddenNeedProviderMatches.length ? (
            <div
              style={{
                ...marketplaceLiveMarketCardStyle("matches", isCompact),
                gridColumn: "1 / -1",
              }}
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1fr) auto",
                  gap: 10,
                  alignItems: "start",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  {!isCompact ? (
                    <div style={{ ...sectionLabel(), color: "#0B6B3B" }}>
                      More possible matches
                    </div>
                  ) : null}
                  <div style={{ marginTop: isCompact ? 0 : 6, ...marketplaceLiveCardTitleStyle(isCompact) }}>
                    {isCompact ? "More matches" : "Shops for other requests"}
                  </div>
                  {!isCompact ? (
                    <div style={{ marginTop: 6, ...marketplaceLiveMetaStyle(isCompact) }}>
                      These shops may be able to help with requests not shown above.
                    </div>
                  ) : null}
                </div>
                <span style={stableStatusPillStyle(true)}>
                  {hiddenNeedProviderMatches.length} more
                </span>
              </div>

              <div style={{ marginTop: 12, display: "grid", gap: 8 }}>
                {hiddenNeedProviderMatches.map((item, index) =>
                  renderNeedProviderMatch(item, index, "overflow")
                )}
              </div>
            </div>
          ) : null}
        </div>

        {hasMarketplaceMoneySupportContext ? (
          <div
            data-gmfn-debug-id="marketplace.context.money-support"
            style={{
              marginTop: 10,
              borderRadius: 18,
              border: "1px solid rgba(11,99,209,0.14)",
              background:
                "linear-gradient(180deg, rgba(240,247,255,0.98) 0%, rgba(247,251,255,0.98) 100%)",
              padding: isCompact ? 10 : 12,
              display: "grid",
              gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1fr) auto",
              gap: 10,
              alignItems: "center",
              overflow: "hidden",
              overflowAnchor: "none",
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ ...sectionLabel(), color: "#0B4EA2" }}>
                Money & support
              </div>
              <div style={{ marginTop: 4, ...helperText(), fontSize: 12.5 }}>
                Review current money, ROSCA, or support context for this community.
              </div>
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: isCompact ? "1fr" : "repeat(3, minmax(112px, 1fr))",
                gap: 8,
                width: isCompact ? "100%" : "auto",
              }}
            >
              <StableButton
                type="button"
                debugId="marketplace.context.money"
                aria-label="Open marketplace money routes"
                onClick={(event) =>
                  openMarketplaceSection(event, "money", "marketplace-money-routes")
                }
                stableHeight={isCompact ? 54 : 58}
                style={marketplaceInlineActionStyle("secondary", false, isCompact)}
              >
                Money
              </StableButton>
              <StableButton
                type="button"
                debugId="marketplace.context.support"
                aria-label="Open marketplace support"
                onClick={(event) =>
                  openMarketplaceSection(event, "support", "marketplace-loans-support")
                }
                stableHeight={isCompact ? 54 : 58}
                style={marketplaceInlineActionStyle("secondary", false, isCompact)}
              >
                Support
              </StableButton>
              <StableButton
                type="button"
                debugId="marketplace.context.rosca"
                aria-label="Open marketplace ROSCA"
                onClick={(event) =>
                  openMarketplaceSection(event, "rosca", "marketplace-rosca")
                }
                stableHeight={isCompact ? 54 : 58}
                style={marketplaceInlineActionStyle("secondary", false, isCompact)}
              >
                ROSCA
              </StableButton>
            </div>
            </div>
        ) : null}

        {isCompact ? (
          <details
            data-gmfn-debug-id="marketplace.progressive-tools"
            style={{
              marginTop: 10,
              borderRadius: 20,
              border: "1px solid rgba(19,81,52,0.12)",
              background: "rgba(255,255,255,0.96)",
              padding: 12,
              boxShadow: "0 10px 24px rgba(10,24,49,0.06)",
              overflow: "hidden",
            }}
          >
            <StableDisclosureSummary
              debugId="marketplace.progressive-tools.phone-toggle"
              stableHeight={44}
              style={{
                color: "#173750",
                fontSize: 13.5,
                fontWeight: 950,
              }}
            >
              More things you can do
            </StableDisclosureSummary>
            <div
              data-gmfn-debug-id="marketplace.progressive-actions"
              style={{
                marginTop: 10,
                display: "grid",
                gridTemplateColumns: "1fr",
                gap: 8,
              }}
            >
              <StableButton
                type="button"
                debugId="marketplace.progressive.support-members"
                aria-label="Support members in this community"
                onClick={(event) =>
                  openMarketplaceSection(event, "support", "marketplace-loans-support")
                }
                stableHeight={66}
                style={{
                  ...marketplaceInlineActionStyle("secondary", false, true),
                  display: "grid",
                  gridTemplateColumns: "30px minmax(0, 1fr)",
                  gap: 7,
                  alignItems: "center",
                  textAlign: "left",
                  padding: 9,
                  color: "#07172C",
                  background: "#F5FBF7",
                }}
              >
                <MarketplaceGlyph name="members" size={22} />
                <span>
                  <span style={{ display: "block", fontSize: 12, fontWeight: 950 }}>
                    Support members
                  </span>
                  <span style={{ display: "block", marginTop: 4, color: "#52677C", fontSize: 10.5, lineHeight: 1.2 }}>
                    Buy local and grow together
                  </span>
                </span>
              </StableButton>
              <StableButton
                type="button"
                debugId="marketplace.progressive.share-resource"
                aria-label="Share a community resource"
                onClick={(event) =>
                  openMarketplaceSection(event, "tools", "marketplace-owned-links")
                }
                stableHeight={66}
                style={{
                  ...marketplaceInlineActionStyle("secondary", false, true),
                  display: "grid",
                  gridTemplateColumns: "30px minmax(0, 1fr)",
                  gap: 7,
                  alignItems: "center",
                  textAlign: "left",
                  padding: 9,
                  color: "#07172C",
                  background: "#FAFCF7",
                }}
              >
                <MarketplaceGlyph name="links" size={22} />
                <span>
                  <span style={{ display: "block", fontSize: 12, fontWeight: 950 }}>
                    Share a resource
                  </span>
                  <span style={{ display: "block", marginTop: 4, color: "#52677C", fontSize: 10.5, lineHeight: 1.2 }}>
                    Give or get support
                  </span>
                </span>
              </StableButton>
            </div>
          </details>
        ) : (        <details
          data-gmfn-debug-id="marketplace.progressive-tools"
          style={{
            marginTop: 10,
            borderRadius: 18,
            border: "1px solid rgba(214,170,69,0.18)",
            background: "rgba(255,253,247,0.72)",
            padding: isCompact ? "8px 10px" : "10px 12px",
            overflow: "hidden",
            overflowAnchor: "none",
          }}
        >
          <StableDisclosureSummary
            debugId="marketplace.progressive-tools.toggle"
            stableHeight={44}
            style={{
              color: "#173750",
              fontSize: 13,
              fontWeight: 950,
            }}
          >
            More things you can do
          </StableDisclosureSummary>
          <div
            style={{
              marginTop: 10,
              display: "grid",
              gridTemplateColumns: isCompact ? "1fr" : "repeat(4, minmax(0, 1fr))",
              gap: 8,
            }}
          >
            <StableButton
              type="button"
              debugId="marketplace.progressive.money-support"
              aria-label="Open money and support routes"
              onClick={(event) =>
                openMarketplaceSection(event, "support", "marketplace-loans-support")
              }
              stableHeight={isCompact ? 54 : 58}
              style={marketplaceInlineActionStyle("secondary", false, isCompact)}
            >
              Money & support
            </StableButton>
            <StableButton
              type="button"
              debugId="marketplace.progressive.community-board"
              aria-label="Open market-relevant community board signals"
              onClick={(event) =>
                openMarketplaceSection(event, "board", "marketplace-board")
              }
              stableHeight={isCompact ? 54 : 58}
              style={marketplaceInlineActionStyle("secondary", false, isCompact)}
            >
              Community board
            </StableButton>
            <StableButton
              type="button"
              debugId="marketplace.progressive.tools"
              aria-label="Open marketplace access and public links"
              onClick={(event) =>
                openMarketplaceSection(event, "tools", "marketplace-owned-links")
              }
              stableHeight={isCompact ? 54 : 58}
              style={marketplaceInlineActionStyle("secondary", false, isCompact)}
            >
              Links to share
            </StableButton>
            <StableButton
              type="button"
              debugId="marketplace.progressive.marketing"
              aria-label="Open marketplace owner marketing tools"
              onClick={(event) => {
                openMarketplaceSection(event, "tools", "marketplace-owned-links");
                setActiveLinkCenterTool("repost");
              }}
              stableHeight={isCompact ? 54 : 58}
              style={marketplaceInlineActionStyle("secondary", false, isCompact)}
            >
              Promote a shop
            </StableButton>
          </div>
        </details>
        )}

        <div
          data-marketplace-wisdom-lens="true"
          data-gsn-neon-surface="wisdom-lens"
          data-gmfn-debug-id="marketplace.front.suggested-next-step"
          style={{
            marginTop: 10,
            borderRadius: isCompact ? 16 : 18,
            border: "1px solid rgba(214,170,69,0.22)",
            background:
              "linear-gradient(180deg, rgba(255,253,247,0.99) 0%, rgba(247,251,255,0.98) 100%)",
            padding: isCompact ? 10 : 12,
            display: "grid",
            gridTemplateColumns: isCompact ? "34px minmax(0, 1fr)" : "42px minmax(0, 1fr) auto",
            gap: isCompact ? 10 : 12,
            alignItems: "center",
            boxShadow:
              "0 8px 18px rgba(10,24,49,0.055), inset 0 1px 0 rgba(255,255,255,0.9)",
            overflow: "hidden",
            ...authenticatedStaticNeonFrame(
              "cyanGold",
              isCompact ? "vivid" : "soft"
            ),
            overflowAnchor: "none",
          }}
        >
          <span
            aria-hidden="true"
            style={{
              ...marketplaceHeroStatIconStyle(
                "linear-gradient(180deg, #B98921 0%, #6E4B08 100%)",
                isCompact
              ),
              width: isCompact ? 34 : 40,
              height: isCompact ? 34 : 40,
              borderRadius: isCompact ? 12 : 14,
            }}
          >
            <MarketplaceGlyph name="spark" size={isCompact ? 18 : 22} />
          </span>

          <div data-gmfn-debug-id="marketplace.front.suggested-copy" style={{ minWidth: 0 }}>
            <div style={{ ...sectionLabel(), color: "#8A5A08" }}>
              Suggested next step
            </div>
            <div
              style={{
                marginTop: 4,
                color: "#07172C",
                fontSize: isCompact ? 14 : 16,
                fontWeight: 950,
                lineHeight: 1.22,
                overflowWrap: "break-word",
              }}
            >
              {marketplaceWisdomPair.title}
            </div>
            <div
              style={{
                marginTop: 5,
                color: "#42596F",
                fontSize: isCompact ? 12.5 : 13.5,
                fontWeight: 800,
                lineHeight: 1.35,
                overflowWrap: "break-word",
              }}
            >
              {marketplaceWisdomPair.proverb}
            </div>
            <div
              style={{
                marginTop: 8,
                display: isCompact ? "none" : "flex",
                gap: 7,
                flexWrap: "wrap",
                alignItems: "center",
              }}
            >
              <span
                style={marketplaceFrontTagStyle(
                  marketplaceWisdomAction.color,
                  marketplaceWisdomAction.background,
                  isCompact
                )}
              >
                Best next move
              </span>
              <span
                style={{
                  color: "#173750",
                  fontSize: isCompact ? 12 : 13,
                  fontWeight: 850,
                  lineHeight: 1.35,
                  overflowWrap: "break-word",
                }}
              >
                {marketplaceWisdomPair.actionPrompt || marketplaceWisdomAction.detail}
              </span>
            </div>
          </div>

          <StableButton
            type="button"
            debugId="marketplace.row.wisdom-action"
            aria-label={`${marketplaceWisdomAction.label} from marketplace suggested next step`}
            onClick={openMarketplaceWisdomLens}
            style={{
              ...marketplaceActionStyle("primary"),
              width: isCompact ? "100%" : 150,
              gridColumn: isCompact ? "1 / -1" : undefined,
              minWidth: 0,
              padding: isCompact ? "9px 8px" : undefined,
              fontSize: isCompact ? 11.5 : undefined,
              ...(isCompact
                ? authenticatedStaticNeonAction("cyanGold")
                : {}),
            }}
          >
            <span
              aria-hidden="true"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                marginRight: 7,
              }}
            >
              <MarketplaceGlyph name={marketplaceWisdomAction.glyph} size={17} />
            </span>
            {marketplaceWisdomAction.label}
          </StableButton>
        </div>

        {hasMarketplaceMoneySupportContext ? (
          <div style={marketplaceFrontSummaryGridStyle(isCompact)}>
          <div style={marketplaceFrontSummaryCardStyle(isCompact)}>
            <div style={{ ...sectionLabel(), color: "#0B6B3B" }}>
              Your recorded money here
            </div>
            <div
              style={{
                marginTop: 8,
                color: "#0B6B3B",
                fontSize: isCompact ? 22 : 28,
                fontWeight: 950,
                lineHeight: 1.05,
                overflowWrap: "anywhere",
              }}
            >
              {marketplaceFinanceSummaryValue}
            </div>
            <div style={{ marginTop: 8, ...helperText(), fontSize: 12.5 }}>
              Your recorded money position in this community.
            </div>
            <div style={{ marginTop: 10, ...marketplaceFrontTagRowStyle(isCompact) }}>
              <span style={marketplaceFrontTagStyle("#0B6B3B", "#DFF3E8", isCompact)}>
                Money position
              </span>
              <span style={marketplaceFrontTagStyle("#0B6B3B", "#DFF3E8", isCompact)}>
                {localFinanceStandingTone}
              </span>
            </div>
            <details
              style={{
                marginTop: 10,
                borderTop: "1px solid rgba(11,107,59,0.12)",
                paddingTop: 10,
              }}
            >
              <StableDisclosureSummary
                debugId="marketplace.finance-standing.details"
                stableHeight={34}
                style={{
                  color: "#0B6B3B",
                  fontSize: 13,
                  fontWeight: 950,
                }}
              >
                See money details
              </StableDisclosureSummary>
              <div
                style={{
                  marginTop: 10,
                  display: "grid",
                  gridTemplateColumns: isCompact
                    ? "1fr"
                    : "repeat(4, minmax(0, 1fr))",
                  gap: 8,
                }}
              >
                {[
                  [
                    "Pool balance",
                    financeText(localPoolBalance, visiblePoolCurrency),
                  ],
                  ["Total you owe", financeText(localOwingTotal, visiblePoolCurrency)],
                  [
                    "Held for guarantees",
                    financeText(localLockedGuaranteeTotal, visiblePoolCurrency),
                  ],
                  ["Guarantee earnings", currentGuaranteeEarningText],
                ].map(([label, value]) => (
                  <div key={label} style={marketplaceProfileStatStyle()}>
                    <div style={{ ...sectionLabel(), fontSize: 10 }}>{label}</div>
                    <div
                      style={{
                        marginTop: 5,
                        color: "#07172C",
                        fontSize: 13,
                        fontWeight: 950,
                        lineHeight: 1.2,
                        overflowWrap: "anywhere",
                      }}
                    >
                      {value}
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ marginTop: 8, ...helperText(), fontSize: 12 }}>
                These figures are only for this community. Guarantee earnings
                appear only when GSN has a current or pending amount to show.
              </div>
            </details>
            <StableCtaLink
              to={routeWithCommunity(APP_ROUTES.FINANCE, activeCommunityId)}
              debugId="marketplace.finance-standing.open-finance"
              stableHeight={44}
              style={{
                ...marketplaceActionStyle("primary"),
                width: "100%",
                minHeight: 44,
                height: 44,
                maxHeight: 44,
                marginTop: 10,
                borderRadius: 14,
              }}
            >
              Open Finance
            </StableCtaLink>
          </div>
          </div>
        ) : null}

          {intentGuideOpen ? (
            <div style={intentGuideCardStyle()}>
              <div style={{ ...helperText(), marginBottom: 12 }}>
                Type what you want to do, such as add money, ask for support,
                open your shop, invite someone, or check a record.
              </div>

              <form
                onSubmit={handleIntentSubmit}
                style={{
                  display: "grid",
                  gridTemplateColumns: isCompact
                    ? "1fr"
                    : "minmax(0, 1fr) auto",
                  gap: 10,
                  alignItems: "center",
                }}
              >
                <input
                  {...marketplaceFieldTouchProps("marketplace.intent.query")}
                  value={intentQuery}
                  onChange={(event) => setIntentQuery(event.target.value)}
                  placeholder="Try: add money or ask for support"
                  aria-label="Type what you want to do next"
                  style={{
                    ...inputStyle(),
                    fontWeight: 800,
                  }}
                />

                <StableButton
                  type="submit"
                  debugId="marketplace.intent.submit"
                  style={marketplaceActionStyle("primary")}
                >
                  {matchedIntent ? `Open ${matchedIntent.label}` : "Show me where"}
                </StableButton>
              </form>

              <div
                style={{
                  marginTop: 12,
                  display: "grid",
                  gridTemplateColumns: isCompact
                    ? "1fr"
                    : "repeat(4, minmax(0, 1fr))",
                  gap: 10,
                }}
              >
                {marketplaceIntentItems
                  .filter((item) => item.visible !== false)
                  .map((item) => (
                    <StableButton
                      key={item.id}
                      type="button"
                      debugId={`marketplace.intent.${item.id}`}
                      onClick={(event) => openMarketplaceIntent(event, item)}
                      style={intentChoiceStyle(item.tone)}
                    >
                      <span
                        style={{
                          color: "#0B1F33",
                          fontSize: 15,
                          fontWeight: 950,
                          lineHeight: 1.2,
                        }}
                      >
                        {item.label}
                      </span>
                      <span
                        style={{
                          color: "#52677C",
                          fontSize: 12,
                          fontWeight: 800,
                          lineHeight: 1.35,
                        }}
                      >
                        {item.detail}
                      </span>
                    </StableButton>
                  ))}
              </div>
              </div>
          ) : null}
      </section>
      {sectionsOpen.board || sectionsTouched.board ? (
        <Suspense fallback={null}>
          <MarketplaceBoardSection
            isCompact={isCompact}
            isOpen={sectionsOpen.board}
            activeCommunityId={activeCommunityId}
            activeCommunityName={activeCommunityName}
            canPostMarketplaceNotice={canPostMarketplaceNotice}
            canManageMarketplaceNoticeSettings={canManageMarketplaceNoticeSettings}
            activeNoticePostingPolicy={activeNoticePostingPolicy}
            marketplaceNoticeSettingsSaving={marketplaceNoticeSettingsSaving}
            marketplaceNoticesLoading={marketplaceNoticesLoading}
            marketplaceNotices={marketplaceNotices}
            marketplaceDemandSignalCount={marketplaceDemandSignalCount}
            marketplaceDemandSignals={marketplaceDemandSignals}
            marketplaceListingReviewLoading={marketplaceListingReviewLoading}
            marketplaceListingReviewSubmissions={marketplaceListingReviewSubmissions}
            marketplaceListingReviewBusyId={marketplaceListingReviewBusyId}
            marketplaceSurfaceTouchProps={marketplaceSurfaceTouchProps}
            onPostAnnouncement={(event) =>
              runMarketplaceAction(event, () => {
                setMarketplaceNoticeModalMode("notice");
                setMarketplaceNoticeModalOpen(true);
              })
            }
            onUpdateNoticePolicy={updateMarketplaceNoticePolicy}
            onToggleBoard={(event) => toggleSectionFromButton(event, "board")}
            onOpenNoticeSenderWhatsApp={openMarketplaceNoticeSenderWhatsApp}
            onDecideMarketplaceListingReview={decideMarketplaceListingReview}
          />
        </Suspense>
      ) : null}
      {sectionsOpen.money || sectionsTouched.money ? (
        <Suspense fallback={null}>
          <MarketplaceMoneySection
            isCompact={isCompact}
            isOpen={sectionsOpen.money}
            visiblePoolAmount={visiblePoolAmount}
            visiblePoolCurrency={visiblePoolCurrency}
            communitySettlementReady={communitySettlementReady}
            payoutReady={payoutReady}
            moneySurface={moneySurface}
            marketplaceMoneyOutTo={marketplaceMoneyOutTo}
            payInEditorOpen={payInEditorOpen}
            payInAccountDraft={payInAccountDraft}
            savingPayInAccount={savingPayInAccount}
            onToggleMoney={(event) => toggleSectionFromButton(event, "money")}
            onTogglePayInEditor={() => {
              pendingMarketplaceSectionRef.current = "";
              cancelMarketplaceSectionScroll();
              setPayInEditorOpen((value) => !value);
            }}
            onUpdatePayInAccountDraft={updatePayInAccountDraft}
            onSavePayInAccount={() => {
              void savePayInAccount();
            }}
            onClosePayInEditor={() => setPayInEditorOpen(false)}
            openMarketplaceCta={openMarketplaceCta}
          />
        </Suspense>
      ) : null}

      {sectionsOpen.rosca ? (
        <Suspense fallback={null}>
          <MarketplaceRoscaSection
            isCompact={isCompact}
            isOpen={sectionsOpen.rosca}
            sectionRef={roscaSectionRef}
            roscaCyclesFeatureOff={roscaCyclesFeatureOff}
            roscaCyclesFeatureOffText={roscaCyclesFeatureOffText}
            roscaYearlyActive={roscaYearlyActive}
            roscaTitle={roscaTitle}
            roscaContributionAmount={roscaContributionAmount}
            roscaCurrency={roscaCurrency}
            roscaIntervalDays={roscaIntervalDays}
            selectedRoscaMemberIds={selectedRoscaMemberIds}
            selectedRoscaMemberSet={selectedRoscaMemberSet}
            selectedRoscaMembers={selectedRoscaMembers}
            roscaSelectableMembers={roscaSelectableMembers}
            creatingRoscaPackage={creatingRoscaPackage}
            startingRoscaCycle={startingRoscaCycle}
            recordingRoscaPayoutKey={recordingRoscaPayoutKey}
            latestRoscaCycle={latestRoscaCycle}
            nextRoscaPayoutRound={nextRoscaPayoutRound}
            roscaPackage={roscaPackage}
            latestRoscaPackagePayment={latestRoscaPackagePayment}
            memberCount={members.length}
            pageCard={pageCard}
            marketplaceOsIconStyle={marketplaceOsIconStyle}
            badge={badge}
            marketplaceActionStyle={marketplaceActionStyle}
            sectionLabel={sectionLabel}
            helperText={helperText}
            innerCard={innerCard}
            inputStyle={inputStyle}
            marketplaceFieldTouchProps={marketplaceFieldTouchProps}
            stableStatusPillStyle={stableStatusPillStyle}
            marketplaceSurfaceTouchProps={marketplaceSurfaceTouchProps}
            marketplaceInlineActionsStyle={marketplaceInlineActionsStyle}
            marketplaceInlineActionStyle={marketplaceInlineActionStyle}
            marketplaceProfileStatStyle={marketplaceProfileStatStyle}
            runMarketplaceAction={runMarketplaceAction}
            showNotice={showNotice}
            setRoscaTitle={setRoscaTitle}
            setRoscaContributionAmount={setRoscaContributionAmount}
            setRoscaCurrency={setRoscaCurrency}
            setRoscaIntervalDays={setRoscaIntervalDays}
            setSelectedRoscaMemberIds={setSelectedRoscaMemberIds}
            onToggleRosca={(event) => toggleSectionFromButton(event, "rosca")}
            createRoscaYearlyInstruction={createRoscaYearlyInstruction}
            startMarketplaceRoscaCycle={startMarketplaceRoscaCycle}
            recordMarketplaceRoscaPayout={recordMarketplaceRoscaPayout}
            onUploadedRoscaPackagePayment={(payment) => {
              setCreatedRoscaPackageInstruction(payment as ExpectedPaymentRecord);
              setCommunityPackageItems((prev) =>
                prev.map((item) =>
                  firstTruthy(item.package_code) === "rosca_cycle"
                    ? {
                        ...item,
                        latest_payment: payment as ExpectedPaymentRecord,
                      }
                    : item
                )
              );
              showNotice(
                "success",
                "ROSCA yearly service payment proof uploaded for finance review."
              );
            }}
          />
        </Suspense>
      ) : null}

      {sectionsOpen.tools ? (
        <Suspense fallback={null}>
          <MarketplaceToolsSection
            data={{
              MarketplaceGlyph,
              activeCommunityId,
              activeCommunityName,
              activeLinkCenterTool,
              canManageMarketplaceLinks,
              canPlaceMarketplaceRepost,
              availableMarketplaceRepostCredits,
              badge,
              creatingInviteLink,
              displayGsnLabel,
              emailFreshPublicShopLink,
              firstPublicIdentity,
              firstTruthy,
              handleCreateInviteLink,
              JOIN_KNOWN_DURATION_OPTIONS,
              JOIN_RELATIONSHIP_OPTIONS,
              joinRecipientReady,
              joinRelationshipReady,
              joinSenderReady,
              joinShareMessageCardStyle,
              loadMarketplaceRepostTargetSuggestions,
              marketplaceJoinActionsStyle,
              marketplaceJoinFieldLabelStyle,
              marketplaceJoinFieldShellStyle,
              marketplaceJoinLinkGuidance,
              maskedMarketplaceFaceLabel,
              openReadyPublicShopLink,
              positiveNumber,
              publicShopSocialPackage,
              publicShopSocialPreviewLink,
              repostProductLabel,
              repostProductPriceLabel,
              resolvedRepostDurationDays,
              resolvedRepostTargetCommunityInput,
              routeRepostBlockNumber,
              routeRepostProductId,
              safeCopy,
              setJoinRelationshipEvidenceRecordedKey,
              shopEmailSubject,
              cancelMarketplaceSectionScroll,
              compactStatusPillStyle,
              copyFreshPublicShopLink,
              copyJoinInviteMessage,
              copyMarketplaceLink,
              createMarketplaceRepostPaymentInstruction,
              creatingRepostPaymentInstruction,
              formatRailMoney,
              helperText,
              inputStyle,
              inviteLink,
              isCompact,
              joinEmailSubject,
              joinInviteDoorwayMessage,
              joinInviteManualCopyMessage,
              joinInviteShareReady,
              joinInviteTrustReady,
              joinRelationshipStatusText,
              latestRepostPayment,
              latestRepostPaymentAmount,
              latestRepostPaymentReference,
              latestRepostPaymentStatus,
              linkReserveTextStyle,
              loadingRepostCredits,
              loadingRepostProducts,
              loadingRepostTargetSuggestions,
              marketplaceActionStyle,
              marketplaceEmailMessage,
              marketplaceEmailSubject,
              marketplaceFieldTouchProps,
              marketplaceInlineActionStyle,
              marketplaceInlineActionsStyle,
              marketplaceJoinFixedFieldStyle,
              marketplaceJoinLinkMissingMessage,
              marketplaceJoinPreviewPendingMessage,
              marketplaceLinkActiveToolStackStyle,
              marketplaceLinkChooserButtonStyle,
              marketplaceLinkChooserDetailStyle,
              marketplaceLinkChooserGridStyle,
              marketplaceLinkChooserTextStyle,
              marketplaceLinkChooserTitleStyle,
              marketplaceLinkHeroBodyStyle,
              marketplaceLinkHeroIconStyle,
              marketplaceLinkHeroPillRowStyle,
              marketplaceLinkHeroPillStyle,
              marketplaceLinkHeroStyle,
              marketplaceLinkHeroSubtitleStyle,
              marketplaceLinkHeroTitleStyle,
              marketplaceLinkMiniIconStyle,
              marketplaceLinkRowHeaderStyle,
              marketplaceLinkRowIconStyle,
              marketplaceLinkRowStatusStyle,
              marketplaceLinkRowStyle,
              marketplaceLinkRowSubStyle,
              marketplaceLinkRowTitleStyle,
              marketplaceLinkToolHeaderStyle,
              marketplaceRepostLocked,
              marketplaceSectionStyle,
              marketplaceSurfaceTouchProps,
              missingMarketplaceRepostCredits,
              openMarketplaceEmail,
              openMarketplaceExternalLink,
              shareJoinInviteToWhatsApp,
              openMarketplaceRoute,
              openMarketplaceSection,
              pageCard,
              pendingMarketplaceSectionRef,
              personalizedInviteLink,
              personalizedInviteMaskedLabel,
              placingMarketplaceRepost,
              preparePublicShopLink,
              preparingPublicShopLink,
              publicCommunityWorkspaceLink,
              publicShopActionUnavailableMessage,
              publicShopActionsLocked,
              publicShopRecord,
              publicShopSocialLink,
              publicShopUnavailableText,
              publicShopViewLink,
              refreshMarketplaceRepostCredits,
              requiredMarketplaceRepostAmount,
              requiredMarketplaceRepostCredits,
              requireJoinInviteTrustEvidence,
              repostDurationDays,
              repostTargetMarketplaceId,
              repostTargetSuggestionError,
              repostTargetSuggestions,
              runMarketplaceAction,
              safeStr,
              sectionLabel,
              sectionsOpen,
              selectedRepostProduct,
              selectedRepostProductImageSrc,
              selectedRepostProductPublicLink,
              selectedRepostProductVideoSrc,
              setActiveLinkCenterTool,
              setCreatedRepostInstruction,
              setJoinInviteNote,
              setJoinKnownDuration,
              setJoinRecipientName,
              setJoinRelationshipContext,
              setJoinRelationshipType,
              setJoinSenderName,
              setRepostDurationDays,
              setRepostExpectedPayments,
              setRepostTargetMarketplaceId,
              setSelectedRepostProductId,
              showNotice,
              stableStatusPillStyle,
              submitMarketplaceRepost,
              toggleSectionFromButton,
              visibleRepostProducts,
              joinSenderName,
              joinRecipientName,
              joinInviteNote,
              joinRelationshipType,
              joinKnownDuration,
              joinRelationshipContext,
            }}
          />
        </Suspense>
      ) : null}
      {sectionsOpen.trade ? (
        <Suspense fallback={null}>
          <MarketplaceTradeEvidenceSection
            landingRef={handleTradeEvidenceLanding}
            data={{
              MarketplaceGlyph,
              consumeMarketplaceButtonEvent,
              helperText,
              innerCard,
              inputStyle,
              isCompact,
              loadingProtectedTradeDetail,
              loadingProtectedTrades,
              marketplaceDepartmentHeaderStyle,
              marketplaceDepartmentShellStyle,
              marketplaceFieldTouchProps,
              marketplaceActionStyle,
              marketplaceOsIconStyle,
              marketplaceSectionStyle,
              marketplaceSurfaceTouchProps,
              pageCard,
              positiveNumber,
              protectedTradeEventLine,
              protectedTradeEvidencePaperText,
              protectedTradeStatusLabel,
              protectedTrades,
              recentProtectedTradeEvents,
              recentProtectedTrades,
              refreshProtectedTrades,
              safeCopy,
              safeStr,
              sectionLabel,
              sectionsOpen,
              selectedProtectedTrade,
              selectedProtectedTradeHasDetail,
              selectedProtectedTradeId,
              setSelectedProtectedTradeId,
              showNotice,
              stableStatusPillStyle,
              toggleSectionFromButton,
            }}
          />
        </Suspense>
      ) : null}
      {sectionsOpen.members ? (
        <Suspense fallback={null}>
          <MarketplaceMembersSection
            isCompact={isCompact}
            activeCommunityId={activeCommunityId}
            activeCommunityName={activeCommunityName}
            canManageCommunityConfirmation={isMarketplaceNoticeOfficer}
            memberRows={memberRows}
            visibleTradeMemberRows={visibleTradeMemberRows}
            hiddenTradeMemberRows={hiddenTradeMemberRows}
            visibleTradeShopCount={visibleTradeShopCount}
            marketplaceCommunityDomainRows={marketplaceCommunityDomainRows}
            marketplaceSurfaceTouchProps={marketplaceSurfaceTouchProps}
            marketplaceFieldTouchProps={marketplaceFieldTouchProps}
            safeDateTime={safeDateTime}
            onToggleMembers={(event) => toggleSectionFromButton(event, "members")}
            onOpenCommunityDomain={openMarketplaceCommunityDomain}
          />
        </Suspense>
      ) : null}
      {sectionsOpen.support ? (
        <Suspense fallback={null}>
          <MarketplaceSupportSection
            data={{
          isCompact,
          supportSectionRef,
          pageCard,
          activeLoanCount,
          badge,
          toggleSectionFromButton,
          marketplaceActionStyle,
          marketplaceSurfaceTouchProps,
          marketplaceDepartmentShellStyle,
          activeCommunityName,
          activeCommunityId,
          currentGmfnId,
          hasMoneyOutSupportTask,
          moneyOutSupportAmountText,
          poolCurrency,
          moneyOutSupportGapText,
          runMarketplaceAction,
          setSupportDeskMode,
          scheduleMarketplaceSectionScroll,
          supportLoanDeskOpen,
          openMarketplaceSection,
          sectionLabel,
          helperText,
          innerCard,
          loanDraftId,
          requiredGuarantorCount,
          suggestedSupporters,
          loanAmount,
          setLoanAmount,
          supportProcessBusy,
          inputStyle,
          loanDurationDays,
          setLoanDurationDays,
          loanRepaymentCadence,
          setLoanRepaymentCadence,
          loanPurpose,
          setLoanPurpose,
          textAreaStyle,
          agreementAmount,
          agreementServiceFee,
          agreementNetAmount,
          agreementDueAt,
          agreementRepaymentCadence,
          softCard,
          marketplaceInlineActionsStyle,
          startingLoanDraft,
          handleStartLoanDraft,
          marketplaceInlineActionStyle,
          loadingSuggestions,
          handleRefreshSuggestions,
          cancellingLoanDraft,
          handleCancelLoanDraft,
          openMarketplaceCta,
          loanDraftSummary,
          safeStr,
          sentGuarantorCount,
          approvedGuarantorCount,
          supportProcessMessage,
          selectedSupporterKeys,
          toggleSuggestedSupporter,
          visibleSelectedSupporters,
          guarantorRequestsBlocked,
          showGuarantorRequestBlockedNotice,
          handleSendGuarantorRequests,
          sendingGuarantorRequests,
          loanStatusLower,
          loans,
          firstTruthy,
          getLoanAmountText,
          safeDateTime,
          marketplaceOsIconStyle,
          marketplaceFieldTouchProps
            } satisfies MarketplaceSupportSectionData}
          />
        </Suspense>
      ) : null}
    </MarketplaceShell>
  );
}

function MarketplaceNoticeToast({
  isCompact,
  notice,
  onClose,
}: {
  isCompact: boolean;
  notice: { tone: NoticeTone; text: string };
  onClose: () => void;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      style={noticeCard(notice.tone, isCompact)}
    >
      <span style={{ minWidth: 0, overflowWrap: "break-word" }}>
        {notice.text}
      </span>
      <StableButton
        type="button"
        debugId="marketplace.notice.close"
        aria-label="Close status message"
        onClick={onClose}
        stableHeight={34}
        style={noticeCloseButtonStyle(notice.tone)}
      >
        x
      </StableButton>
    </div>
  );
}
