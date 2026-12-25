import React, { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import ExplainToggle from "../components/ExplainToggle";
import PageTopNav from "../components/PageTopNav";
import PaymentProofSubmissionPanel from "../components/PaymentProofSubmissionPanel";
import { PrimaryButton, SecondaryButton, StableCtaLink, SubtleButton } from "../components/StableButton";
import { GsnLegacyIcon, type GsnIconName } from "../components/GsnLegacyIcon";
import {
  institutionalInnerCard,
  institutionalPageCard,
  institutionalSoftCard,
  institutionalStatTile,
} from "../lib/institutionalSurface";
import {
  paymentRecordStatusLabel,
  supportRecordStatusLabel,
} from "../lib/paymentStatusLanguage";
import {
  createRepaymentClaim,
  createLoanInstruction,
  getCurrentClan,
  getLoanSummary,
  getMe,
  getSelectedClanId,
  listExpectedPayments,
  listMyPaymentInstructionExpectedPayments,
  safeCopy,
} from "../lib/api";
import { resolveCtaTarget, type CtaIntent } from "../lib/ctaTargets";
import { buildGsnPaymentInstructionPackage } from "../lib/gsnSnapshotPaper";
import { buildRepaymentScheduleState } from "../lib/repaymentSchedule";

type NoticeTone = "success" | "error";
type RepaymentMode = "full" | "part";

type LoanInstruction = {
  expected_payment_id?: number;
  reference?: string | null;
  reference_display?: string | null;
  reference_normalized?: string | null;
  loan_id?: number;
  amount?: string | number | null;
  expected_total_amount?: string | number | null;
  expected_remaining_amount?: string | number | null;
  currency?: string | null;
  due_at?: string | null;
  settlement?: {
    railName?: string | null;
    bankName?: string | null;
    accountName?: string | null;
    accountNumber?: string | null;
    sortCode?: string | null;
  } | null;
};

type ExpectedPaymentRow = {
  id?: number | string | null;
  expected_type?: string | null;
  status?: string | null;
  amount?: string | number | null;
  paid_amount?: string | number | null;
  remaining_amount?: string | number | null;
  currency?: string | null;
  reference_display?: string | null;
  reference_normalized?: string | null;
  due_at?: string | null;
  created_at?: string | null;
  bank_event_id?: number | string | null;
  payment_stage?: string | null;
  payment_status_label?: string | null;
  bank_authentication_guidance?: string | null;
  meta?: any;
  meta_json?: any;
  loan_id?: number | string | null;
};

type CollapseState = {
  overview: boolean;
  instruction: boolean;
  result: boolean;
  routes: boolean;
};

function normalizeLoanInstruction(value: any): LoanInstruction | null {
  if (!value || typeof value !== "object") return null;

  const source = value.settlement;
  if (!source || typeof source !== "object") return value as LoanInstruction;

  return {
    ...value,
    settlement: {
      ...source,
      railName: firstTruthy(source.railName, source.rail_name) || null,
      bankName: firstTruthy(source.bankName, source.bank_name) || null,
      accountName: firstTruthy(source.accountName, source.account_name) || null,
      accountNumber: firstTruthy(source.accountNumber, source.account_number) || null,
      sortCode: firstTruthy(source.sortCode, source.sort_code) || null,
    },
  } as LoanInstruction;
}

function safeStr(value: unknown): string {
  return String(value ?? "").trim();
}

function firstTruthy(...values: unknown[]): string {
  for (const value of values) {
    const text = safeStr(value);
    if (text) return text;
  }
  return "";
}

function n(value: unknown): number {
  const raw = safeStr(value).replace(/,/g, "");
  const num = Number(raw);
  return Number.isFinite(num) ? num : 0;
}

function fmtMoney(value: unknown, currency: string): string {
  return `${n(value).toFixed(2)} ${currency}`;
}

function safeDateTime(value: unknown): string {
  const raw = safeStr(value);
  if (!raw) return "Not set";
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return date.toLocaleString();
}

function lc(value: unknown): string {
  return safeStr(value).toLowerCase();
}

function safeMeta(value: unknown): Record<string, any> {
  if (!value) return {};
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof value === "object" && !Array.isArray(value) ? (value as Record<string, any>) : {};
}

function pageCard(bg = "#FFFFFF"): React.CSSProperties {
  return {
    ...institutionalPageCard(bg),
    padding: 22,
    background:
      bg === "#FFFFFF"
        ? "linear-gradient(180deg, rgba(8,17,31,0.98) 0%, rgba(11,31,51,0.97) 56%, rgba(23,54,84,0.95) 100%)"
        : bg,
    border: "1px solid rgba(123,161,204,0.20)",
    boxShadow: "0 22px 48px rgba(2,6,23,0.22), 0 6px 14px rgba(15,23,42,0.05)",
  };
}

function softCard(bg = "#F8FBFF"): React.CSSProperties {
  return {
    ...institutionalSoftCard(bg),
    background:
      bg === "#F8FBFF"
        ? "linear-gradient(180deg, rgba(13,28,45,0.96) 0%, rgba(18,40,64,0.94) 100%)"
        : bg,
    border: "1px solid rgba(123,161,204,0.16)",
    boxShadow: "0 14px 30px rgba(2,6,23,0.18), inset 0 1px 0 rgba(255,255,255,0.06)",
  };
}

function innerCard(bg = "#FFFFFF"): React.CSSProperties {
  return {
    ...institutionalInnerCard(bg),
    background:
      bg === "#FFFFFF"
        ? "linear-gradient(180deg, rgba(15,33,54,0.94) 0%, rgba(21,45,71,0.92) 100%)"
        : bg,
    border: "1px solid rgba(123,161,204,0.14)",
    boxShadow: "0 14px 28px rgba(2,6,23,0.16), inset 0 1px 0 rgba(255,255,255,0.06)",
  };
}

function statTile(bg = "#FFFFFF"): React.CSSProperties {
  return {
    ...institutionalStatTile(bg),
    background:
      bg === "#FFFFFF"
        ? "linear-gradient(180deg, rgba(15,33,54,0.94) 0%, rgba(21,45,71,0.92) 100%)"
        : bg,
    border: "1px solid rgba(123,161,204,0.14)",
    boxShadow: "0 14px 28px rgba(2,6,23,0.16), inset 0 1px 0 rgba(255,255,255,0.06)",
  };
}

function sectionLabel(): React.CSSProperties {
  return {
    fontSize: 12,
    color: "#9CB4CF",
    fontWeight: 1000,
    letterSpacing: 0,
    textTransform: "uppercase",
  };
}

function helperText(): React.CSSProperties {
  return {
    color: "#C8D8EA",
    fontSize: 14.5,
    lineHeight: 1.45,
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
    background: primary ? "rgba(32,76,133,0.36)" : "rgba(255,255,255,0.08)",
    border: primary
      ? "1px solid rgba(123,161,204,0.24)"
      : "1px solid rgba(123,161,204,0.14)",
    color: primary ? "#CFE3FF" : "#E6EEF8",
    fontSize: 12,
    fontWeight: 1000,
    whiteSpace: "normal",
  };
}

function noticeCard(tone: NoticeTone): React.CSSProperties {
  return {
    ...pageCard(tone === "error" ? "#FEF2F2" : "#F3FBF5"),
    border:
      tone === "error"
        ? "1px solid rgba(239,68,68,0.16)"
        : "1px solid rgba(34,197,94,0.16)",
    color: tone === "error" ? "#991B1B" : "#166534",
    fontWeight: 800,
  };
}

function collapseToggle(): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    height: 52,
    minHeight: 52,
    maxHeight: 52,
    minWidth: 124,
    padding: "9px 13px",
    borderRadius: 12,
    border: "1px solid rgba(121,149,190,0.20)",
    background:
      "linear-gradient(180deg, rgba(15,33,54,0.94) 0%, rgba(21,45,71,0.92) 100%)",
    color: "#E6EEF8",
    fontWeight: 800,
    fontSize: 13,
    textAlign: "center",
    cursor: "pointer",
    whiteSpace: "nowrap",
    overflowWrap: "normal",
    flex: "0 0 auto",
    transition: "none",
    boxShadow: "0 12px 24px rgba(2,6,23,0.16), inset 0 1px 0 rgba(255,255,255,0.06)",
  };
}

function amountInput(): React.CSSProperties {
  return {
    width: "100%",
    minWidth: 0,
    boxSizing: "border-box",
    borderRadius: 14,
    border: "1px solid rgba(123,161,204,0.20)",
    background: "rgba(255,255,255,0.96)",
    color: "#07172C",
    padding: "12px 13px",
    fontSize: 16,
    fontWeight: 900,
    outline: "none",
  };
}

