import React, { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import CommunityProofPanel from "../../components/CommunityProofPanel";
import GSNBrandMark from "../../components/GSNBrandMark";
import { GsnRealisticIcon, type Gsn3DIconKey } from "../../components/GsnRealisticIcon";
import { PrimaryButton, StableCtaLink, SubtleButton } from "../../components/StableButton";
import IdentityOpportunityGateway, {
  type IdentityOpportunityAction,
} from "../../components/IdentityOpportunityGateway";
import TrustSlipQuickDecisionPaper from "./TrustSlipQuickDecisionPaper";
import { revealElementWithoutJump } from "../../lib/mobileRevealStability";
import {
  TrustPaperAuthorityStrip,
  TrustPaperSeal,
  TrustPaperSecurityNote,
  TrustPaperWatermark,
  TrustPaperWatermarkField,
} from "../../components/TrustPaperMarks";
import {
  institutionalInnerCard,
  institutionalPageCard,
  institutionalStatTile,
} from "../../lib/institutionalSurface";
import {
  DEFAULT_DECISION_PACK,
  buildDecisionPackDecisionReading,
  findDecisionPack,
} from "../../lib/decisionPacks";
import TrustSlipEvidencePatternStack from "../../components/TrustSlipEvidencePatternStack";
import { buildTrustSlipEvidencePatternStack } from "../../lib/trustSlipEvidencePatterns";
import {
  TrustDocumentBoundaryPanel,
  TrustDocumentConfidenceRibbon,
  TrustDocumentDisclosureSection,
  TrustDocumentFingerprint,
  TrustDocumentSecurityPanel,
  type TrustDocumentPanelItem,
  type TrustDocumentRibbonItem,
} from "../../components/TrustDocumentLanguage";

const GSN_PUBLIC_WEBSITE_URL = "https://globalsupportnetwork.org";
const GSN_PUBLIC_SOCIAL_ACTIONS: IdentityOpportunityAction[] = [
  {
    key: "gsn-linkedin",
    label: "GSN LinkedIn",
    to: "https://www.linkedin.com/company/global-support-network",
    debugId: "trust-slip-verify.card.opportunity.gsn-linkedin",
    icon: "public-globe",
  },
  {
    key: "gsn-facebook",
    label: "GSN Facebook",
    to: "https://www.facebook.com/people/GSN-Global-Support-Network/61594363752798/",
    debugId: "trust-slip-verify.card.opportunity.gsn-facebook",
    icon: "public-globe",
  },
  {
    key: "gsn-instagram",
    label: "GSN Instagram",
    to: "https://www.instagram.com/globalsupportnetwork/",
    debugId: "trust-slip-verify.card.opportunity.gsn-instagram",
    icon: "public-globe",
  },
];

export type TrustSlipVerifyQuickAnswer = [Gsn3DIconKey, string, string];

type CommunityConfirmationResult = {
  requests_sent?: number | null;
  active_member_count?: number | null;
  responses_received?: number | null;
  confirmed_known_count?: number | null;
  community_confidence?: string | null;
};

type CommunityConfirmationOutcome = {
  visible_summary?: string | null;
  requester_callback?: {
    requested?: boolean | null;
    channel?: string | null;
    contact_masked?: string | null;
    delivery_status?: string | null;
    delivery_note?: string | null;
    result_link_is_source_of_truth?: boolean | null;
  } | null;
};

export type CommunityConfirmationOption = {
  community_id?: string | number | null;
  clan_id?: string | number | null;
  community_name?: string | null;
  community_code?: string | null;
  holder_role?: string | null;
  role?: string | null;
  is_primary_anchor?: boolean | null;
  community_status?: string | null;
  active_member_count?: string | number | null;
  contactable_reference_count?: string | number | null;
  sponsor_signal_count?: string | number | null;
  last_community_confirmation?: string | null;
  relay_available?: boolean | null;
  instant_pulse_available?: boolean | null;
  plain_language?: string | null;
};

export type CommunityConfirmationCallbackDraft = {
  requesterExternalLabel?: string;
  callbackChannel?: "none" | "sms" | "whatsapp";
  callbackContact?: string;
  callbackConsent?: boolean;
  confirmationCommunityId?: string;
};

type TrustSlipVerifyPublicPaperProps = {
  compact: boolean;
  validNow: boolean;
  publicValidityLabel: string;
  bannerDetail: string;
  profileImageUrl?: string | null;
  holderName: string;
  gsnId: string;
  communityLabel: string;
  holderRole?: string | null;
  phoneVerified?: string | null;
  memberWitnessCount?: string | number | null;
  membershipStrengthLabel?: string | null;
  membershipRenewalStatusLabel?: string | null;
  membershipValidUntil?: string | null;
  nextWitnessRenewalAt?: string | null;
  nextWitnessRenewalStatusLabel?: string | null;
  membershipCurrentnessLabel?: string | null;
  membershipCurrentnessScope?: string | null;
  communityEvidenceCurrentnessLabel?: string | null;
  communityEvidenceCurrentnessScope?: string | null;
  memberCredentialPath?: string | null;
  communityActivityCount?: string | number | null;
  communityActivityLatestAt?: string | null;
  communityActivityCategories?: string[] | null;
  communityActivityLabel?: string | null;
  activeCommunityCount?: string | number | null;
  evidenceScopeSummary?: string | null;
  evidenceScopeBoundary?: string | null;
  evidenceScopeReadingScope?: string | null;
  identityContext?: Record<string, any> | null;
  relationshipEvidenceSummary?: Record<string, any> | null;
  merchantVerifyActive?: string | null;
  lastReleaseText?: string | null;
  lastFullRepaymentText?: string | null;
  daysSinceRepayment?: string | number | null;
  visibleBand: string;
  visibleBandLabel: string;
  visibleBandMeaning: string;
  visibleEvidenceLabel: string;
  publicEvidencePosture: string;
  publicEvidencePostureMeaning: string;
  publicEvidencePostureBoundary: string;
  compactTrustLimit: string;
  issuedAtLabel: string;
  expiresAtLabel: string;
  resolvedCode: string;
  verifyPath: string;
  verifyUrl: string;
  quickTrustAnswers: TrustSlipVerifyQuickAnswer[];
  communityRelayAvailable: boolean;
  communityPulseAvailable: boolean;
  communityConfirmationText: string;
  communityConfirmationRows: Array<[string, string]>;
  communityConfirmationOptions?: CommunityConfirmationOption[];
  selectedConfirmationCommunityId?: string;
  onConfirmationCommunityChange?: (communityId: string) => void;
  confirmationOutcome: CommunityConfirmationOutcome | null;
  confirmationResult: CommunityConfirmationResult | null;
  confirmationPublicPath: string;
  confirmationBusy: boolean;
  canRequestCommunityPulse: boolean;
  onRequestCommunityPulse: (draft?: CommunityConfirmationCallbackDraft) => void;
  publicActions: React.ReactNode;
  publicOpportunityShopPath?: string;
  publicIdentityPath?: string;
  publicIdentityUrl?: string;
  publicProfilePath?: string;
  publicProfessionalProfileEnabled?: boolean;
  professionalHeadline?: string;
  professionalSummary?: string;
  decisionPackProfile: {
    accessPurpose: string;
    recipientQuestion: string;
    relevantSignals: Array<{
      key: string;
      label: string;
      status: string;
      value: string;
      decisionUse: string;
    }>;
    gapsToCheck: Array<{
      key: string;
      label: string;
      reason: string;
      nextStep: string;
    }>;
    recommendedChecks: string[];
    evidenceExtract: {
      available?: boolean;
      source: string;
      sourceNote: string;
      evidenceScope: {
        readingScope: string;
        includedActiveCommunityCount: number | null;
        includesHolderLevelRecords: boolean;
        publicSummary: string;
        boundary: string;
      };
      categories: Array<{
        key: string;
        label: string;
        status: string;
        evidenceCount: number | null;
        latestAt: string;
        decisionUse: string;
        evidenceRecords?: Array<{
          fact: string;
          recordedAt: string;
          scope: string;
          source: string;
          state: string;
        }>;
        evidenceSignals?: Array<{
          key: string;
          label: string;
          evidenceCount: number | null;
          decisionUse: string;
        }>;
      }>;
      declaredClaims: Array<{
        key: string;
        label: string;
        status: string;
        value: string;
        source: string;
        evidenceCount: number | null;
        decisionUse: string;
        evidenceSignals?: Array<{
          key: string;
          label: string;
          evidenceCount: number | null;
          decisionUse: string;
        }>;
      }>;
      declarationBoundaryNote: string;
      recordPointers: Array<{
        key: string;
        label: string;
        status: string;
        value: string;
        source: string;
        evidenceCount: number | null;
        decisionUse: string;
        evidenceSignals?: Array<{
          key: string;
          label: string;
          evidenceCount: number | null;
          decisionUse: string;
        }>;
      }>;
      recordPointerBoundaryNote: string;
      housingReferencePointers: Array<{
        key: string;
        label: string;
        status: string;
        value: string;
        source: string;
        evidenceCount: number | null;
        decisionUse: string;
        evidenceSignals?: Array<{
          key: string;
          label: string;
          evidenceCount: number | null;
          decisionUse: string;
        }>;
      }>;
      housingReferenceBoundaryNote: string;
      guaranteeOutcomePointers: Array<{
        key: string;
        label: string;
        status: string;
        value: string;
        source: string;
        evidenceCount: number | null;
        decisionUse: string;
        evidenceSignals?: Array<{
          key: string;
          label: string;
          evidenceCount: number | null;
          decisionUse: string;
        }>;
      }>;
      guaranteeOutcomeBoundaryNote: string;
      fulfillmentOutcomePointers: Array<{
        key: string;
        label: string;
        status: string;
        value: string;
        source: string;
        evidenceCount: number | null;
        decisionUse: string;
        evidenceSignals?: Array<{
          key: string;
          label: string;
          evidenceCount: number | null;
          decisionUse: string;
        }>;
      }>;
      fulfillmentOutcomeBoundaryNote: string;
      completedWorkPointers: Array<{
        key: string;
        label: string;
        status: string;
        value: string;
        source: string;
        evidenceCount: number | null;
        decisionUse: string;
        evidenceSignals?: Array<{
          key: string;
          label: string;
          evidenceCount: number | null;
          decisionUse: string;
        }>;
      }>;
      completedWorkBoundaryNote: string;
      demandRequestOutcomePointers: Array<{
        key: string;
        label: string;
        status: string;
        value: string;
        source: string;
        evidenceCount: number | null;
        decisionUse: string;
        evidenceSignals?: Array<{
          key: string;
          label: string;
          evidenceCount: number | null;
          decisionUse: string;
        }>;
      }>;
      demandRequestOutcomeBoundaryNote: string;
      confirmationPointers: Array<{
        key: string;
        label: string;
        status: string;
        value: string;
        source: string;
        evidenceCount: number | null;
        decisionUse: string;
        evidenceSignals?: Array<{
          key: string;
          label: string;
          evidenceCount: number | null;
          decisionUse: string;
        }>;
      }>;
      confirmationPointerBoundaryNote: string;
      issueResolutionPointers: Array<{
        key: string;
        label: string;
        status: string;
        value: string;
        source: string;
        evidenceCount: number | null;
        decisionUse: string;
        evidenceSignals?: Array<{
          key: string;
          label: string;
          evidenceCount: number | null;
          decisionUse: string;
        }>;
      }>;
      issueResolutionBoundaryNote: string;
      privateReviewRequired: Array<{
        key: string;
        label: string;
        status: string;
        decisionUse: string;
        evidenceSignals?: Array<{
          key: string;
          label: string;
          evidenceCount: number | null;
          decisionUse: string;
        }>;
      }>;
      boundaryNote: string;
    };
    basisNote: string;
    boundaryNote: string;
    communityConfirmationPrompt: {
      reasonType: string;
      question: string;
      responders: string;
      countsAs: string;
      escalation: string;
      boundary: string;
    };
  };
  recipientAccessRecord: {
    recipientLabel: string;
    purpose: string;
    scope: string;
    accessedAtLabel: string;
    status: string;
    note: string;
    focus: string;
  };
  variant?: "full" | "lite" | "card" | "profile";
};

function safeText(value: unknown): string {
  return String(value ?? "").trim();
}

function firstTruthy(...values: unknown[]): string {
  for (const value of values) {
    const text = safeText(value);
    if (text) return text;
  }
  return "";
}

function encouragingCertificateHeadline(value: unknown, fallback: string): string {
  const headline = firstTruthy(value, fallback);
  const positiveLead = headline
    .replace(/\s*(?:,|;|â€”)\s*(?:but\s+)?not\b.*$/i, "")
    .trim();
  return positiveLead || fallback;
}

function firstKnownBoolean(...values: unknown[]): boolean | null {
  for (const value of values) {
    if (typeof value === "boolean") return value;
    const text = safeText(value).toLowerCase();
    if (["true", "yes", "verified", "recorded", "shown"].includes(text)) return true;
    if (["false", "no", "not verified", "not recorded", "not shown"].includes(text)) return false;
  }
  return null;
}

function identityEvidenceLabel({
  verified,
  recorded,
  shown,
  shownLabel = "Shown",
}: {
  verified?: boolean | null;
  recorded?: boolean | null;
  shown?: boolean | null;
  shownLabel?: string;
}): string {
  if (verified === true) return "Verified";
  if (shown === true) return shownLabel;
  if (recorded === true) return "Recorded";
  return "Not shown";
}

function referenceFingerprint(...values: unknown[]): string {
  const input = values.map((value) => safeText(value)).join("|") || "gsn-trustslip";
  let hashA = 0x811c9dc5;
  let hashB = 0x45d9f3b;
  for (let index = 0; index < input.length; index += 1) {
    const code = input.charCodeAt(index);
    hashA ^= code;
    hashA = Math.imul(hashA, 0x01000193);
    hashB ^= code + index;
    hashB = Math.imul(hashB, 0x27d4eb2d);
  }
  const left = (hashA >>> 0).toString(16).padStart(8, "0");
  const right = (hashB >>> 0).toString(16).padStart(8, "0");
  return `GSN-TS-${left}-${right}`.toUpperCase();
}

function rowValue(rows: Array<[string, string]>, label: string): string {
  return rows.find(([name]) => name === label)?.[1] || "";
}

function positiveNumber(value: unknown): number {
  const n = Number(safeText(value));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function dateLabel(value: unknown): string {
  const text = safeText(value);
  if (!text) return "";
  const parsed = new Date(text);
  if (!Number.isFinite(parsed.getTime())) return text;
  return parsed.toLocaleDateString();
}

function compactListLabel(values: string[], fallback: string): string {
  const cleaned = values
    .map((value) => safeText(value))
    .filter(Boolean)
    .slice(0, 3);
  return cleaned.length ? cleaned.join(", ") : fallback;
}

function hasMeaningfulDecisionValue(value: unknown): boolean {
  const text = safeText(value).toLowerCase();
  if (!text) return false;
  return !(
    text.startsWith("no ") ||
    text.includes("not shown") ||
    text.includes("not visible") ||
    text.includes("not available") ||
    text.includes("not stated") ||
    text.includes("not yet")
  );
}

function hasVisibleDecisionEvidence(status: unknown, evidenceCount: unknown, value?: unknown): boolean {
  const statusText = safeText(status).toLowerCase();
  return (
    positiveNumber(evidenceCount) > 0 ||
    statusText.includes("available") ||
    statusText.includes("visible") ||
    statusText.includes("present") ||
    statusText.includes("recorded") ||
    statusText.includes("confirmed") ||
    hasMeaningfulDecisionValue(value)
  );
}

type PublicDecisionPointer = {
  key?: string;
  label?: string;
  status?: string;
  value?: string;
  source?: string;
  evidenceCount?: number | null;
  decisionUse?: string;
};

type TradeEvidenceReading = {
  headline: string;
  summary: string;
  evidenceStatement: string;
  knownLimit: string;
  unestablished: string;
  nextCheck: string;
  activityLimit: string;
  tone: "trust" | "warning" | "neutral";
  quickTitle: string;
  snapshotRows: Array<[string, string]>;
  summaryRows: Array<[string, string]>;
};

function structuredKeyIsTradeCategory(value: unknown): boolean {
  const key = safeText(value).toLowerCase();
  return ["service_trade", "merchant_public_status", "relationship_evidence", "holder_role"].includes(key);
}

type TradeStatusKind = "support" | "pending" | "gap" | "unavailable" | "caution" | "resolved" | "unknown";

const TRADE_SUPPORT_STATUSES = new Set(["available", "visible", "present", "recorded", "complete", "completed", "fulfilled"]);
const TRADE_PENDING_STATUSES = new Set(["pending", "requested", "awaiting", "awaiting_response", "awaiting_review"]);
const TRADE_GAP_STATUSES = new Set(["gap", "missing", "not_shown", "not_available", "private_review_required", "restricted", "blocked"]);
const TRADE_UNAVAILABLE_STATUSES = new Set(["unavailable", "incomplete", "failed", "error"]);
const TRADE_CAUTION_STATUSES = new Set([
  "caution",
  "customer_feedback_caution",
  "open_review",
  "needs_review",
  "review_required",
  "caution_open_review",
  "unresolved",
]);
const TRADE_RESOLVED_STATUSES = new Set(["resolved", "corrected", "resolved_correction", "correction_resolved"]);

function normalizedTradeStatus(value: unknown): string {
  return safeText(value).toLowerCase().replace(/[\s-]+/g, "_");
}

function tradeStatusKind(value: unknown): TradeStatusKind {
  const status = normalizedTradeStatus(value);
  if (!status) return "unknown";
  if (TRADE_UNAVAILABLE_STATUSES.has(status)) return "unavailable";
  if (TRADE_GAP_STATUSES.has(status)) return "gap";
  if (TRADE_PENDING_STATUSES.has(status)) return "pending";
  if (TRADE_CAUTION_STATUSES.has(status)) return "caution";
  if (TRADE_RESOLVED_STATUSES.has(status)) return "resolved";
  if (TRADE_SUPPORT_STATUSES.has(status)) return "support";
  return "unknown";
}

function tradePointerIsDisplayable(row: PublicDecisionPointer): boolean {
  return Boolean(
    safeText(row.key) ||
      safeText(row.label) ||
      safeText(row.status) ||
      safeText(row.value) ||
      safeText(row.source) ||
      positiveNumber(row.evidenceCount) > 0
  );
}

function tradeDisplayPointers<T extends PublicDecisionPointer>(rows: T[]): T[] {
  return rows.filter((row) => tradePointerIsDisplayable(row));
}

function tradeRowsByKind<T extends PublicDecisionPointer>(rows: T[], kinds: TradeStatusKind[]): T[] {
  return tradeDisplayPointers(rows).filter((row) => kinds.includes(tradeStatusKind(row.status)));
}

function tradeSupportPointers<T extends PublicDecisionPointer>(rows: T[]): T[] {
  return tradeRowsByKind(rows, ["support", "resolved"]);
}

function pointerValueText(rows: PublicDecisionPointer[], fallback: string): string {
  const row = rows.find((candidate) => safeText(candidate.value) || safeText(candidate.decisionUse));
  return firstTruthy(row?.value, row?.decisionUse, fallback);
}

function pointerSourceText(rows: PublicDecisionPointer[], fallback: string): string {
  const row = rows.find((candidate) => safeText(candidate.source) || safeText(candidate.label));
  return firstTruthy(row?.source, row?.label, fallback);
}
function pointerLabelList(rows: PublicDecisionPointer[], fallback: string): string {
  const seen = new Set<string>();
  const labels = rows
    .map((row) => firstTruthy(row.label, row.key, row.source))
    .filter(Boolean)
    .filter((label) => {
      if (seen.has(label)) return false;
      seen.add(label);
      return true;
    })
    .slice(0, 6);
  return labels.length ? labels.join(", ") : fallback;
}

function isCommunityWitnessOutcome(row: PublicDecisionPointer): boolean {
  return safeText(row.key).toLowerCase() === "community_witness_outcome";
}

function isIssueResolutionReview(row: PublicDecisionPointer): boolean {
  return safeText(row.key).toLowerCase() === "issue_resolution_review";
}

function compactTradeSentences(...sentences: string[]): string {
  const seen = new Set<string>();
  return sentences
    .map((sentence) => safeText(sentence))
    .filter(Boolean)
    .filter((sentence) => {
      if (seen.has(sentence)) return false;
      seen.add(sentence);
      return true;
    })
    .join(" ");
}

function compactTradeSection(label: string, ...sentences: string[]): string {
  const body = compactTradeSentences(...sentences);
  return body ? `${label}: ${body}` : "";
}

function buildTradeEvidenceReading(params: {
  validNow: boolean;
  extractAvailable?: boolean;
  categories: PublicDecisionPointer[];
  declaredClaims: PublicDecisionPointer[];
  fulfillmentOutcomePointers: PublicDecisionPointer[];
  completedWorkPointers: PublicDecisionPointer[];
  confirmationPointers: PublicDecisionPointer[];
  issueResolutionPointers: PublicDecisionPointer[];
}): TradeEvidenceReading {
  const allTradeRows = [
    ...params.categories,
    ...params.declaredClaims,
    ...params.fulfillmentOutcomePointers,
    ...params.completedWorkPointers,
    ...params.confirmationPointers,
    ...params.issueResolutionPointers,
  ];
  const tradeCategories = tradeDisplayPointers(params.categories).filter((category) =>
    structuredKeyIsTradeCategory(category.key)
  );
  const supportTradeCategories = tradeSupportPointers(tradeCategories);
  const supportDeclaredClaims = tradeSupportPointers(params.declaredClaims);
  const supportFulfillment = tradeSupportPointers(params.fulfillmentOutcomePointers);
  const supportCompletedWork = tradeSupportPointers(params.completedWorkPointers);
  const pendingConfirmations = tradeRowsByKind(params.confirmationPointers, ["pending"]);
  const supportConfirmations = tradeSupportPointers(params.confirmationPointers);
  const availableReviewContext = tradeRowsByKind(params.issueResolutionPointers, ["support"]).filter((row) =>
    isIssueResolutionReview(row)
  );
  const resolvedIssues = tradeRowsByKind(params.issueResolutionPointers, ["resolved"]);
  const cautionCompletedWork = tradeRowsByKind(params.completedWorkPointers, ["caution"]);
  const cautionFulfillment = tradeRowsByKind(params.fulfillmentOutcomePointers, ["caution"]);
  const cautionConfirmations = tradeRowsByKind(params.confirmationPointers, ["caution"]);
  const cautionIssues = tradeRowsByKind(params.issueResolutionPointers, ["caution"]);
  const limitedRows = tradeRowsByKind(allTradeRows, ["gap", "unavailable"]);
  const unknownRows = tradeRowsByKind(allTradeRows, ["unknown"]);
  const supportOutcomeRows = [...supportCompletedWork, ...supportFulfillment];
  const cautionRows = [...cautionFulfillment, ...cautionConfirmations, ...cautionIssues];
  const displayRows = tradeDisplayPointers(allTradeRows);

  const unavailable: TradeEvidenceReading = {
    headline: "Trade evidence unavailable on this public view",
    summary:
      "The public Trade evidence extract did not load in a usable form, so the reader should not treat missing details as a negative record or as confirmation.",
    evidenceStatement: "Unavailable: Trade-specific public evidence was not included in this view.",
    knownLimit: "Unavailable data is different from no qualifying records.",
    unestablished: "Completed work, customer confirmation, review or correction status, licence, insurance, safety outcome, and future quality remain unestablished here.",
    nextCheck: "Ask the holder for a fresh public page, live community confirmation, or the fuller Trust Passport evidence before relying.",
    activityLimit:
      "For trade or skilled work, this page cannot currently show whether public Trade records were available. Do not infer suitability from community visibility alone.",
    tone: "warning",
    quickTitle: "Evidence unavailable",
    snapshotRows: [
      ["Public Trade evidence", "Unavailable: Trade-specific public evidence was not included in this view."],
      ["Still unestablished", "Completed work, customer confirmation, and any review or correction outcome remain unchecked here."],
    ],
    summaryRows: [],
  };

  if (!params.validNow) {
    return {
      ...unavailable,
      headline: "Fresh TrustSlip needed before trade evidence review",
      summary: "The TrustSlip is not current, so any Trade evidence on this public page must wait for a fresh code before use.",
      evidenceStatement: "Restricted: currentness failed before Trade evidence can be relied on.",
      nextCheck: "Request a fresh TrustSlip before reviewing Trade evidence.",
      quickTitle: "Fresh TrustSlip required",
    };
  }

  if (!params.extractAvailable) return unavailable;

  const declarationNote = supportDeclaredClaims.length
    ? `Declaration shown: ${pointerValueText(supportDeclaredClaims, "a declared Trade/service claim is visible")}; claim pointer, not completed-work proof.`
    : "";
  const workNote = supportOutcomeRows.length
    ? `Work record shown: ${pointerValueText(supportOutcomeRows, "a Trade outcome or completed-work aggregate is visible")}; recipient still confirms fit.`
    : "";
  const pendingNote = pendingConfirmations.length
    ? `Confirmation request pending: ${pointerValueText(pendingConfirmations, "community confirmation request recorded; response or outcome is still pending")}; request count is not a response count.`
    : "";
  const aggregateNote = supportConfirmations.length
    ? `Confirmation aggregate shown: ${pointerValueText(supportConfirmations, "community confirmation response/outcome aggregate is visible")}; not classified as favourable or complete.`
    : "";
  const availableReviewNote = availableReviewContext.length
    ? `Available review context shown: ${pointerValueText(availableReviewContext, "general issue-resolution review context is visible")}; outcome is not classified here.`
    : "";
  const customerCautionNote = cautionCompletedWork.length
    ? `Customer-feedback caution shown: ${pointerValueText(cautionCompletedWork, "customer-feedback caution is visible")}; not automatic wrongdoing or an open issue.`
    : "";
  const reviewCautionNote = cautionRows.length
    ? `Review/correction caution shown: ${pointerValueText(cautionRows, "a review/correction pointer is visible")}; inspect structured status before relying.`
    : "";
  const resolvedNote = resolvedIssues.length
    ? `Resolved/corrected context shown: ${pointerValueText(resolvedIssues, "resolved or corrected review information is visible")}; does not erase unrelated current cautions.`
    : "";
  const limitedNote = limitedRows.length
    ? `Limited or missing information also shown for ${pointerLabelList(limitedRows, "Trade evidence rows")}; counts or prose there do not establish support.`
    : "";
  const unknownNote = unknownRows.length
    ? `Unclassified row shown: ${pointerValueText(unknownRows, "a Trade row has an unrecognised structured status")}; status ${safeText(unknownRows[0]?.status) || "unknown"} is not treated as support, wrongdoing, or absence.`
    : "";
  const categoryNote = supportTradeCategories.length
    ? `Trade category shown: ${pointerValueText(supportTradeCategories, "a public-safe Trade category is visible")}; follow-up prompt only.`
    : "";
  const sourceAreaNotes = [
    compactTradeSection("Declarations/work", declarationNote, workNote, categoryNote),
    compactTradeSection("Confirmation", pendingNote, aggregateNote),
    compactTradeSection("Reviews/cautions/corrections", customerCautionNote, reviewCautionNote, availableReviewNote, resolvedNote),
    compactTradeSection("Missing/unavailable/unclassified", limitedNote, unknownNote),
  ].filter(Boolean);

  function composeReading(options: {
    headline: string;
    lead: string;
    evidenceStatement: string;
    knownLimit: string;
    unestablished: string;
    nextCheck: string;
    activityLimit: string;
    tone: "trust" | "warning" | "neutral";
    quickTitle: string;
    snapshotEvidence: string;
    snapshotLimit: string;
  }): TradeEvidenceReading {
    return {
      headline: options.headline,
      summary: compactTradeSentences(options.lead, ...sourceAreaNotes),
      evidenceStatement: compactTradeSentences(options.evidenceStatement, ...sourceAreaNotes),
      knownLimit: options.knownLimit,
      unestablished: options.unestablished,
      nextCheck: options.nextCheck,
      activityLimit: options.activityLimit,
      tone: options.tone,
      quickTitle: options.quickTitle,
      snapshotRows: [
        ["Public Trade evidence", compactTradeSentences(options.snapshotEvidence, ...sourceAreaNotes)],
        ["Still unestablished", options.snapshotLimit],
      ],
      summaryRows: [],
    };
  }

  if (cautionCompletedWork.length > 0) {
    return composeReading({
      headline: "Trade customer-feedback caution shown; review context first",
      lead:
        "A completed-work or customer-feedback caution is visible. It is a prompt to inspect context, not automatic proof of wrongdoing or an open issue.",
      evidenceStatement: "Caution: customer-feedback context is visible.",
      knownLimit: "The public page does not expose private reviewers, notes, prices, addresses, licence, insurance, or quality guarantees.",
      unestablished: "Whether the caution affects this recipient's decision remains unestablished here.",
      nextCheck: "Review the visible source text and ask for live community or customer confirmation before relying.",
      activityLimit:
        "For trade or skilled work, customer feedback caution is preserved as caution only; it is not relabelled as a dispute without structured support.",
      tone: "warning",
      quickTitle: "Feedback caution",
      snapshotEvidence: "Caution: customer-feedback context is visible.",
      snapshotLimit: "The public view does not classify the caution as wrongdoing or an open issue.",
    });
  }

  if (cautionRows.length > 0) {
    return composeReading({
      headline: "Trade review or correction pointer needs review",
      lead:
        "A public-safe review, correction, or caution pointer is visible. The reader should inspect the context before relying on the TrustSlip for this Trade purpose.",
      evidenceStatement: "Caution: review/correction context is visible.",
      knownLimit: "The public page does not expose private allegations, notes, identities, prices, addresses, licences, insurance, or quality guarantees.",
      unestablished: "Whether the pointer is resolved enough for this recipient's decision remains unestablished here unless the row explicitly says resolved or corrected.",
      nextCheck: "Review the correction/review outcome and ask live community or customer confirmation before relying.",
      activityLimit:
        "For trade or skilled work, a general review pointer is not treated as a trade-specific dispute without structured support.",
      tone: "warning",
      quickTitle: "Review caution first",
      snapshotEvidence: "Caution: visible evidence includes a review or correction pointer.",
      snapshotLimit: "The public view does not establish that the concern is resolved for this decision.",
    });
  }

  if (pendingConfirmations.length > 0 && supportOutcomeRows.length > 0) {
    return composeReading({
      headline: "Trade work evidence shown; confirmation request pending",
      lead:
        "A public-safe work record is visible, and a community confirmation request is still pending. The pending request must not be read as a successful outcome.",
      evidenceStatement: "Shown: Trade work evidence is visible and confirmation is pending.",
      knownLimit: "The public page shows work context and request status only; it does not prove favourable witness response, licence, insurance, or quality guarantees.",
      unestablished: "Witness response, recipient-specific risk, licence, insurance, safety, and future quality remain unestablished here.",
      nextCheck: "Inspect the work pointer, then wait for or request live community/customer confirmation before relying.",
      activityLimit:
        "For trade or skilled work, available work records and pending confirmation requests must be read as separate evidence states.",
      tone: "neutral",
      quickTitle: "Work shown; request pending",
      snapshotEvidence: "Shown: work evidence is visible, and confirmation is still pending.",
      snapshotLimit: "The pending request does not prove the work record was confirmed by a witness.",
    });
  }

  if (pendingConfirmations.length > 0) {
    return composeReading({
      headline: "Trade confirmation request pending",
      lead:
        "A community confirmation request is recorded for this Trade purpose, but the public view does not show a witness response or outcome yet.",
      evidenceStatement: "Pending: community confirmation request recorded; response or outcome is still pending.",
      knownLimit: "The request count is not a response count and is not proof of favourable confirmation.",
      unestablished: "Completed work, witness response, customer confirmation, licence, insurance, safety, and future quality remain unestablished here.",
      nextCheck: "Wait for the community confirmation outcome or ask for live customer/community confirmation before relying.",
      activityLimit:
        "For trade or skilled work, a pending community request is a recorded follow-up path, not confirmation evidence.",
      tone: "neutral",
      quickTitle: "Request pending",
      snapshotEvidence: "Pending: a community confirmation request is recorded.",
      snapshotLimit: "No witness response or outcome is shown in this public view.",
    });
  }

  if (resolvedIssues.length > 0) {
    return composeReading({
      headline: "Trade review or correction information shown as resolved",
      lead:
        "A public-safe review or correction pointer is visible with a resolved or corrected status. Treat it as source context to inspect, not as broad approval or proof that every future risk is gone.",
      evidenceStatement: "Shown: resolved or corrected review information is visible.",
      knownLimit: "The public page does not expose private notes, reviewer identities, licence, insurance, safety approval, or future work quality.",
      unestablished: "Whether the resolved/corrected issue is relevant to this recipient's exact decision remains unestablished here.",
      nextCheck: "Inspect the visible review/correction source and ask live community or customer confirmation before relying.",
      activityLimit:
        "For trade or skilled work, resolved/corrected context must not be called unresolved, but it still remains evidence to check.",
      tone: "neutral",
      quickTitle: "Resolved context",
      snapshotEvidence: "Shown: review or correction information is marked resolved/corrected.",
      snapshotLimit: "Future quality, licence, insurance, and safety are not established by this page.",
    });
  }

  if (availableReviewContext.length > 0) {
    return composeReading({
      headline: "Trade review context shown; outcome not classified",
      lead:
        "A public-safe issue-resolution review aggregate is visible. This is review context only; the public view does not classify the outcome as resolved, unresolved, favourable, adverse, or Trade-specific.",
      evidenceStatement: "Shown: general review context is visible without an outcome classification.",
      knownLimit: "The public page does not expose private notes, reviewers, allegation detail, licence, insurance, safety approval, or future work quality.",
      unestablished: "Whether the review context affects this exact Trade decision remains unestablished here.",
      nextCheck: "Inspect the visible review source text and ask live community or customer confirmation before relying.",
      activityLimit:
        "For trade or skilled work, available review context is not work-completion evidence and is not relabelled as resolved or unresolved without structured support.",
      tone: "neutral",
      quickTitle: "Review context",
      snapshotEvidence: "Shown: general review context is visible.",
      snapshotLimit: "The public view does not classify the review outcome or its Trade-specific meaning.",
    });
  }

  if (supportConfirmations.length > 0) {
    const hasWitnessAggregate = supportConfirmations.some((row) => isCommunityWitnessOutcome(row));
    return composeReading({
      headline: "Trade confirmation aggregate shown; recipient still verifies",
      lead:
        "A public-safe community confirmation response/outcome aggregate is visible for this Trade purpose. The public view does not classify it as favourable confirmation or suitability.",
      evidenceStatement: "Shown: community confirmation response/outcome aggregate is visible.",
      knownLimit: hasWitnessAggregate
        ? "The public page shows an aggregate witness-response/outcome pointer only; it does not reveal responders, private notes, licence, insurance, or quality guarantees."
        : "The public page shows aggregate confirmation context only; it does not reveal responders, private notes, licence, insurance, or quality guarantees.",
      unestablished: "Recipient-specific risk, licence, insurance, safety, future quality, and direct customer checks remain outside this public page.",
      nextCheck: "Open the evidence details, then request live confirmation from the community or customer before relying.",
      activityLimit:
        "For trade or skilled work, the confirmation aggregate is a public-safe pointer to inspect, not an automatic approval or low-risk finding.",
      tone: "trust",
      quickTitle: "Confirmation aggregate",
      snapshotEvidence: "Shown: community confirmation response/outcome aggregate is visible.",
      snapshotLimit: "The aggregate is not classified here as favourable, complete, licensed, insured, or low risk.",
    });
  }

  if (supportOutcomeRows.length > 0) {
    return composeReading({
      headline: "Trade outcome evidence shown; confirm before relying",
      lead:
        "A public-safe Trade outcome or completed-work pointer is shown. It is evidence to inspect, not a claim that every job was independently customer-confirmed.",
      evidenceStatement: "Shown: a Trade outcome or completed-work aggregate is visible.",
      knownLimit: "The public page does not expose customers, reviewers, private notes, prices, addresses, licence, insurance, safety approval, or future quality.",
      unestablished: "Whether this exact recipient's work need is covered remains unestablished here.",
      nextCheck: "Inspect the visible pointer and ask for direct customer or live community confirmation before relying.",
      activityLimit:
        "For trade or skilled work, community visibility is context; the outcome pointer is the relevant evidence to inspect before any recipient decision.",
      tone: "trust",
      quickTitle: "Outcome pointer shown",
      snapshotEvidence: "Shown: Trade outcome or completed-work aggregate exists.",
      snapshotLimit: "Independent customer confirmation for this recipient's purpose is not proved by the aggregate alone.",
    });
  }

  if (supportDeclaredClaims.length > 0) {
    return composeReading({
      headline: "Trade claim shown; completed-work proof still separate",
      lead:
        "A public declaration or listing is shown for Trade or skilled work. A declaration is a claim pointer, not proof that work was completed or independently confirmed.",
      evidenceStatement: "Shown: a declared Trade/service/shop/listing claim is visible.",
      knownLimit: "Declarations do not prove completed work, customer confirmation, licence, insurance, safety, or future quality.",
      unestablished: "Completed work and customer/community confirmation remain unestablished on this public page.",
      nextCheck: "Ask for completed-work evidence or live community/customer confirmation before relying.",
      activityLimit:
        "For trade or skilled work, community visibility and declarations are context only. They do not become skill confirmation without Trade-specific evidence.",
      tone: "neutral",
      quickTitle: "Claim only",
      snapshotEvidence: "Shown: a declared Trade/service claim is visible.",
      snapshotLimit: "Completed work and customer confirmation are not established here.",
    });
  }

  if (unknownRows.length > 0) {
    return composeReading({
      headline: "Trade evidence row unclassified; confirmation needed",
      lead:
        "A public Trade row is visible, but its structured status is not one this page can classify. It is not treated as support, wrongdoing, or proof that no record exists.",
      evidenceStatement: "Unclassified: a Trade row is visible with an unrecognised structured status.",
      knownLimit: "Unknown status is different from available support, caution, resolved context, unavailable data, or no qualifying records.",
      unestablished: "Completed work, customer confirmation, review/correction outcome, licence, insurance, safety, and future quality remain unestablished here.",
      nextCheck: "Ask for live community/customer confirmation or a refreshed public extract before relying.",
      activityLimit:
        "For trade or skilled work, unknown structured states stay unclassified and cannot be upgraded into support or wrongdoing.",
      tone: "neutral",
      quickTitle: "Unclassified row",
      snapshotEvidence: "Unclassified: a visible Trade row has an unrecognised structured status.",
      snapshotLimit: "The unknown status is not support, wrongdoing, or proof of absence.",
    });
  }

  if (supportTradeCategories.length > 0) {
    return composeReading({
      headline: "Trade activity category shown; confirmation still needed",
      lead:
        "A Trade-related public category is shown, but the public page does not include enough outcome or confirmation detail to rely on it alone.",
      evidenceStatement: "Shown: a Trade-related public-safe category is visible.",
      knownLimit: "A category count does not prove completed jobs, customer confirmation, licence, insurance, safety, or quality.",
      unestablished: "Specific work outcome and confirmation remain unestablished here.",
      nextCheck: "Ask for completed-work, customer, or live community confirmation before relying.",
      activityLimit:
        "For trade or skilled work, category visibility is a prompt for follow-up, not a suitability finding.",
      tone: "neutral",
      quickTitle: "Category only",
      snapshotEvidence: "Shown: a Trade-related public category exists.",
      snapshotLimit: "Specific work outcome and confirmation are not established here.",
    });
  }

  if (limitedRows.length > 0) {
    return composeReading({
      headline: "Trade evidence row is limited; confirmation still needed",
      lead:
        "This successful public extract includes Trade-related rows whose structured status is gap, unavailable, or restricted. Counts or descriptive notes beside those rows are not evidence of completed work or confirmation.",
      evidenceStatement: "Limited: Trade-related rows are present but do not establish support.",
      knownLimit: `Source field: ${pointerSourceText(limitedRows, "public evidence extract")}. The public page keeps this separate from loaded qualifying evidence.`,
      unestablished: "Completed work, customer confirmation, review/correction outcome, licence, insurance, safety, and future quality remain unestablished here.",
      nextCheck: "Ask for a fresh public extract or direct community/customer confirmation before relying.",
      activityLimit:
        "For trade or skilled work, a positive count or explanatory note cannot override an explicit gap, unavailable, or restricted status.",
      tone: "warning",
      quickTitle: "Limited row only",
      snapshotEvidence: "Limited: structured status says shown rows are gap, unavailable, or restricted.",
      snapshotLimit: "Counts or prose in those rows do not prove completed work or confirmation.",
    });
  }

  if (displayRows.length === 0) {
    return {
      headline: "Trade evidence not shown; ask for confirmation",
      summary:
        "This public view loaded successfully but does not show qualifying Trade records for the selected purpose. That is not the same as a negative finding.",
      evidenceStatement: "Not shown: no qualifying public Trade records are included in this view.",
      knownLimit: "No qualifying records means the public view is thin for Trade; it does not expose private records or prove the holder cannot do the work.",
      unestablished: "Trade skill, completed work, customer confirmation, review/correction status, licence, insurance, safety, and future quality remain unestablished here.",
      nextCheck: "Ask for completed-work evidence, live community confirmation, or the fuller Trust Passport before relying.",
      activityLimit:
        "For trade or skilled work, basic membership or community activity is not Trade-skill confirmation unless public Trade records are shown.",
      tone: "neutral",
      quickTitle: "Confirmation needed",
      snapshotRows: [
        ["Public Trade evidence", "Not shown: no qualifying Trade records are included in this public view."],
        ["Still unestablished", "Trade skill, completed work, and customer confirmation remain unchecked here."],
      ],
      summaryRows: [],
    };
  }

  return composeReading({
    headline: "Trade evidence row unclassified; confirmation needed",
    lead:
      "The public Trade extract includes visible rows, but this page cannot classify them as support, caution, resolved context, pending confirmation, unavailable data, or no qualifying records.",
    evidenceStatement: "Unclassified: public Trade rows are visible but not classified by this page.",
    knownLimit: "Unclassified visible rows are not support, wrongdoing, or proof that no record exists.",
    unestablished: "Trade skill, completed work, customer confirmation, review/correction status, licence, insurance, safety, and future quality remain unestablished here.",
    nextCheck: "Ask for live community/customer confirmation or a refreshed public extract before relying.",
    activityLimit:
      "For trade or skilled work, unclassified structured states stay limited until the source is clarified.",
    tone: "neutral",
    quickTitle: "Unclassified rows",
    snapshotEvidence: "Unclassified: public Trade rows are visible but not interpreted as support or wrongdoing.",
    snapshotLimit: "The visible rows need source clarification before recipient reliance.",
  });
}
function lockedActionFrame(compact: boolean): React.CSSProperties {
  return {
    display: "grid",
    gridTemplateRows: "auto auto",
    gap: 10,
    alignSelf: "stretch",
    minHeight: compact ? 194 : 214,
    overflowAnchor: "none",
    transition: "none",
  };
}

function innerCard(bg = "#FFFFFF"): React.CSSProperties {
  return {
    ...institutionalInnerCard(bg),
    borderRadius: 18,
    padding: 15,
  };
}

function fieldLabel(): React.CSSProperties {
  return {
    color: "#475569",
    fontSize: 11,
    fontWeight: 1000,
    letterSpacing: 0,
    textTransform: "uppercase",
  };
}

function textInput(compact = false): React.CSSProperties {
  return {
    width: "100%",
    minWidth: 0,
    boxSizing: "border-box",
    borderRadius: 14,
    border: "1px solid rgba(8,35,58,0.16)",
    background: "#FFFFFF",
    color: "#07172C",
    padding: compact ? "12px 14px" : "12px 13px",
    fontSize: 16,
    fontWeight: 800,
    outline: "none",
  };
}

function selectInput(compact = false): React.CSSProperties {
  return {
    ...textInput(compact),
    appearance: "auto",
  };
}

function statTile(
  bg = "#FFFFFF",
  border = "1px solid rgba(11,31,51,0.08)"
): React.CSSProperties {
  return {
    ...institutionalStatTile(
      bg,
      border === "1px solid rgba(11,31,51,0.08)"
        ? "1px solid rgba(37,78,119,0.12)"
        : border
    ),
    borderRadius: 16,
    padding: 12,
    minHeight: "auto",
    minWidth: 0,
  };
}

function documentMetaCard(bg = "#F7FAFC"): React.CSSProperties {
  return {
    borderRadius: 16,
    padding: 14,
    background: bg,
    border: "1px solid rgba(37,78,119,0.12)",
  };
}

function sectionLabel(): React.CSSProperties {
  return {
    fontSize: 12,
    letterSpacing: 0,
    fontWeight: 1000,
    textTransform: "uppercase",
    color: "#526579",
  };
}

function helperText(): React.CSSProperties {
  return {
    color: "#526579",
    fontSize: 14,
    lineHeight: 1.55,
    fontWeight: 760,
  };
}

function paperStatusPill(status: string): React.CSSProperties {
  const text = safeText(status).toLowerCase();
  const positive =
    text.includes("strong") ||
    text.includes("valid") ||
    text.includes("verified") ||
    text.includes("active");
  const caution =
    text.includes("caution") ||
    text.includes("mixed") ||
    text.includes("limited") ||
    text.includes("pending") ||
    text.includes("not");

  return {
    borderRadius: 10,
    padding: "6px 10px",
    minHeight: 28,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    background: positive ? "#EEF9F1" : caution ? "#FFF7E6" : "#FEF2F2",
    color: positive ? "#166534" : caution ? "#92400E" : "#991B1B",
    border: `1px solid ${
      positive
        ? "rgba(46,155,98,0.2)"
        : caution
          ? "rgba(245,158,11,0.2)"
          : "rgba(220,38,38,0.2)"
    }`,
    fontSize: 12,
    fontWeight: 950,
    textAlign: "center",
  };
}

function publicVerifyPaperShell(compact: boolean): React.CSSProperties {
  return {
    ...institutionalPageCard("#FFFFFF"),
    borderRadius: compact ? 18 : 28,
    padding: 0,
    border: compact
      ? "1px solid rgba(214,170,69,0.42)"
      : "1px solid rgba(37,78,119,0.16)",
    position: "relative",
    overflow: "hidden",
    boxShadow: compact
      ? "0 18px 40px rgba(7,23,44,0.12), inset 0 0 0 3px rgba(246,215,122,0.12)"
      : "0 24px 60px rgba(15,23,42,0.12)",
    background: "#FFFFFF",
  };
}

function publicVerifyShell(bg = "#FFFFFF", compact = false): React.CSSProperties {
  return {
    ...publicVerifyPanel(bg, compact),
    position: "relative",
    overflow: "hidden",
    boxShadow: compact ? "none" : "0 16px 34px rgba(15,23,42,0.08)",
  };
}

function publicVerifyHero(compact: boolean): React.CSSProperties {
  return {
    position: "relative",
    overflow: "hidden",
    display: "grid",
    gridTemplateColumns: compact ? "minmax(0, 1fr)" : "190px minmax(0, 1fr)",
    gap: compact ? 8 : 24,
    alignItems: compact ? "start" : "center",
    minHeight: compact ? "auto" : 220,
    padding: compact ? "12px 14px 18px" : "34px 44px 42px",
    background: "linear-gradient(135deg, #061827 0%, #082A48 100%)",
    color: "#FFFFFF",
  };
}

function readableText(): React.CSSProperties {
  return {
    minWidth: 0,
    overflowWrap: "break-word",
    wordBreak: "normal",
    hyphens: "auto",
  };
}

function officialPaperWatermark(compact: boolean): React.ReactNode {
  return (
    <div
      className="print-watermark"
      aria-hidden="true"
      style={{
        position: "absolute",
        top: compact ? -34 : -42,
        right: compact ? -54 : -26,
        opacity: 0.11,
        pointerEvents: "none",
        transform: "rotate(-7deg)",
        zIndex: 0,
      }}
    >
      <GSNBrandMark width={compact ? 132 : 190} height={compact ? 166 : 238} />
    </div>
  );
}

function publicVerifyPanel(bg = "#FFFFFF", compact = false): React.CSSProperties {
  return {
    borderRadius: compact ? 10 : 14,
    padding: compact ? 10 : 14,
    background: bg,
    border: compact ? "0" : "1px solid rgba(37,78,119,0.11)",
    boxShadow: compact ? "none" : "0 10px 26px rgba(7,23,44,0.05)",
  };
}

function mobileFlatSection(compact: boolean, bg = "transparent"): React.CSSProperties {
  return compact
    ? {
        borderRadius: 0,
        padding: "10px 0 0",
        background: bg,
        border: "0",
        boxShadow: "none",
      }
    : innerCard(bg === "transparent" ? "#FFFFFF" : bg);
}

function paperMiniRow(): React.CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: "34px minmax(0, 1fr)",
    gap: 10,
    alignItems: "start",
    color: "#334155",
    fontSize: 13,
    fontWeight: 850,
    lineHeight: 1.35,
  };
}

