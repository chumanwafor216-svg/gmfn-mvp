import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import ExplainToggle from "../components/ExplainToggle";
import CommunityProofPanel from "../components/CommunityProofPanel";
import NextActionGuide from "../components/NextActionGuide";
import PageTopNav from "../components/PageTopNav";
import {
  CardActionRow,
  PrimaryButton,
  SecondaryButton,
  StableCtaLink,
  StableDisclosureSummary,
  SubtleButton,
} from "../components/StableButton";
import { GsnLegacyIcon, type GsnIconName } from "../components/GsnLegacyIcon";
import {
  TrustPaperSecurityFooter,
  TrustPaperWatermark,
} from "../components/TrustPaperMarks";
import {
  TrustDocumentBoundaryPanel,
  TrustDocumentConfidenceRibbon,
  TrustDocumentFingerprint,
  TrustDocumentSecurityPanel,
  type TrustDocumentPanelItem,
  type TrustDocumentRibbonItem,
} from "../components/TrustDocumentLanguage";
import TrustDocumentActionGuide from "../components/TrustDocumentActionGuide";
import TrustDocumentFamilyMap from "../components/TrustDocumentFamilyMap";
import TrustDocumentUseCases from "../components/TrustDocumentUseCases";
import TrustSlipReaderBlock from "../components/TrustSlipReaderBlock";
import { emitActionError, emitActionSuccess } from "../lib/actionResponseProtocol";
import * as api from "../lib/api";
import {
  compactDecisionPackBoundaries,
  compactDecisionPackEvidence,
  compactDecisionPackConfirmation,
  decisionPackConfirmationMechanics,
  buildDecisionPackDecisionReading,
  compactDecisionPackMissingLinks,
  compactDecisionPackSources,
  DEFAULT_DECISION_PACK,
  GSN_DECISION_PACKS,
  type DecisionPackKey,
} from "../lib/decisionPacks";
import { navigateWithOrigin } from "../lib/nav";
import { resolveSharedProfileImage } from "../lib/profileImage";
import { publicCommunityMemberCredentialPath } from "../lib/publicLinks";
import { resolveCtaTarget, type CtaIntent } from "../lib/ctaTargets";
import { revealElementWithoutJump } from "../lib/mobileRevealStability";
import { buildTrustSlipActionGuide } from "../lib/trustDocumentActionGuide";
import { buildTrustDocumentFamilyItems } from "../lib/trustDocumentFamilyMap";
import { buildTrustDocumentUseCaseItems } from "../lib/trustDocumentUseCases";
import { buildTrustSlipGuideItems } from "../lib/trustDocumentGuide";
import { buildTrustSlipShareText } from "../lib/trustDocumentSnapshots";
import {
  getMerchantLink,
  merchantReleaseDeskPath,
  type MerchantLinkResponse,
} from "../lib/merchantChannel";
import {
  getTrustBandShortLabel,
  getTrustEvidenceLanguage,
  normalizeTrustBand,
  TRUST_BAND_SHORT_LABELS,
} from "../lib/trustBandLanguage";
import { trustRiskFlagLabel } from "../lib/trustEventLanguage";


const LazyQRCodeSVG = React.lazy(async () => {
  const module = await import("qrcode.react");
  return { default: module.QRCodeSVG };
});

const TrustSlipDecisionPackPrivatePreview = React.lazy(() => import("./trustSlip/TrustSlipDecisionPackPrivatePreview"));

type NoticeTone = "success" | "error";

type CollapseState = {
  nextActions: boolean;
  actionGuide: boolean;
  family: boolean;
  useCases: boolean;
  summary: boolean;
  reader: boolean;
  decisionPackMechanics: boolean;
  decisionPackPrivatePreview: boolean;
  practicalEvidence: boolean;
  merchantVerify: boolean;
  merchantView: boolean;
  evidence: boolean;
  notes: boolean;
};

type MerchantSummary = {
  gmfn_id?: string | null;
  code?: string | null;
  trust_limit?: string | null;
  currency?: string | null;
  cci_score?: string | null;
  cci_band?: string | null;
  sponsor_count?: number | null;
  display_name?: string | null;
  community?: string | null;
  band?: string | null;
  expires_at?: string | null;
  expiry_policy?: string | null;
  phone_recorded?: boolean | null;
  phone_verified?: boolean | null;
  photo_recorded?: boolean | null;
  bank_details_recorded?: boolean | null;
  profile_image_url?: string | null;
  relationship_evidence_summary?: Record<string, any> | null;
  community_global_id?: string | null;
  holder_role?: string | null;
  active_member_count?: string | number | null;
  member_witness_count?: string | number | null;
  membership_strength_label?: string | null;
  membership_renewal_status_label?: string | null;
  membership_valid_until?: string | null;
  next_witness_renewal_at?: string | null;
  next_witness_renewal_status_label?: string | null;
  membership_currentness_label?: string | null;
  membership_currentness_scope?: string | null;
  community_activity_count?: string | number | null;
  community_activity_latest_at?: string | null;
  community_activity_categories?: string[] | null;
  community_activity_label?: string | null;
  community_participation_evidence?: CommunityParticipationEvidence | null;
  cci_explainer?: Record<string, any> | null;
  identity_status_label?: string | null;
  bank_verified?: boolean | null;
  bank_evidence_status?: string | null;
  bank_verification_label?: string | null;
  passport_recorded?: boolean | null;
  passport_verified?: boolean | null;
  passport_verification_label?: string | null;
  official_id_recorded?: boolean | null;
  official_id_verified?: boolean | null;
  official_id_label?: string | null;
  community_identity_confirmed?: boolean | null;
  community_identity_label?: string | null;
};

type MerchantView = {
  visibility_level?: string | null;
  verified?: boolean | null;
  active?: boolean | null;
  is_current?: boolean | null;
  status?: string | null;
  code?: string | null;
  gmfn_id?: string | null;
  display_name?: string | null;
  profile_image_url?: string | null;
  community?: string | null;
  identity_context?: Record<string, any> | null;
  community_context?: Record<string, any> | null;
  relationship_evidence_summary?: Record<string, any> | null;
  cci_explainer?: Record<string, any> | null;
  identity_status_label?: string | null;
  community_global_id?: string | null;
  holder_role?: string | null;
  active_member_count?: string | number | null;
  member_witness_count?: string | number | null;
  membership_strength_label?: string | null;
  membership_renewal_status_label?: string | null;
  membership_valid_until?: string | null;
  next_witness_renewal_at?: string | null;
  next_witness_renewal_status_label?: string | null;
  membership_currentness_label?: string | null;
  membership_currentness_scope?: string | null;
  community_activity_count?: string | number | null;
  community_activity_latest_at?: string | null;
  community_activity_categories?: string[] | null;
  community_activity_label?: string | null;
  community_participation_evidence?: CommunityParticipationEvidence | null;
  band?: string | null;
  trust_limit?: string | null;
  currency?: string | null;
  expires_at?: string | null;
  expiry_policy?: string | null;
  phone_recorded?: boolean | null;
  phone_verified?: boolean | null;
  photo_recorded?: boolean | null;
  bank_details_recorded?: boolean | null;
  bank_verified?: boolean | null;
  bank_evidence_status?: string | null;
  bank_verification_label?: string | null;
  passport_recorded?: boolean | null;
  passport_verified?: boolean | null;
  passport_verification_label?: string | null;
  official_id_recorded?: boolean | null;
  official_id_verified?: boolean | null;
  official_id_label?: string | null;
  community_identity_confirmed?: boolean | null;
  community_identity_label?: string | null;
  merchant_summary?: MerchantSummary | null;
  not_a_bank_guarantee?: boolean | null;
  no_auto_debit?: boolean | null;
  disclaimer?: string | null;
  cci_score?: string | null;
  cci_band?: string | null;
  sponsor_count?: number | null;
  sponsors?: any[];
};

type CapacityContext = {
  available_guarantee_capacity?: string | null;
  current_locked_guarantees?: string | null;
  overexposure_ratio?: string | null;
  risk_level?: string | null;
  reasons?: string[];
};

type CommunityParticipationEvidence = {
  evidence_count?: string | number | null;
  latest_at?: string | null;
  categories?: string[] | null;
  category_counts?: Array<{ label?: string | null; count?: string | number | null }> | null;
  response_counts?: Record<string, string | number | null> | null;
  response_total?: string | number | null;
  attendance_count?: string | number | null;
  status_label?: string | null;
  plain_language?: string | null;
  boundary?: string | null;
  rows?: Array<{ label?: string | null; value?: string | number | null }> | null;
};

type EvidenceSummary = {
  capacity_context?: CapacityContext | null;
  readiness_context?: Record<string, any> | null;
  community_participation?: CommunityParticipationEvidence | null;
  commitment_discipline?: Record<string, any> | null;
  personal_commitment_discipline?: Record<string, any> | null;
  human_terms?: Record<string, string> | null;
};

type CommunityConfirmationSummary = {
  community_status?: string | null;
  community_name?: string | null;
  community_id?: string | number | null;
  community_code?: string | null;
  approval_type?: string | null;
  active_member_count?: string | number | null;
  contactable_reference_count?: string | number | null;
  sponsor_signal_count?: string | number | null;
  last_community_confirmation?: string | null;
  relay_available?: boolean | null;
  instant_pulse_available?: boolean | null;
  request_action?: string | null;
  plain_language?: string | null;
};

type TrustSlipSummary = {
  verified?: boolean | null;
  active?: boolean | null;
  user_id?: number | null;
  clan_id?: number | null;
  gmfn_id?: string | null;
  display_name?: string | null;
  profile_image_url?: string | null;
  identity_context?: Record<string, any> | null;
  community_context?: Record<string, any> | null;
  relationship_evidence_summary?: Record<string, any> | null;
  community_confirmation?: CommunityConfirmationSummary | null;
  cci_explainer?: Record<string, any> | null;
  identity_verified?: boolean | null;
  identity_status_label?: string | null;
  community?: string | null;
  owner?: {
    user_id?: number | null;
    gmfn_id?: string | null;
    email?: string | null;
    phone_e164?: string | null;
    phone_verified?: boolean | null;
  } | null;
  phone_e164?: string | null;
  phone_recorded?: boolean | null;
  phone_verified?: boolean | null;
  photo_recorded?: boolean | null;
  bank_details_recorded?: boolean | null;
  bank_verified?: boolean | null;
  bank_evidence_status?: string | null;
  bank_verification_label?: string | null;
  passport_recorded?: boolean | null;
  passport_verified?: boolean | null;
  passport_verification_label?: string | null;
  official_id_recorded?: boolean | null;
  official_id_verified?: boolean | null;
  official_id_label?: string | null;
  community_identity_confirmed?: boolean | null;
  community_identity_label?: string | null;
  level?: string | null;
  band?: string | null;
  level_label?: string | null;
  lifetime_trust?: string | null;
  standing_score?: string | null;
  trust_score?: string | null;
  trust_slip_limit?: string | null;
  trust_limit?: string | null;
  currency?: string | null;
  status?: string | null;
  code?: string | null;
  created_at?: string | null;
  issued_at?: string | null;
  expires_at?: string | null;
  expiry_policy?: string | null;
  last_release_at?: string | null;
  last_full_repayment_at?: string | null;
  days_since_last_full_repayment?: number | null;
  cci_score?: string | null;
  cci_band?: string | null;
  graph_score?: string | null;
  active_clan_count?: number | null;
  sponsor_count?: number | null;
  unique_counterparties?: number | null;
  risk_flags?: string[];
  sponsors?: any[];
  internal_contacts?: any[];
  evidence_summary?: EvidenceSummary | null;
  merchant_summary?: MerchantSummary | null;
  merchant_visibility_level?: string | null;
  visibility_options?: string[];
  is_current?: boolean | null;
  reason?: string | null;
  detail?: string | null;
  issued_reason?: string | null;
  supersedes_trust_slip_id?: number | null;
  superseded_by_trust_slip_id?: number | null;
  not_a_bank_guarantee?: boolean | null;
  no_auto_debit?: boolean | null;
  disclaimer?: string | null;
  generated_at?: string | null;
  merchant_view?: MerchantView | null;
  verification_token?: string | null;
  verification_code?: string | null;
  token?: string | null;
  public_verify_url?: string | null;
  trust_slip_details_pending?: boolean | null;
  community_id?: string | number | null;
  community_global_id?: string | null;
  community_code?: string | null;
  clan_code?: string | null;
  holder_role?: string | null;
  community_member_count?: string | number | null;
  active_member_count?: string | number | null;
  member_witness_count?: string | number | null;
  membership_strength_label?: string | null;
  membership_renewal_status_label?: string | null;
  membership_valid_until?: string | null;
  next_witness_renewal_at?: string | null;
  next_witness_renewal_status_label?: string | null;
  membership_currentness_label?: string | null;
  membership_currentness_scope?: string | null;
  community_activity_count?: string | number | null;
  community_activity_latest_at?: string | null;
  community_activity_categories?: string[] | null;
  community_activity_label?: string | null;
  community_participation_evidence?: CommunityParticipationEvidence | null;
  total_member_count?: string | number | null;
};

type TrustSlipPageData = {
  me: any | null;
  clan: any | null;
  clans: TrustSlipCommunityOption[];
  summary: TrustSlipSummary | null;
};

type TrustSlipCommunityOption = {
  id: string;
  label: string;
  ref: string;
};

type TrustSlipDecisionPackAccessRow = {
  id: string;
  code: string;
  decisionPack: string;
  accessPurpose: string;
  recipientQuestion: string;
  decisionFocus: string;
  accessScope: string;
  source: string;
  visibilityLevel: string;
  status: string;
  createdAt: string;
};

type TrustSlipDecisionPackConsentShareRow = {
  id: string;
  code: string;
  decisionPack: string;
  accessPurpose: string;
  recipientQuestion: string;
  decisionFocus: string;
  consentScope: string;
  source: string;
  exportFormat: string;
  categoryCount: number;
  eventRefCount: number;
  status: string;
  createdAt: string;
};
type TrustSlipDecisionPackEvidenceRef = {
  id: string;
  label: string;
  createdAt: string;
  scope: string;
  safeMeta: Record<string, string>;
};

type TrustSlipDecisionPackEvidenceSignal = {
  key: string;
  label: string;
  evidenceCount: number;
  decisionUse: string;
};

type TrustSlipDecisionPackEvidenceCategory = {
  key: string;
  label: string;
  status: string;
  evidenceCount: number;
  latestAt: string;
  source: string;
  decisionUse: string;
  evidenceSignals: TrustSlipDecisionPackEvidenceSignal[];
  eventRefs: TrustSlipDecisionPackEvidenceRef[];
};

type TrustSlipDecisionPackDeclaredClaim = {
  key: string;
  label: string;
  status: string;
  value: string;
  source: string;
  evidenceCount: number;
  decisionUse: string;
};

type TrustSlipDecisionPackRecordPointer = {
  key: string;
  label: string;
  status: string;
  value: string;
  source: string;
  evidenceCount: number;
  decisionUse: string;
};

type TrustSlipDecisionPackHousingReferencePointer = {
  key: string;
  label: string;
  status: string;
  value: string;
  source: string;
  evidenceCount: number;
  decisionUse: string;
};

type TrustSlipDecisionPackGuaranteeOutcomePointer = {
  key: string;
  label: string;
  status: string;
  value: string;
  source: string;
  evidenceCount: number;
  decisionUse: string;
};

type TrustSlipDecisionPackFulfillmentOutcomePointer = {
  key: string;
  label: string;
  status: string;
  value: string;
  source: string;
  evidenceCount: number;
  decisionUse: string;
};

type TrustSlipDecisionPackConfirmationPointer = {
  key: string;
  label: string;
  status: string;
  value: string;
  source: string;
  evidenceCount: number;
  decisionUse: string;
};

type TrustSlipDecisionPackCompletedWorkPointer = {
  key: string;
  label: string;
  status: string;
  value: string;
  source: string;
  evidenceCount: number;
  decisionUse: string;
};

type TrustSlipDecisionPackDemandRequestOutcomePointer = {
  key: string;
  label: string;
  status: string;
  value: string;
  source: string;
  evidenceCount: number;
  decisionUse: string;
};

type TrustSlipDecisionPackIssueResolutionPointer = {
  key: string;
  label: string;
  status: string;
  value: string;
  source: string;
  evidenceCount: number;
  decisionUse: string;
};

type TrustSlipVisibilityScope = "community_specific" | "all_visible_communities";
type TrustSlipPaperPackKey = "share" | "holder" | "community" | "evidence" | "limits";

type TrustSlipDecisionPackEvidenceExtract = {
  source: string;
  decisionPack: string;
  accessPurpose: string;
  recipientQuestion: string;
  evidenceScope: {
    readingScope: string;
    includedActiveCommunityCount: number | null;
    includesHolderLevelRecords: boolean;
    publicSummary: string;
    boundary: string;
  };
  categories: TrustSlipDecisionPackEvidenceCategory[];
  declaredClaims: TrustSlipDecisionPackDeclaredClaim[];
  declarationBoundaryNote: string;
  recordPointers: TrustSlipDecisionPackRecordPointer[];
  recordPointerBoundaryNote: string;
  housingReferencePointers: TrustSlipDecisionPackHousingReferencePointer[];
  housingReferenceBoundaryNote: string;
  guaranteeOutcomePointers: TrustSlipDecisionPackGuaranteeOutcomePointer[];
  guaranteeOutcomeBoundaryNote: string;
  fulfillmentOutcomePointers: TrustSlipDecisionPackFulfillmentOutcomePointer[];
  fulfillmentOutcomeBoundaryNote: string;
  completedWorkPointers: TrustSlipDecisionPackCompletedWorkPointer[];
  completedWorkBoundaryNote: string;
  demandRequestOutcomePointers: TrustSlipDecisionPackDemandRequestOutcomePointer[];
  demandRequestOutcomeBoundaryNote: string;
  confirmationPointers: TrustSlipDecisionPackConfirmationPointer[];
  confirmationPointerBoundaryNote: string;
  issueResolutionPointers: TrustSlipDecisionPackIssueResolutionPointer[];
  issueResolutionBoundaryNote: string;
  privacyNote: string;
  boundaryNote: string;
};

type CommunityConfirmationOutcome = {
  public_token?: string | null;
  status?: string | null;
  mode?: string | null;
  visible_summary?: string | null;
  privacy_note?: string | null;
  decision_note?: string | null;
  community_response?: {
    requests_sent?: number | null;
    active_member_count?: number | null;
    responses_received?: number | null;
    confirmed_known_count?: number | null;
    caution_count?: number | null;
    objection_count?: number | null;
    community_confidence?: string | null;
    private_contacts_exposed?: boolean | null;
  } | null;
};

const TRUST_SLIP_UI_STORAGE_KEY = "gmfn.trustSlip.sections.v7";
const GSN_EXEC_SUMMARY_URL = "/GSN_FINAL_WHITE.pdf";
const TRUST_SLIP_MOBILE_SCROLL_CLEARANCE = 116;
const FETCH_FIRST_JSON_TIMEOUT_MS = 30000;
const TRUST_SLIP_SUMMARY_STARTUP_CACHE_MS = 2500;

type TrustSlipSummaryStartupCache = {
  key: string;
  value: any;
  storedAt: number;
};

let trustSlipSummaryStartupCache: TrustSlipSummaryStartupCache | null = null;
let trustSlipSummaryInFlight: { key: string; promise: Promise<any | null> } | null = null;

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

function rowsOf(raw: any): any[] {
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw?.items)) return raw.items;
  if (Array.isArray(raw?.rows)) return raw.rows;
  if (Array.isArray(raw?.communities)) return raw.communities;
  if (Array.isArray(raw?.clans)) return raw.clans;
  if (Array.isArray(raw?.memberships)) return raw.memberships;
  return [];
}

function normalizeTrustSlipCommunityOption(row: any): TrustSlipCommunityOption | null {
  if (!row || typeof row !== "object") return null;

  const community = row?.community || row?.clan || row?.marketplace_community || null;
  const id = firstTruthy(
    row?.id,
    row?.clan_id,
    row?.community_id,
    row?.membership?.clan_id,
    community?.id,
    community?.clan_id,
    community?.community_id
  );
  if (!id) return null;

  const label = firstTruthy(
    row?.label,
    row?.marketplace_name,
    row?.name,
    row?.display_name,
    row?.title,
    row?.community_name,
    row?.clan_name,
    community?.label,
    community?.marketplace_name,
    community?.name,
    community?.display_name,
    community?.title,
    community?.community_name,
    `Community ${id}`
  );
  const ref = firstTruthy(
    row?.ref,
    row?.community_global_id,
    row?.community_code,
    row?.clan_code,
    row?.code,
    community?.community_global_id,
    community?.community_code,
    community?.clan_code,
    community?.code,
    id
  );

  return { id, label, ref };
}

function uniqueTrustSlipCommunityOptions(rows: any[]): TrustSlipCommunityOption[] {
  const seen = new Set<string>();
  const options: TrustSlipCommunityOption[] = [];

  rows.forEach((row) => {
    const option = normalizeTrustSlipCommunityOption(row);
    if (!option || seen.has(option.id)) return;
    seen.add(option.id);
    options.push(option);
  });

  return options;
}

function trustSlipCodeFromResult(value: any): string {
  if (!value || typeof value !== "object") return "";
  return firstTruthy(
    value.code,
    value.trust_slip_code,
    value.verification_code,
    value.verification_token,
    value.token,
    value?.item?.code,
    value?.item?.trust_slip_code,
    value?.trust_slip?.code,
    value?.trust_slip?.trust_slip_code,
    value?.summary?.code,
    value?.summary?.verification_code,
    value?.data?.code,
    value?.data?.verification_code
  );
}

function trustSlipArtifactIdFromResult(value: any): string {
  if (!value || typeof value !== "object") return "";
  return firstTruthy(
    value.id,
    value.trust_slip_id,
    value.trustSlipId,
    value?.item?.id,
    value?.item?.trust_slip_id,
    value?.trust_slip?.id,
    value?.trust_slip?.trust_slip_id,
    value?.summary?.id,
    value?.summary?.trust_slip_id,
    value?.data?.id,
    value?.data?.trust_slip_id,
    value?.merchant_view?.id,
    value?.merchant_view?.trust_slip_id
  );
}

function trustSlipCommunityIdFromResult(value: any): number {
  if (!value || typeof value !== "object") return 0;
  return positiveNumberId(
    firstTruthy(
      value.community_id,
      value.clan_id,
      value?.item?.community_id,
      value?.item?.clan_id,
      value?.trust_slip?.community_id,
      value?.trust_slip?.clan_id,
      value?.summary?.community_id,
      value?.summary?.clan_id,
      value?.data?.community_id,
      value?.data?.clan_id,
      value?.merchant_view?.community_id,
      value?.merchant_view?.clan_id,
      value?.merchant_summary?.community_id,
      value?.merchant_summary?.clan_id
    )
  );
}

function trustSlipIssuedTime(value: any): number {
  const raw = firstTruthy(value?.issued_at, value?.created_at, value?.merchant_view?.issued_at, value?.merchant_view?.created_at);
  if (!raw) return 0;
  const parsed = new Date(raw).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function trustSlipIsUsableCurrentArtifact(value: any): boolean {
  if (!trustSlipCodeFromResult(value)) return false;
  const status = firstTruthy(value?.status, value?.merchant_view?.status).toLowerCase();
  if (["expired", "revoked", "frozen"].includes(status)) return false;
  const activeFlag = firstFlag(value?.active, value?.merchant_view?.active);
  if (activeFlag === false) return false;
  const currentFlag = firstFlag(value?.is_current, value?.merchant_view?.is_current);
  if (currentFlag === false) return false;
  return !isPastDate(firstTruthy(value?.expires_at, value?.merchant_view?.expires_at));
}

function trustSlipRecordsMatch(left: any, right: any): boolean {
  const leftId = trustSlipArtifactIdFromResult(left);
  const rightId = trustSlipArtifactIdFromResult(right);
  if (leftId && rightId && leftId !== rightId) return false;

  const leftCode = trustSlipCodeFromResult(left);
  const rightCode = trustSlipCodeFromResult(right);
  if (leftCode && rightCode && leftCode !== rightCode) return false;

  const leftCommunityId = trustSlipCommunityIdFromResult(left);
  const rightCommunityId = trustSlipCommunityIdFromResult(right);
  if (leftCommunityId && rightCommunityId && leftCommunityId !== rightCommunityId) return false;

  return true;
}

function secondarySummaryCanReplaceConfirmedRecord(
  secondary: TrustSlipSummary,
  confirmedSummary: TrustSlipSummary
): boolean {
  if (!trustSlipIsUsableCurrentArtifact(secondary)) return false;
  const secondaryCommunityId = trustSlipCommunityIdFromResult(secondary);
  const confirmedCommunityId = trustSlipCommunityIdFromResult(confirmedSummary);
  if (secondaryCommunityId && confirmedCommunityId && secondaryCommunityId !== confirmedCommunityId) return false;

  const secondaryIssuedAt = trustSlipIssuedTime(secondary);
  const confirmedIssuedAt = trustSlipIssuedTime(confirmedSummary);
  return Boolean(secondaryIssuedAt && confirmedIssuedAt && secondaryIssuedAt > confirmedIssuedAt);
}
function trustSlipReissueSuccessNotice(value: any): string {
  if (value && typeof value === "object") {
    if (value.issued === true || value.reissued === true) {
      return "Your TrustSlip is ready.";
    }

    const detail = safeStr(value.detail);
    if (
      value.issued === false ||
      value.reissued === false ||
      /no material trustslip change/i.test(detail)
    ) {
      return "Your TrustSlip is already up to date.";
    }
  }

  return "Your TrustSlip is ready.";
}
function parseTrustSlipIssueBlocker(error: any): any | null {
  const candidates = [
    error?.detail,
    error?.message,
    error?.response?.data?.detail,
    error?.response?.data?.message,
    error?.data?.detail,
    error?.data?.message,
  ];

  for (const candidate of candidates) {
    if (!candidate) continue;
    if (typeof candidate === "object") return candidate;
    const text = safeStr(candidate);
    if (!text) continue;
    try {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed === "object") return parsed;
    } catch {
      continue;
    }
  }

  return null;
}

function trustSlipIssueNoticeText(error: any): string {
  const blocker = parseTrustSlipIssueBlocker(error);
  const code = safeStr(blocker?.code || blocker?.reason).toLowerCase();

  if (code === "phone_unverified") {
    return "Verify your phone first so GSN can issue your TrustSlip.";
  }
  if (
    code === "selected_community_not_found" ||
    code === "selected_community_inactive" ||
    code === "selected_community_membership_required" ||
    code === "community_membership_required"
  ) {
    return firstTruthy(
      blocker?.message,
      "Choose an active community before issuing TrustSlip."
    );
  }
  if (code === "trustslip_not_reissuable") {
    return firstTruthy(
      blocker?.message,
      "This TrustSlip cannot be reissued in its current state."
    );
  }
  if (code === "trustslip_issue_blocked" || code === "account_not_found") {
    return firstTruthy(
      blocker?.message,
      "TrustSlip could not be issued right now. Check phone and community, then try again."
    );
  }

  const messageText = firstTruthy(
    blocker?.message,
    blocker?.detail,
    error?.message,
    error?.data?.message,
    error?.data?.detail
  );
  const messageLower = messageText.toLowerCase();
  if (
    messageLower.includes("valid integer") ||
    messageLower.includes("parse string as an integer") ||
    messageLower.includes("community_id") ||
    messageLower.includes("clan_id")
  ) {
    return "TrustSlip could not be generated because the community choice was not sent correctly. Choose a listed community and try again.";
  }

  const status = Number(error?.status || error?.response?.status || 0);
  if (status >= 500) {
    return "Some TrustSlip information couldn't be loaded right now. Try again in a moment.";
  }

  return firstTruthy(
    blocker?.message,
    blocker?.detail,
    error?.message,
    "TrustSlip could not refresh. Try again in a moment."
  );
}
function isMissingHolderName(value: any): boolean {
  const text = safeStr(value).toLowerCase();
  return [
    "-",
    "member name not set",
    "name not set",
    "name not shown",
    "not set",
    "not shown",
    "unknown",
  ].includes(text);
}

function trustSlipHolderReferenceFingerprint(...values: unknown[]): string {
  const input = values.map((value) => safeStr(value)).join("|") || "gsn-trustslip-holder";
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

function firstStringList(...values: any[]): string[] {
  for (const value of values) {
    if (!Array.isArray(value)) continue;
    const items = value.map((item) => safeStr(item)).filter(Boolean);
    if (items.length) return items;
  }
  return [];
}

function firstFlag(...values: any[]): boolean | null {
  for (const value of values) {
    if (value === true || value === false) return value;
    if (value === 1 || value === "1") return true;
    if (value === 0 || value === "0") return false;

    const text = safeStr(value).toLowerCase();
    if (text === "true" || text === "yes") return true;
    if (text === "false" || text === "no") return false;
  }

  return null;
}

function hasFlag(...values: any[]): boolean {
  return firstFlag(...values) === true;
}

function safeDateTime(x: any): string {
  const raw = safeStr(x);
  if (!raw) return "";
  const d = new Date(raw);
  if (!Number.isFinite(d.getTime())) return raw;
  return d.toLocaleString();
}

function isPastDate(value: any): boolean {
  const raw = safeStr(value);
  if (!raw) return false;
  const d = new Date(raw);
  return Number.isFinite(d.getTime()) && d.getTime() < Date.now();
}

function countText(value: any): string {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? String(n) : "0";
}

function numericCount(value: any): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function normalizeDecisionPackEvidenceSignals(row: any): TrustSlipDecisionPackEvidenceSignal[] {
  const signals = Array.isArray(row?.evidence_signals)
    ? row.evidence_signals
    : Array.isArray(row?.evidenceSignals)
      ? row.evidenceSignals
      : [];
  return signals
    .map((signal: any) => ({
      key: firstTruthy(signal?.key, signal?.label),
      label: firstTruthy(signal?.label, "Evidence signal"),
      evidenceCount: numericCount(signal?.evidence_count ?? signal?.evidenceCount),
      decisionUse: firstTruthy(
        signal?.decision_use,
        signal?.decisionUse,
        "Use this as a holder-consented activity signal only; ask for live confirmation before relying."
      ),
    }))
    .filter((signal: TrustSlipDecisionPackEvidenceSignal) => signal.key || signal.label)
    .slice(0, 5);
}

function positiveNumberId(value: any): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function countOrNotProvided(value: any): string {
  if (value === null || value === undefined || value === "") return "Not provided";
  const n = Number(value);
  return Number.isFinite(n) ? `${n} recorded` : safeStr(value);
}

function publicEvidenceStatusLabel(scoreOrBand: any, fallbackBand?: any): string {
  const directBandLabel = getTrustBandShortLabel(scoreOrBand);
  if (directBandLabel !== "Not shown") return directBandLabel;

  const fallbackBandLabel = getTrustBandShortLabel(fallbackBand);
  if (fallbackBandLabel !== "Not shown") return fallbackBandLabel;

  const score = Number(scoreOrBand);
  if (!Number.isFinite(score)) return "Evidence not shown";
  if (score >= 80) return "Strong evidence";
  if (score >= 60) return "Good evidence";
  if (score >= 40) return "Mixed evidence";
  if (score >= 20) return "Evidence building";
  return "Insufficient evidence";
}

function compactEvidenceStatusLabel(labelText: string): string {
  switch (safeStr(labelText).toLowerCase()) {
    case "strong evidence":
      return "Strong";
    case "good evidence":
      return "Good";
    case "mixed evidence":
      return "Mixed";
    case "evidence building":
      return "Building";
    case "insufficient evidence":
      return "Insufficient";
    default:
      return safeStr(labelText) || "Not shown";
  }
}

function apiBase(): string {
  const raw =
    (typeof import.meta !== "undefined" &&
      (import.meta as any)?.env &&
      (import.meta as any).env.VITE_API_BASE_URL) ||
    "/api";
  return String(raw || "").trim().replace(/\/+$/, "");
}

function joinUrl(root: string, path: string): string {
  const cleanRoot = safeStr(root).replace(/\/+$/, "");
  const cleanPath = safeStr(path).startsWith("/")
    ? safeStr(path)
    : `/${safeStr(path)}`;

  return `${cleanRoot}${cleanPath}`;
}

function toFrontendAbsoluteUrl(pathOrUrl: string): string {
  const raw = safeStr(pathOrUrl);
  if (!raw) return "";

  try {
    const base =
      typeof window !== "undefined" && window.location?.origin
        ? window.location.origin
        : "";
    const url = new URL(raw, base || "https://gsn.local");
    const path = `${url.pathname}${url.search}${url.hash}`;
    return base ? `${base}${path}` : path;
  } catch {
    return raw;
  }
}

function trustSlipVerifyFrontendPath(code: string, fallback = ""): string {
  const cleanCode = safeStr(code);
  if (cleanCode) {
    return `/t/${encodeURIComponent(cleanCode)}`;
  }

  const rawFallback = safeStr(fallback);
  if (!rawFallback) return "";

  try {
    const url = new URL(rawFallback, "https://gsn.local");
    const oldVerifyMatch = url.pathname.match(/^\/trust-slips\/verify\/([^/]+)/);
    if (oldVerifyMatch?.[1]) {
      return `/t/${encodeURIComponent(decodeURIComponent(oldVerifyMatch[1]))}${url.search}${url.hash}`;
    }
    if (url.pathname.startsWith("/t/")) {
      return `${url.pathname}${url.search}${url.hash}`;
    }
    if (url.pathname.startsWith("/trust-slips/verify")) {
      return `${url.pathname}${url.search}${url.hash}`;
    }
  } catch {
    // Fall through to the raw fallback below.
  }

  const oldRawMatch = rawFallback.match(/^\/trust-slips\/verify\/([^/?#]+)/);
  if (oldRawMatch?.[1]) {
    return `/t/${encodeURIComponent(decodeURIComponent(oldRawMatch[1]))}`;
  }

  return rawFallback.startsWith("/t/") ? rawFallback : "";
}

async function fetchFirstJson(
  paths: string[],
  extraHeaders: Record<string, string> = {}
): Promise<any | null> {
  const bases = [apiBase()];

  if (typeof window !== "undefined") {
    bases.push(`${window.location.origin}/api`);
  }

  const uniqueBases = Array.from(
    new Set(bases.map((item) => safeStr(item)).filter(Boolean))
  );

  const token =
    typeof (api as any).getAccessToken === "function"
      ? (api as any).getAccessToken()
      : "";

  for (const base of uniqueBases) {
    for (const path of paths) {
      try {
        const headers: Record<string, string> = {
          accept: "application/json",
          ...extraHeaders,
        };

        if (token) {
          headers["Authorization"] = `Bearer ${token}`;
        }

        const controller = new AbortController();
        const timer = globalThis.setTimeout(
          () => controller.abort(),
          FETCH_FIRST_JSON_TIMEOUT_MS
        );

        let res: Response;
        try {
          res = await fetch(joinUrl(base, path), {
            method: "GET",
            headers,
            credentials: "include",
            cache: "no-store",
            signal: controller.signal,
          });
        } finally {
          globalThis.clearTimeout(timer);
        }

        if (!res.ok) {
          const trustSlipBlocker = await trustSlipBlockedSummaryFromResponse(res, path);
          if (trustSlipBlocker) return trustSlipBlocker;
          continue;
        }

        const contentType = String(
          res.headers.get("content-type") || ""
        ).toLowerCase();

        if (!contentType.includes("application/json")) continue;

        return await res.json();
      } catch {
        // continue
      }
    }
  }

  return null;
}

async function trustSlipBlockedSummaryFromResponse(
  res: Response,
  path: string
): Promise<Record<string, any> | null> {
  if (!path.includes("/trust-slips/me")) return null;

  let raw = "";
  try {
    raw = await res.text();
  } catch {
    raw = "";
  }

  let message = raw;
  try {
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed?.detail)) {
      message = parsed.detail
        .map((item: any) => firstTruthy(item?.msg, item?.message))
        .filter(Boolean)
        .join(" ");
    } else {
      message = firstTruthy(parsed?.detail, parsed?.message, raw);
    }
  } catch {
    message = raw;
  }

  const lower = safeStr(message).toLowerCase();
  if (!lower) return null;

  if (res.status === 401 || res.status === 403) return null;

  if (lower.includes("phone")) {
    return {
      ok: false,
      verified: false,
      active: false,
      status: "pending",
      reason: "phone_unverified",
      detail: "Verify your phone number to activate TrustSlip portability.",
    };
  }

  if (
    lower.includes("no active clan membership") ||
    lower.includes("no active community")
  ) {
    return {
      ok: false,
      verified: false,
      active: false,
      status: "pending",
      reason: "community_membership_required",
      detail:
        "Join or create a community before GSN can issue a TrustSlip. TrustSlip needs a community anchor so the evidence has provenance.",
    };
  }

  if (
    lower.includes("not an active member") ||
    lower.includes("selected community") ||
    lower.includes("selected clan")
  ) {
    return {
      ok: false,
      verified: false,
      active: false,
      status: "pending",
      reason: "selected_community_required",
      detail:
        "Choose a community where your membership is active, then generate the TrustSlip again.",
    };
  }

  if (
    lower.includes("valid integer") ||
    lower.includes("parse string as an integer") ||
    lower.includes("community_id") ||
    lower.includes("clan_id")
  ) {
    return {
      ok: false,
      verified: false,
      active: false,
      status: "pending",
      reason: "selected_community_required",
      detail:
        "Choose an active community before issuing TrustSlip. All-visible context is for sharing scope, not the issuing community.",
    };
  }
  return {
    ok: false,
    verified: false,
    active: false,
    status: "pending",
    reason: "trustslip_issue_blocked",
    detail:
      safeStr(message) ||
      "GSN could not issue this TrustSlip yet. Check your phone verification and community membership first.",
  };
}
function pageCard(bg = "#FFFFFF"): React.CSSProperties {
  return {
    borderRadius: 24,
    border: "1px solid rgba(108,138,184,0.18)",
    background:
      bg === "#FFFFFF"
        ? "linear-gradient(180deg, #FFFFFF 0%, #F3F8FF 100%)"
        : bg,
    padding: 20,
    boxShadow:
      "0 24px 52px rgba(15,23,42,0.08), 0 3px 10px rgba(15,23,42,0.03)",
    overflow: "hidden",
  };
}

function softCard(bg = "#F8FBFF"): React.CSSProperties {
  return {
    borderRadius: 18,
    border: "1px solid rgba(123,153,197,0.18)",
    background:
      bg === "#F8FBFF"
        ? "linear-gradient(180deg, #FCFEFF 0%, #EDF5FF 100%)"
        : bg,
    padding: 16,
    boxShadow: "0 18px 40px rgba(15,23,42,0.06)",
  };
}

function innerCard(bg = "#FFFFFF"): React.CSSProperties {
  return {
    borderRadius: 18,
    border: "1px solid rgba(125,154,196,0.18)",
    background:
      bg === "#FFFFFF"
        ? "linear-gradient(180deg, #FFFFFF 0%, #F7FAFF 100%)"
        : bg,
    padding: 16,
    boxShadow: "0 16px 34px rgba(15,23,42,0.05)",
  };
}

function statTile(
  bg = "#FFFFFF",
  border = "1px solid rgba(11,31,51,0.08)"
): React.CSSProperties {
  return {
    borderRadius: 18,
    border:
      border === "1px solid rgba(11,31,51,0.08)"
        ? "1px solid rgba(125,154,196,0.18)"
        : border,
    background:
      bg === "#FFFFFF"
        ? "linear-gradient(180deg, #FFFFFF 0%, #F7FAFF 100%)"
        : bg,
    padding: 14,
    boxShadow: "0 14px 28px rgba(15,23,42,0.045)",
  };
}

function sectionLabel(): React.CSSProperties {
  return {
    fontSize: 12,
    color: "#39526C",
    fontWeight: 1000,
    letterSpacing: 0.45,
    textTransform: "uppercase",
  };
}

function badge(primary = false): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    minHeight: 32,
    borderRadius: 999,
    padding: "7px 12px",
    background: primary
      ? "linear-gradient(180deg, rgba(29,95,212,0.14) 0%, rgba(29,95,212,0.09) 100%)"
      : "linear-gradient(180deg, rgba(130,146,172,0.16) 0%, rgba(130,146,172,0.10) 100%)",
    border: primary
      ? "1px solid rgba(29,95,212,0.16)"
      : "1px solid rgba(130,146,172,0.14)",
    color: primary ? "#164AAE" : "#445C75",
    fontSize: 12,
    fontWeight: 1000,
    whiteSpace: "normal",
  };
}

function collapseToggle(): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    flex: "0 0 auto",
    boxSizing: "border-box",
    minHeight: 40,
    minWidth: 96,
    padding: "9px 13px",
    borderRadius: 13,
    border: "1px solid rgba(121,149,190,0.18)",
    background: "linear-gradient(180deg, #FFFFFF 0%, #F2F7FF 100%)",
    color: "#24415C",
    boxShadow: "0 10px 22px rgba(15,23,42,0.06)",
    fontWeight: 900,
    fontSize: 13,
    lineHeight: 1.1,
    textAlign: "center",
    cursor: "pointer",
    whiteSpace: "nowrap",
  };
}

function disclosureShell(): React.CSSProperties {
  return {
    borderRadius: 24,
    border: "1px solid rgba(16,37,59,0.10)",
    background:
      "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(244,250,254,0.93) 100%)",
    padding: 14,
    boxShadow: "0 16px 34px rgba(15,23,42,0.045)",
    overflowAnchor: "none",
  };
}

function disclosureBody(): React.CSSProperties {
  return {
    marginTop: 12,
    display: "grid",
    gap: 12,
  };
}

function helperText(): React.CSSProperties {
  return {
    color: "#4F657B",
    fontSize: 14.5,
    lineHeight: 1.75,
  };
}

function trustSlipScrollClearance(isCompact: boolean): React.CSSProperties {
  return {
    scrollMarginTop: isCompact ? TRUST_SLIP_MOBILE_SCROLL_CLEARANCE : 24,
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

function qrBoxStyle(size = 110): React.CSSProperties {
  return {
    width: size,
    height: size,
    borderRadius: 12,
    border: "1px solid rgba(11,31,51,0.12)",
    background: "#FFFFFF",
    padding: 6,
    display: "grid",
    placeItems: "center",
    boxShadow: "inset 0 0 0 3px rgba(248,251,255,0.92)",
  };
}

function trustSlipPageShell(): React.CSSProperties {
  return {
    minHeight: "100vh",
    margin: "-18px",
    padding: "22px 14px 34px",
    background:
      "radial-gradient(circle at 50% -12%, rgba(214,170,69,0.10) 0, rgba(214,170,69,0) 270px), linear-gradient(180deg, #FFFFFF 0%, #F6F8FB 42%, #EDF4FA 100%)",
  };
}

function trustSlipWorkArea(): React.CSSProperties {
  return {
    width: "min(100%, 940px)",
    margin: "0 auto",
    display: "grid",
    gap: 14,
    borderRadius: 18,
  };
}

function trustSlipHeroCard(): React.CSSProperties {
  return {
    position: "relative",
    overflow: "hidden",
    minHeight: 156,
    borderRadius: 18,
    padding: "22px 24px",
    background:
      "linear-gradient(145deg, #08233A 0%, #061827 62%, #0B3459 100%)",
    border: "1px solid rgba(246,215,122,0.18)",
    boxShadow:
      "0 22px 52px rgba(7,23,44,0.24), inset 0 1px 0 rgba(255,255,255,0.08), inset 0 -1px 0 rgba(214,170,69,0.18)",
    color: "#FFFFFF",
  };
}

function trustSlipSectionCard(bg = "#FFFFFF"): React.CSSProperties {
  return {
    ...innerCard(bg),
    borderRadius: 12,
    border: "1px solid rgba(37,78,119,0.10)",
    background: bg,
    boxShadow: "0 10px 26px rgba(7,23,44,0.06)",
  };
}

function trustSlipDarkPanel(): React.CSSProperties {
  return {
    position: "relative",
    overflow: "hidden",
    borderRadius: 18,
    border: "1px solid rgba(246,215,122,0.16)",
    background:
      "linear-gradient(145deg, rgba(8,35,58,0.98) 0%, rgba(6,24,39,0.98) 58%, rgba(11,45,74,0.96) 100%)",
    boxShadow:
      "0 20px 46px rgba(2,6,23,0.20), inset 0 1px 0 rgba(255,255,255,0.08), inset 0 -1px 0 rgba(214,170,69,0.12)",
  };
}

function trustSlipPaperPanel(bg = "#FFFFFF"): React.CSSProperties {
  return {
    ...trustSlipSectionCard(bg),
    position: "relative",
    overflow: "hidden",
  };
}

function trustSlipPanelContent(): React.CSSProperties {
  return {
    position: "relative",
    zIndex: 1,
  };
}

function trustSlipRaisedMeter(status: string): React.CSSProperties {
  const normalized = safeStr(status).toLowerCase();
  const positive =
    normalized.includes("strong") ||
    normalized.includes("stable") ||
    normalized.includes("active") ||
    normalized.includes("verified") ||
    normalized.includes("ready");
  const caution =
    normalized.includes("caution") ||
    normalized.includes("pressure") ||
    normalized.includes("expired") ||
    normalized.includes("refresh") ||
    normalized.includes("not") ||
    normalized.includes("pending");
  const amber =
    caution ||
    normalized.includes("limited") ||
    normalized.includes("building") ||
    normalized.includes("mixed");
  const color = positive ? "#166534" : amber ? "#8A4B08" : "#0B4E91";
  const border = positive
    ? "rgba(46,155,98,0.26)"
    : amber
      ? "rgba(214,170,69,0.34)"
      : "rgba(11,99,209,0.24)";
  const bg = positive
    ? "linear-gradient(180deg, #F4FFF8 0%, #DDF8E8 55%, #C8ECD9 100%)"
    : amber
      ? "linear-gradient(180deg, #FFFDF5 0%, #FFF2CB 56%, #F7D989 100%)"
      : "linear-gradient(180deg, #FFFFFF 0%, #EAF3FF 56%, #D7E8FF 100%)";

  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 38,
    minWidth: 82,
    borderRadius: 14,
    padding: "8px 13px",
    border: `1px solid ${border}`,
    background: bg,
    color,
    fontWeight: 1000,
    fontSize: 13,
    lineHeight: 1.1,
    textAlign: "center",
    boxShadow:
      "0 10px 22px rgba(7,23,44,0.10), inset 0 1px 0 rgba(255,255,255,0.85), inset 0 -8px 14px rgba(7,23,44,0.045)",
    whiteSpace: "normal",
  };
}

function trustSlipRaisedGradeCell(active: boolean, grade: string): React.CSSProperties {
  const strong = grade === "A" || grade === "B";
  const mixed = grade === "C";
  return {
    padding: "11px 6px",
    textAlign: "center",
    background: active
      ? "linear-gradient(180deg, #FFF7E6 0%, #F4CF74 100%)"
      : strong
        ? "linear-gradient(180deg, #F8FFF9 0%, #DFF7EA 100%)"
        : mixed
          ? "linear-gradient(180deg, #FFFFFF 0%, #F7FAFF 100%)"
          : "linear-gradient(180deg, #FFFDF7 0%, #F8E8BB 100%)",
    boxShadow: active
      ? "inset 0 0 0 3px rgba(214,170,69,0.52), 0 10px 20px rgba(154,104,23,0.12)"
      : "inset 0 1px 0 rgba(255,255,255,0.86), inset 0 -10px 16px rgba(7,23,44,0.04)",
    borderLeft: "1px solid rgba(216,227,238,0.9)",
    minWidth: 0,
  };
}

function trustSlipPaperTitle(compact = false): React.CSSProperties {
  return {
    margin: 0,
    color: "#07172C",
    fontSize: compact ? 20 : 22,
    lineHeight: 1.1,
    fontWeight: 1000,
  };
}

function trustSlipPrimaryActionStyle(compact = false): React.CSSProperties {
  return {
    width: "100%",
    borderRadius: 13,
    background:
      "linear-gradient(180deg, #1A82F5 0%, #0B63D1 52%, #0648A8 100%)",
    color: "#FFFFFF",
    border: "1px solid rgba(191,219,254,0.38)",
    boxShadow:
      "0 14px 28px rgba(11,99,209,0.24), inset 0 1px 0 rgba(255,255,255,0.28), inset 0 -10px 18px rgba(3,35,84,0.16)",
    fontWeight: 1000,
    fontSize: compact ? 14 : 15,
    letterSpacing: 0,
    touchAction: "manipulation",
  };
}

function trustSlipActionButtonStyle(compact = false): React.CSSProperties {
  return {
    borderRadius: 13,
    fontSize: compact ? 13 : 14,
    fontWeight: 950,
    border: "1px solid rgba(148,163,184,0.22)",
    background:
      "linear-gradient(180deg, #FFFFFF 0%, #F7FAFF 55%, #EAF3FF 100%)",
    boxShadow:
      "0 12px 24px rgba(7,23,44,0.10), inset 0 1px 0 rgba(255,255,255,0.88), inset 0 -9px 16px rgba(7,23,44,0.045)",
    touchAction: "manipulation",
  };
}

function trustSlipWatermarkLayer(): React.CSSProperties {
  return {
    position: "absolute",
    inset: 0,
    pointerEvents: "none",
    overflow: "hidden",
    borderRadius: 14,
    zIndex: 0,
  };
}

function trustSlipWatermarkWord(compact = false): React.CSSProperties {
  return {
    position: "absolute",
    right: compact ? -54 : -62,
    top: compact ? 92 : 118,
    transform: "rotate(-90deg)",
    transformOrigin: "center",
    color: "rgba(11,31,51,0.045)",
    fontSize: compact ? 68 : 92,
    lineHeight: 1,
    fontWeight: 1000,
    letterSpacing: 4,
    textTransform: "uppercase",
  };
}

function trustSlipWatermarkSeal(compact = false): React.CSSProperties {
  return {
    position: "absolute",
    right: compact ? -78 : -96,
    bottom: compact ? 42 : 28,
    width: compact ? 220 : 300,
    height: compact ? 220 : 300,
    borderRadius: 999,
    border: "18px solid rgba(11,99,209,0.035)",
    boxShadow:
      "inset 0 0 0 2px rgba(214,170,69,0.045), inset 0 0 0 42px rgba(234,243,255,0.18)",
  };
}

function trustSlipOfficialWordmark(compact = false): React.CSSProperties {
  return {
    display: "inline-grid",
    gridTemplateColumns: compact ? "42px minmax(0, 1fr)" : "48px minmax(0, 1fr)",
    gap: 12,
    alignItems: "center",
    minWidth: 0,
  };
}

function trustSlipOfficialIconBox(compact = false): React.CSSProperties {
  return {
    width: compact ? 42 : 48,
    height: compact ? 42 : 48,
    borderRadius: compact ? 13 : 15,
    display: "grid",
    placeItems: "center",
    background:
      "linear-gradient(180deg, rgba(255,255,255,0.15) 0%, rgba(255,255,255,0.065) 100%)",
    border: "1px solid rgba(246,215,122,0.34)",
    boxShadow:
      "0 14px 30px rgba(2,6,23,0.22), inset 0 1px 0 rgba(255,255,255,0.18)",
  };
}

function trustSlipSecurityMarkStyle(
  tone: "active" | "expired" | "blocked" | "pending"
): React.CSSProperties {
  const palette = {
    active: {
      background:
        "linear-gradient(180deg, rgba(46,155,98,0.98) 0%, rgba(18,101,60,0.98) 100%)",
      border: "1px solid rgba(167,243,208,0.42)",
      color: "#ECFDF5",
      shadow: "0 14px 30px rgba(18,101,60,0.28)",
    },
    expired: {
      background:
        "linear-gradient(180deg, rgba(214,170,69,0.98) 0%, rgba(154,104,23,0.98) 100%)",
      border: "1px solid rgba(252,211,77,0.42)",
      color: "#FFF7E6",
      shadow: "0 14px 30px rgba(154,104,23,0.24)",
    },
    blocked: {
      background:
        "linear-gradient(180deg, rgba(200,58,58,0.98) 0%, rgba(127,29,29,0.98) 100%)",
      border: "1px solid rgba(254,202,202,0.42)",
      color: "#FEF2F2",
      shadow: "0 14px 30px rgba(127,29,29,0.24)",
    },
    pending: {
      background:
        "linear-gradient(180deg, rgba(35,103,209,0.98) 0%, rgba(11,62,120,0.98) 100%)",
      border: "1px solid rgba(191,219,254,0.40)",
      color: "#EAF3FF",
      shadow: "0 14px 30px rgba(11,62,120,0.22)",
    },
  }[tone];

  return {
    display: "grid",
    gridTemplateColumns: "28px minmax(0, 1fr)",
    gap: 8,
    alignItems: "center",
    width: "min(100%, 250px)",
    minHeight: 48,
    borderRadius: 16,
    padding: "9px 12px",
    boxShadow: `${palette.shadow}, inset 0 1px 0 rgba(255,255,255,0.16)`,
    ...palette,
  };
}

function trustSlipIconBadge(
  name: GsnIconName,
  size = 28,
  tone: "navy" | "blue" | "green" | "amber" | "red" = "navy"
): React.ReactElement {
  const palette = {
    navy: {
      color: "#EAF3FF",
      background:
        "linear-gradient(180deg, rgba(28,76,122,0.98) 0%, rgba(7,28,47,0.98) 100%)",
      border: "1px solid rgba(196,216,238,0.22)",
    },
    blue: {
      color: "#EAF3FF",
      background: "linear-gradient(180deg, #2367D1 0%, #0B3E78 100%)",
      border: "1px solid rgba(123,161,204,0.28)",
    },
    green: {
      color: "#ECFDF5",
      background: "linear-gradient(180deg, #2E9B62 0%, #12653C 100%)",
      border: "1px solid rgba(167,243,208,0.28)",
    },
    amber: {
      color: "#FFF7E6",
      background: "linear-gradient(180deg, #D6AA45 0%, #9A6817 100%)",
      border: "1px solid rgba(252,211,77,0.30)",
    },
    red: {
      color: "#FEF2F2",
      background: "linear-gradient(180deg, #C83A3A 0%, #7F1D1D 100%)",
      border: "1px solid rgba(254,202,202,0.30)",
    },
  }[tone];

  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: size >= 34 ? 13 : 11,
        display: "grid",
        placeItems: "center",
        flex: "0 0 auto",
        boxShadow:
          "0 9px 18px rgba(2,6,23,0.22), inset 0 1px 0 rgba(255,255,255,0.12)",
        ...palette,
      }}
    >
      <GsnLegacyIcon name={name} size={Math.max(24, Math.round(size * 0.9))} />
    </span>
  );
}

function TrustSlipQrCode({
  value,
  size = 98,
}: {
  value: string;
  size?: number;
}) {
  return (
    <div
      data-gsn-trustslip-qr-value={value}
      aria-label="TrustSlip verify QR"
      style={qrBoxStyle(size + 12)}
    >
      <React.Suspense
        fallback={
          <div
            aria-hidden="true"
            style={{
              width: size,
              height: size,
              borderRadius: 10,
              background: "#F8FAFC",
            }}
          />
        }
      >
        <LazyQRCodeSVG
          value={value}
          size={size}
          bgColor="#FFFFFF"
          fgColor="#07172C"
          level="M"
          marginSize={1}
        />
      </React.Suspense>
    </div>
  );
}

function documentMetaCard(bg = "#F7FAFC"): React.CSSProperties {
  return {
    borderRadius: 16,
    border: "1px solid rgba(148,163,184,0.18)",
    background: bg,
    padding: 14,
    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.45)",
  };
}

function documentFrameStyle(): React.CSSProperties {
  return {
    position: "relative",
    overflow: "hidden",
    border: "1px solid rgba(148,163,184,0.2)",
    boxShadow:
      "0 22px 58px rgba(2,6,23,0.18), inset 0 1px 0 rgba(255,255,255,0.08)",
  };
}

function documentWatermarkStyle(): React.CSSProperties {
  return {
    position: "absolute",
    top: 18,
    right: -14,
    transform: "rotate(-90deg)",
    transformOrigin: "top right",
    letterSpacing: 3.4,
    fontSize: 11,
    fontWeight: 900,
    color: "rgba(215,227,241,0.2)",
    pointerEvents: "none",
    textTransform: "uppercase",
  };
}

function documentFooterGrid(isCompact: boolean): React.CSSProperties {
  return {
    position: "relative",
    zIndex: 1,
    marginTop: 18,
    paddingTop: 14,
    borderTop: "1px solid rgba(215,227,241,0.16)",
    display: "grid",
    gridTemplateColumns: isCompact ? "1fr" : "repeat(3, minmax(0, 1fr))",
    gap: 12,
  };
}

function documentFooterLabel(): React.CSSProperties {
  return {
    fontSize: 11,
    letterSpacing: 0.28,
    fontWeight: 900,
    textTransform: "uppercase",
    color: "#AFC4D9",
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

function defaultCollapseState(): CollapseState {
  return {
    nextActions: true,
    actionGuide: true,
    family: true,
    useCases: true,
    summary: true,
    reader: true,
    decisionPackMechanics: true,
    decisionPackPrivatePreview: true,
    practicalEvidence: true,
    merchantVerify: true,
    merchantView: true,
    evidence: true,
    notes: true,
  };
}

function normalizeCollapseState(raw: any): CollapseState {
  const base = defaultCollapseState();

  return {
    nextActions: Boolean(raw?.nextActions ?? base.nextActions),
    actionGuide: Boolean(raw?.actionGuide ?? base.actionGuide),
    family: Boolean(raw?.family ?? base.family),
    useCases: Boolean(raw?.useCases ?? base.useCases),
    summary: Boolean(raw?.summary ?? base.summary),
    reader: Boolean(raw?.reader ?? base.reader),
    decisionPackMechanics: Boolean(raw?.decisionPackMechanics ?? base.decisionPackMechanics),
    decisionPackPrivatePreview: base.decisionPackPrivatePreview,
    practicalEvidence: Boolean(raw?.practicalEvidence ?? base.practicalEvidence),
    merchantVerify: Boolean(raw?.merchantVerify ?? base.merchantVerify),
    merchantView: Boolean(raw?.merchantView ?? base.merchantView),
    evidence: Boolean(raw?.evidence ?? base.evidence),
    notes: Boolean(raw?.notes ?? base.notes),
  };
}

function normalizeTrustSlipSummary(raw: any): TrustSlipSummary | null {
  if (!raw) return null;

  const src = raw?.item || raw?.summary || raw?.trust_slip || raw?.data || raw;
  if (!src || typeof src !== "object") return null;

  const identityContextSource =
    src?.identity_context ||
    src?.merchant_view?.identity_context ||
    src?.merchant_summary?.identity_context ||
    null;

  return {
    verified: src?.verified,
    active: src?.active,
    user_id: src?.user_id,
    clan_id: src?.clan_id,
    gmfn_id: firstTruthy(src?.gmfn_id),
    display_name: firstTruthy(src?.display_name),
    profile_image_url: firstTruthy(src?.profile_image_url),
    identity_context: identityContextSource,
    community_context: src?.community_context || null,
    community_confirmation: src?.community_confirmation || null,
    cci_explainer: src?.cci_explainer || null,
    identity_verified: src?.identity_verified ?? null,
    identity_status_label: firstTruthy(src?.identity_status_label),
    community: firstTruthy(src?.community),
    owner: src?.owner || null,
    phone_e164: firstTruthy(src?.phone_e164),
    phone_recorded: firstFlag(
      src?.phone_recorded,
      src?.merchant_view?.phone_recorded,
      src?.merchant_summary?.phone_recorded,
      identityContextSource?.phone_recorded
    ),
    phone_verified: firstFlag(
      src?.phone_verified,
      src?.merchant_view?.phone_verified,
      src?.merchant_summary?.phone_verified,
      identityContextSource?.phone_verified
    ),
    photo_recorded: firstFlag(
      src?.photo_recorded,
      src?.merchant_view?.photo_recorded,
      src?.merchant_summary?.photo_recorded,
      identityContextSource?.photo_recorded
    ),
    bank_details_recorded: firstFlag(
      src?.bank_details_recorded,
      src?.merchant_view?.bank_details_recorded,
      src?.merchant_summary?.bank_details_recorded,
      identityContextSource?.bank_details_recorded
    ),
    bank_verified: firstFlag(
      src?.bank_verified,
      src?.merchant_view?.bank_verified,
      src?.merchant_summary?.bank_verified,
      identityContextSource?.bank_verified
    ),
    bank_evidence_status: firstTruthy(
      src?.bank_evidence_status,
      src?.merchant_view?.bank_evidence_status,
      src?.merchant_summary?.bank_evidence_status,
      identityContextSource?.bank_evidence_status
    ),
    bank_verification_label: firstTruthy(
      src?.bank_verification_label,
      src?.merchant_view?.bank_verification_label,
      src?.merchant_summary?.bank_verification_label,
      identityContextSource?.bank_verification_label
    ),
    passport_recorded: firstFlag(
      src?.passport_recorded,
      src?.merchant_view?.passport_recorded,
      src?.merchant_summary?.passport_recorded,
      identityContextSource?.passport_recorded
    ),
    passport_verified: firstFlag(
      src?.passport_verified,
      src?.merchant_view?.passport_verified,
      src?.merchant_summary?.passport_verified,
      identityContextSource?.passport_verified,
      src?.official_id_verified,
      src?.merchant_view?.official_id_verified,
      src?.merchant_summary?.official_id_verified,
      identityContextSource?.official_id_verified
    ),
    passport_verification_label: firstTruthy(
      src?.passport_verification_label,
      src?.merchant_view?.passport_verification_label,
      src?.merchant_summary?.passport_verification_label,
      identityContextSource?.passport_verification_label,
      src?.official_id_label,
      src?.merchant_view?.official_id_label,
      src?.merchant_summary?.official_id_label,
      identityContextSource?.official_id_label
    ),
    official_id_recorded: firstFlag(
      src?.official_id_recorded,
      src?.merchant_view?.official_id_recorded,
      src?.merchant_summary?.official_id_recorded,
      identityContextSource?.official_id_recorded
    ),
    official_id_verified: firstFlag(
      src?.official_id_verified,
      src?.merchant_view?.official_id_verified,
      src?.merchant_summary?.official_id_verified,
      identityContextSource?.official_id_verified
    ),
    official_id_label: firstTruthy(
      src?.official_id_label,
      src?.merchant_view?.official_id_label,
      src?.merchant_summary?.official_id_label,
      identityContextSource?.official_id_label
    ),
    community_identity_confirmed: firstFlag(
      src?.community_identity_confirmed,
      src?.merchant_view?.community_identity_confirmed,
      src?.merchant_summary?.community_identity_confirmed,
      identityContextSource?.community_identity_confirmed
    ),
    community_identity_label: firstTruthy(
      src?.community_identity_label,
      src?.merchant_view?.community_identity_label,
      src?.merchant_summary?.community_identity_label,
      identityContextSource?.community_identity_label
    ),
    level: firstTruthy(src?.level),
    band: firstTruthy(src?.band),
    level_label: firstTruthy(src?.level_label),
    lifetime_trust: firstTruthy(src?.lifetime_trust),
    standing_score: firstTruthy(src?.standing_score),
    trust_score: firstTruthy(src?.trust_score),
    trust_slip_limit: firstTruthy(src?.trust_slip_limit),
    trust_limit: firstTruthy(src?.trust_limit),
    currency: firstTruthy(src?.currency),
    status: firstTruthy(src?.status),
    code: firstTruthy(src?.code, src?.trust_slip_code, src?.verification_code, src?.verification_token, src?.token),
    created_at: firstTruthy(src?.created_at),
    issued_at: firstTruthy(src?.issued_at),
    expires_at: firstTruthy(src?.expires_at),
    expiry_policy: firstTruthy(src?.expiry_policy),
    last_release_at: firstTruthy(src?.last_release_at),
    last_full_repayment_at: firstTruthy(src?.last_full_repayment_at),
    days_since_last_full_repayment:
      src?.days_since_last_full_repayment ?? null,
    cci_score: firstTruthy(src?.cci_score),
    cci_band: firstTruthy(src?.cci_band),
    graph_score: firstTruthy(src?.graph_score),
    active_clan_count: src?.active_clan_count ?? null,
    sponsor_count: src?.sponsor_count ?? null,
    unique_counterparties: src?.unique_counterparties ?? null,
    risk_flags: Array.isArray(src?.risk_flags) ? src.risk_flags : [],
    sponsors: Array.isArray(src?.sponsors) ? src.sponsors : [],
    internal_contacts: Array.isArray(src?.internal_contacts)
      ? src.internal_contacts
      : [],
    evidence_summary: src?.evidence_summary || null,
    community_participation_evidence: src?.community_participation_evidence || null,
    merchant_summary: src?.merchant_summary || null,
    merchant_visibility_level: firstTruthy(src?.merchant_visibility_level),
    visibility_options: Array.isArray(src?.visibility_options)
      ? src.visibility_options
      : [],
    is_current: src?.is_current ?? null,
    reason: firstTruthy(src?.reason),
    detail: firstTruthy(src?.detail),
    issued_reason: firstTruthy(src?.issued_reason),
    supersedes_trust_slip_id: src?.supersedes_trust_slip_id ?? null,
    superseded_by_trust_slip_id: src?.superseded_by_trust_slip_id ?? null,
    not_a_bank_guarantee: src?.not_a_bank_guarantee ?? null,
    no_auto_debit: src?.no_auto_debit ?? null,
    disclaimer: firstTruthy(src?.disclaimer),
    generated_at: firstTruthy(src?.generated_at),
    merchant_view: src?.merchant_view || null,
    verification_token: firstTruthy(src?.verification_token),
    verification_code: firstTruthy(src?.verification_code),
    token: firstTruthy(src?.token),
    public_verify_url: firstTruthy(src?.public_verify_url),
    community_id: firstTruthy(src?.community_id),
    community_global_id: firstTruthy(src?.community_global_id),
    community_code: firstTruthy(src?.community_code),
    clan_code: firstTruthy(src?.clan_code),
    holder_role: firstTruthy(src?.holder_role),
    community_member_count: src?.community_member_count ?? null,
    active_member_count: src?.active_member_count ?? null,
    total_member_count: src?.total_member_count ?? null,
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

function routeTarget(intent: CtaIntent, communityId: number, debugId: string): string {
  return resolveCtaTarget(intent, { communityId, debugId }).to as string;
}

function cacheBust(path: string): string {
  const sep = path.includes("?") ? "&" : "?";
  return `${path}${sep}_ts=${Date.now()}`;
}

function trustSlipSummaryRequestKey(selectedClanId: number): string {
  const token =
    typeof (api as any).getAccessToken === "function"
      ? String((api as any).getAccessToken() || "")
      : "";
  return `${token}:${Number(selectedClanId || 0)}`;
}

async function fetchCanonicalTrustSlipSummary(
  selectedClanId: number,
  clanHeaders: Record<string, string>,
  canonicalPath: string,
  options: { forceFresh?: boolean } = {}
): Promise<any | null> {
  const key = trustSlipSummaryRequestKey(selectedClanId);
  const cached = trustSlipSummaryStartupCache;

  if (
    !options.forceFresh &&
    cached?.key === key &&
    Date.now() - cached.storedAt <= TRUST_SLIP_SUMMARY_STARTUP_CACHE_MS
  ) {
    return cached.value;
  }

  if (!options.forceFresh && trustSlipSummaryInFlight?.key === key) {
    return trustSlipSummaryInFlight.promise;
  }

  const promise = fetchFirstJson([canonicalPath], clanHeaders)
    .then((result) => {
      if (result && result.ok !== false) {
        trustSlipSummaryStartupCache = {
          key,
          value: result,
          storedAt: Date.now(),
        };
      }
      return result;
    })
    .finally(() => {
      if (trustSlipSummaryInFlight?.key === key) {
        trustSlipSummaryInFlight = null;
      }
    });

  trustSlipSummaryInFlight = { key, promise };
  return promise;
}

function normalizeTrustSlipDecisionPackAccesses(raw: any): TrustSlipDecisionPackAccessRow[] {
  const rows = Array.isArray(raw?.items)
    ? raw.items
    : Array.isArray(raw?.accesses)
    ? raw.accesses
    : Array.isArray(raw)
    ? raw
    : [];

  return rows
    .map((row: any, index: number) => ({
      id: firstTruthy(row?.id, `${index}`),
      code: firstTruthy(row?.code, row?.trust_slip_code, row?.verification_code),
      decisionPack: firstTruthy(row?.decision_pack, row?.decision_pack_key),
      accessPurpose: firstTruthy(row?.access_purpose, row?.purpose, "Decision Pack"),
      recipientQuestion: firstTruthy(row?.recipient_question, row?.access_note),
      decisionFocus: firstTruthy(row?.decision_focus, row?.focus),
      accessScope: firstTruthy(row?.access_scope, "public_decision_pack"),
      source: firstTruthy(row?.source, "public_verify"),
      visibilityLevel: firstTruthy(row?.visibility_level),
      status: firstTruthy(row?.status),
      createdAt: firstTruthy(row?.created_at, row?.accessed_at),
    }))
    .filter((row: TrustSlipDecisionPackAccessRow) => row.code || row.accessPurpose || row.createdAt)
    .slice(0, 12);
}
function normalizeTrustSlipDecisionPackConsentShares(raw: any): TrustSlipDecisionPackConsentShareRow[] {
  const rows = Array.isArray(raw?.items)
    ? raw.items
    : Array.isArray(raw?.shares)
    ? raw.shares
    : Array.isArray(raw)
    ? raw
    : [];

  return rows
    .map((row: any, index: number) => ({
      id: firstTruthy(row?.id, `${index}`),
      code: firstTruthy(row?.code, row?.trust_slip_code, row?.verification_code),
      decisionPack: firstTruthy(row?.decision_pack, row?.decision_pack_key),
      accessPurpose: firstTruthy(row?.access_purpose, row?.purpose, "Decision Pack"),
      recipientQuestion: firstTruthy(row?.recipient_question, row?.access_note),
      decisionFocus: firstTruthy(row?.decision_focus, row?.focus),
      consentScope: firstTruthy(row?.consent_scope, "holder_private_decision_pack"),
      source: firstTruthy(row?.source, "holder_private_preview"),
      exportFormat: firstTruthy(row?.export_format, "summary"),
      categoryCount: Number(row?.category_count ?? row?.categoryCount ?? 0) || 0,
      eventRefCount: Number(row?.event_ref_count ?? row?.eventRefCount ?? 0) || 0,
      status: firstTruthy(row?.status),
      createdAt: firstTruthy(row?.created_at, row?.shared_at),
    }))
    .filter((row: TrustSlipDecisionPackConsentShareRow) => row.code || row.accessPurpose || row.createdAt)
    .slice(0, 12);
}

function normalizeTrustSlipDecisionPackEvidence(raw: any): TrustSlipDecisionPackEvidenceExtract | null {
  const extract = raw?.evidence_extract || raw?.extract || raw;
  if (!extract || typeof extract !== "object") return null;

  const evidenceScope = extract?.evidence_scope && typeof extract.evidence_scope === "object" ? extract.evidence_scope : {};
  const declaredClaims = Array.isArray(extract?.declared_claims)
    ? extract.declared_claims
        .map((row: any) => ({
          key: firstTruthy(row?.key),
          label: firstTruthy(row?.label, "Declared work/service claim"),
          status: firstTruthy(row?.status),
          value: firstTruthy(row?.value),
          source: firstTruthy(row?.source),
          evidenceCount: Number(row?.evidence_count ?? row?.evidenceCount ?? 0) || 0,
          decisionUse: firstTruthy(row?.decision_use, row?.decisionUse),
        }))
        .filter((row: TrustSlipDecisionPackDeclaredClaim) => row.key || row.label || row.value)
        .slice(0, 4)
    : [];
  const recordPointers = Array.isArray(extract?.record_pointers)
    ? extract.record_pointers
        .map((row: any) => ({
          key: firstTruthy(row?.key),
          label: firstTruthy(row?.label, "Connected record pointer"),
          status: firstTruthy(row?.status),
          value: firstTruthy(row?.value),
          source: firstTruthy(row?.source),
          evidenceCount: Number(row?.evidence_count ?? row?.evidenceCount ?? 0) || 0,
          decisionUse: firstTruthy(row?.decision_use, row?.decisionUse),
        }))
        .filter((row: TrustSlipDecisionPackRecordPointer) => row.key || row.label || row.value)
        .slice(0, 4)
    : [];
  const housingReferencePointers = Array.isArray(extract?.housing_reference_pointers)
    ? extract.housing_reference_pointers
        .map((row: any) => ({
          key: firstTruthy(row?.key),
          label: firstTruthy(row?.label, "Housing conduct readiness"),
          status: firstTruthy(row?.status),
          value: firstTruthy(row?.value),
          source: firstTruthy(row?.source),
          evidenceCount: Number(row?.evidence_count ?? row?.evidenceCount ?? 0) || 0,
          decisionUse: firstTruthy(row?.decision_use, row?.decisionUse),
        }))
        .filter((row: TrustSlipDecisionPackHousingReferencePointer) => row.key || row.label || row.value)
        .slice(0, 4)
    : [];
  const guaranteeOutcomePointers = Array.isArray(extract?.guarantee_outcome_pointers)
    ? extract.guarantee_outcome_pointers
        .map((row: any) => ({
          key: firstTruthy(row?.key),
          label: firstTruthy(row?.label, "Guarantee/support outcome pointer"),
          status: firstTruthy(row?.status),
          value: firstTruthy(row?.value),
          source: firstTruthy(row?.source),
          evidenceCount: Number(row?.evidence_count ?? row?.evidenceCount ?? 0) || 0,
          decisionUse: firstTruthy(row?.decision_use, row?.decisionUse),
        }))
        .filter((row: TrustSlipDecisionPackGuaranteeOutcomePointer) => row.key || row.label || row.value)
        .slice(0, 4)
    : [];
  const fulfillmentOutcomePointers = Array.isArray(extract?.fulfillment_outcome_pointers)
    ? extract.fulfillment_outcome_pointers
        .map((row: any) => ({
          key: firstTruthy(row?.key),
          label: firstTruthy(row?.label, "Fulfilment/correction outcome pointer"),
          status: firstTruthy(row?.status),
          value: firstTruthy(row?.value),
          source: firstTruthy(row?.source),
          evidenceCount: Number(row?.evidence_count ?? row?.evidenceCount ?? 0) || 0,
          decisionUse: firstTruthy(row?.decision_use, row?.decisionUse),
        }))
        .filter((row: TrustSlipDecisionPackFulfillmentOutcomePointer) => row.key || row.label || row.value)
        .slice(0, 4)
    : [];
  const completedWorkPointers = Array.isArray(extract?.completed_work_pointers)
    ? extract.completed_work_pointers
        .map((row: any) => ({
          key: firstTruthy(row?.key),
          label: firstTruthy(row?.label, "Completed work/customer confirmation"),
          status: firstTruthy(row?.status),
          value: firstTruthy(row?.value),
          source: firstTruthy(row?.source),
          evidenceCount: Number(row?.evidence_count ?? row?.evidenceCount ?? 0) || 0,
          decisionUse: firstTruthy(row?.decision_use, row?.decisionUse),
        }))
        .filter((row: TrustSlipDecisionPackCompletedWorkPointer) => row.key || row.label || row.value)
        .slice(0, 4)
    : [];
  const demandRequestOutcomePointers = Array.isArray(extract?.demand_request_outcome_pointers)
    ? extract.demand_request_outcome_pointers
        .map((row: any) => ({
          key: firstTruthy(row?.key),
          label: firstTruthy(row?.label, "DemandBox request outcomes"),
          status: firstTruthy(row?.status),
          value: firstTruthy(row?.value),
          source: firstTruthy(row?.source),
          evidenceCount: Number(row?.evidence_count ?? row?.evidenceCount ?? 0) || 0,
          decisionUse: firstTruthy(row?.decision_use, row?.decisionUse),
        }))
        .filter((row: TrustSlipDecisionPackDemandRequestOutcomePointer) => row.key || row.label || row.value)
        .slice(0, 4)
    : [];
  const confirmationPointers = Array.isArray(extract?.confirmation_pointers)
    ? extract.confirmation_pointers
        .map((row: any) => ({
          key: firstTruthy(row?.key),
          label: firstTruthy(row?.label, "Community witness outcome"),
          status: firstTruthy(row?.status),
          value: firstTruthy(row?.value),
          source: firstTruthy(row?.source),
          evidenceCount: Number(row?.evidence_count ?? row?.evidenceCount ?? 0) || 0,
          decisionUse: firstTruthy(row?.decision_use, row?.decisionUse),
        }))
        .filter((row: TrustSlipDecisionPackConfirmationPointer) => row.key || row.label || row.value)
        .slice(0, 4)
    : [];
  const issueResolutionPointers = Array.isArray(extract?.issue_resolution_pointers)
    ? extract.issue_resolution_pointers
        .map((row: any) => ({
          key: firstTruthy(row?.key),
          label: firstTruthy(row?.label, "Issue resolution pointer"),
          status: firstTruthy(row?.status),
          value: firstTruthy(row?.value),
          source: firstTruthy(row?.source),
          evidenceCount: Number(row?.evidence_count ?? row?.evidenceCount ?? 0) || 0,
          decisionUse: firstTruthy(row?.decision_use, row?.decisionUse),
        }))
        .filter((row: TrustSlipDecisionPackIssueResolutionPointer) => row.key || row.label || row.value)
        .slice(0, 4)
    : [];
  const categories = Array.isArray(extract?.categories)
    ? extract.categories
        .map((row: any) => ({
          key: firstTruthy(row?.key),
          label: firstTruthy(row?.label, "Evidence category"),
          status: firstTruthy(row?.status),
          evidenceCount: Number(row?.evidence_count ?? row?.evidenceCount ?? 0) || 0,
          latestAt: firstTruthy(row?.latest_at, row?.latestAt),
          source: firstTruthy(row?.source),
          decisionUse: firstTruthy(row?.decision_use, row?.decisionUse),
          evidenceSignals: normalizeDecisionPackEvidenceSignals(row),
          eventRefs: Array.isArray(row?.event_refs)
            ? row.event_refs
                .map((eventRef: any) => ({
                  id: firstTruthy(eventRef?.id),
                  label: firstTruthy(eventRef?.label, "Trust Event"),
                  createdAt: firstTruthy(eventRef?.created_at, eventRef?.createdAt),
                  scope: firstTruthy(eventRef?.scope),
                  safeMeta:
                    eventRef?.safe_meta && typeof eventRef.safe_meta === "object"
                      ? Object.fromEntries(
                          Object.entries(eventRef.safe_meta)
                            .map(([key, value]) => [safeStr(key), safeStr(value)])
                            .filter(([key, value]) => key && value)
                        )
                      : {},
                }))
                .filter((eventRef: TrustSlipDecisionPackEvidenceRef) => eventRef.id || eventRef.label)
                .slice(0, 3)
            : [],
        }))
        .filter((row: TrustSlipDecisionPackEvidenceCategory) => row.key || row.label)
    : [];

  if (!categories.length && !firstTruthy(extract?.source)) return null;

  return {
    source: firstTruthy(extract?.source),
    decisionPack: firstTruthy(extract?.decision_pack, extract?.decisionPack),
    accessPurpose: firstTruthy(extract?.access_purpose, extract?.accessPurpose),
    recipientQuestion: firstTruthy(extract?.recipient_question, extract?.recipientQuestion),
    evidenceScope: {
      readingScope: firstTruthy(evidenceScope?.reading_scope, "primary_only"),
      includedActiveCommunityCount:
        evidenceScope?.included_active_community_count === null || evidenceScope?.included_active_community_count === undefined
          ? null
          : numericCount(evidenceScope?.included_active_community_count),
      includesHolderLevelRecords: evidenceScope?.includes_holder_level_records === true,
      publicSummary: firstTruthy(
        evidenceScope?.public_summary,
        "Purpose evidence is currently anchored to the primary community plus holder-level records."
      ),
      boundary: firstTruthy(
        evidenceScope?.boundary,
        "This Decision Pack may include holder-level records, but it does not mean every community gives the same judgement."
      ),
    },
    categories,
    declaredClaims,
    declarationBoundaryNote: firstTruthy(extract?.declaration_boundary_note, raw?.declaration_boundary_note),
    recordPointers,
    recordPointerBoundaryNote: firstTruthy(extract?.record_pointer_boundary_note, raw?.record_pointer_boundary_note),
    housingReferencePointers,
    housingReferenceBoundaryNote: firstTruthy(extract?.housing_reference_boundary_note, raw?.housing_reference_boundary_note),
    guaranteeOutcomePointers,
    guaranteeOutcomeBoundaryNote: firstTruthy(extract?.guarantee_outcome_boundary_note, raw?.guarantee_outcome_boundary_note),
    fulfillmentOutcomePointers,
    fulfillmentOutcomeBoundaryNote: firstTruthy(extract?.fulfillment_outcome_boundary_note, raw?.fulfillment_outcome_boundary_note),
    completedWorkPointers,
    completedWorkBoundaryNote: firstTruthy(extract?.completed_work_boundary_note, raw?.completed_work_boundary_note),
    demandRequestOutcomePointers,
    demandRequestOutcomeBoundaryNote: firstTruthy(extract?.demand_request_outcome_boundary_note, raw?.demand_request_outcome_boundary_note),
    confirmationPointers,
    confirmationPointerBoundaryNote: firstTruthy(extract?.confirmation_pointer_boundary_note, raw?.confirmation_pointer_boundary_note),
    issueResolutionPointers,
    issueResolutionBoundaryNote: firstTruthy(extract?.issue_resolution_boundary_note, raw?.issue_resolution_boundary_note),
    privacyNote: firstTruthy(extract?.privacy_note, raw?.privacy_note),
    boundaryNote: firstTruthy(extract?.boundary_note, raw?.boundary_note),
  };
}
async function fetchTrustSlipPageData(
  selectedClanId: number,
  options: {
    forceFresh?: boolean;
    includeCommunities?: boolean;
    includeSummary?: boolean;
    networkFirst?: boolean;
  } = {}
): Promise<TrustSlipPageData> {
  const clanHeaders: Record<string, string> = {};
  if (selectedClanId) {
    clanHeaders["X-Clan-Id"] = String(selectedClanId);
  }

  const canonicalSummaryPath = cacheBust("/trust-slips/me/summary");

  const fetchLegacySummaryFallback = () =>
    fetchFirstJson(
      [
        cacheBust("/trust-slips/me"),
        cacheBust("/trust-slips/me-summary"),
        cacheBust("/trust-slips/summary/me"),
      ],
      clanHeaders
    );

  const includeCommunities = options.includeCommunities !== false;
  const includeSummary = options.includeSummary !== false;

  const [meRes, clanRes, clansRes, summaryRes] = await Promise.all([
    typeof (api as any).getMe === "function"
      ? (api as any).getMe().catch(() => null)
      : Promise.resolve(null),
    typeof (api as any).getCurrentClan === "function"
      ? (api as any).getCurrentClan().catch(() => null)
      : Promise.resolve(null),
    includeCommunities && typeof (api as any).listMyClans === "function"
      ? (api as any).listMyClans().catch(() => ({ items: [] }))
      : Promise.resolve({ items: [] }),
    includeSummary
      ? (async () => {
      if (options.networkFirst) {
        const direct = await fetchCanonicalTrustSlipSummary(
          selectedClanId,
          clanHeaders,
          canonicalSummaryPath,
          {
            forceFresh: options.forceFresh,
          }
        );
        if (direct) return direct;
      }

      const viaFn = await callFirstAvailable(
        [
          "getMyTrustSlipSummary",
          "getTrustSlipSummary",
          "getTrustSlipMeSummary",
          "getMyTrustSlip",
        ],
        [
          [],
          [{ clan_id: selectedClanId || undefined }],
          [
            {
              clan_id: selectedClanId || undefined,
              header_clan_id: selectedClanId || undefined,
            },
          ],
        ]
      );

      if (viaFn) return viaFn;

      return fetchLegacySummaryFallback();
    })()
      : Promise.resolve(null),

  ]);

  return {
    me: meRes || null,
    clan: clanRes || null,
    clans: uniqueTrustSlipCommunityOptions(rowsOf(clansRes)),
    summary: normalizeTrustSlipSummary(summaryRes),
  };
}

async function fetchTrustSlipDecisionPackHistory(): Promise<{
  decisionPackAccesses: TrustSlipDecisionPackAccessRow[];
  decisionPackConsentShares: TrustSlipDecisionPackConsentShareRow[];
}> {
  const [decisionPackAccessRes, decisionPackConsentShareRes] = await Promise.all([
    typeof (api as any).getMyTrustSlipDecisionPackAccesses === "function"
      ? (api as any).getMyTrustSlipDecisionPackAccesses(12).catch(() => null)
      : Promise.resolve(null),
    typeof (api as any).getMyTrustSlipDecisionPackConsentShares === "function"
      ? (api as any).getMyTrustSlipDecisionPackConsentShares(12).catch(() => null)
      : Promise.resolve(null),
  ]);

  return {
    decisionPackAccesses: normalizeTrustSlipDecisionPackAccesses(decisionPackAccessRes),
    decisionPackConsentShares: normalizeTrustSlipDecisionPackConsentShares(decisionPackConsentShareRes),
  };
}

function mergeFreshTrustSlipSummary(
  summary: TrustSlipSummary | null,
  reissueResult: any
): TrustSlipSummary | null {
  if (!reissueResult) return summary;

  const freshCode = trustSlipCodeFromResult(reissueResult);
  if (!freshCode) return summary;

  const baseSummary =
    summary ||
    normalizeTrustSlipSummary({
      ...reissueResult,
      code: freshCode,
    });
  if (!baseSummary) return summary;

  if (!trustSlipRecordsMatch(baseSummary, reissueResult)) return null;

  const issuedAt = firstTruthy(baseSummary.issued_at, baseSummary.created_at, reissueResult.issued_at, reissueResult.created_at);
  const expiresAt = firstTruthy(baseSummary.expires_at, reissueResult.expires_at);
  const freshStatus = firstTruthy(baseSummary.status, reissueResult.status, "active");
  const freshVerifyUrl = trustSlipVerifyFrontendPath(
    freshCode,
    firstTruthy(baseSummary.public_verify_url, reissueResult.public_verify_url)
  );
  const activeFlag = firstFlag(
    baseSummary.active,
    baseSummary.merchant_view?.active,
    reissueResult.active,
    reissueResult?.merchant_view?.active
  );
  const currentFlag = firstFlag(
    baseSummary.is_current,
    baseSummary.merchant_view?.is_current,
    reissueResult.is_current,
    reissueResult?.merchant_view?.is_current
  );

  return {
    ...baseSummary,
    active: activeFlag ?? baseSummary.active,
    status: freshStatus,
    code: freshCode,
    verification_code: freshCode,
    verification_token: freshCode,
    token: freshCode,
    public_verify_url: freshVerifyUrl,
    created_at: issuedAt || baseSummary.created_at,
    issued_at: issuedAt || baseSummary.issued_at,
    expires_at: expiresAt || baseSummary.expires_at,
    is_current: currentFlag ?? true,
    merchant_view: {
      ...(baseSummary.merchant_view || {}),
      active: activeFlag ?? baseSummary.merchant_view?.active,
      status: freshStatus,
      code: freshCode,
      merchant_summary: {
        ...((baseSummary.merchant_view || {}).merchant_summary || {}),
        code: freshCode,
        expires_at: expiresAt || (baseSummary.merchant_view || {}).merchant_summary?.expires_at,
      },
    },
    merchant_summary: {
      ...(baseSummary.merchant_summary || {}),
      code: freshCode,
      expires_at: expiresAt || baseSummary.merchant_summary?.expires_at,
    },
  };
}

function reconcileSecondaryTrustSlipSummary(
  secondarySummary: TrustSlipSummary | null,
  confirmedSummary: TrustSlipSummary,
  reissueResult: any
): TrustSlipSummary | null {
  if (!secondarySummary) return null;

  const confirmedCode = trustSlipCodeFromResult(confirmedSummary);
  const secondaryCode = trustSlipCodeFromResult(secondarySummary);
  if (!secondaryCode) return null;

  if (!trustSlipRecordsMatch(secondarySummary, confirmedSummary)) {
    if (secondaryCode !== confirmedCode && secondarySummaryCanReplaceConfirmedRecord(secondarySummary, confirmedSummary)) {
      return {
        ...secondarySummary,
        trust_slip_details_pending: false,
      } as TrustSlipSummary;
    }
    return null;
  }

  const mergedSummary = mergeFreshTrustSlipSummary(secondarySummary, reissueResult);
  return mergedSummary
    ? ({ ...mergedSummary, trust_slip_details_pending: false } as TrustSlipSummary)
    : null;
}

function buildConfirmedTrustSlipIssueSummary(
  baseSummary: TrustSlipSummary | null,
  reissueResult: any,
  issuingCommunityId: number
): TrustSlipSummary | null {
  const freshCode = trustSlipCodeFromResult(reissueResult);
  if (!freshCode || !issuingCommunityId) return null;

  const resultStatus = firstTruthy(reissueResult?.status, reissueResult?.merchant_view?.status, "active").toLowerCase();
  if (["expired", "revoked", "frozen"].includes(resultStatus)) return null;

  const resultActiveFlag = firstFlag(reissueResult?.active, reissueResult?.merchant_view?.active);
  if (resultActiveFlag === false) return null;

  const resultCurrentFlag = firstFlag(reissueResult?.is_current, reissueResult?.merchant_view?.is_current);
  if (resultCurrentFlag === false) return null;

  const resultExpiry = firstTruthy(reissueResult?.expires_at, reissueResult?.merchant_view?.expires_at);
  if (isPastDate(resultExpiry)) return null;

  const resultCommunityId = positiveNumberId(
    firstTruthy(reissueResult?.community_id, reissueResult?.clan_id, reissueResult?.merchant_view?.community_id)
  );
  if (resultCommunityId && resultCommunityId !== issuingCommunityId) return null;

  const normalizedResult = normalizeTrustSlipSummary({
    ...reissueResult,
    code: freshCode,
    verification_code: freshCode,
    verification_token: freshCode,
    token: freshCode,
    status: firstTruthy(reissueResult?.status, "active"),
    community_id: firstTruthy(reissueResult?.community_id, issuingCommunityId),
    clan_id: positiveNumberId(firstTruthy(reissueResult?.clan_id, issuingCommunityId)),
  });
  const mergedSummary = mergeFreshTrustSlipSummary(normalizedResult || baseSummary, reissueResult);
  if (!mergedSummary) return null;

  return {
    ...mergedSummary,
    community_id: firstTruthy(mergedSummary.community_id, issuingCommunityId),
    clan_id: positiveNumberId(firstTruthy(mergedSummary.clan_id, issuingCommunityId)),
    trust_slip_details_pending: true,
  } as TrustSlipSummary;
}

export default function TrustSlipPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const communityConfirmationFocus =
    new URLSearchParams(location.search).get("focus") === "community-confirmation";
  const pageTopRef = useRef<HTMLDivElement | null>(null);
  const selectedClanId = Number((api as any).getSelectedClanId?.() || 0);
  const trustSlipContextKey = String(selectedClanId || 0);
  const trustSlipContextRef = useRef(trustSlipContextKey);
  const trustSlipLoadSeqRef = useRef(0);
  const communityPulseSeqRef = useRef(0);
  const merchantRailSeqRef = useRef(0);
  const decisionPackEvidenceSeqRef = useRef(0);
  const decisionPackHistorySeqRef = useRef(0);
  trustSlipContextRef.current = trustSlipContextKey;
  const routes = useMemo(
    () => ({
      dashboard: routeTarget("dashboard", selectedClanId, "trust-slip.route.dashboard"),
      identityPhone: (() => {
        const identityPath = routeTarget(
          "cci",
          selectedClanId,
          "trust-slip.route.identity-phone"
        );
        const separator = identityPath.includes("?") ? "&" : "?";
        return `${identityPath}${separator}task=phone&mode=complete`;
      })(),
      trust: routeTarget("trust", selectedClanId, "trust-slip.route.trust"),
      communityHome: routeTarget(
        "communityHome",
        selectedClanId,
        "trust-slip.route.community"
      ),
      guide: routeTarget("profile", selectedClanId, "trust-slip.route.guide"),
    }),
    [selectedClanId]
  );

  const [isCompact, setIsCompact] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.innerWidth <= 980;
  });

  const [collapsed, setCollapsed] = useState<CollapseState>(() =>
    normalizeCollapseState(
      readLocalJSON(TRUST_SLIP_UI_STORAGE_KEY, defaultCollapseState())
    )
  );

  const [loading, setLoading] = useState(true);
  const [trustSlipSummaryHydrating, setTrustSlipSummaryHydrating] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<{
    tone: NoticeTone;
    text: string;
  } | null>(null);

  const [me, setMe] = useState<any>(null);
  const [currentClan, setCurrentClan] = useState<any>(null);
  const [memberCommunityOptions, setMemberCommunityOptions] = useState<TrustSlipCommunityOption[]>([]);
  const [summary, setSummary] = useState<TrustSlipSummary | null>(null);
  const [decisionPackAccesses, setDecisionPackAccesses] = useState<TrustSlipDecisionPackAccessRow[]>([]);
  const [decisionPackConsentShares, setDecisionPackConsentShares] =
    useState<TrustSlipDecisionPackConsentShareRow[]>([]);
  const [decisionPackEvidenceExtract, setDecisionPackEvidenceExtract] =
    useState<TrustSlipDecisionPackEvidenceExtract | null>(null);
  const [decisionPackEvidenceLoading, setDecisionPackEvidenceLoading] = useState(false);
  const [decisionPackHistoryLoaded, setDecisionPackHistoryLoaded] = useState(false);
  const [housingExternalContactLabel, setHousingExternalContactLabel] = useState("");
  const [housingExternalContactChannel, setHousingExternalContactChannel] = useState("whatsapp");
  const [housingExternalContactValue, setHousingExternalContactValue] = useState("");
  const [confirmationBusy, setConfirmationBusy] = useState(false);
  const [confirmationOutcome, setConfirmationOutcome] =
    useState<CommunityConfirmationOutcome | null>(null);
  const [merchantRailBusy, setMerchantRailBusy] = useState(false);
  const [merchantRailLink, setMerchantRailLink] = useState<MerchantLinkResponse | null>(null);
  const [selectedTrustSlipPurpose, setSelectedTrustSlipPurpose] =
    useState<DecisionPackKey>(DEFAULT_DECISION_PACK.key);
  const [visibilityScope, setVisibilityScope] =
    useState<TrustSlipVisibilityScope>("community_specific");
  const [selectedIssuingCommunityOptionId, setSelectedIssuingCommunityOptionId] =
    useState("");
  const [trustSlipSetupSubmitted, setTrustSlipSetupSubmitted] = useState(false);
  const trustSlipSetupControlsTouchedRef = useRef(false);
  const trustSlipPurposeQueryRef = useRef("");
  const shareInvitationSeqRef = useRef(0);
  const [activeTrustSlipPaperPack, setActiveTrustSlipPaperPack] =
    useState<TrustSlipPaperPackKey>("share");
  const [shareInvitationPath, setShareInvitationPath] = useState("");
  const [shareInvitationBusy, setShareInvitationBusy] = useState(false);
  useEffect(() => {
    const requestedPack = new URLSearchParams(location.search).get("decision_pack");
    const matchedPack = GSN_DECISION_PACKS.find(
      (option) => option.key === requestedPack
    );
    const queryKey = `${location.search}|${matchedPack?.key || ""}`;
    if (!matchedPack || trustSlipPurposeQueryRef.current === queryKey) return;
    trustSlipPurposeQueryRef.current = queryKey;
    setSelectedTrustSlipPurpose(matchedPack.key);
  }, [location.search]);
  const selectedPurposeOption = useMemo(
    () =>
      GSN_DECISION_PACKS.find(
        (option) => option.key === selectedTrustSlipPurpose
      ) || DEFAULT_DECISION_PACK,
    [selectedTrustSlipPurpose]
  );

  const clearTrustSlipState = useCallback(() => {
    trustSlipSetupControlsTouchedRef.current = false;
    setMe(null);
    setCurrentClan(null);
    setMemberCommunityOptions([]);
    setSummary(null);
    setDecisionPackAccesses([]);
    setDecisionPackConsentShares([]);
    setDecisionPackHistoryLoaded(false);
    setDecisionPackEvidenceExtract(null);
    setDecisionPackEvidenceLoading(false);
    decisionPackEvidenceSeqRef.current += 1;
    decisionPackHistorySeqRef.current += 1;
    setConfirmationOutcome(null);
    setMerchantRailLink(null);
    setTrustSlipSetupSubmitted(false);
  }, []);

  const applyTrustSlipPageData = useCallback((data: TrustSlipPageData) => {
    setMe(data.me);
    setCurrentClan(data.clan);
    setMemberCommunityOptions((current) => (data.clans.length ? data.clans : current));
    setSummary((current) => data.summary || current);
  }, []);

  const guideItems = useMemo(() => buildTrustSlipGuideItems(), []);
  const actionGuide = useMemo(() => buildTrustSlipActionGuide(), []);
  const trustDocumentFamilyItems = useMemo(() => buildTrustDocumentFamilyItems(true), []);
  const trustDocumentUseCases = useMemo(
    () => buildTrustDocumentUseCaseItems(trustDocumentFamilyItems, "trust-slip"),
    [trustDocumentFamilyItems]
  );

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    if (location.hash) return undefined;

    const restoreTop = () => {
      const target = pageTopRef.current;
      if (!target) return;

      revealElementWithoutJump(target, {
        surface: "trust-slip",
        targetId: "trust-slip-page-top",
        reason: "route-reset",
      });
    };

    restoreTop();
    const frame = window.requestAnimationFrame(restoreTop);
    const timer = window.setTimeout(restoreTop, 180);

    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [location.hash, location.pathname, location.search]);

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
    writeLocalJSON(TRUST_SLIP_UI_STORAGE_KEY, collapsed);
  }, [collapsed]);

  useEffect(() => {
    if (!notice) return;

    const timer = window.setTimeout(() => {
      setNotice(null);
    }, 2400);

    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    let alive = true;
    const loadSeq = trustSlipLoadSeqRef.current + 1;
    trustSlipLoadSeqRef.current = loadSeq;
    communityPulseSeqRef.current += 1;
    merchantRailSeqRef.current += 1;
    const contextKey = trustSlipContextKey;

    (async () => {
      setLoading(true);
      setTrustSlipSummaryHydrating(true);
      setRefreshing(false);
      setConfirmationBusy(false);
      setMerchantRailBusy(false);
      clearTrustSlipState();

      try {
        const initialData = await fetchTrustSlipPageData(selectedClanId, {
          includeCommunities: true,
          includeSummary: false,
        });

        if (
          !alive ||
          loadSeq !== trustSlipLoadSeqRef.current ||
          contextKey !== trustSlipContextRef.current
        ) {
          return;
        }

        applyTrustSlipPageData(initialData);
        setConfirmationOutcome(null);
        setLoading(false);

        const data = await fetchTrustSlipPageData(selectedClanId, {
          networkFirst: true,
        });

        if (
          !alive ||
          loadSeq !== trustSlipLoadSeqRef.current ||
          contextKey !== trustSlipContextRef.current
        ) {
          return;
        }

        applyTrustSlipPageData(data);
        setTrustSlipSummaryHydrating(false);
      } finally {
        if (
          alive &&
          loadSeq === trustSlipLoadSeqRef.current &&
          contextKey === trustSlipContextRef.current
        ) {
          setLoading(false);
          setTrustSlipSummaryHydrating(false);
        }
      }
    })();

    return () => {
      alive = false;
    };
  }, [applyTrustSlipPageData, clearTrustSlipState, selectedClanId, trustSlipContextKey]);

  useEffect(() => {
    if (collapsed.decisionPackPrivatePreview) {
      decisionPackEvidenceSeqRef.current += 1;
      setDecisionPackEvidenceLoading(false);
      return undefined;
    }

    let alive = true;
    const evidenceSeq = decisionPackEvidenceSeqRef.current + 1;
    decisionPackEvidenceSeqRef.current = evidenceSeq;

    (async () => {
      setDecisionPackEvidenceLoading(true);
      try {
        const raw =
          typeof (api as any).getMyTrustSlipDecisionPackEvidence === "function"
            ? await (api as any).getMyTrustSlipDecisionPackEvidence(
                selectedPurposeOption.key,
                80
              )
            : null;

        if (!alive || evidenceSeq !== decisionPackEvidenceSeqRef.current) return;
        setDecisionPackEvidenceExtract(normalizeTrustSlipDecisionPackEvidence(raw));
      } catch {
        if (!alive || evidenceSeq !== decisionPackEvidenceSeqRef.current) return;
        setDecisionPackEvidenceExtract(null);
      } finally {
        if (alive && evidenceSeq === decisionPackEvidenceSeqRef.current) {
          setDecisionPackEvidenceLoading(false);
        }
      }
    })();

    return () => {
      alive = false;
    };
  }, [collapsed.decisionPackPrivatePreview, selectedPurposeOption.key]);

  useEffect(() => {
    if (collapsed.decisionPackPrivatePreview || decisionPackHistoryLoaded) return undefined;

    let alive = true;
    const historySeq = decisionPackHistorySeqRef.current + 1;
    decisionPackHistorySeqRef.current = historySeq;

    (async () => {
      try {
        const data = await fetchTrustSlipDecisionPackHistory();
        if (!alive || historySeq !== decisionPackHistorySeqRef.current) return;
        setDecisionPackAccesses(data.decisionPackAccesses);
        setDecisionPackConsentShares(data.decisionPackConsentShares);
        setDecisionPackHistoryLoaded(true);
      } catch {
        if (!alive || historySeq !== decisionPackHistorySeqRef.current) return;
        setDecisionPackAccesses([]);
        setDecisionPackConsentShares([]);
      }
    })();

    return () => {
      alive = false;
    };
  }, [collapsed.decisionPackPrivatePreview, decisionPackHistoryLoaded]);

  useEffect(() => {
    let alive = true;

    async function refreshVisibleTrustSlip() {
      if (loading) return;
      const loadSeq = trustSlipLoadSeqRef.current + 1;
      trustSlipLoadSeqRef.current = loadSeq;
      const contextKey = trustSlipContextRef.current;

      try {
        const data = await fetchTrustSlipPageData(selectedClanId, {
          networkFirst: true,
        });

        if (
          !alive ||
          loadSeq !== trustSlipLoadSeqRef.current ||
          contextKey !== trustSlipContextRef.current
        ) {
          return;
        }

        applyTrustSlipPageData(data);
      } catch {
        // Keep the last usable TrustSlip visible if a background refresh fails.
      } finally {
        if (
          alive &&
          loadSeq === trustSlipLoadSeqRef.current &&
          contextKey === trustSlipContextRef.current
        ) {
          setRefreshing(false);
        }
      }
    }

    const handleFocus = () => {
      void refreshVisibleTrustSlip();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void refreshVisibleTrustSlip();
      }
    };

    window.addEventListener("focus", handleFocus);
    window.addEventListener("pageshow", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      alive = false;
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("pageshow", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [applyTrustSlipPageData, loading, selectedClanId]);

  async function refreshTrustSlip() {
    if (refreshing) return;

    if (
      !trustSlipCode &&
      safeStr(summary?.reason).toLowerCase() === "phone_unverified"
    ) {
      showNotice(
        "error",
        firstTruthy(
          summary?.detail,
          "Verify your phone number to activate TrustSlip portability."
        )
      );
      return;
    }

    const activeIssuingCommunityId = issuingCommunityId;
    if (!activeIssuingCommunityId) {
      showNotice(
        "error",
        "Choose an active community before generating TrustSlip. All visible context can be shared after a real community issues the TrustSlip."
      );
      return;
    }

    const loadSeq = trustSlipLoadSeqRef.current + 1;
    trustSlipLoadSeqRef.current = loadSeq;
    communityPulseSeqRef.current += 1;
    merchantRailSeqRef.current += 1;
    const contextKey = trustSlipContextRef.current;

    setRefreshing(true);
    setConfirmationBusy(false);
    setMerchantRailBusy(false);
    let confirmedIssueApplied = false;
    try {
      const reissueResult = await api.reissueMyTrustSlip({
        reason: "holder_requested_fresh_public_trustslip",
        force: true,
        community_id: activeIssuingCommunityId,
      });
      const confirmedSummary = buildConfirmedTrustSlipIssueSummary(
        summary,
        reissueResult,
        activeIssuingCommunityId
      );
      const issuedCode = trustSlipCodeFromResult(confirmedSummary || reissueResult);

      if (
        loadSeq !== trustSlipLoadSeqRef.current ||
        contextKey !== trustSlipContextRef.current
      ) {
        return;
      }

      if (!confirmedSummary || !issuedCode) {
        setTrustSlipSetupSubmitted(false);
        showNotice(
          "error",
          confirmedSummary?.reason
            ? trustSlipIssueNoticeText({ detail: confirmedSummary })
            : "TrustSlip is not ready yet. GSN did not return a current code for this community."
        );
        return;
      }

      applyTrustSlipPageData({
        me,
        clan: currentClan,
        clans: memberCommunityOptions,
        summary: confirmedSummary,
      });
      setConfirmationOutcome(null);
      setMerchantRailLink(null);
      setTrustSlipSetupSubmitted(true);
      setActiveTrustSlipPaperPack("share");
      confirmedIssueApplied = true;
      setRefreshing(false);
      showNotice("success", trustSlipReissueSuccessNotice(reissueResult));

      const data = await fetchTrustSlipPageData(activeIssuingCommunityId, {
        forceFresh: true,
        networkFirst: true,
      });
      if (
        loadSeq !== trustSlipLoadSeqRef.current ||
        contextKey !== trustSlipContextRef.current
      ) {
        return;
      }
      const mergedSummary = reconcileSecondaryTrustSlipSummary(
        data.summary,
        confirmedSummary,
        reissueResult
      );
      applyTrustSlipPageData({
        ...data,
        summary: mergedSummary || confirmedSummary,
      });
    } catch (error: any) {
      if (
        loadSeq === trustSlipLoadSeqRef.current &&
        contextKey === trustSlipContextRef.current
      ) {
        if (confirmedIssueApplied) {
          showNotice(
            "success",
            "Your TrustSlip was created. Some document details could not be loaded."
          );
        } else {
          showNotice("error", trustSlipIssueNoticeText(error));
        }
      }
    } finally {
      if (loadSeq === trustSlipLoadSeqRef.current) {
        setRefreshing(false);
      }
    }
  }

  const holderName = useMemo(() => {
    const candidate = firstTruthy(
      summary?.merchant_view?.display_name,
      summary?.merchant_summary?.display_name,
      summary?.display_name,
      me?.display_name,
      me?.nickname,
      me?.name,
      me?.first_name,
      me?.email
    );
    if (candidate && !isMissingHolderName(candidate)) return candidate;

    const holderId = firstTruthy(
      summary?.merchant_view?.gmfn_id,
      summary?.merchant_view?.identity_context?.gmfn_id,
      summary?.merchant_summary?.gmfn_id,
      summary?.identity_context?.gmfn_id,
      summary?.gmfn_id,
      me?.gmfn_id,
      api.getStoredGmfnId()
    );
    return holderId ? `GSN holder ${holderId}` : "GSN holder";
  }, [summary, me]);

  const gmfnIdValue = useMemo(() => {
    return firstTruthy(
      summary?.merchant_view?.gmfn_id,
      summary?.merchant_view?.identity_context?.gmfn_id,
      summary?.merchant_summary?.gmfn_id,
      summary?.identity_context?.gmfn_id,
      summary?.gmfn_id,
      me?.gmfn_id,
      api.getStoredGmfnId()
    );
  }, [summary, me]);
  const gmfnId = gmfnIdValue || "Not issued yet";

  const communityName = useMemo(() => {
    return (
      firstTruthy(
        summary?.merchant_view?.community,
        summary?.merchant_summary?.community,
        summary?.community,
        currentClan?.marketplace_name,
        currentClan?.name,
        currentClan?.display_name,
        currentClan?.title
      ) || (selectedClanId ? `Community ${selectedClanId}` : "No current community")
    );
  }, [summary, currentClan, selectedClanId]);

  const communityRefValue = useMemo(() => {
    return firstTruthy(
      summary?.community_global_id,
      summary?.community_code,
      summary?.clan_code,
      summary?.community_id,
      currentClan?.community_global_id,
      currentClan?.community_code,
      currentClan?.clan_code
    );
  }, [summary, currentClan]);
  const communityRef = useMemo(
    () => firstTruthy(communityRefValue, "No community ID yet"),
    [communityRefValue]
  );

  const fallbackVerificationCommunityId = useMemo(
    () =>
      firstTruthy(
        summary?.community_id,
        summary?.clan_id,
        currentClan?.id,
        currentClan?.clan_id,
        selectedClanId
      ),
    [summary, currentClan, selectedClanId]
  );
  const currentTrustSlipAnchorCommunityId = positiveNumberId(
    firstTruthy(summary?.community_id, summary?.clan_id)
  );
  const verificationCommunityOptions = useMemo(
    () =>
      uniqueTrustSlipCommunityOptions([
        ...memberCommunityOptions,
        {
          id: fallbackVerificationCommunityId,
          label: communityName,
          ref: communityRefValue,
        },
      ]),
    [memberCommunityOptions, fallbackVerificationCommunityId, communityName, communityRefValue]
  );

  useEffect(() => {
    if (!verificationCommunityOptions.length) {
      if (selectedIssuingCommunityOptionId) {
        setSelectedIssuingCommunityOptionId("");
      }
      return;
    }

    const stillVisible = verificationCommunityOptions.some(
      (option) => option.id === selectedIssuingCommunityOptionId
    );
    if (!stillVisible) {
      const preferred =
        verificationCommunityOptions.find(
          (option) => option.id === fallbackVerificationCommunityId
        ) || verificationCommunityOptions[0];
      setSelectedIssuingCommunityOptionId(preferred.id);
    }
  }, [
    fallbackVerificationCommunityId,
    selectedIssuingCommunityOptionId,
    verificationCommunityOptions,
  ]);

  useEffect(() => {
    if (trustSlipSetupControlsTouchedRef.current) return;
    if (!currentTrustSlipAnchorCommunityId) return;

    const anchorOptionId = String(currentTrustSlipAnchorCommunityId);
    const anchorIsVisible = verificationCommunityOptions.some(
      (option) => option.id === anchorOptionId
    );
    if (!anchorIsVisible) return;

    if (visibilityScope !== "community_specific") {
      setVisibilityScope("community_specific");
    }
    if (selectedIssuingCommunityOptionId !== anchorOptionId) {
      setSelectedIssuingCommunityOptionId(anchorOptionId);
    }
  }, [
    currentTrustSlipAnchorCommunityId,
    selectedIssuingCommunityOptionId,
    verificationCommunityOptions,
    visibilityScope,
  ]);

  const selectedVerificationCommunityOption = useMemo(
    () =>
      verificationCommunityOptions.find(
        (option) => option.id === selectedIssuingCommunityOptionId
      ) ||
      verificationCommunityOptions.find(
        (option) => option.id === fallbackVerificationCommunityId
      ) ||
      verificationCommunityOptions[0] ||
      null,
    [
      fallbackVerificationCommunityId,
      selectedIssuingCommunityOptionId,
      verificationCommunityOptions,
    ]
  );
  const selectedVerificationCommunityId = firstTruthy(
    selectedVerificationCommunityOption?.id,
    fallbackVerificationCommunityId
  );
  const selectedVerificationCommunityName = firstTruthy(
    selectedVerificationCommunityOption?.label,
    communityName
  );
  const selectedVerificationCommunityRef = firstTruthy(
    selectedVerificationCommunityOption?.ref,
    communityRefValue
  );
  const verificationScopeSelectValue =
    visibilityScope === "all_visible_communities"
      ? "all_visible_communities"
      : `community:${selectedVerificationCommunityId}`;
  const verificationScopeLabel =
    visibilityScope === "community_specific"
      ? `This community: ${selectedVerificationCommunityName}`
      : "All visible community context";
  const issuingCommunityId = positiveNumberId(selectedVerificationCommunityId);
  const verificationScopeBoundary =
    visibilityScope === "community_specific"
      ? `Live confirmation requests should be answered by ${selectedVerificationCommunityName}. Other communities are not treated as giving the same judgement.`
      : issuingCommunityId
        ? `All visible context can travel with the link, but this TrustSlip is still issued from ${selectedVerificationCommunityName}. It is not proof that every community gives the same judgement.`
        : "Choose an active community before using all visible community context.";
  const verificationScopeCompactBoundary =
    visibilityScope === "community_specific"
      ? `Only ${selectedVerificationCommunityName} speaks for this TrustSlip.`
      : issuingCommunityId
        ? `${selectedVerificationCommunityName} still issues this TrustSlip.`
        : "Choose an active community first.";
  const trustSlipNeedsSelectedCommunityRefresh = Boolean(
    visibilityScope === "community_specific" &&
      issuingCommunityId &&
      currentTrustSlipAnchorCommunityId &&
      issuingCommunityId !== currentTrustSlipAnchorCommunityId
  );
  const trustSlipSelectedCommunityRefreshText = trustSlipNeedsSelectedCommunityRefresh
    ? `Refresh TrustSlip before sharing so the public code is issued from ${selectedVerificationCommunityName}.`
    : "";
  const trustSlipCode = useMemo(() => {
    return firstTruthy(
      summary?.merchant_view?.code,
      summary?.verification_code,
      summary?.code,
      summary?.verification_token,
      summary?.token
    );
  }, [summary]);
  const trustSlipCodeRef = useRef("");
  trustSlipCodeRef.current = trustSlipCode;
  const trustSlipIssueReason = safeStr(summary?.reason).toLowerCase();
  const trustSlipSummaryLoading = trustSlipSummaryHydrating && !summary;
  const trustSlipDetailsPending = Boolean((summary as any)?.trust_slip_details_pending);
  const trustSlipBlockedByPhone =
    !trustSlipCode &&
    (trustSlipIssueReason === "phone_unverified" ||
      /verify your phone/i.test(safeStr(summary?.detail)));
  const trustSlipBlockedByCommunity =
    !trustSlipCode &&
    ["community_membership_required", "selected_community_required"].includes(
      trustSlipIssueReason
    ) &&
    !issuingCommunityId;
  const trustSlipBlockedByIssue =
    !trustSlipCode && trustSlipIssueReason === "trustslip_issue_blocked";
  const trustSlipHasSetupBlocker =
    trustSlipBlockedByPhone ||
    trustSlipBlockedByCommunity ||
    trustSlipBlockedByIssue;
  const trustSlipBlockDetail = firstTruthy(
    summary?.detail,
    trustSlipBlockedByCommunity
      ? "Join or create a community before GSN can issue a TrustSlip. TrustSlip needs a community anchor so the evidence has provenance."
      : "Verify your phone number to activate TrustSlip portability."
  );
  const trustSlipBlockTitle = trustSlipBlockedByPhone
    ? "Phone verification needed"
    : trustSlipBlockedByCommunity
      ? "Community anchor needed"
      : trustSlipBlockedByIssue
        ? "TrustSlip cannot be issued yet"
        : "TrustSlip setup needed";
  const trustSlipBlockFirstStep = trustSlipBlockedByPhone
    ? "Verify your phone, then return here to generate the TrustSlip."
    : trustSlipBlockedByCommunity
      ? "Open Community Home and join or create the community that should anchor this TrustSlip."
      : "Check phone verification and active community membership first.";

  const shortVerifyPath = useMemo(() => {
    return trustSlipVerifyFrontendPath(
      trustSlipCode,
      summary?.public_verify_url || ""
    );
  }, [summary, trustSlipCode]);
  const shortVerifyUrl = useMemo(
    () => toFrontendAbsoluteUrl(shortVerifyPath),
    [shortVerifyPath]
  );
  const shareInvitationUrl = useMemo(
    () => toFrontendAbsoluteUrl(shareInvitationPath),
    [shareInvitationPath]
  );
  const verifyPath = shareInvitationPath;
  const verifyUrl = shareInvitationUrl;
  const hasUsableTrustSlipShare = Boolean(
    trustSlipCode && shortVerifyPath && shortVerifyUrl
  );
  const trustSlipShareStatus = safeStr(
    summary?.status || summary?.merchant_view?.status || ""
  ).toLowerCase();
  const trustSlipShareBlockedByCurrentness = Boolean(
    summary?.is_current === false ||
      summary?.merchant_view?.active === false ||
      ["expired", "revoked", "frozen"].includes(trustSlipShareStatus) ||
      isPastDate(summary?.merchant_view?.expires_at || summary?.expires_at)
  );
  const canCreateShareInvitation =
    hasUsableTrustSlipShare &&
    !trustSlipNeedsSelectedCommunityRefresh &&
    !trustSlipShareBlockedByCurrentness;

  useEffect(() => {
    const seq = shareInvitationSeqRef.current + 1;
    shareInvitationSeqRef.current = seq;
    setShareInvitationPath("");
    if (!canCreateShareInvitation) {
      setShareInvitationBusy(false);
      return undefined;
    }

    let alive = true;
    setShareInvitationBusy(true);
    (async () => {
      try {
        const result = await (api as any).createTrustSlipShareInvitation({
          decision_pack: selectedPurposeOption.key,
          access_scope: visibilityScope,
          verification_scope: visibilityScope,
          verification_community_id:
            visibilityScope === "community_specific" ? selectedVerificationCommunityId : undefined,
          verification_community_ref:
            visibilityScope === "community_specific" ? selectedVerificationCommunityRef : undefined,
        });
        if (!alive || seq !== shareInvitationSeqRef.current) return;
        const path = firstTruthy(result?.share_path, result?.share_url, result?.item?.path);
        setShareInvitationPath(path.startsWith("/t/s/") ? path : "");
      } catch {
        if (alive && seq === shareInvitationSeqRef.current) {
          setShareInvitationPath("");
        }
      } finally {
        if (alive && seq === shareInvitationSeqRef.current) {
          setShareInvitationBusy(false);
        }
      }
    })();

    return () => {
      alive = false;
    };
  }, [
    canCreateShareInvitation,
    selectedPurposeOption.key,
    selectedVerificationCommunityId,
    selectedVerificationCommunityRef,
    visibilityScope,
    trustSlipCode,
  ]);

  const hasUsableCurrentTrustSlipShare =
    canCreateShareInvitation && Boolean(shareInvitationPath && shareInvitationUrl);
  const trustSlipHolderDocumentVisible =
    hasUsableTrustSlipShare && trustSlipSetupSubmitted;
  const merchantRailReleasePath = useMemo(
    () => (merchantRailLink?.path ? merchantReleaseDeskPath(merchantRailLink.path) : ""),
    [merchantRailLink?.path]
  );
  const merchantRailReleaseUrl = useMemo(
    () => toFrontendAbsoluteUrl(merchantRailReleasePath),
    [merchantRailReleasePath]
  );

  const qrValue = firstTruthy(verifyUrl, verifyPath);

  const merchantBand = firstTruthy(
    (summary as any)?.trust_band,
    (summary as any)?.trust_class,
    (summary as any)?.open_trust_band,
    summary?.merchant_view?.merchant_summary?.band,
    summary?.merchant_view?.band,
    summary?.merchant_summary?.band,
    summary?.band,
    summary?.level,
    (summary as any)?.level_label,
    "Evidence not shown"
  );
  const normalizedMerchantBand = normalizeTrustBand(merchantBand);
  const merchantBandLabel = getTrustBandShortLabel(merchantBand);

  const merchantTrustLimit = firstTruthy(
    summary?.merchant_view?.trust_limit,
    summary?.merchant_summary?.trust_limit,
    summary?.trust_limit,
    summary?.trust_slip_limit,
    "Not shown"
  );

  const merchantCurrency = firstTruthy(
    summary?.merchant_view?.currency,
    summary?.merchant_summary?.currency,
    summary?.currency,
    "NGN"
  );

  const merchantVisibility = firstTruthy(
    summary?.merchant_view?.visibility_level,
    summary?.merchant_visibility_level,
    "standard"
  );

  const merchantVerifyActive = Boolean((summary as any)?.merchant_verify_active);
  const merchantVerifyRequired = Boolean(
    (summary as any)?.merchant_verify_subscription_required
  );
  const merchantVerifyDetail = firstTruthy(
    (summary as any)?.merchant_verify_detail,
    merchantVerifyActive
      ? "External merchant verification is active."
      : "External merchant verification requires an active Merchant Verify subscription."
  );
  const merchantViewVerified =
    summary?.merchant_view?.verified ?? summary?.verified ?? false;
  const merchantViewActive =
    summary?.merchant_view?.active ?? summary?.active ?? false;
  const merchantViewPhoneVerified = hasFlag(
    summary?.merchant_view?.phone_verified,
    summary?.phone_verified,
    summary?.merchant_summary?.phone_verified,
    summary?.merchant_view?.identity_context?.phone_verified,
    summary?.identity_context?.phone_verified
  );
  const rawTrustSlipStatus = safeStr(
    summary?.status || summary?.merchant_view?.status || ""
  ).toLowerCase();
  const trustSlipExpiredByDate = isPastDate(
    summary?.merchant_view?.expires_at || summary?.expires_at
  );
  const trustSlipPublicStatus =
    trustSlipSummaryLoading
      ? "Checking"
      : trustSlipBlockedByPhone
      ? "Phone check needed"
      : rawTrustSlipStatus === "expired" || trustSlipExpiredByDate
      ? "Needs refresh"
      : rawTrustSlipStatus === "revoked"
      ? "Revoked"
      : rawTrustSlipStatus === "frozen"
      ? "Frozen"
      : trustSlipCode
      ? "Ready to verify"
      : "Preparing";
  const trustSlipStatusNote =
    trustSlipSummaryLoading
      ? "GSN is opening the TrustSlip now while the latest code and evidence summary are checked in the background."
      : trustSlipBlockedByPhone
      ? trustSlipBlockDetail
      : rawTrustSlipStatus === "expired" || trustSlipExpiredByDate
      ? "This TrustSlip exists, but the current public record window has passed. Refresh or generate a current TrustSlip before asking anyone to rely on it."
      : rawTrustSlipStatus === "revoked" || rawTrustSlipStatus === "frozen"
      ? "Do not rely on this TrustSlip until the status is cleared and a fresh verification record is available."
      : trustSlipCode && trustSlipDetailsPending
      ? "Your TrustSlip was created. Some document details are still loading."
      : trustSlipCode
      ? "This TrustSlip has a code and can be checked through the verify page."
      : "A public TrustSlip code is not ready yet. Refresh TrustSlip, and if it still stays here, complete the required phone or identity step first.";

  const cciScore = firstTruthy(
    summary?.merchant_view?.cci_score,
    summary?.merchant_summary?.cci_score,
    summary?.cci_score,
    "Not stated"
  );

  const cciBand = firstTruthy(
    summary?.merchant_view?.cci_band,
    summary?.merchant_summary?.cci_band,
    summary?.cci_band,
    "Not stated"
  );

  const disclaimer = firstTruthy(
    summary?.merchant_view?.disclaimer,
    summary?.disclaimer,
    "TrustSlip is a portable summary derived from GSN trust history."
  );

  const capacityContext = summary?.evidence_summary?.capacity_context || null;
  const readinessContext = summary?.evidence_summary?.readiness_context || null;
  const riskFlags = Array.isArray(summary?.risk_flags) ? summary.risk_flags : [];
  const riskFlagLabels = riskFlags.map((flag) => trustRiskFlagLabel(flag));
  const hasRepaymentCaution = riskFlags.some((flag) =>
    /default|repayment_delay|no_verified_repayment|without_repayment/i.test(
      safeStr(flag)
    )
  );
  const capacityReasons = Array.isArray(capacityContext?.reasons)
    ? capacityContext.reasons
    : [];
  const readinessReasons = Array.isArray(readinessContext?.reasons)
    ? readinessContext.reasons
    : [];
  const commitmentDiscipline = summary?.evidence_summary?.commitment_discipline || {};
  const personalCommitmentDiscipline =
    summary?.evidence_summary?.personal_commitment_discipline || {};
  const contributionDiscipline = commitmentDiscipline?.contribution || {};
  const repaymentDiscipline = commitmentDiscipline?.repayment || {};
  const commitmentPlainLanguage = firstTruthy(commitmentDiscipline?.plain_language);
  const personalCommitmentPlainLanguage = firstTruthy(
    personalCommitmentDiscipline?.plain_language
  );
  const identityContext =
    summary?.identity_context || summary?.merchant_view?.identity_context || {};
  const communityContext =
    summary?.community_context || summary?.merchant_view?.community_context || {};
  const cciExplainer =
    summary?.cci_explainer ||
    summary?.merchant_view?.cci_explainer ||
    summary?.merchant_summary?.cci_explainer ||
    {};
  const profileImageUrl = resolveSharedProfileImage(
    me,
    summary?.profile_image_url,
    summary?.merchant_view?.profile_image_url,
    summary?.merchant_summary?.profile_image_url,
    identityContext?.profile_image_url
  );
  const holderRole = firstTruthy(
    summary?.holder_role,
    summary?.merchant_view?.holder_role,
    summary?.merchant_summary?.holder_role,
    communityContext?.holder_role,
    "member"
  );
  const activeMemberCount = firstTruthy(
    summary?.active_member_count,
    summary?.community_member_count,
    summary?.merchant_view?.active_member_count,
    summary?.merchant_summary?.active_member_count,
    communityContext?.active_member_count
  );
  const activeCommunityCount = firstTruthy(
    summary?.active_clan_count,
    communityContext?.active_community_count
  );
  const aggregateCommunityScope = numericCount(activeCommunityCount) > 1
    ? `${activeCommunityCount} active community contexts are visible to this TrustSlip.`
    : "Primary community is shown; wider-network reading remains a separate evidence signal.";
  const memberWitnessCount = firstTruthy(
    summary?.member_witness_count,
    summary?.merchant_view?.member_witness_count,
    summary?.merchant_view?.merchant_summary?.member_witness_count,
    summary?.merchant_summary?.member_witness_count,
    communityContext?.member_witness_count
  );
  const membershipStrengthLabel = firstTruthy(
    summary?.membership_strength_label,
    summary?.merchant_view?.membership_strength_label,
    summary?.merchant_view?.merchant_summary?.membership_strength_label,
    summary?.merchant_summary?.membership_strength_label,
    communityContext?.membership_strength_label
  );
  const membershipRenewalStatusLabel = firstTruthy(
    summary?.membership_renewal_status_label,
    summary?.merchant_view?.membership_renewal_status_label,
    summary?.merchant_view?.merchant_summary?.membership_renewal_status_label,
    summary?.merchant_summary?.membership_renewal_status_label,
    communityContext?.membership_renewal_status_label
  );
  const membershipValidUntil = firstTruthy(
    summary?.membership_valid_until,
    summary?.merchant_view?.membership_valid_until,
    summary?.merchant_view?.merchant_summary?.membership_valid_until,
    summary?.merchant_summary?.membership_valid_until,
    communityContext?.membership_valid_until
  );
  const nextWitnessRenewalAt = firstTruthy(
    summary?.next_witness_renewal_at,
    summary?.merchant_view?.next_witness_renewal_at,
    summary?.merchant_view?.merchant_summary?.next_witness_renewal_at,
    summary?.merchant_summary?.next_witness_renewal_at,
    communityContext?.next_witness_renewal_at
  );
  const nextWitnessRenewalStatusLabel = firstTruthy(
    summary?.next_witness_renewal_status_label,
    summary?.merchant_view?.next_witness_renewal_status_label,
    summary?.merchant_view?.merchant_summary?.next_witness_renewal_status_label,
    summary?.merchant_summary?.next_witness_renewal_status_label,
    communityContext?.next_witness_renewal_status_label,
    "Not Started"
  );
  const membershipCurrentnessLabel = firstTruthy(
    summary?.membership_currentness_label,
    summary?.merchant_view?.membership_currentness_label,
    summary?.merchant_view?.merchant_summary?.membership_currentness_label,
    summary?.merchant_summary?.membership_currentness_label,
    communityContext?.membership_currentness_label,
    "Witness renewal not started"
  );
  const membershipCurrentnessScope = firstTruthy(
    summary?.membership_currentness_scope,
    summary?.merchant_view?.membership_currentness_scope,
    summary?.merchant_view?.merchant_summary?.membership_currentness_scope,
    summary?.merchant_summary?.membership_currentness_scope,
    communityContext?.membership_currentness_scope,
    "This active membership record has no current witness validity window. Ask for member witnesses, TrustSlip, or live community confirmation before a serious decision."
  );
  const communityActivityCount = firstTruthy(
    summary?.community_activity_count,
    summary?.merchant_view?.community_activity_count,
    summary?.merchant_view?.merchant_summary?.community_activity_count,
    summary?.merchant_summary?.community_activity_count,
    communityContext?.community_activity_count
  );
  const communityActivityLatestAt = firstTruthy(
    summary?.community_activity_latest_at,
    summary?.merchant_view?.community_activity_latest_at,
    summary?.merchant_view?.merchant_summary?.community_activity_latest_at,
    summary?.merchant_summary?.community_activity_latest_at,
    communityContext?.community_activity_latest_at
  );
  const communityActivityCategories = firstStringList(
    summary?.community_activity_categories,
    summary?.merchant_view?.community_activity_categories,
    summary?.merchant_view?.merchant_summary?.community_activity_categories,
    summary?.merchant_summary?.community_activity_categories,
    communityContext?.community_activity_categories
  );
  const communityActivityLabel = firstTruthy(
    summary?.community_activity_label,
    summary?.merchant_view?.community_activity_label,
    summary?.merchant_view?.merchant_summary?.community_activity_label,
    summary?.merchant_summary?.community_activity_label,
    communityContext?.community_activity_label
  );
  const memberWitnessSignal =
    memberWitnessCount && membershipStrengthLabel
      ? `${membershipStrengthLabel}; ${memberWitnessCount} member witness${
          memberWitnessCount === "1" ? "" : "es"
        }`
      : "not shown";
  const communityActivitySignal = communityActivityCount
    ? `${communityActivityCount} community activity event${
        communityActivityCount === "1" ? "" : "s"
      }${
        communityActivityCategories.length
          ? ` across ${communityActivityCategories.join(", ")}`
          : ""
      }`
    : "not shown";
  const communityParticipationEvidence =
    summary?.community_participation_evidence ||
    summary?.merchant_view?.community_participation_evidence ||
    summary?.merchant_view?.merchant_summary?.community_participation_evidence ||
    summary?.merchant_summary?.community_participation_evidence ||
    summary?.evidence_summary?.community_participation ||
    {};
  const communityParticipationCount = numericCount(
    communityParticipationEvidence?.evidence_count
  );
  const communityParticipationResponseTotal = numericCount(
    communityParticipationEvidence?.response_total
  );
  const communityParticipationAttendanceCount = numericCount(
    communityParticipationEvidence?.attendance_count
  );
  const communityParticipationStatusLabel = firstTruthy(
    communityParticipationEvidence?.status_label,
    communityParticipationCount > 0
      ? "Official response evidence visible"
      : "No participation evidence shown"
  );
  const communityParticipationPlainLanguage = firstTruthy(
    communityParticipationEvidence?.plain_language,
    communityParticipationCount > 0
      ? `This member has ${communityParticipationCount} official notice or meeting response evidence item${communityParticipationCount === 1 ? "" : "s"}.`
      : "No official notice or meeting response evidence is shown for this TrustSlip community yet."
  );
  const communityParticipationBoundary = firstTruthy(
    communityParticipationEvidence?.boundary,
    "Public-safe aggregate only. Raw messages, private reasons, contact details, and WhatsApp chat content are not shown on TrustSlip."
  );
  const communityParticipationLatestLabel =
    safeDateTime(communityParticipationEvidence?.latest_at) || "Not shown";
  const communityParticipationCategoryLabel = firstTruthy(
    Array.isArray(communityParticipationEvidence?.categories)
      ? communityParticipationEvidence.categories.map((item) => safeStr(item)).filter(Boolean).slice(0, 3).join(", ")
      : "",
    "No categories shown"
  );
  const communityParticipationRows: Array<[GsnIconName, string, string]> = [
    ["megaphone", "Official responses", String(communityParticipationResponseTotal)],
    ["community-building", "Meeting attendance", String(communityParticipationAttendanceCount)],
    ["calendar", "Latest", communityParticipationLatestLabel],
    ["evidence", "Categories", communityParticipationCategoryLabel],
    ["shield", "Boundary", communityParticipationBoundary],
  ];

  const relationshipEvidenceSummary =
    summary?.relationship_evidence_summary ||
    summary?.merchant_view?.relationship_evidence_summary ||
    summary?.merchant_view?.merchant_summary?.relationship_evidence_summary ||
    summary?.merchant_summary?.relationship_evidence_summary ||
    {};
  const relationshipEvidenceLabel = firstTruthy(
    relationshipEvidenceSummary?.summary_label,
    Array.isArray(relationshipEvidenceSummary?.rows)
      ? relationshipEvidenceSummary.rows[0]?.relationship_label
      : "",
  );
  const relationshipEvidenceCount = numericCount(
    relationshipEvidenceSummary?.evidence_count
  );
  const visibleEvidencePoints =
    numericCount(summary?.sponsor_count ?? summary?.merchant_summary?.sponsor_count) +
    numericCount(summary?.active_clan_count) +
    numericCount(summary?.unique_counterparties);
  const trustSlipEvidenceStatus =
    visibleEvidencePoints <= 0
      ? "limited"
      : normalizedMerchantBand === "A" || normalizedMerchantBand === "B"
        ? "strong"
        : normalizedMerchantBand === "C"
          ? "mixed"
          : "limited";
  const trustSlipEvidenceLanguage = getTrustEvidenceLanguage(trustSlipEvidenceStatus, {
    lowData: visibleEvidencePoints <= 0 && !trustSlipCode,
  });
  const evidenceDepthText = `${trustSlipEvidenceLanguage.label}: ${
    trustSlipEvidenceLanguage.plainMeaning
  } Sponsors: ${countOrNotProvided(
    summary?.sponsor_count ?? summary?.merchant_summary?.sponsor_count
  )}; active communities: ${countOrNotProvided(
    summary?.active_clan_count
  )}; counterparties: ${countOrNotProvided(summary?.unique_counterparties)}.`;
  const riskSignalText =
    riskFlags.length > 0
      ? `Cautions shown: ${riskFlagLabels.join(", ")}`
      : Array.isArray(summary?.risk_flags)
      ? "No risk flags shown."
      : "Risk data not shown at this visibility level.";
  const identityStatusLabel = firstTruthy(
    summary?.identity_status_label,
    summary?.merchant_view?.identity_status_label,
    summary?.merchant_summary?.identity_status_label,
    identityContext?.identity_status_label
  );
  const phoneRecorded =
    merchantViewPhoneVerified ||
    hasFlag(
      summary?.phone_recorded,
      summary?.merchant_view?.phone_recorded,
      summary?.merchant_summary?.phone_recorded,
      identityContext?.phone_recorded
    ) ||
    Boolean(
      firstTruthy(summary?.phone_e164, summary?.owner?.phone_e164, me?.phone_e164)
    );
  const phoneRecordLabel = merchantViewPhoneVerified
    ? "Phone verified"
    : phoneRecorded
      ? "Phone recorded, not verified"
      : "Phone not connected yet";
  const bankVerified = hasFlag(
    summary?.bank_verified,
    summary?.merchant_view?.bank_verified,
    summary?.merchant_summary?.bank_verified,
    identityContext?.bank_verified
  );
  const bankRecorded =
    bankVerified ||
    hasFlag(
      summary?.bank_details_recorded,
      summary?.merchant_view?.bank_details_recorded,
      summary?.merchant_summary?.bank_details_recorded,
      identityContext?.bank_details_recorded
    );
  const bankVerificationLabel = firstTruthy(
    summary?.bank_verification_label,
    summary?.merchant_view?.bank_verification_label,
    summary?.merchant_summary?.bank_verification_label,
    identityContext?.bank_verification_label,
    bankVerified
      ? "Bank verified"
      : bankRecorded
        ? "Bank recorded, not verified"
        : "Bank check not connected yet"
  );
  const passportVerified = hasFlag(
    summary?.passport_verified,
    summary?.merchant_view?.passport_verified,
    summary?.merchant_summary?.passport_verified,
    identityContext?.passport_verified,
    summary?.official_id_verified,
    summary?.merchant_view?.official_id_verified,
    summary?.merchant_summary?.official_id_verified,
    identityContext?.official_id_verified
  );
  const passportRecorded =
    passportVerified ||
    hasFlag(
      summary?.passport_recorded,
      summary?.merchant_view?.passport_recorded,
      summary?.merchant_summary?.passport_recorded,
      identityContext?.passport_recorded,
      summary?.official_id_recorded,
      summary?.merchant_view?.official_id_recorded,
      summary?.merchant_summary?.official_id_recorded,
      identityContext?.official_id_recorded
    );
  const passportVerificationLabel = firstTruthy(
    summary?.passport_verification_label,
    summary?.merchant_view?.passport_verification_label,
    summary?.merchant_summary?.passport_verification_label,
    identityContext?.passport_verification_label,
    summary?.official_id_label,
    summary?.merchant_view?.official_id_label,
    summary?.merchant_summary?.official_id_label,
    identityContext?.official_id_label,
    passportVerified
      ? "Passport/ID verified"
      : passportRecorded
        ? "Passport/ID recorded for review"
        : "Passport/ID check not connected yet"
  );
  const communityIdentityConfirmed = hasFlag(
    summary?.community_identity_confirmed,
    summary?.merchant_view?.community_identity_confirmed,
    summary?.merchant_summary?.community_identity_confirmed,
    identityContext?.community_identity_confirmed
  );
  const communityIdentityLabel = firstTruthy(
    summary?.community_identity_label,
    summary?.merchant_view?.community_identity_label,
    summary?.merchant_summary?.community_identity_label,
    identityContext?.community_identity_label,
    communityIdentityConfirmed
      ? "Community membership recorded"
      : "Community membership not shown"
  );
  const identityCheckLabel = merchantViewPhoneVerified
    ? "Phone verified"
    : phoneRecorded
      ? "Phone recorded"
      : "Identity record not complete";
  const identityRecordSummary = firstTruthy(
    identityStatusLabel,
    merchantViewPhoneVerified && communityIdentityConfirmed
      ? "Phone verified; community membership recorded"
      : merchantViewPhoneVerified
        ? "Phone verified; community membership not shown"
        : communityIdentityConfirmed
          ? "Community membership recorded; phone not verified"
          : "Recorded evidence still building"
  );
  const heroCommunityDisplay = communityIdentityConfirmed
    ? "Community recorded"
    : safeStr(communityIdentityLabel).replace("Community membership", "Community");
  const heroHolderCheckShort =
    merchantViewPhoneVerified && communityIdentityConfirmed
      ? "Member recorded"
      : merchantViewPhoneVerified
        ? "Phone verified"
        : communityIdentityConfirmed
          ? "Community recorded"
          : "Evidence building";
  const heroEvidenceShort =
    merchantViewPhoneVerified && communityIdentityConfirmed
      ? "Phone + member record"
      : merchantViewPhoneVerified
        ? "Phone recorded"
        : communityIdentityConfirmed
          ? "Community record"
          : "Evidence building";
  const heroBankDisplay =
    bankVerified || bankRecorded ? bankVerificationLabel : "Bank not connected";
  const heroIdDisplay =
    passportVerified || passportRecorded
      ? passportVerificationLabel
      : "ID not connected";
  const cciMeaning = firstTruthy(
    cciExplainer?.public_meaning,
    cciExplainer?.meaning,
    cciExplainer?.plain_language
  );
  const cciEvidenceStatusLabel = publicEvidenceStatusLabel(cciScore, cciBand);
  const lastReleaseText = safeDateTime(summary?.last_release_at) || "Not shown";
  const lastFullRepaymentText =
    safeDateTime(summary?.last_full_repayment_at) || "Not shown";
  const hasBlockingTrustSlipState =
    trustSlipExpiredByDate ||
    summary?.is_current === false ||
    summary?.merchant_view?.active === false ||
    ["expired", "revoked", "frozen"].includes(
      safeStr(summary?.status || summary?.merchant_view?.status).toLowerCase()
    );
  const readerVerdict = hasBlockingTrustSlipState
    ? "Do not ask someone to rely on this TrustSlip by itself. The current state needs fresh evidence before support, goods, money, work, or a referral."
    : `Use this TrustSlip as a short public evidence summary for ${holderName}. It can help you decide what to check next, but it does not replace your judgement.`;
  const fourDecisionQuestions = [
    {
      title: "What decision can this TrustSlip evidence support?",
      answer: hasBlockingTrustSlipState
        ? "Not from this TrustSlip alone. Ask for a fresh TrustSlip or the fuller Trust Passport before any risky decision."
        : `The visible reading is ${merchantBandLabel}, with TrustSlip limit signal ${merchantTrustLimit} ${merchantCurrency} and cross-community evidence posture ${cciEvidenceStatusLabel}. This supports a careful decision; it is not an automatic approval.`,
    },
    {
      title: "Do they follow through?",
      answer: safeStr(summary?.last_full_repayment_at)
        ? hasRepaymentCaution
          ? `A full repayment is visible (${lastFullRepaymentText}), but repayment or default cautions are also recorded. Check the latest evidence before relying.`
          : `Follow-through evidence is visible. Last full repayment: ${lastFullRepaymentText}.`
        : safeStr(summary?.last_release_at)
        ? `A release is visible (${lastReleaseText}), but this view does not yet show full repayment after that release.`
        : commitmentPlainLanguage
        ? commitmentPlainLanguage
        : personalCommitmentPlainLanguage
        ? personalCommitmentPlainLanguage
        : "This TrustSlip does not yet show enough follow-through evidence. Ask for contribution, repayment, or personal commitment history.",
    },
    {
      title: "Are they stable inside a real community?",
      answer: `Community shown: ${communityName}. Role: ${holderRole}. Active members shown: ${
        activeMemberCount || "not shown"
      }. Member-witness strength: ${memberWitnessSignal}. Community activity evidence: ${communityActivitySignal}. Sponsor signals: ${
        summary?.sponsor_count ?? summary?.merchant_summary?.sponsor_count ?? "not shown"
      }. Evidence currentness: ${membershipCurrentnessLabel}. Next witness renewal: ${
        safeDateTime(nextWitnessRenewalAt) || nextWitnessRenewalAt || "not shown"
      } (${nextWitnessRenewalStatusLabel}).`,
    },
    {
      title: "Is there checkable history behind what they claim?",
      answer:
        safeStr(summary?.code || summary?.verification_code || summary?.merchant_view?.code)
          ? "A TrustSlip code and verification link exist. For a higher-risk decision, ask for the Trust Passport, Trust Events, or direct community confirmation."
          : "The TrustSlip code is not ready yet, so you cannot check this public claim from this page alone.",
    },
  ];
  const briefDecisionAnswers = [
    {
      label: "Decision support",
      value: hasBlockingTrustSlipState
        ? "Do not rely yet. Ask for a refreshed TrustSlip before support, goods, money, work, or referral."
        : `Use carefully. Reading ${merchantBandLabel}; trust-limit signal ${merchantTrustLimit} ${merchantCurrency}; cross-community evidence posture ${cciEvidenceStatusLabel}.`,
    },
    {
      label: "Follow-through",
      value: safeStr(summary?.last_full_repayment_at)
        ? hasRepaymentCaution
          ? `Full repayment shown: ${lastFullRepaymentText}; current repayment or default cautions also need checking.`
          : `Full repayment shown: ${lastFullRepaymentText}.`
        : safeStr(summary?.last_release_at)
        ? `Release shown: ${lastReleaseText}; repayment follow-through is not fully shown here.`
        : commitmentPlainLanguage || personalCommitmentPlainLanguage || "Limited follow-through evidence shown.",
    },
    {
      label: "Community stability",
      value: `${communityName}. Role: ${holderRole}. Active members: ${
        activeMemberCount || "not shown"
      }. Member witnesses: ${memberWitnessSignal}. Sponsors: ${
        summary?.sponsor_count ?? summary?.merchant_summary?.sponsor_count ?? "not shown"
      }. Evidence currentness: ${membershipCurrentnessLabel}. Next witness renewal: ${
        safeDateTime(nextWitnessRenewalAt) || nextWitnessRenewalAt || "not shown"
      } (${nextWitnessRenewalStatusLabel}).`,
    },
    {
      label: "Checkable history",
      value: trustSlipCode
        ? "A verification code exists. For higher risk, also ask for Trust Passport or Trust Events."
        : "No current verification code is shown yet.",
    },
  ];
  const trustSlipBandLetter = safeStr(merchantBand).toUpperCase().slice(0, 1);
  const trustSlipGradeLegend = TRUST_BAND_SHORT_LABELS.map(({ band, label }) => [
    band,
    label,
  ]);
  const trustSlipValidNow =
    trustSlipCode &&
    !hasBlockingTrustSlipState &&
    trustSlipPublicStatus !== "Preparing";
  const trustSlipStatusTitle = trustSlipValidNow
    ? "VALID NOW"
    : trustSlipPublicStatus === "Preparing"
      ? "PREPARING"
      : "NEEDS REFRESH";
  const trustSlipSecurityTone: "active" | "expired" | "blocked" | "pending" =
    rawTrustSlipStatus === "revoked" || rawTrustSlipStatus === "frozen"
      ? "blocked"
      : rawTrustSlipStatus === "expired" || trustSlipExpiredByDate
        ? "expired"
        : trustSlipValidNow
          ? "active"
          : "pending";
  const trustSlipSecurityLabel =
    trustSlipSecurityTone === "active"
      ? "Active"
      : trustSlipSecurityTone === "expired"
        ? "Expired"
        : trustSlipSecurityTone === "blocked"
          ? trustSlipPublicStatus
          : trustSlipSummaryLoading
            ? "Checking"
            : "Not issued yet";
  const trustSlipSecurityCaption =
    trustSlipSecurityTone === "active"
      ? "Current public verification window"
      : trustSlipSecurityTone === "expired"
        ? "Refresh before anyone relies on it"
        : trustSlipSecurityTone === "blocked"
          ? "Do not rely until cleared"
          : trustSlipSummaryLoading
            ? "Opening while latest code is checked"
            : "Waiting for a public code";
  const trustSlipCodeLabel = trustSlipCode || (trustSlipSummaryLoading ? "Checking code" : "Not issued yet");
  const trustSlipIssuedLabel =
    safeDateTime(summary?.issued_at) ||
    safeDateTime(summary?.created_at) ||
    (trustSlipCode
      ? "Issue time not shown"
      : trustSlipSummaryLoading
        ? "Checking issue time"
        : "Not issued yet");
  const trustSlipExpiryLabel =
    safeDateTime(summary?.expires_at) ||
    (trustSlipCode
      ? "No expiry stated yet"
      : trustSlipSummaryLoading
        ? "Checking expiry"
        : "Not issued yet");
  const merchantBandDisplay = normalizedMerchantBand
    ? merchantBandLabel
    : "Evidence not shown";
  const merchantBandHeroDisplay = compactEvidenceStatusLabel(merchantBandDisplay);
  const decisionSummaryText = hasBlockingTrustSlipState
    ? "Do not rely on this TrustSlip until it is refreshed and checked again."
    : ["D", "E"].includes(trustSlipBandLetter)
      ? "Use with caution but acceptable for low-risk support and trade decisions."
      : "Usable for low-risk checking, with normal judgement and verification.";
  const decisionPackDecisionReading = buildDecisionPackDecisionReading(selectedPurposeOption, {
    holderName,
    communityName: selectedVerificationCommunityName,
    verificationScopeLabel,
    currentVisibleEvidence: `${merchantBandDisplay}; ${trustSlipEvidenceLanguage.label}; ${identityRecordSummary}`,
    activityEvidence: communityActivitySignal,
    witnessEvidence: memberWitnessSignal,
    validNow: Boolean(trustSlipValidNow),
  });
  const supplierReleaseDecisionRead = selectedPurposeOption.key === "supplier_decision"
    ? {
        question: "Should I release goods before payment?",
        status: hasBlockingTrustSlipState ? ("pause" as const) : ("verify" as const),
        bottomLine: hasBlockingTrustSlipState
          ? "No. This TrustSlip is not current enough for a release-before-payment decision. Refresh it and check the new record first."
          : "Do not release goods before payment from this TrustSlip alone. It may help you decide what to check, but it does not protect the payment or prove the buyer will repay you.",
        evidence: [
          `Visible record: ${merchantBandDisplay}.`,
          `Community context: ${communityName}; ${memberWitnessSignal}.`,
          safeStr(summary?.last_full_repayment_at)
            ? `A full repayment is recorded: ${lastFullRepaymentText}.`
            : "No completed repayment is shown for this reading.",
        ],
        missing: [
          "Confirmation that this buyer is known for this specific obligation.",
          "Evidence of completed repayment after a similar release.",
          "A clear protection or recovery plan if payment does not arrive.",
        ],
        nextStep: "Ask the relevant community or merchant witnesses the exact question, agree the amount and due date in writing, and reduce or refuse the exposure if the answer is unclear.",
      }
    : {
        question: selectedPurposeOption.recipientQuestion,
        status: hasBlockingTrustSlipState ? ("pause" as const) : ("continue" as const),
        bottomLine: hasBlockingTrustSlipState
          ? "Do not rely on this TrustSlip until its current status is restored."
          : decisionPackDecisionReading.conclusion,
        evidence: [
          `Visible evidence: ${merchantBandDisplay}.`,
          `Community context: ${communityName}; ${memberWitnessSignal}.`,
          `Activity signal: ${communityActivitySignal}.`,
        ],
        missing: selectedPurposeOption.missingLinks.slice(0, 3),
        nextStep: compactDecisionPackConfirmation(selectedPurposeOption),
      };
  const decisionPackDecisionBecauseRows = decisionPackDecisionReading.because.slice(0, isCompact ? 3 : 5);
  const trustSlipReadingRows = [
    {
      icon: "shield" as GsnIconName,
      label: "Identity evidence",
      status:
        merchantViewPhoneVerified && (bankVerified || communityIdentityConfirmed)
          ? "Strong"
          : merchantViewPhoneVerified
          ? "Mixed"
          : "Limited",
    },
    {
      icon: "community" as GsnIconName,
      label: "Support evidence",
      status: hasBlockingTrustSlipState ? "Needs caution" : "Mixed",
    },
    {
      icon: "chart" as GsnIconName,
      label: "Contribution discipline",
      status:
        commitmentPlainLanguage || personalCommitmentPlainLanguage
          ? "Mixed"
          : "Limited",
    },
    {
      icon: "wallet" as GsnIconName,
      label: "Finance discipline",
      status: hasRepaymentCaution
        ? "Needs caution"
        : safeStr(summary?.last_full_repayment_at)
          ? "Strong"
          : "Caution",
    },
    {
      icon: "shop" as GsnIconName,
      label: "Trade evidence",
      status:
        Number(summary?.unique_counterparties ?? 0) > 0 ? "Mixed" : "Limited",
    },
    {
      icon: "check" as GsnIconName,
      label: "Follow-through",
      status: hasRepaymentCaution
        ? "Needs caution"
        : safeStr(summary?.last_full_repayment_at)
          ? "Strong"
          : "No repayment evidence yet",
    },
    {
      icon: "home" as GsnIconName,
      label: "Community standing",
      status: ["D", "E"].includes(trustSlipBandLetter)
        ? "Under pressure"
        : "Stable",
    },
    {
      icon: "document" as GsnIconName,
      label: "Checkable history",
      status: trustSlipCode ? "Limited" : "Not ready",
    },
  ];
  const trustSlipUseCases: Array<[GsnIconName, string]> = [
    ["community", "Community-backed support conversations"],
    ["briefcase", "Small trade or low-risk evidence checks"],
    ["shop", "Merchant review before a trade decision"],
    ["search", "First-look evidence screening"],
  ];
  const trustSlipLimits = [
    "Not a bank guarantee",
    "No auto-debit",
    "Not a legal promise of repayment",
    "Not a substitute for your own judgement",
  ];
  const trustSlipTrustReasons = [
    merchantViewPhoneVerified
      ? "Backed by phone identity verification"
      : "Identity verification is limited",
    trustSlipCode
      ? "Can be checked through public verification"
      : "Public verification code is not ready yet",
    "Based on recorded evidence signals where available",
    "Linked to community activity where shown",
  ];
  const trustSlipKnownAsRows: Array<[GsnIconName, string, string]> = [
    [
      "id",
      "Primary community role",
      holderRole && holderRole.toLowerCase() !== "member"
        ? `${holderRole} inside ${communityName}.`
        : `Community member inside ${communityName}.`,
    ],
    [
      "community",
      "Primary community signals",
      communityActivityCount
        ? `${communityActivitySignal}.`
        : "No activity labels are shown on this TrustSlip yet.",
    ],
    [
      "globe",
      "Aggregate scope",
      aggregateCommunityScope,
    ],
    [
      "briefcase",
      "Relationship route",
      relationshipEvidenceCount > 0 && relationshipEvidenceLabel
        ? `${relationshipEvidenceLabel}; raw inviter notes stay private.`
        : "No invite relationship category is shown on this TrustSlip yet.",
    ],
    [
      "certificate-seal",
      "Witness route",
      memberWitnessSignal !== "not shown"
        ? memberWitnessSignal
        : "Member witness evidence is not shown yet.",
    ],
  ];
  const trustSlipEvidenceSummaryCards: Array<{
    title: string;
    tone: "blue" | "green" | "red";
    icon: GsnIconName;
    rows: Array<[GsnIconName, string, string]>;
  }> = [
    {
      title: "Primary + wider evidence",
      tone: "blue",
      icon: "id",
      rows: trustSlipKnownAsRows,
    },
    {
      title: "Evidence basis",
      tone: "green",
      icon: "shield",
      rows: trustSlipTrustReasons.map((item): [GsnIconName, string, string] => [
        "check",
        "Signal",
        item,
      ]),
    },
    {
      title: "Response evidence",
      tone: communityParticipationCount > 0 ? "green" : "blue",
      icon: "megaphone",
      rows: [
        ["check", "Status", communityParticipationStatusLabel],
        ["evidence", "Meaning", communityParticipationPlainLanguage],
        ...communityParticipationRows,
      ],
    },
    {
      title: "Good for",
      tone: "blue",
      icon: "globe",
      rows: trustSlipUseCases.map(([icon, item]) => [icon, "Use", item]),
    },
    {
      title: "Not proof of",
      tone: "red",
      icon: "alert",
      rows: trustSlipLimits.map((item): [GsnIconName, string, string] => [
        "alert",
        "Limit",
        item,
      ]),
    },
  ];
  const communityConfirmation = summary?.community_confirmation || null;
  const communityVerifyKey = firstTruthy(
    visibilityScope === "community_specific" ? selectedVerificationCommunityRef : "",
    visibilityScope === "community_specific" ? selectedVerificationCommunityId : "",
    communityConfirmation?.community_code,
    communityConfirmation?.community_id,
    summary?.community_code,
    summary?.community_global_id,
    summary?.community_id,
    currentClan?.community_code,
    currentClan?.community_global_id,
    currentClan?.id
  );
  const communityVerifyPath = communityVerifyKey
    ? `/verify/community/${encodeURIComponent(communityVerifyKey)}`
    : "";
  const memberCredentialPath = publicCommunityMemberCredentialPath({
    communityKey: communityVerifyKey || communityRefValue,
    memberKey: gmfnIdValue,
  });
  const memberCredentialUrl = useMemo(
    () => toFrontendAbsoluteUrl(memberCredentialPath),
    [memberCredentialPath]
  );
  const communityRelayAvailable = Boolean(communityConfirmation?.relay_available);
  const communityPulseAvailable = Boolean(
    communityConfirmation?.instant_pulse_available || communityRelayAvailable
  );
  const communityConfirmationText =
    firstTruthy(communityConfirmation?.plain_language) ||
    "Community confirmation is not available for this TrustSlip yet.";
  const communityConfirmationRows = [
    ["Community status", firstTruthy(communityConfirmation?.community_status, "Not shown")],
    [
      "Active members",
      firstTruthy(communityConfirmation?.active_member_count, activeMemberCount, "Not shown"),
    ],
    [
      "Eligible response pool",
      firstTruthy(communityConfirmation?.contactable_reference_count, "0"),
    ],
    [
      "Sponsor signals",
      firstTruthy(communityConfirmation?.sponsor_signal_count, summary?.sponsor_count, "0"),
    ],
    [
      "Last confirmation",
      safeDateTime(communityConfirmation?.last_community_confirmation) || "Not requested yet",
    ],
  ];
  const eligibleConfirmationResponderCount = Number(
    communityConfirmation?.contactable_reference_count || 0
  );
  const focusedConfirmationBlocker = trustSlipSummaryLoading
    ? "GSN is checking your TrustSlip and community."
    : trustSlipBlockedByPhone
      ? "Verify your phone first so GSN can prepare the confirmation request."
      : trustSlipBlockedByCommunity
        ? "Choose an active community first."
        : !trustSlipCode
          ? firstTruthy(
              trustSlipBlockDetail,
              "Prepare your TrustSlip before sending a community confirmation request."
            )
          : trustSlipNeedsSelectedCommunityRefresh
            ? "Prepare the TrustSlip for the selected community before sending the request."
          : !communityPulseAvailable
            ? eligibleConfirmationResponderCount <= 0
              ? "No eligible community responders are ready yet. A community owner must enable confirmation contacts first."
              : "Community confirmation is not available for this TrustSlip yet."
            : "";
  const confirmationResult = confirmationOutcome?.community_response || null;
  const confirmationPublicPath = confirmationOutcome?.public_token
    ? `/community-confirmations/public/${encodeURIComponent(String(confirmationOutcome.public_token))}`
    : "";
  const trustSlipHolderFingerprint = trustSlipHolderReferenceFingerprint(
    trustSlipCode,
    gmfnId,
    holderName,
    communityRefValue,
    trustSlipPublicStatus,
    merchantBand,
    merchantTrustLimit,
    merchantCurrency,
    cciScore,
    cciBand,
    trustSlipIssuedLabel,
    trustSlipExpiryLabel
  );
  const trustSlipDocumentTone: TrustDocumentRibbonItem["tone"] =
    trustSlipSecurityTone === "active"
      ? "good"
      : trustSlipSecurityTone === "expired" || trustSlipSecurityTone === "blocked"
        ? "warn"
        : "info";
  const trustSlipRecordIntegrityTone: TrustDocumentRibbonItem["tone"] =
    trustSlipCode && verifyPath ? "good" : trustSlipBlockedByPhone ? "warn" : "info";
  const trustSlipEvidenceTone: TrustDocumentRibbonItem["tone"] =
    trustSlipEvidenceStatus === "strong"
      ? "good"
      : trustSlipEvidenceStatus === "mixed"
        ? "info"
        : "warn";
  const trustSlipVerifyTone: TrustDocumentRibbonItem["tone"] = verifyPath ? "good" : "warn";
  const trustSlipHolderConfidenceRibbonItems: TrustDocumentRibbonItem[] = [
    {
      label: "TrustSlip now",
      value: trustSlipPublicStatus,
      tone: trustSlipDocumentTone,
    },
    {
      label: "Can this be checked?",
      value: trustSlipCode && verifyPath ? "Checkable" : "Limited",
      tone: trustSlipRecordIntegrityTone,
      detail: trustSlipCode ? "Visible code present" : "Code not ready",
    },
    {
      label: "Evidence source",
      value: trustSlipEvidenceLanguage.label,
      tone: trustSlipEvidenceTone,
      detail: trustSlipEvidenceStatus === "limited" ? "Use with caution" : "Visible evidence summarized",
    },
    {
      label: "Check path",
      value: verifyPath ? "Available" : "Unavailable",
      tone: trustSlipVerifyTone,
    },
    {
      label: "Use before",
      value: trustSlipExpiryLabel,
      tone: trustSlipSecurityTone === "expired" ? "warn" : trustSlipCode ? "good" : "info",
    },
  ];
  const trustSlipHolderSecurityItems: TrustDocumentPanelItem[] = [
    {
      title: "TrustSlip code",
      detail: trustSlipCode
        ? `This holder-facing TrustSlip is tied to visible code ${trustSlipCode}.`
        : "No public TrustSlip code is available yet. Refresh or complete the required identity step first.",
      tone: trustSlipCode ? "good" : "warn",
    },
    {
      title: "Public verification link",
      detail: verifyPath
        ? "The verify action opens the current public TrustSlip reading for this code."
        : "The public verify link is not ready yet, so people you share with cannot check this TrustSlip from the QR or link.",
      tone: verifyPath ? "good" : "warn",
    },
    {
      title: "What stays private",
      detail:
        "This TrustSlip is a short portable summary. It does not expose the holder's private Trust Passport, private notes, contacts, or admin records.",
      tone: "good",
    },
    {
      title: "Record reference",
      detail:
        "Record reference made from the visible TrustSlip fields. It is not legal proof or payment approval.",
      tone: "info",
    },
    {
      title: "Reader decision boundary",
      detail:
        "Use this as trust evidence beside the public verify paper, scoped member credential, and community record where available.",
      tone: "info",
    },
  ];
  const trustSlipHolderConfirmsList = [
    "Holder display name and GSN ID shown on this TrustSlip",
    "Primary community label and Community ID/reference shown on this TrustSlip",
    "Current TrustSlip state, code, issue window, and expiry window where available",
    "Visible evidence status, TrustSlip limit signal, primary community anchor, and wider evidence posture",
    "QR, verify action, and copied verify link open the public TrustSlip reading when available",
  ];
  const trustSlipHolderDoesNotConfirmList = [
    "Government registration or legal identity beyond recorded evidence",
    "Bank approval, credit approval, payment movement, or escrow",
    "Future behaviour, future repayment, delivery, or marketplace outcome",
    "Authority to release goods, money, credit, or services",
    "Private Trust Passport history, private notes, private contacts, or admin records",
  ];
  const trustSlipHolderDecisionBoundaryRows: Array<[string, string]> = [
    ["Verification scope", verificationScopeLabel],
    ["Scope boundary", verificationScopeBoundary],
    ["Guarantee", "No"],
    ["Government ID", "No"],
    ["Credit approval", "No"],
    ["Final decision", "Yours"],
  ];
  const purposeEvidenceSelectionRows = [
    {
      label: "Decision Pack selected",
      value: selectedPurposeOption.label,
      icon: "evidence" as GsnIconName,
    },
    {
      label: "Verification scope",
      value: verificationScopeLabel,
      icon: "community-building" as GsnIconName,
    },
    {
      label: "Recipient question",
      value: selectedPurposeOption.recipientQuestion,
      icon: "certificate-seal" as GsnIconName,
    },
    {
      label: "Expected evidence",
      value: compactDecisionPackEvidence(selectedPurposeOption),
      icon: "document" as GsnIconName,
    },
    {
      label: "Connected GSN sources",
      value: compactDecisionPackSources(selectedPurposeOption),
      icon: "community" as GsnIconName,
    },
    {
      label: "Current visible evidence",
      value: firstTruthy(
        communityActivityLabel,
        identityRecordSummary,
        heroEvidenceShort,
        "Identity and community evidence"
      ),
      icon: "document" as GsnIconName,
    },
    {
      label: "Architecture gaps",
      value: compactDecisionPackMissingLinks(selectedPurposeOption),
      icon: "alert" as GsnIconName,
    },
    {
      label: "Ask community",
      value: compactDecisionPackConfirmation(selectedPurposeOption),
      icon: "community" as GsnIconName,
    },
    {
      label: "Who answers",
      value: decisionPackConfirmationMechanics(selectedPurposeOption).responders,
      icon: "community-building" as GsnIconName,
    },
  ];
  const trustSlipVerificationFlowRows = [
    {
      label: "1. Choose pack",
      value: "Pick employment, housing, trade, support, referral, or another decision lens.",
      icon: "evidence" as GsnIconName,
    },
    {
      label: "2. Choose scope",
      value: "Choose this community for a scoped check, or wider visible context without claiming every community agrees.",
      icon: "community-building" as GsnIconName,
    },
    {
      label: "3. Refresh record",
      value: "Use the current TrustSlip reading so the selected pack carries today's visible evidence state.",
      icon: "refresh" as GsnIconName,
    },
    {
      label: "4. Share or respond",
      value: "Copy the pack note, open the scoped public pack, or use the selected community confirmation question.",
      icon: "public-globe" as GsnIconName,
    },
  ];
  const trustSlipSenderConfirmationRows = [
    {
      label: "Confirm membership",
      value: memberCredentialUrl
        ? `Receiver can open the scoped member credential for ${selectedVerificationCommunityName}.`
        : "No scoped member credential is ready yet. Use the community answer or witness/activity evidence on the verify page.",
      icon: "id" as GsnIconName,
    },
    {
      label: "Ask community",
      value: `Receiver can ask ${selectedVerificationCommunityName} for the ${selectedPurposeOption.shortLabel} answer. The answer belongs to this selected community, not every community you belong to.`,
      icon: "community" as GsnIconName,
    },
    {
      label: "Review witnesses",
      value:
        "Receiver can read public witness and activity evidence before deciding. GSN presents evidence and limits, not a final approval.",
      icon: "evidence" as GsnIconName,
    },
  ];
  const privateDecisionPackEvidenceCategories = (decisionPackEvidenceExtract?.categories || []).slice(0, 4);
  const privateDecisionPackDeclaredClaims = (decisionPackEvidenceExtract?.declaredClaims || []).slice(0, 3);
  const privateDecisionPackRecordPointers = (decisionPackEvidenceExtract?.recordPointers || []).slice(0, 3);
  const privateDecisionPackHousingReferencePointers = (decisionPackEvidenceExtract?.housingReferencePointers || []).slice(0, 3);
  const privateDecisionPackGuaranteeOutcomePointers = (decisionPackEvidenceExtract?.guaranteeOutcomePointers || []).slice(0, 3);
  const privateDecisionPackFulfillmentOutcomePointers = (decisionPackEvidenceExtract?.fulfillmentOutcomePointers || []).slice(0, 3);
  const privateDecisionPackCompletedWorkPointers = (decisionPackEvidenceExtract?.completedWorkPointers || []).slice(0, 3);
  const privateDecisionPackDemandRequestOutcomePointers = (decisionPackEvidenceExtract?.demandRequestOutcomePointers || []).slice(0, 3);
  const privateDecisionPackConfirmationPointers = (decisionPackEvidenceExtract?.confirmationPointers || []).slice(0, 3);
  const privateDecisionPackIssueResolutionPointers = (decisionPackEvidenceExtract?.issueResolutionPointers || []).slice(0, 3);
  const privateDecisionPackEvidenceScope = decisionPackEvidenceExtract?.evidenceScope;
  const privateDecisionPackEvidenceScopeSummary = firstTruthy(
    privateDecisionPackEvidenceScope?.publicSummary,
    "Purpose evidence is currently anchored to the primary community plus holder-level records."
  );
  const privateDecisionPackEvidenceScopeBoundary = firstTruthy(
    privateDecisionPackEvidenceScope?.boundary,
    "This Decision Pack does not mean every community gives the same judgement."
  );
  const privateDecisionPackEvidenceAvailable = privateDecisionPackEvidenceCategories.some(
    (row) => row.evidenceCount > 0
  );
  const decisionPackBoundaryRows = [
    {
      label: "Public link",
      value: "Selected question, evidence focus, and public verify link only.",
      tone: "yes",
    },
    {
      label: "Private preview",
      value: firstTruthy(
        decisionPackEvidenceExtract?.boundaryNote,
        "Holder-only preview. It is not a public evidence paper, score, approval, guarantee, or payment instruction."
      ),
      tone: "no",
    },
    {
      label: "Consent log",
      value:
        "Copy/export records a holder consent marker only; GSN does not store recipient identity, copied text, raw TrustEvents, private notes, contacts, payment references, or bank details.",
      tone: "info",
    },
    {
      label: "Final decision",
      value: `This Decision Pack reduces uncertainty; it does not remove risk or make the decision for the recipient. It also does not prove ${compactDecisionPackBoundaries(selectedPurposeOption, 2)}.`,
      tone: "info",
    },
  ];

  async function requestCommunityPulse() {
    if (!trustSlipCode) {
      showNotice("error", "Refresh TrustSlip first so a public code is available.");
      return;
    }

    if (!communityPulseAvailable) {
      showNotice("error", "Community confirmation relay is not available yet.");
      return;
    }

    const requestSeq = communityPulseSeqRef.current + 1;
    communityPulseSeqRef.current = requestSeq;
    const contextKey = trustSlipContextRef.current;
    const requestCode = trustSlipCode;

    setConfirmationBusy(true);
    setConfirmationOutcome(null);

    try {
      const result = await (api as any).requestCommunityConfirmation({
        trust_slip_code: requestCode,
        requester_external_label: "TrustSlip viewer",
        reason_type: selectedPurposeOption.confirmationReasonType || "community_standing_check",
        community_id:
          visibilityScope === "community_specific"
            ? selectedVerificationCommunityId || undefined
            : undefined,
        risk_level: "low",
        mode: communityConfirmation?.instant_pulse_available ? "instant_pulse" : "relay",
      });
      if (
        requestSeq !== communityPulseSeqRef.current ||
        contextKey !== trustSlipContextRef.current ||
        requestCode !== trustSlipCodeRef.current
      ) {
        return;
      }
      setConfirmationOutcome(result);
      showNotice("success", "Community confirmation request opened.");
      if (result?.public_token) {
        navigateWithOrigin(
          navigate,
          `/community-confirmations/public/${encodeURIComponent(String(result.public_token))}`,
          location
        );
      }
    } catch {
      if (
        requestSeq === communityPulseSeqRef.current &&
        contextKey === trustSlipContextRef.current
      ) {
        showNotice("error", "Community confirmation could not be opened yet.");
      }
    } finally {
      if (
        requestSeq === communityPulseSeqRef.current &&
        contextKey === trustSlipContextRef.current
      ) {
        setConfirmationBusy(false);
      }
    }
  }

  async function createMerchantRailLink() {
    const requestSeq = merchantRailSeqRef.current + 1;
    merchantRailSeqRef.current = requestSeq;
    const contextKey = trustSlipContextRef.current;
    const requestCode = trustSlipCode;

    setMerchantRailBusy(true);
    setMerchantRailLink(null);
    try {
      const result = await getMerchantLink(72, "standard");
      if (
        requestSeq !== merchantRailSeqRef.current ||
        contextKey !== trustSlipContextRef.current ||
        requestCode !== trustSlipCodeRef.current
      ) {
        return;
      }
      setMerchantRailLink(result);
      showNotice("success", "Signed merchant release desk created. Copy it for the merchant.");
    } catch (error) {
      if (
        requestSeq === merchantRailSeqRef.current &&
        contextKey === trustSlipContextRef.current
      ) {
        showNotice(
          "error",
          error instanceof Error
            ? error.message
            : "GSN could not create the merchant release desk yet."
        );
      }
    } finally {
      if (
        requestSeq === merchantRailSeqRef.current &&
        contextKey === trustSlipContextRef.current
      ) {
        setMerchantRailBusy(false);
      }
    }
  }

  function showNotice(tone: NoticeTone, text: string) {
    setNotice({ tone, text });
    if (tone === "success") {
      emitActionSuccess(text);
    } else {
      emitActionError(text);
    }
  }

  function toggleSection(key: keyof CollapseState) {
    setCollapsed((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }

  async function handleCopy(text: string, successText: string, emptyText: string): Promise<boolean> {
    const value = safeStr(text);
    if (!value) {
      showNotice("error", emptyText);
      return false;
    }

    const copied = await api.safeCopy(value);
    showNotice(
      copied ? "success" : "error",
      copied ? successText : "Copy did not complete. Select the text and copy it manually."
    );
    return copied;
  }

  function handleGuideSelect(item: { to?: string }) {
    if (!item.to) return;
    navigateWithOrigin(navigate, item.to, location);
  }

  function copyTrustSlipSnapshot() {
    void handleCopy(
      buildTrustSlipShareText({
        holderName,
        gmfnId,
        communityName,
        communityRef: communityRefValue,
        holderRole,
        communityEvidence: communityActivitySignal,
        witnessEvidence: memberWitnessSignal,
        trustSlipCode,
        merchantBand,
        merchantTrustLimit,
        merchantCurrency,
        cciBand,
        expiresAt: safeDateTime(summary?.expires_at) || "Not stated",
        verifyUrl,
        memberCredentialUrl,
        activeCommunityCount,
      }),
      "TrustSlip snapshot copied.",
      "TrustSlip snapshot is not ready yet."
    );
  }

  const housingExternalContact = useMemo(() => {
    if (selectedPurposeOption.key !== "housing_decision") return null;
    const contact = safeStr(housingExternalContactValue);
    if (!contact) return null;
    return {
      label: firstTruthy(housingExternalContactLabel, "Holder-supplied external contact"),
      channel: firstTruthy(housingExternalContactChannel, "contact"),
      contact,
      boundary:
        "Holder supplied this contact for optional direct follow-up. GSN does not verify, require, publish, or store the contact in the consent ledger.",
    };
  }, [
    selectedPurposeOption.key,
    housingExternalContactLabel,
    housingExternalContactChannel,
    housingExternalContactValue,
  ]);

  function buildPublicDecisionPackShareText(options: { includeUrl?: boolean } = {}) {
    if (!hasUsableCurrentTrustSlipShare) return "";

    const purposeLabel = selectedPurposeOption.label;
    const scopeLabel = firstTruthy(selectedVerificationCommunityName, verificationScopeLabel);
    const lines = [
      "GSN TrustSlip",
      purposeLabel,
      scopeLabel,
      "",
      trustSlipDetailsPending
        ? "Purpose-specific evidence shared through GSN. Some document details are still loading."
        : "Purpose-specific evidence shared through GSN.",
      "",
      "Open TrustSlip",
      options.includeUrl ? shareInvitationUrl : "",
    ];

    return lines
      .map((line) => (line === "" ? "" : safeStr(line)))
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function copyPublicDecisionPackShareNote() {
    void handleCopy(
      buildPublicDecisionPackShareText({ includeUrl: true }),
      "Public Decision Pack note copied.",
      shareInvitationBusy ? "TrustSlip invitation is still being prepared." : "This TrustSlip link is not ready yet."
    );
  }
  async function sharePublicDecisionPack() {
    const text = buildPublicDecisionPackShareText({ includeUrl: false });
    if (!hasUsableCurrentTrustSlipShare || !text) {
      showNotice("error", shareInvitationBusy ? "TrustSlip invitation is still being prepared." : "This TrustSlip link is not ready yet.");
      return;
    }

    const nativeShare = typeof navigator !== "undefined" ? navigator.share : undefined;
    if (nativeShare) {
      try {
        await nativeShare.call(navigator, {
          title: "GSN TrustSlip",
          text,
          url: shareInvitationUrl,
        });
        showNotice("success", "Share sheet opened.");
        return;
      } catch (error: any) {
        if (safeStr(error?.name) === "AbortError") return;
      }
    }

    void handleCopy(buildPublicDecisionPackShareText({ includeUrl: true }), "TrustSlip share message copied.", shareInvitationBusy ? "TrustSlip invitation is still being prepared." : "This TrustSlip link is not ready yet.");
  }

  function decisionPackEvidenceRowsForShare() {
    return privateDecisionPackEvidenceCategories.filter((category) => category.evidenceCount > 0);
  }

  function buildDecisionPackConsentShareText() {
    const rows = decisionPackEvidenceRowsForShare();
    if (!rows.length) return "";

    return [
      "GSN Decision Pack holder consent summary",
      `Holder: ${holderName || gmfnId}`,
      gmfnId ? `GSN ID: ${gmfnId}` : "",
      communityName ? `Community: ${communityName}` : "",
      trustSlipCode ? `TrustSlip code: ${trustSlipCode}` : "",
      `Decision Pack: ${selectedPurposeOption.label}`,
      `Recipient question: ${selectedPurposeOption.recipientQuestion}`,
      `Evidence footprint: ${privateDecisionPackEvidenceScopeSummary}`,
      `Evidence boundary: ${privateDecisionPackEvidenceScopeBoundary}`,
      "Evidence categories:",
      ...rows.map((category) => {
        const latest = safeDateTime(category.latestAt) || "not recorded";
        const sample = category.eventRefs[0]?.label ? `; sample ${category.eventRefs[0].label}` : "";
        const signals = category.evidenceSignals.length
          ? `; signals ${category.evidenceSignals
              .slice(0, 3)
              .map((signal) => `${signal.label}${signal.evidenceCount ? ` (${signal.evidenceCount})` : ""}`)
              .join(", ")}`
          : "";
        return `- ${category.label}: ${category.evidenceCount} event${category.evidenceCount === 1 ? "" : "s"}; latest ${latest}${signals}${sample}`;
      }),
      shareInvitationUrl ? `Public TrustSlip check: ${shareInvitationUrl}` : "",
      housingExternalContact
        ? `Optional external follow-up contact: ${housingExternalContact.label} | ${housingExternalContact.channel} | ${housingExternalContact.contact}`
        : "",
      housingExternalContact ? housingExternalContact.boundary : "",
      "Shared by holder consent from a private preview. Evidence only; ask for live community confirmation before important risk.",
      "Not a public evidence paper, score, approval, guarantee, payment instruction, raw event timeline, or private note disclosure.",
      "GSN records only that the holder copied/exported this consent share. It does not store recipient identity, copied text, raw TrustEvents, private notes, contacts, payment references, or bank details.",
    ]
      .map((line) => safeStr(line))
      .filter(Boolean)
      .join("\n");
  }

  function buildDecisionPackConsentExportText() {
    const rows = decisionPackEvidenceRowsForShare();
    if (!rows.length) return "";

    return JSON.stringify(
      {
        document_type: "gsn_decision_pack_holder_consent_summary",
        generated_at: new Date().toISOString(),
        holder: {
          display_name: holderName || null,
          gsn_id: gmfnId || null,
          community: communityName || null,
          community_reference: communityRefValue || null,
          trust_slip_code: trustSlipCode || null,
          public_trust_slip_check: shareInvitationUrl || null,
        },
        decision_pack: {
          key: selectedPurposeOption.key,
          label: selectedPurposeOption.label,
          recipient_question: selectedPurposeOption.recipientQuestion,
          focus: selectedPurposeOption.focus,
        },
        evidence_scope: privateDecisionPackEvidenceScope
          ? {
              reading_scope: privateDecisionPackEvidenceScope.readingScope || null,
              included_active_community_count: privateDecisionPackEvidenceScope.includedActiveCommunityCount,
              includes_holder_level_records: privateDecisionPackEvidenceScope.includesHolderLevelRecords,
              public_summary: privateDecisionPackEvidenceScope.publicSummary || null,
              boundary: privateDecisionPackEvidenceScope.boundary || null,
            }
          : null,
        optional_external_follow_up_contact: housingExternalContact
          ? {
              label: housingExternalContact.label,
              channel: housingExternalContact.channel,
              contact: housingExternalContact.contact,
              boundary: housingExternalContact.boundary,
              holder_supplied: true,
              stored_by_gsn: false,
            }
          : null,
        evidence_categories: rows.map((category) => ({
          key: category.key,
          label: category.label,
          evidence_count: category.evidenceCount,
          latest_at: category.latestAt || null,
          evidence_signals: category.evidenceSignals.map((signal) => ({
            key: signal.key,
            label: signal.label,
            evidence_count: signal.evidenceCount,
            decision_use: signal.decisionUse || null,
          })),
          event_refs: category.eventRefs.map((eventRef) => ({
            id: eventRef.id,
            label: eventRef.label,
            created_at: eventRef.createdAt || null,
            scope: eventRef.scope || null,
          })),
        })),
        consent_boundary:
          "Copied by the signed-in holder from a private preview. Evidence only; not a public evidence paper, score, approval, guarantee, payment instruction, raw event timeline, or private note disclosure. GSN records only the holder copy/export marker and does not store recipient identity, copied text, raw TrustEvents, private notes, contacts, payment references, or bank details.",
      },
      null,
      2
    );
  }

  async function recordDecisionPackConsentShare(exportFormat: "summary" | "json") {
    const rows = decisionPackEvidenceRowsForShare();
    if (!rows.length) return;

    const eventRefCount = rows.reduce((total, category) => total + category.eventRefs.length, 0);
    try {
      const result = await api.recordMyTrustSlipDecisionPackConsentShare({
        decision_pack: selectedPurposeOption.key,
        export_format: exportFormat,
        category_count: rows.length,
        event_ref_count: eventRefCount,
      });
      const [recordedShare] = normalizeTrustSlipDecisionPackConsentShares({
        items: [result?.item],
      });
      if (recordedShare) {
        setDecisionPackConsentShares((existing) => [
          recordedShare,
          ...existing.filter((row) => row.id !== recordedShare.id),
        ].slice(0, 12));
      }
    } catch {
      showNotice(
        "error",
        "Copied, but GSN could not record the consent trail. Keep the public verify link with this share."
      );
    }
  }

  async function copyDecisionPackConsentSummary() {
    const copied = await handleCopy(
      buildDecisionPackConsentShareText(),
      "Decision Pack consent summary copied.",
      "No private evidence categories are ready for this Decision Pack yet."
    );
    if (copied) {
      await recordDecisionPackConsentShare("summary");
    }
  }

  async function copyDecisionPackConsentJson() {
    const copied = await handleCopy(
      buildDecisionPackConsentExportText(),
      "Decision Pack safe JSON copied.",
      "No private evidence categories are ready for export yet."
    );
    if (copied) {
      await recordDecisionPackConsentShare("json");
    }
  }

  const trustSlipPaperPackOptions: Array<{
    key: TrustSlipPaperPackKey;
    label: string;
    detail: string;
    icon: GsnIconName;
    status: string;
  }> = [
    {
      key: "share",
      label: "Share",
      detail: "Copy, open, or send the short public TrustSlip invitation.",
      icon: "public-globe",
      status: trustSlipNeedsSelectedCommunityRefresh ? "Refresh needed" : trustSlipCodeLabel,
    },
    {
      key: "holder",
      label: "Holder",
      detail: "Name, GSN ID, phone, and identity evidence.",
      icon: "id",
      status: holderName,
    },
    {
      key: "community",
      label: "Community",
      detail: "Community anchor, role, witness, and live confirmation.",
      icon: "community-building",
      status: selectedVerificationCommunityName,
    },
    {
      key: "evidence",
      label: "Evidence",
      detail: "Decision reading, responses, activity, and evidence basis.",
      icon: "evidence",
      status: communityParticipationStatusLabel,
    },
    {
      key: "limits",
      label: "Limits",
      detail: "What the TrustSlip confirms, excludes, and references.",
      icon: "shield",
      status: trustSlipSecurityLabel,
    },
  ];
  const activeTrustSlipPaperPackOption =
    trustSlipPaperPackOptions.find((pack) => pack.key === activeTrustSlipPaperPack) ||
    trustSlipPaperPackOptions[0];
  const trustSlipPaperFrameEnabled = true;
  if (trustSlipPaperFrameEnabled && !communityConfirmationFocus) {
    return (
      <div
        ref={pageTopRef}
        style={trustSlipPageShell()}
      >
        <style>{`
          @page { margin: 14mm; }
          @media print {
            body { background: #ffffff !important; }
            button { display: none !important; }
            .print-trust-nav { display: none !important; }
            .print-trust-document {
              box-shadow: none !important;
              border: 1px solid rgba(148,163,184,0.34) !important;
              background: #ffffff !important;
              break-inside: avoid;
              page-break-inside: avoid;
            }
          }
        `}</style>

        {!trustSlipHolderDocumentVisible ? (
          <section
            data-gsn-trustslip-setup-only="true"
            style={{
              ...trustSlipScrollClearance(isCompact),
              ...trustSlipWorkArea(),
              gridTemplateColumns: "minmax(0, 1fr)",
              alignItems: "start",
              position: "relative",
              overflow: "visible",
            }}
          >
            <div
              style={{
                ...trustSlipPaperPanel("#FFFFFF"),
                gridColumn: "1 / -1",
                maxWidth: 760,
                margin: "0 auto",
                display: "grid",
                gap: isCompact ? 12 : 14,
              }}
            >
              <TrustPaperWatermark name="shield" color="#D6AA45" size={210} opacity={0.035} />
              {notice ? <div style={noticeCard(notice.tone)}>{notice.text}</div> : null}
              <div style={{ display: "grid", gap: 5, position: "relative", zIndex: 1 }}>
                <div style={{ ...sectionLabel(), color: "#7A4A00" }}>TrustSlip setup</div>
                <div
                  style={{
                    color: "#07172C",
                    fontSize: isCompact ? 24 : 30,
                    fontWeight: 1000,
                    lineHeight: 1.06,
                  }}
                >
                  Choose purpose and community first.
                </div>
                {!isCompact ? (
                  <div
                    style={{
                      color: "#526579",
                      fontSize: 14,
                      fontWeight: 850,
                      lineHeight: 1.35,
                    }}
                  >
                    The full TrustSlip opens after GSN refreshes it for this exact choice.
                  </div>
                ) : null}
              </div>
              {trustSlipHasSetupBlocker ? (
                <div
                  data-gsn-trustslip-setup-blocker="true"
                  style={{
                    position: "relative",
                    zIndex: 1,
                    borderRadius: 16,
                    border: "1px solid rgba(200,58,58,0.22)",
                    background: "#FFF7F7",
                    padding: isCompact ? "11px 12px" : "13px 14px",
                    display: "grid",
                    gap: 6,
                  }}
                >
                  <div style={{ ...sectionLabel(), color: "#991B1B" }}>TrustSlip not ready</div>
                  <div
                    style={{
                      color: "#07172C",
                      fontSize: isCompact ? 14 : 15,
                      fontWeight: 950,
                      lineHeight: 1.25,
                    }}
                  >
                    {trustSlipBlockTitle}
                  </div>
                  <div
                    style={{
                      color: "#526579",
                      fontSize: isCompact ? 12 : 13,
                      fontWeight: 850,
                      lineHeight: 1.35,
                    }}
                  >
                    {trustSlipBlockDetail}
                  </div>
                  <div
                    style={{
                      color: "#7A4A00",
                      fontSize: isCompact ? 12 : 13,
                      fontWeight: 900,
                      lineHeight: 1.35,
                    }}
                  >
                    First step: {trustSlipBlockFirstStep}
                  </div>
                </div>
              ) : null}
              <div
                data-gsn-trustslip-purpose-mobile-select="setup"
                style={{
                  position: "relative",
                  zIndex: 1,
                  borderRadius: 16,
                  border: "1px solid rgba(214,170,69,0.24)",
                  background: "#FFFDF7",
                  padding: isCompact ? "11px 12px" : "13px 14px",
                  display: "grid",
                  gap: 8,
                }}
              >
                <label style={{ display: "grid", gap: 7, minWidth: 0 }}>
                  <span style={{ ...sectionLabel(), color: "#7A4A00" }}>
                    1. Why are you sending it?
                  </span>
                  <select
                    aria-label="Choose Decision Pack"
                    value={selectedTrustSlipPurpose}
                    onChange={(event) => {
                    trustSlipSetupControlsTouchedRef.current = true;
                    setSelectedTrustSlipPurpose(event.target.value as DecisionPackKey);
                  }}
                  style={{
                      width: "100%",
                      minHeight: 50,
                      borderRadius: 14,
                      border: "1px solid rgba(37,78,119,0.2)",
                      background: "#FFFFFF",
                      color: "#07172C",
                      fontSize: 16,
                      fontWeight: 900,
                      lineHeight: 1.2,
                      padding: "0 40px 0 12px",
                    }}
                  >
                    {GSN_DECISION_PACKS.map((option) => (
                      <option key={option.key} value={option.key}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                {!isCompact ? (
                  <div
                    style={{
                      color: "#254E77",
                      fontSize: 13,
                      fontWeight: 900,
                      lineHeight: 1.3,
                      overflowWrap: "anywhere",
                    }}
                  >
                    {selectedPurposeOption.label}
                  </div>
                ) : null}
              </div>
              <div
                data-gsn-trustslip-verification-scope="setup"
                style={{
                  position: "relative",
                  zIndex: 1,
                  borderRadius: 16,
                  border: "1px solid rgba(37,78,119,0.12)",
                  background: "#F8FBFF",
                  padding: isCompact ? "11px 12px" : "13px 14px",
                  display: "grid",
                  gap: 8,
                }}
              >
                <label style={{ display: "grid", gap: 7, minWidth: 0 }}>
                  <span style={{ ...sectionLabel(), color: "#7A4A00" }}>
                    2. Which community should speak for it?
                  </span>
                  <select
                    aria-label="Choose TrustSlip community"
                    value={verificationScopeSelectValue}
                    onChange={(event) => {
                    const value = event.target.value;
                    trustSlipSetupControlsTouchedRef.current = true;
                    if (value === "all_visible_communities") {
                      setVisibilityScope("all_visible_communities");
                      return;
                    }

                    setVisibilityScope("community_specific");
                    setSelectedIssuingCommunityOptionId(value.replace(/^community:/, ""));
                  }}
                  style={{
                      width: "100%",
                      minHeight: 50,
                      borderRadius: 14,
                      border: "1px solid rgba(37,78,119,0.2)",
                      background: "#FFFFFF",
                      color: "#07172C",
                      fontSize: 16,
                      fontWeight: 900,
                      padding: "0 40px 0 12px",
                    }}
                  >
                    {verificationCommunityOptions.map((option) => (
                    <option key={option.id} value={`community:${option.id}`}>
                        {option.label}
                      </option>
                    ))}
                    <option value="all_visible_communities">All visible community context</option>
                  </select>
                </label>
                <div
                  style={{
                    color: "#526579",
                    fontSize: isCompact ? 12 : 13,
                    fontWeight: 850,
                    lineHeight: 1.35,
                    overflowWrap: "anywhere",
                  }}
                >
                  {isCompact ? verificationScopeCompactBoundary : verificationScopeBoundary}
                </div>
              </div>
              <div
                style={{
                  position: "relative",
                  zIndex: 1,
                  display: "grid",
                  gridTemplateColumns: isCompact || !trustSlipCode ? "1fr" : "minmax(0, 1fr) minmax(0, 1fr)",
                  gap: 10,
                }}
              >
                <PrimaryButton
                  type="button"
                  onClick={() => {
                    if (trustSlipBlockedByPhone) {
                      navigateWithOrigin(navigate, routes.identityPhone, location);
                      return;
                    }
                    if (trustSlipBlockedByCommunity) {
                      navigateWithOrigin(navigate, routes.communityHome, location);
                      return;
                    }
                    void refreshTrustSlip();
                  }}
                  busy={refreshing}
                  busyLabel={trustSlipHasSetupBlocker ? "Opening..." : "Generating..."}
                  fullWidth
                  stableHeight={isCompact ? 54 : 52}
                  debugId="trust-slip.setup.submit"
                  style={trustSlipPrimaryActionStyle(isCompact)}
                >
                  {trustSlipIconBadge(
                    trustSlipBlockedByPhone
                      ? "phone"
                      : trustSlipBlockedByCommunity
                        ? "community"
                        : "refresh",
                    isCompact ? 26 : 28,
                    "blue"
                  )}
                  {trustSlipBlockedByPhone
                    ? "Verify phone"
                    : trustSlipBlockedByCommunity
                      ? "Open Community"
                      : "Generate TrustSlip"}
                </PrimaryButton>
                {hasUsableCurrentTrustSlipShare ? (
                  <SecondaryButton
                    type="button"
                    onClick={() => {
                      setTrustSlipSetupSubmitted(true);
                    }}
                    fullWidth={!isCompact}
                    stableHeight={isCompact ? 42 : 52}
                    debugId="trust-slip.setup.open-current"
                    style={{
                      ...trustSlipActionButtonStyle(isCompact),
                      justifySelf: isCompact ? "center" : "stretch",
                      width: isCompact ? "auto" : "100%",
                      minWidth: isCompact ? 164 : undefined,
                      paddingInline: isCompact ? 16 : undefined,
                    }}
                  >
                    {trustSlipIconBadge("document", isCompact ? 22 : 28, "navy")}
                    {isCompact ? "Open current" : "Open current TrustSlip"}
                  </SecondaryButton>
                ) : null}
              </div>
            </div>
          </section>
        ) : (
        <section
          className="print-trust-document"
          style={{
            ...trustSlipScrollClearance(isCompact),
            ...trustSlipWorkArea(),
            position: "relative",
            overflow: "visible",
            gridTemplateColumns: isCompact
              ? "minmax(0, 1fr)"
              : "minmax(0, 1fr) minmax(0, 1fr)",
            alignItems: "start",
          }}
        >
          <div style={trustSlipWatermarkLayer()} aria-hidden="true">
            <div style={trustSlipWatermarkWord(isCompact)}>GSN</div>
            <div style={trustSlipWatermarkSeal(isCompact)} />
          </div>

          {notice ? (
            <div style={{ gridColumn: "1 / -1" }}>
              <div style={noticeCard(notice.tone)}>{notice.text}</div>
            </div>
          ) : null}

          <section
            id="trust-slip-purpose-selection"
            data-debug-id="trust-slip.purpose-selection"
            style={{
              ...trustSlipScrollClearance(isCompact),
              gridColumn: "1 / -1",
              borderRadius: 18,
              border: "1px solid rgba(214,170,69,0.28)",
              background:
                "linear-gradient(180deg, rgba(255,253,247,0.99) 0%, rgba(248,251,255,0.97) 100%)",
              boxShadow: "0 18px 38px rgba(15,23,42,0.08)",
              padding: isCompact ? 12 : 16,
              display: "none",
              gap: isCompact ? 10 : 12,
            }}
          >
            <div
              style={{
                display: "grid",
                gridTemplateColumns: isCompact ? "40px minmax(0, 1fr)" : "52px minmax(0, 1fr)",
                gap: 10,
                alignItems: "center",
              }}
            >
              <span
                aria-hidden
                style={{
                  width: isCompact ? 40 : 52,
                  height: isCompact ? 40 : 52,
                  borderRadius: 14,
                  display: "grid",
                  placeItems: "center",
                  background: "#FFFFFF",
                  border: "1px solid rgba(214,170,69,0.28)",
                  boxShadow: "0 10px 20px rgba(7,23,44,0.08)",
                }}
              >
                <GsnLegacyIcon name="evidence" size={isCompact ? 34 : 44} />
              </span>
              <div style={{ minWidth: 0 }}>
                <div style={{ ...sectionLabel(), color: "#7A4A00" }}>
                  Decision Pack selection
                </div>
                <div
                  style={{
                    marginTop: 3,
                    color: "#07172C",
                    fontSize: isCompact ? 17 : 22,
                    fontWeight: 1000,
                    lineHeight: 1.12,
                  }}
                >
                  Verification tools
                </div>
                <div
                  style={{
                    marginTop: 3,
                    color: "#526579",
                    fontSize: isCompact ? 12 : 14,
                    fontWeight: 850,
                    lineHeight: 1.35,
                  }}
                >
                  Each pack is a focused view of the same evidence. GSN reduces uncertainty; it does not remove risk or make the decision for the recipient.
                </div>
              </div>
            </div>

            <div
              data-gsn-trustslip-verification-flow="compact"
              style={{
                display: "grid",
                gridTemplateColumns: isCompact ? "1fr" : "repeat(3, minmax(0, 1fr))",
                gap: 8,
              }}
            >
              {trustSlipVerificationFlowRows.map((row) => (
                <div
                  key={row.label}
                  style={{
                    borderRadius: 13,
                    border: "1px solid rgba(37,78,119,0.12)",
                    background: "#FFFFFF",
                    padding: isCompact ? "8px 9px" : "10px 11px",
                    display: "grid",
                    gridTemplateColumns: "28px minmax(0, 1fr)",
                    gap: 7,
                    alignItems: "center",
                    minWidth: 0,
                  }}
                >
                  <GsnLegacyIcon name={row.icon} size={26} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ ...sectionLabel(), fontSize: isCompact ? 9 : 10 }}>
                      {row.label}
                    </div>
                    <div
                      style={{
                        marginTop: 2,
                        color: "#334155",
                        fontSize: isCompact ? 10.5 : 11.5,
                        fontWeight: 850,
                        lineHeight: 1.3,
                      }}
                    >
                      {row.value}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {isCompact ? (
              <div
                data-gsn-trustslip-purpose-mobile-select="true"
                style={{
                  display: "grid",
                  gap: 8,
                }}
              >
                <select
                  aria-label="Choose Decision Pack"
                  value={selectedTrustSlipPurpose}
                  onChange={(event) => {
                    trustSlipSetupControlsTouchedRef.current = true;
                    setSelectedTrustSlipPurpose(event.target.value as DecisionPackKey);
                  }}
                  style={{
                    width: "100%",
                    minHeight: 48,
                    borderRadius: 14,
                    border: "1px solid rgba(37,78,119,0.2)",
                    background: "#FFFFFF",
                    color: "#07172C",
                    fontSize: 16,
                    fontWeight: 900,
                    lineHeight: 1.2,
                    padding: "0 40px 0 12px",
                    boxShadow: "0 10px 20px rgba(7,23,44,0.06)",
                  }}
                >
                  {GSN_DECISION_PACKS.map((option) => (
                    <option key={option.key} value={option.key}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <div
                  data-gsn-trustslip-purpose-selected-summary="true"
                  style={{
                    borderRadius: 14,
                    padding: "10px 11px",
                    background: "#FFFFFF",
                    border: "1px solid rgba(214,170,69,0.22)",
                    display: "grid",
                    gap: 6,
                  }}
                >
                  <div style={{ ...sectionLabel(), color: "#7A4A00" }}>
                    Selected pack
                  </div>
                  <div
                    style={{
                      color: "#07172C",
                      fontSize: 14,
                      fontWeight: 1000,
                      lineHeight: 1.18,
                    }}
                  >
                    {selectedPurposeOption.label}
                  </div>
                  <div
                    style={{
                      color: "#526579",
                      fontSize: 12,
                      fontWeight: 850,
                      lineHeight: 1.3,
                    }}
                  >
                    {selectedPurposeOption.recipientQuestion}
                  </div>
                  <div
                    style={{
                      color: "#254E77",
                      fontSize: 11,
                      fontWeight: 900,
                      lineHeight: 1.28,
                    }}
                  >
                    {selectedPurposeOption.focus}
                  </div>
                </div>
              </div>
            ) : (
              <div
                data-gsn-trustslip-purpose-desktop-buttons="true"
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                  gap: 8,
                }}
              >
                {GSN_DECISION_PACKS.map((option) => {
                  const active = option.key === selectedTrustSlipPurpose;
                  const ButtonComponent = active ? PrimaryButton : SecondaryButton;
                  return (
                    <ButtonComponent
                      key={option.key}
                      type="button"
                      onClick={() => {
                        trustSlipSetupControlsTouchedRef.current = true;
                        setSelectedTrustSlipPurpose(option.key);
                      }}
                      stableHeight={52}
                      debugId={`trust-slip.purpose-select.${option.key}`}
                      style={{
                        padding: "9px 10px",
                        fontSize: 12,
                        lineHeight: 1.08,
                      }}
                    >
                      {option.shortLabel}
                    </ButtonComponent>
                  );
                })}
              </div>
            )}

            <div
              data-gsn-trustslip-verification-scope="holder"
              style={{
                borderRadius: 14,
                border: "1px solid rgba(37,78,119,0.12)",
                background: "#FFFFFF",
                padding: isCompact ? "10px 11px" : "12px 13px",
                display: "grid",
                gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 0.58fr) minmax(0, 1fr)",
                gap: 9,
                alignItems: "center",
              }}
            >
              <label style={{ display: "grid", gap: 6, minWidth: 0 }}>
                <span style={{ ...sectionLabel(), color: "#7A4A00" }}>
                  Verification scope
                </span>
                <select
                  aria-label="Choose TrustSlip verification scope"
                  value={verificationScopeSelectValue}
                  onChange={(event) => {
                    const value = event.target.value;
                    trustSlipSetupControlsTouchedRef.current = true;
                    if (value === "all_visible_communities") {
                      setVisibilityScope("all_visible_communities");
                      return;
                    }

                    setVisibilityScope("community_specific");
                    setSelectedIssuingCommunityOptionId(value.replace(/^community:/, ""));
                  }}
                  style={{
                    width: "100%",
                    minHeight: 46,
                    borderRadius: 13,
                    border: "1px solid rgba(37,78,119,0.2)",
                    background: "#FFFDF7",
                    color: "#07172C",
                    fontSize: 16,
                    fontWeight: 900,
                    padding: "0 38px 0 11px",
                  }}
                >
                    {verificationCommunityOptions.map((option) => (
                    <option key={option.id} value={`community:${option.id}`}>
                      {option.label}
                    </option>
                  ))}
                  <option value="all_visible_communities">All visible community context</option>
                </select>
              </label>
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    color: "#07172C",
                    fontSize: isCompact ? 13 : 14,
                    fontWeight: 1000,
                    lineHeight: 1.2,
                    overflowWrap: "anywhere",
                  }}
                >
                  {verificationScopeLabel}
                </div>
                <div
                  style={{
                    marginTop: 4,
                    color: "#526579",
                    fontSize: isCompact ? 11 : 12,
                    fontWeight: 850,
                    lineHeight: 1.35,
                    overflowWrap: "anywhere",
                  }}
                >
                  {verificationScopeBoundary}
                </div>
              </div>
            </div>
            <div
              data-gsn-trustslip-refresh-after-community="true"
              style={{
                borderRadius: 14,
                border: trustSlipNeedsSelectedCommunityRefresh
                  ? "1px solid rgba(214,170,69,0.42)"
                  : "1px solid rgba(37,78,119,0.12)",
                background: trustSlipNeedsSelectedCommunityRefresh ? "#FFF8E6" : "#F8FBFF",
                padding: isCompact ? "10px 11px" : "11px 12px",
                display: "grid",
                gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1fr) minmax(180px, 0.34fr)",
                gap: 10,
                alignItems: "center",
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ ...sectionLabel(), color: "#7A4A00" }}>
                  Next step
                </div>
                <div
                  style={{
                    marginTop: 3,
                    color: "#07172C",
                    fontSize: isCompact ? 13 : 14,
                    fontWeight: 1000,
                    lineHeight: 1.24,
                  }}
                >
                  Refresh after choosing the community, then copy or share.
                </div>
                <div
                  style={{
                    marginTop: 4,
                    color: "#526579",
                    fontSize: isCompact ? 11 : 12,
                    fontWeight: 850,
                    lineHeight: 1.35,
                    overflowWrap: "anywhere",
                  }}
                >
                  {trustSlipNeedsSelectedCommunityRefresh
                    ? trustSlipSelectedCommunityRefreshText
                    : visibilityScope === "community_specific"
                      ? `Ready to issue from ${selectedVerificationCommunityName}.`
                      : "Refresh uses your current community as the anchor while showing wider visible context."}
                </div>
              </div>
              <PrimaryButton
                type="button"
                onClick={() => {
                  if (trustSlipBlockedByPhone) {
                    navigateWithOrigin(navigate, routes.identityPhone, location);
                    return;
                  }
                  if (trustSlipBlockedByCommunity) {
                    navigateWithOrigin(navigate, routes.communityHome, location);
                    return;
                  }
                  void refreshTrustSlip();
                }}
                busy={refreshing}
                busyLabel={trustSlipHasSetupBlocker ? "Opening..." : "Refreshing..."}
                fullWidth
                stableHeight={isCompact ? 52 : 50}
                debugId="trust-slip.scope.refresh"
                style={trustSlipPrimaryActionStyle(isCompact)}
              >
                {trustSlipIconBadge(
                  trustSlipBlockedByPhone
                      ? "phone"
                      : trustSlipBlockedByCommunity
                        ? "community"
                        : "refresh",
                  isCompact ? 26 : 28,
                  "blue"
                )}
                {trustSlipBlockedByPhone
                    ? "Verify phone"
                    : trustSlipBlockedByCommunity
                      ? "Open Community"
                      : "Refresh TrustSlip"}
              </PrimaryButton>
            </div>

            <div
              data-gsn-trustslip-decision-reading="purpose-specific"
              style={{
                borderRadius: 14,
                border: "1px solid rgba(37,78,119,0.14)",
                background: "linear-gradient(180deg, #F8FBFF 0%, #FFFFFF 100%)",
                padding: isCompact ? "10px 11px" : "12px 13px",
                display: "grid",
                gap: 9,
              }}
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "30px minmax(0, 1fr)",
                  gap: 8,
                  alignItems: "center",
                }}
              >
                <GsnLegacyIcon name="evidence" size={28} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ ...sectionLabel(), fontSize: isCompact ? 9 : 10 }}>
                    Decision reading
                  </div>
                  <div
                    style={{
                      marginTop: 2,
                      color: "#07172C",
                      fontSize: isCompact ? 13 : 15,
                      fontWeight: 1000,
                      lineHeight: 1.16,
                      overflowWrap: "anywhere",
                    }}
                  >
                    {decisionPackDecisionReading.headline}
                  </div>
                </div>
              </div>
              <div
                style={{
                  color: "#334155",
                  fontSize: isCompact ? 11 : 12.5,
                  fontWeight: 900,
                  lineHeight: 1.35,
                  overflowWrap: "anywhere",
                }}
              >
                {decisionPackDecisionReading.conclusion}
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: isCompact ? "minmax(0, 1fr)" : "repeat(2, minmax(0, 1fr))",
                  gap: 7,
                }}
              >
                {decisionPackDecisionBecauseRows.map((reason, index) => (
                  <div
                    key={`${selectedPurposeOption.key}-because-${index}`}
                    style={{
                      borderRadius: 12,
                      border: "1px solid rgba(37,78,119,0.1)",
                      background: index === 0 ? "#FFFDF7" : "#FFFFFF",
                      padding: "8px 9px",
                      minWidth: 0,
                    }}
                  >
                    <div
                      style={{
                        color: "#7A4A00",
                        fontSize: isCompact ? 9 : 10,
                        fontWeight: 1000,
                        lineHeight: 1.1,
                        textTransform: "uppercase",
                      }}
                    >
                      Because {index + 1}
                    </div>
                    <div
                      style={{
                        marginTop: 3,
                        color: "#334155",
                        fontSize: isCompact ? 10 : 11,
                        fontWeight: 850,
                        lineHeight: 1.3,
                        overflowWrap: "anywhere",
                      }}
                    >
                      {reason}
                    </div>
                  </div>
                ))}
              </div>
              <div
                style={{
                  color: "#526579",
                  fontSize: isCompact ? 10.5 : 11.5,
                  fontWeight: 850,
                  lineHeight: 1.3,
                }}
              >
                {decisionPackDecisionReading.caveat} Final decision stays with the receiver.
              </div>
            </div>
            <div
              data-gsn-trustslip-sender-guide="decision-scope-confirmation"
              style={{
                borderRadius: 14,
                border: "1px solid rgba(214,170,69,0.28)",
                background: "linear-gradient(180deg, #FFFDF7 0%, #F8FBFF 100%)",
                padding: isCompact ? "10px 11px" : "12px 13px",
                display: "grid",
                gap: 9,
              }}
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "30px minmax(0, 1fr)",
                  gap: 8,
                  alignItems: "center",
                }}
              >
                <GsnLegacyIcon name="certificate-seal" size={28} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ ...sectionLabel(), fontSize: isCompact ? 9 : 10 }}>
                    Before you send
                  </div>
                  <div
                    style={{
                      marginTop: 2,
                      color: "#07172C",
                      fontSize: isCompact ? 13 : 15,
                      fontWeight: 1000,
                      lineHeight: 1.16,
                      overflowWrap: "anywhere",
                    }}
                  >
                    This link carries {selectedPurposeOption.label} for {verificationScopeLabel}.
                  </div>
                </div>
              </div>
              <div
                style={{
                  color: "#526579",
                  fontSize: isCompact ? 11 : 12,
                  fontWeight: 850,
                  lineHeight: 1.35,
                }}
              >
                {trustSlipNeedsSelectedCommunityRefresh
                  ? trustSlipSelectedCommunityRefreshText
                  : "Ask the receiver to confirm the part that matters for their decision. Membership, the selected community answer, and witness/activity evidence are separate checks."}
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: isCompact ? "minmax(0, 1fr)" : "repeat(3, minmax(0, 1fr))",
                  gap: 8,
                }}
              >
                {trustSlipSenderConfirmationRows.map((row) => (
                  <div
                    key={row.label}
                    style={{
                      borderRadius: 13,
                      border: "1px solid rgba(37,78,119,0.12)",
                      background: "#FFFFFF",
                      padding: isCompact ? "8px 9px" : "10px 11px",
                      display: "grid",
                      gridTemplateColumns: "28px minmax(0, 1fr)",
                      gap: 7,
                      alignItems: "start",
                      minWidth: 0,
                    }}
                  >
                    <GsnLegacyIcon name={row.icon} size={26} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ ...sectionLabel(), fontSize: isCompact ? 9 : 10 }}>
                        {row.label}
                      </div>
                      <div
                        style={{
                          marginTop: 2,
                          color: "#334155",
                          fontSize: isCompact ? 10.5 : 11.5,
                          fontWeight: 850,
                          lineHeight: 1.3,
                          overflowWrap: "anywhere",
                        }}
                      >
                        {row.value}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            {isCompact ? (
              <div
                data-gsn-trustslip-decision-pack-mechanics={
                  collapsed.decisionPackMechanics ? "collapsed" : "open"
                }
                style={{
                  borderRadius: 14,
                  border: "1px solid rgba(37,78,119,0.12)",
                  background: "#FFFFFF",
                  padding: "9px 10px",
                  display: "grid",
                  gridTemplateColumns: "minmax(0, 1fr) auto",
                  gap: 8,
                  alignItems: "center",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ ...sectionLabel(), fontSize: 9 }}>
                    Pack evidence mechanics
                  </div>
                  <div
                    style={{
                      marginTop: 2,
                      color: "#334155",
                      fontSize: 11,
                      fontWeight: 850,
                      lineHeight: 1.28,
                    }}
                  >
                    Open for expected evidence, connected sources, gaps, and limits.
                  </div>
                </div>
                <SubtleButton
                  onClick={() => toggleSection("decisionPackMechanics")}
                  stableHeight={44}
                  style={collapseToggle()}
                  debugId="trust-slip.toggle-decision-pack-mechanics"
                >
                  {collapsed.decisionPackMechanics ? "Open" : "Hide"}
                </SubtleButton>
              </div>
            ) : null}

            <div
              style={{
                display: isCompact && collapsed.decisionPackMechanics ? "none" : "grid",
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                gap: 8,
              }}
            >
              {purposeEvidenceSelectionRows.map((row) => (
                <div
                  key={row.label}
                  style={{
                    borderRadius: 13,
                    padding: isCompact ? "8px 9px" : "10px 11px",
                    background: "#FFFFFF",
                    border: "1px solid rgba(37,78,119,0.12)",
                    minWidth: 0,
                    display: "grid",
                    gridTemplateColumns: "28px minmax(0, 1fr)",
                    gap: 7,
                    alignItems: "center",
                  }}
                >
                  <GsnLegacyIcon name={row.icon} size={26} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ ...sectionLabel(), fontSize: isCompact ? 9 : 10 }}>
                      {row.label}
                    </div>
                    <div
                      style={{
                        marginTop: 2,
                        color: "#07172C",
                        fontSize: isCompact ? 10 : 12,
                        fontWeight: 950,
                        lineHeight: 1.15,
                      }}
                    >
                      {row.value}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div
              data-gsn-trustslip-decision-boundary="compact"
              style={{
                borderRadius: 14,
                border: "1px solid rgba(214,170,69,0.28)",
                background: "rgba(255,253,247,0.98)",
                padding: isCompact ? 10 : 12,
                display: isCompact && collapsed.decisionPackMechanics ? "none" : "grid",
                gap: 8,
              }}
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "30px minmax(0, 1fr)",
                  gap: 8,
                  alignItems: "center",
                }}
              >
                <GsnLegacyIcon name="certificate-seal" size={28} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ ...sectionLabel(), fontSize: isCompact ? 9 : 10 }}>
                    Decision Boundary
                  </div>
                  <div
                    style={{
                      marginTop: 2,
                      color: "#07172C",
                      fontSize: isCompact ? 13 : 15,
                      fontWeight: 1000,
                      lineHeight: 1.16,
                    }}
                  >
                    Evidence first. Explanation only where it changes the decision.
                  </div>
                </div>
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: isCompact ? "minmax(0, 1fr)" : "repeat(2, minmax(0, 1fr))",
                  gap: 7,
                }}
              >
                {decisionPackBoundaryRows.map((row) => (
                  <div
                    key={row.label}
                    style={{
                      borderRadius: 12,
                      border: "1px solid rgba(37,78,119,0.1)",
                      background:
                        row.tone === "yes"
                          ? "rgba(240,253,244,0.92)"
                          : row.tone === "no"
                            ? "rgba(255,247,237,0.92)"
                            : "#FFFFFF",
                      padding: "8px 9px",
                      minWidth: 0,
                    }}
                  >
                    <div
                      style={{
                        color: row.tone === "yes" ? "#166534" : row.tone === "no" ? "#9A3412" : "#7A4A00",
                        fontSize: isCompact ? 9 : 10,
                        fontWeight: 1000,
                        lineHeight: 1.1,
                        textTransform: "uppercase",
                      }}
                    >
                      {row.label}
                    </div>
                    <div
                      style={{
                        marginTop: 3,
                        color: "#334155",
                        fontSize: isCompact ? 10 : 11,
                        fontWeight: 850,
                        lineHeight: 1.3,
                      }}
                    >
                      {row.value}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div
              id="public-decision-pack-share"
              data-gsn-public-decision-pack-share="holder"
              style={{
                borderRadius: 14,
                border: "1px solid rgba(37,78,119,0.12)",
                background: "#FFFFFF",
                padding: isCompact ? 11 : 13,
                display: "grid",
                gap: 9,
              }}
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "32px minmax(0, 1fr)",
                  gap: 9,
                  alignItems: "center",
                }}
              >
                <GsnLegacyIcon name="public-globe" size={30} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ ...sectionLabel(), fontSize: isCompact ? 9 : 10 }}>
                    TrustSlip invitation
                  </div>
                  <div
                    style={{
                      marginTop: 2,
                      color: "#07172C",
                      fontSize: isCompact ? 13 : 15,
                      fontWeight: 1000,
                      lineHeight: 1.16,
                    }}
                  >
                    Share this TrustSlip
                  </div>
                </div>
              </div>

              <div
                style={{
                  color: "#526579",
                  fontSize: isCompact ? 11 : 12,
                  fontWeight: 850,
                  lineHeight: 1.35,
                }}
              >
                Copies a short invitation with one public check link. Private details stay inside GSN unless you choose to share more.
              </div>

              <CardActionRow>
                <PrimaryButton
                  onClick={() => void sharePublicDecisionPack()}
                  disabled={!hasUsableCurrentTrustSlipShare}
                  stableHeight={isCompact ? 50 : 48}
                  minWidth={isCompact ? undefined : 176}
                  debugId="trust-slip.public-decision-pack.share"
                  style={{ fontSize: isCompact ? 11 : 12 }}
                >
                  Share TrustSlip
                </PrimaryButton>
                <SecondaryButton
                  onClick={copyPublicDecisionPackShareNote}
                  disabled={!hasUsableCurrentTrustSlipShare}
                  stableHeight={isCompact ? 50 : 48}
                  minWidth={isCompact ? undefined : 176}
                  debugId="trust-slip.public-decision-pack.copy-note"
                  style={{ fontSize: isCompact ? 11 : 12 }}
                >
                  Copy message
                </SecondaryButton>
                {hasUsableCurrentTrustSlipShare ? (
                  <StableCtaLink
                    to={verifyPath}
                    target="_blank"
                    rel="noreferrer"
                    kind="soft"
                    stableHeight={isCompact ? 50 : 48}
                    fullWidth={isCompact}
                    minWidth={isCompact ? undefined : 158}
                    debugId="trust-slip.public-decision-pack.open"
                  >
                    Open link
                  </StableCtaLink>
                ) : (
                  <SubtleButton
                    type="button"
                    onClick={() =>
                      showNotice("error", "This TrustSlip link is not ready yet.")
                    }
                    stableHeight={isCompact ? 50 : 48}
                    minWidth={isCompact ? undefined : 158}
                    debugId="trust-slip.public-decision-pack.open"
                    style={{ fontSize: isCompact ? 11 : 12 }}
                  >
                    Open link
                  </SubtleButton>
                )}
              </CardActionRow>

            </div>

            {(
              <div
                data-gsn-trustslip-private-preview-drawer={
                  collapsed.decisionPackPrivatePreview ? "collapsed" : "open"
                }
                style={{
                  borderRadius: 14,
                  border: "1px solid rgba(214,170,69,0.22)",
                  background: "#FFFDF7",
                  padding: "9px 10px",
                  display: "grid",
                  gridTemplateColumns: "minmax(0, 1fr) auto",
                  gap: 8,
                  alignItems: "center",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ ...sectionLabel(), fontSize: 9 }}>
                    Holder preview and history
                  </div>
                  <div
                    style={{
                      marginTop: 2,
                      color: "#334155",
                      fontSize: 11,
                      fontWeight: 850,
                      lineHeight: 1.28,
                    }}
                  >
                    Open for private preview, consent exports, and public read history.
                  </div>
                </div>
                <SubtleButton
                  onClick={() => toggleSection("decisionPackPrivatePreview")}
                  stableHeight={44}
                  style={collapseToggle()}
                  debugId="trust-slip.toggle-private-decision-pack-preview"
                >
                  {collapsed.decisionPackPrivatePreview ? "Open" : "Hide"}
                </SubtleButton>
              </div>
            )}

            {!collapsed.decisionPackPrivatePreview ? (
              <React.Suspense
                fallback={
                  <div
                    data-gsn-holder-private-decision-pack-evidence="true"
                    style={{
                      borderRadius: 14,
                      border: "1px solid rgba(214,170,69,0.24)",
                      background: "linear-gradient(180deg, #FFFDF7 0%, #F8FBFF 100%)",
                      padding: isCompact ? 11 : 13,
                      display: "grid",
                      gap: 9,
                      color: "#526579",
                      fontSize: isCompact ? 11 : 12,
                      fontWeight: 850,
                      lineHeight: 1.35,
                    }}
                  >
                    Loading private Decision Pack preview...
                  </div>
                }
              >
                <TrustSlipDecisionPackPrivatePreview
                  isCompact={isCompact}
                  isCollapsed={collapsed.decisionPackPrivatePreview}
                  decisionPackEvidenceLoading={decisionPackEvidenceLoading}
                  privateDecisionPackEvidenceAvailable={privateDecisionPackEvidenceAvailable}
                  privateDecisionPackEvidenceScopeSummary={privateDecisionPackEvidenceScopeSummary}
                  privateDecisionPackEvidenceScopeBoundary={privateDecisionPackEvidenceScopeBoundary}
                  decisionPackEvidenceExtract={decisionPackEvidenceExtract}
                  privateDecisionPackDeclaredClaims={privateDecisionPackDeclaredClaims}
                  privateDecisionPackRecordPointers={privateDecisionPackRecordPointers}
                  privateDecisionPackHousingReferencePointers={privateDecisionPackHousingReferencePointers}
                  privateDecisionPackGuaranteeOutcomePointers={privateDecisionPackGuaranteeOutcomePointers}
                  privateDecisionPackFulfillmentOutcomePointers={privateDecisionPackFulfillmentOutcomePointers}
                  privateDecisionPackCompletedWorkPointers={privateDecisionPackCompletedWorkPointers}
                  privateDecisionPackDemandRequestOutcomePointers={privateDecisionPackDemandRequestOutcomePointers}
                  privateDecisionPackConfirmationPointers={privateDecisionPackConfirmationPointers}
                  privateDecisionPackIssueResolutionPointers={privateDecisionPackIssueResolutionPointers}
                  privateDecisionPackEvidenceCategories={privateDecisionPackEvidenceCategories}
                  selectedPurposeKey={selectedPurposeOption.key}
                  housingExternalContactLabel={housingExternalContactLabel}
                  setHousingExternalContactLabel={setHousingExternalContactLabel}
                  housingExternalContactChannel={housingExternalContactChannel}
                  setHousingExternalContactChannel={setHousingExternalContactChannel}
                  housingExternalContactValue={housingExternalContactValue}
                  setHousingExternalContactValue={setHousingExternalContactValue}
                  copyDecisionPackConsentSummary={copyDecisionPackConsentSummary}
                  copyDecisionPackConsentJson={copyDecisionPackConsentJson}
                  decisionPackConsentShares={decisionPackConsentShares}
                  decisionPackAccesses={decisionPackAccesses}
                />
              </React.Suspense>
            ) : null}
          </section>

          <section
            data-gsn-trustslip-primary-journey="true"
            style={{
              ...trustSlipPaperPanel("#FFFFFF"),
              ...trustSlipScrollClearance(isCompact),
              gridColumn: "1 / -1",
              display: "grid",
              gap: isCompact ? 12 : 14,
            }}
          >
            <TrustPaperWatermark name="qr" color="#0B63D1" size={210} opacity={0.032} />
            <div style={trustSlipPanelContent()}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1fr) minmax(250px, 0.42fr)",
                  gap: 12,
                  alignItems: "start",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ ...sectionLabel(), color: "#7A4A00" }}>
                    TrustSlip journey
                  </div>
                  <div style={trustSlipPaperTitle(isCompact)}>
                    Purpose to community to share
                  </div>
                  <div
                    style={{
                      marginTop: 6,
                      color: "#526579",
                      fontSize: isCompact ? 12 : 13,
                      fontWeight: 850,
                      lineHeight: 1.35,
                    }}
                  >
                    Generate from the selected community, then share the returned public code.
                  </div>
                </div>
                <div
                  data-gsn-trustslip-result-code="true"
                  style={{
                    ...documentMetaCard(hasUsableCurrentTrustSlipShare ? "#F0FBF4" : "#FFF8E6"),
                    display: "grid",
                    gap: 5,
                  }}
                >
                  <div style={{ ...sectionLabel(), color: hasUsableCurrentTrustSlipShare ? "#166534" : "#7A4A00" }}>
                    Current code
                  </div>
                  <div
                    style={{
                      color: "#07172C",
                      fontSize: isCompact ? 22 : 26,
                      fontWeight: 1000,
                      lineHeight: 1,
                      letterSpacing: 0,
                      overflowWrap: "anywhere",
                    }}
                  >
                    {trustSlipCodeLabel}
                  </div>
                  <div
                    style={{
                      color: trustSlipSecurityTone === "active" ? "#166534" : "#7A4A00",
                      fontSize: 11,
                      fontWeight: 1000,
                      lineHeight: 1.25,
                    }}
                  >
                    {trustSlipSecurityLabel} - {trustSlipPublicStatus}
                  </div>
                  <div
                    style={{
                      color: "#526579",
                      fontSize: 11,
                      fontWeight: 850,
                      lineHeight: 1.3,
                    }}
                  >
                    {hasUsableCurrentTrustSlipShare
                      ? `Ready for ${selectedPurposeOption.label}.`
                      : trustSlipSelectedCommunityRefreshText || trustSlipStatusNote}
                  </div>
                </div>
              </div>

              <div
                style={{
                  marginTop: 12,
                  display: "grid",
                  gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1fr) minmax(0, 1fr)",
                  gap: 10,
                }}
              >
                <label
                  data-gsn-trustslip-primary-purpose="true"
                  style={{
                    ...documentMetaCard("#FFFDF7"),
                    display: "grid",
                    gap: 7,
                    minWidth: 0,
                  }}
                >
                  <span style={{ ...sectionLabel(), color: "#7A4A00" }}>
                    1. Purpose
                  </span>
                  <select
                    aria-label="Choose Decision Pack"
                    value={selectedTrustSlipPurpose}
                    onChange={(event) => {
                      trustSlipSetupControlsTouchedRef.current = true;
                      setSelectedTrustSlipPurpose(event.target.value as DecisionPackKey);
                    }}
                    style={{
                      width: "100%",
                      minHeight: 48,
                      borderRadius: 14,
                      border: "1px solid rgba(37,78,119,0.2)",
                      background: "#FFFFFF",
                      color: "#07172C",
                      fontSize: 16,
                      fontWeight: 900,
                      lineHeight: 1.2,
                      padding: "0 40px 0 12px",
                    }}
                  >
                    {GSN_DECISION_PACKS.map((option) => (
                      <option key={option.key} value={option.key}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <span
                    style={{
                      color: "#254E77",
                      fontSize: isCompact ? 11 : 12,
                      fontWeight: 900,
                      lineHeight: 1.3,
                      overflowWrap: "anywhere",
                    }}
                  >
                    {selectedPurposeOption.recipientQuestion}
                  </span>
                </label>

                <label
                  data-gsn-trustslip-primary-community="true"
                  style={{
                    ...documentMetaCard("#F8FBFF"),
                    display: "grid",
                    gap: 7,
                    minWidth: 0,
                  }}
                >
                  <span style={{ ...sectionLabel(), color: "#7A4A00" }}>
                    2. Community
                  </span>
                  <select
                    aria-label="Choose TrustSlip community"
                    value={verificationScopeSelectValue}
                    onChange={(event) => {
                      const value = event.target.value;
                      trustSlipSetupControlsTouchedRef.current = true;
                      if (value === "all_visible_communities") {
                        setVisibilityScope("all_visible_communities");
                        return;
                      }

                      setVisibilityScope("community_specific");
                      setSelectedIssuingCommunityOptionId(value.replace(/^community:/, ""));
                    }}
                    style={{
                      width: "100%",
                      minHeight: 48,
                      borderRadius: 14,
                      border: "1px solid rgba(37,78,119,0.2)",
                      background: "#FFFFFF",
                      color: "#07172C",
                      fontSize: 16,
                      fontWeight: 900,
                      padding: "0 40px 0 12px",
                    }}
                  >
                    {verificationCommunityOptions.map((option) => (
                      <option key={option.id} value={`community:${option.id}`}>
                        {option.label}
                      </option>
                    ))}
                    <option value="all_visible_communities">All visible community context</option>
                  </select>
                  <span
                    style={{
                      color: "#526579",
                      fontSize: isCompact ? 11 : 12,
                      fontWeight: 850,
                      lineHeight: 1.3,
                      overflowWrap: "anywhere",
                    }}
                  >
                    {verificationScopeBoundary}
                  </span>
                </label>
              </div>

              <CardActionRow style={{ marginTop: 12 }}>
                <PrimaryButton
                  type="button"
                  onClick={() => {
                    if (trustSlipBlockedByPhone) {
                      navigateWithOrigin(navigate, routes.identityPhone, location);
                      return;
                    }
                    if (trustSlipBlockedByCommunity) {
                      navigateWithOrigin(navigate, routes.communityHome, location);
                      return;
                    }
                    void refreshTrustSlip();
                  }}
                  busy={refreshing}
                  busyLabel={trustSlipHasSetupBlocker ? "Opening..." : "Generating..."}
                  fullWidth={isCompact}
                  stableHeight={isCompact ? 54 : 52}
                  minWidth={isCompact ? undefined : 190}
                  debugId="trust-slip.primary.generate"
                  style={trustSlipPrimaryActionStyle(isCompact)}
                >
                  {trustSlipIconBadge(
                    trustSlipBlockedByPhone
                      ? "phone"
                      : trustSlipBlockedByCommunity
                        ? "community"
                        : "refresh",
                    isCompact ? 26 : 28,
                    "blue"
                  )}
                  {trustSlipBlockedByPhone
                    ? "Verify phone"
                    : trustSlipBlockedByCommunity
                      ? "Open Community"
                      : "Generate TrustSlip"}
                </PrimaryButton>
                <SecondaryButton
                  onClick={() => void sharePublicDecisionPack()}
                  disabled={!hasUsableCurrentTrustSlipShare}
                  fullWidth={isCompact}
                  stableHeight={isCompact ? 54 : 52}
                  minWidth={isCompact ? undefined : 176}
                  debugId="trust-slip.primary.share"
                  style={trustSlipActionButtonStyle(isCompact)}
                >
                  {trustSlipIconBadge("public-globe", isCompact ? 26 : 28, "amber")}
                  Share TrustSlip
                </SecondaryButton>
                <SecondaryButton
                  onClick={copyPublicDecisionPackShareNote}
                  disabled={!hasUsableCurrentTrustSlipShare}
                  fullWidth={isCompact}
                  stableHeight={isCompact ? 54 : 52}
                  minWidth={isCompact ? undefined : 176}
                  debugId="trust-slip.primary.copy-message"
                  style={trustSlipActionButtonStyle(isCompact)}
                >
                  {trustSlipIconBadge("copy", isCompact ? 26 : 28, "navy")}
                  Copy message
                </SecondaryButton>
                {hasUsableCurrentTrustSlipShare ? (
                  <StableCtaLink
                    to={verifyPath}
                    target="_blank"
                    rel="noreferrer"
                    kind="soft"
                    stableHeight={isCompact ? 54 : 52}
                    fullWidth={isCompact}
                    minWidth={isCompact ? undefined : 158}
                    debugId="trust-slip.primary.open-link"
                    style={trustSlipActionButtonStyle(isCompact)}
                  >
                    {trustSlipIconBadge("search", isCompact ? 26 : 28, "navy")}
                    Open link
                  </StableCtaLink>
                ) : null}
              </CardActionRow>
            </div>
          </section>

          <details
            data-gsn-trustslip-full-disclosure="closed-by-default"
            style={{
              gridColumn: "1 / -1",
              display: "grid",
              gap: 12,
            }}
          >
            <StableDisclosureSummary
              debugId="trust-slip.full-document.toggle"
              stableHeight={isCompact ? 52 : 50}
              style={{
                ...trustSlipActionButtonStyle(isCompact),
                minHeight: isCompact ? 52 : 50,
                display: "grid",
                gridTemplateColumns: "30px minmax(0, 1fr)",
                gap: 9,
                alignItems: "center",
                padding: "10px 12px",
                cursor: "pointer",
                listStyle: "none",
              }}
            >
              {trustSlipIconBadge("document", isCompact ? 26 : 28, "navy")}
              <span style={{ minWidth: 0 }}>
                <span
                  style={{
                    display: "block",
                    color: "#07172C",
                    fontSize: isCompact ? 14 : 15,
                    fontWeight: 1000,
                    lineHeight: 1.12,
                  }}
                >
                  View full TrustSlip
                </span>
                <span
                  style={{
                    display: "block",
                    marginTop: 3,
                    color: "#526579",
                    fontSize: isCompact ? 11 : 12,
                    fontWeight: 850,
                    lineHeight: 1.28,
                  }}
                >
                  Official holder document, evidence map, limits, QR and secondary controls.
                </span>
              </span>
            </StableDisclosureSummary>

            {trustSlipDetailsPending ? (
              <div
                data-gsn-trustslip-detail-loading="true"
                style={{
                  marginTop: 12,
                  borderRadius: 16,
                  border: "1px solid rgba(214,170,69,0.28)",
                  background: "#FFF8E6",
                  color: "#7A4A00",
                  padding: isCompact ? "11px 12px" : "13px 14px",
                  fontSize: isCompact ? 12 : 13,
                  fontWeight: 900,
                  lineHeight: 1.35,
                }}
              >
                Your TrustSlip was created. Some document details are still loading; use the public code and selected community now, and refresh the full document before relying on deeper evidence.
              </div>
            ) : null}
            <div
              data-gsn-trustslip-full-document="true"
              style={{
                marginTop: 12,
                display: "grid",
                gridTemplateColumns: isCompact
                  ? "minmax(0, 1fr)"
                  : "minmax(0, 1fr) minmax(0, 1fr)",
                gap: 14,
                alignItems: "start",
              }}
            >
          <header
            style={{
              ...trustSlipHeroCard(),
              gridColumn: "1 / -1",
            }}
          >
            <TrustPaperWatermark
              name="shield"
              color="#EAF3FF"
              size={isCompact ? 246 : 320}
              opacity={0.07}
              style={{
                left: "50%",
                top: "50%",
                right: "auto",
                bottom: "auto",
                transform: "translate(-50%, -50%)",
              }}
            />
            <div style={{ position: "relative", zIndex: 1 }}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: isCompact
                    ? "minmax(0, 1fr)"
                    : "minmax(0, 1fr) minmax(210px, 0.58fr)",
                  gap: 14,
                  alignItems: "start",
                }}
              >
                <div style={trustSlipOfficialWordmark(isCompact)}>
                  <span style={trustSlipOfficialIconBox(isCompact)}>
                    <GsnLegacyIcon name="evidence" size={40} />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        color: "#FFFFFF",
                        fontSize: isCompact ? 30 : 40,
                        lineHeight: 0.95,
                        fontWeight: 1000,
                        letterSpacing: 0,
                        textTransform: "uppercase",
                      }}
                    >
                      TrustSlip
                    </div>
                    <div
                      style={{
                        color: "#DCE8F4",
                        fontSize: isCompact ? 13 : 15,
                        fontWeight: 900,
                        lineHeight: 1.15,
                        marginTop: 4,
                      }}
                    >
                      Portable Evidence Summary
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    display: "grid",
                    gap: 10,
                    justifyItems: isCompact ? "start" : "end",
                    textAlign: isCompact ? "left" : "right",
                  }}
                >
                  <div style={trustSlipSecurityMarkStyle(trustSlipSecurityTone)}>
                    <GsnLegacyIcon name={trustSlipSecurityTone === "expired" ? "refresh" : "shield"} size={32} />
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 18,
                          fontWeight: 1000,
                          lineHeight: 1,
                          textTransform: "uppercase",
                        }}
                      >
                        {trustSlipSecurityLabel}
                      </div>
                      <div
                        style={{
                          marginTop: 4,
                          fontSize: 11,
                          fontWeight: 900,
                          lineHeight: 1.15,
                          opacity: 0.86,
                        }}
                      >
                        {trustSlipSecurityCaption}
                      </div>
                    </div>
                  </div>
                  <div
                    style={{
                      color: "#DCE8F4",
                      fontSize: 12,
                      fontWeight: 1000,
                      lineHeight: 1.35,
                      letterSpacing: 0.4,
                      textTransform: "uppercase",
                    }}
                  >
                    <span>GSN</span> - Holder View
                    <br />
                    <span style={{ color: "#AFC4D9", fontWeight: 850, textTransform: "none", letterSpacing: 0 }}>
                      Record anchor {communityRef}
                    </span>
                    <br />
                    <span style={{ color: "#AFC4D9", fontWeight: 850, textTransform: "none", letterSpacing: 0 }}>
                      Issued {trustSlipIssuedLabel}
                    </span>
                    <br />
                    <span style={{ color: "#F9E6A4", fontWeight: 900, textTransform: "none", letterSpacing: 0 }}>
                      Expires {trustSlipExpiryLabel}
                    </span>
                  </div>
                </div>
              </div>
              <div
                style={{
                  width: "min(100%, 650px)",
                  height: 1,
                  background: "rgba(214,170,69,0.72)",
                  marginTop: 17,
                  marginBottom: 16,
                }}
              />
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: isCompact ? "88px minmax(0, 1fr)" : "122px minmax(0, 1fr)",
                  gap: isCompact ? 12 : 18,
                  alignItems: "start",
                }}
              >
                <div
                  style={{
                    width: isCompact ? 88 : 122,
                    height: isCompact ? 88 : 122,
                    borderRadius: 18,
                    display: "grid",
                    placeItems: "center",
                    background:
                      "linear-gradient(180deg, rgba(234,243,255,0.16) 0%, rgba(255,255,255,0.06) 100%)",
                    border: "1px solid rgba(246,215,122,0.28)",
                    color: "#FFFFFF",
                    fontSize: 28,
                    fontWeight: 1000,
                    overflow: "hidden",
                    position: "relative",
                    boxShadow:
                      "0 16px 34px rgba(2,6,23,0.32), inset 0 0 0 5px rgba(255,255,255,0.08)",
                  }}
                >
                  {profileImageUrl ? (
                    <img
                      src={profileImageUrl}
                      alt={`${holderName} profile`}
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        display: "block",
                      }}
                    />
                  ) : (
                    holderName
                      .split(/\s+/)
                      .map((part) => part[0])
                      .filter(Boolean)
                      .slice(0, 2)
                      .join("")
                      .toUpperCase() || "GSN"
                  )}
                  <span
                    style={{
                      position: "absolute",
                      right: 8,
                      bottom: 8,
                      width: isCompact ? 38 : 46,
                      height: isCompact ? 38 : 46,
                      borderRadius: 16,
                      display: "grid",
                      placeItems: "center",
                      background: "#FFFFFF",
                      boxShadow: "0 10px 22px rgba(2,6,23,0.28)",
                    }}
                  >
                    <GsnLegacyIcon name="shield" size={isCompact ? 38 : 44} />
                  </span>
                </div>

                <div
                  data-gsn-trustslip-holder-copy="true"
                  style={{
                    minWidth: 0,
                    display: isCompact ? "contents" : "block",
                  }}
                >
                  <div style={{ minWidth: 0, gridColumn: isCompact ? "2" : undefined }}>
                    <div
                      style={{
                        color: "#AFC4D9",
                        fontSize: 11,
                        fontWeight: 1000,
                        letterSpacing: 1.5,
                        textTransform: "uppercase",
                      }}
                    >
                      TrustSlip holder
                    </div>
                    <div
                      style={{
                        color: "#FFFFFF",
                        fontSize: isCompact ? 24 : 34,
                        fontWeight: 1000,
                        lineHeight: 1.04,
                        marginTop: 4,
                        overflowWrap: "break-word",
                      }}
                    >
                      {holderName}
                    </div>
                    <div
                      style={{
                        color: "#DCE8F4",
                        fontSize: isCompact ? 12 : 15,
                        fontWeight: 850,
                        lineHeight: 1.4,
                        marginTop: 7,
                      }}
                    >
                      Community: {communityName}
                      <br />
                      GSN ID: {gmfnId}
                    </div>
                  </div>
                  <div
                    data-gsn-trustslip-holder-evidence-rows="true"
                    style={{
                      display: "grid",
                      gridTemplateColumns: isCompact
                        ? "repeat(2, minmax(0, 1fr))"
                        : "repeat(2, minmax(0, 1fr))",
                      gap: 8,
                      marginTop: 13,
                      gridColumn: isCompact ? "1 / -1" : undefined,
                    }}
                  >
                    {[
                      {
                        label: "Phone",
                        value: identityCheckLabel || "Identity record building",
                        icon: "phone" as GsnIconName,
                      },
                      {
                        label: "Community",
                        value: heroCommunityDisplay || "Community record shown",
                        icon: "community" as GsnIconName,
                      },
                    ].map((item) => (
                      <span
                        key={item.label}
                        style={{
                          display: "grid",
                          gridTemplateColumns: "28px minmax(0, 1fr)",
                          alignItems: "center",
                          gap: 7,
                          minHeight: 42,
                          borderRadius: 14,
                          padding: "7px 9px",
                          background:
                            "linear-gradient(180deg, rgba(255,255,255,0.13) 0%, rgba(255,255,255,0.055) 100%)",
                          border: "1px solid rgba(246,215,122,0.26)",
                          color: "#F9E6A4",
                          fontSize: 10,
                          fontWeight: 1000,
                          lineHeight: 1.1,
                          boxShadow:
                            "inset 0 1px 0 rgba(255,255,255,0.15), inset 0 -8px 14px rgba(0,0,0,0.12)",
                        }}
                      >
                        <GsnLegacyIcon name={item.icon} size={26} />
                        <span style={{ minWidth: 0 }}>
                          <span
                            style={{
                              display: "block",
                              color: "#AFC4D9",
                              textTransform: "uppercase",
                              fontSize: 9,
                              lineHeight: 1,
                            }}
                          >
                            {item.label}
                          </span>
                          <span
                            style={{
                              display: "block",
                              color: "#F9E6A4",
                              fontSize: 11,
                              marginTop: 3,
                            }}
                          >
                            {item.value}
                          </span>
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              <div
                data-gsn-trustslip-holder-primary-facts="compact-four"
                style={{
                  display: "grid",
                  gridTemplateColumns: isCompact
                    ? "repeat(2, minmax(0, 1fr))"
                    : "repeat(4, minmax(0, 1fr))",
                  gap: 8,
                  marginTop: 14,
                }}
              >
                {[
                  { label: "Security", value: trustSlipSecurityLabel, icon: "shield" as GsnIconName },
                  { label: "Status", value: trustSlipPublicStatus, icon: "evidence" as GsnIconName },
                  { label: "Evidence", value: merchantBandHeroDisplay, full: merchantBandDisplay, icon: "certificate-seal" as GsnIconName },
                  { label: "Holder check", value: heroHolderCheckShort, full: identityRecordSummary || "Phone verified; community membership recorded", icon: "id" as GsnIconName },
                  { label: "Identity check", value: identityCheckLabel || "Phone verified", icon: "phone" as GsnIconName },
                  { label: "Community ID", value: communityRef, icon: "qr" as GsnIconName },
                  { label: "Issued", value: trustSlipIssuedLabel, icon: "calendar" as GsnIconName },
                  { label: "Expires", value: trustSlipExpiryLabel, icon: "refresh" as GsnIconName },
                  { label: "Phone", value: phoneRecordLabel, icon: "phone" as GsnIconName },
                  { label: "Bank", value: heroBankDisplay, icon: "bank" as GsnIconName },
                  { label: "ID evidence", value: heroIdDisplay, icon: "id" as GsnIconName },
                  { label: "Evidence", value: heroEvidenceShort, icon: "evidence" as GsnIconName },
                ]
                  .filter((_, index) => !isCompact || index < 4)
                  .map(({ label, value, full, icon }) => (
                  <div
                    key={label}
                    title={full || value}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "28px minmax(0, 1fr)",
                      alignItems: "center",
                      gap: 8,
                      borderRadius: 12,
                      border: "1px solid rgba(234,243,255,0.18)",
                      background:
                        "linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.055) 100%)",
                      boxShadow:
                        "inset 0 1px 0 rgba(255,255,255,0.18), inset 0 -10px 18px rgba(0,0,0,0.12)",
                      padding: "9px 10px",
                      minWidth: 0,
                    }}
                  >
                    <GsnLegacyIcon name={icon} size={28} />
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          color: "#F6D77A",
                          fontSize: 9,
                          fontWeight: 1000,
                          letterSpacing: 1.1,
                          textTransform: "uppercase",
                        }}
                      >
                        {label}
                      </div>
                      <div
                        style={{
                          color: "#FFFFFF",
                          fontSize: 12,
                          fontWeight: 1000,
                          lineHeight: 1.2,
                          marginTop: 4,
                          overflowWrap: "break-word",
                        }}
                      >
                        {value}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </header>

          <section
            data-gsn-trustslip-paper-pack-shell="true"
            style={{
              ...trustSlipPaperPanel("#FFFFFF"),
              ...trustSlipScrollClearance(isCompact),
              order: 8,
              gridColumn: "1 / -1",
              display: "grid",
              gap: isCompact ? 12 : 14,
            }}
          >
            <TrustPaperWatermark name="document" color="#0B63D1" size={220} opacity={0.03} />
            <div style={trustSlipPanelContent()}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1fr) minmax(210px, 0.34fr)",
                  gap: 10,
                  alignItems: "start",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ ...sectionLabel(), color: "#7A4A00" }}>TrustSlip map</div>
                  <div style={trustSlipPaperTitle(isCompact)}>
                    Secondary details map
                  </div>
                  <div
                    style={{
                      marginTop: 4,
                      color: "#526579",
                      fontSize: isCompact ? 12 : 13,
                      fontWeight: 850,
                      lineHeight: 1.35,
                    }}
                  >
                    The full holder document is the main TrustSlip. Open one pack here when you need a focused view of sharing, holder, community, evidence, or limits.
                  </div>
                </div>
                <SecondaryButton
                  type="button"
                  onClick={() => {
                    setTrustSlipSetupSubmitted(false);
                  }}
                  fullWidth
                  stableHeight={isCompact ? 48 : 48}
                  debugId="trust-slip.paper.change-setup"
                  style={trustSlipActionButtonStyle(isCompact)}
                >
                  {trustSlipIconBadge("refresh", isCompact ? 24 : 26, "navy")}
                  Change setup
                </SecondaryButton>
              </div>

              <div
                data-gsn-trustslip-paper-pack-buttons="true"
                style={{
                  display: "grid",
                  gridTemplateColumns: isCompact ? "repeat(2, minmax(0, 1fr))" : "repeat(5, minmax(0, 1fr))",
                  gap: 8,
                  marginTop: 13,
                }}
              >
                {trustSlipPaperPackOptions.map((pack) => {
                  const selected = pack.key === activeTrustSlipPaperPack;
                  const ButtonComponent = selected ? PrimaryButton : SecondaryButton;
                  return (
                    <ButtonComponent
                      key={pack.key}
                      type="button"
                      onClick={() => setActiveTrustSlipPaperPack(pack.key)}
                      fullWidth
                      stableHeight={isCompact ? 58 : 62}
                      debugId={`trust-slip.paper-pack.${pack.key}`}
                      style={{
                        padding: isCompact ? "7px 8px" : "8px 9px",
                        fontSize: isCompact ? 11 : 12,
                        lineHeight: 1.08,
                      }}
                    >
                      {trustSlipIconBadge(pack.icon, isCompact ? 24 : 26, selected ? "blue" : "navy")}
                      <span style={{ minWidth: 0, display: "grid", gap: 2 }}>
                        <span>{pack.label}</span>
                        <span
                          style={{
                            fontSize: 9.5,
                            fontWeight: 850,
                            opacity: 0.78,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {pack.status}
                        </span>
                      </span>
                    </ButtonComponent>
                  );
                })}
              </div>

              <div
                data-gsn-trustslip-paper-pack-panel={activeTrustSlipPaperPack}
                style={{
                  marginTop: 13,
                  borderRadius: 18,
                  border: "1px solid rgba(37,78,119,0.12)",
                  background: activeTrustSlipPaperPack === "limits" ? "#FFFDF7" : "#F8FBFF",
                  padding: isCompact ? 12 : 14,
                  display: "grid",
                  gap: 11,
                }}
              >
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "34px minmax(0, 1fr)",
                    gap: 9,
                    alignItems: "center",
                  }}
                >
                  {trustSlipIconBadge(activeTrustSlipPaperPackOption.icon, 32, "blue")}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ ...sectionLabel(), fontSize: isCompact ? 9 : 10 }}>
                      {activeTrustSlipPaperPackOption.label} pack
                    </div>
                    <div
                      style={{
                        marginTop: 2,
                        color: "#07172C",
                        fontSize: isCompact ? 14 : 16,
                        fontWeight: 1000,
                        lineHeight: 1.18,
                      }}
                    >
                      {activeTrustSlipPaperPackOption.detail}
                    </div>
                  </div>
                </div>

                {activeTrustSlipPaperPack === "share" ? (
                  <div style={{ display: "grid", gap: 10 }}>
                    <div
                      style={{
                        ...documentMetaCard(trustSlipNeedsSelectedCommunityRefresh ? "#FFF8E6" : "#FFFFFF"),
                        color: "#334155",
                        fontWeight: 850,
                        lineHeight: 1.4,
                      }}
                    >
                      {trustSlipNeedsSelectedCommunityRefresh
                        ? trustSlipSelectedCommunityRefreshText
                        : `Ready to send ${selectedPurposeOption.label} from ${verificationScopeLabel}.`}
                    </div>
                    <CardActionRow>
                      <PrimaryButton
                        onClick={copyPublicDecisionPackShareNote}
                        disabled={!hasUsableCurrentTrustSlipShare}
                        stableHeight={isCompact ? 52 : 50}
                        minWidth={isCompact ? undefined : 176}
                        debugId="trust-slip.paper-pack.share.copy-note"
                        style={trustSlipPrimaryActionStyle(isCompact)}
                      >
                        {trustSlipIconBadge("copy", isCompact ? 26 : 28, "blue")}
                        Copy message
                      </PrimaryButton>
                      {hasUsableCurrentTrustSlipShare ? (
                        <StableCtaLink
                          to={verifyPath}
                          target="_blank"
                          rel="noreferrer"
                          kind="soft"
                          stableHeight={isCompact ? 52 : 50}
                          fullWidth={isCompact}
                          minWidth={isCompact ? undefined : 158}
                          debugId="trust-slip.paper-pack.share.open-link"
                        >
                          {trustSlipIconBadge("search", isCompact ? 26 : 28, "navy")}
                          Open link
                        </StableCtaLink>
                      ) : (
                        <SecondaryButton
                          type="button"
                          onClick={() => showNotice("error", "This TrustSlip link is not ready yet.")}
                          fullWidth
                          stableHeight={isCompact ? 52 : 50}
                          minWidth={isCompact ? undefined : 158}
                          debugId="trust-slip.paper-pack.share.open-link"
                          style={trustSlipActionButtonStyle(isCompact)}
                        >
                          {trustSlipIconBadge("search", isCompact ? 26 : 28, "navy")}
                          Open link
                        </SecondaryButton>
                      )}
                      <SecondaryButton
                        onClick={copyTrustSlipSnapshot}
                        fullWidth
                        stableHeight={isCompact ? 52 : 50}
                        minWidth={isCompact ? undefined : 158}
                        debugId="trust-slip.paper-pack.share.copy-slip"
                        style={trustSlipActionButtonStyle(isCompact)}
                      >
                        {trustSlipIconBadge("document", isCompact ? 26 : 28, "navy")}
                        Copy TrustSlip
                      </SecondaryButton>
                    </CardActionRow>
                  </div>
                ) : null}

                {activeTrustSlipPaperPack === "holder" ? (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: isCompact ? "1fr" : "repeat(2, minmax(0, 1fr))",
                      gap: 9,
                    }}
                  >
                    {([
                      ["Holder", holderName, "id"],
                      ["GSN ID", gmfnId, "qr"],
                      ["Phone", phoneRecordLabel, "phone"],
                      ["Identity", identityCheckLabel || "Identity record building", "shield"],
                      ["Bank", heroBankDisplay, "bank"],
                      ["ID evidence", heroIdDisplay, "document"],
                    ] as Array<[string, string, GsnIconName]>).map(([label, value, icon]) => (
                      <div key={label} style={documentMetaCard("#FFFFFF")}>
                        <div style={{ display: "grid", gridTemplateColumns: "28px minmax(0, 1fr)", gap: 8, alignItems: "center" }}>
                          {trustSlipIconBadge(icon, 28, "blue")}
                          <div style={{ minWidth: 0 }}>
                            <div style={{ ...sectionLabel(), fontSize: 9.5 }}>{label}</div>
                            <div style={{ marginTop: 2, color: "#07172C", fontSize: 13, fontWeight: 950, lineHeight: 1.2, overflowWrap: "anywhere" }}>
                              {value}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}

                {activeTrustSlipPaperPack === "community" ? (
                  <div style={{ display: "grid", gap: 10 }}>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: isCompact ? "1fr" : "repeat(3, minmax(0, 1fr))",
                        gap: 9,
                      }}
                    >
                      {([
                        ["Community", selectedVerificationCommunityName, "community-building"],
                        ["Role", holderRole, "id"],
                        ["Witness", memberWitnessSignal, "certificate-seal"],
                        ["Activity", communityActivitySignal, "megaphone"],
                        ["Membership", membershipStrengthLabel, "shield"],
                        ["Currentness", membershipCurrentnessLabel, "calendar"],
                      ] as Array<[string, string, GsnIconName]>).map(([label, value, icon]) => (
                        <div key={label} style={documentMetaCard("#FFFFFF")}>
                          <div style={{ display: "grid", gridTemplateColumns: "28px minmax(0, 1fr)", gap: 8, alignItems: "center" }}>
                            {trustSlipIconBadge(icon, 28, "blue")}
                            <div style={{ minWidth: 0 }}>
                              <div style={{ ...sectionLabel(), fontSize: 9.5 }}>{label}</div>
                              <div style={{ marginTop: 2, color: "#07172C", fontSize: 13, fontWeight: 950, lineHeight: 1.2, overflowWrap: "anywhere" }}>
                                {value}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    <CardActionRow>
                      <PrimaryButton
                        type="button"
                        onClick={() =>
                          navigateWithOrigin(
                            navigate,
                            location.pathname + "?focus=community-confirmation",
                            location
                          )
                        }
                        fullWidth
                        stableHeight={isCompact ? 52 : 50}
                        debugId="trust-slip.paper-pack.community.request"
                        style={trustSlipPrimaryActionStyle(isCompact)}
                      >
                        {trustSlipIconBadge("community", isCompact ? 26 : 28, "blue")}
                        Start confirmation
                      </PrimaryButton>
                      {communityVerifyPath ? (
                        <StableCtaLink
                          to={communityVerifyPath}
                          kind="soft"
                          stableHeight={isCompact ? 52 : 50}
                          fullWidth={isCompact}
                          minWidth={isCompact ? undefined : 176}
                          debugId="trust-slip.paper-pack.community.open-record"
                        >
                          {trustSlipIconBadge("search", isCompact ? 26 : 28, "navy")}
                          Community record
                        </StableCtaLink>
                      ) : null}
                    </CardActionRow>
                    {confirmationOutcome ? (
                      <div style={documentMetaCard("#FFFFFF")}>
                        <div style={{ color: "#166534", fontWeight: 1000 }}>Request opened</div>
                        <div style={{ marginTop: 6, color: "#334155", fontWeight: 850, lineHeight: 1.4 }}>
                          {confirmationOutcome.visible_summary || "Community responses will appear as an aggregate result when members answer."}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {activeTrustSlipPaperPack === "evidence" ? (
                  <div style={{ display: "grid", gap: 10 }}>
                    <div style={{ ...documentMetaCard("#FFF7E6"), color: "#07172C", fontWeight: 950, lineHeight: 1.4 }}>
                      {decisionSummaryText}
                    </div>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: isCompact ? "1fr" : "repeat(auto-fit, minmax(190px, 1fr))",
                        gap: 10,
                      }}
                    >
                      {trustSlipEvidenceSummaryCards.map((card) => (
                        <div
                          key={card.title}
                          style={{
                            ...documentMetaCard(
                              card.tone === "red"
                                ? "#FFF1F2"
                                : card.tone === "green"
                                  ? "#F0FBF4"
                                  : "#FFFFFF"
                            ),
                            display: "grid",
                            gap: 8,
                          }}
                        >
                          <div style={{ display: "grid", gridTemplateColumns: "30px minmax(0, 1fr)", gap: 8, alignItems: "center" }}>
                            {trustSlipIconBadge(card.icon, 30, card.tone === "red" ? "red" : card.tone === "green" ? "green" : "blue")}
                            <div style={{ color: "#07172C", fontSize: 13, fontWeight: 1000 }}>{card.title}</div>
                          </div>
                          <div style={{ display: "grid", gap: 6 }}>
                            {card.rows.slice(0, 4).map(([icon, label, value]) => (
                              <div key={`${card.title}-${label}-${value}`} style={{ display: "grid", gridTemplateColumns: "24px minmax(0, 1fr)", gap: 7 }}>
                                {trustSlipIconBadge(icon, 24, card.tone === "red" ? "red" : card.tone === "green" ? "green" : "blue")}
                                <span style={{ minWidth: 0 }}>
                                  <span style={{ display: "block", color: "#64748B", fontSize: 9.5, fontWeight: 1000, textTransform: "uppercase" }}>{label}</span>
                                  <span style={{ display: "block", marginTop: 2, color: card.tone === "red" ? "#991B1B" : "#334155", fontSize: 12, fontWeight: 880, lineHeight: 1.28, overflowWrap: "anywhere" }}>{value}</span>
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {activeTrustSlipPaperPack === "limits" ? (
                  <div style={{ display: "grid", gap: 10 }}>
                    <TrustDocumentConfidenceRibbon items={trustSlipHolderConfidenceRibbonItems} />
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1fr) minmax(0, 1fr)",
                        gap: 10,
                      }}
                    >
                      <TrustDocumentBoundaryPanel
                        title="This TrustSlip confirms"
                        tone="good"
                        items={trustSlipHolderConfirmsList}
                      />
                      <TrustDocumentBoundaryPanel
                        title="This TrustSlip does not confirm"
                        tone="warn"
                        items={trustSlipHolderDoesNotConfirmList}
                      />
                    </div>
                    <TrustDocumentSecurityPanel
                      title="Audit Details"
                      items={trustSlipHolderSecurityItems}
                    />
                    <TrustDocumentFingerprint
                      label="TrustSlip holder record reference"
                      value={trustSlipHolderFingerprint}
                      detail="Record reference for this visible holder-facing TrustSlip. It helps match this page with its GSN record; it is not legal proof or payment approval."
                    />
                  </div>
                ) : null}
              </div>
            </div>
          </section>

          <section
            data-gsn-trust-document-certificate="trustslip-holder"
            style={{
              ...trustSlipScrollClearance(isCompact),
              order: 1,
              gridColumn: "1 / -1",
              display: "grid",
              gap: 12,
            }}
          >
            <TrustDocumentConfidenceRibbon items={trustSlipHolderConfidenceRibbonItems} />
            <div
              data-gsn-trustslip-holder-decision-boundary="compact"
              style={{
                borderRadius: 18,
                border: "1px solid rgba(214,170,69,0.30)",
                background: "#FFFDF7",
                boxShadow: "0 10px 22px rgba(6,24,39,0.05)",
                padding: isCompact ? 10 : 12,
                display: "grid",
                gap: 8,
              }}
            >
              <div style={{ ...sectionLabel(), color: "#7A4A00" }}>Decision Boundary</div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: isCompact
                    ? "repeat(2, minmax(0, 1fr))"
                    : "repeat(5, minmax(0, 1fr))",
                  gap: 7,
                }}
              >
                {trustSlipHolderDecisionBoundaryRows.map(([label, value]) => (
                  <div key={label} style={{ minWidth: 0 }}>
                    <div
                      style={{
                        color: "#5F4100",
                        fontSize: isCompact ? 9.5 : 10.5,
                        fontWeight: 1000,
                        lineHeight: 1.1,
                      }}
                    >
                      {label}
                    </div>
                    <div
                      style={{
                        marginTop: 2,
                        color: "#07172C",
                        fontSize: isCompact ? 11 : 12,
                        fontWeight: 950,
                        lineHeight: 1.15,
                      }}
                    >
                      {value}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <CommunityProofPanel
              title="Primary community evidence"
              subtitle="This panel shows the TrustSlip primary community anchor. Use aggregate/wider readings separately where they are shown."
              compact={isCompact}
              communityName={communityName}
              holderRole={holderRole}
              identityLabel={identityRecordSummary}
              memberWitnessCount={memberWitnessCount}
              membershipStrengthLabel={membershipStrengthLabel}
              membershipCurrentnessLabel={membershipCurrentnessLabel}
              membershipCurrentnessScope={membershipCurrentnessScope}
              nextWitnessRenewalStatusLabel={nextWitnessRenewalStatusLabel}
              communityActivityCount={communityActivityCount}
              communityActivityLabel={communityActivityLabel}
              communityActivityCategories={communityActivityCategories}
              trustSlipStatusLabel={trustSlipPublicStatus}
            />
            <div
              style={{
                display: "grid",
                gridTemplateColumns: isCompact
                  ? "minmax(0, 1fr)"
                  : "minmax(0, 1fr) minmax(270px, 0.78fr)",
                gap: 12,
                alignItems: "start",
              }}
            >
              <div style={{ display: "grid", gap: 12 }}>
                <TrustDocumentBoundaryPanel
                  title="This TrustSlip confirms"
                  tone="good"
                  items={trustSlipHolderConfirmsList}
                />
                <TrustDocumentBoundaryPanel
                  title="This TrustSlip does not confirm"
                  tone="warn"
                  items={trustSlipHolderDoesNotConfirmList}
                />
              </div>
              <div style={{ display: "grid", gap: 12 }}>
                <TrustDocumentSecurityPanel
                  title="Audit Details"
                  items={trustSlipHolderSecurityItems}
                />
                <TrustDocumentFingerprint
                  label="TrustSlip holder record reference"
                  value={trustSlipHolderFingerprint}
                  detail="Record reference for this visible holder-facing TrustSlip. It helps match this page with its GSN record; it is not legal proof or payment approval."
                />
              </div>
            </div>
          </section>

          <section
            style={{
              ...trustSlipDarkPanel(),
              padding: 16,
              ...trustSlipScrollClearance(isCompact),
              order: 6,
              gridColumn: isCompact ? "1 / -1" : "2 / 3",
              display: "grid",
              position: "relative",
              overflow: "hidden",
            }}
          >
            <TrustPaperWatermark name="community" color="#0B63D1" size={170} opacity={0.045} />
            <div
              style={{
                position: "relative",
                zIndex: 1,
                display: "grid",
                gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1.15fr) minmax(280px, 0.85fr)",
                gap: 14,
                alignItems: "stretch",
              }}
            >
              <div>
                <div style={{ color: "#FFFFFF", fontWeight: 1000, fontSize: 20 }}>
                  Instant community confirmation
                </div>
                <div
                  style={{
                    ...documentMetaCard(communityRelayAvailable ? "rgba(240,251,244,0.96)" : "rgba(255,247,230,0.96)"),
                    marginTop: 12,
                    color: "#334155",
                    lineHeight: 1.5,
                    fontWeight: 850,
                  }}
                >
                  {communityConfirmationText}
                </div>
                <div style={{ marginTop: 12, display: "grid", gap: 7 }}>
                  {communityConfirmationRows.map(([label, value]) => (
                    <div
                      key={label}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "minmax(0, 1fr) auto",
                        gap: 10,
                        padding: "8px 0",
                        borderBottom: "1px solid rgba(216,227,238,0.72)",
                        alignItems: "center",
                      }}
                    >
                      <span style={{ color: "#DCE8F4", fontWeight: 900 }}>{label}</span>
                      <span style={trustSlipRaisedMeter(String(value))}>{value}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div style={{ ...documentMetaCard("rgba(248,251,255,0.94)"), display: "grid", gap: 12 }}>
                <div style={sectionLabel()}>Live response check</div>
                <div style={{ color: "#07172C", fontSize: 18, fontWeight: 1000 }}>
                  Ask eligible members to confirm now without exposing phone numbers.
                </div>
                <div style={{ color: "#526579", fontWeight: 800, lineHeight: 1.45 }}>
                  GSN asks eligible community responders inside the system. The public result shows counts against active community members, not private member details.
                </div>
                <PrimaryButton
                  type="button"
                  onClick={() =>
                    navigateWithOrigin(
                      navigate,
                      location.pathname + "?focus=community-confirmation",
                      location
                    )
                  }
                  fullWidth
                  stableHeight={isCompact ? 52 : 52}
                  debugId="trust-slip.community-confirmation.request"
                  style={trustSlipPrimaryActionStyle(isCompact)}
                >
                  {trustSlipIconBadge("community", isCompact ? 26 : 28, "blue")}
                  Start community confirmation
                </PrimaryButton>
                {communityVerifyPath ? (
                  <StableCtaLink
                    to={communityVerifyPath}
                    kind="primary"
                    stableHeight={58}
                    debugId="trust-slip.community-confirmation.open-community-record"
                    style={{ width: "100%" }}
                  >
                    {trustSlipIconBadge("search", 28, "blue")}
                    Open public community record
                  </StableCtaLink>
                ) : (
                  <SecondaryButton
                    type="button"
                    onClick={() => {
                      showNotice(
                        "error",
                        "The public community record is not ready yet. Request confirmation or refresh this TrustSlip, then try again."
                      );
                    }}
                    fullWidth
                    stableHeight={58}
                    debugId="trust-slip.community-confirmation.open-community-record"
                    style={trustSlipActionButtonStyle(isCompact)}
                  >
                    {trustSlipIconBadge("search", 28, "navy")}
                    Open public community record
                  </SecondaryButton>
                )}
                {confirmationOutcome ? (
                  <div style={{ ...documentMetaCard("#FFFFFF"), border: "1px solid rgba(46,155,98,0.18)" }}>
                    <div style={{ color: "#166534", fontWeight: 1000 }}>
                      Request opened
                    </div>
                    <div style={{ marginTop: 8, color: "#334155", fontWeight: 850, lineHeight: 1.45 }}>
                      {confirmationOutcome.visible_summary ||
                        "Community responses will appear as an aggregate result when members answer."}
                    </div>
                    <div style={{ marginTop: 10, display: "grid", gap: 6 }}>
                      <span
                        style={trustSlipRaisedMeter(
                          firstTruthy(confirmationResult?.community_confidence, "Not recorded yet")
                        )}
                      >
                        Confidence: {firstTruthy(confirmationResult?.community_confidence, "Not recorded yet")}
                      </span>
                      <span style={{ color: "#526579", fontWeight: 800, fontSize: 13 }}>
                        Sent: {confirmationResult?.requests_sent ?? 0}; Responses:{" "}
                        {confirmationResult?.responses_received ?? 0} of{" "}
                        {confirmationResult?.active_member_count ?? 0}; Confirmed:{" "}
                        {confirmationResult?.confirmed_known_count ?? 0}
                      </span>
                      {confirmationPublicPath ? (
                        <StableCtaLink
                          to={confirmationPublicPath}
                          kind="soft"
                          stableHeight={isCompact ? 52 : 48}
                          debugId="trust-slip.community-confirmation.open-outcome"
                          style={{ marginTop: 2, width: "100%" }}
                        >
                          Open public outcome paper
                        </StableCtaLink>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </section>

          <section
            style={{
              ...trustSlipScrollClearance(isCompact),
              display: "grid",
            }}
          >
            <div
              style={{
                order: 2,
                gridColumn: isCompact ? "1 / -1" : "2 / 3",
                display: "grid",
                gap: 14,
              }}
            >
              {communityVerifyPath ? (
                <StableCtaLink
                  to={communityVerifyPath}
                  kind="primary"
                  stableHeight={isCompact ? 52 : 54}
                  debugId="trust-slip.paper.open-community-record"
                  style={trustSlipPrimaryActionStyle(isCompact)}
                >
                  <GsnLegacyIcon name="search" size={isCompact ? 28 : 30} />
                  Open public community record
                </StableCtaLink>
              ) : (
                <SecondaryButton
                  type="button"
                  onClick={() => {
                    showNotice(
                      "error",
                      "Public community record is not ready yet. Refresh TrustSlip or request community confirmation first."
                    );
                  }}
                  fullWidth
                  stableHeight={isCompact ? 52 : 54}
                  debugId="trust-slip.paper.open-community-record"
                  style={trustSlipPrimaryActionStyle(isCompact)}
                >
                  <GsnLegacyIcon name="search" size={isCompact ? 28 : 30} />
                  Open public community record
                </SecondaryButton>
              )}

              <div style={{ ...trustSlipDarkPanel(), padding: 16 }}>
                <TrustPaperWatermark name="shield" color="#EAF3FF" size={190} opacity={0.055} />
                <div style={trustSlipPanelContent()}>
                <div
                  style={{
                    color: "#FFFFFF",
                    fontSize: isCompact ? 20 : 22,
                    lineHeight: 1.1,
                    fontWeight: 1000,
                  }}
                >
                  Current TrustSlip state
                </div>
              <div
                style={{
                  marginTop: 14,
                  borderRadius: 14,
                  padding: "18px 16px",
                  textAlign: "center",
                  background:
                    trustSlipSecurityTone === "active"
                      ? "linear-gradient(135deg, #2E9B62 0%, #12653C 100%)"
                      : trustSlipSecurityTone === "expired"
                        ? "linear-gradient(135deg, #D6AA45 0%, #9A6817 100%)"
                        : trustSlipSecurityTone === "blocked"
                          ? "linear-gradient(135deg, #C83A3A 0%, #7F1D1D 100%)"
                          : "linear-gradient(135deg, #2367D1 0%, #0B3E78 100%)",
                  color: "#FFFFFF",
                  fontSize: isCompact ? 28 : 36,
                  fontWeight: 1000,
                  letterSpacing: 0.5,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 12,
                  boxShadow:
                    "0 16px 34px rgba(7,23,44,0.16), inset 0 1px 0 rgba(255,255,255,0.18)",
                }}
              >
                <GsnLegacyIcon
                  name={trustSlipSecurityTone === "expired" ? "refresh" : "shield"}
                  size={isCompact ? 42 : 52}
                />
                <span>
                  {trustSlipSecurityLabel}
                  <span
                    style={{
                      display: "block",
                      marginTop: 5,
                      color: "rgba(255,255,255,0.82)",
                      fontSize: isCompact ? 11 : 12,
                      fontWeight: 900,
                      letterSpacing: 1.2,
                      textTransform: "uppercase",
                    }}
                  >
                    {trustSlipStatusTitle}
                  </span>
                </span>
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: isCompact ? "126px minmax(0, 1fr)" : "minmax(0, 1fr) 132px",
                  gap: 12,
                  alignItems: "center",
                  marginTop: 14,
                  borderRadius: 16,
                  padding: 12,
                  background: "rgba(255,255,255,0.075)",
                  border: "1px solid rgba(215,227,241,0.14)",
                }}
              >
                {qrValue ? <TrustSlipQrCode value={qrValue} size={isCompact ? 92 : 104} /> : null}
                <div style={{ display: "grid", gap: 8 }}>
                  <div style={{ ...helperText(), color: "#DCE8F4", fontWeight: 850, fontSize: isCompact ? 13 : 14.5 }}>
                    TrustSlip code: {trustSlipCodeLabel}
                  </div>
                  <div style={{ ...helperText(), color: "#DCE8F4", fontWeight: 850, fontSize: isCompact ? 13 : 14.5 }}>
                    Issued: {trustSlipIssuedLabel}
                  </div>
                  <div style={{ ...helperText(), color: "#DCE8F4", fontWeight: 850, fontSize: isCompact ? 13 : 14.5 }}>
                    Expires: {trustSlipExpiryLabel}
                  </div>
                </div>
              </div>
              <SecondaryButton
                onClick={() => {
                  if (hasUsableCurrentTrustSlipShare && verifyPath) {
                    navigateWithOrigin(navigate, verifyPath, location);
                    return;
                  }
                  showNotice(
                    "error",
                    "This TrustSlip needs a fresh public code before the verify page can open. Refresh the TrustSlip, then try again."
                  );
                }}
                fullWidth
                stableHeight={isCompact ? 52 : 50}
                debugId="trust-slip.paper.open-verify"
                style={{ ...trustSlipActionButtonStyle(isCompact), marginTop: 14 }}
              >
                Open public verify
              </SecondaryButton>
                </div>
              </div>
            </div>

            <div
              style={{
                ...trustSlipPaperPanel("#FFFFFF"),
                order: 3,
                gridColumn: isCompact ? "1 / -1" : "1 / 2",
              }}
            >
              <TrustPaperWatermark name="shield" color="#0B63D1" size={210} opacity={0.035} />
              <div style={trustSlipPanelContent()}>
              <div style={trustSlipPaperTitle(isCompact)}>
                TrustSlip decision summary
              </div>
              <div
                style={{
                  ...documentMetaCard("#FFF7E6"),
                  marginTop: 12,
                  color: "#07172C",
                  fontWeight: 1000,
                  lineHeight: 1.45,
                  display: "grid",
                  gridTemplateColumns: "34px 1fr",
                  gap: 10,
                  alignItems: "start",
                }}
              >
                <GsnLegacyIcon name="alert" size={34} />
                <span>{decisionSummaryText}</span>
              </div>
              {[
                ["Evidence", merchantBandDisplay],
                ["Support limit signal", `${merchantTrustLimit} ${merchantCurrency}`],
                ["Evidence depth", trustSlipEvidenceLanguage.label],
              ].map(([label, value]) => (
                <div
                  key={label}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "minmax(0, 1fr) auto",
                    gap: 10,
                    padding: "10px 0",
                    borderBottom: "1px solid rgba(216,227,238,0.72)",
                    alignItems: "center",
                  }}
                >
                  <span style={{ color: "#526579", fontWeight: 900 }}>{label}</span>
                  <span style={trustSlipRaisedMeter(String(value))}>{value}</span>
                </div>
              ))}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
                  border: "1px solid rgba(216,227,238,0.9)",
                  borderRadius: 14,
                  overflow: "hidden",
                  marginTop: 12,
                }}
              >
                {trustSlipGradeLegend.map(([grade, label]) => {
                  const active = trustSlipBandLetter === grade;
                  return (
                    <div
                      key={grade}
                      style={trustSlipRaisedGradeCell(active, grade)}
                    >
                      <div
                        style={{
                          color: active ? "#991B1B" : "#07172C",
                          fontWeight: 1000,
                          fontSize: 12,
                          lineHeight: 1.15,
                          overflowWrap: "break-word",
                        }}
                      >
                        {label}
                      </div>
                    </div>
                  );
                })}
              </div>
              </div>
            </div>
          </section>

          <section
            style={{
              ...trustSlipScrollClearance(isCompact),
              display: "grid",
            }}
          >
            <div
              style={{
              ...trustSlipDarkPanel(),
              padding: 16,
              order: 4,
              gridColumn: isCompact ? "1 / -1" : "2 / 3",
            }}
          >
              <TrustPaperWatermark name="shield" color="#EAF3FF" size={220} opacity={0.045} />
              <div style={trustSlipPanelContent()}>
              <div
                style={{
                  color: "#FFFFFF",
                  fontSize: isCompact ? 20 : 22,
                  lineHeight: 1.1,
                  fontWeight: 1000,
                }}
              >
                What this TrustSlip says
              </div>
              <div style={{ marginTop: 12, display: "grid", gap: 6 }}>
                {trustSlipReadingRows.map((item) => (
                  <div
                    key={item.label}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "minmax(0, 1fr) auto",
                      gap: 10,
                      alignItems: "center",
                      padding: "8px 0",
                      borderBottom: "1px solid rgba(215,227,241,0.14)",
                    }}
                  >
                    <span
                      style={{
                        color: "#EAF3FF",
                        fontWeight: 900,
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      {trustSlipIconBadge(item.icon, 28, item.status === "Ready" ? "green" : "blue")}
                      {item.label}
                    </span>
                    <span style={trustSlipRaisedMeter(item.status)}>{item.status}</span>
                  </div>
                ))}
              </div>
              </div>
            </div>

            <div
              data-gsn-trustslip-holder-practical-evidence={
                isCompact && collapsed.practicalEvidence ? "collapsed" : "open"
              }
              style={{
                ...trustSlipPaperPanel("#FFFFFF"),
                order: 5,
                gridColumn: "1 / -1",
              }}
            >
              <TrustPaperWatermark name="globe" color="#0B63D1" size={210} opacity={0.035} />
              <div style={trustSlipPanelContent()}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 10,
                    alignItems: "center",
                    flexWrap: "wrap",
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={trustSlipPaperTitle(isCompact)}>
                      Practical evidence summary
                    </div>
                    <div
                      style={{
                        marginTop: 5,
                        color: "#526579",
                        fontSize: isCompact ? 12 : 13,
                        fontWeight: 850,
                        lineHeight: 1.35,
                      }}
                    >
                      Open for wider evidence context after the main TrustSlip paper.
                    </div>
                  </div>
                  {isCompact ? (
                    <SubtleButton
                      onClick={() => toggleSection("practicalEvidence")}
                      stableHeight={48}
                      style={collapseToggle()}
                      debugId="trust-slip.toggle-practical-evidence"
                    >
                      {collapsed.practicalEvidence ? "Open" : "Hide"}
                    </SubtleButton>
                  ) : null}
                </div>

                {!isCompact || !collapsed.practicalEvidence ? (
                  <>
                    <p
                      style={{
                        margin: "8px 0 0",
                        color: "#526579",
                        fontSize: isCompact ? 13 : 14,
                        fontWeight: 850,
                        lineHeight: 1.45,
                      }}
                    >
                      This section separates the primary community anchor from wider evidence context, so the recipient does not mistake one community label for the whole judgement.
                    </p>
                    <div
                      style={{
                        marginTop: 12,
                        display: "grid",
                        gridTemplateColumns: isCompact
                          ? "1fr"
                          : "repeat(auto-fit, minmax(190px, 1fr))",
                        gap: 10,
                      }}
                    >
                      {trustSlipEvidenceSummaryCards.map((card) => (
                        <div
                          key={card.title}
                          style={{
                            ...documentMetaCard(
                              card.tone === "red"
                                ? "#FFF1F2"
                                : card.tone === "green"
                                  ? "#F0FBF4"
                                  : "#F8FBFF"
                            ),
                            display: "grid",
                            alignContent: "start",
                            gap: 8,
                            border:
                              card.tone === "red"
                                ? "1px solid rgba(153,27,27,0.14)"
                                : card.tone === "green"
                                  ? "1px solid rgba(46,155,98,0.16)"
                                  : "1px solid rgba(11,99,209,0.14)",
                          }}
                        >
                          <div
                            style={{
                              display: "grid",
                              gridTemplateColumns: "30px minmax(0, 1fr)",
                              gap: 8,
                              alignItems: "center",
                              color:
                                card.tone === "red"
                                  ? "#991B1B"
                                  : card.tone === "green"
                                    ? "#166534"
                                    : "#0B3E78",
                            }}
                          >
                            {trustSlipIconBadge(
                              card.icon,
                              30,
                              card.tone === "red" ? "red" : card.tone === "green" ? "green" : "blue"
                            )}
                            <div style={{ fontSize: 13, fontWeight: 1000, lineHeight: 1.15 }}>
                              {card.title}
                            </div>
                          </div>
                          <div style={{ display: "grid", gap: 7 }}>
                            {card.rows.map(([icon, label, value]) => (
                              <div
                                key={`${card.title}-${label}-${value}`}
                                style={{
                                  display: "grid",
                                  gridTemplateColumns: "24px minmax(0, 1fr)",
                                  gap: 7,
                                  alignItems: "start",
                                }}
                              >
                                {trustSlipIconBadge(
                                  icon,
                                  24,
                                  card.tone === "red" ? "red" : card.tone === "green" ? "green" : "blue"
                                )}
                                <span style={{ minWidth: 0 }}>
                                  <span
                                    style={{
                                      display: "block",
                                      color: "#64748B",
                                      fontSize: 9.5,
                                      fontWeight: 1000,
                                      textTransform: "uppercase",
                                    }}
                                  >
                                    {label}
                                  </span>
                                  <span
                                    style={{
                                      display: "block",
                                      marginTop: 2,
                                      color: card.tone === "red" ? "#991B1B" : "#334155",
                                      fontSize: 12,
                                      fontWeight: 880,
                                      lineHeight: 1.28,
                                    }}
                                  >
                                    {value}
                                  </span>
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                ) : null}
              </div>
            </div>
          </section>
          <section
            style={{
              ...trustSlipPaperPanel("#FFFFFF"),
              ...trustSlipScrollClearance(isCompact),
              order: 9,
              gridColumn: "1 / -1",
              display: "grid",
            }}
          >
            <TrustPaperWatermark name="qr" color="#0B63D1" size={190} opacity={0.03} />
            <div style={trustSlipPanelContent()}>
            <div style={trustSlipPaperTitle(isCompact)}>
              Quick actions
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: isCompact ? "1fr" : "repeat(2, minmax(0, 1fr))",
                gap: isCompact ? 9 : 10,
                marginTop: 12,
              }}
            >
              <SecondaryButton
                onClick={copyTrustSlipSnapshot}
                fullWidth
                stableHeight={isCompact ? 52 : 50}
                debugId="trust-slip.paper.copy"
                style={trustSlipActionButtonStyle(isCompact)}
              >
                {trustSlipIconBadge("copy", isCompact ? 26 : 28, "navy")}
                Copy TrustSlip
              </SecondaryButton>
              <SecondaryButton
                onClick={() => {
                  if (hasUsableCurrentTrustSlipShare && verifyPath) {
                    navigateWithOrigin(navigate, verifyPath, location);
                    return;
                  }
                  if (trustSlipBlockedByPhone) {
                    showNotice(
                      "error",
                      "Verify your phone first so GSN can issue a public TrustSlip code and QR."
                    );
                    return;
                  }
                  showNotice(
                    "error",
                    "This TrustSlip needs a fresh public code before the verify page can open. Refresh the TrustSlip, then try again."
                  );
                }}
                fullWidth
                stableHeight={isCompact ? 52 : 50}
                debugId="trust-slip.paper.verify"
                style={trustSlipActionButtonStyle(isCompact)}
              >
                {trustSlipIconBadge("search", isCompact ? 26 : 28, "navy")}
                Verify public code
              </SecondaryButton>
            </div>
            </div>
          </section>

          <div style={{ order: 10, gridColumn: "1 / -1" }}>
            <TrustPaperSecurityFooter text="Human-first TrustSlip: clear identity, clear status, clear limits, clear verification." />
          </div>
            </div>
          </details>
        </section>
        )}
      </div>
    );
  }

  if (communityConfirmationFocus) {
    const focusedPrimaryLabel = trustSlipBlockedByPhone
      ? "Verify phone first"
      : trustSlipBlockedByCommunity
        ? "Choose community first"
        : !trustSlipCode
          ? "Prepare confirmation"
          : trustSlipNeedsSelectedCommunityRefresh
            ? "Prepare selected community"
            : !communityPulseAvailable
              ? "Confirmation not ready"
              : "Send confirmation request";
    const focusedPrimaryBusy =
      trustSlipSummaryLoading || refreshing || confirmationBusy;
    const focusedPrimaryDisabled =
      trustSlipSummaryLoading ||
      Boolean(trustSlipCode && !trustSlipNeedsSelectedCommunityRefresh && !communityPulseAvailable);
    const responderStepText =
      eligibleConfirmationResponderCount > 0
        ? "GSN will send this privately to " +
          eligibleConfirmationResponderCount +
          " eligible community responder" +
          (eligibleConfirmationResponderCount === 1 ? "." : "s.")
        : "GSN will use the eligible responders configured by this community.";

    return (
      <div
        ref={pageTopRef}
        data-gsn-community-confirmation-focus="true"
        style={{
          width: "100%",
          maxWidth: 760,
          margin: "0 auto",
          paddingBottom: isCompact ? 142 : 56,
          boxSizing: "border-box",
          display: "grid",
          gap: 14,
        }}
      >
        <PageTopNav
          sectionLabel="Community confirmation"
          title="Confirm Your Community"
          subtitle="Choose one community and send one clear request."
          homeTo={routes.dashboard}
          homeLabel="Dashboard"
          backTo={location.pathname}
          backLabel="TrustSlip"
        />

        {notice ? <div style={noticeCard(notice.tone)}>{notice.text}</div> : null}

        <section
          style={{
            ...pageCard("#FFFFFF"),
            padding: isCompact ? 18 : 26,
            border: "1px solid rgba(37,78,119,0.14)",
            overflow: "hidden",
            position: "relative",
          }}
        >
          <TrustPaperWatermark
            name="community"
            color="#0B63D1"
            size={180}
            opacity={0.035}
            style={{ top: 18, right: -42, bottom: "auto" }}
          />
          <div style={{ position: "relative", zIndex: 1 }}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: isCompact ? "56px minmax(0, 1fr)" : "68px minmax(0, 1fr)",
                gap: 14,
                alignItems: "center",
              }}
            >
              {trustSlipIconBadge("community", isCompact ? 48 : 58, "blue")}
              <div style={{ minWidth: 0 }}>
                <div style={{ ...sectionLabel(), color: "#0B63D1" }}>
                  Community confirmation
                </div>
                <h1
                  style={{
                    margin: "5px 0 0",
                    color: "#07172C",
                    fontSize: isCompact ? 26 : 34,
                    lineHeight: 1.08,
                    fontWeight: 1000,
                  }}
                >
                  Ask your community to confirm you
                </h1>
              </div>
            </div>
            <p
              style={{
                margin: "14px 0 0",
                color: "#526579",
                fontSize: isCompact ? 15 : 16,
                fontWeight: 800,
                lineHeight: 1.48,
              }}
            >
              GSN asks eligible members what they personally know. Their names,
              phone numbers, and private notes stay out of the public result.
            </p>

            <div style={{ marginTop: 18, display: "grid", gap: 10 }}>
              <div
                style={{
                  borderRadius: 18,
                  border: "1px solid rgba(37,78,119,0.14)",
                  background: "#F8FBFF",
                  padding: 14,
                  display: "grid",
                  gridTemplateColumns: "40px minmax(0, 1fr)",
                  gap: 12,
                  alignItems: "start",
                }}
              >
                <span
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 999,
                    display: "grid",
                    placeItems: "center",
                    background: "#F2C766",
                    color: "#07172C",
                    fontWeight: 1000,
                  }}
                >
                  1
                </span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ color: "#07172C", fontSize: 16, fontWeight: 1000 }}>
                    Choose your community
                  </div>
                  {verificationCommunityOptions.length > 1 ? (
                    <select
                      aria-label="Choose confirmation community"
                      value={selectedVerificationCommunityId}
                      onChange={(event) => {
                        trustSlipSetupControlsTouchedRef.current = true;
                        setVisibilityScope("community_specific");
                        setSelectedIssuingCommunityOptionId(event.target.value);
                      }}
                      style={{
                        width: "100%",
                        minHeight: 50,
                        marginTop: 9,
                        borderRadius: 14,
                        border: "1px solid rgba(37,78,119,0.2)",
                        background: "#FFFFFF",
                        color: "#07172C",
                        fontSize: 16,
                        fontWeight: 900,
                        padding: "0 38px 0 12px",
                      }}
                    >
                      {verificationCommunityOptions.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div
                      style={{
                        marginTop: 5,
                        color: "#526579",
                        fontSize: 14,
                        fontWeight: 850,
                        lineHeight: 1.4,
                      }}
                    >
                      {selectedVerificationCommunityName || "No active community selected"}
                    </div>
                  )}
                </div>
              </div>

              <div
                style={{
                  borderRadius: 18,
                  border: "1px solid rgba(37,78,119,0.14)",
                  background: "#FFFFFF",
                  padding: 14,
                  display: "grid",
                  gridTemplateColumns: "40px minmax(0, 1fr)",
                  gap: 12,
                  alignItems: "start",
                }}
              >
                <span
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 999,
                    display: "grid",
                    placeItems: "center",
                    background: "#EAF5FF",
                    color: "#0B63D1",
                    fontWeight: 1000,
                  }}
                >
                  2
                </span>
                <div>
                  <div style={{ color: "#07172C", fontSize: 16, fontWeight: 1000 }}>
                    Send one request
                  </div>
                  <div
                    style={{
                      marginTop: 5,
                      color: "#526579",
                      fontSize: 14,
                      fontWeight: 850,
                      lineHeight: 1.4,
                    }}
                  >
                    {responderStepText}
                  </div>
                </div>
              </div>

              <div
                style={{
                  borderRadius: 18,
                  border: "1px solid rgba(46,155,98,0.2)",
                  background: "#F2FBF5",
                  padding: 14,
                  display: "grid",
                  gridTemplateColumns: "40px minmax(0, 1fr)",
                  gap: 12,
                  alignItems: "start",
                }}
              >
                <span
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 999,
                    display: "grid",
                    placeItems: "center",
                    background: "#2E9B62",
                    color: "#FFFFFF",
                    fontWeight: 1000,
                  }}
                >
                  3
                </span>
                <div>
                  <div style={{ color: "#07172C", fontSize: 16, fontWeight: 1000 }}>
                    Follow the result
                  </div>
                  <div
                    style={{
                      marginTop: 5,
                      color: "#526579",
                      fontSize: 14,
                      fontWeight: 850,
                      lineHeight: 1.4,
                    }}
                  >
                    GSN opens the focused result page after the request is sent.
                  </div>
                </div>
              </div>
            </div>

            {focusedConfirmationBlocker ? (
              <div
                style={{
                  marginTop: 14,
                  borderRadius: 16,
                  border: "1px solid rgba(245,158,11,0.26)",
                  background: "#FFF8E6",
                  padding: 12,
                  color: "#7A4A00",
                  fontSize: 13,
                  fontWeight: 900,
                  lineHeight: 1.42,
                }}
              >
                {focusedConfirmationBlocker}
              </div>
            ) : null}

            <div style={{ marginTop: 16, display: "grid", gap: 10 }}>
              <PrimaryButton
                type="button"
                debugId="trust-slip.community-confirmation.focus.request"
                onClick={() => {
                  if (trustSlipBlockedByPhone) {
                    navigateWithOrigin(navigate, routes.identityPhone, location);
                    return;
                  }
                  if (trustSlipBlockedByCommunity) {
                    navigateWithOrigin(navigate, routes.communityHome, location);
                    return;
                  }
                  if (!trustSlipCode || trustSlipNeedsSelectedCommunityRefresh) {
                    void refreshTrustSlip();
                    return;
                  }
                  if (communityPulseAvailable) {
                    void requestCommunityPulse();
                  }
                }}
                busy={focusedPrimaryBusy}
                busyLabel={
                  confirmationBusy
                    ? "Sending..."
                    : trustSlipSummaryLoading
                      ? "Checking..."
                      : "Preparing..."
                }
                disabled={focusedPrimaryDisabled}
                fullWidth
                stableHeight={56}
                style={trustSlipPrimaryActionStyle(isCompact)}
              >
                {trustSlipIconBadge("community", 28, "blue")}
                {focusedPrimaryLabel}
              </PrimaryButton>
              <SecondaryButton
                type="button"
                onClick={() => navigate(location.pathname)}
                fullWidth
                stableHeight={52}
                debugId="trust-slip.community-confirmation.focus.back"
                style={trustSlipActionButtonStyle(isCompact)}
              >
                Back to TrustSlip
              </SecondaryButton>
            </div>

            <details
              data-gsn-community-confirmation-focus-details="true"
              style={{
                marginTop: 14,
                borderRadius: 16,
                border: "1px solid rgba(37,78,119,0.12)",
                background: "#F8FBFF",
                padding: "0 12px 12px",
              }}
            >
              <StableDisclosureSummary
                debugId="trust-slip.community-confirmation.focus.details"
                stableHeight={50}
                style={{
                  display: "grid",
                  gridTemplateColumns: "minmax(0, 1fr) auto",
                  gap: 10,
                  alignItems: "center",
                  color: "#07172C",
                  fontWeight: 1000,
                }}
              >
                <span>What this confirmation means</span>
                <span aria-hidden="true" style={{ color: "#0B63D1", fontSize: 20 }}>
                  +
                </span>
              </StableDisclosureSummary>
              <p
                style={{
                  margin: "4px 0 0",
                  color: "#526579",
                  fontSize: 13,
                  fontWeight: 820,
                  lineHeight: 1.48,
                }}
              >
                Community confirmation records personal responses from eligible
                members. It is evidence for judgement, not government identity
                verification, payment approval, a guarantee, or proof of future
                behaviour.
              </p>
            </details>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div
      ref={pageTopRef}
      style={{
        maxWidth: 1180,
        margin: "0 auto",
        paddingBottom: 40,
        display: "grid",
        gap: 18,
      }}
    >
      <style>{`
        @page { margin: 14mm; }
        @media print {
          body { background: #ffffff !important; }
          a[href]:after { content: "" !important; }
          button { display: none !important; }
          .print-trust-nav { display: none !important; }
          .print-trust-document,
          .print-trust-support {
            box-shadow: none !important;
            border: 1px solid rgba(148,163,184,0.34) !important;
            background: #ffffff !important;
            break-inside: avoid;
            page-break-inside: avoid;
          }
          .print-trust-document {
            color: #0b1f33 !important;
          }
          .print-trust-document * {
            color: inherit;
          }
          .print-trust-document .print-watermark {
            color: rgba(11,31,51,0.08) !important;
          }
        }
      `}</style>
      <div className="print-trust-nav">
        <PageTopNav
          sectionLabel="TrustSlip"
          title="TrustSlip"
          subtitle="Use TrustSlip to review the public evidence summary. Open TrustSlip Verify when you need to confirm the current public reading."
          homeTo={routes.dashboard}
          homeLabel="Dashboard"
          backTo={routes.dashboard}
        />
      </div>

      {notice ? <div style={noticeCard(notice.tone)}>{notice.text}</div> : null}

      <section
        className="print-trust-document"
        style={{
          ...pageCard(
            "linear-gradient(180deg, #08111F 0%, #0B1F33 52%, #102A43 100%)"
          ),
          ...documentFrameStyle(),
        }}
      >
        <div className="print-watermark" aria-hidden style={documentWatermarkStyle()}>
          GSN TrustSlip
        </div>
        <div
          style={{
            position: "relative",
            zIndex: 1,
            display: "grid",
            gridTemplateColumns: isCompact
              ? "1fr"
              : "minmax(0, 1.05fr) minmax(320px, 0.95fr)",
            gap: 16,
            alignItems: "start",
          }}
        >
          <div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <span style={badge(true)}>Portable evidence summary</span>
              <span style={badge(false)}>Portable verification summary</span>
            </div>

            <div style={sectionLabel()}>Portable trust verification</div>

            <div
              style={{
                marginTop: 10,
                color: "#F8FBFF",
                fontWeight: 900,
                fontSize: isCompact ? 28 : 34,
                lineHeight: 1.12,
              }}
            >
              {trustSlipCode
                ? "GSN TrustSlip"
                : "TrustSlip is still preparing"}
            </div>

            <div
              style={{
                marginTop: 12,
                ...helperText(),
                color: "#D7E3F1",
                maxWidth: 840,
              }}
            >
              A short public evidence paper you can share. It shows who this belongs
              to, what the current evidence says, and how to verify it.
            </div>

            <div
              style={{
                marginTop: 14,
                display: "flex",
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              <span style={badge(true)}>Holder: {holderName}</span>
              <span style={badge(false)}>GSN ID: {gmfnId}</span>
              <span style={badge(false)}>Community: {communityName}</span>
              <span style={badge(false)}>Community ID: {communityRef}</span>
              <span style={badge(merchantViewPhoneVerified)}>Phone {merchantViewPhoneVerified ? "verified" : "not shown"}</span>
              <span style={badge(Boolean(identityStatusLabel))}>
                Identity: {identityStatusLabel || "not fully shown"}
              </span>
            </div>

            <div style={{ marginTop: 10, ...helperText(), color: "#D7E3F1" }}>
              Profile image is not identity evidence. Community membership is shown;
              government ID and affordability are not certified by this TrustSlip.
            </div>

            <CardActionRow style={{ marginTop: 16 }}>
              {hasUsableCurrentTrustSlipShare ? (
                <StableCtaLink
                  to={verifyPath}
                  kind="primary"
                  stableHeight={isCompact ? 52 : 50}
                  fullWidth={isCompact}
                  minWidth={isCompact ? undefined : 190}
                  debugId="trust-slip.hero.open-verify"
                >
                  Open TrustSlip Verify
                </StableCtaLink>
              ) : (
                <PrimaryButton
                  type="button"
                  onClick={() => {
                    if (trustSlipBlockedByPhone) {
                      navigateWithOrigin(navigate, routes.identityPhone, location);
                      return;
                    }
                    if (trustSlipBlockedByCommunity) {
                      navigateWithOrigin(navigate, routes.communityHome, location);
                      return;
                    }
                    void refreshTrustSlip();
                  }}
                  busy={refreshing}
                  busyLabel={trustSlipHasSetupBlocker ? "Opening..." : "Refreshing..."}
                  stableHeight={isCompact ? 52 : 50}
                  fullWidth={isCompact}
                  minWidth={isCompact ? undefined : 190}
                  debugId="trust-slip.hero.prepare-verify"
                >
                  {trustSlipBlockedByPhone
                    ? "Verify phone"
                    : trustSlipBlockedByCommunity
                      ? "Open Community"
                      : "Refresh TrustSlip"}
                </PrimaryButton>
              )}

              <SecondaryButton
                onClick={() =>
                  void handleCopy(
                    trustSlipCode,
                    "TrustSlip code copied.",
                    "TrustSlip code is not ready yet."
                  )
                }
                stableHeight={isCompact ? 52 : 50}
                fullWidth={isCompact}
                minWidth={isCompact ? undefined : 176}
                debugId="trust-slip.copy-code"
              >
                Copy TrustSlip Code
              </SecondaryButton>

              <SecondaryButton
                onClick={() =>
                  void handleCopy(
                    verifyUrl,
                    "Verify link copied.",
                    "Verify link is not ready yet."
                  )
                }
                stableHeight={isCompact ? 52 : 50}
                fullWidth={isCompact}
                minWidth={isCompact ? undefined : 158}
                debugId="trust-slip.copy-verify-link"
              >
                Copy Verify Link
              </SecondaryButton>
            </CardActionRow>
          </div>

          <div
            style={{
              ...softCard("rgba(255,255,255,0.94)"),
              border: "1px solid rgba(148,163,184,0.16)",
            }}
          >
            <div style={sectionLabel()}>Current portable reading</div>

            <div
              style={{
                marginTop: 12,
                display: "grid",
                gridTemplateColumns: isCompact ? "1fr 1fr" : "repeat(3, minmax(0, 1fr))",
                gap: 10,
              }}
            >
              <div style={statTile()}>
                <div style={sectionLabel()}>Evidence reading</div>
                <div
                  style={{
                    marginTop: 8,
                    color: "#0B1F33",
                    fontWeight: 900,
                    fontSize: 18,
                    lineHeight: 1.25,
                  }}
                >
                  {merchantBandDisplay}
                </div>
                <div style={{ marginTop: 6, ...helperText(), fontSize: 12.5, lineHeight: 1.45 }}>
                  {merchantBandLabel}
                </div>
              </div>

              <div style={statTile()}>
                <div style={sectionLabel()}>Visible TrustSlip limit signal</div>
                <div
                  style={{
                    marginTop: 8,
                    color: "#0B1F33",
                    fontWeight: 900,
                    fontSize: 18,
                    lineHeight: 1.25,
                  }}
                >
                  {merchantTrustLimit} {merchantCurrency}
                </div>
                <div style={{ marginTop: 6, ...helperText(), fontSize: 12.5, lineHeight: 1.45 }}>
                  Not an approved loan amount or payment guarantee.
                </div>
              </div>

              <div style={statTile()}>
                <div style={sectionLabel()}>Cross-community consistency</div>
                <div
                  style={{
                    marginTop: 8,
                    color: "#0B1F33",
                    fontWeight: 900,
                    fontSize: 18,
                    lineHeight: 1.25,
                  }}
                >
                  {cciEvidenceStatusLabel}
                </div>
                <div style={{ marginTop: 6, ...helperText(), fontSize: 12.5, lineHeight: 1.45 }}>
                  Detailed evidence index is available only in authorised review.
                </div>
                <div style={{ marginTop: 6, ...helperText(), fontSize: 12.5, lineHeight: 1.45 }}>
                  This evidence reading is based on available records. It is not a character judgement, guarantee, approval, or payment instruction.
                </div>
              </div>
            </div>

            <div style={{ marginTop: 12, display: "grid", gap: 8 }}>
              <div style={documentMetaCard("#FFFFFF")}>
                <div style={sectionLabel()}>Evidence depth</div>
                <div style={{ marginTop: 6, ...helperText(), color: "#0B1F33" }}>
                  {evidenceDepthText}
                </div>
              </div>
              <div style={documentMetaCard("#FFF8E5")}>
                <div style={sectionLabel()}>Risk signal</div>
                <div style={{ marginTop: 6, ...helperText(), color: "#0B1F33" }}>
                  {riskSignalText}
                </div>
              </div>
            </div>

            <div style={{ marginTop: 12, ...helperText() }}>
              Status: {trustSlipPublicStatus} - Visibility:{" "}
              {merchantVisibility}
            </div>
            <div style={{ marginTop: 8, ...helperText() }}>
              {trustSlipStatusNote}
            </div>

            <div
              data-gsn-trustslip-holder-full-details={collapsed.summary ? "collapsed" : "open"}
              style={{
                marginTop: 14,
                borderRadius: 18,
                border: "1px solid rgba(11,31,51,0.10)",
                background: "#FFFFFF",
                padding: 12,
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
                <div style={{ minWidth: 0 }}>
                  <div style={sectionLabel()}>Full paper details</div>
                  <div style={{ marginTop: 5, ...helperText(), color: "#0B1F33" }}>
                    Open for the four-question answer, document references, secondary copy/print controls, and verification limits.
                  </div>
                </div>
                <SubtleButton
                  onClick={() => toggleSection("summary")}
                  stableHeight={isCompact ? 48 : 42}
                  style={collapseToggle()}
                  debugId="trust-slip.toggle-summary"
                >
                  {collapsed.summary ? "Open" : "Hide"}
                </SubtleButton>
              </div>

              {!collapsed.summary ? (
                <CardActionRow style={{ marginTop: 12 }}>
                  <SecondaryButton
                    onClick={() =>
                      void handleCopy(
                        gmfnIdValue,
                        "GSN ID copied.",
                        "GSN ID is not ready yet."
                      )
                    }
                    stableHeight={isCompact ? 52 : 50}
                    fullWidth={isCompact}
                    minWidth={isCompact ? undefined : 124}
                    debugId="trust-slip.copy-gmfn-id"
                  >
                    Copy GSN ID
                  </SecondaryButton>

                  <SubtleButton
                    onClick={() => {
                      if (typeof window !== "undefined" && typeof window.print === "function") {
                        window.print();
                        return;
                      }
                      showNotice(
                        "error",
                        "Print is not available in this browser. Use Copy snapshot or Copy verify link."
                      );
                    }}
                    stableHeight={isCompact ? 52 : 50}
                    fullWidth={isCompact}
                    minWidth={isCompact ? undefined : 136}
                    debugId="trust-slip.print"
                  >
                    Print TrustSlip
                  </SubtleButton>

                  <SubtleButton
                    onClick={copyTrustSlipSnapshot}
                    stableHeight={isCompact ? 52 : 50}
                    fullWidth={isCompact}
                    minWidth={isCompact ? undefined : 190}
                    debugId="trust-slip.copy-snapshot"
                  >
                    Copy TrustSlip snapshot
                  </SubtleButton>
                </CardActionRow>
              ) : null}
            </div>
            <div
              style={{
                display: collapsed.summary ? "none" : "block",
                marginTop: 14,
                borderRadius: 18,
                border: "1px solid rgba(11,31,51,0.10)",
                background: "#FFFFFF",
                padding: 14,
              }}
            >
              <div style={sectionLabel()}>Four-question answer</div>
              <div style={{ marginTop: 10, display: "grid", gap: 10 }}>
                {briefDecisionAnswers.map((item) => (
                  <div
                    key={item.label}
                    style={{
                      display: "grid",
                      gap: 4,
                      paddingBottom: 10,
                      borderBottom: "1px solid rgba(148,163,184,0.16)",
                    }}
                  >
                    <div style={{ color: "#0B1F33", fontWeight: 1000, fontSize: 14 }}>
                      {item.label}
                    </div>
                    <div style={{ ...helperText(), lineHeight: 1.55 }}>
                      {item.value}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div
              style={{
                marginTop: 12,
                display: collapsed.summary ? "none" : "grid",
                gridTemplateColumns: isCompact ? "1fr" : "repeat(2, minmax(0, 1fr))",
                gap: 10,
              }}
            >
              <div style={documentMetaCard("rgba(255,255,255,0.98)")}>
                <div style={sectionLabel()}>Document reference</div>
                <div style={{ marginTop: 8, ...helperText(), color: "#0B1F33" }}>
                  TrustSlip code: {trustSlipCode || "Not issued yet"}
                </div>
                <div style={{ marginTop: 6, ...helperText(), color: "#0B1F33" }}>
                  Verification code: {safeStr(summary?.verification_code || "Not stated")}
                </div>
              </div>

              <div style={documentMetaCard("rgba(248,251,255,0.98)")}>
                <div style={sectionLabel()}>Issue window</div>
                <div style={{ marginTop: 8, ...helperText(), color: "#0B1F33" }}>
                  Issued: {safeDateTime(summary?.issued_at) || "Not stated"}
                </div>
                <div style={{ marginTop: 6, ...helperText(), color: "#0B1F33" }}>
                  Expires: {safeDateTime(summary?.expires_at) || "Not stated"}
                </div>
                <div style={{ marginTop: 6, ...helperText(), color: "#0B1F33" }}>
                  Expiry policy: {safeStr(summary?.expiry_policy || "Not stated")}
                </div>
              </div>
            </div>

            <div
              style={{
                display: collapsed.summary ? "none" : "block",
                marginTop: 12,
                ...documentMetaCard("#F8FBFF"),
              }}
            >
              <div style={sectionLabel()}>What verification checks</div>
              <div style={{ marginTop: 6, ...helperText(), color: "#0B1F33" }}>
                Verification checks this TrustSlip code, holder reference, status,
                visibility, and issue window. It does not confirm government ID,
                affordability, available funds, debt-free status, future repayment,
                or merchant performance.
              </div>
            </div>
          </div>
        </div>

        <div style={documentFooterGrid(isCompact)}>
          <div>
            <div style={documentFooterLabel()}>Issue and expiry</div>
            <div style={{ marginTop: 6, ...helperText(), color: "#D7E3F1" }}>
              Issued: {safeDateTime(summary?.issued_at) || "Not stated"}
            </div>
            <div style={{ marginTop: 4, ...helperText(), color: "#D7E3F1" }}>
              Expires: {safeDateTime(summary?.expires_at) || "Not stated"}
            </div>
          </div>

          <div>
            <div style={documentFooterLabel()}>Verification control</div>
            <div style={{ marginTop: 6, ...helperText(), color: "#D7E3F1" }}>
              TrustSlip code: {trustSlipCode || "Not issued yet"}
            </div>
            <div style={{ marginTop: 4, ...helperText(), color: "#D7E3F1" }}>
              Verify path: {verifyUrl || "Not available yet"}
            </div>
          </div>

          <div>
            <div style={documentFooterLabel()}>Institutional notice</div>
            <div style={{ marginTop: 6, ...helperText(), color: "#D7E3F1" }}>
              Evidence only. Not a bank guarantee. Not auto-debit. Not approval
              for credit, goods, release, work, or referral by itself.
            </div>
            <div style={{ marginTop: 4, ...helperText(), color: "#AFC4D9" }}>
              {disclaimer}
            </div>
          </div>
        </div>
      </section>

      <section style={disclosureShell()}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <div>
            <div style={sectionLabel()}>Reader explanation</div>
            <div style={{ marginTop: 6, ...helperText() }}>
              This explains the TrustSlip in ordinary language. Keep it closed when you only need the document and verify link.
            </div>
          </div>
          <SubtleButton
            onClick={() => toggleSection("reader")}
            stableHeight={isCompact ? 48 : 42}
            style={collapseToggle()}
            debugId="trust-slip.toggle-reader"
          >
            {collapsed.reader ? "Open" : "Hide"}
          </SubtleButton>
        </div>

        {!collapsed.reader ? (
          <div style={disclosureBody()}>
            <TrustSlipReaderBlock
              compact={isCompact}
              holderName={holderName}
              gmfnId={gmfnId}
              profileImageUrl={profileImageUrl}
              communityName={communityName}
              communityGlobalId={communityRef}
              holderRole={holderRole}
              activeMemberCount={activeMemberCount}
              activeCommunityCount={activeCommunityCount}
              memberWitnessCount={memberWitnessCount}
              membershipStrengthLabel={membershipStrengthLabel}
              membershipRenewalStatusLabel={membershipRenewalStatusLabel}
              membershipValidUntil={membershipValidUntil}
              nextWitnessRenewalAt={nextWitnessRenewalAt}
              nextWitnessRenewalStatusLabel={nextWitnessRenewalStatusLabel}
              membershipCurrentnessLabel={membershipCurrentnessLabel}
              membershipCurrentnessScope={membershipCurrentnessScope}
              memberCredentialPath={memberCredentialPath}
              communityActivityCount={communityActivityCount}
              communityActivityLatestAt={communityActivityLatestAt}
              communityActivityCategories={communityActivityCategories}
              communityActivityLabel={communityActivityLabel}
              sponsorCount={summary?.sponsor_count ?? summary?.merchant_summary?.sponsor_count}
              phoneVerified={merchantViewPhoneVerified}
              identityStatusLabel={identityStatusLabel}
              cciScore={cciScore}
              cciBand={cciBand}
              cciMeaning={cciMeaning}
              trustLimit={merchantTrustLimit}
              currency={merchantCurrency}
              readerVerdict={readerVerdict}
              questions={fourDecisionQuestions}
              decisionRead={supplierReleaseDecisionRead}
            />
          </div>
        ) : null}
      </section>

      <section style={disclosureShell()}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <div>
            <div style={sectionLabel()}>Help using this TrustSlip</div>
            <div style={{ marginTop: 6, ...helperText() }}>
              Use this when you need to share, explain, or verify the TrustSlip without opening the fuller Trust Passport.
            </div>
          </div>
          <SubtleButton
            onClick={() => toggleSection("nextActions")}
            stableHeight={isCompact ? 48 : 42}
            style={collapseToggle()}
            debugId="trust-slip.toggle-help"
          >
            {collapsed.nextActions ? "Open" : "Hide"}
          </SubtleButton>
        </div>
        {!collapsed.nextActions ? (
          <div style={disclosureBody()}>
            <ExplainToggle
              label="What this screen does"
              what="TrustSlip is the portable public evidence summary for your current evidence state."
              why="It keeps the public-facing evidence summary, code, expiry window, and verification link together in one shareable place."
              next="Start with the main TrustSlip paper, then use TrustSlip Verify when you need to confirm the current public reading."
              tone="blue"
            />
            <NextActionGuide
              storageKey="gmfn.trustSlip.nextActionGuide.v1"
              compact={isCompact}
              items={guideItems}
              intro="Say what you need next in simple words, like verify this code, explain the evidence summary, or open the identity side behind the same document."
              onSelect={handleGuideSelect}
            />
            <TrustDocumentActionGuide content={actionGuide} compact={isCompact} />
            <TrustDocumentFamilyMap
              compact={isCompact}
              items={trustDocumentFamilyItems}
              title="How TrustSlip fits into the wider trust-document family"
              intro="TrustSlip is the portable summary layer. Use this map when you need to separate the fuller Trust Passport evidence record from the shorter outward-facing document and the public verification check that shows whether it is still current."
            />
            <TrustDocumentUseCases
              compact={isCompact}
              items={trustDocumentUseCases}
              title="Which evidence question should stay in TrustSlip?"
              intro="Stay here when the task is carrying a concise outward-facing record. Move outward to public verification for current validity, or back inward to Trust Passport and Identity & Integrity when the fuller evidence record matters."
            />
          </div>
        ) : null}
      </section>

      <section
        id="merchant-verify-portal"
        className="print-trust-support"
        style={pageCard("#FFFFFF")}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <div>
            <div style={sectionLabel()}>Merchant verification</div>
            <div style={{ marginTop: 8, ...helperText() }}>
              Use this when someone outside GSN needs to check whether this TrustSlip is current enough to review before they rely on it.
              Merchant verification is evidence for judgement only; it is not release approval for goods, credit, or money.
            </div>
          </div>

          <SubtleButton
            onClick={() => toggleSection("merchantVerify")}
            stableHeight={isCompact ? 48 : 42}
            style={collapseToggle()}
            debugId="trust-slip.toggle-merchant-verify"
          >
            {collapsed.merchantVerify ? "Open" : "Hide"}
          </SubtleButton>
        </div>

        {!collapsed.merchantVerify ? (
          <div
            style={{
              marginTop: 14,
              display: "grid",
              gridTemplateColumns: isCompact ? "1fr" : "170px minmax(0, 1fr)",
              gap: 16,
              alignItems: "center",
            }}
          >
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 8,
              }}
            >
              {qrValue ? (
                <TrustSlipQrCode value={qrValue} size={128} />
              ) : (
                <div
                  style={{
                    width: 144,
                    height: 144,
                    borderRadius: 14,
                    border: "1px solid rgba(11,31,51,0.10)",
                    background: "#F8FBFF",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#64748B",
                    fontSize: 13,
                    textAlign: "center",
                    padding: 12,
                  }}
                >
                  QR code appears here when TrustSlip is ready
                </div>
              )}

              <div
                style={{
                  fontSize: 12,
                  color: "#64748B",
                  fontWeight: 700,
                  textAlign: "center",
                }}
              >
                Scan to verify
                <div style={{ marginTop: 6, color: "#94A3B8", fontWeight: 800 }}>
                  Verification record
                </div>
              </div>
            </div>

            <div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <span style={badge(merchantVerifyActive)}>
                  {merchantVerifyActive ? "Merchant Verify active" : "Merchant Verify inactive"}
                </span>
                <span style={badge(false)}>
                  {merchantVerifyRequired ? "Subscription required" : "Subscription satisfied"}
                </span>
              </div>

              <div
                style={{
                  marginTop: 12,
                  color: "#0B1F33",
                  fontWeight: 900,
                  fontSize: 18,
                  lineHeight: 1.3,
                }}
              >
                Open or share the verify page
              </div>

              <div style={{ marginTop: 10, ...helperText() }}>
                {merchantVerifyDetail}
              </div>

              <div style={{ marginTop: 10, ...helperText() }}>
                Unlock result:{" "}
                {merchantVerifyActive
                  ? "Outside merchants can use this verification page as current evidence."
                  : merchantVerifyRequired
                    ? "Outside merchants cannot use this verification page until Merchant Verify is active."
                    : "This verification page is not active for outside merchants yet."}
              </div>

              <div style={{ marginTop: 10, ...helperText() }}>
                {merchantViewVerified ? "Merchant view checked." : "Merchant view not checked yet."}{" "}
                {merchantViewActive ? "Merchant view active." : "Merchant view not active yet."}{" "}
                {merchantViewPhoneVerified ? "Phone verified." : "Phone not verified or not shown."}
              </div>

              <div
                style={{
                  marginTop: 12,
                  display: "flex",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                <span style={badge(true)}>
                  Code: {trustSlipCode || "Not issued yet"}
                </span>
                <span style={badge(false)}>
                  Visibility: {merchantVisibility}
                </span>
                <span style={badge(false)}>
                  Status: {trustSlipPublicStatus}
                </span>
              </div>

              <div style={{ marginTop: 12, display: "grid", gap: 6 }}>
                <div style={helperText()}>
                  Verify link: {verifyUrl || "Not available yet"}
                </div>
                <div style={helperText()}>
                  Expires: {safeStr(summary?.expires_at) ? safeDateTime(summary?.expires_at) : "No expiry stated"}
                </div>
              </div>

              <div
                style={{
                  marginTop: 14,
                  borderRadius: 18,
                  border: "1px solid rgba(214,226,239,0.9)",
                  background: "#F8FBFF",
                  padding: 14,
                }}
              >
                <div style={sectionLabel()}>Signed merchant release desk</div>
                <div style={{ marginTop: 7, ...helperText() }}>
                  Create this link when a merchant needs to check the signed rail and record release evidence.
                  The public desk now records only the minimum trade packet: item, invoice, final WhatsApp
                  evidence note, courier handoff, expected delivery, and payment schedule. The record is
                  still not escrow, payout approval, bank confirmation, or delivery guarantee.
                </div>
                {merchantRailLink ? (
                  <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <span style={badge(true)}>
                      Link ID: {merchantRailLink.verification_link_id}
                    </span>
                    <span style={badge(false)}>
                      Pack ID: {merchantRailLink.pack_id || "Not shown"}
                    </span>
                    <span style={badge(false)}>
                      Expires in {merchantRailLink.ttl_hours}h
                    </span>
                  </div>
                ) : null}
                <CardActionRow style={{ marginTop: 12 }}>
                  <PrimaryButton
                    onClick={() => void createMerchantRailLink()}
                    busy={merchantRailBusy}
                    busyLabel="Creating..."
                    stableHeight={isCompact ? 52 : 50}
                    fullWidth={isCompact}
                    minWidth={isCompact ? undefined : 190}
                    debugId="trust-slip.merchant-release.create"
                  >
                    Create merchant desk
                  </PrimaryButton>
                  <SecondaryButton
                    onClick={() =>
                      void handleCopy(
                        merchantRailReleaseUrl,
                        "Merchant release desk copied.",
                        "Create the merchant desk first."
                      )
                    }
                    stableHeight={isCompact ? 52 : 50}
                    fullWidth={isCompact}
                    minWidth={isCompact ? undefined : 190}
                    debugId="trust-slip.merchant-release.copy"
                  >
                    Copy merchant desk
                  </SecondaryButton>
                  {merchantRailReleasePath ? (
                    <StableCtaLink
                      to={merchantRailReleasePath}
                      target="_blank"
                      rel="noreferrer"
                      kind="soft"
                      stableHeight={isCompact ? 52 : 50}
                      fullWidth={isCompact}
                      minWidth={isCompact ? undefined : 176}
                      debugId="trust-slip.merchant-release.open"
                    >
                      Open desk
                    </StableCtaLink>
                  ) : null}
                </CardActionRow>
              </div>

              <CardActionRow style={{ marginTop: 14 }}>
                {hasUsableCurrentTrustSlipShare ? (
                  <StableCtaLink
                    to={verifyPath}
                    kind="primary"
                    stableHeight={isCompact ? 52 : 50}
                    fullWidth={isCompact}
                    minWidth={isCompact ? undefined : 190}
                    debugId="trust-slip.open-verify"
                  >
                    Open TrustSlip Verify
                  </StableCtaLink>
                ) : (
                  <SecondaryButton
                    type="button"
                    onClick={() => {
                      showNotice(
                        "error",
                        "This TrustSlip needs a fresh public code before outside verification can open. Refresh the TrustSlip, then try again."
                      );
                    }}
                    stableHeight={isCompact ? 52 : 50}
                    fullWidth={isCompact}
                    minWidth={isCompact ? undefined : 160}
                    debugId="trust-slip.open-verify"
                  >
                    Prepare verify link
                  </SecondaryButton>
                )}

                <SecondaryButton
                  onClick={() =>
                    void handleCopy(
                      verifyUrl,
                      "Verify link copied.",
                      "Verify link is not ready yet."
                    )
                  }
                  stableHeight={isCompact ? 52 : 50}
                  fullWidth={isCompact}
                  minWidth={isCompact ? undefined : 168}
                  debugId="trust-slip.copy-verify-link-merchant"
                >
                  Copy Verify Link
                </SecondaryButton>

                {hasUsableCurrentTrustSlipShare ? (
                  <StableCtaLink
                    to={verifyPath}
                    target="_blank"
                    rel="noreferrer"
                    kind="soft"
                    stableHeight={isCompact ? 52 : 50}
                    fullWidth={isCompact}
                    minWidth={isCompact ? undefined : 176}
                    debugId="trust-slip.open-merchant-verify"
                  >
                    Open Public Verify
                  </StableCtaLink>
                ) : null}
              </CardActionRow>
            </div>
          </div>
        ) : null}
      </section>

      <section style={pageCard("#FFFFFF")}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <div>
            <div style={sectionLabel()}>Evidence and exposure context</div>
            <div style={{ marginTop: 8, ...helperText() }}>
              Capacity and exposure indicators appear here.
            </div>
          </div>

          <SubtleButton
            onClick={() => toggleSection("evidence")}
            stableHeight={isCompact ? 48 : 42}
            style={collapseToggle()}
            debugId="trust-slip.toggle-evidence"
          >
            {collapsed.evidence ? "Open" : "Hide"}
          </SubtleButton>
        </div>

        {!collapsed.evidence ? (
          <div
            style={{
              marginTop: 14,
              display: "grid",
              gridTemplateColumns: isCompact ? "1fr" : "repeat(2, minmax(0, 1fr))",
              gap: 12,
            }}
          >
            <div style={innerCard("#F8FBFF")}>
              <div
                style={{
                  color: "#0B1F33",
                  fontWeight: 900,
                  fontSize: 15,
                }}
              >
                Capacity context
              </div>

              <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                <div style={helperText()}>
                  Available support capacity: {firstTruthy(capacityContext?.available_guarantee_capacity, "Not provided")}
                </div>
                <div style={helperText()}>
                  Current support commitments: {firstTruthy(capacityContext?.current_locked_guarantees, "Not provided")}
                </div>
                <div style={helperText()}>
                  Support pressure reading: {firstTruthy(capacityContext?.overexposure_ratio, "Not provided")}
                </div>
                <div style={helperText()}>
                  Risk level: {safeStr(capacityContext?.risk_level || "unknown")}
                </div>
                <div style={helperText()}>
                  Reasons: {capacityReasons.length ? capacityReasons.join(", ") : "Not provided"}
                </div>
              </div>
            </div>

            <div style={innerCard("#FFFFFF")}>
              <div
                style={{
                  color: "#0B1F33",
                  fontWeight: 900,
                  fontSize: 15,
                }}
              >
                Network signal
              </div>

              <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                <div style={helperText()}>
                  Graph evidence: {publicEvidenceStatusLabel(summary?.graph_score)}
                </div>
                <div style={helperText()}>
                  Active community count: {countOrNotProvided(summary?.active_clan_count)}
                </div>
                <div style={helperText()}>
                  Sponsor count: {countOrNotProvided(summary?.sponsor_count)}
                </div>
                <div style={helperText()}>
                  Counterparties: {countOrNotProvided(summary?.unique_counterparties)}
                </div>
              </div>
            </div>

            <div style={innerCard("#F8FBFF")}>
              <div
                style={{
                  color: "#0B1F33",
                  fontWeight: 900,
                  fontSize: 15,
                }}
              >
                Recent trust context
              </div>

              <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                <div style={helperText()}>
                  Issued: {safeDateTime(summary?.issued_at) || "Not stated"}
                </div>
                <div style={helperText()}>
                  Expires: {safeDateTime(summary?.expires_at) || "Not stated"}
                </div>
                <div style={helperText()}>
                  Last release: {safeDateTime(summary?.last_release_at) || "Not stated"}
                </div>
                <div style={helperText()}>
                  Last full repayment: {safeDateTime(summary?.last_full_repayment_at) || "Not stated"}
                </div>
                <div style={helperText()}>
                  Days since full repayment: {safeStr(summary?.days_since_last_full_repayment ?? "Not stated")}
                </div>
              </div>
            </div>

            <div style={innerCard("#FFFFFF")}>
              <div
                style={{
                  color: "#0B1F33",
                  fontWeight: 900,
                  fontSize: 15,
                }}
              >
                Decision cautions
              </div>

              <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                <div style={helperText()}>
                  Readiness: {safeStr(readinessContext?.recommendation || "Not stated")}
                </div>
                <div style={helperText()}>
                  Readiness evidence: {publicEvidenceStatusLabel(readinessContext?.readiness_score)}
                </div>
                <div style={helperText()}>
                  Risk flags: {riskSignalText}
                </div>
                <div style={helperText()}>
                  Readiness reasons: {readinessReasons.length ? readinessReasons.join(", ") : "Not provided"}
                </div>
              </div>
            </div>

            <div style={innerCard("#F8FBFF")}>
              <div
                style={{
                  color: "#0B1F33",
                  fontWeight: 900,
                  fontSize: 15,
                }}
              >
                Contribution discipline
              </div>

              <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                <div style={helperText()}>
                  Expected: {countText(contributionDiscipline?.expected_count)}
                </div>
                <div style={helperText()}>
                  Completed: {countText(contributionDiscipline?.confirmed_count)}
                </div>
                <div style={helperText()}>
                  Part paid: {countText(contributionDiscipline?.partial_count)}
                </div>
                <div style={helperText()}>
                  Still open: {countText(contributionDiscipline?.outstanding_count)}
                </div>
                <div style={helperText()}>
                  Expired/defaulted: {countText(contributionDiscipline?.expired_or_defaulted_count)}
                </div>
              </div>
            </div>

            <div style={innerCard("#FFFFFF")}>
              <div
                style={{
                  color: "#0B1F33",
                  fontWeight: 900,
                  fontSize: 15,
                }}
              >
                Repayment discipline
              </div>

              <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                <div style={helperText()}>
                  Expected: {countText(repaymentDiscipline?.expected_count)}
                </div>
                <div style={helperText()}>
                  Completed: {countText(repaymentDiscipline?.confirmed_count)}
                </div>
                <div style={helperText()}>
                  Part paid: {countText(repaymentDiscipline?.partial_count)}
                </div>
                <div style={helperText()}>
                  Still open: {countText(repaymentDiscipline?.outstanding_count)}
                </div>
                <div style={helperText()}>
                  Expired/defaulted: {countText(repaymentDiscipline?.expired_or_defaulted_count)}
                </div>
              </div>
            </div>

            <div style={innerCard("#FFFFFF")}>
              <div
                style={{
                  color: "#0B1F33",
                  fontWeight: 900,
                  fontSize: 15,
                }}
              >
                Personal commitment
              </div>

              <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                <div style={helperText()}>
                  Commitments recorded: {countText(personalCommitmentDiscipline?.distinct_commitment_count)}
                </div>
                <div style={helperText()}>
                  Check-ins: {countText(personalCommitmentDiscipline?.checkin_count)}
                </div>
                <div style={helperText()}>
                  Milestones: {countText(personalCommitmentDiscipline?.milestone_count)}
                </div>
                <div style={helperText()}>
                  Completed: {countText(personalCommitmentDiscipline?.completed_count)}
                </div>
                <div style={helperText()}>
                  Missed/replanned: {countText(personalCommitmentDiscipline?.missed_reported_count)}
                </div>
              </div>
            </div>

            <div style={innerCard("#F8FBFF")}>
              <div
                style={{
                  color: "#0B1F33",
                  fontWeight: 900,
                  fontSize: 15,
                }}
              >
                Human reading
              </div>

              <div style={{ marginTop: 10, ...helperText() }}>
                {commitmentPlainLanguage ||
                  personalCommitmentPlainLanguage ||
                  "Recorded contribution or repayment expectations are not shown yet. Ask for more evidence before taking a bigger risk."}
              </div>
              <div style={{ marginTop: 8, ...helperText() }}>
                Personal commitments show member-recorded discipline. Expected payments show contribution or repayment evidence.
              </div>
              {personalCommitmentPlainLanguage && commitmentPlainLanguage ? (
                <div style={{ marginTop: 8, ...helperText() }}>
                  Additional personal commitment signal: {personalCommitmentPlainLanguage}
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>

      <section style={pageCard("#FFFFFF")}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <div>
            <div style={sectionLabel()}>Institutional notes</div>
            <div style={{ marginTop: 8, ...helperText() }}>
              Keep the disclaimers and related trust pages clearly visible.
            </div>
          </div>

          <SubtleButton
            onClick={() => toggleSection("notes")}
            stableHeight={isCompact ? 48 : 42}
            style={collapseToggle()}
            debugId="trust-slip.toggle-notes"
          >
            {collapsed.notes ? "Open" : "Hide"}
          </SubtleButton>
        </div>

        {!collapsed.notes ? (
          <div
            style={{
              marginTop: 14,
              display: "grid",
              gridTemplateColumns: isCompact ? "1fr" : "1fr 1fr 1fr",
              gap: 12,
            }}
          >
            <div style={innerCard("#F8FBFF")}>
              <div
                style={{
                  color: "#0B1F33",
                  fontWeight: 900,
                  fontSize: 15,
                }}
              >
                Institutional note
              </div>
              <div style={{ marginTop: 8, ...helperText() }}>
                {disclaimer}
              </div>
              <div style={{ marginTop: 8, ...helperText() }}>
                This is not a bank guarantee.
              </div>
              <div style={{ marginTop: 8, ...helperText() }}>
                No automatic debit is connected.
              </div>
            </div>

            <div style={innerCard("#FFFFFF")}>
              <div
                style={{
                  color: "#0B1F33",
                  fontWeight: 900,
                  fontSize: 15,
                }}
              >
                Trust Passport
              </div>
              <div style={{ marginTop: 8, ...helperText() }}>
                Trust Passport explains the fuller evidence record. TrustSlip shows the current portable state.
              </div>

              <div style={{ marginTop: 12 }}>
                <StableCtaLink
                  to={routes.trust}
                  stableHeight={isCompact ? 52 : 48}
                  fullWidth={isCompact}
                  minWidth={isCompact ? undefined : 172}
                  debugId="trust-slip.open-trust"
                >
                  Open Trust Passport
                </StableCtaLink>
              </div>
            </div>

            <div style={innerCard("#F8FBFF")}>
              <div
                style={{
                  color: "#0B1F33",
                  fontWeight: 900,
                  fontSize: 15,
                }}
              >
                Executive summary PDF
              </div>
              <div style={{ marginTop: 8, ...helperText() }}>
                Keep the executive summary visible here so reviewers can open the current institutional summary when needed.
              </div>

              <div
                style={{
                  marginTop: 12,
                  display: "flex",
                  gap: 10,
                  flexWrap: "wrap",
                }}
              >
                <StableCtaLink
                  to={GSN_EXEC_SUMMARY_URL}
                  target="_blank"
                  rel="noreferrer"
                  stableHeight={isCompact ? 52 : 48}
                  fullWidth={isCompact}
                  minWidth={isCompact ? undefined : 214}
                  debugId="trust-slip.open-executive-summary"
                >
                  Open Executive Summary
                </StableCtaLink>

                <StableCtaLink
                  to={routes.guide}
                  kind="soft"
                  stableHeight={isCompact ? 52 : 48}
                  fullWidth={isCompact}
                  minWidth={isCompact ? undefined : 126}
                  debugId="trust-slip.open-guide"
                >
                  Open Guide
                </StableCtaLink>
              </div>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