function actionText(name: GsnIconName, label: string): React.ReactNode {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        minWidth: 0,
        whiteSpace: "nowrap",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 28,
          height: 28,
          borderRadius: 11,
          display: "grid",
          placeItems: "center",
          flex: "0 0 auto",
          color: "#0B4EA2",
          background:
            "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(246,250,255,0.86) 100%)",
          border: "1px solid rgba(12,41,71,0.08)",
          boxShadow:
            "0 9px 18px rgba(2,6,23,0.12), inset 0 1px 0 rgba(255,255,255,0.86)",
        }}
      >
        <GsnLegacyIcon name={name} size={26} />
      </span>
      <span>{label}</span>
    </span>
  );
}

function communityName(currentClan: any): string {
  return (
    firstTruthy(
      currentClan?.marketplace_name,
      currentClan?.name,
      currentClan?.display_name,
      currentClan?.title
    ) || "Selected community"
  );
}

function communityPublicId(currentClan: any): string {
  return (
    firstTruthy(
      currentClan?.community_code,
      currentClan?.community?.community_code,
      currentClan?.profile?.community_code,
      currentClan?.marketplace?.community_code
    ) || "No community ID yet"
  );
}

function communityRole(currentClan: any): string {
  return (
    firstTruthy(
      currentClan?.role,
      currentClan?.member_role,
      currentClan?.membership_role,
      currentClan?.participant_role
    ) || ""
  );
}

function communityImageSrc(currentClan: any): string {
  return firstTruthy(
    currentClan?.community_image_url,
    currentClan?.profile_image_url,
    currentClan?.marketplace_image_url,
    currentClan?.cover_image_url,
    currentClan?.banner_url,
    currentClan?.image_url,
    currentClan?.logo_url
  );
}

function defaultCollapseState(): CollapseState {
  return {
    overview: true,
    instruction: true,
    result: true,
    routes: true,
  };
}

function routeTarget(
  intent: CtaIntent,
  communityId: number,
  debugId: string,
  extra: { loanId?: number | string } = {}
): string {
  return resolveCtaTarget(intent, { communityId, debugId, ...extra }).to as string;
}