function paperIconBadge(
  name: Gsn3DIconKey,
  tone: "trust" | "warning" | "neutral" = "trust",
  size = 32
): React.ReactNode {
  const meta = {
    trust: {
      color: "#7A4A00",
      bg: "rgba(255,255,255,0.97)",
      border: "rgba(226,192,106,0.36)",
    },
    warning: {
      color: "#8A4B08",
      bg: "linear-gradient(180deg, #FFFDF6 0%, #FFF7DB 100%)",
      border: "rgba(217,149,36,0.24)",
    },
    neutral: {
      color: "#0B63D1",
      bg: "rgba(255,255,255,0.97)",
      border: "rgba(13,95,168,0.14)",
    },
  }[tone];

  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: 11,
        display: "inline-grid",
        placeItems: "center",
        color: meta.color,
        background: meta.bg,
        border: `1px solid ${meta.border}`,
        boxShadow:
          "0 8px 16px rgba(7,23,44,0.08), inset 0 1px 0 rgba(255,255,255,0.96)",
      }}
    >
      <GsnRealisticIcon
        name={name}
        size={Math.max(28, Math.round(size * 0.88))}
        decorative
        imageStyle={{ width: "96%", height: "96%" }}
      />
    </span>
  );
}

function PublicReadingTile({
  icon,
  label,
  title,
  text,
  compact = false,
  tone = "neutral",
}: {
  icon: Gsn3DIconKey;
  label: string;
  title: string;
  text: string;
  compact?: boolean;
  tone?: "trust" | "warning" | "neutral";
}) {
  const background =
    tone === "trust" ? "#EEF9F1" : tone === "warning" ? "#FFF7E6" : "#F8FBFF";
  const color =
    tone === "trust" ? "#166534" : tone === "warning" ? "#92400E" : "#0B63D1";

  if (compact) {
    return (
      <div
        data-gsn-public-reading-tile-density="compact"
        style={{
          ...innerCard(background),
          padding: 8,
          minHeight: 84,
          display: "grid",
          gridTemplateColumns: "32px minmax(0, 1fr)",
          gap: 7,
          alignItems: "start",
          minWidth: 0,
        }}
      >
        {paperIconBadge(icon, tone, 30)}
        <div style={{ minWidth: 0, display: "grid", gap: 3 }}>
          <div
            style={{
              ...readableText(),
              color,
              fontSize: 9,
              fontWeight: 1000,
              lineHeight: 1.05,
              textTransform: "uppercase",
            }}
          >
            {label}
          </div>
          <strong
            style={{
              ...readableText(),
              color: "#07172C",
              fontSize: 12.5,
              fontWeight: 1000,
              lineHeight: 1.12,
            }}
          >
            {title}
          </strong>
          <p
            style={{
              ...readableText(),
              margin: 0,
              color: "#334155",
              fontSize: 10.5,
              fontWeight: 820,
              lineHeight: 1.2,
            }}
          >
            {text}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        ...innerCard(background),
        padding: 10,
        minHeight: 132,
        display: "grid",
        alignContent: "start",
        gap: 7,
        minWidth: 0,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          color,
          fontSize: 11,
          fontWeight: 1000,
          textTransform: "uppercase",
          minWidth: 0,
        }}
      >
        {paperIconBadge(icon, tone, 30)}
        <span style={readableText()}>{label}</span>
      </div>
      <strong
        style={{
          ...readableText(),
          color: "#07172C",
          fontSize: 14,
          fontWeight: 1000,
          lineHeight: 1.2,
        }}
      >
        {title}
      </strong>
      <p
        style={{
          ...readableText(),
          margin: 0,
          color: "#334155",
          fontSize: 12,
          fontWeight: 820,
          lineHeight: 1.42,
        }}
      >
        {text}
      </p>
    </div>
  );
}

