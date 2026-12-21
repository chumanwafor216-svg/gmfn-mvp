import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  PrimaryButton,
  SecondaryButton,
  StableDisclosureSummary,
  SubtleButton,
} from "../components/StableButton";
import SpotlightMediaFrame from "../components/SpotlightMediaFrame";
import VideoSoundEditor from "../components/VideoSoundEditor";
import { GsnLegacyIcon, type GsnIconName } from "../components/GsnLegacyIcon";
import PaymentProofSubmissionPanel from "../components/PaymentProofSubmissionPanel";
import {
  createMarketplaceBroadcast,
  getAccessToken,
  getMarketplaceShopByGmfnId,
  getMarketplaceShopSpotlightStatus,
  getMe,
  getMyIdentityRisk,
  getSelectedClanId,
  getPipelineCreditServiceCatalogue,
  createPipelineCreditServiceQuote,
  spendPipelineCreditServiceQuote,
  listMyCommunityDomains,
  safeCopy,
  uploadMarketplaceImageFile,
  uploadMarketplaceVideoFile,
  type MarketplaceVideoSoundOptions,
} from "../lib/api";
import {
  communityDomainFeatureIsOff,
  communityDomainFeatureModeFromPayload,
  communityDomainFeatureOffMessage,
} from "../lib/communityDomainFeaturePolicy";
import { buildGsnPaymentInstructionPackage } from "../lib/gsnSnapshotPaper";
import {
  SPOTLIGHT_MAX_IMAGE_BYTES,
  SPOTLIGHT_MIN_IMAGE_SHORT_EDGE,
  SPOTLIGHT_MAX_VIDEO_BYTES,
  SPOTLIGHT_PREMIUM_MAX_VIDEO_SECONDS,
  SPOTLIGHT_MIN_VIDEO_SHORT_EDGE,
  SPOTLIGHT_VIDEO_QUALITY_GUIDANCE,
} from "../lib/spotlightPilot";
import {
  prepareSpotlightImageFile,
  prepareSpotlightVideoFile,
} from "../lib/spotlightMediaPrep";
import { APP_ROUTES, routeWithCommunity } from "../lib/appRoutes";
import { rememberPublishRecovery } from "../lib/publishRecovery";
import {
  brandActionButton,
  brandBadge,
  brandHelperText,
  brandInnerCard,
  brandPageCard,
  brandSectionLabel,
  gmfnBrand,
} from "../styles/gmfnBrand";

type NoticeTone = "success" | "error" | "info";
type Notice = { tone: NoticeTone; text: string } | null;

const API_JSON_TIMEOUT_MS = 30000;

function labelWithIcon(name: GsnIconName, label: React.ReactNode): React.ReactNode {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 7, minWidth: 0 }}>
      <span
        aria-hidden="true"
        style={{
          flex: "0 0 auto",
          width: 28,
          height: 28,
          borderRadius: 10,
          display: "inline-grid",
          placeItems: "center",
          color: "#7A4A00",
          background: "rgba(255,255,255,0.97)",
          border: "1px solid rgba(226,192,106,0.34)",
          boxShadow:
            "0 8px 16px rgba(6,24,39,0.08), inset 0 1px 0 rgba(255,255,255,0.96)",
        }}
      >
        <GsnLegacyIcon name={name} size={22} />
      </span>
      <span>{label}</span>
    </span>
  );
}

type ShopRecord = {
  id: number;
  clan_id?: number | null;
  gmfn_id?: string | null;
  name?: string | null;
  description?: string | null;
  image_url?: string | null;
  marketplace_name?: string | null;
  subscription?: {
    status?: string;
    discoverable?: boolean;
    expires_at?: string | null;
  };
};

type BroadcastRecord = {
  id?: number | string | null;
  shop_id?: number | string | null;
  message?: string | null;
  image_url?: string | null;
  video_url?: string | null;
  priority_mode?: string | null;
  expires_at?: string | null;
  created_at?: string | null;
};

type ExpectedPaymentRecord = {
  id?: number | string | null;
  expected_type?: string | null;
  amount?: string | number | null;
  currency?: string | null;
  due_at?: string | null;
  reference_display?: string | null;
  status?: string | null;
  confirmed_at?: string | null;
  matched_bank_event_id?: number | string | null;
  meta?: any;
  meta_json?: any;
  quantity_total?: number | string | null;
};

type SettlementRecord = {
  rail_name?: string | null;
  bank_name?: string | null;
  account_name?: string | null;
  account_number?: string | null;
  sort_code?: string | null;
  routing_number?: string | null;
  ach_routing_number?: string | null;
  wire_routing_number?: string | null;
  iban?: string | null;
  swift_bic?: string | null;
  bank_code?: string | null;
  branch_code?: string | null;
  branch_name?: string | null;
  ifsc_code?: string | null;
  mobile_money_number?: string | null;
  country?: string | null;
  region_code?: string | null;
  payment_networks?: string[] | null;
  missing_field_text?: string | null;
};

type SpotlightConfigRecord = {
  max_credits?: number | string | null;
  unit_price_gbp?: number | string | null;
  bundle_credit_count?: number | string | null;
  bundle_price_gbp?: number | string | null;
  payment_instruction_expiry_days?: number | string | null;
  payment_method?: string | null;
  payment_beneficiary_scope?: string | null;
};

type SpotlightStatusRecord = {
  available_paid_credits?: number | string | null;
  active_paid_spotlights?: number | string | null;
  can_publish_paid_spotlight?: boolean | null;
  owner_spotlight_inspection?: {
    state?: string | null;
    item?: BroadcastRecord | null;
  } | null;
};

const SPOTLIGHT_CREDIT_LIMIT = 6;
const PAYMENT_DUE_DAYS = 7;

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

function rowsOf<T = any>(input: any): T[] {
  if (Array.isArray(input)) return input as T[];
  if (Array.isArray(input?.items)) return input.items as T[];
  if (Array.isArray(input?.data?.items)) return input.data.items as T[];
  if (Array.isArray(input?.results)) return input.results as T[];
  if (Array.isArray(input?.rows)) return input.rows as T[];
  return [];
}

function paymentQuantity(payment?: ExpectedPaymentRecord | null): number {
  const meta = payment?.meta || payment?.meta_json || {};
  const value = Number(payment?.quantity_total ?? meta?.quantity_total ?? 1);
  return Number.isFinite(value) && value > 0 ? value : 1;
}

function isConfirmedPayment(payment?: ExpectedPaymentRecord | null): boolean {
  const status = safeStr(payment?.status).toLowerCase();
  return Boolean(payment?.confirmed_at) || status === "confirmed" || status === "matched";
}

function spotlightCreditAmount(creditCount: unknown): number {
  const credits = Math.min(SPOTLIGHT_CREDIT_LIMIT, Math.max(1, Number(creditCount || 1)));
  return credits === SPOTLIGHT_CREDIT_LIMIT ? 5 : credits;
}

function quoteKey(creditCount: unknown): string {
  const credits = Math.min(SPOTLIGHT_CREDIT_LIMIT, Math.max(1, Number(creditCount || 1)));
  return `${credits}:${spotlightCreditAmount(credits)}:GBP`;
}

function formatMoney(amount: unknown, currency = "GBP"): string {
  const n = Number(amount);
  if (!Number.isFinite(n)) {
    const text = safeStr(amount);
    return text ? `${currency} ${text}` : "";
  }
  return `${currency} ${n.toFixed(Math.abs(n % 1) > 0 ? 2 : 0)}`;
}

