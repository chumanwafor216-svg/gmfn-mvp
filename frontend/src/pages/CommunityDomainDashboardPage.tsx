import React, {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { QRCodeSVG } from "qrcode.react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import CommunityNoticeModal from "../components/CommunityNoticeModal";
import PageTopNav from "../components/PageTopNav";
import { GsnRealisticIcon, type Gsn3DIconKey } from "../components/GsnRealisticIcon";
import { StableButton } from "../components/StableButton";
import {
  acknowledgeCommunityDomainNotice,
  applyCommunityDomainActionReview,
  bulkOpenCommunityDomainSchoolFeeExpectedPayments,
  attemptCommunityDomainOutcomeConfirmationProviderSend,
  cancelCommunityDomainActionReview,
  checkCommunityDomainAvailability,
  correctCommunityDomainOutcomeConfirmationDeliveryReceipt,
  createClan,
  createCommunityDomainOutcomeConfirmationLink,
  createCommunityDomainNotice,
  createCommunityDomainResponseChannel,
  createCommunityDomainAttendanceSession,
  createCommunityDomainAttendanceParentNotificationLog,
  createCommunityDomainCollectionInstruction,
  createCommunityDomainPaymentInstruction,
  createCommunityDomainPackageQuote,
  createCommunityDomainSchoolFeeExpectedPayment,
  createCommunityDomainSchoolFeePaymentProofLog,
  createCommunityDomainSchoolGuardianContact,
  deactivateCommunityDomainMember,
  decideCommunityDomainActionReview,
  delegateCommunityDomainSetupEditor,
  getAccessToken,
  getCommunityDomainActivityGroupReadiness,
  getCommunityDomainActivityMap,
  getCommunityDomainAppealReadiness,
  getCommunityDomainCapacityPlan,
  getCommunityDomainComplianceMap,
  getCommunityDomainConfigurationMap,
  getCommunityDomainActionReviewLineage,
  getCommunityDomainDashboard,
  getCommunityDomainDelegationMap,
  getCommunityDomainEconomicParticipation,
  getCommunityDomainEvidenceRecordReadiness,
  getCommunityDomainEvidenceReleaseReadiness,
  getCommunityDomainAffiliationReadiness,
  getCommunityDomainGovernanceCoverage,
  getCommunityDomainInstitutionalProfile,
  getCommunityDomainMemberVerificationMap,
  getCommunityDomainMemberPlacementSummary,
  getCommunityDomainModuleScopeReadiness,
  getCommunityDomainNodeActivityMap,
  getCommunityDomainNodeAnalyticsMap,
  getCommunityDomainNodeAutonomyMap,
  getCommunityDomainNodeCommunicationMap,
  getCommunityDomainNodeDomainBoundaryMap,
  getCommunityDomainNodeEconomicMap,
  getCommunityDomainNodeEvidenceAuthorityMap,
  getCommunityDomainNodeParticipationMap,
  getCommunityDomainNodePaidActivityMap,
  getCommunityDomainNodePrivacyMap,
  getCommunityDomainNodeScheduledActivityMap,
  getCommunityDomainNodeServiceMap,
  getCommunityDomainNodeTrustMap,
  getCommunityDomainNodeVaultMap,
  getCommunityDomainNetworkExchangeMap,
  getCommunityDomainNetworkPresence,
  getCommunityDomainNotificationScopeReadiness,
  getCommunityDomainActivityCatalogue,
  getCommunityDomainPeriodSummary,
  getCommunityDomainReadiness,
  getCommunityDomainRecordPrivacyMap,
  getCommunityDomainReviewerQueue,
  getCommunityDomainRolloutPlan,
  getCommunityDomainSetupPlan,
  getCommunityDomainSetupEvidence,
  getCommunityDomainSocialBridge,
  getCommunityDomainSponsorSummary,
  downloadCommunityDomainValueReportPdf,
  getCommunityDomainTrustRelayReadiness,
  getCommunityDomainTrustMobility,
  getCommunityDomainSubscriptionLifecycle,
  setSelectedClanId,
  listExpectedPayments,
  listCommunityDomainBeneficiaryOutcomes,
  listCommunityDomainPolicies,
  listCommunityDomainServiceSettings,
  listCommunityDomainActionReviews,
  listCommunityDomainActivities,
  listCommunityDomainActivityFollowUps,
  lockCommunityDomainGovernancePackage,
  listCommunityDomainAttendanceSessions,
  listCommunityDomainCollectionInstructions,
  listCommunityDomainResponseChannels,
  listCommunityDomainSchoolFeeExpectedPayments,
  listCommunityDomainSchoolGuardianContacts,
  listCommunityDomainMembers,
  listCommunityDomainNodeTree,
  listCommunityDomainNotices,
  listCommunityDomainOutcomeCorrectionReviews,
  listMyClans,
  listMyCommunityDomainMembershipRequests,
  listMyCommunityDomains,
  requestCommunityDomainMembership,
  recordCommunityDomainActivity,
  recordAdminCommunityDomainAttendanceCheckin,
  recordAdminCommunityDomainAttendanceCardCheckin,
  recordCommunityDomainBeneficiaryOutcome,
  recordCommunityDomainOutcomeConfirmationDeliveryReceipt,
  recordCommunityDomainOutcomeContactConsent,
  reviewCommunityDomainOutcomeCorrection,
  reviseCommunityDomainActionReview,
  selectClan,
  submitCommunityDomainSetupEvidence,
  updateCommunityDomainMemberStatus,
  updateCommunityDomainProfile,
  upsertCommunityDomainPolicy,
  withdrawCommunityDomainOutcomeContactConsent,
} from "../lib/api";
import { APP_ROUTES, routeWithCommunity } from "../lib/appRoutes";
import {
  communityPayInReady,
  getCommunityPayInSettlement,
  saveCommunityPayInSettlement,
  type CommunityMoneySettlement,
} from "../lib/communityMoney";
import { humanStatus } from "./communityDomainDashboard/statusLanguage";
import type { RealLifeRecordPanelData } from "./communityDomainDashboard/RealLifeRecordPanel";
import type {
  CommunityDomainNoticeItem,
  SetupNoticeTaskKey,
  SetupOverviewTaskKey,
} from "./communityDomainDashboard/SetupOverviewPanel";
import type { MemberDetailKey } from "./communityDomainDashboard/MemberFocusPanel";
import type { ServiceDetailKey } from "./communityDomainDashboard/ServiceFocusPanel";
import type { StructureDetailKey } from "./communityDomainDashboard/StructureFocusPanel";
import type {
  CommunityValueReportAudienceKey,
  CommunityValueReportPeriodKey,
  DirectorSummaryTaskKey,
  GovernanceTaskKey,
  SponsorSummaryTaskKey,
} from "./communityDomainDashboard/GovernanceFocusPanel";
import type {
  BillingAccountTaskKey,
  BillingPaymentTaskKey,
  BillingQuoteSurface,
  BillingTaskKey,
  DomainPaymentIntentSurface,
  DomainPaymentSettlementSurface,
  DomainPaymentSurface,
} from "./communityDomainDashboard/BillingTaskPanelsTypes";

const CommunityDomainSetupOverviewPanel = lazy(
  () => import("./communityDomainDashboard/SetupOverviewPanel")
);
const CommunityDomainMemberFocusPanel = lazy(
  () => import("./communityDomainDashboard/MemberFocusPanel")
);
const CommunityDomainStructureFocusPanel = lazy(
  () => import("./communityDomainDashboard/StructureFocusPanel")
);
const CommunityDomainServiceFocusPanel = lazy(
  () => import("./communityDomainDashboard/ServiceFocusPanel")
);
const CommunityDomainGovernanceFocusPanel = lazy(
  () => import("./communityDomainDashboard/GovernanceFocusPanel")
);
const CommunityDomainBillingFocusPanel = lazy(
  () => import("./communityDomainDashboard/BillingFocusPanel")
);
const CommunityDomainIdentityReadinessPanels = lazy(
  () => import("./communityDomainDashboard/IdentityReadinessPanels")
);
const CommunityDomainSelectorPanel = lazy(
  () => import("./communityDomainDashboard/DomainSelectorPanel")
);
const CommunityDomainDashboardRecoveryPanel = lazy(
  () => import("./communityDomainDashboard/DashboardRecoveryPanel")
);
const CommunityDomainLaneSelectorPanel = lazy(
  () => import("./communityDomainDashboard/LaneSelectorPanel")
);
const CommunityDomainOperatingSummaryPanel = lazy(
  () => import("./communityDomainDashboard/OperatingSummaryPanel")
);

type DomainLane = {
  lane_key?: string;
  label?: string;
  status?: string;
  count?: number;
};

type DomainCommandGroupKey = "institution" | "people" | "community" | "advanced";
type MemberRosterTaskKey = "summary" | "members";
type OperatingSummaryTaskKey = "next_action" | "status" | "allowance" | "permissions";
type SetupWorkbenchTaskKey = "step" | "access";
type SetupAccessTaskKey = "summary" | "authority";
type SetupEditGroupKey = "foundation" | "people" | "services";
type RealLifeRecordTask = "activity" | "beneficiary_outcome";
type ActivityRecordTaskKey = "record" | "catalogue" | "recent";
type ActivityRecordStageKey = "person" | "activity" | "evidence";
type BeneficiaryOutcomeTaskKey = "record" | "recent";
type BeneficiaryOutcomeRecordStageKey = "person" | "change" | "proof";
type BeneficiaryOutcomeRecentPacketKey =
  | "summary"
  | "confirmation"
  | "contact"
  | "delivery"
  | "receipt";
type BeneficiaryOutcomeConfirmationActionKey = "link" | "review";
type BeneficiaryOutcomeContactActionKey = "record" | "withdraw";
type ServiceFlowGuideStepKey =
  | "message"
  | "attendance"
  | "offering"
  | "response"
  | "summary";
type SetupStepKey =
  | "identity"
  | "payment"
  | "evidence"
  | "structure"
  | "members"
  | "governance"
  | "services"
  | "launch";

type SetupTemplateOptionKey =
  | "school"
  | "church"
  | "ngo"
  | "association"
  | "other";

type SetupTemplateOption = {
  key: SetupTemplateOptionKey;
  label: string;
  note: string;
  domainType: string;
  templateKey: string;
  profilePlaceholder: string;
  icon: Gsn3DIconKey;
};

type CommunityDomainSetupDraft = {
  domain_name: string;
  display_name: string;
  domain_type: string;
  template_key: string;
  country: string;
  state: string;
  public_profile: string;
  authority_evidence_label: string;
  authority_evidence_reference: string;
  authority_evidence_note: string;
  structure_note: string;
  members_note: string;
  governance_note: string;
  services_note: string;
  feature_policy_json: string;
  saved_at?: string;
  expires_at?: string;
};

type SettlementCountryOption = {
  value: string;
  label: string;
  currency: string;
  hint: string;
};

type CommunityDomainPayInDraft = {
  accountName: string;
  bankName: string;
  accountNumber: string;
  sortCode: string;
  routingNumber: string;
  iban: string;
  swiftBic: string;
  country: string;
  currency: string;
  note: string;
};

const SETTLEMENT_COUNTRY_OPTIONS: SettlementCountryOption[] = [
  { value: "GB", label: "United Kingdom", currency: "GBP", hint: "UK bank transfer" },
  { value: "NG", label: "Nigeria", currency: "NGN", hint: "Nigeria bank transfer" },
  { value: "US", label: "United States", currency: "USD", hint: "ACH or wire transfer" },
  { value: "EU", label: "Euro area", currency: "EUR", hint: "SEPA or IBAN transfer" },
  { value: "GH", label: "Ghana", currency: "GHS", hint: "Ghana bank transfer" },
  { value: "KE", label: "Kenya", currency: "KES", hint: "Kenya bank or mobile money" },
  { value: "ZA", label: "South Africa", currency: "ZAR", hint: "South Africa bank transfer" },
  { value: "CA", label: "Canada", currency: "CAD", hint: "Canadian bank transfer" },
  { value: "AU", label: "Australia", currency: "AUD", hint: "Australian bank transfer" },
  { value: "IN", label: "India", currency: "INR", hint: "India bank transfer" },
  { value: "AE", label: "United Arab Emirates", currency: "AED", hint: "UAE bank transfer" },
  { value: "UG", label: "Uganda", currency: "UGX", hint: "Uganda bank or mobile money" },
  { value: "TZ", label: "Tanzania", currency: "TZS", hint: "Tanzania bank or mobile money" },
  { value: "RW", label: "Rwanda", currency: "RWF", hint: "Rwanda bank transfer" },
  { value: "CM", label: "Cameroon", currency: "XAF", hint: "Central Africa bank transfer" },
  { value: "SN", label: "Senegal", currency: "XOF", hint: "West Africa bank transfer" },
  { value: "CI", label: "Cote d'Ivoire", currency: "XOF", hint: "West Africa bank transfer" },
  { value: "MA", label: "Morocco", currency: "MAD", hint: "Morocco bank transfer" },
  { value: "EG", label: "Egypt", currency: "EGP", hint: "Egypt bank transfer" },
  { value: "ET", label: "Ethiopia", currency: "ETB", hint: "Ethiopia bank transfer" },
  { value: "PK", label: "Pakistan", currency: "PKR", hint: "Pakistan bank transfer" },
  { value: "BD", label: "Bangladesh", currency: "BDT", hint: "Bangladesh bank transfer" },
  { value: "LK", label: "Sri Lanka", currency: "LKR", hint: "Sri Lanka bank transfer" },
  { value: "NP", label: "Nepal", currency: "NPR", hint: "Nepal bank transfer" },
  { value: "SG", label: "Singapore", currency: "SGD", hint: "Singapore bank transfer" },
  { value: "MY", label: "Malaysia", currency: "MYR", hint: "Malaysia bank transfer" },
  { value: "ID", label: "Indonesia", currency: "IDR", hint: "Indonesia bank transfer" },
  { value: "TH", label: "Thailand", currency: "THB", hint: "Thailand bank transfer" },
  { value: "PH", label: "Philippines", currency: "PHP", hint: "Philippines bank transfer" },
  { value: "VN", label: "Vietnam", currency: "VND", hint: "Vietnam bank transfer" },
  { value: "CN", label: "China", currency: "CNY", hint: "China bank transfer" },
  { value: "JP", label: "Japan", currency: "JPY", hint: "Japan bank transfer" },
  { value: "KR", label: "South Korea", currency: "KRW", hint: "South Korea bank transfer" },
  { value: "BR", label: "Brazil", currency: "BRL", hint: "Brazil bank transfer" },
  { value: "MX", label: "Mexico", currency: "MXN", hint: "Mexico bank transfer" },
  { value: "TR", label: "Turkey", currency: "TRY", hint: "Turkey bank transfer" },
  { value: "SA", label: "Saudi Arabia", currency: "SAR", hint: "Saudi Arabia bank transfer" },
];

type DomainFeaturePolicyMode =
  | "off"
  | "admin_only"
  | "delegated_admins"
  | "members_submit_admin_approves"
  | "members_direct"
  | "paid_or_quota";

type DomainFeaturePolicyKey =
  | "announcement_board"
  | "demand_box"
  | "spotlight"
  | "shop_diary"
  | "vault"
  | "marketplace_shops"
  | "member_invites"
  | "payments_contributions"
  | "rosca_cycles";

type DelegationPowerMode =
  | "off"
  | "prepare_only"
  | "request_owner_approval"
  | "can_apply_directly";

type DelegationPowerKey =
  | "member_approval"
  | "official_notices"
  | "billing_admin"
  | "payment_confirmation"
  | "collections_admin"
  | "marketplace_operation"
  | "records_reports"
  | "governance_edit_request"
  | "ownership_transfer"
  | "institution_verification";

type DomainDelegationPackageConfig = {
  operator_gsn_id: string;
  operator_phone: string;
  handover_note: string;
  powers: Record<DelegationPowerKey, DelegationPowerMode>;
};

type DomainFeaturePolicyConfig = {
  version: number;
  features: Record<DomainFeaturePolicyKey, DomainFeaturePolicyMode>;
  spotlight: {
    free_slots: number;
    paid_after_slots: number;
    rotation_hours: number;
  };
  delegation_package: DomainDelegationPackageConfig;
};

type CommunityDomainActivityDraft = {
  subject_user_id: string;
  community_node_id: string;
  activity_type: string;
  activity_label: string;
  quantity: string;
  measurement_unit: string;
  note: string;
  evidence_reference: string;
  follow_up_due_at: string;
};

type CommunityDomainOutcomeDraft = {
  subject_user_id: string;
  programme_label: string;
  outcome_indicator: string;
  baseline_value: string;
  after_value: string;
  support_received: string;
  follow_up_state: string;
  outcome_state: string;
  beneficiary_confirmation: string;
  challenge_status: string;
  note: string;
  evidence_reference: string;
};

type BeneficiaryDeliveryReceiptDraft = {
  channel: string;
  delivery_status: string;
  consent_basis: string;
  note: string;
};

type BeneficiaryContactConsentDraft = {
  channel: string;
  destination_reference_status: string;
  destination_reference_label: string;
  consent_basis: string;
  note: string;
};

type BeneficiaryContactConsentWithdrawalDraft = {
  withdrawal_reason: string;
  note: string;
};

type BeneficiaryDeliveryReceiptCorrectionDraft = {
  decision: string;
  note: string;
};

function emptyCommunityDomainActivityDraft(): CommunityDomainActivityDraft {
  return {
    subject_user_id: "",
    community_node_id: "",
    activity_type: "attendance",
    activity_label: "",
    quantity: "",
    measurement_unit: "",
    note: "",
    evidence_reference: "",
    follow_up_due_at: "",
  };
}

function emptyCommunityDomainOutcomeDraft(): CommunityDomainOutcomeDraft {
  return {
    subject_user_id: "",
    programme_label: "",
    outcome_indicator: "",
    baseline_value: "",
    after_value: "",
    support_received: "",
    follow_up_state: "completed",
    outcome_state: "not_enough_evidence",
    beneficiary_confirmation: "not_requested",
    challenge_status: "none",
    note: "",
    evidence_reference: "",
  };
}

function emptyBeneficiaryDeliveryReceiptDraft(): BeneficiaryDeliveryReceiptDraft {
  return {
    channel: "whatsapp",
    delivery_status: "manual_sent",
    consent_basis: "existing_relationship",
    note: "",
  };
}

function emptyBeneficiaryContactConsentDraft(): BeneficiaryContactConsentDraft {
  return {
    channel: "whatsapp",
    destination_reference_status: "admin_verified_off_platform",
    destination_reference_label: "",
    consent_basis: "beneficiary_consented",
    note: "",
  };
}

function emptyBeneficiaryContactConsentWithdrawalDraft(): BeneficiaryContactConsentWithdrawalDraft {
  return {
    withdrawal_reason: "beneficiary_withdrew_consent",
    note: "",
  };
}

function emptyBeneficiaryDeliveryReceiptCorrectionDraft(): BeneficiaryDeliveryReceiptCorrectionDraft {
  return {
    decision: "marked_incorrect",
    note: "",
  };
}

const SETUP_STEP_OPTIONS: Array<{
  key: SetupStepKey;
  label: string;
  note: string;
}> = [
  {
    key: "identity",
    label: "Identity",
    note: "Name, type, location, and short public profile.",
  },
  {
    key: "payment",
    label: "Payment",
    note: "Generate or review the payment reference code in Billing.",
  },
  {
    key: "evidence",
    label: "Evidence",
    note: "Record authority evidence labels before formal verification.",
  },
  {
    key: "structure",
    label: "Structure",
    note: "Capture the first operating-unit notes.",
  },
  {
    key: "members",
    label: "Members",
    note: "Capture who should be placed or reviewed first.",
  },
  {
    key: "governance",
    label: "Governance",
    note: "Capture decision and reviewer notes.",
  },
  {
    key: "services",
    label: "Services",
    note: "Capture which services should be on first.",
  },
  {
    key: "launch",
    label: "Launch",
    note: "Check what is still blocking activation or verification.",
  },
];

const SETUP_TEMPLATE_OPTIONS: SetupTemplateOption[] = [
  {
    key: "school",
    label: "School",
    note: "Campuses, classes, staff, parents, notices, attendance, and school-fee tracking.",
    domainType: "school",
    templateKey: "school_multi_branch",
    profilePlaceholder: "Short public-safe description of the school, campuses, pupils/students, and parents served.",
    icon: "community-building",
  },
  {
    key: "church",
    label: "Church",
    note: "Services, branches, ministries, attendance QR, response QR, offerings, and church memory.",
    domainType: "religious_body",
    templateKey: "church_religious_body",
    profilePlaceholder: "Short public-safe description of the church, branches, ministries, programmes, and members served.",
    icon: "certificate-seal",
  },
  {
    key: "ngo",
    label: "Charity / NGO",
    note: "Programmes, beneficiaries, volunteers, evidence records, support, and sponsor-safe reporting.",
    domainType: "ngo_project_network",
    templateKey: "ngo_project_network",
    profilePlaceholder: "Short public-safe description of the mission, programmes, people served, and evidence the organisation records.",
    icon: "trust-shield",
  },
  {
    key: "association",
    label: "Association",
    note: "Unions, cooperatives, clubs, alumni, town unions, committees, and member governance.",
    domainType: "generic_association",
    templateKey: "generic_association",
    profilePlaceholder: "Short public-safe description of the association, members, committees, and activities.",
    icon: "join-person-plus",
  },
  {
    key: "other",
    label: "Other",
    note: "Use only when the organisation does not fit the prepared packages. Describe it and GSN can adapt the package.",
    domainType: "other",
    templateKey: "other_custom",
    profilePlaceholder: "Describe what this community or organisation is, who belongs to it, what it does, and what records it needs.",
    icon: "records-folder",
  },
];
const SETUP_EDIT_GROUP_OPTIONS: Array<{
  key: SetupEditGroupKey;
  label: string;
  note: string;
  defaultStep: SetupStepKey;
  stepKeys: SetupStepKey[];
}> = [
  {
    key: "foundation",
    label: "Foundation",
    note: "Correct identity, payment, or authority evidence first.",
    defaultStep: "identity",
    stepKeys: ["identity", "payment", "evidence"],
  },
  {
    key: "people",
    label: "People",
    note: "Adjust structure, member placement, or governance notes.",
    defaultStep: "structure",
    stepKeys: ["structure", "members", "governance"],
  },
  {
    key: "services",
    label: "Services",
    note: "Review which domain services should be available first.",
    defaultStep: "services",
    stepKeys: ["services"],
  },
];

const FEATURE_POLICY_OPTIONS: Array<{
  value: DomainFeaturePolicyMode;
  label: string;
}> = [
  { value: "off", label: "Not used here" },
  { value: "admin_only", label: "Admin only" },
  { value: "delegated_admins", label: "Admin + delegated editors" },
  { value: "members_submit_admin_approves", label: "Members submit, admin approves" },
  { value: "members_direct", label: "Members can post directly" },
  { value: "paid_or_quota", label: "Quota / paid after free use" },
];

const DELEGATION_POWER_MODE_OPTIONS: Array<{
  value: DelegationPowerMode;
  label: string;
}> = [
  { value: "off", label: "Off" },
  { value: "prepare_only", label: "Prepare only" },
  { value: "request_owner_approval", label: "Request owner approval" },
  { value: "can_apply_directly", label: "Can apply directly" },
];

const DELEGATION_POWER_ROWS: Array<{
  key: DelegationPowerKey;
  label: string;
  note: string;
  defaultMode: DelegationPowerMode;
}> = [
  {
    key: "member_approval",
    label: "Member approval",
    note: "Admission, parent/member approval, or ordinary roster acceptance.",
    defaultMode: "request_owner_approval",
  },
  {
    key: "official_notices",
    label: "Official notices",
    note: "Announcements, circulars, bulletins, and public-safe official messages.",
    defaultMode: "can_apply_directly",
  },
  {
    key: "billing_admin",
    label: "Billing administration",
    note: "Billing setup, renewal administration, or account instruction preparation.",
    defaultMode: "request_owner_approval",
  },
  {
    key: "payment_confirmation",
    label: "Payment confirmation",
    note: "Internal confirmation or finance-review preparation for payments and fees.",
    defaultMode: "request_owner_approval",
  },
  {
    key: "collections_admin",
    label: "Collections administration",
    note: "Offering, dues, levy, school-fee, or contribution instruction operation.",
    defaultMode: "request_owner_approval",
  },
  {
    key: "marketplace_operation",
    label: "Marketplace operation",
    note: "Shops, approved vendors, Spotlight, DemandBox, and marketplace work.",
    defaultMode: "can_apply_directly",
  },
  {
    key: "records_reports",
    label: "Records and reports",
    note: "Attendance, evidence, summaries, exports, and routine records.",
    defaultMode: "can_apply_directly",
  },
  {
    key: "governance_edit_request",
    label: "Governance edit request",
    note: "Request amendment of a locked governance package for owner approval.",
    defaultMode: "request_owner_approval",
  },
  {
    key: "ownership_transfer",
    label: "Ownership transfer",
    note: "Changing the recorded owner of the Community Domain.",
    defaultMode: "off",
  },
  {
    key: "institution_verification",
    label: "Institution verification",
    note: "Submitting or applying verification decisions for the institution.",
    defaultMode: "off",
  },
];

const DOMAIN_FEATURE_POLICY_ROWS: Array<{
  key: DomainFeaturePolicyKey;
  label: string;
  note: string;
  defaultMode: DomainFeaturePolicyMode;
  icon: Gsn3DIconKey;
}> = [
  {
    key: "announcement_board",
    label: "Announcement Board",
    note: "Official notices for this domain.",
    defaultMode: "admin_only",
    icon: "spotlight-megaphone",
  },
  {
    key: "demand_box",
    label: "DemandBox",
    note: "Needs, support requests, and community help.",
    defaultMode: "members_submit_admin_approves",
    icon: "phone-contact",
  },
  {
    key: "spotlight",
    label: "Spotlight",
    note: "Rotating showcase inside this domain.",
    defaultMode: "admin_only",
    icon: "spotlight-megaphone",
  },
  {
    key: "shop_diary",
    label: "Shop Diary",
    note: "Domain or member shop updates.",
    defaultMode: "members_submit_admin_approves",
    icon: "shop-storefront",
  },
  {
    key: "vault",
    label: "Vault",
    note: "Private records and controlled access.",
    defaultMode: "admin_only",
    icon: "vault-safe",
  },
  {
    key: "marketplace_shops",
    label: "Marketplace Shops",
    note: "Buying, selling, and approved vendor visibility.",
    defaultMode: "members_submit_admin_approves",
    icon: "market-stall",
  },
  {
    key: "member_invites",
    label: "Member Invites",
    note: "Who can bring people into the domain.",
    defaultMode: "admin_only",
    icon: "join-person-plus",
  },
  {
    key: "payments_contributions",
    label: "Payments and Contributions",
    note: "Registrations, donations, event fees, seminar fees, and other money-in activity.",
    defaultMode: "admin_only",
    icon: "finance-wallet-card",
  },
  {
    key: "rosca_cycles",
    label: "ROSCA / Rotating Contributions",
    note: "Rotating contribution cycles and member contribution discipline.",
    defaultMode: "members_submit_admin_approves",
    icon: "repayment-schedule",
  },
];

const SETUP_WORKBENCH_TASK_OPTIONS: Array<{
  key: SetupWorkbenchTaskKey;
  label: string;
  note: string;
}> = [
  {
    key: "step",
    label: "Setup step",
    note: "Continue the selected setup step.",
  },
  {
    key: "access",
    label: "Access",
    note: "Review who may edit setup details.",
  },
];


const SETUP_ACCESS_TASK_OPTIONS: Array<{
  key: SetupAccessTaskKey;
  label: string;
  note: string;
}> = [
  {
    key: "summary",
    label: "Summary",
    note: "Check who can edit this setup before changing authority.",
  },
  {
    key: "authority",
    label: "Authority",
    note: "Open delegation or access-request controls only when needed.",
  },
];

type UnknownRecord = Record<string, unknown>;

type CollectionInstructionDraft = {
  collection_type: string;
  collection_mode: string;
  purpose_label: string;
  amount_label: string;
  currency: string;
  external_payment_url: string;
  receiving_account_label: string;
  visibility_scope: string;
  note: string;
};

type AttendanceSessionDraft = {
  programme_label: string;
  method: "qr" | "bluetooth_proximity" | "staff_scan";
  window_minutes: string;
  note: string;
};

type ResponseChannelDraft = {
  title: string;
  source_kind: "meeting" | "church_service" | "programme" | "workshop" | "announcement" | "demand_box" | "other";
  prompt: string;
  related_label: string;
  window_days: string;
  allow_private_follow_up: boolean;
  note: string;
};
function emptyCollectionInstructionDraft(): CollectionInstructionDraft {
  return {
    collection_type: "offering",
    collection_mode: "standing",
    purpose_label: "Official collection",
    amount_label: "Open amount",
    currency: "GBP",
    external_payment_url: "",
    receiving_account_label: "Approved receiving account",
    visibility_scope: "public",
    note: "",
  };
}
function emptyAttendanceSessionDraft(): AttendanceSessionDraft {
  return {
    programme_label: "Sunday service attendance",
    method: "qr",
    window_minutes: "120",
    note: "Live QR attendance window for this church programme.",
  };
}

function emptyResponseChannelDraft(): ResponseChannelDraft {
  return {
    title: "After-service Response Box",
    source_kind: "church_service",
    prompt: "Send your question, comment, need, suggestion, or follow-up request after this service.",
    related_label: "Sunday service",
    window_days: "14",
    allow_private_follow_up: true,
    note: "Response QR for questions, comments, needs, and follow-up after this church programme.",
  };
}
function isUnknownRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type RealLifeActivityCatalogueOption = RealLifeRecordPanelData["activityCatalogueOptions"][number];
type RealLifeActivityRecordRow = RealLifeRecordPanelData["activityRows"][number];
type RealLifeActivityAttentionSummary = NonNullable<RealLifeRecordPanelData["activityAttentionSummary"]>;
type RealLifeBeneficiaryOutcomeRow = RealLifeRecordPanelData["beneficiaryOutcomeRows"][number];
type RealLifeBeneficiaryOutcomeRelatedRecord =
  RealLifeRecordPanelData["beneficiaryDeliveryPackByOutcomeId"][string];

type MemberPlacementSummarySurface = UnknownRecord & {
  counts?: UnknownRecord;
  domain_role?: unknown;
  lanes?: unknown;
  ready_total?: unknown;
  node_placements?: unknown;
};

type MemberVerificationMapSurface = UnknownRecord & {
  summary?: UnknownRecord;
  primary_next_action?: (UnknownRecord & { label?: unknown }) | null;
  lanes?: unknown;
  ready_total?: unknown;
};

type GovernancePrimaryNextActionSurface = UnknownRecord & {
  label?: unknown;
};

type DelegationMapSurface = UnknownRecord & {
  summary?: UnknownRecord;
  primary_next_action?: GovernancePrimaryNextActionSurface | null;
  lanes?: unknown;
  ready_total?: unknown;
};

type GovernanceCoverageSurface = UnknownRecord & {
  counts?: UnknownRecord;
  primary_next_action?: GovernancePrimaryNextActionSurface | null;
  flat_nodes?: unknown;
};

type IdentityPrimaryNextActionSurface = UnknownRecord & {
  label?: unknown;
};

type IdentityReadinessMapSurface = UnknownRecord & {
  summary?: UnknownRecord;
  primary_next_action?: IdentityPrimaryNextActionSurface | null;
  lanes?: unknown;
  ready_total?: unknown;
};

type InstitutionalProfileSurface = IdentityReadinessMapSurface & {
  institutional_profile?: UnknownRecord;
};

type SocialBridgeSurface = IdentityReadinessMapSurface & {
  linked_community?: UnknownRecord;
};

type ServicePrimaryNextActionSurface = UnknownRecord & {
  label?: unknown;
};

type ModuleScopeReadinessSurface = UnknownRecord & {
  modules?: unknown;
  primary_next_action?: ServicePrimaryNextActionSurface | null;
};

type ServiceSettingsProjectionSurface = UnknownRecord & {
  items?: unknown;
  enabled_total?: unknown;
  optional_total?: unknown;
  template_key?: unknown;
  domain_type?: unknown;
};

type EconomicParticipationSurface = UnknownRecord & {
  counts?: UnknownRecord;
  template?: UnknownRecord;
  lanes?: unknown;
  ready_total?: unknown;
  primary_next_action?: ServicePrimaryNextActionSurface | null;
};

type NetworkPresenceSurface = UnknownRecord & {
  identity?: UnknownRecord;
  status?: UnknownRecord;
  lanes?: unknown;
  ready_total?: unknown;
  primary_next_action?: ServicePrimaryNextActionSurface | null;
};

type ServiceBoundaryMapSurface = UnknownRecord & {
  summary?: UnknownRecord;
  linked_social_community?: UnknownRecord;
  blueprint?: UnknownRecord & { default_modules?: unknown[] };
  lanes?: unknown;
  ready_total?: unknown;
  primary_next_action?: ServicePrimaryNextActionSurface | null;
};

type NodeProjectionPrimaryNextActionSurface = UnknownRecord & {
  label?: unknown;
};

type NodeProjectionMapSurface = UnknownRecord & {
  counts?: UnknownRecord;
  flat_nodes?: unknown;
  primary_next_action?: NodeProjectionPrimaryNextActionSurface | null;
  template?: UnknownRecord | null;
};

type TrustEvidencePrimaryNextActionSurface = UnknownRecord & {
  label?: unknown;
};

type TrustEvidenceReadinessMapSurface = UnknownRecord & {
  summary?: UnknownRecord;
  lanes?: unknown;
  record_types?: unknown;
  ready_total?: unknown;
  primary_next_action?: TrustEvidencePrimaryNextActionSurface | null;
};

type StructurePrimaryNextActionSurface = UnknownRecord & {
  label?: unknown;
};

type RolloutPlanSurface = UnknownRecord & {
  counts?: UnknownRecord;
  phases?: unknown;
  rollout_units?: unknown;
  rollout_phase?: unknown;
  primary_next_action?: StructurePrimaryNextActionSurface | null;
};

type ActivityMapSurface = UnknownRecord & {
  summary?: UnknownRecord;
  template?: UnknownRecord;
  lanes?: unknown;
  ready_total?: unknown;
  primary_next_action?: StructurePrimaryNextActionSurface | null;
};

type ActivityGroupReadinessSurface = UnknownRecord & {
  summary?: UnknownRecord;
  flat_groups?: unknown;
  primary_next_action?: StructurePrimaryNextActionSurface | null;
};

type BillingPrimaryNextActionSurface = UnknownRecord & {
  label?: unknown;
};

type CapacityPlanSurface = UnknownRecord & {
  package_name?: unknown;
  limits_source?: unknown;
  billing_boundary?: UnknownRecord;
  lanes?: unknown;
  ready_total?: unknown;
  primary_next_action?: BillingPrimaryNextActionSurface | null;
};

type SubscriptionLifecycleSurface = UnknownRecord & {
  summary?: UnknownRecord;
  package?: UnknownRecord;
  lanes?: unknown;
  ready_total?: unknown;
  primary_next_action?: BillingPrimaryNextActionSurface | null;
};

type SetupPrimaryNextActionSurface = UnknownRecord & {
  action_key?: unknown;
  label?: unknown;
  route_hint?: unknown;
  requires_admin?: unknown;
};

type SetupReadinessSurface = UnknownRecord & {
  items?: unknown;
  ready_total?: unknown;
  total?: unknown;
  blocked_total?: unknown;
  primary_next_action?: SetupPrimaryNextActionSurface | null;
};

type SetupPlanSurface = UnknownRecord & {
  steps?: unknown;
  completed_steps?: unknown;
  setup_phase?: unknown;
  primary_next_action?: SetupPrimaryNextActionSurface | null;
};

type DashboardPayload = {
  community_domain?: UnknownRecord;
  template?: UnknownRecord;
  viewer?: {
    user_id?: number;
    can_admin?: boolean;
    can_setup_edit?: boolean;
    setup_authority?: string;
  };
  status?: UnknownRecord;
  counts?: UnknownRecord;
  primary_next_action?: {
    action_key?: string;
    label?: string;
    route_hint?: string | null;
    requires_admin?: boolean;
  };
  lanes?: DomainLane[];
  package_quote?: UnknownRecord;
  governance_package?: UnknownRecord | null;
  boundary?: string;
};

type CommunityLinkClanRow = {
  id: number;
  name: string;
  marketplaceName: string;
  description: string;
  communityCode: string;
};

type ActionReviewItem = {
  id?: number | string;
  parent_review_id?: number | string | null;
  action_key?: string;
  requested_by_user_id?: number | string | null;
  requested_by_user_email?: string | null;
  requested_by_user_display_name?: string | null;
  subject_user_id?: number | string | null;
  subject_user_email?: string | null;
  subject_user_display_name?: string | null;
  target_type?: string | null;
  target_id?: string | number | null;
  status?: string | null;
  request_note?: string | null;
  payload?: {
    user_id?: number | string | null;
    role?: string | null;
    [key: string]: unknown;
  } | null;
  required_approvals?: number | string | null;
  approval_count?: number | string | null;
  created_at?: string | null;
  updated_at?: string | null;
};

type StructureNode = {
  id?: number | string;
  name?: string | null;
  node_type?: string | null;
  node_kind?: string | null;
  status?: string | null;
  depth?: number | string | null;
  child_count?: number | string | null;
  children?: StructureNode[];
};

type OperatingStateCopy = {
  heading: string;
  detail: string;
  nextStep: string;
  risk: string;
};

type SetupDomainNameCheckState = {
  status: "idle" | "ready" | "blocked";
  domainName: string;
  message: string;
};

const PILLAR_OF_HOPE_SETUP_PROFILE =
  "Pillar of Hope supports families in Aberdeen through Saturday community fitness with Snapfit Aberdeen, food support for families in need, low-cost household items, and health education seminars for women and families.";

function cleanText(value: unknown, fallback = ""): string {
  const text = String(value ?? "").trim();
  return text || fallback;
}

function communityCollectionPublicUrl(publicPath: unknown): string {
  const path = cleanText(publicPath);
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  if (typeof window === "undefined") return path;
  return `${window.location.origin}${path.startsWith("/") ? path : `/${path}`}`;
}

function currentServiceFlowGuideMonthKey(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${now.getFullYear()}-${month}`;
}

function serviceFlowGuideDismissalKey(domainId: string, monthKey: string): string {
  return domainId ? `gsn.service-flow-guide.dismissed.${domainId}.${monthKey}` : "";
}

function isServiceFlowMonthEndWindow(): boolean {
  return new Date().getDate() >= 25;
}

function isChurchServiceDomain(domain: unknown): boolean {
  const record = isUnknownRecord(domain) ? domain : {};
  const typeKey = cleanText(record.template_key || record.domain_type).toLowerCase();
  return ["church_religious_body", "religious_body", "church"].includes(typeKey);
}

function serviceFlowGuideActionLabel(step: ServiceFlowGuideStepKey): string {
  switch (step) {
    case "message":
      return "Create message QR";
    case "attendance":
      return "Open attendance QR";
    case "offering":
      return "Open offering QR";
    case "response":
      return "Open Response QR";
    case "summary":
      return "Prepare Church Summary";
    default:
      return "Open next step";
  }
}

function serviceFlowGuideStepTitle(step: ServiceFlowGuideStepKey): string {
  switch (step) {
    case "message":
      return "Message";
    case "attendance":
      return "Attendance";
    case "offering":
      return "Offering";
    case "response":
      return "Response";
    case "summary":
      return "Summary";
    default:
      return "Next step";
  }
}

function subjectReferenceLabel(item: unknown): string {
  const row = isUnknownRecord(item) ? item : {};
  const subjectProfile = isUnknownRecord(row.subject_profile) ? row.subject_profile : {};
  const safeReference = cleanText(
    row.subject_public_reference ||
      row.subject_reference ||
      row.subject_display_name ||
      row.subject_user_display_name ||
      subjectProfile.display_name ||
      subjectProfile.gmfn_id
  );
  if (safeReference) return safeReference;
  return `Subject ${cleanText(row.subject_user_id, "not shown")}`;
}

function communityLinkClanId(row: unknown): number {
  const record = isUnknownRecord(row) ? row : {};
  return Number(record.id || record.clan_id || record.community_id || 0);
}

function normalizeCommunityLinkClanRow(row: unknown): CommunityLinkClanRow | null {
  const record = isUnknownRecord(row) ? row : {};
  const id = communityLinkClanId(record);
  if (!id) return null;
  const name = cleanText(record.name || record.display_name || record.clan_name, `Community ${id}`);
  return {
    id,
    name,
    marketplaceName: cleanText(record.marketplace_name, `${name} Marketplace`),
    description: cleanText(record.description || record.marketplace_description),
    communityCode: cleanText(record.community_code || record.gmfn_id || record.clan_code),
  };
}

function normalizeCommunityLinkClanRows(payload: unknown): CommunityLinkClanRow[] {
  const record = isUnknownRecord(payload) ? payload : {};
  const raw: unknown[] = Array.isArray(record.items)
    ? record.items
    : Array.isArray(payload)
    ? payload
    : [];
  const seen = new Set<number>();
  return raw
    .map(normalizeCommunityLinkClanRow)
    .filter((row: CommunityLinkClanRow | null): row is CommunityLinkClanRow =>
      Boolean(row)
    )
    .filter((row: CommunityLinkClanRow) => {
      if (seen.has(row.id)) return false;
      seen.add(row.id);
      return true;
    });
}

function normalizedSetupText(value: unknown): string {
  return cleanText(value).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function isPillarOfHopeDomain(domain: unknown, draft?: Partial<CommunityDomainSetupDraft> | null): boolean {
  const record = isUnknownRecord(domain) ? domain : {};
  const candidates = [
    record.domain_name,
    record.display_name,
    draft?.domain_name,
    draft?.display_name,
  ].map(normalizedSetupText);
  return candidates.some((value) => value === "pillar-of-hope" || value === "pillar-of-hope-demo");
}

function defaultDelegationPackageConfig(): DomainDelegationPackageConfig {
  return {
    operator_gsn_id: "",
    operator_phone: "",
    handover_note: "",
    powers: DELEGATION_POWER_ROWS.reduce(
      (powers, row) => ({
        ...powers,
        [row.key]: row.defaultMode,
      }),
      {} as Record<DelegationPowerKey, DelegationPowerMode>
    ),
  };
}

function defaultDomainFeaturePolicyConfig(): DomainFeaturePolicyConfig {
  return {
    version: 1,
    features: DOMAIN_FEATURE_POLICY_ROWS.reduce(
      (features, row) => ({
        ...features,
        [row.key]: row.defaultMode,
      }),
      {} as Record<DomainFeaturePolicyKey, DomainFeaturePolicyMode>
    ),
    spotlight: {
      free_slots: 3,
      paid_after_slots: 5,
      rotation_hours: 24,
    },
    delegation_package: defaultDelegationPackageConfig(),
  };
}

function isFeaturePolicyMode(value: unknown): value is DomainFeaturePolicyMode {
  return FEATURE_POLICY_OPTIONS.some((option) => option.value === value);
}

function isDelegationPowerMode(value: unknown): value is DelegationPowerMode {
  return DELEGATION_POWER_MODE_OPTIONS.some((option) => option.value === value);
}

function delegationPowerModeLabel(mode: DelegationPowerMode): string {
  return DELEGATION_POWER_MODE_OPTIONS.find((option) => option.value === mode)?.label || "Not set";
}

function boundedPositiveInt(value: unknown, fallback: number, max = 100): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric < 1) return fallback;
  return Math.min(max, Math.floor(numeric));
}

function parseDomainFeaturePolicy(value: unknown): DomainFeaturePolicyConfig {
  const base = defaultDomainFeaturePolicyConfig();
  let parsed: UnknownRecord | null = null;
  if (typeof value === "string" && value.trim()) {
    try {
      const candidate = JSON.parse(value) as unknown;
      parsed = isUnknownRecord(candidate) ? candidate : null;
    } catch {
      parsed = null;
    }
  } else if (isUnknownRecord(value)) {
    parsed = value;
  }

  const incomingFeatures = isUnknownRecord(parsed?.features) ? parsed.features : {};
  const spotlight = isUnknownRecord(parsed?.spotlight) ? parsed.spotlight : {};
  const incomingDelegation = isUnknownRecord(parsed?.delegation_package)
    ? parsed.delegation_package
    : {};
  const incomingDelegationPowers = isUnknownRecord(incomingDelegation.powers)
    ? incomingDelegation.powers
    : {};
  const features = DOMAIN_FEATURE_POLICY_ROWS.reduce((next, row) => {
    const mode = incomingFeatures[row.key];
    next[row.key] = isFeaturePolicyMode(mode) ? mode : row.defaultMode;
    return next;
  }, {} as Record<DomainFeaturePolicyKey, DomainFeaturePolicyMode>);
  const delegationPowers = DELEGATION_POWER_ROWS.reduce((next, row) => {
    const mode = incomingDelegationPowers[row.key];
    next[row.key] = isDelegationPowerMode(mode) ? mode : row.defaultMode;
    return next;
  }, {} as Record<DelegationPowerKey, DelegationPowerMode>);

  return {
    version: 1,
    features,
    spotlight: {
      free_slots: boundedPositiveInt(spotlight.free_slots, base.spotlight.free_slots, 20),
      paid_after_slots: boundedPositiveInt(
        spotlight.paid_after_slots,
        base.spotlight.paid_after_slots,
        50
      ),
      rotation_hours: boundedPositiveInt(
        spotlight.rotation_hours,
        base.spotlight.rotation_hours,
        168
      ),
    },
    delegation_package: {
      operator_gsn_id: cleanText(incomingDelegation.operator_gsn_id),
      operator_phone: cleanText(incomingDelegation.operator_phone),
      handover_note: cleanText(incomingDelegation.handover_note),
      powers: delegationPowers,
    },
  };
}

function lockedDomainFeaturePolicyFromPayload(
  payload: unknown
): { config: DomainFeaturePolicyConfig; loadedAt: string } | null {
  const record = isUnknownRecord(payload) ? payload : {};
  const rows: unknown[] = Array.isArray(record.items)
    ? record.items
    : Array.isArray(record.policies)
    ? record.policies
    : [];
  const lockedRow = rows.find((row) => {
    const policy = isUnknownRecord(row) ? row : {};
    return (
      cleanText(policy.policy_key) === "domain.feature_policy" &&
      cleanText(policy.status, "active") === "active"
    );
  });
  if (!isUnknownRecord(lockedRow)) return null;
  return {
    config: parseDomainFeaturePolicy(lockedRow.config),
    loadedAt: cleanText(lockedRow.updated_at || lockedRow.created_at),
  };
}
function serializeDomainFeaturePolicy(config: DomainFeaturePolicyConfig): string {
  return JSON.stringify(config);
}

function featurePolicyModeLabel(mode: DomainFeaturePolicyMode): string {
  return FEATURE_POLICY_OPTIONS.find((option) => option.value === mode)?.label || "Not set";
}

function featurePolicySummary(config: DomainFeaturePolicyConfig): string {
  const controlled = DOMAIN_FEATURE_POLICY_ROWS.map((row) => {
    const mode = featurePolicyModeLabel(config.features[row.key]);
    return `${row.label}: ${mode}`;
  });
  const delegated = DELEGATION_POWER_ROWS.map((row) => {
    const mode = delegationPowerModeLabel(config.delegation_package.powers[row.key]);
    return `${row.label}: ${mode}`;
  });
  const operator = cleanText(config.delegation_package.operator_gsn_id)
    ? `Delegated operator: ${cleanText(config.delegation_package.operator_gsn_id)}.`
    : "Delegated operator: not set yet.";
  return [
    "Governance package captures domain feature choices and owner handover choices from setup.",
    "Community Domain is the governed professional marketplace form: ordinary marketplace behaviours stay available only as this domain permits them.",
    "This policy controls behaviour inside this registered domain; it does not remove member identity in other communities or automate tariffs, upgrades, member bands, paid slots, or outside publishing.",
    ...controlled,
    operator,
    ...delegated,
    `Spotlight: ${config.spotlight.free_slots} free slots, paid after ${config.spotlight.paid_after_slots}, ${config.spotlight.rotation_hours}h rotation.`,
  ].join(" ");
}
function domainFeaturePolicyIsReady(value: unknown): boolean {
  const config = parseDomainFeaturePolicy(value);
  return (
    DOMAIN_FEATURE_POLICY_ROWS.every((row) => isFeaturePolicyMode(config.features[row.key])) &&
    DELEGATION_POWER_ROWS.every((row) => isDelegationPowerMode(config.delegation_package.powers[row.key]))
  );
}

function domainFeatureIsOff(
  config: DomainFeaturePolicyConfig,
  featureKey: DomainFeaturePolicyKey
): boolean {
  return config.features[featureKey] === "off";
}

function domainFeatureRouteEffect(featureKey: DomainFeaturePolicyKey): string {
  if (featureKey === "announcement_board") {
    return "When off: Official Board posting cannot be used.";
  }
  if (featureKey === "member_invites") {
    return "When off: First Circle and member invites cannot be used.";
  }
  if (featureKey === "marketplace_shops") {
    return "When off: shop identity creation and editing are blocked.";
  }
  if (featureKey === "shop_diary") {
    return "When off: product, public gallery block, and shop content updates are blocked.";
  }
  if (featureKey === "payments_contributions") {
    return "When off: linked payment instructions and money-in actions are blocked; Community Domain subscription billing stays separate.";
  }
  if (featureKey === "rosca_cycles") {
    return "When off: ROSCA cycle actions are blocked; paid ROSCA service access remains separate.";
  }
  if (featureKey === "spotlight") {
    return "When off: Spotlight broadcast and paid Spotlight payment actions are blocked; paid credit pricing stays separate.";
  }
  if (featureKey === "demand_box") {
    return "When off: new DemandBox requests are blocked; existing requests can still be read or closed.";
  }
  if (featureKey === "vault") {
    return "When off: private Vault content and active Vault access-link creation are blocked; paid slot entitlement, expiry, and privacy rules stay separate.";
  }
  return "Planning rule only: saved as the domain rule while this feature path is connected.";
}

function communityDomainSetupDraftKey(domainId: unknown): string {
  return `gsn.community-domain.setup-draft.${cleanText(domainId, "unknown")}`;
}

function setupDraftFromDomain(domain: unknown): CommunityDomainSetupDraft {
  const record = isUnknownRecord(domain) ? domain : {};
  return {
    domain_name: cleanText(record.domain_name),
    display_name: cleanText(record.display_name),
    domain_type: cleanText(record.domain_type),
    template_key: cleanText(record.template_key || record.domain_type),
    country: cleanText(record.country),
    state: cleanText(record.state),
    public_profile: cleanText(record.public_profile),
    authority_evidence_label: "",
    authority_evidence_reference: "",
    authority_evidence_note: "",
    structure_note: "",
    members_note: "",
    governance_note: "",
    services_note: "",
    feature_policy_json: serializeDomainFeaturePolicy(defaultDomainFeaturePolicyConfig()),
  };
}

function normalizeSettlementCountryCode(value: unknown): string {
  const text = cleanText(value).toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (
    text.includes("NIGERIA") ||
    text === "NG" ||
    text === "NGN"
  ) {
    return "NG";
  }
  if (text.includes("UNITEDSTATES") || text === "USA" || text === "US" || text === "USD") {
    return "US";
  }
  if (text.includes("EURO") || text === "EU" || text === "EUR") {
    return "EU";
  }
  if (text.includes("GHANA") || text === "GH" || text === "GHS") {
    return "GH";
  }
  if (text.includes("KENYA") || text === "KE" || text === "KES") {
    return "KE";
  }
  if (text.includes("SOUTHAFRICA") || text === "ZA" || text === "ZAR") {
    return "ZA";
  }
  if (text.includes("CANADA") || text === "CA" || text === "CAD") {
    return "CA";
  }
  if (text.includes("AUSTRALIA") || text === "AU" || text === "AUD") {
    return "AU";
  }
  if (text.includes("INDIA") || text === "IN" || text === "INR") {
    return "IN";
  }
  if (
    text.includes("UNITEDARABEMIRATES") ||
    text.includes("EMIRATES") ||
    text === "AE" ||
    text === "AED"
  ) {
    return "AE";
  }
  const optionMatch = SETTLEMENT_COUNTRY_OPTIONS.find((option) => {
    const label = option.label.toUpperCase().replace(/[^A-Z0-9]/g, "");
    return text === option.value || text === option.currency || text.includes(label);
  });
  if (optionMatch) {
    return optionMatch.value;
  }
  if (
    text.includes("UNITEDKINGDOM") ||
    text.includes("GREATBRITAIN") ||
    text.includes("SCOTLAND") ||
    text.includes("ENGLAND") ||
    text.includes("WALES") ||
    text.includes("NORTHERNIRELAND") ||
    text === "UK" ||
    text === "GB" ||
    text === "GBP"
  ) {
    return "GB";
  }
  return "GB";
}

function settlementCountryLabel(value: unknown): string {
  const code = normalizeSettlementCountryCode(value);
  return SETTLEMENT_COUNTRY_OPTIONS.find((option) => option.value === code)?.label || "United Kingdom";
}

function settlementCurrencyForCountry(value: unknown): string {
  const code = normalizeSettlementCountryCode(value);
  return SETTLEMENT_COUNTRY_OPTIONS.find((option) => option.value === code)?.currency || "GBP";
}

function settlementValueIsConfigured(value: unknown): boolean {
  const text = cleanText(value).toLowerCase();
  return Boolean(text) && !["to be assigned", "not configured", "pending"].includes(text);
}

function settlementField(settlement: unknown, snakeKey: string, camelKey: string): string {
  const record = isUnknownRecord(settlement) ? settlement : {};
  return cleanText(record[snakeKey] ?? record[camelKey]);
}

function settlementPaymentRows(settlement: unknown): Array<[string, string]> {
  if (!isUnknownRecord(settlement)) return [];
  return [
    ["Bank", settlementField(settlement, "bank_name", "bankName")],
    ["Account name", settlementField(settlement, "account_name", "accountName")],
    ["Account number", settlementField(settlement, "account_number", "accountNumber")],
    ["Sort code", settlementField(settlement, "sort_code", "sortCode")],
    ["Routing number", settlementField(settlement, "routing_number", "routingNumber")],
    ["Bank code", settlementField(settlement, "bank_code", "bankCode")],
    ["Branch code", settlementField(settlement, "branch_code", "branchCode")],
    ["IBAN", settlementField(settlement, "iban", "iban")],
    ["SWIFT / BIC", settlementField(settlement, "swift_bic", "swiftBic")],
  ]
    .map(([label, value]) => [label, cleanText(value)] as [string, string])
    .filter(([, value]) => Boolean(value));
}

function storedPlatformAdminRole(): boolean {
  try {
    if (typeof window === "undefined") return false;
    return cleanText(window.localStorage.getItem("gmfn_role")).toLowerCase() === "admin";
  } catch {
    return false;
  }
}

function emptyCommunityDomainPayInDraft(
  country = "GB",
  currency = "GBP"
): CommunityDomainPayInDraft {
  const normalizedCountry = normalizeSettlementCountryCode(country);
  return {
    accountName: "",
    bankName: "",
    accountNumber: "",
    sortCode: "",
    routingNumber: "",
    iban: "",
    swiftBic: "",
    country: normalizedCountry,
    currency: cleanText(currency, settlementCurrencyForCountry(normalizedCountry)).toUpperCase(),
    note: "",
  };
}

function draftFromCommunityPayInSettlement(
  settlement: CommunityMoneySettlement | null,
  fallbackCountry = "GB",
  fallbackCurrency = "GBP"
): CommunityDomainPayInDraft {
  const normalizedCountry = normalizeSettlementCountryCode(settlement?.country || fallbackCountry);
  return {
    accountName: cleanText(settlement?.accountName),
    bankName: cleanText(settlement?.bankName),
    accountNumber: cleanText(settlement?.accountNumber),
    sortCode: cleanText(settlement?.sortCode),
    routingNumber: cleanText(settlement?.routingNumber || settlement?.achRoutingNumber),
    iban: cleanText(settlement?.iban),
    swiftBic: cleanText(settlement?.swiftBic),
    country: normalizedCountry,
    currency: cleanText(
      settlement?.currency,
      fallbackCurrency || settlementCurrencyForCountry(normalizedCountry)
    ).toUpperCase(),
    note: cleanText(settlement?.supportNote),
  };
}

function setupDraftBelongsToDomain(
  draft: CommunityDomainSetupDraft | null,
  domainDraft: CommunityDomainSetupDraft
): boolean {
  if (!draft) return false;
  const draftDomainName = normalizedSetupText(draft.domain_name);
  const domainName = normalizedSetupText(domainDraft.domain_name);
  const draftDisplayName = normalizedSetupText(draft.display_name);
  const displayName = normalizedSetupText(domainDraft.display_name);

  if (draftDomainName && domainName && draftDomainName !== domainName) return false;
  if (draftDisplayName && displayName && draftDisplayName !== displayName) return false;
  return true;
}

function normalizePillarOfHopeSetupDraft(
  domain: unknown,
  draft: CommunityDomainSetupDraft
): CommunityDomainSetupDraft {
  if (!isPillarOfHopeDomain(domain, draft)) return draft;
  return {
    ...draft,
    display_name: cleanText(draft.display_name, "Pillar of Hope"),
    domain_name: cleanText(draft.domain_name, "pillar-of-hope"),
    domain_type: "ngo_project_network",
    template_key: "ngo_project_network",
    country: "United Kingdom",
    state: "Scotland / Aberdeen",
    public_profile: PILLAR_OF_HOPE_SETUP_PROFILE,
    feature_policy_json: cleanText(
      draft.feature_policy_json,
      serializeDomainFeaturePolicy(defaultDomainFeaturePolicyConfig())
    ),
  };
}

function readCommunityDomainSetupDraft(domainId: unknown): CommunityDomainSetupDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(communityDomainSetupDraftKey(domainId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return isUnknownRecord(parsed) ? (parsed as CommunityDomainSetupDraft) : null;
  } catch {
    return null;
  }
}

function writeCommunityDomainSetupDraft(
  domainId: unknown,
  draft: CommunityDomainSetupDraft
): CommunityDomainSetupDraft {
  const now = new Date();
  const expires = new Date(now.getTime() + 48 * 60 * 60 * 1000);
  const next = {
    ...draft,
    saved_at: now.toISOString(),
    expires_at: expires.toISOString(),
  };
  if (typeof window !== "undefined") {
    window.localStorage.setItem(
      communityDomainSetupDraftKey(domainId),
      JSON.stringify(next)
    );
  }
  return next;
}

function setupDraftTimeLabel(value: unknown): string {
  const raw = cleanText(value);
  if (!raw) return "Not saved yet";
  const date = new Date(raw);
  if (!Number.isFinite(date.getTime())) return raw;
  try {
    return date.toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return raw;
  }
}

function setupDraftCompletion(
  draft: CommunityDomainSetupDraft,
  domainPayment: unknown,
  setupEvidenceItems: unknown[] = []
): {
  ready: number;
  total: number;
  labels: Array<[string, boolean]>;
} {
  const paymentRecord = isUnknownRecord(domainPayment) ? domainPayment : {};
  const labels: Array<[string, boolean]> = [
    [
      "Identity",
      Boolean(
        cleanText(draft.display_name) &&
          cleanText(draft.domain_name) &&
          cleanText(draft.domain_type)
      ),
    ],
    ["Payment code", Boolean(paymentRecord.id || paymentRecord.reference_display)],
    [
      "Authority evidence",
      Boolean(
        setupEvidenceItems.length ||
        cleanText(draft.authority_evidence_label) ||
          cleanText(draft.authority_evidence_reference) ||
          cleanText(draft.authority_evidence_note)
      ),
    ],
    ["Structure note", Boolean(cleanText(draft.structure_note))],
    ["Members note", Boolean(cleanText(draft.members_note))],
    ["Governance note", Boolean(cleanText(draft.governance_note))],
    ["Services note", Boolean(cleanText(draft.services_note))],
    ["Feature policy", domainFeaturePolicyIsReady(draft.feature_policy_json)],
  ];
  return {
    ready: labels.filter(([, ready]) => ready).length,
    total: labels.length,
    labels,
  };
}

function numericCount(value: unknown): number | null {
  const count = Number(value);
  if (!Number.isFinite(count) || count < 0) {
    return null;
  }
  return Math.floor(count);
}

function parsedErrorDetail(err: unknown): UnknownRecord | null {
  if (!isUnknownRecord(err)) return null;
  if (isUnknownRecord(err.detail)) return err.detail;
  const message = cleanText(err.message);
  if (!message) return null;
  try {
    const parsed = JSON.parse(message) as unknown;
    return isUnknownRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function errorMessageText(err: unknown): string {
  if (err instanceof Error) return cleanText(err.message);
  if (isUnknownRecord(err)) return cleanText(err.message);
  return "";
}

function errorDetailCode(err: unknown): string {
  const detail = parsedErrorDetail(err);
  const directCode = cleanText(detail?.code).toLowerCase();
  if (directCode) return directCode;
  const message = errorMessageText(err);
  return message.includes("community_domain_member_review_stale")
    ? "community_domain_member_review_stale"
    : "";
}

function errorDetailMessage(err: unknown, fallback: string): string {
  const detail = parsedErrorDetail(err);
  return cleanText(detail?.message || errorMessageText(err), fallback);
}

function errorDetailActionReview(err: unknown): ActionReviewItem | null {
  const detail = parsedErrorDetail(err);
  const review = detail?.action_review || detail?.existing_action_review;
  return isUnknownRecord(review) ? (review as ActionReviewItem) : null;
}

function accessRequestApplyErrorMessage(err: unknown, fallback: string): string {
  if (errorDetailCode(err) === "community_domain_member_review_stale") {
    return (
      "This access request is already out of date because the person is now an "
      + "active member. Refresh access requests before taking another action."
    );
  }
  return errorDetailMessage(err, fallback);
}

function activeMembershipRecoveryMessage(): string {
  return (
    "You are already recorded as an active member of this Community Domain. "
    + "Try opening the dashboard again."
  );
}

function compactStatus(value: unknown): string {
  return humanStatus(value);
}

function noticeDateLabel(value: unknown): string {
  const text = cleanText(value);
  if (!text) return "";
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
function setupDomainAvailabilityReasonText(reason: unknown): string {
  const key = cleanText(reason).toLowerCase();
  if (key === "domain_name_required") return "Enter the domain code before checking.";
  if (key === "invalid_domain_name") return "Use letters, numbers, spaces, or hyphens.";
  if (key === "reserved_domain_name") return "That domain code is reserved by GSN.";
  if (key === "domain_name_taken") {
    return "That domain code is already used by another Community Domain.";
  }
  return "That domain code is not available.";
}

function remainingAccessApprovalMessage(review: ActionReviewItem | null | undefined): string {
  const requiredApprovals = numericCount(review?.required_approvals);
  const approvalCount = numericCount(review?.approval_count) ?? 0;
  if (requiredApprovals && requiredApprovals > approvalCount) {
    const remainingApprovals = requiredApprovals - approvalCount;
    return remainingApprovals === 1
      ? "It still needs 1 more approval before membership can be applied."
      : `It still needs ${remainingApprovals} more approvals before membership can be applied.`;
  }
  return "It still needs another approval before membership can be applied.";
}

function countValue(value: unknown): string {
  const numberValue = Number(value ?? 0);
  return Number.isFinite(numberValue) ? String(numberValue) : "0";
}

function limitValue(value: unknown, fallback = "not set"): string {
  if (value === null || value === undefined || value === "") return fallback;
  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? String(numberValue) : cleanText(value, fallback);
}

function capacityLaneByKey(capacityPlan: unknown, laneKey: string): UnknownRecord | null {
  const record = isUnknownRecord(capacityPlan) ? capacityPlan : {};
  const lanes: unknown[] = Array.isArray(record.lanes) ? record.lanes : [];
  const found = lanes.find((lane) => {
    const laneRecord = isUnknownRecord(lane) ? lane : {};
    return cleanText(laneRecord.lane_key) === laneKey;
  });
  return isUnknownRecord(found) ? found : null;
}

async function readOptional<T>(loader: () => Promise<T>): Promise<T | null> {
  try {
    return await loader();
  } catch {
    return null;
  }
}

function payloadValue(payload: unknown, key: string): unknown {
  return isUnknownRecord(payload) ? payload[key] : undefined;
}

function payloadRecordArray(payload: unknown, key: string): UnknownRecord[] {
  const value = payloadValue(payload, key);
  return Array.isArray(value) ? value.filter(isUnknownRecord) : [];
}

function payloadRecordArrayOrNull(payload: unknown, key: string): UnknownRecord[] | null {
  const value = payloadValue(payload, key);
  return Array.isArray(value) ? value.filter(isUnknownRecord) : null;
}

function payloadRecordOrNull(payload: unknown, key: string): UnknownRecord | null {
  const value = payloadValue(payload, key);
  return isUnknownRecord(value) ? value : null;
}

function payloadNonNegativeInt(payload: unknown, key: string): number {
  const numeric = Number(payloadValue(payload, key) ?? 0);
  if (!Number.isFinite(numeric) || numeric < 0) return 0;
  return Math.floor(numeric);
}

function payloadBoolean(payload: unknown, key: string): boolean {
  const value = payloadValue(payload, key);
  if (typeof value === "boolean") return value;
  return cleanText(value).toLowerCase() === "true";
}

function activityAttentionSummaryFromPayload(
  payload: unknown
): RealLifeActivityAttentionSummary | null {
  if (!isUnknownRecord(payload)) return null;
  const hasSummary = [
    "overdue_before_cutoff_total",
    "due_on_cutoff_total",
    "queue_total",
    "total",
    "scan_limit",
    "scanned_activity_total",
    "scan_window_exhausted",
    "resolved_reference_total",
    "resolved_reference_scan_scope",
    "resolved_reference_scanned_activity_total",
    "resolved_reference_scan_window_exhausted",
  ].some((key) => Object.prototype.hasOwnProperty.call(payload, key));
  if (!hasSummary) return null;
  return {
    overdue: payloadNonNegativeInt(payload, "overdue_before_cutoff_total"),
    dueToday: payloadNonNegativeInt(payload, "due_on_cutoff_total"),
    queueTotal: payloadNonNegativeInt(payload, "queue_total"),
    rowTotal: payloadNonNegativeInt(payload, "total"),
    scanLimit: payloadNonNegativeInt(payload, "scan_limit"),
    scannedActivityTotal: payloadNonNegativeInt(payload, "scanned_activity_total"),
    scanWindowExhausted: payloadBoolean(payload, "scan_window_exhausted"),
    resolvedReferenceTotal: payloadNonNegativeInt(payload, "resolved_reference_total"),
    resolvedReferenceScanScope: cleanText(payloadValue(payload, "resolved_reference_scan_scope")),
    resolvedReferenceScannedActivityTotal: payloadNonNegativeInt(payload, "resolved_reference_scanned_activity_total"),
    resolvedReferenceScanWindowExhausted: payloadBoolean(payload, "resolved_reference_scan_window_exhausted"),
  };
}

function memberPlacementSummaryOrNull(value: unknown): MemberPlacementSummarySurface | null {
  if (!isUnknownRecord(value)) return null;
  return {
    ...value,
    counts: isUnknownRecord(value.counts) ? value.counts : undefined,
  };
}

function memberVerificationMapOrNull(value: unknown): MemberVerificationMapSurface | null {
  if (!isUnknownRecord(value)) return null;
  return {
    ...value,
    summary: isUnknownRecord(value.summary) ? value.summary : undefined,
    primary_next_action: isUnknownRecord(value.primary_next_action)
      ? value.primary_next_action
      : null,
  };
}

function governancePrimaryNextActionOrNull(
  value: unknown
): GovernancePrimaryNextActionSurface | null {
  return isUnknownRecord(value) ? value : null;
}

function delegationMapOrNull(value: unknown): DelegationMapSurface | null {
  if (!isUnknownRecord(value)) return null;
  return {
    ...value,
    summary: isUnknownRecord(value.summary) ? value.summary : undefined,
    primary_next_action: governancePrimaryNextActionOrNull(value.primary_next_action),
  };
}

function governanceCoverageOrNull(value: unknown): GovernanceCoverageSurface | null {
  if (!isUnknownRecord(value)) return null;
  return {
    ...value,
    counts: isUnknownRecord(value.counts) ? value.counts : undefined,
    primary_next_action: governancePrimaryNextActionOrNull(value.primary_next_action),
  };
}

function identityPrimaryNextActionOrNull(
  value: unknown
): IdentityPrimaryNextActionSurface | null {
  return isUnknownRecord(value) ? value : null;
}

function identityReadinessMapOrNull(value: unknown): IdentityReadinessMapSurface | null {
  if (!isUnknownRecord(value)) return null;
  return {
    ...value,
    summary: isUnknownRecord(value.summary) ? value.summary : undefined,
    primary_next_action: identityPrimaryNextActionOrNull(value.primary_next_action),
  };
}

function institutionalProfileOrNull(value: unknown): InstitutionalProfileSurface | null {
  const map = identityReadinessMapOrNull(value);
  return map
    ? {
        ...map,
        institutional_profile: isUnknownRecord(map.institutional_profile)
          ? map.institutional_profile
          : undefined,
      }
    : null;
}

function socialBridgeOrNull(value: unknown): SocialBridgeSurface | null {
  const map = identityReadinessMapOrNull(value);
  return map
    ? {
        ...map,
        linked_community: isUnknownRecord(map.linked_community)
          ? map.linked_community
          : undefined,
      }
    : null;
}

function servicePrimaryNextActionOrNull(
  value: unknown
): ServicePrimaryNextActionSurface | null {
  return isUnknownRecord(value) ? value : null;
}

function moduleScopeReadinessOrNull(value: unknown): ModuleScopeReadinessSurface | null {
  if (!isUnknownRecord(value)) return null;
  return {
    ...value,
    primary_next_action: servicePrimaryNextActionOrNull(value.primary_next_action),
  };
}

function serviceSettingsProjectionOrNull(
  value: unknown
): ServiceSettingsProjectionSurface | null {
  return isUnknownRecord(value) ? value : null;
}

function economicParticipationOrNull(value: unknown): EconomicParticipationSurface | null {
  if (!isUnknownRecord(value)) return null;
  return {
    ...value,
    counts: isUnknownRecord(value.counts) ? value.counts : undefined,
    template: isUnknownRecord(value.template) ? value.template : undefined,
    primary_next_action: servicePrimaryNextActionOrNull(value.primary_next_action),
  };
}

function networkPresenceOrNull(value: unknown): NetworkPresenceSurface | null {
  if (!isUnknownRecord(value)) return null;
  return {
    ...value,
    identity: isUnknownRecord(value.identity) ? value.identity : undefined,
    status: isUnknownRecord(value.status) ? value.status : undefined,
    primary_next_action: servicePrimaryNextActionOrNull(value.primary_next_action),
  };
}

function serviceBoundaryMapOrNull(value: unknown): ServiceBoundaryMapSurface | null {
  if (!isUnknownRecord(value)) return null;
  const blueprint = isUnknownRecord(value.blueprint) ? value.blueprint : undefined;
  return {
    ...value,
    summary: isUnknownRecord(value.summary) ? value.summary : undefined,
    linked_social_community: isUnknownRecord(value.linked_social_community)
      ? value.linked_social_community
      : undefined,
    blueprint: blueprint
      ? {
          ...blueprint,
          default_modules: Array.isArray(blueprint.default_modules)
            ? blueprint.default_modules
            : undefined,
        }
      : undefined,
    primary_next_action: servicePrimaryNextActionOrNull(value.primary_next_action),
  };
}

function nodeProjectionPrimaryNextActionOrNull(
  value: unknown
): NodeProjectionPrimaryNextActionSurface | null {
  return isUnknownRecord(value) ? value : null;
}

function nodeProjectionMapOrNull(value: unknown): NodeProjectionMapSurface | null {
  if (!isUnknownRecord(value)) return null;
  return {
    ...value,
    counts: isUnknownRecord(value.counts) ? value.counts : undefined,
    flat_nodes: Array.isArray(value.flat_nodes) ? value.flat_nodes : undefined,
    template: isUnknownRecord(value.template) ? value.template : null,
    primary_next_action: nodeProjectionPrimaryNextActionOrNull(value.primary_next_action),
  };
}

function trustEvidencePrimaryNextActionOrNull(
  value: unknown
): TrustEvidencePrimaryNextActionSurface | null {
  return isUnknownRecord(value) ? value : null;
}

function trustEvidenceReadinessMapOrNull(
  value: unknown
): TrustEvidenceReadinessMapSurface | null {
  if (!isUnknownRecord(value)) return null;
  return {
    ...value,
    summary: isUnknownRecord(value.summary) ? value.summary : undefined,
    lanes: Array.isArray(value.lanes) ? value.lanes : undefined,
    record_types: Array.isArray(value.record_types) ? value.record_types : undefined,
    primary_next_action: trustEvidencePrimaryNextActionOrNull(value.primary_next_action),
  };
}

function structurePrimaryNextActionOrNull(
  value: unknown
): StructurePrimaryNextActionSurface | null {
  return isUnknownRecord(value) ? value : null;
}

function rolloutPlanOrNull(value: unknown): RolloutPlanSurface | null {
  if (!isUnknownRecord(value)) return null;
  return {
    ...value,
    counts: isUnknownRecord(value.counts) ? value.counts : undefined,
    phases: Array.isArray(value.phases) ? value.phases : undefined,
    rollout_units: Array.isArray(value.rollout_units) ? value.rollout_units : undefined,
    primary_next_action: structurePrimaryNextActionOrNull(value.primary_next_action),
  };
}

function activityMapOrNull(value: unknown): ActivityMapSurface | null {
  if (!isUnknownRecord(value)) return null;
  return {
    ...value,
    summary: isUnknownRecord(value.summary) ? value.summary : undefined,
    template: isUnknownRecord(value.template) ? value.template : undefined,
    lanes: Array.isArray(value.lanes) ? value.lanes : undefined,
    primary_next_action: structurePrimaryNextActionOrNull(value.primary_next_action),
  };
}

function activityGroupReadinessOrNull(
  value: unknown
): ActivityGroupReadinessSurface | null {
  if (!isUnknownRecord(value)) return null;
  return {
    ...value,
    summary: isUnknownRecord(value.summary) ? value.summary : undefined,
    flat_groups: Array.isArray(value.flat_groups) ? value.flat_groups : undefined,
    primary_next_action: structurePrimaryNextActionOrNull(value.primary_next_action),
  };
}

function billingPrimaryNextActionOrNull(
  value: unknown
): BillingPrimaryNextActionSurface | null {
  return isUnknownRecord(value) ? value : null;
}

function capacityPlanOrNull(value: unknown): CapacityPlanSurface | null {
  if (!isUnknownRecord(value)) return null;
  return {
    ...value,
    billing_boundary: isUnknownRecord(value.billing_boundary)
      ? value.billing_boundary
      : undefined,
    lanes: Array.isArray(value.lanes) ? value.lanes : undefined,
    primary_next_action: billingPrimaryNextActionOrNull(value.primary_next_action),
  };
}

function subscriptionLifecycleOrNull(
  value: unknown
): SubscriptionLifecycleSurface | null {
  if (!isUnknownRecord(value)) return null;
  return {
    ...value,
    summary: isUnknownRecord(value.summary) ? value.summary : undefined,
    package: isUnknownRecord(value.package) ? value.package : undefined,
    lanes: Array.isArray(value.lanes) ? value.lanes : undefined,
    primary_next_action: billingPrimaryNextActionOrNull(value.primary_next_action),
  };
}

function billingQuoteOrNull(value: unknown): BillingQuoteSurface | null {
  if (!isUnknownRecord(value)) return null;
  return {
    ...value,
    renewal_policy: isUnknownRecord(value.renewal_policy)
      ? value.renewal_policy
      : null,
  };
}

function domainPaymentIntentOrNull(
  value: unknown
): DomainPaymentIntentSurface | null {
  return isUnknownRecord(value) ? value : null;
}

function domainPaymentSettlementOrNull(
  value: unknown
): DomainPaymentSettlementSurface | null {
  return isUnknownRecord(value) ? value : null;
}

function domainPaymentOrNull(value: unknown): DomainPaymentSurface | null {
  if (!isUnknownRecord(value)) return null;
  return {
    ...value,
    meta: isUnknownRecord(value.meta) ? value.meta : null,
    meta_json: isUnknownRecord(value.meta_json) ? value.meta_json : null,
    payment_intent: domainPaymentIntentOrNull(value.payment_intent),
    settlement: domainPaymentSettlementOrNull(value.settlement),
  } as DomainPaymentSurface;
}

function setupPrimaryNextActionOrNull(
  value: unknown
): SetupPrimaryNextActionSurface | null {
  return isUnknownRecord(value) ? value : null;
}

function setupReadinessOrNull(value: unknown): SetupReadinessSurface | null {
  if (!isUnknownRecord(value)) return null;
  return {
    ...value,
    items: Array.isArray(value.items) ? value.items : undefined,
    primary_next_action: setupPrimaryNextActionOrNull(value.primary_next_action),
  };
}

function setupPlanOrNull(value: unknown): SetupPlanSurface | null {
  if (!isUnknownRecord(value)) return null;
  return {
    ...value,
    steps: Array.isArray(value.steps) ? value.steps : undefined,
    primary_next_action: setupPrimaryNextActionOrNull(value.primary_next_action),
  };
}

function pageShell(): React.CSSProperties {
  return {
    minHeight: "100%",
    width: "100%",
    display: "grid",
    gap: 16,
    alignContent: "start",
    padding: "0 0 28px",
    boxSizing: "border-box",
  };
}

function heroCard(): React.CSSProperties {
  return {
    borderRadius: 24,
    background:
      "radial-gradient(circle at 88% 10%, rgba(214,170,69,0.16) 0%, rgba(214,170,69,0.00) 30%), linear-gradient(180deg, #071424 0%, #0D2640 54%, #173A5C 100%)",
    border: "1px solid rgba(214,228,242,0.16)",
    boxShadow:
      "0 26px 56px rgba(2,12,27,0.24), inset 0 1px 0 rgba(255,255,255,0.06)",
    padding: 14,
    color: "#F8FBFF",
    overflow: "hidden",
  };
}

function whiteCard(): React.CSSProperties {
  return {
    minWidth: 0,
    maxWidth: "100%",
    boxSizing: "border-box",
    borderRadius: 22,
    background:
      "linear-gradient(180deg, rgba(255,255,255,0.995) 0%, rgba(244,248,252,0.985) 100%)",
    border: "1px solid rgba(9,27,46,0.13)",
    boxShadow:
      "0 20px 46px rgba(7,20,36,0.08), inset 0 1px 0 rgba(255,255,255,0.82)",
    padding: 16,
    color: "#091B2E",
    overflowWrap: "break-word",
  };
}

function softCard(): React.CSSProperties {
  return {
    minWidth: 0,
    maxWidth: "100%",
    boxSizing: "border-box",
    borderRadius: 18,
    background:
      "linear-gradient(180deg, rgba(248,251,255,0.995) 0%, rgba(236,243,250,0.985) 100%)",
    border: "1px solid rgba(9,27,46,0.12)",
    boxShadow: "0 14px 30px rgba(7,20,36,0.055)",
    padding: 14,
    color: "#091B2E",
    overflowWrap: "break-word",
  };
}

function iconFrame(size = 48): React.CSSProperties {
  return {
    width: size,
    height: size,
    minWidth: size,
    minHeight: size,
    borderRadius: Math.max(14, Math.round(size * 0.34)),
    display: "grid",
    placeItems: "center",
    background:
      "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(238,246,253,0.96) 100%)",
    border: "1px solid rgba(9,27,46,0.12)",
    boxShadow:
      "0 12px 24px rgba(7,20,36,0.08), inset 0 1px 0 rgba(255,255,255,0.88)",
  };
}

function iconHeaderStyle(): React.CSSProperties {
  return {
    display: "flex",
    gap: 12,
    alignItems: "flex-start",
    minWidth: 0,
  };
}

function sectionLabel(onDark = false): React.CSSProperties {
  return {
    fontSize: 12,
    color: onDark ? "#F3D06A" : "#506A82",
    fontWeight: 900,
    letterSpacing: 0,
    textTransform: "uppercase",
  };
}

function helperText(onDark = false): React.CSSProperties {
  return {
    color: onDark ? "rgba(248,251,255,0.82)" : "#4F647A",
    fontSize: 14,
    lineHeight: 1.65,
    overflowWrap: "break-word",
  };
}

function officialBoardHeaderStyle(): React.CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))",
    gap: 12,
    alignItems: "start",
  };
}

function officialBoardActionsStyle(): React.CSSProperties {
  return {
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "flex-end",
    alignItems: "center",
    minWidth: 0,
    maxWidth: "100%",
  };
}

function commandLaneGrid(): React.CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 210px), 1fr))",
    gap: 10,
  };
}

function commandGuidanceGrid(): React.CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 190px), 1fr))",
    gap: 10,
  };
}

function commandGuidanceTile(kind: "next" | "risk"): React.CSSProperties {
  const risk = kind === "risk";
  return {
    borderRadius: 18,
    border: risk ? "1px solid rgba(146,94,8,0.20)" : "1px solid rgba(9,27,46,0.11)",
    background: risk
      ? "linear-gradient(180deg, rgba(255,249,225,0.82) 0%, rgba(248,251,255,0.94) 100%)"
      : "linear-gradient(180deg, rgba(239,247,255,0.96) 0%, rgba(248,251,255,0.98) 100%)",
    padding: 12,
    display: "grid",
    gap: 6,
    minWidth: 0,
  };
}

function billingInputStyle(): React.CSSProperties {
  return {
    width: "100%",
    minHeight: 48,
    borderRadius: 14,
    border: "1px solid rgba(9,27,46,0.16)",
    background: "#FFFFFF",
    color: "#091B2E",
    padding: "0 12px",
    fontSize: 16,
    fontWeight: 800,
    boxSizing: "border-box",
  };
}

function factTile(): React.CSSProperties {
  return {
    borderRadius: 999,
    background: "rgba(255,255,255,0.08)",
    border: "1px solid rgba(214,228,242,0.16)",
    padding: "8px 10px",
    minHeight: 42,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    minWidth: 0,
  };
}

function statusBadge(status: unknown): React.CSSProperties {
  const text = cleanText(status).toLowerCase();
  const warning =
    text.includes("draft") ||
    text.includes("quote") ||
    text.includes("not") ||
    text.includes("needs") ||
    text.includes("pending") ||
    text.includes("optional") ||
    text.includes("read only");
  const danger = text.includes("suspended") || text.includes("expired") || text.includes("closed");
  const palette = danger
    ? { bg: "rgba(153,27,27,0.10)", color: "#991B1B", border: "rgba(153,27,27,0.20)" }
    : warning
    ? { bg: "rgba(146,94,8,0.11)", color: "#925E08", border: "rgba(146,94,8,0.22)" }
    : { bg: "rgba(22,101,52,0.10)", color: "#166534", border: "rgba(22,101,52,0.22)" };

  return {
    display: "inline-flex",
    alignItems: "center",
    maxWidth: "100%",
    boxSizing: "border-box",
    minHeight: 30,
    borderRadius: 999,
    padding: "6px 10px",
    background: palette.bg,
    color: palette.color,
    border: `1px solid ${palette.border}`,
    fontSize: 12,
    fontWeight: 900,
    textTransform: "capitalize",
    whiteSpace: "normal",
    overflowWrap: "anywhere",
    lineHeight: 1.2,
  };
}

function billingStepCard(
  step: string,
  title: string,
  detail: string,
  status: string,
  active = false
): React.ReactNode {
  return (
    <div
      key={`${step}-${title}`}
      style={{
        display: "grid",
        gridTemplateColumns: "34px minmax(0, 1fr)",
        gap: 10,
        alignItems: "start",
        padding: 12,
        borderRadius: 16,
        border: active ? "1px solid rgba(12,79,168,0.22)" : "1px solid rgba(9,27,46,0.10)",
        background: active ? "rgba(233,243,255,0.76)" : "rgba(255,255,255,0.74)",
        minWidth: 0,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 34,
          height: 34,
          borderRadius: 999,
          display: "grid",
          placeItems: "center",
          background: active ? "#0B63CE" : "#EEF4FB",
          color: active ? "#FFFFFF" : "#25415F",
          fontWeight: 950,
          fontSize: 13,
          boxShadow: active ? "0 8px 18px rgba(12,79,168,0.18)" : "none",
        }}
      >
        {step}
      </span>
      <span style={{ display: "grid", gap: 6, minWidth: 0 }}>
        <strong style={{ color: "#07172C", fontSize: 15, lineHeight: 1.18 }}>{title}</strong>
        <span style={{ ...helperText(), fontSize: 12.5, lineHeight: 1.45 }}>{detail}</span>
        <span style={{ ...statusBadge(status), justifySelf: "start" }}>{status}</span>
      </span>
    </div>
  );
}

function laneForAction(actionKey: unknown): string {
  const key = cleanText(actionKey).toLowerCase();
  if (!key || key.includes("setup") || key.includes("draft")) return "settings";
  if (key.includes("package") || key.includes("billing")) return "billing";
  if (key.includes("verify") || key.includes("verification")) return "verification";
  if (key.includes("review") || key.includes("governance")) return "governance";
  if (key.includes("member")) return "members";
  if (key.includes("module")) return "modules";
  if (key.includes("structure")) return "structure";
  return "structure";
}

function communityDomainOperatingStateCopy(status: {
  domain_status?: unknown;
  billing_status?: unknown;
  activation_status?: unknown;
  verification_status?: unknown;
}): OperatingStateCopy {
  const domainStatus = cleanText(status.domain_status, "draft").toLowerCase();
  const activationStatus = cleanText(status.activation_status).toLowerCase();
  const verificationStatus = cleanText(status.verification_status).toLowerCase();
  const waitingForActivation =
    domainStatus.includes("pending") ||
    activationStatus.includes("pending") ||
    activationStatus.includes("waiting");

  if (domainStatus.includes("closed")) {
    return {
      heading: "Domain closed",
      detail:
        "This Community Domain should be treated as closed. Authorized users may still need readable history, but normal operating actions should stay stopped.",
      nextStep: "Review owner/admin recovery before reopening any institutional work.",
      risk: "Do not present this domain as active, verified, renewable, or open for members.",
    };
  }

  if (domainStatus.includes("suspended")) {
    return {
      heading: "Domain suspended",
      detail:
        "This Community Domain is paused. History may remain visible to authorized users, but paid operating actions should not continue while suspension is unresolved.",
      nextStep: "Resolve the suspension or reactivation path before inviting more activity.",
      risk: "Do not treat suspended status as normal activation or verification.",
    };
  }

  if (domainStatus.includes("expired")) {
    return {
      heading: "Domain expired",
      detail:
        "The paid operating period appears expired. The domain may keep readable history, but active work should wait for renewal or reactivation.",
      nextStep: "Review renewal and billing before relying on this domain for live operations.",
      risk: "Do not accept expired status as proof that billing, renewal, or service access is current.",
    };
  }

  if (waitingForActivation) {
    return {
      heading: "Waiting for activation",
      detail:
        "The setup may be underway, but activation is not finished. A quote or payment instruction is still not the same as a live Community Domain.",
      nextStep: "Finish package, payment, activation, and authority checks in their separate owner/admin steps.",
      risk: "Do not call the institution active or verified until the live service record confirms it.",
    };
  }

  if (domainStatus.includes("active")) {
    if (verificationStatus === "verified") {
      return {
        heading: "Active operating domain",
        detail:
          "The domain is active and authority verification is recorded. Keep structure, members, governance, services, renewal, and evidence current.",
        nextStep: "Use readiness checks and operating areas to keep the system healthy.",
        risk: "Active still does not mean every service, payment, Trust Event, or evidence release is enabled.",
      };
    }
    return {
      heading: "Active, not verified",
      detail:
        "The domain can be operated by authorized members, but it must not be presented as a verified institution yet.",
      nextStep: "Run live domain work from the operating lanes. Use setup only to correct details or add verification evidence.",
      risk: "Do not let active billing or active setup language become a verification claim.",
    };
  }

  return {
    heading: "Draft setup",
    detail:
      "This Community Domain exists as a setup record. It is not launched, billed, activated, or verified yet.",
    nextStep: "Review package quote, structure, members, governance, services, and authority before launch.",
    risk: "Do not treat a draft as a live institution or a completed Community Domain.",
  };
}

function laneDisplayLabel(lane: unknown, fallback = "Lane"): string {
  const record = isUnknownRecord(lane) ? lane : {};
  const key = cleanText(record.lane_key).toLowerCase();
  const label = cleanText(record.label, fallback);
  if (key === "modules" || label.toLowerCase() === "modules") return "Services";
  if (key === "settings") return "Setup";
  return label;
}

function isCommunityDomainInSetup(status: unknown, domain: unknown): boolean {
  const statusRecord = isUnknownRecord(status) ? status : {};
  const domainRecord = isUnknownRecord(domain) ? domain : {};
  const domainStatus = compactStatus(statusRecord.domain_status || domainRecord.status).toLowerCase();
  const billingStatus = compactStatus(statusRecord.billing_status || domainRecord.billing_status).toLowerCase();
  const activationStatus = compactStatus(
    statusRecord.activation_status || domainRecord.activation_status
  ).toLowerCase();
  return (
    domainStatus.includes("draft") ||
    billingStatus.includes("quote") ||
    activationStatus.includes("not active") ||
    activationStatus.includes("waiting")
  );
}

function isCommunityDomainOperational(status: unknown, domain: unknown): boolean {
  const statusRecord = isUnknownRecord(status) ? status : {};
  const domainRecord = isUnknownRecord(domain) ? domain : {};
  const domainStatus = compactStatus(statusRecord.domain_status || domainRecord.status).toLowerCase();
  const billingStatus = compactStatus(statusRecord.billing_status || domainRecord.billing_status).toLowerCase();
  const activationStatus = compactStatus(
    statusRecord.activation_status || domainRecord.activation_status
  ).toLowerCase();
  const blockedDomain =
    domainStatus.includes("closed") ||
    domainStatus.includes("suspended") ||
    domainStatus.includes("expired");
  const billingReady =
    !billingStatus ||
    billingStatus.includes("active") ||
    billingStatus.includes("paid") ||
    billingStatus.includes("confirmed") ||
    billingStatus.includes("current");
  const activationReady =
    !activationStatus ||
    activationStatus.includes("active") ||
    activationStatus.includes("approved") ||
    activationStatus.includes("confirmed") ||
    activationStatus.includes("launched");
  const activationBlocked =
    activationStatus.includes("not active") ||
    activationStatus.includes("waiting") ||
    activationStatus.includes("pending");

  return (
    !blockedDomain &&
    domainStatus.includes("active") &&
    billingReady &&
    activationReady &&
    !activationBlocked
  );
}

function firstAvailableOperationalLaneKey(lanes: unknown[], status: unknown): string {
  const statusRecord = isUnknownRecord(status) ? status : {};
  const verificationStatus = compactStatus(statusRecord.verification_status).toLowerCase();
  const preferredKeys =
    verificationStatus === "verified"
      ? ["members", "structure", "modules", "governance", "billing"]
      : ["modules", "members", "structure", "governance", "billing"];
  const laneKeys = lanes
    .map((lane) => cleanText(isUnknownRecord(lane) ? lane.lane_key : ""))
    .filter(Boolean);
  return (
    preferredKeys.find((key) => laneKeys.includes(key)) ||
    laneKeys.find((key) => key !== "settings") ||
    "settings"
  );
}

function setupStepForLane(laneKey: string): SetupStepKey {
  const key = cleanText(laneKey, "settings").toLowerCase();
  if (key === "billing") return "payment";
  if (key === "modules") return "services";
  if (key === "members") return "members";
  if (key === "governance") return "governance";
  if (key === "structure") return "structure";
  if (key === "verification" || key === "evidence") return "evidence";
  return "identity";
}

function setupTemplateOptionForDraft(
  draft: CommunityDomainSetupDraft
): SetupTemplateOption {
  const templateKey = cleanText(draft.template_key).toLowerCase();
  const domainType = cleanText(draft.domain_type).toLowerCase();
  if (!templateKey && !domainType) {
    return SETUP_TEMPLATE_OPTIONS[0];
  }
  if (domainType === "other") {
    return SETUP_TEMPLATE_OPTIONS.find((option) => option.key === "other") || SETUP_TEMPLATE_OPTIONS[0];
  }
  return (
    SETUP_TEMPLATE_OPTIONS.find(
      (option) =>
        option.templateKey === templateKey || option.domainType === domainType
    ) || SETUP_TEMPLATE_OPTIONS[SETUP_TEMPLATE_OPTIONS.length - 1]
  );
}

function setupDomainNameCheckIsReady(
  setupDomainNameCheck: { status: string; domainName: string },
  draft: CommunityDomainSetupDraft
): boolean {
  return (
    setupDomainNameCheck.status === "ready" &&
    normalizedSetupText(setupDomainNameCheck.domainName) ===
      normalizedSetupText(draft.domain_name)
  );
}
function setupStepDisplay(
  step: SetupStepKey,
  draft: CommunityDomainSetupDraft
): { label: string; note: string } {
  const base =
    SETUP_STEP_OPTIONS.find((option) => option.key === step) ||
    SETUP_STEP_OPTIONS[0];
  const hasPackage = Boolean(
    cleanText(draft.domain_type) || cleanText(draft.template_key)
  );
  if (!hasPackage) return { label: base.label, note: base.note };

  const option = setupTemplateOptionForDraft(draft);
  if (option.key === "school") {
    if (step === "identity") return { label: "School identity", note: "Confirm the school name, domain code, category, location, and public profile." };
    if (step === "payment") return { label: "School payment handoff", note: "Keep subscription payment separate from school fees and parent payment records." };
    if (step === "evidence") return { label: "Owner authority evidence", note: "Record who has authority to set up the school domain." };
    if (step === "structure") return { label: "Campuses and classes", note: "Name the campuses, class levels, departments, and admin offices GSN should guide first." };
    if (step === "members") return { label: "Staff, parents, students", note: "Record the first people groups without importing every person at once." };
    if (step === "governance") return { label: "School decisions", note: "Capture who approves notices, fee records, attendance records, contacts, and setup changes." };
    if (step === "services") return { label: "School services", note: "Choose school tools such as notices, fee tracking, contact records, and attendance support." };
    return { label: "School launch check", note: "Check the school setup blockers before activation or pilot use." };
  }

  if (option.key === "church") {
    if (step === "identity") return { label: "Church identity", note: "Confirm the church name, domain code, category, location, and public profile." };
    if (step === "payment") return { label: "Church payment handoff", note: "Keep subscription payment separate from offerings, donations, levies, and programme collections." };
    if (step === "evidence") return { label: "Church authority evidence", note: "Record who has authority to set up the church or ministry domain." };
    if (step === "structure") return { label: "Branches and ministries", note: "Name the branches, departments, ministries, programmes, or fellowship groups GSN should guide first." };
    if (step === "members") return { label: "Leaders and members", note: "Record the first pastors, admins, workers, ministry leads, and member groups." };
    if (step === "governance") return { label: "Church decisions", note: "Capture who approves messages, attendance, offerings, response QR, welfare follow-up, and setup changes." };
    if (step === "services") return { label: "Church service tools", note: "Choose meeting tools such as official messages, attendance QR, offering QR, response QR, and church summaries." };
    return { label: "Church launch check", note: "Check the church setup blockers before activation or pilot use." };
  }

  if (option.key === "ngo") {
    if (step === "identity") return { label: "NGO identity", note: "Confirm the organisation name, domain code, category, location, and public profile." };
    if (step === "payment") return { label: "NGO payment handoff", note: "Keep subscription payment separate from donations, grants, support appeals, and beneficiary records." };
    if (step === "evidence") return { label: "Authority evidence", note: "Record who has authority to set up the charity, NGO, or project domain." };
    if (step === "structure") return { label: "Programmes and sites", note: "Name the programmes, locations, service areas, projects, or partner groups GSN should guide first." };
    if (step === "members") return { label: "Team and beneficiaries", note: "Record the first trustees, admins, volunteers, coordinators, partners, or beneficiary groups." };
    if (step === "governance") return { label: "Evidence decisions", note: "Capture who approves beneficiary outcomes, support records, notices, sponsor-safe reports, and setup changes." };
    if (step === "services") return { label: "Programme services", note: "Choose tools for notices, outcome records, evidence packs, support appeals, and sponsor-safe reporting." };
    return { label: "NGO launch check", note: "Check the programme setup blockers before activation or pilot use." };
  }

  if (option.key === "association") {
    if (step === "identity") return { label: "Association identity", note: "Confirm the association name, domain code, category, location, and public profile." };
    if (step === "payment") return { label: "Association payment handoff", note: "Keep subscription payment separate from dues, levies, savings groups, and member collections." };
    if (step === "evidence") return { label: "Association authority", note: "Record who has authority to set up the association, union, cooperative, or alumni domain." };
    if (step === "structure") return { label: "Units and committees", note: "Name the branches, committees, units, classes, chapters, or working groups GSN should guide first." };
    if (step === "members") return { label: "Officials and members", note: "Record the first executives, admins, committee leads, and member groups." };
    if (step === "governance") return { label: "Committee decisions", note: "Capture who approves members, dues, notices, records, disputes, and setup changes." };
    if (step === "services") return { label: "Member services", note: "Choose tools for notices, dues or levies, marketplace activity, records, and member support." };
    return { label: "Association launch check", note: "Check the association setup blockers before activation or pilot use." };
  }

  if (option.key === "other") {
    if (step === "identity") return { label: "Custom identity", note: "Describe the organisation clearly so GSN can adapt the setup package." };
    if (step === "payment") return { label: "Custom payment handoff", note: "Keep subscription payment separate from the organisation's own collections or service payments." };
    if (step === "evidence") return { label: "Custom authority evidence", note: "Record who has authority to request and manage this custom domain." };
    if (step === "structure") return { label: "Custom structure", note: "Describe the first units, groups, locations, or service areas GSN should support." };
    if (step === "members") return { label: "Custom people groups", note: "Describe the first admins, coordinators, members, clients, or contacts." };
    if (step === "governance") return { label: "Custom decisions", note: "Capture who approves access, records, notices, payments, and setup changes." };
    if (step === "services") return { label: "Custom services", note: "Choose only the shared GSN services that fit this organisation first." };
    return { label: "Custom launch check", note: "Check the remaining blockers before activation or pilot use." };
  }

  return { label: base.label, note: base.note };
}
function setupStepPlaceholder(
  step: SetupStepKey,
  domain: unknown,
  draft: CommunityDomainSetupDraft
): string {
  const pillar = isPillarOfHopeDomain(domain, draft);
  if (pillar) {
    if (step === "structure") {
      return "Example: trustees, family support team, Saturday fitness, food support, household items, health seminars.";
    }
    if (step === "members") {
      return "Example: founder, trustees, volunteers, Snapfit partner contact, food-support coordinators.";
    }
    if (step === "governance") {
      return "Example: who approves members, notices, donations evidence, programme records, and service changes.";
    }
    return "Example: fitness, food support, household items, women's health seminars, notices, spotlight, records.";
  }

  const hasPackage = Boolean(
    cleanText(draft.domain_type) || cleanText(draft.template_key)
  );
  if (hasPackage) {
    const option = setupTemplateOptionForDraft(draft);
    if (option.key === "school") {
      if (step === "structure") return "Example: campus one nursery/primary, campus two college, campus three combined, classes, admin office.";
      if (step === "members") return "Example: proprietor, heads, bursar, teachers, admin staff, parents/guardians, student groups.";
      if (step === "governance") return "Example: who approves notices, fee follow-up, attendance scans, contact changes, and campus decisions.";
      return "Example: parent notices, school-fee tracking, guardian contacts, staff attendance, student arrival/closing notification.";
    }
    if (option.key === "church") {
      if (step === "structure") return "Example: main branch, youth ministry, women ministry, choir, welfare team, programme groups.";
      if (step === "members") return "Example: pastor, secretary, treasurer, ministry leads, workers, members, welfare contacts.";
      if (step === "governance") return "Example: who approves official messages, offerings QR, attendance QR, response follow-up, and welfare records.";
      return "Example: service message QR, attendance QR, offering QR, response QR, pastoral follow-up, monthly church summary.";
    }
    if (option.key === "ngo") {
      if (step === "structure") return "Example: food support, fitness, household items, health seminar, partner locations, project areas.";
      if (step === "members") return "Example: founder, trustees, volunteers, coordinators, partner contacts, beneficiary groups.";
      if (step === "governance") return "Example: who approves beneficiary records, support evidence, sponsor-safe reports, notices, and programme changes.";
      return "Example: beneficiary outcome records, public-safe notices, support appeal QR, sponsor summaries, evidence packs.";
    }
    if (option.key === "association") {
      if (step === "structure") return "Example: executive committee, chapters, branches, class set, welfare committee, finance committee.";
      if (step === "members") return "Example: chair, secretary, treasurer, admins, committee leads, ordinary members, reviewers.";
      if (step === "governance") return "Example: who approves members, dues or levies, notices, records, disputes, and committee changes.";
      return "Example: notices, dues or levies, marketplace activity, Demand Box, records, member support, reports.";
    }
    if (option.key === "other") {
      if (step === "structure") return "Describe the first locations, teams, branches, service areas, or groups this organisation uses.";
      if (step === "members") return "Describe the first admins, coordinators, members, clients, contacts, or reviewers.";
      if (step === "governance") return "Describe who approves access, notices, records, payments, support, and setup changes.";
      return "Describe the services and records this organisation needs GSN to support first.";
    }
  }

  if (step === "structure") {
    return "Example: main office, branches, departments, teams, programme groups, or service areas.";
  }
  if (step === "members") {
    return "Example: owner, first admins, staff, volunteers, coordinators, trusted community contacts.";
  }
  if (step === "governance") {
    return "Example: who can approve settings, members, evidence, notices, and major changes.";
  }
  return "Example: marketplace, notices, verification, records, analytics, vault, shop, spotlight.";
}
function reviewStatusCounts(items: ActionReviewItem[]): Record<string, number> {
  return items.reduce<Record<string, number>>((counts, item) => {
    const status = cleanText(item.status, "unknown").toLowerCase();
    counts[status] = (counts[status] || 0) + 1;
    return counts;
  }, {});
}

function isSelfServiceMembershipAccessRequest(review: ActionReviewItem): boolean {
  const requestedBy = cleanText(review.requested_by_user_id);
  const subjectUser = cleanText(review.subject_user_id);
  const targetUser = cleanText(review.target_id);
  const payloadUser = cleanText(review.payload?.user_id);
  const payloadHasRole = Object.prototype.hasOwnProperty.call(review.payload || {}, "role");
  const payloadHasStatus = Object.prototype.hasOwnProperty.call(review.payload || {}, "status");
  const payloadRole = cleanText(review.payload?.role).toLowerCase();
  const payloadStatus = cleanText(review.payload?.status).toLowerCase();
  return (
    cleanText(review.action_key) === "domain_member.upsert" &&
    cleanText(review.target_type) === "domain_member" &&
    Object.prototype.hasOwnProperty.call(review.payload || {}, "previous_status") &&
    payloadHasRole &&
    payloadRole === "member" &&
    payloadHasStatus &&
    payloadStatus === "active" &&
    Boolean(requestedBy) &&
    requestedBy === subjectUser &&
    requestedBy === targetUser &&
    requestedBy === payloadUser
  );
}

function mergeActionReviews(...groups: ActionReviewItem[][]): ActionReviewItem[] {
  const byId = new Map<string, ActionReviewItem>();
  groups.flat().forEach((item) => {
    const id = cleanText(item.id);
    if (id) byId.set(id, item);
  });
  return Array.from(byId.values());
}

function actionReviewSortValue(item: ActionReviewItem): number {
  const updatedAt = Date.parse(cleanText(item.updated_at));
  if (Number.isFinite(updatedAt)) return updatedAt;
  const createdAt = Date.parse(cleanText(item.created_at));
  if (Number.isFinite(createdAt)) return createdAt;
  return 0;
}

function actionReviewIdValue(item: ActionReviewItem): number {
  const reviewId = Number(item.id);
  return Number.isFinite(reviewId) ? reviewId : 0;
}

function compareActionReviewsNewest(left: ActionReviewItem, right: ActionReviewItem): number {
  const timeDelta = actionReviewSortValue(right) - actionReviewSortValue(left);
  if (timeDelta !== 0) return timeDelta;
  return actionReviewIdValue(right) - actionReviewIdValue(left);
}

function latestRelevantMembershipRequest(items: ActionReviewItem[]): ActionReviewItem | null {
  const openStatuses = new Set(["pending", "pending_review", "needs_changes", "approved"]);
  const supersededParentIds = new Set(
    items.map((item) => cleanText(item.parent_review_id)).filter(Boolean)
  );
  const currentItems = items
    .filter((item) => !supersededParentIds.has(cleanText(item.id)))
    .sort(compareActionReviewsNewest);
  const allItems = [...items].sort(compareActionReviewsNewest);
  return (
    currentItems.find((item) =>
      openStatuses.has(cleanText(item.status).toLowerCase())
    ) ||
    currentItems[0] ||
    allItems.find((item) =>
      openStatuses.has(cleanText(item.status).toLowerCase())
    ) ||
    allItems[0] ||
    null
  );
}

function accessRequestSortPriority(item: ActionReviewItem): number {
  const status = cleanText(item.status).toLowerCase();
  if (status === "approved") return 0;
  if (status === "pending_review") return 1;
  if (status === "pending") return 2;
  return 3;
}

function sortMembershipAccessRequests(items: ActionReviewItem[]): ActionReviewItem[] {
  return [...items].sort((left, right) => {
    const priorityDelta =
      accessRequestSortPriority(left) - accessRequestSortPriority(right);
    if (priorityDelta !== 0) return priorityDelta;
    return compareActionReviewsNewest(left, right);
  });
}

export default function CommunityDomainDashboardPage() {
  const params = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const communityDomainId = cleanText(params.communityDomainId || params.id);
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [dashboardRouteId, setDashboardRouteId] = useState("");
  const [domainItems, setDomainItems] = useState<UnknownRecord[]>([]);
  const [reviewerQueue, setReviewerQueue] = useState<ActionReviewItem[]>([]);
  const [ownMembershipRequests, setOwnMembershipRequests] = useState<ActionReviewItem[]>([]);
  const [membershipRequestLineage, setMembershipRequestLineage] = useState<ActionReviewItem[]>([]);
  const [loadingMembershipRequestLineage, setLoadingMembershipRequestLineage] =
    useState(false);
  const [placementSummary, setPlacementSummary] = useState<MemberPlacementSummarySurface | null>(null);
  const [domainMemberRows, setDomainMemberRows] = useState<UnknownRecord[]>([]);
  const [schoolFeeExpectedPaymentRows, setSchoolFeeExpectedPaymentRows] = useState<UnknownRecord[]>([]);
  const [schoolFeeExpectedPaymentSummary, setSchoolFeeExpectedPaymentSummary] = useState<UnknownRecord | null>(null);
  const [schoolGuardianContactRows, setSchoolGuardianContactRows] = useState<UnknownRecord[]>([]);
  const [schoolGuardianContactSummary, setSchoolGuardianContactSummary] = useState<UnknownRecord | null>(null);
  const [busySchoolFeeExpectedPayment, setBusySchoolFeeExpectedPayment] = useState(false);
  const [busySchoolGuardianContact, setBusySchoolGuardianContact] = useState(false);
  const [nodeTree, setNodeTree] = useState<StructureNode[]>([]);
  const [moduleScopeReadiness, setModuleScopeReadiness] = useState<ModuleScopeReadinessSurface | null>(null);
  const [setupReadiness, setSetupReadiness] = useState<SetupReadinessSurface | null>(null);
  const [setupPlan, setSetupPlan] = useState<SetupPlanSurface | null>(null);
  const [capacityPlan, setCapacityPlan] = useState<CapacityPlanSurface | null>(null);
  const [governanceCoverage, setGovernanceCoverage] = useState<GovernanceCoverageSurface | null>(null);
  const [delegationMap, setDelegationMap] = useState<DelegationMapSurface | null>(null);
  const [periodSummary, setPeriodSummary] = useState<UnknownRecord | null>(null);
  const [sponsorSummary, setSponsorSummary] = useState<UnknownRecord | null>(null);
  const [busySponsorExportCopy, setBusySponsorExportCopy] = useState(false);
  const [busyCommunityValueReportPdf, setBusyCommunityValueReportPdf] = useState(false);
  const [communityValueReportAudience, setCommunityValueReportAudience] =
    useState<CommunityValueReportAudienceKey>("sponsor_safe");
  const [communityValueReportPeriod, setCommunityValueReportPeriod] =
    useState<CommunityValueReportPeriodKey>("last_30_days");
  const [activityCatalogue, setActivityCatalogue] = useState<RealLifeActivityCatalogueOption[]>([]);
  const [activityRows, setActivityRows] = useState<RealLifeActivityRecordRow[]>([]);
  const [activityAttentionRows, setActivityAttentionRows] = useState<RealLifeActivityRecordRow[]>([]);
  const [activityAttentionSummary, setActivityAttentionSummary] =
    useState<RealLifeActivityAttentionSummary | null>(null);
  const [beneficiaryOutcomeRows, setBeneficiaryOutcomeRows] = useState<RealLifeBeneficiaryOutcomeRow[]>([]);
  const [beneficiaryCorrectionRows, setBeneficiaryCorrectionRows] = useState<UnknownRecord[]>([]);
  const [beneficiaryCorrectionDecisionByOutcomeId, setBeneficiaryCorrectionDecisionByOutcomeId] =
    useState<Record<string, string>>({});
  const [beneficiaryCorrectionNoteByOutcomeId, setBeneficiaryCorrectionNoteByOutcomeId] =
    useState<Record<string, string>>({});
  const [rolloutPlan, setRolloutPlan] = useState<RolloutPlanSurface | null>(null);
  const [activityMap, setActivityMap] = useState<ActivityMapSurface | null>(null);
  const [activityGroupReadiness, setActivityGroupReadiness] = useState<ActivityGroupReadinessSurface | null>(null);
  const [memberVerificationMap, setMemberVerificationMap] = useState<MemberVerificationMapSurface | null>(null);
  const [networkExchangeMap, setNetworkExchangeMap] = useState<ServiceBoundaryMapSurface | null>(null);
  const [recordPrivacyMap, setRecordPrivacyMap] = useState<ServiceBoundaryMapSurface | null>(null);
  const [configurationMap, setConfigurationMap] = useState<ServiceBoundaryMapSurface | null>(null);
  const [complianceMap, setComplianceMap] = useState<ServiceBoundaryMapSurface | null>(null);
  const [appealReadiness, setAppealReadiness] = useState<ServiceBoundaryMapSurface | null>(null);
  const [serviceSettingsProjection, setServiceSettingsProjection] = useState<ServiceSettingsProjectionSurface | null>(null);
  const [economicParticipation, setEconomicParticipation] = useState<EconomicParticipationSurface | null>(null);
  const [networkPresence, setNetworkPresence] = useState<NetworkPresenceSurface | null>(null);
  const [nodeAutonomyMap, setNodeAutonomyMap] = useState<NodeProjectionMapSurface | null>(null);
  const [nodeEconomicMap, setNodeEconomicMap] = useState<NodeProjectionMapSurface | null>(null);
  const [nodeActivityMap, setNodeActivityMap] = useState<NodeProjectionMapSurface | null>(null);
  const [nodeTrustMap, setNodeTrustMap] = useState<NodeProjectionMapSurface | null>(null);
  const [nodeParticipationMap, setNodeParticipationMap] = useState<NodeProjectionMapSurface | null>(null);
  const [nodeServiceMap, setNodeServiceMap] = useState<NodeProjectionMapSurface | null>(null);
  const [nodePrivacyMap, setNodePrivacyMap] = useState<NodeProjectionMapSurface | null>(null);
  const [nodeAnalyticsMap, setNodeAnalyticsMap] = useState<NodeProjectionMapSurface | null>(null);
  const [nodeDomainBoundaryMap, setNodeDomainBoundaryMap] = useState<NodeProjectionMapSurface | null>(null);
  const [nodeEvidenceAuthorityMap, setNodeEvidenceAuthorityMap] = useState<NodeProjectionMapSurface | null>(null);
  const [nodeCommunicationMap, setNodeCommunicationMap] = useState<NodeProjectionMapSurface | null>(null);
  const [nodeVaultMap, setNodeVaultMap] = useState<NodeProjectionMapSurface | null>(null);
  const [nodeScheduledActivityMap, setNodeScheduledActivityMap] = useState<NodeProjectionMapSurface | null>(null);
  const [nodePaidActivityMap, setNodePaidActivityMap] = useState<NodeProjectionMapSurface | null>(null);
  const [evidenceRecordReadiness, setEvidenceRecordReadiness] = useState<TrustEvidenceReadinessMapSurface | null>(null);
  const [evidenceReleaseReadiness, setEvidenceReleaseReadiness] = useState<TrustEvidenceReadinessMapSurface | null>(null);
  const [trustRelayReadiness, setTrustRelayReadiness] = useState<TrustEvidenceReadinessMapSurface | null>(null);
  const [notificationScopeReadiness, setNotificationScopeReadiness] = useState<TrustEvidenceReadinessMapSurface | null>(null);
  const [trustMobility, setTrustMobility] = useState<TrustEvidenceReadinessMapSurface | null>(null);
  const [institutionalProfile, setInstitutionalProfile] = useState<InstitutionalProfileSurface | null>(null);
  const [socialBridge, setSocialBridge] = useState<SocialBridgeSurface | null>(null);
  const [affiliationReadiness, setAffiliationReadiness] = useState<IdentityReadinessMapSurface | null>(null);
  const [subscriptionLifecycle, setSubscriptionLifecycle] = useState<SubscriptionLifecycleSurface | null>(null);
  const [quote, setQuote] = useState<BillingQuoteSurface | null>(null);
  const [domainPayment, setDomainPayment] = useState<DomainPaymentSurface | null>(null);
  const [collectionInstructionRows, setCollectionInstructionRows] = useState<UnknownRecord[]>([]);
  const [collectionInstructionDraft, setCollectionInstructionDraft] =
    useState<CollectionInstructionDraft>(() => emptyCollectionInstructionDraft());
  const [collectionInstructionPanelOpen, setCollectionInstructionPanelOpen] = useState(false);
  const [busyCollectionInstruction, setBusyCollectionInstruction] = useState(false);
  const [collectionInstructionCopied, setCollectionInstructionCopied] = useState(false);
  const [attendanceSessionRows, setAttendanceSessionRows] = useState<UnknownRecord[]>([]);
  const [attendanceSessionDraft, setAttendanceSessionDraft] =
    useState<AttendanceSessionDraft>(() => emptyAttendanceSessionDraft());
  const [busyAttendanceSession, setBusyAttendanceSession] = useState(false);
  const [attendanceSessionCopied, setAttendanceSessionCopied] = useState(false);
  const [responseChannelRows, setResponseChannelRows] = useState<UnknownRecord[]>([]);
  const [responseChannelDraft, setResponseChannelDraft] =
    useState<ResponseChannelDraft>(() => emptyResponseChannelDraft());
  const [busyResponseChannel, setBusyResponseChannel] = useState(false);
  const [responseChannelCopied, setResponseChannelCopied] = useState(false);
  const [setupEvidence, setSetupEvidence] = useState<UnknownRecord | null>(null);
  const [setupEvidenceFile, setSetupEvidenceFile] = useState<File | null>(null);
  const [communityLinkClanRows, setCommunityLinkClanRows] = useState<CommunityLinkClanRow[]>([]);
  const [paymentClanIdDraft, setPaymentClanIdDraft] = useState("");
  const [creatingDomainMarketplace, setCreatingDomainMarketplace] = useState(false);
  const [quoteAmount, setQuoteAmount] = useState("");
  const [quoteCurrency, setQuoteCurrency] = useState("GBP");
  const [quoteNote, setQuoteNote] = useState("");
  const [billingSettlementCountry, setBillingSettlementCountry] = useState("GB");
  const [communityPayInSettlement, setCommunityPayInSettlement] =
    useState<CommunityMoneySettlement | null>(null);
  const [communityPayInDraft, setCommunityPayInDraft] =
    useState<CommunityDomainPayInDraft>(() => emptyCommunityDomainPayInDraft("GB", "GBP"));
  const [communityPayInLoading, setCommunityPayInLoading] = useState(false);
  const [communityPayInSaving, setCommunityPayInSaving] = useState(false);
  const [activeBillingTask, setActiveBillingTask] =
    useState<BillingTaskKey>("payment_code");
  const [billingTaskChooserOpen, setBillingTaskChooserOpen] = useState(false);
  const [billingPaymentGroupChooserOpen, setBillingPaymentGroupChooserOpen] =
    useState(false);
  const [billingPaymentStepChooserOpen, setBillingPaymentStepChooserOpen] =
    useState(false);
  const [billingAccountTaskChooserOpen, setBillingAccountTaskChooserOpen] =
    useState(false);
  const [activeBillingAccountTask, setActiveBillingAccountTask] =
    useState<BillingAccountTaskKey>("summary");
  const [activeBillingPaymentTask, setActiveBillingPaymentTask] =
    useState<BillingPaymentTaskKey>("reference");
  const [setupDraft, setSetupDraft] = useState<CommunityDomainSetupDraft>(
    () => setupDraftFromDomain(null)
  );
  const [activeSetupStep, setActiveSetupStep] = useState<SetupStepKey>("identity");
  const [setupCompletionSavedAt, setSetupCompletionSavedAt] = useState("");
  const [featurePolicyLockedAt, setFeaturePolicyLockedAt] = useState("");
  const [lockedFeaturePolicy, setLockedFeaturePolicy] =
    useState<DomainFeaturePolicyConfig | null>(null);
  const [lockedFeaturePolicyLoadedAt, setLockedFeaturePolicyLoadedAt] = useState("");
  const [activeLane, setActiveLane] = useState("settings");
  const [setupJourneyMode, setSetupJourneyMode] = useState<"setup" | "edit">(
    "setup"
  );
  const [setupWorkspaceOpen, setSetupWorkspaceOpen] = useState(false);
  const [activeSetupOverviewTask, setActiveSetupOverviewTask] =
    useState<SetupOverviewTaskKey>("next_setup");
  const [activeSetupNoticeTask, setActiveSetupNoticeTask] =
    useState<SetupNoticeTaskKey>("recent");
  const [setupOverviewGroupChooserOpen, setSetupOverviewGroupChooserOpen] =
    useState(false);
  const [setupOverviewTaskChooserOpen, setSetupOverviewTaskChooserOpen] =
    useState(false);
  const [setupNoticeTaskChooserOpen, setSetupNoticeTaskChooserOpen] =
    useState(false);
  const [setupLaunchProgressOpen, setSetupLaunchProgressOpen] = useState(false);
  const [setupLaunchEditOpen, setSetupLaunchEditOpen] = useState(false);
  const [setupEvidenceListOpen, setSetupEvidenceListOpen] = useState(false);
  const [activeOperatingSummaryTask, setActiveOperatingSummaryTask] =
    useState<OperatingSummaryTaskKey>("next_action");
  const [activeSetupWorkbenchTask, setActiveSetupWorkbenchTask] =
    useState<SetupWorkbenchTaskKey>("step");
  const [activeSetupAccessTask, setActiveSetupAccessTask] =
    useState<SetupAccessTaskKey>("summary");
  const [setupWorkbenchChooserOpen, setSetupWorkbenchChooserOpen] =
    useState(false);
  const [setupAccessTaskChooserOpen, setSetupAccessTaskChooserOpen] =
    useState(false);
  const [setupEditGroupChooserOpen, setSetupEditGroupChooserOpen] =
    useState(false);
  const [setupEditStepChooserOpen, setSetupEditStepChooserOpen] =
    useState(false);
  const [activeSetupFeaturePolicyRule, setActiveSetupFeaturePolicyRule] =
    useState<DomainFeaturePolicyKey>("announcement_board");
  const [setupFeaturePolicyRuleChooserOpen, setSetupFeaturePolicyRuleChooserOpen] =
    useState(false);
  const [setupFeaturePolicyNotesOpen, setSetupFeaturePolicyNotesOpen] =
    useState(false);
  const [setupSpotlightSlotsOpen, setSetupSpotlightSlotsOpen] = useState(false);
  const [setupPackageEditOpen, setSetupPackageEditOpen] = useState(false);
  const [showAdvancedTools, setShowAdvancedTools] = useState(false);
  const [operatingAreaPickerOpen, setOperatingAreaPickerOpen] = useState(false);
  const [commandGuidanceOpen, setCommandGuidanceOpen] = useState(false);
  const [domainCommandMenuOpen, setDomainCommandMenuOpen] = useState(false);
  const [activeDomainCommandGroup, setActiveDomainCommandGroup] =
    useState<DomainCommandGroupKey | null>(null);
  const [workSurfaceNotesOpen, setWorkSurfaceNotesOpen] = useState(false);
  const [operatingSummaryNotesOpen, setOperatingSummaryNotesOpen] = useState(false);
  const [operatingSummaryGroupChooserOpen, setOperatingSummaryGroupChooserOpen] =
    useState(false);
  const [operatingSummaryTaskChooserOpen, setOperatingSummaryTaskChooserOpen] =
    useState(false);
  const [serviceStageChooserOpen, setServiceStageChooserOpen] = useState(false);
  const [servicePacketChooserOpen, setServicePacketChooserOpen] = useState(false);
  const [serviceRuleDetailsOpen, setServiceRuleDetailsOpen] = useState(false);
  const [structureStageChooserOpen, setStructureStageChooserOpen] = useState(false);
  const [structurePacketChooserOpen, setStructurePacketChooserOpen] = useState(false);
  const [memberStageChooserOpen, setMemberStageChooserOpen] = useState(false);
  const [memberPacketChooserOpen, setMemberPacketChooserOpen] = useState(false);
  const [memberRosterTaskChooserOpen, setMemberRosterTaskChooserOpen] =
    useState(false);
  const [governanceGroupChooserOpen, setGovernanceGroupChooserOpen] =
    useState(false);
  const [governanceTaskChooserOpen, setGovernanceTaskChooserOpen] = useState(false);
  const [realLifeRecordTypeChooserOpen, setRealLifeRecordTypeChooserOpen] =
    useState(false);
  const [activeStructureDetail, setActiveStructureDetail] =
    useState<StructureDetailKey>("preview");
  const [activeServiceDetail, setActiveServiceDetail] =
    useState<ServiceDetailKey>("readiness");
  const [activeMemberDetail, setActiveMemberDetail] =
    useState<MemberDetailKey>("readiness");
  const [activeMemberRosterTask, setActiveMemberRosterTask] =
    useState<MemberRosterTaskKey>("summary");
  const [activeGovernanceTask, setActiveGovernanceTask] =
    useState<GovernanceTaskKey>("readiness");
  const [activeDirectorSummaryTask, setActiveDirectorSummaryTask] =
    useState<DirectorSummaryTaskKey>("overview");
  const [activeSponsorSummaryTask, setActiveSponsorSummaryTask] =
    useState<SponsorSummaryTaskKey>("overview");
  const [directorSummaryTaskChooserOpen, setDirectorSummaryTaskChooserOpen] =
    useState(false);
  const [sponsorSummaryTaskChooserOpen, setSponsorSummaryTaskChooserOpen] =
    useState(false);
  const [activeRealLifeRecordTask, setActiveRealLifeRecordTask] =
    useState<RealLifeRecordTask | null>(null);
  const [activeActivityRecordTask, setActiveActivityRecordTask] =
    useState<ActivityRecordTaskKey>("record");
  const [activityRecordTaskChooserOpen, setActivityRecordTaskChooserOpen] =
    useState(false);
  const [activeActivityRecordStage, setActiveActivityRecordStage] =
    useState<ActivityRecordStageKey>("person");
  const [activityRecordStageChooserOpen, setActivityRecordStageChooserOpen] =
    useState(false);
  const [activeBeneficiaryOutcomeTask, setActiveBeneficiaryOutcomeTask] =
    useState<BeneficiaryOutcomeTaskKey>("record");
  const [beneficiaryOutcomeTaskChooserOpen, setBeneficiaryOutcomeTaskChooserOpen] =
    useState(false);
  const [activeBeneficiaryOutcomeRecordStage, setActiveBeneficiaryOutcomeRecordStage] =
    useState<BeneficiaryOutcomeRecordStageKey>("person");
  const [
    beneficiaryOutcomeRecordStageChooserOpen,
    setBeneficiaryOutcomeRecordStageChooserOpen,
  ] = useState(false);
  const [
    beneficiaryOutcomeRecentPacketById,
    setBeneficiaryOutcomeRecentPacketById,
  ] = useState<Record<string, BeneficiaryOutcomeRecentPacketKey>>({});
  const [
    beneficiaryOutcomeRecentPacketChooserOpenById,
    setBeneficiaryOutcomeRecentPacketChooserOpenById,
  ] = useState<Record<string, boolean>>({});
  const [
    beneficiaryOutcomeSummaryDetailsOpenById,
    setBeneficiaryOutcomeSummaryDetailsOpenById,
  ] = useState<Record<string, boolean>>({});
  const [
    beneficiaryOutcomeConfirmationActionById,
    setBeneficiaryOutcomeConfirmationActionById,
  ] = useState<Record<string, BeneficiaryOutcomeConfirmationActionKey>>({});
  const [
    beneficiaryOutcomeConfirmationActionChooserOpenById,
    setBeneficiaryOutcomeConfirmationActionChooserOpenById,
  ] = useState<Record<string, boolean>>({});
  const [
    beneficiaryOutcomeConfirmationActionOpenById,
    setBeneficiaryOutcomeConfirmationActionOpenById,
  ] = useState<Record<string, boolean>>({});
  const [
    beneficiaryOutcomeContactActionById,
    setBeneficiaryOutcomeContactActionById,
  ] = useState<Record<string, BeneficiaryOutcomeContactActionKey>>({});
  const [
    beneficiaryOutcomeContactActionChooserOpenById,
    setBeneficiaryOutcomeContactActionChooserOpenById,
  ] = useState<Record<string, boolean>>({});
  const [
    beneficiaryOutcomeContactActionOpenById,
    setBeneficiaryOutcomeContactActionOpenById,
  ] = useState<Record<string, boolean>>({});
  const [
    beneficiaryOutcomeReceiptFormOpenById,
    setBeneficiaryOutcomeReceiptFormOpenById,
  ] = useState<Record<string, boolean>>({});
  const [
    beneficiaryOutcomeDeliveryNotesOpenById,
    setBeneficiaryOutcomeDeliveryNotesOpenById,
  ] = useState<Record<string, boolean>>({});
  const [loadedReadinessLanes, setLoadedReadinessLanes] = useState<Record<string, boolean>>({});
  const [loadingReadinessLanes, setLoadingReadinessLanes] = useState<Record<string, boolean>>({});
  const readinessLoadSequence = useRef(0);
  const readinessLoadIds = useRef<Record<string, number>>({});
  const readinessLoadPromises = useRef<Record<string, Promise<unknown>>>({});
  const [loading, setLoading] = useState(true);
  const [loadingQueue, setLoadingQueue] = useState(false);
  const [busyQuote, setBusyQuote] = useState(false);
  const [busyDomainPayment, setBusyDomainPayment] = useState(false);
  const [busyProfileSave, setBusyProfileSave] = useState(false);
  const [busySetupDomainCheck, setBusySetupDomainCheck] = useState(false);
  const [busySetupEvidence, setBusySetupEvidence] = useState(false);
  const [busySetupEditorDelegate, setBusySetupEditorDelegate] = useState(false);
  const [setupEditorSubject, setSetupEditorSubject] = useState("");
  const [setupEditorNote, setSetupEditorNote] = useState("");
  const [setupEditorResult, setSetupEditorResult] = useState<UnknownRecord | null>(null);
  const [busyMembershipRequest, setBusyMembershipRequest] = useState(false);
  const [busyMemberStatusId, setBusyMemberStatusId] = useState<string | null>(null);
  const [busyActivityRecord, setBusyActivityRecord] = useState(false);
  const [activityDraft, setActivityDraft] = useState<CommunityDomainActivityDraft>(
    () => emptyCommunityDomainActivityDraft()
  );
  const [busyBeneficiaryOutcomeRecord, setBusyBeneficiaryOutcomeRecord] =
    useState(false);
  const [busyOutcomeConfirmationLinkId, setBusyOutcomeConfirmationLinkId] =
    useState("");
  const [beneficiaryDeliveryPackByOutcomeId, setBeneficiaryDeliveryPackByOutcomeId] =
    useState<Record<string, RealLifeBeneficiaryOutcomeRelatedRecord>>({});
  const [beneficiaryDeliveryReceiptDraftByOutcomeId, setBeneficiaryDeliveryReceiptDraftByOutcomeId] =
    useState<Record<string, BeneficiaryDeliveryReceiptDraft>>({});
  const [beneficiaryContactConsentDraftByOutcomeId, setBeneficiaryContactConsentDraftByOutcomeId] =
    useState<Record<string, BeneficiaryContactConsentDraft>>({});
  const [beneficiaryContactConsentWithdrawalDraftByOutcomeId, setBeneficiaryContactConsentWithdrawalDraftByOutcomeId] =
    useState<Record<string, BeneficiaryContactConsentWithdrawalDraft>>({});
  const [beneficiaryDeliveryReceiptCorrectionDraftByOutcomeId, setBeneficiaryDeliveryReceiptCorrectionDraftByOutcomeId] =
    useState<Record<string, BeneficiaryDeliveryReceiptCorrectionDraft>>({});
  const [busyOutcomeDeliveryReceiptId, setBusyOutcomeDeliveryReceiptId] =
    useState("");
  const [busyOutcomeDeliveryReceiptCorrectionId, setBusyOutcomeDeliveryReceiptCorrectionId] =
    useState("");
  const [busyOutcomeContactConsentId, setBusyOutcomeContactConsentId] =
    useState("");
  const [busyOutcomeContactConsentWithdrawalId, setBusyOutcomeContactConsentWithdrawalId] =
    useState("");
  const [busyOutcomeProviderSendId, setBusyOutcomeProviderSendId] =
    useState("");
  const [busyOutcomeCorrectionReviewId, setBusyOutcomeCorrectionReviewId] =
    useState("");
  const [beneficiaryOutcomeDraft, setBeneficiaryOutcomeDraft] =
    useState<CommunityDomainOutcomeDraft>(() => emptyCommunityDomainOutcomeDraft());
  const [busyReviewId, setBusyReviewId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [setupDomainNameCheck, setSetupDomainNameCheck] =
    useState<SetupDomainNameCheckState>({
      status: "idle",
      domainName: "",
      message: "Check the domain code before saving a changed name.",
    });
  const [domainNotices, setDomainNotices] = useState<CommunityDomainNoticeItem[]>([]);
  const [domainNoticeFeatureMode, setDomainNoticeFeatureMode] =
    useState<DomainFeaturePolicyMode>("admin_only");
  const [domainNoticesLoading, setDomainNoticesLoading] = useState(false);
  const [domainNoticeModalOpen, setDomainNoticeModalOpen] = useState(false);
  const [domainNoticePosting, setDomainNoticePosting] = useState(false);
  const [serviceFlowGuideOpen, setServiceFlowGuideOpen] = useState(false);
  const [serviceFlowGuideDismissed, setServiceFlowGuideDismissed] = useState(false);
  const [serviceFlowGuidePromptReason, setServiceFlowGuidePromptReason] = useState("");
  const mountedRef = useRef(true);
  const activeCommunityDomainIdRef = useRef(communityDomainId);
  const commandSurfaceRef = useRef<HTMLElement | null>(null);
  const workSurfaceRef = useRef<HTMLElement | null>(null);
  const focusWorkSurfaceAfterOpenRef = useRef(false);
  const dashboardLoadSequence = useRef(0);
  const reviewerQueueLoadSequence = useRef(0);
  const membershipRequestLoadSequence = useRef(0);
  const membershipRequestLineageLoadSequence = useRef(0);

  useEffect(() => {
    activeCommunityDomainIdRef.current = communityDomainId;
  }, [communityDomainId]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      dashboardLoadSequence.current += 1;
      reviewerQueueLoadSequence.current += 1;
      membershipRequestLoadSequence.current += 1;
      membershipRequestLineageLoadSequence.current += 1;
    };
  }, []);

  const isCurrentDomainRequest = useCallback((domainId: string) => {
    return (
      mountedRef.current &&
      cleanText(activeCommunityDomainIdRef.current) === cleanText(domainId)
    );
  }, []);

  const loadLockedFeaturePolicy = useCallback(
    async (domainId = communityDomainId) => {
      const requestDomainId = cleanText(domainId);
      if (!requestDomainId || !getAccessToken()) {
        if (isCurrentDomainRequest(requestDomainId)) {
          setLockedFeaturePolicy(null);
          setLockedFeaturePolicyLoadedAt("");
          setFeaturePolicyLockedAt("");
        }
        return null;
      }

      try {
        const payload = await listCommunityDomainPolicies(requestDomainId);
        if (!isCurrentDomainRequest(requestDomainId)) return null;
        const locked = lockedDomainFeaturePolicyFromPayload(payload);
        setLockedFeaturePolicy(locked?.config || null);
        setLockedFeaturePolicyLoadedAt(locked?.loadedAt || "");
        setFeaturePolicyLockedAt(locked?.loadedAt || "");
        return locked;
      } catch {
        if (isCurrentDomainRequest(requestDomainId)) {
          setLockedFeaturePolicy(null);
          setLockedFeaturePolicyLoadedAt("");
          setFeaturePolicyLockedAt("");
        }
        return null;
      }
    },
    [communityDomainId, isCurrentDomainRequest]
  );

  const loadOwnMembershipRequests = useCallback(async (domainId = communityDomainId) => {
    const requestDomainId = cleanText(domainId);
    const requestId = membershipRequestLoadSequence.current + 1;
    membershipRequestLoadSequence.current = requestId;
    const canApply = () =>
      isCurrentDomainRequest(requestDomainId) &&
      membershipRequestLoadSequence.current === requestId;

    if (!requestDomainId || !getAccessToken()) {
      if (canApply()) {
        setOwnMembershipRequests([]);
      }
      return [];
    }
    try {
      const payload = await listMyCommunityDomainMembershipRequests(requestDomainId);
      const items = Array.isArray(payload?.items) ? payload.items : [];
      if (canApply()) {
        setOwnMembershipRequests(items);
      }
      return items;
    } catch {
      if (canApply()) {
        setOwnMembershipRequests([]);
      }
      return [];
    }
  }, [communityDomainId, isCurrentDomainRequest]);

  const resetReadinessLoadTracking = useCallback(() => {
    setLoadedReadinessLanes({});
    setLoadingReadinessLanes({});
    readinessLoadSequence.current += 1;
    readinessLoadIds.current = {};
    readinessLoadPromises.current = {};
  }, []);

  const resetOptionalReadinessState = useCallback(() => {
    setPlacementSummary(null);
    setDomainMemberRows([]);
    setSchoolFeeExpectedPaymentRows([]);
    setSchoolFeeExpectedPaymentSummary(null);
    setSchoolGuardianContactRows([]);
    setSchoolGuardianContactSummary(null);
    setNodeTree([]);
    setModuleScopeReadiness(null);
    setSetupReadiness(null);
    setSetupPlan(null);
    setActiveSetupOverviewTask("next_setup");
    setActiveSetupNoticeTask("recent");
    setActiveOperatingSummaryTask("next_action");
    setOperatingSummaryGroupChooserOpen(false);
    setOperatingSummaryTaskChooserOpen(false);
    setSetupLaunchProgressOpen(false);
    setSetupLaunchEditOpen(false);
    setSetupEvidenceListOpen(false);
    setActiveSetupWorkbenchTask("step");
    setActiveSetupAccessTask("summary");
    setSetupWorkbenchChooserOpen(false);
    setSetupAccessTaskChooserOpen(false);
    setSetupEditGroupChooserOpen(false);
    setSetupEditStepChooserOpen(false);
    setActiveSetupFeaturePolicyRule("announcement_board");
    setSetupFeaturePolicyRuleChooserOpen(false);
    setSetupFeaturePolicyNotesOpen(false);
    setSetupSpotlightSlotsOpen(false);
    setActiveBillingTask("payment_code");
    setBillingPaymentGroupChooserOpen(false);
    setBillingPaymentStepChooserOpen(false);
    setBillingAccountTaskChooserOpen(false);
    setActiveBillingAccountTask("summary");
    setActiveBillingPaymentTask("reference");
    setOperatingAreaPickerOpen(false);
    setCapacityPlan(null);
    setGovernanceCoverage(null);
    setDelegationMap(null);
    setActiveGovernanceTask("readiness");
    setGovernanceGroupChooserOpen(false);
    setGovernanceTaskChooserOpen(false);
    setActiveMemberRosterTask("summary");
    setMemberRosterTaskChooserOpen(false);
    setActiveDirectorSummaryTask("overview");
    setActiveSponsorSummaryTask("overview");
    setDirectorSummaryTaskChooserOpen(false);
    setSponsorSummaryTaskChooserOpen(false);
    setPeriodSummary(null);
    setSponsorSummary(null);
    setActivityCatalogue([]);
    setActivityRows([]);
    setActivityAttentionRows([]);
    setActivityAttentionSummary(null);
    setActivityDraft(emptyCommunityDomainActivityDraft());
    setActiveRealLifeRecordTask(null);
    setActiveActivityRecordTask("record");
    setActivityRecordTaskChooserOpen(false);
    setActiveActivityRecordStage("person");
    setActivityRecordStageChooserOpen(false);
    setActiveBeneficiaryOutcomeTask("record");
    setBeneficiaryOutcomeTaskChooserOpen(false);
    setActiveBeneficiaryOutcomeRecordStage("person");
    setBeneficiaryOutcomeRecordStageChooserOpen(false);
    setBeneficiaryOutcomeRows([]);
    setBeneficiaryOutcomeRecentPacketById({});
    setBeneficiaryOutcomeRecentPacketChooserOpenById({});
    setBeneficiaryOutcomeSummaryDetailsOpenById({});
    setBeneficiaryOutcomeConfirmationActionById({});
    setBeneficiaryOutcomeConfirmationActionChooserOpenById({});
    setBeneficiaryOutcomeConfirmationActionOpenById({});
    setBeneficiaryOutcomeContactActionById({});
    setBeneficiaryOutcomeContactActionChooserOpenById({});
    setBeneficiaryOutcomeContactActionOpenById({});
    setBeneficiaryOutcomeReceiptFormOpenById({});
    setBeneficiaryOutcomeDeliveryNotesOpenById({});
    setBeneficiaryOutcomeDraft(emptyCommunityDomainOutcomeDraft());
    setRolloutPlan(null);
    setActivityMap(null);
    setActivityGroupReadiness(null);
    setMemberVerificationMap(null);
    setNetworkExchangeMap(null);
    setRecordPrivacyMap(null);
    setConfigurationMap(null);
    setComplianceMap(null);
    setAppealReadiness(null);
    setServiceSettingsProjection(null);
    setEconomicParticipation(null);
    setNetworkPresence(null);
    setNodeAutonomyMap(null);
    setNodeEconomicMap(null);
    setNodeActivityMap(null);
    setNodeTrustMap(null);
    setNodeParticipationMap(null);
    setNodeServiceMap(null);
    setNodePrivacyMap(null);
    setNodeAnalyticsMap(null);
    setNodeDomainBoundaryMap(null);
    setNodeEvidenceAuthorityMap(null);
    setNodeCommunicationMap(null);
    setNodeVaultMap(null);
    setNodeScheduledActivityMap(null);
    setNodePaidActivityMap(null);
    setEvidenceRecordReadiness(null);
    setEvidenceReleaseReadiness(null);
    setTrustRelayReadiness(null);
    setNotificationScopeReadiness(null);
    setTrustMobility(null);
    setInstitutionalProfile(null);
    setSocialBridge(null);
    setAffiliationReadiness(null);
    setSubscriptionLifecycle(null);
    setSetupEvidence(null);
    setSetupEvidenceFile(null);
  }, []);

  const loadDashboard = useCallback(async () => {
    const requestDomainId = cleanText(communityDomainId);
    const requestId = dashboardLoadSequence.current + 1;
    dashboardLoadSequence.current = requestId;
    const canApply = () =>
      isCurrentDomainRequest(requestDomainId) &&
      dashboardLoadSequence.current === requestId;

    if (!requestDomainId) {
      setLoading(true);
      setDashboard(null);
      setDashboardRouteId("");
      setQuote(null);
      setLoadingQueue(false);
      reviewerQueueLoadSequence.current += 1;
      membershipRequestLoadSequence.current += 1;
      membershipRequestLineageLoadSequence.current += 1;
      setBusyQuote(false);
      setBusyMembershipRequest(false);
      setBusyReviewId(null);
      resetReadinessLoadTracking();
      setMessage("");
      setReviewerQueue([]);
      setOwnMembershipRequests([]);
      setMembershipRequestLineage([]);
      setLoadingMembershipRequestLineage(false);
      setDomainNotices([]);
      setCollectionInstructionRows([]);
      setCollectionInstructionPanelOpen(false);
      setDomainNoticeFeatureMode("admin_only");
      setDomainNoticesLoading(false);
      setDomainNoticeModalOpen(false);
      setDomainNoticePosting(false);
      setLockedFeaturePolicy(null);
      setLockedFeaturePolicyLoadedAt("");
      setFeaturePolicyLockedAt("");
      resetOptionalReadinessState();
      try {
        const payload = await listMyCommunityDomains();
        if (canApply()) {
          setDomainItems(payloadRecordArray(payload, "items"));
        }
      } catch (err) {
        if (canApply()) {
          setDomainItems([]);
          setMessage(
            errorDetailMessage(
              err,
              "GSN could not load your Community Domains. Check that you are signed in."
            )
          );
        }
      } finally {
        if (canApply()) {
          setLoading(false);
        }
      }
      return;
    }

    setLoading(true);
    setDashboardRouteId("");
    setQuote(null);
    setLoadingQueue(false);
    reviewerQueueLoadSequence.current += 1;
    membershipRequestLoadSequence.current += 1;
    membershipRequestLineageLoadSequence.current += 1;
    setBusyQuote(false);
    setBusyMembershipRequest(false);
    setBusyReviewId(null);
    resetReadinessLoadTracking();
    setMessage("");
    setDomainItems([]);
    setReviewerQueue([]);
    setOwnMembershipRequests([]);
    setMembershipRequestLineage([]);
    setLoadingMembershipRequestLineage(false);
    setDomainNotices([]);
    setCollectionInstructionRows([]);
    setCollectionInstructionPanelOpen(false);
    setDomainNoticeFeatureMode("admin_only");
    setDomainNoticesLoading(false);
    setDomainNoticeModalOpen(false);
    setDomainNoticePosting(false);
    setLockedFeaturePolicy(null);
    setLockedFeaturePolicyLoadedAt("");
    setFeaturePolicyLockedAt("");
    resetOptionalReadinessState();
    try {
      const payload = await getCommunityDomainDashboard(requestDomainId);
      if (!canApply()) return;
      const nextDashboard = (payload?.dashboard || null) as DashboardPayload | null;
      const nextSettlementCountry = normalizeSettlementCountryCode(
        nextDashboard?.community_domain?.country
      );
      setDashboard(nextDashboard);
      setDashboardRouteId(communityDomainId);
      setQuote(billingQuoteOrNull(nextDashboard?.package_quote));
      setBillingSettlementCountry(nextSettlementCountry);
      setQuoteCurrency(nextSettlementCountry === "NG" ? "NGN" : "GBP");
      setActiveLane("settings");
      setBillingTaskChooserOpen(false);
      setBillingPaymentGroupChooserOpen(false);
      setBillingPaymentStepChooserOpen(false);
      setBillingAccountTaskChooserOpen(false);
      setSetupWorkspaceOpen(false);
      setShowAdvancedTools(false);
      setLoading(false);
      void loadLockedFeaturePolicy(requestDomainId);
      if (nextDashboard?.viewer?.can_admin) {
        const queueRequestId = reviewerQueueLoadSequence.current + 1;
        reviewerQueueLoadSequence.current = queueRequestId;
        const canApplyQueue = () =>
          canApply() && reviewerQueueLoadSequence.current === queueRequestId;
        try {
          const [pendingPayload, approvedPayload] = await Promise.all([
            getCommunityDomainReviewerQueue(requestDomainId),
            listCommunityDomainActionReviews(requestDomainId, { status: "approved" }),
          ]);
          if (!canApplyQueue()) return;
          const pendingItems = Array.isArray(pendingPayload?.items)
            ? pendingPayload.items
            : [];
          const approvedItems = Array.isArray(approvedPayload?.items)
            ? approvedPayload.items
            : [];
          setReviewerQueue(mergeActionReviews(pendingItems, approvedItems));
        } catch {
          if (canApplyQueue()) {
            setReviewerQueue([]);
          }
        }
      }
    } catch (err) {
      if (!canApply()) return;
      setDashboard(null);
      setDashboardRouteId("");
      resetReadinessLoadTracking();
      resetOptionalReadinessState();
      await loadOwnMembershipRequests(requestDomainId);
      if (!canApply()) return;
      setMessage(
        errorDetailMessage(
          err,
          "GSN could not open this Community Domain dashboard. Check that you are signed in as an active domain member."
        )
      );
    } finally {
      if (canApply()) {
        setLoading(false);
      }
    }
  }, [
    communityDomainId,
    isCurrentDomainRequest,
    loadOwnMembershipRequests,
    loadLockedFeaturePolicy,
    resetOptionalReadinessState,
    resetReadinessLoadTracking,
  ]);

  const loadDomainNotices = useCallback(
    async (domainId = communityDomainId) => {
      const requestDomainId = cleanText(domainId);
      if (!requestDomainId || !dashboard) {
        setDomainNotices([]);
        setDomainNoticesLoading(false);
        return;
      }

      setDomainNoticesLoading(true);
      try {
        const payload = await listCommunityDomainNotices(requestDomainId, {
          limit: 6,
        }).catch(() => null);
        if (!isCurrentDomainRequest(requestDomainId)) return;
        const rows = Array.isArray(payload?.notices) ? payload.notices : [];
        setDomainNotices(rows);
        const mode = cleanText(payload?.feature_policy_mode, "admin_only");
        setDomainNoticeFeatureMode(
          isFeaturePolicyMode(mode) ? mode : "admin_only"
        );
      } finally {
        if (isCurrentDomainRequest(requestDomainId)) {
          setDomainNoticesLoading(false);
        }
      }
    },
    [communityDomainId, dashboard, isCurrentDomainRequest]
  );

  useEffect(() => {
    if (!dashboard || !communityDomainId) {
      setDomainNotices([]);
      setDomainNoticesLoading(false);
      return;
    }
    void loadDomainNotices(communityDomainId);
  }, [communityDomainId, dashboard, loadDomainNotices]);

  const loadCollectionInstructions = useCallback(
    async (domainId = communityDomainId) => {
      const requestDomainId = cleanText(domainId);
      if (!requestDomainId || !dashboard) {
        setCollectionInstructionRows([]);
        return;
      }
      try {
        const payload = await listCommunityDomainCollectionInstructions(requestDomainId).catch(
          () => null
        );
        if (!isCurrentDomainRequest(requestDomainId)) return;
        setCollectionInstructionRows(payloadRecordArray(payload, "items"));
      } catch {
        if (isCurrentDomainRequest(requestDomainId)) setCollectionInstructionRows([]);
      }
    },
    [communityDomainId, dashboard, isCurrentDomainRequest]
  );

  useEffect(() => {
    if (!dashboard || !communityDomainId || activeLane !== "billing") return;
    void loadCollectionInstructions(communityDomainId);
  }, [activeLane, communityDomainId, dashboard, loadCollectionInstructions]);

  const loadAttendanceSessions = useCallback(
    async (domainId = communityDomainId) => {
      const requestDomainId = cleanText(domainId);
      if (!requestDomainId || !dashboard) {
        setAttendanceSessionRows([]);
        return;
      }
      try {
        const payload = await listCommunityDomainAttendanceSessions(requestDomainId, {
          limit: 6,
        }).catch(() => null);
        if (!isCurrentDomainRequest(requestDomainId)) return;
        setAttendanceSessionRows(payloadRecordArray(payload, "items"));
      } catch {
        if (isCurrentDomainRequest(requestDomainId)) setAttendanceSessionRows([]);
      }
    },
    [communityDomainId, dashboard, isCurrentDomainRequest]
  );

  useEffect(() => {
    if (!dashboard || !communityDomainId || activeLane !== "governance") return;
    void loadAttendanceSessions(communityDomainId);
  }, [activeLane, communityDomainId, dashboard, loadAttendanceSessions]);

  const loadResponseChannels = useCallback(
    async (domainId = communityDomainId) => {
      const requestDomainId = cleanText(domainId);
      if (!requestDomainId || !dashboard) {
        setResponseChannelRows([]);
        return;
      }
      try {
        const payload = await listCommunityDomainResponseChannels(requestDomainId, {
          limit: 6,
        }).catch(() => null);
        if (!isCurrentDomainRequest(requestDomainId)) return;
        setResponseChannelRows(payloadRecordArray(payload, "items"));
      } catch {
        if (isCurrentDomainRequest(requestDomainId)) setResponseChannelRows([]);
      }
    },
    [communityDomainId, dashboard, isCurrentDomainRequest]
  );

  useEffect(() => {
    if (!dashboard || !communityDomainId || activeLane !== "governance") return;
    void loadResponseChannels(communityDomainId);
  }, [activeLane, communityDomainId, dashboard, loadResponseChannels]);
  async function acknowledgeDomainNotice(noticeEventId: string) {
    const requestDomainId = cleanText(domain?.id || communityDomainId);
    const cleanNoticeEventId = cleanText(noticeEventId);
    if (!requestDomainId || !cleanNoticeEventId) {
      setMessage("Open a Community Domain notice before acknowledging it.");
      return;
    }
    try {
      await acknowledgeCommunityDomainNotice(requestDomainId, cleanNoticeEventId, {});
      await loadDomainNotices(requestDomainId);
      setMessage("Notice acknowledged inside GSN. This is not WhatsApp delivery proof.");
    } catch (err) {
      setMessage(errorDetailMessage(err, "GSN could not acknowledge this notice."));
      throw err;
    }
  }

  async function submitDomainNotice(
    body: string,
    options?: {
      expiry_policy?: "standard" | "urgent" | "event" | "pinned";
      expires_at?: string;
      public_qr_enabled?: boolean;
    }
  ) {
    const requestDomainId = cleanText(domain?.id || communityDomainId);
    if (!requestDomainId) {
      setMessage("Open a Community Domain before posting a notice.");
      return;
    }
    if (!isAdmin) {
      setMessage("Only a Community Domain owner or domain admin can post an official notice.");
      return;
    }
    if (domainNoticeFeatureMode === "off") {
      setMessage(
        "Announcement Board is not used in this domain. Change Domain feature policy before posting notices."
      );
      return;
    }

    setDomainNoticePosting(true);
    try {
      const posted = await createCommunityDomainNotice(requestDomainId, { body, ...options });
      await loadDomainNotices(requestDomainId);
      setDomainNoticeModalOpen(false);
      setMessage(
        posted?.public_path
          ? "Official notice posted with a public GSN message QR."
          : "Official notice posted to this Community Domain only."
      );
      promptServiceFlowGuide(
        posted?.public_path
          ? "Message QR is ready. Open the next service step."
          : "Notice is posted. Add public QR only when the message should be shared."
      );
    } catch (err) {
      setMessage(
        errorDetailMessage(err, "GSN could not post this Community Domain notice.")
      );
      throw err;
    } finally {
      setDomainNoticePosting(false);
    }
  }

  async function changeDomainMemberStatus(
    row: UnknownRecord,
    nextStatus: "active" | "inactive"
  ) {
    const requestDomainId = cleanText(domain?.id || communityDomainId);
    const userId = cleanText(row?.user_id);
    if (!requestDomainId || !userId) {
      setMessage("Open a Community Domain member before changing status.");
      return;
    }
    if (!isAdmin) {
      setMessage("Only a Community Domain owner or domain admin can change member status.");
      return;
    }

    const busyKey = `${requestDomainId}:${userId}`;
    setBusyMemberStatusId(busyKey);
    try {
      const payload =
        nextStatus === "inactive"
          ? await deactivateCommunityDomainMember(
              requestDomainId,
              userId,
              "Deactivated from Community Domain roster by an owner/admin."
            )
          : await updateCommunityDomainMemberStatus(requestDomainId, userId, {
              status: "active",
              status_note: "Reactivated in Community Domain roster by an owner/admin.",
            });
      const updatedMembership = payload?.membership || null;
      if (updatedMembership) {
        setDomainMemberRows((current) =>
          current.map((item) =>
            cleanText(item?.user_id) === cleanText(updatedMembership.user_id)
              ? updatedMembership
              : item
          )
        );
      }
      setLoadedReadinessLanes((current) => ({ ...current, members: false }));
      setMessage(
        nextStatus === "inactive"
          ? "Member deactivated. Public active-member proof will no longer pass for this domain."
          : "Member reactivated. Public active-member proof can pass again for this domain."
      );
    } catch (err) {
      setMessage(
        errorDetailMessage(
          err,
          "GSN could not change this Community Domain member status."
        )
      );
    } finally {
      setBusyMemberStatusId(null);
    }
  }

  function updateActivityDraft(
    key: keyof CommunityDomainActivityDraft,
    value: string
  ) {
    setActivityDraft((current) => ({ ...current, [key]: value }));
  }

  async function submitCommunityDomainActivityRecord() {
    const requestDomainId = cleanText(domain?.id || communityDomainId);
    const subjectUserId = Number(activityDraft.subject_user_id || 0);
    if (!requestDomainId) {
      setMessage("Open a Community Domain before recording activity.");
      return;
    }
    if (!isAdmin) {
      setMessage("Only a Community Domain owner or domain admin can record activity.");
      return;
    }
    if (!Number.isFinite(subjectUserId) || subjectUserId <= 0) {
      setActiveActivityRecordStage("person");
      setActivityRecordStageChooserOpen(false);
      setMessage("Enter the GSN user id for the member or beneficiary this activity belongs to.");
      return;
    }

    setBusyActivityRecord(true);
    try {
      const recorded = await recordCommunityDomainActivity(requestDomainId, {
        subject_user_id: subjectUserId,
        community_node_id: activityDraft.community_node_id || null,
        activity_type: activityDraft.activity_type,
        activity_label: activityDraft.activity_label,
        quantity: activityDraft.quantity,
        measurement_unit: activityDraft.measurement_unit,
        evidence_strength: "admin_recorded",
        visibility: "director_safe",
        note: activityDraft.note,
        evidence_reference: activityDraft.evidence_reference,
        follow_up_due_at: activityDraft.follow_up_due_at
          ? `${activityDraft.follow_up_due_at}T00:00:00Z`
          : null,
      });
      const [periodPayload, sponsorPayload, activityPayload, activityAttentionPayload] = await Promise.all([
        readOptional(() => getCommunityDomainPeriodSummary(requestDomainId)),
        readOptional(() => getCommunityDomainSponsorSummary(requestDomainId)),
        readOptional(() => listCommunityDomainActivities(requestDomainId, { limit: 5 })),
        readOptional(() => listCommunityDomainActivityFollowUps(requestDomainId, { limit: 50 })),
      ]);
      setPeriodSummary(periodPayload || null);
      setSponsorSummary(sponsorPayload || null);
      const refreshedActivityRows = payloadRecordArrayOrNull(activityPayload, "items");
      const refreshedActivityAttentionRows = payloadRecordArrayOrNull(activityAttentionPayload, "items");
      const refreshedActivityAttentionSummary = activityAttentionSummaryFromPayload(activityAttentionPayload);
      const recordedActivity = isUnknownRecord(recorded?.activity)
        ? recorded.activity
        : null;
      setActivityRows(
        refreshedActivityRows ??
          (recordedActivity
            ? [recordedActivity, ...activityRows].slice(0, 5)
            : activityRows)
      );
      setActivityAttentionRows(
        refreshedActivityAttentionRows ??
          (recordedActivity
            ? [recordedActivity, ...activityAttentionRows].slice(0, 250)
            : activityAttentionRows)
      );
      setActivityAttentionSummary(refreshedActivityAttentionSummary ?? activityAttentionSummary);
      setActivityDraft(emptyCommunityDomainActivityDraft());
      setActiveActivityRecordStage("person");
      setActivityRecordStageChooserOpen(false);
      setMessage(
        "Activity recorded as a person-first Community Domain Trust Event. Beneficiary outcome proof still needs follow-up records."
      );
    } catch (err) {
      setMessage(
        errorDetailMessage(
          err,
          "GSN could not record this Community Domain activity."
        )
      );
    } finally {
      setBusyActivityRecord(false);
    }
  }

  function updateBeneficiaryOutcomeDraft(
    key: keyof CommunityDomainOutcomeDraft,
    value: string
  ) {
    setBeneficiaryOutcomeDraft((current) => ({ ...current, [key]: value }));
  }

  async function submitCommunityDomainBeneficiaryOutcomeRecord() {
    const requestDomainId = cleanText(domain?.id || communityDomainId);
    const subjectUserId = Number(beneficiaryOutcomeDraft.subject_user_id || 0);
    if (!requestDomainId) {
      setMessage("Open a Community Domain before recording a beneficiary outcome.");
      return;
    }
    if (!isAdmin) {
      setMessage(
        "Only a Community Domain owner or domain admin can record beneficiary outcomes."
      );
      return;
    }
    if (!Number.isFinite(subjectUserId) || subjectUserId <= 0) {
      setActiveBeneficiaryOutcomeRecordStage("person");
      setBeneficiaryOutcomeRecordStageChooserOpen(false);
      setMessage("Enter the GSN user id for the beneficiary this outcome belongs to.");
      return;
    }
    if (!cleanText(beneficiaryOutcomeDraft.outcome_indicator)) {
      setActiveBeneficiaryOutcomeRecordStage("change");
      setBeneficiaryOutcomeRecordStageChooserOpen(false);
      setMessage("Enter the outcome indicator being measured.");
      return;
    }
    if (!cleanText(beneficiaryOutcomeDraft.baseline_value)) {
      setActiveBeneficiaryOutcomeRecordStage("change");
      setBeneficiaryOutcomeRecordStageChooserOpen(false);
      setMessage("Enter the baseline value before support.");
      return;
    }
    if (!cleanText(beneficiaryOutcomeDraft.after_value)) {
      setActiveBeneficiaryOutcomeRecordStage("change");
      setBeneficiaryOutcomeRecordStageChooserOpen(false);
      setMessage("Enter the after value or current follow-up state.");
      return;
    }

    setBusyBeneficiaryOutcomeRecord(true);
    try {
      const recorded = await recordCommunityDomainBeneficiaryOutcome(requestDomainId, {
        subject_user_id: subjectUserId,
        programme_label: beneficiaryOutcomeDraft.programme_label,
        outcome_indicator: beneficiaryOutcomeDraft.outcome_indicator,
        baseline_value: beneficiaryOutcomeDraft.baseline_value,
        after_value: beneficiaryOutcomeDraft.after_value,
        support_received: beneficiaryOutcomeDraft.support_received,
        follow_up_state: beneficiaryOutcomeDraft.follow_up_state,
        outcome_state: beneficiaryOutcomeDraft.outcome_state,
        beneficiary_confirmation: beneficiaryOutcomeDraft.beneficiary_confirmation,
        admin_confirmation: "admin_recorded",
        challenge_status: beneficiaryOutcomeDraft.challenge_status,
        evidence_strength:
          beneficiaryOutcomeDraft.beneficiary_confirmation === "beneficiary_confirmed"
            ? "beneficiary_confirmed"
            : "admin_recorded",
        visibility: "director_safe",
        note: beneficiaryOutcomeDraft.note,
        evidence_reference: beneficiaryOutcomeDraft.evidence_reference,
      });
      const [periodPayload, sponsorPayload, outcomePayload] = await Promise.all([
        readOptional(() => getCommunityDomainPeriodSummary(requestDomainId)),
        readOptional(() => getCommunityDomainSponsorSummary(requestDomainId)),
        readOptional(() =>
          listCommunityDomainBeneficiaryOutcomes(requestDomainId, { limit: 5 })
        ),
      ]);
      setPeriodSummary(periodPayload || null);
      setSponsorSummary(sponsorPayload || null);
      const refreshedOutcomeRows = payloadRecordArrayOrNull(outcomePayload, "items");
      const recordedOutcome = isUnknownRecord(recorded?.outcome)
        ? recorded.outcome
        : null;
      setBeneficiaryOutcomeRows(
        refreshedOutcomeRows ??
          (recordedOutcome
            ? [recordedOutcome, ...beneficiaryOutcomeRows].slice(0, 5)
            : beneficiaryOutcomeRows)
      );
      setBeneficiaryOutcomeDraft(emptyCommunityDomainOutcomeDraft());
      setActiveBeneficiaryOutcomeRecordStage("person");
      setBeneficiaryOutcomeRecordStageChooserOpen(false);
      setMessage(
        "Beneficiary outcome recorded. It is evidence of baseline-to-after movement, not a final public sponsor report."
      );
    } catch (err) {
      setMessage(
        errorDetailMessage(
          err,
          "GSN could not record this beneficiary outcome."
        )
      );
    } finally {
      setBusyBeneficiaryOutcomeRecord(false);
    }
  }

  async function createBeneficiaryOutcomeConfirmationLink(outcomeEventId: string) {
    const requestDomainId = cleanText(domain?.id || communityDomainId);
    const requestOutcomeId = cleanText(outcomeEventId);
    if (!requestDomainId || !requestOutcomeId) {
      setMessage("Open a beneficiary outcome before creating a confirmation link.");
      return;
    }
    if (!isAdmin) {
      setMessage(
        "Only a Community Domain owner or domain admin can create beneficiary confirmation links."
      );
      return;
    }

    setBusyOutcomeConfirmationLinkId(requestOutcomeId);
    try {
      const payload = await createCommunityDomainOutcomeConfirmationLink(
        requestDomainId,
        requestOutcomeId,
        {
          responder_type: "beneficiary",
          expires_in_days: 14,
          note: "Private beneficiary confirmation link generated by owner/admin.",
        }
      );
      const payloadRecord = isUnknownRecord(payload) ? payload : {};
      const path = cleanText(payloadRecord.public_path);
      const shareText = path ? `${window.location.origin}${path}` : "";
      const deliveryPack = isUnknownRecord(payloadRecord.delivery_pack)
        ? payloadRecord.delivery_pack
        : {};
      const preparedTemplate = cleanText(deliveryPack.message_text);
      const preparedMessage = path
        ? preparedTemplate.replace(path, shareText || path)
        : preparedTemplate;
      if (deliveryPack.delivery_event_id) {
        setBeneficiaryDeliveryPackByOutcomeId((current) => ({
          ...current,
          [requestOutcomeId]: deliveryPack,
        }));
      }
      const copyText = cleanText(preparedMessage, shareText);
      if (shareText && navigator?.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(copyText);
        } catch {
          // Clipboard access is browser-dependent; the message still shows the path.
        }
      }
      setMessage(
        copyText
          ? `Manual delivery pack prepared and copied if allowed. GSN did not send WhatsApp, SMS, or email: ${copyText}`
          : "Private confirmation link created. GSN did not send WhatsApp, SMS, or email."
      );
    } catch (err) {
      setMessage(
        errorDetailMessage(
          err,
          "GSN could not create this beneficiary confirmation link."
        )
      );
    } finally {
      setBusyOutcomeConfirmationLinkId("");
    }
  }

  async function recordBeneficiaryOutcomeContactConsent(item: RealLifeBeneficiaryOutcomeRow) {
    const requestDomainId = cleanText(domain?.id || communityDomainId);
    const outcomeEventId = cleanText(item?.event_id);
    const contactDraft =
      beneficiaryContactConsentDraftByOutcomeId[outcomeEventId] ||
      emptyBeneficiaryContactConsentDraft();
    if (!requestDomainId || !outcomeEventId) {
      setMessage("Open a beneficiary outcome before recording contact consent.");
      return;
    }
    if (!isAdmin) {
      setMessage(
        "Only a Community Domain owner or domain admin can record contact and consent evidence."
      );
      return;
    }

    setBusyOutcomeContactConsentId(outcomeEventId);
    try {
      await recordCommunityDomainOutcomeContactConsent(
        requestDomainId,
        outcomeEventId,
        {
          channel: contactDraft.channel,
          destination_reference_status:
            contactDraft.destination_reference_status,
          destination_reference_label:
            cleanText(contactDraft.destination_reference_label) || undefined,
          consent_basis: contactDraft.consent_basis,
          note:
            cleanText(contactDraft.note) ||
            "Admin recorded contact and consent readiness for beneficiary confirmation.",
        }
      );
      const outcomePayload = await listCommunityDomainBeneficiaryOutcomes(
        requestDomainId,
        { limit: 5 }
      );
      setBeneficiaryOutcomeRows(
        payloadRecordArrayOrNull(outcomePayload, "items") ?? beneficiaryOutcomeRows
      );
      setMessage(
        `Contact/consent attestation recorded for ${compactStatus(
          contactDraft.channel
        )}. GSN stored no raw destination, did not send WhatsApp, SMS, or email, and provider send is still not ready.`
      );
    } catch (err) {
      setMessage(
        errorDetailMessage(
          err,
          "GSN could not record this contact and consent attestation."
        )
      );
    } finally {
      setBusyOutcomeContactConsentId("");
    }
  }

  async function withdrawBeneficiaryOutcomeContactConsent(item: RealLifeBeneficiaryOutcomeRow) {
    const requestDomainId = cleanText(domain?.id || communityDomainId);
    const outcomeEventId = cleanText(item?.event_id);
    const latestContactConsent = item?.latest_contact_consent_record || {};
    const contactConsentEventId = cleanText(latestContactConsent?.event_id);
    const withdrawalDraft =
      beneficiaryContactConsentWithdrawalDraftByOutcomeId[outcomeEventId] ||
      emptyBeneficiaryContactConsentWithdrawalDraft();
    if (!requestDomainId || !outcomeEventId || !contactConsentEventId) {
      setMessage(
        "Record a contact/consent attestation before recording its withdrawal."
      );
      return;
    }
    if (!isAdmin) {
      setMessage(
        "Only a Community Domain owner or domain admin can record contact consent withdrawal."
      );
      return;
    }

    setBusyOutcomeContactConsentWithdrawalId(outcomeEventId);
    try {
      await withdrawCommunityDomainOutcomeContactConsent(
        requestDomainId,
        outcomeEventId,
        contactConsentEventId,
        {
          withdrawal_reason: withdrawalDraft.withdrawal_reason,
          replacement_required: true,
          note:
            cleanText(withdrawalDraft.note) ||
            "Admin recorded that the prior contact/consent attestation is no longer valid.",
        }
      );
      const outcomePayload = await listCommunityDomainBeneficiaryOutcomes(
        requestDomainId,
        { limit: 5 }
      );
      setBeneficiaryOutcomeRows(
        payloadRecordArrayOrNull(outcomePayload, "items") ?? beneficiaryOutcomeRows
      );
      setMessage(
        `Contact/consent withdrawal recorded as ${compactStatus(
          withdrawalDraft.withdrawal_reason
        )}. Provider send remains unavailable until a valid replacement attestation exists.`
      );
    } catch (err) {
      setMessage(
        errorDetailMessage(
          err,
          "GSN could not record this contact consent withdrawal."
        )
      );
    } finally {
      setBusyOutcomeContactConsentWithdrawalId("");
    }
  }

  async function recordBeneficiaryOutcomeDeliveryReceipt(item: RealLifeBeneficiaryOutcomeRow) {
    const requestDomainId = cleanText(domain?.id || communityDomainId);
    const outcomeEventId = cleanText(item?.event_id);
    const receiptDraft =
      beneficiaryDeliveryReceiptDraftByOutcomeId[outcomeEventId] ||
      emptyBeneficiaryDeliveryReceiptDraft();
    const localDeliveryPack = beneficiaryDeliveryPackByOutcomeId[outcomeEventId] || {};
    const deliveryEventId = cleanText(
      localDeliveryPack?.delivery_event_id ||
        item?.latest_delivery_preparation?.event_id
    );
    if (!requestDomainId || !outcomeEventId || !deliveryEventId) {
      setMessage(
        "Create a beneficiary confirmation delivery pack before recording manual delivery."
      );
      return;
    }
    if (!isAdmin) {
      setMessage(
        "Only a Community Domain owner or domain admin can record beneficiary delivery receipts."
      );
      return;
    }

    setBusyOutcomeDeliveryReceiptId(outcomeEventId);
    try {
      await recordCommunityDomainOutcomeConfirmationDeliveryReceipt(
        requestDomainId,
        outcomeEventId,
        deliveryEventId,
        {
          channel: receiptDraft.channel,
          delivery_status: receiptDraft.delivery_status,
          consent_basis: receiptDraft.consent_basis,
          note:
            cleanText(receiptDraft.note) ||
            "Admin recorded a manual delivery status for the prepared confirmation text.",
        }
      );
      const outcomePayload = await listCommunityDomainBeneficiaryOutcomes(
        requestDomainId,
        { limit: 5 }
      );
      setBeneficiaryOutcomeRows(
        payloadRecordArrayOrNull(outcomePayload, "items") ?? beneficiaryOutcomeRows
      );
      setMessage(
        `Manual delivery receipt recorded as ${compactStatus(
          receiptDraft.delivery_status
        )} by ${compactStatus(
          receiptDraft.channel
        )} with consent basis ${compactStatus(
          receiptDraft.consent_basis
        )}. GSN still did not send WhatsApp, SMS, or email; this is an admin-stated delivery record.`
      );
    } catch (err) {
      setMessage(
        errorDetailMessage(
          err,
          "GSN could not record this manual delivery receipt."
        )
      );
    } finally {
      setBusyOutcomeDeliveryReceiptId("");
    }
  }

  async function correctBeneficiaryOutcomeDeliveryReceipt(item: RealLifeBeneficiaryOutcomeRow) {
    const requestDomainId = cleanText(domain?.id || communityDomainId);
    const outcomeEventId = cleanText(item?.event_id);
    const latestDeliveryReceipt = item?.latest_delivery_receipt || null;
    const deliveryEventId = cleanText(
      latestDeliveryReceipt?.delivery_event_id ||
        item?.latest_delivery_preparation?.event_id
    );
    const receiptEventId = cleanText(latestDeliveryReceipt?.event_id);
    const correctionDraft =
      beneficiaryDeliveryReceiptCorrectionDraftByOutcomeId[outcomeEventId] ||
      emptyBeneficiaryDeliveryReceiptCorrectionDraft();
    if (!requestDomainId || !outcomeEventId || !deliveryEventId || !receiptEventId) {
      setMessage(
        "Load a manual delivery receipt before recording a receipt correction."
      );
      return;
    }
    if (!isAdmin) {
      setMessage(
        "Only a Community Domain owner or domain admin can correct beneficiary delivery receipts."
      );
      return;
    }

    setBusyOutcomeDeliveryReceiptCorrectionId(outcomeEventId);
    try {
      await correctCommunityDomainOutcomeConfirmationDeliveryReceipt(
        requestDomainId,
        outcomeEventId,
        deliveryEventId,
        receiptEventId,
        {
          decision: correctionDraft.decision,
          correction_note:
            cleanText(correctionDraft.note) ||
            "Admin recorded a correction against the manual delivery receipt.",
        }
      );
      const outcomePayload = await listCommunityDomainBeneficiaryOutcomes(
        requestDomainId,
        { limit: 5 }
      );
      setBeneficiaryOutcomeRows(
        payloadRecordArrayOrNull(outcomePayload, "items") ?? beneficiaryOutcomeRows
      );
      setMessage(
        `Manual delivery receipt correction recorded as ${compactStatus(
          correctionDraft.decision
        )}. The original receipt remains in the audit trail; GSN still did not send WhatsApp, SMS, or email.`
      );
    } catch (err) {
      setMessage(
        errorDetailMessage(
          err,
          "GSN could not record this manual delivery receipt correction."
        )
      );
    } finally {
      setBusyOutcomeDeliveryReceiptCorrectionId("");
    }
  }

  async function checkBeneficiaryOutcomeProviderSend(item: RealLifeBeneficiaryOutcomeRow) {
    const requestDomainId = cleanText(domain?.id || communityDomainId);
    const outcomeEventId = cleanText(item?.event_id);
    const localDeliveryPack = beneficiaryDeliveryPackByOutcomeId[outcomeEventId] || {};
    const deliveryEventId = cleanText(
      localDeliveryPack?.delivery_event_id ||
        item?.latest_delivery_preparation?.event_id
    );
    if (!requestDomainId || !outcomeEventId || !deliveryEventId) {
      setMessage(
        "Create a beneficiary confirmation delivery pack before checking provider send readiness."
      );
      return;
    }
    if (!isAdmin) {
      setMessage(
        "Only a Community Domain owner or domain admin can check provider send readiness."
      );
      return;
    }

    setBusyOutcomeProviderSendId(outcomeEventId);
    try {
      const payload = await attemptCommunityDomainOutcomeConfirmationProviderSend(
        requestDomainId,
        outcomeEventId,
        deliveryEventId
      );
      const sent = isUnknownRecord(payload) && Boolean(payload.external_channels_sent_by_gsn);
      setMessage(
        sent
          ? "Provider send returned as sent. Check delivery receipts before relying on it."
          : "Provider send is not recorded as sent. GSN did not send WhatsApp, SMS, or email."
      );
    } catch (err) {
      const detail = parsedErrorDetail(err);
      const readiness = isUnknownRecord(detail?.provider_delivery_readiness)
        ? detail.provider_delivery_readiness
        : {};
      const missingComponents = readiness.missing_components;
      const missing = Array.isArray(missingComponents)
        ? missingComponents.slice(0, 3).map((item) => cleanText(item)).join(", ")
        : "";
      const contactConsentContract = isUnknownRecord(readiness.contact_consent_contract)
        ? readiness.contact_consent_contract
        : {};
      const activeContactStatus = compactStatus(
        contactConsentContract.active_contact_consent_status ||
          "not evaluated"
      );
      const contactConsentNote =
        contactConsentContract.active_contact_consent_satisfied === true
          ? ` Contact/consent status: ${activeContactStatus}.`
          : ` Contact/consent is not provider-ready yet: ${activeContactStatus}.`;
      const blockedCheckNote = detail?.blocked_check_reused
        ? "The existing blocked readiness-check Trust Event was reused."
        : "It recorded only this blocked readiness check as a Trust Event.";
      const messageText =
        cleanText(detail?.code) === "provider_delivery_not_connected"
          ? `Provider send blocked: WhatsApp/SMS/email providers are not connected. GSN created no provider job and no external send. ${blockedCheckNote} Missing: ${
              missing || "provider send API, delivery webhook, retry queue"
            }.${contactConsentNote}`
          : errorDetailMessage(
              err,
              "GSN could not check provider send readiness."
            );
      setMessage(messageText);
      if (cleanText(detail?.code) === "provider_delivery_not_connected") {
        const outcomePayload = await listCommunityDomainBeneficiaryOutcomes(
          requestDomainId,
          { limit: 5 }
        );
        setBeneficiaryOutcomeRows(
          payloadRecordArrayOrNull(outcomePayload, "items") ?? beneficiaryOutcomeRows
        );
      }
    } finally {
      setBusyOutcomeProviderSendId("");
    }
  }
  function communityValueReportPeriodBounds(period: CommunityValueReportPeriodKey): {
    period_start: string;
    period_end: string;
  } {
    const end = new Date();
    const start = new Date(end.getTime());
    if (period === "this_month") {
      start.setUTCDate(1);
      start.setUTCHours(0, 0, 0, 0);
    } else if (period === "this_year") {
      start.setUTCMonth(0, 1);
      start.setUTCHours(0, 0, 0, 0);
    } else if (period === "last_7_days") {
      start.setUTCDate(start.getUTCDate() - 7);
    } else {
      start.setUTCDate(start.getUTCDate() - 30);
    }
    return { period_start: start.toISOString(), period_end: end.toISOString() };
  }

  function saveBlobDownload(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function communityValueReportFilename(): string {
    const cleanedDomain = cleanText(
      dashboard?.community_domain?.domain_name || dashboard?.community_domain?.display_name || communityDomainId,
      "community-domain"
    )
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "community-domain";
    const stamp = new Date().toISOString().slice(0, 10);
    const reportSlug = communityValueReportAudience === "church_memory" ? "church-summary" : "community-value";
    return `gsn-${cleanedDomain}-${reportSlug}-${communityValueReportAudience}-${stamp}.pdf`;
  }

  async function downloadCommunityValueReportPdf() {
    if (!communityDomainId) {
      setMessage("Choose a Community Domain before preparing a report.");
      return;
    }

    setBusyCommunityValueReportPdf(true);
    try {
      const bounds = communityValueReportPeriodBounds(communityValueReportPeriod);
      const pdfBlob = await downloadCommunityDomainValueReportPdf(communityDomainId, {
        ...bounds,
        audience: communityValueReportAudience,
        include_descendants: true,
      });
      saveBlobDownload(pdfBlob, communityValueReportFilename());
      setMessage(
        communityValueReportAudience === "church_memory"
          ? "Church Summary PDF prepared from recorded sermon messages, programme records, live QR attendance check-ins, and response QR signals only."
          : "Community Value PDF prepared from recorded GSN facts only. Review it before sharing outside the association."
      );
    } catch (err) {
      setMessage(
        `${communityValueReportAudience === "church_memory" ? "Church Summary PDF" : "Community Value PDF"} could not be prepared: ${err instanceof Error ? err.message : "please try again"}`
      );
    } finally {
      setBusyCommunityValueReportPdf(false);
    }
  }

  async function copySponsorExportPack() {
    const exportPack = isUnknownRecord(sponsorSummary?.sponsor_export_pack)
      ? sponsorSummary.sponsor_export_pack
      : {};
    const copyText = cleanText(exportPack.copy_text);
    if (!copyText) {
      setMessage("No sponsor-safe export pack is available yet.");
      return;
    }

    setBusySponsorExportCopy(true);
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(copyText);
        setMessage(
          "Sponsor-safe evidence pack copied. GSN did not send or publish it; review the text before sharing."
        );
      } else {
        setMessage(
          `Clipboard access is not available here. Sponsor-safe evidence pack: ${copyText}`
        );
      }
    } catch {
      setMessage(
        `Clipboard access was blocked. Sponsor-safe evidence pack: ${copyText}`
      );
    } finally {
      setBusySponsorExportCopy(false);
    }
  }

  function updateBeneficiaryDeliveryReceiptDraft(
    outcomeEventId: string,
    key: keyof BeneficiaryDeliveryReceiptDraft,
    value: string
  ) {
    const outcomeKey = cleanText(outcomeEventId);
    if (!outcomeKey) return;
    setBeneficiaryDeliveryReceiptDraftByOutcomeId((current) => {
      const previous =
        current[outcomeKey] || emptyBeneficiaryDeliveryReceiptDraft();
      return {
        ...current,
        [outcomeKey]: {
          ...previous,
          [key]: value,
        },
      };
    });
  }

  function updateBeneficiaryContactConsentDraft(
    outcomeEventId: string,
    key: keyof BeneficiaryContactConsentDraft,
    value: string
  ) {
    const outcomeKey = cleanText(outcomeEventId);
    if (!outcomeKey) return;
    setBeneficiaryContactConsentDraftByOutcomeId((current) => {
      const previous =
        current[outcomeKey] || emptyBeneficiaryContactConsentDraft();
      return {
        ...current,
        [outcomeKey]: {
          ...previous,
          [key]: value,
        },
      };
    });
  }

  function updateBeneficiaryContactConsentWithdrawalDraft(
    outcomeEventId: string,
    key: keyof BeneficiaryContactConsentWithdrawalDraft,
    value: string
  ) {
    const outcomeKey = cleanText(outcomeEventId);
    if (!outcomeKey) return;
    setBeneficiaryContactConsentWithdrawalDraftByOutcomeId((current) => {
      const previous =
        current[outcomeKey] || emptyBeneficiaryContactConsentWithdrawalDraft();
      return {
        ...current,
        [outcomeKey]: {
          ...previous,
          [key]: value,
        },
      };
    });
  }

  function updateBeneficiaryCorrectionDecision(outcomeEventId: string, decision: string) {
    const key = cleanText(outcomeEventId);
    if (!key) return;
    setBeneficiaryCorrectionDecisionByOutcomeId((current) => ({
      ...current,
      [key]: decision,
    }));
  }

  function updateBeneficiaryCorrectionNote(outcomeEventId: string, note: string) {
    const key = cleanText(outcomeEventId);
    if (!key) return;
    setBeneficiaryCorrectionNoteByOutcomeId((current) => ({
      ...current,
      [key]: note,
    }));
  }

  async function submitBeneficiaryOutcomeCorrectionReview(item: RealLifeBeneficiaryOutcomeRow) {
    const requestDomainId = cleanText(domain?.id || communityDomainId);
    const outcomeEventId = cleanText(item?.event_id);
    if (!requestDomainId || !outcomeEventId) {
      setMessage("Open a beneficiary outcome before reviewing a challenge.");
      return;
    }
    if (!isAdmin) {
      setMessage(
        "Only a Community Domain owner or domain admin can review outcome corrections."
      );
      return;
    }
    const latestResponse = item?.latest_confirmation_response || {};
    const responseEventId = cleanText(latestResponse?.event_id);
    const decision =
      beneficiaryCorrectionDecisionByOutcomeId[outcomeEventId] || "mark_corrected";
    const reviewNote = beneficiaryCorrectionNoteByOutcomeId[outcomeEventId] || "";

    setBusyOutcomeCorrectionReviewId(outcomeEventId);
    try {
      await reviewCommunityDomainOutcomeCorrection(requestDomainId, outcomeEventId, {
        confirmation_response_event_id: responseEventId || undefined,
        decision,
        review_note: reviewNote,
      });
      const [periodPayload, sponsorPayload, outcomePayload, correctionPayload] =
        await Promise.all([
          readOptional(() => getCommunityDomainPeriodSummary(requestDomainId)),
          readOptional(() => getCommunityDomainSponsorSummary(requestDomainId)),
          readOptional(() =>
            listCommunityDomainBeneficiaryOutcomes(requestDomainId, { limit: 5 })
          ),
          readOptional(() =>
            listCommunityDomainOutcomeCorrectionReviews(requestDomainId, {
              limit: 5,
            })
          ),
        ]);
      setPeriodSummary(periodPayload || null);
      setSponsorSummary(sponsorPayload || null);
      setBeneficiaryOutcomeRows(
        payloadRecordArrayOrNull(outcomePayload, "items") ?? beneficiaryOutcomeRows
      );
      setBeneficiaryCorrectionRows(
        payloadRecordArrayOrNull(correctionPayload, "items") ?? beneficiaryCorrectionRows
      );
      setBeneficiaryCorrectionNoteByOutcomeId((current) => ({
        ...current,
        [outcomeEventId]: "",
      }));
      setMessage(
        "Correction review recorded as a separate Trust Event. The original outcome and the challenge response remain in the audit trail."
      );
    } catch (err) {
      setMessage(
        errorDetailMessage(
          err,
          "GSN could not record this beneficiary outcome correction review."
        )
      );
    } finally {
      setBusyOutcomeCorrectionReviewId("");
    }
  }

  const loadReadinessPayloadsForLane = useCallback(
    async (laneKey: string, domainId: string, viewerUserId?: number | string | null) => {
      if (laneKey === "identity") {
        return Promise.all([
          readOptional(() => getCommunityDomainInstitutionalProfile(domainId)),
          readOptional(() => getCommunityDomainSocialBridge(domainId)),
          readOptional(() => getCommunityDomainAffiliationReadiness(domainId)),
        ]);
      }

      if (laneKey === "billing") {
        return Promise.all([
          readOptional(() => getCommunityDomainCapacityPlan(domainId)),
          readOptional(() => getCommunityDomainSubscriptionLifecycle(domainId)),
        ]);
      }

      if (laneKey === "structure") {
        return Promise.all([
          readOptional(() => listCommunityDomainNodeTree(domainId)),
          readOptional(() => getCommunityDomainRolloutPlan(domainId)),
          readOptional(() => getCommunityDomainActivityMap(domainId)),
          readOptional(() => getCommunityDomainActivityGroupReadiness(domainId)),
          readOptional(() => getCommunityDomainNodeAutonomyMap(domainId)),
          readOptional(() => getCommunityDomainNodeEconomicMap(domainId)),
          readOptional(() => getCommunityDomainNodeActivityMap(domainId)),
          readOptional(() => getCommunityDomainNodeDomainBoundaryMap(domainId)),
          readOptional(() => getCommunityDomainNodeScheduledActivityMap(domainId)),
          readOptional(() => getCommunityDomainNodePaidActivityMap(domainId)),
        ]);
      }

      if (laneKey === "modules") {
        return Promise.all([
          readOptional(() => getCommunityDomainModuleScopeReadiness(domainId)),
          readOptional(() => listCommunityDomainServiceSettings(domainId)),
          readOptional(() => getCommunityDomainEconomicParticipation(domainId)),
          readOptional(() => getCommunityDomainNetworkPresence(domainId)),
          readOptional(() => getCommunityDomainNodeServiceMap(domainId)),
          readOptional(() => getCommunityDomainNodePrivacyMap(domainId)),
          readOptional(() => getCommunityDomainNodeAnalyticsMap(domainId)),
          readOptional(() => getCommunityDomainNodeCommunicationMap(domainId)),
          readOptional(() => getCommunityDomainNodeVaultMap(domainId)),
          readOptional(() => getCommunityDomainNetworkExchangeMap(domainId)),
          readOptional(() => getCommunityDomainRecordPrivacyMap(domainId)),
          readOptional(() => getCommunityDomainConfigurationMap(domainId)),
          readOptional(() => getCommunityDomainComplianceMap(domainId)),
          readOptional(() => getCommunityDomainAppealReadiness(domainId)),
          readOptional(() => getCommunityDomainNodeEvidenceAuthorityMap(domainId)),
          readOptional(() => getCommunityDomainNodeTrustMap(domainId)),
          readOptional(() => getCommunityDomainEvidenceRecordReadiness(domainId)),
          readOptional(() => getCommunityDomainEvidenceReleaseReadiness(domainId)),
          readOptional(() => getCommunityDomainTrustRelayReadiness(domainId)),
          readOptional(() => getCommunityDomainNotificationScopeReadiness(domainId)),
          readOptional(() => getCommunityDomainTrustMobility(domainId)),
        ]);
      }

      if (laneKey === "governance") {
        return Promise.all([
          readOptional(() => getCommunityDomainGovernanceCoverage(domainId)),
          readOptional(() => getCommunityDomainDelegationMap(domainId)),
          readOptional(() => getCommunityDomainPeriodSummary(domainId)),
          readOptional(() => getCommunityDomainSponsorSummary(domainId)),
          readOptional(() => getCommunityDomainActivityCatalogue(domainId)),
          readOptional(() => listCommunityDomainActivities(domainId, { limit: 5 })),
          readOptional(() => listCommunityDomainActivityFollowUps(domainId, { limit: 50 })),
          readOptional(() => listCommunityDomainBeneficiaryOutcomes(domainId, { limit: 5 })),
          readOptional(() =>
            listCommunityDomainOutcomeCorrectionReviews(domainId, { limit: 5 })
          ),
          readOptional(() => listCommunityDomainMembers(domainId)),
          readOptional(() => listCommunityDomainSchoolFeeExpectedPayments(domainId, { limit: 50 })),
          readOptional(() => listCommunityDomainSchoolGuardianContacts(domainId, { limit: 50 })),
        ]);
      }

      if (laneKey === "members") {
        return Promise.all([
          readOptional(() => listCommunityDomainMembers(domainId)),
          readOptional(() => getCommunityDomainMemberVerificationMap(domainId)),
          readOptional(() => getCommunityDomainNodeParticipationMap(domainId)),
          viewerUserId
            ? readOptional(() =>
                getCommunityDomainMemberPlacementSummary(domainId, viewerUserId)
              )
            : Promise.resolve(null),
        ]);
      }

      return Promise.resolve([]);
    },
    []
  );

  const applyReadinessPayloadsForLane = useCallback((laneKey: string, payloads: unknown[]) => {
    if (laneKey === "identity") {
      const [institutionalProfilePayload, socialBridgePayload, affiliationReadinessPayload] =
        payloads;
      setInstitutionalProfile(
        institutionalProfileOrNull(payloadRecordOrNull(institutionalProfilePayload, "institutional_profile"))
      );
      setSocialBridge(
        socialBridgeOrNull(payloadRecordOrNull(socialBridgePayload, "social_bridge"))
      );
      setAffiliationReadiness(
        identityReadinessMapOrNull(payloadRecordOrNull(affiliationReadinessPayload, "affiliation_readiness"))
      );
      return;
    }

    if (laneKey === "billing") {
      const [capacityPlanPayload, subscriptionPayload] = payloads;
      setCapacityPlan(capacityPlanOrNull(payloadRecordOrNull(capacityPlanPayload, "capacity_plan")));
      setSubscriptionLifecycle(subscriptionLifecycleOrNull(payloadRecordOrNull(subscriptionPayload, "subscription_lifecycle")));
      return;
    }

    if (laneKey === "structure") {
      const [
        treePayload,
        rolloutPlanPayload,
        activityMapPayload,
        activityGroupPayload,
        nodeAutonomyPayload,
        nodeEconomicPayload,
        nodeActivityPayload,
        nodeBoundaryPayload,
        nodeSchedulePayload,
        nodePaidPayload,
      ] = payloads;
      setNodeTree(payloadRecordArray(treePayload, "items") as StructureNode[]);
      setRolloutPlan(rolloutPlanOrNull(payloadRecordOrNull(rolloutPlanPayload, "rollout_plan")));
      setActivityMap(activityMapOrNull(payloadRecordOrNull(activityMapPayload, "activity_map")));
      setActivityGroupReadiness(activityGroupReadinessOrNull(payloadRecordOrNull(activityGroupPayload, "activity_group_readiness")));
      setNodeAutonomyMap(nodeProjectionMapOrNull(payloadRecordOrNull(nodeAutonomyPayload, "node_autonomy_map")));
      setNodeEconomicMap(nodeProjectionMapOrNull(payloadRecordOrNull(nodeEconomicPayload, "node_economic_map")));
      setNodeActivityMap(nodeProjectionMapOrNull(payloadRecordOrNull(nodeActivityPayload, "node_activity_map")));
      setNodeDomainBoundaryMap(nodeProjectionMapOrNull(payloadRecordOrNull(nodeBoundaryPayload, "node_domain_boundary_map")));
      setNodeScheduledActivityMap(nodeProjectionMapOrNull(payloadRecordOrNull(nodeSchedulePayload, "node_scheduled_activity_map")));
      setNodePaidActivityMap(nodeProjectionMapOrNull(payloadRecordOrNull(nodePaidPayload, "node_paid_activity_map")));
      return;
    }

    if (laneKey === "modules") {
      const [
        moduleScopePayload,
        serviceSettingsPayload,
        economicPayload,
        networkPresencePayload,
        nodeServicePayload,
        nodePrivacyPayload,
        nodeAnalyticsPayload,
        nodeCommunicationPayload,
        nodeVaultPayload,
        networkExchangePayload,
        recordPrivacyPayload,
        configurationPayload,
        compliancePayload,
        appealPayload,
        nodeEvidenceAuthorityPayload,
        nodeTrustPayload,
        evidenceReadinessPayload,
        releaseReadinessPayload,
        relayReadinessPayload,
        notificationScopePayload,
        trustMobilityPayload,
      ] = payloads;
      setModuleScopeReadiness(
        moduleScopeReadinessOrNull(payloadRecordOrNull(moduleScopePayload, "module_scope_readiness"))
      );
      setServiceSettingsProjection(
        serviceSettingsProjectionOrNull(payloadRecordOrNull(serviceSettingsPayload, "service_settings"))
      );
      setEconomicParticipation(
        economicParticipationOrNull(payloadRecordOrNull(economicPayload, "economic_participation"))
      );
      setNetworkPresence(
        networkPresenceOrNull(payloadRecordOrNull(networkPresencePayload, "network_presence"))
      );
      setNodeServiceMap(nodeProjectionMapOrNull(payloadRecordOrNull(nodeServicePayload, "node_service_map")));
      setNodePrivacyMap(nodeProjectionMapOrNull(payloadRecordOrNull(nodePrivacyPayload, "node_privacy_map")));
      setNodeAnalyticsMap(nodeProjectionMapOrNull(payloadRecordOrNull(nodeAnalyticsPayload, "node_analytics_map")));
      setNodeCommunicationMap(nodeProjectionMapOrNull(payloadRecordOrNull(nodeCommunicationPayload, "node_communication_map")));
      setNodeVaultMap(nodeProjectionMapOrNull(payloadRecordOrNull(nodeVaultPayload, "node_vault_map")));
      setNetworkExchangeMap(
        serviceBoundaryMapOrNull(payloadRecordOrNull(networkExchangePayload, "network_exchange_map"))
      );
      setRecordPrivacyMap(
        serviceBoundaryMapOrNull(payloadRecordOrNull(recordPrivacyPayload, "record_privacy_map"))
      );
      setConfigurationMap(
        serviceBoundaryMapOrNull(payloadRecordOrNull(configurationPayload, "configuration_map"))
      );
      setComplianceMap(
        serviceBoundaryMapOrNull(payloadRecordOrNull(compliancePayload, "compliance_map"))
      );
      setAppealReadiness(
        serviceBoundaryMapOrNull(payloadRecordOrNull(appealPayload, "appeal_readiness"))
      );
      setNodeEvidenceAuthorityMap(
        nodeProjectionMapOrNull(payloadRecordOrNull(nodeEvidenceAuthorityPayload, "node_evidence_authority_map"))
      );
      setNodeTrustMap(nodeProjectionMapOrNull(payloadRecordOrNull(nodeTrustPayload, "node_trust_map")));
      setEvidenceRecordReadiness(trustEvidenceReadinessMapOrNull(payloadRecordOrNull(evidenceReadinessPayload, "evidence_record_readiness")));
      setEvidenceReleaseReadiness(
        trustEvidenceReadinessMapOrNull(payloadRecordOrNull(releaseReadinessPayload, "evidence_release_readiness"))
      );
      setTrustRelayReadiness(trustEvidenceReadinessMapOrNull(payloadRecordOrNull(relayReadinessPayload, "trust_relay_readiness")));
      setNotificationScopeReadiness(
        trustEvidenceReadinessMapOrNull(payloadRecordOrNull(notificationScopePayload, "notification_scope_readiness"))
      );
      setTrustMobility(trustEvidenceReadinessMapOrNull(payloadRecordOrNull(trustMobilityPayload, "trust_mobility")));
      return;
    }

    if (laneKey === "governance") {
      const [
        governanceCoveragePayload,
        delegationMapPayload,
        periodSummaryPayload,
        sponsorSummaryPayload,
        activityCataloguePayload,
        activityRowsPayload,
        activityAttentionRowsPayload,
        beneficiaryOutcomeRowsPayload,
        beneficiaryCorrectionRowsPayload,
        memberListPayload,
        schoolFeeExpectedPaymentsPayload,
        schoolGuardianContactsPayload,
      ] = payloads;
      setGovernanceCoverage(
        governanceCoverageOrNull(payloadRecordOrNull(governanceCoveragePayload, "governance_coverage"))
      );
      setDelegationMap(
        delegationMapOrNull(payloadRecordOrNull(delegationMapPayload, "delegation_map"))
      );
      setPeriodSummary(isUnknownRecord(periodSummaryPayload) ? periodSummaryPayload : null);
      setSponsorSummary(isUnknownRecord(sponsorSummaryPayload) ? sponsorSummaryPayload : null);
      setActivityCatalogue(payloadRecordArray(activityCataloguePayload, "activity_catalogue"));
      setActivityRows(payloadRecordArray(activityRowsPayload, "items"));
      setActivityAttentionRows(payloadRecordArray(activityAttentionRowsPayload, "items"));
      setActivityAttentionSummary(activityAttentionSummaryFromPayload(activityAttentionRowsPayload));
      setBeneficiaryOutcomeRows(payloadRecordArray(beneficiaryOutcomeRowsPayload, "items"));
      setBeneficiaryCorrectionRows(payloadRecordArray(beneficiaryCorrectionRowsPayload, "items"));
      setDomainMemberRows(payloadRecordArray(memberListPayload, "items"));
      setSchoolFeeExpectedPaymentRows(payloadRecordArray(schoolFeeExpectedPaymentsPayload, "items"));
      setSchoolFeeExpectedPaymentSummary(payloadRecordOrNull(schoolFeeExpectedPaymentsPayload, "summary"));
      setSchoolGuardianContactRows(payloadRecordArray(schoolGuardianContactsPayload, "items"));
      setSchoolGuardianContactSummary(payloadRecordOrNull(schoolGuardianContactsPayload, "summary"));
      return;
    }

    if (laneKey === "members") {
      const [
        memberListPayload,
        memberVerificationPayload,
        nodeParticipationPayload,
        placementPayload,
      ] = payloads;
      setDomainMemberRows(payloadRecordArray(memberListPayload, "items"));
      setMemberVerificationMap(
        memberVerificationMapOrNull(payloadRecordOrNull(memberVerificationPayload, "member_verification_map"))
      );
      setNodeParticipationMap(nodeProjectionMapOrNull(payloadRecordOrNull(nodeParticipationPayload, "node_participation_map")));
      setPlacementSummary(
        memberPlacementSummaryOrNull(payloadRecordOrNull(placementPayload, "placement_summary"))
      );
    }
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.title = "GSN | Community Domain";
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (!communityDomainId || !dashboard || loading) return undefined;
    if (cleanText(dashboardRouteId) !== cleanText(communityDomainId)) return undefined;

    const dashboardDomainId =
      dashboard?.community_domain?.id ?? dashboard?.community_domain?.community_domain_id;
    if (
      dashboardDomainId !== undefined &&
      dashboardDomainId !== null &&
      cleanText(dashboardDomainId) !== cleanText(communityDomainId)
    ) {
      return undefined;
    }

    const laneKey = cleanText(activeLane, "structure");
    const needsBaseReadiness = !loadedReadinessLanes.__base;
    const needsLaneReadiness = !loadedReadinessLanes[laneKey];
    if (!needsBaseReadiness && !needsLaneReadiness) return undefined;
    const readinessDomainKey = cleanText(dashboardRouteId, communityDomainId);
    const viewerReadinessKey = cleanText(dashboard?.viewer?.user_id, "viewer");
    const baseReadinessCacheKey = `${readinessDomainKey}:__base`;
    const laneReadinessCacheKey = `${readinessDomainKey}:${viewerReadinessKey}:${laneKey}`;

    let cancelled = false;

    async function loadSelectedReadiness() {
      function loadOrReuseReadiness<T>(cacheKey: string, loader: () => Promise<T>): Promise<T> {
        const existing = readinessLoadPromises.current[cacheKey];
        if (existing) return existing as Promise<T>;
        const next = loader().finally(() => {
          if (readinessLoadPromises.current[cacheKey] === next) {
            delete readinessLoadPromises.current[cacheKey];
          }
        });
        readinessLoadPromises.current[cacheKey] = next as Promise<unknown>;
        return next;
      }

      const loadingKeys = [
        ...(needsBaseReadiness ? ["__base"] : []),
        ...(needsLaneReadiness ? [laneKey] : []),
      ];
      const requestId = readinessLoadSequence.current + 1;
      readinessLoadSequence.current = requestId;
      loadingKeys.forEach((key) => {
        readinessLoadIds.current[key] = requestId;
      });
      setLoadingReadinessLanes((current) => ({
        ...current,
        ...(needsBaseReadiness ? { __base: true } : {}),
        ...(needsLaneReadiness ? { [laneKey]: true } : {}),
      }));
      const viewerUserId = dashboard?.viewer?.user_id;
      try {
        const [basePayloads, lanePayloads] = await Promise.all([
          needsBaseReadiness
            ? loadOrReuseReadiness(baseReadinessCacheKey, () =>
                Promise.all([
                  readOptional(() => getCommunityDomainReadiness(communityDomainId)),
                  readOptional(() => getCommunityDomainSetupPlan(communityDomainId)),
                ])
              )
            : Promise.resolve(null),
          needsLaneReadiness
            ? loadOrReuseReadiness(laneReadinessCacheKey, () =>
                loadReadinessPayloadsForLane(laneKey, communityDomainId, viewerUserId)
              )
            : Promise.resolve(null),
        ]);

        if (!cancelled) {
          if (basePayloads) {
            const [readinessPayload, setupPlanPayload] = basePayloads;
            setSetupReadiness(setupReadinessOrNull(payloadRecordOrNull(readinessPayload, "readiness")));
            setSetupPlan(setupPlanOrNull(payloadRecordOrNull(setupPlanPayload, "setup_plan")));
          }

          if (lanePayloads) {
            applyReadinessPayloadsForLane(laneKey, lanePayloads);
          }

          setLoadedReadinessLanes((current) => ({
            ...current,
            ...(needsBaseReadiness ? { __base: true } : {}),
            ...(needsLaneReadiness ? { [laneKey]: true } : {}),
          }));
        }
      } finally {
        setLoadingReadinessLanes((current) => {
          const next = { ...current };
          loadingKeys.forEach((key) => {
            next[key] = false;
            if (readinessLoadIds.current[key] === requestId) {
              delete readinessLoadIds.current[key];
            }
          });
          return next;
        });
      }
    }

    loadSelectedReadiness().catch(() => {
      if (!cancelled) {
        setLoadedReadinessLanes((current) => ({
          ...current,
          ...(needsBaseReadiness ? { __base: true } : {}),
          ...(needsLaneReadiness ? { [laneKey]: true } : {}),
        }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    activeLane,
    applyReadinessPayloadsForLane,
    communityDomainId,
    dashboard,
    dashboardRouteId,
    loadedReadinessLanes,
    loadReadinessPayloadsForLane,
    loading,
  ]);

  const domain = useMemo<UnknownRecord>(
    () => (isUnknownRecord(dashboard?.community_domain) ? dashboard.community_domain : {}),
    [dashboard?.community_domain]
  );
  const template = useMemo<UnknownRecord>(
    () => (isUnknownRecord(dashboard?.template) ? dashboard.template : {}),
    [dashboard?.template]
  );
  const status = isUnknownRecord(dashboard?.status) ? dashboard.status : {};
  const counts = isUnknownRecord(dashboard?.counts) ? dashboard.counts : {};
  const lanes = useMemo(() => {
    const rawLanes = Array.isArray(dashboard?.lanes) ? dashboard?.lanes || [] : [];
    return [
      {
        lane_key: "settings",
        label: "Settings",
        status: "Setup",
        count: 1,
      },
      ...rawLanes.filter((lane) => lane?.lane_key !== "settings"),
    ];
  }, [dashboard?.lanes]);
  const isAdmin = Boolean(dashboard?.viewer?.can_admin);
  const canEditPayInAccount = storedPlatformAdminRole();
  const canSetupEdit = Boolean(dashboard?.viewer?.can_setup_edit || isAdmin);
  const linkedDomainClanId = Number(domain?.clan_id || 0);
  const selectedDomainClanId = linkedDomainClanId;
  const paymentClanId = linkedDomainClanId || Number(paymentClanIdDraft || 0);
  const linkedDomainClanRow =
    communityLinkClanRows.find((row) => row.id === linkedDomainClanId) || null;
  const paymentClanRow =
    communityLinkClanRows.find((row) => row.id === paymentClanId) || null;
  const latestCollectionInstruction = collectionInstructionRows[0] || null;
  const latestCollectionPublicUrl = communityCollectionPublicUrl(
    latestCollectionInstruction?.public_path
  );
  const latestAttendanceSession = attendanceSessionRows[0] || null;
  const latestAttendancePublicUrl = communityCollectionPublicUrl(
    latestAttendanceSession?.public_path
  );
  const latestResponseChannel = responseChannelRows[0] || null;
  const latestResponsePublicUrl = communityCollectionPublicUrl(
    latestResponseChannel?.public_path
  );
  const requestedLane = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return cleanText(
      params.get("lane") ||
        params.get("area") ||
        params.get("focus")
    ).toLowerCase();
  }, [location.search]);
  useEffect(() => {
    setPaymentClanIdDraft(linkedDomainClanId ? String(linkedDomainClanId) : "");
  }, [communityDomainId, linkedDomainClanId]);
  useEffect(() => {
    let alive = true;
    if (!getAccessToken()) {
      setCommunityLinkClanRows([]);
      return () => {
        alive = false;
      };
    }

    listMyClans()
      .then((payload) => {
        if (!alive) return;
        setCommunityLinkClanRows(normalizeCommunityLinkClanRows(payload));
      })
      .catch(() => {
        if (alive) setCommunityLinkClanRows([]);
      });

    return () => {
      alive = false;
    };
  }, [communityDomainId, linkedDomainClanId]);
  useEffect(() => {
    if (!requestedLane) return;
    const allowedLane = lanes.some((lane) => lane.lane_key === requestedLane);
    if (!allowedLane) return;

    setActiveLane((current) => (current === requestedLane ? current : requestedLane));
    setSetupWorkspaceOpen(true);
    setSetupJourneyMode("setup");
    setShowAdvancedTools(requestedLane !== "settings");
    setCommandGuidanceOpen(false);
    setWorkSurfaceNotesOpen(false);
    setOperatingSummaryNotesOpen(false);
    setOperatingSummaryGroupChooserOpen(false);
    setOperatingSummaryTaskChooserOpen(false);
    setSetupOverviewGroupChooserOpen(false);
    setSetupOverviewTaskChooserOpen(false);
    setSetupNoticeTaskChooserOpen(false);
    setSetupLaunchProgressOpen(false);
    setSetupLaunchEditOpen(false);
    setSetupEvidenceListOpen(false);
    setSetupWorkbenchChooserOpen(false);
    setSetupAccessTaskChooserOpen(false);
    setSetupEditGroupChooserOpen(false);
    setSetupEditStepChooserOpen(false);
    setSetupFeaturePolicyRuleChooserOpen(false);
    setSetupFeaturePolicyNotesOpen(false);
    setSetupSpotlightSlotsOpen(false);
    setServiceStageChooserOpen(false);
    setServicePacketChooserOpen(false);
    setServiceRuleDetailsOpen(false);
    setStructurePacketChooserOpen(false);
    setMemberPacketChooserOpen(false);
    setGovernanceGroupChooserOpen(false);
    setGovernanceTaskChooserOpen(false);
    setBillingTaskChooserOpen(false);
    setBillingPaymentGroupChooserOpen(false);
    setBillingPaymentStepChooserOpen(false);
    setBillingAccountTaskChooserOpen(false);
    setRealLifeRecordTypeChooserOpen(false);
    focusWorkSurfaceAfterOpenRef.current = true;
  }, [lanes, requestedLane]);
  useEffect(() => {
    if (activeLane !== "settings" || setupJourneyMode === "edit") {
      setOperatingSummaryGroupChooserOpen(false);
      setOperatingSummaryTaskChooserOpen(false);
    }
  }, [activeLane, setupJourneyMode]);
  useEffect(() => {
    const shouldShowSetupAccessCard = setupJourneyMode === "edit" || !canSetupEdit;
    if (activeLane !== "settings" || !setupWorkspaceOpen || !shouldShowSetupAccessCard) {
      setSetupWorkbenchChooserOpen(false);
      setSetupAccessTaskChooserOpen(false);
    }
  }, [activeLane, canSetupEdit, setupJourneyMode, setupWorkspaceOpen]);
  useEffect(() => {
    if (activeSetupWorkbenchTask !== "access") {
      setSetupAccessTaskChooserOpen(false);
    }
  }, [activeSetupWorkbenchTask]);
  useEffect(() => {
    if (
      activeLane !== "settings" ||
      !setupWorkspaceOpen ||
      activeSetupStep !== "evidence"
    ) {
      setSetupEvidenceListOpen(false);
    }
  }, [activeLane, activeSetupStep, setupWorkspaceOpen]);
  useEffect(() => {
    if (
      activeLane !== "settings" ||
      !setupWorkspaceOpen ||
      activeSetupStep !== "launch"
    ) {
      setSetupLaunchProgressOpen(false);
      setSetupLaunchEditOpen(false);
    }
  }, [activeLane, activeSetupStep, setupWorkspaceOpen]);
  useEffect(() => {
    if (
      activeLane !== "settings" ||
      !setupWorkspaceOpen ||
      activeSetupStep !== "launch"
    ) {
      setSetupEditGroupChooserOpen(false);
      setSetupEditStepChooserOpen(false);
    }
  }, [activeLane, activeSetupStep, setupWorkspaceOpen]);
  useEffect(() => {
    if (
      activeLane !== "settings" ||
      !setupWorkspaceOpen ||
      activeSetupStep !== "services"
    ) {
      setSetupFeaturePolicyRuleChooserOpen(false);
      setSetupFeaturePolicyNotesOpen(false);
      setSetupSpotlightSlotsOpen(false);
    }
  }, [activeLane, activeSetupStep, setupWorkspaceOpen]);
  useEffect(() => {
    if (activeSetupFeaturePolicyRule !== "spotlight") {
      setSetupSpotlightSlotsOpen(false);
    }
  }, [activeSetupFeaturePolicyRule]);
  useEffect(() => {
    if (activeLane !== "members") {
      setMemberStageChooserOpen(false);
      setMemberPacketChooserOpen(false);
      setMemberRosterTaskChooserOpen(false);
    }
  }, [activeLane]);
  useEffect(() => {
    if (activeMemberDetail !== "roster") {
      setMemberRosterTaskChooserOpen(false);
    }
  }, [activeMemberDetail]);
  useEffect(() => {
    if (activeLane !== "modules") {
      setServiceStageChooserOpen(false);
      setServicePacketChooserOpen(false);
      setServiceRuleDetailsOpen(false);
    }
  }, [activeLane]);
  useEffect(() => {
    if (activeServiceDetail !== "boundaries") {
      setServiceRuleDetailsOpen(false);
    }
  }, [activeServiceDetail]);
  useEffect(() => {
    if (activeLane !== "structure") {
      setStructureStageChooserOpen(false);
      setStructurePacketChooserOpen(false);
    }
  }, [activeLane]);
  useEffect(() => {
    if (activeLane !== "governance") {
      setGovernanceGroupChooserOpen(false);
      setGovernanceTaskChooserOpen(false);
    }
  }, [activeLane]);
  useEffect(() => {
    if (activeLane !== "billing") {
      setBillingTaskChooserOpen(false);
      setBillingPaymentGroupChooserOpen(false);
      setBillingPaymentStepChooserOpen(false);
      setBillingAccountTaskChooserOpen(false);
    }
  }, [activeLane]);
  useEffect(() => {
    if (activeBillingTask !== "payment_code") {
      setBillingPaymentGroupChooserOpen(false);
      setBillingPaymentStepChooserOpen(false);
    }
  }, [activeBillingTask]);
  useEffect(() => {
    if (activeBillingTask !== "account") {
      setBillingAccountTaskChooserOpen(false);
    }
  }, [activeBillingTask]);
  const latestMembershipRequest = latestRelevantMembershipRequest(ownMembershipRequests);
  const latestMembershipRequestId = cleanText(latestMembershipRequest?.id);
  const membershipAccessRequests = sortMembershipAccessRequests(
    reviewerQueue.filter(isSelfServiceMembershipAccessRequest)
  );
  const governanceReviewCounts = reviewStatusCounts(reviewerQueue);
  const governancePendingCount =
    (governanceReviewCounts.pending || 0) +
    (governanceReviewCounts.pending_review || 0);
  const governanceApprovedCount = governanceReviewCounts.approved || 0;
  const institutionalOpenReviewCount = Number(counts.open_reviews || 0);
  const governanceAttentionCount = isAdmin
    ? governancePendingCount
    : institutionalOpenReviewCount;
  const selectedLane = lanes.find((lane) => lane.lane_key === activeLane) || lanes[0];
  const activeSetupWorkbenchTaskOption =
    SETUP_WORKBENCH_TASK_OPTIONS.find((task) => task.key === activeSetupWorkbenchTask) ||
    SETUP_WORKBENCH_TASK_OPTIONS[0];
  const activeSetupAccessTaskOption =
    SETUP_ACCESS_TASK_OPTIONS.find((task) => task.key === activeSetupAccessTask) ||
    SETUP_ACCESS_TASK_OPTIONS[0];
  const activeDomainMemberCount = domainMemberRows.filter(
    (row) => cleanText(row?.status, "inactive").toLowerCase() === "active"
  ).length;
  const inactiveDomainMemberCount = Math.max(
    domainMemberRows.length - activeDomainMemberCount,
    0
  );
  const memberRosterSummaryRows: Array<[string, number]> = [
    ["Loaded members", domainMemberRows.length],
    ["Active proof", activeDomainMemberCount],
    ["Inactive history", inactiveDomainMemberCount],
  ];
  const domainInSetup = isCommunityDomainInSetup(status, domain);
  const domainOperational = isCommunityDomainOperational(status, domain);
  const pageTitle = domainInSetup
    ? "Community Domain setup"
    : "Community Domain dashboard";
  const setupStepIndex = Math.max(
    0,
    SETUP_STEP_OPTIONS.findIndex((option) => option.key === activeSetupStep)
  );
  const isBaseReadinessLoading = Boolean(loadingReadinessLanes.__base);
  const isActiveLaneReadinessLoading = Boolean(
    loadingReadinessLanes[cleanText(activeLane, "structure")]
  );
  const setupPrimaryAction = setupReadiness?.primary_next_action || dashboard?.primary_next_action;
  const setupPrimaryActionLaneKey = laneForAction(setupPrimaryAction?.action_key);
  const dashboardPrimaryActionLaneKey = laneForAction(dashboard?.primary_next_action?.action_key);
  const setupPrimaryActionHasLane = lanes.some((lane) => lane.lane_key === setupPrimaryActionLaneKey);
  const hasServicesLane = lanes.some((lane) => lane.lane_key === "modules");
  const primaryActionLaneKey = setupPrimaryActionHasLane
    ? setupPrimaryActionLaneKey
    : setupPrimaryActionLaneKey === "verification" && hasServicesLane
    ? "modules"
    : dashboardPrimaryActionLaneKey;
  const primaryActionLane =
    lanes.find((lane) => lane.lane_key === primaryActionLaneKey) || selectedLane;
  const primaryActionLaneLabel = laneDisplayLabel(primaryActionLane, "work");
  const operatingStateCopy = communityDomainOperatingStateCopy(status);
  const operationalLaneKey = firstAvailableOperationalLaneKey(lanes, status);
  const operationalLane =
    lanes.find((lane) => lane.lane_key === operationalLaneKey) || primaryActionLane;
  const operationalLaneLabel = laneDisplayLabel(operationalLane, "work");
  const mainActionLaneKey = domainOperational ? operationalLaneKey : primaryActionLaneKey;
  const mainActionLaneLabel = domainOperational ? operationalLaneLabel : primaryActionLaneLabel;
  const mainActionCopy = domainOperational
    ? operatingStateCopy.nextStep
    : cleanText(
        setupPrimaryAction?.label,
        "Review the current Community Domain setup state."
      );
  const otherToolsLaneKey =
    domainOperational
      ? operationalLaneKey
      : lanes.find((lane) => cleanText(lane.lane_key) !== "settings")?.lane_key ||
        primaryActionLaneKey;
  const showDomainWorkSurface =
    setupWorkspaceOpen || showAdvancedTools || setupJourneyMode === "edit";
  const showOtherDomainToolsEntry = setupJourneyMode === "edit";
  const serviceFlowGuideDomainId = cleanText(domain?.id || communityDomainId);
  const serviceFlowGuideMonthKey = currentServiceFlowGuideMonthKey();
  const serviceFlowGuideDismissalStorageKey = serviceFlowGuideDismissalKey(
    serviceFlowGuideDomainId,
    serviceFlowGuideMonthKey
  );
  const serviceFlowMonthEndPrompt = isServiceFlowMonthEndWindow();
  const churchServiceFlowDomain = isChurchServiceDomain(domain);
  const serviceFlowHasMessageQr = domainNotices.some((item) =>
    Boolean(cleanText(item.public_path))
  );
  const serviceFlowHasCollectionQr = Boolean(
    latestCollectionPublicUrl || collectionInstructionRows.length
  );
  const serviceFlowHasAttendanceQr = Boolean(
    latestAttendancePublicUrl || attendanceSessionRows.length
  );
  const serviceFlowHasResponseQr = Boolean(
    latestResponsePublicUrl || responseChannelRows.length
  );
  const serviceFlowNextStep: ServiceFlowGuideStepKey = !serviceFlowHasMessageQr
    ? "message"
    : !serviceFlowHasAttendanceQr
    ? "attendance"
    : !serviceFlowHasCollectionQr
    ? "offering"
    : !serviceFlowHasResponseQr
    ? "response"
    : "summary";
  const serviceFlowPromptVisible = Boolean(
    isAdmin &&
      domainOperational &&
      churchServiceFlowDomain &&
      (serviceFlowGuidePromptReason || serviceFlowGuideOpen || !serviceFlowGuideDismissed)
  );
  const serviceFlowPromptTitle = serviceFlowGuidePromptReason
    ? serviceFlowGuidePromptReason
    : serviceFlowMonthEndPrompt
    ? "Prepare this month's church memory."
    : "Let GSN guide the next service step.";
  const serviceFlowPromptKicker = serviceFlowGuidePromptReason
    ? "Next step prompt"
    : serviceFlowMonthEndPrompt
    ? "Month-end prompt"
    : "Service guide";
  const serviceFlowGuideRows: Array<[
    ServiceFlowGuideStepKey,
    string,
    string
  ]> = [
    ["message", serviceFlowHasMessageQr ? "QR ready" : "Next", "Create a short public-safe service message."],
    ["attendance", serviceFlowHasAttendanceQr ? "Opened" : "Live", "Show a live QR so members mark themselves present."],
    ["offering", serviceFlowHasCollectionQr ? "Ready" : "Prepare", "Publish the approved offering or donation QR."],
    ["response", serviceFlowHasResponseQr ? "Open" : "After service", "Collect questions, needs, comments, and follow-up requests."],
    ["summary", "Review", "Prepare the Church Summary from recorded facts."],
  ];
  useEffect(() => {
    if (!serviceFlowGuideDismissalStorageKey || typeof window === "undefined") {
      setServiceFlowGuideDismissed(false);
      setServiceFlowGuidePromptReason("");
      return;
    }
    setServiceFlowGuideDismissed(
      window.localStorage.getItem(serviceFlowGuideDismissalStorageKey) === "dismissed"
    );
    setServiceFlowGuidePromptReason("");
    setServiceFlowGuideOpen(false);
  }, [serviceFlowGuideDismissalStorageKey]);
  useEffect(() => {
    if (!showDomainWorkSurface || !focusWorkSurfaceAfterOpenRef.current) {
      return;
    }
    focusWorkSurfaceAfterOpenRef.current = false;
    window.requestAnimationFrame(() => {
      workSurfaceRef.current?.scrollIntoView({ block: "start", behavior: "auto" });
    });
  }, [activeLane, setupWorkspaceOpen, showAdvancedTools, showDomainWorkSurface]);
  const primaryActionFallbackNote =
    !setupPrimaryActionHasLane && setupPrimaryActionLaneKey === "verification" && hasServicesLane
      ? "GSN opens Services because authority verification is shown there as a readiness row. Actual authority verification still needs its separate owner or admin path."
      : "";
  const billingIsActive =
    cleanText(status.billing_status || selectedLane?.status).toLowerCase() === "active";
  const setupDraftDomainId = cleanText(domain?.id || communityDomainId);
  const setupEvidenceItems: UnknownRecord[] =
    isUnknownRecord(setupEvidence) && Array.isArray(setupEvidence.items)
      ? setupEvidence.items.filter(isUnknownRecord)
      : [];
  const setupProgress = setupDraftCompletion(
    setupDraft,
    domainPayment,
    setupEvidenceItems
  );
  const featurePolicyDraft = useMemo(
    () => parseDomainFeaturePolicy(setupDraft.feature_policy_json),
    [setupDraft.feature_policy_json]
  );
  const effectiveFeaturePolicy = lockedFeaturePolicy || featurePolicyDraft;
  const latestGovernancePackage = isUnknownRecord(dashboard?.governance_package)
    ? dashboard.governance_package
    : null;
  const latestGovernancePackageVersion = cleanText(latestGovernancePackage?.version);
  const latestGovernancePackageLockedAt = cleanText(
    latestGovernancePackage?.locked_at || latestGovernancePackage?.created_at
  );
  const latestGovernancePackageHash = cleanText(
    latestGovernancePackage?.package_hash_short || latestGovernancePackage?.package_hash
  ).slice(0, 12);
  const featurePolicySourceLabel = latestGovernancePackage
    ? `Locked governance package v${latestGovernancePackageVersion || "1"}`
    : lockedFeaturePolicy
    ? "Saved domain policy"
    : "Setup draft";
  const featurePolicySourceDetail = latestGovernancePackage
    ? `Server package${latestGovernancePackageHash ? ` ${latestGovernancePackageHash}` : ""} is locked by owner/admin. Edit the draft, then save setup again to create a new package version.`
    : lockedFeaturePolicy
    ? "Actions use the active policy saved for this Community Domain. Save setup to create the server governance package lock."
    : "Actions use this setup draft until the owner/admin locks a governance package.";
  const activeSetupFeaturePolicyRow =
    DOMAIN_FEATURE_POLICY_ROWS.find((row) => row.key === activeSetupFeaturePolicyRule) ||
    DOMAIN_FEATURE_POLICY_ROWS[0];
  const memberInvitesPolicyMode = effectiveFeaturePolicy.features.member_invites;
  const memberInvitesOff = domainFeatureIsOff(effectiveFeaturePolicy, "member_invites");
  const paymentsContributionsPolicyMode =
    effectiveFeaturePolicy.features.payments_contributions;
  const paymentsContributionsOff = domainFeatureIsOff(
    effectiveFeaturePolicy,
    "payments_contributions"
  );
  const activeDomainPermissionFacts: Array<[string, string]> =
    DOMAIN_FEATURE_POLICY_ROWS.map((row) => [
      row.label,
      featurePolicyModeLabel(effectiveFeaturePolicy.features[row.key]),
    ]);
  const activeSetupTemplateOption = setupTemplateOptionForDraft(setupDraft);
  const activeSetupStepDisplay = setupStepDisplay(activeSetupStep, setupDraft);
  const setupIdentityNameReady = setupDomainNameCheckIsReady(
    setupDomainNameCheck,
    setupDraft
  );
  const setupIdentityCategoryReady = Boolean(
    cleanText(setupDraft.domain_type) && cleanText(setupDraft.template_key)
  );
  const setupIdentityProfileReady = Boolean(
    cleanText(setupDraft.display_name) && cleanText(setupDraft.public_profile)
  );
  const setupResponsibleUserId = cleanText(dashboard?.viewer?.user_id);
  const setupResponsibleIdentityReady = Boolean(setupResponsibleUserId);
  const setupCategoryCanOpen = setupResponsibleIdentityReady && setupIdentityNameReady;
  const activeSetupEditGroup = useMemo<SetupEditGroupKey>(() => {
    if (
      activeSetupStep === "structure" ||
      activeSetupStep === "members" ||
      activeSetupStep === "governance"
    ) {
      return "people";
    }
    if (activeSetupStep === "services") {
      return "services";
    }
    return "foundation";
  }, [activeSetupStep]);
  const activeSetupEditGroupOption =
    SETUP_EDIT_GROUP_OPTIONS.find((group) => group.key === activeSetupEditGroup) ||
    SETUP_EDIT_GROUP_OPTIONS[0];
  const activeSetupEditGroupSteps = SETUP_STEP_OPTIONS.filter(
    (option) =>
      option.key !== "launch" &&
      activeSetupEditGroupOption.stepKeys.includes(option.key)
  );
  const setupEditingLocked = !canSetupEdit;
  const setupEditLockMessage =
    "Only the owner/admin or an authorised setup editor can edit this setup.";
  const setupAccessLabel = setupEditingLocked
    ? "Needs owner approval"
    : isAdmin
    ? "Owner/admin editing"
    : "Setup editor";
  const showSetupAccessCard = setupJourneyMode === "edit" || setupEditingLocked;
  const showActiveDomainSettingsSummary =
    domainOperational && activeLane === "settings" && setupJourneyMode !== "edit";
  const lockedFeaturePolicyJson = lockedFeaturePolicy
    ? serializeDomainFeaturePolicy(lockedFeaturePolicy)
    : "";

  useEffect(() => {
    const domainId = cleanText(domain?.id || communityDomainId);
    if (!domainId || !dashboard) return;
    const domainDraft = setupDraftFromDomain(domain);
    const policyBackedDomainDraft = lockedFeaturePolicyJson
      ? {
          ...domainDraft,
          feature_policy_json: lockedFeaturePolicyJson,
        }
      : domainDraft;
    const stored = readCommunityDomainSetupDraft(domainId);
    const safeStored = setupDraftBelongsToDomain(stored, domainDraft) ? stored : null;
    setSetupDraft(
      normalizePillarOfHopeSetupDraft(domain, {
        ...policyBackedDomainDraft,
        ...(safeStored || {}),
      })
    );
    setSetupDomainNameCheck({
      status: "idle",
      domainName: domainDraft.domain_name,
      message: "Check the domain code before saving identity setup.",
    });
    setSetupCompletionSavedAt("");
    setFeaturePolicyLockedAt(
      latestGovernancePackageLockedAt || lockedFeaturePolicyLoadedAt || ""
    );
  }, [
    communityDomainId,
    dashboard,
    domain,
    lockedFeaturePolicyJson,
    lockedFeaturePolicyLoadedAt,
    latestGovernancePackageLockedAt,
  ]);

  function updateSetupDraftField(
    key: keyof CommunityDomainSetupDraft,
    value: string
  ) {
    if (setupEditingLocked) {
      setMessage(setupEditLockMessage);
      return;
    }
    setSetupCompletionSavedAt("");
    if (key === "domain_name") {
      setSetupDomainNameCheck({
        status: "idle",
        domainName: value,
        message: "Check this domain code before saving it.",
      });
    }
    setSetupDraft((current) => ({
      ...current,
      [key]: value,
    }));
  }

  function applySetupTemplateOption(option: SetupTemplateOption) {
    if (setupEditingLocked) {
      setMessage(setupEditLockMessage);
      return;
    }
    setSetupCompletionSavedAt("");
    setSetupDraft((current) => ({
      ...current,
      domain_type: option.domainType,
      template_key: option.templateKey,
    }));
    setSetupPackageEditOpen(false);
    setMessage(
      `${option.label} package selected. GSN will show this setup through that package first.`
    );
  }
  function updateFeaturePolicy(nextConfig: DomainFeaturePolicyConfig) {
    if (setupEditingLocked) {
      setMessage(setupEditLockMessage);
      return;
    }
    setSetupCompletionSavedAt("");
    setFeaturePolicyLockedAt("");
    setSetupDraft((current) => ({
      ...current,
      feature_policy_json: serializeDomainFeaturePolicy(nextConfig),
    }));
  }

  function updateFeaturePolicyMode(
    featureKey: DomainFeaturePolicyKey,
    mode: DomainFeaturePolicyMode
  ) {
    updateFeaturePolicy({
      ...featurePolicyDraft,
      features: {
        ...featurePolicyDraft.features,
        [featureKey]: mode,
      },
    });
  }

  function updateSpotlightPolicyNumber(
    key: keyof DomainFeaturePolicyConfig["spotlight"],
    value: string
  ) {
    const fallback = featurePolicyDraft.spotlight[key];
    updateFeaturePolicy({
      ...featurePolicyDraft,
      spotlight: {
        ...featurePolicyDraft.spotlight,
        [key]: boundedPositiveInt(value, fallback, key === "rotation_hours" ? 168 : 50),
      },
    });
  }

  function updateDelegationPackageField(
    key: keyof Pick<DomainDelegationPackageConfig, "operator_gsn_id" | "operator_phone" | "handover_note">,
    value: string
  ) {
    updateFeaturePolicy({
      ...featurePolicyDraft,
      delegation_package: {
        ...featurePolicyDraft.delegation_package,
        [key]: value,
      },
    });
  }

  function updateDelegationPowerMode(
    powerKey: DelegationPowerKey,
    mode: DelegationPowerMode
  ) {
    updateFeaturePolicy({
      ...featurePolicyDraft,
      delegation_package: {
        ...featurePolicyDraft.delegation_package,
        powers: {
          ...featurePolicyDraft.delegation_package.powers,
          [powerKey]: mode,
        },
      },
    });
  }
  function saveSetupProgress(): CommunityDomainSetupDraft | null {
    if (setupEditingLocked) {
      setMessage(setupEditLockMessage);
      return null;
    }
    const saved = writeCommunityDomainSetupDraft(setupDraftDomainId, setupDraft);
    setSetupDraft(saved);
    setMessage("Community Domain setup progress saved on this device for 48 hours.");
    return saved;
  }

  async function checkSetupDomainName() {
    if (setupEditingLocked) {
      setMessage(setupEditLockMessage);
      return false;
    }
    const requestedName = cleanText(setupDraft.domain_name);
    if (requestedName.length < 2) {
      setSetupDomainNameCheck({
        status: "blocked",
        domainName: requestedName,
        message: "Enter the domain code before checking it.",
      });
      return false;
    }

    setBusySetupDomainCheck(true);
    try {
      const result = await checkCommunityDomainAvailability(requestedName);
      const normalizedName = cleanText(result?.normalized_domain_name || requestedName);
      const isCurrentDomainName =
        normalizedSetupText(normalizedName) === normalizedSetupText(domain?.domain_name);
      const ready = Boolean(result?.available || isCurrentDomainName);
      const messageText = ready
        ? isCurrentDomainName
          ? "This domain code already belongs to this draft."
          : "This domain code is available. Save and continue to keep it in this setup."
        : setupDomainAvailabilityReasonText(result?.reason);

      setSetupDomainNameCheck({
        status: ready ? "ready" : "blocked",
        domainName: normalizedName,
        message: messageText,
      });
      setMessage(messageText);
      return ready;
    } catch (err) {
      const messageText =
        errorMessageText(err) || "GSN could not check this domain code right now.";
      setSetupDomainNameCheck({
        status: "blocked",
        domainName: requestedName,
        message: messageText,
      });
      setMessage(messageText);
      return false;
    } finally {
      setBusySetupDomainCheck(false);
    }
  }

  async function saveOfficialProfile(): Promise<boolean> {
    if (!isAdmin) {
      setMessage("Only a Community Domain owner or domain admin can save official profile settings.");
      return false;
    }
    const requestDomainId = cleanText(communityDomainId);
    if (!requestDomainId) return false;

    setBusyProfileSave(true);
    try {
      const payload = await updateCommunityDomainProfile(requestDomainId, {
        domain_name: setupDraft.domain_name,
        display_name: setupDraft.display_name,
        domain_type: setupDraft.domain_type,
        template_key: setupDraft.template_key,
        country: setupDraft.country,
        state: setupDraft.state,
        public_profile: setupDraft.public_profile,
      });
      const updatedDomain = payload?.community_domain;
      if (updatedDomain) {
        setDashboard((current) =>
          current
            ? {
                ...current,
                community_domain: updatedDomain,
              }
            : current
        );
      }
      const saved = writeCommunityDomainSetupDraft(setupDraftDomainId, {
        ...setupDraft,
        ...(updatedDomain ? setupDraftFromDomain(updatedDomain) : {}),
        authority_evidence_label: setupDraft.authority_evidence_label,
        authority_evidence_reference: setupDraft.authority_evidence_reference,
        authority_evidence_note: setupDraft.authority_evidence_note,
        structure_note: setupDraft.structure_note,
        members_note: setupDraft.members_note,
        governance_note: setupDraft.governance_note,
        services_note: setupDraft.services_note,
        feature_policy_json: setupDraft.feature_policy_json,
      });
      setSetupDraft(saved);
      setMessage("Official Community Domain profile saved. Payment and verification are still separate.");
      return true;
    } catch (err) {
      setMessage(errorDetailMessage(err, "GSN could not save the Community Domain profile."));
      return false;
    } finally {
      setBusyProfileSave(false);
    }
  }

  const loadSetupEvidence = useCallback(async () => {
    if (!isAdmin) return null;
    const requestDomainId = cleanText(communityDomainId);
    if (!requestDomainId) return null;
    try {
      const payload = await getCommunityDomainSetupEvidence(requestDomainId);
      if (isCurrentDomainRequest(requestDomainId)) {
        setSetupEvidence(payload || null);
      }
      return payload;
    } catch {
      if (isCurrentDomainRequest(requestDomainId)) {
        setSetupEvidence(null);
      }
      return null;
    }
  }, [communityDomainId, isAdmin, isCurrentDomainRequest]);

  async function submitSetupEvidence() {
    if (!isAdmin) {
      setMessage("Only a Community Domain owner or domain admin can submit setup evidence.");
      return;
    }
    const requestDomainId = cleanText(communityDomainId);
    if (!requestDomainId) return;
    const title = cleanText(
      setupDraft.authority_evidence_label || "Community Domain authority evidence"
    );
    const externalReference = cleanText(setupDraft.authority_evidence_reference);
    if (!setupEvidenceFile && !externalReference) {
      setMessage("Add an evidence file or a reference before submitting evidence.");
      return;
    }

    setBusySetupEvidence(true);
    try {
      const payload = await submitCommunityDomainSetupEvidence(requestDomainId, {
        evidence_type: "authority_document",
        title,
        description: setupDraft.authority_evidence_note,
        external_reference: externalReference,
        file: setupEvidenceFile,
      });
      if (isCurrentDomainRequest(requestDomainId)) {
        setSetupEvidence(payload || null);
        setSetupEvidenceFile(null);
      }
      const saved = saveSetupProgress();
      if (!saved) return;
      setMessage(
        "Community Domain setup evidence submitted for private review. This does not verify the domain yet."
      );
    } catch (err) {
      setMessage(errorDetailMessage(err, "GSN could not submit the setup evidence."));
    } finally {
      setBusySetupEvidence(false);
    }
  }

  async function delegateSetupEditor(action: "appoint" | "revoke" | "request") {
    if (action !== "request" && !isAdmin) {
      setMessage("Only the owner/admin can authorise or remove setup editors.");
      return;
    }
    const subject = cleanText(setupEditorSubject);
    if (subject.length < 2) {
      setMessage("Enter the GSN email, phone, GSN ID, or user id first.");
      return;
    }
    const requestDomainId = cleanText(communityDomainId);
    if (!requestDomainId) return;

    setBusySetupEditorDelegate(true);
    try {
      const payload = await delegateCommunityDomainSetupEditor(requestDomainId, {
        subject,
        action,
        title: "Setup editor",
        note: setupEditorNote,
      });
      const result = isUnknownRecord(payload) ? payload : null;
      setSetupEditorResult(result);
      setMessage(
        cleanText(
          result?.message,
          action === "appoint"
            ? "Setup editor authority delegated."
            : action === "request"
            ? "Setup editor request sent for owner/admin approval."
            : "Setup editor authority removed."
        )
      );
      setSetupEditorNote("");
      await loadDashboard();
    } catch (err) {
      setMessage(errorDetailMessage(err, "GSN could not update setup editor authority."));
    } finally {
      setBusySetupEditorDelegate(false);
    }
  }

  function openSetupJourney(mode: "setup" | "edit") {
    focusWorkSurfaceAfterOpenRef.current = true;
    setSetupJourneyMode(mode);
    setActiveSetupOverviewTask("next_setup");
    setActiveSetupNoticeTask("recent");
    setActiveSetupAccessTask("summary");
    setActiveLane("settings");
    if (mode === "setup") {
      setActiveSetupStep(setupStepForLane(mainActionLaneKey));
    }
    setSetupWorkspaceOpen(true);
    setShowAdvancedTools(false);
    setCommandGuidanceOpen(false);
    setWorkSurfaceNotesOpen(false);
    setOperatingSummaryNotesOpen(false);
    setOperatingSummaryGroupChooserOpen(false);
    setOperatingSummaryTaskChooserOpen(false);
    setSetupLaunchProgressOpen(false);
    setSetupLaunchEditOpen(false);
    setSetupWorkbenchChooserOpen(false);
    setSetupAccessTaskChooserOpen(false);
    setSetupEditGroupChooserOpen(false);
    setSetupEditStepChooserOpen(false);
    setSetupFeaturePolicyRuleChooserOpen(false);
    setSetupFeaturePolicyNotesOpen(false);
    setSetupSpotlightSlotsOpen(false);
    setServiceStageChooserOpen(false);
    setServicePacketChooserOpen(false);
    setServiceRuleDetailsOpen(false);
    setStructureStageChooserOpen(false);
    setStructurePacketChooserOpen(false);
    setMemberPacketChooserOpen(false);
    setGovernanceGroupChooserOpen(false);
    setGovernanceTaskChooserOpen(false);
    setRealLifeRecordTypeChooserOpen(false);
    setActivityRecordTaskChooserOpen(false);
    setBeneficiaryOutcomeTaskChooserOpen(false);
    if (mode === "edit") {
      setMessage(
        setupEditingLocked
          ? "This setup is locked. Ask the owner/admin to authorise editing before changing it."
          : "Edit setup is open. Owner/admin authority, setup-editor authority, and changes are still recorded separately."
      );
      return;
    }
    setMessage("");
  }

  function openSetupJourneyAt(step: SetupStepKey, mode: "setup" | "edit" = "setup") {
    openSetupJourney(mode);
    setActiveSetupStep(step);
  }
  function selectGovernanceTask(task: GovernanceTaskKey) {
    setActiveGovernanceTask(task);
    setGovernanceGroupChooserOpen(false);
    setGovernanceTaskChooserOpen(false);
    setDirectorSummaryTaskChooserOpen(false);
    setSponsorSummaryTaskChooserOpen(false);
    setRealLifeRecordTypeChooserOpen(false);
    setActivityRecordTaskChooserOpen(false);
    setBeneficiaryOutcomeTaskChooserOpen(false);
    if (task === "real_life_record") {
      setActiveRealLifeRecordTask((current) => current || "activity");
      setActiveActivityRecordTask("record");
      setActiveActivityRecordStage("person");
      setActivityRecordStageChooserOpen(false);
      setBeneficiaryOutcomeRecordStageChooserOpen(false);
    }
  }

  function openRealLifeRecordTask(task: RealLifeRecordTask) {
    focusWorkSurfaceAfterOpenRef.current = true;
    setActiveGovernanceTask("real_life_record");
    setActiveRealLifeRecordTask(task);
    if (task === "activity") {
      setActiveActivityRecordTask("record");
      setActivityRecordTaskChooserOpen(false);
      setActiveActivityRecordStage("person");
      setActivityRecordStageChooserOpen(false);
      setBeneficiaryOutcomeRecordStageChooserOpen(false);
    } else {
      setActiveBeneficiaryOutcomeTask("record");
      setBeneficiaryOutcomeTaskChooserOpen(false);
      setActiveBeneficiaryOutcomeRecordStage("person");
      setActivityRecordStageChooserOpen(false);
      setBeneficiaryOutcomeRecordStageChooserOpen(false);
    }
    setSetupJourneyMode("setup");
    setSetupWorkspaceOpen(false);
    setShowAdvancedTools(true);
    setOperatingAreaPickerOpen(false);
    setCommandGuidanceOpen(false);
    setWorkSurfaceNotesOpen(false);
    setOperatingSummaryNotesOpen(false);
    setSetupOverviewGroupChooserOpen(false);
    setSetupOverviewTaskChooserOpen(false);
    setSetupNoticeTaskChooserOpen(false);
    setSetupLaunchProgressOpen(false);
    setSetupLaunchEditOpen(false);
    setSetupEvidenceListOpen(false);
    setSetupWorkbenchChooserOpen(false);
    setSetupAccessTaskChooserOpen(false);
    setSetupEditGroupChooserOpen(false);
    setSetupEditStepChooserOpen(false);
    setSetupFeaturePolicyRuleChooserOpen(false);
    setSetupFeaturePolicyNotesOpen(false);
    setSetupSpotlightSlotsOpen(false);
    setServicePacketChooserOpen(false);
    setServiceRuleDetailsOpen(false);
    setStructurePacketChooserOpen(false);
    setMemberPacketChooserOpen(false);
    setGovernanceGroupChooserOpen(false);
    setGovernanceTaskChooserOpen(false);
    setRealLifeRecordTypeChooserOpen(false);
    setActiveLane("governance");
    setMessage("");
  }

  function closeDomainCommandDrawers() {
    setOperatingAreaPickerOpen(false);
    setCommandGuidanceOpen(false);
    setWorkSurfaceNotesOpen(false);
    setOperatingSummaryNotesOpen(false);
    setOperatingSummaryGroupChooserOpen(false);
    setOperatingSummaryTaskChooserOpen(false);
    setSetupOverviewGroupChooserOpen(false);
    setSetupOverviewTaskChooserOpen(false);
    setSetupNoticeTaskChooserOpen(false);
    setSetupLaunchProgressOpen(false);
    setSetupLaunchEditOpen(false);
    setSetupEvidenceListOpen(false);
    setSetupWorkbenchChooserOpen(false);
    setSetupAccessTaskChooserOpen(false);
    setSetupEditGroupChooserOpen(false);
    setSetupEditStepChooserOpen(false);
    setSetupFeaturePolicyRuleChooserOpen(false);
    setSetupFeaturePolicyNotesOpen(false);
    setSetupSpotlightSlotsOpen(false);
    setServiceStageChooserOpen(false);
    setServicePacketChooserOpen(false);
    setServiceRuleDetailsOpen(false);
    setStructureStageChooserOpen(false);
    setStructurePacketChooserOpen(false);
    setMemberStageChooserOpen(false);
    setMemberPacketChooserOpen(false);
    setMemberRosterTaskChooserOpen(false);
    setGovernanceGroupChooserOpen(false);
    setGovernanceTaskChooserOpen(false);
    setDirectorSummaryTaskChooserOpen(false);
    setSponsorSummaryTaskChooserOpen(false);
    setBillingTaskChooserOpen(false);
    setBillingPaymentGroupChooserOpen(false);
    setBillingPaymentStepChooserOpen(false);
    setBillingAccountTaskChooserOpen(false);
    setRealLifeRecordTypeChooserOpen(false);
    setActivityRecordTaskChooserOpen(false);
    setBeneficiaryOutcomeTaskChooserOpen(false);
    setActivityRecordStageChooserOpen(false);
    setBeneficiaryOutcomeRecordStageChooserOpen(false);
  }

  function openDailyWorkLane() {
    focusWorkSurfaceAfterOpenRef.current = true;
    setSetupJourneyMode("setup");
    setSetupWorkspaceOpen(false);
    setShowAdvancedTools(true);
    closeDomainCommandDrawers();
    setActiveLane(operationalLaneKey);
    setMessage("");
  }

  function openPeopleLane() {
    focusWorkSurfaceAfterOpenRef.current = true;
    setSetupJourneyMode("setup");
    setSetupWorkspaceOpen(false);
    setShowAdvancedTools(true);
    closeDomainCommandDrawers();
    setMemberRosterTaskChooserOpen(false);
    setActiveMemberRosterTask("summary");
    const laneKeys = lanes
      .map((lane) => cleanText(lane.lane_key))
      .filter(Boolean);
    const peopleLaneKey =
      laneKeys.find((key) => key === "members") ||
      laneKeys.find((key) => key === "structure") ||
      laneKeys.find((key) => key === "governance") ||
      operationalLaneKey;
    setActiveLane(peopleLaneKey);
    setMessage("");
  }
  function openGovernanceLane() {
    focusWorkSurfaceAfterOpenRef.current = true;
    setSetupJourneyMode("setup");
    setSetupWorkspaceOpen(false);
    setShowAdvancedTools(true);
    closeDomainCommandDrawers();
    setActiveGovernanceTask("readiness");
    setActiveRealLifeRecordTask(null);
    setActiveLane("governance");
    setMessage("");
  }

  function openSubscriptionLane() {
    focusWorkSurfaceAfterOpenRef.current = true;
    setSetupJourneyMode("setup");
    setSetupWorkspaceOpen(false);
    setShowAdvancedTools(true);
    closeDomainCommandDrawers();
    setActiveBillingTask("readiness");
    setActiveBillingPaymentTask("reference");
    setActiveBillingAccountTask("summary");
    setActiveLane("billing");
    setMessage("");
  }

  function openDomainCommandGroup(group: DomainCommandGroupKey) {
    closeDomainCommandDrawers();
    setDomainCommandMenuOpen(true);
    setActiveDomainCommandGroup(group);
    setMessage("");
  }

  function openStructureFocus(detail: StructureDetailKey = "preview") {
    focusWorkSurfaceAfterOpenRef.current = true;
    setSetupJourneyMode("setup");
    setSetupWorkspaceOpen(false);
    setShowAdvancedTools(true);
    closeDomainCommandDrawers();
    setActiveStructureDetail(detail);
    setActiveLane("structure");
    setMessage("");
  }

  function openMemberFocus(detail: MemberDetailKey = "readiness") {
    focusWorkSurfaceAfterOpenRef.current = true;
    setSetupJourneyMode("setup");
    setSetupWorkspaceOpen(false);
    setShowAdvancedTools(true);
    closeDomainCommandDrawers();
    setActiveMemberDetail(detail);
    setActiveMemberRosterTask(detail === "roster" ? "members" : "summary");
    setActiveLane("members");
    setMessage("");
  }

  function openBillingFocus(
    task: BillingTaskKey = "readiness",
    paymentTask: BillingPaymentTaskKey = "reference"
  ) {
    focusWorkSurfaceAfterOpenRef.current = true;
    setSetupJourneyMode("setup");
    setSetupWorkspaceOpen(false);
    setShowAdvancedTools(true);
    closeDomainCommandDrawers();
    setActiveBillingTask(task);
    setActiveBillingPaymentTask(paymentTask);
    setBillingPaymentGroupChooserOpen(false);
    setBillingPaymentStepChooserOpen(false);
    setBillingAccountTaskChooserOpen(false);
    setActiveLane("billing");
    setMessage("");
  }

  function openGovernanceFocus(task: GovernanceTaskKey = "readiness") {
    focusWorkSurfaceAfterOpenRef.current = true;
    setSetupJourneyMode("setup");
    setSetupWorkspaceOpen(false);
    setShowAdvancedTools(true);
    closeDomainCommandDrawers();
    selectGovernanceTask(task);
    setActiveLane("governance");
    setMessage("");
  }

  function saveDomainCommandCheckpoint() {
    const saved = saveSetupProgress();
    if (!saved) return;
    setSetupCompletionSavedAt(cleanText(saved.saved_at, new Date().toISOString()));
    setDomainCommandMenuOpen(true);
    setMessage("Governance setup checkpoint saved. Open Launch readiness when the full package is ready to lock.");
  }

  function openLaunchReadinessForLock() {
    if (setupEditingLocked) {
      openSetupJourney("edit");
      setActiveSetupWorkbenchTask("access");
      setActiveSetupAccessTask("authority");
      setMessage(
        "This setup is locked. Ask the owner/admin to authorise editing before changing or locking the package."
      );
      return;
    }
    const saved = saveSetupProgress();
    if (!saved) return;
    setSetupCompletionSavedAt(cleanText(saved.saved_at, new Date().toISOString()));
    openSetupJourneyAt("launch", "edit");
    setMessage(
      isAdmin
        ? "Checkpoint saved. Launch readiness is open; use Save setup on the final step to lock the governance package."
        : "Checkpoint saved. Launch readiness is open. Final lock still depends on owner/admin authority."
    );
  }
  function dismissServiceFlowGuide() {
    setServiceFlowGuideDismissed(true);
    setServiceFlowGuideOpen(false);
    setServiceFlowGuidePromptReason("");
    if (serviceFlowGuideDismissalStorageKey && typeof window !== "undefined") {
      window.localStorage.setItem(serviceFlowGuideDismissalStorageKey, "dismissed");
    }
    setMessage("GSN will remind this Community Domain again next month.");
  }

  function promptServiceFlowGuide(reason: string) {
    if (!churchServiceFlowDomain || !domainOperational || !isAdmin) return;
    setServiceFlowGuideOpen(true);
    setServiceFlowGuidePromptReason(reason);
  }

  function openServiceFlowNoticeStep() {
    setDomainNoticeModalOpen(true);
    setServiceFlowGuideOpen(false);
    setServiceFlowGuidePromptReason("");
    setMessage("Create the service message. Turn on public QR only when the message is safe for public reading.");
  }

  function openServiceFlowOfferingStep() {
    focusWorkSurfaceAfterOpenRef.current = true;
    setSetupJourneyMode("setup");
    setSetupWorkspaceOpen(false);
    setShowAdvancedTools(true);
    closeDomainCommandDrawers();
    setActiveLane("billing");
    setActiveBillingTask("payment_code");
    setActiveBillingPaymentTask("reference");
    setActiveBillingAccountTask("summary");
    setCollectionInstructionPanelOpen(true);
    setServiceFlowGuideOpen(false);
    setServiceFlowGuidePromptReason("");
    setMessage("Collection QR is open. Use it for school fees, offerings, donations, levies, books and uniforms, or support appeals only after the organisation approves the receiving route.");
  }

  function openServiceFlowRecordStep(kind: "attendance" | "response") {
    openRealLifeRecordTask("activity");
    setServiceFlowGuideOpen(false);
    setServiceFlowGuidePromptReason("");
    setMessage(
      kind === "attendance"
        ? "Records are open. Use Live attendance QR in the Church workflow packet so members scan during the service."
        : "Records are open. Use Response QR in the Church workflow packet after the service for questions, needs, comments, and follow-up requests."
    );
  }

  function openServiceFlowSummaryStep() {
    focusWorkSurfaceAfterOpenRef.current = true;
    setSetupJourneyMode("setup");
    setSetupWorkspaceOpen(false);
    setShowAdvancedTools(true);
    closeDomainCommandDrawers();
    setActiveLane("governance");
    setActiveGovernanceTask("director_summary");
    setActiveDirectorSummaryTask("overview");
    setCommunityValueReportAudience("church_memory");
    setCommunityValueReportPeriod(serviceFlowMonthEndPrompt ? "this_month" : "last_30_days");
    setServiceFlowGuideOpen(false);
    setServiceFlowGuidePromptReason("");
    setMessage("Church Summary is selected. Prepare the PDF when the month, week, or year is ready for review.");
  }

  function runServiceFlowGuideStep(step: ServiceFlowGuideStepKey) {
    switch (step) {
      case "message":
        openServiceFlowNoticeStep();
        return;
      case "attendance":
        openServiceFlowRecordStep("attendance");
        return;
      case "offering":
        openServiceFlowOfferingStep();
        return;
      case "response":
        openServiceFlowRecordStep("response");
        return;
      case "summary":
        openServiceFlowSummaryStep();
        return;
      default:
        openServiceFlowSummaryStep();
    }
  }

  function returnToDomainCommand() {
    setOperatingAreaPickerOpen(false);
    setShowAdvancedTools(false);
    setSetupWorkspaceOpen(false);
    setSetupJourneyMode("setup");
    setCommandGuidanceOpen(false);
    setDomainCommandMenuOpen(true);
    setActiveDomainCommandGroup(null);
    setWorkSurfaceNotesOpen(false);
    setOperatingSummaryNotesOpen(false);
    setSetupOverviewGroupChooserOpen(false);
    setSetupOverviewTaskChooserOpen(false);
    setSetupNoticeTaskChooserOpen(false);
    setSetupLaunchProgressOpen(false);
    setSetupLaunchEditOpen(false);
    setSetupEvidenceListOpen(false);
    setSetupWorkbenchChooserOpen(false);
    setSetupAccessTaskChooserOpen(false);
    setSetupEditGroupChooserOpen(false);
    setSetupEditStepChooserOpen(false);
    setSetupFeaturePolicyRuleChooserOpen(false);
    setSetupFeaturePolicyNotesOpen(false);
    setSetupSpotlightSlotsOpen(false);
    setServicePacketChooserOpen(false);
    setServiceRuleDetailsOpen(false);
    setStructurePacketChooserOpen(false);
    setMemberPacketChooserOpen(false);
    setGovernanceGroupChooserOpen(false);
    setGovernanceTaskChooserOpen(false);
    setDirectorSummaryTaskChooserOpen(false);
    setSponsorSummaryTaskChooserOpen(false);
    setRealLifeRecordTypeChooserOpen(false);
    setActivityRecordTaskChooserOpen(false);
    setBeneficiaryOutcomeTaskChooserOpen(false);
    setMessage("Returned to institution stages. Choose one stage, then open the exact governance task.");
    window.requestAnimationFrame(() => {
      commandSurfaceRef.current?.scrollIntoView({ block: "start", behavior: "auto" });
      window.requestAnimationFrame(() => {
        const commandSurface = commandSurfaceRef.current;
        if (!commandSurface) return;
        let scrollParent = commandSurface.parentElement;
        while (scrollParent && scrollParent !== document.body) {
          const parentStyle = window.getComputedStyle(scrollParent);
          const canScrollParent =
            /(auto|scroll)/.test(parentStyle.overflowY) &&
            scrollParent.scrollHeight > scrollParent.clientHeight;
          if (canScrollParent) {
            const parentRect = scrollParent.getBoundingClientRect();
            const commandRect = commandSurface.getBoundingClientRect();
            scrollParent.scrollTo({
              top: Math.max(0, scrollParent.scrollTop + commandRect.top - parentRect.top - 12),
              behavior: "auto",
            });
            return;
          }
          scrollParent = scrollParent.parentElement;
        }
        const commandTop = commandSurface.getBoundingClientRect().top + window.scrollY - 12;
        window.scrollTo({ top: Math.max(0, commandTop), behavior: "auto" });
      });
    });
  }

  function openMemberDashboard() {
    navigate(APP_ROUTES.DASHBOARD);
  }

  function openDomainCommunityHome() {
    const clanId = Number(selectedDomainClanId || 0);
    if (clanId) {
      setSelectedClanId(clanId);
    }
    navigate(routeWithCommunity(APP_ROUTES.COMMUNITY, clanId));
  }

  function openDomainMarketplace() {
    const clanId = Number(selectedDomainClanId || 0);
    if (!clanId) {
      setMessage(
        "GSN cannot open this Community Domain as a marketplace yet because it is not linked to a Community Home record."
      );
      return;
    }
    setSelectedClanId(clanId);
    navigate(routeWithCommunity(APP_ROUTES.MARKETPLACE, clanId));
  }

  async function createDedicatedDomainMarketplace() {
    if (!isAdmin) {
      setMessage("Only a Community Domain owner or domain admin can create the linked marketplace community.");
      return;
    }

    if (linkedDomainClanId) {
      setMessage("This Community Domain already has a linked marketplace community.");
      return;
    }

    const name = cleanText(domain?.display_name, cleanText(domain?.domain_name, "Community Domain"));
    if (!name) {
      setMessage("Save the Community Domain identity before creating its linked marketplace community.");
      return;
    }

    setCreatingDomainMarketplace(true);
    setMessage("");
    try {
      const created = await createClan({
        name,
        description:
          cleanText(domain?.public_profile) ||
          `Marketplace community for the ${name} Community Domain.`,
        marketplace_name: `${name} Marketplace`,
        marketplace_description: `Marketplace for ${name} Community Domain members.`,
      });
      const createdRow = normalizeCommunityLinkClanRow(created);
      if (!createdRow) {
        setMessage("GSN created the marketplace community, but could not read its id yet. Refresh this dashboard before generating the code.");
        return;
      }

      setCommunityLinkClanRows((current) => {
        const rest = current.filter((row) => row.id !== createdRow.id);
        return [createdRow, ...rest];
      });
      setPaymentClanIdDraft(String(createdRow.id));
      try {
        await selectClan(createdRow.id);
      } catch {
        setSelectedClanId(createdRow.id);
      }
      setMessage(
        `${createdRow.name} marketplace community is ready. Generate the payment code to link this Community Domain to that marketplace.`
      );
    } catch (err) {
      setMessage(
        errorDetailMessage(
          err,
          "GSN could not create the dedicated marketplace community. If it already exists, choose it from the list before generating the code."
        )
      );
    } finally {
      setCreatingDomainMarketplace(false);
    }
  }

  function openSetupPaymentLane() {
    const saved = saveSetupProgress();
    if (!saved) return;
    setSetupWorkspaceOpen(false);
    setShowAdvancedTools(true);
    setCommandGuidanceOpen(false);
    setWorkSurfaceNotesOpen(false);
    setOperatingSummaryNotesOpen(false);
    setSetupEvidenceListOpen(false);
    setSetupWorkbenchChooserOpen(false);
    setSetupAccessTaskChooserOpen(false);
    setSetupEditGroupChooserOpen(false);
    setSetupEditStepChooserOpen(false);
    setSetupFeaturePolicyRuleChooserOpen(false);
    setSetupFeaturePolicyNotesOpen(false);
    setSetupSpotlightSlotsOpen(false);
    setServicePacketChooserOpen(false);
    setStructurePacketChooserOpen(false);
    setMemberPacketChooserOpen(false);
    setGovernanceTaskChooserOpen(false);
    setRealLifeRecordTypeChooserOpen(false);
    setActiveBillingTask("payment_code");
    setBillingPaymentGroupChooserOpen(false);
    setBillingPaymentStepChooserOpen(false);
    setBillingAccountTaskChooserOpen(false);
    setActiveBillingPaymentTask("reference");
    setActiveLane("billing");
  }

  function openSetupFirstCircle() {
    if (memberInvitesOff) {
      setMessage(
        "Member Invites are off in this Community Domain policy. Turn Member Invites back on in Services before opening First Circle."
      );
      return;
    }
    const clanId = Number(selectedDomainClanId || 0);
    if (!clanId) {
      setMessage(
        "GSN cannot open invites yet because this Community Domain is not linked to a Community Home record."
      );
      return;
    }
    const saved = saveSetupProgress();
    if (!saved) return;
    setSetupCompletionSavedAt(cleanText(saved.saved_at, new Date().toISOString()));
    setSetupWorkspaceOpen(false);
    setSelectedClanId(clanId);
    try {
      window.localStorage.setItem(
        "gmfn.buildFirstCircle.communityDomainInviteContext.v1",
        JSON.stringify({
          domainId: cleanText(domain?.id || communityDomainId),
          clanId: cleanText(clanId),
          domainName: cleanText(domain?.display_name, "Community Domain"),
          domainCode: cleanText(domain?.domain_name),
          domainType: cleanText(domain?.domain_type),
          templateKey: cleanText(domain?.template_key || template?.key || domain?.domain_type),
        })
      );
    } catch {
      // Storage is only a navigation fallback; route params remain authoritative.
    }
    const inviteParams = new URLSearchParams({
      mode: "community-domain",
      community_domain_id: cleanText(domain?.id || communityDomainId),
      community_domain_clan_id: cleanText(clanId),
      community_domain_name: cleanText(domain?.display_name, "Community Domain"),
      community_domain_code: cleanText(domain?.domain_name),
      domain_type: cleanText(domain?.domain_type),
      template_key: cleanText(domain?.template_key || domain?.domain_type),
    });
    navigate(`${APP_ROUTES.BUILD_FIRST_CIRCLE}?${inviteParams.toString()}`);
  }

  function moveSetupStep(direction: 1 | -1) {
    const index = SETUP_STEP_OPTIONS.findIndex((option) => option.key === activeSetupStep);
    const nextIndex = Math.min(
      SETUP_STEP_OPTIONS.length - 1,
      Math.max(0, (index < 0 ? 0 : index) + direction)
    );
    setActiveSetupStep(SETUP_STEP_OPTIONS[nextIndex].key);
  }

  async function lockDomainFeaturePolicy(
    savedDraft: CommunityDomainSetupDraft
  ): Promise<{ locked: boolean; message: string }> {
    if (!isAdmin) {
      return {
        locked: false,
        message:
          "Setup saved. Feature choices are still a draft until the owner/admin locks the governance package for this domain.",
      };
    }
    const requestDomainId = cleanText(communityDomainId);
    if (!requestDomainId) {
      return {
        locked: false,
        message: "Setup saved. GSN could not lock the governance package because the domain was not resolved.",
      };
    }

    const config = parseDomainFeaturePolicy(savedDraft.feature_policy_json);
    setBusyProfileSave(true);
    try {
      await upsertCommunityDomainPolicy(requestDomainId, {
        policy_key: "domain.feature_policy",
        action_key: "domain.features.configure",
        scope_type: "domain",
        review_mode: "domain_admin_review",
        required_role: "domain_admin",
        status: "active",
        policy_summary: featurePolicySummary(config),
        config,
      });
      const lockPayload = await lockCommunityDomainGovernancePackage(requestDomainId, {
        package_summary: featurePolicySummary(config),
      });
      const governancePackage = isUnknownRecord(lockPayload?.governance_package)
        ? lockPayload.governance_package
        : null;
      const packageVersion = cleanText(governancePackage?.version);
      const lockedAt = cleanText(
        governancePackage?.locked_at || governancePackage?.created_at,
        new Date().toISOString()
      );
      setLockedFeaturePolicy(config);
      setLockedFeaturePolicyLoadedAt(lockedAt);
      setFeaturePolicyLockedAt(lockedAt);
      setDashboard((previous) =>
        previous && governancePackage
          ? { ...previous, governance_package: governancePackage }
          : previous
      );
      return {
        locked: true,
        message: `Setup saved and governance package${packageVersion ? ` v${packageVersion}` : ""} locked. Payment activation and verification still need their separate admin checks.`,
      };
    } catch (err) {
      return {
        locked: false,
        message: errorDetailMessage(
          err,
          "Setup saved, but GSN could not lock the governance package. The owner/admin should try again before launch."
        ),
      };
    } finally {
      setBusyProfileSave(false);
    }
  }

  async function saveSetupStepAndContinue() {
    if (setupEditingLocked) {
      setMessage(setupEditLockMessage);
      return;
    }
    const isLastStep =
      activeSetupStep === SETUP_STEP_OPTIONS[SETUP_STEP_OPTIONS.length - 1].key;

    if (activeSetupStep === "identity") {
      const checkedName =
        setupDomainNameCheck.status === "ready" &&
        normalizedSetupText(setupDomainNameCheck.domainName) ===
          normalizedSetupText(setupDraft.domain_name);
      if (!checkedName) {
        setMessage("Check the domain name before saving this setup step.");
        setSetupDomainNameCheck({
          status: "blocked",
          domainName: setupDraft.domain_name,
          message: "Check this domain code first, then save and continue.",
        });
        return;
      }
      if (!setupIdentityCategoryReady) {
        setMessage(
          "Choose School, Church, Charity / NGO, Association, or Other before saving this setup step."
        );
        return;
      }
      const saved = await saveOfficialProfile();
      if (!saved) return;
    } else {
      const saved = saveSetupProgress();
      if (!saved) return;
    }

    if (!isLastStep) {
      moveSetupStep(1);
      return;
    }

    const saved = saveSetupProgress();
    if (!saved) return;
    const policyResult = await lockDomainFeaturePolicy(saved);
    setSetupCompletionSavedAt(cleanText(saved.saved_at, new Date().toISOString()));
    setMessage(policyResult.message);
  }

  useEffect(() => {
    if (activeLane !== "settings" || activeSetupStep !== "evidence" || !isAdmin) {
      return;
    }
    void loadSetupEvidence();
  }, [activeLane, activeSetupStep, isAdmin, communityDomainId, loadSetupEvidence]);

  useEffect(() => {
    const requestDomainId = cleanText(communityDomainId);
    const numericDomainId = Number(requestDomainId || 0);
    const clanId = Number(selectedDomainClanId || 0);
    let alive = true;
    if (!["billing", "settings"].includes(activeLane) || !numericDomainId || !clanId) {
      if (activeLane === "billing") setDomainPayment(null);
      return () => {
        alive = false;
      };
    }

    listExpectedPayments({
      clan_id: clanId,
      expected_type: "community_domain_subscription",
      limit: 100,
    })
      .then((payload) => {
        if (!alive || !isCurrentDomainRequest(requestDomainId)) return;
        const rawItems = Array.isArray(payload)
          ? payload
          : isUnknownRecord(payload) && Array.isArray(payload.items)
          ? payload.items
          : [];
        const items = rawItems.filter(isUnknownRecord);
        const match =
          items.find((item) => {
            const meta = isUnknownRecord(item.meta)
              ? item.meta
              : isUnknownRecord(item.meta_json)
              ? item.meta_json
              : {};
            return Number(meta.community_domain_id || 0) === numericDomainId;
          }) || null;
        setDomainPayment(domainPaymentOrNull(match));
      })
      .catch(() => {
        if (alive && isCurrentDomainRequest(requestDomainId)) {
          setDomainPayment(null);
        }
      });

    return () => {
      alive = false;
    };
  }, [activeLane, communityDomainId, isCurrentDomainRequest, selectedDomainClanId]);

  useEffect(() => {
    const clanId = Number(selectedDomainClanId || 0);
    let alive = true;
    if (activeLane !== "billing" || !clanId || !getAccessToken()) {
      setCommunityPayInLoading(false);
      if (!clanId) setCommunityPayInSettlement(null);
      return () => {
        alive = false;
      };
    }

    setCommunityPayInLoading(true);
    getCommunityPayInSettlement(clanId)
      .then((settlement) => {
        if (!alive) return;
        setCommunityPayInSettlement(settlement);
        if (settlement) {
          const nextCountry = normalizeSettlementCountryCode(settlement.country || billingSettlementCountry);
          const nextCurrency = cleanText(
            settlement.currency,
            settlementCurrencyForCountry(nextCountry)
          ).toUpperCase();
          setCommunityPayInDraft(
            draftFromCommunityPayInSettlement(settlement, nextCountry, nextCurrency)
          );
          setBillingSettlementCountry(nextCountry);
          setQuoteCurrency(nextCurrency);
        }
      })
      .catch(() => {
        if (alive) setCommunityPayInSettlement(null);
      })
      .finally(() => {
        if (alive) setCommunityPayInLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [activeLane, billingSettlementCountry, selectedDomainClanId]);

  function updateCommunityPayInDraft(
    key: keyof CommunityDomainPayInDraft,
    value: string
  ) {
    setCommunityPayInDraft((current) => {
      if (key === "country") {
        const nextCountry = normalizeSettlementCountryCode(value);
        return {
          ...current,
          country: nextCountry,
          currency: settlementCurrencyForCountry(nextCountry),
        };
      }
      return {
        ...current,
        [key]: key === "currency" ? value.toUpperCase().slice(0, 3) : value,
      };
    });
  }

  async function saveCommunityDomainPayInAccount() {
    const clanId = Number(selectedDomainClanId || 0);
    if (!clanId) {
      setMessage("Select the community that owns this Community Domain before saving a pay-in account.");
      return;
    }
    if (!canEditPayInAccount) {
      setMessage("Only a GSN platform admin can edit the official pay-in account during the pilot.");
      return;
    }
    if (
      !cleanText(communityPayInDraft.accountName) ||
      !cleanText(communityPayInDraft.bankName) ||
      !cleanText(communityPayInDraft.accountNumber)
    ) {
      setMessage("Enter account name, bank name, and account number before saving the pay-in account.");
      return;
    }

    setCommunityPayInSaving(true);
    setMessage("");
    try {
      const saved = await saveCommunityPayInSettlement({
        clanId,
        accountName: communityPayInDraft.accountName,
        bankName: communityPayInDraft.bankName,
        accountNumber: communityPayInDraft.accountNumber,
        sortCode: communityPayInDraft.sortCode,
        routingNumber: communityPayInDraft.routingNumber,
        iban: communityPayInDraft.iban,
        swiftBic: communityPayInDraft.swiftBic,
        country: communityPayInDraft.country,
        currency: communityPayInDraft.currency,
        note: communityPayInDraft.note,
      });
      setCommunityPayInSettlement(saved);
      const nextCountry = normalizeSettlementCountryCode(saved?.country || communityPayInDraft.country);
      const nextCurrency = cleanText(
        saved?.currency || communityPayInDraft.currency,
        settlementCurrencyForCountry(nextCountry)
      ).toUpperCase();
      setCommunityPayInDraft(
        draftFromCommunityPayInSettlement(saved, nextCountry, nextCurrency)
      );
      setBillingSettlementCountry(nextCountry);
      setQuoteCurrency(nextCurrency);
      setActiveBillingAccountTask("summary");
      setBillingAccountTaskChooserOpen(false);
      setMessage(
        "Community pay-in account saved. Generate the next payment code for this area so the bank details match this account."
      );
    } catch (err) {
      setMessage(errorDetailMessage(err, "GSN could not save this Community pay-in account."));
    } finally {
      setCommunityPayInSaving(false);
    }
  }

  useEffect(() => {
    const requestDomainId = cleanText(communityDomainId);
    const reviewId = latestMembershipRequestId;
    const requestId = membershipRequestLineageLoadSequence.current + 1;
    membershipRequestLineageLoadSequence.current = requestId;
    const canApply = () =>
      isCurrentDomainRequest(requestDomainId) &&
      membershipRequestLineageLoadSequence.current === requestId;

    if (!requestDomainId || !reviewId || dashboard) {
      setMembershipRequestLineage([]);
      setLoadingMembershipRequestLineage(false);
      return;
    }

    setLoadingMembershipRequestLineage(true);
    getCommunityDomainActionReviewLineage(requestDomainId, reviewId)
      .then((payload) => {
        if (!canApply()) return;
        setMembershipRequestLineage(
          Array.isArray(payload?.items) ? payload.items : []
        );
      })
      .catch(() => {
        if (canApply()) {
          setMembershipRequestLineage([]);
        }
      })
      .finally(() => {
        if (canApply()) {
          setLoadingMembershipRequestLineage(false);
        }
      });
  }, [
    communityDomainId,
    dashboard,
    isCurrentDomainRequest,
    latestMembershipRequestId,
  ]);
  const packageReviewActionLabel = isAdmin
    ? billingIsActive
      ? "Review package details"
      : "Review package quote"
    : billingIsActive
    ? "Why package details are owner-only"
    : "Why quote review is owner-only";
  const domainPaymentMeta: UnknownRecord = isUnknownRecord(domainPayment?.meta)
    ? domainPayment.meta
    : isUnknownRecord(domainPayment?.meta_json)
    ? domainPayment.meta_json
    : {};
  const domainPaymentIntent: DomainPaymentIntentSurface = isUnknownRecord(domainPayment?.payment_intent)
    ? domainPayment.payment_intent
    : isUnknownRecord(domainPaymentMeta.payment_intent)
    ? domainPaymentMeta.payment_intent
    : {};
  const domainPaymentSettlement: DomainPaymentSettlementSurface | null = isUnknownRecord(domainPayment?.settlement)
    ? domainPayment.settlement
    : isUnknownRecord(domainPaymentMeta.settlement)
    ? domainPaymentMeta.settlement
    : null;
  const domainPaymentSettlementCountry = normalizeSettlementCountryCode(
    domainPaymentSettlement?.country ||
      domainPaymentMeta?.settlement_country ||
      billingSettlementCountry
  );
  const domainPaymentSettlementLabel = cleanText(
    domainPaymentSettlement?.country_label,
    settlementCountryLabel(domainPaymentSettlementCountry)
  );
  const domainPaymentSettlementRows = settlementPaymentRows(domainPaymentSettlement);
  const domainPaymentSettlementReady =
    Boolean(domainPaymentSettlement) &&
    settlementValueIsConfigured(settlementField(domainPaymentSettlement, "bank_name", "bankName")) &&
    settlementValueIsConfigured(settlementField(domainPaymentSettlement, "account_name", "accountName")) &&
    settlementValueIsConfigured(settlementField(domainPaymentSettlement, "account_number", "accountNumber"));
  const domainPaymentReference = cleanText(
    domainPayment?.reference_display || domainPayment?.reference_normalized
  );
  const domainPaymentStatusRaw = cleanText(domainPayment?.status, "expected").toLowerCase();
  const domainPaymentStageRaw = cleanText(
    domainPayment?.payment_stage || domainPaymentMeta?.payment_stage
  ).toLowerCase();
  const domainPaymentStatusLabel = cleanText(
    domainPayment?.payment_status_label ||
      domainPaymentMeta?.payment_status_label ||
      compactStatus(domainPaymentStageRaw || domainPaymentStatusRaw || "expected"),
    "Expected"
  );
  const domainPaymentStatusSearch = `${domainPaymentStatusRaw} ${domainPaymentStageRaw} ${domainPaymentStatusLabel}`.toLowerCase();
  const domainPaymentConfirmed =
    Boolean(domainPayment?.confirmed_at) ||
    domainPaymentStatusRaw === "confirmed" ||
    domainPaymentStatusRaw === "applied" ||
    domainPaymentStageRaw === "completed";
  const domainPaymentProofUploaded = Boolean(
    domainPaymentMeta?.latest_payment_proof ||
      domainPaymentMeta?.proof_submitted_at ||
      domainPaymentMeta?.proof_status_text
  );
  const domainPaymentBankMatchLabel = domainPaymentConfirmed
    ? "Matched"
    : cleanText(
        domainPayment?.bank_match_status_label ||
          domainPaymentMeta?.bank_match_status_label ||
          (domainPaymentReference ? "Waiting" : "Not started"),
        domainPaymentReference ? "Waiting" : "Not started"
      );
  const domainPaymentProofLabel = domainPaymentProofUploaded
    ? "Uploaded"
    : cleanText(
        domainPayment?.proof_status_label ||
          domainPaymentMeta?.proof_status_label ||
          domainPaymentMeta?.proof_status_text ||
          "Not uploaded",
        "Not uploaded"
      );
  const communityPayInIsReady = communityPayInReady(communityPayInSettlement);
  const communityPayInRows = settlementPaymentRows(communityPayInSettlement);
  const communityPayInCountryLabel = settlementCountryLabel(
    communityPayInSettlement?.country || communityPayInDraft.country || billingSettlementCountry
  );
  const quoteBillingBoundaryForPilot: UnknownRecord | null = isUnknownRecord(quote?.billing_boundary)
    ? quote.billing_boundary
    : null;
  const communityDomainPilotPaymentSuspended =
    cleanText(quote?.pricing_status || quote?.quote_status).toLowerCase().includes("pilot_payment_suspended") ||
    cleanText(quoteBillingBoundaryForPilot?.payment_instruction_status).toLowerCase() === "suspended_during_pilot" ||
    quoteBillingBoundaryForPilot?.payment_required_now === false;  const billingSequenceSteps = [
    {
      step: "1",
      title: "Review quote",
      detail: "Confirm package, amount, currency, billing cycle, and renewal terms before any payment action.",
      status: compactStatus(quote?.pricing_status || quote?.quote_status || "quote required"),
      active: !domainPayment,
    },
    {
      step: "2",
      title: communityDomainPilotPaymentSuspended ? "Payment suspended for pilot" : "Generate payment code",
      detail: communityDomainPilotPaymentSuspended
        ? "Use the Community Domain during pilot testing without creating a payment instruction. GSN reviews paid continuation later."
        : "Create one reference code for the agreed Community Domain quote. The code is not bank account details.",
      status: communityDomainPilotPaymentSuspended ? "Suspended" : domainPaymentReference ? "Code generated" : "Code needed",
      active: !communityDomainPilotPaymentSuspended && !domainPaymentReference,
    },
    {
      step: "3",
      title: "Use your bank",
      detail: "Make the transfer through your own bank, app, or provider channel and use the exact code as the reference.",
      status: domainPaymentReference ? "Waiting for bank" : "Not started",
      active: Boolean(domainPaymentReference) && domainPaymentStatusSearch.includes("auth"),
    },
    {
      step: "4",
      title: "Upload proof",
      detail: "Attach the receipt or screenshot for finance review. Proof is evidence, not confirmation.",
      status: domainPaymentProofUploaded ? "Proof uploaded" : "Proof needed",
      active: Boolean(domainPaymentReference) && !domainPaymentProofUploaded && !domainPaymentConfirmed,
    },
    {
      step: "5",
      title: "Finance review",
      detail: "GSN confirms only after a real bank/provider match or approved finance review exists.",
      status: domainPaymentConfirmed ? "Completed" : "Pending review",
      active: domainPaymentProofUploaded && !domainPaymentConfirmed,
    },
  ];
  const renewalState = cleanText(quote?.renewal_policy?.status, "not set");

  const moduleKeys = useMemo(() => {
    const included = Array.isArray(quote?.included_modules) ? quote.included_modules : [];
    const templateModules = Array.isArray(template?.default_modules)
      ? template.default_modules
      : [];
    return Array.from(new Set([...included, ...templateModules])).slice(0, 8);
  }, [quote, template]);
  const quoteLimits: UnknownRecord = isUnknownRecord(quote?.limits) ? quote.limits : {};
  const packageBillingBoundary: UnknownRecord | null = isUnknownRecord(quote?.billing_boundary)
    ? quote.billing_boundary
    : isUnknownRecord(capacityPlan?.billing_boundary)
    ? capacityPlan.billing_boundary
    : null;

  const packageCapacityFacts: Array<[string, string]> = [
    [
      "Members",
      limitValue(
        quoteLimits.included_members ?? capacityLaneByKey(capacityPlan, "members")?.limit
      ),
    ],
    [
      "Units",
      limitValue(quoteLimits.included_nodes ?? capacityLaneByKey(capacityPlan, "nodes")?.limit),
    ],
    [
      "Admins",
      limitValue(quoteLimits.included_admins ?? capacityLaneByKey(capacityPlan, "admins")?.limit),
    ],
    [
      "Shops",
      limitValue(quoteLimits.included_shops ?? capacityLaneByKey(capacityPlan, "shops")?.limit),
    ],
    [
      "Storage",
      `${limitValue(
        quoteLimits.included_storage_gb ?? capacityLaneByKey(capacityPlan, "storage")?.limit
      )} GB`,
    ],
  ];
  const packageTariffBoundaryText =
    cleanText(
      packageBillingBoundary?.plain_language,
      "Community Domain name reservation and setup are open for the pilot, but payment is suspended for now. Review paid continuation, suspension, or closure after testing."
    );
  const packageBillingStatusFacts: Array<[string, string]> = ([
    ["Pricing", packageBillingBoundary?.pricing_model_status],
    ["Paid upgrades", packageBillingBoundary?.paid_upgrade_status],
    ["Member bands", packageBillingBoundary?.member_band_status],
    ["Feature tariffs", packageBillingBoundary?.feature_tariff_status],
    ["Domain tariffs", packageBillingBoundary?.domain_tariff_status],
  ] satisfies Array<[string, unknown]>).map(([label, value]) => [
    label,
    compactStatus(value || "not_automated"),
  ]);
  const packageBillingAdminAction = cleanText(
    packageBillingBoundary?.admin_action_required,
    "Use manual finance and capacity review before promising upgraded limits."
  );
  const professionalMarketplaceFacts = [
    ["Model", "Governed professional marketplace"],
    ["Feature control", "Domain owner/admin decides what works here"],
    ["Member use", "Members use the normal marketplace tools this domain permits"],
    ["Outside domains", "Member identity and activity in other communities stay separate"],
    ["Expansion", "Extra bands and paid features still need manual capacity review"],
  ];

  async function loadAccessReviewItems(showLoading = false) {
    const requestDomainId = cleanText(communityDomainId);
    if (!requestDomainId) return;
    if (!isAdmin) {
      reviewerQueueLoadSequence.current += 1;
      setReviewerQueue([]);
      if (showLoading) setLoadingQueue(false);
      return;
    }
    const requestId = reviewerQueueLoadSequence.current + 1;
    reviewerQueueLoadSequence.current = requestId;
    const canApply = () =>
      isCurrentDomainRequest(requestDomainId) &&
      reviewerQueueLoadSequence.current === requestId;

    if (showLoading) setLoadingQueue(true);
    try {
      const [pendingPayload, approvedPayload] = await Promise.all([
        getCommunityDomainReviewerQueue(requestDomainId),
        listCommunityDomainActionReviews(requestDomainId, { status: "approved" }),
      ]);
      if (!canApply()) return;
      const pendingItems = Array.isArray(pendingPayload?.items)
        ? pendingPayload.items
        : [];
      const approvedItems = Array.isArray(approvedPayload?.items)
        ? approvedPayload.items
        : [];
      setReviewerQueue(mergeActionReviews(pendingItems, approvedItems));
    } catch (err) {
      if (canApply()) {
        setMessage(
          errorDetailMessage(
            err,
            "GSN could not load the Community Domain access requests."
          )
        );
      }
    } finally {
      if (showLoading && canApply()) setLoadingQueue(false);
    }
  }

  async function refreshQuote() {
    const requestDomainId = cleanText(communityDomainId);
    if (!requestDomainId) return;
    if (!isAdmin) {
      setMessage(
        billingIsActive
          ? "Only a Community Domain owner or domain admin can review the package details."
          : "Only a Community Domain owner or domain admin can review the package quote."
      );
      return;
    }

    setBusyQuote(true);
    setMessage("");
    try {
      const payload = await createCommunityDomainPackageQuote(requestDomainId);
      if (!isCurrentDomainRequest(requestDomainId)) return;
      setQuote(billingQuoteOrNull(payloadRecordOrNull(payload, "quote")));
      setActiveBillingTask("payment_code");
      setBillingPaymentGroupChooserOpen(false);
      setBillingPaymentStepChooserOpen(false);
      setBillingAccountTaskChooserOpen(false);
      setActiveBillingPaymentTask("reference");
      setActiveLane("billing");
      setMessage(
        billingIsActive
          ? "Package details refreshed. Billing is already shown as active here, but this refresh is still not payment confirmation, activation, or verification."
          : communityDomainPilotPaymentSuspended
          ? "Pilot package refreshed. Payment is suspended; the domain can be used for pilot testing but is still not ownership verification or paid continuation."
          : "Package quote refreshed. It is still not a payment instruction, payment confirmation, activation, or verification."
      );
    } catch (err) {
      if (isCurrentDomainRequest(requestDomainId)) {
        setMessage(
          errorDetailMessage(err, "GSN could not refresh the package quote.")
        );
      }
    } finally {
      if (isCurrentDomainRequest(requestDomainId)) {
        setBusyQuote(false);
      }
    }
  }

  async function generateDomainPaymentInstruction() {
    const requestDomainId = cleanText(communityDomainId);
    if (!requestDomainId) return;
    if (!isAdmin) {
      setMessage("Only a Community Domain owner or domain admin can generate the payment code.");
      return;
    }
    if (communityDomainPilotPaymentSuspended) {
      setMessage(
        "Community Domain payment is suspended during the pilot. Use the reserved domain now; GSN will review paid continuation, suspension, or closure later."
      );
      return;
    }
    const clanId = Number(domain.clan_id || paymentClanIdDraft || 0);
    const amount = Number(quoteAmount);
    if (!clanId) {
      setMessage(
        "Choose or create the dedicated marketplace community for this Community Domain before generating a payment code. GSN will not use the last selected marketplace automatically."
      );
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setMessage("Enter the agreed quote amount before generating a payment code.");
      return;
    }

    setBusyDomainPayment(true);
    setMessage("");
    try {
      const payload = await createCommunityDomainPaymentInstruction(requestDomainId, {
        clan_id: clanId,
        amount: quoteAmount,
        currency: cleanText(quoteCurrency, "GBP").toUpperCase(),
        billing_cycle: "annual",
        quote_note: quoteNote,
        settlement_country: billingSettlementCountry,
      });
      if (!isCurrentDomainRequest(requestDomainId)) return;
      const payment = {
        id: payload?.expected_payment_id,
        clan_id: clanId,
        expected_type: payload?.expected_type || "community_domain_subscription",
        amount: payload?.amount,
        currency: payload?.currency,
        reference_display: payload?.reference_display || payload?.reference,
        reference_normalized: payload?.reference_normalized,
        status: "expected",
        settlement: payload?.settlement || payload?.meta?.settlement || null,
        payment_intent: payload?.payment_intent || payload?.meta?.payment_intent || null,
        meta: payload?.meta || {},
        meta_json: payload?.meta || {},
      };
      setDomainPayment(domainPaymentOrNull(payment));
      setPaymentClanIdDraft(String(clanId));
      if (payload?.community_domain) {
        setDashboard((prev) =>
          prev
            ? {
                ...prev,
                community_domain: payload.community_domain,
              }
            : prev
        );
      }
      setActiveBillingTask("payment_code");
      setBillingPaymentGroupChooserOpen(false);
      setBillingPaymentStepChooserOpen(false);
      setBillingAccountTaskChooserOpen(false);
      setActiveBillingPaymentTask("reference");
      setActiveLane("billing");
      setMessage(
        "Payment code generated. Use that exact code as the payment reference, then upload proof here for finance review."
      );
    } catch (err) {
      if (isCurrentDomainRequest(requestDomainId)) {
        setMessage(
          errorDetailMessage(err, "GSN could not generate the Community Domain payment code.")
        );
      }
    } finally {
      if (isCurrentDomainRequest(requestDomainId)) {
        setBusyDomainPayment(false);
      }
    }
  }

  function updateCollectionInstructionDraft(
    field: keyof CollectionInstructionDraft,
    value: string
  ) {
    setCollectionInstructionDraft((current) => ({ ...current, [field]: value }));
  }

  async function generateCollectionInstruction() {
    const requestDomainId = cleanText(communityDomainId);
    if (!requestDomainId) return;
    if (!isAdmin) {
      setMessage("Only a Community Domain owner or domain admin can publish a collection QR.");
      return;
    }
    if (paymentsContributionsOff) {
      setMessage(
        "Payments and Contributions are off for this Community Domain. Change Domain feature policy before publishing offering or donation QR instructions."
      );
      return;
    }
    if (!cleanText(collectionInstructionDraft.purpose_label)) {
      setMessage("Name the offering, donation, levy, or collection purpose before publishing the QR.");
      return;
    }

    setBusyCollectionInstruction(true);
    setMessage("");
    try {
      const payload = await createCommunityDomainCollectionInstruction(requestDomainId, {
        ...collectionInstructionDraft,
        currency: cleanText(collectionInstructionDraft.currency).toUpperCase(),
        approval_status: "published",
        visibility_scope: "public",
      });
      if (!isCurrentDomainRequest(requestDomainId)) return;
      const item = payload?.collection_instruction;
      if (isUnknownRecord(item)) {
        setCollectionInstructionRows((current) => [item, ...current]);
      } else {
        await loadCollectionInstructions(requestDomainId);
      }
      setCollectionInstructionPanelOpen(true);
      setMessage(
        "Collection QR published. It opens a GSN instruction page; GSN still does not hold or confirm the money."
      );
      promptServiceFlowGuide("Collection QR is ready. Open the next service step.");
    } catch (err) {
      if (isCurrentDomainRequest(requestDomainId)) {
        setMessage(
          errorDetailMessage(err, "GSN could not publish this collection QR instruction.")
        );
      }
    } finally {
      if (isCurrentDomainRequest(requestDomainId)) {
        setBusyCollectionInstruction(false);
      }
    }
  }

  async function copyLatestCollectionLink() {
    const value = latestCollectionPublicUrl;
    if (!value || typeof navigator === "undefined" || !navigator.clipboard) return;
    await navigator.clipboard.writeText(value);
    setCollectionInstructionCopied(true);
    window.setTimeout(() => setCollectionInstructionCopied(false), 1600);
  }

  function updateAttendanceSessionDraft(
    field: keyof AttendanceSessionDraft,
    value: string
  ) {
    setAttendanceSessionDraft((current) => ({ ...current, [field]: value }));
  }

  async function generateAttendanceSession() {
    const requestDomainId = cleanText(communityDomainId);
    if (!requestDomainId) return;
    if (!isAdmin) {
      setMessage("Only a Community Domain owner or domain admin can open a live attendance QR.");
      return;
    }
    if (!cleanText(attendanceSessionDraft.programme_label)) {
      setMessage("Name the service, programme, fellowship, or class before opening attendance.");
      return;
    }

    const windowMinutes = Number(attendanceSessionDraft.window_minutes || 120);
    setBusyAttendanceSession(true);
    setMessage("");
    try {
      const payload = await createCommunityDomainAttendanceSession(requestDomainId, {
        programme_label: cleanText(attendanceSessionDraft.programme_label),
        method: attendanceSessionDraft.method,
        window_minutes:
          Number.isFinite(windowMinutes) && windowMinutes >= 5
            ? Math.min(720, Math.floor(windowMinutes))
            : 120,
        note: cleanText(attendanceSessionDraft.note) || null,
      });
      if (!isCurrentDomainRequest(requestDomainId)) return;
      const item = payload?.attendance_session;
      if (isUnknownRecord(item)) {
        setAttendanceSessionRows((current) => [item, ...current]);
      } else {
        await loadAttendanceSessions(requestDomainId);
      }
      setMessage(
        "Live attendance QR opened. Display it on the phone or screen; members scan to mark themselves present."
      );
      promptServiceFlowGuide("Attendance QR is live. Open the next service step.");
    } catch (err) {
      if (isCurrentDomainRequest(requestDomainId)) {
        setMessage(
          errorDetailMessage(err, "GSN could not open this live attendance QR.")
        );
      }
    } finally {
      if (isCurrentDomainRequest(requestDomainId)) {
        setBusyAttendanceSession(false);
      }
    }
  }

  async function recordAdminAttendanceCheckin(subjectUserId: string) {
    const requestDomainId = cleanText(communityDomainId);
    const cleanSubjectUserId = cleanText(subjectUserId);
    const attendanceSessionEventId = cleanText(latestAttendanceSession?.event_id);
    if (!requestDomainId || !attendanceSessionEventId) {
      setMessage("Open a staff attendance window before recording student arrival.");
      return;
    }
    if (!isAdmin) {
      setMessage("Only a Community Domain owner or domain admin can record staff-scanned attendance.");
      return;
    }
    if (!cleanSubjectUserId) {
      setMessage("Enter the student or member user ID before recording attendance.");
      return;
    }
    setBusyAttendanceSession(true);
    setMessage("");
    try {
      const payload = await recordAdminCommunityDomainAttendanceCheckin(
        requestDomainId,
        attendanceSessionEventId,
        {
          subject_user_id: cleanSubjectUserId,
          method: "staff_scan",
          note: "Staff recorded attendance from school governance packet.",
        }
      );
      if (!isCurrentDomainRequest(requestDomainId)) return;
      await loadAttendanceSessions(requestDomainId);
      setMessage(
        cleanText(
          payload?.message,
          "Staff-scanned attendance recorded. This is Presence Evidence, not automatic parent notification."
        )
      );
    } catch (err) {
      if (isCurrentDomainRequest(requestDomainId)) {
        setMessage(
          errorDetailMessage(err, "GSN could not record this staff-scanned attendance.")
        );
      }
    } finally {
      if (isCurrentDomainRequest(requestDomainId)) {
        setBusyAttendanceSession(false);
      }
    }
  }

  async function recordAdminAttendanceCardCheckin(cardCode: string) {
    const requestDomainId = cleanText(communityDomainId);
    const cleanCardCode = cleanText(cardCode);
    const attendanceSessionEventId = cleanText(latestAttendanceSession?.event_id);
    if (!requestDomainId || !attendanceSessionEventId) {
      setMessage("Open a staff attendance window before scanning a student ID card.");
      return;
    }
    if (!isAdmin) {
      setMessage("Only a Community Domain owner or domain admin can record staff-scanned attendance.");
      return;
    }
    if (!cleanCardCode) {
      setMessage("Scan or enter the GSN attendance card code before recording attendance.");
      return;
    }
    setBusyAttendanceSession(true);
    setMessage("");
    try {
      const payload = await recordAdminCommunityDomainAttendanceCardCheckin(
        requestDomainId,
        attendanceSessionEventId,
        {
          card_code: cleanCardCode,
          method: "staff_scan",
          note: "Staff recorded attendance from a printed GSN attendance card.",
        }
      );
      if (!isCurrentDomainRequest(requestDomainId)) return;
      await loadAttendanceSessions(requestDomainId);
      setMessage(
        cleanText(
          payload?.message,
          "Staff-scanned card attendance recorded. This is Presence Evidence, not automatic parent notification."
        )
      );
    } catch (err) {
      if (isCurrentDomainRequest(requestDomainId)) {
        setMessage(
          errorDetailMessage(err, "GSN could not record this attendance card scan.")
        );
      }
    } finally {
      if (isCurrentDomainRequest(requestDomainId)) {
        setBusyAttendanceSession(false);
      }
    }
  }
  async function recordSchoolAttendanceParentNotification(payload: {
    subject_user_id: string;
    channel: string;
    delivery_status: string;
    destination_reference_status?: string | null;
    destination_reference_label?: string | null;
    note?: string | null;
  }) {
    const requestDomainId = cleanText(communityDomainId);
    const attendanceSessionEventId = cleanText(latestAttendanceSession?.event_id);
    const cleanSubjectUserId = cleanText(payload.subject_user_id);
    if (!requestDomainId || !attendanceSessionEventId) {
      setMessage("Open a staff attendance window before logging a parent notification.");
      return;
    }
    if (!isAdmin) {
      setMessage("Only a Community Domain owner or domain admin can log parent notification follow-up.");
      return;
    }
    if (!cleanSubjectUserId) {
      setMessage("Choose or enter a student/member before logging parent notification follow-up.");
      return;
    }
    setBusyAttendanceSession(true);
    setMessage("");
    try {
      const logged = await createCommunityDomainAttendanceParentNotificationLog(
        requestDomainId,
        attendanceSessionEventId,
        {
          subject_user_id: cleanSubjectUserId,
          channel: payload.channel,
          delivery_status: payload.delivery_status,
          destination_reference_status: payload.destination_reference_status || "not_recorded",
          destination_reference_label: payload.destination_reference_label || undefined,
          note: payload.note || undefined,
        }
      );
      if (!isCurrentDomainRequest(requestDomainId)) return;
      setMessage(
        cleanText(
          logged?.message,
          "Parent notification log recorded. This is not WhatsApp delivery proof."
        )
      );
    } catch (err) {
      if (isCurrentDomainRequest(requestDomainId)) {
        setMessage(
          errorDetailMessage(err, "GSN could not record this parent notification log.")
        );
      }
    } finally {
      if (isCurrentDomainRequest(requestDomainId)) {
        setBusyAttendanceSession(false);
      }
    }
  }

  async function createSchoolFeeExpectedPayment(payload: {
    subject_user_id: string;
    amount: string;
    currency: string;
    term_label: string;
    fee_label: string;
    due_at?: string | null;
    campus_label?: string | null;
    note?: string | null;
  }) {
    const requestDomainId = cleanText(communityDomainId);
    if (!requestDomainId) return;
    if (!isAdmin) {
      setMessage("Only a Community Domain owner or domain admin can open school-fee tracking.");
      return;
    }
    const cleanSubjectUserId = cleanText(payload.subject_user_id);
    const cleanAmount = cleanText(payload.amount);
    if (!cleanSubjectUserId) {
      setMessage("Choose the student/member before opening a school-fee expected payment.");
      return;
    }
    if (!cleanAmount) {
      setMessage("Enter the fee amount before opening a school-fee expected payment.");
      return;
    }
    setBusySchoolFeeExpectedPayment(true);
    setMessage("");
    try {
      const created = await createCommunityDomainSchoolFeeExpectedPayment(requestDomainId, {
        subject_user_id: cleanSubjectUserId,
        amount: cleanAmount,
        currency: cleanText(payload.currency, "NGN"),
        term_label: cleanText(payload.term_label, "Current term"),
        fee_label: cleanText(payload.fee_label, "School fees"),
        due_at: cleanText(payload.due_at) || null,
        campus_label: cleanText(payload.campus_label) || null,
        note: cleanText(payload.note) || null,
      });
      if (!isCurrentDomainRequest(requestDomainId)) return;
      const refreshed = await listCommunityDomainSchoolFeeExpectedPayments(requestDomainId, { limit: 50 });
      if (!isCurrentDomainRequest(requestDomainId)) return;
      setSchoolFeeExpectedPaymentRows(payloadRecordArray(refreshed, "items"));
      setSchoolFeeExpectedPaymentSummary(payloadRecordOrNull(refreshed, "summary"));
      setMessage(
        cleanText(
          created?.already_exists
            ? "School-fee expected payment already exists for this student and period."
            : "School-fee expected payment opened. This is awaiting proof, finance review, or bank match."
        )
      );
    } catch (err) {
      if (isCurrentDomainRequest(requestDomainId)) {
        setMessage(
          errorDetailMessage(err, "GSN could not open this school-fee expected payment.")
        );
      }
    } finally {
      if (isCurrentDomainRequest(requestDomainId)) {
        setBusySchoolFeeExpectedPayment(false);
      }
    }
  }

  async function bulkOpenSchoolFeeExpectedPayments(payload: {
    amount: string;
    currency: string;
    term_label: string;
    fee_label: string;
    due_at?: string | null;
    campus_label?: string | null;
    note?: string | null;
  }) {
    const requestDomainId = cleanText(communityDomainId);
    if (!requestDomainId) return;
    if (!isAdmin) {
      setMessage("Only a Community Domain owner or domain admin can bulk-open school-fee tracking.");
      return;
    }
    const cleanAmount = cleanText(payload.amount);
    if (!cleanAmount) {
      setMessage("Enter the fee amount before bulk-opening school-fee tracking.");
      return;
    }
    setBusySchoolFeeExpectedPayment(true);
    setMessage("");
    try {
      const opened = await bulkOpenCommunityDomainSchoolFeeExpectedPayments(requestDomainId, {
        amount: cleanAmount,
        currency: cleanText(payload.currency, "NGN"),
        term_label: cleanText(payload.term_label, "Current term"),
        fee_label: cleanText(payload.fee_label, "School fees"),
        due_at: cleanText(payload.due_at) || null,
        campus_label: cleanText(payload.campus_label) || null,
        note: cleanText(payload.note) || null,
      });
      if (!isCurrentDomainRequest(requestDomainId)) return;
      const refreshed = await listCommunityDomainSchoolFeeExpectedPayments(requestDomainId, { limit: 50 });
      if (!isCurrentDomainRequest(requestDomainId)) return;
      setSchoolFeeExpectedPaymentRows(payloadRecordArray(refreshed, "items"));
      setSchoolFeeExpectedPaymentSummary(payloadRecordOrNull(refreshed, "summary"));
      setMessage(
        `Bulk school-fee setup finished: ${cleanText(opened?.opened_count, "0")} opened, ${cleanText(
          opened?.already_existing_count,
          "0"
        )} already existed. This is not payment proof or a receipt.`
      );
    } catch (err) {
      if (isCurrentDomainRequest(requestDomainId)) {
        setMessage(
          errorDetailMessage(err, "GSN could not bulk-open these school-fee expected payments.")
        );
      }
    } finally {
      if (isCurrentDomainRequest(requestDomainId)) {
        setBusySchoolFeeExpectedPayment(false);
      }
    }
  }

  async function logSchoolFeePaymentProof(payload: {
    expected_payment_id: string;
    proof_source: string;
    proof_status: string;
    proof_reference?: string | null;
    amount_reported?: string | null;
    note?: string | null;
  }) {
    const requestDomainId = cleanText(communityDomainId);
    if (!requestDomainId) return;
    if (!isAdmin) {
      setMessage("Only a Community Domain owner or domain admin can log school-fee payment proof.");
      return;
    }
    const cleanExpectedPaymentId = cleanText(payload.expected_payment_id);
    if (!cleanExpectedPaymentId) {
      setMessage("Choose a school-fee row before logging payment proof.");
      return;
    }
    setBusySchoolFeeExpectedPayment(true);
    setMessage("");
    try {
      const logged = await createCommunityDomainSchoolFeePaymentProofLog(
        requestDomainId,
        cleanExpectedPaymentId,
        {
          proof_source: cleanText(payload.proof_source, "bank_transfer_slip"),
          proof_status: cleanText(payload.proof_status, "submitted"),
          proof_reference: cleanText(payload.proof_reference) || null,
          amount_reported: cleanText(payload.amount_reported) || null,
          note: cleanText(payload.note) || null,
        }
      );
      if (!isCurrentDomainRequest(requestDomainId)) return;
      const refreshed = await listCommunityDomainSchoolFeeExpectedPayments(requestDomainId, { limit: 50 });
      if (!isCurrentDomainRequest(requestDomainId)) return;
      setSchoolFeeExpectedPaymentRows(payloadRecordArray(refreshed, "items"));
      setSchoolFeeExpectedPaymentSummary(payloadRecordOrNull(refreshed, "summary"));
      setMessage(
        cleanText(
          logged?.message,
          "School-fee proof logged for finance review. This is not bank confirmation."
        )
      );
    } catch (err) {
      if (isCurrentDomainRequest(requestDomainId)) {
        setMessage(
          errorDetailMessage(err, "GSN could not log this school-fee proof.")
        );
      }
    } finally {
      if (isCurrentDomainRequest(requestDomainId)) {
        setBusySchoolFeeExpectedPayment(false);
      }
    }
  }

  async function recordSchoolGuardianContact(payload: {
    subject_user_id: string;
    guardian_label: string;
    relationship: string;
    channel: string;
    destination_reference_status: string;
    destination_reference_label?: string | null;
    contact_status: string;
    consent_basis: string;
    notification_scope: string;
    note?: string | null;
  }) {
    const requestDomainId = cleanText(communityDomainId);
    if (!requestDomainId) return;
    if (!isAdmin) {
      setMessage("Only a Community Domain owner or domain admin can record parent/guardian contacts.");
      return;
    }
    const cleanSubjectUserId = cleanText(payload.subject_user_id);
    if (!cleanSubjectUserId) {
      setMessage("Choose a student/member before recording a parent/guardian contact.");
      return;
    }
    setBusySchoolGuardianContact(true);
    setMessage("");
    try {
      const recorded = await createCommunityDomainSchoolGuardianContact(
        requestDomainId,
        cleanSubjectUserId,
        {
          guardian_label: cleanText(payload.guardian_label, "Parent/guardian"),
          relationship: cleanText(payload.relationship, "parent"),
          channel: cleanText(payload.channel, "whatsapp"),
          destination_reference_status: cleanText(payload.destination_reference_status, "admin_verified_off_platform"),
          destination_reference_label: cleanText(payload.destination_reference_label) || null,
          contact_status: cleanText(payload.contact_status, "active_attestation"),
          consent_basis: cleanText(payload.consent_basis, "guardian_or_authorized_contact"),
          notification_scope: cleanText(payload.notification_scope, "school_attendance_fee_and_notice_follow_up"),
          note: cleanText(payload.note) || null,
        }
      );
      if (!isCurrentDomainRequest(requestDomainId)) return;
      const refreshed = await listCommunityDomainSchoolGuardianContacts(requestDomainId, { limit: 50 });
      if (!isCurrentDomainRequest(requestDomainId)) return;
      setSchoolGuardianContactRows(payloadRecordArray(refreshed, "items"));
      setSchoolGuardianContactSummary(payloadRecordOrNull(refreshed, "summary"));
      setMessage(
        cleanText(
          recorded?.message,
          "Parent/guardian contact reference recorded. This is not delivery proof."
        )
      );
    } catch (err) {
      if (isCurrentDomainRequest(requestDomainId)) {
        setMessage(
          errorDetailMessage(err, "GSN could not record this parent/guardian contact.")
        );
      }
    } finally {
      if (isCurrentDomainRequest(requestDomainId)) {
        setBusySchoolGuardianContact(false);
      }
    }
  }

  async function copyLatestAttendanceLink() {
    const value = latestAttendancePublicUrl;
    if (!value || typeof navigator === "undefined" || !navigator.clipboard) return;
    await navigator.clipboard.writeText(value);
    setAttendanceSessionCopied(true);
    window.setTimeout(() => setAttendanceSessionCopied(false), 1600);
  }

  function updateResponseChannelDraft(
    field: keyof ResponseChannelDraft,
    value: string | boolean
  ) {
    setResponseChannelDraft((current) => ({ ...current, [field]: value }));
  }

  async function generateResponseChannel() {
    const requestDomainId = cleanText(communityDomainId);
    if (!requestDomainId) return;
    if (!isAdmin) {
      setMessage("Only a Community Domain owner or domain admin can open a response QR.");
      return;
    }
    if (!cleanText(responseChannelDraft.title)) {
      setMessage("Name the meeting, service, or programme response box before opening the QR.");
      return;
    }

    const windowDays = Number(responseChannelDraft.window_days || 14);
    setBusyResponseChannel(true);
    setMessage("");
    try {
      const payload = await createCommunityDomainResponseChannel(requestDomainId, {
        title: cleanText(responseChannelDraft.title),
        source_kind: responseChannelDraft.source_kind,
        prompt: cleanText(responseChannelDraft.prompt) || null,
        related_label: cleanText(responseChannelDraft.related_label) || null,
        window_days:
          Number.isFinite(windowDays) && windowDays >= 1
            ? Math.min(90, Math.floor(windowDays))
            : 14,
        allow_private_follow_up: Boolean(responseChannelDraft.allow_private_follow_up),
        note: cleanText(responseChannelDraft.note) || null,
      });
      if (!isCurrentDomainRequest(requestDomainId)) return;
      const item = payload?.response_channel;
      if (isUnknownRecord(item)) {
        setResponseChannelRows((current) => [item, ...current]);
      } else {
        await loadResponseChannels(requestDomainId);
      }
      setMessage(
        "Response QR opened. Share it by QR or WhatsApp link so members can send questions, needs, comments, and follow-up signals."
      );
      promptServiceFlowGuide("Response QR is open. Prepare the follow-up summary when ready.");
    } catch (err) {
      if (isCurrentDomainRequest(requestDomainId)) {
        setMessage(
          errorDetailMessage(err, "GSN could not open this response QR.")
        );
      }
    } finally {
      if (isCurrentDomainRequest(requestDomainId)) {
        setBusyResponseChannel(false);
      }
    }
  }

  async function copyLatestResponseLink() {
    const value = latestResponsePublicUrl;
    if (!value || typeof navigator === "undefined" || !navigator.clipboard) return;
    await navigator.clipboard.writeText(value);
    setResponseChannelCopied(true);
    window.setTimeout(() => setResponseChannelCopied(false), 1600);
  }

  function shareLatestResponseViaWhatsApp() {
    const value = latestResponsePublicUrl;
    if (!value || typeof window === "undefined") return;
    const text = encodeURIComponent(
      `Please send your question, feedback, need, or follow-up for this GSN meeting/service here: ${value}`
    );
    window.open(`https://wa.me/?text=${text}`, "_blank", "noopener,noreferrer");
  }
  async function refreshReviewerQueue() {
    await loadAccessReviewItems(true);
  }

  async function handleAccessRequestReviewError(
    requestDomainId: string,
    err: unknown,
    fallback: string,
    staleAware = false
  ) {
    if (!isCurrentDomainRequest(requestDomainId)) return;
    const code = errorDetailCode(err);
    if (code === "community_domain_review_has_revision") {
      const existingReview = errorDetailActionReview(err);
      await refreshReviewerQueue();
      if (!isCurrentDomainRequest(requestDomainId)) return;
      const existingReviewId = cleanText(existingReview?.id);
      setMessage(
        existingReviewId
          ? `This access request already has a follow-up revision. Continue from review ${existingReviewId} instead of acting on the earlier request.`
          : "This access request already has a follow-up revision. Continue from the latest follow-up request instead of acting on the earlier request."
      );
      return;
    }
    setMessage(
      staleAware
        ? accessRequestApplyErrorMessage(err, fallback)
        : errorDetailMessage(err, fallback)
    );
  }

  async function approveAccessRequest(review: ActionReviewItem, applyAfterApproval: boolean) {
    const requestDomainId = cleanText(communityDomainId);
    if (!requestDomainId || !review.id) return;
    const reviewId = String(review.id);
    setBusyReviewId(`${reviewId}:${applyAfterApproval ? "apply" : "approve"}`);
    setMessage("");
    try {
      const decisionPayload = await decideCommunityDomainActionReview(
        requestDomainId,
        reviewId,
        {
          decision: "approve",
          decision_note: applyAfterApproval
            ? "Approved from the Community Domain access requests before applying membership."
            : "Approved from the Community Domain access requests. Membership still needs apply.",
        }
      );
      if (!isCurrentDomainRequest(requestDomainId)) return;
      if (applyAfterApproval) {
        if (decisionPayload?.action_review?.status !== "approved") {
          setMessage(
            `Access request ${reviewId} recorded. ${remainingAccessApprovalMessage(
              decisionPayload?.action_review
            )}`
          );
          await refreshReviewerQueue();
          return;
        }
        await applyCommunityDomainActionReview(requestDomainId, reviewId);
        if (!isCurrentDomainRequest(requestDomainId)) return;
        setMessage(
          `Access request ${reviewId} approved and applied. The member is now added only because the approved review was applied.`
        );
        await loadDashboard();
        return;
      }
      setMessage(
        decisionPayload?.action_review?.status === "approved"
          ? `Access request ${reviewId} approved. Use Add approved member when you are ready to apply the membership change.`
          : `Access request ${reviewId} recorded. ${remainingAccessApprovalMessage(
              decisionPayload?.action_review
            )}`
      );
      await refreshReviewerQueue();
    } catch (err) {
      if (isCurrentDomainRequest(requestDomainId)) {
        await handleAccessRequestReviewError(
          requestDomainId,
          err,
          "GSN could not process this Community Domain access request.",
          true
        );
      }
    } finally {
      if (isCurrentDomainRequest(requestDomainId)) {
        setBusyReviewId(null);
      }
    }
  }

  async function declineAccessRequest(review: ActionReviewItem) {
    const requestDomainId = cleanText(communityDomainId);
    if (!requestDomainId || !review.id) return;
    const reviewId = String(review.id);
    setBusyReviewId(`${reviewId}:decline`);
    setMessage("");
    try {
      await decideCommunityDomainActionReview(requestDomainId, reviewId, {
        decision: "reject",
        decision_note:
          "Declined from the Community Domain access requests. No membership change was applied.",
      });
      if (!isCurrentDomainRequest(requestDomainId)) return;
      setMessage(
        `Access request ${reviewId} declined. No membership was added, and the request will no longer appear as pending.`
      );
      await refreshReviewerQueue();
    } catch (err) {
      if (isCurrentDomainRequest(requestDomainId)) {
        await handleAccessRequestReviewError(
          requestDomainId,
          err,
          "GSN could not decline this Community Domain access request."
        );
      }
    } finally {
      if (isCurrentDomainRequest(requestDomainId)) {
        setBusyReviewId(null);
      }
    }
  }

  async function requestChangesForAccessRequest(review: ActionReviewItem) {
    const requestDomainId = cleanText(communityDomainId);
    if (!requestDomainId || !review.id) return;
    const reviewId = String(review.id);
    setBusyReviewId(`${reviewId}:needs_changes`);
    setMessage("");
    try {
      await decideCommunityDomainActionReview(requestDomainId, reviewId, {
        decision: "needs_changes",
        decision_note:
          "Asked for changes from the Community Domain access requests. The applicant must update the request before membership can be approved or applied.",
      });
      if (!isCurrentDomainRequest(requestDomainId)) return;
      setMessage(
        `Access request ${reviewId} was sent back for updates. The applicant can revise it, and membership was not added.`
      );
      await refreshReviewerQueue();
    } catch (err) {
      if (isCurrentDomainRequest(requestDomainId)) {
        await handleAccessRequestReviewError(
          requestDomainId,
          err,
          "GSN could not send this Community Domain access request back for updates."
        );
      }
    } finally {
      if (isCurrentDomainRequest(requestDomainId)) {
        setBusyReviewId(null);
      }
    }
  }

  async function applyApprovedAccessRequest(review: ActionReviewItem) {
    const requestDomainId = cleanText(communityDomainId);
    if (!requestDomainId || !review.id) return;
    const reviewId = String(review.id);
    setBusyReviewId(`${reviewId}:apply`);
    setMessage("");
    try {
      await applyCommunityDomainActionReview(requestDomainId, reviewId);
      if (!isCurrentDomainRequest(requestDomainId)) return;
      setMessage(
        `Approved access request ${reviewId} applied. The member was added only after the approved review was applied.`
      );
      await loadDashboard();
    } catch (err) {
      if (isCurrentDomainRequest(requestDomainId)) {
        await handleAccessRequestReviewError(
          requestDomainId,
          err,
          "GSN could not add this approved Community Domain member.",
          true
        );
      }
    } finally {
      if (isCurrentDomainRequest(requestDomainId)) {
        setBusyReviewId(null);
      }
    }
  }

  async function requestDomainAccess() {
    const requestDomainId = cleanText(communityDomainId);
    if (!requestDomainId) return;
    if (!getAccessToken()) {
      setMessage("Sign in first so GSN can attach the Community Domain request to your account.");
      return;
    }

    setBusyMembershipRequest(true);
    try {
      const payload = await requestCommunityDomainMembership(requestDomainId, {
        request_note: "Requesting access from the Community Domain dashboard.",
      });
      if (!isCurrentDomainRequest(requestDomainId)) return;
      const reviewId = payload?.action_review?.id;
      await loadOwnMembershipRequests(requestDomainId);
      if (!isCurrentDomainRequest(requestDomainId)) return;
      setMessage(
        reviewId
          ? `Access request sent for owner/admin review. Review ${reviewId} must still be approved and applied before membership changes.`
          : "Access request sent for owner/admin review. It must still be approved and applied before membership changes."
      );
    } catch (err) {
      const code = errorDetailCode(err);
      const text = errorDetailMessage(
        err,
        "GSN could not send the Community Domain access request."
      );
      if (code === "community_domain_membership_request_pending") {
        const existingReview = errorDetailActionReview(err);
        await loadOwnMembershipRequests(requestDomainId);
        if (!isCurrentDomainRequest(requestDomainId)) return;
        const existingReviewId = cleanText(existingReview?.id);
        setMessage(
          existingReviewId
            ? `You already have an open access request for this Community Domain. Review ${existingReviewId} still needs owner/admin resolution and apply before membership changes.`
            : "You already have an open access request for this Community Domain. An owner/admin still needs to resolve and apply it before membership changes."
        );
      } else if (code === "community_domain_member_already_active") {
        await loadDashboard();
        if (isCurrentDomainRequest(requestDomainId)) {
          setMessage(activeMembershipRecoveryMessage());
        }
      } else {
        if (isCurrentDomainRequest(requestDomainId)) {
          setMessage(text);
        }
      }
    } finally {
      if (isCurrentDomainRequest(requestDomainId)) {
        setBusyMembershipRequest(false);
      }
    }
  }

  async function withdrawOwnMembershipRequest(review: ActionReviewItem | null) {
    const requestDomainId = cleanText(communityDomainId);
    const reviewId = cleanText(review?.id);
    if (!requestDomainId || !reviewId) return;
    if (!getAccessToken()) {
      setMessage("Sign in first so GSN can withdraw the access request from your account.");
      return;
    }

    setBusyMembershipRequest(true);
    try {
      await cancelCommunityDomainActionReview(requestDomainId, reviewId, {
        cancel_note: "Applicant withdrew their own Community Domain access request.",
      });
      if (!isCurrentDomainRequest(requestDomainId)) return;
      await loadOwnMembershipRequests(requestDomainId);
      if (!isCurrentDomainRequest(requestDomainId)) return;
      setMessage(
        "Access request withdrawn. No membership was added, and you can send a fresh request when you are ready."
      );
    } catch (err) {
      if (isCurrentDomainRequest(requestDomainId)) {
        const code = errorDetailCode(err);
        if (code === "community_domain_review_has_revision") {
          const existingReview = errorDetailActionReview(err);
          await loadOwnMembershipRequests(requestDomainId);
          if (!isCurrentDomainRequest(requestDomainId)) return;
          const existingReviewId = cleanText(existingReview?.id);
          setMessage(
            existingReviewId
              ? `This earlier access request already has a follow-up revision. Continue from review ${existingReviewId} instead of withdrawing the earlier request.`
              : "This earlier access request already has a follow-up revision. Continue from the latest revision instead of withdrawing the earlier request."
          );
        } else if (code === "community_domain_member_already_active") {
          await loadOwnMembershipRequests(requestDomainId);
          if (!isCurrentDomainRequest(requestDomainId)) return;
          setMessage(activeMembershipRecoveryMessage());
        } else {
          setMessage(
            errorDetailMessage(
              err,
              "GSN could not withdraw this Community Domain access request."
            )
          );
        }
      }
    } finally {
      if (isCurrentDomainRequest(requestDomainId)) {
        setBusyMembershipRequest(false);
      }
    }
  }

  async function reviseOwnMembershipRequest(
    review: ActionReviewItem | null,
    fields: { title?: string | null; request_note?: string | null }
  ) {
    const requestDomainId = cleanText(communityDomainId);
    const reviewId = cleanText(review?.id);
    if (!requestDomainId || !reviewId) return;
    if (!getAccessToken()) {
      setMessage("Sign in first so GSN can update the access request from your account.");
      return;
    }

    const title = cleanText(fields.title);
    const requestNote =
      cleanText(fields.request_note) ||
      "Applicant updated their Community Domain access request.";

    setBusyMembershipRequest(true);
    try {
      const payload = await reviseCommunityDomainActionReview(
        requestDomainId,
        reviewId,
        {
          request_note: requestNote,
          payload: title ? { title } : undefined,
        }
      );
      if (!isCurrentDomainRequest(requestDomainId)) return;
      const revisionId = payload?.action_review?.id;
      await loadOwnMembershipRequests(requestDomainId);
      if (!isCurrentDomainRequest(requestDomainId)) return;
      setMessage(
        revisionId
          ? `Updated access request sent for owner/admin review. Review ${revisionId} must still be approved and applied before membership changes.`
          : "Updated access request sent for owner/admin review. It must still be approved and applied before membership changes."
      );
    } catch (err) {
      if (isCurrentDomainRequest(requestDomainId)) {
        const code = errorDetailCode(err);
        if (code === "community_domain_review_revision_exists") {
          const existingReview = errorDetailActionReview(err);
          await loadOwnMembershipRequests(requestDomainId);
          if (!isCurrentDomainRequest(requestDomainId)) return;
          const existingReviewId = cleanText(existingReview?.id);
          setMessage(
            existingReviewId
              ? `This access request already has a follow-up revision. Continue from review ${existingReviewId} instead of creating another update.`
              : "This access request already has a follow-up revision. Continue from the latest revision instead of creating another update."
          );
        } else if (code === "community_domain_member_already_active") {
          await loadOwnMembershipRequests(requestDomainId);
          if (!isCurrentDomainRequest(requestDomainId)) return;
          setMessage(activeMembershipRecoveryMessage());
        } else {
          setMessage(
            errorDetailMessage(
              err,
              "GSN could not update this Community Domain access request."
            )
          );
        }
      }
    } finally {
      if (isCurrentDomainRequest(requestDomainId)) {
        setBusyMembershipRequest(false);
      }
    }
  }

  const setupEditorMembership = isUnknownRecord(setupEditorResult?.membership)
    ? setupEditorResult.membership
    : null;
  const setupEditorActionReview = isUnknownRecord(setupEditorResult?.action_review)
    ? setupEditorResult.action_review
    : null;

  const activityCatalogueOptions = activityCatalogue.length
    ? activityCatalogue
    : [
        { activity_type: "attendance", label: "Attendance" },
        {
          activity_type: "volunteer_service",
          label: "Volunteer service",
        },
        {
          activity_type: "support_delivered",
          label: "Support delivered",
        },
        {
          activity_type: "follow_up_completed",
          label: "Follow-up completed",
        },
        {
          activity_type: "pastoral_follow_up",
          label: "Pastoral follow-up",
        },
        {
          activity_type: "member_belonging_check",
          label: "Member belonging check",
        },
        {
          activity_type: "department_service",
          label: "Department service",
        },
        {
          activity_type: "church_programme_attendance",
          label: "Church programme attendance",
        },
        {
          activity_type: "contribution_memory",
          label: "Contribution memory",
        },
      ];

  const setupProgressReady = (label: string) =>
    setupProgress.labels.some(
      ([itemLabel, ready]) => itemLabel === label && ready
    );
  const guidedIdentityReady = setupProgressReady("Identity");
  const guidedBillingReady =
    domainOperational ||
    billingIsActive ||
    communityDomainPilotPaymentSuspended ||
    Boolean(domainPaymentReference || domainPaymentConfirmed);
  const guidedPeopleReady =
    setupProgressReady("Structure note") && setupProgressReady("Members note");
  const guidedAuthorityReady = setupProgressReady("Authority evidence");
  const guidedGovernanceReady =
    setupProgressReady("Governance note") &&
    setupProgressReady("Services note") &&
    setupProgressReady("Feature policy");
  const guidedLaunchReady =
    domainOperational ||
    (guidedIdentityReady &&
      guidedBillingReady &&
      guidedPeopleReady &&
      guidedAuthorityReady &&
      guidedGovernanceReady);
  const guidedSetupSteps: Array<{
    number: string;
    title: string;
    shortTitle: string;
    done: boolean;
    blocker: string;
    actionLabel: string;
    run: () => void | Promise<void>;
  }> = [
    {
      number: "1",
      title: "Confirm identity",
      shortTitle: "Identity",
      done: guidedIdentityReady,
      blocker: setupEditingLocked ? setupEditLockMessage : "",
      actionLabel: "Continue identity",
      run: () => openSetupJourneyAt("identity", domainOperational ? "edit" : "setup"),
    },
    {
      number: "2",
      title: "Connect community and package",
      shortTitle: "Package",
      done: guidedBillingReady,
      blocker: guidedIdentityReady
        ? ""
        : "Finish Step 1 first. Confirm the Community Domain name and identity before opening package or payment work.",
      actionLabel: "Continue package",
      run: () => openBillingFocus("payment_code", "reference"),
    },
    {
      number: "3",
      title: "Organise people and units",
      shortTitle: "People",
      done: guidedPeopleReady,
      blocker: guidedBillingReady
        ? setupEditingLocked
          ? setupEditLockMessage
          : ""
        : "Finish Step 2 first. Connect the domain package or pilot status before organising people.",
      actionLabel: "Continue people",
      run: () => openSetupJourneyAt("members", domainOperational ? "edit" : "setup"),
    },
    {
      number: "4",
      title: "Add authority evidence",
      shortTitle: "Authority",
      done: guidedAuthorityReady,
      blocker: guidedPeopleReady
        ? setupEditingLocked
          ? setupEditLockMessage
          : ""
        : "Finish Step 3 first. Add the first people and units before recording authority evidence.",
      actionLabel: "Continue authority",
      run: () => openSetupJourneyAt("evidence", domainOperational ? "edit" : "setup"),
    },
    {
      number: "5",
      title: "Set governance rules",
      shortTitle: "Rules",
      done: guidedGovernanceReady,
      blocker: guidedAuthorityReady
        ? setupEditingLocked
          ? setupEditLockMessage
          : ""
        : "Finish Step 4 first. Add authority evidence before locking governance rules.",
      actionLabel: "Continue rules",
      run: () => openSetupJourneyAt("services", "edit"),
    },
    {
      number: "6",
      title: "Review and launch",
      shortTitle: "Launch",
      done: guidedLaunchReady,
      blocker: guidedGovernanceReady
        ? ""
        : "Finish the earlier setup steps first. GSN will not call this Community Domain ready until identity, package, people, authority, and governance rules are in place.",
      actionLabel: "Review launch",
      run: openLaunchReadinessForLock,
    },
  ];
  const guidedCurrentStep =
    guidedSetupSteps.find((step) => !step.done) ||
    ({
      number: "7",
      title: "Run daily work",
      shortTitle: "Daily work",
      done: false,
      blocker: "",
      actionLabel: "Open live work",
      run: openDailyWorkLane,
    } satisfies (typeof guidedSetupSteps)[number]);
  const guidedCompletedTotal = guidedSetupSteps.filter((step) => step.done).length;
  const guidedProgressText = `${guidedCompletedTotal}/${guidedSetupSteps.length}`;
  const guidedCurrentStepBlocked = Boolean(guidedCurrentStep.blocker);
  const setupCompletionNextAction = !selectedDomainClanId
    ? {
        kicker: "Next required action",
        title: "Connect the Community Home.",
        detail:
          "This setup is saved, but first-circle invites open only after the domain is linked to its Community Home record.",
        buttonLabel: "Connect Community Home",
        disabled: false,
        run: () => openBillingFocus("payment_code", "reference"),
      }
    : memberInvitesOff
    ? {
        kicker: "Next required action",
        title: "Turn on Member Invites.",
        detail:
          "The setup is saved, but the first-circle invite is blocked by the domain policy. Open Services, allow Member Invites, then invite trusted people.",
        buttonLabel: "Open Member Invite rule",
        disabled: setupEditingLocked,
        run: () => openSetupJourneyAt("services", "edit"),
      }
    : {
        kicker: "Next recommended action",
        title: "Build the first circle.",
        detail:
          "Invite the trusted people who will help test the domain. Each person still enters with their own GSN identity and owner/admin approval.",
        buttonLabel: "Build first circle",
        disabled: setupEditingLocked,
        run: openSetupFirstCircle,
      };

  function runGuidedSetupStep(step: {
    blocker?: string;
    run: () => void | Promise<void>;
  }) {
    if (cleanText(step.blocker)) {
      setMessage(cleanText(step.blocker));
      setDomainCommandMenuOpen(true);
      setCommandGuidanceOpen(true);
      return;
    }
    void step.run();
  }
  const domainCommandGroups: Array<{
    key: DomainCommandGroupKey;
    label: string;
    note: string;
  }> = [
    {
      key: "institution",
      label: "Set up the institution",
      note: "Name, authority, subscription, and launch readiness.",
    },
    {
      key: "people",
      label: "Organise people",
      note: "Members, roles, departments, access, and delegated setup.",
    },
    {
      key: "community",
      label: "Run the community",
      note: "Marketplace, notices, attendance, response, payments, and records.",
    },
    {
      key: "advanced",
      label: "Advanced governance",
      note: "Policy, review, reports, evidence, and deep operating areas.",
    },
  ];
  const activeDomainCommandGroupOption =
    domainCommandGroups.find((group) => group.key === activeDomainCommandGroup) ||
    null;
  const domainCommandActions: Array<{
    key: string;
    label: string;
    note: string;
    run: () => void | Promise<void>;
    disabled?: boolean;
    disabledReason?: string;
  }> =
    activeDomainCommandGroup === "institution"
      ? [
          {
            key: "reserve-domain",
            label: "Reserve domain name",
            note: "Check and save the official domain identity.",
            run: () => openSetupJourneyAt("identity", domainOperational ? "edit" : "setup"),
          },
          {
            key: "connect-communities",
            label: "Create / connect communities",
            note: "Link the institution to its Community Home and marketplace record.",
            run: () => openBillingFocus("payment_code", "reference"),
          },
          {
            key: "profiles",
            label: "Add identities / profiles",
            note: "Prepare member identity and profile placement.",
            run: () => openSetupJourneyAt("members", domainOperational ? "edit" : "setup"),
          },
          {
            key: "authority",
            label: "Verify owner authority",
            note: "Submit or review private authority evidence.",
            run: () => openSetupJourneyAt("evidence", domainOperational ? "edit" : "setup"),
          },
          {
            key: "subscription",
            label: "Subscription package & status",
            note: "Review package, billing, renewal, and proof status.",
            run: openSubscriptionLane,
          },
          {
            key: "launch",
            label: "Launch readiness",
            note: "Review setup completion before locking the usable policy.",
            run: () => openSetupJourneyAt("launch", domainOperational ? "edit" : "setup"),
          },
        ]
      : activeDomainCommandGroup === "people"
      ? [
          {
            key: "first-circle",
            label: "Add first circle",
            note: "Invite trusted people through the governed domain context.",
            run: openSetupFirstCircle,
            disabled: !selectedDomainClanId || memberInvitesOff,
            disabledReason: !selectedDomainClanId
              ? "Connect the Community Home first. First Circle opens only after this domain is linked to its Community Home record."
              : memberInvitesOff
              ? "Member Invites are off in this Community Domain policy. Open Feature policy, allow Member Invites, then build the first circle."
              : "",
          },
          {
            key: "roster",
            label: "Member roster",
            note: "Review active and inactive domain members.",
            run: openPeopleLane,
          },
          {
            key: "departments",
            label: "Departments / units",
            note: "Open the institutional structure map.",
            run: () => openStructureFocus("preview"),
          },
          {
            key: "placement",
            label: "Placement readiness",
            note: "Check how members sit inside operating units.",
            run: () => openMemberFocus("placement"),
          },
          {
            key: "access-requests",
            label: "Access requests",
            note: "Approve, decline, or request changes for domain access.",
            run: () => openGovernanceFocus("access_requests"),
          },
          {
            key: "delegated-editor",
            label: "Delegated setup editor",
            note: "Request, authorise, revoke, or replace setup authority.",
            run: () => {
              openSetupJourney("edit");
              setActiveSetupWorkbenchTask("access");
              setActiveSetupAccessTask("authority");
            },
          },
        ]
      : activeDomainCommandGroup === "community"
      ? [
          {
            key: "marketplace",
            label: "Open marketplace",
            note: "Run the linked marketplace community.",
            run: openDomainMarketplace,
          },
          {
            key: "notice",
            label: "Post official notice",
            note: "Create a public-safe announcement or message QR.",
            run: () => setDomainNoticeModalOpen(true),
            disabled: !isAdmin,
            disabledReason: "Only the owner/admin can use this Community Domain action. Ask the owner/admin to do this step or authorise setup editing.",
          },
          {
            key: "attendance",
            label: "Live attendance",
            note: "Record programme or meeting presence.",
            run: () => openServiceFlowRecordStep("attendance"),
            disabled: !isAdmin,
            disabledReason: "Only the owner/admin can use this Community Domain action. Ask the owner/admin to do this step or authorise setup editing.",
          },
          {
            key: "response",
            label: "Response QR",
            note: "Collect questions, needs, comments, and follow-up requests.",
            run: () => openServiceFlowRecordStep("response"),
            disabled: !isAdmin,
            disabledReason: "Only the owner/admin can use this Community Domain action. Ask the owner/admin to do this step or authorise setup editing.",
          },
          {
            key: "collection",
            label: "Collection QR",
            note: "Open governed payment-instruction setup for approved money-in.",
            run: openServiceFlowOfferingStep,
            disabled: !isAdmin,
            disabledReason: "Only the owner/admin can use this Community Domain action. Ask the owner/admin to do this step or authorise setup editing.",
          },
          {
            key: "record-activity",
            label: "Record activity",
            note: "Capture a real-life institutional activity record.",
            run: () => openRealLifeRecordTask("activity"),
            disabled: !isAdmin,
            disabledReason: "Only the owner/admin can use this Community Domain action. Ask the owner/admin to do this step or authorise setup editing.",
          },
        ]
      : activeDomainCommandGroup === "advanced"
      ? [
          {
            key: "readiness",
            label: "Governance readiness",
            note: "Review blockers, approvals, and setup health.",
            run: openGovernanceLane,
          },
          {
            key: "feature-policy",
            label: "Feature policy",
            note: "Choose what is on, off, admin-only, or delegated.",
            run: () => openSetupJourneyAt("services", "edit"),
          },
          {
            key: "director-summary",
            label: "Director summary",
            note: "Open owner/admin reporting counts.",
            run: () => openGovernanceFocus("director_summary"),
          },
          {
            key: "sponsor-report",
            label: "Sponsor report",
            note: "Open sponsor-safe reporting and export material.",
            run: () => openGovernanceFocus("sponsor_summary"),
          },
          {
            key: "all-areas",
            label: "All operating areas",
            note: "Choose a deep domain area only when needed.",
            run: () => {
              openDailyWorkLane();
              window.requestAnimationFrame(() => {
                setOperatingAreaPickerOpen(true);
              });
            },
          },
          {
            key: "lock-package",
            label: "Save / lock package",
            note: "Save progress and open launch readiness for the owner/admin lock.",
            run: openLaunchReadinessForLock,
          },
        ]
      : [];
  return (
    <main style={pageShell()}>
      <CommunityNoticeModal
        open={domainNoticeModalOpen}
        communityName={cleanText(domain.display_name, "this Community Domain")}
        busy={domainNoticePosting}
        onClose={() => setDomainNoticeModalOpen(false)}
        onSubmit={submitDomainNotice}
      />

      {!domainOperational ? (
        <PageTopNav
          sectionLabel="Community Domain"
          title={pageTitle}
          subtitle={
            domainInSetup
              ? "Create this Community Domain one step at a time."
              : "Operate this Community Domain without mixing setup, billing, and verification."
          }
          backTo={APP_ROUTES.COMMUNITY}
          backLabel="Back"
        />
      ) : null}

      {loading ? (
        <section style={whiteCard()}>
          <div style={sectionLabel()}>Loading</div>
          <div style={{ ...helperText(), marginTop: 8 }}>
            {communityDomainId
              ? "Opening the Community Domain dashboard..."
              : "Loading your Community Domains..."}
          </div>
        </section>
      ) : null}

      {!loading && message && !dashboard ? (
        <Suspense
          fallback={
            <section style={whiteCard()}>
              <div style={sectionLabel()}>Recovery</div>
              <div style={{ ...helperText(), marginTop: 8 }}>
                Loading recovery actions...
              </div>
            </section>
          }
        >
          <CommunityDomainDashboardRecoveryPanel
            communityDomainId={communityDomainId}
            message={message}
            latestMembershipRequest={latestMembershipRequest}
            membershipRequestLineage={membershipRequestLineage}
            loadingMembershipRequestLineage={loadingMembershipRequestLineage}
            busyMembershipRequest={busyMembershipRequest}
            onRetry={loadDashboard}
            onRequestDomainAccess={requestDomainAccess}
            onReviseMembershipRequest={reviseOwnMembershipRequest}
            onWithdrawMembershipRequest={withdrawOwnMembershipRequest}
          />
        </Suspense>
      ) : null}

      {!loading && !communityDomainId && !message ? (
        <section
          style={
            domainItems.length
              ? whiteCard()
              : {
                  ...whiteCard(),
                  padding: 0,
                  background: "transparent",
                  border: "none",
                  boxShadow: "none",
                }
          }
        >
          <Suspense
            fallback={
              <div style={{ display: "grid", gap: 10 }}>
                <div style={sectionLabel()}>Your Community Domains</div>
                <h2 style={{ margin: 0, fontSize: 26, lineHeight: 1.1 }}>
                  Loading domain selector
                </h2>
                <div style={helperText()}>
                  GSN is loading the signed-in Community Domain selector.
                </div>
              </div>
            }
          >
            <CommunityDomainSelectorPanel domainItems={domainItems} />
          </Suspense>
        </section>
      ) : null}

      {!loading && communityDomainId && dashboard ? (
        <>
          <section
            data-debug-id="community-domain-dashboard.identity-hero"
            style={heroCard()}
          >
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "minmax(0, 1fr) auto",
                gap: 16,
                alignItems: "start",
              }}
            >
              <div style={{ display: "grid", gap: 10, minWidth: 0 }}>
                <div style={sectionLabel(true)}>GSN / Community Domain</div>
                <h1
                  style={{
                    margin: 0,
                    fontSize: 28,
                    lineHeight: 1.02,
                    fontWeight: 950,
                    letterSpacing: 0,
                    overflowWrap: "break-word",
                  }}
                >
                  {cleanText(domain.display_name, "Community Domain")}
                </h1>
                  <div style={{ ...helperText(true), fontSize: 13, lineHeight: 1.35 }}>
                  Domain code: <strong>{cleanText(domain.domain_name, "not recorded")}</strong>
                </div>
              </div>
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 18,
                  display: "grid",
                  placeItems: "center",
                  background:
                    "linear-gradient(180deg, rgba(255,255,255,0.13) 0%, rgba(255,255,255,0.06) 100%)",
                  border: "1px solid rgba(243,208,106,0.22)",
                  boxShadow: "0 16px 30px rgba(0,8,18,0.22)",
                }}
              >
                <GsnRealisticIcon name="community-building" size={40} decorative />
              </div>
            </div>

            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                  gap: 6,
                  marginTop: 10,
              }}
            >
              {[
                ["Access", isAdmin ? "Owner/admin" : "Member"],
                ["Domain", compactStatus(status.domain_status)],
                ["Billing", compactStatus(status.billing_status)],
                ["Activation", compactStatus(status.activation_status)],
                ["Verification", compactStatus(status.verification_status)],
              ].map(([label, value]) => (
                <div key={label} style={factTile()}>
                  <div style={sectionLabel(true)}>{label}</div>
                  <div style={{ color: "#FFFFFF", fontSize: 12, fontWeight: 950, textTransform: "capitalize" }}>
                    {value}
                  </div>
                </div>
              ))}
            </div>

            {domainOperational ? (
              <nav
                aria-label="Community Domain navigation"
                style={{
                  display: "grid",
                  gridTemplateColumns:
                    "repeat(auto-fit, minmax(min(100%, 138px), 1fr))",
                  gap: 8,
                  marginTop: 10,
                }}
              >
                <StableButton
                  type="button"
                  kind="secondary"
                  fullWidth
                  stableHeight={34}
                  debugId="community-domain-dashboard.nav.dashboard"
                  style={{ fontSize: 13, borderColor: "rgba(255,255,255,0.28)" }}
                  onClick={openMemberDashboard}
                >
                  Dashboard
                </StableButton>
                <StableButton
                  type="button"
                  kind="secondary"
                  fullWidth
                  stableHeight={34}
                  debugId="community-domain-dashboard.nav.community-home"
                  style={{ fontSize: 13, borderColor: "rgba(255,255,255,0.28)" }}
                  onClick={openDomainCommunityHome}
                >
                  Community Home
                </StableButton>
              </nav>
            ) : null}
          </section>

          <section
            ref={commandSurfaceRef}
            id="community-domain-official-board"
            data-debug-id="community-domain-dashboard.command-surface"
            style={whiteCard()}
          >
            <div style={{ display: "grid", gap: 12 }}>
              <div style={iconHeaderStyle()}>
                  <span style={iconFrame(46)}>
                  <GsnRealisticIcon name="records-folder" size={36} decorative />
                </span>
                <div style={{ minWidth: 0 }}>
                  <div style={sectionLabel()}>
                    Domain command
                  </div>
                  <h2 style={{ margin: "4px 0 0", fontSize: 22, lineHeight: 1.08 }}>
                    {operatingStateCopy.heading}
                  </h2>
                  <div style={{ ...helperText(), marginTop: 6, fontSize: 13, lineHeight: 1.42 }}>
                    {domainOperational
                      ? "Follow the guided setup path. Open more tools only when a specific governance area is needed."
                      : "Follow the guided setup path. Open more tools only when a specific setup area is needed."}
                  </div>
                </div>
              </div>
              <div
                data-debug-id="community-domain-dashboard.governance-gateway"
                style={{ display: "grid", gap: 10 }}
              >
                <div
                  data-debug-id="community-domain-dashboard.guided-setup-path"
                  style={{
                    ...softCard(),
                    display: "grid",
                    gap: 12,
                    borderColor: guidedCurrentStepBlocked
                      ? "rgba(146,94,8,0.28)"
                      : "rgba(12,79,168,0.20)",
                    background: guidedCurrentStepBlocked
                      ? "linear-gradient(180deg, rgba(255,251,235,0.98) 0%, rgba(255,247,237,0.96) 100%)"
                      : "linear-gradient(180deg, rgba(247,251,255,0.99) 0%, rgba(235,244,255,0.96) 100%)",
                  }}
                >
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "minmax(0, 1fr) auto",
                      gap: 10,
                      alignItems: "center",
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={sectionLabel()}>Guided setup</div>
                      <h3 style={{ margin: "4px 0 0", fontSize: 20, lineHeight: 1.12 }}>
                        Step {guidedCurrentStep.number}: {guidedCurrentStep.title}
                      </h3>
                    </div>
                    <div style={statusBadge(guidedProgressText)}>{guidedProgressText}</div>
                  </div>

                  <div style={{ ...helperText(), fontSize: 13, lineHeight: 1.42 }}>
                    Finish the current step first. GSN then opens the next step and explains what is missing when the order is wrong.
                  </div>
                  <StableButton
                    type="button"
                    kind="primary"
                    fullWidth
                    stableHeight={48}
                    debugId="community-domain-dashboard.guided-setup.next"
                    onClick={() => runGuidedSetupStep(guidedCurrentStep)}
                    style={{ justifyContent: "center", fontSize: 14, textTransform: "none" }}
                  >
                    {guidedCurrentStepBlocked ? "Fix current step" : guidedCurrentStep.actionLabel}
                  </StableButton>


                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 118px), 1fr))",
                      gap: 8,
                    }}
                  >
                    {guidedSetupSteps.map((step) => {
                      const current = step.number === guidedCurrentStep.number;
                      const blocked = current && Boolean(step.blocker);
                      const stateLabel = step.done ? "Done" : blocked ? "Fix first" : current ? "Do now" : "Next";
                      return (
                        <div
                          key={step.number}
                          data-debug-id={`community-domain-dashboard.guided-setup.step.${step.number}`}
                          style={{
                            borderRadius: 14,
                            border: current
                              ? "1px solid rgba(12,79,168,0.28)"
                              : "1px solid rgba(9,27,46,0.10)",
                            background: step.done
                              ? "rgba(22,101,52,0.08)"
                              : current
                              ? "rgba(12,79,168,0.08)"
                              : "rgba(255,255,255,0.74)",
                            padding: "9px 10px",
                            minWidth: 0,
                            boxSizing: "border-box",
                            display: "grid",
                            gap: 3,
                          }}
                        >
                          <span style={{ ...sectionLabel(), fontSize: 10 }}>Step {step.number}</span>
                          <strong style={{ fontSize: 13.5, lineHeight: 1.18 }}>{step.shortTitle}</strong>
                          <span
                            style={{
                              color: step.done ? "#166534" : blocked ? "#925E08" : "#4F647A",
                              fontSize: 12,
                              fontWeight: 900,
                            }}
                          >
                            {stateLabel}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <StableButton
                  type="button"
                  kind="secondary"
                  fullWidth
                  stableHeight={44}
                  debugId="community-domain-dashboard.institution-gateway"
                  aria-expanded={domainCommandMenuOpen}
                  aria-controls="community-domain-governance-folders"
                  onClick={() => {
                    setDomainCommandMenuOpen((current) => {
                      const next = !current;
                      if (!next) {
                        setActiveDomainCommandGroup(null);
                        setCommandGuidanceOpen(false);
                      }
                      return next;
                    });
                  }}
                  style={{ justifyContent: "center", fontSize: 14, textTransform: "none" }}
                >
                  {domainCommandMenuOpen ? "Close more setup tools" : "More setup tools"}
                </StableButton>

                {domainCommandMenuOpen ? (
                  <div
                    id="community-domain-governance-folders"
                    data-debug-id="community-domain-dashboard.domain-lane-board"
                    style={{ display: "grid", gap: 10 }}
                  >
                    {!activeDomainCommandGroupOption ? (
                      <>
                        <div
                          data-debug-id="community-domain-dashboard.command-drawer-current-step"
                          style={{ ...softCard(), display: "grid", gap: 10 }}
                        >
                          <div
                            style={{
                              display: "grid",
                              gridTemplateColumns: "minmax(0, 1fr) auto",
                              gap: 10,
                              alignItems: "center",
                            }}
                          >
                            <div style={{ minWidth: 0 }}>
                              <div style={sectionLabel()}>Use this first</div>
                              <h3 style={{ margin: "4px 0 0", fontSize: 18, lineHeight: 1.14 }}>
                                Step {guidedCurrentStep.number}: {guidedCurrentStep.title}
                              </h3>
                              <div style={{ ...helperText(), marginTop: 5, fontSize: 13, lineHeight: 1.38 }}>
                                Open a stage below only to correct a saved detail or handle a specific admin task.
                              </div>
                            </div>
                            <div style={statusBadge(guidedProgressText)}>{guidedProgressText}</div>
                          </div>
                          <StableButton
                            type="button"
                            kind="primary"
                            fullWidth
                            stableHeight={44}
                            debugId="community-domain-dashboard.command-drawer-current-step-action"
                            onClick={() => runGuidedSetupStep(guidedCurrentStep)}
                            style={{ justifyContent: "center", fontSize: 13, textTransform: "none" }}
                          >
                            {guidedCurrentStepBlocked ? "Fix current step" : guidedCurrentStep.actionLabel}
                          </StableButton>
                        </div>
                        <div
                          data-debug-id="community-domain-dashboard.governance-stage-board"
                          style={commandLaneGrid()}
                        >
                          {domainCommandGroups.map((group, index) => (
                            <StableButton
                              key={group.key}
                              type="button"
                              kind="secondary"
                              fullWidth
                              stableHeight={58}
                              title={group.note}
                              debugId={`community-domain-dashboard.command-stage.${group.key}`}
                              onClick={() => openDomainCommandGroup(group.key)}
                              style={{
                                justifyContent: "flex-start",
                                textAlign: "left",
                                fontSize: 14,
                                textTransform: "none",
                                whiteSpace: "normal",
                                lineHeight: 1.18,
                              }}
                            >
                              {index + 1}. {group.label}
                            </StableButton>
                          ))}
                        </div>
                      </>
                    ) : (
                      <div
                        data-debug-id={`community-domain-dashboard.command-stage-panel.${activeDomainCommandGroupOption.key}`}
                        style={{ ...softCard(), display: "grid", gap: 10 }}
                      >
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "minmax(0, 1fr) auto",
                            gap: 10,
                            alignItems: "center",
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div style={sectionLabel()}>Governance stage</div>
                            <h3 style={{ margin: "4px 0 0", fontSize: 20, lineHeight: 1.12 }}>
                              {activeDomainCommandGroupOption.label}
                            </h3>
                            <div style={{ ...helperText(), marginTop: 5, fontSize: 13, lineHeight: 1.38 }}>
                              {activeDomainCommandGroupOption.note}
                            </div>
                          </div>
                          <div style={statusBadge(`${domainCommandGroups.findIndex((group) => group.key === activeDomainCommandGroupOption.key) + 1}/4`)}>
                            {domainCommandGroups.findIndex((group) => group.key === activeDomainCommandGroupOption.key) + 1}/4
                          </div>
                        </div>

                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 154px), 1fr))",
                            gap: 8,
                          }}
                        >
                          {domainCommandActions.map((action, index) => (
                            <StableButton
                              key={action.key}
                              type="button"
                              kind={action.disabled ? "secondary" : index === 0 ? "primary" : "secondary"}
                              fullWidth
                              stableHeight={58}
                              title={action.disabled ? cleanText(action.disabledReason, action.note) : action.note}
                              debugId={`community-domain-dashboard.command-action.${activeDomainCommandGroupOption.key}.${action.key}`}
                              aria-disabled={action.disabled ? "true" : undefined}
                              onClick={() => {
                                if (action.disabled) {
                                  setMessage(
                                    cleanText(
                                      action.disabledReason,
                                      "This action is blocked. Finish the current guided setup step or ask the owner/admin to authorise it."
                                    )
                                  );
                                  setCommandGuidanceOpen(true);
                                  return;
                                }
                                void action.run();
                              }}
                              style={{
                                justifyContent: "flex-start",
                                textAlign: "left",
                                fontSize: 13,
                                textTransform: "none",
                                whiteSpace: "normal",
                                lineHeight: 1.16,
                                opacity: action.disabled ? 0.72 : 1,
                              }}
                            >
                              {index + 1}. {action.label}
                            </StableButton>
                          ))}
                        </div>

                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 132px), 1fr))",
                            gap: 8,
                          }}
                        >
                          <StableButton
                            type="button"
                            kind="secondary"
                            fullWidth
                            stableHeight={42}
                            debugId="community-domain-dashboard.command-stage.back"
                            onClick={() => {
                              setActiveDomainCommandGroup(null);
                              setCommandGuidanceOpen(false);
                            }}
                          >
                            Back to stages
                          </StableButton>
                          <StableButton
                            type="button"
                            kind="secondary"
                            fullWidth
                            stableHeight={42}
                            debugId="community-domain-dashboard.command-stage.save-checkpoint"
                            disabled={setupEditingLocked}
                            onClick={saveDomainCommandCheckpoint}
                          >
                            Save checkpoint
                          </StableButton>
                          <StableButton
                            type="button"
                            kind="secondary"
                            fullWidth
                            stableHeight={42}
                            debugId="community-domain-dashboard.command-guidance-toggle"
                            aria-expanded={commandGuidanceOpen}
                            aria-controls="community-domain-command-guidance"
                            onClick={() => setCommandGuidanceOpen((current) => !current)}
                          >
                            {commandGuidanceOpen ? "Close guidance" : "Open guidance"}
                          </StableButton>
                        </div>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
              {commandGuidanceOpen ? (
                <div
                  id="community-domain-command-guidance"
                  data-debug-id="community-domain-dashboard.command-guidance-panel"
                  style={commandGuidanceGrid()}
                >
                  <div style={commandGuidanceTile("next")}>
                    <div style={sectionLabel()}>Do first</div>
                    <div style={{ ...helperText(), fontSize: 13, lineHeight: 1.5 }}>
                      {operatingStateCopy.nextStep}
                    </div>
                  </div>
                  <div style={commandGuidanceTile("risk")}>
                    <div style={sectionLabel()}>Important rule</div>
                    <div style={{ ...helperText(), fontSize: 13, lineHeight: 1.5 }}>
                      {operatingStateCopy.risk}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </section>

          {serviceFlowPromptVisible ? (
            <section
              data-debug-id="community-domain-dashboard.service-flow-nudge"
              style={{
                ...whiteCard(),
                border: "1px solid rgba(214,170,69,0.28)",
                boxShadow:
                  "0 18px 42px rgba(7,20,36,0.08), 0 0 0 1px rgba(214,170,69,0.08)",
              }}
            >
              <div style={{ display: "grid", gap: 12 }}>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "minmax(0, 1fr) minmax(min(100%, 138px), auto)",
                    gap: 10,
                    alignItems: "start",
                  }}
                >
                  <div style={iconHeaderStyle()}>
                    <span style={iconFrame(46)}>
                      <GsnRealisticIcon name="qr-record" size={36} decorative />
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div style={sectionLabel()}>{serviceFlowPromptKicker}</div>
                      <h2 style={{ margin: "4px 0 0", fontSize: 22, lineHeight: 1.08 }}>
                        {serviceFlowPromptTitle}
                      </h2>
                      <div style={{ ...helperText(), marginTop: 6, fontSize: 13, lineHeight: 1.45 }}>
                        GSN can guide this church service from message to attendance, offering, response, and monthly memory.
                      </div>
                    </div>
                  </div>
                  <StableButton
                    type="button"
                    kind="secondary"
                    stableHeight={38}
                    minWidth={138}
                    debugId="community-domain-dashboard.service-flow-dismiss"
                    onClick={dismissServiceFlowGuide}
                    style={{ fontSize: 13 }}
                  >
                    Later this month
                  </StableButton>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 136px), 1fr))",
                    gap: 8,
                  }}
                >
                  {serviceFlowGuideRows.map(([step, statusLabel, note]) => (
                    <div
                      key={step}
                      data-debug-id={`community-domain-dashboard.service-flow-step.${step}`}
                      style={commandGuidanceTile(step === serviceFlowNextStep ? "next" : "risk")}
                    >
                      <div style={{ ...sectionLabel(), color: step === serviceFlowNextStep ? "#0B4C8B" : "#7A5A13" }}>
                        {statusLabel}
                      </div>
                      <div style={{ fontWeight: 950, fontSize: 14 }}>
                        {serviceFlowGuideStepTitle(step)}
                      </div>
                      <div style={{ ...helperText(), fontSize: 12.5, lineHeight: 1.35 }}>
                        {note}
                      </div>
                    </div>
                  ))}
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 150px), 1fr))",
                    gap: 8,
                  }}
                >
                  <StableButton
                    type="button"
                    kind="primary"
                    fullWidth
                    stableHeight={44}
                    debugId="community-domain-dashboard.service-flow-next"
                    onClick={() => runServiceFlowGuideStep(serviceFlowNextStep)}
                  >
                    {serviceFlowGuideActionLabel(serviceFlowNextStep)}
                  </StableButton>
                  <StableButton
                    type="button"
                    kind="secondary"
                    fullWidth
                    stableHeight={44}
                    debugId="community-domain-dashboard.service-flow-toggle"
                    aria-expanded={serviceFlowGuideOpen}
                    aria-controls="community-domain-service-flow-guide"
                    onClick={() => setServiceFlowGuideOpen((current) => !current)}
                  >
                    {serviceFlowGuideOpen ? "Close guide" : "Open guide"}
                  </StableButton>
                  <StableButton
                    type="button"
                    kind="secondary"
                    fullWidth
                    stableHeight={44}
                    debugId="community-domain-dashboard.service-flow-summary"
                    onClick={openServiceFlowSummaryStep}
                  >
                    Month summary
                  </StableButton>
                </div>

                {serviceFlowGuideOpen ? (
                  <div
                    id="community-domain-service-flow-guide"
                    data-debug-id="community-domain-dashboard.service-flow-panel"
                    style={{ ...softCard(), display: "grid", gap: 10 }}
                  >
                    <div style={sectionLabel()}>Choose a service step</div>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 146px), 1fr))",
                        gap: 8,
                      }}
                    >
                      {serviceFlowGuideRows.map(([step]) => (
                        <StableButton
                          key={step}
                          type="button"
                          kind={step === serviceFlowNextStep ? "primary" : "secondary"}
                          stableHeight={42}
                          debugId={`community-domain-dashboard.service-flow-open.${step}`}
                          onClick={() => runServiceFlowGuideStep(step)}
                          style={{ justifyContent: "center", fontSize: 13, textTransform: "none" }}
                        >
                          {serviceFlowGuideActionLabel(step)}
                        </StableButton>
                      ))}
                    </div>
                    <div style={{ ...helperText(), fontSize: 12.5, lineHeight: 1.45 }}>
                      This is operational guidance only. It does not judge doctrine, prove attendance, confirm offering payment, or expose private pastoral notes.
                    </div>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}

          {message ? (
            <section style={whiteCard()}>
              <div style={sectionLabel()}>Result</div>
              <div style={{ ...helperText(), marginTop: 8 }}>{message}</div>
            </section>
          ) : null}

          {showAdvancedTools && activeLane === "settings" && setupWorkspaceOpen ? (
            <Suspense
              fallback={
                <section style={whiteCard()}>
                  <div style={sectionLabel()}>Setup work</div>
                  <div style={{ ...helperText(), marginTop: 8 }}>
                    Loading setup work...
                  </div>
                </section>
              }
            >
              <CommunityDomainSetupOverviewPanel
                data={{
                  activeSetupNoticeTask,
                  activeSetupOverviewTask,
                  compactStatus,
                  counts,
                  domainNoticeFeatureMode,
                  domainNotices,
                  domainNoticesLoading,
                  domainOperational,
                  helperText,
                  iconFrame,
                  iconHeaderStyle,
                  isAdmin,
                  isBaseReadinessLoading,
                  setupIntention: [
                    cleanText(setupDraft.public_profile),
                    cleanText(setupDraft.governance_note),
                    cleanText(setupDraft.services_note),
                  ]
                    .filter(Boolean)
                    .join(" "),
                  selectedSettings: activeDomainPermissionFacts,
                  mainActionCopy,
                  mainActionLaneLabel,
                  moduleCount: moduleKeys.length,
                  officialBoardActionsStyle,
                  officialBoardHeaderStyle,
                  onOpenMainAction: () => {
                    focusWorkSurfaceAfterOpenRef.current = true;
                    setActiveLane(mainActionLaneKey);
                    if (domainOperational) {
                      setSetupWorkspaceOpen(false);
                      setShowAdvancedTools(true);
                      setSetupJourneyMode("setup");
                      setOperatingAreaPickerOpen(false);
                    } else {
                      setSetupWorkspaceOpen(true);
                      setShowAdvancedTools(false);
                    }
                    setCommandGuidanceOpen(false);
                    setWorkSurfaceNotesOpen(false);
                    setOperatingSummaryNotesOpen(false);
                    setServicePacketChooserOpen(false);
                    setStructurePacketChooserOpen(false);
                    setMemberPacketChooserOpen(false);
                    setGovernanceTaskChooserOpen(false);
                    setRealLifeRecordTypeChooserOpen(false);
                  },
                  onOpenNoticeModal: () => setDomainNoticeModalOpen(true),
                  primaryActionFallbackNote,
                  sectionLabel,
                  setActiveSetupNoticeTask,
                  setActiveSetupOverviewTask,
                  setSetupNoticeTaskChooserOpen,
                  setSetupOverviewGroupChooserOpen,
                  setSetupOverviewTaskChooserOpen,
                  setupNoticeTaskChooserOpen,
                  setupOverviewGroupChooserOpen,
                  setupOverviewTaskChooserOpen,
                  setupPlan,
                  setupReadiness,
                  softCard,
                  status,
                  statusBadge,
                  template,
                  whiteCard,
                }}
              />
            </Suspense>
          ) : null}
          {showDomainWorkSurface ? (
          <section
            ref={workSurfaceRef}
            data-testid="community-domain-dashboard.work-surface"
            style={{
              display: "grid",
              gridTemplateColumns: showAdvancedTools && operatingAreaPickerOpen
                ? "repeat(auto-fit, minmax(min(100%, 320px), 1fr))"
                : "minmax(0, 1fr)",
              gap: 12,
              alignItems: "start",
            }}
          >
            {showAdvancedTools && operatingAreaPickerOpen ? (
              <Suspense
                fallback={
                  <div style={whiteCard()}>
                    <div style={{ display: "grid", gap: 10 }}>
                      <div style={sectionLabel()}>Operating areas</div>
                      <div style={helperText()}>
                        Loading Community Domain operating areas...
                      </div>
                    </div>
                  </div>
                }
              >
                <CommunityDomainLaneSelectorPanel
                  lanes={lanes}
                  activeLane={activeLane}
                  onSelectLane={(laneKey) => {
                    setActiveLane(laneKey);
                    setOperatingAreaPickerOpen(false);
                    setWorkSurfaceNotesOpen(false);
                    setOperatingSummaryNotesOpen(false);
                    setServicePacketChooserOpen(false);
                    setStructurePacketChooserOpen(false);
                    setMemberPacketChooserOpen(false);
                    setGovernanceTaskChooserOpen(false);
                    setBillingTaskChooserOpen(false);
                    setBillingPaymentGroupChooserOpen(false);
                    setBillingPaymentStepChooserOpen(false);
                    setBillingAccountTaskChooserOpen(false);
                    setRealLifeRecordTypeChooserOpen(false);
                  }}
                />
              </Suspense>
            ) : null}

            <div style={whiteCard()}>
              <div style={{ display: "grid", gap: 12 }}>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
                    gap: 12,
                    alignItems: "start",
                  }}
                >
                  <div style={iconHeaderStyle()}>
                    <span style={iconFrame(54)}>
                      <GsnRealisticIcon
                        name={
                          setupJourneyMode === "edit"
                            ? "identity-card"
                            : "records-folder"
                        }
                        size={42}
                        decorative
                      />
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div style={sectionLabel()}>
                        {showAdvancedTools
                          ? domainOperational
                            ? "Live area"
                            : "Opened area"
                          : setupJourneyMode === "edit"
                          ? "Setup workbench"
                          : domainOperational
                          ? "Live domain actions"
                          : "Setup workbench"}
                      </div>
                      <h2 style={{ margin: 0, fontSize: 26, lineHeight: 1.1 }}>
                        {setupJourneyMode === "edit" && activeLane === "settings"
                          ? "Edit Community Domain"
                          : !showAdvancedTools &&
                            activeLane === "settings" &&
                            !domainOperational
                          ? "Create Community Domain"
                          : laneDisplayLabel(selectedLane, "Community Domain area")}
                      </h2>
                    </div>
                  </div>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fit, minmax(min(100%, 130px), 1fr))",
                      gap: 8,
                    }}
                  >
                    <StableButton
                      type="button"
                      kind="secondary"
                      fullWidth
                      stableHeight={44}
                      debugId="community-domain-dashboard.work-surface.back-to-command"
                      onClick={returnToDomainCommand}
                    >
                      Back to command
                    </StableButton>
                    {showAdvancedTools ? (
                      <StableButton
                        type="button"
                        kind={operatingAreaPickerOpen ? "secondary" : "primary"}
                        fullWidth
                        stableHeight={44}
                        debugId="community-domain-dashboard.operating-area-picker-toggle"
                        onClick={() =>
                          setOperatingAreaPickerOpen((current) => !current)
                        }
                      >
                        {operatingAreaPickerOpen ? "Hide areas" : "Change area"}
                      </StableButton>
                    ) : null}
                  </div>
                </div>
                {showAdvancedTools ? (
                  <div style={{ display: "grid", gap: 8 }}>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns:
                          "minmax(0, 1fr) minmax(min(100%, 118px), auto)",
                        gap: 8,
                        alignItems: "center",
                      }}
                    >
                      <div style={helperText()}>
                        Current state:{" "}
                        <strong style={{ textTransform: "capitalize" }}>
                          {compactStatus(selectedLane?.status)}
                        </strong>
                        . Count: <strong>{countValue(selectedLane?.count)}</strong>.
                      </div>
                      <StableButton
                        type="button"
                        kind="secondary"
                        stableHeight={38}
                        minWidth={118}
                        debugId="community-domain-dashboard.work-surface.notes-toggle"
                        aria-expanded={workSurfaceNotesOpen}
                        aria-controls="community-domain-work-surface-notes"
                        onClick={() => setWorkSurfaceNotesOpen((current) => !current)}
                        style={{ fontSize: 13 }}
                      >
                        {workSurfaceNotesOpen ? "Close notes" : "Open notes"}
                      </StableButton>
                    </div>
                    {workSurfaceNotesOpen ? (
                      <div
                        id="community-domain-work-surface-notes"
                        data-debug-id="community-domain-dashboard.work-surface.notes-panel"
                        style={{ ...helperText(), fontSize: 12.5 }}
                      >
                        Rule:{" "}
                        {domainOperational
                          ? "Operating view only. It does not verify ownership, confirm new payments, grant paid features, or expose private records."
                          : "Setup view only. It does not confirm payment, activate the domain, verify ownership, or expose private records."}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {isActiveLaneReadinessLoading && activeLane !== "billing" ? (
                  <div style={softCard()}>
                    <div style={sectionLabel()}>Loading setup intelligence</div>
                    <div style={{ ...helperText(), marginTop: 7 }}>
                      GSN is loading the maps, readiness checks, and area
                      details for this Community Domain. The primary dashboard is
                      already available; write actions remain separate and permission
                      checked.
                    </div>
                  </div>
                ) : null}

                {!isActiveLaneReadinessLoading && showActiveDomainSettingsSummary ? (
                  <Suspense
                    fallback={
                      <div style={{ ...softCard(), ...helperText() }}>
                        Loading operating summary...
                      </div>
                    }
                  >
                    <CommunityDomainOperatingSummaryPanel
                      data={{
                        activeDomainPermissionFacts,
                        activeOperatingSummaryTask,
                        compactStatus,
                        featurePolicySourceLabel,
                        helperText,
                        onEditSetupDetails: () => openSetupJourney("edit"),
                        onOpenLiveLane: () => {
                          focusWorkSurfaceAfterOpenRef.current = true;
                          setShowAdvancedTools(true);
                          setOperatingAreaPickerOpen(false);
                          setSetupWorkspaceOpen(false);
                          setActiveLane(operationalLaneKey);
                          setSetupJourneyMode("setup");
                          setCommandGuidanceOpen(false);
                          setWorkSurfaceNotesOpen(false);
                          setOperatingSummaryNotesOpen(false);
                          setServicePacketChooserOpen(false);
                          setStructurePacketChooserOpen(false);
                          setMemberPacketChooserOpen(false);
                          setGovernanceTaskChooserOpen(false);
                          setRealLifeRecordTypeChooserOpen(false);
                        },
                        operatingSummaryGroupChooserOpen,
                        operatingSummaryNotesOpen,
                        operatingSummaryTaskChooserOpen,
                        operationalLaneLabel,
                        packageCapacityFacts,
                        packageTariffBoundaryText,
                        sectionLabel,
                        setActiveOperatingSummaryTask,
                        setOperatingSummaryGroupChooserOpen,
                        setOperatingSummaryNotesOpen,
                        setOperatingSummaryTaskChooserOpen,
                        softCard,
                        status,
                        statusBadge,
                      }}
                    />
                  </Suspense>
                ) : null}
                {!isActiveLaneReadinessLoading &&
                activeLane === "settings" &&
                !showActiveDomainSettingsSummary ? (
                  <div style={{ ...softCard(), display: "grid", gap: 12 }}>
                    <div style={sectionLabel()}>
                      Step {setupStepIndex + 1} of {SETUP_STEP_OPTIONS.length}
                    </div>
                    <h3 style={{ margin: 0, fontSize: 22, lineHeight: 1.15 }}>
                      {activeSetupStepDisplay.label}
                    </h3>
                    <div style={{ ...helperText(), fontSize: 14 }}>
                      {setupJourneyMode === "edit"
                        ? "Correct saved details only after owner/admin or setup-editor authority is clear."
                        : activeSetupStepDisplay.note}
                    </div>
                    <div
                      style={statusBadge(
                        setupIdentityCategoryReady
                          ? `Package: ${activeSetupTemplateOption.label}`
                          : "Choose category first"
                      )}
                    >
                      {setupIdentityCategoryReady
                        ? `This setup is using the ${activeSetupTemplateOption.label} package.`
                        : "Choose School, Church, Charity / NGO, Association, or Other in Identity."}
                    </div>
                    {showSetupAccessCard ? (
                      <div style={{ display: "grid", gap: 8 }}>
                        <div
                          data-debug-id="community-domain-dashboard.setup-workbench-recommendation"
                          style={statusBadge("Recommended: Setup step")}
                        >
                          Recommended: Continue the setup step first.
                        </div>
                        <div style={{ ...helperText(), fontSize: 13 }}>
                          Open Access only when editing is locked or a trusted
                          setup editor must be authorised.
                        </div>
                        <div style={{ ...helperText(), fontSize: 13 }}>
                          Current setup view:{" "}
                          <strong>{activeSetupWorkbenchTaskOption.label}</strong>.{" "}
                          {activeSetupWorkbenchTaskOption.note}
                        </div>
                        <StableButton
                          type="button"
                          kind="secondary"
                          fullWidth
                          stableHeight={42}
                          debugId="community-domain-dashboard.setup-workbench-toggle"
                          aria-expanded={setupWorkbenchChooserOpen}
                          aria-controls="community-domain-setup-workbench-views"
                          onClick={() =>
                            setSetupWorkbenchChooserOpen((current) => !current)
                          }
                          style={{ justifyContent: "center", fontSize: 13 }}
                        >
                          {setupWorkbenchChooserOpen
                            ? "Close setup views"
                            : "Change setup view"}
                        </StableButton>
                        {setupWorkbenchChooserOpen ? (
                          <div
                            id="community-domain-setup-workbench-views"
                            data-debug-id="community-domain-dashboard.setup-workbench-panel"
                            style={{
                              display: "grid",
                              gridTemplateColumns:
                                "repeat(auto-fit, minmax(min(100%, 145px), 1fr))",
                              gap: 8,
                            }}
                          >
                            {SETUP_WORKBENCH_TASK_OPTIONS.map((task) => (
                              <StableButton
                                key={task.key}
                                type="button"
                                kind={
                                  activeSetupWorkbenchTask === task.key
                                    ? "primary"
                                    : "secondary"
                                }
                                stableHeight={46}
                                debugId={`community-domain-dashboard.setup-workbench.${task.key}`}
                                onClick={() => {
                                  setActiveSetupWorkbenchTask(task.key);
                                  setSetupWorkbenchChooserOpen(false);
                                  setSetupAccessTaskChooserOpen(false);
                                  setSetupEditGroupChooserOpen(false);
                                  setSetupEditStepChooserOpen(false);
                                  setSetupEvidenceListOpen(false);
                                  setSetupFeaturePolicyRuleChooserOpen(false);
                                  setSetupFeaturePolicyNotesOpen(false);
                                  setSetupSpotlightSlotsOpen(false);
                                  if (task.key === "access") {
                                    setActiveSetupAccessTask("summary");
                                  }
                                }}
                              >
                                {task.label}
                              </StableButton>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    {showSetupAccessCard &&
                    activeSetupWorkbenchTask === "access" ? (
                      <div style={{ ...softCard(), display: "grid", gap: 8 }}>
                        <div style={iconHeaderStyle()}>
                          <span style={iconFrame(46)}>
                            <GsnRealisticIcon name="trust-shield" size={35} decorative />
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <div style={sectionLabel()}>Setup access</div>
                            <div style={{ ...statusBadge(setupAccessLabel), marginTop: 6 }}>
                              {setupAccessLabel}
                            </div>
                          </div>
                        </div>
                        <div style={{ ...helperText(), fontSize: 13 }}>
                          {setupEditingLocked
                            ? "Ask the owner/admin to authorise setup editing. Members cannot change this setup by themselves."
                            : isAdmin
                            ? "You hold final owner/admin authority. You can authorise or remove one trusted setup editor."
                            : "You can edit setup, profile, and setup evidence only. Owner/admin authority remains above this role."}
                        </div>
                        <div
                          data-debug-id="community-domain-dashboard.setup-access-recommendation"
                          style={{ ...helperText(), fontSize: 13 }}
                        >
                          Recommended: Review Summary before changing setup editor authority.
                        </div>
                        <div style={{ ...helperText(), fontSize: 13 }}>
                          Current access view:{" "}
                          <strong>{activeSetupAccessTaskOption.label}</strong>.{" "}
                          {activeSetupAccessTaskOption.note}
                        </div>
                        <StableButton
                          type="button"
                          kind="secondary"
                          fullWidth
                          stableHeight={42}
                          debugId="community-domain-dashboard.setup-access-toggle"
                          aria-expanded={setupAccessTaskChooserOpen}
                          aria-controls="community-domain-setup-access-packets"
                          onClick={() =>
                            setSetupAccessTaskChooserOpen((current) => !current)
                          }
                          style={{ justifyContent: "center", fontSize: 13 }}
                        >
                          {setupAccessTaskChooserOpen
                            ? "Close access views"
                            : "Change access view"}
                        </StableButton>
                        {setupAccessTaskChooserOpen ? (
                          <div
                            id="community-domain-setup-access-packets"
                            data-debug-id="community-domain-dashboard.setup-access-panel"
                            style={{
                              display: "grid",
                              gridTemplateColumns:
                                "repeat(auto-fit, minmax(min(100%, 145px), 1fr))",
                              gap: 8,
                            }}
                          >
                            {SETUP_ACCESS_TASK_OPTIONS.map((task) => {
                              const selected = task.key === activeSetupAccessTask;
                              return (
                                <StableButton
                                  key={task.key}
                                  type="button"
                                  kind={selected ? "primary" : "secondary"}
                                  stableHeight={46}
                                  debugId={`community-domain-dashboard.setup-access.${task.key}`}
                                  onClick={() => {
                                    setActiveSetupAccessTask(task.key);
                                    setSetupAccessTaskChooserOpen(false);
                                  }}
                                >
                                  {task.label}
                                </StableButton>
                              );
                            })}
                          </div>
                        ) : null}
                        {activeSetupAccessTask === "summary" ? (
                          <div style={statusBadge(setupAccessLabel)}>
                            {setupEditingLocked
                              ? "Setup changes need owner/admin approval."
                              : isAdmin
                              ? "Owner/admin can keep editing and delegate one setup editor."
                              : "Setup editor can update setup details, not owner authority."}
                          </div>
                        ) : null}
                        {activeSetupAccessTask === "authority" && isAdmin ? (
                          <div style={{ display: "grid", gap: 8 }}>
                            <div style={sectionLabel()}>Authorise setup editor</div>
                            <div style={{ ...helperText(), fontSize: 13 }}>
                              Appoint a trusted GSN user by email, phone, GSN ID, or
                              user id. This grants limited setup editing only, and the
                              owner/admin can revoke or replace it.
                            </div>
                            <input
                              value={setupEditorSubject}
                              disabled={busySetupEditorDelegate}
                              onChange={(event) => setSetupEditorSubject(event.target.value)}
                              placeholder="editor@example.com, +447..., GMFN-U-..."
                              style={billingInputStyle()}
                            />
                            <textarea
                              value={setupEditorNote}
                              disabled={busySetupEditorDelegate}
                              onChange={(event) => setSetupEditorNote(event.target.value)}
                              placeholder="Optional note: who authorised this delegation."
                              style={{
                                ...billingInputStyle(),
                                minHeight: 78,
                                padding: 12,
                                resize: "vertical",
                              }}
                            />
                            <div
                              style={{
                                display: "grid",
                                gridTemplateColumns:
                                  "repeat(auto-fit, minmax(min(100%, 150px), 1fr))",
                                gap: 8,
                              }}
                            >
                              <StableButton
                                type="button"
                                kind="primary"
                                debugId="community-domain-dashboard.setup-editor-appoint"
                                disabled={busySetupEditorDelegate}
                                onClick={() => {
                                  void delegateSetupEditor("appoint");
                                }}
                              >
                                {busySetupEditorDelegate ? "Updating..." : "Authorise editor"}
                              </StableButton>
                              <StableButton
                                type="button"
                                kind="secondary"
                                debugId="community-domain-dashboard.setup-editor-revoke"
                                disabled={busySetupEditorDelegate}
                                onClick={() => {
                                  void delegateSetupEditor("revoke");
                                }}
                              >
                                Remove editor
                              </StableButton>
                            </div>
                            {setupEditorMembership ? (
                              <div style={statusBadge("authority recorded")}>
                                {cleanText(
                                  setupEditorMembership.user_display_name ||
                                    setupEditorMembership.user_email,
                                  "Editor"
                                )}
                                : {compactStatus(setupEditorMembership.role)}
                              </div>
                            ) : null}
                          </div>
                        ) : null}
                        {activeSetupAccessTask === "authority" &&
                        !isAdmin &&
                        setupEditingLocked ? (
                          <div style={{ display: "grid", gap: 8 }}>
                            <div style={sectionLabel()}>Request editing access</div>
                            <div style={{ ...helperText(), fontSize: 13 }}>
                              Enter your GSN email, phone, GSN ID, or user id. GSN will
                              record a request for the owner/admin to approve and apply.
                            </div>
                            <input
                              value={setupEditorSubject}
                              disabled={busySetupEditorDelegate}
                              onChange={(event) => setSetupEditorSubject(event.target.value)}
                              placeholder="your email, phone, GMFN-U-..., or user id"
                              style={billingInputStyle()}
                            />
                            <textarea
                              value={setupEditorNote}
                              disabled={busySetupEditorDelegate}
                              onChange={(event) => setSetupEditorNote(event.target.value)}
                              placeholder="Optional note: why you need setup access."
                              style={{
                                ...billingInputStyle(),
                                minHeight: 78,
                                padding: 12,
                                resize: "vertical",
                              }}
                            />
                            <StableButton
                              type="button"
                              kind="primary"
                              debugId="community-domain-dashboard.setup-editor-request"
                              disabled={busySetupEditorDelegate}
                              onClick={() => {
                                void delegateSetupEditor("request");
                              }}
                            >
                              {busySetupEditorDelegate
                                ? "Sending..."
                                : "Ask owner to authorise editing"}
                            </StableButton>
                            {setupEditorActionReview ? (
                              <div style={statusBadge("request sent")}>
                                Request: {compactStatus(setupEditorActionReview.status)}
                              </div>
                            ) : null}
                          </div>
                        ) : null}
                        {activeSetupAccessTask === "authority" &&
                        !isAdmin &&
                        !setupEditingLocked ? (
                          <div style={softCard()}>
                            <div style={{ fontWeight: 950 }}>Limited editor access.</div>
                            <div style={{ ...helperText(), marginTop: 6, fontSize: 13 }}>
                              You already have setup-editor access. Owner/admin
                              authority, billing activation, paid features, and
                              final verification stay outside this role.
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    {(!showSetupAccessCard ||
                      activeSetupWorkbenchTask === "step") ? (
                      <>
                    {activeSetupStep === "identity" ? (
                      <div style={{ display: "grid", gap: 12 }}>
                        <div
                          style={{ ...softCard(), display: "grid", gap: 10 }}
                          data-gsn-debug-id="community-domain-dashboard.setup-identity-self-service-path"
                        >
                          <div style={iconHeaderStyle()}>
                            <span style={iconFrame(46)}>
                              <GsnRealisticIcon name="records-folder" size={35} decorative />
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div style={sectionLabel()}>Setup path</div>
                              <div style={helperText()}>
                                First confirm the signed-in GSN identity, then check and save the domain name, choose one package, and finish the public profile.
                              </div>
                            </div>
                          </div>
                          <div
                            style={{
                              display: "grid",
                              gridTemplateColumns:
                                "repeat(auto-fit, minmax(min(100%, 150px), 1fr))",
                              gap: 8,
                            }}
                          >
                            {[
                              ["1", "GSN identity", setupResponsibleIdentityReady ? "ready" : "open profile"],
                              ["2", "Domain name", setupIdentityNameReady ? "available" : "check next"],
                              ["3", "Category", setupIdentityCategoryReady ? "selected" : "choose next"],
                              ["4", "Profile", setupIdentityProfileReady ? "ready" : "write short note"],
                            ].map(([number, label, status]) => (
                              <div key={label} style={{ ...softCard(), padding: 12 }}>
                                <div style={{ fontSize: 12, fontWeight: 950, color: "#8A6A16" }}>
                                  Step {number}
                                </div>
                                <div style={{ marginTop: 4, fontWeight: 950, color: "#07172C" }}>
                                  {label}
                                </div>
                                <div style={{ marginTop: 6, ...statusBadge(status) }}>{status}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                        <div
                          style={{ ...softCard(), display: "grid", gap: 10 }}
                          data-gsn-debug-id="community-domain-dashboard.setup-responsible-identity"
                        >
                          <div style={iconHeaderStyle()}>
                            <span style={iconFrame(46)}>
                              <GsnRealisticIcon name="identity-card" size={35} decorative />
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div style={sectionLabel()}>Responsible GSN identity</div>
                              <div style={helperText()}>
                                The domain must be attached to a signed-in GSN person before the institution package is prepared.
                              </div>
                            </div>
                          </div>
                          <div style={statusBadge(setupResponsibleIdentityReady ? "GSN identity ready" : "personal page needed")}>
                            {setupResponsibleIdentityReady
                              ? `Signed-in GSN user: ${setupResponsibleUserId}`
                              : "Open My GSN Identity and complete the personal page first."}
                          </div>
                          <StableButton
                            type="button"
                            kind="secondary"
                            fullWidth
                            stableHeight={42}
                            debugId="community-domain-dashboard.setup-open-personal-page"
                            onClick={() => navigate(APP_ROUTES.PROFILE)}
                            style={{ justifyContent: "center", fontSize: 13 }}
                          >
                            Open My GSN Identity
                          </StableButton>
                        </div>
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns:
                              "repeat(auto-fit, minmax(min(100%, 180px), 1fr))",
                            gap: 10,
                          }}
                        >
                          <label style={{ display: "grid", gap: 6 }}>
                            <span style={sectionLabel()}>Community name</span>
                            <input
                              value={setupDraft.display_name}
                              disabled={setupEditingLocked}
                              onChange={(event) =>
                                updateSetupDraftField("display_name", event.target.value)
                              }
                              placeholder="Pillar of Hope"
                              style={billingInputStyle()}
                            />
                          </label>
                          <label style={{ display: "grid", gap: 6 }}>
                            <span style={sectionLabel()}>Domain code</span>
                            <input
                              value={setupDraft.domain_name}
                              disabled={setupEditingLocked}
                              onChange={(event) =>
                                updateSetupDraftField("domain_name", event.target.value)
                              }
                              placeholder="pillar-of-hope"
                              style={billingInputStyle()}
                            />
                          </label>
                          <label style={{ display: "grid", gap: 6 }}>
                            <span style={sectionLabel()}>Country</span>
                            <input
                              value={setupDraft.country}
                              disabled={setupEditingLocked}
                              onChange={(event) =>
                                updateSetupDraftField("country", event.target.value)
                              }
                              placeholder="United Kingdom"
                              style={billingInputStyle()}
                            />
                          </label>
                          <label style={{ display: "grid", gap: 6 }}>
                            <span style={sectionLabel()}>State / region</span>
                            <input
                              value={setupDraft.state}
                              disabled={setupEditingLocked}
                              onChange={(event) =>
                                updateSetupDraftField("state", event.target.value)
                              }
                              placeholder="Scotland / Aberdeen"
                              style={billingInputStyle()}
                            />
                          </label>
                        </div>
                        <div style={{ ...softCard(), display: "grid", gap: 10 }}>
                          <div style={iconHeaderStyle()}>
                            <span style={iconFrame(46)}>
                              <GsnRealisticIcon name="identity-card" size={35} decorative />
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div style={sectionLabel()}>Name check</div>
                              <div style={helperText()}>
                                Check the domain code before saving identity setup.
                              </div>
                            </div>
                          </div>
                          <StableButton
                            type="button"
                            kind="primary"
                            fullWidth
                            debugId="community-domain-dashboard.setup-check-domain-name"
                            disabled={setupEditingLocked || !setupResponsibleIdentityReady || busySetupDomainCheck || busyProfileSave}
                            onClick={() => {
                              void checkSetupDomainName();
                            }}
                          >
                            {busySetupDomainCheck ? "Checking..." : "Check domain name"}
                          </StableButton>
                          {setupIdentityNameReady ? (
                            <StableButton
                              type="button"
                              kind="secondary"
                              fullWidth
                              stableHeight={42}
                              debugId="community-domain-dashboard.setup-save-checked-name"
                              disabled={setupEditingLocked}
                              onClick={() => {
                                saveSetupProgress();
                              }}
                              style={{ justifyContent: "center", fontSize: 13 }}
                            >
                              Save checked name
                            </StableButton>
                          ) : null}
                          <div
                            style={statusBadge(
                              setupIdentityNameReady
                                ? "available"
                                : setupDomainNameCheck.status === "blocked"
                                ? "blocked"
                                : "waiting"
                            )}
                          >
                            {setupDomainNameCheck.message}
                          </div>
                        </div>
                        <div
                          style={{ ...softCard(), display: "grid", gap: 10 }}
                          data-gsn-debug-id="community-domain-dashboard.setup-package-gate"
                        >
                          <div style={iconHeaderStyle()}>
                            <span style={iconFrame(46)}>
                              <GsnRealisticIcon name={activeSetupTemplateOption.icon} size={35} decorative />
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div style={sectionLabel()}>Choose category package</div>
                              <div style={helperText()}>
                                GSN prepares the normal package for the selected organisation type. Use Edit package only when the default needs correction.
                              </div>
                            </div>
                          </div>
                          {!setupCategoryCanOpen ? (
                            <div style={{ display: "grid", gap: 8 }}>
                              <div style={statusBadge("finish name first")}>Finish GSN identity and name check first.</div>
                              <div style={{ ...helperText(), fontSize: 13 }}>
                                The package is locked until the responsible GSN identity is present and the domain name is available.
                              </div>
                            </div>
                          ) : setupIdentityCategoryReady && !setupPackageEditOpen ? (
                            <div style={{ display: "grid", gap: 8 }}>
                              <div style={statusBadge(activeSetupTemplateOption.label)}>
                                Selected package: {activeSetupTemplateOption.label}
                              </div>
                              <div style={{ ...helperText(), fontSize: 13 }}>
                                {activeSetupTemplateOption.note}
                              </div>
                              <StableButton
                                type="button"
                                kind="secondary"
                                fullWidth
                                stableHeight={42}
                                debugId="community-domain-dashboard.setup-template-edit-toggle"
                                disabled={setupEditingLocked}
                                onClick={() => setSetupPackageEditOpen(true)}
                                style={{ justifyContent: "center", fontSize: 13 }}
                              >
                                Edit package
                              </StableButton>
                            </div>
                          ) : (
                            <div style={{ display: "grid", gap: 10 }}>
                              <div
                                style={{
                                  display: "grid",
                                  gridTemplateColumns:
                                    "repeat(auto-fit, minmax(min(100%, 145px), 1fr))",
                                  gap: 8,
                                }}
                              >
                                {SETUP_TEMPLATE_OPTIONS.map((option, index) => {
                                  const selected =
                                    setupIdentityCategoryReady &&
                                    activeSetupTemplateOption.key === option.key;
                                  return (
                                    <div
                                      key={option.key}
                                      style={{
                                        ...softCard(),
                                        padding: 12,
                                        border: selected
                                          ? "1px solid rgba(214,170,69,0.76)"
                                          : "1px solid rgba(7,23,44,0.08)",
                                      }}
                                    >
                                      <StableButton
                                        type="button"
                                        kind={selected ? "primary" : "secondary"}
                                        stableHeight={48}
                                        fullWidth
                                        debugId={`community-domain-dashboard.setup-template-option.${option.key}`}
                                        disabled={setupEditingLocked}
                                        onClick={() => applySetupTemplateOption(option)}
                                      >
                                        {index + 1}. {option.label}
                                      </StableButton>
                                      <div style={{ ...helperText(), marginTop: 8, fontSize: 12.5 }}>
                                        {option.note}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                              {setupIdentityCategoryReady ? (
                                <StableButton
                                  type="button"
                                  kind="secondary"
                                  fullWidth
                                  stableHeight={42}
                                  debugId="community-domain-dashboard.setup-template-edit-close"
                                  onClick={() => setSetupPackageEditOpen(false)}
                                  style={{ justifyContent: "center", fontSize: 13 }}
                                >
                                  Close package editor
                                </StableButton>
                              ) : null}
                            </div>
                          )}
                        </div>
                        {activeSetupTemplateOption.key === "other" ? (
                          <div
                            style={{ ...softCard(), display: "grid", gap: 10 }}
                            data-gsn-debug-id="community-domain-dashboard.setup-template-other-manual"
                          >
                            <div style={iconHeaderStyle()}>
                              <span style={iconFrame(46)}>
                                <GsnRealisticIcon name="trust-shield" size={35} decorative />
                              </span>
                              <div style={{ minWidth: 0 }}>
                                <div style={sectionLabel()}>Describe the organisation</div>
                                <div style={helperText()}>
                                  Use this only when School, Church, Charity / NGO, and Association do not fit.
                                </div>
                              </div>
                            </div>
                            <div
                              style={{
                                display: "grid",
                                gridTemplateColumns:
                                  "repeat(auto-fit, minmax(min(100%, 180px), 1fr))",
                                gap: 10,
                              }}
                            >
                              <label style={{ display: "grid", gap: 6 }}>
                                <span style={sectionLabel()}>Type</span>
                                <input
                                  value={setupDraft.domain_type}
                                  disabled={setupEditingLocked}
                                  onChange={(event) =>
                                    updateSetupDraftField("domain_type", event.target.value)
                                  }
                                  placeholder="Describe the organisation type"
                                  style={billingInputStyle()}
                                />
                              </label>
                              <label style={{ display: "grid", gap: 6 }}>
                                <span style={sectionLabel()}>Template note</span>
                                <input
                                  value={setupDraft.template_key}
                                  disabled={setupEditingLocked}
                                  onChange={(event) =>
                                    updateSetupDraftField("template_key", event.target.value)
                                  }
                                  placeholder="Use generic association or request help"
                                  style={billingInputStyle()}
                                />
                              </label>
                            </div>
                            <StableButton
                              type="button"
                              kind="secondary"
                              stableHeight={48}
                              debugId="community-domain-dashboard.setup-template-other-help"
                              onClick={() => navigate(APP_ROUTES.HELP_DESK)}
                            >
                              Contact support
                            </StableButton>
                          </div>
                        ) : null}
                        <label style={{ display: "grid", gap: 6 }}>
                          <span style={sectionLabel()}>Public profile</span>
                          <textarea
                            value={setupDraft.public_profile}
                            disabled={setupEditingLocked}
                            onChange={(event) =>
                              updateSetupDraftField("public_profile", event.target.value)
                            }
                            placeholder={activeSetupTemplateOption.profilePlaceholder}
                            style={{
                              ...billingInputStyle(),
                              minHeight: 94,
                              padding: 12,
                              resize: "vertical",
                            }}
                          />
                        </label>
                      </div>
                    ) : null}
                    {activeSetupStep === "payment" ? (
                      <div style={{ ...softCard(), display: "grid", gap: 10 }}>
                        <div style={iconHeaderStyle()}>
                          <span style={iconFrame(46)}>
                            <GsnRealisticIcon name="finance-wallet-card" size={35} decorative />
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <div style={sectionLabel()}>Payment handoff</div>
                            <div style={helperText()}>
                              Payment lives in Billing. Generate the code there, use the
                              exact code for the bank transfer, then upload proof. The
                              domain becomes active only after finance reconciliation.
                            </div>
                          </div>
                        </div>
                        <div style={statusBadge(domainPayment ? "code generated" : "code needed")}>
                          {domainPayment
                            ? `Latest code: ${cleanText(
                                domainPayment.reference_display ||
                                  domainPayment.reference_normalized,
                                "available"
                              )}`
                            : "No Community Domain payment code loaded yet"}
                        </div>
                        <div
                          style={statusBadge(
                            paymentsContributionsOff
                              ? "Domain payments off"
                              : featurePolicyModeLabel(paymentsContributionsPolicyMode)
                          )}
                        >
                          Payments and Contributions:{" "}
                          {paymentsContributionsOff
                            ? "off for domain activity"
                            : featurePolicyModeLabel(paymentsContributionsPolicyMode)}
                        </div>
                        <div style={{ ...helperText(), fontSize: 13 }}>
                          This setup payment is the Community Domain subscription
                          and remains available even when domain activity
                          payments are off. Registrations, donations, event fees,
                          seminar fees, and other member money-in activity must
                          follow the Payments and Contributions policy.
                        </div>
                        <StableButton
                          type="button"
                          kind="primary"
                          fullWidth
                          debugId="community-domain-dashboard.setup-open-billing"
                          disabled={setupEditingLocked}
                          onClick={openSetupPaymentLane}
                        >
                          Open Billing
                        </StableButton>
                      </div>
                    ) : null}

                    {activeSetupStep === "evidence" ? (
                      <div style={{ display: "grid", gap: 10 }}>
                        <div style={{ ...softCard(), display: "grid", gap: 8 }}>
                          <div style={iconHeaderStyle()}>
                            <span style={iconFrame(46)}>
                              <GsnRealisticIcon name="certificate-seal" size={35} decorative />
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div style={sectionLabel()}>Setup evidence</div>
                              <div style={{ ...helperText(), fontSize: 13 }}>
                                Attach the authority record that proves who can set up this domain.
                              </div>
                            </div>
                          </div>
                        </div>
                        <label style={{ display: "grid", gap: 6 }}>
                          <span style={sectionLabel()}>Evidence label</span>
                          <input
                            value={setupDraft.authority_evidence_label}
                            disabled={setupEditingLocked}
                            onChange={(event) =>
                              updateSetupDraftField(
                                "authority_evidence_label",
                                event.target.value
                              )
                            }
                            placeholder="Registration certificate, proprietor letter, board approval"
                            style={billingInputStyle()}
                          />
                        </label>
                        <label style={{ display: "grid", gap: 6 }}>
                          <span style={sectionLabel()}>Reference</span>
                          <input
                            value={setupDraft.authority_evidence_reference}
                            disabled={setupEditingLocked}
                            onChange={(event) =>
                              updateSetupDraftField(
                                "authority_evidence_reference",
                                event.target.value
                              )
                            }
                            placeholder="Certificate number, file label, approval date"
                            style={billingInputStyle()}
                          />
                        </label>
                        <label style={{ display: "grid", gap: 6 }}>
                          <span style={sectionLabel()}>Evidence note</span>
                          <textarea
                            value={setupDraft.authority_evidence_note}
                            disabled={setupEditingLocked}
                            onChange={(event) =>
                              updateSetupDraftField(
                                "authority_evidence_note",
                                event.target.value
                              )
                            }
                            placeholder="What this evidence proves and who should review it."
                            style={{
                              ...billingInputStyle(),
                              minHeight: 112,
                              padding: 12,
                              resize: "vertical",
                            }}
                          />
                        </label>
                        <label style={{ display: "grid", gap: 6 }}>
                          <span style={sectionLabel()}>Evidence file</span>
                          <input
                            type="file"
                            data-gmfn-action-root="true"
                            data-cta-id="community-domain-dashboard.setup-evidence-file"
                            accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                            disabled={setupEditingLocked}
                            onChange={(event) =>
                              setSetupEvidenceFile(event.target.files?.[0] || null)
                            }
                            style={billingInputStyle()}
                          />
                        </label>
                        <div style={{ ...helperText(), fontSize: 13 }}>
                          Submit a private registration, approval, or authority
                          document for setup review. This records evidence; it
                          does not verify the Community Domain by itself.
                        </div>
                        <StableButton
                          type="button"
                          kind="primary"
                          fullWidth
                          debugId="community-domain-dashboard.setup-submit-evidence"
                          disabled={
                            setupEditingLocked ||
                            busySetupEvidence ||
                            (!setupEvidenceFile &&
                              !cleanText(setupDraft.authority_evidence_reference))
                          }
                          onClick={submitSetupEvidence}
                        >
                          {busySetupEvidence ? "Submitting..." : "Submit evidence"}
                        </StableButton>
                        <div style={{ ...softCard(), display: "grid", gap: 8 }}>
                          <div style={iconHeaderStyle()}>
                            <span style={iconFrame(44)}>
                              <GsnRealisticIcon name="records-folder" size={34} decorative />
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div style={sectionLabel()}>Submitted setup evidence</div>
                              <div style={{ ...helperText(), fontSize: 13 }}>
                                {setupEvidenceItems.length
                                  ? `${setupEvidenceItems.length} private setup record${
                                      setupEvidenceItems.length === 1 ? "" : "s"
                                    } submitted.`
                                  : "No setup evidence has been submitted yet."}
                              </div>
                            </div>
                          </div>
                          <StableButton
                            type="button"
                            kind="secondary"
                            fullWidth
                            stableHeight={42}
                            title="Review submitted setup evidence records."
                            debugId="community-domain-dashboard.setup-evidence-list-toggle"
                            aria-expanded={setupEvidenceListOpen}
                            aria-controls="community-domain-setup-evidence-list"
                            onClick={() =>
                              setSetupEvidenceListOpen((current) => !current)
                            }
                            style={{ justifyContent: "center", fontSize: 13 }}
                          >
                            {setupEvidenceListOpen
                              ? "Close submitted evidence"
                              : "View submitted evidence"}
                          </StableButton>
                          {setupEvidenceListOpen ? (
                            <div
                              id="community-domain-setup-evidence-list"
                              data-debug-id="community-domain-dashboard.setup-evidence-list-panel"
                              style={{ display: "grid", gap: 8 }}
                            >
                              {setupEvidenceItems.length ? (
                                setupEvidenceItems.slice(0, 4).map((item: UnknownRecord) => (
                                  <div
                                    key={cleanText(item?.id || item?.storage_key || item?.title)}
                                    style={{
                                      display: "grid",
                                      gap: 4,
                                      borderTop: "1px solid rgba(9,27,46,0.12)",
                                      paddingTop: 8,
                                    }}
                                  >
                                    <strong>{cleanText(item?.title, "Evidence")}</strong>
                                    <span style={{ ...helperText(), fontSize: 13 }}>
                                      {cleanText(
                                        item?.file_name || item?.external_reference,
                                        "Private setup record"
                                      )}
                                    </span>
                                    <span style={{ ...helperText(), fontSize: 12 }}>
                                      Status: {compactStatus(item?.status || "submitted")}
                                    </span>
                                  </div>
                                ))
                              ) : (
                                <div style={{ ...helperText(), fontSize: 13 }}>
                                  No setup evidence has been submitted for this domain yet.
                                </div>
                              )}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    ) : null}

                    {["structure", "members", "governance", "services"].includes(
                      activeSetupStep
                    ) ? (
                      <label style={{ display: "grid", gap: 6 }}>
                        <span style={sectionLabel()}>
                          {activeSetupStep === "structure"
                            ? "Structure note"
                            : activeSetupStep === "members"
                            ? "Members note"
                            : activeSetupStep === "governance"
                            ? "Governance note"
                            : "Services note"}
                        </span>
                        <textarea
                          value={
                            activeSetupStep === "structure"
                              ? setupDraft.structure_note
                              : activeSetupStep === "members"
                              ? setupDraft.members_note
                              : activeSetupStep === "governance"
                              ? setupDraft.governance_note
                              : setupDraft.services_note
                          }
                          disabled={setupEditingLocked}
                          onChange={(event) =>
                            updateSetupDraftField(
                              activeSetupStep === "structure"
                                ? "structure_note"
                                : activeSetupStep === "members"
                                ? "members_note"
                                : activeSetupStep === "governance"
                                ? "governance_note"
                                : "services_note",
                              event.target.value
                            )
                          }
                          placeholder={
                            setupStepPlaceholder(activeSetupStep, domain, setupDraft)
                          }
                          style={{
                            ...billingInputStyle(),
                            minHeight: 130,
                            padding: 12,
                            resize: "vertical",
                          }}
                        />
                      </label>
                    ) : null}

                    {activeSetupStep === "services" ? (
                      <div style={{ ...softCard(), display: "grid", gap: 12 }}>
                        <div style={iconHeaderStyle()}>
                          <span style={iconFrame(48)}>
                            <GsnRealisticIcon name="vault-safe" size={36} decorative />
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <div style={sectionLabel()}>Domain service rules</div>
                            <h3 style={{ margin: "4px 0 0", fontSize: 19, lineHeight: 1.15 }}>
                              Choose what this domain allows.
                            </h3>
                            <div style={{ ...helperText(), marginTop: 6, fontSize: 13 }}>
                              Normal marketplace behaviours stay available to the
                              domain. These settings record what the owner/admin
                              allows inside this governed marketplace.
                            </div>
                          </div>
                        </div>
                        <StableButton
                          type="button"
                          kind="secondary"
                          fullWidth
                          stableHeight={42}
                          title="Open the policy boundary and current source note."
                          debugId="community-domain-dashboard.setup-feature-policy-notes-toggle"
                          aria-expanded={setupFeaturePolicyNotesOpen}
                          aria-controls="community-domain-setup-feature-policy-notes"
                          onClick={() =>
                            setSetupFeaturePolicyNotesOpen((current) => !current)
                          }
                          style={{ justifyContent: "center", fontSize: 13 }}
                        >
                          {setupFeaturePolicyNotesOpen
                            ? "Close policy notes"
                            : "Open policy notes"}
                        </StableButton>
                        {setupFeaturePolicyNotesOpen ? (
                          <div
                            id="community-domain-setup-feature-policy-notes"
                            data-debug-id="community-domain-dashboard.setup-feature-policy-notes-panel"
                            style={{ display: "grid", gap: 10 }}
                          >
                            <div
                              style={{
                                borderRadius: 16,
                                border: "1px solid rgba(214,170,69,0.30)",
                                background: "rgba(255,249,225,0.72)",
                                padding: 12,
                              }}
                            >
                              <div style={sectionLabel()}>What this controls</div>
                              <div style={{ ...helperText(), marginTop: 5, fontSize: 13 }}>
                                This rule controls notices, member invites,
                                marketplace shops, Shop Diary updates, payments and
                                contributions, ROSCA cycle actions, Spotlight
                                broadcast/payment actions, DemandBox posting, and
                                private Vault publishing/link creation. Paid Vault
                                slot entitlement, link expiry, and privacy controls
                                stay in their separate service plans.
                              </div>
                            </div>
                            <div
                              style={{
                                borderRadius: 16,
                                border: "1px solid rgba(9,27,46,0.10)",
                                background: "rgba(234,243,255,0.72)",
                                padding: 12,
                              }}
                            >
                              <div style={sectionLabel()}>Rule in use</div>
                              <div
                                style={{ marginTop: 4, fontWeight: 900, color: "#07172C" }}
                              >
                                {featurePolicySourceLabel}
                              </div>
                              <div style={{ ...helperText(), marginTop: 5, fontSize: 13 }}>
                                {featurePolicySourceDetail}
                              </div>
                              {lockedFeaturePolicyLoadedAt ? (
                                <div
                                  style={{
                                    ...helperText(),
                                    marginTop: 6,
                                    fontSize: 12.5,
                                    fontWeight: 820,
                                  }}
                                >
                                  Last locked:{" "}
                                  {setupDraftTimeLabel(lockedFeaturePolicyLoadedAt)}
                                </div>
                              ) : null}
                            </div>
                          </div>
                        ) : null}
                        <div
                          style={{
                            display: "grid",
                            gap: 10,
                            borderRadius: 16,
                            border: "1px solid rgba(9,27,46,0.10)",
                            background: "rgba(255,255,255,0.76)",
                            padding: 12,
                          }}
                        >
                          <div style={{ ...helperText(), fontSize: 13 }}>
                            Current service rule:{" "}
                            <strong>{activeSetupFeaturePolicyRow.label}</strong>.{" "}
                            {activeSetupFeaturePolicyRow.note}
                          </div>
                          <div style={statusBadge("ready")}>
                            {featurePolicyModeLabel(
                              featurePolicyDraft.features[activeSetupFeaturePolicyRow.key]
                            )}
                          </div>
                          <StableButton
                            type="button"
                            kind="secondary"
                            fullWidth
                            stableHeight={42}
                            title="Choose one service rule to edit."
                            debugId="community-domain-dashboard.setup-feature-policy-rule-toggle"
                            disabled={setupEditingLocked}
                            aria-expanded={setupFeaturePolicyRuleChooserOpen}
                            aria-controls="community-domain-setup-feature-policy-rules"
                            onClick={() =>
                              setSetupFeaturePolicyRuleChooserOpen((current) => !current)
                            }
                            style={{ justifyContent: "center", fontSize: 13 }}
                          >
                            {setupFeaturePolicyRuleChooserOpen
                              ? "Close service rules"
                              : "Change service rule"}
                          </StableButton>
                          {setupFeaturePolicyRuleChooserOpen ? (
                            <div
                              id="community-domain-setup-feature-policy-rules"
                              data-debug-id="community-domain-dashboard.setup-feature-policy-rule-panel"
                              style={{
                                display: "grid",
                                gridTemplateColumns:
                                  "repeat(auto-fit, minmax(min(100%, 145px), 1fr))",
                                gap: 8,
                              }}
                            >
                              {DOMAIN_FEATURE_POLICY_ROWS.map((row) => {
                                const selected = row.key === activeSetupFeaturePolicyRule;
                                return (
                                  <StableButton
                                    key={row.key}
                                    type="button"
                                    kind={selected ? "primary" : "secondary"}
                                    stableHeight={48}
                                    title={row.note}
                                    debugId={`community-domain-dashboard.setup-feature-policy-rule.${row.key}`}
                                    disabled={setupEditingLocked}
                                    aria-pressed={selected}
                                    onClick={() => {
                                      setActiveSetupFeaturePolicyRule(row.key);
                                      setSetupFeaturePolicyRuleChooserOpen(false);
                                      setSetupSpotlightSlotsOpen(false);
                                    }}
                                  >
                                    {row.label}
                                  </StableButton>
                                );
                              })}
                            </div>
                          ) : null}
                        </div>

                        <div
                          style={{
                            display: "grid",
                            gap: 10,
                            padding: 12,
                            borderRadius: 18,
                            border: "1px solid rgba(9,27,46,0.1)",
                            background: "rgba(255,255,255,0.72)",
                          }}
                        >
                          <div style={iconHeaderStyle()}>
                            <span style={iconFrame(42)}>
                              <GsnRealisticIcon
                                name={activeSetupFeaturePolicyRow.icon}
                                size={32}
                                decorative
                              />
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <strong>{activeSetupFeaturePolicyRow.label}</strong>
                              <div style={{ ...helperText(), fontSize: 13 }}>
                                {activeSetupFeaturePolicyRow.note}
                              </div>
                            </div>
                          </div>
                          <select
                            value={featurePolicyDraft.features[activeSetupFeaturePolicyRow.key]}
                            disabled={setupEditingLocked}
                            onChange={(event) =>
                              updateFeaturePolicyMode(
                                activeSetupFeaturePolicyRow.key,
                                event.target.value as DomainFeaturePolicyMode
                              )
                            }
                            style={billingInputStyle()}
                          >
                            {FEATURE_POLICY_OPTIONS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                          <div style={{ ...helperText(), fontSize: 12.5, fontWeight: 820 }}>
                            {domainFeatureRouteEffect(activeSetupFeaturePolicyRow.key)}
                          </div>
                        </div>
                        {activeSetupFeaturePolicyRow.key === "spotlight" ? (
                          <div
                            style={{
                              display: "grid",
                              gap: 10,
                              padding: 12,
                              borderRadius: 18,
                              border: "1px solid rgba(214,170,69,0.34)",
                              background: "rgba(255,249,225,0.72)",
                            }}
                          >
                            <div style={iconHeaderStyle()}>
                              <span style={iconFrame(42)}>
                                <GsnRealisticIcon
                                  name="spotlight-megaphone"
                                  size={32}
                                  decorative
                                />
                              </span>
                              <div style={{ minWidth: 0 }}>
                                <strong>Spotlight slots</strong>
                                <div style={{ ...helperText(), fontSize: 13 }}>
                                  {featurePolicyDraft.spotlight.free_slots} free, paid after{" "}
                                  {featurePolicyDraft.spotlight.paid_after_slots},{" "}
                                  {featurePolicyDraft.spotlight.rotation_hours}h rotation.
                                </div>
                              </div>
                            </div>
                            <StableButton
                              type="button"
                              kind="secondary"
                              fullWidth
                              stableHeight={42}
                              title="Edit Spotlight planning numbers."
                              debugId="community-domain-dashboard.setup-spotlight-slots-toggle"
                              disabled={setupEditingLocked}
                              aria-expanded={setupSpotlightSlotsOpen}
                              aria-controls="community-domain-setup-spotlight-slots"
                              onClick={() =>
                                setSetupSpotlightSlotsOpen((current) => !current)
                              }
                              style={{ justifyContent: "center", fontSize: 13 }}
                            >
                              {setupSpotlightSlotsOpen
                                ? "Close slot numbers"
                                : "Edit slot numbers"}
                            </StableButton>
                            {setupSpotlightSlotsOpen ? (
                              <div
                                id="community-domain-setup-spotlight-slots"
                                data-debug-id="community-domain-dashboard.setup-spotlight-slots-panel"
                                style={{
                                  display: "grid",
                                  gridTemplateColumns:
                                    "repeat(auto-fit, minmax(min(100%, 130px), 1fr))",
                                  gap: 8,
                                }}
                              >
                                <label style={{ display: "grid", gap: 5 }}>
                                  <span style={sectionLabel()}>Free slots</span>
                                  <input
                                    type="number"
                                    min="1"
                                    value={featurePolicyDraft.spotlight.free_slots}
                                    disabled={setupEditingLocked}
                                    onChange={(event) =>
                                      updateSpotlightPolicyNumber(
                                        "free_slots",
                                        event.target.value
                                      )
                                    }
                                    style={billingInputStyle()}
                                  />
                                </label>
                                <label style={{ display: "grid", gap: 5 }}>
                                  <span style={sectionLabel()}>Paid after</span>
                                  <input
                                    type="number"
                                    min="1"
                                    value={featurePolicyDraft.spotlight.paid_after_slots}
                                    disabled={setupEditingLocked}
                                    onChange={(event) =>
                                      updateSpotlightPolicyNumber(
                                        "paid_after_slots",
                                        event.target.value
                                      )
                                    }
                                    style={billingInputStyle()}
                                  />
                                </label>
                                <label style={{ display: "grid", gap: 5 }}>
                                  <span style={sectionLabel()}>Rotation hours</span>
                                  <input
                                    type="number"
                                    min="1"
                                    value={featurePolicyDraft.spotlight.rotation_hours}
                                    disabled={setupEditingLocked}
                                    onChange={(event) =>
                                      updateSpotlightPolicyNumber(
                                        "rotation_hours",
                                        event.target.value
                                      )
                                    }
                                    style={billingInputStyle()}
                                  />
                                </label>
                              </div>
                            ) : null}
                            <div style={{ ...helperText(), fontSize: 12.5 }}>
                              Broadcast/payment routes obey the feature rule; paid credit
                              pricing stays separate.
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    {activeSetupStep === "launch" ? (
                      <div style={{ display: "grid", gap: 10 }}>
                        <div
                          style={{ ...softCard(), display: "grid", gap: 12 }}
                          data-gsn-debug-id="community-domain-dashboard.setup-delegation-package"
                        >
                          <div style={iconHeaderStyle()}>
                            <span style={iconFrame(48)}>
                              <GsnRealisticIcon name="trust-shield" size={36} decorative />
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div style={sectionLabel()}>Delegation package</div>
                              <h3 style={{ margin: "4px 0 0", fontSize: 19, lineHeight: 1.15 }}>
                                Handover is the last portal.
                              </h3>
                              <div style={{ ...helperText(), marginTop: 6, fontSize: 13 }}>
                                The owner chooses this before locking governance. If no handler is set,
                                the owner keeps operation for now. Later governance edits must create an
                                owner-approved review and a new locked package version.
                              </div>
                            </div>
                          </div>
                          <div
                            style={{
                              display: "grid",
                              gridTemplateColumns:
                                "repeat(auto-fit, minmax(min(100%, 190px), 1fr))",
                              gap: 10,
                            }}
                          >
                            <label style={{ display: "grid", gap: 6 }}>
                              <span style={sectionLabel()}>Handler GSN ID</span>
                              <input
                                value={featurePolicyDraft.delegation_package.operator_gsn_id}
                                disabled={setupEditingLocked}
                                onChange={(event) =>
                                  updateDelegationPackageField("operator_gsn_id", event.target.value)
                                }
                                placeholder="GSN ID, if handing over"
                                style={billingInputStyle()}
                              />
                            </label>
                            <label style={{ display: "grid", gap: 6 }}>
                              <span style={sectionLabel()}>Handler phone</span>
                              <input
                                value={featurePolicyDraft.delegation_package.operator_phone}
                                disabled={setupEditingLocked}
                                onChange={(event) =>
                                  updateDelegationPackageField("operator_phone", event.target.value)
                                }
                                placeholder="Phone linked to that GSN ID"
                                style={billingInputStyle()}
                              />
                            </label>
                          </div>
                          <label style={{ display: "grid", gap: 6 }}>
                            <span style={sectionLabel()}>Owner handover note</span>
                            <textarea
                              value={featurePolicyDraft.delegation_package.handover_note}
                              disabled={setupEditingLocked}
                              onChange={(event) =>
                                updateDelegationPackageField("handover_note", event.target.value)
                              }
                              placeholder="Example: proprietor locks governance, bursar/admin handles notices, fees, records, and parent follow-up."
                              style={{
                                ...billingInputStyle(),
                                minHeight: 84,
                                padding: 12,
                                resize: "vertical",
                              }}
                            />
                          </label>
                          <div
                            style={{
                              display: "grid",
                              gridTemplateColumns:
                                "repeat(auto-fit, minmax(min(100%, 210px), 1fr))",
                              gap: 8,
                            }}
                          >
                            {DELEGATION_POWER_ROWS.map((row) => (
                              <label
                                key={row.key}
                                style={{ ...softCard(), padding: 12, display: "grid", gap: 7 }}
                              >
                                <span style={{ fontWeight: 950, color: "#07172C" }}>
                                  {row.label}
                                </span>
                                <span style={{ ...helperText(), fontSize: 12.5 }}>{row.note}</span>
                                <select
                                  value={featurePolicyDraft.delegation_package.powers[row.key]}
                                  disabled={setupEditingLocked}
                                  onChange={(event) =>
                                    updateDelegationPowerMode(
                                      row.key,
                                      event.target.value as DelegationPowerMode
                                    )
                                  }
                                  style={billingInputStyle()}
                                >
                                  {DELEGATION_POWER_MODE_OPTIONS.map((option) => (
                                    <option key={option.value} value={option.value}>
                                      {option.label}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            ))}
                          </div>
                          <div
                            style={statusBadge(
                              cleanText(featurePolicyDraft.delegation_package.operator_gsn_id)
                                ? "handover recorded"
                                : "owner operates"
                            )}
                          >
                            {cleanText(featurePolicyDraft.delegation_package.operator_gsn_id)
                              ? "This handler will be recorded inside the locked governance package."
                              : "No handler set. The owner keeps operation until a handover is added."}
                          </div>
                        </div>
                        <div style={helperText()}>
                          Setup progress: <strong>{setupProgress.ready}</strong> of{" "}
                          <strong>{setupProgress.total}</strong> checks ready.
                          Activation still requires confirmed payment; verification
                          still requires authority review.
                        </div>
                        <StableButton
                          type="button"
                          kind="secondary"
                          fullWidth
                          stableHeight={42}
                          debugId="community-domain-dashboard.setup-launch-progress-toggle"
                          aria-expanded={setupLaunchProgressOpen}
                          aria-controls="community-domain-setup-launch-progress"
                          onClick={() =>
                            setSetupLaunchProgressOpen((current) => !current)
                          }
                          style={{ justifyContent: "center", fontSize: 13 }}
                        >
                          {setupLaunchProgressOpen
                            ? "Close setup checks"
                            : "View setup checks"}
                        </StableButton>
                        {setupLaunchProgressOpen ? (
                          <div
                            id="community-domain-setup-launch-progress"
                            data-debug-id="community-domain-dashboard.setup-launch-progress-panel"
                            style={{
                              display: "grid",
                              gridTemplateColumns:
                                "repeat(auto-fit, minmax(min(100%, 150px), 1fr))",
                              gap: 8,
                            }}
                          >
                            {setupProgress.labels.map(([label, ready]) => (
                              <div key={label} style={statusBadge(ready ? "ready" : "needed")}>
                                {label}: {ready ? "ready" : "needed"}
                              </div>
                            ))}
                          </div>
                        ) : null}
                        {setupCompletionSavedAt ? (
                          <div style={{ ...softCard(), display: "grid", gap: 8 }}>
                            <div style={iconHeaderStyle()}>
                              <span style={iconFrame(46)}>
                                <GsnRealisticIcon name="records-folder" size={35} decorative />
                              </span>
                              <div style={{ minWidth: 0 }}>
                                <div style={sectionLabel()}>Setup completed</div>
                                <h3 style={{ margin: "2px 0 0", fontSize: 18, lineHeight: 1.16 }}>
                                  This setup checkpoint is done.
                                </h3>
                                <div style={{ ...helperText(), marginTop: 5 }}>
                                  GSN now points to the next required task below instead of opening every governance surface at once.
                                </div>
                              </div>
                            </div>
                            <div style={statusBadge("saved")}>
                              Saved: {setupDraftTimeLabel(setupCompletionSavedAt)}
                            </div>
                            <div style={statusBadge(featurePolicyLockedAt ? "locked" : "draft")}>
                              Governance package:{" "}
                              {featurePolicyLockedAt
                                ? `locked ${setupDraftTimeLabel(featurePolicyLockedAt)}`
                                : "draft until owner/admin package lock"}
                            </div>
                          </div>
                        ) : null}
                        <StableButton
                          type="button"
                          kind="secondary"
                          fullWidth
                          stableHeight={42}
                          debugId="community-domain-dashboard.setup-launch-edit-toggle"
                          aria-expanded={setupLaunchEditOpen}
                          aria-controls="community-domain-setup-launch-edit"
                          onClick={() => {
                            setSetupLaunchEditOpen((current) => !current);
                            setSetupEditGroupChooserOpen(false);
                            setSetupEditStepChooserOpen(false);
                          }}
                          style={{ justifyContent: "center", fontSize: 13 }}
                        >
                          {setupLaunchEditOpen ? "Close correction" : "Correct setup"}
                        </StableButton>
                        {setupLaunchEditOpen ? (
                          <div
                            id="community-domain-setup-launch-edit"
                            data-debug-id="community-domain-dashboard.setup-launch-edit-panel"
                            style={{ ...softCard(), display: "grid", gap: 10 }}
                          >
                            <div style={iconHeaderStyle()}>
                              <span style={iconFrame(46)}>
                                <GsnRealisticIcon name="identity-card" size={35} decorative />
                              </span>
                              <div style={{ minWidth: 0 }}>
                                <div style={sectionLabel()}>Edit saved setup</div>
                                <div style={{ ...helperText(), fontSize: 13 }}>
                                  If a mistake was made, reopen the step, correct it,
                                  then save again.
                                </div>
                              </div>
                            </div>
                            <div style={{ ...helperText(), fontSize: 13 }}>
                              Edit area:{" "}
                              <strong>{activeSetupEditGroupOption.label}</strong>.{" "}
                              {activeSetupEditGroupOption.note}
                            </div>
                            <StableButton
                              type="button"
                              kind="secondary"
                              fullWidth
                              stableHeight={42}
                              title="Choose which saved setup area to correct."
                              debugId="community-domain-dashboard.setup-edit-group-toggle"
                              disabled={setupEditingLocked}
                              aria-expanded={setupEditGroupChooserOpen}
                              aria-controls="community-domain-setup-edit-groups"
                              onClick={() =>
                                setSetupEditGroupChooserOpen((current) => !current)
                              }
                              style={{ justifyContent: "center", fontSize: 13 }}
                            >
                              {setupEditGroupChooserOpen
                                ? "Close edit areas"
                                : "Change edit area"}
                            </StableButton>
                            {setupEditGroupChooserOpen ? (
                              <div
                                id="community-domain-setup-edit-groups"
                                data-debug-id="community-domain-dashboard.setup-edit-group-panel"
                                style={{
                                  display: "grid",
                                  gridTemplateColumns:
                                    "repeat(auto-fit, minmax(min(100%, 130px), 1fr))",
                                  gap: 8,
                                }}
                              >
                                {SETUP_EDIT_GROUP_OPTIONS.map((group) => {
                                  const selected = group.key === activeSetupEditGroup;
                                  return (
                                    <StableButton
                                      key={group.key}
                                      type="button"
                                      kind={selected ? "primary" : "secondary"}
                                      stableHeight={46}
                                      title={group.note}
                                      debugId={`community-domain-dashboard.setup-edit-group.${group.key}`}
                                      disabled={setupEditingLocked}
                                      aria-pressed={selected}
                                      onClick={() => {
                                        setActiveSetupStep(group.defaultStep);
                                        setSetupLaunchEditOpen(false);
                                        setSetupEditGroupChooserOpen(false);
                                        setSetupEditStepChooserOpen(false);
                                        setSetupFeaturePolicyRuleChooserOpen(false);
                                        setSetupFeaturePolicyNotesOpen(false);
                                        setSetupSpotlightSlotsOpen(false);
                                      }}
                                    >
                                      {group.label}
                                    </StableButton>
                                  );
                                })}
                              </div>
                            ) : null}
                            <div style={{ ...helperText(), fontSize: 13 }}>
                              Edit step: choose one{" "}
                              <strong>{activeSetupEditGroupOption.label}</strong>{" "}
                              step to reopen.
                            </div>
                            <StableButton
                              type="button"
                              kind="secondary"
                              fullWidth
                              stableHeight={42}
                              title={`Choose one ${activeSetupEditGroupOption.label.toLowerCase()} setup step to correct.`}
                              debugId="community-domain-dashboard.setup-edit-step-toggle"
                              disabled={setupEditingLocked}
                              aria-expanded={setupEditStepChooserOpen}
                              aria-controls="community-domain-setup-edit-steps"
                              onClick={() =>
                                setSetupEditStepChooserOpen((current) => !current)
                              }
                              style={{ justifyContent: "center", fontSize: 13 }}
                            >
                              {setupEditStepChooserOpen
                                ? "Close edit steps"
                                : "Change edit step"}
                            </StableButton>
                            {setupEditStepChooserOpen ? (
                              <div
                                id="community-domain-setup-edit-steps"
                                data-debug-id="community-domain-dashboard.setup-edit-step-panel"
                                style={{
                                  display: "grid",
                                  gridTemplateColumns:
                                    "repeat(auto-fit, minmax(min(100%, 130px), 1fr))",
                                  gap: 8,
                                }}
                              >
                                {activeSetupEditGroupSteps.map((option) => (
                                  <StableButton
                                    key={option.key}
                                    type="button"
                                    kind={option.key === activeSetupStep ? "primary" : "secondary"}
                                    stableHeight={44}
                                    title={option.note}
                                    debugId={`community-domain-dashboard.setup-edit-step.${option.key}`}
                                    disabled={setupEditingLocked}
                                    aria-pressed={option.key === activeSetupStep}
                                    onClick={() => {
                                      setActiveSetupStep(option.key);
                                      setSetupLaunchEditOpen(false);
                                      setSetupEditStepChooserOpen(false);
                                      setSetupFeaturePolicyRuleChooserOpen(false);
                                      setSetupFeaturePolicyNotesOpen(false);
                                      setSetupSpotlightSlotsOpen(false);
                                    }}
                                  >
                                    {option.label}
                                  </StableButton>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        ) : null}
                        {setupCompletionSavedAt ? (
                          <div
                            data-debug-id="community-domain-dashboard.setup-completion-next-task"
                            style={{ ...softCard(), display: "grid", gap: 10 }}
                          >
                            <div style={iconHeaderStyle()}>
                              <span style={iconFrame(46)}>
                                <GsnRealisticIcon name="join-person-plus" size={35} decorative />
                              </span>
                              <div style={{ minWidth: 0 }}>
                                <div style={sectionLabel()}>{setupCompletionNextAction.kicker}</div>
                                <h3 style={{ margin: 0, fontSize: 19, lineHeight: 1.15 }}>
                                  {setupCompletionNextAction.title}
                                </h3>
                              </div>
                            </div>
                            <div style={helperText()}>{setupCompletionNextAction.detail}</div>
                            <StableButton
                              type="button"
                              kind="primary"
                              fullWidth
                              disabled={setupCompletionNextAction.disabled}
                              debugId="community-domain-dashboard.setup-completion-next"
                              onClick={() => {
                                void setupCompletionNextAction.run();
                              }}
                            >
                              {setupCompletionNextAction.buttonLabel}
                            </StableButton>
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns:
                          "repeat(auto-fit, minmax(min(100%, 150px), 1fr))",
                        gap: 8,
                      }}
                    >
                      <StableButton
                        type="button"
                        kind="secondary"
                        debugId="community-domain-dashboard.setup-prev"
                        disabled={activeSetupStep === SETUP_STEP_OPTIONS[0].key}
                        onClick={() => moveSetupStep(-1)}
                      >
                        Back
                      </StableButton>
                      <StableButton
                        type="button"
                        kind="primary"
                        debugId="community-domain-dashboard.setup-save-and-continue"
                        disabled={setupEditingLocked || busyProfileSave}
                        onClick={() => {
                          void saveSetupStepAndContinue();
                        }}
                      >
                        {busyProfileSave
                          ? "Saving..."
                          : activeSetupStep ===
                              SETUP_STEP_OPTIONS[SETUP_STEP_OPTIONS.length - 1].key &&
                            setupCompletionSavedAt
                          ? "Setup saved"
                          : activeSetupStep ===
                            SETUP_STEP_OPTIONS[SETUP_STEP_OPTIONS.length - 1].key
                          ? "Save setup"
                          : "Save and continue"}
                      </StableButton>
                    </div>

                    <div style={{ ...helperText(), fontSize: 12 }}>
                      Last saved: {setupDraftTimeLabel(setupDraft.saved_at)}. Draft
                      window: {setupDraftTimeLabel(setupDraft.expires_at)}.
                    </div>
                      </>
                    ) : null}
                  </div>
                ) : null}

                {!isActiveLaneReadinessLoading && activeLane === "identity" ? (
                  <Suspense
                    fallback={
                      <div style={{ ...helperText(), marginTop: 4 }}>
                        Loading identity readiness panels...
                      </div>
                    }
                  >
                    <CommunityDomainIdentityReadinessPanels
                      domain={domain}
                      template={template}
                      status={status}
                      renewalState={renewalState}
                      institutionalProfile={institutionalProfile}
                      socialBridge={socialBridge}
                      affiliationReadiness={affiliationReadiness}
                    />
                  </Suspense>
                ) : null}

                {activeLane === "billing" ? (
                  <>
                  <Suspense
                    fallback={
                      <div style={{ ...softCard(), display: "grid", gap: 8 }}>
                        <div style={sectionLabel()}>Billing</div>
                        <div style={{ ...helperText(), marginTop: 2 }}>
                          Loading billing focus...
                        </div>
                      </div>
                    }
                  >
                    <CommunityDomainBillingFocusPanel
                      data={{
                        activeBillingAccountTask,
                        activeBillingPaymentTask,
                        activeBillingTask,
                        activeLane,
                        billingAccountTaskChooserOpen,
                        billingInputStyle,
                        billingIsActive,
                        billingPaymentGroupChooserOpen,
                        billingPaymentStepChooserOpen,
                        billingSequenceSteps,
                        billingSettlementCountry,
                        billingStepCard,
                        billingTaskChooserOpen,
                        busyDomainPayment,
                        busyQuote,
                        canEditPayInAccount,
                        capacityPlan,
                        cleanText,
                        communityLinkClanRows,
                        communityPayInCountryLabel,
                        communityPayInDraft,
                        communityPayInIsReady,
                        communityPayInLoading,
                        communityPayInRows,
                        communityPayInSaving,
                        compactStatus,
                        createDedicatedDomainMarketplace,
                        creatingDomainMarketplace,
                        dashboard,
                        domain,
                        domainPayment,
                        domainPaymentBankMatchLabel,
                        domainPaymentIntent,
                        domainPaymentProofLabel,
                        domainPaymentReference,
                        domainPaymentSettlement,
                        domainPaymentSettlementLabel,
                        domainPaymentSettlementReady,
                        domainPaymentSettlementRows,
                        domainPaymentStatusLabel,
                        emptyCommunityDomainPayInDraft,
                        featurePolicyModeLabel,
                        generateDomainPaymentInstruction,
                        helperText,
                        iconFrame,
                        iconHeaderStyle,
                        isAdmin,
                        linkedDomainClanId,
                        linkedDomainClanRow,
                        normalizeSettlementCountryCode,
                        packageReviewActionLabel,
                        paymentClanIdDraft,
                        paymentClanRow,
                        paymentsContributionsOff,
                        paymentsContributionsPolicyMode,
                        quote,
                        quoteAmount,
                        quoteCurrency,
                        quoteNote,
                        refreshQuote,
                        saveCommunityDomainPayInAccount,
                        sectionLabel,
                        selectedDomainClanId,
                        selectedLane,
                        setActiveBillingAccountTask,
                        setActiveBillingPaymentTask,
                        setActiveBillingTask,
                        setBillingAccountTaskChooserOpen,
                        setBillingPaymentGroupChooserOpen,
                        setBillingPaymentStepChooserOpen,
                        setBillingSettlementCountry,
                        setBillingTaskChooserOpen,
                        setCommunityPayInDraft,
                        setDomainPayment,
                        setMessage,
                        setPaymentClanIdDraft,
                        setQuoteAmount,
                        setQuoteCurrency,
                        setQuoteNote,
                        SETTLEMENT_COUNTRY_OPTIONS,
                        settlementCurrencyForCountry,
                        softCard,
                        status,
                        statusBadge,
                        subscriptionLifecycle,
                        updateCommunityPayInDraft,
                      }}
                    />
                  </Suspense>
                  <div
                    data-debug-id="community-domain-dashboard.collection-instructions"
                    style={{ ...softCard(), display: "grid", gap: 12 }}
                  >
                    <div style={iconHeaderStyle()}>
                      <span style={iconFrame(44)}>
                        <GsnRealisticIcon name="finance-wallet-card" size={34} decorative />
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div style={sectionLabel()}>Collections</div>
                        <h3 style={{ margin: 0, fontSize: 20, lineHeight: 1.12 }}>
                          Collection and fee QR
                        </h3>
                      </div>
                    </div>
                    <div style={{ ...helperText(), fontSize: 13.5 }}>
                      Publish a standing or event-specific collection QR for school fees, offerings, donations, levies, books and uniforms, or support appeals. The QR opens a governed GSN instruction page; GSN does not hold the money or expose private receiving account details.
                    </div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                      <span style={statusBadge(paymentsContributionsOff ? "off" : "enabled")}>
                        {paymentsContributionsOff ? "Payments off" : "Governed finance enabled"}
                      </span>
                      {latestCollectionInstruction ? (
                        <span style={statusBadge("published")}>QR published</span>
                      ) : (
                        <span style={statusBadge("needed")}>No QR yet</span>
                      )}
                    </div>
                    <StableButton
                      type="button"
                      kind={collectionInstructionPanelOpen ? "secondary" : "primary"}
                      fullWidth
                      stableHeight={42}
                      debugId="community-domain-dashboard.collection-instructions-toggle"
                      aria-expanded={collectionInstructionPanelOpen}
                      aria-controls="community-domain-collection-instructions-panel"
                      onClick={() => setCollectionInstructionPanelOpen((current) => !current)}
                      style={{ fontSize: 13 }}
                    >
                      {collectionInstructionPanelOpen ? "Close Collection QR" : "Open Collection QR"}
                    </StableButton>
                    {collectionInstructionPanelOpen ? (
                      <div
                        id="community-domain-collection-instructions-panel"
                        style={{ display: "grid", gap: 12 }}
                      >
                        {latestCollectionInstruction && latestCollectionPublicUrl ? (
                          <div
                            style={{
                              ...softCard(),
                              display: "grid",
                              gridTemplateColumns: "minmax(0, 1fr) auto",
                              gap: 12,
                              alignItems: "center",
                            }}
                          >
                            <div style={{ display: "grid", gap: 6, minWidth: 0 }}>
                              <div style={sectionLabel()}>Latest public QR</div>
                              <strong>{cleanText(latestCollectionInstruction.purpose_label, "Collection")}</strong>
                              <span style={{ ...helperText(), fontSize: 12.5 }}>
                                {latestCollectionPublicUrl}
                              </span>
                              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                                <StableButton
                                  type="button"
                                  kind="secondary"
                                  stableHeight={38}
                                  debugId="community-domain-dashboard.collection-copy-link"
                                  onClick={copyLatestCollectionLink}
                                >
                                  {collectionInstructionCopied ? "Copied" : "Copy Link"}
                                </StableButton>
                                <StableButton
                                  type="button"
                                  kind="secondary"
                                  stableHeight={38}
                                  debugId="community-domain-dashboard.collection-open-public-link"
                                  onClick={() => window.open(latestCollectionPublicUrl, "_blank", "noopener,noreferrer")}
                                >
                                  Open Page
                                </StableButton>
                              </div>
                            </div>
                            <div style={{ borderRadius: 16, background: "#FFFFFF", border: "1px solid rgba(9,27,46,0.12)", padding: 8 }}>
                              <QRCodeSVG value={latestCollectionPublicUrl} size={104} bgColor="#FFFFFF" fgColor="#07172C" level="M" marginSize={1} />
                            </div>
                          </div>
                        ) : null}

                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 190px), 1fr))",
                            gap: 10,
                          }}
                        >
                          <label style={{ display: "grid", gap: 6 }}>
                            <span style={sectionLabel()}>Purpose</span>
                            <input
                              style={billingInputStyle()}
                              value={collectionInstructionDraft.purpose_label}
                              onChange={(event) => updateCollectionInstructionDraft("purpose_label", event.target.value)}
                              placeholder="Term 1 school fees or Sunday Offering"
                            />
                          </label>
                          <label style={{ display: "grid", gap: 6 }}>
                            <span style={sectionLabel()}>Collection Type</span>
                            <select
                              style={billingInputStyle()}
                              value={collectionInstructionDraft.collection_type}
                              onChange={(event) => updateCollectionInstructionDraft("collection_type", event.target.value)}
                            >
                              <option value="offering">Offering</option>
                              <option value="donation">Donation</option>
                              <option value="tithe">Tithe</option>
                              <option value="levy">Levy</option>
                              <option value="school_fee">School fee</option>
                              <option value="pta_levy">PTA levy</option>
                              <option value="books_uniforms">Books and uniforms</option>
                              <option value="support_appeal">Support appeal</option>
                              <option value="welfare_collection">Welfare collection</option>
                              <option value="project_support">Project support</option>
                              <option value="registration_fee">Registration fee</option>
                              <option value="event_fee">Event fee</option>
                              <option value="other">Other</option>
                            </select>
                          </label>
                          <label style={{ display: "grid", gap: 6 }}>
                            <span style={sectionLabel()}>Mode</span>
                            <select
                              style={billingInputStyle()}
                              value={collectionInstructionDraft.collection_mode}
                              onChange={(event) => updateCollectionInstructionDraft("collection_mode", event.target.value)}
                            >
                              <option value="standing">Standing</option>
                              <option value="event_specific">Event specific</option>
                            </select>
                          </label>
                          <label style={{ display: "grid", gap: 6 }}>
                            <span style={sectionLabel()}>Amount</span>
                            <input
                              style={billingInputStyle()}
                              value={collectionInstructionDraft.amount_label}
                              onChange={(event) => updateCollectionInstructionDraft("amount_label", event.target.value)}
                              placeholder="Open amount"
                            />
                          </label>
                          <label style={{ display: "grid", gap: 6 }}>
                            <span style={sectionLabel()}>Currency</span>
                            <input
                              style={billingInputStyle()}
                              value={collectionInstructionDraft.currency}
                              onChange={(event) => updateCollectionInstructionDraft("currency", event.target.value)}
                              placeholder="GBP"
                            />
                          </label>
                          <div style={{ display: "grid", gap: 6 }}>
                            <span style={sectionLabel()}>Visibility</span>
                            <div style={{ ...billingInputStyle(), display: "flex", alignItems: "center" }}>
                              Public QR
                            </div>
                          </div>
                        </div>
                        <label style={{ display: "grid", gap: 6 }}>
                          <span style={sectionLabel()}>Approved payment page</span>
                          <input
                            style={billingInputStyle()}
                            value={collectionInstructionDraft.external_payment_url}
                            onChange={(event) => updateCollectionInstructionDraft("external_payment_url", event.target.value)}
                            placeholder="https://..."
                          />
                        </label>
                        <label style={{ display: "grid", gap: 6 }}>
                          <span style={sectionLabel()}>Receiving account label</span>
                          <input
                            style={billingInputStyle()}
                            value={collectionInstructionDraft.receiving_account_label}
                            onChange={(event) => updateCollectionInstructionDraft("receiving_account_label", event.target.value)}
                            placeholder="Approved receiving account"
                          />
                        </label>
                        <div style={{ ...helperText(), fontSize: 12.5 }}>
                          Receiving account label is for admin context only. Public QR pages do not expose raw account details; attach an approved payment page when the organisation has one.
                        </div>
                        <StableButton
                          type="button"
                          kind="primary"
                          fullWidth
                          stableHeight={44}
                          debugId="community-domain-dashboard.collection-publish"
                          busy={busyCollectionInstruction}
                          disabled={!isAdmin || paymentsContributionsOff || busyCollectionInstruction}
                          onClick={generateCollectionInstruction}
                        >
                          Publish Collection QR
                        </StableButton>
                      </div>
                    ) : null}
                  </div>
                  </>
                ) : null}
                {!isActiveLaneReadinessLoading && activeLane === "modules" ? (
                  <Suspense
                    fallback={
                      <div style={{ ...helperText(), marginTop: 4 }}>
                        Loading service focus...
                      </div>
                    }
                  >
                    <CommunityDomainServiceFocusPanel
                      data={{
                        activeServiceDetail,
                        appealReadiness,
                        billingStatus: status.billing_status,
                        complianceMap,
                        configurationMap,
                        economicParticipation,
                        evidenceRecordReadiness,
                        evidenceReleaseReadiness,
                        helperText,
                        iconFrame,
                        iconHeaderStyle,
                        moduleKeys,
                        moduleScopeReadiness,
                        networkExchangeMap,
                        networkPresence,
                        nodeAnalyticsMap,
                        nodeCommunicationMap,
                        nodeEvidenceAuthorityMap,
                        nodePrivacyMap,
                        nodeServiceMap,
                        nodeTrustMap,
                        nodeVaultMap,
                        notificationScopeReadiness,
                        packageBillingAdminAction,
                        packageBillingStatusFacts,
                        packageCapacityFacts,
                        packageTariffBoundaryText,
                        professionalMarketplaceFacts,
                        quote,
                        recordPrivacyMap,
                        sectionLabel,
                        servicePacketChooserOpen,
                        serviceRuleDetailsOpen,
                        serviceSettingsProjection,
                        serviceStageChooserOpen,
                        setActiveServiceDetail,
                        setGovernanceTaskChooserOpen,
                        setMemberPacketChooserOpen,
                        setRealLifeRecordTypeChooserOpen,
                        setServicePacketChooserOpen,
                        setServiceRuleDetailsOpen,
                        setServiceStageChooserOpen,
                        setStructurePacketChooserOpen,
                        softCard,
                        statusBadge,
                        trustMobility,
                        trustRelayReadiness,
                      }}
                    />
                  </Suspense>
                ) : null}
                {!isActiveLaneReadinessLoading && activeLane === "structure" ? (
                  <Suspense
                    fallback={
                      <div style={{ ...helperText(), marginTop: 4 }}>
                        Loading structure focus...
                      </div>
                    }
                  >
                    <CommunityDomainStructureFocusPanel
                      data={{
                        activeStructureDetail,
                        activityGroupReadiness,
                        activityMap,
                        helperText,
                        nodeActivityMap,
                        nodeAutonomyMap,
                        nodeDomainBoundaryMap,
                        nodeEconomicMap,
                        nodePaidActivityMap,
                        nodeScheduledActivityMap,
                        nodeTree,
                        rolloutPlan,
                        sectionLabel,
                        setActiveStructureDetail,
                        setGovernanceTaskChooserOpen,
                        setMemberPacketChooserOpen,
                        setRealLifeRecordTypeChooserOpen,
                        setStructurePacketChooserOpen,
                        setStructureStageChooserOpen,
                        softCard,
                        structurePacketChooserOpen,
                        structureStageChooserOpen,
                      }}
                    />
                  </Suspense>
                ) : null}
                {!isActiveLaneReadinessLoading && activeLane === "governance" ? (
                  <Suspense
                    fallback={
                      <div style={{ ...softCard(), ...helperText() }}>
                        Loading governance focus...
                      </div>
                    }
                  >
                    <CommunityDomainGovernanceFocusPanel
                      data={{
                        isAdmin,
                        activeGovernanceTask,
                        activeDirectorSummaryTask,
                        activeSponsorSummaryTask,
                        governanceGroupChooserOpen,
                        governanceTaskChooserOpen,
                        directorSummaryTaskChooserOpen,
                        sponsorSummaryTaskChooserOpen,
                        governanceReadinessProps: {
                          isAdmin,
                          membershipAccessRequests,
                          governanceAttentionCount,
                          institutionalOpenReviewCount,
                          governanceApprovedCount,
                          delegationMap,
                          governanceCoverage,
                        },
                        periodSummary,
                        sponsorSummary,
                        busySponsorExportCopy,
                        busyCommunityValueReportPdf,
                        communityValueReportAudience,
                        communityValueReportPeriod,
                        copySponsorExportPack,
                        downloadCommunityValueReportPdf,
                        setActiveDirectorSummaryTask,
                        setActiveSponsorSummaryTask,
                        setCommunityValueReportAudience,
                        setCommunityValueReportPeriod,
                        setDirectorSummaryTaskChooserOpen,
                        setSponsorSummaryTaskChooserOpen,
                        setGovernanceGroupChooserOpen,
                        setGovernanceTaskChooserOpen,
                        selectGovernanceTask,
                        realLifeRecordData: ({
                          activeActivityRecordStage,
                          activeActivityRecordTask,
                          activeBeneficiaryOutcomeRecordStage,
                          activeBeneficiaryOutcomeTask,
                          activeGovernanceTask,
                          activeRealLifeRecordTask,
                          activityCatalogueOptions,
                          activityDraft,
                          activityRecordStageChooserOpen,
                          activityRecordTaskChooserOpen,
                          activityRows,
                          activityAttentionRows,
                          activityAttentionSummary,
                          attendanceSessionCopied,
                          attendanceSessionDraft,
                          attendanceSessionRows,
                          domainMemberRows,
                          domainNotices,
                          domainNoticesLoading,
                          schoolFeeExpectedPaymentRows,
                          schoolFeeExpectedPaymentSummary,
                          schoolGuardianContactRows,
                          schoolGuardianContactSummary,
                          responseChannelCopied,
                          responseChannelDraft,
                          responseChannelRows,
                          beneficiaryContactConsentDraftByOutcomeId,
                          beneficiaryContactConsentWithdrawalDraftByOutcomeId,
                          beneficiaryCorrectionDecisionByOutcomeId,
                          beneficiaryCorrectionNoteByOutcomeId,
                          beneficiaryDeliveryPackByOutcomeId,
                          beneficiaryDeliveryReceiptCorrectionDraftByOutcomeId,
                          beneficiaryDeliveryReceiptDraftByOutcomeId,
                          beneficiaryOutcomeConfirmationActionById,
                          beneficiaryOutcomeConfirmationActionChooserOpenById,
                          beneficiaryOutcomeConfirmationActionOpenById,
                          beneficiaryOutcomeContactActionById,
                          beneficiaryOutcomeContactActionChooserOpenById,
                          beneficiaryOutcomeContactActionOpenById,
                          beneficiaryOutcomeDeliveryNotesOpenById,
                          beneficiaryOutcomeDraft,
                          beneficiaryOutcomeReceiptFormOpenById,
                          beneficiaryOutcomeRecentPacketById,
                          beneficiaryOutcomeRecentPacketChooserOpenById,
                          beneficiaryOutcomeRecordStageChooserOpen,
                          beneficiaryOutcomeRows,
                          beneficiaryOutcomeSummaryDetailsOpenById,
                          beneficiaryOutcomeTaskChooserOpen,
                          billingInputStyle,
                          domainType: cleanText(domain?.domain_type),
                          templateKey: cleanText(domain?.template_key || template?.key || domain?.domain_type),
                          busyActivityRecord,
                          busyAttendanceSession,
                          busySchoolFeeExpectedPayment,
                          busySchoolGuardianContact,
                          busyBeneficiaryOutcomeRecord,
                          busyOutcomeConfirmationLinkId,
                          busyOutcomeContactConsentId,
                          busyOutcomeContactConsentWithdrawalId,
                          busyOutcomeCorrectionReviewId,
                          busyOutcomeDeliveryReceiptCorrectionId,
                          busyOutcomeDeliveryReceiptId,
                          busyOutcomeProviderSendId,
                          busyResponseChannel,
                          checkBeneficiaryOutcomeProviderSend,
                          cleanText,
                          compactStatus,
                          correctBeneficiaryOutcomeDeliveryReceipt,
                          acknowledgeDomainNotice,
                          copyLatestAttendanceLink,
                          copyLatestResponseLink,
                          createSchoolFeeExpectedPayment,
                          bulkOpenSchoolFeeExpectedPayments,
                          logSchoolFeePaymentProof,
                          recordSchoolGuardianContact,
                          createBeneficiaryOutcomeConfirmationLink,
                          emptyBeneficiaryContactConsentDraft,
                          emptyBeneficiaryContactConsentWithdrawalDraft,
                          emptyBeneficiaryDeliveryReceiptCorrectionDraft,
                          emptyBeneficiaryDeliveryReceiptDraft,
                          helperText,
                          iconFrame,
                          iconHeaderStyle,
                          isAdmin,
                          latestAttendancePublicUrl,
                          latestResponsePublicUrl,
                          noticeDateLabel,
                          openMemberRoster: () => openMemberFocus("roster"),
                          realLifeRecordTypeChooserOpen,
                          recordBeneficiaryOutcomeContactConsent,
                          recordBeneficiaryOutcomeDeliveryReceipt,
                          sectionLabel,
                          generateAttendanceSession,
                          recordAdminAttendanceCheckin,
                          recordAdminAttendanceCardCheckin,
                          recordSchoolAttendanceParentNotification,
                          generateResponseChannel,
                          shareLatestResponseViaWhatsApp,
                          setActiveActivityRecordStage,
                          setActiveActivityRecordTask,
                          setActiveBeneficiaryOutcomeRecordStage,
                          setActiveBeneficiaryOutcomeTask,
                          setActiveRealLifeRecordTask,
                          setActivityRecordStageChooserOpen,
                          setActivityRecordTaskChooserOpen,
                          setBeneficiaryDeliveryReceiptCorrectionDraftByOutcomeId,
                          setBeneficiaryOutcomeConfirmationActionById,
                          setBeneficiaryOutcomeConfirmationActionChooserOpenById,
                          setBeneficiaryOutcomeConfirmationActionOpenById,
                          setBeneficiaryOutcomeContactActionById,
                          setBeneficiaryOutcomeContactActionChooserOpenById,
                          setBeneficiaryOutcomeContactActionOpenById,
                          setBeneficiaryOutcomeDeliveryNotesOpenById,
                          setBeneficiaryOutcomeReceiptFormOpenById,
                          setBeneficiaryOutcomeRecentPacketById,
                          setBeneficiaryOutcomeRecentPacketChooserOpenById,
                          setBeneficiaryOutcomeRecordStageChooserOpen,
                          setBeneficiaryOutcomeSummaryDetailsOpenById,
                          setBeneficiaryOutcomeTaskChooserOpen,
                          setRealLifeRecordTypeChooserOpen,
                          softCard,
                          statusBadge,
                          subjectReferenceLabel,
                          submitBeneficiaryOutcomeCorrectionReview,
                          submitCommunityDomainActivityRecord,
                          submitCommunityDomainBeneficiaryOutcomeRecord,
                          updateActivityDraft,
                          updateAttendanceSessionDraft,
                          updateResponseChannelDraft,
                          updateBeneficiaryContactConsentDraft,
                          updateBeneficiaryContactConsentWithdrawalDraft,
                          updateBeneficiaryCorrectionDecision,
                          updateBeneficiaryCorrectionNote,
                          updateBeneficiaryDeliveryReceiptDraft,
                          updateBeneficiaryOutcomeDraft,
                          withdrawBeneficiaryOutcomeContactConsent,
                        } satisfies RealLifeRecordPanelData),
                        accessRequestsPanelProps: {
                          embedded: true,
                          membershipAccessRequests,
                          loadingQueue,
                          busyReviewId,
                          onApproveOnly: (review) => approveAccessRequest(review, false),
                          onRequestChanges: requestChangesForAccessRequest,
                          onDecline: declineAccessRequest,
                          onApproveAndApply: (review) => approveAccessRequest(review, true),
                          onApplyApproved: applyApprovedAccessRequest,
                          onRefresh: refreshReviewerQueue,
                          onOpenInvite: openSetupFirstCircle,
                        },
                      }}
                    />
                  </Suspense>
                ) : null}
                {!isActiveLaneReadinessLoading && activeLane === "members" ? (
                  <Suspense
                    fallback={
                      <div style={{ ...softCard(), ...helperText() }}>
                        Loading member focus...
                      </div>
                    }
                  >
                    <CommunityDomainMemberFocusPanel
                      data={{
                        activeMemberDetail,
                        activeMemberRosterTask,
                        busyMemberStatusId,
                        changeDomainMemberStatus,
                        cleanText,
                        compactStatus,
                        communityDomainId,
                        counts,
                        domain,
                        domainMemberRows,
                        helperText,
                        iconFrame,
                        iconHeaderStyle,
                        isAdmin,
                        memberPacketChooserOpen,
                        memberRosterSummaryRows,
                        memberRosterTaskChooserOpen,
                        memberStageChooserOpen,
                        memberVerificationMap,
                        nodeParticipationMap,
                        placementSummary,
                        sectionLabel,
                        setActiveMemberDetail,
                        setActiveMemberRosterTask,
                        setGovernanceTaskChooserOpen,
                        setMemberPacketChooserOpen,
                        setMemberRosterTaskChooserOpen,
                        setMemberStageChooserOpen,
                        setRealLifeRecordTypeChooserOpen,
                        softCard,
                      }}
                    />
                  </Suspense>
                ) : null}
              </div>
            </div>
          </section>
          ) : null}

          {showOtherDomainToolsEntry ? (
            <section style={whiteCard()}>
              <div style={{ display: "grid", gap: 10 }}>
                <div style={sectionLabel()}>Other domain tools</div>
                <h2 style={{ margin: 0, fontSize: 22, lineHeight: 1.12 }}>
                  {domainOperational ? "More operating tools." : "More tools."}
                </h2>
                <div style={helperText()}>
                  {domainOperational
                    ? "Open only when you need another operating area, notices, access, or deeper checks."
                    : "Open only when you need notices, access, or deeper checks."}
                </div>
                <StableButton
                  type="button"
                  kind={showAdvancedTools ? "secondary" : "primary"}
                  fullWidth
                  debugId="community-domain-dashboard.advanced-tools-toggle"
                  onClick={() =>
                    setShowAdvancedTools((current) => {
                      const next = !current;
                      if (next) {
                        focusWorkSurfaceAfterOpenRef.current = true;
                        setSetupWorkspaceOpen(false);
                        setOperatingAreaPickerOpen(false);
                        setSetupJourneyMode("setup");
                        setCommandGuidanceOpen(false);
                        setWorkSurfaceNotesOpen(false);
                        setOperatingSummaryNotesOpen(false);
                        setSetupOverviewGroupChooserOpen(false);
                        setSetupOverviewTaskChooserOpen(false);
                        setSetupNoticeTaskChooserOpen(false);
                        setSetupLaunchProgressOpen(false);
                        setSetupLaunchEditOpen(false);
                        setSetupEvidenceListOpen(false);
                        setServicePacketChooserOpen(false);
                        setStructurePacketChooserOpen(false);
                        setMemberPacketChooserOpen(false);
                        setGovernanceTaskChooserOpen(false);
                        setRealLifeRecordTypeChooserOpen(false);
                        setActiveLane(cleanText(otherToolsLaneKey, primaryActionLaneKey));
                      }
                      return next;
                    })
                  }
                >
                  {showAdvancedTools
                    ? "Hide areas"
                    : domainOperational
                      ? "Open operating areas"
                      : "Open service areas"}
                </StableButton>
              </div>
            </section>
          ) : null}

        </>
      ) : null}
    </main>
  );
}
