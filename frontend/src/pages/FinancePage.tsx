import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { GsnLegacyIcon, type GsnIconName } from "../components/GsnLegacyIcon";
import PageTopNav from "../components/PageTopNav";
import { RealLifeMeaningGuide } from "../components/RealLifeMeaningGuide";
import {
  PrimaryButton,
  SecondaryButton,
  StableCtaLink,
  SubtleButton,
} from "../components/StableButton";
import * as api from "../lib/api";
import {
  getCommunityMoneySurface,
  type CommunityMoneySurface,
  type GuarantorExposureSummary,
} from "../lib/communityMoney";
import {
  institutionalInnerCard,
  institutionalPageCard,
} from "../lib/institutionalSurface";
import { resolveCtaTarget, type CtaIntent } from "../lib/ctaTargets";
import { navigateWithOrigin } from "../lib/nav";
import { revealElementWithoutJump } from "../lib/mobileRevealStability";
import { getRealLifeTrustGuidance } from "../lib/realLifeTrustGuidance";
import { getContextualEvidencePosture } from "../lib/trustBandLanguage";
import { brandClampLines, brandSingleLine } from "../styles/gmfnBrand";

type CollapseState = {
  overview: boolean;
  borrower: boolean;
  pipelineCredits: boolean;
  events: boolean;
  reconciliation: boolean;
};

type FinanceDetailLane = keyof CollapseState;

type LoanRow = {
  id?: number;
  clanId?: number;
  status?: string | null;
  title?: string | null;
  role?: string | null;
  borrowerName?: string | null;
  guarantorName?: string | null;
  amount?: string | number | null;
  currency?: string | null;
  createdAt?: string | null;
};

type LoanSummary = {
  id?: number;
  status?: string | null;
  amount?: string | number | null;
  currency?: string | null;
  paidTotal?: string | number | null;
  remainingAmount?: string | number | null;
  serviceFee?: string | number | null;
  netDisbursed?: string | number | null;
  guarantorPool?: string | number | null;
  platformRevenue?: string | number | null;
  guarantorsRequired?: number | null;
  approvedGuarantors?: number | null;
  guarantorsTotal?: number | null;
  dueAt?: string | null;
  decisionAt?: string | null;
};

type PoolEvent = {
  id?: number;
  eventType?: string | null;
  amount?: string | null;
  currency?: string | null;
  reference?: string | null;
  note?: string | null;
  createdAt?: string | null;
  confirmedAt?: string | null;
};

type ClanLiquidity = {
  clanId?: number | null;
  clanName?: string | null;
  currency?: string | null;
  activeLoansCount?: number | null;
  pledgedTotal?: string | null;
  lockedTotal?: string | null;
  releasedTotal?: string | null;
  note?: string | null;
};

type ExpectedPaymentRecord = {
  id?: number | null;
  expected_type?: string | null;
  amount?: string | null;
  paid_amount?: string | null;
  remaining_amount?: string | null;
  currency?: string | null;
  reference_display?: string | null;
  status?: string | null;
  status_reason?: string | null;
  due_at?: string | null;
  bank_event_id?: number | null;
  payment_stage?: string | null;
  payment_status_label?: string | null;
  bank_authentication_guidance?: string | null;
};
type PipelineCreditStatus = {
  configured?: boolean;
  clan_id?: number | null;
  account?: {
    id?: number | null;
    account_key?: string | null;
    balance?: string | null;
    currency?: string | null;
    status?: string | null;
  } | null;
  entries?: any[];
  boundary?: string | null;
};
type PipelineProviderGate = {
  provider_key?: string | null;
  workflow_key?: string | null;
  label?: string | null;
  integration_status?: string | null;
  status?: string | null;
  account_configured?: boolean | null;
  cost_configured?: boolean | null;
  account_exists?: boolean | null;
  balance?: string | null;
  currency?: string | null;
  cost_per_attempt?: string | null;
  boundary?: string | null;
};

type CrossCommunityPoolItem = {
  clan_id?: number | null;
  community_code?: string | null;
  clan_name?: string | null;
  marketplace_name?: string | null;
  currency?: string | null;
  available_balance?: string | null;
  pending_deposits?: string | null;
  pending_withdrawals?: string | null;
  reserved_pool?: string | null;
  effective_available?: string | null;
  membership_pool_balance?: string | null;
  reference?: string | null;
};

type CrossCommunityPoolSummary = {
  user_id?: number | null;
  gmfn_id?: string | null;
  currency?: string | null;
  communities_count?: number | null;
  totals?: {
    available_balance?: string | null;
    pending_deposits?: string | null;
    pending_withdrawals?: string | null;
    reserved_pool?: string | null;
    effective_available?: string | null;
    membership_pool_balance?: string | null;
    guarantee_locked_as_guarantor?: string | null;
  } | null;
  items?: CrossCommunityPoolItem[];
  currency_summaries?: CrossCommunityPoolSummary[];
};

type FinanceGlyphName =
  | "bank"
  | "card"
  | "chart"
  | "check"
  | "community"
  | "down"
  | "history"
  | "ledger"
  | "out"
  | "receipt"
  | "shield"
  | "signal"
  | "wallet";

const FINANCE_GLYPH_ICON_MAP = {
  bank: "financeInstitution",
  card: "financeInstitution",
  chart: "financeInstitution",
  check: "check",
  community: "community",
  down: "financeInstitution",
  history: "records-folder",
  ledger: "evidence",
  out: "wallet",
  receipt: "evidence",
  shield: "shield",
  signal: "financeInstitution",
  wallet: "financeInstitution",
} satisfies Record<FinanceGlyphName, GsnIconName>;

const FINANCE_UI_STORAGE_KEY = "gmfn.finance.sections.v3";

const FINAL_LOAN_STATUSES = new Set([
  "approved",
  "repaid",
  "closed",
  "completed",
  "cancelled",
  "defaulted",
]);

function safeStr(x: any): string {
  return String(x ?? "").trim();
}

function parseFinanceCurrency(value: unknown): string {
  const code = safeStr(value).toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : "";
}

function normalizeFinanceCurrency(
  value: unknown,
  fallback = "NGN"
): string {
  return parseFinanceCurrency(value) || fallback;
}

function routeWithFinanceCurrency(to: string, currency: string): string {
  const [pathAndQuery, hash = ""] = safeStr(to).split("#", 2);
  const [pathname, queryString = ""] = pathAndQuery.split("?", 2);
  const query = new URLSearchParams(queryString);
  query.set("currency", normalizeFinanceCurrency(currency));
  const suffix = hash ? `#${hash}` : "";
  return `${pathname}?${query.toString()}${suffix}`;
}

