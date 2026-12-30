import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  addProtectedTradeEvent,
  createDemandMediaAttachment,
  createMarketplaceRequestResponse,
  createProtectedTrade,
  createProtectedTradePaymentReference,
  previewProtectedTradePaymentReference,
  getProtectedTrade,
  getDemandSupplyTradeHandoff,
  getCapabilityMatchOutcome,
  getMarketplaceConversationActivity,
  createTrustSlipShareInvitation,
  getMyTrustSlip,
  listMarketplaceRequestResponses,
  listPrivateConversationMessages,
  listProtectedTrades,
  markMarketplaceRequestResponsesRead,
  markPrivateConversationRead,
  markMarketplaceRequestResponseVoicePlayed,
  removeMarketplaceRequestResponseReaction,
  publishMarketplaceConversationActivity,
  recordCapabilityMatchOutcome,
  safeCopy,
  setMarketplaceRequestResponseReaction,
  type MarketplaceRequestResponseItem,
  type CapabilityMatchOutcome,
  type ProtectedTradePaymentReference,
  type ProtectedTradeRecord,
} from "../lib/api";
import { APP_ROUTES } from "../lib/appRoutes";
import { withCommunityQuery } from "../lib/communityRouteContext";
import { revealElementWithoutJump } from "../lib/mobileRevealStability";
import { getMerchantLink, merchantReleaseDeskPath } from "../lib/merchantChannel";
import { resolveProfileImageUrl } from "../lib/profileImage";
import {
  canonicalPublicFrontendUrl,
  publicShopBlockUrl,
  publicShopRootUrl,
} from "../lib/publicLinks";
import {
  agreementFromProtectedTrade,
  parseProtectedTradeAgreementMessage,
  serializeProtectedTradeAgreementMessage,
  type ProtectedTradeAgreementMessage,
} from "../lib/protectedTradeAgreementMessage";
import { buildProtectedTradeSnapshot } from "../lib/protectedTradeSnapshot";
import {
  parseSellerPaymentMessage,
  serializeSellerPaymentMessage,
} from "../lib/protectedTradePaymentMessage";
import {
  parseIdentityCardConversationMessage,
  serializeIdentityCardConversationMessage,
} from "../lib/identityCardConversationMessage";
import { parseRecordedProductInspectionConversationMessage } from "../lib/recordedProductInspectionConversationMessage";
import {
  parseLocationConversationMessage,
  serializeLocationConversationMessage,
} from "../lib/locationConversationMessage";
import {
  parseTrustSlipConversationMessage,
  serializeTrustSlipConversationMessage,
} from "../lib/trustSlipConversationMessage";
import DemandPaymentDetailsCard from "./DemandPaymentDetailsCard";
import BankDetailsAttachmentCard from "./BankDetailsAttachmentCard";
import EmojiPicker from "./EmojiPicker";
import GsnFaintWatermarkField from "./GsnFaintWatermarkField";
import GsnTradeRecordDocument from "./GsnTradeRecordDocument";
import GsnMicrophoneIcon from "./GsnMicrophoneIcon";
import { GsnLegacyIcon } from "./GsnLegacyIcon";
import ProtectedVoiceNotePlayer from "./ProtectedVoiceNotePlayer";
import ProtectedDemandMedia from "./ProtectedDemandMedia";
import RecordedProductInspectionPanel from "./RecordedProductInspectionPanel";
import IdentityCardConversationCard from "./IdentityCardConversationCard";
import LocationConversationCard from "./LocationConversationCard";
import TrustSlipConversationCard from "./TrustSlipConversationCard";
import {
  PrimaryButton,
  SecondaryButton,
  StableButton,
  StableCtaLink,
  StableDisclosureSummary,
  SubtleButton,
} from "./StableButton";
import OriginLink from "./OriginLink";
import VoiceNoteRecorder from "./VoiceNoteRecorder";
import MerchantCheckoutControl from "./MerchantCheckoutControl";

const SELLER_QUICK_REPLIES = [
  "I can help.",
  "Unavailable.",
  "I need more details.",
] as const;

const MESSAGE_REACTION_QUICK_OPTIONS = ["👍", "❤️", "😂", "🙏"] as const;

function attachmentTileStyle(
  background: string,
  border: string,
  color: string,
  disabled = false
): React.CSSProperties {
  return {
    minWidth: 0,
    minHeight: 66,
    display: "grid",
    placeItems: "center",
    gap: 3,
    padding: "7px 5px 6px",
    borderRadius: 13,
    border: `1px solid ${border}`,
    background,
    color,
    boxShadow: "0 4px 10px rgba(17,43,74,0.06)",
    font: "inherit",
    fontSize: 10.5,
    fontWeight: 950,
    lineHeight: 1.05,
    textAlign: "center",
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.55 : 1,
  };
}

type DemandResponsePanelProps = {
  requestId: number;
  privateConversationId?: number | null;
  sourceKind?: "general_chat" | "demand_box";
  ownerUserId: number;
  currentUser: any;
  isOwner: boolean;
  compact?: boolean;
  embedded?: boolean;
  presentationMode?: "commercial" | "focused";
  allowFocusedParticipantSelection?: boolean;
  conversationScrollMode?: "bounded" | "page";
  onPresenceChange?: (status: "typing" | "in_chat" | "offline" | "unavailable") => void;
  communityId?: number;
  preferredRecipientUserId?: number;
  preferredRecipientName?: string;
  supplyProductId?: number;
  supplyShopId?: number;
  requestTitle?: string;
  transactionContext?: {
    productTitle?: string;
    shopName?: string;
    buyerName?: string;
    sellerName?: string;
    quantity?: number;
    fulfilmentMethod?: "collection" | "delivery" | "on_request";
    unitPrice?: string | null;
    currency?: string | null;
    shopPath?: string | null;
    originSource?: "shop" | "spotlight" | "vault" | "demand_box" | "business_demand";
  };
  openTradeRecords?: boolean;
  onUnreadChanged?: () => void;
};

type PendingTradeConversationNotice = {
  requestId: number;
  tradeId: number;
  authorUserId: number;
  recipientUserId: number;
  supplyProductId: number;
  supplyShopId: number;
  eventType: string;
  text: string;
  clientResponseId: string;
  createdAt: number;
};

const PENDING_TRADE_CONVERSATION_NOTICE_KEY = "gsn:demand-trade-conversation-notices:v1";
const PENDING_TRADE_CONVERSATION_NOTICE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function storedTradeConversationNotices(): PendingTradeConversationNotice[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(PENDING_TRADE_CONVERSATION_NOTICE_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    const oldestAllowed = Date.now() - PENDING_TRADE_CONVERSATION_NOTICE_MAX_AGE_MS;
    return parsed.filter((item): item is PendingTradeConversationNotice => (
      Number(item?.requestId || 0) > 0 &&
      Number(item?.tradeId || 0) > 0 &&
      Number(item?.authorUserId || 0) > 0 &&
      String(item?.eventType || "").trim().length > 0 &&
      String(item?.text || "").trim().length > 0 &&
      String(item?.clientResponseId || "").trim().length > 0 &&
      Number(item?.createdAt || 0) >= oldestAllowed
    ));
  } catch {
    return [];
  }
}

function saveTradeConversationNotices(notices: PendingTradeConversationNotice[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      PENDING_TRADE_CONVERSATION_NOTICE_KEY,
      JSON.stringify(notices.slice(-20))
    );
  } catch {
    // The saved Trade Record remains authoritative when local recovery storage is unavailable.
  }
}

function queueTradeConversationNotice(notice: PendingTradeConversationNotice) {
  const next = storedTradeConversationNotices().filter(
    (item) => item.clientResponseId !== notice.clientResponseId
  );
  next.push(notice);
  saveTradeConversationNotices(next);
  return next;
}

function clearTradeConversationNotice(clientResponseId: string) {
  const next = storedTradeConversationNotices().filter(
    (item) => item.clientResponseId !== clientResponseId
  );
  saveTradeConversationNotices(next);
  return next;
}

function preparedTradeAmount(unitPrice: unknown, quantity: unknown): string {
  const numericPrice = Number(String(unitPrice ?? "").replace(/,/g, "").trim());
  const numericQuantity = Number(quantity || 0);
  if (!Number.isFinite(numericPrice) || numericPrice <= 0) return "";
  const multiplier = Number.isFinite(numericQuantity) && numericQuantity > 0 ? numericQuantity : 1;
  return (numericPrice * multiplier).toFixed(2);
}

type FulfilmentMethod = "collection" | "delivery" | "on_request";

function normalizeFulfilmentMethod(value: unknown): FulfilmentMethod | "" {
  return value === "collection" || value === "delivery" || value === "on_request" ? value : "";
}

function fulfilmentLabel(value: unknown): string {
  if (value === "delivery") return "Delivery";
  if (value === "collection") return "Collection";
  if (value === "on_request") return "On request";
  return "To be agreed";
}

function fulfilmentNextAction(value: unknown): string {
  if (value === "delivery") return "prepare and dispatch the order";
  if (value === "collection") return "prepare the order for collection";
  return "complete the agreed service or handover";
}

function preparedTerms(value: unknown): string {
  if (value === "delivery") {
    return "Delivery requested. Confirm the delivery time and any delivery charge in this conversation.";
  }
  if (value === "collection") {
    return "Collection requested. Confirm the collection place and time in this conversation.";
  }
  return "Confirm the fulfilment method, timing, and any related charge in this conversation.";
}