function safeDateTime(value: unknown): string {
  const raw = safeStr(value);
  if (!raw) return "";
  const date = new Date(raw);
  if (!Number.isFinite(date.getTime())) return raw;
  try {
    return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return raw;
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

function apiOrigin(): string {
  const base = apiBase();
  if (base.startsWith("http://") || base.startsWith("https://")) {
    try {
      const url = new URL(base);
      return `${url.protocol}//${url.host}`;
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

function resolveAssetSrc(raw: unknown): string {
  const value = safeStr(raw);
  if (!value) return "";
  if (value.startsWith("http://") || value.startsWith("https://") || value.startsWith("blob:")) {
    return value;
  }
  if (value.startsWith("/")) return `${apiOrigin()}${value}`;
  return `${apiOrigin()}/${value.replace(/^\/+/, "")}`;
}

async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers || {});
  if (!headers.has("Accept")) headers.set("Accept", "application/json");
  if (init?.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const token = getAccessToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const root = apiBase();
  let cleanPath = path.startsWith("/") ? path : `/${path}`;
  if (root.endsWith("/api") && cleanPath.startsWith("/api/")) {
    cleanPath = cleanPath.slice(4);
  }

  const controller = new AbortController();
  const timer = globalThis.setTimeout(
    () => controller.abort(),
    API_JSON_TIMEOUT_MS
  );

  let res: Response;
  try {
    res = await fetch(`${root}${cleanPath}`, {
      ...init,
      headers,
      credentials: "include",
      cache: "no-store",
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

  const text = await res.text();
  if (!res.ok) {
    try {
      const parsed = JSON.parse(text);
      throw new Error(parsed?.detail || parsed?.message || text || `HTTP ${res.status}`);
    } catch (err: any) {
      if (err instanceof SyntaxError) throw new Error(text || `HTTP ${res.status}`);
      throw err;
    }
  }
  if (!text) return {} as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    return { raw: text } as T;
  }
}

function settlementValue(settlement: SettlementRecord | null, key: keyof SettlementRecord): string {
  const value = settlement?.[key];
  if (Array.isArray(value)) return value.map((item) => safeStr(item)).filter(Boolean).join(", ");
  return firstTruthy(value);
}

function paymentLine(label: string, value: unknown): string {
  const text = firstTruthy(value);
  return text ? `${label}: ${text}` : "";
}

function pageShell(isCompact: boolean): React.CSSProperties {
  return {
    maxWidth: 1120,
    margin: "0 auto",
    display: "grid",
    gap: isCompact ? 12 : 16,
    padding: isCompact ? "0 0 36px" : "4px 0 42px",
    background:
      "radial-gradient(circle at 8% 0%, rgba(201,154,39,0.14), transparent 28%), radial-gradient(circle at 92% 6%, rgba(12,79,168,0.16), transparent 30%), linear-gradient(180deg, rgba(246,250,253,0), rgba(226,236,247,0.18))",
    borderRadius: 28,
  };
}

function heroBadge(active = false): React.CSSProperties {
  return {
    ...brandBadge(active),
    background: active
      ? "rgba(17,105,219,0.22)"
      : "rgba(255,255,255,0.12)",
    color: active ? "#DDEBFF" : "#D7E3F1",
    border: active ? "1px solid rgba(87,161,255,0.32)" : "1px solid rgba(255,255,255,0.16)",
  };
}

function sectionTitle(): React.CSSProperties {
  return {
    color: gmfnBrand.colors.ink,
    fontSize: 24,
    lineHeight: 1.1,
    fontWeight: 950,
  };
}

function noticeCard(tone: NoticeTone): React.CSSProperties {
  const palette =
    tone === "success"
      ? { bg: "#ECFDF3", border: "#A7F3D0", color: "#065F46" }
      : tone === "error"
        ? { bg: "#FFF1F2", border: "#FDA4AF", color: "#991B1B" }
        : { bg: "#EFF6FF", border: "#BFDBFE", color: "#17406D" };
  return {
    borderRadius: 18,
    border: `1px solid ${palette.border}`,
    background: palette.bg,
    color: palette.color,
    padding: 14,
    fontSize: 14,
    fontWeight: 820,
    lineHeight: 1.55,
  };
}

function slotButton(selected: boolean): React.CSSProperties {
  return {
    ...brandActionButton(selected ? "primary" : "secondary"),
    minHeight: 74,
    display: "grid",
    gap: 2,
  };
}

function inputStyle(): React.CSSProperties {
  return {
    width: "100%",
    minHeight: 52,
    borderRadius: 14,
    border: `1px solid ${gmfnBrand.colors.lineStrong}`,
    background: "#FFFFFF",
    color: gmfnBrand.colors.ink,
    padding: "12px 14px",
    fontSize: 15,
    fontWeight: 760,
    boxSizing: "border-box",
  };
}

function textAreaStyle(): React.CSSProperties {
  return {
    ...inputStyle(),
    minHeight: 118,
    resize: "vertical",
    lineHeight: 1.45,
  };
}

function actionGrid(isCompact: boolean, min = 160): React.CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: isCompact ? "1fr" : `repeat(auto-fit, minmax(${min}px, 1fr))`,
    gap: 10,
    alignItems: "stretch",
  };
}

function paymentInstructionRowStyle(isCompact: boolean): React.CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: isCompact
      ? "minmax(0, 1fr)"
      : "minmax(112px, 0.42fr) minmax(0, 0.58fr)",
    gap: isCompact ? 4 : 10,
    padding: "12px 14px",
    borderBottom: `1px solid ${gmfnBrand.colors.line}`,
  };
}

function paymentInstructionValueStyle(isCompact: boolean): React.CSSProperties {
  return {
    color: gmfnBrand.colors.ink,
    fontWeight: 900,
    overflowWrap: "normal",
    wordBreak: "normal",
    hyphens: "none",
    fontSize: isCompact ? 14 : 13,
    lineHeight: 1.28,
  };
}

type PaidPromotionStage = "activate" | "payment" | "publish" | "live";

function PhonePaidPromotionStage({
  isCompact,
  active,
  order,
  label,
  debugId,
  stage,
  children,
}: {
  isCompact: boolean;
  active: boolean;
  order: number;
  label: string;
  debugId: string;
  stage: PaidPromotionStage;
  children: React.ReactNode;
}) {
  if (!isCompact) return <>{children}</>;

  return (
    <div
      data-paid-promotion-stage={stage}
      data-paid-promotion-stage-active={active ? "true" : "false"}
      style={{ order: active ? 2 : order }}
    >
      {active ? (
        children
      ) : (
        <details
          style={{
            ...brandPageCard(),
            padding: 12,
            background: "linear-gradient(180deg, #FFFFFF 0%, #F7FAFD 100%)",
          }}
        >
          <StableDisclosureSummary
            debugId={debugId}
            stableHeight={48}
            style={{ color: gmfnBrand.colors.ink, fontSize: 14, fontWeight: 950 }}
          >
            {label}
          </StableDisclosureSummary>
          <div style={{ marginTop: 12 }}>{children}</div>
        </details>
      )}
    </div>
  );
}

export default function SubscriptionSpotlightPage() {
  const [loading, setLoading] = useState(true);
  const [isCompact, setIsCompact] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [me, setMe] = useState<any>(null);
  const [identityBlocked, setIdentityBlocked] = useState(false);
  const [shop, setShop] = useState<ShopRecord | null>(null);
  const [settlement, setSettlement] = useState<SettlementRecord | null>(null);
  const [spotlightConfig, setSpotlightConfig] = useState<SpotlightConfigRecord | null>(null);
  const [expectedPayments, setExpectedPayments] = useState<ExpectedPaymentRecord[]>([]);
  const [spotlights, setSpotlights] = useState<BroadcastRecord[]>([]);
  const [spotlightStatus, setSpotlightStatus] = useState<SpotlightStatusRecord | null>(null);
  const [pipelineCreditCatalogue, setPipelineCreditCatalogue] = useState<any>(null);
  const [spotlightCreditQuote, setSpotlightCreditQuote] = useState<any>(null);
  const [spotlightCreditBusy, setSpotlightCreditBusy] = useState(false);
  const [communityDomainPolicyPayload, setCommunityDomainPolicyPayload] = useState<any>(null);
  const [createdInstruction, setCreatedInstruction] = useState<ExpectedPaymentRecord | null>(null);
  const [selectedCredits, setSelectedCredits] = useState(1);
  const [confirmedQuoteKey, setConfirmedQuoteKey] = useState("");
  const [creatingInstruction, setCreatingInstruction] = useState(false);
  const [checkingPayment, setCheckingPayment] = useState(false);

  const [message, setMessage] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoSound, setVideoSound] = useState<MarketplaceVideoSoundOptions | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState("");
  const [videoPreviewUrl, setVideoPreviewUrl] = useState("");
  const [videoDurationSeconds, setVideoDurationSeconds] = useState<number | null>(null);
  const [naturalFinishEnabled, setNaturalFinishEnabled] = useState(true);
  const [naturalFinishSeconds, setNaturalFinishSeconds] = useState<5 | 10>(10);
  const [finishedVideoUrl, setFinishedVideoUrl] = useState('');
  const [preparingFinish, setPreparingFinish] = useState(false);
  const [preparingImage, setPreparingImage] = useState(false);
  const [preparingVideo, setPreparingVideo] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [mediaFeedback, setMediaFeedback] = useState<Notice>(null);
  const mountedRef = useRef(false);
  const loadSeqRef = useRef(0);
  const imagePrepRef = useRef(0);
  const videoPrepRef = useRef(0);

  const selectedClanId = Number(getSelectedClanId() || 0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      loadSeqRef.current += 1;
      imagePrepRef.current += 1;
      videoPrepRef.current += 1;
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    function onResize() {
      setIsCompact(window.innerWidth <= 860);
    }
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 3600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!imageFile) {
      setImagePreviewUrl("");
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setImagePreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  useEffect(() => {
    if (!videoFile) {
      setVideoPreviewUrl("");
      return;
    }
    const url = URL.createObjectURL(videoFile);
    setVideoPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [videoFile]);

  function showNotice(tone: NoticeTone, text: string) {
    setNotice({ tone, text });
  }

  function canApplyLoad(seq: number): boolean {
    return mountedRef.current && loadSeqRef.current === seq;
  }

  const loadPage = useCallback(async (background = false) => {
    const loadSeq = loadSeqRef.current + 1;
    loadSeqRef.current = loadSeq;
    if (!background) setLoading(true);
    if (!background) {
      setShop(null);
      setExpectedPayments([]);
      setSpotlights([]);
      setSpotlightStatus(null);
      setCommunityDomainPolicyPayload(null);
    }
    try {
      const [meRes, riskRes, instructionConfigRes, domainsRes, pipelineCreditCatalogueRes] = await Promise.all([
        getMe().catch(() => null),
        getMyIdentityRisk().catch(() => null),
        apiJson<any>("/api/payment-instructions/my").catch(() => null),
        listMyCommunityDomains().catch(() => null),
        getPipelineCreditServiceCatalogue().catch(() => null),
      ]);
      if (!canApplyLoad(loadSeq)) return;
      setMe(meRes || null);
      setCommunityDomainPolicyPayload(domainsRes || null);
      setSettlement((instructionConfigRes?.settlement || null) as SettlementRecord | null);
      setSpotlightConfig((instructionConfigRes?.spotlight_config || null) as SpotlightConfigRecord | null);
      setPipelineCreditCatalogue(pipelineCreditCatalogueRes || null);

      const continuity = (riskRes as any)?.continuity || {};
      const status = safeStr(continuity?.status).toLowerCase();
      setIdentityBlocked(status === "reverify_required" || status === "protected_lock");

      const gmfnId = firstTruthy(meRes?.gmfn_id);
      if (!gmfnId) {
        setShop(null);
        setExpectedPayments([]);
        setSpotlights([]);
        setSpotlightStatus(null);
        return;
      }

      const shopRes = await getMarketplaceShopByGmfnId(gmfnId, {
        clan_id: selectedClanId || undefined,
        header_clan_id: selectedClanId || undefined,
      }).catch(() => null);
      if (!canApplyLoad(loadSeq)) return;
      const shopItem = (shopRes?.item || null) as ShopRecord | null;
      setShop(shopItem);

      if (!shopItem?.id) {
        setExpectedPayments([]);
        setSpotlights([]);
        setSpotlightStatus(null);
        return;
      }

      const clanId = Number(shopItem.clan_id || shopRes?.clan_id || selectedClanId || 0);
      const expectedPath =
        `/api/payment-instructions/my/expected?clan_id=${clanId}` +
        "&expected_type=spotlight_subscription&limit=100";

      const [expectedRes, broadcastsRes, spotlightStatusRes] = await Promise.all([
        apiJson<any>(expectedPath).catch(() => []),
        apiJson<any>(`/api/marketplace/broadcasts?clan_id=${clanId}&limit=40`).catch(() => ({ items: [] })),
        getMarketplaceShopSpotlightStatus(shopItem.id).catch(() => null),
      ]);

      if (!canApplyLoad(loadSeq)) return;
      setExpectedPayments(rowsOf<ExpectedPaymentRecord>(expectedRes));
      setSpotlightStatus((spotlightStatusRes || null) as SpotlightStatusRecord | null);
      const authoritativeSpotlight =
        spotlightStatusRes?.owner_spotlight_inspection?.item || null;
      const authoritativePaidSpotlight =
        safeStr(authoritativeSpotlight?.priority_mode).toLowerCase() === 'paid'
          ? authoritativeSpotlight
          : null;
      const fallbackSpotlights = rowsOf<BroadcastRecord>(broadcastsRes).filter(
        (item) => Number(item?.shop_id || 0) === Number(shopItem.id)
      );
      setSpotlights(
        authoritativePaidSpotlight
          ? [authoritativePaidSpotlight as BroadcastRecord]
          : fallbackSpotlights
      );
    } finally {
      if (!background && canApplyLoad(loadSeq)) setLoading(false);
    }
  }, [selectedClanId]);

  useEffect(() => {
    void loadPage();
  }, [loadPage]);

  const paymentDueDays = Math.max(
    1,
    Number(spotlightConfig?.payment_instruction_expiry_days || PAYMENT_DUE_DAYS)
  );
  const activeSpotlights = useMemo(() => {
    const now = Date.now();
    return spotlights.filter((item) => {
      const raw = firstTruthy(item.expires_at);
      if (!raw) return true;
      const parsed = new Date(raw).getTime();
      return !Number.isFinite(parsed) || parsed > now;
    });
  }, [spotlights]);
  const activePaidSpotlights = useMemo(
    () => activeSpotlights.filter((item) => firstTruthy(item.priority_mode, "free").toLowerCase() === "paid"),
    [activeSpotlights]
  );
  const spotlightPayments = useMemo(
    () => expectedPayments.filter((item) => firstTruthy(item.expected_type).toLowerCase() === "spotlight_subscription"),
    [expectedPayments]
  );
  const createdReference = firstTruthy(
    createdInstruction?.reference_display,
    (createdInstruction as any)?.reference
  );
  const latestPayment =
    (createdReference
      ? spotlightPayments.find(
          (item) =>
            firstTruthy(item.reference_display, (item as any)?.reference) ===
            createdReference
        )
      : null) ||
    spotlightPayments[0] ||
    createdInstruction ||
    null;
  const confirmedCreditCount = useMemo(
    () =>
      spotlightPayments
        .filter(isConfirmedPayment)
        .reduce((total, item) => total + paymentQuantity(item), 0),
    [spotlightPayments]
  );
  const statusReadyCredits = Number(spotlightStatus?.available_paid_credits);
  const usableCredits =
    Number.isFinite(statusReadyCredits) && statusReadyCredits >= 0
      ? statusReadyCredits
      : Math.max(0, confirmedCreditCount - activePaidSpotlights.length);
  const spotlightCreditService = (pipelineCreditCatalogue?.services || []).find(
    (item: any) => item?.service_code === "spotlight.credit"
  );
  const selectedAmount = spotlightCreditAmount(selectedCredits);
  const selectedLabel = formatMoney(selectedAmount, "GBP");
  const currentQuoteKey = quoteKey(selectedCredits);
  const quoteConfirmed = confirmedQuoteKey === currentQuoteKey;
  const agreementText = `${selectedCredits} spotlight credit${selectedCredits === 1 ? "" : "s"} = ${selectedLabel}`;
  const shopName = firstTruthy(shop?.name, me?.display_name, me?.gmfn_id, "Your shop");
  const shopHeroImage = resolveAssetSrc(shop?.image_url);
  const shopClanId = Number(shop?.clan_id || selectedClanId || 0);
  const spotlightDomainFeatureMatch = useMemo(
    () =>
      communityDomainFeatureModeFromPayload(
        communityDomainPolicyPayload,
        shopClanId || selectedClanId,
        "spotlight"
      ),
    [communityDomainPolicyPayload, selectedClanId, shopClanId]
  );
  const spotlightFeatureOff = communityDomainFeatureIsOff(
    spotlightDomainFeatureMatch
  );
  const spotlightFeatureOffText = communityDomainFeatureOffMessage(
    "Spotlight",
    spotlightDomainFeatureMatch?.domainName || shopName
  );
  const activePaymentReference = firstTruthy(latestPayment?.reference_display, (latestPayment as any)?.reference);
  const activePaymentAmount = firstTruthy(latestPayment?.amount);
  const activePaymentCurrency = firstTruthy(latestPayment?.currency, "GBP");
  const activePaymentDueAt = firstTruthy(latestPayment?.due_at);
  const settlementMissingText =
    settlementValue(settlement, "missing_field_text") || "Payment setup is not ready for this region yet.";
  const region = settlementValue(settlement, "region_code").toLowerCase();
  const country = settlementValue(settlement, "country").toUpperCase();
  const usesUkSort = region === "uk" || ["GB", "UK", "IM", "JE", "GG"].includes(country);
  const usesUsRouting = region === "united_states" || ["US", "USA"].includes(country);
  const usesIban =
    region === "europe_mena" ||
    ["AE", "BH", "DE", "EG", "ES", "FR", "GB", "IE", "IT", "NL", "QA", "SA", "TR", "UK"].includes(country) ||
    Boolean(settlementValue(settlement, "iban"));
  const localCode = firstTruthy(
    settlementValue(settlement, "bank_code"),
    settlementValue(settlement, "branch_code"),
    settlementValue(settlement, "ifsc_code"),
    settlementValue(settlement, "mobile_money_number")
  );
  const paymentLines = [
    paymentLine("Rail", settlementValue(settlement, "rail_name")),
    paymentLine("Payment networks", settlementValue(settlement, "payment_networks")),
    paymentLine("Bank", settlementValue(settlement, "bank_name")),
    paymentLine("Account name", settlementValue(settlement, "account_name")),
    paymentLine("Account number", settlementValue(settlement, "account_number")),
    paymentLine("Country", settlementValue(settlement, "country")),
    paymentLine("Region profile", settlementValue(settlement, "region_code").replace(/_/g, " ")),
    paymentLine(
      "Sort code / bank code",
      firstTruthy(
        settlementValue(settlement, "sort_code"),
        settlementValue(settlement, "bank_code"),
        settlementValue(settlement, "branch_code"),
        settlementValue(settlement, "ifsc_code"),
        settlementValue(settlement, "mobile_money_number"),
        settlementMissingText
      )
    ),
    usesUkSort ? paymentLine("UK sort code", settlementValue(settlement, "sort_code") || settlementMissingText) : "",
    usesUsRouting ? paymentLine("US routing number", settlementValue(settlement, "routing_number") || settlementMissingText) : "",
    paymentLine("ACH routing", settlementValue(settlement, "ach_routing_number")),
    paymentLine("Wire routing", settlementValue(settlement, "wire_routing_number")),
    usesIban ? paymentLine("IBAN", settlementValue(settlement, "iban") || settlementMissingText) : "",
    usesIban || settlementValue(settlement, "swift_bic")
      ? paymentLine("SWIFT/BIC", settlementValue(settlement, "swift_bic") || settlementMissingText)
      : "",
    localCode ? paymentLine("Local bank/mobile code", localCode) : "",
    paymentLine("Branch name", settlementValue(settlement, "branch_name")),
    paymentLine("Amount", activePaymentAmount ? formatMoney(activePaymentAmount, activePaymentCurrency) : ""),
    paymentLine("Payment code", activePaymentReference),
    paymentLine("Expires", safeDateTime(activePaymentDueAt) || `${paymentDueDays} days after generation`),
  ].filter(Boolean);

  const activePaidCount = Number(spotlightStatus?.active_paid_spotlights);
  const effectiveActivePaidCount =
    Number.isFinite(activePaidCount) && activePaidCount >= 0
      ? activePaidCount
      : activePaidSpotlights.length;
  const canPublishPaid = Boolean(shop?.id) && usableCredits > 0 && effectiveActivePaidCount === 0;
  const hasReadyMedia = Boolean(imageFile || videoFile);
  const mediaPreparationFailed = mediaFeedback?.tone === 'error';
  const latestPaymentStatus = safeStr(latestPayment?.status).toLowerCase();
  const hasOpenPayment = Boolean(
    latestPayment &&
      !isConfirmedPayment(latestPayment) &&
      !["expired", "cancelled", "canceled", "rejected", "void", "failed"].includes(
        latestPaymentStatus
      )
  );
  const paidPromotionStage: PaidPromotionStage =
    effectiveActivePaidCount > 0
      ? "live"
      : canPublishPaid
        ? "publish"
        : hasOpenPayment
          ? "payment"
          : "activate";
  const paidPromotionGuidance = spotlightFeatureOff
    ? {
        title: "Paid promotion is not available here",
        text: spotlightFeatureOffText,
      }
    : identityBlocked && paidPromotionStage === "publish"
      ? {
          title: "Complete your identity review first",
          text: "Your paid credit is safe. Finish identity review, then return here to publish your promotion.",
        }
      : paidPromotionStage === "live"
        ? {
            title: "Your paid promotion is live",
            text: "Only one paid promotion can run at a time. Wait for this one to finish before publishing the next one.",
          }
        : paidPromotionStage === "publish"
          ? {
              title: "Create your paid promotion",
              text: `You have ${usableCredits} paid credit${usableCredits === 1 ? "" : "s"} ready. Add what customers should see, then publish.`,
            }
          : paidPromotionStage === "payment"
            ? {
                title: "Complete your bank transfer",
                text: "Use the exact payment code below. Upload your transfer receipt, then check again after GSN confirms it.",
              }
            : {
                title: "Choose how many promotions you want",
                text: "One paid credit publishes one paid promotion. Choose only what you need, confirm the price, then get the bank details.",
              };

  async function createPaymentInstruction() {
    if (!shop?.id) {
      showNotice("error", "Shop record is not ready. Open Shop Control first if the shop has not been created.");
      return;
    }
    if (!quoteConfirmed) {
      showNotice("info", `Confirm this quote first: ${agreementText}.`);
      return;
    }
    if (spotlightFeatureOff) {
      showNotice("error", spotlightFeatureOffText);
      return;
    }
    setCreatingInstruction(true);
    try {
      const result = await apiJson<any>("/api/payment-instructions/spotlight", {
        method: "POST",
        body: JSON.stringify({
          clan_id: Number(shop.clan_id || selectedClanId || 0),
          shop_id: Number(shop.id),
          quantity_total: selectedCredits,
          currency: "GBP",
          visibility_scope: "direct_communities",
        }),
      });
      if (!mountedRef.current) {
        return;
      }
      setCreatedInstruction(result as ExpectedPaymentRecord);
      const reference = firstTruthy(result?.reference_display, result?.reference);
      if (reference) safeCopy(reference);
      await loadPage(true);
      if (!mountedRef.current) return;
      showNotice("success", `Payment code generated for ${agreementText}. Use that exact code in the bank transfer.`);
    } catch (err: any) {
      if (!mountedRef.current) return;
      showNotice("error", safeStr(err?.message) || "Subscription Spotlight payment code could not be generated.");
    } finally {
      if (mountedRef.current) setCreatingInstruction(false);
    }
  }

  async function activateSpotlightPipelineCredit() {
    if (!shop?.id) {
      showNotice("error", "Shop record is not ready. Open Shop Control first if the shop has not been created.");
      return;
    }
    if (!spotlightCreditService?.configured || !spotlightCreditService?.connected) {
      showNotice("error", "Pipeline Credit Spotlight pricing is not configured by the GSN operator yet.");
      return;
    }
    setSpotlightCreditBusy(true);
    try {
      if (!spotlightCreditQuote) {
        const result = await createPipelineCreditServiceQuote({
          service_code: "spotlight.credit",
          quantity: 1,
          context: {
            shop_id: Number(shop.id),
            clan_id: Number(shop.clan_id || selectedClanId || 0),
          },
          idempotency_key: `spotlight-credit-quote-${shop.id}-${Date.now()}`,
        });
        const quote = result?.quote;
        if (!quote) throw new Error("The Spotlight Pipeline Credit quote was not returned.");
        if (!quote.has_sufficient_balance) {
          showNotice("error", "You do not have enough Pipeline Credit. Recharge your balance, then return here to activate Spotlight.");
          return;
        }
        setSpotlightCreditQuote(quote);
        showNotice("success", "Spotlight is ready for confirmation. Confirm the 1 PC deduction below.");
        return;
      }

      await spendPipelineCreditServiceQuote({
        quote_key: String(spotlightCreditQuote.quote_key),
        idempotency_key: `spotlight-credit-spend-${shop.id}-${spotlightCreditQuote.quote_key}`,
      });
      setSpotlightCreditQuote(null);
      await loadPage(true);
      showNotice("success", "Spotlight credit activated successfully. Add your media and publish the promotion.");
    } catch (err: any) {
      showNotice("error", safeStr(err?.message) || "Spotlight Pipeline Credit activation could not be completed.");
    } finally {
      setSpotlightCreditBusy(false);
    }
  }

  function copyPaymentDetails() {
    if (paymentLines.length > 0) {
      const text = buildGsnPaymentInstructionPackage({
        title: "GSN Subscription Spotlight Payment Instruction",
        purpose: "Pay for the selected Subscription Spotlight credits with the exact generated payment code.",
        reference: activePaymentReference,
        memberName: firstTruthy(me?.display_name, me?.name, me?.email, "Shop owner"),
        gsnId: firstTruthy(me?.gmfn_id, shop?.gmfn_id),
        communityId: String(shopClanId || selectedClanId || ""),
        routeName: "Subscription Spotlight",
        amount: activePaymentAmount
          ? formatMoney(activePaymentAmount, activePaymentCurrency)
          : selectedLabel,
        status: latestPayment ? firstTruthy(latestPayment.status, "Payment code ready") : "",
        dueAt: safeDateTime(activePaymentDueAt) || `${paymentDueDays} days after generation`,
        detailLines: [
          `Shop: ${shopName}`,
          `Selected credits: ${selectedCredits}`,
          ...paymentLines,
        ],
      });
      safeCopy(text);
      showNotice("success", "Subscription Spotlight payment details copied.");
      return;
    }
    showNotice("info", "Copy is not available in this browser. Use the payment details shown here.");
  }

  async function refreshPaymentStatus() {
    setCheckingPayment(true);
    try {
      await loadPage(true);
      if (!mountedRef.current) return;
      showNotice("info", "Payment status refreshed.");
    } finally {
      if (mountedRef.current) setCheckingPayment(false);
    }
  }

  async function prepareImage(file: File | null) {
    imagePrepRef.current += 1;
    const job = imagePrepRef.current;
    if (!file) {
      setImageFile(null);
      setMediaFeedback(null);
      return;
    }
    const imageType = safeStr(file.type).toLowerCase();
    const imageExtension = safeStr(file.name).toLowerCase().split('.').pop() || '';
    const supportedImage =
      ['image/jpeg', 'image/png', 'image/webp'].includes(imageType) ||
      ((!imageType || imageType === 'application/octet-stream') &&
        ['jpg', 'jpeg', 'png', 'webp'].includes(imageExtension));
    if (!supportedImage) {
      setImageFile(null);
      setMediaFeedback({
        tone: 'error',
        text: 'Choose a JPG, PNG, or WebP picture. For an iPhone HEIC photo, save a JPEG or use a screenshot first.',
      });
      return;
    }
    try {
      setPreparingImage(true);
      setMediaFeedback({
        tone: 'info',
        text: 'Preparing the selected picture. Publishing stays locked until it is ready.',
      });
      const prepared = await prepareSpotlightImageFile(file, {
        maxBytes: SPOTLIGHT_MAX_IMAGE_BYTES,
        minShortEdge: SPOTLIGHT_MIN_IMAGE_SHORT_EDGE,
      });
      if (!mountedRef.current || imagePrepRef.current !== job) return;
      setImageFile(prepared.file);
      setMediaFeedback({
        tone: 'success',
        text: `${safeStr(prepared.file.name) || 'Selected picture'} is ready for Subscription Spotlight.`,
      });
      showNotice("info", prepared.message || "Picture ready for Subscription Spotlight.");
    } catch (err: any) {
      if (!mountedRef.current || imagePrepRef.current !== job) return;
      setImageFile(null);
      setMediaFeedback({
        tone: 'error',
        text:
          safeStr(err?.message) ||
          'This picture could not be prepared. Choose a JPG, PNG, or WebP image; for an iPhone HEIC photo, save a JPEG or use a screenshot.',
      });
      showNotice("error", safeStr(err?.message) || "This picture could not be prepared.");
    } finally {
      if (mountedRef.current && imagePrepRef.current === job) setPreparingImage(false);
    }
  }

  async function prepareVideo(file: File | null) {
    setVideoSound(null);
    videoPrepRef.current += 1;
    const job = videoPrepRef.current;
    if (!file) {
      setVideoFile(null);
      setVideoSound(null);
      setVideoDurationSeconds(null);
      setFinishedVideoUrl('');
      setMediaFeedback(null);
      return;
    }
    try {
      setPreparingVideo(true);
      setFinishedVideoUrl('');
      setMediaFeedback({
        tone: 'info',
        text: 'Preparing the selected video. Publishing stays locked until it is ready.',
      });
      const prepared = await prepareSpotlightVideoFile(file, {
        maxBytes: SPOTLIGHT_MAX_VIDEO_BYTES,
        maxDurationSeconds: SPOTLIGHT_PREMIUM_MAX_VIDEO_SECONDS,
        minShortEdge: SPOTLIGHT_MIN_VIDEO_SHORT_EDGE,
      });
      if (!mountedRef.current || videoPrepRef.current !== job) return;
      setVideoFile(prepared.file);
      setVideoDurationSeconds(prepared.durationSeconds ?? null);
      setMediaFeedback({
        tone: 'success',
        text: `${safeStr(prepared.file.name) || 'Selected video'} is ready for Subscription Spotlight.`,
      });
      showNotice("info", prepared.message || "Video ready for Subscription Spotlight.");
    } catch (err: any) {
      if (!mountedRef.current || videoPrepRef.current !== job) return;
      setVideoFile(null);
      setVideoDurationSeconds(null);
      setMediaFeedback({
        tone: 'error',
        text:
          safeStr(err?.message) ||
          'This video could not be prepared. Choose a playable MP4, WebM, or MOV file.',
      });
      showNotice("error", safeStr(err?.message) || "This video could not be prepared.");
    } finally {
      if (mountedRef.current && videoPrepRef.current === job) setPreparingVideo(false);
    }
  }

  async function prepareNaturalFinish() {
    if (!videoFile || !shop?.id || preparingFinish) return;
    setPreparingFinish(true);
    try {
      const res = await uploadMarketplaceVideoFile(
        videoFile,
        videoDurationSeconds,
        shopClanId || null,
        {
          profile: 'gsn_natural',
          durationSeconds: naturalFinishSeconds,
          shopId: Number(shop.id),
          title: message,
        },
        videoSound,
        'spotlight'
      );
      if (!mountedRef.current) return;
      const url = firstTruthy(res?.video_url, res?.url, res?.file_url, res?.path, res?.item?.video_url, res?.data?.video_url);
      if (!url) throw new Error('GSN prepared the video but did not return a preview link.');
      setFinishedVideoUrl(url);
      setMediaFeedback({
        tone: 'success',
        text: `GSN Natural Finish is ready (${naturalFinishSeconds} seconds, maximum 4 MB). Review it in Preview before publishing.`,
      });
    } catch (err: any) {
      if (!mountedRef.current) return;
      setFinishedVideoUrl('');
      showNotice('error', safeStr(err?.message) || 'GSN could not prepare the finished preview.');
    } finally {
      if (mountedRef.current) setPreparingFinish(false);
    }
  }

  async function runPaidPromotionPrimaryAction() {
    if (videoFile && naturalFinishEnabled && !finishedVideoUrl) {
      await prepareNaturalFinish();
      return;
    }
    await publishSpotlight();
  }

  async function publishSpotlight() {
    if (publishing) {
      showNotice("info", "Subscription Spotlight publish is already running.");
      return;
    }

    rememberPublishRecovery(
      routeWithCommunity(APP_ROUTES.SUBSCRIPTION_SPOTLIGHT, shopClanId || selectedClanId || 0),
      "subscription-spotlight.publish"
    );

    if (identityBlocked) {
      showNotice("error", "Identity review is blocking paid spotlight publishing. Complete identity review first, then return here.");
      return;
    }
    if (spotlightFeatureOff) {
      showNotice("error", spotlightFeatureOffText);
      return;
    }
    if (!canPublishPaid) {
      if (activePaidSpotlights.length > 0) {
        showNotice("info", "A paid spotlight is already live for this shop. Wait for it to finish before starting another one.");
      } else {
        showNotice("info", "Generate the payment code, pay by bank transfer, and wait for confirmation before publishing.");
      }
      return;
    }
    if (preparingImage || preparingVideo || preparingFinish) {
      showNotice("info", "Please wait while GSN prepares the selected media, then publish again.");
      return;
    }
    if (!hasReadyMedia || mediaPreparationFailed) {
      setMediaFeedback({
        tone: 'error',
        text: 'Add a ready picture or short video before publishing. Subscription Spotlight never publishes a blank media card.',
      });
      showNotice("error", "Add a short message, picture, or video before publishing.");
      return;
    }
    if (videoFile && naturalFinishEnabled && !finishedVideoUrl) {
      showNotice('info', 'Prepare and review the GSN Natural Finish before publishing, or turn the finish off.');
      return;
    }
    if (videoSound && !videoSound.rightsConfirmed) {
      showNotice("info", "Confirm that you created the added sound or have permission to use it.");
      return;
    }
    setPublishing(true);
    try {
      let imageUrl = "";
      let videoUrl = "";
      if (imageFile) {
        const res = await uploadMarketplaceImageFile(imageFile, shopClanId || null, "spotlight");
        if (!mountedRef.current) return;
        imageUrl = firstTruthy(res?.image_url, res?.url, res?.file_url, res?.path, res?.item?.image_url, res?.data?.image_url);
        if (!imageUrl) throw new Error("Image upload completed but did not return a usable image link.");
      }
      if (finishedVideoUrl) {
        videoUrl = finishedVideoUrl;
      } else if (videoFile) {
        const res = await uploadMarketplaceVideoFile(
          videoFile,
          videoDurationSeconds,
          shopClanId || null,
          null,
          videoSound,
          'spotlight'
        );
        if (!mountedRef.current) return;
        videoUrl = firstTruthy(res?.video_url, res?.url, res?.file_url, res?.path, res?.item?.video_url, res?.data?.video_url);
        if (!videoUrl) throw new Error("Video upload completed but did not return a usable video link.");
      }
      await createMarketplaceBroadcast({
        clan_id: shopClanId,
        shop_id: Number(shop?.id || 0),
        message: firstTruthy(message, "Subscription Spotlight update"),
        image_url: imageUrl || null,
        video_url: videoUrl || null,
        priority_mode: "paid",
        visibility_scope: "direct_communities",
      });
      const authoritativeStatus = await getMarketplaceShopSpotlightStatus(
        Number(shop?.id || 0)
      );
      const authoritativeInspection =
        authoritativeStatus?.owner_spotlight_inspection || null;
      const authoritativeState = safeStr(
        authoritativeInspection?.state
      ).toLowerCase();
      const authoritativeSpotlight = authoritativeInspection?.item || null;
      const authoritativeImageUrl = safeStr(authoritativeSpotlight?.image_url);
      const authoritativeVideoUrl = safeStr(authoritativeSpotlight?.video_url);

      if (
        !authoritativeSpotlight ||
        !['live', 'delivery_exhausted'].includes(authoritativeState) ||
        (!authoritativeImageUrl && !authoritativeVideoUrl) ||
        (imageUrl && !authoritativeImageUrl) ||
        (videoUrl && !authoritativeVideoUrl)
      ) {
        throw new Error(
          'GSN accepted the publish request but could not verify the saved media. Your draft has been kept. Refresh Spotlight status before trying again.'
        );
      }
      if (!mountedRef.current) return;
      setMessage("");
      setImageFile(null);
      setVideoFile(null);
      setVideoDurationSeconds(null);
      setFinishedVideoUrl('');
      setMediaFeedback(null);
      setSpotlightStatus(authoritativeStatus as SpotlightStatusRecord);
      setSpotlights([authoritativeSpotlight as BroadcastRecord]);
      await loadPage(true);
      if (!mountedRef.current) return;
      showNotice("success", videoUrl ? "Subscription Spotlight published with video." : "Subscription Spotlight published.");
    } catch (err: any) {
      if (!mountedRef.current) return;
      showNotice("error", safeStr(err?.message) || "Subscription Spotlight could not be published.");
    } finally {
      if (mountedRef.current) setPublishing(false);
    }
  }

  if (loading) {
    return (
      <div style={pageShell(isCompact)}>
        <section style={brandPageCard()}>
          <div style={brandHelperText()}>Loading Subscription Spotlight...</div>
        </section>
      </div>
    );
  }

  return (
    <div style={pageShell(isCompact)}>
      {notice ? <div style={noticeCard(notice.tone)}>{notice.text}</div> : null}

      <section
        data-paid-promotion-hero="true"
        style={{
          ...brandPageCard(
            "radial-gradient(circle at 84% 10%, rgba(74,121,165,0.28), transparent 30%), linear-gradient(150deg, #06111F 0%, #082039 45%, #123E65 100%)"
          ),
          padding: isCompact ? 14 : 30,
          border: "1px solid rgba(243,208,106,0.22)",
          boxShadow: "0 28px 62px rgba(2,12,27,0.30), inset 0 1px 0 rgba(255,255,255,0.08)",
          order: 0,
        }}
      >
        <div style={{ display: "grid", gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1fr) 320px", gap: 26, alignItems: "center" }}>
          <div>
            <div style={{ ...brandSectionLabel(), color: gmfnBrand.colors.gold, display: isCompact ? "none" : "block" }}>
              {labelWithIcon("shop", "Shop Control")}
            </div>
            <h1 style={{ margin: isCompact ? 0 : "16px 0 0", color: "#FFFFFF", fontSize: isCompact ? 24 : 38, lineHeight: 1.04, fontWeight: 950, textTransform: isCompact ? "none" : "uppercase" }}>
              {isCompact ? shopName : "Subscription Spotlight"}
            </h1>
            <div style={{ marginTop: 12, color: "#F8FBFF", fontSize: 28, lineHeight: 1.1, fontWeight: 950, display: isCompact ? "none" : "block" }}>
              {shopName}
            </div>
            <div style={{ marginTop: 14, color: "#E8F1FA", fontSize: 18, lineHeight: 1.55, maxWidth: 640, fontWeight: 760, display: isCompact ? "none" : "block" }}>
              Paid priority for one clear shop update. Choose credits, confirm the exact price, pay through the bank rail, then publish from this page only.
            </div>
            <div style={{ marginTop: 20, display: isCompact ? "none" : "flex", gap: 10, flexWrap: "wrap" }}>
              {isCompact ? (
                <span style={heroBadge(usableCredits > 0 || effectiveActivePaidCount > 0)}>
                  {labelWithIcon(
                    effectiveActivePaidCount > 0 ? "megaphone" : "check",
                    effectiveActivePaidCount > 0
                      ? "Promotion live"
                      : usableCredits > 0
                        ? `${usableCredits} paid credit${usableCredits === 1 ? "" : "s"} ready`
                        : "Choose a plan"
                  )}
                </span>
              ) : (
                <>
                  <span style={heroBadge(true)}>{labelWithIcon("spark", "Subscription Spotlight")}</span>
                  <span style={heroBadge(usableCredits > 0)}>
                    {labelWithIcon("check", `${usableCredits} ready credit${usableCredits === 1 ? "" : "s"}`)}
                  </span>
                  <span style={heroBadge(effectiveActivePaidCount > 0)}>
                    {labelWithIcon("megaphone", <>Live paid: {effectiveActivePaidCount}</>)}
                  </span>
                  <span style={heroBadge(false)}>{labelWithIcon("lock", "One paid run at a time")}</span>
                </>
              )}
            </div>
          </div>
          <div
            style={{
              display: isCompact ? "none" : "grid",
              minHeight: 220,
              borderRadius: 24,
              border: "1px solid rgba(243,208,106,0.26)",
              background: "linear-gradient(145deg, rgba(255,255,255,0.12), rgba(255,255,255,0.05))",
              position: "relative",
              overflow: "hidden",
              placeItems: "center",
              boxShadow: "inset 0 1px 0 rgba(255,255,255,0.08), 0 16px 34px rgba(0,0,0,0.16)",
            }}
          >
            {shopHeroImage ? (
              <img src={shopHeroImage} alt="" aria-hidden="true" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: 0.24, pointerEvents: "none" }} />
            ) : null}
            <div style={{ position: "absolute", inset: 0, pointerEvents: "none", background: "linear-gradient(180deg, rgba(6,17,31,0.36), rgba(6,17,31,0.78))" }} />
            <div style={{ position: "relative", width: 118, height: 118, borderRadius: 999, border: "1px solid rgba(243,208,106,0.42)", display: "grid", placeItems: "center", background: "radial-gradient(circle at 36% 28%, rgba(255,255,255,0.24), transparent 28%), linear-gradient(180deg, #174C78, #071424)", color: "#F3D06A", fontSize: 58, fontWeight: 950 }}>
              S
            </div>
            <div style={{ position: "absolute", left: 18, right: 18, bottom: 18, textAlign: "center", color: "#FFFFFF", fontWeight: 950, fontSize: 20 }}>
              {labelWithIcon("spark", "Priority spotlight")}
            </div>
          </div>
        </div>
      </section>

      <section
        data-paid-promotion-next-step={paidPromotionStage}
        style={{
          ...brandPageCard("linear-gradient(180deg, #FFF9E7 0%, #FFFFFF 100%)"),
          padding: isCompact ? 18 : 22,
          order: 1,
          display: isCompact ? "block" : "none",
        }}
      >
        <div style={{ ...brandSectionLabel(), color: "#8A640E" }}>What to do next</div>
        <div style={{ marginTop: 7, color: gmfnBrand.colors.ink, fontSize: isCompact ? 21 : 23, fontWeight: 950, lineHeight: 1.18 }}>
          {paidPromotionGuidance.title}
        </div>
        <div style={{ marginTop: 8, ...brandHelperText(), fontWeight: 780 }}>
          {paidPromotionGuidance.text}
        </div>
      </section>

      <PhonePaidPromotionStage
        isCompact={isCompact}
        active={paidPromotionStage === "activate"}
        order={3}
        label="Choose another promotion plan"
        debugId="subscription-spotlight.stage.activate"
        stage="activate"
      >
      <section id="paid-promotion-plan" style={{ ...brandPageCard(), padding: 0 }}>
        <div style={{ display: "grid", gridTemplateColumns: isCompact ? "1fr" : "1fr 1fr" }}>
          <div style={{ padding: isCompact ? 20 : 24, borderRight: isCompact ? "none" : `1px solid ${gmfnBrand.colors.line}` }}>
            <div style={sectionTitle()}>{labelWithIcon("spark", "1. Choose a paid promotion plan")}</div>
            <div style={{ marginTop: 12, ...brandHelperText(), fontWeight: 760 }}>
              One credit lets you publish one paid promotion. Buy only what you need now.
            </div>
            <div style={{ marginTop: 14, ...brandInnerCard("linear-gradient(180deg, #FFF9E7 0%, #FFFFFF 100%)") }}>
              <div style={{ ...brandSectionLabel(), color: "#8A640E" }}>
                {labelWithIcon("tag", "Price")}
              </div>
              <div style={{ marginTop: 6, color: gmfnBrand.colors.ink, fontWeight: 900, lineHeight: 1.45 }}>
                1 to 5 promotions cost GBP 1 each. Six promotions cost GBP 5.
              </div>
            </div>
            <div style={{ marginTop: 14, ...brandInnerCard("linear-gradient(180deg, #EEF8F2 0%, #FFFFFF 100%)"), border: "1px solid rgba(28, 126, 76, 0.20)" }}>
              <div style={{ ...brandSectionLabel(), color: "#17633D" }}>
                {labelWithIcon("wallet", "Use Pipeline Credit (pilot)")}
              </div>
              <div style={{ marginTop: 7, color: gmfnBrand.colors.ink, fontWeight: 850, lineHeight: 1.45 }}>
                Use 1 Pipeline Credit to activate one existing paid Spotlight credit. GSN shows the quote first and deducts PC only after you confirm.
              </div>
              {!spotlightCreditService?.configured || !spotlightCreditService?.connected ? (
                <div style={{ marginTop: 10, ...brandHelperText(), color: "#8A5A00", fontWeight: 800 }}>
                  Pipeline Credit Spotlight pricing is not configured yet. The bank-payment option remains separate below.
                </div>
              ) : spotlightCreditQuote ? (
                <>
                  <div style={{ marginTop: 10, ...brandHelperText(), color: "#17633D", fontWeight: 850 }}>
                    Review: 1 PC now; balance after activation: {spotlightCreditQuote.resulting_balance ?? spotlightCreditQuote.balance_after ?? "shown in quote"} PC.
                  </div>
                  <PrimaryButton
                    type="button"
                    onClick={() => void activateSpotlightPipelineCredit()}
                    disabled={spotlightCreditBusy}
                    busy={spotlightCreditBusy}
                    busyLabel="Activating Spotlight..."
                    stableHeight={52}
                    debugId="subscription-spotlight.confirm-pipeline-credit"
                    style={{ ...brandActionButton("primary", spotlightCreditBusy), marginTop: 12, minHeight: 52, width: "100%" }}
                  >
                    {spotlightCreditBusy ? "Activating Spotlight..." : "Confirm and activate Spotlight"}
                  </PrimaryButton>
                </>
              ) : (
                <SecondaryButton
                  type="button"
                  onClick={() => void activateSpotlightPipelineCredit()}
                  disabled={spotlightCreditBusy}
                  busy={spotlightCreditBusy}
                  busyLabel="Checking Pipeline Credit..."
                  stableHeight={52}
                  debugId="subscription-spotlight.review-pipeline-credit"
                  style={{ ...brandActionButton("secondary", spotlightCreditBusy), marginTop: 12, minHeight: 52, width: "100%" }}
                >
                  {spotlightCreditBusy ? "Checking Pipeline Credit..." : "Review 1 PC activation"}
                </SecondaryButton>
              )}
            </div>
            <div role="radiogroup" aria-label="Spotlight credits" style={{ marginTop: 14, display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
              {[1, 2, 3, 4, 5, 6].map((credit) => {
                const selected = selectedCredits === credit;
                return (
                  <SecondaryButton
                    key={credit}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      setSelectedCredits(credit);
                      setConfirmedQuoteKey("");
                    }}
                    stableHeight={74}
                    debugId={`subscription-spotlight.credit.${credit}`}
                    style={slotButton(selected)}
                  >
                    <span style={{ fontSize: 20, fontWeight: 950 }}>{credit}</span>
                    <span style={{ fontSize: 12, fontWeight: 900 }}>credit{credit === 1 ? "" : "s"}</span>
                  </SecondaryButton>
                );
              })}
            </div>
          </div>

          <div style={{ padding: isCompact ? 20 : 24, background: "linear-gradient(180deg, rgba(250,253,255,0.96), rgba(239,246,253,0.94))" }}>
            <div style={{ ...brandSectionLabel(), color: gmfnBrand.colors.accent }}>
              {labelWithIcon("card", "Your price")}
            </div>
            <div style={{ marginTop: 16, color: gmfnBrand.colors.ink, fontSize: 24, fontWeight: 950 }}>
              {selectedCredits} credit{selectedCredits === 1 ? "" : "s"} selected = {selectedLabel}
            </div>
            <div style={{ marginTop: 14, ...brandHelperText(), fontWeight: 760 }}>
              Confirm this price before GSN creates bank payment instructions for the exact amount.
            </div>
            <PrimaryButton
              type="button"
              onClick={() => {
                setConfirmedQuoteKey(currentQuoteKey);
                showNotice("success", `Paid promotion price confirmed: ${agreementText}.`);
              }}
              stableHeight={62}
              debugId="subscription-spotlight.confirm-quote"
              style={{ ...brandActionButton("primary"), marginTop: 18, minHeight: 62, width: "100%" }}
            >
              {labelWithIcon("check", <>Confirm {agreementText}</>)}
            </PrimaryButton>
            <SecondaryButton
              type="button"
              onClick={() => void createPaymentInstruction()}
              disabled={creatingInstruction || !shop?.id || spotlightFeatureOff}
              busy={creatingInstruction}
              busyLabel="Generating payment code..."
              stableHeight={54}
              debugId="subscription-spotlight.generate-payment-code"
              style={{ ...brandActionButton("secondary", creatingInstruction || !shop?.id || spotlightFeatureOff), marginTop: 10, minHeight: 54, width: "100%" }}
            >
              {creatingInstruction ? "Preparing bank details..." : "Get bank payment details"}
            </SecondaryButton>
            {spotlightFeatureOff ? (
              <div
                style={{
                  marginTop: 12,
                  borderRadius: 16,
                  border: "1px solid rgba(245,158,11,0.24)",
                  background: "linear-gradient(180deg, #FFF8E7 0%, #FFFDF6 100%)",
                  color: "#8A5A00",
                  padding: "12px 14px",
                  fontSize: 14,
                  fontWeight: 850,
                  lineHeight: 1.45,
                }}
              >
                {spotlightFeatureOffText}
              </div>
            ) : null}
            <div style={{ marginTop: 14, ...brandHelperText(), fontWeight: 820 }}>
              Payment instructions expire {paymentDueDays} days after generation. Payment goes to the GSN platform account, not the community.
            </div>
            {identityBlocked ? (
              <div style={{ marginTop: 14, ...noticeCard("info") }}>
                Identity review may block paid publishing, but the payment quote and bank instruction still remain visible here.
              </div>
            ) : null}
          </div>
        </div>
      </section>
      </PhonePaidPromotionStage>

      <PhonePaidPromotionStage
        isCompact={isCompact}
        active={paidPromotionStage === "payment"}
        order={4}
        label="Bank transfer and receipt"
        debugId="subscription-spotlight.stage.payment"
        stage="payment"
      >
      <section id="paid-promotion-payment" style={brandPageCard()}>
        <div style={sectionTitle()}>{labelWithIcon("bank", "2. Complete bank transfer")}</div>
        {latestPayment ? (
          <>
            <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: isCompact ? "1fr" : "1fr 1fr", gap: 14 }}>
              {[paymentLines.slice(0, Math.ceil(paymentLines.length / 2)), paymentLines.slice(Math.ceil(paymentLines.length / 2))].map((group, groupIndex) => (
                <div key={groupIndex} style={{ border: `1px solid ${gmfnBrand.colors.lineStrong}`, borderRadius: 18, overflow: "hidden", background: "linear-gradient(180deg, #FFFFFF 0%, #F7FBFF 100%)" }}>
                  {group.map((line) => {
                    const [label, ...rest] = line.split(":");
                    const value = rest.join(":").trim();
                    return (
                      <div key={line} style={paymentInstructionRowStyle(isCompact)}>
                        <div style={{ color: gmfnBrand.colors.inkSoft, fontWeight: 900, fontSize: 13 }}>{label}</div>
                        <div style={paymentInstructionValueStyle(isCompact)}>{value}</div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
            <div style={{ marginTop: 12, ...actionGrid(isCompact, 170) }}>
              <SecondaryButton
                type="button"
                onClick={copyPaymentDetails}
                style={brandActionButton("secondary", paymentLines.length === 0)}
                disabled={paymentLines.length === 0}
                debugId="subscription-spotlight.copy-payment-details"
              >
                {labelWithIcon("copy", "Copy payment details")}
              </SecondaryButton>
              <SubtleButton
                type="button"
                onClick={() => void refreshPaymentStatus()}
                disabled={checkingPayment}
                busy={checkingPayment}
                busyLabel="Checking..."
                style={brandActionButton("soft", checkingPayment)}
                debugId="subscription-spotlight.check-payment-status"
              >
                {checkingPayment ? "Checking..." : labelWithIcon("search", "Check payment status")}
              </SubtleButton>
            </div>
            <PaymentProofSubmissionPanel
              payment={latestPayment as any}
              clanId={shopClanId || selectedClanId || (latestPayment as any)?.clan_id || 0}
              compact={isCompact}
              title="Upload proof after transfer"
              debugIdPrefix="subscription-spotlight.payment-proof"
              onNotice={(tone, text) => showNotice(tone, text)}
              onUploaded={async (updated) => {
                setCreatedInstruction(updated as ExpectedPaymentRecord);
                await loadPage(true);
              }}
            />
          </>
        ) : (
          <div style={{ marginTop: 14, ...noticeCard("info") }}>
            Select credits, agree to the visible quote, then generate the payment code. The bank details will stay here until the instruction is paid, expired, or replaced.
          </div>
        )}
      </section>
      </PhonePaidPromotionStage>

      <PhonePaidPromotionStage
        isCompact={isCompact}
        active={paidPromotionStage === "publish" || paidPromotionStage === "live"}
        order={5}
        label="Create a paid promotion"
        debugId="subscription-spotlight.stage.publish"
        stage={paidPromotionStage === "live" ? "live" : "publish"}
      >
      <section
        id="paid-promotion-publisher"
        style={{ ...brandPageCard(), padding: isCompact ? 16 : 24 }}
      >
        <div style={sectionTitle()}>{labelWithIcon("megaphone", "3. Create your paid promotion")}</div>
        <div style={{ marginTop: 12, display: isCompact ? "none" : "flex", gap: 8, flexWrap: "wrap" }}>
          <span style={brandBadge(usableCredits > 0)}>
            {labelWithIcon("check", `${usableCredits} ready credit${usableCredits === 1 ? "" : "s"}`)}
          </span>
          <span style={brandBadge(effectiveActivePaidCount > 0)}>
            {labelWithIcon("megaphone", <>Live paid: {effectiveActivePaidCount}</>)}
          </span>
          <span style={brandBadge(canPublishPaid)}>
            {labelWithIcon("pen", <>Publisher: {canPublishPaid ? "Open" : "Waiting"}</>)}
          </span>
        </div>
        {activePaidSpotlights.length > 0 ? (
          <div style={{ marginTop: 14, ...brandInnerCard("linear-gradient(180deg, #FFFFFF 0%, #F8FBFF 100%)") }}>
            <div style={brandSectionLabel()}>{labelWithIcon("megaphone", "Live paid spotlight")}</div>
            <div style={{ marginTop: 8, color: gmfnBrand.colors.ink, fontWeight: 950, fontSize: 18 }}>
              {firstTruthy(activePaidSpotlights[0]?.message, "A paid spotlight is live for this shop.")}
            </div>
            <div style={{ marginTop: 8, ...brandHelperText() }}>
              Wait for the live paid spotlight to finish before opening another paid run.
            </div>
          </div>
        ) : null}
        {spotlightFeatureOff ? (
          <div
            style={{
              marginTop: 14,
              borderRadius: 16,
              border: "1px solid rgba(245,158,11,0.24)",
              background: "linear-gradient(180deg, #FFF8E7 0%, #FFFDF6 100%)",
              color: "#8A5A00",
              padding: "12px 14px",
              fontSize: 14,
              fontWeight: 850,
              lineHeight: 1.45,
            }}
          >
            {spotlightFeatureOffText}
          </div>
        ) : null}

        <div style={{ marginTop: 14, display: "grid", gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1fr) 340px", gap: 14 }}>
          <div style={{ ...brandInnerCard(), display: "grid", gap: 12 }}>
            <div>
              <div style={brandSectionLabel()}>What are you promoting?</div>
              <textarea
                value={message}
                onChange={(event) => { setMessage(event.target.value); setFinishedVideoUrl(''); }}
                placeholder="Tell customers what you are offering."
                style={{ ...textAreaStyle(), marginTop: 8, minHeight: isCompact ? 88 : 118 }}
              />
            </div>
            <div style={brandSectionLabel()}>Add a picture or short video</div>
            <input
              type="file"
              data-gmfn-action-root="true"
              data-cta-id="subscription-spotlight.image-file"
              accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              onChange={(event) => void prepareImage(event.target.files?.[0] || null)}
              style={inputStyle()}
            />
            <input
              type="file"
              data-gmfn-action-root="true"
              data-cta-id="subscription-spotlight.video-file"
              accept="video/*,.mp4,.webm,.mov"
              onChange={(event) => void prepareVideo(event.target.files?.[0] || null)}
              style={inputStyle()}
            />
            <div style={{ ...brandHelperText(), fontSize: 12, fontWeight: 850 }}>
              A clear picture or short video is required before you can publish.
            </div>
            <PrimaryButton
              type="button"
              onClick={() => void runPaidPromotionPrimaryAction()}
              disabled={
                publishing ||
                spotlightFeatureOff ||
                preparingImage ||
                 preparingVideo ||
                 preparingFinish ||
                 !hasReadyMedia ||
                 mediaPreparationFailed ||
                 Boolean(videoSound && !videoSound.rightsConfirmed)
              }
              busy={publishing || preparingFinish}
              busyLabel={preparingFinish ? "Preparing video preview..." : "Publishing..."}
              stableHeight={58}
              debugId="subscription-spotlight.publish"
              data-paid-promotion-primary-action="true"
              style={{ ...brandActionButton("primary", publishing || spotlightFeatureOff), minHeight: 58 }}
            >
              {preparingFinish
                ? "Preparing video preview..."
                : publishing
                  ? "Publishing..."
                  : videoFile && naturalFinishEnabled && !finishedVideoUrl
                    ? "Prepare video preview"
                    : "Publish paid promotion"}
            </PrimaryButton>
            <details
              open={!isCompact}
              style={{ ...brandInnerCard("#F8FBFF"), padding: 10 }}
            >
              <StableDisclosureSummary
                debugId="subscription-spotlight.media-tips"
                stableHeight={42}
                style={{ color: gmfnBrand.colors.inkSoft, fontSize: 13, fontWeight: 900 }}
              >
                Picture and video tips
              </StableDisclosureSummary>
              <div style={{ marginTop: 8, ...brandHelperText(), fontSize: 12 }}>
                {SPOTLIGHT_VIDEO_QUALITY_GUIDANCE}
              </div>
            </details>
            {videoFile ? (
              <details
                open={!isCompact}
                data-paid-promotion-video-options="true"
                style={{ ...brandInnerCard('#F8FBFF'), padding: 12 }}
              >
                <StableDisclosureSummary
                  debugId="subscription-spotlight.video-options"
                  stableHeight={44}
                  style={{ color: gmfnBrand.colors.ink, fontSize: 14, fontWeight: 950 }}
                >
                  Video options
                </StableDisclosureSummary>
                <div style={{ marginTop: 10, display: "grid", gap: 10 }}>
                  <VideoSoundEditor
                    value={videoSound}
                    onChange={(sound) => { setVideoSound(sound); setFinishedVideoUrl(""); }}
                    disabled={preparingVideo || preparingFinish || publishing}
                    debugIdPrefix="subscription-spotlight.video-sound"
                  />
                  <div style={{ ...brandInnerCard('#F8FBFF'), display: 'grid', gap: 10 }}>
                    <label style={{ display: 'flex', gap: 9, alignItems: 'flex-start', fontWeight: 850, color: '#0B2D4A' }}>
                      <input
                        type="checkbox"
                        checked={naturalFinishEnabled}
                        onChange={(event) => { setNaturalFinishEnabled(event.target.checked); setFinishedVideoUrl(''); }}
                      />
                      Improve my video automatically
                    </label>
                    <div style={{ ...brandHelperText(), fontSize: 12 }}>
                      GSN improves clarity, reduces file size, and adds your shop name, public contact and logo. It does not change the product or certify its condition.
                    </div>
                    {naturalFinishEnabled ? (
                      <div style={{ display: 'flex', gap: 9, alignItems: 'center', flexWrap: 'wrap' }}>
                        <select
                          value={naturalFinishSeconds}
                          onChange={(event) => { setNaturalFinishSeconds(Number(event.target.value) === 5 ? 5 : 10); setFinishedVideoUrl(''); }}
                          style={{ ...inputStyle(), width: 'auto', minWidth: 150 }}
                        >
                          <option value={5}>5-second finish</option>
                          <option value={10}>10-second finish</option>
                        </select>
                        <SecondaryButton
                          type="button"
                          onClick={() => void prepareNaturalFinish()}
                          disabled={preparingFinish}
                          debugId="subscription-spotlight.video-finish"
                        >
                          {preparingFinish ? 'Preparing preview...' : finishedVideoUrl ? 'Prepare again' : 'Prepare video preview'}
                        </SecondaryButton>
                        {finishedVideoUrl ? <span style={brandBadge(true)}>Video preview ready</span> : null}
                      </div>
                    ) : null}
                  </div>
                </div>
              </details>
            ) : null}
            {mediaFeedback ? (
              <div
                data-subscription-spotlight-media-feedback={mediaFeedback.tone}
                style={noticeCard(mediaFeedback.tone)}
              >
                {mediaFeedback.text}
              </div>
            ) : null}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <span style={brandBadge(Boolean(imageFile))}>
                {labelWithIcon('image', imageFile ? 'Picture ready' : 'Add a picture')}
              </span>
              <span style={brandBadge(Boolean(videoFile))}>
                {labelWithIcon('video', videoFile ? 'Video ready' : 'Add a video')}
              </span>
              {(preparingImage || preparingVideo) ? (
                <span style={brandBadge(false)}>{labelWithIcon("refresh", "Preparing media")}</span>
              ) : null}
            </div>
          </div>
          <div style={{ ...brandInnerCard("linear-gradient(145deg, #071424 0%, #0D2640 48%, #173A5C 100%)"), border: "1px solid rgba(243,208,106,0.20)" }}>
            <div style={{ ...brandSectionLabel(), color: gmfnBrand.colors.gold }}>
              {labelWithIcon("eye", "Preview")}
            </div>
            <div style={{ marginTop: 12, borderRadius: 18, overflow: "hidden", minHeight: 220, background: "#061827" }}>
              {imagePreviewUrl || finishedVideoUrl || videoPreviewUrl ? (
                <SpotlightMediaFrame
                  imageUrl={resolveAssetSrc(imagePreviewUrl)}
                  videoUrl={resolveAssetSrc(finishedVideoUrl || videoPreviewUrl)}
                  videoPoster={resolveAssetSrc(imagePreviewUrl) || undefined}
                  alt="Subscription Spotlight preview"
                  frameStyle={{ width: "100%", minHeight: 220, height: 220, borderRadius: 18, border: "none" }}
                  mediaStyle={{ width: "100%", height: "100%", objectFit: "cover" }}
                  showVideoControls
                  showAudioUnlock={Boolean(finishedVideoUrl || videoPreviewUrl)}
                  audioUnlockLabel="Sound on"
                />
              ) : (
                <div style={{ height: 220, display: "grid", placeItems: "center", color: "#FFFFFF", fontWeight: 900, textAlign: "center", padding: 18 }}>
                  Preview appears here after media is selected.
                </div>
              )}
            </div>
            <div style={{ marginTop: 12, color: "#E8F1FA", fontSize: 13, lineHeight: 1.55, fontWeight: 760 }}>
              Paid spotlight uses the same media law as Free Spotlight and Vault: muted motion first, then a clear Sound on control for video.
            </div>
          </div>
        </div>
      </section>
      </PhonePaidPromotionStage>
    </div>
  );
}