function firstTruthy(...values: any[]): string {
  for (const value of values) {
    const text = safeStr(value);
    if (text) return text;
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

function positiveNumber(value: any): number {
  const n = Number(value || 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function parseMoneyNumber(value: any): number {
  const raw = safeStr(value).replace(/,/g, "");
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

function fmtMoney(value: any): string {
  return parseMoneyNumber(value).toFixed(2);
}

function fmtFinanceAmount(value: any, currency = "NGN"): string {
  const amount = parseMoneyNumber(value);
  const code = safeStr(currency || "NGN").toUpperCase();
  const pretty = amount.toLocaleString(undefined, {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });

  if (code === "NGN") return `N${pretty}`;
  if (code === "GBP") return `GBP ${pretty}`;
  if (code === "USD") return `USD ${pretty}`;
  if (code === "EUR") return `EUR ${pretty}`;
  return `${pretty} ${code}`;
}

function poolEventDirection(row: PoolEvent): "in" | "out" | "neutral" {
  const eventType = safeStr(row.eventType).toLowerCase();
  const haystack = `${eventType} ${safeStr(row.note)}`.toLowerCase();

  if (
    eventType === "deposit.requested" ||
    eventType === "withdrawal.requested" ||
    haystack.includes("payment instruction generated")
  ) {
    return "neutral";
  }

  if (
    eventType.includes("deposit.confirmed") ||
    eventType.includes("pool.deposit.confirmed")
  ) {
    return "in";
  }

  if (
    haystack.includes("withdraw") ||
    haystack.includes("outflow") ||
    haystack.includes("debit") ||
    haystack.includes("repay") ||
    haystack.includes("payment out")
  ) {
    return "out";
  }

  if (
    haystack.includes("deposit") ||
    haystack.includes("inflow") ||
    haystack.includes("credit") ||
    haystack.includes("contribution") ||
    haystack.includes("paid in") ||
    haystack.includes("payment in")
  ) {
    return "in";
  }

  return "neutral";
}

function poolEventTitle(row: PoolEvent): string {
  const eventType = safeStr(row.eventType).toLowerCase();
  if (eventType === "deposit.requested") return "Payment code";
  if (
    eventType.includes("deposit.confirmed") ||
    eventType.includes("pool.deposit.confirmed")
  ) {
    return "Money received";
  }
  if (eventType === "withdrawal.requested") return "Withdrawal requested";
  return safeStr(row.eventType || "Money event");
}

function poolEventStatus(row: PoolEvent): string {
  const eventType = safeStr(row.eventType).toLowerCase();
  if (eventType === "deposit.requested") return "Not received yet";
  if (eventType === "withdrawal.requested") return "Requested";
  if (safeStr(row.confirmedAt)) return "Confirmed";
  if (
    eventType.includes("deposit.confirmed") ||
    eventType.includes("pool.deposit.confirmed")
  ) {
    return "Received";
  }
  return "-";
}

function rowsOf<T = any>(input: any): T[] {
  if (Array.isArray(input)) return input as T[];
  if (Array.isArray(input?.items)) return input.items as T[];
  if (Array.isArray(input?.data?.items)) return input.data.items as T[];
  if (Array.isArray(input?.results)) return input.results as T[];
  if (Array.isArray(input?.rows)) return input.rows as T[];
  return [];
}

function normalizeCrossCommunityPoolSummary(
  raw: any
): CrossCommunityPoolSummary | null {
  if (!raw) return null;
  const src = raw?.item || raw?.data || raw;
  const items = rowsOf<CrossCommunityPoolItem>(src?.items).map((item) => ({
    clan_id: Number.isFinite(Number(item?.clan_id))
      ? Number(item.clan_id)
      : null,
    community_code: firstTruthy(item?.community_code),
    clan_name: firstTruthy(item?.clan_name),
    marketplace_name: firstTruthy(item?.marketplace_name),
    currency: firstTruthy(item?.currency),
    available_balance: firstTruthy(item?.available_balance),
    pending_deposits: firstTruthy(item?.pending_deposits),
    pending_withdrawals: firstTruthy(item?.pending_withdrawals),
    reserved_pool: firstTruthy(item?.reserved_pool),
    effective_available: firstTruthy(item?.effective_available),
    membership_pool_balance: firstTruthy(item?.membership_pool_balance),
    reference: firstTruthy(item?.reference),
  }));

  return {
    user_id: Number.isFinite(Number(src?.user_id)) ? Number(src.user_id) : null,
    gmfn_id: firstTruthy(src?.gmfn_id),
    currency: firstTruthy(src?.currency, "NGN"),
    communities_count: Number.isFinite(Number(src?.communities_count))
      ? Number(src.communities_count)
      : items.length,
    totals: src?.totals || null,
    items,
    currency_summaries: rowsOf<any>(src?.currency_summaries)
      .map((item) => normalizeCrossCommunityPoolSummary(item))
      .filter(Boolean) as CrossCommunityPoolSummary[],
  };
}

function countTrustEvents(rawCounts: any, names: string[]): number {
  if (!rawCounts || typeof rawCounts !== "object") return 0;
  return names.reduce((sum, name) => {
    const direct = Number(rawCounts[name] || 0);
    if (Number.isFinite(direct)) return sum + direct;
    return sum;
  }, 0);
}

function safeDateTime(x: any): string {
  const raw = safeStr(x);
  if (!raw) return "";
  const d = new Date(raw);
  if (!Number.isFinite(d.getTime())) return raw;
  return d.toLocaleString();
}

function expectedPaymentState(item: ExpectedPaymentRecord): string {
  const serverLabel = safeStr(item.payment_status_label);
  if (serverLabel) return serverLabel;
  const status = safeStr(item.status).toLowerCase();
  if (status === "confirmed" || status === "applied") return "Completed";
  if (status === "partial") return "Part payment confirmed";
  if (item.bank_event_id) return "Waiting for Bank";
  if (safeStr(item.reference_display)) return "Code generated";
  return "Needs code";
}

function expectedPaymentNextAction(item: ExpectedPaymentRecord): string {
  const serverGuidance = safeStr(item.bank_authentication_guidance);
  if (serverGuidance) return serverGuidance;
  const state = expectedPaymentState(item);
  if (state === "Completed") {
    return "Finance shows this payment as confirmed; use the related service only where its page says it is available.";
  }
  if (state === "Waiting for Bank") {
    return "Waiting for finance reconciliation.";
  }
  if (state === "Code generated") {
    return "Pay with the exact reference so finance can reconcile it.";
  }
  return "Generate a code first.";
}

function expectedPaymentProgress(item: ExpectedPaymentRecord): string {
  const currency = safeStr(item.currency || "NGN");
  const paid = safeStr(item.paid_amount);
  const remaining = safeStr(item.remaining_amount);
  if (paid || remaining) {
    return `${paid || "0.00"} ${currency} received; ${remaining || "0.00"} ${currency} left`;
  }
  return expectedPaymentState(item);
}

function apiBase(): string {
  const raw =
    (typeof import.meta !== "undefined" &&
      (import.meta as any)?.env &&
      (import.meta as any).env.VITE_API_BASE_URL) ||
    "/api";
  return String(raw || "").trim().replace(/\/+$/, "");
}

function buildHeaders(clanId?: number): Record<string, string> {
  const token =
    typeof (api as any).getAccessToken === "function"
      ? safeStr((api as any).getAccessToken())
      : "";

  const headers: Record<string, string> = {
    accept: "application/json",
  };

  if (clanId && Number.isFinite(Number(clanId)) && Number(clanId) > 0) {
    headers["X-Clan-Id"] = String(clanId);
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return headers;
}

const FINANCE_JSON_TIMEOUT_MS = 30000;

async function fetchFinanceJson(
  input: RequestInfo | URL,
  init: RequestInit
): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(
    () => controller.abort(),
    FINANCE_JSON_TIMEOUT_MS
  );

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } catch (err: any) {
    if (err?.name === "AbortError") {
      throw new Error(
        "The server did not finish this request. Please check your connection and try again."
      );
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

async function fetchJson(path: string, clanId?: number): Promise<any | null> {
  const res = await fetchFinanceJson(`${apiBase()}${path}`, {
    method: "GET",
    headers: buildHeaders(clanId),
    credentials: "include",
  });

  const text = await res.text();
  let payload: any = null;

  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = text;
  }

  if (!res.ok) {
    throw new Error(
      safeStr(payload?.detail) ||
        safeStr(payload?.message) ||
        `Request failed (${res.status})`
    );
  }

  return payload;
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

function normalizeLoanRow(raw: any): LoanRow | null {
  if (!raw) return null;

  const src = raw?.item || raw?.loan || raw;

  return {
    id: positiveNumber(src?.id || src?.loan_id) || undefined,
    clanId: positiveNumber(src?.clan_id || src?.community_id) || undefined,
    status: firstTruthy(src?.status, src?.loan_status, src?.state, "open"),
    title: firstTruthy(
      src?.title,
      src?.purpose,
      src?.name,
      src?.loan_title,
      src?.description,
      "Support item"
    ),
    role: firstTruthy(
      src?.role,
      src?.my_role,
      src?.participant_role,
      src?.is_guarantor ? "Supporter" : "",
      src?.is_borrower ? "Borrower" : ""
    ),
    borrowerName: firstTruthy(
      src?.borrower_name,
      src?.member_name,
      src?.requester_name
    ),
    guarantorName: firstTruthy(
      src?.guarantor_name,
      src?.supporter_name,
      src?.guarantee_name
    ),
    amount:
      src?.amount ??
      src?.principal_amount ??
      src?.loan_amount ??
      src?.outstanding_amount ??
      src?.requested_amount,
    currency: firstTruthy(src?.currency, src?.currency_code, "NGN"),
    createdAt: firstTruthy(src?.created_at, src?.requested_at),
  };
}

function normalizeLoanSummary(raw: any): LoanSummary | null {
  if (!raw) return null;

  const src = raw?.item || raw?.loan || raw?.data || raw;

  return {
    id: positiveNumber(firstDefined(src?.id, src?.loan_id)) || undefined,
    status: firstTruthy(src?.status),
    amount: firstDefined(src?.amount),
    currency: firstTruthy(src?.currency, "NGN"),
    paidTotal: firstDefined(src?.paid_total, src?.paidTotal),
    remainingAmount: firstDefined(src?.remaining_amount),
    serviceFee: firstDefined(src?.service_fee, src?.serviceFee),
    netDisbursed: firstDefined(src?.net_disbursed, src?.netDisbursed),
    guarantorPool: firstDefined(src?.guarantor_pool, src?.guarantorPool),
    platformRevenue: firstDefined(src?.platform_revenue, src?.platformRevenue),
    guarantorsRequired: positiveNumber(src?.guarantors_required) || undefined,
    approvedGuarantors: positiveNumber(src?.approved_guarantors) || undefined,
    guarantorsTotal: positiveNumber(src?.guarantors_total) || undefined,
    dueAt: firstTruthy(src?.due_at),
    decisionAt: firstTruthy(src?.decision_at),
  };
}

function normalizePoolEvent(raw: any): PoolEvent | null {
  if (!raw) return null;

  const src = raw?.item || raw;

  return {
    id: positiveNumber(src?.id) || undefined,
    eventType: firstTruthy(src?.event_type),
    amount: firstTruthy(src?.amount),
    currency: firstTruthy(src?.currency),
    reference: firstTruthy(src?.reference),
    note: firstTruthy(src?.note),
    createdAt: firstTruthy(src?.created_at),
    confirmedAt: firstTruthy(src?.confirmed_at),
  };
}

function normalizeClanLiquidity(raw: any): ClanLiquidity | null {
  if (!raw) return null;

  const src = raw?.item || raw?.data || raw;

  return {
    clanId: positiveNumber(src?.clan_id) || null,
    clanName: firstTruthy(src?.clan_name),
    currency: firstTruthy(src?.currency),
    activeLoansCount: Number.isFinite(Number(src?.active_loans_count))
      ? Number(src.active_loans_count)
      : null,
    pledgedTotal: firstTruthy(src?.pledged_total),
    lockedTotal: firstTruthy(src?.locked_total),
    releasedTotal: firstTruthy(src?.released_total),
    note: firstTruthy(src?.note),
  };
}

function isActiveLoan(row: LoanRow): boolean {
  const status = safeStr(row?.status).toLowerCase();
  return !FINAL_LOAN_STATUSES.has(status);
}

function isBorrowerLoan(row: LoanRow): boolean {
  const role = safeStr(row?.role).toLowerCase();
  return role === "borrower" || role.includes("borrow");
}

function pageCard(bg = "#FFFFFF"): React.CSSProperties {
  return institutionalPageCard(bg);
}

function innerCard(bg = "#FFFFFF"): React.CSSProperties {
  return institutionalInnerCard(bg);
}

function sectionLabel(): React.CSSProperties {
  return {
    fontSize: 12,
    color: "#42617D",
    fontWeight: 900,
    letterSpacing: 0,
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
      ? "linear-gradient(180deg, #EAF3FF 0%, #D9EAFE 100%)"
      : "linear-gradient(180deg, #FFFFFF 0%, #F3F7FC 100%)",
    color: primary ? "#0B4EA2" : "#243B53",
    fontSize: 12,
    fontWeight: 900,
    whiteSpace: "normal",
    border: primary
      ? "1px solid rgba(31,115,224,0.22)"
      : "1px solid rgba(9,27,46,0.10)",
  };
}

function FinanceGlyph({
  name,
  size = 22,
  color = "currentColor",
}: {
  name: FinanceGlyphName;
  size?: number;
  color?: string;
}) {
  return (
    <GsnLegacyIcon
      name={FINANCE_GLYPH_ICON_MAP[name]}
      size={Math.max(size, Math.round(size * 1.15))}
      decorative
      style={{ display: "inline-grid", flex: "0 0 auto", color }}
    />
  );
}

function FinanceSectionLabel({
  icon,
  children,
  color,
}: {
  icon: FinanceGlyphName;
  children: React.ReactNode;
  color?: string;
}) {
  return (
    <div
      style={{
        ...sectionLabel(),
        color: color || "#42617D",
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
      }}
    >
      <FinanceGlyph name={icon} size={17} />
      <span>{children}</span>
    </div>
  );
}

function financeToolButtonStyle(
  isCompact: boolean,
  primary = false
): React.CSSProperties {
  const compactHeight = 48;
  const desktopHeight = 132;

  return {
    height: isCompact ? compactHeight : desktopHeight,
    minHeight: isCompact ? compactHeight : desktopHeight,
    maxHeight: isCompact ? compactHeight : desktopHeight,
    borderRadius: 22,
    border: primary
      ? "1px solid rgba(183, 131, 33, 0.42)"
      : "1px solid rgba(19, 95, 209, 0.14)",
    background: primary
      ? "linear-gradient(180deg, #FFE28A 0%, #D6AA45 70%, #B78321 100%)"
      : "linear-gradient(180deg, #FFFFFF 0%, #F8FBFF 56%, #EEF6FF 100%)",
    boxShadow:
      "0 14px 30px rgba(7,23,44,0.09), inset 0 1px 0 rgba(255,255,255,0.85)",
    color: "#07172C",
    display: "grid",
    gap: isCompact ? 3 : 10,
    justifyItems: "center",
    alignContent: "center",
    padding: isCompact ? "5px 6px" : 16,
    textAlign: "center",
    minWidth: 0,
    overflow: "hidden",
  };
}

function financeMiniToolButtonStyle(isCompact: boolean): React.CSSProperties {
  const compactHeight = 52;
  const desktopHeight = 76;

  return {
    height: isCompact ? compactHeight : desktopHeight,
    minHeight: isCompact ? compactHeight : desktopHeight,
    maxHeight: isCompact ? compactHeight : desktopHeight,
    padding: isCompact ? "12px 10px" : "12px",
    borderRadius: 20,
    border: "1px solid rgba(216, 227, 238, 0.95)",
    background:
      "linear-gradient(180deg, #FFFFFF 0%, #F8FBFF 58%, #F0F6FD 100%)",
    boxShadow: "0 10px 22px rgba(7, 23, 44, 0.07)",
    color: "#07172C",
    textAlign: "left",
    display: isCompact ? "flex" : "block",
    alignItems: isCompact ? "center" : undefined,
    justifyContent: isCompact ? "flex-start" : undefined,
    minWidth: 0,
    overflow: "hidden",
  };
}

function financeDarkButtonStyle(): React.CSSProperties {
  return {
    border: "1px solid rgba(121,149,190,0.20)",
    background:
      "linear-gradient(180deg, rgba(15,33,54,0.94) 0%, rgba(21,45,71,0.92) 100%)",
    color: "#E6EEF8",
    fontWeight: 800,
    boxShadow:
      "0 12px 24px rgba(2,6,23,0.16), inset 0 1px 0 rgba(255,255,255,0.06)",
  };
}

function financeCollapseButtonStyle(): React.CSSProperties {
  return {
    borderRadius: 999,
    border: "1px solid rgba(31,115,224,0.20)",
    background:
      "linear-gradient(180deg, #FFFFFF 0%, #F5F9FE 50%, #EAF3FF 100%)",
    color: "#0B4EA2",
    fontWeight: 900,
    boxShadow:
      "0 10px 22px rgba(7,23,44,0.08), inset 0 1px 0 rgba(255,255,255,0.86)",
  };
}

function helperText(): React.CSSProperties {
  return {
    color: "#425E78",
    fontSize: 14,
    lineHeight: 1.45,
  };
}

function tableWrap(): React.CSSProperties {
  return {
    width: "100%",
    overflowX: "auto",
    borderRadius: 16,
    border: "1px solid rgba(123,161,204,0.14)",
    background: "linear-gradient(180deg, rgba(13,28,45,0.96) 0%, rgba(18,40,64,0.94) 100%)",
  };
}

function financeTable(): React.CSSProperties {
  return {
    width: "100%",
    minWidth: 720,
    borderCollapse: "collapse",
  };
}

function tableHeadCell(): React.CSSProperties {
  return {
    padding: "11px 12px",
    borderBottom: "1px solid rgba(123,161,204,0.14)",
    background: "rgba(255,255,255,0.06)",
    color: "#C8D8EA",
    fontSize: 11,
    fontWeight: 950,
    letterSpacing: 0,
    textAlign: "left",
    textTransform: "uppercase",
    whiteSpace: "nowrap",
  };
}

function tableCell(strong = false): React.CSSProperties {
  return {
    padding: "12px",
    borderBottom: "1px solid rgba(123,161,204,0.10)",
    color: strong ? "#F8FBFF" : "#D8E5F3",
    fontSize: 13.5,
    fontWeight: strong ? 900 : 700,
    lineHeight: 1.45,
    verticalAlign: "top",
  };
}

function emptyRecord(text: string) {
  return (
    <div style={{ ...helperText(), color: "#5D7389" }}>
      {text}
    </div>
  );
}

function FinanceMobileRecord({
  title,
  tone = "neutral",
  rows,
}: {
  title: string;
  tone?: "neutral" | "watch" | "good";
  rows: Array<[string, React.ReactNode]>;
}) {
  const accent =
    tone === "watch" ? "#B78321" : tone === "good" ? "#168254" : "#0B4EA2";

  return (
    <div
      style={{
        ...innerCard("#F8FBFF"),
        borderColor: "rgba(31,115,224,0.12)",
        display: "grid",
        gap: 10,
        minWidth: 0,
      }}
    >
      <div
        style={{
          color: "#07172C",
          fontSize: 15,
          fontWeight: 950,
          lineHeight: 1.22,
          overflowWrap: "break-word",
        }}
      >
        {title}
      </div>
      <div
        aria-hidden="true"
        style={{
          width: 44,
          height: 3,
          borderRadius: 999,
          background: accent,
        }}
      />
      <div style={{ display: "grid", gap: 8 }}>
        {rows.map(([label, value]) => (
          <div
            key={label}
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(92px, 0.42fr) minmax(0, 1fr)",
              gap: 10,
              alignItems: "start",
              minWidth: 0,
            }}
          >
            <div
              style={{
                color: "#5D7389",
                fontSize: 11,
                fontWeight: 900,
                letterSpacing: 0,
                lineHeight: 1.25,
                textTransform: "uppercase",
              }}
            >
              {label}
            </div>
            <div
              style={{
                color: "#243B53",
                fontSize: 13.5,
                fontWeight: 800,
                lineHeight: 1.35,
                minWidth: 0,
                overflowWrap: "break-word",
                wordBreak: "normal",
              }}
            >
              {value}
            </div>
          </div>
        ))}
      </div>
    </div>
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

function defaultCollapseState(): CollapseState {
  return {
    overview: true,
    borrower: true,
    pipelineCredits: true,
    events: true,
    reconciliation: true,
  };
}

function normalizeCollapseState(raw: any): CollapseState {
  const base = defaultCollapseState();

  return {
    overview: Boolean(raw?.overview ?? base.overview),
    borrower: Boolean(raw?.borrower ?? base.borrower),
    pipelineCredits: Boolean(raw?.pipelineCredits ?? base.pipelineCredits),
    events: Boolean(raw?.events ?? base.events),
    reconciliation: Boolean(raw?.reconciliation ?? base.reconciliation),
  };
}

function communityPublicId(currentClan: any): string {
  return (
    firstTruthy(
      currentClan?.community_code,
      currentClan?.community?.community_code,
      currentClan?.profile?.community_code,
      currentClan?.marketplace?.community_code
    ) || "Waiting for setup"
  );
}

function communityRole(currentClan: any): string {
  return (
    firstTruthy(
      currentClan?.role,
      currentClan?.member_role,
      currentClan?.membership_role,
      currentClan?.participant_role
    ) || "Member"
  );
}

function routeTarget(intent: CtaIntent, communityId: number, debugId: string): string {
  return resolveCtaTarget(intent, { communityId, debugId }).to as string;
}

export default function FinancePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const routeSelectedClanId = useMemo(() => {
    const query = new URLSearchParams(location.search);
    return positiveNumber(
      query.get("clan_id") ||
        query.get("community") ||
        query.get("community_id")
    );
  }, [location.search]);
  const routeSelectedCurrency = useMemo(() => {
    const query = new URLSearchParams(location.search);
    return parseFinanceCurrency(query.get("currency"));
  }, [location.search]);
  const selectedClanId =
    routeSelectedClanId || Number((api as any).getSelectedClanId?.() || 0);
  const [selectedCurrency, setSelectedCurrency] = useState(
    routeSelectedCurrency || "NGN"
  );
  const [preferredCurrency, setPreferredCurrency] = useState("NGN");
  const [currencyReady, setCurrencyReady] = useState(
    Boolean(routeSelectedCurrency)
  );
  const routes = useMemo(
    () => ({
      dashboard: routeTarget("dashboard", selectedClanId, "finance.route.dashboard"),
      marketplace: routeTarget("marketplace", selectedClanId, "finance.route.marketplace"),
      moneyIn: routeWithFinanceCurrency(
        routeTarget("moneyIn", selectedClanId, "finance.route.money-in-target"),
        selectedCurrency
      ),
      moneyOut: routeWithFinanceCurrency(
        routeTarget("moneyOut", selectedClanId, "finance.route.money-out-target"),
        selectedCurrency
      ),
      paymentRails: routeWithFinanceCurrency(
        routeTarget("paymentRails", selectedClanId, "finance.route.payment-rails-target"),
        selectedCurrency
      ),
      payoutDetails: routeWithFinanceCurrency(
        routeTarget("payoutDetails", selectedClanId, "finance.route.payout-details-target"),
        selectedCurrency
      ),
      loanReadiness: routeTarget("loanReadiness", selectedClanId, "finance.route.loan-readiness-target"),
      trust: routeTarget("trust", selectedClanId, "finance.route.trust-target"),
      loans: routeTarget("loans", selectedClanId, "finance.route.loans-target"),
    }),
    [selectedClanId, selectedCurrency]
  );
  const financeRevealRef = useRef<number | null>(null);
  const financeLoadSeqRef = useRef(0);
  const financeLoadContextRef = useRef("");

  const [isCompact, setIsCompact] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.innerWidth <= 980;
  });

  const [collapsed, setCollapsed] = useState<CollapseState>(() =>
    normalizeCollapseState(
      readLocalJSON(FINANCE_UI_STORAGE_KEY, defaultCollapseState())
    )
  );
  const [otherFinanceLanesOpen, setOtherFinanceLanesOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [me, setMe] = useState<any>(null);
  const [currentClan, setCurrentClan] = useState<any>(null);
  const [moneySurface, setMoneySurface] = useState<CommunityMoneySurface | null>(
    null
  );
  const [poolState, setPoolState] = useState<any>(null);
  const [loans, setLoans] = useState<LoanRow[]>([]);
  const [loanSummaries, setLoanSummaries] = useState<Record<number, LoanSummary>>(
    {}
  );
  const [poolEvents, setPoolEvents] = useState<PoolEvent[]>([]);
  const [clanLiquidity, setClanLiquidity] = useState<ClanLiquidity | null>(null);
  const [expectedPayments, setExpectedPayments] = useState<ExpectedPaymentRecord[]>(
    []
  );
  const [crossCommunityPool, setCrossCommunityPool] =
    useState<CrossCommunityPoolSummary | null>(null);
  const [trustWhy, setTrustWhy] = useState<any>(null);
  const [guarantorEarnings, setGuarantorEarnings] = useState<any>(null);
  const [pipelineTopupAmount, setPipelineTopupAmount] = useState("50.00");
  const [pipelineTopupBusy, setPipelineTopupBusy] = useState(false);
  const [pipelineTopupResult, setPipelineTopupResult] = useState<any | null>(null);
  const [pipelineCreditStatus, setPipelineCreditStatus] =
    useState<PipelineCreditStatus | null>(null);
  const [pipelineProviderGates, setPipelineProviderGates] =
    useState<PipelineProviderGate[]>([]);
  const [pipelineProviderGatesVisible, setPipelineProviderGatesVisible] =
    useState(false);
  const [pipelineTopupMessage, setPipelineTopupMessage] = useState("");

  useEffect(() => {
    if (routeSelectedClanId <= 0) return;
    (api as any).setSelectedClanId?.(routeSelectedClanId);
  }, [routeSelectedClanId]);

  useEffect(() => {
    let alive = true;
    const getSettings = (api as any).getMySettings;

    if (routeSelectedCurrency) {
      setSelectedCurrency(routeSelectedCurrency);
      setCurrencyReady(true);
    } else {
      setCurrencyReady(false);
    }

    if (typeof getSettings !== "function") {
      if (!routeSelectedCurrency) {
        setSelectedCurrency("NGN");
        setCurrencyReady(true);
      }
      return () => {
        alive = false;
      };
    }

    void getSettings()
      .then((settings: any) => {
        if (!alive) return;
        const nextPreferredCurrency = normalizeFinanceCurrency(
          settings?.preferredCurrency
        );
        setPreferredCurrency(nextPreferredCurrency);
        if (!routeSelectedCurrency) {
          setSelectedCurrency(nextPreferredCurrency);
          setCurrencyReady(true);
        }
      })
      .catch(() => {
        if (alive && !routeSelectedCurrency) {
          setSelectedCurrency("NGN");
          setCurrencyReady(true);
        }
      });

    return () => {
      alive = false;
    };
  }, [routeSelectedCurrency]);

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
    return () => {
      if (
        typeof window !== "undefined" &&
        financeRevealRef.current !== null
      ) {
        window.cancelAnimationFrame(financeRevealRef.current);
        financeRevealRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    writeLocalJSON(FINANCE_UI_STORAGE_KEY, collapsed);
  }, [collapsed]);

  useEffect(() => {
    if (!currencyReady) return;

    let alive = true;
    const contextKey = `community:${selectedClanId || "none"}:currency:${selectedCurrency}`;
    const loadSeq = financeLoadSeqRef.current + 1;
    financeLoadSeqRef.current = loadSeq;
    financeLoadContextRef.current = contextKey;

    function isCurrentFinanceLoad() {
      return (
        alive &&
        financeLoadSeqRef.current === loadSeq &&
        financeLoadContextRef.current === contextKey
      );
    }

    async function loadLoanSummary(
      loanId: number,
      clanId: number
    ): Promise<LoanSummary | null> {
      const viaFn = await callFirstAvailable(
        ["getLoanSummary", "getLoan", "getLoanById"],
        [[loanId], [{ loan_id: loanId }], []]
      );

      if (viaFn) return normalizeLoanSummary(viaFn);

      const direct = await fetchJson(`/loans/${loanId}/summary`, clanId).catch(
        () => null
      );

      return normalizeLoanSummary(direct);
    }

    (async () => {
      setLoading(true);
      setCurrentClan(null);
      setMoneySurface(null);
      setPoolState(null);
      setLoans([]);
      setLoanSummaries({});
      setPoolEvents([]);
      setClanLiquidity(null);
      setExpectedPayments([]);
      setPipelineCreditStatus(null);
      setPipelineProviderGates([]);
      setCrossCommunityPool(null);
      setTrustWhy(null);
      setGuarantorEarnings(null);

      try {
        const scopedClanOptions =
          selectedClanId > 0 ? { clan_id: selectedClanId } : undefined;

        const mePromise =
          typeof (api as any).getMe === "function"
            ? (api as any).getMe().catch(() => null)
            : Promise.resolve(null);

        const clanPromise =
          typeof (api as any).getCurrentClan === "function"
            ? (api as any).getCurrentClan().catch(() => null)
            : Promise.resolve(null);

        const loansPromise =
          typeof (api as any).listMyLoans === "function"
            ? (api as any).listMyLoans(scopedClanOptions).catch(() => [])
            : Promise.resolve([]);

        const poolPromise =
          typeof (api as any).getPoolMe === "function"
            ? (api as any)
                .getPoolMe(selectedCurrency, 20, scopedClanOptions)
                .catch(() => null)
            : Promise.resolve(null);

        const crossPoolPromise =
          typeof (api as any).getPoolMeSummary === "function"
            ? (api as any)
                .getPoolMeSummary(selectedCurrency, {
                  include_all_currencies: true,
                })
                .catch(() => null)
            : Promise.resolve(null);

        const trustWhyPromise =
          typeof (api as any).getTrustWhyMe === "function"
            ? (api as any).getTrustWhyMe().catch(() => null)
            : Promise.resolve(null);

        const guarantorEarningsPromise =
          typeof (api as any).getMyGuarantorEarnings === "function"
            ? (api as any)
                .getMyGuarantorEarnings(100, selectedCurrency)
                .catch(() => null)
            : Promise.resolve(null);

        const providerGatesPromise =
          selectedClanId > 0 &&
          typeof (api as any).getCommunityPipelineCreditProviderGates === "function"
            ? (api as any)
                .getCommunityPipelineCreditProviderGates({ clan_id: selectedClanId })
                .catch(() =>
                  typeof (api as any).getPipelineCreditProviderGates === "function"
                    ? (api as any).getPipelineCreditProviderGates().catch(() => null)
                    : null
                )
            : typeof (api as any).getPipelineCreditProviderGates === "function"
              ? (api as any).getPipelineCreditProviderGates().catch(() => null)
              : Promise.resolve(null);
        const [
          meRes,
          clanRes,
          loansRes,
          poolRes,
          crossPoolRes,
          trustWhyRes,
          guarantorEarningsRes,
          providerGatesRes,
        ] = await Promise.all([
          mePromise,
          clanPromise,
          loansPromise,
          poolPromise,
          crossPoolPromise,
          trustWhyPromise,
          guarantorEarningsPromise,
          providerGatesPromise,
        ]);

        if (!isCurrentFinanceLoad()) return;

        const normalizedLoans = rowsOf<any>(loansRes)
          .map((row) => normalizeLoanRow(row))
          .filter(Boolean) as LoanRow[];

        const filteredLoans = normalizedLoans.filter((row) => {
          const rowClanId = Number(row?.clanId || 0);
          return rowClanId <= 0 || rowClanId === selectedClanId;
        });

        setMe(meRes || null);
        setCurrentClan(clanRes || null);
        setLoans(filteredLoans);
        setPoolState(poolRes || null);
        setCrossCommunityPool(normalizeCrossCommunityPoolSummary(crossPoolRes));
        setTrustWhy(trustWhyRes || null);
        setGuarantorEarnings(guarantorEarningsRes || null);
        setPipelineProviderGates(rowsOf<PipelineProviderGate>(providerGatesRes));

        const gmfnId = firstTruthy(meRes?.gmfn_id);

        if (selectedClanId) {
          const [surface, liquidityRes, expectedRes, pipelineCreditRes] = await Promise.all([
            gmfnId
              ? getCommunityMoneySurface(
                  selectedClanId,
                  gmfnId,
                  selectedCurrency
                ).catch(() => null)
              : Promise.resolve(null),
            fetchJson(
              "/analytics/clan-liquidity?" +
                new URLSearchParams({ currency: selectedCurrency }).toString(),
              selectedClanId
            ).catch(() => null),
            fetchJson(
              `/payment-instructions/my/expected?clan_id=${encodeURIComponent(
                String(selectedClanId)
              )}&limit=100`,
              selectedClanId
            ).catch(() => ({ items: [] })),
            typeof (api as any).getCommunityPipelineCreditStatus === "function"
              ? (api as any)
                  .getCommunityPipelineCreditStatus({ clan_id: selectedClanId, limit: 8 })
                  .catch(() => null)
              : Promise.resolve(null),
          ]);

          if (!isCurrentFinanceLoad()) return;

          setMoneySurface(surface);
          setClanLiquidity(normalizeClanLiquidity(liquidityRes));
          setExpectedPayments(rowsOf<ExpectedPaymentRecord>(expectedRes));
          setPipelineCreditStatus((pipelineCreditRes || null) as PipelineCreditStatus | null);
        } else {
          setMoneySurface(null);
          setClanLiquidity(null);
          setExpectedPayments([]);
          setPipelineCreditStatus(null);
        }

        const summaryTargets = filteredLoans
          .filter(
            (row) =>
              isActiveLoan(row) &&
              isBorrowerLoan(row) &&
              normalizeFinanceCurrency(row.currency) === selectedCurrency
          )
          .slice(0, 12);
        const summaryPairs = await Promise.all(
          summaryTargets.map(async (row) => {
            const loanId = positiveNumber(row.id);
            if (!loanId || !selectedClanId) return null;
            const summary = await loadLoanSummary(loanId, selectedClanId).catch(
              () => null
            );
            return summary ? ([loanId, summary] as const) : null;
          })
        );

        if (!isCurrentFinanceLoad()) return;

        const nextSummaryMap: Record<number, LoanSummary> = {};
        for (const pair of summaryPairs) {
          if (!pair) continue;
          nextSummaryMap[pair[0]] = pair[1];
        }
        setLoanSummaries(nextSummaryMap);

        const poolEventRows = rowsOf<any>(poolRes?.recent_events || poolRes)
          .map((row) => normalizePoolEvent(row))
          .filter(Boolean) as PoolEvent[];

        setPoolEvents(poolEventRows);
      } finally {
        if (isCurrentFinanceLoad()) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [currencyReady, selectedClanId, selectedCurrency]);

  const communityLabel = useMemo(() => {
    return (
      firstTruthy(
        currentClan?.marketplace_name,
        currentClan?.name,
        currentClan?.display_name,
        currentClan?.title
      ) || (selectedClanId ? `Community ${selectedClanId}` : "No current community")
    );
  }, [currentClan, selectedClanId]);

  const publicCommunityCode = useMemo(() => {
    return communityPublicId(currentClan);
  }, [currentClan]);

  const memberRole = useMemo(() => {
    return communityRole(currentClan);
  }, [currentClan]);

  const gmfnId = useMemo(() => {
    return firstTruthy(me?.gmfn_id, "Waiting for setup");
  }, [me]);

  const activeLoans = useMemo(() => loans.filter(isActiveLoan), [loans]);
  const borrowerLoans = useMemo(
    () => activeLoans.filter(isBorrowerLoan),
    [activeLoans]
  );
  const rawGuarantorExposure: GuarantorExposureSummary | null =
    moneySurface?.guarantorExposure || null;

  const poolAmount = safeStr(
    moneySurface?.poolAmount ||
      poolState?.available_balance ||
      poolState?.availableBalance ||
      "0.00"
  );
  const effectiveAvailable = safeStr(
    moneySurface?.effectiveAvailable ||
      poolState?.effective_available ||
      poolState?.available_balance ||
      "0.00"
  );
  const reservedPool = safeStr(
    moneySurface?.reservedPool || poolState?.reserved_pool || "0.00"
  );
  const pendingDeposits = safeStr(
    moneySurface?.pendingDeposits || poolState?.pending_deposits || "0.00"
  );
  const pendingWithdrawals = safeStr(
    moneySurface?.pendingWithdrawals || poolState?.pending_withdrawals || "0.00"
  );
  const poolCurrency = normalizeFinanceCurrency(
    moneySurface?.poolCurrency || poolState?.currency,
    selectedCurrency
  );
  const guarantorExposure =
    parseFinanceCurrency(rawGuarantorExposure?.currency) === poolCurrency
      ? rawGuarantorExposure
      : null;
  const poolReference = safeStr(
    moneySurface?.poolReference || poolState?.reference || ""
  );

  const crossCommunityItems = useMemo(() => {
    return Array.isArray(crossCommunityPool?.items)
      ? crossCommunityPool.items
      : [];
  }, [crossCommunityPool]);

  const crossTotals = (crossCommunityPool?.totals || {}) as NonNullable<
    CrossCommunityPoolSummary["totals"]
  >;
  const crossCurrency = normalizeFinanceCurrency(
    crossCommunityPool?.currency || poolCurrency,
    selectedCurrency
  );
  const financeCurrencyOptions = useMemo(() => {
    const recordedCurrencies = rowsOf<CrossCommunityPoolSummary>(
      crossCommunityPool?.currency_summaries
    )
      .map((row) => parseFinanceCurrency(row.currency))
      .filter(Boolean);
    return Array.from(
      new Set([selectedCurrency, preferredCurrency, ...recordedCurrencies])
    ).sort((left, right) => {
      if (left === selectedCurrency) return -1;
      if (right === selectedCurrency) return 1;
      if (left === preferredCurrency) return -1;
      if (right === preferredCurrency) return 1;
      return left.localeCompare(right);
    });
  }, [crossCommunityPool, preferredCurrency, selectedCurrency]);
  const crossCommunitiesCount =
    positiveNumber(crossCommunityPool?.communities_count) ||
    crossCommunityItems.length ||
    (selectedClanId ? 1 : 0);
  const crossAvailableBalance = safeStr(
    crossTotals?.available_balance || poolAmount || "0.00"
  );
  const crossEffectiveAvailable = safeStr(
    crossTotals?.effective_available || effectiveAvailable || "0.00"
  );
  const crossPendingDeposits = safeStr(
    crossTotals?.pending_deposits || pendingDeposits || "0.00"
  );
  const crossPendingWithdrawals = safeStr(
    crossTotals?.pending_withdrawals || pendingWithdrawals || "0.00"
  );
  const crossReservedPool = safeStr(
    crossTotals?.reserved_pool || reservedPool || "0.00"
  );
  const crossLockedGuarantees = safeStr(
    crossTotals?.guarantee_locked_as_guarantor ||
      guarantorExposure?.totalLocked ||
      "0.00"
  );

  const trustComputed = trustWhy?.computed || {};
  const trustCounts = trustComputed?.counts || {};
  const trustScore = firstTruthy(
    trustComputed?.standing_score,
    trustComputed?.trust_score,
    trustComputed?.score,
    me?.trust_score,
    "0"
  );
  const trustBand = firstTruthy(
    trustComputed?.trust_band,
    trustComputed?.band,
    me?.trust_band,
    "Not ready"
  );
  const trustPosture = getContextualEvidencePosture(
    trustScore === "0" ? "" : trustScore,
    trustBand
  );
  const canonicalFullRepaymentCount = Number(trustCounts?.full_repayments);
  const repaymentRecordCount = Number.isFinite(canonicalFullRepaymentCount)
    ? canonicalFullRepaymentCount
    : countTrustEvents(trustCounts, [
        "loan_fully_repaid",
        "loan_repaid",
        "repaid",
        "repayment_full",
        "full_repayment",
        "loan_repayment_completed",
      ]);
  const supportRecordCount = countTrustEvents(trustCounts, [
    "guarantor_success",
    "guarantor_repayment_success",
    "guarantor_supported_repaid",
    "guarantor_credit",
  ]);
  const canonicalMissedPaymentCount = Number(trustCounts?.missed_payments);
  const canonicalDefaultCount = Number(trustCounts?.defaults);
  const hasCanonicalFinancePressureCount =
    Number.isFinite(canonicalMissedPaymentCount) ||
    Number.isFinite(canonicalDefaultCount);
  const financePressureEventCount = hasCanonicalFinancePressureCount
    ? (Number.isFinite(canonicalMissedPaymentCount)
        ? Math.max(0, canonicalMissedPaymentCount)
        : 0) +
      (Number.isFinite(canonicalDefaultCount)
        ? Math.max(0, canonicalDefaultCount)
        : 0)
    : countTrustEvents(trustCounts, [
        "missed_payment",
        "repayment_missed",
        "late_payment",
        "overdue",
        "default",
        "loan_defaulted",
        "write_off",
      ]);
  const guarantorEarningsItems = useMemo(
    () =>
      rowsOf<any>(guarantorEarnings).filter(
        (item) =>
          normalizeFinanceCurrency(item?.currency, crossCurrency) ===
          crossCurrency
      ),
    [crossCurrency, guarantorEarnings]
  );
  const guarantorEarningsTotal = useMemo(
    () =>
      guarantorEarningsItems.reduce(
        (sum, item) => sum + parseMoneyNumber(item?.payable_amount),
        0
      ),
    [guarantorEarningsItems]
  );

  const allActiveExpectedPayments = useMemo(() => {
    return expectedPayments.filter((item) => {
      const status = safeStr(item?.status).toLowerCase();
      return !["applied", "cancelled", "expired"].includes(status);
    });
  }, [expectedPayments]);

  const activeExpectedPayments = useMemo(
    () =>
      allActiveExpectedPayments.filter(
        (item) =>
          normalizeFinanceCurrency(item?.currency, crossCurrency) ===
          crossCurrency
      ),
    [allActiveExpectedPayments, crossCurrency]
  );

  const pendingReconciliationCount = useMemo(() => {
    return activeExpectedPayments.filter((item) => {
      const status = safeStr(item?.status).toLowerCase();
      return ![
        "confirmed",
        "applied",
        "cancelled",
        "canceled",
        "expired",
        "failed",
        "defaulted",
      ].includes(status);
    }).length;
  }, [activeExpectedPayments]);

  const pipelineCreditExpectedPayments = useMemo(() => {
    return allActiveExpectedPayments.filter(
      (item) => safeStr(item?.expected_type).toLowerCase() === "pipeline_credit_topup"
    );
  }, [allActiveExpectedPayments]);

  const latestPipelineTopup = pipelineTopupResult || pipelineCreditExpectedPayments[0] || null;
  const pipelineCreditAccount = pipelineCreditStatus?.account || null;
  const pipelineCreditConfigured = Boolean(
    pipelineCreditStatus?.configured && pipelineCreditAccount
  );
  const pipelineCreditBalance = safeStr(pipelineCreditAccount?.balance || "0.00");
  const pipelineCreditCurrency = safeStr(pipelineCreditAccount?.currency || "GBP");
  const pipelineCreditEntryCount = rowsOf<any>(pipelineCreditStatus?.entries).length;
  const wiredPipelineProviderGates = pipelineProviderGates.filter((item) =>
    ["wired", "community_admin_route_wired_default_uploads_local"].includes(
      safeStr(item.integration_status).toLowerCase()
    )
  );
  const blockedPipelineProviderGates = pipelineProviderGates.filter((item) =>
    safeStr(item.status).toLowerCase().startsWith("blocked")
  );
  const notWiredPipelineProviderGates = pipelineProviderGates.filter(
    (item) => safeStr(item.integration_status).toLowerCase() === "not_wired"
  );

  const expectedPaymentStateCounts = useMemo(() => {
    return activeExpectedPayments.reduce(
      (acc, item) => {
        const status = safeStr(item.status).toLowerCase();
        if (status === "confirmed" || status === "applied") acc.confirmed += 1;
        else if (status === "partial") acc.partial += 1;
        else if (item.bank_event_id) acc.matched += 1;
        else if (safeStr(item.reference_display)) acc.awaitingReconciliation += 1;
        else acc.awaitingIssue += 1;
        return acc;
      },
      {
        confirmed: 0,
        partial: 0,
        matched: 0,
        awaitingReconciliation: 0,
        awaitingIssue: 0,
      }
    );
  }, [activeExpectedPayments]);

  const selectedCurrencyBorrowerLoans = useMemo(
    () =>
      borrowerLoans.filter((row) => {
        const summary = loanSummaries[positiveNumber(row.id)];
        return (
          normalizeFinanceCurrency(
            summary?.currency || row.currency,
            crossCurrency
          ) === crossCurrency
        );
      }),
    [borrowerLoans, crossCurrency, loanSummaries]
  );

  const borrowerRemainingTotal = useMemo(() => {
    return selectedCurrencyBorrowerLoans.reduce((sum, row) => {
      const summary = loanSummaries[positiveNumber(row.id)];
      return sum + parseMoneyNumber(summary?.remainingAmount);
    }, 0);
  }, [loanSummaries, selectedCurrencyBorrowerLoans]);

  const borrowerRequestedTotal = useMemo(() => {
    return selectedCurrencyBorrowerLoans.reduce((sum, row) => {
      return sum + parseMoneyNumber(row.amount);
    }, 0);
  }, [selectedCurrencyBorrowerLoans]);

  const financeHelps = useMemo(() => {
    const rows: string[] = [];

    if (crossCommunitiesCount > 0) {
      rows.push(
        `You have finance records in ${crossCommunitiesCount} communit${
          crossCommunitiesCount === 1 ? "y" : "ies"
        } under this GSN ID.`
      );
    }

    if (parseMoneyNumber(crossEffectiveAvailable) > 0) {
      rows.push(
        `Money available across your communities: ${fmtMoney(
          crossEffectiveAvailable
        )} ${crossCurrency}.`
      );
    }

    if (repaymentRecordCount > 0) {
      rows.push(
        `${repaymentRecordCount} repayment record${
          repaymentRecordCount === 1 ? "" : "s"
        } supporting your trust history.`
      );
    }

    if (supportRecordCount > 0) {
      rows.push(
        `${supportRecordCount} successful support record${
          supportRecordCount === 1 ? "" : "s"
        } in your name.`
      );
    }

    if (guarantorEarningsTotal > 0) {
      rows.push(
        `Earned supporter value: ${fmtMoney(
          guarantorEarningsTotal
        )} ${crossCurrency}.`
      );
    }

    if (rows.length === 0) {
      rows.push(
        "Your positive finance signals will grow as payments and support records are completed."
      );
    }

    return rows.slice(0, 5);
  }, [
    crossCommunitiesCount,
    crossCurrency,
    crossEffectiveAvailable,
    guarantorEarningsTotal,
    repaymentRecordCount,
    supportRecordCount,
  ]);

  const financeWatchItems = useMemo(() => {
    const rows: string[] = [];

    if (borrowerRemainingTotal > 0) {
      rows.push(
        `You still have ${fmtMoney(
          borrowerRemainingTotal
        )} ${crossCurrency} remaining on support you requested.`
      );
    }

    if (parseMoneyNumber(crossLockedGuarantees) > 0) {
      rows.push(
        `You have ${fmtMoney(
          crossLockedGuarantees
        )} ${crossCurrency} still held for active support.`
      );
    }

    if (pendingReconciliationCount > 0) {
      rows.push(
        `${pendingReconciliationCount} payment item${
          pendingReconciliationCount === 1 ? "" : "s"
        } still need completion.`
      );
    }

    if (parseMoneyNumber(crossPendingWithdrawals) > 0) {
      rows.push(
        `Money out still waiting: ${fmtMoney(
          crossPendingWithdrawals
        )} ${crossCurrency}.`
      );
    }

    if (parseMoneyNumber(crossPendingDeposits) > 0) {
      rows.push(
        `Money in still waiting: ${fmtMoney(
          crossPendingDeposits
        )} ${crossCurrency}.`
      );
    }

    if (financePressureEventCount > 0) {
      rows.push(
        `${financePressureEventCount} finance pressure event${
          financePressureEventCount === 1 ? "" : "s"
        } needing attention.`
      );
    }

    if (rows.length === 0) {
      rows.push(
        "Nothing urgent is standing out from your finance records right now."
      );
    }

    return rows.slice(0, 5);
  }, [
    borrowerRemainingTotal,
    crossCurrency,
    crossLockedGuarantees,
    crossPendingDeposits,
    crossPendingWithdrawals,
    financePressureEventCount,
    pendingReconciliationCount,
  ]);

  const visibleMonthEvents = useMemo(() => {
    const now = new Date();
    return poolEvents.filter((row) => {
      const raw = firstTruthy(row.createdAt, row.confirmedAt);
      if (!raw) return false;
      const date = new Date(raw);
      if (!Number.isFinite(date.getTime())) return false;
      return (
        date.getFullYear() === now.getFullYear() &&
        date.getMonth() === now.getMonth()
      );
    });
  }, [poolEvents]);

  const visibleMonthInflow = useMemo(
    () =>
      visibleMonthEvents
        .filter((row) => poolEventDirection(row) === "in")
        .reduce((sum, row) => sum + parseMoneyNumber(row.amount), 0),
    [visibleMonthEvents]
  );

  const visibleMonthOutflow = useMemo(
    () =>
      visibleMonthEvents
        .filter((row) => poolEventDirection(row) === "out")
        .reduce((sum, row) => sum + parseMoneyNumber(row.amount), 0),
    [visibleMonthEvents]
  );

  const visibleMonthInflowCount = useMemo(
    () => visibleMonthEvents.filter((row) => poolEventDirection(row) === "in").length,
    [visibleMonthEvents]
  );

  const visibleMonthOutflowCount = useMemo(
    () => visibleMonthEvents.filter((row) => poolEventDirection(row) === "out").length,
    [visibleMonthEvents]
  );

  const visibleMonthNet = visibleMonthInflow - visibleMonthOutflow;
  const visibleMonthNetLabel =
    visibleMonthNet >= 0
      ? `+${fmtFinanceAmount(visibleMonthNet, crossCurrency)}`
      : `-${fmtFinanceAmount(Math.abs(visibleMonthNet), crossCurrency)}`;

  const financeFileReading = useMemo(() => {
    const hasHardPressure =
      borrowerRemainingTotal > 0 ||
      parseMoneyNumber(crossLockedGuarantees) > parseMoneyNumber(crossEffectiveAvailable);

    const hasWatchPressure =
      hasHardPressure ||
      pendingReconciliationCount > 0 ||
      parseMoneyNumber(crossPendingDeposits) > 0 ||
      parseMoneyNumber(crossPendingWithdrawals) > 0 ||
      financePressureEventCount > 0;

    if (hasHardPressure) {
      return {
        tone: "pressure" as const,
        title: "Attention required.",
        detail:
          "A repayment or support commitment needs your attention.",
      };
    }

    if (hasWatchPressure) {
      return {
        tone: "watch" as const,
        title: "Active follow-up needed.",
        detail:
          "Some payments or support records are still waiting for completion.",
      };
    }

    return {
      tone: "calm" as const,
      title: "No urgent finance pressure shown.",
      detail:
        "Your current finance view is not showing overdue repayment pressure, heavy locked support, or waiting payment items.",
    };
  }, [
    borrowerRemainingTotal,
    crossEffectiveAvailable,
    crossLockedGuarantees,
    crossPendingDeposits,
    crossPendingWithdrawals,
    financePressureEventCount,
    pendingReconciliationCount,
  ]);

  const financePositionRows: Array<[string, string, string]> = [
    ["Community balance", `${poolAmount} ${poolCurrency}`, "Money currently showing for this community."],
    ["Available now", `${effectiveAvailable} ${poolCurrency}`, "Money available after anything set aside."],
    ["Set aside", `${reservedPool} ${poolCurrency}`, "Money held for a reason, such as support or commitment."],
    ["Money in waiting", `${pendingDeposits} ${poolCurrency}`, "Incoming money not completed yet."],
    ["Money out waiting", `${pendingWithdrawals} ${poolCurrency}`, "Outgoing money not completed yet."],
    ["Borrowed support total", `${fmtMoney(borrowerRequestedTotal)} ${poolCurrency}`, "Support you requested that is still active."],
    ["Still to repay", `${fmtMoney(borrowerRemainingTotal)} ${poolCurrency}`, "Repayment amount still showing."],
    ["Support held", `${safeStr(guarantorExposure?.totalLocked || "0")} ${poolCurrency}`, "Support still held for people you backed in this currency."],
    [
      "Support release records",
      `${safeStr(guarantorExposure?.totalReleased || "0")} ${poolCurrency}`,
      "Support exposure recorded as released from past backing. This page reports the record; it does not release exposure by itself.",
    ],
    ["Active support", safeStr(guarantorExposure?.activeGuarantees ?? 0), "People you are still backing now."],
    ["Past support", safeStr(guarantorExposure?.historicalGuarantees ?? 0), "People you backed before."],
    ["Money history rows", String(poolEvents.length), "Recent money movements we can show you."],
  ];

  const supportBackedRows: Array<[string, string]> = [
    ["Total locked", `${safeStr(guarantorExposure?.totalLocked || "0")} ${poolCurrency}`],
    ["Recorded releases", `${safeStr(guarantorExposure?.totalReleased || "0")} ${poolCurrency}`],
    ["Active support", safeStr(guarantorExposure?.activeGuarantees ?? 0)],
    ["Historical support", safeStr(guarantorExposure?.historicalGuarantees ?? 0)],
    [
      "Note",
      safeStr(
        guarantorExposure?.note ||
          "This is for your information. It is not an automatic debit."
      ),
    ],
  ];

  const communityMoneyContextRows: Array<[string, string]> = [
    ["Community", safeStr(clanLiquidity?.clanName || communityLabel)],
    ["Active loans", safeStr(clanLiquidity?.activeLoansCount ?? 0)],
    ["Support committed", safeStr(clanLiquidity?.pledgedTotal || "0") + " " + poolCurrency],
    ["Locked total", safeStr(clanLiquidity?.lockedTotal || "0") + " " + poolCurrency],
    ["Recorded release total", safeStr(clanLiquidity?.releasedTotal || "0") + " " + poolCurrency],
    [
      "Note",
      safeStr(
        clanLiquidity?.note ||
          "This shows the money context for this community and currency."
      ),
    ],
  ];
  const pipelineCreditProgrammes = [
    {
      name: "Free discovery",
      price: "GBP 0",
      credits: "No paid usage",
      bestFor: "Map one narrow pilot workflow before money is promised.",
    },
    {
      name: "Founding proof pilot",
      price: "GBP 99 / 4 weeks",
      credits: "GBP 70 pipeline balance",
      bestFor: "First paid proof with enough credit for real verification or report work.",
    },
    {
      name: "Starter continuation",
      price: "GBP 29 / month",
      credits: "5 included credits",
      bestFor: "A small active community after the proof pilot.",
    },
    {
      name: "Sponsor-backed top-up",
      price: "GBP 50-250 blocks",
      credits: "Sponsor-funded usage",
      bestFor: "Useful communities where value is high but cash capacity is weak.",
    },
  ];

  const pipelineCreditUsageRows: Array<[string, string, string]> = [
    ["Member ID record", "0.05-0.15 credits", "Storage, correction, and admin support burden."],
    ["Witnessed verification", "0.25-2 credits", "Evidence, audit trail, and helper responsibility."],
    ["TrustSlip or evidence summary", "0.25-1 credit", "Document generation and public-safe evidence presentation."],
    ["Meeting pack or report", "1-5 credits", "AI, formatting, review, and support time."],
    ["SMS or external ID check", "0.20-5 credits", "Provider cost and compliance pressure."],
    ["Data clean-up or support hour", "10-30 credits", "Human time must not hide inside a cheap plan."],
  ];
  const showOtherFinanceLanes = !isCompact || otherFinanceLanesOpen;
  const activeFinanceDetailLane = (
    [
      "pipelineCredits",
      "overview",
      "reconciliation",
      "borrower",
      "events",
    ] as FinanceDetailLane[]
  ).find((key) => !collapsed[key]) || null;


  function toggleSection(key: keyof CollapseState) {
    setCollapsed((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }

  function handleCollapseTap(key: keyof CollapseState) {
    toggleSection(key);
  }

  function openFinanceDetailLane(key: keyof CollapseState, targetId: string) {
    setCollapsed({
      ...defaultCollapseState(),
      [key]: false,
    });
    setOtherFinanceLanesOpen(false);
    revealFinanceSection(targetId);
  }

  function closeFinanceDetailLane(key: FinanceDetailLane) {
    if (!isCompact) {
      handleCollapseTap(key);
      return;
    }

    setCollapsed(defaultCollapseState());
    setOtherFinanceLanesOpen(true);
    revealFinanceSection("finance-task-chooser");
  }

  function openFinanceRoute(to: string) {
    navigateWithOrigin(navigate, to, location);
  }

  function handleFinanceCurrencyChange(value: string) {
    const nextCurrency = normalizeFinanceCurrency(value, selectedCurrency);
    if (nextCurrency === selectedCurrency) return;

    const query = new URLSearchParams(location.search);
    query.set("currency", nextCurrency);
    navigate(
      {
        pathname: location.pathname,
        search: `?${query.toString()}`,
        hash: location.hash,
      },
      { replace: true }
    );
  }

  async function copyPipelineTopupReference() {
    const reference = firstTruthy(
      latestPipelineTopup?.reference_display,
      latestPipelineTopup?.reference
    );
    if (!reference) {
      setPipelineTopupMessage("Generate a top-up reference first.");
      return;
    }
    const copied =
      typeof (api as any).safeCopy === "function"
        ? await (api as any).safeCopy(reference)
        : false;
    setPipelineTopupMessage(
      copied
        ? "Pipeline Credit reference copied."
        : "Reference is shown below. Copy it from the payment card."
    );
  }

  async function createPipelineTopupInstruction() {
    const clanId = Number(selectedClanId || 0);
    const cleanedAmount = safeStr(pipelineTopupAmount).replace(/,/g, "");
    const amountNumber = Number(cleanedAmount);

    if (!clanId) {
      setPipelineTopupMessage("Choose a community before creating a top-up reference.");
      return;
    }
    if (!/^\d+(\.\d{1,2})?$/.test(cleanedAmount) || !Number.isFinite(amountNumber) || amountNumber < 1) {
      setPipelineTopupMessage("Enter a GBP top-up amount of at least 1.00.");
      return;
    }

    setPipelineTopupBusy(true);
    setPipelineTopupMessage("");
    try {
      const result = await (api as any).createPipelineCreditTopupPaymentInstruction({
        clan_id: clanId,
        amount: amountNumber.toFixed(2),
        currency: "GBP",
        note: "Pipeline Credit top-up from Finance.",
      });
      setPipelineTopupResult(result || null);
      setExpectedPayments((prev) => {
        const record: ExpectedPaymentRecord = {
          id: positiveNumber(result?.expected_payment_id) || null,
          expected_type: safeStr(result?.expected_type || "pipeline_credit_topup"),
          amount: safeStr(result?.amount || amountNumber.toFixed(2)),
          currency: safeStr(result?.currency || "GBP"),
          reference_display: safeStr(result?.reference_display || result?.reference),
          status: safeStr(result?.status || "expected"),
          status_reason: safeStr(result?.status_reason),
          due_at: safeStr(result?.due_at),
          bank_event_id: positiveNumber(result?.bank_event_id) || null,
        };
        return [record, ...prev.filter((item) => Number(item.id || 0) !== Number(record.id || 0))];
      });
      const copied =
        typeof (api as any).safeCopy === "function"
          ? await (api as any).safeCopy(firstTruthy(result?.reference_display, result?.reference))
          : false;
      setPipelineTopupMessage(
        copied
          ? "Top-up reference created and copied. Credits apply only after bank confirmation."
          : "Top-up reference created. Copy the reference before paying."
      );
      setCollapsed((prev) =>
        isCompact
          ? { ...defaultCollapseState(), pipelineCredits: false }
          : { ...prev, pipelineCredits: false, reconciliation: false }
      );
    } catch (err: any) {
      setPipelineTopupMessage(
        safeStr(err?.message) || "Pipeline Credit top-up reference could not be created."
      );
    } finally {
      setPipelineTopupBusy(false);
    }
  }

  function revealFinanceSection(targetId: string, attempt = 0) {
    if (typeof document === "undefined" || typeof window === "undefined") return;

    if (financeRevealRef.current !== null) {
      window.cancelAnimationFrame(financeRevealRef.current);
      financeRevealRef.current = null;
    }

    const target = document.getElementById(targetId);
    if (!target) {
      if (attempt >= 6) return;
      financeRevealRef.current = window.requestAnimationFrame(() => {
        revealFinanceSection(targetId, attempt + 1);
      });
      return;
    }

    revealElementWithoutJump(target, {
      surface: "finance",
      targetId,
      reason: "section-reveal",
    });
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
          sectionLabel="Finance"
          title="Finance"
          subtitle="Loading finance record..."
          homeTo={routes.dashboard}
          homeLabel="Dashboard"
          backTo={routes.marketplace}
          backLabel="Marketplace"
        />

        <section style={pageCard("#FFFFFF")}>
          <div style={{ color: "#425E78", fontWeight: 800, lineHeight: 1.45 }}>
            Loading finance record...
          </div>
        </section>
      </div>
    );
  }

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
        sectionLabel="Finance"
        title="Finance"
        subtitle="See money received, money sent, payment setup, and support records."
        homeTo={routes.dashboard}
        homeLabel="Dashboard"
        backTo={routes.marketplace}
        backLabel="Marketplace"
      />

      <section
        id="finance-file"
        data-gsn-finance-phone-front={isCompact ? "simple" : undefined}
        style={{
          borderRadius: 28,
          padding: isCompact ? 12 : 24,
          border: "1px solid rgba(214,170,69,0.32)",
          background:
            "linear-gradient(145deg, #07172C 0%, #092642 62%, #03101F 100%)",
          boxShadow: "0 24px 52px rgba(7,23,44,0.18)",
          color: "#F8FBFF",
          position: "relative",
          overflow: "hidden",
          display: isCompact && activeFinanceDetailLane ? "none" : undefined,
        }}
      >
        <div
          data-gsn-finance-currency-lane="selected"
          style={{
            marginBottom: isCompact ? 10 : 16,
            display: "grid",
            gridTemplateColumns: isCompact
              ? "minmax(0, 1fr) 88px"
              : "minmax(0, 1fr) 120px",
            gap: 10,
            alignItems: "center",
            padding: isCompact ? "9px 10px" : "11px 14px",
            borderRadius: 16,
            border: "1px solid rgba(255,255,255,0.14)",
            background: "rgba(255,255,255,0.06)",
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                color: "#FFFFFF",
                fontSize: isCompact ? 13 : 14,
                fontWeight: 950,
              }}
            >
              Showing {selectedCurrency} records
            </div>
            <div
              style={{
                marginTop: 2,
                display: isCompact ? "none" : undefined,
                color: "#D8E7F5",
                fontSize: isCompact ? 11 : 12,
                fontWeight: 750,
                lineHeight: 1.35,
              }}
            >
              Currencies stay separate. GSN does not combine or convert these balances.
            </div>
          </div>
          <select
            aria-label="Finance currency"
            value={selectedCurrency}
            onChange={(event) =>
              handleFinanceCurrencyChange(event.target.value)
            }
            style={{
              width: "100%",
              minHeight: 42,
              borderRadius: 12,
              border: "1px solid rgba(214,170,69,0.72)",
              background: "#FFFFFF",
              color: "#0B2D4A",
              padding: "0 10px",
              fontSize: 14,
              fontWeight: 950,
            }}
          >
            {financeCurrencyOptions.map((currency) => (
              <option key={currency} value={currency}>
                {currency}
              </option>
            ))}
          </select>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: isCompact ? "1fr" : "minmax(0,1fr) 120px",
            gap: isCompact ? 10 : 18,
            alignItems: "start",
          }}
        >
          <div>
            <div style={{ ...sectionLabel(), color: "#F2CF77" }}>
              {isCompact ? communityLabel : "Your money"}
            </div>
            <h1
              style={{
                margin: "12px 0 0",
                fontSize: isCompact ? 22 : 44,
                lineHeight: isCompact ? 1.08 : 1.04,
                fontWeight: 950,
                letterSpacing: 0,
                maxWidth: isCompact ? "100%" : 620,
                overflowWrap: "break-word",
              }}
            >
              {isCompact
                ? financeFileReading.title
                : "Your community money, clearly recorded."}
            </h1>
            <p
              style={{
                display: isCompact ? "none" : undefined,
                margin: isCompact ? "9px 0 0" : "14px 0 0",
                color: "#D8E7F5",
                fontSize: isCompact ? 13 : 17,
                lineHeight: isCompact ? 1.36 : 1.65,
                maxWidth: isCompact ? "100%" : 560,
                overflowWrap: "break-word",
              }}
            >
              {isCompact
                ? financeFileReading.detail
                : "See money coming in, money going out, payment checks, and support records in one calm place."}
            </p>
            {isCompact ? (
              <div
                style={{
                  marginTop: 9,
                  color: "#F6E4AE",
                  fontSize: 12,
                  fontWeight: 850,
                  lineHeight: 1.35,
                }}
              >
                GSN records finance activity; it is not a bank, lender, wallet, or payment processor.
              </div>
            ) : null}
            <div
              style={{
                marginTop: isCompact ? 10 : 16,
                display: isCompact ? "none" : "flex",
                gap: 8,
                flexWrap: "wrap",
                paddingBottom: isCompact ? 2 : undefined,
              }}
            >
              <span
                style={{
                  ...badge(false),
                  color: "#F8FBFF",
                  background: "rgba(255,255,255,0.12)",
                  border: "1px solid rgba(255,255,255,0.14)",
                  maxWidth: "100%",
                  minWidth: 0,
                  flex: isCompact ? "1 1 100%" : undefined,
                  overflowWrap: "break-word",
                }}
              >
                {communityLabel}
              </span>
              <span
                style={{
                  ...badge(false),
                  color: "#F8FBFF",
                  background: "rgba(255,255,255,0.12)",
                  border: "1px solid rgba(255,255,255,0.14)",
                  maxWidth: "100%",
                  minWidth: 0,
                  flex: isCompact ? "1 1 100%" : undefined,
                  overflowWrap: "break-word",
                }}
              >
                GSN ID: {gmfnId}
              </span>
              <span
                style={{
                  ...badge(false),
                  color: "#F8FBFF",
                  background: "rgba(255,255,255,0.12)",
                  border: "1px solid rgba(255,255,255,0.14)",
                  maxWidth: "100%",
                  minWidth: 0,
                  flex: isCompact ? "1 1 100%" : undefined,
                  overflowWrap: "break-word",
                }}
              >
                Community code: {publicCommunityCode}
              </span>
              {poolReference ? (
                <span
                  style={{
                    ...badge(false),
                    color: "#F8FBFF",
                    background: "rgba(255,255,255,0.12)",
                    border: "1px solid rgba(255,255,255,0.14)",
                    maxWidth: "100%",
                    minWidth: 0,
                    flex: isCompact ? "1 1 100%" : undefined,
                    overflowWrap: "break-word",
                  }}
                >
                  Money code: {poolReference}
                </span>
              ) : null}
              <span
                style={{
                  ...badge(false),
                  color: "#F8FBFF",
                  background: "rgba(255,255,255,0.12)",
                  border: "1px solid rgba(255,255,255,0.14)",
                  maxWidth: "100%",
                  minWidth: 0,
                  flex: isCompact ? "1 1 100%" : undefined,
                  overflowWrap: "break-word",
                }}
              >
                Your role: {memberRole}
              </span>
            </div>
          </div>

          <div
            aria-hidden="true"
            style={{
              justifySelf: isCompact ? "start" : "end",
              width: isCompact ? 68 : 108,
              height: isCompact ? 68 : 108,
              borderRadius: isCompact ? 22 : 28,
              border: "2px solid rgba(214,170,69,0.62)",
              display: isCompact ? "none" : "flex",
              alignItems: "center",
              justifyContent: "center",
              background:
                "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(249,252,255,0.94) 100%)",
              color: "#0B2D4A",
              boxShadow:
                "0 14px 28px rgba(7,23,44,0.16), inset 4px 0 0 rgba(214,170,69,0.20), inset 0 1px 0 rgba(255,255,255,0.96)",
            }}
          >
            <FinanceGlyph name="bank" size={isCompact ? 52 : 66} />
          </div>
        </div>

        <div
          data-gsn-finance-primary-facts={isCompact ? "compact-four" : undefined}
          style={{
            marginTop: isCompact ? 8 : 22,
            display: "grid",
            gridTemplateColumns: isCompact
              ? "repeat(4, minmax(0, 1fr))"
              : "repeat(4, minmax(0, 1fr))",
            gap: isCompact ? 5 : 12,
            paddingBottom: isCompact ? 2 : undefined,
          }}
        >
          {(isCompact ? [
            {
              icon: "wallet" as FinanceGlyphName,
              label: "Available now",
              value: fmtFinanceAmount(crossEffectiveAvailable, crossCurrency),
              note: "Across communities",
            },
            {
              icon: "down" as FinanceGlyphName,
              label: "Waiting in",
              value: fmtFinanceAmount(crossPendingDeposits, crossCurrency),
              note: "Not completed",
            },
            {
              icon: "out" as FinanceGlyphName,
              label: "Waiting out",
              value: fmtFinanceAmount(crossPendingWithdrawals, crossCurrency),
              note: "Not completed",
            },
            {
              icon: "community" as FinanceGlyphName,
              label: "Communities",
              value: String(crossCommunitiesCount),
              note: "In this view",
            },
          ] : [
            {
              icon: "community" as FinanceGlyphName,
              label: "Communities",
              value: String(crossCommunitiesCount),
              note: "Active",
            },
            {
              icon: "wallet" as FinanceGlyphName,
              label: "Visible balance",
              value: fmtFinanceAmount(crossAvailableBalance, crossCurrency),
              note: `Set aside: ${fmtFinanceAmount(crossReservedPool, crossCurrency)}`,
            },
            {
              icon: "down" as FinanceGlyphName,
              label: "Money in this month",
              value: fmtFinanceAmount(visibleMonthInflow, crossCurrency),
              note: "Received this month",
            },
            {
              icon: "shield" as FinanceGlyphName,
              label: "Trust posture",
              value: trustPosture.shortLabel,
              note: trustPosture.label,
            },
          ]).map((item) => (
            <div
              key={item.label}
              style={{
                minHeight: isCompact ? 58 : 124,
                borderRadius: 18,
                padding: isCompact ? 7 : 16,
                border: "1px solid rgba(255,255,255,0.14)",
                background: "rgba(255,255,255,0.06)",
                display: "grid",
                alignContent: "space-between",
                gap: isCompact ? 4 : 8,
                minWidth: 0,
              }}
            >
              <div
                style={{
                  color: "#D6AA45",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  fontSize: isCompact ? 9.5 : 11,
                  fontWeight: 950,
                  textTransform: "uppercase",
                  minWidth: 0,
                  textAlign: "center",
                }}
              >
                {!isCompact ? <FinanceGlyph name={item.icon} size={17} /> : null}
                <span style={{ minWidth: 0, overflowWrap: "break-word" }}>
                  {item.label}
                </span>
              </div>
              <div
                style={{
                  color: "#FFFFFF",
                  fontSize: isCompact ? 14 : 24,
                  fontWeight: 950,
                  lineHeight: 1.1,
                  overflowWrap: "break-word",
                  wordBreak: "normal",
                }}
              >
                {item.value}
              </div>
              <div style={{ display: isCompact ? "none" : undefined, color: "#D8E7F5", fontSize: 13, fontWeight: 800 }}>
                {item.note}
              </div>
            </div>
          ))}
        </div>
      </section>

      {!isCompact ? (
        <RealLifeMeaningGuide
          guidance={getRealLifeTrustGuidance("finance-readiness")}
        />
      ) : null}

      <section
        id="finance-task-chooser"
        data-gsn-finance-task-chooser={otherFinanceLanesOpen ? "open" : "collapsed"}
        style={{
          ...pageCard("#FFFFFF"),
          marginTop: isCompact ? 0 : undefined,
          padding: isCompact ? 14 : 20,
          display: isCompact && activeFinanceDetailLane ? "none" : undefined,
        }}
      >
        <div style={sectionLabel()}>{isCompact ? "Your next step" : "Choose what you need now"}</div>
        <div
          style={{
            marginTop: 8,
            ...helperText(),
            display: isCompact ? "none" : undefined,
          }}
        >
          {isCompact
            ? "Open one finance lane. Keep the money task focused."
            : "Open one finance lane at a time. Keep the current money task focused."}
        </div>
        <div
          style={{
            marginTop: isCompact ? 12 : 16,
            display: "grid",
            gridTemplateColumns: isCompact
              ? "1fr"
              : "repeat(4, minmax(0, 1fr))",
            gap: 12,
            rowGap: isCompact ? 8 : 12,
          }}
        >
          {[
            {
              id: "money-in",
              icon: "card" as FinanceGlyphName,
              label: "Money in",
              detail: "Record money coming in.",
              action: () => openFinanceRoute(routes.moneyIn),
              color: "#135FD1",
            },
            {
              id: "reports",
              icon: "chart" as FinanceGlyphName,
              label: "Money Summary",
              detail: "See your full money position.",
              action: () => {
                openFinanceDetailLane("overview", "finance-summary");
              },
              color: "#21A365",
            },
            {
              id: "bank-accounts",
              icon: "bank" as FinanceGlyphName,
              label: "Payment setup",
              detail: "Check where money can move.",
              action: () => openFinanceRoute(routes.paymentRails),
              color: "#D6AA45",
            },
            {
              id: "export-data",
              icon: "ledger" as FinanceGlyphName,
              label: "Money history",
              detail: "See recent money records.",
              action: () => {
                openFinanceDetailLane("events", "finance-events");
              },
              color: "#5B3BC4",
            },
          ]
            .filter((item) => !isCompact || item.id === "reports")
            .map((item) => (
              <SecondaryButton
                key={item.id}
                onClick={item.action}
                fullWidth
                stableHeight={isCompact ? 48 : 132}
                debugId={`finance.tool.${item.id}`}
                style={financeToolButtonStyle(isCompact, isCompact && item.id === "reports")}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: isCompact ? 22 : 64,
                    height: isCompact ? 22 : 64,
                    borderRadius: 999,
                    background:
                      "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(246,250,255,0.86) 100%)",
                    color: "#0B4EA2",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: 950,
                    border: "1px solid rgba(12,41,71,0.08)",
                    boxShadow:
                      "0 12px 24px rgba(7,23,44,0.10), inset 0 1px 0 rgba(255,255,255,0.86)",
                  }}
                >
                  <FinanceGlyph name={item.icon} size={isCompact ? 15 : 44} />
                </span>
                <span
                  style={{
                    ...(isCompact ? brandSingleLine() : brandClampLines(2)),
                    fontSize: isCompact ? 11.5 : 15,
                    fontWeight: 950,
                    lineHeight: isCompact ? 1.05 : 1.12,
                  }}
                >
                  {isCompact && item.id === "reports" ? "Review money" : item.label}
                </span>
                <span
                  style={{
                    ...brandClampLines(2),
                    display: isCompact ? "none" : undefined,
                    color: "#52697F",
                    fontSize: isCompact ? 11 : 12,
                    fontWeight: 750,
                    lineHeight: 1.18,
                  }}
                >
                  {item.detail}
                </span>
              </SecondaryButton>
            ))}
        </div>
        <div
          style={{
            marginTop: 16,
            padding: isCompact ? 0 : 14,
            borderRadius: 22,
            border: isCompact ? "none" : "1px solid rgba(19, 95, 209, 0.14)",
            background: isCompact ? "transparent" : "linear-gradient(180deg, #F8FBFF 0%, #EEF6FF 100%)",
            boxShadow: isCompact ? "none" : "0 12px 28px rgba(7, 23, 44, 0.06)",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1fr)",
              gap: isCompact ? 10 : 0,
            }}
          >
            {!isCompact ? (
              <FinanceSectionLabel icon="signal" color="#0B4EA2">
                Other money tasks
              </FinanceSectionLabel>
            ) : null}
            {isCompact ? (
              <SubtleButton
                onClick={() => setOtherFinanceLanesOpen((open) => !open)}
                fullWidth
                stableHeight={46}
                debugId="finance.more-lanes.toggle"
                style={financeCollapseButtonStyle()}
              >
                {otherFinanceLanesOpen ? "Hide tasks" : "Choose another task"}
              </SubtleButton>
            ) : null}
          </div>
          {showOtherFinanceLanes ? (
            <div
              style={{
                marginTop: 12,
                display: "grid",
                gridTemplateColumns: isCompact ? "repeat(2, minmax(0, 1fr))" : "repeat(4, minmax(0, 1fr))",
                gap: 10,
              }}
            >
              {[
                {
                  debugKey: "money-in",
                  icon: "card" as FinanceGlyphName,
                  label: "Money in",
                  detail: "Record money coming in.",
                  action: () => openFinanceRoute(routes.moneyIn),
                  compactOnly: true,
                },
                {
                  debugKey: "records-events",
                  icon: "ledger" as FinanceGlyphName,
                  label: "Money history",
                  detail: "See recent money records.",
                  action: () => openFinanceDetailLane("events", "finance-events"),
                  compactOnly: true,
                },
                {
                  debugKey: "payment-checks",
                  icon: "check" as FinanceGlyphName,
                  label: "Payment status",
                  detail: "Check money still waiting.",
                  action: () => openFinanceDetailLane("reconciliation", "finance-reconciliation"),
                  compactOnly: true,
                },
                {
                  debugKey: "support-record",
                  icon: "shield" as FinanceGlyphName,
                  label: "Support money",
                  detail: "See money tied to support.",
                  action: () => openFinanceDetailLane("borrower", "finance-support-effect"),
                  compactOnly: true,
                },
                {
                  debugKey: "banking-rails",
                  icon: "bank" as FinanceGlyphName,
                  label: "Payment setup",
                  detail: "Check where money can move.",
                  action: () => openFinanceRoute(routes.paymentRails),
                  compactOnly: true,
                },
                {
                  debugKey: "money-out",
                  icon: "out" as FinanceGlyphName,
                  label: "Money out",
                  detail: "Open the money-out steps.",
                  action: () => openFinanceRoute(routes.moneyOut),
                },
                {
                  debugKey: "payout-details",
                  icon: "receipt" as FinanceGlyphName,
                  label: "Payout account",
                  detail: "Check where a payout would go.",
                  action: () => openFinanceRoute(routes.payoutDetails),
                },
                {
                  debugKey: "signals-readiness",
                  icon: "check" as FinanceGlyphName,
                  label: "Support readiness",
                  detail: "Check the next support step.",
                  action: () => openFinanceRoute(routes.loanReadiness),
                },
                {
                  debugKey: "pipeline-credits",
                  icon: "signal" as FinanceGlyphName,
                  label: "Service credits",
                  detail: "Plan paid GSN service use.",
                  action: () => openFinanceDetailLane("pipelineCredits", "finance-pipeline-credits"),
                },
                {
                  debugKey: "trust-passport",
                  icon: "shield" as FinanceGlyphName,
                  label: "Trust Passport",
                  detail: "Read trust record.",
                  action: () => openFinanceRoute(routes.trust),
                },
              ]
                .filter((tool) => !tool.compactOnly || isCompact)
                .map((tool) => (
                  <SecondaryButton
                    key={tool.debugKey}
                    onClick={tool.action}
                    fullWidth
                    stableHeight={isCompact ? 52 : 76}
                    debugId={`finance.mini-tool.${tool.debugKey}`}
                    style={financeMiniToolButtonStyle(isCompact)}
                  >
                    <span
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        fontWeight: 950,
                        fontSize: isCompact ? 13 : 14,
                        lineHeight: 1.15,
                      }}
                    >
                      <FinanceGlyph name={tool.icon} size={isCompact ? 18 : 20} color="#0B4EA2" />
                      <span style={brandSingleLine()}>{tool.label}</span>
                    </span>
                    <span
                      style={{
                        ...brandClampLines(2),
                        display: isCompact ? "none" : undefined,
                        marginTop: 5,
                        color: "#52677D",
                        fontWeight: 800,
                        fontSize: isCompact ? 11 : 12,
                        lineHeight: 1.2,
                      }}
                    >
                      {tool.detail}
                    </span>
                  </SecondaryButton>
                ))}
            </div>
          ) : null}
        </div>
      </section>

      <section style={{ ...pageCard("#FFFFFF"), display: isCompact ? "none" : undefined }}>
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
            <FinanceSectionLabel icon="down">Money at a glance</FinanceSectionLabel>
            <div style={{ marginTop: 7, color: "#52697F", fontSize: 13, fontWeight: 800, lineHeight: 1.45 }}>
              Short reading only. Open a lane for the full record.
            </div>
          </div>
          <span style={badge(false)}>This month</span>
        </div>

        <div
          style={{
            marginTop: 14,
            display: "grid",
            gridTemplateColumns: isCompact ? "1fr" : "repeat(3, minmax(0, 1fr))",
            gap: 10,
          }}
        >
          {[
            {
              label: "Money in",
              value: fmtFinanceAmount(visibleMonthInflow, crossCurrency),
              note: `${visibleMonthInflowCount} move${visibleMonthInflowCount === 1 ? "" : "s"}`,
              color: "#168254",
              icon: "down" as FinanceGlyphName,
            },
            {
              label: "Money out",
              value: fmtFinanceAmount(visibleMonthOutflow, crossCurrency),
              note: `${visibleMonthOutflowCount} move${visibleMonthOutflowCount === 1 ? "" : "s"}`,
              color: "#C83A3A",
              icon: "out" as FinanceGlyphName,
            },
            {
              label: "Net movement",
              value: visibleMonthNetLabel,
              note: "Visible movement",
              color: visibleMonthNet >= 0 ? "#168254" : "#C83A3A",
              icon: "chart" as FinanceGlyphName,
            },
          ].map((item) => (
            <div
              key={item.label}
              style={{
                ...innerCard("#F8FBFF"),
                borderColor: "rgba(19,95,209,0.10)",
                display: "grid",
                gridTemplateColumns: "42px minmax(0, 1fr)",
                gap: 10,
                alignItems: "center",
                padding: isCompact ? 12 : 14,
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 14,
                  background:
                    "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(246,250,255,0.86) 100%)",
                  color: item.color,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  border: "1px solid rgba(12,41,71,0.08)",
                  boxShadow:
                    "0 10px 18px rgba(7,23,44,0.08), inset 0 1px 0 rgba(255,255,255,0.86)",
                }}
              >
                <FinanceGlyph name={item.icon} size={30} />
              </span>
              <div style={{ minWidth: 0 }}>
                <div style={{ color: item.color, fontSize: 12, fontWeight: 950 }}>
                  {item.label}
                </div>
                <div
                  style={{
                    marginTop: 3,
                    color: "#07172C",
                    fontSize: isCompact ? 18 : 20,
                    fontWeight: 950,
                    lineHeight: 1.1,
                    overflowWrap: "break-word",
                  }}
                >
                  {item.value}
                </div>
                <div style={{ marginTop: 3, color: "#52697F", fontSize: 12, fontWeight: 800 }}>
                  {item.note}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div
          style={{
            marginTop: 12,
            display: "grid",
            gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1.05fr) minmax(0, 0.95fr)",
            gap: 12,
          }}
        >
          <div style={{ ...innerCard("#FFFFFF"), borderColor: "rgba(12,41,71,0.08)" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 12,
                alignItems: "center",
                flexWrap: "wrap",
              }}
            >
              <FinanceSectionLabel icon="history">Recent Finance Events</FinanceSectionLabel>
              <SubtleButton
                onClick={() => {
                  openFinanceDetailLane("events", "finance-events");
                }}
                minWidth={80}
                stableHeight={52}
                debugId="finance.events.view-all"
                style={{
                  border: "none",
                  background: "transparent",
                  color: "#135FD1",
                  fontSize: 13,
                  fontWeight: 950,
                  boxShadow: "none",
                  padding: "6px 0",
                }}
              >
                View all
              </SubtleButton>
            </div>
            <div style={{ marginTop: 8, display: "grid" }}>
              {poolEvents.length === 0 ? (
                emptyRecord("No recent money movement is showing yet.")
              ) : (
                poolEvents.slice(0, 2).map((row, index) => {
                  const direction = poolEventDirection(row);
                  const isOut = direction === "out";
                  const amountColor = direction === "neutral" ? "#07172C" : isOut ? "#C83A3A" : "#168254";
                  const amountPrefix = direction === "neutral" ? "" : isOut ? "-" : "+";

                  return (
                    <div
                      key={`${row.id || index}`}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "34px minmax(0, 1fr) auto",
                        gap: 10,
                        alignItems: "center",
                        padding: "10px 0",
                        borderBottom:
                          index < Math.min(poolEvents.length, 2) - 1
                            ? "1px solid rgba(12,41,71,0.08)"
                            : "none",
                      }}
                    >
                      <span
                        aria-hidden="true"
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: 12,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "#FFFFFF",
                          background: isOut ? "#C83A3A" : "#21A365",
                        }}
                      >
                        <FinanceGlyph
                          name={direction === "neutral" ? "history" : isOut ? "out" : "down"}
                          size={16}
                          color="#FFFFFF"
                        />
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            color: "#07172C",
                            fontSize: 14,
                            fontWeight: 950,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {safeStr(row.eventType || "Finance event")}
                        </div>
                        <div
                          style={{
                            marginTop: 2,
                            color: "#52697F",
                            fontSize: 12,
                            fontWeight: 800,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {safeStr(row.note || row.reference || communityLabel)}
                        </div>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div style={{ color: amountColor, fontSize: 13, fontWeight: 950 }}>
                          {amountPrefix}
                          {fmtFinanceAmount(row.amount || "0", row.currency || poolCurrency)}
                        </div>
                        <div style={{ marginTop: 2, color: "#6F7F92", fontSize: 11, fontWeight: 750 }}>
                          {row.createdAt ? safeDateTime(row.createdAt) : "Recorded"}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div
            style={{
              ...innerCard("linear-gradient(145deg, #07172C 0%, #092642 76%, #03101F 100%)"),
              color: "#F8FBFF",
              border: "1px solid rgba(214,170,69,0.26)",
              display: "grid",
              gap: 10,
            }}
          >
            <FinanceSectionLabel icon="shield" color="#F2CF77">
              What your money activity suggests
            </FinanceSectionLabel>
            <div style={{ fontSize: 18, fontWeight: 950, lineHeight: 1.15 }}>
              {financeFileReading.title}
            </div>
            <div style={{ color: "#D8E7F5", fontSize: 13, lineHeight: 1.5, fontWeight: 750 }}>
              {financeFileReading.detail}
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr",
                gap: 8,
              }}
            >
              <div
                style={{
                  borderRadius: 14,
                  padding: "10px 12px",
                  background: "rgba(33,163,101,0.12)",
                  border: "1px solid rgba(33,163,101,0.22)",
                  color: "#E9F8EF",
                  fontSize: 12,
                  fontWeight: 850,
                  lineHeight: 1.45,
                }}
              >
                Working well: {financeHelps[0]}
              </div>
              <div
                style={{
                  borderRadius: 14,
                  padding: "10px 12px",
                  background: "rgba(242,207,119,0.12)",
                  border: "1px solid rgba(242,207,119,0.26)",
                  color: "#FFF4CC",
                  fontSize: 12,
                  fontWeight: 850,
                  lineHeight: 1.45,
                }}
              >
                Check this: {financeWatchItems[0]}
              </div>
            </div>
            <PrimaryButton
              onClick={() => {
                openFinanceDetailLane("overview", "finance-summary");
              }}
              debugId="finance.view-signals"
              fullWidth
              stableHeight={50}
              style={{
                background:
                  "linear-gradient(180deg, #FFE28A 0%, #D6AA45 70%, #B78321 100%)",
                color: "#07172C",
              }}
            >
              Review money details
            </PrimaryButton>
          </div>
        </div>
      </section>

      <section
        id="finance-pipeline-credits"
        style={{ ...pageCard("#FFFFFF"), display: isCompact && activeFinanceDetailLane !== "pipelineCredits" ? "none" : undefined }}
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
            <FinanceSectionLabel icon="signal">GSN service credits</FinanceSectionLabel>
            <div style={{ marginTop: 8, ...helperText() }}>
              Plan low base access plus prepaid usage credits before costly verification, reports, messages, or support work starts.
            </div>
          </div>

          <SubtleButton
            onClick={() => closeFinanceDetailLane("pipelineCredits")}
            minWidth={124}
            stableHeight={50}
            debugId="finance.toggle-pipeline-credits"
            style={financeCollapseButtonStyle()}
          >
            {isCompact ? "Back to tasks" : collapsed.pipelineCredits ? "Show credits" : "Hide credits"}
          </SubtleButton>
        </div>

        {!collapsed.pipelineCredits ? (
          <div style={{ marginTop: 14, display: "grid", gap: 14 }}>
            <div
              style={{
                ...innerCard("#F8FBFF"),
                borderColor: "rgba(31,115,224,0.16)",
                display: "grid",
                gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 0.9fr) minmax(0, 1.1fr)",
                gap: 12,
                alignItems: "stretch",
              }}
            >
              <div style={{ display: "grid", gap: 10, alignContent: "start" }}>
                <div style={sectionLabel()}>Create top-up reference</div>
                <div style={{ ...helperText(), fontSize: 13 }}>
                  Generate a bank-transfer code for community API usage credits. Credits appear only after finance confirmation.
                </div>
                <div
                  style={{
                    borderRadius: 16,
                    border: "1px solid rgba(31,115,224,0.14)",
                    background: "#FFFFFF",
                    padding: "12px 13px",
                    display: "grid",
                    gap: 6,
                  }}
                >
                  <div style={{ ...helperText(), fontSize: 11.5, fontWeight: 950, textTransform: "uppercase" }}>
                    Confirmed Pipeline Credit balance
                  </div>
                  <div style={{ color: "#07172C", fontSize: 23, fontWeight: 950, lineHeight: 1 }}>
                    {pipelineCreditBalance} {pipelineCreditCurrency}
                  </div>
                  <div style={{ ...helperText(), fontSize: 12.5 }}>
                    {pipelineCreditConfigured
                      ? `${pipelineCreditEntryCount} recent ledger ${pipelineCreditEntryCount === 1 ? "entry" : "entries"} visible for this community.`
                      : "No confirmed credit account yet. Create a top-up reference and wait for finance confirmation."}
                  </div>
                </div>
                <label
                  style={{
                    display: "grid",
                    gap: 6,
                    color: "#07172C",
                    fontSize: 12,
                    fontWeight: 950,
                    letterSpacing: 0,
                    textTransform: "uppercase",
                  }}
                >
                  Amount GBP
                  <input
                    value={pipelineTopupAmount}
                    onChange={(event) => setPipelineTopupAmount(event.target.value)}
                    inputMode="decimal"
                    aria-label="Pipeline Credit top-up amount in GBP"
                    style={{
                      width: "100%",
                      minHeight: 48,
                      borderRadius: 16,
                      border: "1px solid rgba(31,115,224,0.18)",
                      background: "#FFFFFF",
                      color: "#07172C",
                      font: "inherit",
                      fontSize: 16,
                      fontWeight: 850,
                      padding: "10px 12px",
                      boxSizing: "border-box",
                      outline: "none",
                    }}
                  />
                </label>
                <PrimaryButton
                  onClick={createPipelineTopupInstruction}
                  busy={pipelineTopupBusy}
                  busyLabel="Creating..."
                  disabled={!selectedClanId || pipelineTopupBusy}
                  fullWidth
                  stableHeight={50}
                  debugId="finance.pipeline-credits.create-topup"
                  style={financeDarkButtonStyle()}
                >
                  Create top-up reference
                </PrimaryButton>
                {pipelineTopupMessage ? (
                  <div style={{ ...helperText(), fontSize: 12.5, fontWeight: 850 }}>
                    {pipelineTopupMessage}
                  </div>
                ) : null}
              </div>

              <div
                style={{
                  borderRadius: 18,
                  border: "1px solid rgba(214,170,69,0.22)",
                  background: "linear-gradient(180deg, #FFFFFF 0%, #FFF9E8 100%)",
                  padding: 14,
                  display: "grid",
                  gap: 10,
                  minWidth: 0,
                  alignContent: "start",
                }}
              >
                <div style={sectionLabel()}>Latest top-up code</div>
                {latestPipelineTopup ? (
                  <>
                    <div
                      style={{
                        color: "#07172C",
                        fontSize: 15,
                        fontWeight: 950,
                        lineHeight: 1.25,
                        overflowWrap: "break-word",
                      }}
                    >
                      {firstTruthy(latestPipelineTopup.reference_display, latestPipelineTopup.reference, "Reference pending")}
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
                      <span style={badge(true)}>
                        {safeStr(latestPipelineTopup.amount || "0.00")} {safeStr(latestPipelineTopup.currency || "GBP")}
                      </span>
                      <span style={badge(false)}>{expectedPaymentState(latestPipelineTopup)}</span>
                    </div>
                    <SubtleButton
                      onClick={copyPipelineTopupReference}
                      fullWidth
                      stableHeight={46}
                      debugId="finance.pipeline-credits.copy-reference"
                      style={financeCollapseButtonStyle()}
                    >
                      Copy reference
                    </SubtleButton>
                    <div style={{ ...helperText(), fontSize: 12.5 }}>
                      Pay with the exact reference. GSN does not count this as usable credit until reconciliation confirms it.
                    </div>
                  </>
                ) : (
                  <div style={{ ...helperText(), fontSize: 13 }}>
                    No Pipeline Credit top-up code is open for this community yet.
                  </div>
                )}
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: isCompact ? "1fr" : "repeat(4, minmax(0, 1fr))",
                gap: 10,
              }}
            >
              {pipelineCreditProgrammes.map((programme) => (
                <div
                  key={programme.name}
                  style={{
                    ...innerCard("#F8FBFF"),
                    borderColor: "rgba(19,95,209,0.12)",
                    display: "grid",
                    gap: 8,
                    alignContent: "start",
                  }}
                >
                  <div style={{ color: "#07172C", fontSize: 15, fontWeight: 950, lineHeight: 1.18 }}>
                    {programme.name}
                  </div>
                  <span style={{ ...badge(true), width: "fit-content" }}>{programme.price}</span>
                  <div style={{ color: "#0B4EA2", fontSize: 13, fontWeight: 900, lineHeight: 1.32 }}>
                    {programme.credits}
                  </div>
                  <div style={{ color: "#52697F", fontSize: 12.5, fontWeight: 760, lineHeight: 1.42 }}>
                    {programme.bestFor}
                  </div>
                </div>
              ))}
            </div>

            <div
              style={{
                ...innerCard("#FCFEFF"),
                borderColor: "rgba(31,115,224,0.14)",
                display: "grid",
                gap: 12,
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
                  <div style={sectionLabel()}>Provider spend gates</div>
                  <div style={{ marginTop: 8, ...helperText() }}>
                    Owner-safe truth view for paid API/provider readiness. This checks metering, not secret validity or live delivery.
                  </div>
                </div>
                <SubtleButton
                  onClick={() => setPipelineProviderGatesVisible((prev) => !prev)}
                  minWidth={124}
                  stableHeight={44}
                  debugId="finance.pipeline-credits.toggle-provider-gates"
                  style={financeCollapseButtonStyle()}
                >
                  {pipelineProviderGatesVisible ? "Hide gates" : "Show gates"}
                </SubtleButton>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <span style={badge(true)}>Visible: {pipelineProviderGates.length}</span>
                <span style={badge(false)}>Wired: {wiredPipelineProviderGates.length}</span>
                <span style={badge(false)}>Blocked: {blockedPipelineProviderGates.length}</span>
                <span style={badge(false)}>Not wired: {notWiredPipelineProviderGates.length}</span>
              </div>
              {pipelineProviderGates.length === 0 ? (
                <div style={{ ...helperText(), fontSize: 12.5 }}>
                  Provider gate catalogue is hidden or unavailable for this community. Community admins see a redacted readiness view when the backend permits access.
                </div>
              ) : pipelineProviderGatesVisible ? (
                isCompact ? (
                  <div style={{ display: "grid", gap: 10 }}>
                    {pipelineProviderGates.map((gate) => (
                      <FinanceMobileRecord
                        key={safeStr(gate.workflow_key || gate.provider_key)}
                        title={firstTruthy(gate.label, gate.workflow_key, "Provider gate")}
                        tone={safeStr(gate.status).startsWith("meter_ready") ? "good" : "watch"}
                        rows={[
                          ["Integration", safeStr(gate.integration_status || "unknown")],
                          ["Meter", safeStr(gate.status || "unknown")],
                          ["Cost", gate.cost_per_attempt ? `${safeStr(gate.cost_per_attempt)} ${safeStr(gate.currency || "GBP")}` : "Not configured"],
                          ["Balance", gate.balance ? `${safeStr(gate.balance)} ${safeStr(gate.currency || "GBP")}` : "No account balance"],
                        ]}
                      />
                    ))}
                  </div>
                ) : (
                  <div style={tableWrap()}>
                    <table style={financeTable()}>
                      <thead>
                        <tr>
                          <th style={tableHeadCell()}>Provider workflow</th>
                          <th style={tableHeadCell()}>Integration</th>
                          <th style={tableHeadCell()}>Meter status</th>
                          <th style={tableHeadCell()}>Cost</th>
                          <th style={tableHeadCell()}>Balance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pipelineProviderGates.map((gate) => (
                          <tr key={safeStr(gate.workflow_key || gate.provider_key)}>
                            <td style={tableCell(true)}>{firstTruthy(gate.label, gate.workflow_key, "Provider gate")}</td>
                            <td style={tableCell()}>{safeStr(gate.integration_status || "unknown")}</td>
                            <td style={tableCell()}>{safeStr(gate.status || "unknown")}</td>
                            <td style={tableCell()}>
                              {gate.cost_per_attempt ? `${safeStr(gate.cost_per_attempt)} ${safeStr(gate.currency || "GBP")}` : "Not configured"}
                            </td>
                            <td style={tableCell()}>
                              {gate.balance ? `${safeStr(gate.balance)} ${safeStr(gate.currency || "GBP")}` : "No account balance"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              ) : null}
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1.1fr) minmax(0, 0.9fr)",
                gap: 12,
              }}
            >
              <div style={innerCard("#FCFEFF")}>
                <div style={sectionLabel()}>What spends credits</div>
                <div style={{ marginTop: 8, ...helperText() }}>
                  Pipeline Credits are non-cashable GSN service-use units. Their acquisition price is operator-controlled, may vary by approved billing country, and remains unenforced during customer discovery.
                </div>
                {isCompact ? (
                  <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
                    {pipelineCreditUsageRows.map(([item, debit, reason]) => (
                      <FinanceMobileRecord
                        key={item}
                        title={item}
                        rows={[
                          ["Credit use", debit],
                          ["Reason", reason],
                        ]}
                      />
                    ))}
                  </div>
                ) : (
                  <div style={{ marginTop: 12, ...tableWrap() }}>
                    <table style={financeTable()}>
                      <thead>
                        <tr>
                          <th style={tableHeadCell()}>Usage item</th>
                          <th style={tableHeadCell()}>Credit use</th>
                          <th style={tableHeadCell()}>Why it spends credit</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pipelineCreditUsageRows.map(([item, debit, reason]) => (
                          <tr key={item}>
                            <td style={tableCell(true)}>{item}</td>
                            <td style={tableCell(true)}>{debit}</td>
                            <td style={tableCell()}>{reason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div
                style={{
                  ...innerCard("linear-gradient(145deg, #07172C 0%, #092642 76%, #03101F 100%)"),
                  color: "#F8FBFF",
                  border: "1px solid rgba(214,170,69,0.26)",
                  display: "grid",
                  gap: 10,
                  alignContent: "start",
                }}
              >
                <FinanceSectionLabel icon="shield" color="#F2CF77">
                  Decision boundary
                </FinanceSectionLabel>
                <div style={{ fontSize: 18, fontWeight: 950, lineHeight: 1.15 }}>
                  Credits fund usage. They are not loans.
                </div>
                <div style={{ color: "#D8E7F5", fontSize: 13, lineHeight: 1.48, fontWeight: 760 }}>
                  GSN records, coordinates, and prices costly work. It does not lend money, hold customer funds, approve credit, or promise that external money will move.
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ ...badge(false), color: "#07172C" }}>Not a wallet</span>
                  <span style={{ ...badge(false), color: "#07172C" }}>Not credit approval</span>
                  <span style={{ ...badge(false), color: "#07172C" }}>Pilot pricing</span>
                </div>
                <div style={{ color: "#FFF4CC", fontSize: 12.5, fontWeight: 850, lineHeight: 1.45 }}>
                  First step: agree the pilot workflow, choose a base access level, then buy or sponsor a credit block only when real usage is planned.
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </section>
      <section
        id="finance-summary"
        style={{ ...pageCard("#FFFFFF"), display: isCompact && activeFinanceDetailLane !== "overview" ? "none" : undefined }}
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
            <FinanceSectionLabel icon="chart">Your money summary</FinanceSectionLabel>
            <div style={{ marginTop: 8, ...helperText() }}>
              See what is available and what is still waiting. These figures
              show the selected community inside your wider money record.
            </div>
          </div>

          <SubtleButton
            onClick={() => closeFinanceDetailLane("overview")}
            minWidth={124}
            stableHeight={50}
            debugId="finance.toggle-overview"
            style={financeCollapseButtonStyle()}
          >
            {isCompact ? "Back to tasks" : collapsed.overview ? "Show details" : "Hide details"}
          </SubtleButton>
        </div>

        {!collapsed.overview ? (
          isCompact ? (
            <div style={{ marginTop: 14, display: "grid", gap: 10 }}>
              {financePositionRows.map(([label, value, meaning]) => (
                <FinanceMobileRecord
                  key={label}
                  title={label}
                  rows={[
                    ["Amount / count", value],
                    ["Meaning", meaning],
                  ]}
                />
              ))}
            </div>
          ) : (
            <div style={{ marginTop: 14, ...tableWrap() }}>
              <table style={financeTable()}>
                <thead>
                  <tr>
                    <th style={tableHeadCell()}>Item</th>
                    <th style={tableHeadCell()}>Amount / count</th>
                    <th style={tableHeadCell()}>What it means</th>
                  </tr>
                </thead>
                <tbody>
                  {financePositionRows.map(([label, value, meaning]) => (
                    <tr key={label}>
                      <td style={tableCell(true)}>{label}</td>
                      <td style={tableCell(true)}>{value}</td>
                      <td style={tableCell()}>{meaning}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : null}
      </section>

      <section
        id="finance-reconciliation"
        style={{ ...pageCard("#FFFFFF"), display: isCompact && activeFinanceDetailLane !== "reconciliation" ? "none" : undefined }}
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
            <div style={sectionLabel()}>Payments still being completed</div>
            <div style={{ marginTop: 8, ...helperText() }}>
              A payment is complete only after GSN matches the full expected amount.
            </div>
          </div>

          <SubtleButton
            onClick={() => closeFinanceDetailLane("reconciliation")}
            minWidth={124}
            stableHeight={50}
            debugId="finance.toggle-reconciliation"
            style={financeCollapseButtonStyle()}
          >
            {isCompact ? "Back to tasks" : collapsed.reconciliation ? "Show codes" : "Hide codes"}
          </SubtleButton>
        </div>

        {!collapsed.reconciliation ? (
          <div style={{ marginTop: 14, display: "grid", gap: 10 }}>
            <div
              style={{
                display: "flex",
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              <span style={badge(true)}>Codes open: {activeExpectedPayments.length}</span>
              <span style={badge(false)}>Needs completion: {pendingReconciliationCount}</span>
              <span style={badge(false)}>Finance confirmed: {expectedPaymentStateCounts.confirmed}</span>
              <span style={badge(false)}>Part payment: {expectedPaymentStateCounts.partial}</span>
              <span style={badge(false)}>Bank match found: {expectedPaymentStateCounts.matched}</span>
              <span style={badge(false)}>
                Needs new code: {expectedPaymentStateCounts.awaitingIssue}
              </span>
            </div>

            {activeExpectedPayments.length === 0 ? (
              emptyRecord("No open payment code right now.")
            ) : isCompact ? (
              <div style={{ display: "grid", gap: 10 }}>
                {activeExpectedPayments.slice(0, 10).map((item, index) => (
                  <FinanceMobileRecord
                    key={`${item.id || index}`}
                    title={firstTruthy(item.expected_type, "Payment check")}
                    tone={["confirmed", "applied"].includes(safeStr(item.status).toLowerCase()) ? "good" : "watch"}
                    rows={[
                      ["Reference", safeStr(item.reference_display || "-")],
                      [
                        "Amount",
                        `${safeStr(item.amount || "0.00")} ${safeStr(item.currency || poolCurrency)}`,
                      ],
                      ["Payment status", expectedPaymentState(item)],
                      [
                        "Progress",
                        expectedPaymentProgress(item),
                      ],
                      [
                        "Date",
                        item.due_at
                          ? `Due: ${safeDateTime(item.due_at)}`
                          : item.bank_event_id
                            ? "Bank match found"
                            : "-",
                      ],
                      ["Next action", expectedPaymentNextAction(item)],
                    ]}
                  />
                ))}
              </div>
            ) : (
              <div style={tableWrap()}>
                <table style={financeTable()}>
                  <thead>
                    <tr>
                      <th style={tableHeadCell()}>Type</th>
                      <th style={tableHeadCell()}>Reference</th>
                      <th style={tableHeadCell()}>Amount</th>
                      <th style={tableHeadCell()}>Payment status</th>
                      <th style={tableHeadCell()}>Progress</th>
                      <th style={tableHeadCell()}>Date</th>
                      <th style={tableHeadCell()}>Next action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeExpectedPayments.slice(0, 10).map((item, index) => (
                      <tr key={`${item.id || index}`}>
                        <td style={tableCell(true)}>
                          {safeStr(item.expected_type || "Payment code")}
                        </td>
                        <td style={tableCell()}>
                          {safeStr(item.reference_display || "-")}
                        </td>
                        <td style={tableCell(true)}>
                          {safeStr(item.amount || "0.00")}{" "}
                          {safeStr(item.currency || poolCurrency)}
                        </td>
                        <td style={tableCell()}>{expectedPaymentState(item)}</td>
                        <td style={tableCell()}>
                          {expectedPaymentProgress(item)}
                        </td>
                        <td style={tableCell()}>
                          {item.due_at
                            ? `Due: ${safeDateTime(item.due_at)}`
                            : item.bank_event_id
                              ? "Bank match found"
                              : "-"}
                        </td>
                        <td style={tableCell()}>{expectedPaymentNextAction(item)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}
      </section>

      <section id="finance-support-effect" style={{ ...pageCard("#FFFFFF"), display: isCompact && activeFinanceDetailLane !== "borrower" ? "none" : undefined }}>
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
            <div style={sectionLabel()}>Loan Support effect</div>
            <div style={{ marginTop: 8, ...helperText() }}>
              Finance shows the money effect. Loan Support is where requests and decisions happen.
            </div>
          </div>

          <SubtleButton
            onClick={() => closeFinanceDetailLane("borrower")}
            minWidth={124}
            stableHeight={50}
            debugId="finance.toggle-borrower"
            style={financeCollapseButtonStyle()}
          >
            {isCompact ? "Back to tasks" : collapsed.borrower ? "Show support" : "Hide support"}
          </SubtleButton>
        </div>

        {!collapsed.borrower ? (
          <div style={{ marginTop: 14, display: "grid", gap: 16 }}>
            <div>
              <div style={sectionLabel()}>Support you requested</div>
              {borrowerLoans.length === 0 ? (
                <div style={{ marginTop: 10 }}>
                  {emptyRecord("No active support request is affecting your finance right now.")}
                </div>
              ) : isCompact ? (
                <div style={{ marginTop: 10, display: "grid", gap: 10 }}>
                  {borrowerLoans.map((row, index) => {
                    const summary = loanSummaries[positiveNumber(row.id)] || null;
                    const rowCurrency = safeStr(summary?.currency || row.currency || poolCurrency);
                    const remainingAmount = parseMoneyNumber(summary?.remainingAmount);

                    return (
                      <FinanceMobileRecord
                        key={`${row.id || index}`}
                        title={safeStr(row.title || `Support ${row.id || index + 1}`)}
                        tone={remainingAmount > 0 ? "watch" : "neutral"}
                        rows={[
                          ["Status", safeStr(summary?.status || row.status || "Open")],
                          [
                            "Amount",
                            `${safeStr(summary?.amount ?? row.amount ?? "0.00")} ${rowCurrency}`,
                          ],
                          ["Paid", `${safeStr(summary?.paidTotal ?? "0.00")} ${rowCurrency}`],
                          [
                            "Remaining",
                            `${safeStr(summary?.remainingAmount ?? "0.00")} ${rowCurrency}`,
                          ],
                          ["Service fee", safeStr(summary?.serviceFee ?? "-")],
                          ["Money received", safeStr(summary?.netDisbursed ?? "-")],
                          ["Backed amount", safeStr(summary?.guarantorPool ?? "-")],
                          [
                            "Due / started",
                            summary?.dueAt
                              ? safeDateTime(summary.dueAt)
                              : row.createdAt
                                ? safeDateTime(row.createdAt)
                                : "-",
                          ],
                        ]}
                      />
                    );
                  })}
                </div>
              ) : (
                <div style={{ marginTop: 10, ...tableWrap() }}>
                  <table style={financeTable()}>
                    <thead>
                      <tr>
                        <th style={tableHeadCell()}>Support item</th>
                        <th style={tableHeadCell()}>Status</th>
                        <th style={tableHeadCell()}>Amount</th>
                        <th style={tableHeadCell()}>Paid</th>
                        <th style={tableHeadCell()}>Remaining</th>
                        <th style={tableHeadCell()}>Service fee</th>
                        <th style={tableHeadCell()}>Money received</th>
                        <th style={tableHeadCell()}>Backed amount</th>
                        <th style={tableHeadCell()}>Due / started</th>
                      </tr>
                    </thead>
                    <tbody>
                      {borrowerLoans.map((row, index) => {
                        const summary = loanSummaries[positiveNumber(row.id)] || null;
                        const rowCurrency = safeStr(summary?.currency || row.currency || poolCurrency);

                        return (
                          <tr key={`${row.id || index}`}>
                            <td style={tableCell(true)}>
                              {safeStr(row.title || `Support ${row.id || index + 1}`)}
                            </td>
                            <td style={tableCell()}>
                              {safeStr(summary?.status || row.status || "Open")}
                            </td>
                            <td style={tableCell(true)}>
                              {safeStr(summary?.amount ?? row.amount ?? "0.00")} {rowCurrency}
                            </td>
                            <td style={tableCell()}>
                              {safeStr(summary?.paidTotal ?? "0.00")} {rowCurrency}
                            </td>
                            <td style={tableCell(true)}>
                              {safeStr(summary?.remainingAmount ?? "0.00")} {rowCurrency}
                            </td>
                            <td style={tableCell()}>
                              {safeStr(summary?.serviceFee ?? "-")}
                            </td>
                            <td style={tableCell()}>
                              {safeStr(summary?.netDisbursed ?? "-")}
                            </td>
                            <td style={tableCell()}>
                              {safeStr(summary?.guarantorPool ?? "-")}
                            </td>
                            <td style={tableCell()}>
                              {summary?.dueAt
                                ? safeDateTime(summary.dueAt)
                                : row.createdAt
                                  ? safeDateTime(row.createdAt)
                                  : "-"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: isCompact ? "1fr" : "1fr 1fr",
                gap: 12,
              }}
            >
              {isCompact ? (
                <FinanceMobileRecord
                  title="Support you backed"
                  tone={parseMoneyNumber(guarantorExposure?.totalLocked) > 0 ? "watch" : "neutral"}
                  rows={supportBackedRows}
                />
              ) : (
                <div style={innerCard("#F8FBFF")}>
                  <div style={sectionLabel()}>Support you backed</div>
                  <div style={{ marginTop: 10, ...tableWrap() }}>
                    <table style={{ ...financeTable(), minWidth: 520 }}>
                      <tbody>
                        {supportBackedRows.map(([label, value]) => (
                          <tr key={label}>
                            <td style={tableCell(true)}>{label}</td>
                            <td style={tableCell()}>{value}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {isCompact ? (
                <FinanceMobileRecord
                  title="Community money context"
                  rows={communityMoneyContextRows}
                />
              ) : (
                <div style={innerCard("#FCFEFF")}>
                  <div style={sectionLabel()}>Community money context</div>
                  <div style={{ marginTop: 10, ...tableWrap() }}>
                    <table style={{ ...financeTable(), minWidth: 520 }}>
                      <tbody>
                        {communityMoneyContextRows.map(([label, value]) => (
                          <tr key={label}>
                            <td style={tableCell(true)}>{label}</td>
                            <td style={tableCell()}>{value}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div>
              <div style={sectionLabel()}>Earnings from backing others</div>
              {guarantorEarningsItems.length === 0 ? (
                <div style={{ marginTop: 10 }}>
                  {emptyRecord("No earnings from backing others are showing yet.")}
                </div>
              ) : isCompact ? (
                <div style={{ marginTop: 10, display: "grid", gap: 10 }}>
                  {guarantorEarningsItems.slice(0, 10).map((item, index) => (
                    <FinanceMobileRecord
                      key={`${item?.loan_guarantor_id || index}`}
                      title={`Support ${safeStr(item?.loan_id || "-")}`}
                      tone={parseMoneyNumber(item?.share_amount) > 0 ? "good" : "neutral"}
                      rows={[
                        ["Support row", safeStr(item?.loan_guarantor_id || "-")],
                        ["Support weight", safeStr(item?.weight_amount || "0.00")],
                        ["Potential share", safeStr(item?.share_amount || "0.00")],
                        ["Status", safeStr(item?.earning_status || item?.status || "-")],
                        ["Currency", safeStr(item?.currency || poolCurrency)],
                      ]}
                    />
                  ))}
                </div>
              ) : (
                <div style={{ marginTop: 10, ...tableWrap() }}>
                  <table style={financeTable()}>
                    <thead>
                      <tr>
                        <th style={tableHeadCell()}>Support ID</th>
                        <th style={tableHeadCell()}>Support row</th>
                        <th style={tableHeadCell()}>Support weight</th>
                        <th style={tableHeadCell()}>Potential share</th>
                        <th style={tableHeadCell()}>Status</th>
                        <th style={tableHeadCell()}>Currency</th>
                      </tr>
                    </thead>
                    <tbody>
                      {guarantorEarningsItems.slice(0, 10).map((item, index) => (
                        <tr key={`${item?.loan_guarantor_id || index}`}>
                          <td style={tableCell(true)}>{safeStr(item?.loan_id || "-")}</td>
                          <td style={tableCell()}>{safeStr(item?.loan_guarantor_id || "-")}</td>
                          <td style={tableCell()}>{safeStr(item?.weight_amount || "0.00")}</td>
                          <td style={tableCell(true)}>{safeStr(item?.share_amount || "0.00")}</td>
                          <td style={tableCell()}>{safeStr(item?.earning_status || item?.status || "-")}</td>
                          <td style={tableCell()}>{safeStr(item?.currency || poolCurrency)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div>
              <StableCtaLink
                to={routes.loans}
                debugId="finance.open-loans"
                fullWidth={isCompact}
                minWidth={isCompact ? undefined : 210}
                stableHeight={isCompact ? 48 : 52}
                style={financeDarkButtonStyle()}
              >
                Loan Support
              </StableCtaLink>
            </div>
          </div>
        ) : null}
      </section>

      <section
        id="finance-events"
        style={{ ...pageCard("#FFFFFF"), display: isCompact && activeFinanceDetailLane !== "events" ? "none" : undefined }}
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
            <div style={sectionLabel()}>Recent money history</div>
            <div style={{ marginTop: 8, ...helperText() }}>
              These are the latest money movements we can show you.
            </div>
          </div>

          <SubtleButton
            onClick={() => closeFinanceDetailLane("events")}
            minWidth={124}
            stableHeight={50}
            debugId="finance.toggle-events"
            style={financeCollapseButtonStyle()}
          >
            {isCompact ? "Back to tasks" : collapsed.events ? "Show history" : "Hide history"}
          </SubtleButton>
        </div>

        {!collapsed.events ? (
          <div style={{ marginTop: 14, display: "grid", gap: 10 }}>
            {poolEvents.length === 0 ? (
              emptyRecord("No recent money movement is showing yet.")
            ) : isCompact ? (
              <div style={{ display: "grid", gap: 10 }}>
                {poolEvents.slice(0, 12).map((row, index) => (
                  <FinanceMobileRecord
                    key={`${row.id || index}`}
                    title={
                      poolEventDirection(row) === "in"
                        ? "Finance confirmed"
                        : poolEventTitle(row)
                    }
                    tone={poolEventDirection(row) === "in" ? "good" : "neutral"}
                    rows={[
                      [
                        "Amount",
                        `${safeStr(row.amount || "-")} ${safeStr(row.currency || poolCurrency)}`,
                      ],
                      ["Reference", safeStr(row.reference || "-")],
                      ["Note", safeStr(row.note || "-")],
                      ["Created", row.createdAt ? safeDateTime(row.createdAt) : "-"],
                      ["Status", poolEventStatus(row)],
                    ]}
                  />
                ))}
              </div>
            ) : (
              <div style={tableWrap()}>
                <table style={financeTable()}>
                  <thead>
                    <tr>
                      <th style={tableHeadCell()}>Event</th>
                      <th style={tableHeadCell()}>Amount</th>
                      <th style={tableHeadCell()}>Reference</th>
                      <th style={tableHeadCell()}>Note</th>
                      <th style={tableHeadCell()}>Created</th>
                      <th style={tableHeadCell()}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {poolEvents.slice(0, 12).map((row, index) => (
                      <tr key={`${row.id || index}`}>
                        <td style={tableCell(true)}>
                          {poolEventTitle(row)}
                        </td>
                        <td style={tableCell(true)}>
                          {safeStr(row.amount || "-")} {safeStr(row.currency || poolCurrency)}
                        </td>
                        <td style={tableCell()}>{safeStr(row.reference || "-")}</td>
                        <td style={tableCell()}>{safeStr(row.note || "-")}</td>
                        <td style={tableCell()}>
                          {row.createdAt ? safeDateTime(row.createdAt) : "-"}
                        </td>
                        <td style={tableCell()}>{poolEventStatus(row)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}
      </section>

    </div>
  );
}