function clientKey(prefix: string): string {
  const random =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}-${random}`;
}

function stableTradeConversationKey(
  prefix: string,
  requestId: number,
  tradeId: number,
  action: string
): string {
  const stableAction = String(action || "update")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "update";
  return `${prefix}-${requestId}-${tradeId}-${stableAction}`;
}

function shortStableTextKey(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function agreementSignature(agreement: ProtectedTradeAgreementMessage | null): string {
  if (!agreement) return "";
  const numericAmount = Number(String(agreement.amount).replace(/,/g, ""));
  return JSON.stringify({
    tradeId: agreement.tradeId,
    itemTitle: agreement.itemTitle.trim(),
    quantity: agreement.quantity.trim(),
    amount: Number.isFinite(numericAmount) ? numericAmount : agreement.amount.trim(),
    currency: agreement.currency.trim().toUpperCase(),
    termsSummary: agreement.termsSummary.trim(),
    paymentTiming: agreement.paymentTiming,
    fulfilmentMethod: agreement.fulfilmentMethod || "",
    agreementVersion: String(agreement.agreementVersion || "").trim(),
  });
}

function tradeRecordConversationSummary(
  trade: ProtectedTradeRecord,
  details: {
    buyerName?: string;
    sellerName?: string;
    shopName?: string;
    fulfilmentMethod?: string;
  }
): string {
  const snapshot = buildProtectedTradeSnapshot(trade, details);
  return [
    "GSN Trade Record summary",
    "Reference: " + snapshot.reference,
    "Agreement version: " + snapshot.agreementVersion,
    "Buyer: " + snapshot.buyer,
    "Seller: " + snapshot.seller,
    "Shop: " + snapshot.shop,
    "Item: " + snapshot.item,
    "Quantity: " + snapshot.quantity,
    "Amount: " + snapshot.currency + " " + snapshot.total,
    "Fulfilment: " + snapshot.fulfilment,
    "Terms: " + snapshot.terms,
    "Current stage: " + snapshot.stage,
    "This is a private transaction summary. It does not include bank details, confirm payment, create a sale, or mark an invoice paid.",
  ].join("\n");
}
function tradeConversationStage(input: {
  trade: ProtectedTradeRecord | null;
  access: "loading" | "available" | "uncertain";
  paymentTiming: "pay_now" | "deferred_credit";
}): string {
  if (input.access === "loading") return "Checking saved stage";
  if (input.access === "uncertain") return "Saved stage needs checking";
  if (!input.trade?.id) return "Agreement not started";

  const status = String(input.trade.status || "").trim().toLowerCase();
  const outcome = String(input.trade.derived_outcome_state || "").trim().toUpperCase();
  const settlement = String(input.trade.derived_settlement_state || "").trim().toUpperCase();
  if (outcome === "MUTUALLY_CONFIRMED" && input.paymentTiming === "deferred_credit") {
    if (settlement === "SETTLED") return "Finished and payment settled";
    if (settlement === "PAYMENT_REPORTED") return "Seller to confirm payment";
    return "Payment still due";
  }
  if (outcome === "MUTUALLY_CONFIRMED") return "Finished by both sides";
  if (outcome === "NOT_RECEIVED") return "Not received reported";
  if (outcome === "DISPUTED") return "Issue open";
  if (outcome === "CANCELLED") return "Transaction cancelled";
  if (outcome === "REQUESTER_REPORTED_RECEIVED") return "Completion evidence needs checking";

  const labels: Record<string, string> = {
    draft: "Seller preparing agreement",
    awaiting_buyer_acceptance: "Buyer to review agreement",
    amendment_requested: "Seller to update agreement",
    payment_instructed: "Buyer to pay and report",
    payment_claimed: "Seller to confirm payment",
    payment_under_review: "Payment needs checking",
    payment_received: "Seller to release or finish",
    credit_risk_accepted: "Seller to release or finish",
    release_pending: "Seller to record release",
    released: "Buyer to confirm receipt",
    received: "Completion evidence needs checking",
    not_received: "Not received reported",
    disputed: "Issue open",
    cancelled: "Transaction cancelled",
  };
  if (status === "agreed") {
    return input.paymentTiming === "deferred_credit"
      ? "Credit check before release"
      : "Seller to send payment details";
  }
  if (status === "closed") return "Closed without mutual completion";
  return labels[status] || "Continue Trade Record";
}

type TradeFinalOutcomePresentation = {
  key: "mutually-confirmed" | "payment-due" | "payment-reported" | "problem-recorded" | "cancelled" | "evidence-incomplete";
  text: string;
  background: string;
  color: string;
};

function tradeFinalOutcomePresentation(trade: ProtectedTradeRecord | null): TradeFinalOutcomePresentation | null {
  const status = String(trade?.status || "").trim().toLowerCase();
  const outcome = String(trade?.derived_outcome_state || "").trim().toUpperCase();
  const settlement = String(trade?.derived_settlement_state || "").trim().toUpperCase();
  const deferredCredit = trade?.meta?.payment_timing === "deferred_credit" || trade?.meta?.deferred_credit === true;

  if (outcome === "MUTUALLY_CONFIRMED") {
    if (deferredCredit && settlement === "PAYMENT_REPORTED") {
      return {
        key: "payment-reported",
        text: "Delivery or work is confirmed. The buyer reported payment; the seller still needs to confirm receiving it.",
        background: "#FFF7E8",
        color: "#8A4B08",
      };
    }
    if (deferredCredit && settlement !== "SETTLED") {
      return {
        key: "payment-due",
        text: "Delivery or work is confirmed, but payment is still due. This credit transaction is not settled.",
        background: "#FFF7E8",
        color: "#8A4B08",
      };
    }
    return {
      key: "mutually-confirmed",
      text: deferredCredit
        ? "Both sides recorded fulfilment, and the seller acknowledged payment. GSN did not independently verify the transfer."
        : "Both sides recorded completion. This is evidence of their statements, not a GSN guarantee.",
      background: "#EAF8EF",
      color: "#17663D",
    };
  }
  if (outcome === "NOT_RECEIVED") {
    return {
      key: "problem-recorded",
      text: "The buyer recorded that the item or service was not received. Continue in this conversation before taking another step.",
      background: "#FFF1F1",
      color: "#9B1C1C",
    };
  }
  if (outcome === "DISPUTED") {
    return {
      key: "problem-recorded",
      text: "A problem is recorded. Continue in this conversation before taking another step.",
      background: "#FFF1F1",
      color: "#9B1C1C",
    };
  }
  if (outcome === "CANCELLED") {
    return {
      key: "cancelled",
      text: "This transaction was cancelled. It is not recorded as completed.",
      background: "#F3F4F6",
      color: "#4B5563",
    };
  }
  if (outcome === "REQUESTER_REPORTED_RECEIVED") {
    return {
      key: "evidence-incomplete",
      text: "The buyer recorded receipt, but GSN does not have matching seller release evidence. Completion is not mutually confirmed.",
      background: "#FFF7E8",
      color: "#8A4B08",
    };
  }
  if (["received", "closed", "not_received", "disputed", "cancelled"].includes(status)) {
    return {
      key: "evidence-incomplete",
      text: "This record has a final status, but GSN does not have evidence that both sides completed. Completion is not mutually confirmed.",
      background: "#FFF7E8",
      color: "#8A4B08",
    };
  }
  return null;
}

function TradeFinalOutcomeCard({ presentation }: { presentation: TradeFinalOutcomePresentation }) {
  return (
    <div
      data-gsn-demand-trade-finish={presentation.key}
      style={{
        padding: 9,
        borderRadius: 12,
        background: presentation.background,
        color: presentation.color,
        fontSize: 11.5,
        fontWeight: 900,
        lineHeight: 1.4,
      }}
    >
      {presentation.text}
    </div>
  );
}

function initials(value: string): string {
  const parts = String(value || "Member").trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "M";
}

function messageTime(value: string): string {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? ""
    : parsed.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function messageDay(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Earlier";
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const key = parsed.toDateString();
  if (key === today.toDateString()) return "Today";
  if (key === yesterday.toDateString()) return "Yesterday";
  return parsed.toLocaleDateString([], {
    day: "numeric",
    month: "short",
    year: parsed.getFullYear() === today.getFullYear() ? undefined : "numeric",
  });
}

function responsePreview(row: MarketplaceRequestResponseItem): string {
  const text = String(row.text || "").trim();
  if (parseIdentityCardConversationMessage(text)) return "GSN ID card";
  if (parseLocationConversationMessage(text)) return "Approximate location";
  if (parseTrustSlipConversationMessage(text)) return "GSN TrustSlip";
  if (text) return text;
  if (Number(row.audio_attachment_id || 0) > 0 || row.audio_deleted_at) return "Voice note";
  return "Private reply";
}

function publicShopOwnerId(pathOrUrl: unknown): string {
  const value = String(pathOrUrl || "").trim();
  if (!value) return "";
  try {
    const parsed = new URL(value, "https://public-shop.local");
    const match = parsed.pathname.match(/^\/shop\/([^/]+)/i);
    return match?.[1] ? decodeURIComponent(match[1]) : "";
  } catch {
    return "";
  }
}

export default function DemandResponsePanel({
  requestId,
  privateConversationId = null,
  sourceKind = "demand_box",
  ownerUserId,
  currentUser,
  isOwner,
  compact = false,
  embedded = false,
  presentationMode = "commercial",
  allowFocusedParticipantSelection = false,
  conversationScrollMode = "bounded",
  onPresenceChange,
  communityId = 0,
  preferredRecipientUserId = 0,
  preferredRecipientName = "Seller",
  supplyProductId = 0,
  supplyShopId = 0,
  requestTitle = "",
  transactionContext,
  openTradeRecords = false,
  onUnreadChanged,
}: DemandResponsePanelProps) {
  const focusedPresentation = presentationMode === "focused";
  const focusedConversationVariant = focusedPresentation && conversationScrollMode === "page"
    ? "demand"
    : "general";
  const focusedConversationTheme = focusedConversationVariant === "general"
    ? {
        panelBackground: "linear-gradient(180deg, #F2F8FF 0%, #E9F4FF 54%, #FFFDF4 100%)",
        threadBackground: "#EAF5FF",
        threadPattern: "radial-gradient(circle at 18px 18px, rgba(11,108,227,0.08) 0 2px, transparent 2.5px), radial-gradient(circle at 38px 40px, rgba(214,170,69,0.09) 0 2px, transparent 2.5px)",
        composerBackground: "#F6FBFF",
        composerBorder: "rgba(11,108,227,0.22)",
        mineBubble: "#DCEEFF",
        mineBorder: "rgba(11,108,227,0.18)",
        mineAuthor: "#0B4FA8",
        avatarBackground: "#0B4FA8",
        avatarColor: "#FFFFFF",
        emptyBackground: "#EAF5FF",
        emptyColor: "#24577A",
        watermarkTone: "blue" as const,
      }
    : {
        panelBackground: "linear-gradient(180deg, #F6FFF8 0%, #ECFAF0 54%, #FFFDF3 100%)",
        threadBackground: "#EAF8EF",
        threadPattern: "radial-gradient(circle at 18px 18px, rgba(42,133,85,0.08) 0 2px, transparent 2.5px), radial-gradient(circle at 38px 40px, rgba(214,170,69,0.09) 0 2px, transparent 2.5px)",
        composerBackground: "#F7FFF9",
        composerBorder: "rgba(42,133,85,0.22)",
        mineBubble: "#DDF5E5",
        mineBorder: "rgba(45,133,85,0.18)",
        mineAuthor: "#17663D",
        avatarBackground: "#2A8555",
        avatarColor: "#FFFFFF",
        emptyBackground: "#EAF8EF",
        emptyColor: "#2A6C47",
        watermarkTone: "blue" as const,
      };
  const [rows, setRows] = useState<MarketplaceRequestResponseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [text, setText] = useState("");
  const [voice, setVoice] = useState<File | null>(null);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaLink, setMediaLink] = useState("");
  const [mediaKind, setMediaKind] = useState<"image" | "video" | "document">("image");
  const [voiceRecording, setVoiceRecording] = useState(false);
  const [showPhoto, setShowPhoto] = useState(true);
  const [recipientUserId, setRecipientUserId] = useState(
    isOwner ? Number(preferredRecipientUserId || 0) : 0
  );
  const [error, setError] = useState("");
  const [capabilityOutcome, setCapabilityOutcome] = useState<CapabilityMatchOutcome | null>(null);
  const [buyerOutcomeBusy, setBuyerOutcomeBusy] = useState(false);
  const [buyerOutcomeError, setBuyerOutcomeError] = useState("");
  const [buyerOutcomeNotice, setBuyerOutcomeNotice] = useState("");
  const [newMessageCount, setNewMessageCount] = useState(0);
  const [attachmentsOpen, setAttachmentsOpen] = useState(false);
  const [bankDetailsAttachmentOpen, setBankDetailsAttachmentOpen] = useState(false);
  const [videoEvidenceOpen, setVideoEvidenceOpen] = useState(false);
  const [attachmentTool, setAttachmentTool] = useState<"none" | "file" | "link">("none");
  const [attachmentPickerMode, setAttachmentPickerMode] = useState<"photos" | "camera" | "media" | "documents">("media");
  const [trustSlipPreview, setTrustSlipPreview] = useState<{ code: string; url: string } | null>(null);
  const [trustSlipBusy, setTrustSlipBusy] = useState(false);
  const [locationBusy, setLocationBusy] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [selectedMessageId, setSelectedMessageId] = useState<number | null>(null);
  const [reactionPickerMessageId, setReactionPickerMessageId] = useState<number | null>(null);
  const [reactionBusyMessageId, setReactionBusyMessageId] = useState<number | null>(null);
  const [reactionError, setReactionError] = useState("");
  const [presenceStatus, setPresenceStatus] = useState<"typing" | "in_chat" | "offline" | "unavailable">("unavailable");
  const [sendingPaymentDetails, setSendingPaymentDetails] = useState(false);
  const [paymentRequestPreview, setPaymentRequestPreview] = useState<ProtectedTradePaymentReference | null>(null);
  const [sharingTradeRecord, setSharingTradeRecord] = useState(false);
  const [requestingPaymentDetails, setRequestingPaymentDetails] = useState(false);
  const [conversationActionNotice, setConversationActionNotice] = useState("");
  const [sharingMerchantDesk, setSharingMerchantDesk] = useState(false);
  const [sharingCompletionReferral, setSharingCompletionReferral] = useState<"shop" | "product" | "">("");
  const [completionReferralDismissed, setCompletionReferralDismissed] = useState(false);
  const [completionReferralNotice, setCompletionReferralNotice] = useState("");
  const [paymentAccountSetupRequired, setPaymentAccountSetupRequired] = useState(false);
  const [tradeStepsOpen, setTradeStepsOpen] = useState(Boolean(openTradeRecords));
  const [tradeDocumentOpen, setTradeDocumentOpen] = useState(false);
  const [protectedTradeFormOpen, setProtectedTradeFormOpen] = useState(false);
  const [generalTransactionRole, setGeneralTransactionRole] = useState<"buyer" | "seller">("seller");
  const [creatingProtectedTrade, setCreatingProtectedTrade] = useState(false);
  const [recordingAgreementTradeId, setRecordingAgreementTradeId] = useState(0);
  const [resolutionSummary, setResolutionSummary] = useState("");
  const [resolutionOutcome, setResolutionOutcome] = useState<"continue_trade" | "cancel_trade">("continue_trade");
  const [protectedTradeDraft, setProtectedTradeDraft] = useState({
    itemTitle: "",
    quantity: "",
    amount: "",
    currency: "",
    termsSummary: "",
    paymentTiming: "pay_now" as "pay_now" | "deferred_credit",
    fulfilmentMethod: "" as FulfilmentMethod | "",
    fulfilmentConfirmed: false,
  });
  const [protectedTrades, setProtectedTrades] = useState<ProtectedTradeRecord[]>([]);
  const [selectedProtectedTradeId, setSelectedProtectedTradeId] = useState<number | null>(null);
  const [tradeStateAccess, setTradeStateAccess] = useState<"loading" | "available" | "uncertain">("loading");
  const [refreshingTradeState, setRefreshingTradeState] = useState(false);
  const [pendingTradeConversationNotices, setPendingTradeConversationNotices] = useState<PendingTradeConversationNotice[]>([]);
  const [repairingTradeConversationNotice, setRepairingTradeConversationNotice] = useState("");
  const [tradeConversationRepairNotice, setTradeConversationRepairNotice] = useState("");
  const [conversationAccess, setConversationAccess] = useState<
    "loading" | "available" | "unavailable"
  >("loading");
  const threadRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLDivElement | null>(null);
  const scrollOwnerRef = useRef<HTMLElement | null>(null);
  const tradeStepsRef = useRef<HTMLDetailsElement | null>(null);
  const videoEvidencePanelRef = useRef<HTMLDivElement | null>(null);
  const tradeDocumentRef = useRef<HTMLDetailsElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);
  const messageLongPressTimerRef = useRef<number | null>(null);
  const messageLongPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const reactionBusyMessageIdRef = useRef<number | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const lastTypingSentAtRef = useRef(0);
  const rowsRef = useRef<MarketplaceRequestResponseItem[]>([]);
  const loadSequenceRef = useRef(0);
  const mountedRef = useRef(true);
  const loadedRequestIdRef = useRef<number | null>(null);
  const recipientRef = useRef(recipientUserId);
  const recipientSelectionDismissedRef = useRef(false);
  const stickToLatestRef = useRef(true);
  const openedThreadRef = useRef("");
  const creatingProtectedTradeRef = useRef(false);
  const recordingTradeRef = useRef(0);
  const sendingPaymentDetailsRef = useRef(false);
  const sharingTradeRecordRef = useRef(false);
  const currentUserId = Number(currentUser?.id || currentUser?.user_id || 0);
  const pageScrollMode = conversationScrollMode === "page";
  const canSharePhoto = Boolean(String(currentUser?.profile_image_url || "").trim());
  const latestExternalResponseId = useMemo(() => {
    const externalRows = rows.filter(
      (row) => Number(row.author_user_id) !== currentUserId && Number(row.recipient_user_id) === currentUserId
    );
    return externalRows.reduce(
      (latest, row) => (Number(row.id) > latest ? Number(row.id) : latest),
      0,
    );
  }, [currentUserId, rows]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  function normalizedRows(result: any): MarketplaceRequestResponseItem[] {
    const items = Array.isArray(result)
      ? result
      : Array.isArray(result?.items)
        ? result.items
        : [];
    const unique = new Map<number, MarketplaceRequestResponseItem>();
    items.forEach((row: MarketplaceRequestResponseItem) => unique.set(Number(row.id), row));
    return Array.from(unique.values()).sort((left, right) => {
      const timeDifference = new Date(left.created_at).getTime() - new Date(right.created_at).getTime();
      return timeDifference || Number(left.id) - Number(right.id);
    });
  }

  async function load(options: { silent?: boolean } = {}) {
    const silent = options.silent === true;
    const loadSequence = loadSequenceRef.current + 1;
    loadSequenceRef.current = loadSequence;
    const requestChanged = loadedRequestIdRef.current !== requestId;
    if (!silent) {
      setLoading(true);
      setConversationAccess("loading");
      setError("");
      if (requestChanged) {
        setRows([]);
        rowsRef.current = [];
        setNewMessageCount(0);
      }
    }
    try {
      const result: any = privateConversationId
        ? await listPrivateConversationMessages(privateConversationId)
        : await listMarketplaceRequestResponses(requestId);
      if (!mountedRef.current || loadSequenceRef.current !== loadSequence) return;
      const nextRows = normalizedRows(result);
      const previousIds = new Set(rowsRef.current.map((row) => Number(row.id)));
      const selectedPeerId = isOwner ? Number(recipientRef.current || 0) : ownerUserId;
      const incoming = nextRows.filter((row) => {
        if (previousIds.has(Number(row.id)) || Number(row.author_user_id) !== selectedPeerId) return false;
        return Number(row.recipient_user_id) === currentUserId;
      });
      rowsRef.current = nextRows;
      setRows(nextRows);
      loadedRequestIdRef.current = requestId;
      if (silent && incoming.length > 0 && !stickToLatestRef.current) {
        setNewMessageCount((current) => current + incoming.length);
      }
      setConversationAccess("available");
    } catch (err: any) {
      if (!mountedRef.current || loadSequenceRef.current !== loadSequence) return;
      if (!silent) {
        setRows([]);
        rowsRef.current = [];
        setConversationAccess("unavailable");
        setError(String(err?.message || "Private replies could not be loaded."));
      }
    } finally {
      if (!silent && mountedRef.current && loadSequenceRef.current === loadSequence) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    void load();
  }, [privateConversationId, requestId]);

  useEffect(() => {
    if (!isOwner || privateConversationId || !requestId) {
      setCapabilityOutcome(null);
      return;
    }
    let active = true;
    void getCapabilityMatchOutcome(requestId)
      .then((result) => {
        if (active) setCapabilityOutcome(result);
      })
      .catch(() => {
        if (active) setCapabilityOutcome(null);
      });
    return () => {
      active = false;
    };
  }, [isOwner, privateConversationId, requestId, rows.length]);

  async function submitBuyerOutcome(outcome: "helpful" | "still_looking") {
    if (!latestExternalResponseId) return;
    setBuyerOutcomeBusy(true);
    setBuyerOutcomeError("");
    setBuyerOutcomeNotice("");
    try {
      const result = await recordCapabilityMatchOutcome(
        requestId,
        outcome,
        latestExternalResponseId,
      );
      setCapabilityOutcome(result);
      setBuyerOutcomeNotice(
        outcome === "helpful"
          ? "Thanks — GSN recorded that this reply was useful."
          : "Thanks — GSN recorded that you are still looking.",
      );
    } catch (err: any) {
      setBuyerOutcomeError(String(err?.message || "The buyer outcome could not be recorded."));
    } finally {
      setBuyerOutcomeBusy(false);
    }
  }

  useEffect(() => {
    setSelectedMessageId(null);
    setReactionPickerMessageId(null);
    setReactionError("");
    clearMessageLongPress();
  }, [privateConversationId, requestId]);

  useEffect(() => () => clearMessageLongPress(), []);

  useEffect(() => {
    recipientRef.current = recipientUserId;
  }, [recipientUserId]);

  useEffect(() => {
    if (!isOwner || !preferredRecipientUserId) return;
    recipientSelectionDismissedRef.current = false;
    setRecipientUserId(Number(preferredRecipientUserId));
  }, [isOwner, preferredRecipientUserId]);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (!active || (typeof document !== "undefined" && document.visibilityState !== "visible")) return;
      void load({ silent: true });
    };
    const timer = window.setInterval(refresh, 4000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [requestId, ownerUserId, currentUserId, isOwner]);

  const participants = useMemo(() => {
    const names = new Map<number, string>();
    if (isOwner && preferredRecipientUserId > 0) {
      names.set(preferredRecipientUserId, preferredRecipientName || "Seller");
    }
    rows.forEach((row) => {
      if (row.author_user_id !== ownerUserId) {
        names.set(row.author_user_id, row.author_display_name || "Member");
      }
      if (
        row.recipient_user_id !== ownerUserId &&
        row.recipient_user_id !== currentUserId
      ) {
        if (!names.has(row.recipient_user_id)) {
          names.set(
            row.recipient_user_id,
            row.recipient_display_name || row.recipient_gmfn_id || `Member ${row.recipient_user_id}`
          );
        }
      }
    });
    return Array.from(names.entries()).map(([id, name]) => ({ id, name }));
  }, [currentUserId, isOwner, ownerUserId, preferredRecipientName, preferredRecipientUserId, rows]);

  useEffect(() => {
    if (!isOwner) return;
    if (participants.length === 0) {
      if (recipientUserId) setRecipientUserId(0);
      return;
    }
    if (participants.some((participant) => participant.id === recipientUserId)) {
      return;
    }
    if (!recipientUserId && recipientSelectionDismissedRef.current) return;
    setRecipientUserId(
      preferredRecipientUserId > 0
        ? preferredRecipientUserId
        : participants.length === 1
          ? participants[0].id
          : 0
    );
  }, [isOwner, participants, preferredRecipientUserId, recipientUserId]);

  const selectedParticipant = useMemo(
    () => participants.find((participant) => participant.id === recipientUserId) || null,
    [participants, recipientUserId]
  );
  const currentUserDisplayName = String(
    currentUser?.display_name || currentUser?.name || currentUser?.nickname || ""
  ).trim();
  const documentBuyerName = isOwner
    ? currentUserDisplayName || transactionContext?.buyerName
    : transactionContext?.buyerName;
  const documentSellerName = isOwner
    ? selectedParticipant?.name || transactionContext?.sellerName || transactionContext?.shopName
    : currentUserDisplayName || transactionContext?.sellerName || transactionContext?.shopName;

  const participantThreads = useMemo(() => {
    if (!isOwner) return [];
    const grouped = new Map<number, MarketplaceRequestResponseItem[]>();
    rows.forEach((row) => {
      const authorId = Number(row.author_user_id || 0);
      const recipientId = Number(row.recipient_user_id || 0);
      const peerId = authorId === ownerUserId ? recipientId : authorId;
      if (!peerId || peerId === ownerUserId) return;
      const threadRows = grouped.get(peerId) || [];
      threadRows.push(row);
      grouped.set(peerId, threadRows);
    });
    return participants
      .map((participant) => {
        const threadRows = grouped.get(participant.id) || [];
        const lastRow = threadRows[threadRows.length - 1];
        const responderRow = threadRows.find(
          (row) => Number(row.author_user_id || 0) === participant.id
        );
        return {
          ...participant,
          count: threadRows.length,
          lastRow,
          profileImageUrl: responderRow?.author_profile_image_url || null,
          preview: lastRow ? responsePreview(lastRow) : "No replies yet",
          unreadCount: threadRows.filter(
            (row) => row.is_unread && Number(row.author_user_id) === participant.id
          ).length,
        };
      })
      .filter((thread) => thread.count > 0 || thread.id === preferredRecipientUserId);
  }, [isOwner, ownerUserId, participants, preferredRecipientUserId, rows]);
  const showFocusedParticipantSelection = Boolean(
    allowFocusedParticipantSelection && focusedPresentation && isOwner && participantThreads.length > 0 && !selectedParticipant
  );

  const visibleRows = useMemo(() => {
    if (!isOwner) return rows;
    if (!recipientUserId) return [];
    return rows.filter((row) => {
      const authorId = Number(row.author_user_id || 0);
      const recipientId = Number(row.recipient_user_id || 0);
      return (
        (authorId === ownerUserId && recipientId === recipientUserId) ||
        (authorId === recipientUserId && recipientId === ownerUserId)
      );
    });
  }, [isOwner, ownerUserId, recipientUserId, rows]);

  const latestAgreementMessageIdByTrade = useMemo(() => {
    const latestByTrade = new Map<number, number>();
    visibleRows.forEach((row) => {
      const agreement = parseProtectedTradeAgreementMessage(row.text);
      const messageId = Number(row.id || 0);
      if (!agreement?.tradeId || !messageId) return;
      const current = latestByTrade.get(agreement.tradeId) || 0;
      if (messageId > current) latestByTrade.set(agreement.tradeId, messageId);
    });
    return latestByTrade;
  }, [visibleRows]);

  const latestAgreementByTrade = useMemo(() => {
    const latestByTrade = new Map<number, { id: number; agreement: ProtectedTradeAgreementMessage }>();
    visibleRows.forEach((row) => {
      const agreement = parseProtectedTradeAgreementMessage(row.text);
      const messageId = Number(row.id || 0);
      if (!agreement?.tradeId || !messageId) return;
      const current = latestByTrade.get(agreement.tradeId);
      if (!current || messageId > current.id) {
        latestByTrade.set(agreement.tradeId, { id: messageId, agreement });
      }
    });
    return latestByTrade;
  }, [visibleRows]);

  const activePeerUserId = isOwner ? recipientUserId : ownerUserId;

  async function publishActivity(state: "active" | "typing" | "offline") {
    if (conversationAccess !== "available" || !requestId || !activePeerUserId) return;
    try {
      await publishMarketplaceConversationActivity(requestId, activePeerUserId, state);
    } catch {
      setPresenceStatus("unavailable");
    }
  }

  function insertEmoji(emoji: string) {
    const element = textareaRef.current;
    if (!element) {
      setText((current) => `${current}${emoji}`);
      return;
    }
    const start = element.selectionStart ?? text.length;
    const end = element.selectionEnd ?? start;
    const next = `${text.slice(0, start)}${emoji}${text.slice(end)}`;
    setText(next);
    setEmojiOpen(false);
    window.requestAnimationFrame(() => {
      element.focus();
      const cursor = start + emoji.length;
      element.setSelectionRange(cursor, cursor);
    });
  }

  function clearMessageLongPress() {
    if (messageLongPressTimerRef.current !== null) {
      window.clearTimeout(messageLongPressTimerRef.current);
      messageLongPressTimerRef.current = null;
    }
    messageLongPressStartRef.current = null;
  }

  function selectMessage(messageId: number) {
    setSelectedMessageId(messageId);
    setReactionPickerMessageId(null);
    setReactionError("");
  }

  function handleMessagePointerDown(event: React.PointerEvent, messageId: number) {
    const target = event.target as HTMLElement;
    if (target.closest("button, a, input, textarea, select")) return;
    if (event.pointerType === "mouse") return;
    clearMessageLongPress();
    messageLongPressStartRef.current = { x: event.clientX, y: event.clientY };
    messageLongPressTimerRef.current = window.setTimeout(() => {
      selectMessage(messageId);
      clearMessageLongPress();
    }, 520);
  }

  function handleMessagePointerMove(event: React.PointerEvent) {
    const start = messageLongPressStartRef.current;
    if (!start) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) {
      clearMessageLongPress();
    }
  }

  function handleMessageContextMenu(event: React.MouseEvent, messageId: number) {
    event.preventDefault();
    selectMessage(messageId);
  }

  function handleMessageClick(event: React.MouseEvent, messageId: number) {
    const target = event.target as HTMLElement;
    if (target.closest("button, a, input, textarea, select")) return;
    if (event.detail !== 1) return;
    if (typeof window !== "undefined" && window.matchMedia && !window.matchMedia("(pointer: fine)").matches) return;
    selectMessage(messageId);
  }

  function applyAuthoritativeReactionRow(nextRow: MarketplaceRequestResponseItem) {
    setRows((current) => {
      const next = current.map((item) =>
        Number(item.id) === Number(nextRow.id) ? nextRow : item
      );
      rowsRef.current = next;
      return next;
    });
  }

  async function setMessageReaction(messageId: number, emoji: string) {
    if (reactionBusyMessageIdRef.current !== null) return;
    reactionBusyMessageIdRef.current = messageId;
    setReactionBusyMessageId(messageId);
    setReactionError("");
    setReactionPickerMessageId(null);
    // Invalidate an in-flight poll so an older response cannot overwrite the
    // authoritative result returned by this mutation.
    loadSequenceRef.current += 1;
    try {
      const updated = await setMarketplaceRequestResponseReaction(messageId, emoji);
      if (mountedRef.current) applyAuthoritativeReactionRow(updated);
    } catch (err: any) {
      if (mountedRef.current) setReactionError(String(err?.message || "Reaction could not be saved."));
    } finally {
      reactionBusyMessageIdRef.current = null;
      if (mountedRef.current) setReactionBusyMessageId(null);
    }
  }

  async function removeMessageReaction(messageId: number) {
    if (reactionBusyMessageIdRef.current !== null) return;
    reactionBusyMessageIdRef.current = messageId;
    setReactionBusyMessageId(messageId);
    setReactionError("");
    setReactionPickerMessageId(null);
    loadSequenceRef.current += 1;
    try {
      const updated = await removeMarketplaceRequestResponseReaction(messageId);
      if (mountedRef.current) applyAuthoritativeReactionRow(updated);
    } catch (err: any) {
      if (mountedRef.current) setReactionError(String(err?.message || "Reaction could not be removed."));
    } finally {
      reactionBusyMessageIdRef.current = null;
      if (mountedRef.current) setReactionBusyMessageId(null);
    }
  }

  function openAttachmentPicker(mode: "photos" | "camera" | "media" | "documents") {
    setAttachmentPickerMode(mode);
    setAttachmentTool("file");
    const input = attachmentInputRef.current;
    if (!input) return;
    input.value = "";
    input.accept = mode === "photos" || mode === "camera"
      ? "image/jpeg,image/png,image/webp"
      : mode === "documents"
        ? "application/pdf,text/plain,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        : "image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime";
    if (mode === "camera") input.setAttribute("capture", "environment");
    else input.removeAttribute("capture");
    input.click();
  }

  function openAttachmentLink() {
    setAttachmentTool("link");
    setMediaFile(null);
    window.requestAnimationFrame(() => document.querySelector<HTMLInputElement>(`[data-gsn-demand-link-input="${requestId}"]`)?.focus());
  }

  function clearTradeScopedActionState() {
    setBankDetailsAttachmentOpen(false);
    setVideoEvidenceOpen(false);
    setPaymentRequestPreview(null);
    setPaymentAccountSetupRequired(false);
    setProtectedTradeFormOpen(false);
    setTradeDocumentOpen(false);
    setAttachmentTool("none");
    setTrustSlipPreview(null);
  }

  function selectProtectedTrade(trade: ProtectedTradeRecord) {
    const tradeId = Number(trade?.id || 0);
    if (!tradeId) return;
    if (selectedProtectedTradeId !== tradeId) clearTradeScopedActionState();
    setSelectedProtectedTradeId(tradeId);
    setConversationActionNotice(`Selected ${trade.trade_code || "Trade Record"}.`);
  }

  function openVideoEvidenceAction() {
    if (isGeneralChatTrade && ambiguousTradeSelection) {
      setConversationActionNotice("Choose the exact Trade Record before opening video evidence. GSN will not attach evidence to an ambiguous transaction.");
      setAttachmentsOpen(true);
      setTradeStepsOpen(true);
      return;
    }
    const nextOpen = !videoEvidenceOpen;
    setVideoEvidenceOpen(nextOpen);
    if (!nextOpen) return;
    setBankDetailsAttachmentOpen(false);
    setPaymentRequestPreview(null);
    setAttachmentTool("none");
    setTrustSlipPreview(null);
    setConversationActionNotice("");
    window.requestAnimationFrame(() => {
      const target = videoEvidencePanelRef.current;
      if (!target) return;
      revealElementWithoutJump(target, {
        surface: "demand-response",
        targetId: `video-evidence-${requestId}`,
        reason: "video-evidence-open",
      });
    });
  }

  async function prepareTrustSlipShare() {
    if (trustSlipBusy) return;
    setTrustSlipBusy(true);
    setError("");
    try {
      const trustSlip = await getMyTrustSlip({ fresh: true });
      const status = String(trustSlip?.status || trustSlip?.merchant_view?.status || "").trim().toLowerCase();
      const expiresAt = trustSlip?.expires_at || trustSlip?.merchant_view?.expires_at;
      const current = trustSlip?.is_current !== false
        && trustSlip?.merchant_view?.active !== false
        && !["expired", "revoked", "frozen"].includes(status)
        && (!expiresAt || new Date(String(expiresAt)).getTime() > Date.now());
      const code = String(trustSlip?.merchant_view?.code || trustSlip?.verification_code || trustSlip?.code || trustSlip?.trust_slip_code || trustSlip?.verification_token || trustSlip?.token || "").trim();
      if (!code || !current) {
        throw new Error("Your authorised TrustSlip is not ready to share. Open TrustSlip to review its status.");
      }
      const result = await createTrustSlipShareInvitation({
        decision_pack: "community_standing",
        access_scope: "public_decision_pack",
        verification_scope: "public_decision_pack",
      });
      const rawPath = String(result?.share_path || result?.share_url || result?.item?.path || "").trim();
      if (!rawPath) throw new Error("GSN could not prepare the authorised TrustSlip share link.");
      const url = typeof window === "undefined" ? rawPath : new URL(rawPath, window.location.origin).toString();
      setTrustSlipPreview({ code, url });
    } catch (err: any) {
      setError(String(err?.message || "TrustSlip could not be prepared for sharing."));
    } finally {
      setTrustSlipBusy(false);
    }
  }

  async function shareTrustSlipInConversation() {
    if (!trustSlipPreview) return;
    setSending(true);
    setError("");
    try {
      await createTradeConversationResponse(
        serializeTrustSlipConversationMessage(trustSlipPreview),
        stableTradeConversationKey("general-trustslip-share", requestId, 0, trustSlipPreview.code),
      );
      setConversationActionNotice("Authorised TrustSlip shared in this conversation.");
      setAttachmentsOpen(false);
      await load();
    } catch (err: any) {
      setError(String(err?.message || "TrustSlip could not be shared in this conversation."));
    } finally {
      setSending(false);
    }
  }

  async function shareLocationInConversation() {
    if (locationBusy || conversationAccess !== "available") return;
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setConversationActionNotice("This device cannot provide a location. You can share a delivery address separately when needed.");
      return;
    }
    setLocationBusy(true);
    setError("");
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          maximumAge: 300000,
          timeout: 12000,
        });
      });
      await createTradeConversationResponse(
        serializeLocationConversationMessage({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          label: "Approximate area",
        }),
        stableTradeConversationKey("general-location-share", requestId, 0, "approximate-area"),
      );
      setConversationActionNotice("Approximate location shared. GSN did not send an exact address or live location.");
      setAttachmentsOpen(false);
      await load();
    } catch (err: any) {
      const code = String(err?.code || "");
      setError(code === "1" ? "Location permission was declined. Allow location access or share a delivery address separately." : String(err?.message || "Location could not be shared. Check permission and try again."));
    } finally {
      setLocationBusy(false);
    }
  }

  function openBankDetailsAction() {
    if (isGeneralChatTrade && ambiguousTradeSelection) {
      setConversationActionNotice("Choose the exact Trade Record before attaching bank details. GSN will not attach payment information to an ambiguous transaction.");
      setBankDetailsAttachmentOpen(false);
      setVideoEvidenceOpen(false);
      setAttachmentsOpen(true);
      setTradeStepsOpen(true);
      return;
    }
    if (!tradeContextAvailable) {
      setConversationActionNotice("Bank details attach only to an accepted protected Trade Record. Use Invoice & Agreement first.");
      setBankDetailsAttachmentOpen(false);
      setVideoEvidenceOpen(false);
      setAttachmentsOpen(true);
      return;
    }
    if (!matchedProtectedTrade?.id) {
      setConversationActionNotice("Create and accept the protected Trade Record first. Bank details cannot be attached before the agreement is accepted.");
      setBankDetailsAttachmentOpen(false);
      setVideoEvidenceOpen(false);
      setAttachmentsOpen(true);
      return;
    }
    if (!tradeAgreementAccepted) {
      setConversationActionNotice("The invoice must be accepted before bank details can be requested or sent.");
      setBankDetailsAttachmentOpen(false);
      setVideoEvidenceOpen(false);
      setAttachmentsOpen(true);
      setTradeStepsOpen(true);
      revealTradeSteps("payment-details-required");
      return;
    }
    setConversationActionNotice("");
    setVideoEvidenceOpen(false);
    setBankDetailsAttachmentOpen(true);
    setAttachmentsOpen(true);
    setAttachmentTool("none");
    setTrustSlipPreview(null);
    if (isSellerForTrade) {
      void prepareSellerPaymentDetails();
    }
  }
  function toggleAttachmentTray() {
    setAttachmentsOpen((current) => {
      if (current) {
        setBankDetailsAttachmentOpen(false);
        setPaymentRequestPreview(null);
      }
      return !current;
    });
  }
  function openAgreementAction() {
    if (!tradeContextAvailable) {
      setConversationActionNotice("Invoice & Agreement needs a Demand Box request, Shop item, or focused private chat with agreed business terms. No agreement was created in this general chat.");
      return;
    }
    if (isGeneralChatTrade && matchedProtectedTrade?.id) {
      if (isSellerForTrade && ["awaiting_seller_review", "amendment_requested"].includes(matchedTradeStatus)) {
        setAttachmentsOpen(false);
        void openProtectedTradeForm();
      } else {
        openTradeRecordPanel();
      }
      return;
    }
    setAttachmentsOpen(false);
    setTradeStepsOpen(true);
    void openProtectedTradeForm();
  }
  async function openIdentityCardAction() {
    if (sending || conversationAccess !== "available") return;
    setSending(true);
    setError("");
    try {
      const memberId = String(currentUser?.gmfn_id || currentUser?.gmfnId || currentUser?.member_id || "").trim();
      if (!memberId) {
        throw new Error("Your GSN ID card is not available until your verified GSN identity is issued.");
      }
      const publicIdentityUrl = canonicalPublicFrontendUrl(
        `/id/${encodeURIComponent(memberId)}`
      );
      await createTradeConversationResponse(
        serializeIdentityCardConversationMessage({
          url: publicIdentityUrl,
          memberId,
        }),
        stableTradeConversationKey("general-id-card-share", requestId, 0, memberId || "identity-card"),
      );
      setConversationActionNotice("Your GSN ID card was shared in this conversation.");
      setAttachmentsOpen(false);
      await load();
    } catch (err: any) {
      setError(String(err?.message || "The GSN ID card could not be shared in this conversation."));
    } finally {
      setSending(false);
    }
  }

  function handleComposerTextChange(value: string) {
    setText(value);
    if (!activePeerUserId || conversationAccess !== "available") return;
    const now = Date.now();
    if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      void publishActivity(value.trim() ? "active" : "offline");
    }, 5000);
    if (value.trim() && now - lastTypingSentAtRef.current >= 2000) {
      lastTypingSentAtRef.current = now;
      void publishActivity("typing");
    } else if (!value.trim()) {
      void publishActivity("active");
    }
  }

  function resizeComposerTextarea(element: HTMLTextAreaElement | null) {
    if (!element) return;
    element.style.height = "auto";
    const maxHeight = 110;
    const nextHeight = Math.min(Math.max(element.scrollHeight, 42), maxHeight);
    element.style.height = `${nextHeight}px`;
    element.style.overflowY = element.scrollHeight > maxHeight ? "auto" : "hidden";
  }

  useEffect(() => {
    resizeComposerTextarea(textareaRef.current);
  }, [text]);

  useEffect(() => {
    if (conversationAccess !== "available" || !activePeerUserId) {
      setPresenceStatus("unavailable");
      return;
    }
    let cancelled = false;
    const refresh = async () => {
      try {
        const result = await getMarketplaceConversationActivity(requestId, activePeerUserId);
        if (!cancelled) setPresenceStatus(result.status);
      } catch {
        if (!cancelled) setPresenceStatus("unavailable");
      }
    };
    void publishActivity("active");
    void refresh();
    const poll = window.setInterval(() => void refresh(), 4000);
    const heartbeat = window.setInterval(() => void publishActivity("active"), 30000);
    const onVisibilityChange = () => {
      void publishActivity(document.visibilityState === "visible" ? "active" : "offline");
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      cancelled = true;
      window.clearInterval(poll);
      window.clearInterval(heartbeat);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
      void publishActivity("offline");
    };
  }, [activePeerUserId, conversationAccess, requestId]);

  useEffect(() => {
    onPresenceChange?.(presenceStatus);
  }, [onPresenceChange, presenceStatus]);

  const privateSellerUserId = isOwner ? recipientUserId : currentUserId;
  const sourceDemandResponse = visibleRows.find((row) => (
    Number(row.author_user_id || 0) === privateSellerUserId &&
    Number(row.recipient_user_id || 0) === ownerUserId
  ));
  const sourceDemandResponseId = Number(sourceDemandResponse?.id || 0);
  const hasBuyerReply = visibleRows.some((row) => (
    Number(row.author_user_id || 0) === ownerUserId &&
    Number(row.recipient_user_id || 0) === privateSellerUserId
  ));
  const listedTradeContextAvailable = Boolean(
    requestId && supplyProductId && supplyShopId
  );
  const unlistedTradeContextAvailable = Boolean(
    requestId &&
    privateSellerUserId &&
    sourceDemandResponseId &&
    hasBuyerReply
  );
  const generalConversationTradeContextAvailable = Boolean(
    sourceKind === "general_chat" &&
    requestId &&
    activePeerUserId &&
    conversationAccess === "available"
  );
  const tradeContextAvailable =
    listedTradeContextAvailable || unlistedTradeContextAvailable || generalConversationTradeContextAvailable;
  const isGeneralChatTrade = generalConversationTradeContextAvailable;

  async function refreshProtectedTradeState(options: { interactive?: boolean } = {}) {
    const interactive = options.interactive === true;
    if (!tradeContextAvailable) {
      setProtectedTrades([]);
      setTradeStateAccess("available");
      return true;
    }
    if (interactive) setRefreshingTradeState(true);
    try {
      const items = await listProtectedTrades({ limit: 50 });
      setProtectedTrades(Array.isArray(items) ? items : []);
      setTradeStateAccess("available");
      if (interactive) setError("");
      return true;
    } catch (err: any) {
      setTradeStateAccess("uncertain");
      if (interactive) {
        setError(String(err?.message || "GSN could not confirm the latest saved Trade Record status."));
      }
      return false;
    } finally {
      if (interactive) setRefreshingTradeState(false);
    }
  }

  function requireFreshTradeState() {
    if (tradeStateAccess === "available") return true;
    setError("Check the saved Trade Record status before repeating this action.");
    return false;
  }

  function revealTradeSteps(reason: string) {
    if (typeof window === "undefined") return;
    window.requestAnimationFrame(() => {
      const target = tradeStepsRef.current;
      if (!target) return;
      revealElementWithoutJump(target, {
        surface: "demand-response",
        targetId: `trade-steps-${requestId}`,
        reason,
      });
    });
  }

  function openTradeRecordPanel() {
    setAttachmentsOpen(false);
    setTradeStepsOpen(true);
    setTradeDocumentOpen(true);
    revealTradeSteps("trade-record-open");
  }

  useEffect(() => {
    if (!protectedTradeFormOpen) return;
    revealTradeSteps("protected-trade-form-open");
  }, [protectedTradeFormOpen]);

  async function createTradeConversationResponse(
    text: string,
    clientResponseId: string,
    target: {
      recipientUserId?: number;
      supplyProductId?: number;
      supplyShopId?: number;
    } = {}
  ) {
    const targetRecipientUserId = Number(
      target.recipientUserId ||
        activePeerUserId ||
        selectedParticipant?.id ||
        preferredRecipientUserId ||
        0
    );
    if (isOwner && !targetRecipientUserId) {
      throw new Error("The seller conversation is not selected. Reopen the correct private conversation and try again.");
    }
    const payload = {
      text,
      client_response_id: clientResponseId,
      recipient_user_id: isOwner ? targetRecipientUserId : undefined,
      supply_product_id: isOwner && Number(target.supplyProductId || supplyProductId || 0) ? Number(target.supplyProductId || supplyProductId) : undefined,
      supply_shop_id: isOwner && Number(target.supplyShopId || supplyShopId || 0) ? Number(target.supplyShopId || supplyShopId) : undefined,
      show_sender_photo: false,
    };
    try {
      return await createMarketplaceRequestResponse(requestId, payload);
    } catch {
      return createMarketplaceRequestResponse(requestId, payload);
    }
  }

  useEffect(() => {
    if (!tradeContextAvailable) return;
    if (!openTradeRecords) {
      setTradeStepsOpen(false);
      return;
    }
    setTradeStepsOpen(true);
    setTradeDocumentOpen(true);
    if (typeof window !== "undefined") {
      revealTradeSteps("trade-record-open");
    }
  }, [openTradeRecords, tradeContextAvailable]);

  const matchingProtectedTrades = useMemo(() => {
    if (!tradeContextAvailable) return null;
    return protectedTrades.filter((trade) => {
        const meta = trade?.meta || {};
        const sourceDemandId = Number(meta?.source_demand_id || 0);
        const tradeSourceResponseId = Number(
          trade?.source_demand_response_id || meta?.source_demand_response_id || 0
        );
        const sourceProductId = Number(
          meta?.source_match_product_id || trade?.product_id || 0
        );
        const sourceShopId = Number(meta?.source_match_shop_id || trade?.shop_id || 0);
        const participantIds = [
          Number(trade?.buyer_user_id || 0),
          Number(trade?.seller_user_id || 0),
        ];
        const participantMatch =
          participantIds.includes(currentUserId) &&
          (!activePeerUserId || participantIds.includes(activePeerUserId));
        if (!participantMatch) return false;
        if (listedTradeContextAvailable) {
          return (
            sourceDemandId === requestId &&
            sourceProductId === supplyProductId &&
            sourceShopId === supplyShopId
          );
        }
        if (generalConversationTradeContextAvailable) {
          return Number(meta?.conversation_request_id || 0) === requestId && !["received", "closed", "cancelled"].includes(String(trade?.status || "").toLowerCase());
        }
        return (
          sourceDemandId === requestId &&
          sourceDemandResponseId > 0 &&
          tradeSourceResponseId === sourceDemandResponseId
        );
      });
  }, [
    activePeerUserId,
    currentUserId,
    listedTradeContextAvailable,
    generalConversationTradeContextAvailable,
    protectedTrades,
    requestId,
    sourceDemandResponseId,
    supplyProductId,
    supplyShopId,
    tradeContextAvailable,
  ]);
  const matchedProtectedTrade = useMemo(() => {
    const candidates = matchingProtectedTrades || [];
    if (selectedProtectedTradeId) {
      return candidates.find((trade) => Number(trade.id || 0) === selectedProtectedTradeId) || null;
    }
    return candidates.length === 1 ? candidates[0] : null;
  }, [matchingProtectedTrades, selectedProtectedTradeId]);
  const multipleTradeSelection = Boolean(isGeneralChatTrade && (matchingProtectedTrades?.length || 0) > 1);
  const ambiguousTradeSelection = Boolean(multipleTradeSelection && !matchedProtectedTrade);
  const matchedTradeStatus = String(matchedProtectedTrade?.status || "").toLowerCase();
  const matchedPaymentStatus = String(matchedProtectedTrade?.payment_status || "").toLowerCase();
  const matchedTradeCode = String(matchedProtectedTrade?.trade_code || "Trade Record");
  const matchedTradeMeta = matchedProtectedTrade?.meta || {};
  const currentTradeRole = matchedProtectedTrade?.id && isGeneralChatTrade
    ? Number(matchedProtectedTrade.seller_user_id || 0) === currentUserId
      ? "seller"
      : Number(matchedProtectedTrade.buyer_user_id || 0) === currentUserId
        ? "buyer"
        : null
    : isGeneralChatTrade
      ? generalTransactionRole
      : null;
  const isBuyerForTrade = isGeneralChatTrade ? currentTradeRole === "buyer" : isOwner;
  const isSellerForTrade = isGeneralChatTrade ? currentTradeRole === "seller" : !isOwner;
  const canPrepareTrade = isGeneralChatTrade
    ? !matchedProtectedTrade?.id || isSellerForTrade
    : !isOwner;
  const matchedPaymentReference = String(matchedTradeMeta.payment_reference || "").trim();
  const matchedAgreement = agreementFromProtectedTrade(matchedProtectedTrade);
  const matchedFulfilmentMethod = normalizeFulfilmentMethod(matchedTradeMeta.fulfilment_method);
  const matchedTradeSnapshot = matchedProtectedTrade ? buildProtectedTradeSnapshot(matchedProtectedTrade, { buyerName: documentBuyerName, sellerName: documentSellerName, shopName: transactionContext?.shopName, fulfilmentMethod: matchedFulfilmentMethod || transactionContext?.fulfilmentMethod }) : null;
  const currentAgreementCard = matchedProtectedTrade?.id
    ? latestAgreementByTrade.get(Number(matchedProtectedTrade.id))?.agreement || null
    : null;
  const currentAgreementCardMissing = Boolean(
    matchedAgreement && agreementSignature(matchedAgreement) !== agreementSignature(currentAgreementCard)
  );
  const matchedPaymentTiming = matchedTradeMeta.payment_timing === "deferred_credit"
    ? "deferred_credit"
    : "pay_now";
  const protectedTradeDraftComplete = Boolean(
    protectedTradeDraft.itemTitle.trim() &&
    protectedTradeDraft.quantity.trim() &&
    protectedTradeDraft.amount.trim() &&
    protectedTradeDraft.currency.trim() &&
    protectedTradeDraft.termsSummary.trim() &&
    Boolean(normalizeFulfilmentMethod(protectedTradeDraft.fulfilmentMethod)) &&
    protectedTradeDraft.fulfilmentConfirmed
  );
  const protectedTradeTotalLabel =
    protectedTradeDraft.amount.trim() && protectedTradeDraft.currency.trim()
      ? protectedTradeDraft.currency.trim().toUpperCase() + " " + protectedTradeDraft.amount.trim()
      : "Add final total";
  const protectedTradePaymentLabel =
    protectedTradeDraft.paymentTiming === "deferred_credit"
      ? "Pay later / buying on credit"
      : "Payment due now";
  const conversationItemTitle = String(
    matchedProtectedTrade?.item_title ||
    transactionContext?.productTitle ||
    requestTitle ||
    "This request"
  ).trim();
  const conversationCounterpartyName = String(
    isOwner
      ? selectedParticipant?.name ||
        transactionContext?.sellerName ||
        transactionContext?.shopName ||
        preferredRecipientName ||
        "Seller"
      : transactionContext?.buyerName || "Requesting buyer"
  ).trim();
  const conversationStageLabel = tradeConversationStage({
    trade: matchedProtectedTrade,
    access: tradeStateAccess,
    paymentTiming: matchedPaymentTiming,
  });
  const showConversationIdentity = Boolean(
    conversationAccess === "available" &&
    tradeContextAvailable &&
    activePeerUserId
  );
  const matchedDerivedOutcome = String(matchedProtectedTrade?.derived_outcome_state || "").toUpperCase();
  const matchedSettlementState = String(matchedProtectedTrade?.derived_settlement_state || "").toUpperCase();
  const matchedFinalOutcome = tradeFinalOutcomePresentation(matchedProtectedTrade);
  const resolutionProposalPending = matchedProtectedTrade?.resolution_proposal_pending === true;
  const resolutionProposalSummary = String(matchedProtectedTrade?.resolution_proposal_summary || "").trim();
  const resolutionProposalOutcome = matchedProtectedTrade?.resolution_proposal_outcome === "cancel_trade"
    ? "cancel_trade"
    : "continue_trade";
  const resolutionProposerId = Number(matchedProtectedTrade?.resolution_proposed_by_user_id || 0);
  const currentUserProposedResolution = resolutionProposalPending && resolutionProposerId === currentUserId;
  const canDecideResolution = resolutionProposalPending && resolutionProposerId > 0 && resolutionProposerId !== currentUserId;
  const unresolvedTradeProblem = ["DISPUTED", "NOT_RECEIVED"].includes(matchedDerivedOutcome)
    || ["opened", "open_note_added", "resolution_proposed"].includes(String(matchedProtectedTrade?.dispute_status || "").toLowerCase());
  const tradeAgreementAccepted = [
    "agreed",
    "payment_instructed",
    "payment_claimed",
    "payment_under_review",
    "payment_received",
    "credit_risk_accepted",
    "release_pending",
    "released",
    "received",
    "not_received",
    "disputed",
  ].includes(matchedTradeStatus);
  const deferredCreditAccepted =
    matchedPaymentTiming === "deferred_credit" && tradeAgreementAccepted;
  const creditRiskAccepted = matchedTradeStatus === "credit_risk_accepted";
  const fulfilmentReady =
    matchedTradeStatus === "payment_received" || creditRiskAccepted;
  const fulfilmentRecorded = ["released", "received", "not_received", "disputed"].includes(matchedTradeStatus)
    || ["MUTUALLY_CONFIRMED", "PROVIDER_REPORTED_COMPLETED", "REQUESTER_REPORTED_RECEIVED"].includes(matchedDerivedOutcome);
  const mutuallyConfirmed = matchedDerivedOutcome === "MUTUALLY_CONFIRMED";
  const financiallySettled = matchedProtectedTrade?.is_financially_settled === true
    || matchedSettlementState === "SETTLED"
    || matchedPaymentStatus === "seller_confirmed_received";
  const deferredSettlementPending = matchedPaymentTiming === "deferred_credit"
    && mutuallyConfirmed
    && !financiallySettled;
  const completionShareReady = mutuallyConfirmed && financiallySettled;
  const canRequestPaymentDetails = Boolean(
    isBuyerForTrade &&
    matchedProtectedTrade?.id &&
    tradeAgreementAccepted &&
    !matchedPaymentReference &&
    !["claimed", "seller_confirmed_received"].includes(matchedPaymentStatus) &&
    (matchedPaymentTiming === "pay_now" || deferredSettlementPending)
  );
  const canSendPaymentDetails = Boolean(
    isSellerForTrade &&
    matchedProtectedTrade?.id &&
    tradeAgreementAccepted &&
    !["claimed", "seller_confirmed_received"].includes(matchedPaymentStatus) &&
    ((matchedPaymentTiming === "pay_now" && !fulfilmentRecorded) || deferredSettlementPending)
  );
  const canClaimPayment = Boolean(
    isBuyerForTrade &&
    matchedProtectedTrade?.id &&
    tradeAgreementAccepted &&
    matchedPaymentStatus === "instruction_added" &&
    matchedPaymentReference
  );
  const canConfirmPayment = Boolean(
    isSellerForTrade && matchedProtectedTrade?.id && matchedPaymentStatus === "claimed"
  );
  const canConfirmReceipt = Boolean(
    isBuyerForTrade && matchedProtectedTrade?.id && matchedTradeStatus === "released"
  );
  const canRestoreAgreementCard = Boolean(
    isSellerForTrade &&
    matchedProtectedTrade?.id &&
    (matchedTradeStatus === "awaiting_buyer_acceptance" || matchedTradeStatus === "amendment_requested") &&
    currentAgreementCardMissing
  );
  const matchedPendingTradeConversationNotice = pendingTradeConversationNotices.find(
    (notice) => Number(notice.tradeId) === Number(matchedProtectedTrade?.id || 0)
  ) || null;
  const showTradeSteps = Boolean(
    (!focusedPresentation && tradeContextAvailable) ||
    ambiguousTradeSelection ||
    matchedProtectedTrade?.id ||
    tradeStepsOpen ||
    protectedTradeFormOpen ||
    tradeStateAccess === "uncertain" ||
    matchedPendingTradeConversationNotice ||
    tradeConversationRepairNotice
  );
  const payoutReturnParams = new URLSearchParams({
    return: "demand-trade",
    demand_id: String(requestId),
  });
  const payoutDetailsPath = withCommunityQuery(
    `${APP_ROUTES.PAYOUT_DETAILS}?${payoutReturnParams.toString()}`,
    communityId
  );
  const merchantVerificationPath = withCommunityQuery(APP_ROUTES.MERCHANT_VERIFY, communityId);
  const completedShopRootUrl = transactionContext?.shopPath ? publicShopRootUrl(transactionContext.shopPath) : "";
  const completedShopOwnerId = publicShopOwnerId(completedShopRootUrl);
  const completedShopShareUrl = completedShopOwnerId ? completedShopRootUrl : "";
  const completedProductShareUrl = completedShopOwnerId && supplyProductId
    ? publicShopBlockUrl({ gmfnId: completedShopOwnerId, productId: supplyProductId, clanId: communityId || undefined })
    : "";

  useEffect(() => {
    setResolutionSummary("");
    setResolutionOutcome("continue_trade");
  }, [matchedProtectedTrade?.id, resolutionProposalPending]);

  useEffect(() => {
    if (!currentUserId || !requestId) {
      setPendingTradeConversationNotices([]);
      return;
    }
    setPendingTradeConversationNotices(
      storedTradeConversationNotices().filter(
        (notice) => notice.authorUserId === currentUserId && notice.requestId === requestId
      )
    );
  }, [currentUserId, requestId]);

  useEffect(() => {
    if (!tradeContextAvailable) {
      setProtectedTrades([]);
      setTradeStateAccess("available");
      return;
    }
    if (conversationAccess !== "available") return;
    setTradeStateAccess("loading");
    void refreshProtectedTradeState();
  }, [
    activePeerUserId,
    requestId,
    sourceDemandResponseId,
    supplyProductId,
    supplyShopId,
    tradeContextAvailable,
    conversationAccess,
  ]);

  useEffect(() => {
    if (!tradeContextAvailable || conversationAccess !== "available") return;
    let active = true;
    const refresh = () => {
      if (!active || (typeof document !== "undefined" && document.visibilityState !== "visible")) return;
      void refreshProtectedTradeState();
    };
    const timer = window.setInterval(refresh, 4000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [
    activePeerUserId,
    conversationAccess,
    requestId,
    sourceDemandResponseId,
    supplyProductId,
    supplyShopId,
    tradeContextAvailable,
  ]);

  useEffect(() => {
    setCompletionReferralDismissed(false);
    setCompletionReferralNotice("");
  }, [matchedProtectedTrade?.id]);

  async function shareCompletedTrade(kind: "shop" | "product") {
    const url = kind === "product" ? completedProductShareUrl : completedShopShareUrl;
    if (!url || !isOwner || !completionShareReady) {
      setError("A completed and settled buyer Trade Record and a public Shop link are required before sharing.");
      return;
    }
    if (sharingCompletionReferral) return;
    const shopName = String(transactionContext?.shopName || preferredRecipientName || "this GSN Shop").trim();
    const itemName = String(transactionContext?.productTitle || matchedProtectedTrade?.item_title || "this product or service").trim();
    const title = kind === "product" ? `${itemName} from ${shopName}` : `GSN Shop: ${shopName}`;
    const message = kind === "product"
      ? `I found ${itemName} from ${shopName} through GSN. Please review the Shop information and make your own decision. GSN does not guarantee or endorse the seller.`
      : `I found ${shopName} through GSN. You can view the Shop here and make your own decision. GSN does not guarantee or endorse the seller.`;
    setSharingCompletionReferral(kind);
    setCompletionReferralNotice("");
    setError("");
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        try {
          await navigator.share({ title, text: message, url });
          setCompletionReferralNotice("Share sheet opened. Nothing was posted automatically.");
          return;
        } catch (err: any) {
          if (String(err?.name || "") === "AbortError") return;
        }
      }
      const copied = await safeCopy(`${title}\n${message}\n${url}`);
      if (!copied) throw new Error("Your phone could not open sharing or copy the link.");
      setCompletionReferralNotice("Link and message copied. Choose where you want to share them.");
    } catch (err: any) {
      setError(String(err?.message || "This completed Trade Record could not be shared right now."));
    } finally {
      setSharingCompletionReferral("");
    }
  }

  async function shareMerchantVerificationDesk() {
    const tradeId = Number(matchedProtectedTrade?.id || 0);
    if (!isOwner || !tradeId || matchedPaymentTiming !== "deferred_credit") {
      setError("A release-before-payment Trade Record is required before Merchant Verification can be shared.");
      return;
    }
    if (sharingMerchantDesk) return;

    setSharingMerchantDesk(true);
    setError("");
    try {
      const merchantLink = await getMerchantLink(72, "standard");
      const deskPath = merchantReleaseDeskPath(merchantLink.path);
      if (!deskPath) throw new Error("GSN could not prepare the Merchant Verification desk.");
      const deskUrl = typeof window === "undefined"
        ? deskPath
        : new URL(deskPath, window.location.origin).toString();
      const response = await createTradeConversationResponse(
        `Merchant Verification desk for ${matchedTradeCode}. The seller can review the current TrustSlip evidence and record goods release, courier or waybill, expected delivery, and the agreed payment schedule. GSN does not guarantee repayment or delivery.\n${deskUrl}`,
        stableTradeConversationKey(
          "demand-merchant-verification-desk",
          requestId,
          tradeId,
          String(merchantLink.verification_link_id || merchantLink.pack_id || "shared")
        )
      );
      await createDemandMediaAttachment("response", Number(response.id), {
        kind: "link",
        link: deskUrl,
      });
      if (merchantLink.pack_id) {
        try {
          await addProtectedTradeEvent(tradeId, {
            event_type: "evidence.attached",
            note: "Buyer shared a signed Merchant Verification desk for release-before-payment review and tracking.",
            evidence_pack_id: String(merchantLink.pack_id),
            meta: {
              source: "demand_box_conversation",
              request_id: requestId,
              merchant_verification_scope: "release_before_payment",
              verification_link_id: merchantLink.verification_link_id,
              buyer_shared_release_tracking_desk: true,
            },
          });
        } catch {
          setError("Merchant Verification was shared, but its evidence reference was not attached to the Trade Record. The shared desk still works.");
        }
      }
      stickToLatestRef.current = true;
      await load();
    } catch (err: any) {
      setError(String(err?.message || "Merchant Verification could not be prepared and shared."));
    } finally {
      setSharingMerchantDesk(false);
    }
  }

  async function sendSellerPaymentDetailsNow() {
    if (sendingPaymentDetailsRef.current) return;
    if (!requireFreshTradeState()) return;
    const tradeId = Number(matchedProtectedTrade?.id || 0);
    if (!isSellerForTrade || !tradeId) {
      setError("A matched Trade Record is required before the seller can send payment details.");
      return;
    }

    sendingPaymentDetailsRef.current = true;
    setSendingPaymentDetails(true);
    setPaymentAccountSetupRequired(false);
    setError("");
    let paymentReferenceCreated = false;
    try {
      const details = await createProtectedTradePaymentReference(tradeId);
      paymentReferenceCreated = true;
      const paymentMessage = serializeSellerPaymentMessage({
        itemTitle: details.item_title,
        amount: String(details.amount),
        currency: details.currency,
        accountName: details.account_name,
        accountNumber: details.account_number,
        bankName: details.bank_name,
        sortCode: details.sort_code || undefined,
        routingNumber: details.routing_number || undefined,
        iban: details.iban || undefined,
        swiftBic: details.swift_bic || undefined,
        country: details.country || undefined,
        paymentReference: details.payment_reference,
        tradeCode: details.trade_code,
      });
      await createTradeConversationResponse(
        paymentMessage,
        stableTradeConversationKey(
          "demand-seller-payment",
          requestId,
          tradeId,
          details.payment_reference
        )
      );
      const items = await listProtectedTrades({ limit: 50 });
      setProtectedTrades(Array.isArray(items) ? items : []);
      setPaymentRequestPreview(null);
      setConversationActionNotice("The payment request was sent in this private conversation.");
      setBankDetailsAttachmentOpen(false);
      setAttachmentsOpen(false);
      stickToLatestRef.current = true;
      await load();
    } catch (err: any) {
      const message = String(
        err?.message ||
          "Seller payment details could not be sent. Check the Trade Record amount and saved account details."
      );
      setPaymentAccountSetupRequired(
        /(?:seller|saved) account details (?:are missing|are incomplete)|account name, number, and bank/i.test(
          message
        )
      );
      if (paymentReferenceCreated) {
        await refreshProtectedTradeState();
        setError(
          "Bank details and the payment code were saved. The chat card was not confirmed, so retry Send payment request; GSN will reuse the same code and message."
        );
      } else {
        setError(message);
      }
    } finally {
      sendingPaymentDetailsRef.current = false;
      setSendingPaymentDetails(false);
    }
  }

  async function prepareSellerPaymentDetails() {
    if (sendingPaymentDetailsRef.current) return;
    if (!requireFreshTradeState()) return;
    const tradeId = Number(matchedProtectedTrade?.id || 0);
    if (!isSellerForTrade || !tradeId) {
      setError("A matched Trade Record is required before the seller can send payment details.");
      return;
    }
    sendingPaymentDetailsRef.current = true;
    setSendingPaymentDetails(true);
    setPaymentAccountSetupRequired(false);
    setError("");
    try {
      const details = await previewProtectedTradePaymentReference(tradeId);
      setPaymentRequestPreview(details);
      setConversationActionNotice("Review the payment details before sending them to the buyer.");
    } catch (err: any) {
      const message = String(err?.message || "Payment details could not be prepared. Check the saved seller account.");
      setPaymentAccountSetupRequired(
        /(?:seller|saved) account details (?:are missing|are incomplete)|account name, number, and bank/i.test(message)
      );
      setError(message);
    } finally {
      sendingPaymentDetailsRef.current = false;
      setSendingPaymentDetails(false);
    }
  }

  async function sendSellerPaymentDetails() {
    if (!paymentRequestPreview) {
      await prepareSellerPaymentDetails();
      return;
    }
    await sendSellerPaymentDetailsNow();
  }
  async function requestPaymentDetails() {
    if (requestingPaymentDetails) return;
    if (!requireFreshTradeState()) return;
    const tradeId = Number(matchedProtectedTrade?.id || 0);
    if (!isBuyerForTrade || !tradeId || !tradeAgreementAccepted || matchedPaymentReference) {
      setError("Accept the Trade Record first, then request payment details here.");
      return;
    }

    setRequestingPaymentDetails(true);
    setConversationActionNotice("");
    setError("");
    try {
      await createTradeConversationResponse(
        "I'm ready to proceed. Please send your payment details.",
        stableTradeConversationKey("demand-buyer-payment-request", requestId, tradeId, "request")
      );
      setConversationActionNotice("Request sent. The seller can send payment details in this conversation.");

      stickToLatestRef.current = true;
      await load();
    } catch (err: any) {
      setError(String(err?.message || "The request for payment details could not be sent."));
    } finally {
      setRequestingPaymentDetails(false);
    }
  }
  async function openProtectedTradeForm() {
    if (!requireFreshTradeState()) return;
    setError("");
    if ((matchedTradeStatus === "amendment_requested" || (isGeneralChatTrade && matchedTradeStatus === "awaiting_seller_review")) && matchedProtectedTrade?.id) {
      setProtectedTradeFormOpen(true);
      const meta = matchedProtectedTrade.meta || {};
      setProtectedTradeDraft({
        itemTitle: String(matchedProtectedTrade.item_title || ""),
        quantity: String(meta.quantity || ""),
        amount: String(matchedProtectedTrade.amount || ""),
        currency: String(matchedProtectedTrade.currency || "").toUpperCase(),
        termsSummary: String(matchedProtectedTrade.terms_summary || ""),
        paymentTiming: meta.payment_timing === "deferred_credit" ? "deferred_credit" : "pay_now",
        fulfilmentMethod: normalizeFulfilmentMethod(meta.fulfilment_method),
        fulfilmentConfirmed: false,
      });
      return;
    }
    if (protectedTradeDraft.itemTitle) {
      setProtectedTradeFormOpen(true);
      return;
    }
    if (!listedTradeContextAvailable) {
      if (!unlistedTradeContextAvailable && !generalConversationTradeContextAvailable) {
        setProtectedTradeFormOpen(false);
        setError("Start with the agreed item or service, quantity, final price, and terms before preparing the invoice.");
        return;
      }
      setProtectedTradeDraft({
        itemTitle: isGeneralChatTrade ? "" : String(requestTitle || transactionContext?.productTitle || "").trim(),
        quantity: "",
        amount: "",
        currency: String(transactionContext?.currency || "NGN").trim().toUpperCase(),
        termsSummary: "Confirm the work or item, timing, completion method, and any related charge in this conversation.",
        paymentTiming: "pay_now",
        fulfilmentMethod: "",
        fulfilmentConfirmed: false,
      });
      setProtectedTradeFormOpen(true);
      return;
    }
    if (!requestId || !supplyProductId || !supplyShopId) {
      setProtectedTradeFormOpen(false);
      setError("The validated request, product, and Shop link is required before GSN can prepare this record.");
      return;
    }
    try {
      const handoff = await getDemandSupplyTradeHandoff(requestId, supplyProductId, {
        shop_id: supplyShopId,
      });
      const quantity = Number(transactionContext?.quantity || 0);
      setProtectedTradeDraft({
        itemTitle: String(
          handoff.item_title || handoff.product_title || transactionContext?.productTitle || ""
        ).trim(),
        quantity: quantity > 0 ? String(quantity) : "",
        amount: preparedTradeAmount(transactionContext?.unitPrice, quantity),
        currency: String(transactionContext?.currency || "").trim().toUpperCase(),
        termsSummary: preparedTerms(transactionContext?.fulfilmentMethod),
        paymentTiming: "pay_now",
        fulfilmentMethod: normalizeFulfilmentMethod(transactionContext?.fulfilmentMethod),
        fulfilmentConfirmed: false,
      });
      setProtectedTradeFormOpen(true);
    } catch (err: any) {
      setProtectedTradeFormOpen(false);
      setError(String(err?.message || "GSN could not prepare the matched product record. Check the request and Shop link, then try again."));
    }
  }

  async function issueProtectedTrade() {
    if (creatingProtectedTradeRef.current) return;
    if (!requireFreshTradeState()) return;
    const itemTitle = protectedTradeDraft.itemTitle.trim();
    const quantity = protectedTradeDraft.quantity.trim();
    const amount = protectedTradeDraft.amount.trim();
    const currency = protectedTradeDraft.currency.trim().toUpperCase();
    const termsSummary = protectedTradeDraft.termsSummary.trim();
    const fulfilmentMethod = normalizeFulfilmentMethod(protectedTradeDraft.fulfilmentMethod);
    if (!itemTitle || !quantity || !amount || !currency || !termsSummary || !fulfilmentMethod || !protectedTradeDraft.fulfilmentConfirmed) {
      setError("Select and confirm the fulfilment method, then check the quantity, final total, currency, and terms before confirming this record.");
      return;
    }
    creatingProtectedTradeRef.current = true;
    setCreatingProtectedTrade(true);
    setError("");
    let created: ProtectedTradeRecord | null = null;
    try {
      if ((matchedTradeStatus === "amendment_requested" || (isGeneralChatTrade && matchedTradeStatus === "awaiting_seller_review")) && matchedProtectedTrade?.id) {
        await addProtectedTradeEvent(Number(matchedProtectedTrade.id), {
          event_type: "terms.reissued",
          note: matchedTradeStatus === "awaiting_seller_review"
            ? "Seller reviewed and approved the buyer's proposed Trade Record terms."
            : "Seller reissued the amended invoice.",
          meta: {
            source: isGeneralChatTrade ? "general_chat_conversation" : "demand_box_conversation",
            conversation_request_id: isGeneralChatTrade ? requestId : null,
            item_title: itemTitle,
            quantity,
            amount,
            currency,
            terms_summary: termsSummary,
            payment_timing: protectedTradeDraft.paymentTiming,
            fulfilment_method: fulfilmentMethod,
            listed_unit_price: transactionContext?.unitPrice || null,
            request_id: requestId,
          },
        });
        created = await getProtectedTrade(Number(matchedProtectedTrade.id));
      } else {
        const tradeSource = listedTradeContextAvailable
          ? "demand_supply_match_conversation"
          : unlistedTradeContextAvailable
            ? "demand_box_private_conversation"
            : isGeneralChatTrade
              ? "general_chat_conversation"
              : "";
        if (!tradeSource) {
          throw new Error("GSN could not verify the source conversation for this Trade Record. Reopen the genuine request and try again.");
        }
        const sourcePayload = listedTradeContextAvailable
          ? {
              source_demand_id: requestId,
              source_match_product_id: supplyProductId,
              source_match_shop_id: supplyShopId,
            }
          : unlistedTradeContextAvailable
            ? { source_demand_response_id: sourceDemandResponseId }
            : isGeneralChatTrade
              ? {
                  seller_user_id: generalTransactionRole === "seller" ? currentUserId : activePeerUserId,
                  buyer_user_id: generalTransactionRole === "buyer" ? currentUserId : activePeerUserId,
                }
              : { seller_user_id: currentUserId, buyer_user_id: ownerUserId };
        created = await createProtectedTrade({
          clan_id: communityId || undefined,
          participant_role: isGeneralChatTrade ? generalTransactionRole : "seller",
          ...sourcePayload,
          item_title: itemTitle,
          terms_summary: termsSummary,
          amount,
          currency,
          meta: {
            source: tradeSource,
            origin_source: transactionContext?.originSource || null,
            conversation_request_id: isGeneralChatTrade ? requestId : null,
            transaction_role: isGeneralChatTrade ? generalTransactionRole : null,
            quantity,
            payment_timing: protectedTradeDraft.paymentTiming,
            deferred_credit: protectedTradeDraft.paymentTiming === "deferred_credit",
            merchant_verification_relevant: protectedTradeDraft.paymentTiming === "deferred_credit",
            fulfilment_method: fulfilmentMethod,
            listed_unit_price: transactionContext?.unitPrice || null,
            prepared_from_request: true,
            not_escrow: true,
            not_money_custody: true,
          },
        });
      }
      setProtectedTrades((current) => {
        const createdId = Number(created?.id || 0);
        return current.some((trade) => Number(trade.id || 0) === createdId)
          ? current.map((trade) => Number(trade.id || 0) === createdId ? created as ProtectedTradeRecord : trade)
          : [created as ProtectedTradeRecord, ...current];
      });
      await sendProtectedTradeAgreementCard(created);
      setProtectedTradeFormOpen(false);
      setProtectedTradeDraft({
        itemTitle: "",
        quantity: "",
        amount: "",
        currency: "",
        termsSummary: "",
        paymentTiming: "pay_now",
        fulfilmentMethod: "",
        fulfilmentConfirmed: false,
      });
      stickToLatestRef.current = true;
      await load();
    } catch (err: any) {
      if (created?.id) {
        await refreshProtectedTradeState();
      }
      setError(
        created?.id
          ? "The Trade Record was saved, but its agreement card was not confirmed in this chat. Do not create another record. Use Send invoice below."
          : String(err?.message || "Trade Record could not be issued.")
      );
    } finally {
      creatingProtectedTradeRef.current = false;
      setCreatingProtectedTrade(false);
    }
  }

  async function sendProtectedTradeAgreementCard(
    trade: ProtectedTradeRecord | null | undefined
  ) {
    const agreement = agreementFromProtectedTrade(trade);
    if (!agreement) {
      throw new Error("The saved Trade Record is missing agreement details.");
    }
    const agreementMessage = serializeProtectedTradeAgreementMessage(agreement);
    await createTradeConversationResponse(
      agreementMessage,
      stableTradeConversationKey(
        "demand-trade-agreement",
        requestId,
        agreement.tradeId,
        shortStableTextKey(agreementSignature(agreement))
      )
    );
  }

  async function shareTradeRecordSummary() {
    if (sharingTradeRecordRef.current || !matchedProtectedTrade?.id) return;
    if (!requireFreshTradeState()) return;
    sharingTradeRecordRef.current = true;
    setSharingTradeRecord(true);
    setError("");
    try {
      const trade = matchedProtectedTrade;
      const summary = tradeRecordConversationSummary(trade, {
        buyerName: documentBuyerName,
        sellerName: documentSellerName,
        shopName: transactionContext?.shopName,
        fulfilmentMethod: matchedFulfilmentMethod || transactionContext?.fulfilmentMethod,
      });
      const versionKey = shortStableTextKey(
        String(trade.updated_at || "") + "|" + String(trade.status || "") + "|" + String(trade.meta?.agreement_version || "")
      );
      await createTradeConversationResponse(
        summary,
        stableTradeConversationKey("demand-trade-record-summary", requestId, Number(trade.id), versionKey)
      );
      setConversationActionNotice("Trade Record summary sent in this private conversation.");
      stickToLatestRef.current = true;
      await load();
    } catch (err: any) {
      setError(String(err?.message || "The Trade Record summary could not be sent. Retry the same action."));
    } finally {
      sharingTradeRecordRef.current = false;
      setSharingTradeRecord(false);
    }
  }

  async function restoreProtectedTradeAgreementCard() {
    if (creatingProtectedTradeRef.current || !requireFreshTradeState()) return;
    creatingProtectedTradeRef.current = true;
    setCreatingProtectedTrade(true);
    setError("");
    try {
      await sendProtectedTradeAgreementCard(matchedProtectedTrade);
      stickToLatestRef.current = true;
      await load();
    } catch (err: any) {
      setError(
        String(
          err?.message ||
            "The agreement card could not be restored. Check the connection and retry the same action."
        )
      );
    } finally {
      creatingProtectedTradeRef.current = false;
      setCreatingProtectedTrade(false);
    }
  }

  async function recordAgreementDecision(
    agreement: ProtectedTradeAgreementMessage,
    decision: "accept" | "amend"
  ) {
    if (recordingTradeRef.current) return;
    if (!requireFreshTradeState()) return;
    recordingTradeRef.current = agreement.tradeId;
    setRecordingAgreementTradeId(agreement.tradeId);
    setError("");
    let decisionSaved = false;
    try {
      const accepted = decision === "accept";
      const eventType = accepted ? "terms.agreed" : "terms.amendment_requested";
      const expectedStatus = accepted ? "agreed" : "amendment_requested";
      try {
        await addProtectedTradeEvent(agreement.tradeId, {
          event_type: eventType,
          note: accepted
            ? "Buyer accepted the seller's invoice."
            : "Buyer requested changes to the invoice in the conversation.",
          agreement_version: accepted ? agreement.agreementVersion || null : null,
          meta: { source: isGeneralChatTrade ? "general_chat_conversation" : "demand_box_conversation", conversation_request_id: isGeneralChatTrade ? requestId : null, request_id: requestId },
        });
      } catch (eventError) {
        const items = await listProtectedTrades({ limit: 50 });
        setProtectedTrades(Array.isArray(items) ? items : []);
        const currentTrade = items.find(
          (trade) => Number(trade.id || 0) === agreement.tradeId
        );
        const currentAgreementVersion = String(
          currentTrade?.agreement_version || currentTrade?.meta?.agreement_version || ""
        ).trim();
        const acceptedAgreementVersion = String(agreement.agreementVersion || "").trim();
        const sameAcceptedVersion = !accepted || currentAgreementVersion === acceptedAgreementVersion;
        if (
          String(currentTrade?.status || "").toLowerCase() !== expectedStatus ||
          !sameAcceptedVersion
        ) {
          throw eventError;
        }
      }
      decisionSaved = true;
      await createTradeConversationResponse(
        accepted
          ? `Trade Record accepted: ${agreement.tradeCode}`
          : `Changes requested for Trade Record: ${agreement.tradeCode}`,
        stableTradeConversationKey(
          "demand-protected-trade-decision",
          requestId,
          agreement.tradeId,
          eventType
        )
      );
      if (!accepted) {
        setText(`Please amend Trade Record ${agreement.tradeCode}: `);
        window.requestAnimationFrame(() => textareaRef.current?.focus());
      }
      setTradeStepsOpen(true);
      setTradeDocumentOpen(true);
      stickToLatestRef.current = true;
      const items = await listProtectedTrades({ limit: 50 });
      setProtectedTrades(Array.isArray(items) ? items : []);
      await load();
    } catch (err: any) {
      const errorMessage = String(err?.message || "Trade Record decision could not be recorded.");
      setError(
        decisionSaved
          ? "Your Trade Record decision was saved, but its conversation update could not be completed. Do not create another agreement; reopen this conversation and retry the same action."
          : errorMessage
      );
      if (!decisionSaved && /agreement has changed|review the current agreement/i.test(errorMessage)) {
        setTradeStepsOpen(true);
        setTradeDocumentOpen(true);
        setConversationActionNotice("This agreement is out of date. Review the current agreement card before accepting.");
      }
    } finally {
      recordingTradeRef.current = 0;
      setRecordingAgreementTradeId(0);
    }
  }

  async function recordProtectedTradeStage(
    eventType:
      | "payment.claimed"
      | "payment.received"
      | "credit.risk_accepted"
      | "release.recorded"
      | "release.declined"
      | "receipt.confirmed"
      | "receipt.not_received"
      | "dispute.opened"
      | "dispute.resolution_proposed"
      | "dispute.resolution_rejected"
      | "dispute.resolved",
    note: string,
    conversationText: string,
    eventMeta: Record<string, unknown> = {}
  ) {
    const tradeId = Number(matchedProtectedTrade?.id || 0);
    if (!tradeId || recordingTradeRef.current) return;
    if (!requireFreshTradeState()) return;
    recordingTradeRef.current = tradeId;
    setRecordingAgreementTradeId(tradeId);
    setError("");
    let stageSaved = false;
    const conversationClientResponseId = stableTradeConversationKey(
      "demand-protected-trade-stage",
      requestId,
      tradeId,
      eventType
    );
    try {
      const expectedByEvent: Record<string, { status?: string; payment?: string; release?: string; receipt?: string; dispute?: string }> = {
        "payment.claimed": { status: "payment_claimed", payment: "claimed" },
        "payment.received": { status: "payment_received", payment: "seller_confirmed_received" },
        "credit.risk_accepted": { status: "credit_risk_accepted" },
        "release.recorded": { status: "released", release: "released" },
        "release.declined": { release: "declined" },
        "receipt.confirmed": { status: "received", receipt: "received" },
        "receipt.not_received": { status: "not_received", receipt: "not_received" },
        "dispute.opened": { status: "disputed", dispute: "opened" },
        "dispute.resolution_proposed": { dispute: "resolution_proposed" },
        "dispute.resolution_rejected": { dispute: "opened" },
        "dispute.resolved": { dispute: "resolved" },
      };
      try {
        await addProtectedTradeEvent(tradeId, {
          event_type: eventType,
          note,
          meta: {
            source: "demand_box_conversation",
            request_id: requestId,
            ...eventMeta,
          },
        });
      } catch (eventError) {
        const items = await listProtectedTrades({ limit: 50 });
        setProtectedTrades(Array.isArray(items) ? items : []);
        const currentTrade = items.find((trade) => Number(trade.id || 0) === tradeId);
        const expected = expectedByEvent[eventType] || {};
        const saved =
          (expected.status && String(currentTrade?.status || "").toLowerCase() === expected.status) ||
          (expected.payment && String(currentTrade?.payment_status || "").toLowerCase() === expected.payment) ||
          (expected.release && String(currentTrade?.release_status || "").toLowerCase() === expected.release) ||
          (expected.receipt && String(currentTrade?.receipt_status || "").toLowerCase() === expected.receipt) ||
          (expected.dispute && String(currentTrade?.dispute_status || "").toLowerCase() === expected.dispute);
        if (!saved) throw eventError;
      }
      stageSaved = true;
      await createTradeConversationResponse(
        conversationText,
        conversationClientResponseId
      );
      const items = await listProtectedTrades({ limit: 50 });
      setProtectedTrades(Array.isArray(items) ? items : []);
      const actionNotice: Record<string, string> = {
        "payment.claimed": "Your payment report was recorded. The seller still needs to confirm receipt.",
        "payment.received": "The seller's receipt confirmation was recorded. The next fulfilment step is now available.",
        "credit.risk_accepted": "The seller's credit decision was recorded. Continue with the agreed release or tracking step.",
        "release.recorded": "The seller's release or completion was recorded. The buyer can now confirm receipt.",
        "release.declined": "Release was paused and the conversation remains open.",
        "receipt.confirmed": "Receipt was confirmed. This Trade Record is complete.",
        "receipt.not_received": "The buyer reported that the item or service was not received.",
        "dispute.opened": "The issue was recorded. Keep the conversation and evidence together here.",
        "dispute.resolution_proposed": "The proposed solution was sent for the other person to review.",
        "dispute.resolution_rejected": "The proposed solution was not accepted. The issue remains open.",
        "dispute.resolved": "The agreed solution was recorded.",
      };
      setConversationActionNotice(actionNotice[eventType] || "The Trade Record action was recorded in this private conversation.");
      stickToLatestRef.current = true;
      await load();
    } catch (err: any) {
      if (stageSaved) {
        const queued = queueTradeConversationNotice({
          requestId,
          tradeId,
          authorUserId: currentUserId,
          recipientUserId: isOwner ? Number(activePeerUserId || 0) : 0,
          supplyProductId: Number(supplyProductId || 0),
          supplyShopId: Number(supplyShopId || 0),
          eventType,
          text: conversationText,
          clientResponseId: conversationClientResponseId,
          createdAt: Date.now(),
        });
        setPendingTradeConversationNotices(
          queued.filter((notice) => notice.authorUserId === currentUserId && notice.requestId === requestId)
        );
        setTradeConversationRepairNotice("Your Trade Record action was saved. The matching conversation update is still pending. Do not repeat the transaction action.");
        setError("");
        try {
          const items = await listProtectedTrades({ limit: 50 });
          setProtectedTrades(Array.isArray(items) ? items : []);
          await load();
        } catch {
          // The queued notice and saved Trade Record remain available for recovery.
        }
      } else {
        setError(String(err?.message || "Trade Record step could not be recorded."));
      }
    } finally {
      recordingTradeRef.current = 0;
      setRecordingAgreementTradeId(0);
    }
  }

  async function repairTradeConversationUpdate(notice: PendingTradeConversationNotice) {
    if (repairingTradeConversationNotice) return;
    setRepairingTradeConversationNotice(notice.clientResponseId);
    setError("");
    setTradeConversationRepairNotice("Updating the conversation. The saved transaction action will not be repeated.");
    try {
      await createTradeConversationResponse(notice.text, notice.clientResponseId, {
        recipientUserId: notice.recipientUserId,
        supplyProductId: notice.supplyProductId,
        supplyShopId: notice.supplyShopId,
      });
      const remaining = clearTradeConversationNotice(notice.clientResponseId);
      setPendingTradeConversationNotices(
        remaining.filter((item) => item.authorUserId === currentUserId && item.requestId === requestId)
      );
      setTradeConversationRepairNotice("Conversation updated. Your transaction action was not repeated.");
      stickToLatestRef.current = true;
      await load();
    } catch (err: any) {
      setTradeConversationRepairNotice("Your Trade Record action remains saved. The conversation update is still waiting for a better connection.");
      setError(String(err?.message || "The conversation could not be updated yet."));
    } finally {
      setRepairingTradeConversationNotice("");
    }
  }
  function resolveConversationScrollOwner(thread: HTMLElement): HTMLElement | null {
    if (!pageScrollMode || typeof window === "undefined") return thread;

    let node = thread.parentElement;
    while (node && node !== document.body && node !== document.documentElement) {
      const style = window.getComputedStyle(node);
      const overflowY = `${style.overflowY || ""} ${style.overflow || ""}`;
      if (/(auto|scroll|overlay)/.test(overflowY) && node.scrollHeight > node.clientHeight + 8) {
        return node;
      }
      node = node.parentElement;
    }
    return null;
  }

  function updateConversationScrollPosition() {
    const thread = threadRef.current;
    if (!thread) return;

    const owner = scrollOwnerRef.current || resolveConversationScrollOwner(thread);
    if (!pageScrollMode || owner === thread) {
      stickToLatestRef.current = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 48;
    } else if (owner) {
      const ownerRect = owner.getBoundingClientRect();
      const endElement = composerRef.current || thread;
      const endRect = endElement.getBoundingClientRect();
      const endOffset = endRect.bottom - ownerRect.top + owner.scrollTop;
      stickToLatestRef.current = endOffset - owner.scrollTop - owner.clientHeight < 48;
    } else {
      const endElement = composerRef.current || thread;
      const endRect = endElement.getBoundingClientRect();
      stickToLatestRef.current = endRect.bottom - window.scrollY - window.innerHeight < 48;
    }

    if (stickToLatestRef.current && newMessageCount) setNewMessageCount(0);
  }

  function scrollToLatest() {
    const thread = threadRef.current;
    if (!thread) return;

    const owner = scrollOwnerRef.current || resolveConversationScrollOwner(thread);
    if (!pageScrollMode || owner === thread) {
      thread.scrollTop = thread.scrollHeight;
    } else {
      const endElement = composerRef.current || thread;
      const endRect = endElement.getBoundingClientRect();
      if (owner) {
        const ownerRect = owner.getBoundingClientRect();
        const targetTop = endRect.bottom - ownerRect.top + owner.scrollTop - owner.clientHeight;
        owner.scrollTo({ top: Math.max(0, Math.round(targetTop)), behavior: "auto" });
      } else {
        window.scrollTo({ top: Math.max(0, Math.round(endRect.bottom + window.scrollY - window.innerHeight)), behavior: "auto" });
      }
    }
    stickToLatestRef.current = true;
    setNewMessageCount(0);
  }

  useEffect(() => {
    if (!threadRef.current) return;
    const thread = threadRef.current;
    const owner = resolveConversationScrollOwner(thread);
    scrollOwnerRef.current = owner;
    const scrollTarget: HTMLElement | Window = owner || window;
    const handleScroll = () => updateConversationScrollPosition();
    scrollTarget.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();

    if (loading) {
      return () => scrollTarget.removeEventListener("scroll", handleScroll);
    }
    const threadKey = `${requestId}:${activePeerUserId}`;
    const openingThread = openedThreadRef.current !== threadKey;
    openedThreadRef.current = threadKey;
    if (!openingThread && !stickToLatestRef.current) {
      return () => scrollTarget.removeEventListener("scroll", handleScroll);
    }
    const frame = window.requestAnimationFrame(() => {
      scrollToLatest();
    });
    return () => {
      window.cancelAnimationFrame(frame);
      scrollTarget.removeEventListener("scroll", handleScroll);
    };
  }, [activePeerUserId, conversationScrollMode, loading, requestId, visibleRows.length]);

  useEffect(() => {
    if (!activePeerUserId || !visibleRows.some((row) => row.is_unread)) return;
    let cancelled = false;
    const markRead = privateConversationId
      ? markPrivateConversationRead(privateConversationId)
      : markMarketplaceRequestResponsesRead(requestId, activePeerUserId);
    void markRead
      .then(() => {
        if (cancelled) return;
        setRows((current) => {
          const next = current.map((row) =>
            Number(row.author_user_id) === activePeerUserId &&
            Number(row.recipient_user_id) === currentUserId
              ? { ...row, is_unread: false, read_at: row.read_at || new Date().toISOString() }
              : row
          );
          rowsRef.current = next;
          return next;
        });
        onUnreadChanged?.();
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [activePeerUserId, currentUserId, onUnreadChanged, privateConversationId, requestId, visibleRows]);

  async function send() {
    if (voiceRecording) {
      setError("Tap Stop and wait for Voice note ready before sending your reply.");
      return;
    }
    if (!text.trim() && !voice && !mediaFile && !mediaLink.trim()) {
      setError("Add a message, voice note, or attachment.");
      return;
    }
    if (isOwner && !recipientUserId) {
      setError("Choose the member you are replying to.");
      return;
    }

    setSending(true);
    setError("");
    try {
      const created = await createMarketplaceRequestResponse(
        requestId,
        {
          text: text.trim() || (mediaFile || mediaLink.trim() ? "Attachment" : undefined),
          client_response_id: clientKey("demand-response"),
          recipient_user_id: isOwner ? recipientUserId : undefined,
          supply_product_id: isOwner && supplyProductId ? supplyProductId : undefined,
          supply_shop_id: isOwner && supplyShopId ? supplyShopId : undefined,
          show_sender_photo: canSharePhoto && showPhoto,
        },
        voice
      );
      let attachmentError = "";
      if (mediaFile || mediaLink.trim()) {
        try {
          await createDemandMediaAttachment("response", created.id, {
            kind: mediaLink.trim() ? "link" : mediaKind,
            file: mediaFile,
            link: mediaLink.trim() || undefined,
          });
        } catch (attachmentErr: any) {
          attachmentError = String(attachmentErr?.message || "The attachment could not be added.");
        }
      }
      setText("");
      void publishActivity("active");
      setVoice(null);
      setMediaFile(null);
      setMediaLink("");
      setShowPhoto(true);
      setAttachmentsOpen(false);
      setVoiceOpen(false);
      stickToLatestRef.current = true;
      setShowPhoto(true);
      await load();
      if (attachmentError) {
        setError(`Reply sent, but the attachment was not added: ${attachmentError}`);
      }
    } catch (err: any) {
      setError(String(err?.message || "Reply could not be sent."));
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      data-gsn-demand-private-replies="true"
      data-gsn-demand-conversation-access={conversationAccess}
      data-gsn-demand-presentation={presentationMode}
      data-gsn-conversation-variant={focusedPresentation ? focusedConversationVariant : undefined}
      aria-label={
        conversationAccess === "available"
          ? "Private conversation. Only the requester and this member can read or play it."
          : undefined
      }
      style={{
        padding: focusedPresentation ? 0 : embedded ? 0 : compact ? 12 : 14,
        borderRadius: focusedPresentation ? 0 : embedded ? 0 : compact ? 22 : 18,
        border: embedded
          ? "none"
          : compact
            ? "1px solid rgba(13,95,168,0.18)"
            : "1px solid rgba(13,95,168,0.16)",
        background: focusedPresentation
          ? focusedConversationTheme.panelBackground
          : embedded
            ? "transparent"
            : compact
              ? "linear-gradient(180deg, #F6FBFF 0%, #FFFFFF 100%)"
              : "#FFFFFF",
        boxShadow: embedded ? "none" : compact ? "0 10px 24px rgba(15,55,95,0.10)" : undefined,
        position: focusedPresentation ? "relative" : undefined,
        overflow: focusedPresentation && !pageScrollMode ? "hidden" : undefined,
        display: focusedPresentation && !pageScrollMode ? "flex" : "grid",
        flexDirection: focusedPresentation && !pageScrollMode ? "column" : undefined,
        minHeight: focusedPresentation && !pageScrollMode ? 0 : undefined,
        height: focusedPresentation && !pageScrollMode ? "100%" : undefined,
        gap: focusedPresentation ? 0 : embedded ? 9 : 12,
      }}
    >
      {conversationAccess === "available" && !compact && !focusedPresentation ? <div>
        <div style={{ color: "#0B1F33", fontSize: 16, fontWeight: 950 }}>
          Listen & reply
        </div>
        <div style={{ marginTop: 3, color: "#587087", fontSize: 12, lineHeight: 1.45 }}>
          Replies stay private between the requester and each responding member.
        </div>
      </div> : null}

      {isOwner && !privateConversationId && latestExternalResponseId > 0 ? (
        <div
          data-gsn-demand-buyer-outcome="true"
          style={{
            display: "grid",
            gap: 8,
            padding: "11px 12px",
            borderRadius: 14,
            border: "1px solid rgba(214,170,69,0.34)",
            background: "linear-gradient(135deg, #FFFDF4 0%, #F7FBFF 100%)",
          }}
        >
          <div style={{ color: "#0B1F33", fontSize: 13, fontWeight: 950 }}>
            Did this response help?
          </div>
          <div style={{ color: "#587087", fontSize: 11, lineHeight: 1.4 }}>
            Your answer measures a useful reply separately from a completed transaction.
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
            <PrimaryButton
              type="button"
              disabled={buyerOutcomeBusy}
              busy={buyerOutcomeBusy && capabilityOutcome?.buyer_outcome !== "helpful"}
              busyLabel="Saving"
              onClick={() => void submitBuyerOutcome("helpful")}
              debugId={`demand-box.response.${requestId}.buyer-outcome.helpful`}
              data-gsn-demand-buyer-outcome-action="helpful"
              stableHeight={38}
              style={{ borderRadius: 11, fontSize: 11.5 }}
            >
              Helpful
            </PrimaryButton>
            <SecondaryButton
              type="button"
              disabled={buyerOutcomeBusy}
              busy={buyerOutcomeBusy && capabilityOutcome?.buyer_outcome !== "still_looking"}
              busyLabel="Saving"
              onClick={() => void submitBuyerOutcome("still_looking")}
              debugId={`demand-box.response.${requestId}.buyer-outcome.still-looking`}
              data-gsn-demand-buyer-outcome-action="still_looking"
              stableHeight={38}
              style={{ borderRadius: 11, fontSize: 11.5 }}
            >
              Still looking
            </SecondaryButton>
          </div>
          {capabilityOutcome?.buyer_outcome ? (
            <div style={{ color: "#24577A", fontSize: 10.5, fontWeight: 850 }}>
              Current outcome: {capabilityOutcome.buyer_outcome === "helpful" ? "Helpful" : "Still looking"}
            </div>
          ) : null}
          {buyerOutcomeNotice ? <div role="status" style={{ color: "#17663D", fontSize: 10.5, fontWeight: 850 }}>{buyerOutcomeNotice}</div> : null}
          {buyerOutcomeError ? <div role="alert" style={{ color: "#B42318", fontSize: 10.5, fontWeight: 850 }}>{buyerOutcomeError}</div> : null}
        </div>
      ) : null}

      {conversationAccess === "available" && ((!focusedPresentation && isOwner && participantThreads.length > 0) || showFocusedParticipantSelection) ? (
        <div data-gsn-demand-thread-list="true" style={{ display: "grid", gap: 7 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              color: "#29445E",
              fontSize: 12,
              fontWeight: 900,
            }}
          >
            <span>Responses</span>
            <span>{participantThreads.length} private threads</span>
          </div>
          <div
            data-gsn-demand-thread-list-scroll="true"
            style={{
              display: "grid",
              gap: 6,
              maxHeight: compact ? 260 : 320,
              overflowY: "auto",
              padding: 2,
              overscrollBehavior: "contain",
            }}
          >
            {participantThreads.map((thread) => {
              const selected = thread.id === recipientUserId;
              return (
                <StableButton
                  key={thread.id}
                  type="button"
                  debugId={`demand-box.response.${requestId}.thread.${thread.id}`}
                  data-gsn-demand-thread-row="true"
                  aria-pressed={selected}
                  onClick={() => {
                    setNewMessageCount(0);
                    stickToLatestRef.current = true;
                    setRecipientUserId((current) => {
                      const nextRecipientUserId = current === thread.id ? 0 : thread.id;
                      recipientSelectionDismissedRef.current = nextRecipientUserId === 0;
                      return nextRecipientUserId;
                    });
                  }}
                  aria-expanded={selected}
                  style={{
                    width: "100%",
                    minHeight: 64,
                    display: "grid",
                    gridTemplateColumns: "auto minmax(0, 1fr) auto",
                    alignItems: "center",
                    gap: 8,
                    padding: "9px 11px",
                    borderRadius: 14,
                    border: selected
                      ? "2px solid rgba(13,95,168,0.48)"
                      : "1px solid rgba(13,95,168,0.14)",
                    background: selected ? "#EAF3FF" : "#FFFFFF",
                    color: "#0B1F33",
                    textAlign: "left",
                    font: "inherit",
                    cursor: "pointer",
                  }}
                >
                  {resolveProfileImageUrl(thread.profileImageUrl) ? (
                    <img
                      src={resolveProfileImageUrl(thread.profileImageUrl)}
                      alt=""
                      data-gsn-demand-thread-avatar="portrait"
                      style={{
                        width: 38,
                        height: 38,
                        flex: "0 0 38px",
                        borderRadius: 999,
                        objectFit: "cover",
                        border: "2px solid rgba(255,255,255,0.96)",
                        boxShadow: "0 2px 7px rgba(15,23,42,0.16)",
                      }}
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      data-gsn-demand-thread-avatar="initials"
                      style={{
                        width: 38,
                        height: 38,
                        flex: "0 0 38px",
                        borderRadius: 999,
                        display: "grid",
                        placeItems: "center",
                        background: "#EAF3FF",
                        color: "#0B4FA8",
                        border: "2px solid rgba(255,255,255,0.96)",
                        fontSize: 11,
                        fontWeight: 950,
                      }}
                    >
                      {initials(thread.name)}
                    </span>
                  )}
                  <span style={{ minWidth: 0, display: "grid", gap: 3 }}>
                    <span style={{ fontSize: 13, fontWeight: 900, overflowWrap: "anywhere" }}>
                      Conversation with {thread.name}
                    </span>
                    <span
                      style={{
                        color: "#587087",
                        fontSize: 11,
                        lineHeight: 1.25,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {thread.count} {thread.count === 1 ? "reply" : "replies"} {"\u00B7"} {thread.preview}
                    </span>
                  </span>
                  {thread.unreadCount > 0 ? (
                    <span
                      data-gsn-demand-thread-unread={thread.unreadCount}
                      aria-label={`${thread.unreadCount} unread messages`}
                      style={{
                        minWidth: 24,
                        height: 24,
                        padding: "0 7px",
                        borderRadius: 999,
                        display: "grid",
                        placeItems: "center",
                        background: "#0B6CE3",
                        color: "#FFFFFF",
                        fontSize: 11,
                        fontWeight: 950,
                      }}
                    >
                      {thread.unreadCount}
                    </span>
                  ) : (
                    <span aria-hidden="true" style={{ color: "#0B4FA8", fontSize: 22, lineHeight: 1 }}>
                      {"\u203A"}
                    </span>
                  )}
                </StableButton>
              );
            })}
          </div>
        </div>
      ) : null}
      {conversationAccess === "available" && !focusedPresentation && isOwner && selectedParticipant ? (
        <div
          data-gsn-demand-selected-thread="true"
          style={{ color: "#587087", fontSize: 11, fontWeight: 850 }}
        >
          Conversation with {selectedParticipant.name}
        </div>
      ) : null}
      {conversationAccess === "available" && activePeerUserId && !focusedPresentation ? (
        <div
          data-gsn-demand-presence={presenceStatus}
          aria-live="polite"
          style={{ color: presenceStatus === "typing" ? "#17663D" : "#587087", fontSize: 11, fontWeight: 850 }}
        >
          <span aria-hidden="true" style={{ color: presenceStatus === "typing" || presenceStatus === "in_chat" ? "#2F9E62" : "#9AA8B5" }}>{"\u25CF"}</span>{" "}
          {presenceStatus === "typing"
            ? "Typing\u2026"
            : presenceStatus === "in_chat"
              ? "In this chat"
              : presenceStatus === "offline"
                ? "Offline"
                : "Presence unavailable"}
        </div>
      ) : null}
      {showConversationIdentity ? (
        <div
          data-gsn-demand-transaction-identity="reopened-sale"
          style={{
            display: focusedPresentation ? "flex" : "grid",
            alignItems: "center",
            gap: focusedPresentation ? 6 : 7,
            padding: focusedPresentation ? "4px 8px" : compact ? "10px 11px" : "12px 13px",
            borderRadius: focusedPresentation ? 10 : 15,
            border: "1px solid rgba(13,95,168,0.20)",
            background: "linear-gradient(135deg, #F7FBFF 0%, #FFFFFF 58%, #FFF9E8 100%)",
            boxShadow: focusedPresentation ? "none" : "0 8px 20px rgba(15,55,95,0.08)",
          }}
        >
          <div
            style={{
              display: focusedPresentation ? "none" : "flex",
              alignItems: "flex-start",
              justifyContent: "space-between",
              gap: 9,
            }}
          >
            <span style={{ minWidth: 0, display: "grid", gap: 3 }}>
              <span style={{ color: "#587087", fontSize: 10, fontWeight: 950, letterSpacing: "0.06em", textTransform: "uppercase" }}>
                This sale
              </span>
              <strong
                data-gsn-demand-transaction-item="true"
                style={{ color: "#0B1F33", fontSize: 13.5, lineHeight: 1.25, overflowWrap: "anywhere" }}
              >
                {conversationItemTitle}
              </strong>
            </span>
            <span
              data-gsn-demand-transaction-stage={tradeStateAccess}
              style={{
                flex: focusedPresentation ? "0 0 auto" : "0 1 auto",
                maxWidth: focusedPresentation ? "none" : "48%",
                padding: focusedPresentation ? "3px 7px" : "5px 8px",
                borderRadius: 999,
                background: tradeStateAccess === "uncertain" ? "#FFF3D5" : "#EAF3FF",
                color: tradeStateAccess === "uncertain" ? "#805A0F" : "#0B4FA8",
                fontSize: 10.5,
                fontWeight: 950,
                lineHeight: 1.25,
                textAlign: "center",
              }}
            >
              {conversationStageLabel}
            </span>
          </div>
          <div
            data-gsn-demand-transaction-counterparty="true"
            style={{ display: focusedPresentation ? "none" : undefined, color: "#536A81", fontSize: 11, fontWeight: 850, lineHeight: 1.35 }}
          >
            With {conversationCounterpartyName}
            {matchedProtectedTrade?.trade_code ? ` - ${matchedProtectedTrade.trade_code}` : ""}
          </div>
        </div>
      ) : null}

      {conversationAccess === "loading" || loading ? (
        <div style={{ color: "#587087", fontSize: 13 }}>Loading private replies...</div>
      ) : conversationAccess === "unavailable" ? (
        <div
          data-gsn-demand-conversation-unavailable="true"
          style={{
            padding: compact ? "12px 10px" : "14px",
            borderRadius: 16,
            border: "1px solid rgba(163,59,22,0.16)",
            background: "#FFF8F4",
            color: "#7C3218",
            fontSize: 12,
            lineHeight: 1.45,
          }}
        >
          Private replies are not available here. Request actions remain below.
        </div>
      ) : isOwner && participantThreads.length > 0 && !selectedParticipant && (!focusedPresentation || allowFocusedParticipantSelection) ? (
        <div
          data-gsn-demand-conversation-picker="true"
          style={{
            padding: compact ? "14px 12px" : "16px 14px",
            borderRadius: 18,
            border: "1px solid rgba(13,95,168,0.14)",
            background: "#F6FAFF",
            color: "#536A81",
            fontSize: 12,
            lineHeight: 1.45,
            textAlign: "center",
          }}
        >
          Choose a conversation above to open it.
        </div>
      ) : visibleRows.length ? (
        <div
          ref={threadRef}
          data-gsn-demand-conversation="whatsapp-like"
          aria-label={
            selectedParticipant
              ? `Private conversation with ${selectedParticipant.name}`
              : "Private conversation"
          }
          style={{
            position: "relative",
            isolation: "isolate",
            maxHeight: focusedPresentation || (embedded && compact) ? "none" : compact ? 420 : 520,
            minHeight: focusedPresentation && !pageScrollMode ? 0 : undefined,
            minWidth: 0,
            flex: focusedPresentation && !pageScrollMode ? "1 1 auto" : undefined,
            overflowY: pageScrollMode ? "visible" : focusedPresentation ? "auto" : embedded && compact ? "visible" : "auto",
            WebkitOverflowScrolling: "touch",
            touchAction: "pan-y",
            overscrollBehavior: pageScrollMode ? "auto" : "contain",
            padding: embedded && compact ? "10px 0" : compact ? "14px 10px" : 14,
            borderRadius: focusedPresentation || (embedded && compact) ? 0 : 18,
            border: focusedPresentation || (embedded && compact) ? "none" : "1px solid rgba(42,91,68,0.15)",
            backgroundColor: focusedPresentation
              ? focusedConversationTheme.threadBackground
              : embedded && compact
                ? "#FFFFFF"
                : "#EAF2EB",
            backgroundImage:
              focusedPresentation
                ? focusedConversationTheme.threadPattern
                : embedded && compact
                ? "none"
                : "radial-gradient(circle at 18px 18px, rgba(11,79,168,0.035) 0 2px, transparent 2.5px), radial-gradient(circle at 38px 40px, rgba(172,125,29,0.045) 0 2px, transparent 2.5px)",
            backgroundSize: "56px 56px",
            display: "grid",
            gap: 7,
            scrollbarGutter: pageScrollMode ? undefined : "stable",
          }}
        >
          {focusedPresentation ? (
            <GsnFaintWatermarkField variant="conversation" tone={focusedConversationTheme.watermarkTone} />
          ) : embedded && compact ? null : (
            <GsnFaintWatermarkField variant="conversation" />
          )}
          {visibleRows.map((row, index) => {
            const photoUrl = resolveProfileImageUrl(row.author_profile_image_url);
            const mine = Boolean(row.is_mine);
            const day = messageDay(row.created_at);
            const previousRow = index > 0 ? visibleRows[index - 1] : null;
            const priorDay = previousRow ? messageDay(previousRow.created_at) : "";
            const repeatAuthor = Boolean(
              previousRow &&
              Number(previousRow.author_user_id) === Number(row.author_user_id) &&
              day === priorDay
            );
            const sellerPaymentMessage = parseSellerPaymentMessage(row.text);
            const protectedTradeAgreement = parseProtectedTradeAgreementMessage(row.text);
            const identityCardMessage = parseIdentityCardConversationMessage(row.text);
            const recordedInspectionMessage = parseRecordedProductInspectionConversationMessage(row.text);
            const locationMessage = parseLocationConversationMessage(row.text);
            const trustSlipMessage = parseTrustSlipConversationMessage(row.text);
            const agreementTrade = protectedTradeAgreement
              ? protectedTrades.find(
                  (trade) => Number(trade.id || 0) === protectedTradeAgreement.tradeId
                ) || null
              : null;
            const agreementStatus = String(agreementTrade?.status || "").toLowerCase();
            const agreementPaymentReference = String(
              agreementTrade?.meta?.payment_reference || ""
            ).trim();
            const agreementIsLatest = protectedTradeAgreement
              ? latestAgreementMessageIdByTrade.get(protectedTradeAgreement.tradeId) === Number(row.id || 0)
              : false;
            const agreementAwaitingBuyer =
              agreementIsLatest && agreementStatus === "awaiting_buyer_acceptance";
            const messageId = Number(row.id || 0);
            const messageSelected = selectedMessageId === messageId;
            const myReaction = row.reactions?.find((reaction) => reaction.reacted_by_me);
            return (
              <React.Fragment key={row.id}>
                {day !== priorDay ? (
                  <div
                    data-gsn-demand-conversation-day="true"
                    style={{
                      justifySelf: "center",
                      margin: "3px 0",
                      padding: "4px 9px",
                      borderRadius: 999,
                      background: "rgba(255,255,255,0.88)",
                      color: "#536A81",
                      boxShadow: "0 1px 2px rgba(15,23,42,0.08)",
                      fontSize: 10,
                      fontWeight: 900,
                    }}
                  >
                    {day}
                  </div>
                ) : null}
                <div
                  data-gsn-demand-message-direction={mine ? "outgoing" : "incoming"}
                  data-gsn-demand-message-repeat={repeatAuthor ? "true" : undefined}
                  style={{
                    width: "100%",
                    display: "flex",
                    flexDirection: mine ? "row-reverse" : "row",
                    alignItems: "flex-end",
                    gap: 7,
                  }}
                >
                  {repeatAuthor ? (
                    <span aria-hidden="true" style={{ width: compact ? 28 : 34, flex: `0 0 ${compact ? 28 : 34}px` }} />
                  ) : photoUrl ? (
                    <img
                      src={photoUrl}
                      alt={`${row.author_display_name} profile`}
                      data-gsn-demand-message-avatar="portrait"
                      style={{
                        width: compact ? 28 : 34,
                        height: compact ? 28 : 34,
                        flex: `0 0 ${compact ? 28 : 34}px`,
                        borderRadius: 999,
                        objectFit: "cover",
                        border: "2px solid rgba(255,255,255,0.96)",
                        boxShadow: "0 2px 7px rgba(15,23,42,0.16)",
                      }}
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      data-gsn-demand-message-avatar="initials"
                      style={{
                        width: compact ? 28 : 34,
                        height: compact ? 28 : 34,
                        flex: `0 0 ${compact ? 28 : 34}px`,
                        borderRadius: 999,
                        display: "grid",
                        placeItems: "center",
                        background: mine
                          ? focusedPresentation
                            ? focusedConversationTheme.avatarBackground
                            : "#0B4FA8"
                          : "#FFFFFF",
                        color: mine
                          ? focusedPresentation
                            ? focusedConversationTheme.avatarColor
                            : "#FFFFFF"
                          : "#0B4FA8",
                        border: "2px solid rgba(255,255,255,0.96)",
                        boxShadow: "0 2px 7px rgba(15,23,42,0.14)",
                        fontSize: 11,
                        fontWeight: 950,
                      }}
                    >
                      {initials(row.author_display_name)}
                    </span>
                  )}
                  <div
                    role="article"
                    aria-selected={messageSelected}
                    data-gsn-demand-message-id={messageId}
                    data-gsn-demand-message-selected={messageSelected ? "true" : undefined}
                    onPointerDown={(event) => handleMessagePointerDown(event, messageId)}
                    onPointerMove={handleMessagePointerMove}
                    onPointerUp={clearMessageLongPress}
                    onPointerCancel={clearMessageLongPress}
                    onContextMenu={(event) => handleMessageContextMenu(event, messageId)}
                    onClick={(event) => handleMessageClick(event, messageId)}
                    style={{
                      minWidth: 0,
                      maxWidth: compact ? "calc(98% - 35px)" : "calc(90% - 41px)",
                      padding: "9px 10px 7px",
                      borderRadius: mine ? "16px 16px 4px 16px" : "16px 16px 16px 4px",
                      background: mine
                        ? focusedPresentation
                          ? focusedConversationTheme.mineBubble
                          : "#DDF5E5"
                        : "#FFFFFF",
                      border: mine
                        ? focusedPresentation
                          ? messageSelected
                            ? "2px solid #B7791F"
                            : `1px solid ${focusedConversationTheme.mineBorder}`
                          : "1px solid rgba(45,133,85,0.14)"
                        : messageSelected
                          ? "2px solid #B7791F"
                          : "1px solid rgba(148,163,184,0.16)",
                      boxShadow: "0 1px 3px rgba(15,23,42,0.10)",
                      display: "grid",
                      gap: 6,
                      position: "relative",
                    }}
                  >
                    {!repeatAuthor ? (
                    <div
                      style={{
                        color: mine
                          ? focusedPresentation
                            ? focusedConversationTheme.mineAuthor
                            : "#17663D"
                          : "#0B4FA8",
                        fontSize: 11,
                        fontWeight: 950,
                        lineHeight: 1.2,
                      }}
                    >
                      {row.author_display_name}
                    </div>
                    ) : null}
                    {messageSelected ? (
                      <div
                        role="toolbar"
                        aria-label="Message reactions"
                        data-gsn-message-reaction-toolbar="true"
                        onPointerDown={(event) => event.stopPropagation()}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          flexWrap: "wrap",
                          gap: 4,
                          padding: 4,
                          borderRadius: 12,
                          background: "rgba(255,255,255,0.92)",
                          border: "1px solid rgba(172,125,29,0.22)",
                        }}
                      >
                        {MESSAGE_REACTION_QUICK_OPTIONS.map((emoji) => (
                          <SubtleButton
                            key={emoji}
                            type="button"
                            debugId={`demand-box.response.${messageId}.reaction.${emoji}`}
                            aria-label={`React ${emoji}`}
                            data-gsn-message-reaction={emoji}
                            onClick={() => void setMessageReaction(messageId, emoji)}
                            disabled={reactionBusyMessageId !== null}
                            style={{
                              minWidth: 32,
                              minHeight: 32,
                              padding: 0,
                              borderRadius: 999,
                              border: "1px solid rgba(13,95,168,0.14)",
                              background: "#F8FBFF",
                              fontSize: 18,
                              cursor: "pointer",
                            }}
                          >
                            {emoji}
                          </SubtleButton>
                        ))}
                        <div style={{ position: "relative" }}>
                          <SubtleButton
                            type="button"
                            debugId={`demand-box.response.${messageId}.reaction-picker-toggle`}
                            aria-label="Choose another reaction"
                            aria-expanded={reactionPickerMessageId === messageId}
                            onClick={() => setReactionPickerMessageId((current) => current === messageId ? null : messageId)}
                            disabled={reactionBusyMessageId !== null}
                            style={{
                              minWidth: 32,
                              minHeight: 32,
                              padding: 0,
                              borderRadius: 999,
                              border: "1px solid rgba(13,95,168,0.14)",
                              background: "#F8FBFF",
                              fontSize: 17,
                              cursor: "pointer",
                            }}
                          >
                            +
                          </SubtleButton>
                          <EmojiPicker
                            open={reactionPickerMessageId === messageId}
                            onClose={() => setReactionPickerMessageId(null)}
                            onSelect={(emoji) => void setMessageReaction(messageId, emoji)}
                            debugId={`demand-box.response.${messageId}.reaction-picker`}
                          />
                        </div>
                        {myReaction ? (
                          <SubtleButton
                            type="button"
                            debugId={`demand-box.response.${messageId}.reaction-remove`}
                            aria-label="Remove my reaction"
                            onClick={() => void removeMessageReaction(messageId)}
                            disabled={reactionBusyMessageId !== null}
                            style={{
                              minHeight: 32,
                              padding: "0 9px",
                              borderRadius: 999,
                              border: "1px solid rgba(148,163,184,0.24)",
                              background: "#FFFFFF",
                              color: "#536A81",
                              fontSize: 11,
                              fontWeight: 850,
                              cursor: "pointer",
                            }}
                          >
                            Remove
                          </SubtleButton>
                        ) : null}
                        {reactionBusyMessageId === messageId ? (
                          <span role="status" style={{ color: "#536A81", fontSize: 10, fontWeight: 850 }}>
                            Saving…
                          </span>
                        ) : null}
                        {reactionError && selectedMessageId === messageId ? (
                          <span role="alert" style={{ color: "#9B2C2C", fontSize: 10, fontWeight: 850 }}>
                            {reactionError}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                    {recordedInspectionMessage ? (
                      <RecordedProductInspectionPanel
                        requestId={requestId}
                        currentUserId={currentUserId}
                        requestOwnerId={ownerUserId}
                        persistent
                        inspectionId={recordedInspectionMessage.inspectionId}
                        conversationKind={recordedInspectionMessage.kind}
                        onRequestCreated={() => void load({ silent: false })}
                        requesterName={String(recordedInspectionMessage.kind === "request" ? row.author_display_name || "" : row.recipient_display_name || "").trim() || undefined}
                        requesterReference={recordedInspectionMessage.kind === "request" ? String(row.author_gmfn_id || "").trim() || undefined : String(row.recipient_gmfn_id || "").trim() || undefined}
                        recipientName={String(recordedInspectionMessage.kind === "request" ? row.recipient_display_name || "" : row.author_display_name || "").trim() || undefined}
                        recipientReference={recordedInspectionMessage.kind === "request" ? String(row.recipient_gmfn_id || "").trim() || undefined : String(row.author_gmfn_id || "").trim() || undefined}
                      />
                    ) : sellerPaymentMessage ? (
                      <DemandPaymentDetailsCard details={sellerPaymentMessage} />
                    ) : protectedTradeAgreement ? (
                      <div
                        data-gsn-demand-protected-trade-card={protectedTradeAgreement.tradeCode}
                        style={{
                          display: "grid",
                          gap: 8,
                          padding: 10,
                          borderRadius: 14,
                          border: "1px solid rgba(172,125,29,0.28)",
                          background: "linear-gradient(180deg, #FFFDF6 0%, #F6FAFF 100%)",
                        }}
                      >
                        <div style={{ color: "#8A6416", fontSize: 10, fontWeight: 950, letterSpacing: 0.5, textTransform: "uppercase" }}>
                          invoice
                        </div>
                        <div style={{ color: "#0B1F33", fontSize: 14, fontWeight: 950 }}>
                          {protectedTradeAgreement.itemTitle}
                        </div>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 6 }}>
                          <span style={{ color: "#41556B", fontSize: 11.5, fontWeight: 850 }}>
                            Quantity: {protectedTradeAgreement.quantity}
                          </span>
                          <span style={{ color: "#0B4FA8", fontSize: 11.5, fontWeight: 950 }}>
                            {protectedTradeAgreement.currency} {protectedTradeAgreement.amount}
                          </span>
                        </div>
                        <div style={{ color: "#41556B", fontSize: 11.5, lineHeight: 1.4 }}>
                          {protectedTradeAgreement.termsSummary}
                        </div>
                        <div style={{ color: "#64748B", fontSize: 10.5, fontWeight: 850 }}>
                          {protectedTradeAgreement.paymentTiming === "deferred_credit"
                            ? "Deferred payment / credit terms"
                            : "Payment due now"} {"\u00B7"} {protectedTradeAgreement.tradeCode}
                        </div>
                        {agreementPaymentReference ? (
                          <div
                            data-gsn-demand-trade-payment-code="linked-evidence"
                            style={{
                              padding: "7px 8px",
                              borderRadius: 10,
                              background: "#EAF3FF",
                              color: "#0B4FA8",
                              fontSize: 11,
                              fontWeight: 950,
                              overflowWrap: "anywhere",
                            }}
                          >
                            Payment code: {agreementPaymentReference}
                          </div>
                        ) : null}
                        {isBuyerForTrade && !mine && agreementAwaitingBuyer ? (
                          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 7 }}>
                            <PrimaryButton
                              type="button"
                              onClick={() => void recordAgreementDecision(protectedTradeAgreement, "accept")}
                              busy={recordingAgreementTradeId === protectedTradeAgreement.tradeId}
                              busyLabel="Saving"
                              debugId={`demand-box.response.${requestId}.trade.accept.${protectedTradeAgreement.tradeId}`}
                              stableHeight={40}
                              style={{ borderRadius: 11, fontSize: 11.5 }}
                            >
                              Buy now
                            </PrimaryButton>
                            <SecondaryButton
                              type="button"
                              onClick={() => void recordAgreementDecision(protectedTradeAgreement, "amend")}
                              disabled={recordingAgreementTradeId === protectedTradeAgreement.tradeId}
                              debugId={`demand-box.response.${requestId}.trade.amend.${protectedTradeAgreement.tradeId}`}
                              stableHeight={40}
                              style={{ borderRadius: 11, fontSize: 11.5 }}
                            >
                              Request changes
                            </SecondaryButton>
                          </div>
                        ) : !agreementIsLatest ? (
                          <div style={{ color: "#64748B", fontSize: 11, fontWeight: 900 }}>
                            Superseded by the latest invoice.
                          </div>
                        ) : agreementStatus === "amendment_requested" ? (
                          <div style={{ color: "#9A5B12", fontSize: 11, fontWeight: 900 }}>
                            Changes requested in this conversation.
                          </div>
                        ) : agreementStatus ? (
                          <div style={{ color: "#17663D", fontSize: 11, fontWeight: 900 }}>
                            Status: {agreementStatus.replace(/_/g, " ")}
                          </div>
                        ) : null}
                      </div>
                    ) : identityCardMessage ? (
                      <IdentityCardConversationCard card={identityCardMessage} />
                    ) : locationMessage ? (
                      <LocationConversationCard location={locationMessage} />
                    ) : trustSlipMessage ? (
                      <TrustSlipConversationCard share={trustSlipMessage} />
                    ) : row.text ? (
                      <div
                        style={{
                          color: "#17324A",
                          fontSize: 13,
                          lineHeight: 1.48,
                          whiteSpace: "pre-wrap",
                          overflowWrap: "anywhere",
                        }}
                      >
                        {row.text}
                      </div>
                    ) : null}
                    {Number(row.audio_attachment_id || 0) > 0 || row.audio_deleted_at ? (
                      <ProtectedVoiceNotePlayer
                        attachmentId={Number(row.audio_attachment_id)}
                        durationSeconds={row.audio_duration_seconds}
                        deletedAt={row.audio_deleted_at}
                        canDelete={mine}
                        onPlaybackStart={!mine ? async () => {
                          const receipt = await markMarketplaceRequestResponseVoicePlayed(Number(row.id));
                          setRows((current) => {
                            const next = current.map((item) =>
                              Number(item.id) === Number(row.id)
                                ? { ...item, recipient_voice_played_at: receipt.played_at }
                                : item
                            );
                            rowsRef.current = next;
                            return next;
                          });
                        } : undefined}
                        onDeleted={load}
                        compact={focusedPresentation}
                        label="Reply voice note"
                        debugId={`demand-box.response.${row.id}.listen`}
                      />
                    ) : null}
                    {row.media_attachments?.map((attachment) => (
                      <ProtectedDemandMedia
                        key={attachment.id}
                        attachment={attachment}
                        compact
                      />
                    ))}
                    {row.reactions?.length ? (
                      <div
                        data-gsn-message-reactions="true"
                        style={{ display: "flex", flexWrap: "wrap", gap: 4, alignItems: "center" }}
                      >
                        {row.reactions.map((reaction) => (
                          <SubtleButton
                            key={reaction.emoji}
                            type="button"
                            debugId={`demand-box.response.${messageId}.reaction-summary.${reaction.emoji}`}
                            aria-label={`${reaction.emoji} reaction, ${reaction.count}`}
                            onClick={() => void setMessageReaction(messageId, reaction.emoji)}
                            disabled={reactionBusyMessageId !== null}
                            style={{
                              minHeight: 24,
                              padding: "2px 7px",
                              borderRadius: 999,
                              border: reaction.reacted_by_me
                                ? "1px solid rgba(172,125,29,0.55)"
                                : "1px solid rgba(148,163,184,0.24)",
                              background: reaction.reacted_by_me ? "#FFF8E7" : "#FFFFFF",
                              color: "#243B53",
                              fontSize: 12,
                              fontWeight: 850,
                              cursor: "pointer",
                            }}
                          >
                            {reaction.emoji} {reaction.count}
                          </SubtleButton>
                        ))}
                      </div>
                    ) : null}
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "flex-end",
                        gap: 5,
                        color: "#6B7F90",
                        fontSize: 9,
                        fontWeight: 800,
                        lineHeight: 1,
                      }}
                    >
                      {row.author_gmfn_id ? <span>{row.author_gmfn_id}</span> : null}
                      {mine ? (
                        <span data-gsn-message-state={row.read_at ? "read" : row.delivered_at ? "delivered" : "sent"}>
                          {row.read_at ? "Read" : row.delivered_at ? "Delivered" : "Sent"}
                        </span>
                      ) : null}
                      {mine && row.recipient_voice_played_at ? (
                        <span data-gsn-voice-playback-receipt="true" title="The recipient started playing this voice note in GSN.">
                          Voice played
                        </span>
                      ) : null}
                      <time dateTime={row.created_at}>{messageTime(row.created_at)}</time>
                    </div>
                  </div>
                </div>
              </React.Fragment>
            );
          })}
          {newMessageCount > 0 ? (
            <SubtleButton
              type="button"
              data-gsn-demand-new-message-indicator="true"
              onClick={scrollToLatest}
              debugId={`demand-box.response.${requestId}.new-messages`}
              stableHeight={38}
              style={{
                position: "sticky",
                bottom: 4,
                justifySelf: "center",
                minHeight: 38,
                padding: "8px 13px",
                borderRadius: 999,
                border: "1px solid rgba(11,108,227,0.32)",
                background: "#FFFFFF",
                color: "#0B4FA8",
                boxShadow: "0 7px 18px rgba(15,23,42,0.16)",
                font: "inherit",
                fontSize: 11,
                fontWeight: 900,
                cursor: "pointer",
              }}
            >
              {newMessageCount} new {newMessageCount === 1 ? "message" : "messages"} {"\u2193"}
            </SubtleButton>
          ) : null}
        </div>
      ) : (
        <div
          data-gsn-demand-conversation="whatsapp-like"
          style={{
            position: "relative",
            overflow: "hidden",
            padding: "18px 14px",
            borderRadius: focusedPresentation ? 0 : 18,
            border: focusedPresentation ? "none" : "1px solid rgba(42,91,68,0.15)",
            background: focusedPresentation ? focusedConversationTheme.emptyBackground : "#EAF2EB",
            color: focusedPresentation ? focusedConversationTheme.emptyColor : "#536A81",
            fontSize: 12,
            lineHeight: 1.45,
            textAlign: "center",
          }}
        >
          {focusedPresentation ? (
            <GsnFaintWatermarkField variant="conversation" tone={focusedConversationTheme.watermarkTone} />
          ) : null}
          <span style={{ position: "relative", zIndex: 1 }}>
            No replies yet. Send the first message.
          </span>
        </div>
      )}
      {conversationAccess === "available" && isOwner && participants.length === 0 ? (
        <div style={{ color: "#587087", fontSize: 12 }}>
          Replies appear here.
        </div>
      ) : conversationAccess === "available" && (!isOwner || participantThreads.length === 0 || selectedParticipant) ? (
        <div
          data-gsn-demand-reply-composer="true"
          ref={composerRef}
          style={{
            padding: focusedPresentation ? "6px 8px calc(6px + env(safe-area-inset-bottom, 0px))" : compact ? 6 : 8,
            borderRadius: focusedPresentation ? 0 : 18,
            border: focusedPresentation
              ? `1px solid ${focusedConversationTheme.composerBorder}`
              : "1px solid rgba(13,95,168,0.12)",
            background: focusedPresentation ? focusedConversationTheme.composerBackground : "#F8FBFF",
            display: "grid",
            gap: 8,
            position: focusedPresentation && !pageScrollMode ? "relative" : "sticky",
            bottom: focusedPresentation && !pageScrollMode ? undefined : 0,
            zIndex: 2,
            minWidth: 0,
            boxSizing: "border-box",
            flex: focusedPresentation ? "0 0 auto" : undefined,
            maxHeight: focusedPresentation && tradeStepsOpen ? "min(72dvh, 680px)" : undefined,
            overflowY: focusedPresentation && tradeStepsOpen ? "auto" : undefined,
            WebkitOverflowScrolling: focusedPresentation && tradeStepsOpen ? "touch" : undefined,
            overscrollBehaviorY: focusedPresentation && tradeStepsOpen ? "contain" : undefined,
          }}
        >
          <div
            data-gsn-demand-composer-row="compact"
            style={{
              display: "flex",
              alignItems: "flex-end",
              gap: 6,
              width: "100%",
              minWidth: 0,
              padding: 0,
            }}
          >
            <SubtleButton
              type="button"
              aria-label="Add attachment"
              aria-expanded={attachmentsOpen}
              onClick={toggleAttachmentTray}
              debugId={`demand-box.response.${requestId}.attachments`}
              stableHeight={38}
              style={{ flex: "0 0 38px", minWidth: 38, width: 38, padding: 0, borderRadius: 999, fontSize: 20 }}
            >
              +
            </SubtleButton>
            <div
              data-gsn-demand-message-input="true"
              style={{ position: "relative", flex: "1 1 0", minWidth: 0 }}
            >
              <textarea
                ref={textareaRef}
                value={text}
                onChange={(event) => handleComposerTextChange(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    if (!sending && !voiceRecording && (text.trim() || voice || mediaFile || mediaLink.trim())) {
                      void send();
                    }
                  }
                }}
                placeholder="Message..."
                aria-label="Private message"
                maxLength={1500}
                rows={1}
                style={{
                  display: "block",
                  width: "100%",
                  minWidth: 0,
                  minHeight: 38,
                  maxHeight: 110,
                  boxSizing: "border-box",
                  resize: "none",
                  overflowY: "hidden",
                  borderRadius: 16,
                  border: "1px solid rgba(13,95,168,0.18)",
                  padding: "8px 40px 8px 11px",
                  color: "#0B1F33",
                  background: "#FFFFFF",
                  font: "inherit",
                  lineHeight: 1.35,
                }}
              />
              <SubtleButton
                type="button"
                aria-label="Add emoji"
                aria-expanded={emojiOpen}
                onClick={() => setEmojiOpen((current) => !current)}
                debugId={`demand-box.response.${requestId}.emoji`}
                stableHeight={28}
                style={{ position: "absolute", right: 5, bottom: 5, minWidth: 28, width: 28, height: 28, padding: 0, borderRadius: 999, fontSize: 16 }}
              >
                {"\u{1F642}"}
              </SubtleButton>
              <EmojiPicker
                open={emojiOpen}
                onClose={() => setEmojiOpen(false)}
                onSelect={insertEmoji}
                debugId={`demand-box.response.${requestId}.emoji-picker`}
              />
            </div>
            {text.trim() || voice || mediaFile || mediaLink.trim() ? (
              <PrimaryButton
                type="button"
                aria-label="Send message"
                onClick={() => void send()}
                disabled={sending || voiceRecording}
                busy={sending}
                busyLabel="..."
                debugId={`demand-box.response.${requestId}.send`}
                stableHeight={40}
                style={{ flex: "0 0 40px", minWidth: 40, width: 40, padding: 0, borderRadius: 999, fontSize: 19 }}
              >
                Send
              </PrimaryButton>
            ) : (
              <PrimaryButton
                type="button"
                aria-label="Record voice note"
                aria-expanded={voiceOpen}
                onClick={() => setVoiceOpen((current) => !current)}
                debugId={`demand-box.response.${requestId}.voice-toggle`}
                stableHeight={40}
                style={{ flex: "0 0 40px", minWidth: 40, width: 40, padding: 0, borderRadius: 999 }}
              >
                <GsnMicrophoneIcon size={22} />
              </PrimaryButton>
            )}
          </div>
          {voiceOpen || voice ? (
            <VoiceNoteRecorder
              value={voice}
              onChange={setVoice}
              onRecordingChange={setVoiceRecording}
              maxSeconds={60}
              disabled={sending}
              debugPrefix={`demand-box.response.${requestId}.voice`}
              compact
              startLabel="Record voice note"
            />
          ) : null}
          {attachmentsOpen ? (
            <div
              data-gsn-demand-attachment-options="expanded"
              style={{
                display: "grid",
                gap: 7,
                maxHeight: "min(58dvh, 500px)",
                overflowY: "auto",
                overscrollBehavior: "contain",
                WebkitOverflowScrolling: "touch",
                padding: 9,
                borderRadius: 14,
                border: "1px solid rgba(13,95,168,0.12)",
                background: "#FFFFFF",
              }}
            >
              <div style={{ color: "#17263D", fontSize: 16, fontWeight: 950, letterSpacing: "-0.02em" }}>
                Share or attach
              </div>
              <div style={{ color: "#587087", fontSize: 10.5, lineHeight: 1.35 }}>
                Photo, video, document or link attachments stay in this private conversation.
              </div>
              {conversationActionNotice ? (
                <div data-gsn-demand-attachment-notice="true" role="status" style={{ color: "#6E4D0A", fontSize: 11, fontWeight: 850, lineHeight: 1.35, padding: "7px 8px", borderRadius: 10, background: "#FFF8E8", border: "1px solid rgba(214,170,69,0.32)" }}>
                  {conversationActionNotice}
                </div>
              ) : null}
              {bankDetailsAttachmentOpen ? (
                <BankDetailsAttachmentCard
                  details={paymentRequestPreview}
                  loading={sendingPaymentDetails && !paymentRequestPreview}
                  sending={sendingPaymentDetails}
                  requesting={requestingPaymentDetails}
                  canSend={canSendPaymentDetails && Boolean(paymentRequestPreview)}
                  canRequest={canRequestPaymentDetails}
                  editHref={payoutDetailsPath}
                  error={paymentAccountSetupRequired ? "Saved bank details are incomplete. Edit and save them in Bank / Wallet Details before sending." : ""}
                  onSend={() => void sendSellerPaymentDetails()}
                  onRequest={() => void requestPaymentDetails()}
                  onClose={() => {
                    setBankDetailsAttachmentOpen(false);
                    setPaymentRequestPreview(null);
                  }}
                />
              ) : null}
              {!bankDetailsAttachmentOpen ? <div
                data-gsn-demand-attachment-menu="attachment-options"
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                  gap: 6,
                }}
              >
                <SecondaryButton type="button" debugId="demand-box.attachments.photos" onClick={() => openAttachmentPicker("photos")} aria-label="Photos" style={attachmentTileStyle("#EEF7FF", "#0B73D1", "#0B73D1")}><GsnLegacyIcon name="image" size={24} decorative />Photos</SecondaryButton>
                <SecondaryButton type="button" debugId="demand-box.attachments.camera" onClick={() => openAttachmentPicker("camera")} aria-label="Camera" style={attachmentTileStyle("#F3F6FA", "#28384D", "#17263D")}><GsnLegacyIcon name="image" size={24} decorative />Camera</SecondaryButton>
                <SecondaryButton type="button" debugId="demand-box.attachments.media" onClick={() => openAttachmentPicker("media")} aria-label="Media" style={attachmentTileStyle("#F4EEFF", "#7042C9", "#4B238C")}><GsnLegacyIcon name="video" size={24} decorative />Media</SecondaryButton>
                {String(import.meta.env.VITE_RECORDED_PRODUCT_INSPECTION_ENABLED || "").trim().toLowerCase() === "true" ? (
                  <SecondaryButton type="button" debugId="demand-box.attachments.video-evidence" onClick={openVideoEvidenceAction} aria-label="Video Evidence" aria-expanded={videoEvidenceOpen} data-gsn-demand-attachment-tool="video-evidence" style={attachmentTileStyle("#FFF7E6", "#9A6A00", "#6B4800")}><GsnLegacyIcon name="video" size={24} decorative />{videoEvidenceOpen ? "Hide Video Evidence" : "Video Evidence"}</SecondaryButton>
                ) : null}
                <SecondaryButton type="button" debugId="demand-box.attachments.documents" onClick={() => openAttachmentPicker("documents")} aria-label="Documents" style={attachmentTileStyle("#F4F8FE", "#0B73D1", "#17263D")}><GsnLegacyIcon name="document" size={24} decorative />Documents</SecondaryButton>
                <SecondaryButton type="button" debugId="demand-box.attachments.links" onClick={openAttachmentLink} aria-label="Links" style={attachmentTileStyle("#EEF7FF", "#0B73D1", "#07558D")}><GsnLegacyIcon name="globe" size={24} decorative />Links</SecondaryButton>
                <SecondaryButton type="button" debugId="demand-box.attachments.identity-card" onClick={() => void openIdentityCardAction()} aria-label="GSN ID card" style={attachmentTileStyle("#F2F0FF", "#6650C8", "#432E9A")}><GsnLegacyIcon name="identity-card" size={24} decorative />GSN ID card</SecondaryButton>
                <SecondaryButton type="button" debugId="demand-box.attachments.location" onClick={() => void shareLocationInConversation()} disabled={locationBusy} aria-label="Location" style={attachmentTileStyle("#EEF7FF", "#2A9BD6", "#07558D", locationBusy)}><GsnLegacyIcon name="navigation" size={24} decorative />{locationBusy ? "Preparing..." : "Location"}</SecondaryButton>
                <SecondaryButton type="button" debugId="demand-box.attachments.bank-details" onClick={openBankDetailsAction} aria-label="Bank details" style={attachmentTileStyle("#FFFDF4", "#B98A1F", "#5D4310")}><GsnLegacyIcon name="bank" size={24} decorative />Bank details</SecondaryButton>
                <SecondaryButton type="button" debugId="demand-box.attachments.agreement" onClick={openAgreementAction} aria-label="Invoice & Agreement" style={attachmentTileStyle("#F6EEFF", "#7F53C2", "#4B238C")}><GsnLegacyIcon name="certificate" size={24} decorative />Invoice &amp; Agreement</SecondaryButton>
                {videoEvidenceOpen && String(import.meta.env.VITE_RECORDED_PRODUCT_INSPECTION_ENABLED || "").trim().toLowerCase() === "true" ? (
                  <div ref={videoEvidencePanelRef} data-gsn-demand-video-evidence-panel="true" style={{ gridColumn: "1 / -1" }}>
                  <RecordedProductInspectionPanel
                    requestId={requestId}
                    currentUserId={currentUserId}
                    requestOwnerId={ownerUserId}
                    sourceResponseId={rows.length ? Number(rows[rows.length - 1]?.id || 0) || undefined : undefined}
                    productId={Number(supplyProductId || 0) || undefined}
                    protectedTradeId={Number(matchedProtectedTrade?.id || 0) || undefined}
                    onRequestCreated={() => {
                      void (async () => {
                        await load({ silent: false });
                        setVideoEvidenceOpen(false);
                      })();
                    }}
                  />
                  </div>
                ) : null}
                <SecondaryButton type="button" debugId="demand-box.attachments.trust-slip" onClick={() => void prepareTrustSlipShare()} disabled={trustSlipBusy} aria-label="TrustSlip" style={{ ...attachmentTileStyle("#F1FFF4", "#4DA467", "#17663D"), gridColumn: "span 2" }}>{trustSlipBusy ? <span>Preparing...</span> : <><GsnLegacyIcon name="shield" size={24} decorative /><span>TrustSlip</span></>}</SecondaryButton>
              </div>
              : null}
              {!bankDetailsAttachmentOpen && attachmentTool === "none" ? <div style={{ color: "#587087", fontSize: 11, lineHeight: 1.35 }}>Choose an option. Invoice & Agreement and bank details stay inside the protected business record. GSN does not hold money or mark payment as complete.</div> : null}
              {trustSlipPreview ? (
                <div data-gsn-demand-trustslip-preview="true" style={{ display: "grid", gap: 7, padding: 9, borderRadius: 12, border: "1px solid #B9D8C5", background: "#F4FBF6", color: "#17324A", fontSize: 11, lineHeight: 1.4 }}>
                  <strong>Authorised TrustSlip preview</strong>
                  <span>Code: {trustSlipPreview.code}</span>
                  <OriginLink to={trustSlipPreview.url} data-cta-id="demand-box.trust-slip.open-verification" target="_blank" rel="noreferrer" style={{ color: "#0B4FA8", overflowWrap: "anywhere" }}>Open authorised public verification</OriginLink>
                  <PrimaryButton type="button" onClick={() => void shareTrustSlipInConversation()} busy={sending} busyLabel="Sharing" stableHeight={38} style={{ borderRadius: 10, fontSize: 11 }}>Share in conversation</PrimaryButton>
                </div>
              ) : null}
              {tradeContextAvailable && !bankDetailsAttachmentOpen ? (
                <div
                  data-gsn-demand-commerce-actions="plus-tray"
                  style={{
                    display: "grid",
                    gap: 7,
                    padding: 9,
                    borderRadius: 13,
                    border: "1px solid rgba(214,170,69,0.32)",
                    background: "linear-gradient(180deg, #FFFDF7 0%, #F7FAFD 100%)",
                  }}
                >
                  <div style={{ color: "#17324A", fontSize: 12, fontWeight: 950 }}>
                    Continue this sale
                  </div>
                  <div style={{ color: "#587087", fontSize: 11, lineHeight: 1.4 }}>
                    Use the saved Trade Record here. GSN will add the action to this private conversation without creating another sale.
                  </div>
                  {matchedProtectedTrade?.id && isBuyerForTrade ? (
                    <MerchantCheckoutControl
                      tradeId={Number(matchedProtectedTrade.id)}
                      productId={Number(matchedProtectedTrade.product_id || 0) || undefined}
                      shopId={Number(matchedProtectedTrade.shop_id || 0) || undefined}
                      conversationId={Number(privateConversationId || matchedTradeMeta.private_conversation_id || 0) || undefined}
                      productTitle={String(matchedProtectedTrade.item_title || "Agreed product")}
                      currency={String(matchedProtectedTrade.currency || "GBP")}
                      agreedTotalText={`${String(matchedProtectedTrade.currency || "GBP").toUpperCase()} ${String(matchedProtectedTrade.amount || "")}`}
                      quantity={Number(matchedTradeMeta.quantity || 1)}
                      fulfilmentMethod={matchedFulfilmentMethod || "on_request"}
                      channel="conversation"
                      idempotencyKey={`gsn-merchant-checkout-trade-${Number(matchedProtectedTrade.id)}`}
                    />
                  ) : null}
                  {multipleTradeSelection ? (
                    <div
                      data-gsn-demand-trade-selector={ambiguousTradeSelection ? "required" : "switch"}
                      role="group"
                      aria-label="Choose the protected Trade Record"
                      style={{ display: "grid", gap: 6, padding: 9, borderRadius: 11, border: "1px solid rgba(163,59,22,0.2)", background: "#FFF8F4" }}
                    >
                      <strong style={{ color: "#7C3218", fontSize: 11.5 }}>{ambiguousTradeSelection ? "Choose the exact Trade Record" : "Switch Trade Record"}</strong>
                      <span style={{ color: "#7C3218", fontSize: 10.5, lineHeight: 1.35 }}>{ambiguousTradeSelection ? "More than one open transaction exists in this conversation. Select one before sharing bank details or video evidence." : "More than one open transaction exists in this conversation. Switching records clears any open bank, video, payment, or amendment action before showing the selected record."}</span>
                      {(matchingProtectedTrades || []).map((trade) => (
                        <SecondaryButton
                          key={trade.id}
                          type="button"
                          onClick={() => selectProtectedTrade(trade)}
                          data-gsn-demand-trade-selector-id={String(trade.id)}
                          stableHeight={38}
                          style={{ borderRadius: 10, fontSize: 11, textAlign: "left" }}
                        >
                          {trade.trade_code || `Trade Record ${trade.id}`} · {trade.item_title || "Item"} · {trade.currency} {trade.amount}
                        </SecondaryButton>
                      ))}
                    </div>
                  ) : null}
                  {tradeStateAccess !== "available" ? (
                    <div role="status" style={{ color: "#6E4D0A", fontSize: 11, lineHeight: 1.35 }}>
                      {tradeStateAccess === "loading" ? "Checking the saved transaction status\u2026" : "Check the saved transaction status before repeating an action."}
                    </div>
                  ) : null}
                  {canRestoreAgreementCard ? (
                    <PrimaryButton
                      type="button"
                      onClick={() => void restoreProtectedTradeAgreementCard()}
                      busy={creatingProtectedTrade}
                      busyLabel="Sending"
                      debugId={`demand-box.response.${requestId}.plus.send-agreement`}
                      data-gsn-demand-plus-action="send-agreement"
                      stableHeight={40}
                      style={{ borderRadius: 11, fontSize: 11.5 }}
                    >
                      Send invoice
                    </PrimaryButton>
                  ) : null}
                  {canRequestPaymentDetails ? (
                    <PrimaryButton
                      type="button"
                      onClick={() => void requestPaymentDetails()}
                      busy={requestingPaymentDetails}
                      busyLabel="Sending"
                      debugId={`demand-box.response.${requestId}.plus.request-payment-details`}
                      data-gsn-demand-plus-action="request-payment-details"
                      stableHeight={40}
                      style={{ borderRadius: 11, fontSize: 11.5 }}
                    >
                      Request payment details
                    </PrimaryButton>
                  ) : null}
                  {paymentRequestPreview ? (
                    <div
                      role="region"
                      aria-label="Review payment request"
                      data-gsn-demand-payment-preview="true"
                      style={{ display: "grid", gap: 5, padding: 9, borderRadius: 12, border: "1px solid rgba(13,95,168,0.2)", background: "#F7FAFD", color: "#17324A", fontSize: 11, lineHeight: 1.35 }}
                    >
                      <strong>Review payment request</strong>
                      <span>{paymentRequestPreview.item_title} {"\u00B7"} {paymentRequestPreview.currency} {paymentRequestPreview.amount}</span>
                      <span>Pay to: {paymentRequestPreview.account_name} {"\u00B7"} {paymentRequestPreview.bank_name} {"\u00B7"} {paymentRequestPreview.account_number}</span>
                      <span>Purpose: payment for {paymentRequestPreview.item_title}. Reference: {paymentRequestPreview.payment_reference}</span>
                      <SecondaryButton type="button" onClick={() => setPaymentRequestPreview(null)} stableHeight={34} style={{ borderRadius: 10, fontSize: 11 }}>
                        Cancel review
                      </SecondaryButton>
                    </div>
                  ) : null}
                  {canSendPaymentDetails ? (
                    <PrimaryButton
                      type="button"
                      onClick={() => void sendSellerPaymentDetails()}
                      busy={sendingPaymentDetails}
                      busyLabel="Sending"
                      debugId={`demand-box.response.${requestId}.plus.send-payment-details`}
                      data-gsn-demand-plus-action="send-payment-details"
                      stableHeight={40}
                      style={{ borderRadius: 11, fontSize: 11.5 }}
                    >
                      {paymentRequestPreview ? "Send payment request" : "Review payment request"}
                    </PrimaryButton>
                  ) : null}
                  {canClaimPayment ? (
                    <PrimaryButton
                      type="button"
                      onClick={() => void recordProtectedTradeStage("payment.claimed", "Buyer recorded that payment was sent or handed to the seller using the shared payment code.", `Payment sent for ${matchedTradeCode} using code ${matchedPaymentReference}. Seller confirmation is still required.`)}
                      busy={recordingAgreementTradeId === Number(matchedProtectedTrade?.id)}
                      busyLabel="Saving"
                      debugId={`demand-box.response.${requestId}.plus.payment-claimed`}
                      data-gsn-demand-plus-action="payment-claimed"
                      stableHeight={40}
                      style={{ borderRadius: 11, fontSize: 11.5 }}
                    >
                      I have paid
                    </PrimaryButton>
                  ) : null}
                  {canConfirmPayment ? (
                    <PrimaryButton
                      type="button"
                      onClick={() => void recordProtectedTradeStage("payment.received", "Seller acknowledged receipt of the buyer's payment.", `Payment received and acknowledged for ${matchedTradeCode}.`)}
                      busy={recordingAgreementTradeId === Number(matchedProtectedTrade?.id)}
                      busyLabel="Saving"
                      debugId={`demand-box.response.${requestId}.plus.payment-received`}
                      data-gsn-demand-plus-action="payment-received"
                      stableHeight={40}
                      style={{ borderRadius: 11, fontSize: 11.5 }}
                    >
                      Confirm payment received
                    </PrimaryButton>
                  ) : null}
                  {canConfirmReceipt ? (
                    <PrimaryButton
                      type="button"
                      onClick={() => void recordProtectedTradeStage("receipt.confirmed", "Buyer confirmed that the item or service was received and acceptable.", `Received and confirmed for ${matchedTradeCode}. Both sides have now recorded completion.`)}
                      busy={recordingAgreementTradeId === Number(matchedProtectedTrade?.id)}
                      busyLabel="Saving"
                      debugId={`demand-box.response.${requestId}.plus.receipt-confirmed`}
                      data-gsn-demand-plus-action="receipt-confirmed"
                      stableHeight={40}
                      style={{ borderRadius: 11, fontSize: 11.5 }}
                    >
                      Received and OK
                    </PrimaryButton>
                  ) : null}
                  {matchedProtectedTrade?.id && !canRestoreAgreementCard && !canRequestPaymentDetails && !canSendPaymentDetails && !canClaimPayment && !canConfirmPayment && !canConfirmReceipt ? (
                    <div style={{ color: "#587087", fontSize: 11, lineHeight: 1.35 }}>
                      Current step: {conversationStageLabel}.
                    </div>
                  ) : null}
                  {!matchedProtectedTrade?.id ? (
                    <div style={{ color: "#587087", fontSize: 11, lineHeight: 1.35 }}>
                      Agree the item, quantity, price and terms before sending payment information.
                    </div>
                  ) : null}

                  {matchedProtectedTrade?.id && matchedTradeSnapshot ? (
                    <div data-gsn-demand-prepared-record="trade" style={{ display: "grid", gap: 7, padding: 9, borderRadius: 12, border: "1px solid rgba(13,95,168,0.16)", background: "#F7FAFD" }}>
                      <div style={{ color: "#17324A", fontSize: 12, fontWeight: 900 }}>Trade record</div>
                      <div style={{ color: "#587087", fontSize: 10.5, lineHeight: 1.4 }}>
                        {matchedTradeSnapshot.reference} {"\u00B7"} {matchedTradeSnapshot.item} {"\u00B7"} {matchedTradeSnapshot.currency} {matchedTradeSnapshot.total}
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7 }}>
                        <SecondaryButton
                          type="button"
                          onClick={openTradeRecordPanel}
                          debugId={`demand-box.response.${requestId}.plus.preview-trade-record`}
                          data-gsn-demand-plus-action="preview-trade-record"
                          stableHeight={38}
                          style={{ borderRadius: 11, fontSize: 11 }}
                        >
                          Preview full record
                        </SecondaryButton>
                        <SecondaryButton
                          type="button"
                          onClick={() => void shareTradeRecordSummary()}
                          busy={sharingTradeRecord}
                          busyLabel="Sending"
                          debugId={`demand-box.response.${requestId}.plus.send-trade-record`}
                          data-gsn-demand-plus-action="send-trade-record"
                          stableHeight={38}
                          style={{ borderRadius: 11, fontSize: 11 }}
                        >
                          Send to conversation
                        </SecondaryButton>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}
              <div style={{ display: "grid", gap: 7, marginTop: 8 }}>
              {attachmentsOpen ? (
                <input
                  ref={attachmentInputRef}
                  type="file"
                  data-gmfn-action-root="true"
                  data-cta-id={`demand-box.response.${requestId}.attachment-file`}
                  aria-label="Choose attachment"
                  accept={attachmentPickerMode === "photos" || attachmentPickerMode === "camera" ? "image/*" : attachmentPickerMode === "documents" ? "application/pdf,text/plain,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "image/*,video/*"}
                  capture={attachmentPickerMode === "camera" ? "environment" : undefined}
                  onChange={(event) => {
                    const selected = event.target.files?.[0] || null;
                    setMediaFile(selected);
                    setMediaLink("");
                    setMediaKind(
                      selected?.type.startsWith("video/")
                        ? "video"
                        : selected?.type.startsWith("image/")
                          ? "image"
                          : "document"
                    );
                  }}
                  style={{ position: "absolute", width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
                />
              ) : null}
              {attachmentTool === "link" ? (
                <input
                  type="url"
                  data-gsn-demand-link-input={requestId}
                  value={mediaLink}
                  onChange={(event) => {
                    setMediaLink(event.target.value);
                    if (event.target.value) setMediaFile(null);
                  }}
                  placeholder="https://example.com/item"
                  aria-label="Attached link"
                  style={{ minHeight: 42, borderRadius: 12, border: "1px solid rgba(13,95,168,0.18)", padding: "8px 10px", font: "inherit" }}
                />
              ) : null}
              {mediaFile ? <span style={{ color: "#587087", fontSize: 11 }}>{mediaFile.name}</span> : null}            {canSharePhoto ? (
            <label style={{ display: "flex", alignItems: "flex-start", gap: 9, color: "#29445E", fontSize: 12 }}>
              <input
                type="checkbox"
                checked={showPhoto}
                onChange={(event) => setShowPhoto(event.target.checked)}
              />
              <img
                src={resolveProfileImageUrl(currentUser?.profile_image_url)}
                alt=""
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 999,
                  objectFit: "cover",
                  border: "1px solid rgba(13,95,168,0.16)",
                }}
              />
              <span>
                Show my current profile photo with this reply. This is optional and does not prove reliability.
                <span style={{ display: 'block', marginTop: 5, color: '#587087', fontSize: 12 }}>
                  Included by default. Turn this off before sending if you do not want to share it.
                </span>
              </span>
            </label>
            ) : null}
            </div>
            </div>
          ) : null}
          {voiceRecording ? (
            <div style={{ color: "#587087", fontSize: 12, textAlign: "center" }}>
              Recording continues here. Tap Stop before sending.
            </div>
          ) : null}
          {!isOwner && !focusedPresentation ? (
            <details data-gsn-demand-preset-messages="collapsed" style={{ minWidth: 0 }}>
              <StableDisclosureSummary
                debugId={`demand-box.response.${requestId}.preset-messages`}
                stableHeight={38}
                style={{
                  width: "100%",
                  minHeight: 38,
                  padding: "7px 10px",
                  borderRadius: 12,
                  border: "1px solid rgba(13,95,168,0.14)",
                  background: "#FFFFFF",
                  color: "#0B4FA8",
                  fontSize: 11.5,
                  fontWeight: 900,
                  justifyContent: "space-between",
                }}
              >
                <span>Preset messages</span>
                <span aria-hidden="true">+</span>
              </StableDisclosureSummary>
              <div
                aria-label="Preset messages"
                style={{
                  display: "flex",
                  gap: 6,
                  overflowX: "auto",
                  paddingTop: 7,
                  paddingBottom: 2,
                }}
              >
                {SELLER_QUICK_REPLIES.map((reply) => (
                  <SecondaryButton
                    key={reply}
                    type="button"
                    aria-pressed={text === reply}
                    onClick={() => {
                      setText(reply);
                      window.requestAnimationFrame(() => textareaRef.current?.focus());
                    }}
                    debugId={`demand-box.response.${requestId}.preset.${reply.toLowerCase().replace(/[^a-z]+/g, "-")}`}
                    stableHeight={38}
                    style={{
                      flex: "0 0 auto",
                      borderRadius: 999,
                      padding: "7px 10px",
                      fontSize: 11.5,
                      fontWeight: 850,
                    }}
                  >
                    {reply}
                  </SecondaryButton>
                ))}
              </div>
            </details>
          ) : null}
          {showTradeSteps ? (
            <details
              ref={tradeStepsRef}
              data-gsn-demand-trade-steps={tradeStepsOpen ? "open" : "collapsed"}
              open={tradeStepsOpen ? true : undefined}
              onToggle={(event) => setTradeStepsOpen(event.currentTarget.open)}
              style={{ minWidth: 0, order: focusedPresentation ? -1 : undefined, marginBottom: focusedPresentation ? 2 : undefined }}
            >
              <StableDisclosureSummary
                debugId={`demand-box.response.${requestId}.trade-steps`}
                stableHeight={40}
                style={{
                  width: "100%",
                  minHeight: focusedPresentation ? 52 : 40,
                  padding: focusedPresentation ? "8px 10px" : "8px 10px",
                  borderRadius: focusedPresentation ? 10 : 12,
                  border: "1px solid rgba(214,170,69,0.32)",
                  background: "linear-gradient(180deg, #FFFDF7 0%, #F7FAFD 100%)",
                  color: "#17324A",
                  display: focusedPresentation ? "grid" : undefined,
                  gridTemplateColumns: focusedPresentation ? "minmax(0, 1fr)" : undefined,
                  gridTemplateRows: focusedPresentation ? "auto auto" : undefined,
                  alignItems: focusedPresentation ? "start" : undefined,
                  gap: focusedPresentation ? 2 : undefined,
                  fontSize: focusedPresentation ? 11.5 : 12,
                  fontWeight: 950,
                  justifyContent: "space-between",
                }}
              >
                <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: focusedPresentation ? "normal" : "nowrap", lineHeight: 1.2 }}>
                  Invoice & Transaction Agreement
                </span>
                <span style={{ color: "#64748B", fontSize: focusedPresentation ? 10.5 : 11, fontWeight: 850, whiteSpace: focusedPresentation ? "normal" : "nowrap", lineHeight: 1.2 }}>
                  {tradeStateAccess === "loading"
                    ? "Checking saved status"
                    : tradeStateAccess === "uncertain"
                      ? "Check saved status"
                      : focusedPresentation
                        ? conversationStageLabel
                        : matchedProtectedTrade
                          ? "Continue record"
                          : "Agree, pay, finish"}
                </span>
              </StableDisclosureSummary>
              <div
                data-gsn-demand-trade-steps-panel="true"
                style={{
                  display: "grid",
                  gap: 7,
                  marginTop: 7,
                  padding: 9,
                  borderRadius: 14,
                  border: "1px solid rgba(13,95,168,0.12)",
                  position: "relative",
                  overflow: "hidden",
                  background: "rgba(255,255,255,0.92)",
                }}
              >
                {focusedPresentation ? <GsnFaintWatermarkField variant="single" /> : null}
                <div style={{ position: "relative", zIndex: 1, display: "grid", gap: 7 }}>
                {tradeStateAccess !== "available" ? (
                  <div
                    data-gsn-demand-trade-recovery={tradeStateAccess}
                    style={{ display: "grid", gap: 7, padding: 10, borderRadius: 13, background: "#FFF8E8", border: "1px solid rgba(214,170,69,0.38)" }}
                  >
                    <strong style={{ color: "#6E4D0A", fontSize: 12.5 }}>
                      {tradeStateAccess === "loading" ? "Checking the saved Trade Record" : "Check the saved status before repeating anything"}
                    </strong>
                    <span style={{ color: "#665A43", fontSize: 11, lineHeight: 1.4 }}>
                      {tradeStateAccess === "loading"
                        ? "GSN is restoring the latest agreement, payment, release, or receipt step."
                        : "The network did not confirm the latest saved step. Do not pay, release, confirm receipt, or create another record until this check succeeds."}
                    </span>
                    {tradeStateAccess === "uncertain" ? (
                      <SecondaryButton
                        type="button"
                        onClick={() => void refreshProtectedTradeState({ interactive: true })}
                        busy={refreshingTradeState}
                        busyLabel="Checking"
                        debugId={`demand-box.response.${requestId}.trade-status.retry`}
                        data-gsn-demand-trade-recovery-action="refresh"
                        stableHeight={40}
                        style={{ borderRadius: 11, fontSize: 11.5 }}
                      >
                        Check saved status
                      </SecondaryButton>
                    ) : null}
                  </div>
                ) : (
                  <>
                {matchedPendingTradeConversationNotice ? (
                  <div
                    data-gsn-demand-trade-conversation-repair="pending"
                    role="status"
                    style={{ display: "grid", gap: 7, padding: 10, borderRadius: 13, background: "#FFF8E8", border: "1px solid rgba(214,170,69,0.38)" }}
                  >
                    <strong style={{ color: "#6E4D0A", fontSize: 12.5 }}>Your transaction action is saved</strong>
                    <span style={{ color: "#665A43", fontSize: 11, lineHeight: 1.4 }}>
                      GSN still needs to add the matching update to this conversation. Do not repeat payment, release, receipt, or another transaction action.
                    </span>
                    <SecondaryButton
                      type="button"
                      onClick={() => void repairTradeConversationUpdate(matchedPendingTradeConversationNotice)}
                      busy={repairingTradeConversationNotice === matchedPendingTradeConversationNotice.clientResponseId}
                      busyLabel="Updating"
                      debugId={`demand-box.response.${requestId}.trade-conversation.repair`}
                      data-gsn-demand-trade-conversation-repair-action="notice-only"
                      stableHeight={40}
                      style={{ borderRadius: 11, fontSize: 11.5 }}
                    >
                      Update conversation
                    </SecondaryButton>
                  </div>
                ) : tradeConversationRepairNotice ? (
                  <div data-gsn-demand-trade-conversation-repair="complete" role="status" style={{ color: "#17663D", fontSize: 11.5, fontWeight: 850, lineHeight: 1.4 }}>
                    {tradeConversationRepairNotice}
                  </div>
                ) : null}
                {(!matchedProtectedTrade?.id || matchedTradeStatus === "amendment_requested" || (isGeneralChatTrade && matchedTradeStatus === "awaiting_seller_review")) && canPrepareTrade ? (
                  <div style={{ display: "grid", gap: 7 }}>
                    {!protectedTradeFormOpen ? (
                      <PrimaryButton
                        type="button"
                        onClick={() => void openProtectedTradeForm()}
                        debugId={`demand-box.response.${requestId}.protected-trade.issue`}
                        data-gsn-demand-protected-trade="seller-issue"
                        stableHeight={focusedPresentation ? 40 : 44}
                        style={{ borderRadius: focusedPresentation ? 11 : 12, fontSize: focusedPresentation ? 11.5 : 12 }}
                      >
                        {matchedTradeStatus === "amendment_requested"
                          ? "Review amended record"
                          : "Prepare invoice"}
                      </PrimaryButton>
                    ) : null}
                    {protectedTradeFormOpen ? (
                      <div
                        data-gsn-demand-protected-trade-form="prepared-confirmation"
                        style={{ display: "grid", gap: focusedPresentation ? 7 : 9, padding: focusedPresentation ? 8 : 10, borderRadius: 14, border: "1px solid rgba(214,170,69,0.28)", background: "#FFFDF7" }}
                      >                        {isGeneralChatTrade && !matchedProtectedTrade?.id ? (
                          <div data-gsn-general-chat-transaction-role="true" style={{ display: "grid", gridTemplateColumns: focusedPresentation ? "minmax(0, 1fr) auto" : undefined, alignItems: focusedPresentation ? "center" : undefined, gap: focusedPresentation ? 6 : 7, padding: focusedPresentation ? 7 : 9, borderRadius: 12, background: "#F4F8FF", border: "1px solid rgba(13,95,168,0.16)" }}>
                            <strong style={{ color: "#17324A", fontSize: focusedPresentation ? 11.5 : 12, whiteSpace: focusedPresentation ? "nowrap" : undefined }}>{focusedPresentation ? "Set your role" : "Set the role for this transaction"}</strong>
                            <span style={{ display: focusedPresentation ? "none" : undefined, color: "#587087", fontSize: 11, lineHeight: 1.35 }}>Conversation ownership does not decide the commercial role. Choose your role for this agreement only.</span>
                            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: focusedPresentation ? 5 : 7 }}>
                              <SecondaryButton type="button" aria-pressed={generalTransactionRole === "buyer"} onClick={() => setGeneralTransactionRole("buyer")} stableHeight={focusedPresentation ? 36 : 40} style={{ borderRadius: focusedPresentation ? 10 : 11, fontSize: focusedPresentation ? 10.5 : 11.5, background: generalTransactionRole === "buyer" ? "#EAF3FF" : "#FFFFFF", borderColor: generalTransactionRole === "buyer" ? "#0B73D1" : undefined }}>I am buying</SecondaryButton>
                              <SecondaryButton type="button" aria-pressed={generalTransactionRole === "seller"} onClick={() => setGeneralTransactionRole("seller")} stableHeight={focusedPresentation ? 36 : 40} style={{ borderRadius: focusedPresentation ? 10 : 11, fontSize: focusedPresentation ? 10.5 : 11.5, background: generalTransactionRole === "seller" ? "#EAF3FF" : "#FFFFFF", borderColor: generalTransactionRole === "seller" ? "#0B73D1" : undefined }}>I am selling</SecondaryButton>
                            </div>
                          </div>
                        ) : null}
                        <div>
                          <div style={{ color: "#0B1F33", fontSize: 13, fontWeight: 950 }}>
                            {isGeneralChatTrade && matchedTradeStatus === "awaiting_seller_review" ? "Review buyer proposal" : "Review invoice"}
                          </div>
                          <div style={{ display: focusedPresentation ? "none" : undefined, marginTop: 3, color: "#587087", fontSize: 11, lineHeight: 1.4 }}>
                            GSN prepared one short summary from this conversation. Change only what is missing or wrong.
                          </div>
                        </div>
                        <div
                          data-gsn-demand-agreement-summary="concise"
                          data-gsn-demand-prepared-trade-facts="request-source"
                          style={{ display: "grid", gap: focusedPresentation ? 6 : 8, padding: focusedPresentation ? 8 : 10, borderRadius: 13, background: "rgba(255,255,255,0.94)", border: "1px solid rgba(13,95,168,0.14)", boxShadow: focusedPresentation ? "0 4px 12px rgba(15,55,95,0.05)" : "0 7px 16px rgba(15,55,95,0.06)" }}
                        >
                          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
                            <div style={{ minWidth: 0, color: "#0B1F33", fontSize: 13.5, fontWeight: 950, lineHeight: 1.3, overflowWrap: "anywhere" }}>
                              {protectedTradeDraft.itemTitle || transactionContext?.productTitle || "Add item or service"}
                            </div>
                            <span style={{ flex: "0 0 auto", padding: "4px 7px", borderRadius: 999, background: protectedTradeDraftComplete ? "#E7F5EC" : "#FFF3D5", color: protectedTradeDraftComplete ? "#17663D" : "#805A0F", fontSize: 9.5, fontWeight: 950 }}>
                              {protectedTradeDraftComplete ? "Ready" : "Needs details"}
                            </span>
                          </div>
                          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 6 }}>
                            {[
                              ["Quantity / scope", protectedTradeDraft.quantity || "Add this"],
                              ["Final total", protectedTradeTotalLabel],
                              ["Payment", protectedTradePaymentLabel],
                              ["Delivery / completion", fulfilmentLabel(protectedTradeDraft.fulfilmentMethod)],
                            ].map(([label, value]) => (
                              <span key={label} style={{ minWidth: 0, display: "grid", gap: 2, padding: "7px 8px", borderRadius: 10, background: "#F6F9FC" }}>
                                <span style={{ color: "#64748B", fontSize: 9.5, fontWeight: 900 }}>{label}</span>
                                <strong style={{ color: "#17324A", fontSize: 10.5, lineHeight: 1.3, overflowWrap: "anywhere" }}>{value}</strong>
                              </span>
                            ))}
                          </div>
                          <div style={{ color: "#52677C", fontSize: 10.5, lineHeight: 1.4 }}>
                            <strong style={{ color: "#17324A" }}>Terms: </strong>
                            {protectedTradeDraft.termsSummary || "Add the agreed timing, condition, delivery, collection, or completion terms."}
                          </div>
                        </div>
                        <details data-gsn-demand-agreement-corrections="collapsed">
                          <StableDisclosureSummary
                            debugId={`demand-box.response.${requestId}.protected-trade.correct-facts`}
                            stableHeight={40}
                            style={{ width: "100%", minHeight: 40, padding: "8px 10px", borderRadius: 11, border: "1px solid rgba(13,95,168,0.14)", background: "#FFFFFF", color: "#0B4FA8", fontSize: 11.5, fontWeight: 950, justifyContent: "space-between" }}
                          >
                            <span>{protectedTradeDraftComplete ? "Change details" : "Add missing details"}</span>
                            <span aria-hidden="true">+</span>
                          </StableDisclosureSummary>
                          <div data-gsn-demand-agreement-correction-fields="hidden-until-opened" style={{ display: "grid", gap: 8, paddingTop: 8 }}>
                            <label style={{ display: "grid", gap: 5, color: "#17324A", fontSize: 11.5, fontWeight: 900 }}>
                              Item or service
                              <input
                                value={protectedTradeDraft.itemTitle}
                                onChange={(event) => setProtectedTradeDraft((current) => ({ ...current, itemTitle: event.target.value }))}
                                placeholder="What is being sold or done?"
                                aria-label="Confirmed item or service"
                                style={{ minHeight: 40, borderRadius: 11, border: "1px solid rgba(13,95,168,0.18)", padding: "8px 9px", font: "inherit", background: "#FFFFFF" }}
                              />
                            </label>
                            <label style={{ display: "grid", gap: 5, color: "#17324A", fontSize: 11.5, fontWeight: 900 }}>
                              Quantity or scope
                              <input
                                value={protectedTradeDraft.quantity}
                                onChange={(event) => setProtectedTradeDraft((current) => ({ ...current, quantity: event.target.value }))}
                                placeholder="Quantity or work agreed"
                                aria-label="Confirmed quantity or scope"
                                style={{ minHeight: 40, borderRadius: 11, border: "1px solid rgba(13,95,168,0.18)", padding: "8px 9px", font: "inherit", background: "#FFFFFF" }}
                              />
                            </label>
                            <label style={{ display: "grid", gap: 5, color: "#17324A", fontSize: 11.5, fontWeight: 900 }}>
                              Final total
                              <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 0.65fr", gap: 6 }}>
                                <input
                                  value={protectedTradeDraft.amount}
                                  onChange={(event) => setProtectedTradeDraft((current) => ({ ...current, amount: event.target.value }))}
                                  placeholder="Total amount"
                                  aria-label="Confirmed final total"
                                  inputMode="decimal"
                                  style={{ minWidth: 0, minHeight: 40, borderRadius: 11, border: "1px solid rgba(13,95,168,0.18)", padding: "8px 9px", font: "inherit", background: "#FFFFFF" }}
                                />
                                <input
                                  value={protectedTradeDraft.currency}
                                  onChange={(event) => setProtectedTradeDraft((current) => ({ ...current, currency: event.target.value.toUpperCase() }))}
                                  placeholder="Currency"
                                  aria-label="Confirmed currency"
                                  maxLength={8}
                                  style={{ minWidth: 0, minHeight: 40, borderRadius: 11, border: "1px solid rgba(13,95,168,0.18)", padding: "8px 9px", font: "inherit", background: "#FFFFFF" }}
                                />
                              </div>
                            </label>
                            <label style={{ display: "grid", gap: 5, color: "#17324A", fontSize: 11.5, fontWeight: 900 }}>
                              Payment timing
                              <select
                                value={protectedTradeDraft.paymentTiming}
                                onChange={(event) => setProtectedTradeDraft((current) => ({ ...current, paymentTiming: event.target.value === "deferred_credit" ? "deferred_credit" : "pay_now" }))}
                                aria-label="Payment timing"
                                style={{ minHeight: 40, borderRadius: 11, border: "1px solid rgba(13,95,168,0.18)", padding: "8px 10px", font: "inherit", background: "#FFFFFF" }}
                              >
                                <option value="pay_now">Payment due now</option>
                                <option value="deferred_credit">Deferred payment / credit</option>
                              </select>
                            </label>
                            <label style={{ display: "grid", gap: 5, color: "#17324A", fontSize: 11.5, fontWeight: 900 }}>
                              Fulfilment method
                              <select
                                value={protectedTradeDraft.fulfilmentMethod}
                                onChange={(event) => setProtectedTradeDraft((current) => ({
                                  ...current,
                                  fulfilmentMethod: normalizeFulfilmentMethod(event.target.value),
                                  fulfilmentConfirmed: false,
                                }))}
                                aria-label="Fulfilment method"
                                style={{ minHeight: 40, borderRadius: 11, border: "1px solid rgba(13,95,168,0.18)", padding: "8px 10px", font: "inherit", background: "#FFFFFF" }}
                              >
                                <option value="">Choose a method</option>
                                <option value="collection">Collection</option>
                                <option value="delivery">Delivery</option>
                                <option value="on_request">On request</option>
                              </select>
                            </label>
                            <label style={{ display: "flex", alignItems: "center", gap: 7, color: "#17324A", fontSize: 11, lineHeight: 1.35 }}>
                              <input
                                type="checkbox"
                                checked={protectedTradeDraft.fulfilmentConfirmed}
                                disabled={!protectedTradeDraft.fulfilmentMethod}
                                onChange={(event) => setProtectedTradeDraft((current) => ({ ...current, fulfilmentConfirmed: event.target.checked }))}
                                aria-label="Confirm fulfilment method"
                              />
                              I confirm this fulfilment method
                            </label>
                            <label style={{ display: "grid", gap: 5, color: "#17324A", fontSize: 11.5, fontWeight: 900 }}>
                              Terms to confirm
                              <textarea
                                value={protectedTradeDraft.termsSummary}
                                onChange={(event) => setProtectedTradeDraft((current) => ({ ...current, termsSummary: event.target.value }))}
                                placeholder="Confirm collection, delivery, condition, timing, or another agreed term"
                                aria-label="Terms to confirm"
                                rows={3}
                                maxLength={4000}
                                style={{ minHeight: 74, resize: "vertical", borderRadius: 11, border: "1px solid rgba(13,95,168,0.18)", padding: "9px 10px", font: "inherit", background: "#FFFFFF" }}
                              />
                            </label>
                          </div>
                        </details>
                        <PrimaryButton
                          type="button"
                          onClick={() => void issueProtectedTrade()}
                          busy={creatingProtectedTrade}
                          busyLabel="Sending"
                          disabled={!protectedTradeDraftComplete || creatingProtectedTrade}
                          debugId={`demand-box.response.${requestId}.protected-trade.submit`}
                          data-gsn-demand-agreement-primary="send"
                          stableHeight={focusedPresentation ? 40 : 44}
                          style={{ width: "100%", borderRadius: focusedPresentation ? 11 : 12, fontSize: focusedPresentation ? 11.5 : 12 }}
                        >
                          {isGeneralChatTrade && generalTransactionRole === "buyer" && !matchedProtectedTrade?.id ? "Propose terms" : matchedTradeStatus === "awaiting_seller_review" ? "Approve & send agreement" : "Send invoice"}
                        </PrimaryButton>
                        <SecondaryButton
                          type="button"
                          onClick={() => setProtectedTradeFormOpen(false)}
                          disabled={creatingProtectedTrade}
                          debugId={`demand-box.response.${requestId}.protected-trade.cancel`}
                          stableHeight={focusedPresentation ? 34 : 38}
                          style={{ justifySelf: "center", minWidth: 108, borderRadius: 10, fontSize: 10.5 }}
                        >
                          Not now
                        </SecondaryButton>
                        <div style={{ color: "#64748B", fontSize: 10.5, lineHeight: 1.4 }}>
                          {isGeneralChatTrade && generalTransactionRole === "buyer" && !matchedProtectedTrade?.id ? "Nothing is created until you propose these terms. The seller must review and approve them before you can accept the final agreement." : "Nothing is created until you send this agreement. The buyer must still accept it before payment or fulfilment continues."}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : !matchedProtectedTrade?.id && !canPrepareTrade ? (
                  <div data-gsn-demand-protected-trade="waiting-for-seller" style={{ color: "#587087", fontSize: 11.5, lineHeight: 1.4 }}>
                    Agree the item, quantity, price, and terms here. The seller reviews the GSN-prepared facts and sends them for your confirmation.
                  </div>
                ) : null}
                {matchedProtectedTrade?.id ? (
                  <div
                    data-gsn-demand-trade-sequence="agreement-payment-dispatch"
                    style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 5 }}
                  >
                    <span style={{ padding: "6px 5px", borderRadius: 9, background: "#E7F5EC", color: "#17663D", fontSize: 10, fontWeight: 950, textAlign: "center" }}>1 Invoice</span>
                    <span style={{ padding: "6px 5px", borderRadius: 9, background: matchedPaymentReference || deferredCreditAccepted ? "#EAF3FF" : "#F3F5F7", color: matchedPaymentReference || deferredCreditAccepted ? "#0B4FA8" : "#64748B", fontSize: 10, fontWeight: 950, textAlign: "center" }}>
                      2 {deferredCreditAccepted ? "Credit" : "Payment"}
                    </span>
                    <span style={{ padding: "6px 5px", borderRadius: 9, background: fulfilmentReady || fulfilmentRecorded ? "#FFF3D5" : "#F3F5F7", color: fulfilmentReady || fulfilmentRecorded ? "#805A0F" : "#64748B", fontSize: 10, fontWeight: 950, textAlign: "center" }}>3 Fulfilment</span>
                  </div>
                ) : null}

                {matchedProtectedTrade?.id ? (
                  <details ref={tradeDocumentRef} open={tradeDocumentOpen} onToggle={(event) => setTradeDocumentOpen(event.currentTarget.open)} data-gsn-demand-transaction-document="private" style={{ minWidth: 0 }}>
                    <StableDisclosureSummary
                      debugId={`demand-box.response.${requestId}.transaction-document`}
                      stableHeight={42}
                      style={{ width: "100%", minHeight: 42, padding: "8px 10px", borderRadius: 12, border: "1px solid rgba(214,170,69,0.28)", background: "#FFFDF7", color: "#17324A", fontSize: 11.5, fontWeight: 950, justifyContent: "space-between" }}
                    >
                      <span>GSN transaction document</span>
                      <span style={{ color: "#64748B", fontSize: 10.5 }}>Private {"\u00B7"} {matchedTradeCode}</span>
                    </StableDisclosureSummary>
                    <div style={{ paddingTop: 8 }}>
                      <GsnTradeRecordDocument
                        trade={matchedProtectedTrade}
                        buyerName={documentBuyerName}
                        sellerName={documentSellerName}
                        shopName={transactionContext?.shopName}
                        fulfilmentMethod={matchedFulfilmentMethod || transactionContext?.fulfilmentMethod}
                      />
                    </div>
                  </details>
                ) : null}

                {matchedProtectedTrade?.id && isSellerForTrade ? (
                  <div data-gsn-demand-commerce-next-action="seller" style={{ display: "grid", gap: 7 }}>
                    {matchedTradeStatus === "awaiting_buyer_acceptance" && currentAgreementCardMissing ? (
                      <PrimaryButton
                        type="button"
                        onClick={() => void restoreProtectedTradeAgreementCard()}
                        busy={creatingProtectedTrade}
                        busyLabel="Sending"
                        debugId={`demand-box.response.${requestId}.protected-trade.restore-card`}
                        data-gsn-demand-trade-recovery-action="restore-agreement-card"
                        stableHeight={42}
                        style={{ borderRadius: 12, fontSize: 12 }}
                      >
                        Send invoice
                      </PrimaryButton>
                    ) : null}
                    {matchedTradeStatus === "awaiting_buyer_acceptance" || matchedTradeStatus === "amendment_requested" ? (
                      <div style={{ color: "#587087", fontSize: 11.5, lineHeight: 1.4 }}>
                        {matchedTradeStatus === "amendment_requested"
                          ? "The buyer requested changes. Agree the correction here, then reissue the agreement."
                          : "Waiting for the buyer to accept the invoice."}
                      </div>
                    ) : tradeAgreementAccepted && !["claimed", "seller_confirmed_received"].includes(matchedPaymentStatus) && (
                      (matchedPaymentTiming === "pay_now" && !fulfilmentRecorded) || deferredSettlementPending
                    ) ? (
                      <>
                        {paymentRequestPreview && !attachmentsOpen ? (
                          <div
                            role="region"
                            aria-label="Review payment request"
                            data-gsn-demand-payment-preview="trade-records"
                            style={{ display: "grid", gap: 5, marginBottom: 7, padding: 9, borderRadius: 12, border: "1px solid rgba(13,95,168,0.2)", background: "#F7FAFD", color: "#17324A", fontSize: 11, lineHeight: 1.35 }}
                          >
                            <strong>Review payment request</strong>
                            <span>{paymentRequestPreview.item_title} {"\u00B7"} {paymentRequestPreview.currency} {paymentRequestPreview.amount}</span>
                            <span>Pay to: {paymentRequestPreview.account_name} {"\u00B7"} {paymentRequestPreview.bank_name} {"\u00B7"} {paymentRequestPreview.account_number}</span>
                            <span>Purpose: payment for {paymentRequestPreview.item_title}. Reference: {paymentRequestPreview.payment_reference}</span>
                            <SecondaryButton type="button" onClick={() => setPaymentRequestPreview(null)} stableHeight={34} style={{ borderRadius: 10, fontSize: 11 }}>
                              Cancel review
                            </SecondaryButton>
                          </div>
                        ) : null}
                        <SecondaryButton
                          type="button"
                          onClick={() => void sendSellerPaymentDetails()}
                          busy={sendingPaymentDetails}
                          busyLabel="Sending"
                          debugId={`demand-box.response.${requestId}.account-details`}
                          data-gsn-demand-account-details="seller-direct-reference"
                          stableHeight={42}
                          style={{ borderRadius: 12, fontSize: 12 }}
                        >
                          {paymentRequestPreview ? "Send payment request" : "Review payment request"}
                        </SecondaryButton>
                      </>
                    ) : null}
                    {matchedPaymentStatus === "claimed" ? (
                      <PrimaryButton
                        type="button"
                        onClick={() => void recordProtectedTradeStage(
                          "payment.received",
                          "Seller acknowledged receipt of the buyer's payment.",
                          `Payment received and acknowledged for ${matchedTradeCode}.`
                        )}
                        busy={recordingAgreementTradeId === Number(matchedProtectedTrade.id)}
                        busyLabel="Saving"
                        debugId={`demand-box.response.${requestId}.payment.received`}
                        stableHeight={42}
                        style={{ borderRadius: 12, fontSize: 12 }}
                      >
                        Confirm payment received
                      </PrimaryButton>
                    ) : null}
                    {deferredCreditAccepted && ["agreed", "payment_instructed", "release_pending"].includes(matchedTradeStatus) ? (
                      <div data-gsn-demand-credit-verification="release-before-payment" style={{ display: "grid", gap: 7, padding: 10, borderRadius: 13, background: "#FFF8E8", border: "1px solid rgba(214,170,69,0.38)" }}>
                        <strong style={{ color: "#6E4D0A", fontSize: 12 }}>Merchant Verification: buying on credit</strong>
                        <span style={{ color: "#665A43", fontSize: 11, lineHeight: 1.4 }}>
                          Payment comes later. If you do not know the buyer well, ask them to share their signed Merchant Verification desk. Check the current TrustSlip, relevant community evidence, and any fraud or repayment warning before you decide. GSN does not guarantee repayment.
                        </span>
                        <StableCtaLink
                          to={merchantVerificationPath}
                          debugId={`demand-box.response.${requestId}.check-buyer-trustslip`}
                          data-gsn-demand-credit-check="trustslip"
                          stableHeight={40}
                          style={{ borderRadius: 11, padding: "7px 10px", fontSize: 11.5 }}
                        >
                          Enter buyer's TrustSlip code
                        </StableCtaLink>
                        <PrimaryButton
                          type="button"
                          onClick={() => void recordProtectedTradeStage(
                            "credit.risk_accepted",
                            "Seller recorded that the buyer is known or Merchant Verification evidence was checked, and accepted the release-before-payment risk.",
                            `Credit decision recorded for ${matchedTradeCode}. The seller accepts the release-before-payment risk; GSN does not guarantee repayment.`,
                            {
                              seller_accepts_credit_risk: true,
                              risk_decision_basis: "known_or_merchant_verification_checked",
                              merchant_verification_scope: "release_before_payment",
                              gsn_guarantees_repayment: false,
                            }
                          )}
                          busy={recordingAgreementTradeId === Number(matchedProtectedTrade.id)}
                          busyLabel="Saving"
                          debugId={`demand-box.response.${requestId}.credit.risk-accepted`}
                          stableHeight={42}
                          style={{ borderRadius: 12, fontSize: 11.5 }}
                        >
                          I know or verified this buyer; accept credit risk
                        </PrimaryButton>
                      </div>
                    ) : null}
                    {matchedFinalOutcome ? (
                      <TradeFinalOutcomeCard presentation={matchedFinalOutcome} />
                    ) : fulfilmentReady ? (
                      <div style={{ display: "grid", gap: 7 }}>
                        <div data-gsn-demand-fulfilment-next-step="seller" style={{ display: "grid", gap: 3, padding: 9, borderRadius: 12, background: "#F7FAFD", border: "1px solid rgba(13,95,168,0.14)" }}>
                          <strong style={{ color: "#17324A", fontSize: 12 }}>Next step: {fulfilmentNextAction(matchedFulfilmentMethod || transactionContext?.fulfilmentMethod)}</strong>
                          <span style={{ color: "#587087", fontSize: 11, lineHeight: 1.35 }}>Use the Trade Record and any agreed evidence before recording the release.</span>
                        </div>
                        {creditRiskAccepted ? (
                          <div data-gsn-demand-credit-tracking="shared-merchant-desk" style={{ color: "#665A43", fontSize: 11, lineHeight: 1.4 }}>
                            For goods that travel, open the buyer's shared Merchant Verification desk in this chat and record the goods, courier or waybill, expected delivery, and payment schedule. Then record the release here.
                          </div>
                        ) : null}
                        <PrimaryButton
                          type="button"
                          onClick={() => void recordProtectedTradeStage(
                            "release.recorded",
                            "Seller recorded that the goods were released or the agreed work was completed.",
                            `Released or completed for ${matchedTradeCode}. Waiting for the buyer to confirm receipt.`
                          )}
                          busy={recordingAgreementTradeId === Number(matchedProtectedTrade.id)}
                          busyLabel="Saving"
                          debugId={`demand-box.response.${requestId}.release.recorded`}
                          stableHeight={42}
                          style={{ borderRadius: 12, fontSize: 12 }}
                        >
                          Record release / work completed
                        </PrimaryButton>
                        <details data-gsn-demand-trade-problem="collapsed">
                          <StableDisclosureSummary
                            debugId={`demand-box.response.${requestId}.seller-problem`}
                            stableHeight={38}
                            style={{ width: "100%", minHeight: 38, padding: "7px 9px", borderRadius: 11, color: "#6B7280", fontSize: 11, fontWeight: 900 }}
                          >
                            Something went wrong
                          </StableDisclosureSummary>
                          <div style={{ display: "grid", gap: 6, paddingTop: 6 }}>
                            <SecondaryButton type="button" onClick={() => void recordProtectedTradeStage("release.declined", "Seller paused release or completion.", `Release paused for ${matchedTradeCode}. Continue the conversation before proceeding.`)} stableHeight={38} style={{ borderRadius: 11, fontSize: 11 }}>Pause release</SecondaryButton>
                            <SecondaryButton type="button" onClick={() => void recordProtectedTradeStage("dispute.opened", "Seller opened an issue for this Trade Record.", `An issue was opened for ${matchedTradeCode}.`)} stableHeight={38} style={{ borderRadius: 11, fontSize: 11 }}>Open issue</SecondaryButton>
                          </div>
                        </details>
                      </div>
                    ) : matchedTradeStatus === "released" ? (
                      <div style={{ color: "#587087", fontSize: 11.5, lineHeight: 1.4 }}>Release recorded. Waiting for the buyer to confirm receipt.</div>
                    ) : null}
                    {paymentAccountSetupRequired ? (
                      <StableCtaLink to={payoutDetailsPath} debugId={`demand-box.response.${requestId}.fix-seller-account`} data-gsn-demand-account-setup="missing-details-only" stableHeight={42} style={{ borderRadius: 12, padding: "8px 10px", fontSize: 11.5 }}>Add seller account details</StableCtaLink>
                    ) : null}
                  </div>
                ) : matchedProtectedTrade?.id && isOwner ? (
                  <div data-gsn-demand-commerce-next-action="buyer" style={{ display: "grid", gap: 7 }}>
                    {(matchedPaymentTiming === "pay_now" || deferredSettlementPending) && tradeAgreementAccepted && matchedPaymentStatus === "instruction_added" && matchedPaymentReference ? (
                      <PrimaryButton
                        type="button"
                        onClick={() => void recordProtectedTradeStage("payment.claimed", "Buyer recorded that payment was sent or handed to the seller using the shared payment code.", `Payment sent for ${matchedTradeCode} using code ${matchedPaymentReference}. Seller confirmation is still required.`)}
                        busy={recordingAgreementTradeId === Number(matchedProtectedTrade.id)}
                        busyLabel="Saving"
                        debugId={`demand-box.response.${requestId}.payment.claimed`}
                        stableHeight={42}
                        style={{ borderRadius: 12, fontSize: 12 }}
                      >I have paid</PrimaryButton>
                    ) : matchedPaymentTiming === "pay_now" && tradeAgreementAccepted && !["claimed", "seller_confirmed_received"].includes(matchedPaymentStatus) && !fulfilmentRecorded ? (
                      <div style={{ color: "#587087", fontSize: 11.5, lineHeight: 1.4 }}>Waiting for the seller to send a payment request with the saved account and GSN reference.</div>
                    ) : deferredSettlementPending && matchedPaymentStatus !== "claimed" && !matchedPaymentReference ? (
                      <div style={{ color: "#8A4B08", fontSize: 11.5, fontWeight: 900, lineHeight: 1.4 }}>Delivery or work is confirmed. Waiting for the seller to send payment details for the credit balance.</div>
                    ) : null}
                    {deferredCreditAccepted && ["agreed", "payment_instructed", "release_pending"].includes(matchedTradeStatus) ? (
                      <div data-gsn-demand-credit-desk="buyer-share" style={{ display: "grid", gap: 7 }}>
                        <div style={{ color: "#587087", fontSize: 11.5, lineHeight: 1.4 }}>
                          The seller is deciding whether to release before payment. Share a signed Merchant Verification desk so the seller can review your current TrustSlip evidence and record release or tracking. This does not guarantee approval or credit.
                        </div>
                        <SecondaryButton
                          type="button"
                          onClick={() => void shareMerchantVerificationDesk()}
                          busy={sharingMerchantDesk}
                          busyLabel="Preparing"
                          debugId={`demand-box.response.${requestId}.credit.share-merchant-desk`}
                          stableHeight={42}
                          style={{ borderRadius: 12, fontSize: 11.5 }}
                        >
                          Share Merchant Verification desk
                        </SecondaryButton>
                      </div>
                    ) : creditRiskAccepted ? (
                      <div style={{ color: "#17663D", fontSize: 11.5, fontWeight: 900, lineHeight: 1.4 }}>The seller accepted the release-before-payment risk. Waiting for release or completion.</div>
                    ) : matchedPaymentStatus === "claimed" ? (
                      <div style={{ color: "#587087", fontSize: 11.5, lineHeight: 1.4 }}>Payment recorded as sent with the shared code. Waiting for seller acknowledgement.</div>
                    ) : matchedTradeStatus === "payment_received" ? (
                      <div style={{ display: "grid", gap: 3, padding: 9, borderRadius: 12, background: "#F7FAFD", border: "1px solid rgba(13,95,168,0.14)" }}>
                        <strong style={{ color: "#17663D", fontSize: 11.5 }}>Seller acknowledged payment.</strong>
                        <span style={{ color: "#587087", fontSize: 11, lineHeight: 1.35 }}>Waiting for the seller to {fulfilmentNextAction(matchedFulfilmentMethod || transactionContext?.fulfilmentMethod)}.</span>
                      </div>
                    ) : null}
                    {matchedFinalOutcome ? (
                      <TradeFinalOutcomeCard presentation={matchedFinalOutcome} />
                    ) : matchedTradeStatus === "released" ? (
                      <div style={{ display: "grid", gap: 7 }}>
                        <PrimaryButton
                          type="button"
                          onClick={() => void recordProtectedTradeStage("receipt.confirmed", "Buyer confirmed that the item or service was received and acceptable.", `Received and confirmed for ${matchedTradeCode}. Both sides have now recorded completion.`)}
                          busy={recordingAgreementTradeId === Number(matchedProtectedTrade.id)}
                          busyLabel="Saving"
                          debugId={`demand-box.response.${requestId}.receipt.confirmed`}
                          stableHeight={42}
                          style={{ borderRadius: 12, fontSize: 12 }}
                        >Received and OK</PrimaryButton>
                        <details data-gsn-demand-trade-problem="collapsed">
                          <StableDisclosureSummary debugId={`demand-box.response.${requestId}.buyer-problem`} stableHeight={38} style={{ width: "100%", minHeight: 38, padding: "7px 9px", borderRadius: 11, color: "#6B7280", fontSize: 11, fontWeight: 900 }}>Something went wrong</StableDisclosureSummary>
                          <div style={{ display: "grid", gap: 6, paddingTop: 6 }}>
                            <SecondaryButton type="button" onClick={() => void recordProtectedTradeStage("receipt.not_received", "Buyer recorded that the item or service was not received.", `Not received was recorded for ${matchedTradeCode}.`)} stableHeight={38} style={{ borderRadius: 11, fontSize: 11 }}>Not received</SecondaryButton>
                            <SecondaryButton type="button" onClick={() => void recordProtectedTradeStage("dispute.opened", "Buyer opened an issue for this Trade Record.", `An issue was opened for ${matchedTradeCode}.`)} stableHeight={38} style={{ borderRadius: 11, fontSize: 11 }}>Open issue</SecondaryButton>
                          </div>
                        </details>
                      </div>
                    ) : null}
                    {completionShareReady && completedShopShareUrl && !completionReferralDismissed ? (
                      <div data-gsn-demand-referral-finish="available" style={{ display: "grid", gap: 7, padding: 10, borderRadius: 13, background: "#F4F8FF", border: "1px solid rgba(11,108,227,0.2)" }}>
                        <strong style={{ color: "#0B1F33", fontSize: 12.5 }}>Share this Shop if it may help someone</strong>
                        <span style={{ color: "#587087", fontSize: 11, lineHeight: 1.4 }}>Optional. This shares the public Shop after both sides recorded completion. It is not a rating, recommendation, or GSN endorsement.</span>
                        <PrimaryButton type="button" onClick={() => void shareCompletedTrade("shop")} busy={sharingCompletionReferral === "shop"} busyLabel="Opening share" debugId={`demand-box.response.${requestId}.completion.share-shop`} data-gsn-demand-referral-share="shop" stableHeight={42} style={{ borderRadius: 12, fontSize: 11.5 }}>Share this Shop</PrimaryButton>
                        {completedProductShareUrl ? (
                          <SecondaryButton type="button" onClick={() => void shareCompletedTrade("product")} busy={sharingCompletionReferral === "product"} busyLabel="Opening share" debugId={`demand-box.response.${requestId}.completion.share-product`} data-gsn-demand-referral-share="product" stableHeight={40} style={{ borderRadius: 11, fontSize: 11 }}>Share this product/service</SecondaryButton>
                        ) : null}
                        <SubtleButton type="button" onClick={() => setCompletionReferralDismissed(true)} debugId={`demand-box.response.${requestId}.completion.not-now`} stableHeight={36} style={{ borderRadius: 10, fontSize: 10.5 }}>Not now</SubtleButton>
                        {completionReferralNotice ? <span role="status" style={{ color: "#17663D", fontSize: 10.5, lineHeight: 1.35 }}>{completionReferralNotice}</span> : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {matchedProtectedTrade?.id && unresolvedTradeProblem ? (
                  resolutionProposalPending ? (
                    <div
                      data-gsn-demand-problem-resolution="pending"
                      style={{ display: "grid", gap: 7, padding: 10, borderRadius: 13, background: "#FFF8E8", border: "1px solid rgba(214,170,69,0.38)" }}
                    >
                      <strong style={{ color: "#0B1F33", fontSize: 12.5 }}>Proposed solution</strong>
                      <span style={{ color: "#334E68", fontSize: 11.5, lineHeight: 1.45 }}>{resolutionProposalSummary}</span>
                      <span style={{ color: "#6E4D0A", fontSize: 10.5, fontWeight: 900 }}>
                        {resolutionProposalOutcome === "cancel_trade"
                          ? "If accepted, this trade ends."
                          : "If accepted, this trade returns to the saved step."}
                      </span>
                      {currentUserProposedResolution ? (
                        <span data-gsn-demand-problem-resolution-waiting="counterparty" style={{ color: "#587087", fontSize: 11, lineHeight: 1.4 }}>
                          Waiting for the other person to accept or reject this solution.
                        </span>
                      ) : canDecideResolution ? (
                        <div data-gsn-demand-problem-resolution-decision="counterparty-only" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7 }}>
                          <PrimaryButton
                            type="button"
                            onClick={() => void recordProtectedTradeStage(
                              "dispute.resolved",
                              "The other participant accepted the proposed solution.",
                              resolutionProposalOutcome === "cancel_trade"
                                ? `Solution accepted for ${matchedTradeCode}. This trade is ended.`
                                : `Solution accepted for ${matchedTradeCode}. Continue from the saved trade step.`
                            )}
                            busy={recordingAgreementTradeId === Number(matchedProtectedTrade.id)}
                            busyLabel="Saving"
                            debugId={`demand-box.response.${requestId}.problem.accept-solution`}
                            stableHeight={40}
                            style={{ borderRadius: 11, fontSize: 11 }}
                          >
                            Accept solution
                          </PrimaryButton>
                          <SecondaryButton
                            type="button"
                            onClick={() => void recordProtectedTradeStage(
                              "dispute.resolution_rejected",
                              "The other participant did not accept the proposed solution.",
                              `The proposed solution for ${matchedTradeCode} was not agreed. The problem remains open.`
                            )}
                            busy={recordingAgreementTradeId === Number(matchedProtectedTrade.id)}
                            busyLabel="Saving"
                            debugId={`demand-box.response.${requestId}.problem.reject-solution`}
                            stableHeight={40}
                            style={{ borderRadius: 11, fontSize: 11 }}
                          >
                            Not agreed
                          </SecondaryButton>
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <details data-gsn-demand-problem-resolution="collapsed">
                      <StableDisclosureSummary
                        debugId={`demand-box.response.${requestId}.problem.resolve`}
                        stableHeight={40}
                        style={{ width: "100%", minHeight: 40, padding: "8px 10px", borderRadius: 11, color: "#17324A", fontSize: 11.5, fontWeight: 950 }}
                      >
                        Resolve this problem
                      </StableDisclosureSummary>
                      <div style={{ display: "grid", gap: 7, paddingTop: 7 }}>
                        <label style={{ display: "grid", gap: 5, color: "#17324A", fontSize: 11, fontWeight: 900 }}>
                          What will fix it?
                          <textarea
                            value={resolutionSummary}
                            onChange={(event) => setResolutionSummary(event.target.value)}
                            maxLength={500}
                            placeholder="Example: Deliver the missing item tomorrow."
                            style={{ width: "100%", minHeight: 72, resize: "vertical", borderRadius: 11, border: "1px solid rgba(88,112,135,0.28)", padding: "9px 10px", color: "#17324A", background: "#FFFFFF", font: "inherit", fontWeight: 700, lineHeight: 1.4 }}
                          />
                        </label>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7 }}>
                          <SecondaryButton
                            type="button"
                            aria-pressed={resolutionOutcome === "continue_trade"}
                            onClick={() => setResolutionOutcome("continue_trade")}
                            stableHeight={40}
                            style={{ borderRadius: 11, fontSize: 10.5, borderColor: resolutionOutcome === "continue_trade" ? "#17663D" : undefined, color: resolutionOutcome === "continue_trade" ? "#17663D" : undefined }}
                          >
                            Continue trade
                          </SecondaryButton>
                          <SecondaryButton
                            type="button"
                            aria-pressed={resolutionOutcome === "cancel_trade"}
                            onClick={() => setResolutionOutcome("cancel_trade")}
                            stableHeight={40}
                            style={{ borderRadius: 11, fontSize: 10.5, borderColor: resolutionOutcome === "cancel_trade" ? "#991B1B" : undefined, color: resolutionOutcome === "cancel_trade" ? "#991B1B" : undefined }}
                          >
                            End trade
                          </SecondaryButton>
                        </div>
                        <PrimaryButton
                          type="button"
                          onClick={() => void recordProtectedTradeStage(
                            "dispute.resolution_proposed",
                            "A participant proposed a solution to the recorded Trade Record problem.",
                            `Solution suggested for ${matchedTradeCode}: ${resolutionSummary.trim()}`,
                            {
                              resolution_summary: resolutionSummary.trim(),
                              resolution_outcome: resolutionOutcome,
                            }
                          )}
                          disabled={resolutionSummary.trim().length < 3}
                          busy={recordingAgreementTradeId === Number(matchedProtectedTrade.id)}
                          busyLabel="Sending"
                          debugId={`demand-box.response.${requestId}.problem.send-solution`}
                          data-gsn-demand-problem-resolution-action="propose"
                          stableHeight={42}
                          style={{ borderRadius: 12, fontSize: 11.5 }}
                        >
                          Send solution
                        </PrimaryButton>
                        <span style={{ color: "#64748B", fontSize: 10.5, lineHeight: 1.35 }}>
                          The other person must accept before GSN resumes or ends this Trade Record.
                        </span>
                      </div>
                    </details>
                  )
                ) : null}

                  </>
                )}
                <div style={{ color: "#64748B", fontSize: 10.5, lineHeight: 1.35 }}>
                  Only the compact bank-details card and shared payment code are sent in chat. The Finance page is never attached. Payment goes directly to the seller's saved account; GSN does not hold or automatically verify the money.
                </div>
                </div>
              </div>
            </details>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <div role="alert" style={{ color: "#A33B16", fontSize: 12, fontWeight: 800 }}>
          {error}
        </div>
      ) : null}
    </div>
  );
}