function paperDataRow(compact = false): React.CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: compact ? "1fr" : "minmax(0, 1fr) auto",
    gap: compact ? 3 : 10,
    alignItems: compact ? "start" : "center",
    padding: compact ? "8px 0" : "8px 0",
    borderBottom: "1px solid rgba(216,227,238,0.72)",
    color: "#334155",
    fontSize: compact ? 12.5 : 13,
    fontWeight: 850,
    minWidth: 0,
  };
}

type EvidenceTone = "good" | "warning" | "neutral" | "danger";

type EvidenceResult = {
  icon: Gsn3DIconKey;
  label: string;
  value: string;
  note?: string;
  tone?: EvidenceTone;
};

function evidenceToneStyle(tone: EvidenceTone = "neutral") {
  return {
    good: {
      bg: "#EEF9F1",
      text: "#166534",
      border: "rgba(46,155,98,0.24)",
      iconTone: "trust" as const,
    },
    warning: {
      bg: "#FFF7E6",
      text: "#92400E",
      border: "rgba(245,158,11,0.26)",
      iconTone: "warning" as const,
    },
    danger: {
      bg: "#FEF2F2",
      text: "#991B1B",
      border: "rgba(220,38,38,0.20)",
      iconTone: "warning" as const,
    },
    neutral: {
      bg: "#F8FBFF",
      text: "#0B63D1",
      border: "rgba(11,99,209,0.16)",
      iconTone: "neutral" as const,
    },
  }[tone];
}

function EvidenceResultRow({
  icon,
  label,
  value,
  note,
  tone = "neutral",
  compact = false,
}: EvidenceResult & { compact?: boolean }) {
  const toneStyle = evidenceToneStyle(tone);

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: compact ? "38px minmax(0, 1fr)" : "42px minmax(0, 1fr)",
        gap: 10,
        alignItems: "start",
        minWidth: 0,
        borderRadius: 14,
        padding: compact ? "9px 10px" : "10px 12px",
        background: toneStyle.bg,
        border: `1px solid ${toneStyle.border}`,
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.82)",
      }}
    >
      {paperIconBadge(icon, toneStyle.iconTone, compact ? 36 : 40)}
      <div style={{ minWidth: 0 }}>
        <div
          style={{
            ...readableText(),
            color: "#526579",
            fontSize: 10.5,
            fontWeight: 1000,
            textTransform: "uppercase",
            letterSpacing: 0,
          }}
        >
          {label}
        </div>
        <div
          style={{
            ...readableText(),
            marginTop: 2,
            color: "#07172C",
            fontSize: compact ? 14 : 15,
            fontWeight: 1000,
            lineHeight: 1.18,
          }}
        >
          {value}
        </div>
        {note ? (
          <div
            style={{
              ...readableText(),
              marginTop: 4,
              color: toneStyle.text,
              fontSize: compact ? 11.5 : 12,
              fontWeight: 850,
              lineHeight: 1.35,
            }}
          >
            {note}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function EvidenceResultGrid({
  rows,
  compact,
}: {
  rows: EvidenceResult[];
  compact: boolean;
}) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: compact ? "1fr" : "repeat(2, minmax(0, 1fr))",
        gap: 8,
        minWidth: 0,
      }}
    >
      {rows.map((row) => (
        <EvidenceResultRow key={`${row.label}-${row.value}`} {...row} compact={compact} />
      ))}
    </div>
  );
}

function OfficialResultTable({
  title,
  rows,
  compact,
}: {
  title: string;
  rows: Array<[string, string]>;
  compact: boolean;
}) {
  return (
    <div
      style={{
        borderRadius: compact ? 0 : 14,
        border: compact ? "0" : "1px solid rgba(37,78,119,0.12)",
        background: compact ? "transparent" : "#FFFFFF",
        overflow: "hidden",
        minWidth: 0,
      }}
    >
      <div
        style={{
          padding: compact ? "11px 0 4px" : "10px 12px",
          background: compact ? "transparent" : "linear-gradient(180deg, #F8FBFF 0%, #EEF5FC 100%)",
          color: "#07172C",
          fontSize: 12,
          fontWeight: 1000,
          textTransform: "uppercase",
          letterSpacing: 0,
        }}
      >
        {title}
      </div>
      <div style={{ padding: compact ? "0 0 4px" : "0 12px 6px" }}>
        {rows.map(([label, value]) => (
          <div key={`${title}-${label}`} style={paperDataRow(compact)}>
            <span style={readableText()}>{label}</span>
            <strong
              style={{
                ...readableText(),
                color: "#07172C",
                textAlign: compact ? "left" : "right",
                justifySelf: compact ? "start" : "end",
                maxWidth: "100%",
                fontSize: compact ? 13 : undefined,
                lineHeight: compact ? 1.28 : undefined,
              }}
            >
              {value}
            </strong>
          </div>
        ))}
      </div>
    </div>
  );
}