export default function RepaymentPage() {
  const { loanId } = useParams<{ loanId?: string }>();
  const numericLoanId = Number(loanId || 0);

  const [isCompact, setIsCompact] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.innerWidth <= 980;
  });

  const [collapsed, setCollapsed] = useState<CollapseState>(defaultCollapseState());
  const [loading, setLoading] = useState(true);
  const [generatingInstruction, setGeneratingInstruction] = useState(false);
  const [declaringPayment, setDeclaringPayment] = useState(false);
  const [notice, setNotice] = useState<{ tone: NoticeTone; text: string } | null>(null);

  const [me, setMe] = useState<any>(null);
  const [currentClan, setCurrentClan] = useState<any>(null);
  const [summary, setSummary] = useState<any>(null);
  const [instruction, setInstruction] = useState<LoanInstruction | null>(null);
  const [repaymentMode, setRepaymentMode] = useState<RepaymentMode>("full");
  const [partAmount, setPartAmount] = useState("");
  const [paymentConfirmedAt, setPaymentConfirmedAt] = useState<string | null>(null);
  const [expectedPayments, setExpectedPayments] = useState<ExpectedPaymentRow[]>([]);
  const [phonePartPaymentOpen, setPhonePartPaymentOpen] = useState(false);
  const [phonePaymentDetailsOpen, setPhonePaymentDetailsOpen] = useState(false);
  const [phoneMoreOpen, setPhoneMoreOpen] = useState(false);
  const selectedClanId = Number(getSelectedClanId() || 0);
  const activeCommunityId = Number(summary?.clan_id || currentClan?.id || currentClan?.clan_id || selectedClanId || 0);
  const routes = useMemo(
    () => ({
      dashboard: routeTarget("dashboard", activeCommunityId, "repayment.route.dashboard"),
      loans: routeTarget("loans", activeCommunityId, "repayment.route.loans"),
      finance: routeTarget("finance", activeCommunityId, "repayment.route.finance"),
      loanSummary:
        numericLoanId > 0
          ? routeTarget("loanSummary", activeCommunityId, "repayment.route.loan-summary", {
              loanId: numericLoanId,
            })
          : routeTarget("loans", activeCommunityId, "repayment.route.loan-summary-fallback"),
    }),
    [activeCommunityId, numericLoanId]
  );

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
    const timer = window.setTimeout(() => setNotice(null), 2600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    setInstruction(null);
    setPaymentConfirmedAt(null);
    setRepaymentMode("full");
    setPartAmount("");
    setPhonePartPaymentOpen(false);
    setPhonePaymentDetailsOpen(false);
    setPhoneMoreOpen(false);
    setNotice(null);
  }, [numericLoanId]);

  useEffect(() => {
    let alive = true;

    async function loadPage() {
      setLoading(true);
      try {
        const [meRes, clanRes, summaryRes] = await Promise.all([
          getMe().catch(() => null),
          getCurrentClan().catch(() => null),
          numericLoanId > 0 ? getLoanSummary(numericLoanId).catch(() => null) : Promise.resolve(null),
        ]);

        if (!alive) return;
        setMe(meRes || null);
        setCurrentClan(clanRes || null);
        setSummary(summaryRes || null);
      } finally {
        if (alive) setLoading(false);
      }
    }

    void loadPage();
    return () => {
      alive = false;
    };
  }, [numericLoanId]);

  useEffect(() => {
    let alive = true;

    async function loadExpected() {
      const clanId = Number(summary?.clan_id || currentClan?.id || currentClan?.clan_id || 0);
      if (clanId <= 0 || numericLoanId <= 0) {
        if (alive) setExpectedPayments([]);
        return;
      }

      try {
        const accountIsAdmin =
          lc(firstTruthy(me?.role, me?.account_role, me?.user_role)) === "admin";
        const communityIsAdmin = lc(communityRole(currentClan)) === "admin";
        const res = await (accountIsAdmin || communityIsAdmin
          ? listExpectedPayments({
              clan_id: clanId,
              expected_type: "repayment",
              limit: 100,
            })
          : listMyPaymentInstructionExpectedPayments({
              clan_id: clanId,
              expected_type: "repayment",
              limit: 100,
            })
        ).catch(() => null);

        if (!alive) return;
        const items = Array.isArray(res)
          ? res
          : Array.isArray((res as any)?.items)
          ? (res as any).items
          : Array.isArray((res as any)?.data?.items)
          ? (res as any).data.items
          : [];
        setExpectedPayments(items as ExpectedPaymentRow[]);
      } catch {
        if (alive) setExpectedPayments([]);
      }
    }

    void loadExpected();
    return () => {
      alive = false;
    };
  }, [summary, currentClan, me, numericLoanId, instruction, paymentConfirmedAt]);

  const currency = firstTruthy(summary?.currency, "NGN");
  const loanStatus = lc(summary?.status);
  const canRepay =
    loanStatus === "approved" || loanStatus === "disbursed" || loanStatus === "active";
  const repaymentTaskActive = canRepay && !paymentConfirmedAt;

  const memberName =
    firstTruthy(
      me?.display_name,
      me?.nickname,
      me?.name,
      me?.first_name,
      me?.email
    ) || "Member";

  const gmfnId = firstTruthy(me?.gmfn_id, "Not issued yet");
  const communityLabel = communityName(currentClan);
  const communityCode = communityPublicId(currentClan);
  const memberRole = communityRole(currentClan);
  const pictureSrc = communityImageSrc(currentClan);

  const outstandingAmount = useMemo(() => {
    if (summary?.remaining_amount !== undefined && summary?.remaining_amount !== null) {
      return Math.max(0, n(summary.remaining_amount));
    }
    return n(summary?.amount);
  }, [summary]);

  const requestedRepaymentAmount = useMemo(() => {
    if (repaymentMode === "full") return outstandingAmount;
    const requested = n(partAmount);
    if (requested <= 0) return 0;
    return Math.min(requested, outstandingAmount);
  }, [outstandingAmount, partAmount, repaymentMode]);

  const repaymentModeText =
    repaymentMode === "full"
      ? "Pay the full remaining balance. This support closes only after finance or an admin confirms the money received."
      : "Pay one part now. GSN records the part payment and keeps the remaining balance visible for the next repayment.";

  const currentExpectedPayment = useMemo(() => {
    const instructionExpectedId = Number(instruction?.expected_payment_id || 0);
    const instructionReference = firstTruthy(
      instruction?.reference_normalized,
      instruction?.reference_display,
      instruction?.reference
    ).toUpperCase();

    return (
      expectedPayments.find((item) => {
        const itemId = Number(item?.id || 0);
        const itemLoanId =
          Number(item?.loan_id || item?.meta?.loan_id || item?.meta_json?.loan_id || 0);
        const itemReference = firstTruthy(
          item?.reference_normalized,
          item?.reference_display
        ).toUpperCase();

        if (instructionExpectedId > 0 && itemId === instructionExpectedId) return true;
        if (instructionReference && itemReference && itemReference === instructionReference) return true;
        if (itemLoanId > 0 && itemLoanId === numericLoanId) return true;
        return false;
      }) || null
    );
  }, [expectedPayments, instruction, numericLoanId]);

  const currentExpectedPaymentMeta = useMemo(
    () => safeMeta(currentExpectedPayment?.meta ?? currentExpectedPayment?.meta_json),
    [currentExpectedPayment]
  );
  const plannedInstallments = useMemo(() => {
    const items = currentExpectedPaymentMeta?.planned_installments;
    return Array.isArray(items) ? items : [];
  }, [currentExpectedPaymentMeta]);
  const repaymentScheduleState = useMemo(
    () =>
      buildRepaymentScheduleState(
        plannedInstallments,
        currentExpectedPayment?.paid_amount,
        new Date(),
        summary?.repayment_clock_started !== false
      ),
    [plannedInstallments, currentExpectedPayment?.paid_amount, summary?.repayment_clock_started]
  );
  const nextPlannedInstallment = repaymentScheduleState.next;
  const repaymentPlanTruth =
    plannedInstallments.length > 0
      ? summary?.repayment_clock_started === false
        ? "The repayment clock starts only after verified disbursement; no arrears are counted while this support awaits money movement."
        : `GSN has recorded ${plannedInstallments.length} planned repayment step${
            plannedInstallments.length === 1 ? "" : "s"
          }; ${repaymentScheduleState.paidCount} paid and ${repaymentScheduleState.arrearsCount} in arrears. The next amount reflects trusted payments already applied.`
      : "Part payment is supported here. GSN keeps the remaining balance visible until finance confirms the payments.";

  const currentExpectedPaymentStatusLabel = currentExpectedPayment
    ? firstTruthy(
        currentExpectedPayment.payment_status_label,
        paymentRecordStatusLabel(
          currentExpectedPayment.status ||
            currentExpectedPayment.payment_stage ||
            "expected"
        )
      )
    : "";
  const currentExpectedPaymentIsComplete =
    lc(currentExpectedPayment?.payment_stage) === "completed" ||
    ["confirmed", "applied"].includes(lc(currentExpectedPayment?.status));
  const currentExpectedPaymentGuidance = currentExpectedPayment
    ? firstTruthy(
        currentExpectedPayment.bank_authentication_guidance,
        currentExpectedPaymentIsComplete
          ? "GSN has matched the bank or payment-provider confirmation."
          : "Complete the payment with your bank or provider. GSN will update this record after reconciliation."
      )
    : "";

  const repaymentChoiceLabel =
    repaymentMode === "full" ? "Full balance" : "Part payment";
  const selectedRepaymentAmountText =
    repaymentMode === "part" && requestedRepaymentAmount <= 0
      ? "Enter amount"
      : fmtMoney(requestedRepaymentAmount, currency);
  const instructionExpectedTotalText = firstTruthy(
    instruction?.expected_total_amount,
    currentExpectedPayment?.amount
  );
  const instructionExpectedRemainingText = firstTruthy(
    instruction?.expected_remaining_amount,
    currentExpectedPayment?.remaining_amount
  );

  const routeState = useMemo(() => {
    if (!numericLoanId || !summary) {
      return {
        toneBg: "#FEF2F2",
        toneBorder: "1px solid rgba(239,68,68,0.16)",
        toneText: "#991B1B",
        step: "Start here",
        title: "Choose a support record first.",
        detail: "Open a support record so the payment is tied to the right request.",
      };
    }

    if (!canRepay) {
      return {
        toneBg: "#FFFBEF",
        toneBorder: "1px solid rgba(245,158,11,0.16)",
        toneText: "#92400E",
        step: "Not ready",
        title: "Repayment is not ready yet.",
        detail: "This support must reach the payment stage first.",
      };
    }

    if (!instruction) {
      return {
        toneBg: "#F8FBFF",
        toneBorder: "1px solid rgba(11,99,209,0.12)",
        toneText: "#0B63D1",
        step: "Next step",
        title: "Get the payment details.",
        detail: "GSN will show the bank details and exact reference for this support.",
      };
    }

    if (!paymentConfirmedAt) {
      return {
        toneBg: "#F8FBFF",
        toneBorder: "1px solid rgba(11,99,209,0.12)",
        toneText: "#0B63D1",
        step: "Payment details",
        title: "Send the selected amount.",
        detail: "Use the exact reference below, then tell GSN after you have sent the money.",
      };
    }

    return {
      toneBg: "#FFFBEF",
      toneBorder: "1px solid rgba(245,158,11,0.16)",
      toneText: "#92400E",
      step: "Checking payment",
      title: "Payment is being checked.",
      detail: "GSN recorded what you reported. Finance or an admin must still match it to the money received.",
    };
  }, [numericLoanId, summary, canRepay, instruction, paymentConfirmedAt]);

  const routeStateUsesLightCard = routeState.toneBg !== "#F8FBFF";
  const routeStateLabelStyle = routeStateUsesLightCard
    ? { ...sectionLabel(), color: routeState.toneText }
    : sectionLabel();
  const routeStateHelperColor = routeStateUsesLightCard ? "#0B1F33" : "#F8FBFF";

  function toggleSection(key: keyof CollapseState) {
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function clearGeneratedInstruction() {
    setInstruction(null);
    setPaymentConfirmedAt(null);
    setNotice(null);
  }

  function handleRepaymentModeChange(nextMode: RepaymentMode) {
    setRepaymentMode(nextMode);
    setPaymentConfirmedAt(null);
    setNotice(null);

    if (nextMode !== repaymentMode) {
      setInstruction(null);
    }
  }

  function handlePartAmountChange(value: string) {
    setPartAmount(value);
    clearGeneratedInstruction();
  }

  async function handleGenerateInstruction() {
    if (!numericLoanId || !summary) {
      setNotice({ tone: "error", text: "Choose a support record first." });
      return;
    }

    const clanId = Number(summary?.clan_id || currentClan?.id || currentClan?.clan_id || 0);
    if (clanId <= 0) {
      setNotice({ tone: "error", text: "Community context is not ready." });
      return;
    }

    if (!canRepay) {
      setNotice({
        tone: "error",
        text: "Repayment is not ready for this support yet.",
      });
      return;
    }

    if (outstandingAmount <= 0) {
      setNotice({
        tone: "error",
        text: "No outstanding repayment amount is visible for this support item.",
      });
      return;
    }

    if (repaymentMode === "part") {
      const requested = n(partAmount);
      if (requested <= 0) {
        setNotice({ tone: "error", text: "Enter the part-payment amount first." });
        return;
      }
      if (requested > outstandingAmount) {
        setNotice({
          tone: "error",
          text: "Part payment cannot be higher than the outstanding balance.",
        });
        return;
      }
    }

    setGeneratingInstruction(true);
    try {
      const generated = await createLoanInstruction({
        clan_id: clanId,
        loan_id: numericLoanId,
        amount: String(requestedRepaymentAmount.toFixed(2)),
        currency,
      });

      setInstruction(normalizeLoanInstruction(generated));
      setPaymentConfirmedAt(null);
      setNotice({ tone: "success", text: "Payment details are ready." });
    } catch (error: any) {
      setNotice({
        tone: "error",
        text:
          safeStr(error?.message) ||
          "Payment details could not be opened.",
      });
    } finally {
      setGeneratingInstruction(false);
    }
  }

  async function handleConfirmPaymentMade() {
    if (!instruction) {
      setNotice({ tone: "error", text: "Get the payment details first." });
      return;
    }

    const reference = firstTruthy(
      instruction.reference_display,
      instruction.reference,
      instruction.reference_normalized
    );
    if (!reference) {
      setNotice({ tone: "error", text: "No repayment reference is visible yet." });
      return;
    }

    setDeclaringPayment(true);
    try {
      const amountText = fmtMoney(instruction.amount || requestedRepaymentAmount, currency);
      const claim = await createRepaymentClaim(numericLoanId, {
        payment_reference: reference,
        note: [
          `Repayment choice: ${repaymentChoiceLabel}`,
          `Amount declared: ${amountText}`,
          instructionExpectedTotalText
            ? `Full balance tracked: ${fmtMoney(instructionExpectedTotalText, currency)}`
            : "",
          instructionExpectedRemainingText
            ? `Expected balance still tracked: ${fmtMoney(instructionExpectedRemainingText, currency)}`
            : "",
        ]
          .filter(Boolean)
          .join(" | "),
      });

      setPaymentConfirmedAt(new Date().toISOString());
      setNotice({
        tone: "success",
        text: claim?.already_claimed
          ? "This payment was already reported. Finance still needs to confirm it."
          : "Payment reported. Finance still needs to confirm it.",
      });
    } catch (error: any) {
      setNotice({
        tone: "error",
        text:
          safeStr(error?.message) ||
          "The payment report could not be sent.",
      });
    } finally {
      setDeclaringPayment(false);
    }
  }

  function handleCopyReference() {
    const reference = firstTruthy(
      instruction?.reference_display,
      instruction?.reference
    );
    if (!reference) {
      setNotice({ tone: "error", text: "No repayment reference is visible yet." });
      return;
    }

    safeCopy(reference);
    setNotice({ tone: "success", text: "Repayment reference copied." });
  }

  function handleCopyInstruction() {
    if (!instruction) {
      setNotice({ tone: "error", text: "Get the payment details first." });
      return;
    }

    const settlement = instruction?.settlement || {};
    const reference = firstTruthy(instruction?.reference_display, instruction?.reference);
    const repaymentAmount = fmtMoney(instruction.amount || requestedRepaymentAmount, currency);
    const lines = [
      `Community: ${communityLabel}`,
      `Community ID: ${communityCode}`,
      `GSN ID: ${gmfnId}`,
      `Member: ${memberName}`,
      memberRole ? `Role: ${memberRole}` : "",
      `Support ID: ${numericLoanId}`,
      `Current step: ${routeState.step}`,
      `Repayment choice: ${repaymentChoiceLabel}`,
      `Outstanding amount: ${fmtMoney(outstandingAmount, currency)}`,
      `Repayment amount: ${repaymentAmount}`,
      instructionExpectedTotalText
        ? `Full balance tracked: ${fmtMoney(instructionExpectedTotalText, currency)}`
        : "",
      instructionExpectedRemainingText
        ? `Expected balance still tracked: ${fmtMoney(instructionExpectedRemainingText, currency)}`
        : "",
      reference ? `Reference: ${reference}` : "",
      settlement?.bankName ? `Bank: ${settlement.bankName}` : "",
      settlement?.accountName ? `Account name: ${settlement.accountName}` : "",
      settlement?.accountNumber ? `Account number: ${settlement.accountNumber}` : "",
      settlement?.sortCode ? `Sort code: ${settlement.sortCode}` : "",
      instruction?.due_at ? `Due at: ${safeDateTime(instruction.due_at)}` : "",
    ]
      .filter(Boolean);

    const text = buildGsnPaymentInstructionPackage({
      title: "GSN Support Repayment Instruction",
      purpose: "Repay the selected support item with the exact generated repayment reference.",
      reference,
      memberName,
      gsnId: gmfnId,
      communityName: communityLabel,
      communityId: communityCode,
      routeName: `Support Repayment #${numericLoanId}`,
      amount: repaymentAmount,
      status: routeState.step,
      dueAt: instruction?.due_at ? safeDateTime(instruction.due_at) : "",
      detailLines: lines,
    });

    safeCopy(text);
    setNotice({ tone: "success", text: "Payment details copied." });
  }

  if (loading) {
    return (
      <div style={{ maxWidth: 1180, margin: "0 auto", paddingBottom: 40, display: "grid", gap: 18 }}>
        <PageTopNav
          sectionLabel="Repayment"
          title="Support Repayment"
          subtitle="Loading the repayment page..."
          homeTo={routes.dashboard}
          homeLabel="Dashboard"
          backTo={routes.loans}
          backLabel="Loan Support"
        />
        <section style={pageCard("#FFFFFF")}>
          <div style={{ color: "rgba(230,238,248,0.76)", lineHeight: 1.45 }}>Loading repayment page...</div>
        </section>
      </div>
    );
  }

  if (!numericLoanId || !summary) {
    return (
      <div style={{ maxWidth: 1180, margin: "0 auto", paddingBottom: 40, display: "grid", gap: 18 }}>
        <PageTopNav
          sectionLabel="Repayment"
          title="Support Repayment"
          subtitle="Repayment needs one visible support item."
          homeTo={routes.dashboard}
          homeLabel="Dashboard"
          backTo={routes.loans}
          backLabel="Loan Support"
        />
        <section style={pageCard("#FEF2F2")}>
          <div style={{ color: "#991B1B", fontWeight: 900 }}>Support repayment could not be opened.</div>
          <div style={{ marginTop: 8, color: "#991B1B", lineHeight: 1.45 }}>
            Open the support item first, then start repayment from its summary.
          </div>
        </section>
      </div>
    );
  }
  if (isCompact) {
    const instructionReference = firstTruthy(
      instruction?.reference_display,
      instruction?.reference,
      instruction?.reference_normalized
    );
    const settlement = instruction?.settlement || {};
    const repaymentDeclared = Boolean(paymentConfirmedAt);

    return (
      <div
        data-gsn-repayment-phone="simple"
        style={{
          maxWidth: 560,
          margin: "0 auto",
          paddingBottom: 40,
          display: "grid",
          gap: 12,
        }}
      >
        {notice ? <div style={noticeCard(notice.tone)}>{notice.text}</div> : null}

        <section
          data-gsn-repayment-phone-state={
            repaymentDeclared
              ? "awaiting-reconciliation"
              : instruction
              ? "payment-details"
              : "choose-amount"
          }
          style={{
            borderRadius: 24,
            padding: 16,
            color: "#F8FBFF",
            background:
              "linear-gradient(180deg, #08111F 0%, #0B1F33 58%, #102A43 100%)",
            border: "1px solid rgba(212,175,55,0.24)",
            boxShadow: "0 18px 42px rgba(2,12,27,0.24)",
          }}
        >
          <div
            style={{
              color: "#F2C766",
              fontSize: 12,
              fontWeight: 900,
              lineHeight: 1.3,
            }}
          >
            {communityLabel} / Repayment #{numericLoanId}
          </div>
          <div
            style={{
              marginTop: 8,
              color: "#FFFFFF",
              fontSize: 23,
              fontWeight: 1000,
              lineHeight: 1.15,
            }}
          >
            {repaymentDeclared
              ? "Sent for checking"
              : instruction
              ? "Use these payment details"
              : routeState.title}
          </div>
          <div
            style={{
              marginTop: 7,
              color: "#D7E3F1",
              fontSize: 14,
              fontWeight: 800,
              lineHeight: 1.4,
            }}
          >
            {repaymentDeclared
              ? "Your payment report is recorded. Finance or an admin must still match it to the money received."
              : instruction
              ? "Pay the selected amount with the exact reference below."
              : "Choose the amount, then get the bank details and exact reference."}
          </div>

          <div
            data-gsn-repayment-phone-facts="compact-four"
            style={{
              marginTop: 12,
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              gap: 8,
            }}
          >
            {[
              ["Outstanding", fmtMoney(outstandingAmount, currency)],
              ["Selected", selectedRepaymentAmountText],
              ["Paid already", fmtMoney(summary?.paid_total, currency)],
              ["Due", safeDateTime(summary?.due_at)],
            ].map(([label, value]) => (
              <div
                key={label}
                style={{
                  minWidth: 0,
                  borderRadius: 15,
                  padding: "9px 10px",
                  background: "rgba(255,255,255,0.09)",
                  border: "1px solid rgba(255,255,255,0.12)",
                }}
              >
                <div
                  style={{
                    color: "#AFC1D4",
                    fontSize: 11,
                    fontWeight: 800,
                    lineHeight: 1.2,
                  }}
                >
                  {label}
                </div>
                <div
                  style={{
                    marginTop: 4,
                    color: "#FFFFFF",
                    fontSize: 14,
                    fontWeight: 900,
                    lineHeight: 1.3,
                    overflowWrap: "anywhere",
                  }}
                >
                  {value}
                </div>
              </div>
            ))}
          </div>

          <div
            style={{
              marginTop: 11,
              color: "#C8D7E6",
              fontSize: 12,
              lineHeight: 1.4,
            }}
          >
            GSN records the payment details and what you report. It does not
            hold the money or mark it received until finance checks it.
          </div>
        </section>

        {!instruction ? (
          <>
            {phonePartPaymentOpen ? (
              <section
                data-gsn-repayment-phone-part="open"
                style={{ ...pageCard("#FFFFFF"), padding: 14 }}
              >
                <div style={sectionLabel()}>Part payment</div>
                <div
                  style={{
                    marginTop: 6,
                    color: "#0B1F33",
                    fontSize: 17,
                    fontWeight: 950,
                  }}
                >
                  How much are you paying now?
                </div>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={partAmount}
                  onChange={(event) =>
                    handlePartAmountChange(event.target.value)
                  }
                  placeholder={`Up to ${fmtMoney(outstandingAmount, currency)}`}
                  style={{ ...amountInput(), marginTop: 10 }}
                />
                <div style={{ marginTop: 8, ...helperText() }}>
                  Expected balance after this payment:{" "}
                  {fmtMoney(
                    Math.max(0, outstandingAmount - requestedRepaymentAmount),
                    currency
                  )}
                </div>
              </section>
            ) : null}

            <PrimaryButton
              type="button"
              onClick={() => void handleGenerateInstruction()}
              disabled={generatingInstruction || !canRepay}
              busy={generatingInstruction}
              busyLabel="Getting details"
              fullWidth
              stableHeight={52}
              debugId="repayment.phone.get-payment-details"
            >
              {actionText("repaymentSchedule", "Get payment details")}
            </PrimaryButton>

            <SubtleButton
              type="button"
              onClick={() => {
                const nextOpen = !phonePartPaymentOpen;
                setPhonePartPaymentOpen(nextOpen);
                handleRepaymentModeChange(nextOpen ? "part" : "full");
              }}
              fullWidth
              stableHeight={52}
              debugId="repayment.phone.toggle-part-payment"
              aria-expanded={phonePartPaymentOpen}
            >
              {actionText(
                "repaymentSchedule",
                phonePartPaymentOpen
                  ? "Pay full balance instead"
                  : "Pay a different amount"
              )}
            </SubtleButton>
          </>
        ) : !repaymentDeclared ? (
          <section
            data-gsn-repayment-phone-task="payment"
            style={{ ...pageCard("#FFFFFF"), padding: 14 }}
          >
            <div style={sectionLabel()}>Payment details</div>
            <div
              style={{
                marginTop: 8,
                display: "grid",
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                gap: 8,
              }}
            >
              {[
                [
                  "Pay",
                  fmtMoney(
                    instruction.amount || requestedRepaymentAmount,
                    currency
                  ),
                ],
                ["Reference", instructionReference || "Not returned yet"],
                ["Bank", firstTruthy(settlement.bankName, "Not returned yet")],
                [
                  "Account",
                  firstTruthy(settlement.accountNumber, "Not returned yet"),
                ],
              ].map(([label, value]) => (
                <div key={label} style={{ ...statTile("#F8FBFF"), padding: 10 }}>
                  <div style={sectionLabel()}>{label}</div>
                  <div
                    style={{
                      marginTop: 5,
                      color: "#0B1F33",
                      fontSize: 14,
                      fontWeight: 900,
                      lineHeight: 1.3,
                      overflowWrap: "anywhere",
                    }}
                  >
                    {value}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ marginTop: 10, ...innerCard("#FFFBEF") }}>
              <div style={sectionLabel()}>Before continuing</div>
              <div style={{ marginTop: 7, ...helperText(), color: "#0B1F33" }}>
                Only tap <strong>I have paid</strong> after sending the money
                with this exact reference. GSN still needs to match it to the
                money received.
              </div>
            </div>

            <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
              <SecondaryButton
                type="button"
                onClick={handleCopyReference}
                fullWidth
                stableHeight={52}
                debugId="repayment.phone.copy-reference"
              >
                {actionText("copy", "Copy reference")}
              </SecondaryButton>
              <PrimaryButton
                type="button"
                onClick={() => void handleConfirmPaymentMade()}
                disabled={declaringPayment}
                busy={declaringPayment}
                busyLabel="Sending"
                fullWidth
                stableHeight={52}
                debugId="repayment.phone.confirm-paid"
              >
                {actionText("check", "I have paid")}
              </PrimaryButton>
            </div>

            <SubtleButton
              type="button"
              onClick={() => setPhonePaymentDetailsOpen((open) => !open)}
              fullWidth
              stableHeight={52}
              debugId="repayment.phone.payment-options"
              aria-expanded={phonePaymentDetailsOpen}
              style={{ marginTop: 8 }}
            >
              {actionText(
                phonePaymentDetailsOpen ? "lock" : "document",
                phonePaymentDetailsOpen ? "Hide options" : "More payment options"
              )}
            </SubtleButton>

            {phonePaymentDetailsOpen ? (
              <div style={{ marginTop: 8, display: "grid", gap: 8 }}>
                <SecondaryButton
                  type="button"
                  onClick={handleCopyInstruction}
                  fullWidth
                  stableHeight={52}
                  debugId="repayment.phone.copy-instruction"
                >
                {actionText("document", "Copy all payment details")}
                </SecondaryButton>
                <SecondaryButton
                  type="button"
                  onClick={() => {
                    clearGeneratedInstruction();
                    setPhonePartPaymentOpen(repaymentMode === "part");
                    setPhonePaymentDetailsOpen(false);
                  }}
                  fullWidth
                  stableHeight={52}
                  debugId="repayment.phone.change-amount"
                >
                  {actionText("repaymentSchedule", "Change amount")}
                </SecondaryButton>
              </div>
            ) : null}
          </section>
        ) : (
          <section
            data-gsn-repayment-phone-task="awaiting-reconciliation"
            style={{ ...pageCard("#FFFFFF"), padding: 14 }}
          >
            <div style={sectionLabel()}>What happens now</div>
            <div
              style={{
                marginTop: 6,
                color: "#0B1F33",
                fontSize: 18,
                fontWeight: 950,
                lineHeight: 1.3,
              }}
            >
              Wait for payment confirmation
            </div>
            <div style={{ marginTop: 7, ...helperText() }}>
              Your report is recorded, but this support remains open and the
              supporters remain responsible until finance confirms the payment.
            </div>

            <StableCtaLink
              to={routes.loanSummary}
              kind="primary"
              fullWidth
              stableHeight={52}
              debugId="repayment.phone.back-to-summary"
              style={{ marginTop: 12 }}
            >
              {actionText("document", "Back to Support Summary")}
            </StableCtaLink>

            <SubtleButton
              type="button"
              onClick={() => setPhonePaymentDetailsOpen((open) => !open)}
              fullWidth
              stableHeight={52}
              debugId="repayment.phone.toggle-status"
              aria-expanded={phonePaymentDetailsOpen}
              style={{ marginTop: 8 }}
            >
              {actionText(
                phonePaymentDetailsOpen ? "lock" : "document",
                phonePaymentDetailsOpen
                  ? "Hide payment status"
                  : "View payment status"
              )}
            </SubtleButton>

            {phonePaymentDetailsOpen ? (
              <div style={{ marginTop: 10, display: "grid", gap: 10 }}>
                <div style={innerCard("#F8FBFF")}>
                  <div style={sectionLabel()}>Current status</div>
                  <div
                    style={{
                      marginTop: 7,
                      color: "#0B1F33",
                      fontSize: 14,
                      fontWeight: 900,
                      lineHeight: 1.4,
                    }}
                  >
                    {paymentConfirmedAt
                      ? paymentRecordStatusLabel("declared")
                      : currentExpectedPaymentStatusLabel ||
                        paymentRecordStatusLabel("declared")}
                  </div>
                  <div style={{ marginTop: 7, ...helperText() }}>
                    Reference: {instructionReference || "Not returned yet"}
                  </div>
                  <div style={{ marginTop: 4, ...helperText() }}>
                    Declared: {safeDateTime(paymentConfirmedAt)}
                  </div>
                  {currentExpectedPayment ? (
                    <>
                      <div style={{ marginTop: 4, ...helperText() }}>
                        Paid so far:{" "}
                        {fmtMoney(
                          currentExpectedPayment.paid_amount,
                          safeStr(currentExpectedPayment.currency || currency)
                        )}
                      </div>
                      <div style={{ marginTop: 4, ...helperText() }}>
                        Still left:{" "}
                        {fmtMoney(
                          currentExpectedPayment.remaining_amount,
                          safeStr(currentExpectedPayment.currency || currency)
                        )}
                      </div>
                    </>
                  ) : null}
                </div>

                {currentExpectedPayment ? (
                  <PaymentProofSubmissionPanel
                    payment={currentExpectedPayment}
                    clanId={activeCommunityId}
                    title="Repayment proof"
                    compact
                    debugIdPrefix="repayment-phone-proof"
                    onUploaded={(updated) => {
                      setExpectedPayments((prev) =>
                        prev.map((item) =>
                          Number(item.id || 0) === Number(updated.id || 0)
                            ? ({ ...item, ...updated } as ExpectedPaymentRow)
                            : item
                        )
                      );
                      setNotice({
                        tone: "success",
                        text: "Repayment proof added for checking. The payment is not confirmed yet.",
                      });
                    }}
                    onNotice={(tone, text) => {
                      if (tone === "success" || tone === "error") {
                        setNotice({ tone, text });
                      }
                    }}
                  />
                ) : (
                  <div style={{ ...innerCard("#F8FBFF"), ...helperText() }}>
                    Finance has not shown a matching repayment expectation yet.
                  </div>
                )}
              </div>
            ) : null}
          </section>
        )}

        <SubtleButton
          type="button"
          onClick={() => setPhoneMoreOpen((open) => !open)}
          fullWidth
          stableHeight={52}
          debugId="repayment.phone.more"
          aria-expanded={phoneMoreOpen}
        >
          {actionText(
            phoneMoreOpen ? "lock" : "document",
            phoneMoreOpen ? "Hide repayment tasks" : "More repayment tasks"
          )}
        </SubtleButton>

        {phoneMoreOpen ? (
          <section
            data-gsn-repayment-phone-routes="open"
            style={{
              ...pageCard("#FFFFFF"),
              padding: 12,
              display: "grid",
              gap: 8,
            }}
          >
            <StableCtaLink
              to={routes.loanSummary}
              kind="secondary"
              fullWidth
              stableHeight={52}
              debugId="repayment.phone.route.summary"
            >
              {actionText("document", "Support Summary")}
            </StableCtaLink>
            <StableCtaLink
              to={routes.finance}
              kind="secondary"
              fullWidth
              stableHeight={52}
              debugId="repayment.phone.route.finance"
            >
              {actionText("financeInstitution", "Finance")}
            </StableCtaLink>
            <StableCtaLink
              to={routes.loans}
              kind="secondary"
              fullWidth
              stableHeight={52}
              debugId="repayment.phone.route.loans"
            >
              {actionText("community", "Loan Support")}
            </StableCtaLink>
          </section>
        ) : null}
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1180, margin: "0 auto", paddingBottom: isCompact ? 40 : 60, display: "grid", gap: 18 }}>
      <PageTopNav
        sectionLabel="Repayment"
        title={`Support Repayment #${numericLoanId}`}
        subtitle="Pay one support item with the exact amount and reference."
        homeTo={routes.dashboard}
        homeLabel="Dashboard"
        backTo={routes.loanSummary}
        backLabel="Support Summary"
      />

      <ExplainToggle
        label="What this screen does"
        what="This gives the exact repayment amount, reference, and result state."
        why="It keeps payment tied to the right support item."
        next="Get the payment details and report payment only after sending the money. This page does not confirm receipt or close the support."
        tone="blue"
      />

      {notice ? <div style={noticeCard(notice.tone)}>{notice.text}</div> : null}

      <div style={{ ...softCard(routeState.toneBg), border: routeState.toneBorder }}>
        <div style={routeStateLabelStyle}>Active repayment process</div>
        <div
          style={{
            marginTop: 8,
            color: routeState.toneText,
            fontSize: 18,
            fontWeight: 900,
            lineHeight: 1.3,
          }}
        >
          {routeState.title}
        </div>
        <div style={{ marginTop: 8, ...helperText(), color: "#0B1F33" }}>
          {generatingInstruction
            ? "GSN is getting the payment details now."
            : routeState.detail}
        </div>
        <div
          style={{
            marginTop: 12,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(138px, 1fr))",
            gap: 8,
          }}
        >
          <span style={{ ...badge(false), background: "rgba(255,255,255,0.72)", color: "#0B1F33" }}>
            Choice: {repaymentChoiceLabel}
          </span>
          <span style={{ ...badge(false), background: "rgba(255,255,255,0.72)", color: "#0B1F33" }}>
            Selected: {selectedRepaymentAmountText}
          </span>
          <span style={{ ...badge(false), background: "rgba(255,255,255,0.72)", color: "#0B1F33" }}>
            Outstanding: {fmtMoney(outstandingAmount, currency)}
          </span>
        </div>

        <div
          style={{
            marginTop: 12,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(148px, 1fr))",
            gap: 10,
          }}
        >
          <PrimaryButton
            type="button"
            onClick={() => void handleGenerateInstruction()}
            disabled={generatingInstruction || !canRepay}
            busy={generatingInstruction}
            busyLabel="Getting details"
            fullWidth
            stableHeight={isCompact ? 52 : 54}
            debugId="repayment.front-generate-instruction"
          >
            {actionText("repaymentSchedule", "Get details")}
          </PrimaryButton>

          <SecondaryButton
            type="button"
            onClick={handleCopyReference}
            disabled={generatingInstruction || !instruction}
            fullWidth
            stableHeight={isCompact ? 52 : 54}
            debugId="repayment.front-copy-reference"
          >
            {actionText("copy", "Copy reference")}
          </SecondaryButton>
        </div>
      </div>

      <section style={pageCard("linear-gradient(180deg, #08111F 0%, #0B1F33 52%, #102A43 100%)")}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: isCompact ? "1fr" : "180px minmax(0, 1fr) 320px",
            gap: 16,
            alignItems: "start",
          }}
        >
          <div>
            <div
              style={{
                width: "100%",
                height: 148,
                borderRadius: 20,
                border: "1px solid rgba(212,175,55,0.22)",
                overflow: "hidden",
                background: "linear-gradient(180deg, rgba(8,17,31,0.88) 0%, rgba(16,42,67,0.96) 100%)",
                boxShadow: "0 20px 44px rgba(2,12,27,0.32)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {pictureSrc ? (
                <img
                  src={pictureSrc}
                  alt={communityLabel}
                  style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                />
              ) : (
                <div style={{ color: "#F8FBFF", fontWeight: 900, fontSize: 20, textAlign: "center", padding: 12, lineHeight: 1.3 }}>
                  {communityLabel}
                </div>
              )}
            </div>
          </div>

          <div>
            <div style={sectionLabel()}>Fixed repayment context</div>
            <div style={{ marginTop: 10, color: "#F8FBFF", fontWeight: 900, fontSize: isCompact ? 28 : 34, lineHeight: 1.1 }}>
              Repay support #{numericLoanId}
            </div>
            <div style={{ marginTop: 12, ...helperText(), color: "#D7E3F1", maxWidth: 860 }}>
              Keep the amount, reference, and next step together until payment
              is waiting for confirmation.
            </div>
            <div style={{ marginTop: 14, display: "flex", gap: 8, flexWrap: "wrap" }}>
              <span style={badge(true)}>Community ID: {communityCode}</span>
              <span style={badge(false)}>GSN ID: {gmfnId}</span>
              <span style={badge(false)}>Member: {memberName}</span>
              {memberRole ? <span style={badge(false)}>Role: {memberRole}</span> : null}
              <span style={badge(false)}>You are on repayment</span>
              <span style={badge(false)}>Current step: {routeState.step}</span>
            </div>
          </div>

          <div style={{ ...softCard(routeState.toneBg), border: routeState.toneBorder }}>
            <div style={routeStateLabelStyle}>Payment step status</div>
            <div style={{ marginTop: 10, color: routeState.toneText, fontWeight: 900, fontSize: 20, lineHeight: 1.25 }}>
              {routeState.title}
            </div>
            <div style={{ marginTop: 10, ...helperText(), color: routeStateHelperColor }}>
              {routeState.detail}
            </div>
          </div>
        </div>
      </section>

      <section style={pageCard("#FFFFFF")}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <div>
            <div style={sectionLabel()}>Repayment overview</div>
            <div style={{ marginTop: 8, ...helperText() }}>
              The core repayment facts stay visible in one place.
            </div>
          </div>
          <SubtleButton
            type="button"
            onClick={() => toggleSection("overview")}
            stableHeight={52}
            debugId="repayment.toggle-overview"
            style={collapseToggle()}
          >
            {actionText(collapsed.overview ? "eye" : "lock", collapsed.overview ? "Open" : "Hide")}
          </SubtleButton>
        </div>

        <ExplainToggle
          label="What this does"
          what="This keeps status, amount, paid total, and due time together."
          why="It helps prevent paying the wrong amount."
          next="Confirm the facts, then get the payment details."
          tone="light"
          style={{ marginTop: 14 }}
        />

        {!collapsed.overview ? (
          <div
            style={{
              marginTop: 14,
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(142px, 1fr))",
              gap: 12,
            }}
          >
            <div style={statTile()}>
              <div style={sectionLabel()}>Support status</div>
              <div style={{ marginTop: 8, color: "#F8FBFF", fontSize: 18, fontWeight: 900 }}>
                {supportRecordStatusLabel(summary?.status)}
              </div>
            </div>

            <div style={statTile(summary?.disbursement_status === "disbursed" ? "#F3FBF5" : "#FFFBEF")}>
              <div style={sectionLabel()}>Disbursement</div>
              <div style={{ marginTop: 8, color: summary?.disbursement_status === "disbursed" ? "#166534" : "#92400E", fontSize: 15, fontWeight: 900, lineHeight: 1.35 }}>
                {summary?.disbursement_message || "Approved — awaiting disbursement"}
              </div>
              <div style={{ marginTop: 6, ...helperText(), fontSize: 12 }}>
                Approved net: {fmtMoney(summary?.approved_net_amount ?? summary?.net_disbursed_amount, currency)}; actually disbursed: {fmtMoney(summary?.disbursed_amount, currency)}
              </div>
            </div>

            <div style={statTile()}>
              <div style={sectionLabel()}>Outstanding amount</div>
              <div style={{ marginTop: 8, color: "#F8FBFF", fontSize: 18, fontWeight: 900 }}>
                {fmtMoney(outstandingAmount, currency)}
              </div>
            </div>

            <div style={statTile("#F8FBFF")}>
              <div style={sectionLabel()}>Paid total</div>
              <div style={{ marginTop: 8, color: "#0B63D1", fontSize: 18, fontWeight: 900 }}>
                {fmtMoney(summary?.paid_total, currency)}
              </div>
            </div>

            <div style={statTile("#FFFBEF")}>
              <div style={sectionLabel()}>Due at</div>
              <div style={{ marginTop: 8, color: "#92400E", fontSize: 15, fontWeight: 900, lineHeight: 1.35 }}>
                {safeDateTime(summary?.due_at)}
              </div>
            </div>
          </div>
        ) : null}
      </section>

      <section style={pageCard("#FFFFFF")}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <div>
            <div style={sectionLabel()}>Payment details</div>
            <div style={{ marginTop: 8, ...helperText() }}>
              Get the exact reference and bank account for this support.
            </div>
          </div>
          <SubtleButton
            type="button"
            onClick={() => toggleSection("instruction")}
            stableHeight={52}
            debugId="repayment.toggle-instruction"
            style={collapseToggle()}
          >
            {actionText(collapsed.instruction ? "eye" : "lock", collapsed.instruction ? "Open" : "Hide")}
          </SubtleButton>
        </div>

        {!collapsed.instruction ? (
          <div
            style={{
              marginTop: 16,
              display: "grid",
              gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1fr) 320px",
              gap: 16,
              alignItems: "start",
            }}
          >
            <div style={innerCard("#FCFEFF")}>
              <div style={sectionLabel()}>Amount and bank details</div>

              <div style={{ marginTop: 10, ...innerCard("#FFFFFF") }}>
                <div style={sectionLabel()}>Repayment choice</div>
                <div style={{ marginTop: 8, ...helperText(), color: "#F8FBFF" }}>
                  {repaymentModeText}
                </div>
                <div style={{ marginTop: 8, ...helperText(), color: "#D7E3F1", fontSize: 13 }}>
                  {repaymentPlanTruth}
                </div>
                <div
                  style={{
                    marginTop: 12,
                    display: "grid",
                    gridTemplateColumns: isCompact ? "1fr" : "1fr 1fr",
                    gap: 10,
                  }}
                >
                  <SecondaryButton
                    type="button"
                    onClick={() => handleRepaymentModeChange("full")}
                    stableHeight={52}
                    fullWidth
                    debugId="repayment.mode.full"
                  >
                    {actionText(
                      repaymentMode === "full" ? "check" : "repaymentSchedule",
                      "Full balance"
                    )}
                  </SecondaryButton>
                  <SecondaryButton
                    type="button"
                    onClick={() => handleRepaymentModeChange("part")}
                    stableHeight={52}
                    fullWidth
                    debugId="repayment.mode.part"
                  >
                    {actionText(
                      repaymentMode === "part" ? "check" : "repaymentSchedule",
                      "Part payment"
                    )}
                  </SecondaryButton>
                </div>
                {repaymentMode === "part" ? (
                  <div style={{ marginTop: 12 }}>
                    <div style={sectionLabel()}>Part-payment amount</div>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={partAmount}
                      onChange={(event) => handlePartAmountChange(event.target.value)}
                      placeholder={`Up to ${fmtMoney(outstandingAmount, currency)}`}
                      style={amountInput()}
                    />
                    <div style={{ marginTop: 8, ...helperText(), color: "#D7E3F1" }}>
                      Balance after this part payment:{" "}
                      {fmtMoney(Math.max(0, outstandingAmount - requestedRepaymentAmount), currency)}
                    </div>
                  </div>
                ) : null}
              </div>

              {!instruction ? (
                <div style={{ marginTop: 10, ...helperText() }}>
                  Get the payment details to see the exact reference and bank account.
                </div>
              ) : (
                <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                  <div style={innerCard("#FFFFFF")}>
                    <div style={sectionLabel()}>Selected payment amount</div>
                    <div style={{ marginTop: 8, color: "#F8FBFF", fontWeight: 1000, fontSize: 18 }}>
                      {fmtMoney(instruction.amount || requestedRepaymentAmount, currency)}
                    </div>
                  </div>

                  {instructionExpectedTotalText || instructionExpectedRemainingText ? (
                    <div style={innerCard("#FFFFFF")}>
                      <div style={sectionLabel()}>Full balance tracking</div>
                      <div style={{ marginTop: 8, display: "grid", gap: 6 }}>
                        {instructionExpectedTotalText ? (
                          <div style={helperText()}>
                            Expected total: {fmtMoney(instructionExpectedTotalText, currency)}
                          </div>
                        ) : null}
                        {instructionExpectedRemainingText ? (
                          <div style={helperText()}>
                            Expected still left: {fmtMoney(instructionExpectedRemainingText, currency)}
                          </div>
                        ) : null}
                        <div style={{ ...helperText(), color: "#D7E3F1", fontSize: 13 }}>
                          For part payments, the full support balance stays visible until finance confirms the payments.
                        </div>
                      </div>
                    </div>
                  ) : null}

                  <div style={innerCard("#FFFFFF")}>
                    <div style={sectionLabel()}>Reference</div>
                    <div style={{ marginTop: 8, color: "#0B63D1", fontWeight: 1000, fontSize: 18, wordBreak: "break-word" }}>
                      {firstTruthy(instruction.reference_display, instruction.reference, "Awaiting reference")}
                    </div>
                  </div>

                  <div style={innerCard("#FFFFFF")}>
                    <div style={sectionLabel()}>Bank details</div>
                    <div style={{ marginTop: 8, display: "grid", gap: 6 }}>
                      <div style={helperText()}>
                        Bank: {firstTruthy(instruction?.settlement?.bankName, "Not returned yet")}
                      </div>
                      <div style={helperText()}>
                        Account name: {firstTruthy(instruction?.settlement?.accountName, "Not returned yet")}
                      </div>
                      <div style={helperText()}>
                        Account number: {firstTruthy(instruction?.settlement?.accountNumber, "Not returned yet")}
                      </div>
                      <div style={helperText()}>
                        Sort code: {firstTruthy(instruction?.settlement?.sortCode, "Not returned yet")}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div style={softCard("#FFFFFF")}>
              <div style={sectionLabel()}>Payment actions</div>
              <div style={{ marginTop: 10, display: "grid", gap: 10 }}>
                <PrimaryButton
                  type="button"
                  onClick={() => void handleGenerateInstruction()}
                  disabled={generatingInstruction || !canRepay}
                  busy={generatingInstruction}
                  busyLabel="Getting details"
                  minWidth={isCompact ? undefined : 186}
                  stableHeight={54}
                  debugId="repayment.generate-instruction"
                >
                  {actionText("repaymentSchedule", "Get details")}
                </PrimaryButton>

                <SecondaryButton
                  type="button"
                  onClick={handleCopyReference}
                  disabled={generatingInstruction || !instruction}
                  minWidth={isCompact ? undefined : 150}
                  stableHeight={54}
                  debugId="repayment.copy-reference"
                >
                  {actionText("copy", "Copy reference")}
                </SecondaryButton>

                <SecondaryButton
                  type="button"
                  onClick={handleCopyInstruction}
                  disabled={generatingInstruction || !instruction}
                  minWidth={isCompact ? undefined : 166}
                  stableHeight={54}
                  debugId="repayment.copy-full-instruction"
                >
                  {actionText("repaymentSchedule", "Copy payment details")}
                </SecondaryButton>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      <section style={pageCard("#FFFFFF")}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <div>
            <div style={sectionLabel()}>Payment status</div>
            <div style={{ marginTop: 8, ...helperText() }}>
              Stay here until finance or an admin confirms the payment.
            </div>
          </div>
          <SubtleButton
            type="button"
            onClick={() => toggleSection("result")}
            stableHeight={52}
            debugId="repayment.toggle-result"
            style={collapseToggle()}
          >
            {actionText(collapsed.result ? "eye" : "lock", collapsed.result ? "Open" : "Hide")}
          </SubtleButton>
        </div>

        {!collapsed.result ? (
          <div
            style={{
              marginTop: 16,
              display: "grid",
              gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1fr) 320px",
              gap: 16,
              alignItems: "start",
            }}
          >
            <div style={innerCard("#FCFEFF")}>
              <div style={sectionLabel()}>Current payment status</div>
              <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                <div style={innerCard("#FFFFFF")}>
                  <div style={routeStateLabelStyle}>What is happening</div>
                  <div style={{ marginTop: 8, color: routeState.toneText, fontWeight: 900, fontSize: 16, lineHeight: 1.35 }}>
                    {routeState.title}
                  </div>
                  <div style={{ marginTop: 8, ...helperText(), color: routeStateHelperColor }}>
                    {routeState.detail}
                  </div>
                </div>

                {paymentConfirmedAt ? (
                  <div style={innerCard("#FFFBEF")}>
                    <div style={sectionLabel()}>Payment reported at</div>
                    <div style={{ marginTop: 8, color: "#F8FBFF", fontWeight: 900, fontSize: 14, lineHeight: 1.35 }}>
                      {safeDateTime(paymentConfirmedAt)}
                    </div>
                  </div>
                ) : null}

                {currentExpectedPayment ? (
                  <>
                    <div
                    style={innerCard(
                        currentExpectedPaymentIsComplete ? "#F3FBF5" : "#F8FBFF"
                      )}
                    >
                      <div style={sectionLabel()}>Payment record</div>
                      <div style={{ marginTop: 8, display: "grid", gap: 6 }}>
                        <div style={helperText()}>
                          Status: {currentExpectedPaymentStatusLabel}
                        </div>
                        <div style={helperText()}>
                          Reference: {firstTruthy(
                            currentExpectedPayment.reference_display,
                            currentExpectedPayment.reference_normalized,
                            "Awaiting reference"
                          )}
                        </div>
                        <div style={helperText()}>
                          Amount: {safeStr(currentExpectedPayment.amount || "0.00")}{" "}
                          {safeStr(currentExpectedPayment.currency || currency)}
                        </div>
                        <div style={helperText()}>
                          Paid so far: {fmtMoney(currentExpectedPayment.paid_amount, safeStr(currentExpectedPayment.currency || currency))}
                        </div>
                        <div style={helperText()}>
                          Still left: {fmtMoney(currentExpectedPayment.remaining_amount, safeStr(currentExpectedPayment.currency || currency))}
                        </div>
                        {plannedInstallments.length > 0 ? (
                          <div style={{ display: "grid", gap: 6 }}>
                            <div style={helperText()}>
                              Plan: {plannedInstallments.length} step
                              {plannedInstallments.length === 1 ? "" : "s"}
                              {nextPlannedInstallment
                                ? `, next ${fmtMoney(
                                    nextPlannedInstallment.remainingAmount,
                                    safeStr(currentExpectedPayment.currency || currency)
                                  )} due ${safeDateTime(nextPlannedInstallment.dueAt)}`
                                : ", complete"}
                            </div>
                            <div style={helperText()}>
                              Paid instalments: {repaymentScheduleState.paidCount}/
                              {repaymentScheduleState.rows.length}; Arrears: {repaymentScheduleState.arrearsCount}
                            </div>
                            {repaymentScheduleState.rows.map((row) => (
                              <div key={`${row.number}-${row.dueAt}`} style={helperText()}>
                                Instalment {row.number}: {row.status} — {fmtMoney(
                                  row.remainingAmount,
                                  safeStr(currentExpectedPayment.currency || currency)
                                )} left; due {safeDateTime(row.dueAt)}
                              </div>
                            ))}
                          </div>
                        ) : null}
                        <div style={helperText()}>
                          {currentExpectedPaymentGuidance}
                        </div>
                        {currentExpectedPayment.due_at ? (
                          <div style={helperText()}>
                            Due: {safeDateTime(currentExpectedPayment.due_at)}
                          </div>
                        ) : null}
                      </div>
                    </div>
                    <PaymentProofSubmissionPanel
                      payment={currentExpectedPayment}
                      clanId={activeCommunityId}
                      title="Repayment proof"
                      compact={isCompact}
                      debugIdPrefix="repayment-proof"
                      onUploaded={(updated) => {
                        setExpectedPayments((prev) =>
                          prev.map((item) =>
                            Number(item.id || 0) === Number(updated.id || 0)
                              ? ({ ...item, ...updated } as ExpectedPaymentRow)
                              : item
                          )
                        );
                        setNotice({
                          tone: "success",
                          text: "Repayment proof added for checking. The payment is not confirmed yet.",
                        });
                      }}
                      onNotice={(tone, text) => {
                        if (tone === "success" || tone === "error") {
                          setNotice({ tone, text });
                        }
                      }}
                    />
                  </>
                ) : instruction ? (
                  <div style={innerCard("#F8FBFF")}>
                    <div style={sectionLabel()}>Payment record</div>
                    <div style={{ marginTop: 8, ...helperText(), color: "#F8FBFF" }}>
                      Finance has not shown a matching payment record yet.
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            <div style={softCard("#FFFFFF")}>
              <div style={sectionLabel()}>
                {repaymentTaskActive ? "Current payment actions" : "Completion actions"}
              </div>
              <div style={{ marginTop: 10, display: "grid", gap: 10 }}>
                <PrimaryButton
                  type="button"
                  onClick={() => void handleConfirmPaymentMade()}
                  disabled={!instruction || Boolean(paymentConfirmedAt) || declaringPayment}
                  busy={declaringPayment}
                  busyLabel="Sending..."
                  minWidth={isCompact ? undefined : 170}
                  stableHeight={54}
                  debugId="repayment.confirm-paid"
                >
                  {actionText("check", paymentConfirmedAt ? "Reported" : "I have paid")}
                </PrimaryButton>

                {repaymentTaskActive ? (
                  <div style={innerCard("#F8FBFF")}>
                    <div style={sectionLabel()}>Keep this payment focused</div>
                    <div style={{ marginTop: 8, ...helperText(), color: "#F8FBFF" }}>
                      Report payment only after sending it with the exact reference.
                    </div>
                  </div>
                ) : (
                  <div style={innerCard("#F8FBFF")}>
                    <div style={sectionLabel()}>Move on from here</div>
                    <div style={{ marginTop: 8, ...helperText(), color: "#F8FBFF" }}>
                      Your payment report has been sent. Finance or an admin
                      still needs to match it to the money received.
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </section>

      <section style={pageCard("#FFFFFF")}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <div>
            <div style={sectionLabel()}>
              {repaymentTaskActive ? "Payment focus" : "Next pages"}
            </div>
            <div style={{ marginTop: 8, ...helperText() }}>
              {repaymentTaskActive
                ? "Finish this repayment before moving somewhere else."
                : "Open the next page you need."}
            </div>
          </div>
          <SubtleButton
            type="button"
            onClick={() => toggleSection("routes")}
            stableHeight={52}
            debugId="repayment.toggle-routes"
            style={collapseToggle()}
          >
            {actionText(collapsed.routes ? "eye" : "lock", collapsed.routes ? "Open" : "Hide")}
          </SubtleButton>
        </div>

        {!collapsed.routes ? (
          repaymentTaskActive ? (
            <div style={{ marginTop: 16, display: "grid", gap: 10 }}>
              <div style={innerCard("#F8FBFF")}>
                <div style={sectionLabel()}>One-task mode</div>
                <div style={{ marginTop: 8, ...helperText(), color: "#F8FBFF" }}>
                  Stay here until you have the payment details and your payment
                  report is waiting for confirmation.
                </div>
              </div>
            </div>
          ) : (
            <div
              style={{
                marginTop: 16,
                display: "grid",
                gridTemplateColumns: isCompact ? "1fr" : "repeat(3, minmax(0, 1fr))",
                gap: 12,
              }}
            >
              <StableCtaLink
                to={routes.loanSummary}
                kind="primary"
                stableHeight={54}
                fullWidth
                debugId="repayment.route.loan-summary"
              >
                {actionText("evidence", "Support Summary")}
              </StableCtaLink>
              <StableCtaLink
                to={routes.finance}
                kind="secondary"
                stableHeight={54}
                fullWidth
                debugId="repayment.route.finance"
              >
                {actionText("financeInstitution", "Finance")}
              </StableCtaLink>
              <StableCtaLink
                to={routes.loans}
                kind="secondary"
                stableHeight={54}
                fullWidth
                debugId="repayment.route.loans"
              >
                {actionText("community", "Loan Support")}
              </StableCtaLink>
            </div>
          )
        ) : null}
      </section>

    </div>
  );
}