function DecisionFactorTable({
  rows,
  compact,
}: {
  rows: Array<[string, string]>;
  compact: boolean;
}) {
  return (
    <div
      data-gsn-public-evidence-translation-table="decision-factor-finding"
      style={{
        borderRadius: compact ? 12 : 14,
        border: "1px solid rgba(37,78,119,0.12)",
        background: "#FFFFFF",
        overflow: "hidden",
        minWidth: 0,
      }}
    >
      {rows.map(([factor, finding]) => (
        <div
          key={factor}
          style={{
            display: "grid",
            gridTemplateColumns: compact
              ? "1fr"
              : "minmax(0, 0.34fr) minmax(0, 0.66fr)",
            gap: compact ? 4 : 12,
            alignItems: "start",
            padding: compact ? "10px 11px" : "10px 12px",
            borderBottom: "1px solid rgba(216,227,238,0.62)",
            minWidth: 0,
          }}
        >
          <span
            style={{
              ...readableText(),
              color: "#526579",
              fontSize: compact ? 10.5 : 11.5,
              fontWeight: 1000,
              lineHeight: 1.18,
            }}
          >
            {factor}
          </span>
          <strong
            style={{
              ...readableText(),
              color: "#07172C",
              fontSize: compact ? 12.2 : 13,
              fontWeight: 930,
              lineHeight: 1.32,
            }}
          >
            {finding}
          </strong>
        </div>
      ))}
    </div>
  );
}
export default function TrustSlipVerifyPublicPaper({
  compact,
  validNow,
  publicValidityLabel,
  bannerDetail,
  profileImageUrl,
  holderName,
  gsnId,
  communityLabel,
  holderRole,
  phoneVerified,
  memberWitnessCount,
  membershipStrengthLabel,
  membershipRenewalStatusLabel,
  membershipValidUntil,
  nextWitnessRenewalAt,
  nextWitnessRenewalStatusLabel,
  membershipCurrentnessLabel,
  membershipCurrentnessScope,
  communityEvidenceCurrentnessLabel,
  communityEvidenceCurrentnessScope,
  memberCredentialPath,
  communityActivityCount,
  communityActivityLatestAt,
  communityActivityCategories,
  communityActivityLabel,
  activeCommunityCount,
  evidenceScopeSummary,
  evidenceScopeBoundary,
  evidenceScopeReadingScope,
  identityContext,
  relationshipEvidenceSummary,
  merchantVerifyActive,
  lastReleaseText,
  lastFullRepaymentText,
  daysSinceRepayment,
  visibleBand,
  visibleBandLabel,
  visibleBandMeaning,
  visibleEvidenceLabel,
  publicEvidencePosture,
  publicEvidencePostureMeaning,
  publicEvidencePostureBoundary,
  compactTrustLimit,
  issuedAtLabel,
  expiresAtLabel,
  resolvedCode,
  verifyPath,
  verifyUrl,
  quickTrustAnswers,
  communityRelayAvailable,
  communityPulseAvailable,
  communityConfirmationText,
  communityConfirmationRows,
  communityConfirmationOptions = [],
  selectedConfirmationCommunityId = "",
  onConfirmationCommunityChange,
  confirmationOutcome,
  confirmationResult,
  confirmationPublicPath,
  confirmationBusy,
  canRequestCommunityPulse,
  onRequestCommunityPulse,
  publicActions,
  publicOpportunityShopPath = "",
  publicIdentityUrl = "",
  publicProfilePath = "",
  publicProfessionalProfileEnabled = false,
  professionalHeadline = "",
  professionalSummary = "",
  decisionPackProfile,
  recipientAccessRecord,
  variant = "full",
}: TrustSlipVerifyPublicPaperProps) {
  const [requesterLabel, setRequesterLabel] = useState("");
  const [callbackChannel, setCallbackChannel] =
    useState<CommunityConfirmationCallbackDraft["callbackChannel"]>("none");
  const [callbackContact, setCallbackContact] = useState("");
  const [callbackConsent, setCallbackConsent] = useState(false);
  const selectableConfirmationCommunities = communityConfirmationOptions.filter((item) =>
    Boolean(firstTruthy(item.community_id, item.clan_id))
  );
  const selectedConfirmationCommunity =
    selectableConfirmationCommunities.find(
      (item) => firstTruthy(item.community_id, item.clan_id) === selectedConfirmationCommunityId
    ) || selectableConfirmationCommunities[0] || null;
  const activeMemberCount = positiveNumber(rowValue(communityConfirmationRows, "Active members"));
  const eligibleResponsePool = positiveNumber(rowValue(communityConfirmationRows, "Eligible response pool"));
  const requestLockedReason = !canRequestCommunityPulse
    ? "This paper does not have a usable TrustSlip code yet. Refresh the TrustSlip before asking for live community confirmation."
    : !communityPulseAvailable && eligibleResponsePool <= 0
      ? `GSN can see ${activeMemberCount || "the"} active member${activeMemberCount === 1 ? "" : "s"}, but no eligible responders are set up for this public check yet. A community owner must enable confirmation contacts before this button can open.`
      : !communityPulseAvailable
        ? "Community confirmation is not enabled for this paper yet. Open the community record and check the public community status first."
      : "";
  const memberWitnessLabel = firstTruthy(membershipStrengthLabel, "Not shown");
  const memberWitnessCountLabel = firstTruthy(memberWitnessCount, "0");
  const memberWitnessEvidence = `${memberWitnessLabel} (${memberWitnessCountLabel} witness${
    memberWitnessCountLabel === "1" ? "" : "es"
  })`;
  const memberWitnessRenewal = firstTruthy(membershipRenewalStatusLabel, "Not Started");
  const memberWitnessValidity = dateLabel(membershipValidUntil);
  const nextWitnessRenewal = dateLabel(nextWitnessRenewalAt);
  const nextWitnessRenewalStatus = firstTruthy(
    nextWitnessRenewalStatusLabel,
    "Not Started"
  );
  const memberWitnessCurrentness = firstTruthy(
    membershipCurrentnessLabel,
    "Witness renewal not started"
  );
  const memberWitnessCurrentnessScope = firstTruthy(
    membershipCurrentnessScope,
    "This active membership record has no current witness validity window. Ask for member witnesses, TrustSlip, or live community confirmation before a serious decision."
  );
  const communityRecordCurrentness = firstTruthy(
    communityEvidenceCurrentnessLabel,
    "Active recorded Community ID"
  );
  const communityRecordCurrentnessScope = firstTruthy(
    communityEvidenceCurrentnessScope,
    "This Community ID resolves to an active GSN community record. Parent community acknowledgement and member-level evidence still need separate current scoped evidence."
  );
  const communityActivityCountLabel = firstTruthy(communityActivityCount, "0");
  const activeCommunityCountLabel = firstTruthy(activeCommunityCount);
  const activeCommunityContexts = positiveNumber(activeCommunityCountLabel);
  const evidenceScopeSummaryText = firstTruthy(
    evidenceScopeSummary,
    activeCommunityContexts > 1
      ? `Primary anchor: ${communityLabel || "this community"}. Wider context: ${activeCommunityCountLabel} active community contexts.`
      : `Primary anchor: ${communityLabel || "this community"}. Wider context is still building.`
  );

  const evidenceScopeIsWider = firstTruthy(evidenceScopeReadingScope).toLowerCase() === "primary_plus_wider" || activeCommunityContexts > 1;
  const requestedVerificationScopeLabel = firstTruthy(
    recipientAccessRecord.scope,
    evidenceScopeIsWider ? "Primary + wider" : "Primary shown"
  );
  const requestedVerificationScopeBoundary = firstTruthy(
    decisionPackProfile.evidenceExtract.evidenceScope.boundary,
    evidenceScopeBoundary,
    "Live confirmation responses must be read as scoped community witness evidence, not as a universal judgement."
  );
  const communityActivityCategoriesLabel = Array.isArray(communityActivityCategories)
    ? communityActivityCategories.map((item) => safeText(item)).filter(Boolean).join(", ")
    : "";
  const knownAsCategoryLabel = Array.isArray(communityActivityCategories)
    ? compactListLabel(communityActivityCategories, "")
    : "";
  const communityActivityEvidence = `${firstTruthy(
    communityActivityLabel,
    "No community activity recorded yet"
  )} (${communityActivityCountLabel} event${
    communityActivityCountLabel === "1" ? "" : "s"
  })`;
  const relationshipEvidenceLabel = firstTruthy(
    relationshipEvidenceSummary?.summary_label,
    Array.isArray(relationshipEvidenceSummary?.rows)
      ? relationshipEvidenceSummary.rows[0]?.relationship_label
      : ""
  );
  const relationshipEvidenceCount = positiveNumber(
    relationshipEvidenceSummary?.evidence_count
  );
  const communityActivityLatest = dateLabel(communityActivityLatestAt);
  const witnessTone: EvidenceTone =
    memberWitnessLabel.toLowerCase().includes("not") ||
    memberWitnessCurrentness.toLowerCase().includes("not")
      ? "warning"
      : "good";
  const holderRoleLabel = firstTruthy(holderRole, "Community member");
  const communityKnownAsRows: Array<{
    icon: Gsn3DIconKey;
    label: string;
    value: string;
    note: string;
    tone: "trust" | "neutral" | "warning";
  }> = [
    {
      icon: "identity-card",
      label: "Primary community role",
      value: holderRoleLabel,
      note: `Shown inside ${communityLabel || "this community record"}.`,
      tone: holderRoleLabel.toLowerCase().includes("member") ? "neutral" : "trust",
    },
    {
      icon: "community-building",
      label: "Primary community signals",
      value:
        positiveNumber(communityActivityCountLabel) > 0
          ? `${communityActivityCountLabel} recorded event${
              communityActivityCountLabel === "1" ? "" : "s"
            }`
          : "Activity not yet shown",
      note: knownAsCategoryLabel
        ? `Categories: ${knownAsCategoryLabel}`
        : "Service or activity labels are not shown on this paper yet.",
      tone: positiveNumber(communityActivityCountLabel) > 0 ? "trust" : "warning",
    },
    {
      icon: "records-folder",
      label: "Relationship route",
      value:
        relationshipEvidenceCount > 0 && relationshipEvidenceLabel
          ? relationshipEvidenceLabel
          : "Invite relationship category not shown",
      note:
        relationshipEvidenceCount > 0
          ? "Raw inviter notes, phone numbers, addresses, and private context are not included."
          : "This paper does not yet show how the holder came through a known relationship.",
      tone: relationshipEvidenceCount > 0 ? "trust" : "neutral",
    },
    {
      icon: "certificate-seal",
      label: "Witness route",
      value: memberWitnessEvidence,
      note: memberWitnessCurrentness,
      tone: witnessTone === "good" ? "trust" : "warning",
    },
  ];
  const callbackNeedsConsent = callbackChannel !== "none" && safeText(callbackContact);
  const callbackBlocked = Boolean(callbackNeedsConsent && !callbackConsent);
  const requesterCallback = confirmationOutcome?.requester_callback || null;
  const visibleBandReading = visibleBandLabel || publicEvidencePosture || "Evidence strength";
  const decisionPackPurpose = firstTruthy(
    recipientAccessRecord.purpose,
    "General Decision Pack"
  );
  const decisionNextStep = validNow
    ? "For important decisions, request instant community confirmation before relying on this paper."
    : "Request a new TrustSlip.";
  const hasCommunityEvidence = positiveNumber(communityActivityCountLabel) > 0;
  const hasWitnessEvidence =
    positiveNumber(memberWitnessCountLabel) > 0 &&
    !memberWitnessCurrentness.toLowerCase().includes("not");
  const supportPurpose = /guarantor|guarantee|support/i.test(decisionPackPurpose);
  const tradePurpose = /trade|supplier|skilled|market/i.test(decisionPackPurpose);
  const supplierDecisionPurpose = /supplier/i.test(decisionPackPurpose);
  const employmentPurpose = !tradePurpose && /employment|work|job/i.test(decisionPackPurpose);
  const supplierRepaymentEvidence = lastFullRepaymentText && lastFullRepaymentText !== "Not shown"
    ? `A full repayment is recorded: ${lastFullRepaymentText}${daysSinceRepayment ? ` (${daysSinceRepayment} days ago)` : ""}.`
    : "No completed repayment is shown for this reading.";
  const supplierReleaseDecision = supplierDecisionPurpose
    ? {
        question: "Should I release goods before payment?",
        headline: validNow
          ? "Do not release goods before payment from this paper alone"
          : "Pause: refresh this TrustSlip before deciding",
        bottomLine: validNow
          ? "Merchant verification can help you check the buyer, but it does not protect the payment or prove the buyer will repay you."
          : "This TrustSlip is not current enough for a release-before-payment decision. Ask for a fresh record first.",
        evidence: [
          `Merchant verification status: ${merchantVerifyActive || "Not stated"}.`,
          `Last goods release shown: ${lastReleaseText || "Not shown"}.`,
          supplierRepaymentEvidence,
        ],
        missing: [
          "Confirmation that this buyer is known for this specific obligation.",
          "Evidence of completed repayment after a similar release.",
          "A clear protection or recovery plan if payment does not arrive.",
        ],
        nextStep: "Ask the relevant community or merchant witnesses the exact question, agree the amount and due date in writing, and reduce or refuse the exposure if the answer is unclear.",
      }
    : null;
  const housingPurpose = /housing|tenant|rent/i.test(decisionPackPurpose);
  const hasSupportOutcomeEvidence = decisionPackProfile.evidenceExtract.guaranteeOutcomePointers.length > 0;
  const decisionFirstAnswer = !validNow
    ? "Fresh TrustSlip needed before decision"
    : supplierDecisionPurpose
      ? "Do not release goods before payment from this paper alone"
      : supportPurpose
        ? hasWitnessEvidence && hasSupportOutcomeEvidence
          ? "Use as support evidence; confirm before guarantee"
          : "Community recognition supported; guarantee still needs confirmation"
        : employmentPurpose
          ? hasCommunityEvidence || hasWitnessEvidence
            ? "Review the recorded work evidence; this paper is not a hiring decision"
            : "Employment screening still needs confirmation"
          : housingPurpose
            ? hasCommunityEvidence || hasWitnessEvidence
              ? "Community recognition visible; housing still needs confirmation"
              : "Housing decision still needs confirmation"
            : tradePurpose
              ? "Trade evidence must be checked from public records"
              : hasCommunityEvidence || hasWitnessEvidence
                ? "Community recognition supported"
                : "Evidence still needs confirmation";
  const decisionFirstTone: "trust" | "warning" | "neutral" = !validNow
    ? "warning"
    : supplierDecisionPurpose
      ? "warning"
      : supportPurpose && (!hasWitnessEvidence || !hasSupportOutcomeEvidence)
        ? "warning"
        : hasCommunityEvidence || hasWitnessEvidence
          ? "trust"
          : "neutral";  const decisionFirstFacts: Array<{
    icon: Gsn3DIconKey;
    label: string;
    title: string;
    text: string;
    tone: "trust" | "warning" | "neutral";
  }> = [
    {
      icon: "identity-card",
      label: "Who?",
      title: holderName,
      text: gsnId ? `GSN ID: ${gsnId}` : "GSN ID not shown on this paper.",
      tone: "neutral",
    },
    {
      icon: "community-building",
      label: "What we checked",
      title: requestedVerificationScopeLabel,
      text: `${evidenceScopeSummaryText} ${requestedVerificationScopeBoundary}`,
      tone: holderRoleLabel.toLowerCase().includes("member") ? "neutral" : "trust",
    },
    {
      icon: "records-folder",
      label: "Evidence",
      title: visibleBandReading,
      text: visibleEvidenceLabel || publicEvidencePostureMeaning,
      tone: decisionFirstTone,
    },
    {
      icon: "certificate-seal",
      label: "Next step",
      title: validNow ? "Request live confirmation" : "Request new TrustSlip",
      text: validNow
        ? "Ask the community before relying on this paper."
        : "Use a fresh code before deciding.",
      tone: validNow ? "trust" : "warning",
    },
  ];
  const decisionBoundaryRows: Array<[string, string]> = [
    ["Code", resolvedCode ? "GSN code shown" : "Code not shown"],
    ["Status", publicValidityLabel],
    ["Community evidence", requestedVerificationScopeLabel],
    ["Not proof", "Guarantee, ID, or credit approval"],
    ["Final decision", "Yours"],
  ];
  const selectedConfirmationCommunityName = firstTruthy(
    selectedConfirmationCommunity?.community_name,
    communityLabel
  );
  const readerConfirmationIntro = !validNow
    ? "Start by asking the holder for a fresh TrustSlip before using this paper."
    : "Use the confirmation path that matches the decision: membership, the selected community, or the witness and activity evidence already shown here.";
  const membershipConfirmationNote = memberCredentialPath
    ? "Open the scoped member credential when the decision depends on active membership."
    : "This TrustSlip does not include a separate member credential link yet.";
  const communityConfirmationNote = requestLockedReason
    ? requestLockedReason
    : `Ask ${selectedConfirmationCommunityName || "the selected community"} for a live response before relying on this paper for important risk.`;
  const witnessEvidenceNote = hasWitnessEvidence
    ? "Read the witness currentness and community activity before deciding."
    : "Check the visible evidence gaps before asking for stronger confirmation.";
  const reviewPublicEvidence = () => {
    const target = document.getElementById("trust-slip-verify-community-known-as");
    if (!target) return;
    revealElementWithoutJump(target, {
      surface: "trust-slip-verify",
      targetId: "trust-slip-verify-community-known-as",
      reason: "reader-confirmation-choice",
    });
  };
  const decisionPackProfileSignals = decisionPackProfile.relevantSignals.slice(0, 4);
  const decisionPackProfileGaps = decisionPackProfile.gapsToCheck.slice(0, 3);
  const decisionPackProfileChecks = decisionPackProfile.recommendedChecks.slice(0, 3);
  const decisionPackEvidenceScope = decisionPackProfile.evidenceExtract.evidenceScope;
  const decisionPackEvidenceScopeRows: Array<[string, string]> = [
    [
      "Footprint",
      firstTruthy(
        decisionPackEvidenceScope.publicSummary,
        "Purpose evidence is currently anchored to the primary community plus holder-level records."
      ),
    ],
    [
      "Boundary",
      firstTruthy(
        decisionPackEvidenceScope.boundary,
        "This Decision Pack does not mean every community gives the same judgement."
      ),
    ],
  ];
  const decisionPackEvidenceCategories = decisionPackProfile.evidenceExtract.categories.slice(0, 4);
  const decisionPackDeclaredClaims = decisionPackProfile.evidenceExtract.declaredClaims.slice(0, 3);
  const decisionPackRecordPointers = decisionPackProfile.evidenceExtract.recordPointers.slice(0, 3);
  const decisionPackHousingReferencePointers = decisionPackProfile.evidenceExtract.housingReferencePointers.slice(0, 3);
  const decisionPackGuaranteeOutcomePointers = decisionPackProfile.evidenceExtract.guaranteeOutcomePointers.slice(0, 3);
  const decisionPackFulfillmentOutcomePointers = decisionPackProfile.evidenceExtract.fulfillmentOutcomePointers.slice(0, 3);
  const decisionPackCompletedWorkPointers = decisionPackProfile.evidenceExtract.completedWorkPointers.slice(0, 3);
  const decisionPackDemandRequestOutcomePointers = decisionPackProfile.evidenceExtract.demandRequestOutcomePointers.slice(0, 3);
  const decisionPackConfirmationPointers = decisionPackProfile.evidenceExtract.confirmationPointers.slice(0, 3);
  const decisionPackIssueResolutionPointers = decisionPackProfile.evidenceExtract.issueResolutionPointers.slice(0, 3);
  const decisionPackPrivateReview = decisionPackProfile.evidenceExtract.privateReviewRequired.slice(0, 3);
  const decisionPackPositiveCategories = decisionPackEvidenceCategories.filter((category) =>
    hasVisibleDecisionEvidence(category.status, category.evidenceCount)
  );
  const decisionPackVisibleDeclaredClaims = decisionPackDeclaredClaims.filter((claim) =>
    hasVisibleDecisionEvidence(claim.status, claim.evidenceCount, claim.value)
  );
  const decisionPackVisibleRecordPointers = decisionPackRecordPointers.filter((pointer) =>
    hasVisibleDecisionEvidence(pointer.status, pointer.evidenceCount, pointer.value)
  );
  const decisionPackVisibleHousingReferencePointers = decisionPackHousingReferencePointers.filter((pointer) =>
    hasVisibleDecisionEvidence(pointer.status, pointer.evidenceCount, pointer.value)
  );
  const decisionPackVisibleGuaranteeOutcomePointers = decisionPackGuaranteeOutcomePointers.filter((pointer) =>
    hasVisibleDecisionEvidence(pointer.status, pointer.evidenceCount, pointer.value)
  );
  const decisionPackVisibleFulfillmentOutcomePointers = decisionPackFulfillmentOutcomePointers.filter((pointer) =>
    hasVisibleDecisionEvidence(pointer.status, pointer.evidenceCount, pointer.value)
  );
  const decisionPackVisibleCompletedWorkPointers = decisionPackCompletedWorkPointers.filter((pointer) =>
    hasVisibleDecisionEvidence(pointer.status, pointer.evidenceCount, pointer.value)
  );
  const decisionPackVisibleDemandRequestOutcomePointers = decisionPackDemandRequestOutcomePointers.filter((pointer) =>
    hasVisibleDecisionEvidence(pointer.status, pointer.evidenceCount, pointer.value)
  );
  const decisionPackVisibleConfirmationPointers = decisionPackConfirmationPointers.filter((pointer) =>
    hasVisibleDecisionEvidence(pointer.status, pointer.evidenceCount, pointer.value)
  );
  const decisionPackVisibleIssueResolutionPointers = decisionPackIssueResolutionPointers.filter((pointer) =>
    hasVisibleDecisionEvidence(pointer.status, pointer.evidenceCount, pointer.value)
  );
  const decisionPackEvidenceRows: Array<[string, string]> = (decisionPackPositiveCategories.length
    ? decisionPackPositiveCategories.map((category): [string, string] => [
        category.label,
        `${category.evidenceCount ?? 0} public-safe record${category.evidenceCount === 1 ? "" : "s"}${
          category.evidenceSignals?.length
            ? `; signals: ${category.evidenceSignals
                .slice(0, 3)
                .map((signal) => `${signal.label}${signal.evidenceCount ? ` (${signal.evidenceCount})` : ""}`)
                .join(", ")}`
            : ""
        }${category.latestAt ? `; latest ${category.latestAt}` : ""}`,
      ])
    : [["Detailed public categories", "No detailed category records are shown here. Read the community activity meaning first, then ask for live confirmation or the full Trust Passport if the decision is high-risk."] as [string, string]]
  ).slice(0, 4);
  const decisionPackDeclaredClaimRows: Array<[string, string]> = decisionPackVisibleDeclaredClaims.map((claim): [string, string] => [
    claim.label,
    `${claim.value}${claim.evidenceCount ? ` (${claim.evidenceCount} pointer${claim.evidenceCount === 1 ? "" : "s"})` : ""}`,
  ]);
  const decisionPackRecordPointerRows: Array<[string, string]> = decisionPackVisibleRecordPointers.map((pointer): [string, string] => [
    pointer.label,
    pointer.value + (pointer.evidenceCount ? " (" + pointer.evidenceCount + " pointer" + (pointer.evidenceCount === 1 ? "" : "s") + ")" : ""),
  ]);
  const decisionPackHousingReferenceRows: Array<[string, string]> = decisionPackVisibleHousingReferencePointers.map((pointer): [string, string] => [
    pointer.label,
    pointer.value + (pointer.evidenceCount ? " (" + pointer.evidenceCount + " pointer" + (pointer.evidenceCount === 1 ? "" : "s") + ")" : ""),
  ]);
  const decisionPackGuaranteeOutcomeRows: Array<[string, string]> = decisionPackVisibleGuaranteeOutcomePointers.map((pointer): [string, string] => [
    pointer.label,
    pointer.value + (pointer.evidenceCount ? " (" + pointer.evidenceCount + " pointer" + (pointer.evidenceCount === 1 ? "" : "s") + ")" : ""),
  ]);
  const decisionPackFulfillmentOutcomeRows: Array<[string, string]> = decisionPackVisibleFulfillmentOutcomePointers.map((pointer): [string, string] => [
    pointer.label,
    pointer.value + (pointer.evidenceCount ? " (" + pointer.evidenceCount + " pointer" + (pointer.evidenceCount === 1 ? "" : "s") + ")" : ""),
  ]);
  const decisionPackCompletedWorkRows: Array<[string, string]> = decisionPackVisibleCompletedWorkPointers.map((pointer): [string, string] => [
    pointer.label,
    pointer.value + (pointer.evidenceCount ? " (" + pointer.evidenceCount + " pointer" + (pointer.evidenceCount === 1 ? "" : "s") + ")" : ""),
  ]);
  const decisionPackDemandRequestOutcomeRows: Array<[string, string]> = decisionPackVisibleDemandRequestOutcomePointers.map((pointer): [string, string] => [
    pointer.label,
    pointer.value + (pointer.evidenceCount ? " (" + pointer.evidenceCount + " pointer" + (pointer.evidenceCount === 1 ? "" : "s") + ")" : ""),
  ]);
  const decisionPackConfirmationPointerRows: Array<[string, string]> = decisionPackVisibleConfirmationPointers.map((pointer): [string, string] => [
    pointer.label,
    pointer.value + (pointer.evidenceCount ? " (" + pointer.evidenceCount + " pointer" + (pointer.evidenceCount === 1 ? "" : "s") + ")" : ""),
  ]);
  const decisionPackIssueResolutionRows: Array<[string, string]> = decisionPackVisibleIssueResolutionPointers.map((pointer): [string, string] => [
    pointer.label,
    pointer.value + (pointer.evidenceCount ? " (" + pointer.evidenceCount + " pointer" + (pointer.evidenceCount === 1 ? "" : "s") + ")" : ""),
  ]);
  const decisionPackPrivateReviewRows: Array<[string, string]> = decisionPackPrivateReview.map(
    (category): [string, string] => [category.label, category.decisionUse]
  );
  const tradeEvidenceReading = buildTradeEvidenceReading({
    validNow,
    extractAvailable: decisionPackProfile.evidenceExtract.available !== false,
    categories: decisionPackEvidenceCategories,
    declaredClaims: decisionPackDeclaredClaims,
    fulfillmentOutcomePointers: decisionPackFulfillmentOutcomePointers,
    completedWorkPointers: decisionPackCompletedWorkPointers,
    confirmationPointers: decisionPackConfirmationPointers,
    issueResolutionPointers: decisionPackIssueResolutionPointers,
  });
  const communityConnectionFinding =
    communityLabel && communityLabel !== "Not stated"
      ? `Supported: active community record in ${communityLabel}.`
      : "Missing: community anchor not shown.";
  const evidenceVolumeFinding = positiveNumber(communityActivityCountLabel)
    ? `Supported: ${communityActivityCountLabel} recorded community activit${
        communityActivityCountLabel === "1" ? "y" : "ies"
      }${knownAsCategoryLabel ? ` across ${knownAsCategoryLabel}` : ""}.`
    : "Missing: recorded community activity is not visible on this paper.";
  const roleFinding = holderRoleLabel && holderRoleLabel !== "Community member"
    ? `Recorded role: ${holderRoleLabel}. Confirm the role, period, and source before relying on it.`
    : "Only a community-member role is shown; no specific work role is recorded here.";
  const activityCountNumber = positiveNumber(communityActivityCountLabel);
  const activityCategoryReading = knownAsCategoryLabel || "general community activity";
  const communityActivityMeaningLead = activityCountNumber > 0
    ? "Recorded activity: " + holderName + " has " + communityActivityCountLabel + " event" + (communityActivityCountLabel === "1" ? "" : "s") + " inside " + (communityLabel || "the community") + (knownAsCategoryLabel ? " across " + activityCategoryReading : "") + (communityActivityLatest ? "; latest recorded " + communityActivityLatest : "") + ". This is a platform record, not proof of dependability or work quality."
    : "This public TrustSlip does not show a recorded activity event for this reading. That is not a negative judgement.";
  const decisionPackRecordedEvidenceRows: Array<[string, string]> = decisionPackPositiveCategories
    .flatMap((category) => (category.evidenceRecords || []).map((record) => [
      record.fact,
      record.source + "; " + record.scope + (record.recordedAt ? "; recorded " + record.recordedAt : "") + ". State: " + record.state + ".",
    ] as [string, string]))
    .slice(0, 5);
  const visibleEvidenceAreaCount = decisionPackRecordedEvidenceRows.length +
    decisionPackVisibleCompletedWorkPointers.length +
    decisionPackVisibleConfirmationPointers.length;
  const purposeEvidenceExists = visibleEvidenceAreaCount > 0;
  const latestRelevantEvidenceDate = firstTruthy(
    ...decisionPackPositiveCategories.map((category) => category.latestAt),
    communityActivityLatest
  );
  const purposeSignalText = purposeEvidenceExists
    ? decisionPackRecordedEvidenceRows[0]?.[0]
      ? "Recorded fact: " + decisionPackRecordedEvidenceRows[0][0] + "."
      : String(visibleEvidenceAreaCount) + " purpose-relevant record pointer" + (visibleEvidenceAreaCount === 1 ? "" : "s") + " is shown; inspect its source and scope before relying on it."
    : activityCountNumber > 0
      ? "Recorded activity: " + communityActivityCountLabel + " event" + (communityActivityCountLabel === "1" ? "" : "s") + (knownAsCategoryLabel ? " across " + activityCategoryReading : "") + "."
      : "No purpose-specific public-safe evidence is visible in this Decision Pack yet.";
  const decisionPackDetailTables: Array<{ title: string; rows: Array<[string, string]> }> = [
    { title: "Evidence categories", rows: decisionPackEvidenceRows },
    { title: "Declared work/service claim", rows: decisionPackDeclaredClaimRows },
    { title: "Connected record pointers", rows: decisionPackRecordPointerRows },
    { title: "Housing conduct readiness", rows: decisionPackHousingReferenceRows },
    { title: "Guarantee/support outcomes", rows: decisionPackGuaranteeOutcomeRows },
    { title: "Fulfilment/correction outcomes", rows: decisionPackFulfillmentOutcomeRows },
    { title: "Completed work/customer confirmation", rows: decisionPackCompletedWorkRows },
    { title: "DemandBox request outcomes", rows: decisionPackDemandRequestOutcomeRows },
    { title: "Community witness outcomes", rows: decisionPackConfirmationPointerRows },
    { title: "Issue resolution pointers", rows: decisionPackIssueResolutionRows },
  ].filter((table) => table.rows.length > 0);
  const decisionEvidenceBoundarySummary =
    "Public-safe evidence only: no raw TrustEvents, private notes, contacts, payment records, addresses, allegations, or full Trust Passport.";
  const relevantSupportFinding = supportPurpose
    ? hasSupportOutcomeEvidence
      ? "Visible: " + (decisionPackGuaranteeOutcomeRows[0]?.[1] || "support outcome pointer found") + "."
      : "Missing: repayment or support outcome evidence is not yet available here."
    : tradePurpose
      ? tradeEvidenceReading.evidenceStatement
      : visibleEvidenceAreaCount > 0
        ? decisionPackRecordedEvidenceRows[0]?.[0]
          ? "Recorded: " + decisionPackRecordedEvidenceRows[0][0] + "."
          : "Visible: " + visibleEvidenceAreaCount + " purpose-relevant record pointer" + (visibleEvidenceAreaCount === 1 ? "" : "s") + "."
        : activityCountNumber > 0
          ? "Visible: community activity meaning is the main public evidence; detailed category records are not shown here."
          : "Missing: purpose-specific evidence still needs confirmation.";
  const witnessCurrentnessFinding = hasWitnessEvidence
    ? `Visible: ${memberWitnessCurrentness}.`
    : positiveNumber(memberWitnessCountLabel) > 0
      ? "Warning: witnesses exist, but current confirmation still needs checking."
      : "Missing: no current member witness confirmation is visible.";
  const liveConfirmationFinding = communityRelayAvailable || communityPulseAvailable
    ? "Available: request live community confirmation before high-risk decisions."
    : "Missing: live community confirmation is not available from this paper yet.";
  const recommendedActionFinding = !validNow
    ? "Request a fresh TrustSlip before deciding."
    : supportPurpose
      ? "Request live community confirmation before any guarantor or support decision."
      : tradePurpose
        ? tradeEvidenceReading.nextCheck
        : "For low-risk decisions this may be enough; for important decisions, request live confirmation.";
  const purposeSpecificPointerRows: Array<[string, string]> = (
    supportPurpose
      ? [
          ...decisionPackGuaranteeOutcomeRows,
          ...decisionPackEvidenceRows,
        ]
      : housingPurpose
        ? [
            ...decisionPackHousingReferenceRows,
            ...decisionPackEvidenceRows,
            ...decisionPackRecordPointerRows,
            ...decisionPackIssueResolutionRows,
          ]
        : employmentPurpose
          ? [
              ...decisionPackRecordedEvidenceRows,
              ...decisionPackCompletedWorkRows,
              ...decisionPackConfirmationPointerRows,
            ]
          : tradePurpose
            ? [
                ...decisionPackFulfillmentOutcomeRows,
                ...decisionPackEvidenceRows,
                ...decisionPackCompletedWorkRows,
                ...decisionPackDeclaredClaimRows,
                ...decisionPackConfirmationPointerRows,
                ...decisionPackIssueResolutionRows,
              ]
            : [
                ...decisionPackConfirmationPointerRows,
                ...decisionPackEvidenceRows,
                ...decisionPackRecordPointerRows,
              ]
  )
    .filter(([, value]) => hasMeaningfulDecisionValue(value))
    .slice(0, 3);
  const visibleSnapshotEvidenceRows: Array<[string, string]> = [];
  if (purposeSpecificPointerRows.length) {
    purposeSpecificPointerRows.forEach(([label, value]) => {
      visibleSnapshotEvidenceRows.push([`Visible: ${label}`, value]);
    });
  } else {
    visibleSnapshotEvidenceRows.push(["Visible public-safe evidence", relevantSupportFinding]);
  }
  const publicDecisionEvidenceSnapshotRows: Array<[string, string]> = [
    ["Question", supplierReleaseDecision?.question || firstTruthy(decisionPackProfile.recipientQuestion, decisionPackPurpose)] as [string, string],
  ];
  if (supplierReleaseDecision) {
    publicDecisionEvidenceSnapshotRows.push(["Decision", supplierReleaseDecision.bottomLine]);
    publicDecisionEvidenceSnapshotRows.push(["Still missing", supplierReleaseDecision.missing.join(" ")]);
    publicDecisionEvidenceSnapshotRows.push(["First safe next step", supplierReleaseDecision.nextStep]);
  } else if (tradePurpose) {
    tradeEvidenceReading.snapshotRows.forEach((row) => {
      if (publicDecisionEvidenceSnapshotRows.length < 4) publicDecisionEvidenceSnapshotRows.push(row);
    });
    publicDecisionEvidenceSnapshotRows.push(["First safe next step", tradeEvidenceReading.nextCheck]);
  } else {
    visibleSnapshotEvidenceRows.forEach((row) => {
      if (publicDecisionEvidenceSnapshotRows.length < 4) {
        publicDecisionEvidenceSnapshotRows.push(row);
      }
    });
    publicDecisionEvidenceSnapshotRows.push([
      "Still missing",
      firstTruthy(
        decisionPackProfileGaps[0]?.nextStep,
        witnessCurrentnessFinding,
        "Ask for live confirmation or the fuller Trust Passport before relying."
      ),
    ]);
    publicDecisionEvidenceSnapshotRows.push(["First safe next step", recommendedActionFinding]);
  }
  const publicDecisionEvidenceSnapshotDisplayRows = compact
    ? publicDecisionEvidenceSnapshotRows.filter(([label], index) =>
        index === 0 ||
        index === 1 ||
        label === "First safe next step"
      )
    : publicDecisionEvidenceSnapshotRows;
  const decisionPackDefinition = findDecisionPack(decisionPackPurpose) || DEFAULT_DECISION_PACK;
  const purposeDecisionReading = buildDecisionPackDecisionReading(decisionPackDefinition, {
    holderName,
    communityName: communityLabel,
    verificationScopeLabel: requestedVerificationScopeLabel,
    currentVisibleEvidence: visibleBandReading,
    activityEvidence: communityActivityMeaningLead,
    witnessEvidence: witnessCurrentnessFinding,
    validNow,
  });
  const decisionDisplayAnswer = supplierReleaseDecision?.headline || (tradePurpose ? tradeEvidenceReading.headline : purposeDecisionReading.headline || decisionFirstAnswer);
  const decisionReasonLine = supplierReleaseDecision?.bottomLine || (tradePurpose ? tradeEvidenceReading.summary : purposeDecisionReading.conclusion);
  const certificateDecisionAnswer = encouragingCertificateHeadline(
    decisionDisplayAnswer,
    validNow ? "Community evidence available" : "TrustSlip update needed"
  );
  const certificateSupportLine = validNow
    ? purposeEvidenceExists
      ? "Purpose-relevant community evidence is recorded in this TrustSlip."
      : "This TrustSlip shows the community evidence currently available."
    : "Refresh this TrustSlip to see the latest recorded community evidence.";
  const certificateScopeLine = `Community evidence recorded for ${decisionPackPurpose} in ${communityLabel}.`;
  const publicRecordSectionGroup = compact
    ? "trustslip-certificate-record-sections"
    : undefined;
  const purposeEvidenceLeadRows: Array<[string, string]> = (
    purposeSpecificPointerRows.length
      ? purposeSpecificPointerRows
      : decisionPackEvidenceRows
  )
    .filter(([, value]) => hasMeaningfulDecisionValue(value))
    .slice(0, 3);
  const relevantEvidenceRows: Array<[string, string]> = [
    ["Purpose", decisionPackPurpose] as [string, string],
    ["Question", supplierReleaseDecision?.question || firstTruthy(decisionPackProfile.recipientQuestion, decisionPackPurpose)] as [string, string],
    ["Relevant evidence", purposeSignalText] as [string, string],
    ...(purposeEvidenceExists
      ? purposeEvidenceLeadRows.map(([label, value]): [string, string] => [label, value])
      : []),
    ...(purposeEvidenceExists
      ? []
      : [["Honest empty state", "Ask for live community confirmation or the fuller Trust Passport before relying on this point."] as [string, string]]),
  ].slice(0, 6);
  const primaryRelevantEvidenceRows: Array<[string, string]> = purposeEvidenceLeadRows.length
    ? purposeEvidenceLeadRows
    : [["Evidence state", purposeSignalText]];
  const sourceFamilyRows: Array<[string, string]> = [
    ["Primary source", purposeEvidenceExists ? "Purpose-filtered public-safe Decision Pack evidence." : "No purpose-filtered evidence shown yet."],
    ["Evidence scope", firstTruthy(decisionPackEvidenceScope.publicSummary, evidenceScopeSummaryText)],
    ["Latest relevant date", latestRelevantEvidenceDate || "No latest public evidence date is shown yet."],
    ["Currentness", `${publicValidityLabel}. Expires: ${expiresAtLabel || "not shown"}.`],
    ["Correction status", validNow ? "No stale, expired, or superseded state is shown for this paper." : firstTruthy(bannerDetail, publicValidityLabel)],
  ];
  const suggestionRows: Array<[string, string]> = supplierReleaseDecision
    ? [
        ["Release-before-payment decision", supplierReleaseDecision.bottomLine],
        ["Evidence visible", supplierReleaseDecision.evidence.join(" ")],
        ["Still missing", supplierReleaseDecision.missing.join(" ")],
        ["Next safe step", supplierReleaseDecision.nextStep],
      ]
    : [
        ["Reading", decisionReasonLine],
        ["What it supports", purposeEvidenceExists ? relevantSupportFinding : "This pack needs live confirmation or fuller evidence before the recipient relies."],
        ["Boundary", firstTruthy(decisionPackProfile.boundaryNote, "Evidence for judgement only; the recipient still decides.")],
      ];
  const nextCheckRows: Array<[string, string]> = supplierReleaseDecision
    ? [
        ["Next check", supplierReleaseDecision.nextStep],
        ["Still missing", supplierReleaseDecision.missing.join(" ")],
        ["Release boundary", "This public TrustSlip is evidence for judgement, not permission to release goods before payment."],
      ]
    : [
        ["Next check", recommendedActionFinding],
        ["Live confirmation", liveConfirmationFinding],
        ["If evidence is thin", "Ask for the fuller Trust Passport or direct community confirmation before relying."],
      ];
  const limitationRows: Array<[string, string]> = [
    ["Public-safe only", "Raw TrustEvents, private notes, contacts, payment records, addresses, and full Trust Passport pages are not exposed."],
    ["Private review", decisionPackPrivateReviewRows.length ? `${decisionPackPrivateReviewRows.length} sensitive evidence categor${decisionPackPrivateReviewRows.length === 1 ? "y" : "ies"} require Trust Passport or live confirmation.` : "No sensitive private-review category is listed for this public view."],
    ["Boundary", "Evidence, not approval. Not a guarantee, government ID, credit approval, licence, work check, or payment instruction."],
  ];
  const decisionBecauseRows: Array<[string, string]> = purposeDecisionReading.because
    .slice(0, compact ? 3 : 5)
    .map((reason, index): [string, string] => [`Reason ${index + 1}`, reason]);
  const decisionTranslationRows: Array<[string, string]> = [
    ...decisionBecauseRows,
    ["Active Community ID", communityConnectionFinding],
    ["Recorded activity", evidenceVolumeFinding],
    ["Community role", roleFinding],
    [supportPurpose ? "Repayment/support evidence" : "Purpose evidence", relevantSupportFinding],
    ["Current witnesses", witnessCurrentnessFinding],
    ["Live confirmation", liveConfirmationFinding],
    ["Next check", recommendedActionFinding],
  ];
  const quickDecisionFacts = [
    ...decisionFirstFacts,
    {
      icon: "community-building" as Gsn3DIconKey,
      label: "Communities",
      title: activeCommunityCountLabel ? `${activeCommunityCountLabel} active` : "Not shown",
      text: evidenceScopeIsWider ? "Wider community context is included." : "Primary community evidence is shown.",
      tone: evidenceScopeIsWider || activeCommunityCountLabel ? "trust" as const : "neutral" as const,
    },
    {
      icon: "trust-shield" as Gsn3DIconKey,
      label: "Next check",
      title: validNow
        ? supplierReleaseDecision
          ? "Confirm before release"
          : supportPurpose
            ? "Live confirmation required"
            : tradePurpose
              ? tradeEvidenceReading.quickTitle
              : "Use with caution"
        : "Fresh TrustSlip required",
      text: supplierReleaseDecision?.nextStep || recommendedActionFinding,
      tone: supplierReleaseDecision ? "warning" as const : tradePurpose ? tradeEvidenceReading.tone : validNow && !supportPurpose ? "trust" as const : "warning" as const,
    },
  ];
  const trustSlipPattern = buildTrustSlipEvidencePatternStack({
    holderName,
    validNow,
    communityActivityCount: communityActivityCountLabel,
    communityActivityCategories: communityActivityCategoriesLabel,
    communityActivityLabel,
    memberWitnessCount: memberWitnessCountLabel,
    memberWitnessEvidence,
    currentnessText: memberWitnessCurrentness,
    consistencyStatus: visibleBandReading,
    purposeEvidenceExists,
    purposeSignalText,
    enterpriseMeaning: tradePurpose
      ? tradeEvidenceReading.evidenceStatement
      : "Shop, market, DemandBox, Spotlight, Market Wisdom, or purpose-specific public-safe evidence should be read as effort evidence where recorded.",
    decisionEvidenceCategories: decisionPackProfile.evidenceExtract.categories,
    relevantSupportFinding,
    hasSupportOutcomeEvidence,
    hasFulfillmentOutcomeEvidence: Boolean(decisionPackVisibleFulfillmentOutcomePointers.length),
    hasCompletedWorkEvidence: Boolean(decisionPackVisibleCompletedWorkPointers.length),
    nextStep: recommendedActionFinding,
  });

  const decisionMeaningGroups = [
    {
      title: "Strong",
      tone: "trust" as const,
      items: [
        communityLabel && communityLabel !== "Not stated" ? "Identity recognised" : "Identity still needs a clearer community anchor",
        communityLabel && communityLabel !== "Not stated" ? "Community recognised" : "Community not clearly shown",
        purposeEvidenceExists ? "Purpose evidence visible" : activityCountNumber > 0 ? "Activity recorded consistently" : "Evidence still needs confirmation",
      ],
    },
    {
      title: "Missing",
      tone: "warning" as const,
      items: [
        hasWitnessEvidence ? "Current witness evidence visible" : "Current witnesses",
        supportPurpose && !hasSupportOutcomeEvidence ? "Support or repayment follow-through" : "Purpose-specific confirmation",
        "High-risk independent confirmation",
      ],
    },
    {
      title: "Therefore",
      tone: decisionFirstTone === "trust" ? "trust" as const : "warning" as const,
      items: [
        tradePurpose
          ? "Evidence for judgement only"
          : supportPurpose
            ? "Suitable for community recognition"
            : "Suitable for low-risk decisions",
        tradePurpose ? "Use Trade-specific confirmation before relying" : "Use live confirmation before high-risk decisions",
        "Final decision remains yours",
      ],
    },
  ];
  const decisionPackGapRows: Array<[string, string]> = (decisionPackProfileGaps.length
    ? decisionPackProfileGaps.map((gap): [string, string] => [gap.label, gap.nextStep])
    : [["No major gap shown", "Still match the evidence to your own decision risk."] as [string, string]]
  ).slice(0, 3);
  const decisionPackCheckRows: Array<[string, string]> = (decisionPackProfileChecks.length
    ? decisionPackProfileChecks.map((check, index): [string, string] => [`Check ${index + 1}`, check])
    : [["Live confirmation", decisionNextStep] as [string, string]]
  ).slice(0, 3);
  const liveConfirmationRouteRows: Array<[string, string]> = [
    [
      "Decision question",
      firstTruthy(
        decisionPackProfile.communityConfirmationPrompt.question,
        "Can current community witnesses confirm what they know about this member?"
      ),
    ],
    [
      "Who answers",
      firstTruthy(
        decisionPackProfile.communityConfirmationPrompt.responders,
        "Community admins, sponsors, nominated contacts, or current member witnesses allowed by the community policy."
      ),
    ],
    [
      "What counts",
      firstTruthy(
        decisionPackProfile.communityConfirmationPrompt.countsAs,
        "Aggregate community witness evidence about what the community genuinely knows."
      ),
    ],
    [
      "If there is concern",
      firstTruthy(
        decisionPackProfile.communityConfirmationPrompt.escalation,
        "Caution, dispute, or unable-to-confirm answers go to review or further evidence, not automatic judgement."
      ),
    ],
    [
      "Boundary",
      firstTruthy(
        decisionPackProfile.communityConfirmationPrompt.boundary,
        "Responses are community witness evidence only; they are not licences, guarantees, approvals, or final decisions."
      ),
    ],
  ];
  const isLite = variant === "lite";
  const isCard = variant === "card";
  const isProfile = variant === "profile";
  const recordFingerprint = referenceFingerprint(
    resolvedCode,
    verifyPath,
    publicValidityLabel,
    holderName,
    gsnId,
    communityLabel,
    visibleBand,
    publicEvidencePosture,
    issuedAtLabel,
    expiresAtLabel
  );
  const trustSlipConfidenceRibbonItems: TrustDocumentRibbonItem[] = [
    {
      label: "Paper status",
      value: publicValidityLabel,
      tone: validNow ? "good" : "warn",
    },
    {
      label: "Can this be checked?",
      value: resolvedCode && verifyPath ? "Public code resolved" : "Limited",
      tone: resolvedCode && verifyPath ? "good" : "warn",
    },
    {
      label: "Evidence source",
      value: "Scoped evidence",
      tone: "info",
      detail: "Private passport stays protected.",
    },
    {
      label: "Check path",
      value: verifyUrl ? "Available" : "Unavailable",
      tone: verifyUrl ? "good" : "warn",
    },
    {
      label: "Use before",
      value: expiresAtLabel || "Not shown",
      tone: expiresAtLabel ? "info" : "warn",
    },
  ];
  const trustSlipSecurityItems: TrustDocumentPanelItem[] = [
    {
      title: "Public code check",
      detail: resolvedCode
        ? `This paper is tied to public TrustSlip code ${resolvedCode}.`
        : "This paper does not have a usable public TrustSlip code yet.",
      tone: resolvedCode ? "good" : "warn",
    },
    {
      title: "Record reference",
      detail:
        "This reference is made from the visible TrustSlip fields. Use it to match this paper with its GSN record; it is not legal proof or payment approval.",
      tone: "info",
    },
    {
      title: "QR verification",
      detail: verifyUrl
        ? "The QR opens this public TrustSlip verification path."
        : "No public QR verification path is available for this paper yet.",
      tone: verifyUrl ? "good" : "warn",
    },
    {
      title: "Issued and expiry window",
      detail: `Issued: ${issuedAtLabel || "Not shown"}. Expires: ${
        expiresAtLabel || "Not shown"
      }.`,
      tone: issuedAtLabel || expiresAtLabel ? "info" : "warn",
    },
    {
      title: "Private passport boundary",
      detail:
        "The paper shows public TrustSlip evidence only; the holder's private Trust Passport remains protected.",
      tone: "good",
    },
  ];
  const trustSlipConfirmsList = [
    "Public TrustSlip code status",
    "Visible evidence strength and what the paper cannot prove",
    "Displayed holder and GSN ID from this paper",
    "Primary community label shown on this TrustSlip, with wider context only when active community count or consistency evidence is present",
    "Verification path and QR destination when available",
  ];
  const trustSlipDoesNotConfirmList = [
    "Legal identity or government registration",
    "The holder's private Trust Passport contents",
    "Payment, credit, escrow, release, or delivery approval",
    "Every community member, shop, transaction, or dispute",
    "Future behaviour or guaranteed performance",
  ];
  if (isProfile) {
    if (!publicProfessionalProfileEnabled || !professionalHeadline) {
      return (
        <section
          data-gsn-public-professional-profile="not-published"
          style={{
            maxWidth: compact ? 430 : 520,
            margin: compact ? "12px auto 24px" : "28px auto 42px",
            borderRadius: compact ? 24 : 30,
            border: "1px solid rgba(214,170,69,0.30)",
            background: "#FFFFFF",
            boxShadow: "0 18px 42px rgba(7,23,44,0.14)",
            padding: compact ? 18 : 24,
            display: "grid",
            gap: 14,
          }}
        >
          <div style={{ color: "#9B6A12", fontSize: 11, fontWeight: 1000, textTransform: "uppercase" }}>
            Public professional profile
          </div>
          <h1 style={{ margin: 0, color: "#07172C", fontSize: compact ? 24 : 30, lineHeight: 1.08 }}>
            No public profile published
          </h1>
          <p style={{ margin: 0, color: "#526579", fontSize: compact ? 13.5 : 15, fontWeight: 760, lineHeight: 1.5 }}>
            This member has not chosen to publish professional details from this GSN ID.
          </p>
        </section>
      );
    }
    return (
      <section
        data-gsn-public-professional-profile="minimal"
        style={{
          maxWidth: compact ? 430 : 540,
          margin: compact ? "8px auto 24px" : "24px auto 42px",
          borderRadius: compact ? 24 : 30,
          border: "1px solid rgba(214,170,69,0.34)",
          background: "linear-gradient(180deg, #061827 0%, #0A2B48 36%, #FFFFFF 36.1%, #F8FBFF 100%)",
          boxShadow: compact ? "0 14px 30px rgba(7,23,44,0.14)" : "0 22px 54px rgba(7,23,44,0.18)",
          overflow: "hidden",
        }}
      >
        <div style={{ padding: compact ? 18 : 24, display: "grid", gap: compact ? 14 : 18 }}>
          <div style={{ display: "grid", gridTemplateColumns: compact ? "82px minmax(0, 1fr)" : "108px minmax(0, 1fr)", gap: 16, alignItems: "center" }}>
            <div
              style={{
                width: compact ? 82 : 108,
                height: compact ? 82 : 108,
                borderRadius: compact ? 20 : 26,
                overflow: "hidden",
                border: "2px solid rgba(242,199,102,0.74)",
                background: "#12314D",
                color: "#FFFFFF",
                display: "grid",
                placeItems: "center",
                fontSize: compact ? 24 : 32,
                fontWeight: 1000,
              }}
            >
              {profileImageUrl ? (
                <img
                  src={profileImageUrl}
                  alt={`${holderName} public professional profile`}
                  style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center 16%" }}
                />
              ) : (
                holderName.slice(0, 2).toUpperCase()
              )}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ color: "#F2C766", fontSize: 10.5, fontWeight: 1000, textTransform: "uppercase" }}>
                Public professional profile
              </div>
              <h1 style={{ margin: "5px 0 0", color: "#FFFFFF", fontSize: compact ? 25 : 34, lineHeight: 1.04, overflowWrap: "break-word" }}>
                {holderName}
              </h1>
              <div style={{ marginTop: 6, color: "#DCE9F5", fontSize: compact ? 12 : 13.5, fontWeight: 850, overflowWrap: "anywhere" }}>
                {gsnId}
              </div>
            </div>
          </div>

          <div style={{ borderRadius: 18, background: "#FFFFFF", border: "1px solid rgba(37,78,119,0.12)", padding: compact ? 14 : 18 }}>
            <div style={{ color: "#07172C", fontSize: compact ? 19 : 23, fontWeight: 1000, lineHeight: 1.2 }}>
              {professionalHeadline}
            </div>
            {professionalSummary ? (
              <p style={{ margin: "9px 0 0", color: "#526579", fontSize: compact ? 13.5 : 15, fontWeight: 760, lineHeight: 1.5 }}>
                {professionalSummary}
              </p>
            ) : null}
          </div>

          <div style={{ color: "#617085", fontSize: compact ? 10.5 : 12, fontWeight: 850, lineHeight: 1.35 }}>
            Only details this member chose to publish are shown. Phone, email, named communities, private evidence, and exact location stay hidden.
          </div>
        </div>
      </section>
    );
  }
  if (isCard) {
    const normalizedGsnId = safeText(gsnId).replace(/[^A-Za-z0-9]/g, "");
    const cardSerial = normalizedGsnId
      ? `GSN-ID-${normalizedGsnId.slice(-8)}`
      : "GSN-ID-PUBLIC";
    const publicVerifyUrl = publicIdentityUrl ||
      (verifyUrl ? `${verifyUrl.replace(/\/+$/, "")}/card` : "");
    const publicVerifyDisplay = publicVerifyUrl
      ? publicVerifyUrl.replace(/^https?:\/\//i, "")
      : verifyPath || "Live card link not available";
    const linkedCommunityFootprint = activeCommunityContexts > 0
      ? "Linked privately"
      : "Not shown";
    const phoneEvidence = identityEvidenceLabel({
      verified: firstKnownBoolean(identityContext?.phone_verified, phoneVerified),
      recorded: firstKnownBoolean(identityContext?.phone_recorded, identityContext?.phone_verified, phoneVerified),
    });
    const photoEvidence = identityEvidenceLabel({
      verified: firstKnownBoolean(identityContext?.photo_verified),
      recorded: firstKnownBoolean(identityContext?.photo_recorded),
      shown: Boolean(profileImageUrl),
      shownLabel: "Shown",
    });
    const idEvidence = identityEvidenceLabel({
      verified: firstKnownBoolean(identityContext?.official_id_verified, identityContext?.passport_verified),
      recorded: firstKnownBoolean(
        identityContext?.official_id_recorded,
        identityContext?.passport_recorded,
        identityContext?.driver_licence_recorded
      ),
    });
    const bankEvidence = identityEvidenceLabel({
      verified: firstKnownBoolean(identityContext?.bank_verified, identityContext?.bank_details_verified),
      recorded: firstKnownBoolean(identityContext?.bank_details_recorded, identityContext?.wallet_recorded),
    });
    const publicCardRows: Array<{ label: string; value: string; icon: Gsn3DIconKey; good: boolean }> = [
      { label: "Status", value: validNow ? "Valid" : publicValidityLabel, icon: "trust-shield", good: validNow },
      { label: "Phone", value: phoneEvidence, icon: "phone-contact", good: phoneEvidence !== "Not shown" },
      { label: "ID document", value: idEvidence, icon: "certificate-seal", good: idEvidence !== "Not shown" },
      { label: "Photo", value: photoEvidence, icon: "identity-card", good: photoEvidence !== "Not shown" },
      { label: "Bank / wallet", value: bankEvidence, icon: "finance-bank-building", good: bankEvidence !== "Not shown" },
      {
        label: "Linked communities",
        value: linkedCommunityFootprint,
        icon: "public-globe",
        good: activeCommunityContexts > 0,
      },
    ];
    const publicOpportunityActions: IdentityOpportunityAction[] = [
      ...(resolvedCode
        ? [
            {
              key: "trust-slip",
              label: "Check this TrustSlip",
              to: `/t/${encodeURIComponent(resolvedCode)}/lite`,
              debugId: "trust-slip-verify.card.opportunity.trust-slip",
              icon: "trust-shield" as const,
              kind: "primary" as const,
            },
          ]
        : []),
      ...(publicOpportunityShopPath
        ? [
            {
              key: "public-shop",
              label: "Owner services & products",
              to: publicOpportunityShopPath,
              debugId: "trust-slip-verify.card.opportunity.public-shop",
              icon: "shop-storefront" as const,
            },
          ]
        : []),
      ...(publicProfilePath
        ? [
            {
              key: "public-profile",
              label: publicOpportunityShopPath ? "GSN owner profile" : "Public GSN profile",
              to: publicProfilePath,
              debugId: "trust-slip-verify.card.opportunity.public-profile",
              icon: "identity-card" as const,
            },
          ]
        : []),
      {
        key: "gsn-website",
        label: "GSN website",
        to: GSN_PUBLIC_WEBSITE_URL,
        debugId: "trust-slip-verify.card.opportunity.gsn-website",
        icon: "public-globe" as const,
      },
      ...GSN_PUBLIC_SOCIAL_ACTIONS,
    ];

    return (
      <section
        data-gsn-public-identity-card-only="true"
        className="print-trust-document"
        style={{
          maxWidth: compact ? 430 : 520,
          margin: compact ? "8px auto 18px" : "24px auto 42px",
          borderRadius: compact ? 24 : 30,
          overflow: "hidden",
          background: "linear-gradient(180deg, #061827 0%, #08233A 44%, #F8FBFF 44.1%, #FFFFFF 100%)",
          border: "1px solid rgba(214,170,69,0.32)",
          boxShadow: compact ? "0 14px 30px rgba(7,23,44,0.14)" : "0 22px 54px rgba(7,23,44,0.18)",
          position: "relative",
        }}
      >
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            overflow: "hidden",
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              position: "absolute",
              top: compact ? 124 : 150,
              left: "50%",
              transform: "translateX(-50%) rotate(-8deg)",
              color: "rgba(255,255,255,0.07)",
              fontSize: compact ? 120 : 156,
              fontWeight: 1000,
              lineHeight: 0.8,
              letterSpacing: 0,
              whiteSpace: "nowrap",
            }}
          >
            GSN
          </div>
        </div>

        <div
          style={{
            position: "relative",
            zIndex: 1,
            padding: compact ? 14 : 20,
            display: "grid",
            gridTemplateColumns: compact ? "92px minmax(0, 1fr)" : "124px minmax(0, 1fr)",
            gap: compact ? 12 : 18,
            alignItems: "center",
            color: "#FFFFFF",
          }}
        >
          <div
            style={{
              width: compact ? 92 : 124,
              height: compact ? 92 : 124,
              borderRadius: compact ? 22 : 30,
              overflow: "hidden",
              background: "#12314D",
              border: "2px solid rgba(242,199,102,0.72)",
              display: "grid",
              placeItems: "center",
              color: "#FFFFFF",
              fontSize: compact ? 28 : 36,
              fontWeight: 1000,
            }}
          >
            {profileImageUrl ? (
              <img
                src={profileImageUrl}
                alt={`${holderName} public GSN identity`}
                style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center 16%" }}
              />
            ) : (
              holderName.slice(0, 2).toUpperCase()
            )}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ color: "#F2C766", fontSize: 10, fontWeight: 1000, textTransform: "uppercase" }}>
              Global Support Network
            </div>
            <div style={{ marginTop: 4, color: "#FFFFFF", fontSize: compact ? 24 : 32, fontWeight: 1000, lineHeight: 1.02, overflowWrap: "break-word" }}>
              {holderName}
            </div>
            <div style={{ marginTop: 7, color: "rgba(248,251,255,0.88)", fontSize: compact ? 12 : 14, fontWeight: 900, lineHeight: 1.28, overflowWrap: "anywhere" }}>
              GSN ID: {gsnId || "Not shown"}
            </div>
          </div>
        </div>

        <div style={{ position: "relative", zIndex: 1, padding: compact ? "8px 14px 16px" : "10px 20px 22px", display: "grid", gap: compact ? 9 : 12 }}>
          <div
            style={{
              borderRadius: 18,
              border: "1px solid rgba(214,170,69,0.32)",
              background: "linear-gradient(135deg, rgba(255,251,239,0.98) 0%, #FFFFFF 62%, rgba(234,243,255,0.94) 100%)",
              padding: compact ? 10 : 14,
              display: "grid",
              gridTemplateColumns: "minmax(0, 1fr) minmax(112px, 0.75fr)",
              gap: 10,
              alignItems: "center",
            }}
          >
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ ...sectionLabel(), fontSize: 9.5 }}>Serial</div>
                <div style={{ color: "#07172C", fontSize: compact ? 11 : 13, fontWeight: 1000, lineHeight: 1.16, overflowWrap: "anywhere" }}>
                  {cardSerial}
                </div>
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ ...sectionLabel(), fontSize: 9.5 }}>Issued</div>
                <div style={{ color: "#07172C", fontSize: compact ? 11 : 13, fontWeight: 1000, lineHeight: 1.16 }}>
                  {issuedAtLabel || "Not shown"}
                </div>
              </div>
            </div>
            <div
              style={{
                minHeight: 46,
                borderRadius: 15,
                background: validNow ? "#ECFDF5" : "#FFF7ED",
                border: validNow ? "1px solid rgba(46,155,98,0.25)" : "1px solid rgba(214,170,69,0.32)",
                color: validNow ? "#14532D" : "#713F12",
                display: "grid",
                placeItems: "center",
                textAlign: "center",
                fontSize: compact ? 11 : 12,
                fontWeight: 1000,
                textTransform: "uppercase",
              }}
            >
              <span>{validNow ? "TrustSlip current" : publicValidityLabel}</span>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: compact ? 8 : 10 }}>
            {publicCardRows.map((item) => (
              <div
                key={item.label}
                style={{
                  minHeight: compact ? 54 : 66,
                  borderRadius: 16,
                  background: "#FFFFFF",
                  border: "1px solid rgba(37,78,119,0.12)",
                  padding: compact ? 7 : 10,
                  display: "grid",
                  gridTemplateColumns: compact ? "32px minmax(0, 1fr)" : "38px minmax(0, 1fr)",
                  gap: 8,
                  alignItems: "center",
                  boxShadow: "0 8px 18px rgba(7,23,44,0.045)",
                }}
              >
                {paperIconBadge(item.icon, item.good ? "trust" : "neutral", compact ? 32 : 38)}
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: "block", color: "#617085", fontSize: compact ? 9 : 10, fontWeight: 1000, textTransform: "uppercase", lineHeight: 1.1 }}>
                    {item.label}
                  </span>
                  <span style={{ display: "block", marginTop: 3, color: "#07172C", fontSize: compact ? 11 : 13, fontWeight: 1000, lineHeight: 1.15, overflowWrap: "anywhere" }}>
                    {item.value}
                  </span>
                </span>
              </div>
            ))}
          </div>

          <div
            style={{
              borderRadius: 18,
              background: "#FFFBEF",
              border: "1px solid rgba(214,170,69,0.34)",
              padding: compact ? 10 : 12,
              display: "grid",
              gridTemplateColumns: compact ? "72px minmax(0, 1fr)" : "90px minmax(0, 1fr)",
              gap: 12,
              alignItems: "center",
            }}
          >
            <div style={{ width: compact ? 68 : 82, height: compact ? 68 : 82, display: "grid", placeItems: "center", background: "#FFFFFF", borderRadius: 12 }}>
              {publicVerifyUrl ? (
                <QRCodeSVG value={publicVerifyUrl} size={compact ? 60 : 74} bgColor="#FFFFFF" fgColor="#07172C" level="M" marginSize={1} />
              ) : (
                <GsnRealisticIcon name="qr-record" size={compact ? 52 : 64} decorative />
              )}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ color: "#3B2504", fontSize: compact ? 13 : 15, fontWeight: 1000 }}>
                Live ID card
              </div>
              <div style={{ marginTop: 4, color: "#07172C", fontSize: compact ? 10.5 : 12, fontWeight: 900, lineHeight: 1.22, overflowWrap: "anywhere" }}>
                {publicVerifyDisplay}
              </div>
            </div>
          </div>

          <div style={{ color: "#617085", fontSize: compact ? 10.5 : 12, fontWeight: 850, lineHeight: 1.25 }}>
            Public GSN identity card only. Not government ID, credit approval, payment guarantee, or future behaviour proof.
          </div>

          <IdentityOpportunityGateway
            audience="public"
            compact={compact}
            title="Use this GSN ID"
            description="Open this member's TrustSlip, published services and products, public GSN profile, and official GSN channels."
            actions={publicOpportunityActions}
            collapseAll
            secondaryLabel="Open TrustSlip, shop & owner links"
            emptyMessage="No public opportunity is available from this card yet."
          />
        </div>
      </section>
    );
  }
  const evidenceResults: EvidenceResult[] = [
    {
      icon: "certificate-seal",
      label: "Member witness",
      value: memberWitnessEvidence,
      note: memberWitnessCurrentness,
      tone: witnessTone,
    },
    {
      icon: "records-folder",
      label: "Witness window",
      value: memberWitnessValidity || "Not shown",
      note: nextWitnessRenewal
        ? `Next renewal: ${nextWitnessRenewal}`
        : `Renewal status: ${nextWitnessRenewalStatus}`,
      tone: witnessTone,
    },
    {
      icon: "community-building",
      label: "Community record",
      value: communityRecordCurrentness,
      note: "Community ID anchor recorded.",
      tone: communityRecordCurrentness.toLowerCase().includes("active")
        ? "good"
        : "warning",
    },
    {
      icon: "public-globe",
      label: "Community activity",
      value: communityActivityEvidence,
      note: communityActivityLatest
        ? `Latest activity: ${communityActivityLatest}`
        : "No latest activity date shown.",
      tone: positiveNumber(communityActivityCountLabel) > 0 ? "good" : "warning",
    },
  ];
  const glanceGroups: Array<{ title: string; rows: Array<[string, string]> }> = [
    {
      title: "Public result",
      rows: [
        ["Evidence strength", visibleBandLabel || publicEvidencePosture],
        ["What this cannot prove", publicEvidencePosture],
        ["Risk limit", compactTrustLimit],
        ["Current status", publicValidityLabel],
      ],
    },
    {
      title: "Are witnesses up to date?",
      rows: [
        ["Community witnesses", memberWitnessEvidence],
        ["Witness update", memberWitnessRenewal],
        ["Witnesses valid until", memberWitnessValidity || "Not shown"],
        ["Next witness check", nextWitnessRenewalStatus],
      ],
    },
    {
      title: "Community evidence checked",
      rows: [
        ["Community record", communityRecordCurrentness],
        ["Community activity", communityActivityEvidence],
        ["Activity categories", communityActivityCategoriesLabel || "Not shown"],
        ["Latest activity", communityActivityLatest || "Not shown"],
      ],
    },
    {
      title: "Paper reference",
      rows: [
        ["Issued", issuedAtLabel],
        ["Expires", expiresAtLabel],
        ["Verification code", resolvedCode || "Not available"],
      ],
    },
  ];
  const confirmationEvidenceResults: EvidenceResult[] = communityConfirmationRows.map(
    ([label, value]) => {
      const normalizedLabel = label.toLowerCase();
      const numeric = Number(value);
      const emptyish =
        !safeText(value) ||
        safeText(value).toLowerCase().includes("not shown") ||
        safeText(value).toLowerCase().includes("not requested") ||
        (Number.isFinite(numeric) && numeric <= 0);

      return {
        icon: normalizedLabel.includes("member")
          ? "community-building"
          : normalizedLabel.includes("pool") || normalizedLabel.includes("signal")
            ? "trust-shield"
            : normalizedLabel.includes("last")
              ? "records-folder"
              : "certificate-seal",
        label,
        value,
        tone: emptyish ? "warning" : "good",
      };
    }
  );

  if (compact && !isLite && !isCard) {
    return (
      <TrustSlipQuickDecisionPaper
        validNow={validNow}
        validityLabel={publicValidityLabel}
        holderName={holderName}
        communityLabel={communityLabel}
        supportLine={certificateSupportLine}
        reasonRows={decisionTranslationRows.filter(
          ([label]) => label === "Reason 1" || label === "Reason 2"
        )}
        evidenceRows={[
          ["Evidence", purposeSignalText],
          ["Recorded pattern", trustSlipPattern.reading],
          ["Next check", trustSlipPattern.nextStep],
        ]}
        sourceRows={sourceFamilyRows}
        resolvedCode={resolvedCode}
        canAskCommunity={communityPulseAvailable && canRequestCommunityPulse}
        confirmationBusy={confirmationBusy}
        requestLockedReason={requestLockedReason}
        memberCredentialPath={memberCredentialPath || ""}
        onAskCommunity={() => onRequestCommunityPulse()}
      />
    );
  }

  return (
    <section
      className="print-trust-document"
      data-gsn-trustslip-certificate="public-evidence-record"
      style={publicVerifyPaperShell(compact)}
    >
      {officialPaperWatermark(compact)}
      <TrustPaperWatermarkField
        names={["shield", "globe", "qr", "document"]}
        opacity={0.052}
      />
      <header style={publicVerifyHero(compact)}>
        <TrustPaperWatermark
          name="globe"
          color="#EAF3FF"
          size={compact ? 180 : 260}
          opacity={0.09}
          style={{ top: compact ? 12 : 8, right: compact ? -78 : -42, bottom: "auto" }}
        />
        <div
          style={{
            position: "relative",
            zIndex: 1,
            display: "grid",
            gridTemplateColumns: compact ? "38px minmax(0, 1fr)" : "54px minmax(0, 1fr)",
            gap: compact ? 8 : 10,
            alignItems: "center",
            borderRight: compact ? "none" : "1px solid rgba(255,255,255,0.16)",
            borderBottom: compact ? "1px solid rgba(255,255,255,0.14)" : "none",
            paddingRight: compact ? 0 : 20,
            paddingBottom: compact ? 8 : 0,
            minWidth: 0,
          }}
        >
          <span
            aria-hidden
            style={{
              width: compact ? 38 : 54,
              height: compact ? 38 : 54,
              borderRadius: compact ? 10 : 12,
              border: "1px solid rgba(246,215,122,0.55)",
              color: "#F6D77A",
              display: "grid",
              placeItems: "center",
            }}
          >
            <GsnRealisticIcon
              name="trust-shield"
              size={compact ? 32 : 46}
              decorative
            />
          </span>
          <div
            style={{
              color: "#FFFFFF",
              fontSize: compact ? 10.5 : 17,
              lineHeight: 1.04,
              fontWeight: 1000,
              textTransform: "uppercase",
            }}
          >
            Global<br />Support<br />Network
          </div>
        </div>
        <div style={{ position: "relative", zIndex: 1, minWidth: 0 }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              minHeight: compact ? 22 : 26,
              padding: compact ? "4px 9px" : "5px 12px",
              borderRadius: 8,
              background: "rgba(246,215,122,0.14)",
              color: "#F6D77A",
              fontSize: compact ? 10 : 12,
              fontWeight: 1000,
              textTransform: "uppercase",
            }}
          >
            Public TrustSlip
          </div>
          <h1
            style={{
              margin: compact ? "7px 0 0" : "12px 0 0",
              color: "#FFFFFF",
              fontSize: compact ? 26 : 58,
              lineHeight: 1,
              fontWeight: 1000,
              fontFamily: "Georgia, 'Times New Roman', serif",
              overflowWrap: "normal",
              wordBreak: "normal",
            }}
          >
            Check this TrustSlip
          </h1>
          <p
            style={{
              margin: compact ? "6px 0 0" : "12px 0 0",
              display: compact ? "none" : "block",
              maxWidth: 520,
              color: "#DCE8F4",
              fontSize: compact ? 12.5 : 20,
              lineHeight: compact ? 1.25 : 1.35,
              fontWeight: 760,
            }}
          >
            See what this record supports and what to check next.
          </p>
          <div
            style={{
              marginTop: compact ? 7 : 14,
              display: compact ? "none" : "flex",
              gap: compact ? 9 : 12,
              alignItems: "center",
              flexWrap: "wrap",
              color: "#F6D77A",
              fontWeight: 1000,
              textTransform: "uppercase",
              fontSize: compact ? 11 : 15,
            }}
          >
            <span style={{ color: "#FFFFFF" }}>GSN</span>
            <span>Open</span>
            <span>Trust</span>
            <span>Impact</span>
          </div>
        </div>
      </header>

      <div
        style={{
          padding: compact ? "0 8px 14px" : "0 36px 26px",
          transform: "translateY(-24px)",
          marginBottom: -12,
          display: "grid",
          gridTemplateColumns: "1fr",
          gap: 14,
          alignItems: "stretch",
        }}
      >
        <div
          data-gsn-public-decision-first="one-answer-four-facts"
          style={{
            ...publicVerifyPanel(decisionFirstTone === "warning" ? "#FFF8E8" : "#F8FBFF", compact),
            border: decisionFirstTone === "warning"
              ? "1px solid rgba(245,158,11,0.28)"
              : "1px solid rgba(37,78,119,0.14)",
            display: "grid",
            gap: compact ? 9 : 12,
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: compact ? "44px minmax(0, 1fr)" : "60px minmax(0, 1fr) auto",
              gap: compact ? 9 : 13,
              alignItems: "center",
            }}
          >
            <span
              aria-hidden
              style={{
                width: compact ? 44 : 56,
                height: compact ? 44 : 56,
                borderRadius: compact ? 12 : 16,
                display: "grid",
                placeItems: "center",
                background: "#FFFFFF",
                border: "1px solid rgba(214,170,69,0.30)",
                boxShadow: "0 8px 18px rgba(7,23,44,0.08)",
              }}
            >
              <GsnRealisticIcon
                name={decisionFirstTone === "warning" ? "vault-safe" : "community-building"}
                size={compact ? 34 : 48}
                decorative
              />
            </span>
            <div style={{ minWidth: 0 }}>
              <div style={{ ...sectionLabel(), color: decisionFirstTone === "warning" ? "#92400E" : "#0B63D1" }}>
                What this record says
              </div>
              <h2
                style={{
                  ...readableText(),
                  margin: "4px 0 0",
                  color: "#07172C",
                  fontSize: compact ? 24 : 34,
                  lineHeight: 1.02,
                  fontWeight: 1000,
                }}
              >
                {compact ? certificateDecisionAnswer : decisionDisplayAnswer}
              </h2>
              <div
                style={{
                  ...readableText(),
                  marginTop: 5,
                  color: "#334155",
                  fontSize: compact ? 12 : 13.5,
                  lineHeight: 1.28,
                  fontWeight: 850,
                }}
              >
                {compact ? certificateSupportLine : decisionReasonLine}
              </div>
            </div>
            {!compact ? (
              <div style={paperStatusPill(publicValidityLabel)}>{publicValidityLabel}</div>
            ) : null}
          </div>

          {compact ? (
            <div
              data-gsn-trustslip-certificate-facts="true"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                gap: 7,
              }}
            >
              {[
                ["Holder", holderName],
                ["Community", communityLabel],
                ["Record", resolvedCode || "Current TrustSlip"],
                ["Status", publicValidityLabel],
              ].map(([label, value]) => (
                <div
                  key={label}
                  style={{
                    minWidth: 0,
                    borderRadius: 10,
                    border: "1px solid rgba(214,170,69,0.20)",
                    background: "#FFFFFF",
                    padding: "7px 8px",
                  }}
                >
                  <div style={{ color: "#7A4A00", fontSize: 9.5, fontWeight: 1000, textTransform: "uppercase" }}>
                    {label}
                  </div>
                  <div style={{ marginTop: 2, color: "#07172C", fontSize: 11.5, fontWeight: 950, lineHeight: 1.2, overflowWrap: "anywhere" }}>
                    {value}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          <div
            data-gsn-public-evidence-translation="decision-why"
            style={{
              borderRadius: compact ? 12 : 16,
              border: "1px solid rgba(37,78,119,0.12)",
              background: "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(248,251,255,0.96) 100%)",
              padding: compact ? 7 : 12,
              display: compact ? "none" : "grid",
              gap: compact ? 7 : 9,
            }}
          >
            <div style={{ ...sectionLabel(), color: "#0B63D1" }}>
              Why this answer
            </div>
            <DecisionFactorTable rows={compact ? decisionTranslationRows.filter(([label]) => label === "Reason 1" || label === "Reason 2") : decisionTranslationRows} compact={compact} />
            <div
              data-gsn-public-decision-evidence-snapshot="visible-public-safe-answers"
              style={{ display: compact ? "none" : "grid", gap: 7 }}
            >
              <div style={{ ...sectionLabel(), color: "#0B63D1" }}>
                Visible evidence for this decision
              </div>
              <DecisionFactorTable rows={publicDecisionEvidenceSnapshotDisplayRows} compact={compact} />
            </div>
          </div>
          {!compact ? (
            <TrustSlipEvidencePatternStack
              compact={compact}
              title="Behaviour evidence pattern"
              reading={trustSlipPattern.reading}
              items={trustSlipPattern.items}
              nextStep={trustSlipPattern.nextStep}
              boundary={trustSlipPattern.boundary}
            />
          ) : null}

          <div
            data-gsn-public-decision-first-facts="four-quick-facts"
            style={{
              display: compact ? "none" : "grid",
              gridTemplateColumns: compact ? "repeat(2, minmax(0, 1fr))" : "repeat(auto-fit, minmax(126px, 1fr))",
              gap: compact ? 6 : 8,
            }}
          >
            <div style={{ gridColumn: "1 / -1", ...sectionLabel(), color: "#0B63D1" }}>Quick check</div>
            {quickDecisionFacts.map((fact) => (
              <PublicReadingTile
                key={fact.label}
                icon={fact.icon}
                label={fact.label}
                title={fact.title}
                text={fact.text}
                compact={compact}
                tone={fact.tone}
              />
            ))}
          </div>

        {compact ? (
          <TrustDocumentDisclosureSection
            title="Explore this TrustSlip"
            summary="Choose one section at a time."
            debugId="trust-document.section.full-evidence-and-record-details"
            groupName={publicRecordSectionGroup}
          >
            <div
              data-gsn-public-mobile-full-evidence="section-chooser"
              style={{ display: "grid", gap: 8 }}
            >
              <TrustDocumentDisclosureSection
                title="Why this result"
                summary="Two short reasons behind the reading."
                debugId="trust-document.section.certificate-why"
                groupName="trustslip-certificate-detail-choice"
              >
                <DecisionFactorTable
                  rows={decisionTranslationRows.filter(
                    ([label]) => label === "Reason 1" || label === "Reason 2"
                  )}
                  compact={compact}
                />
              </TrustDocumentDisclosureSection>

              <TrustDocumentDisclosureSection
                title="Evidence summary"
                summary="Evidence for this purpose and what it supports."
                debugId="trust-document.section.certificate-evidence"
                groupName="trustslip-certificate-detail-choice"
              >
                <OfficialResultTable
                  title="Purpose and evidence"
                  rows={relevantEvidenceRows}
                  compact={compact}
                />
                <OfficialResultTable
                  title="What it means"
                  rows={suggestionRows.filter(([label]) => label !== "Boundary")}
                  compact={compact}
                />
              </TrustDocumentDisclosureSection>

              <TrustDocumentDisclosureSection
                title="Source and date"
                summary="Where the record came from and how current it is."
                debugId="trust-document.section.certificate-source"
                groupName="trustslip-certificate-detail-choice"
              >
                <OfficialResultTable
                  title="Source and date"
                  rows={sourceFamilyRows}
                  compact={compact}
                />
              </TrustDocumentDisclosureSection>

              <TrustDocumentDisclosureSection
                title="Recorded pattern"
                summary="The evidence pattern currently visible."
                debugId="trust-document.section.certificate-pattern"
                groupName="trustslip-certificate-detail-choice"
              >
                <TrustSlipEvidencePatternStack
                  compact={compact}
                  title="Recorded evidence pattern"
                  reading={trustSlipPattern.reading}
                  items={trustSlipPattern.items}
                  nextStep={trustSlipPattern.nextStep}
                  boundary={trustSlipPattern.boundary}
                />
              </TrustDocumentDisclosureSection>

              <TrustDocumentDisclosureSection
                title="Scope & limits"
                summary="The formal boundary, available only when needed."
                debugId="trust-document.section.certificate-scope"
                groupName="trustslip-certificate-detail-choice"
              >
                <OfficialResultTable
                  title="Scope and limits"
                  rows={limitationRows}
                  compact={compact}
                />
              </TrustDocumentDisclosureSection>
            </div>
          </TrustDocumentDisclosureSection>
        ) : null}

          <div
            data-gsn-public-decision-support="meaning-next-action"
            data-gsn-public-reader-confirmation-options="membership-community-witness"
            style={{
              display: "grid",
              gridTemplateColumns: compact ? "1fr" : "minmax(0, 1.05fr) minmax(300px, 0.95fr)",
              gap: 10,
              alignItems: "stretch",
            }}
          >
            <div
              style={{
                borderRadius: compact ? 12 : 16,
                border: "1px solid rgba(37,78,119,0.12)",
                background: "#FFFFFF",
                padding: compact ? 10 : 12,
                display: compact ? "none" : "grid",
                gap: 9,
              }}
            >
              <div style={{ ...sectionLabel(), color: "#0B63D1" }}>What this means</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
                {decisionMeaningGroups.map((group) => (
                  <div
                    key={group.title}
                    style={{
                      borderRadius: 14,
                      border: group.tone === "trust" ? "1px solid rgba(46,155,98,0.18)" : "1px solid rgba(245,158,11,0.22)",
                      background: group.tone === "trust" ? "#EEF9F1" : "#FFF8E8",
                      padding: "10px 11px",
                      minWidth: 0,
                    }}
                  >
                    <div style={{ color: group.tone === "trust" ? "#166534" : "#92400E", fontSize: 12, fontWeight: 1000 }}>
                      {group.title}
                    </div>
                    <ul style={{ margin: "7px 0 0", paddingLeft: 16, color: "#334155", fontSize: 11.5, fontWeight: 820, lineHeight: 1.42 }}>
                      {group.items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

            <div
              style={{
                borderRadius: compact ? 12 : 16,
                border: "1px solid rgba(37,78,119,0.12)",
                background: "#F8FBFF",
                padding: compact ? 10 : 12,
                display: "grid",
                gap: compact ? 8 : 10,
                alignContent: "start",
              }}
            >
              <div style={{ ...sectionLabel(), color: "#0B63D1" }}>What to do next</div>
              <div style={{ display: "grid", gridTemplateColumns: compact ? "38px minmax(0, 1fr)" : "44px minmax(0, 1fr)", gap: compact ? 8 : 10, alignItems: "start" }}>
                {paperIconBadge("community-building", validNow ? "neutral" : "warning", compact ? 36 : 42)}
                <div style={{ minWidth: 0 }}>
                  <div style={{ ...readableText(), color: "#07172C", fontSize: compact ? 16 : 18, fontWeight: 1000, lineHeight: 1.12 }}>
                    {compact ? "Next step" : "Choose your next check"}
                  </div>
                  <p style={{ ...readableText(), display: compact ? "none" : "block", margin: "5px 0 0", color: "#526579", fontSize: compact ? 12 : 12.5, fontWeight: 820, lineHeight: 1.36 }}>
                    {readerConfirmationIntro}
                  </p>
                </div>
              </div>

              {compact ? (
                <div
                  data-gsn-public-phone-primary-action="one-next-step"
                  style={{ display: "grid" }}
                >
                {communityPulseAvailable && canRequestCommunityPulse ? (
                  <PrimaryButton
                    debugId="trust-slip-verify.public.request-confirmation-first-view"
                    stableHeight={48}
                    busy={confirmationBusy}
                    busyLabel="Requesting..."
                    disabled={Boolean(requestLockedReason)}
                    onClick={() => onRequestCommunityPulse()}
                    fullWidth
                    style={{ justifyContent: "center", borderRadius: 12 }}
                  >
                    Ask community
                  </PrimaryButton>
                ) : memberCredentialPath ? (
                  <StableCtaLink
                    to={memberCredentialPath}
                    kind="primary"
                    stableHeight={48}
                    debugId="trust-slip-verify.public.confirm-membership-first-view"
                    style={{ width: "100%", borderRadius: 12, fontWeight: 1000 }}
                  >
                    Check membership
                  </StableCtaLink>
                ) : (
                  <SubtleButton
                    type="button"
                    debugId="trust-slip-verify.public.review-witness-evidence-first-view"
                    stableHeight={48}
                    fullWidth
                    onClick={reviewPublicEvidence}
                    style={{ borderRadius: 12 }}
                  >
                    Read evidence
                  </SubtleButton>
                )}
                </div>
              ) : (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                  gap: 8,
                }}
              >
                <div style={documentMetaCard("#FFFFFF")}>
                  <div style={{ color: "#07172C", fontSize: compact ? 13 : 14, fontWeight: 1000 }}>
                    Confirm membership
                  </div>
                  <p style={{ margin: "5px 0 8px", color: "#64748B", fontSize: 11.5, fontWeight: 820, lineHeight: 1.34 }}>
                    {membershipConfirmationNote}
                  </p>
                  {memberCredentialPath ? (
                    <StableCtaLink
                      to={memberCredentialPath}
                      kind="soft"
                      stableHeight={44}
                      debugId="trust-slip-verify.public.confirm-membership-first-view"
                      style={{ width: "100%", borderRadius: 11, fontWeight: 1000 }}
                    >
                      Open credential
                    </StableCtaLink>
                  ) : (
                    <SubtleButton
                      type="button"
                      debugId="trust-slip-verify.public.confirm-membership-unavailable"
                      disabled
                      fullWidth
                      stableHeight={44}
                      style={{ borderRadius: 11 }}
                    >
                      Not available
                    </SubtleButton>
                  )}
                </div>

                <div style={documentMetaCard("#FFFFFF")}>
                  <div style={{ color: "#07172C", fontSize: compact ? 13 : 14, fontWeight: 1000 }}>
                    Ask community
                  </div>
                  <p style={{ margin: "5px 0 8px", color: "#64748B", fontSize: 11.5, fontWeight: 820, lineHeight: 1.34 }}>
                    {communityConfirmationNote}
                  </p>
                  <PrimaryButton
                    debugId="trust-slip-verify.public.request-confirmation-first-view"
                    stableHeight={44}
                    busy={confirmationBusy}
                    busyLabel="Requesting..."
                    disabled={Boolean(requestLockedReason) || !canRequestCommunityPulse}
                    onClick={() => onRequestCommunityPulse()}
                    fullWidth
                    style={{ justifyContent: "center", borderRadius: 11 }}
                  >
                    Request now
                  </PrimaryButton>
                </div>

                <div style={documentMetaCard("#FFFFFF")}>
                  <div style={{ color: "#07172C", fontSize: compact ? 13 : 14, fontWeight: 1000 }}>
                    Review witnesses
                  </div>
                  <p style={{ margin: "5px 0 8px", color: "#64748B", fontSize: 11.5, fontWeight: 820, lineHeight: 1.34 }}>
                    {witnessEvidenceNote}
                  </p>
                  <SubtleButton
                    type="button"
                    debugId="trust-slip-verify.public.review-witness-evidence-first-view"
                    stableHeight={44}
                    fullWidth
                    onClick={reviewPublicEvidence}
                    style={{ borderRadius: 11 }}
                  >
                    Read evidence
                  </SubtleButton>
                </div>
              </div>
              )}
            </div>
          </div>
          <div
            data-gsn-public-decision-boundary="compact"
            style={{
              borderRadius: compact ? 12 : 16,
              border: "1px solid rgba(214,170,69,0.28)",
              background: "#FFFDF7",
              padding: compact ? 9 : 11,
              display: "grid",
              gap: 8,
            }}
          >
            <div style={{ ...sectionLabel(), color: "#7A4A00" }}>
              {compact ? "Scope of this record" : "Limits of this check"}
            </div>
            {compact ? (
              <div
                style={{
                  ...readableText(),
                  color: "#07172C",
                  fontSize: 12.2,
                  fontWeight: 900,
                  lineHeight: 1.32,
                }}
              >
                {certificateScopeLine}
              </div>
            ) : (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
                  gap: 6,
                }}
              >
                {decisionBoundaryRows.map(([label, value]) => (
                  <div key={label} style={{ minWidth: 0 }}>
                    <div style={{ color: "#5F4100", fontSize: 10.5, fontWeight: 1000, lineHeight: 1.18 }}>
                      {label}
                    </div>
                    <div style={{ marginTop: 2, color: "#07172C", fontSize: 12, fontWeight: 930, lineHeight: 1.28 }}>
                      {value}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        <TrustDocumentDisclosureSection
          title={decisionPackPurpose}
          summary="Open for evidence related to this decision, its source, next check, and limits."
          defaultOpen={!compact}
          groupName={publicRecordSectionGroup}
        >
        <div
          data-debug-id="trust-slip-verify.public.decision-pack-reading"
          style={{
            ...publicVerifyPanel("#F8FBFF", compact),
            display: "grid",
            gap: compact ? 9 : 12,
          }}
        >
          <div>
            <div style={{ ...sectionLabel(), color: "#0B63D1" }}>
              Evidence check
            </div>
            <h2
              style={{
                ...readableText(),
                margin: "5px 0 0",
                color: "#07172C",
                fontSize: compact ? 18 : 24,
                lineHeight: 1.12,
                fontWeight: 1000,
              }}
            >
              What is shown and what to check next
            </h2>
            <p
              style={{
                ...readableText(),
                margin: "7px 0 0",
                color: "#334155",
                fontSize: compact ? 12.5 : 14,
                lineHeight: 1.45,
                fontWeight: 850,
              }}
            >
              GSN shows evidence related to the selected decision first. Other community activity is supporting context only.
            </p>
          </div>
          <OfficialResultTable
            title="Purpose"
            rows={relevantEvidenceRows}
            compact={compact}
          />
          <OfficialResultTable
            title="Relevant evidence"
            rows={primaryRelevantEvidenceRows}
            compact={compact}
          />
          <OfficialResultTable
            title="What it means"
            rows={suggestionRows}
            compact={compact}
          />
          <OfficialResultTable
            title="Source and date"
            rows={sourceFamilyRows}
            compact={compact}
          />
          <OfficialResultTable
            title="What to check next"
            rows={nextCheckRows}
            compact={compact}
          />
          <OfficialResultTable
            title="What this cannot prove"
            rows={limitationRows}
            compact={compact}
          />
          <TrustDocumentDisclosureSection
            title="Evidence details"
            summary="Open for source categories, aggregate pointers, gaps, and checks."
          >
            <div
              data-gsn-decision-pack-profile="public-purpose-filter"
            style={{
              borderRadius: compact ? 12 : 16,
              border: "1px solid rgba(37,78,119,0.12)",
              background: "#FFFFFF",
              padding: compact ? 10 : 13,
              display: "grid",
              gap: compact ? 8 : 10,
            }}
          >
            <div>
              <div style={{ ...sectionLabel(), color: "#0B63D1" }}>
                Source map
              </div>
              <div
                style={{
                  ...readableText(),
                  marginTop: 3,
                  color: "#07172C",
                  fontSize: compact ? 14 : 16,
                  fontWeight: 1000,
                  lineHeight: 1.2,
                }}
              >
                Where can GSN point for this decision?
              </div>
              <p
                style={{
                  ...readableText(),
                  margin: "5px 0 0",
                  color: "#526579",
                  fontSize: compact ? 11 : 12,
                  fontWeight: 820,
                  lineHeight: 1.35,
                }}
              >
                {decisionPackProfile.basisNote}
              </p>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: compact ? "1fr" : "repeat(2, minmax(0, 1fr))",
                gap: 8,
              }}
            >
              {decisionPackProfileSignals.map((signal) => (
                <div
                  key={`${signal.key}-${signal.label}`}
                  style={{
                    borderRadius: 12,
                    border: "1px solid rgba(37,78,119,0.10)",
                    background: signal.status === "available" ? "#F4FBF7" : "#FFF9EB",
                    padding: compact ? "8px 9px" : "9px 10px",
                    minWidth: 0,
                  }}
                >
                  <div style={{ ...sectionLabel(), fontSize: compact ? 9 : 10 }}>
                    {signal.label}
                  </div>
                  <div
                    style={{
                      ...readableText(),
                      marginTop: 3,
                      color: "#07172C",
                      fontSize: compact ? 11.5 : 12.5,
                      fontWeight: 950,
                      lineHeight: 1.25,
                    }}
                  >
                    {signal.value}
                  </div>
                </div>
              ))}
            </div>

            <OfficialResultTable
              title="Evidence footprint"
              rows={decisionPackEvidenceScopeRows}
              compact={compact}
            />

            <div
              data-gsn-decision-pack-evidence-extract="redacted-trust-events"
              style={{
                display: "grid",
                gridTemplateColumns: compact ? "1fr" : "minmax(0, 1fr) minmax(0, 1fr)",
                gap: 8,
              }}
            >
              {decisionPackDetailTables.map((table) => (
                <OfficialResultTable
                  key={table.title}
                  title={table.title}
                  rows={table.rows}
                  compact={compact}
                />
              ))}
            </div>

            {decisionPackProfileGaps.length || decisionPackProfileChecks.length ? (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: compact ? "1fr" : "minmax(0, 1fr) minmax(0, 1fr)",
                  gap: 8,
                }}
              >
                <OfficialResultTable
                  title="Gaps to check"
                  rows={decisionPackGapRows}
                  compact={compact}
                />
                <OfficialResultTable
                  title="Recommended checks"
                  rows={decisionPackCheckRows}
                  compact={compact}
                />
              </div>
            ) : null}

            <div
              style={{
                color: "#5F4100",
                fontSize: compact ? 10.5 : 11.5,
                fontWeight: 850,
                lineHeight: 1.35,
              }}
            >
              {decisionEvidenceBoundarySummary}
            </div>
          </div>
        </TrustDocumentDisclosureSection>
        </div>

        </TrustDocumentDisclosureSection>

        <TrustDocumentDisclosureSection
          title="Official record details"
          summary="Open for community evidence, record checks, security, and limits."
          debugId="trust-document.section.audit-details"
          groupName={publicRecordSectionGroup}
        >
          <div
            data-gsn-public-more-details="authority-evidence-limits"
            style={{ display: "grid", gap: 12 }}
          >
            <TrustPaperAuthorityStrip
              title="GSN Public TrustSlip Record"
              reference={resolvedCode || verifyPath || "TrustSlip verify record"}
              generatedAt={issuedAtLabel || undefined}
              classification={validNow ? "Current public evidence" : "Caution public evidence"}
              compact={compact}
            />

            <TrustDocumentConfidenceRibbon items={trustSlipConfidenceRibbonItems} />

            <CommunityProofPanel
              title="Community evidence checked"
              subtitle="This shows the main community. Evidence from other recorded communities is shown separately."
              compact={compact}
              communityName={communityLabel}
              holderRole={holderRole}
              identityLabel={validNow ? "TrustSlip currently valid" : publicValidityLabel}
              memberWitnessCount={memberWitnessCount}
              membershipStrengthLabel={membershipStrengthLabel}
              membershipCurrentnessLabel={membershipCurrentnessLabel}
              membershipCurrentnessScope={membershipCurrentnessScope}
              nextWitnessRenewalStatusLabel={nextWitnessRenewalStatusLabel}
              communityActivityCount={communityActivityCount}
              communityActivityLabel={communityActivityLabel}
              communityActivityCategories={communityActivityCategories}
              trustSlipStatusLabel={publicValidityLabel}
            />

            <TrustDocumentDisclosureSection
              title="What this cannot prove"
              summary="Open for what this paper confirms, what it cannot prove, security, and record reference."
            >
              <div
                data-gsn-trust-document-certificate="trustslip-verify"
                data-gsn-trustslip-verify-security-limits="true"
                style={{
                  display: "grid",
                  gridTemplateColumns: compact ? "1fr" : "minmax(280px, 0.9fr) minmax(0, 1fr)",
                  gap: 12,
                }}
              >
                <TrustDocumentSecurityPanel
                  title="Can this be checked?"
                  items={trustSlipSecurityItems}
                />
                <div style={{ display: "grid", gap: 12 }}>
                  <TrustDocumentBoundaryPanel
                    title="This paper confirms"
                    tone="good"
                    items={trustSlipConfirmsList}
                  />
                  <TrustDocumentBoundaryPanel
                    title="This paper does not confirm"
                    tone="warn"
                    items={trustSlipDoesNotConfirmList}
                  />
                  <TrustDocumentFingerprint
                    label="TrustSlip record reference"
                    value={recordFingerprint}
                    detail="Record reference for this visible public TrustSlip paper. It helps match this page with its GSN record; it is not legal proof or payment approval."
                  />
                </div>
              </div>
            </TrustDocumentDisclosureSection>
          </div>
        </TrustDocumentDisclosureSection>

        <TrustDocumentDisclosureSection
          title="Verification paper details"
          summary="Open for holder, public reading, community evidence, QR, and confirmation request."
          defaultOpen={!compact}
          groupName={publicRecordSectionGroup}
        >
        <div style={publicVerifyShell("#F8FBFF", compact)}>
          <TrustPaperWatermark
            name={validNow ? "shield" : "lock"}
            color="#FFFFFF"
            size={170}
            opacity={0.12}
            style={{ top: 0, right: -44, bottom: "auto" }}
          />
          <div
            style={{
              borderRadius: 16,
              minHeight: compact ? 90 : 112,
              padding: compact ? "16px 18px" : "20px 28px",
              background: validNow
                ? "linear-gradient(135deg, #166534 0%, #2E9B62 100%)"
                : "linear-gradient(135deg, #7C2D12 0%, #8B2C13 100%)",
              color: "#FFFFFF",
              boxShadow: "0 16px 34px rgba(124,45,18,0.22)",
              display: "grid",
              gridTemplateColumns: compact ? "54px minmax(0, 1fr)" : "84px minmax(0, 1fr) 86px",
              gap: compact ? 14 : 18,
              alignItems: "center",
            }}
          >
            <span
              aria-hidden
              style={{
                width: compact ? 54 : 70,
                height: compact ? 54 : 70,
                borderRadius: 999,
                display: "grid",
                placeItems: "center",
                background: "rgba(255,255,255,0.12)",
                border: "1px solid rgba(255,255,255,0.18)",
              }}
            >
              <GsnRealisticIcon
                name="trust-shield"
                size={compact ? 44 : 58}
                decorative
              />
            </span>
            <div
              style={{
                fontSize: compact ? 20 : 30,
                lineHeight: 1.12,
                fontWeight: 1000,
                textTransform: "uppercase",
              }}
            >
              {publicValidityLabel}
            </div>
            {!compact ? (
              <GsnRealisticIcon
                name={validNow ? "trust-shield" : "vault-safe"}
                size={70}
                decorative
              />
            ) : null}
          </div>

          <div
            style={{
              ...publicVerifyPanel("#FFF8E8", compact),
              marginTop: 14,
              borderLeft: "4px solid #D6AA45",
              display: "grid",
              gridTemplateColumns: compact ? "44px minmax(0, 1fr)" : "64px minmax(0, 1fr)",
              gap: 14,
              alignItems: "center",
            }}
          >
            <span
              aria-hidden
              style={{
                width: compact ? 44 : 58,
                height: compact ? 44 : 58,
                borderRadius: 999,
                display: "grid",
                placeItems: "center",
                color: "#B7791F",
                border: "2px solid rgba(214,170,69,0.45)",
              }}
            >
              <GsnRealisticIcon
                name="records-folder"
                size={compact ? 38 : 48}
                decorative
              />
            </span>
            <div>
              <div style={{ color: "#07172C", fontSize: compact ? 17 : 21, fontWeight: 1000 }}>
                Use with care.
              </div>
              <p
                style={{
                  margin: "5px 0 0",
                  color: "#334155",
                  fontSize: compact ? 14 : 16,
                  lineHeight: 1.35,
                  fontWeight: 850,
                }}
              >
                Ask the holder to refresh their TrustSlip in GSN and share the new public code or QR before relying on it.
              </p>
            </div>
          </div>

          <div
            style={{
              marginTop: 12,
              display: "grid",
              gridTemplateColumns: compact ? "1fr" : "0.92fr 1fr",
              gap: 12,
            }}
          >
            <div style={innerCard("#FFFFFF")}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                <div>
                  <div style={{ ...sectionLabel(), color: "#0B63D1" }}>GSN TrustSlip Verify</div>
                  <div style={{ color: "#64748B", fontSize: 11, fontWeight: 800 }}>
                    Public Verification Summary
                  </div>
                </div>
                <TrustPaperSeal compact />
              </div>

              <div
                style={{
                  marginTop: 12,
                  borderRadius: 14,
                  padding: "12px 14px",
                  background: validNow ? "#EAF7EE" : "#FFF7E6",
                  color: validNow ? "#166534" : "#92400E",
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  fontWeight: 1000,
                }}
              >
                {paperIconBadge("trust-shield", validNow ? "trust" : "warning", 38)}
                <span>
                  {publicValidityLabel}
                  <span style={{ display: "block", fontSize: 12, fontWeight: 850 }}>
                    {validNow ? "This TrustSlip is currently valid." : bannerDetail}
                  </span>
                </span>
              </div>

              <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: "54px 1fr", gap: 10 }}>
                <div
                  style={{
                    width: 54,
                    height: 54,
                    borderRadius: 14,
                    background: "#EAF3FF",
                    overflow: "hidden",
                    position: "relative",
                    display: "grid",
                    placeItems: "center",
                    color: "#0B63D1",
                    fontWeight: 1000,
                  }}
                >
                  {profileImageUrl ? (
                    <img
                      src={profileImageUrl}
                      alt={`${holderName} profile`}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  ) : (
                    holderName.slice(0, 2).toUpperCase()
                  )}
                </div>
                <div>
                  <div style={{ ...sectionLabel(), color: "#64748B" }}>Holder</div>
                  <div style={{ ...readableText(), color: "#07172C", fontWeight: 1000 }}>
                    {holderName}
                  </div>
                  <div style={{ ...readableText(), color: "#64748B", fontSize: 12, fontWeight: 800 }}>
                    GSN ID: {gsnId}
                  </div>
                  <div style={{ ...readableText(), color: "#64748B", fontSize: 12, fontWeight: 800 }}>
                    Community: {communityLabel}
                  </div>
                </div>
              </div>

              <div
                id="trust-slip-verify-community-known-as"
                data-gsn-community-known-as-evidence="true"
                style={{
                  marginTop: 12,
                  borderRadius: 16,
                  border: "1px solid rgba(11,99,209,0.16)",
                  background:
                    "linear-gradient(180deg, rgba(248,251,255,0.98) 0%, rgba(235,244,255,0.96) 100%)",
                  padding: 12,
                  display: "grid",
                  gap: 10,
                }}
              >
                <div>
                  <div style={{ ...sectionLabel(), color: "#0B63D1" }}>
                    Community known-as evidence
                  </div>
                  <p
                    style={{
                      ...readableText(),
                      margin: "4px 0 0",
                      color: "#475569",
                      fontSize: 12,
                      fontWeight: 820,
                      lineHeight: 1.35,
                    }}
                  >
                    What this public record can safely show about how the holder is known here.
                  </p>
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: compact ? "1fr" : "repeat(4, minmax(0, 1fr))",
                    gap: 8,
                  }}
                >
                  {communityKnownAsRows.map((row) => (
                    <div key={row.label} style={documentMetaCard("#FFFFFF")}>
                      <div style={paperMiniRow()}>
                        {paperIconBadge(row.icon, row.tone)}
                        <div style={{ minWidth: 0 }}>
                          <div style={{ color: "#64748B", fontSize: 10, fontWeight: 1000, textTransform: "uppercase" }}>
                            {row.label}
                          </div>
                          <div style={{ marginTop: 3, color: "#07172C", fontSize: 13, fontWeight: 1000, lineHeight: 1.18 }}>
                            {row.value}
                          </div>
                          <div style={{ marginTop: 3, color: "#64748B", fontSize: 11, fontWeight: 800, lineHeight: 1.3 }}>
                            {row.note}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div
                  style={{
                    borderRadius: 12,
                    background: "#FFF7E6",
                    border: "1px solid rgba(245,158,11,0.22)",
                    color: "#5F4100",
                    padding: "8px 10px",
                    fontSize: 11,
                    fontWeight: 850,
                    lineHeight: 1.35,
                  }}
                >
                  This is community-scoped evidence. It is not a licence, certificate, or guarantee of future work.
                </div>
              </div>

              <div
                style={{
                  marginTop: 12,
                  display: "grid",
                  gridTemplateColumns: compact ? "1fr" : "1fr 1fr",
                  gap: 8,
                }}
              >
                <div style={statTile("#FFFFFF")}>
                  <div style={sectionLabel()}>Community confidence</div>
                  <div
                    style={{
                      ...readableText(),
                      marginTop: 6,
                      color: "#A62626",
                      fontSize: compact ? 20 : 28,
                      lineHeight: 1.05,
                      fontWeight: 1000,
                    }}
                  >
                    {visibleBandReading}
                  </div>
                  <div style={{ ...readableText(), color: "#64748B", fontSize: 11, fontWeight: 800 }}>
                    {visibleBandLabel}
                  </div>
                  <div style={{ ...readableText(), marginTop: 4, color: "#64748B", fontSize: 11, fontWeight: 760 }}>
                    {visibleBandMeaning}
                  </div>
                </div>
                <div style={statTile("#FFFFFF")}>
                  <div style={sectionLabel()}>What this cannot prove</div>
                  <div style={{ ...readableText(), marginTop: 6, color: "#07172C", fontSize: compact ? 21 : 24, fontWeight: 1000 }}>
                    {publicEvidencePosture}
                  </div>
                  <div style={{ ...readableText(), color: "#64748B", fontSize: 11, fontWeight: 800 }}>
                    {visibleEvidenceLabel}
                  </div>
                  <div style={{ ...readableText(), marginTop: 4, color: "#64748B", fontSize: 11, fontWeight: 760 }}>
                    {publicEvidencePostureMeaning}
                  </div>
                  <div style={{ ...readableText(), marginTop: 4, color: "#7A5B00", fontSize: 11, fontWeight: 820 }}>
                    {publicEvidencePostureBoundary}
                  </div>
                </div>
                <div style={statTile("#FFFFFF")}>
                  <div style={sectionLabel()}>Risk limit</div>
                  <div style={{ ...readableText(), marginTop: 6, color: "#07172C", fontSize: compact ? 17 : 18, fontWeight: 1000 }}>
                    {compactTrustLimit}
                  </div>
                </div>
                <div style={statTile("#FFFFFF")}>
                  <div style={sectionLabel()}>Current status</div>
                  <div style={{ ...readableText(), marginTop: 6, color: "#07172C", fontSize: 13, fontWeight: 950 }}>
                    {issuedAtLabel} issued
                  </div>
                  <div style={{ ...readableText(), color: "#07172C", fontSize: 13, fontWeight: 950 }}>
                    {expiresAtLabel} expires
                  </div>
                </div>
              </div>

              <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: compact ? "1fr" : "1fr 92px", gap: 10 }}>
                <div style={{ ...readableText(), display: "grid", gap: 5, color: "#334155", fontSize: 12, fontWeight: 850 }}>
                  <span>Code: {resolvedCode || "Not available"}</span>
                  <span>Public link: {verifyPath || "Not available"}</span>
                </div>
                <div
                  style={{
                    borderRadius: 12,
                    border: "1px solid rgba(37,78,119,0.16)",
                    background: "#FFFFFF",
                    padding: 6,
                    display: "grid",
                    placeItems: "center",
                  }}
                >
                  {verifyUrl ? (
                    <QRCodeSVG value={verifyUrl} size={78} bgColor="#FFFFFF" fgColor="#07172C" level="M" marginSize={1} />
                  ) : (
                    <GsnRealisticIcon name="qr-record" size={58} decorative />
                  )}
                </div>
              </div>
              <div style={{ marginTop: 10 }}>
                <TrustPaperSecurityNote
                  reference={resolvedCode || verifyPath || "TrustSlip verify record"}
                  compact={compact}
                />
              </div>
            </div>

            <div style={innerCard("#FFFFFF")}>
              <div style={{ ...sectionLabel(), color: "#0B63D1" }}>Your public view</div>
              <h3 style={{ margin: "8px 0 0", color: "#07172C", fontSize: 18, fontWeight: 1000 }}>
                Quick trust answers
              </h3>
              <p style={{ ...helperText(), margin: "4px 0 0", fontSize: 12 }}>
                Plain-language summary for quick decisions.
              </p>

              <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                {quickTrustAnswers.map(([icon, title, answer]) => (
                  <div
                    key={title}
                    style={{
                      ...(compact
                        ? {
                            padding: "8px 0",
                            background: "transparent",
                            border: "0",
                            boxShadow: "none",
                          }
                        : innerCard("#FFFFFF")),
                      padding: compact ? "8px 0" : 10,
                    }}
                  >
                    <div style={paperMiniRow()}>
                      {paperIconBadge(icon, "neutral")}
                      <div>
                        <div style={{ color: "#07172C", fontWeight: 1000, fontSize: 13 }}>{title}</div>
                        <div style={{ marginTop: 3, color: "#64748B", fontWeight: 800, fontSize: 12 }}>
                          {answer}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div
                style={{
                  marginTop: 12,
                  ...mobileFlatSection(compact, "#FFFFFF"),
                  padding: compact ? "12px 0 0" : 12,
                  borderTop: compact ? "1px solid rgba(216,227,238,0.72)" : undefined,
                }}
              >
                <div style={{ ...sectionLabel(), color: "#07172C" }}>Public reading</div>
                <div
                  style={{
                    marginTop: 10,
                    display: "grid",
                    gridTemplateColumns: compact ? "1fr" : "repeat(4, minmax(0, 1fr))",
                    gap: 8,
                  }}
                >
                  <PublicReadingTile
                    icon="trust-shield"
                    label="Validity check"
                    title={validNow ? "Current public slip" : "Do not rely on this alone"}
                    text={`${publicValidityLabel}. This checks the public TrustSlip status for this code now. It does not open the holder's private Trust Passport.`}
                    compact={compact}
                    tone={validNow ? "trust" : "warning"}
                  />
                  <PublicReadingTile
                    icon="certificate-seal"
                    label="Supporting evidence"
                    title={memberWitnessCurrentness}
                    text="Read the witness, Community ID, and activity results below before making a serious decision."
                    compact={compact}
                    tone="neutral"
                  />
                  <PublicReadingTile
                    icon="records-folder"
                    label="Next safe step"
                    title="Evidence, not approval"
                    text="Use this as evidence for judgement, not as a guarantee, credit approval, payment instruction, or evidence that every claim is true."
                    compact={compact}
                    tone="warning"
                  />
                </div>
                <div style={{ marginTop: compact ? 8 : 10 }}>
                  <EvidenceResultGrid rows={evidenceResults} compact={compact} />
                </div>
                <div
                  style={{
                    marginTop: 10,
                    display: "grid",
                    gridTemplateColumns: compact ? "1fr" : "repeat(2, minmax(0, 1fr))",
                    gap: 8,
                  }}
                >
                  <div
                    style={{
                      ...documentMetaCard("#FFF7E6"),
                      border: "1px solid rgba(245,158,11,0.22)",
                    }}
                  >
                    <div style={{ color: "#92400E", fontWeight: 1000, fontSize: 12 }}>
                      Witness update note
                    </div>
                    <p
                      style={{
                        ...readableText(),
                        margin: "5px 0 0",
                        color: "#334155",
                        fontWeight: 820,
                        fontSize: 12,
                        lineHeight: 1.42,
                      }}
                    >
                      {`Are witnesses up to date? ${memberWitnessCurrentnessScope}`}
                    </p>
                  </div>
                  <div style={documentMetaCard("#F8FBFF")}>
                    <div style={{ color: "#0B63D1", fontWeight: 1000, fontSize: 12 }}>
                      Community scope note
                    </div>
                    <p
                      style={{
                        ...readableText(),
                        margin: "5px 0 0",
                        color: "#334155",
                        fontWeight: 820,
                        fontSize: 12,
                        lineHeight: 1.42,
                      }}
                    >
                      {`Community record: ${communityRecordCurrentness}. ${communityRecordCurrentnessScope}`}
                    </p>
                  </div>
                </div>
              </div>

              {!isLite ? (
                <div
                  style={{
                    marginTop: 12,
                    ...mobileFlatSection(compact, "#F8FBFF"),
                    padding: compact ? "12px 0 0" : 12,
                    borderTop: compact ? "1px solid rgba(216,227,238,0.72)" : undefined,
                  }}
                >
                  <div style={{ ...sectionLabel(), color: "#07172C" }}>At a glance</div>
                  <div style={{ marginTop: 10, display: "grid", gap: 10 }}>
                    {glanceGroups.map((group) => (
                      <OfficialResultTable
                        key={group.title}
                        title={group.title}
                        rows={group.rows}
                        compact={compact}
                      />
                    ))}
                  </div>
                  {memberCredentialPath ? (
                    <StableCtaLink
                      to={memberCredentialPath}
                      kind="soft"
                      stableHeight={48}
                      debugId="trust-slip-verify.public.open-member-credential"
                      style={{
                        marginTop: 10,
                        width: "100%",
                        borderRadius: 12,
                        fontWeight: 1000,
                      }}
                    >
                      Open member credential
                    </StableCtaLink>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>

          {!isLite ? (
            <div
              style={{
                marginTop: 12,
                ...innerCard("#FFFFFF"),
                border: "1px solid rgba(216,227,238,0.9)",
                position: "relative",
                overflow: "hidden",
              }}
            >
            <TrustPaperWatermark
              name="community"
              color="#0B63D1"
              size={170}
              opacity={0.028}
              style={{ top: 24, right: -48, bottom: "auto" }}
            />
            <div style={{ position: "relative", zIndex: 1 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                <div>
                  <div style={{ ...sectionLabel(), color: "#0B63D1" }}>Instant community confirmation</div>
                  <h3 style={{ margin: "6px 0 0", color: "#07172C", fontSize: 18, fontWeight: 1000 }}>
                    Ask the community to confirm now.
                  </h3>
                </div>
                <span style={paperStatusPill(communityRelayAvailable ? "active" : "limited")}>
                  Live check {communityRelayAvailable ? "available" : "not available"}
                </span>
              </div>

              <div
                style={{
                  marginTop: 12,
                  display: "grid",
                  gridTemplateColumns: compact ? "1fr" : "minmax(0, 1fr) minmax(260px, 0.72fr)",
                  gap: 12,
                }}
              >
                <div style={{ ...documentMetaCard("#F8FBFF"), position: "relative", overflow: "hidden" }}>
                  <TrustPaperWatermark
                    name="shield"
                    color="#2E9B62"
                    size={120}
                    opacity={0.035}
                    style={{ top: 18, right: 12, bottom: "auto" }}
                  />
                  <div style={{ position: "relative", zIndex: 1 }}>
                    <div style={{ color: "#07172C", fontWeight: 1000 }}>
                      Response-based verification
                    </div>
                    <p style={{ margin: "8px 0 0", color: "#334155", fontWeight: 850, lineHeight: 1.45 }}>
                      {communityConfirmationText}
                    </p>
                    <OfficialResultTable
                      title="Live confirmation route"
                      rows={liveConfirmationRouteRows}
                      compact={compact}
                    />
                    <div style={{ marginTop: 10, color: "#64748B", fontSize: 12, fontWeight: 800, lineHeight: 1.4 }}>
                      GSN returns counts and outcome only. It does not publish member phone numbers.
                    </div>
                  </div>
                </div>

                <div style={{ ...documentMetaCard("#FFFFFF"), display: "grid", gap: 8 }}>
                  <div style={{ ...sectionLabel(), color: "#07172C" }}>
                    Confirmation readiness
                  </div>
                  <EvidenceResultGrid rows={confirmationEvidenceResults} compact={compact} />
                </div>
              </div>

              <div
                style={{
                  marginTop: 12,
                  display: "grid",
                  gridTemplateColumns: compact ? "1fr" : "minmax(0, 0.76fr) minmax(260px, 0.42fr)",
                  gap: 12,
                  alignItems: "stretch",
                }}
              >
                <div style={{ ...documentMetaCard("#FFFFFF"), border: "1px solid rgba(11,99,209,0.14)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#07172C", fontWeight: 1000 }}>
                    {paperIconBadge("community-building", "trust", 38)}
                    Instant confirmation result
                  </div>
                  {confirmationOutcome ? (
                    <>
                      <p style={{ margin: "8px 0 0", color: "#334155", fontWeight: 850, lineHeight: 1.42 }}>
                        {confirmationOutcome.visible_summary ||
                          "Community responses will appear as an aggregate result when members answer."}
                      </p>
                      <div style={{ marginTop: 10, display: "flex", flexWrap: "wrap", gap: 8 }}>
                        <span style={paperStatusPill(firstTruthy(confirmationResult?.community_confidence, "Not recorded yet"))}>
                          Confidence: {firstTruthy(confirmationResult?.community_confidence, "Not recorded yet")}
                        </span>
                        <span style={paperStatusPill("limited")}>
                          Sent: {confirmationResult?.requests_sent ?? 0}
                        </span>
                        <span style={paperStatusPill("limited")}>
                          Responses: {confirmationResult?.responses_received ?? 0} of{" "}
                          {confirmationResult?.active_member_count ?? 0}
                        </span>
                        <span style={paperStatusPill("active")}>
                          Confirmed: {confirmationResult?.confirmed_known_count ?? 0}
                        </span>
                      </div>
                      {confirmationPublicPath ? (
                        <StableCtaLink
                          to={confirmationPublicPath}
                          kind="soft"
                          stableHeight={52}
                          debugId="trust-slip-verify.community-confirmation.open-outcome"
                          style={{ marginTop: 10, width: "100%" }}
                        >
                          Open public outcome paper
                        </StableCtaLink>
                      ) : null}
                    </>
                  ) : (
                    <div style={{ marginTop: 8 }}>
                      <EvidenceResultRow
                        icon="records-folder"
                        label="Current result"
                        value={
                          requestLockedReason
                            ? "Locked"
                            : "No request sent"
                        }
                        note={
                          requestLockedReason ||
                          "Ask only when the TrustSlip code and community response pool are ready."
                        }
                        tone={requestLockedReason ? "warning" : "neutral"}
                        compact={compact}
                      />
                    </div>
                  )}
                </div>

                <div style={lockedActionFrame(compact)}>
                  <div
                    style={{
                      ...documentMetaCard("#F8FBFF"),
                      border: "1px solid rgba(11,99,209,0.14)",
                      display: "grid",
                      gap: 10,
                    }}
                  >
                    <div>
                      <div style={{ color: "#07172C", fontWeight: 1000 }}>
                        Choose confirmation community
                      </div>
                      <p style={{ margin: "6px 0 0", color: "#64748B", fontWeight: 850, lineHeight: 1.4 }}>
                        Select the community that should answer this verification. The result link is the evidence source; SMS or WhatsApp only sends a notice back.
                      </p>
                    </div>

                    {selectableConfirmationCommunities.length > 1 ? (
                      <label
                        data-gsn-confirmation-community-selector="true"
                        style={{ display: "grid", gap: 6 }}
                      >
                        <span style={fieldLabel()}>Which community should answer?</span>
                        <select
                          value={selectedConfirmationCommunityId}
                          onChange={(event) =>
                            onConfirmationCommunityChange?.(event.target.value)
                          }
                          style={selectInput(compact)}
                        >
                          {selectableConfirmationCommunities.map((item) => {
                            const optionId = firstTruthy(item.community_id, item.clan_id);
                            const optionName = firstTruthy(item.community_name, `Community ${optionId}`);
                            const optionCode = firstTruthy(item.community_code);
                            const optionRole = firstTruthy(item.holder_role, item.role, "member");
                            return (
                              <option key={optionId} value={optionId}>
                                {optionName}{optionCode ? ` - ${optionCode}` : ""} ({optionRole})
                              </option>
                            );
                          })}
                        </select>
                        <p style={{ margin: 0, color: "#64748B", fontSize: 12.5, fontWeight: 850, lineHeight: 1.45 }}>
                          Choose the community that matches this decision. The response will be scoped to that community.
                        </p>
                      </label>
                    ) : selectedConfirmationCommunity ? (
                      <div
                        data-gsn-confirmation-community-selector="single"
                        style={{ ...documentMetaCard("#FFFFFF"), display: "grid", gap: 4 }}
                      >
                        <span style={fieldLabel()}>Which community should answer?</span>
                        <strong style={{ color: "#07172C", fontSize: 15 }}>
                          {firstTruthy(selectedConfirmationCommunity.community_name, communityLabel)}
                        </strong>
                      </div>
                    ) : null}

                    <label style={{ display: "grid", gap: 6 }}>
                      <span style={fieldLabel()}>Requester label</span>
                      <input
                        value={requesterLabel}
                        onChange={(event) => setRequesterLabel(event.target.value)}
                        placeholder="Merchant counter check"
                        maxLength={120}
                        style={textInput(compact)}
                      />
                    </label>

                    <div style={{ display: "grid", gridTemplateColumns: compact ? "1fr" : "0.62fr 1fr", gap: 8 }}>
                      <label style={{ display: "grid", gap: 6 }}>
                        <span style={fieldLabel()}>Optional return</span>
                        <select
                          value={callbackChannel}
                          onChange={(event) => {
                            const next = event.target.value as CommunityConfirmationCallbackDraft["callbackChannel"];
                            setCallbackChannel(next);
                            if (next === "none") {
                              setCallbackConsent(false);
                              setCallbackContact("");
                            }
                          }}
                          style={selectInput(compact)}
                        >
                          <option value="none">Result link only</option>
                          <option value="sms">SMS later</option>
                          <option value="whatsapp">WhatsApp later</option>
                        </select>
                      </label>

                      <label style={{ display: "grid", gap: 6 }}>
                        <span style={fieldLabel()}>Business number</span>
                        <input
                          value={callbackContact}
                          onChange={(event) => setCallbackContact(event.target.value)}
                          placeholder="Use +E164 format"
                          disabled={callbackChannel === "none"}
                          maxLength={64}
                          style={{
                            ...textInput(compact),
                            opacity: callbackChannel === "none" ? 0.62 : 1,
                          }}
                        />
                      </label>
                    </div>

                    {callbackChannel !== "none" ? (
                      <label
                        style={{
                          display: "flex",
                          gap: 8,
                          alignItems: "flex-start",
                          color: "#334155",
                          fontSize: 12,
                          fontWeight: 850,
                          lineHeight: 1.4,
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={callbackConsent}
                          onChange={(event) => setCallbackConsent(event.target.checked)}
                          style={{ marginTop: 2 }}
                        />
                        <span>
                          I agree that this business number can receive this confirmation result when SMS or WhatsApp delivery is configured.
                        </span>
                      </label>
                    ) : null}

                    {requesterCallback?.requested ? (
                      <div style={paperStatusPill("limited")}>
                        {firstTruthy(requesterCallback.channel, "Callback")} captured, contact {firstTruthy(requesterCallback.contact_masked, "masked")}. {firstTruthy(requesterCallback.delivery_status, "not configured")}
                      </div>
                    ) : null}
                  </div>

                  <PrimaryButton
                    type="button"
                    onClick={() =>
                      onRequestCommunityPulse({
                        requesterExternalLabel: requesterLabel,
                        callbackChannel,
                        callbackContact,
                        callbackConsent,
                        confirmationCommunityId: selectedConfirmationCommunityId,
                      })
                    }
                    busy={confirmationBusy}
                    busyLabel="Requesting..."
                    fullWidth
                    stableHeight={56}
                    debugId="trust-slip-verify.community-confirmation.request"
                    disabled={Boolean(requestLockedReason) || callbackBlocked}
                  >
                    Request instant confirmation
                  </PrimaryButton>
                  {callbackBlocked ? (
                    <div style={{ ...documentMetaCard("#FFF7E6"), border: "1px solid rgba(245,158,11,0.24)" }}>
                      <div style={{ color: "#92400E", fontWeight: 1000, fontSize: 13 }}>
                        Consent needed
                      </div>
                      <p style={{ margin: "7px 0 0", color: "#334155", fontWeight: 850, lineHeight: 1.45 }}>
                        Keep result-link only, or tick consent before adding a return number.
                      </p>
                    </div>
                  ) : null}
                  {requestLockedReason ? (
                    <div
                      style={{
                        ...documentMetaCard("#FFF7E6"),
                        border: "1px solid rgba(245,158,11,0.24)",
                      }}
                    >
                      <div style={{ color: "#92400E", fontWeight: 1000, fontSize: 13 }}>
                        Why this is locked
                      </div>
                      <p style={{ margin: "7px 0 0", color: "#334155", fontWeight: 850, lineHeight: 1.45 }}>
                        {requestLockedReason}
                      </p>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
            </div>
          ) : null}

          {!isLite ? publicActions : null}
        </div>
        </TrustDocumentDisclosureSection>
      </div>

      <footer
        style={{
          position: "relative",
          overflow: "hidden",
          display: "grid",
          gridTemplateColumns: compact ? "58px minmax(0, 1fr)" : "86px minmax(0, 1fr) 80px",
          gap: 18,
          alignItems: "center",
          padding: compact ? "18px 22px" : "24px 44px",
          background: "linear-gradient(135deg, #061827 0%, #082A48 100%)",
          color: "#FFFFFF",
        }}
      >
        <span
          aria-hidden
          style={{
            width: 58,
            height: 58,
            borderRadius: 14,
            border: "1px solid rgba(246,215,122,0.5)",
            color: "#F6D77A",
            display: "grid",
            placeItems: "center",
          }}
        >
          <GsnRealisticIcon name="trust-shield" size={50} decorative />
        </span>
        <div>
          <div style={{ color: "#F6D77A", fontSize: compact ? 15 : 18, fontWeight: 1000 }}>
            GSN Trust Evidence
          </div>
          <div style={{ marginTop: 4, color: "#DCE8F4", fontSize: compact ? 13 : 16, lineHeight: 1.35, fontWeight: 780 }}>
            decision evidence first, private details protected, the recipient decides with the record in front of them.
          </div>
        </div>
        {!compact ? <GsnRealisticIcon name="public-globe" size={66} decorative /> : null}
      </footer>
    </section>
  );
}
