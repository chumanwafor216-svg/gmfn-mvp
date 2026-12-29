import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  PrimaryButton,
  SecondaryButton,
  StableButton,
  StableCtaLink,
  SubtleButton,
} from "../components/StableButton";
import PaymentProofSubmissionPanel from "../components/PaymentProofSubmissionPanel";
import SpotlightMediaFrame from "../components/SpotlightMediaFrame";
import UniversalShopSignboard from "../components/shop/UniversalShopSignboard";
import VideoSoundEditor from "../components/VideoSoundEditor";
import SocialTagShareButton from "../components/SocialTagShareButton";
import { GsnRealisticIcon } from "../components/GsnRealisticIcon";
import { GsnLegacyIcon, type GsnIconName } from "../components/GsnLegacyIcon";
import ShopVoiceNotePlayer from "../components/ShopVoiceNotePlayer";
import UnifiedVoiceTextComposer from "../components/UnifiedVoiceTextComposer";
import VaultOwnerContextPanel from "../components/VaultOwnerContextPanel";
import VaultPreviewHostingPanel, {
  type VaultPreviewRetentionDays,
} from "../components/VaultPreviewHostingPanel";
import {
  createVaultShopAccessLink,
  createPipelineCreditServiceQuote,
  extendVaultShopAccessLink,
  getAccessToken,
  getMarketplaceShopByGmfnId,
  getMe,
  getMyPipelineCreditServiceBalance,
  getMyIdentityRisk,
  getSelectedClanId,
  getVaultShopStatus,
  getPipelineCreditServiceCatalogue,
  listMyCommunityDomains,
  listVaultShopAccessLinks,
  revokeVaultShopAccessLink,
  safeCopy,
  spendPipelineCreditServiceQuote,
  uploadMarketplaceImageFile,
  uploadVaultWelcomeVoice,
  updateVaultWelcomeMessage,
  type VaultLinkItem,
  type VaultShopStatus,
  type MarketplaceVideoSoundOptions,
  type VaultPreviewLease,
} from "../lib/api";
import {
  communityDomainFeatureIsOff,
  communityDomainFeatureModeFromPayload,
  communityDomainFeatureOffMessage,
} from "../lib/communityDomainFeaturePolicy";
import {
  buildGsnPaymentInstructionPackage,
  buildGsnVaultInviteMessage,
} from "../lib/gsnSnapshotPaper";
import { publicFrontendUrl } from "../lib/publicLinks";
import {
  forgetShopProductMedia,
  rememberShopProductMedia,
} from "../lib/shopProductMediaCache";
import { structuredErrorMessage } from "../lib/structuredErrors";
import {
  SPOTLIGHT_MAX_IMAGE_BYTES,
  SPOTLIGHT_MAX_VIDEO_BYTES,
  SPOTLIGHT_PILOT_MAX_VIDEO_SECONDS,
  VAULT_VIDEO_QUALITY_GUIDANCE,
  SPOTLIGHT_VIDEO_QUALITY_GUIDANCE,
} from "../lib/spotlightPilot";
import {
  prepareSpotlightImageFile,
  prepareSpotlightVideoFile,
} from "../lib/spotlightMediaPrep";
import { revealElementWithoutJump } from "../lib/mobileRevealStability";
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

const API_JSON_TIMEOUT_MS = 30000;

function newVaultUploadIdentity(): string {
  return (
    globalThis.crypto?.randomUUID?.() ||
    `vault-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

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
          color: "#0B63D1",
          background: "rgba(255,255,255,0.96)",
          border: "1px solid rgba(13,95,168,0.14)",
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
  business_name?: string | null;
  name?: string | null;
  description?: string | null;
  image_url?: string | null;
  marketplace_name?: string | null;
  clan_name?: string | null;
  community_name?: string | null;
};

type ProductRecord = {
  id: number;
  shop_id: number;
  clan_id?: number;
  name?: string | null;
  description?: string | null;
  price?: string | null;
  currency?: string | null;
  pipeline_credit_price?: string | null;
  image_url?: string | null;
  video_url?: string | null;
  video_storage_ref?: string | null;
  visibility_mode?: string | null;
  vault_slot_number?: number | string | null;
  vault_block_id?: number | string | null;
  is_active?: boolean;
  created_at?: string | null;
};

type ExpectedPaymentRecord = {
  id?: number;
  expected_type?: string | null;
  amount?: string | null;
  currency?: string | null;
  due_at?: string | null;
  reference_display?: string | null;
  status?: string | null;
  confirmed_at?: string | null;
  matched_bank_event_id?: number | null;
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
  mobile_money_provider?: string | null;
  mobile_money_number?: string | null;
  country?: string | null;
  region_code?: string | null;
  payment_networks?: string[] | null;
  regional_requirements?: Record<string, string[]> | null;
  missing_field_text?: string | null;
  support_note?: string | null;
};

type VaultConfigRecord = {
  max_slots?: number | string | null;
  unit_price_gbp?: number | string | null;
  bundle_slot_count?: number | string | null;
  bundle_price_gbp?: number | string | null;
  payment_instruction_expiry_days?: number | string | null;
  vault_slot_duration_days?: number | string | null;
  default_link_expiry_hours?: number | string | null;
  payment_method?: string | null;
  payment_beneficiary_scope?: string | null;
  billing_cycle?: string | null;
};

type VaultPanelKey = "activation" | "payment" | "blocks" | "link" | "account" | "welcome" | "teaching";
type PipelineCreditQuote = {
  quote_key: string;
  service_code: string;
  service_version_id?: number | null;
  service_version?: number | null;
  commercial_status?: string | null;
  commercial_control_version?: number | null;
  spendable?: boolean;
  charge_mode?: "pilot_waived" | "credit_debit" | string | null;
  charged_credit_cost?: string | null;
  quantity: number;
  unit_credit_cost: string;
  total_credit_cost: string;
  balance: string;
  resulting_balance: string;
  has_sufficient_balance: boolean;
  expires_at?: string | null;
};

const VAULT_SLOT_LIMIT = 6;
const VAULT_RELEASED_PILOT_POSITIONS = 1;
const VAULT_CATEGORY_OPTIONS = [
  { slot: 1, label: "Production" },
  { slot: 2, label: "Technical Services" },
  { slot: 3, label: "Teaching & Education" },
  { slot: 4, label: "Business" },
  { slot: 5, label: "Skill Acquisition" },
  { slot: 6, label: "Demonstrations" },
] as const;
const VAULT_MAX_VIDEO_SOURCE_BYTES = 200 * 1024 * 1024;
const VAULT_MAX_VIDEO_OUTPUT_BYTES = 100 * 1024 * 1024;
const VAULT_MAX_VIDEO_SECONDS = 600;
const VAULT_PAYMENT_DUE_DAYS = 7;
const VAULT_LINK_DEFAULT_HOURS = 72;
const VAULT_SLOT_STORAGE_PREFIX = "gmfn.vaultControl.slotMap.v1";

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

function numberLike(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function formatMoney(amount: unknown, currency = "GBP"): string {
  const n = Number(amount);
  if (!Number.isFinite(n)) {
    const text = safeStr(amount);
    return text ? `${currency} ${text}` : "";
  }
  const hasPence = Math.abs(n % 1) > 0;
  return `${currency} ${n.toFixed(hasPence ? 2 : 0)}`;
}

function formatVideoDuration(seconds: unknown): string {
  const totalSeconds = Math.max(0, Math.round(Number(seconds) || 0));
  if (!totalSeconds) return "Not detected yet";
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const remainingSeconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${minutes}m ${remainingSeconds}s`;
  return `${minutes}m ${remainingSeconds}s`;
}

function safeDateTime(value: unknown): string {
  const raw = safeStr(value);
  if (!raw) return "";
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

function vaultSlotStorageKey(shopId: unknown): string {
  return `${VAULT_SLOT_STORAGE_PREFIX}.${safeStr(shopId) || "unknown"}`;
}

function readVaultSlotMap(shopId: unknown): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(vaultSlotStorageKey(shopId));
    const parsed = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== "object") return {};
    const next: Record<string, number> = {};
    Object.entries(parsed).forEach(([id, slot]) => {
      const safeId = safeStr(id);
      const safeSlot = Number(slot);
      if (safeId && Number.isInteger(safeSlot) && safeSlot >= 1 && safeSlot <= VAULT_SLOT_LIMIT) {
        next[safeId] = safeSlot;
      }
    });
    return next;
  } catch {
    return {};
  }
}

function writeVaultSlotMap(shopId: unknown, map: Record<string, number>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(vaultSlotStorageKey(shopId), JSON.stringify(map));
  } catch {
    // Slot memory is a frontend stabilizer only; backend data still saves without it.
  }
}

function productSortValue(item: ProductRecord): number {
  const created = Date.parse(safeStr(item.created_at));
  if (Number.isFinite(created)) return created;
  return Number(item.id || 0);
}

function orderedVaultProducts(items: ProductRecord[]): ProductRecord[] {
  return [...items].sort((a, b) => {
    const byCreated = productSortValue(a) - productSortValue(b);
    if (byCreated !== 0) return byCreated;
    return Number(a.id || 0) - Number(b.id || 0);
  });
}

function normalizeVaultSlotMap(
  shopId: unknown,
  items: ProductRecord[],
  slotCount: number
): Record<string, number> {
  const safeSlotCount = Math.min(VAULT_SLOT_LIMIT, Math.max(0, Number(slotCount || 0)));
  const liveIds = new Set(items.map((item) => safeStr(item.id)).filter(Boolean));
  const previous = readVaultSlotMap(shopId);
  const next: Record<string, number> = {};
  const used = new Set<number>();

  orderedVaultProducts(items).forEach((item) => {
    const id = safeStr(item.id);
    const slot = previous[id];
    if (!id || !liveIds.has(id)) return;
    if (slot >= 1 && slot <= safeSlotCount && !used.has(slot)) {
      next[id] = slot;
      used.add(slot);
    }
  });

  orderedVaultProducts(items).forEach((item) => {
    const id = safeStr(item.id);
    if (!id || next[id]) return;
    for (let slot = 1; slot <= safeSlotCount; slot += 1) {
      if (!used.has(slot)) {
        next[id] = slot;
        used.add(slot);
        break;
      }
    }
  });

  writeVaultSlotMap(shopId, next);
  return next;
}

function rememberVaultProductSlot(
  shopId: unknown,
  productId: unknown,
  slotNumber: number
): Record<string, number> {
  const id = safeStr(productId);
  const safeSlot = Math.min(VAULT_SLOT_LIMIT, Math.max(1, Number(slotNumber || 1)));
  const next = readVaultSlotMap(shopId);
  Object.keys(next).forEach((key) => {
    if (next[key] === safeSlot) delete next[key];
  });
  if (id) next[id] = safeSlot;
  writeVaultSlotMap(shopId, next);
  return next;
}

function forgetVaultProductSlot(shopId: unknown, productId: unknown): Record<string, number> {
  const id = safeStr(productId);
  const next = readVaultSlotMap(shopId);
  if (id) delete next[id];
  writeVaultSlotMap(shopId, next);
  return next;
}

function buildVaultSlots(
  items: ProductRecord[],
  slotCount: number,
  slotMap: Record<string, number>
): Array<ProductRecord | null> {
  const safeSlotCount = Math.min(VAULT_SLOT_LIMIT, Math.max(0, Number(slotCount || 0)));
  const next = Array.from({ length: safeSlotCount }, () => null as ProductRecord | null);
  const placed = new Set<string>();

  orderedVaultProducts(items).forEach((item) => {
    const id = safeStr(item.id);
    const slot = slotMap[id];
    if (!id || slot < 1 || slot > safeSlotCount || next[slot - 1]) return;
    next[slot - 1] = item;
    placed.add(id);
  });

  orderedVaultProducts(items).forEach((item) => {
    const id = safeStr(item.id);
    if (!id || placed.has(id)) return;
    const emptyIndex = next.findIndex((slot) => slot === null);
    if (emptyIndex >= 0) {
      next[emptyIndex] = item;
      placed.add(id);
    }
  });

  return next;
}

function productFromVaultBlock(block: any, fallback?: ProductRecord | null): ProductRecord | null {
  const src = block?.product && typeof block.product === "object" ? block.product : fallback || {};
  const id = Number(src?.id || block?.product_id || 0);
  const state = firstTruthy(block?.state).toLowerCase();
  const blockActive = state === "active";
  const hasRealProduct =
    Boolean(src?.id) &&
    Boolean(firstTruthy(src?.name, src?.description, src?.image_url, src?.video_url));
  if (!hasRealProduct) return null;
  if (!id) return null;
  return {
    ...src,
    id,
    shop_id: Number(src?.shop_id || block?.shop_id || 0),
    clan_id: Number(src?.clan_id || 0),
    visibility_mode: firstTruthy(src?.visibility_mode, "vault_private"),
    is_active: blockActive && src?.is_active !== false,
    vault_slot_number: Number(block?.slot_number || 0) || null,
    vault_block_id: Number(block?.id || 0) || null,
  };
}

function mergeVaultStatusProducts(
  baseProducts: ProductRecord[],
  status: VaultShopStatus | null
): ProductRecord[] {
  const byId = new Map<string, ProductRecord>();
  baseProducts.forEach((item) => {
    const id = safeStr(item?.id);
    if (id) byId.set(id, item);
  });
  rowsOf<any>(status?.blocks).forEach((block) => {
    const fallback = byId.get(safeStr(block?.product_id));
    const item = productFromVaultBlock(block, fallback);
    const id = safeStr(item?.id || block?.product_id);
    if (!item || !id) return;
    byId.set(id, {
      ...(byId.get(id) || {}),
      ...item,
      image_url: firstTruthy(item.image_url, byId.get(id)?.image_url),
      video_url: firstTruthy(item.video_url, byId.get(id)?.video_url),
    });
  });
  return Array.from(byId.values());
}

function buildBackendVaultSlots(
  status: VaultShopStatus | null,
  fallbackProducts: ProductRecord[] = []
): Array<ProductRecord | null> | null {
  const activeBlocks = rowsOf<any>(status?.blocks)
    .filter((block) => firstTruthy(block?.state).toLowerCase() === "active")
    .sort((a, b) => Number(a?.slot_number || 0) - Number(b?.slot_number || 0));
  if (activeBlocks.length <= 0) return null;
  const fallbackById = new Map<string, ProductRecord>();
  fallbackProducts.forEach((item) => {
    const id = safeStr(item?.id);
    if (id) fallbackById.set(id, item);
  });
  const next = Array.from({ length: VAULT_SLOT_LIMIT }, () => null as ProductRecord | null);
  const usedProductIds = new Set<string>();
  const usedSlotNumbers = new Set<number>();
  activeBlocks.forEach((block) => {
    const slotNumber = Number(block?.slot_number || 0);
    if (!Number.isFinite(slotNumber) || slotNumber < 1 || slotNumber > VAULT_SLOT_LIMIT) return;
    const item = productFromVaultBlock(block, fallbackById.get(safeStr(block?.product_id)));
    const productId = safeStr(item?.id);
    if (!item || !productId || usedProductIds.has(productId) || usedSlotNumbers.has(slotNumber)) return;
    next[slotNumber - 1] = item;
    usedProductIds.add(productId);
    usedSlotNumbers.add(slotNumber);
  });
  return next;
}

function paymentMeta(payment?: ExpectedPaymentRecord | null): any {
  const raw = payment?.meta ?? payment?.meta_json ?? {};
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }
  return raw && typeof raw === "object" ? raw : {};
}

function paymentQuantity(payment?: ExpectedPaymentRecord | null): number {
  const meta = paymentMeta(payment);
  return Math.max(
    0,
    numberLike(payment?.quantity_total ?? meta?.quantity_total ?? meta?.slots, 0)
  );
}

function settlementValue(settlement: SettlementRecord | null, key: keyof SettlementRecord): string {
  return firstTruthy(settlement?.[key]);
}

function settlementListValue(settlement: SettlementRecord | null, key: keyof SettlementRecord): string {
  const value = settlement?.[key];
  return Array.isArray(value) ? value.map((item) => safeStr(item)).filter(Boolean).join(", ") : "";
}

function paymentLine(label: string, value: unknown): string {
  const text = firstTruthy(value);
  return text ? `${label}: ${text}` : "";
}

function isConfirmedPayment(payment?: ExpectedPaymentRecord | null): boolean {
  const status = safeStr(payment?.status).toLowerCase();
  return Boolean(payment?.confirmed_at) || status === "confirmed" || status === "matched";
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
  if (
    value.startsWith("http://") ||
    value.startsWith("https://") ||
    value.startsWith("blob:")
  ) {
    return value;
  }
  if (value.startsWith("/")) return `${apiOrigin()}${value}`;
  return `${apiOrigin()}/${value.replace(/^\/+/, "")}`;
}

async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAccessToken();
  const headers = new Headers(init?.headers || {});
  if (!headers.has("Accept")) headers.set("Accept", "application/json");
  if (init?.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const root = apiBase();
  let cleanPath = path.startsWith("/") ? path : `/${path}`;
  if (root.endsWith("/api") && cleanPath.startsWith("/api/")) {
    cleanPath = cleanPath.slice(4);
  }
  const url = `${root}${cleanPath}`;
  const controller = new AbortController();
  const timer = globalThis.setTimeout(
    () => controller.abort(),
    API_JSON_TIMEOUT_MS
  );

  let res: Response;
  try {
    res = await fetch(url, {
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

function pageCard(bg?: string): React.CSSProperties {
  return {
    ...brandPageCard(bg),
    borderRadius: 24,
  };
}

function vaultPageShell(isCompact: boolean): React.CSSProperties {
  return {
    maxWidth: 1120,
    margin: "0 auto",
    display: "grid",
    gap: isCompact ? 12 : 16,
    padding: isCompact ? "0 0 36px" : "4px 0 42px",
    background:
      "radial-gradient(circle at 7% 0%, rgba(201,154,39,0.12), transparent 28%), radial-gradient(circle at 92% 6%, rgba(12,79,168,0.16), transparent 30%), linear-gradient(180deg, rgba(246,250,253,0.0), rgba(226,236,247,0.18))",
    borderRadius: 28,
  };
}

function vaultLightPanel(): React.CSSProperties {
  return {
    ...pageCard(
      "linear-gradient(145deg, rgba(255,255,255,0.998) 0%, rgba(244,249,253,0.992) 54%, rgba(232,241,249,0.985) 100%)"
    ),
    border: "1px solid rgba(23,58,92,0.16)",
    boxShadow:
      "0 22px 48px rgba(7,20,36,0.095), 0 5px 14px rgba(7,20,36,0.055), inset 0 3px 0 rgba(201,154,39,0.18), inset 0 1px 0 rgba(255,255,255,0.92)",
  };
}

function vaultHeroBadge(primary = false): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 34,
    borderRadius: 999,
    padding: "7px 12px",
    border: primary
      ? "1px solid rgba(243,208,106,0.56)"
      : "1px solid rgba(226,236,247,0.18)",
    background: primary
      ? "linear-gradient(180deg, rgba(243,208,106,0.22), rgba(201,154,39,0.11))"
      : "linear-gradient(180deg, rgba(255,255,255,0.13), rgba(255,255,255,0.055))",
    color: primary ? "#FFE69A" : "#F4F8FC",
    fontSize: 12,
    fontWeight: 950,
    lineHeight: 1.15,
    boxShadow: primary
      ? "0 10px 22px rgba(0,0,0,0.18), inset 0 1px 0 rgba(255,255,255,0.12)"
      : "inset 0 1px 0 rgba(255,255,255,0.10)",
  };
}

function vaultGlassFrame(): React.CSSProperties {
  return {
    minHeight: 236,
    borderRadius: 24,
    overflow: "hidden",
    background:
      "linear-gradient(145deg, rgba(43,76,112,0.80) 0%, rgba(13,32,56,0.97) 56%, rgba(5,17,31,0.99) 100%)",
    border: "1px solid rgba(243,208,106,0.30)",
    position: "relative",
    display: "grid",
    placeItems: "center",
    padding: 20,
    boxSizing: "border-box",
    boxShadow:
      "inset 0 1px 0 rgba(255,255,255,0.10), inset 0 -18px 34px rgba(0,0,0,0.26), 0 20px 42px rgba(0,0,0,0.24)",
  };
}

function vaultDisciplineCard(): React.CSSProperties {
  return {
    borderRadius: 18,
    border: "1px solid rgba(201,154,39,0.26)",
    background:
      "linear-gradient(180deg, rgba(255,249,232,0.98) 0%, rgba(255,253,245,0.96) 100%)",
    color: gmfnBrand.colors.ink,
    padding: 14,
    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.86)",
  };
}

function innerCard(bg?: string): React.CSSProperties {
  return brandInnerCard(bg);
}

function sectionLabel(): React.CSSProperties {
  return brandSectionLabel();
}

function helperText(): React.CSSProperties {
  return brandHelperText();
}

function badge(primary = false): React.CSSProperties {
  return brandBadge(primary);
}

function stepBadge(): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 28,
    height: 28,
    borderRadius: 999,
    background: "linear-gradient(180deg, #0C4FA8 0%, #0A63C8 100%)",
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: 950,
    flex: "0 0 auto",
    boxShadow: "0 8px 16px rgba(12,79,168,0.22)",
  };
}

function stepTitle(): React.CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    gap: 10,
    color: gmfnBrand.colors.accent,
    fontSize: 15,
    fontWeight: 950,
    letterSpacing: 0.35,
    textTransform: "uppercase",
  };
}

function inputStyle(): React.CSSProperties {
  return {
    width: "100%",
    minHeight: 48,
    borderRadius: 14,
    border: `1px solid ${gmfnBrand.colors.lineStrong}`,
    background: "#FFFFFF",
    color: gmfnBrand.colors.ink,
    padding: "10px 12px",
    boxSizing: "border-box",
    fontSize: 15,
    fontWeight: 800,
  };
}

function textAreaStyle(): React.CSSProperties {
  return {
    ...inputStyle(),
    minHeight: 104,
    resize: "vertical",
    lineHeight: 1.55,
  };
}

function fieldLabelStyle(): React.CSSProperties {
  return {
    display: "grid",
    gap: 6,
    color: gmfnBrand.colors.inkSoft,
    fontSize: 13,
    fontWeight: 900,
  };
}


function actionGrid(isCompact: boolean, min = 150): React.CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: isCompact ? "1fr" : `repeat(auto-fit, minmax(${min}px, 1fr))`,
    gap: 10,
  };
}

function paymentInstructionRowStyle(isCompact: boolean): React.CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: isCompact
      ? "minmax(0, 1fr)"
      : "minmax(120px, 0.42fr) minmax(0, 0.58fr)",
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

function slotChoiceButton(selected: boolean, compact = false): React.CSSProperties {
  return {
    ...brandActionButton(selected ? "primary" : "secondary"),
    minHeight: compact ? 52 : 68,
    width: "100%",
    borderRadius: compact ? 14 : 18,
    display: "grid",
    alignContent: "center",
    justifyItems: "center",
    gap: 3,
    padding: compact ? "8px 6px" : "12px 8px",
    position: "relative",
    zIndex: 2,
    touchAction: "manipulation",
  };
}

function noticeCard(tone: NoticeTone): React.CSSProperties {
  return {
    ...pageCard(
      tone === "error"
        ? "#FEF2F2"
        : tone === "success"
          ? "#F0FDF4"
          : "#F8FBFF"
    ),
    padding: 14,
    color:
      tone === "error"
        ? "#991B1B"
        : tone === "success"
          ? "#166534"
          : gmfnBrand.colors.inkSoft,
  };
}

function vaultDefaultExpiry(hours = VAULT_LINK_DEFAULT_HOURS): string {
  const next = new Date();
  next.setHours(next.getHours() + Math.max(1, Number(hours || VAULT_LINK_DEFAULT_HOURS)));
  return next.toISOString();
}

function vaultLinkUrl(link: VaultLinkItem | null | undefined): string {
  const raw = firstTruthy(
    link?.access_url,
    (link as any)?.frontend_hint_path,
    (link as any)?.api_view_url,
    link?.token ? `/vault/${encodeURIComponent(String(link.token))}` : ""
  );
  return raw ? publicFrontendUrl(raw) : "";
}

function vaultLinkStatus(link: VaultLinkItem | null | undefined): string {
  return firstTruthy(link?.status, "active").toLowerCase();
}

function isUsableVaultLink(link: VaultLinkItem | null | undefined): boolean {
  return Boolean(link) && vaultLinkStatus(link) === "active";
}

function vaultLinkMatchesProduct(link: VaultLinkItem, product: ProductRecord | null | undefined): boolean {
  if (!product) return false;
  const productId = firstTruthy(link.product_id);
  const blockId = firstTruthy((link as any).block_id);
  return Boolean(
    (productId && safeStr(product.id) === productId) ||
    (blockId && safeStr(product.vault_block_id) === blockId)
  );
}

export default function VaultControlPage() {
  const selectedClanId = Number(getSelectedClanId() || 0);
  const [isCompact, setIsCompact] = useState(() =>
    typeof window === "undefined" ? false : window.innerWidth <= 860
  );
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ tone: NoticeTone; text: string } | null>(null);
  const [me, setMe] = useState<any>(null);
  const [shop, setShop] = useState<ShopRecord | null>(null);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [vaultLinks, setVaultLinks] = useState<VaultLinkItem[]>([]);
  const [expectedPayments, setExpectedPayments] = useState<ExpectedPaymentRecord[]>([]);
  const [communityDomainPolicyPayload, setCommunityDomainPolicyPayload] =
    useState<any>(null);
  const [vaultInstruction, setVaultInstruction] = useState<ExpectedPaymentRecord | null>(null);
  const [vaultSettlement, setVaultSettlement] = useState<SettlementRecord | null>(null);
  const [vaultConfig, setVaultConfig] = useState<VaultConfigRecord | null>(null);
  const [vaultStatus, setVaultStatus] = useState<VaultShopStatus | null>(null);
  const [pipelineCreditCatalogue, setPipelineCreditCatalogue] = useState<any>(null);
  const [pipelineCreditBalance, setPipelineCreditBalance] = useState<any>(null);
  const [vaultCreditQuote, setVaultCreditQuote] = useState<PipelineCreditQuote | null>(null);
  const [vaultCreditQuoteAgreed, setVaultCreditQuoteAgreed] = useState(false);
  const [vaultSlotMap, setVaultSlotMap] = useState<Record<string, number>>({});
  const [identityBlocked, setIdentityBlocked] = useState(false);
  const [creatingPayment, setCreatingPayment] = useState(false);
  const [spendingPipelineCredits, setSpendingPipelineCredits] = useState(false);
  const [creatingLink, setCreatingLink] = useState(false);
  const [busyLinkId, setBusyLinkId] = useState<string>("");
  const [paymentSlots, setPaymentSlots] = useState(1);
  const [selectedSlot, setSelectedSlot] = useState(1);
  const [vaultWizardStep, setVaultWizardStep] = useState<1 | 2>(1);
  const [vaultRetentionDays, setVaultRetentionDays] = useState<VaultPreviewRetentionDays>(7);
  const [vaultAutoRenewEnabled, setVaultAutoRenewEnabled] = useState(false);
  const [openVaultPanels, setOpenVaultPanels] = useState<Record<VaultPanelKey, boolean>>({
    activation: true,
    payment: false,
    blocks: false,
    link: false,
    account: false,
    welcome: false,
    teaching: false,
  });
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [productName, setProductName] = useState("");
  const [productDescription, setProductDescription] = useState("");
  const [productPrice, setProductPrice] = useState("");
  const [productCurrency, setProductCurrency] = useState("NGN");
  const [pipelineCreditPrice, setPipelineCreditPrice] = useState("");
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [videoUrlInput, setVideoUrlInput] = useState("");
  const [selectedImageFile, setSelectedImageFile] = useState<File | null>(null);
  const [selectedVideoFile, setSelectedVideoFile] = useState<File | null>(null);
  const [vaultVoiceFile, setVaultVoiceFile] = useState<File | null>(null);
  const [vaultVoiceRecording, setVaultVoiceRecording] = useState(false);
  const [savingVaultVoice, setSavingVaultVoice] = useState(false);
  const [vaultWelcomeMessage, setVaultWelcomeMessage] = useState("");
  const [savingVaultWelcomeMessage, setSavingVaultWelcomeMessage] = useState(false);
  const [videoSound, setVideoSound] = useState<MarketplaceVideoSoundOptions | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState("");
  const [videoPreviewUrl, setVideoPreviewUrl] = useState("");
  const [originalVideoDurationSeconds, setOriginalVideoDurationSeconds] = useState<number | null>(null);
  const [preparingImage, setPreparingImage] = useState(false);
  const [preparingVideo, setPreparingVideo] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [formNotice, setFormNotice] = useState<{ tone: NoticeTone; text: string } | null>(null);
  const mountedRef = useRef(false);
  const loadSeqRef = useRef(0);
  const imagePrepJobRef = useRef(0);
  const videoPrepJobRef = useRef(0);
  const vaultLessonScopeRef = useRef("");
  const vaultUploadOperationIdRef = useRef("");
  const initialPhoneGuidanceAppliedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      loadSeqRef.current += 1;
      imagePrepJobRef.current += 1;
      videoPrepJobRef.current += 1;
    };
  }, []);

  useEffect(() => {
    function onResize() {
      setIsCompact(window.innerWidth <= 860);
    }
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function showNotice(tone: NoticeTone, text: string) {
    setNotice({ tone, text });
  }

  const vaultFeatureCommunityId = Number(shop?.clan_id || selectedClanId || 0);
  const vaultDomainFeatureMatch = useMemo(
    () =>
      communityDomainFeatureModeFromPayload(
        communityDomainPolicyPayload,
        vaultFeatureCommunityId,
        "vault"
      ),
    [communityDomainPolicyPayload, vaultFeatureCommunityId]
  );
  const vaultFeatureOff = communityDomainFeatureIsOff(vaultDomainFeatureMatch);
  const vaultFeatureOffText = communityDomainFeatureOffMessage(
    "Private Vault",
    vaultDomainFeatureMatch?.domainName || "this Community Domain"
  );

  useEffect(() => {
    let alive = true;
    if (!vaultFeatureCommunityId) {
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
  }, [vaultFeatureCommunityId]);

  function canApplyLoad(seq: number): boolean {
    return mountedRef.current && loadSeqRef.current === seq;
  }

  const loadPage = useCallback(async () => {
    const loadSeq = loadSeqRef.current + 1;
    loadSeqRef.current = loadSeq;
    setLoading(true);
    setShop(null);
    setProducts([]);
    setVaultLinks([]);
    setExpectedPayments([]);
    setVaultStatus(null);
    setPipelineCreditCatalogue(null);
    setPipelineCreditBalance(null);
    try {
      const [meRes, riskRes, instructionConfigRes, creditCatalogueRes, creditBalanceRes] = await Promise.all([
        getMe().catch(() => null),
        getMyIdentityRisk().catch(() => null),
        apiJson<any>("/payment-instructions/my").catch(() => null),
        getPipelineCreditServiceCatalogue({ region_code: "global", currency: "GBP" }).catch(() => null),
        getMyPipelineCreditServiceBalance("global").catch(() => null),
      ]);
      if (!canApplyLoad(loadSeq)) return;
      setMe(meRes || null);
      setVaultSettlement((instructionConfigRes?.settlement || null) as SettlementRecord | null);
      setVaultConfig((instructionConfigRes?.vault_config || null) as VaultConfigRecord | null);
      setPipelineCreditCatalogue(creditCatalogueRes || null);
      setPipelineCreditBalance(creditBalanceRes || null);
      const continuity = (riskRes as any)?.continuity || {};
      const status = safeStr(continuity?.status).toLowerCase();
      setIdentityBlocked(status === "reverify_required" || status === "protected_lock");

      const gmfnId = firstTruthy(meRes?.gmfn_id);
      if (!gmfnId) {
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
        return;
      }

      const clanId = Number(shopItem.clan_id || shopRes?.clan_id || selectedClanId || 0);
      const expectedPath =
        `/bank/expected?clan_id=${clanId}&limit=100` +
        (Number(meRes?.id || 0) > 0 ? `&user_id=${Number(meRes.id)}` : "");

      const [productsRes, linksRes, expectedRes, vaultStatusRes] = await Promise.all([
        apiJson<any>(
          `/marketplace/products?clan_id=${clanId}&shop_id=${shopItem.id}&include_private_manage=true&only_active=false&limit=200`
        ).catch(() => ({ items: [] })),
        listVaultShopAccessLinks(shopItem.id).catch(() => []),
        apiJson<any>(expectedPath).catch(() => []),
        getVaultShopStatus(shopItem.id).catch(() => null),
      ]);

      if (!canApplyLoad(loadSeq)) return;
      setVaultStatus(vaultStatusRes || null);
      setVaultWelcomeMessage(firstTruthy(vaultStatusRes?.vault_welcome_message));
      setProducts(mergeVaultStatusProducts(rowsOf<ProductRecord>(productsRes), vaultStatusRes || null));
      setVaultLinks(Array.isArray(linksRes) ? linksRes : []);
      setExpectedPayments(rowsOf<ExpectedPaymentRecord>(expectedRes));
    } finally {
      if (canApplyLoad(loadSeq)) setLoading(false);
    }
  }, [selectedClanId]);

  useEffect(() => {
    void loadPage();
  }, [loadPage]);

  const activeBackendVaultProductIds = useMemo(() => {
    const ids = new Set<string>();
    rowsOf<any>(vaultStatus?.blocks).forEach((block) => {
      if (firstTruthy(block?.state).toLowerCase() !== "active") return;
      const id = firstTruthy(block?.product?.id, block?.product_id);
      if (id) ids.add(id);
    });
    return ids;
  }, [vaultStatus]);

  const vaultProducts = useMemo(
    () =>
      products.filter(
        (item) =>
          firstTruthy(item.visibility_mode, "community_visible") === "vault_private" &&
          item.is_active !== false &&
          (!vaultStatus || activeBackendVaultProductIds.has(safeStr(item.id)))
      ),
    [activeBackendVaultProductIds, products, vaultStatus]
  );

  const vaultPayments = useMemo(
    () =>
      expectedPayments.filter(
        (item) => firstTruthy(item.expected_type).toLowerCase() === "vault_subscription"
      ),
    [expectedPayments]
  );
  const vaultPilotMode =
    firstTruthy(pipelineCreditCatalogue?.commercial_control?.lifecycle_status, "research").toLowerCase() === "pilot" ||
    vaultStatus?.pilot_enabled === true;

  const activeVaultSlotNumbers = useMemo(() => {
    const activeSlots = new Set<number>();
    if (vaultStatus) {
      const blocks = Array.isArray(vaultStatus.blocks) ? vaultStatus.blocks : null;
      if (blocks) {
        blocks.forEach((block) => {
          const slotNumber = Number(block?.slot_number || 0);
          if (
            firstTruthy(block?.state).toLowerCase() === "active" &&
            Number.isInteger(slotNumber) &&
            slotNumber >= 1 &&
            slotNumber <= VAULT_SLOT_LIMIT
          ) {
            activeSlots.add(slotNumber);
          }
        });
        if (activeSlots.size > 0) return activeSlots;
      }
      const backendSlots = Math.min(
        VAULT_SLOT_LIMIT,
        Math.max(0, Number(vaultStatus.active_paid_slots || 0))
      );
      for (let slotNumber = 1; slotNumber <= backendSlots; slotNumber += 1) {
        activeSlots.add(slotNumber);
      }
      return activeSlots;
    }
    const confirmedSlots = vaultPayments
      .filter(isConfirmedPayment)
      .reduce((total, item) => total + paymentQuantity(item), 0);
    const fallbackSlots = Math.min(VAULT_SLOT_LIMIT, confirmedSlots);
    for (let slotNumber = 1; slotNumber <= fallbackSlots; slotNumber += 1) {
      activeSlots.add(slotNumber);
    }
    return activeSlots;
  }, [vaultPayments, vaultStatus]);
  const confirmedVaultSlots = activeVaultSlotNumbers.size;
  const maxVaultActivationSlots = vaultPilotMode
    ? VAULT_RELEASED_PILOT_POSITIONS
    : VAULT_SLOT_LIMIT;
  const availableVaultSlots = Math.max(0, maxVaultActivationSlots - confirmedVaultSlots);

  const latestVaultPayment = vaultPayments[0] || null;
  useEffect(() => {
    if (!shop?.id || confirmedVaultSlots <= 0) {
      setVaultSlotMap({});
      return;
    }

    setVaultSlotMap(normalizeVaultSlotMap(shop.id, vaultProducts, confirmedVaultSlots));
  }, [shop?.id, vaultProducts, confirmedVaultSlots]);

  const slots = useMemo(() => {
    const backendSlots = buildBackendVaultSlots(vaultStatus, vaultProducts);
    if (backendSlots) return backendSlots;
    return buildVaultSlots(vaultProducts, confirmedVaultSlots, vaultSlotMap);
  }, [confirmedVaultSlots, vaultProducts, vaultSlotMap, vaultStatus]);
  const vaultInnerSlots = useMemo(
    () => Array.from({ length: VAULT_SLOT_LIMIT }, (_, index) => slots[index] || null),
    [slots]
  );
  useEffect(() => {
    if (selectedSlot > VAULT_SLOT_LIMIT) {
      setSelectedSlot(1);
    }
  }, [selectedSlot]);
  useEffect(() => {
    if (availableVaultSlots > 0 && paymentSlots > availableVaultSlots) {
      setPaymentSlots(availableVaultSlots);
      setVaultCreditQuote(null);
      setVaultCreditQuoteAgreed(false);
    }
  }, [availableVaultSlots, paymentSlots]);
  const selectedSeatIsActive = activeVaultSlotNumbers.has(selectedSlot);
  const selectedProduct = vaultInnerSlots[selectedSlot - 1] || null;
  const selectedBlockLinks = selectedProduct
    ? vaultLinks.filter((link) => vaultLinkMatchesProduct(link, selectedProduct))
    : [];
  const selectedBlockPrimaryLink =
    selectedBlockLinks.find((link) => isUsableVaultLink(link)) || selectedBlockLinks[0] || null;
  const activeVaultContextToken = useMemo(
    () => selectedBlockPrimaryLink?.token ? String(selectedBlockPrimaryLink.token) : null,
    [selectedBlockPrimaryLink]
  );
  const selectedBlockLinkUrl = vaultLinkUrl(selectedBlockPrimaryLink);
  const selectedBlockLinkStatus = selectedBlockPrimaryLink
    ? firstTruthy(selectedBlockPrimaryLink.status, "active")
    : "No link";
  const selectedBlockLinkedAt = firstTruthy(selectedBlockPrimaryLink?.created_at);
  const selectedBlockLinkExpiresAt = firstTruthy(selectedBlockPrimaryLink?.expires_at);
  const businessName = firstTruthy(shop?.business_name, shop?.name, me?.business_name);
  const personalName = firstTruthy(me?.display_name, me?.name);
  const shopName = firstTruthy(businessName, personalName, me?.gmfn_id, "Your shop");
  function buildVaultInvitePackage(
    linkUrl: string,
    link: VaultLinkItem | null | undefined
  ): string {
    const linkedProductId = firstTruthy(link?.product_id);
    const linkedBlockId = firstTruthy(link?.block_id);
    const linkedProduct =
      vaultProducts.find((item) => linkedProductId && firstTruthy(item.id) === linkedProductId) ||
      vaultProducts.find((item) => linkedBlockId && firstTruthy(item.vault_block_id) === linkedBlockId) ||
      selectedProduct;
    const linkLabel = firstTruthy(link?.id) ? `Vault link #${firstTruthy(link?.id)}` : `Vault position #${selectedSlot}`;

    return buildGsnVaultInviteMessage({
      shopName,
      gsnId: firstTruthy(me?.gmfn_id, shop?.gmfn_id),
      blockLabel: linkLabel,
      blockName: firstTruthy(linkedProduct?.name, linkedProduct?.description, `Vault position #${selectedSlot}`),
      vaultLink: linkUrl,
    });
  }
  function buildVaultSocialShareTarget() {
    const blockLabel = `Vault position #${selectedSlot}`;
    const blockName = firstTruthy(selectedProduct?.name, blockLabel);
    return {
      title: `${blockLabel} - ${blockName}`,
      message: selectedBlockLinkUrl
        ? buildVaultInvitePackage(selectedBlockLinkUrl, selectedBlockPrimaryLink)
        : "",
      url: selectedBlockLinkUrl,
    };
  }
  const vaultCreditService = rowsOf<any>(pipelineCreditCatalogue?.services).find(
    (item) => firstTruthy(item?.service_code).toLowerCase() === "vault.slot"
  );
  const pipelineCommercialControl = pipelineCreditCatalogue?.commercial_control || {};
  const pipelineCommercialStatus = firstTruthy(
    pipelineCommercialControl?.lifecycle_status,
    "research"
  ).toLowerCase();
  const vaultPilotEnabled = vaultStatus?.pilot_enabled === true;
  const pipelineQuotesEnabled = pipelineCommercialControl?.quotes_enabled === true || vaultPilotEnabled;
  const pipelineSpendsEnabled = pipelineCommercialControl?.spends_enabled === true || vaultPilotEnabled;
  const pipelineDebitsEnabled = pipelineCommercialControl?.debits_enabled === true;
  const vaultPilotAvailable = vaultStatus?.pilot_available === true;
  const vaultCreditPriceConfigured = Boolean(vaultCreditService?.configured);
  const vaultPilotReady = vaultPilotAvailable && vaultCreditPriceConfigured;
  const pipelinePilotWaived = vaultPilotMode || vaultPilotEnabled;
  const pipelineCommercialGuidance = pipelinePilotWaived
    ? "Vault pilot: 30 days, one released video position, and no Pipeline Credits will be taken."
    : vaultPilotAvailable
      ? "Your shop is approved for the Vault pilot; operator price configuration is still required before activation."
    : pipelineCommercialStatus === "shadow"
      ? "Vault activation is not open while pricing is being tested."
      : pipelineCommercialStatus === "enforced"
        ? "Review the exact Pipeline Credit cost before activation."
        : "Vault activation is currently paused.";
  const vaultUnitCreditCost = Number(vaultCreditService?.credit_cost || 0);
  const customerPipelineCreditBalance = firstTruthy(
    pipelineCreditBalance?.account?.balance,
    "0.00"
  );
  const activeVaultPayment = vaultInstruction || latestVaultPayment;
  const selectedBlockHasUsableLink = isUsableVaultLink(selectedBlockPrimaryLink);
  const vaultGuidedPanel: VaultPanelKey = confirmedVaultSlots > 0
    ? selectedProduct
      ? "link"
      : "blocks"
    : vaultCreditQuote
      ? "payment"
      : "activation";
  const vaultNextStepTitle = vaultGuidedPanel === "activation"
    ? pipelinePilotWaived ? "Start your free Vault lesson" : "Activate Vault hosting"
    : vaultGuidedPanel === "payment"
      ? "Confirm the Pipeline Credit use"
      : vaultGuidedPanel === "blocks"
        ? "Add your Vault lesson"
        : selectedBlockHasUsableLink
          ? "Share or manage your private link"
          : "Create the private link";
  const vaultNextStepDetail = vaultGuidedPanel === "activation"
    ? pipelinePilotWaived
      ? "Open the released pilot position. Continue free, then add your offer."
      : "Open the released pilot position, then review the exact credit cost."
    : vaultGuidedPanel === "payment"
      ? "Review the exact debit and balance, agree, then let GSN unlock the pilot position."
      : vaultGuidedPanel === "blocks"
        ? "Choose an available position and add the lesson visitors should see."
        : selectedBlockHasUsableLink
          ? "Copy, share, open, extend or revoke the link for the selected offer."
          : "Create one controlled link for the selected offer before sharing it.";

  useEffect(() => {
    if (!isCompact || loading || initialPhoneGuidanceAppliedRef.current) return;
    initialPhoneGuidanceAppliedRef.current = true;
    setOpenVaultPanels({
      activation: vaultGuidedPanel === "activation",
      payment: vaultGuidedPanel === "payment",
      blocks: vaultGuidedPanel === "blocks",
      link: vaultGuidedPanel === "link",
      account: false,
      welcome: false,
      teaching: false,
    });
  }, [isCompact, loading, vaultGuidedPanel]);
  const vaultPaymentDueDays = Math.max(
    1,
    Number(vaultConfig?.payment_instruction_expiry_days || VAULT_PAYMENT_DUE_DAYS)
  );
  const vaultLinkDefaultHours = Math.max(
    1,
    Number(vaultConfig?.default_link_expiry_hours || VAULT_LINK_DEFAULT_HOURS)
  );
  const activeVaultPaymentReference = firstTruthy(
    activeVaultPayment?.reference_display,
    (activeVaultPayment as any)?.reference
  );
  const activeVaultPaymentAmount = firstTruthy(activeVaultPayment?.amount);
  const activeVaultPaymentCurrency = firstTruthy(activeVaultPayment?.currency, "GBP");
  const activeVaultPaymentDueAt = firstTruthy(activeVaultPayment?.due_at);
  const selectedVaultSlotCount = Math.min(
    maxVaultActivationSlots,
    Math.max(1, Number(paymentSlots || 1))
  );
  const selectedVaultCreditCost = vaultCreditPriceConfigured
    ? (vaultUnitCreditCost * selectedVaultSlotCount).toFixed(2)
    : "";
  const selectedVaultPaymentLabel = selectedVaultCreditCost
    ? `${selectedVaultCreditCost} Pipeline Credits`
    : "Pipeline Credit price not configured";
  const selectedVaultBundleText =
    vaultCreditPriceConfigured
      ? `The active operator version charges ${Number(vaultUnitCreditCost).toFixed(2)} Pipeline Credits for the released Vault position for ${Number(vaultCreditService?.duration_days || 30)} days.`
      : "The GSN operator has left this price vacant. Vault cannot take credits until a version is configured in Command Centre.";
  const settlementMissingText = settlementValue(vaultSettlement, "missing_field_text") || "Payment setup is not ready for this region yet.";
  const vaultPaymentRegionCode = settlementValue(vaultSettlement, "region_code").toLowerCase();
  const vaultPaymentCountryCode = settlementValue(vaultSettlement, "country").toUpperCase();
  const vaultPaymentUsesUkSortCode =
    vaultPaymentRegionCode === "uk" || ["GB", "UK", "IM", "JE", "GG"].includes(vaultPaymentCountryCode);
  const vaultPaymentUsesUsRouting =
    vaultPaymentRegionCode === "united_states" || ["US", "USA"].includes(vaultPaymentCountryCode);
  const vaultPaymentUsesIban =
    vaultPaymentRegionCode === "europe_mena" ||
    ["AE", "BH", "DE", "EG", "ES", "FR", "GB", "IE", "IT", "NL", "QA", "SA", "TR", "UK"].includes(vaultPaymentCountryCode) ||
    Boolean(settlementValue(vaultSettlement, "iban"));
  const vaultPaymentUsesAfricaLocalCode =
    vaultPaymentRegionCode === "africa" ||
    ["GH", "KE", "NG", "RW", "UG", "ZA"].includes(vaultPaymentCountryCode) ||
    Boolean(firstTruthy(
      settlementValue(vaultSettlement, "bank_code"),
      settlementValue(vaultSettlement, "branch_code"),
      settlementValue(vaultSettlement, "mobile_money_number")
    ));
  const vaultPaymentUsesAsiaLocalCode =
    vaultPaymentRegionCode === "asia" ||
    ["BD", "CN", "HK", "ID", "IN", "JP", "MY", "PH", "PK", "SG", "TH", "VN"].includes(vaultPaymentCountryCode) ||
    Boolean(firstTruthy(
      settlementValue(vaultSettlement, "ifsc_code"),
      settlementValue(vaultSettlement, "bank_code"),
      settlementValue(vaultSettlement, "branch_code")
    ));
  const vaultPaymentRegionLabel = firstTruthy(
    settlementValue(vaultSettlement, "region_code").replace(/_/g, " "),
    settlementValue(vaultSettlement, "country")
  );
  const vaultPaymentAfricaIdentifier = firstTruthy(
    settlementValue(vaultSettlement, "bank_code"),
    settlementValue(vaultSettlement, "branch_code"),
    settlementValue(vaultSettlement, "mobile_money_number")
  );
  const vaultPaymentAsiaIdentifier = firstTruthy(
    settlementValue(vaultSettlement, "ifsc_code"),
    settlementValue(vaultSettlement, "bank_code"),
    settlementValue(vaultSettlement, "branch_code"),
    settlementValue(vaultSettlement, "swift_bic")
  );
  const vaultPaymentSortOrBankCode = firstTruthy(
    settlementValue(vaultSettlement, "sort_code"),
    settlementValue(vaultSettlement, "bank_code"),
    settlementValue(vaultSettlement, "branch_code"),
    settlementValue(vaultSettlement, "ifsc_code"),
    settlementValue(vaultSettlement, "mobile_money_number")
  );
  const vaultPaymentTransferLines = [
    paymentLine("Rail", settlementValue(vaultSettlement, "rail_name")),
    paymentLine("Payment networks", settlementListValue(vaultSettlement, "payment_networks")),
    paymentLine("Bank", settlementValue(vaultSettlement, "bank_name")),
    paymentLine("Account name", settlementValue(vaultSettlement, "account_name")),
    paymentLine("Account number", settlementValue(vaultSettlement, "account_number")),
    paymentLine("Country", settlementValue(vaultSettlement, "country")),
    paymentLine("Region profile", vaultPaymentRegionLabel),
    paymentLine("Sort code / bank code", vaultPaymentSortOrBankCode || settlementMissingText),
    vaultPaymentUsesUkSortCode ? paymentLine("UK sort code", settlementValue(vaultSettlement, "sort_code") || settlementMissingText) : "",
    vaultPaymentUsesUsRouting ? paymentLine("US routing number", settlementValue(vaultSettlement, "routing_number") || settlementMissingText) : "",
    paymentLine("ACH routing", settlementValue(vaultSettlement, "ach_routing_number")),
    paymentLine("Wire routing", settlementValue(vaultSettlement, "wire_routing_number")),
    vaultPaymentUsesIban ? paymentLine("IBAN", settlementValue(vaultSettlement, "iban") || settlementMissingText) : "",
    vaultPaymentUsesIban || settlementValue(vaultSettlement, "swift_bic")
      ? paymentLine("SWIFT/BIC", settlementValue(vaultSettlement, "swift_bic") || settlementMissingText)
      : "",
    vaultPaymentUsesAfricaLocalCode ? paymentLine("Africa bank/mobile code", vaultPaymentAfricaIdentifier || settlementMissingText) : "",
    vaultPaymentUsesAsiaLocalCode ? paymentLine("Asia local code", vaultPaymentAsiaIdentifier || settlementMissingText) : "",
    paymentLine("Branch name", settlementValue(vaultSettlement, "branch_name")),
    paymentLine("Amount", activeVaultPaymentAmount ? formatMoney(activeVaultPaymentAmount, activeVaultPaymentCurrency) : ""),
    paymentLine("Payment code", activeVaultPaymentReference),
    paymentLine("Expires", safeDateTime(activeVaultPaymentDueAt) || `${vaultPaymentDueDays} days after generation`),
  ].filter(Boolean);

  function toggleVaultPanel(panel: VaultPanelKey) {
    setOpenVaultPanels((prev) => ({ ...prev, [panel]: !prev[panel] }));
  }

  function vaultPhonePanelOrder(panel: VaultPanelKey): number | undefined {
    if (!isCompact) return undefined;
    const defaultOrder: Record<VaultPanelKey, number> = {
      activation: 2,
      payment: 3,
      blocks: 4,
      link: 5,
      account: 6,
      welcome: 7,
      teaching: 8,
    };
    const guidedOrder = panel === vaultGuidedPanel ? 1 : defaultOrder[panel];
    return editorOpen ? guidedOrder + 1 : guidedOrder;
  }

  function panelHeader(
    panel: VaultPanelKey,
    step: number,
    title: string,
    summary: string,
    dark = false
  ) {
    const open = openVaultPanels[panel];
    return (
      <StableButton
        kind="soft"
        onClick={() => toggleVaultPanel(panel)}
        aria-expanded={open}
        debugId={`vault-control.panel.${panel}.toggle`}
        style={{
          width: "100%",
          minHeight: 72,
          border: "none",
          background: "transparent",
          padding: 0,
          display: "grid",
          gridTemplateColumns: "minmax(0,1fr) auto",
          gap: 14,
          alignItems: "center",
          textAlign: "left",
          cursor: "pointer",
          boxSizing: "border-box",
        }}
      >
        <span style={{ minWidth: 0 }}>
          <span
            style={{
              ...stepTitle(),
              color: dark ? "#FFFFFF" : gmfnBrand.colors.accent,
            }}
          >
            {step > 0 ? <span style={stepBadge()}>{step}</span> : null}{title}
          </span>
          <span
            style={{
              display: "block",
              marginTop: 8,
              ...helperText(),
              color: dark ? "rgba(226,236,247,0.84)" : gmfnBrand.colors.muted,
              fontWeight: 800,
            }}
          >
            {summary}
          </span>
        </span>
        <span
          style={{
            ...brandActionButton("soft"),
            width: 116,
            minHeight: 44,
            padding: "10px 12px",
            ...(dark
              ? {
                  background:
                    "linear-gradient(180deg, rgba(255,255,255,0.16), rgba(255,255,255,0.07))",
                  border: "1px solid rgba(243,208,106,0.28)",
                  color: "#F8FBFF",
                }
              : {}),
          }}
        >
          {open ? "Collapse" : "Open"}
        </span>
      </StableButton>
    );
  }

  async function copyVaultPaymentInstruction() {
    if (vaultPaymentTransferLines.length > 0) {
      const text = buildGsnPaymentInstructionPackage({
        title: "GSN Private Vault Payment Instruction",
        purpose: "Pay for the selected private Vault slots with the exact generated payment code.",
        reference: activeVaultPaymentReference,
        memberName: firstTruthy(me?.display_name, me?.name, me?.email, "Shop owner"),
        gsnId: firstTruthy(me?.gmfn_id, shop?.gmfn_id),
        communityId: String(Number(shop?.clan_id || selectedClanId || 0) || ""),
        routeName: "Private Vault",
        amount: activeVaultPaymentAmount
          ? formatMoney(activeVaultPaymentAmount, activeVaultPaymentCurrency)
          : selectedVaultPaymentLabel,
        status: activeVaultPayment ? firstTruthy(activeVaultPayment.status, "Payment code ready") : "",
        dueAt: safeDateTime(activeVaultPaymentDueAt) || `${vaultPaymentDueDays} days after generation`,
        detailLines: [
          `Shop: ${shopName}`,
          `Selected slots: ${selectedVaultSlotCount}`,
          ...vaultPaymentTransferLines,
        ],
      });
      const copied = await safeCopy(text);
      showNotice(
        copied ? "success" : "error",
        copied
          ? "Vault bank transfer instruction copied."
          : "Clipboard copy was blocked. Use the payment details shown here."
      );
      return;
    }
    showNotice("info", "Copy is not available in this browser. Use the payment details shown here.");
  }

  function resetProductForm() {
    vaultLessonScopeRef.current = "";
    vaultUploadOperationIdRef.current = "";
    setEditingProductId(null);
    setProductName("");
    setProductDescription("");
    setProductPrice("");
    setProductCurrency("NGN");
    setPipelineCreditPrice("");
    setImageUrlInput("");
    setVideoUrlInput("");
    setSelectedImageFile(null);
    setSelectedVideoFile(null);
    setVideoSound(null);
    setOriginalVideoDurationSeconds(null);
    setImagePreviewUrl("");
    setVideoPreviewUrl("");
    setVaultRetentionDays(7);
    setVaultAutoRenewEnabled(false);
    setFormNotice(null);
    setVaultWizardStep(1);
  }

  function startAdd(slotNumber: number) {
    if (vaultFeatureOff) {
      showNotice("error", vaultFeatureOffText);
      return;
    }
    setSelectedSlot(slotNumber);
    resetProductForm();
    vaultLessonScopeRef.current = `draft:${newVaultUploadIdentity()}`;
    setVaultWizardStep(1);
    setEditorOpen(true);
  }

  function startEdit(item: ProductRecord, slotNumber: number) {
    if (vaultFeatureOff) {
      showNotice("error", vaultFeatureOffText);
      return;
    }
    setSelectedSlot(slotNumber);
    vaultLessonScopeRef.current = `product:${Number(item.id)}:slot:${Number(slotNumber)}`;
    vaultUploadOperationIdRef.current = "";
    setEditingProductId(Number(item.id));
    setProductName(firstTruthy(item.name));
    setProductDescription(firstTruthy(item.description));
    setProductPrice(firstTruthy(item.price));
    setProductCurrency(firstTruthy(item.currency, "NGN").toUpperCase());
    setPipelineCreditPrice(firstTruthy(item.pipeline_credit_price));
    setImageUrlInput(firstTruthy(item.image_url));
    setVideoUrlInput(firstTruthy(item.video_storage_ref, item.video_url));
    setImagePreviewUrl(firstTruthy(item.image_url));
    setVideoPreviewUrl(firstTruthy(item.video_url));
    setSelectedImageFile(null);
    setSelectedVideoFile(null);
    setVideoSound(null);
    setFormNotice(null);
    setVaultWizardStep(1);
    setEditorOpen(true);
  }

  function openLessonEditorForPosition(slotNumber: number = 1) {
    const safeSlotNumber = Math.min(
      VAULT_SLOT_LIMIT,
      Math.max(1, Number(slotNumber) || 1)
    );

    const existingLesson = vaultInnerSlots[safeSlotNumber - 1];
    if (existingLesson) {
      startEdit(existingLesson, safeSlotNumber);
    } else {
      startAdd(safeSlotNumber);
    }
  }

  function openVaultHubPanel(panel: VaultPanelKey) {
    setOpenVaultPanels((current) => isCompact
      ? Object.fromEntries(Object.keys(current).map((key) => [key, key === panel])) as Record<VaultPanelKey, boolean>
      : { ...current, [panel]: true });
    scrollVaultElement(`[data-vault-panel="${panel}"]`);
  }

  function scrollVaultElement(selector: string) {
    window.setTimeout(() => {
      const target = document.querySelector<HTMLElement>(selector);
      if (!target) return;

      revealElementWithoutJump(target, {
        surface: "vault-control",
        targetId: selector,
        reason: "section-reveal",
      });
    }, 0);
  }

  async function prepareImage(file: File | null) {
    imagePrepJobRef.current += 1;
    const job = imagePrepJobRef.current;
    setFormNotice(null);
    if (!file) {
      setSelectedImageFile(null);
      setImagePreviewUrl(firstTruthy(imageUrlInput));
      return;
    }
    vaultUploadOperationIdRef.current = newVaultUploadIdentity();
    try {
      setPreparingImage(true);
      const prepared = await prepareSpotlightImageFile(file, {
        maxBytes: SPOTLIGHT_MAX_IMAGE_BYTES,
      });
      if (imagePrepJobRef.current !== job) return;
      setSelectedImageFile(prepared.file);
      setImagePreviewUrl(URL.createObjectURL(prepared.file));
      setFormNotice({
        tone: "info",
        text:
          prepared.message ||
          `${safeStr(prepared.file.name) || "Selected picture"} is ready for Vault.`,
      });
    } catch (err: any) {
      if (imagePrepJobRef.current !== job) return;
      setSelectedImageFile(null);
      setFormNotice({
        tone: "error",
        text: safeStr(err?.message) || "This picture could not be prepared for Vault.",
      });
    } finally {
      if (imagePrepJobRef.current === job) setPreparingImage(false);
    }
  }

  async function prepareVideo(file: File | null) {
    setVideoSound(null);
    videoPrepJobRef.current += 1;
    const job = videoPrepJobRef.current;
    setFormNotice(null);
    if (!file) {
      setSelectedVideoFile(null);
      setVideoPreviewUrl(firstTruthy(videoUrlInput));
      setOriginalVideoDurationSeconds(null);
      return;
    }
    try {
      setPreparingVideo(true);
      const prepared = await prepareSpotlightVideoFile(file, {
        maxBytes: VAULT_MAX_VIDEO_OUTPUT_BYTES,
        maxSourceBytes: VAULT_MAX_VIDEO_SOURCE_BYTES,
        maxDurationSeconds: VAULT_MAX_VIDEO_SECONDS,
      });
      if (videoPrepJobRef.current !== job) return;
      setSelectedVideoFile(prepared.file);
      setOriginalVideoDurationSeconds(prepared.sourceDurationSeconds ?? prepared.durationSeconds ?? null);
      setVideoPreviewUrl(URL.createObjectURL(prepared.file));
      setFormNotice({
        tone: "info",
        text: prepared.message || `${safeStr(prepared.file.name) || "Selected video"} is ready for Vault.`,
      });
    } catch (err: any) {
      if (videoPrepJobRef.current !== job) return;
      setSelectedVideoFile(null);
      setOriginalVideoDurationSeconds(null);
      setFormNotice({
        tone: "error",
        text: safeStr(err?.message) || "This video could not be prepared for Vault.",
      });
    } finally {
      if (videoPrepJobRef.current === job) setPreparingVideo(false);
    }
  }

  async function completeVaultActivation(quote: PipelineCreditQuote, pilotWaived: boolean) {
    if (vaultFeatureOff) {
      showNotice("error", vaultFeatureOffText);
      return;
    }
    const firstNewSlot = Array.from(
      { length: maxVaultActivationSlots },
      (_, index) => index + 1
    ).find((slotNumber) => !activeVaultSlotNumbers.has(slotNumber)) || 1;
    setSpendingPipelineCredits(true);
    try {
      const result = await spendPipelineCreditServiceQuote({
        quote_key: quote.quote_key,
        idempotency_key: `vault-spend-${quote.quote_key}`,
      });
      if (!mountedRef.current) return;
      await loadPage();
      if (!mountedRef.current) return;
      setSelectedSlot(firstNewSlot);
      resetProductForm();
      setEditorOpen(true);
      setVaultCreditQuote(null);
      setVaultCreditQuoteAgreed(false);
      setOpenVaultPanels((prev) => ({
        ...prev,
        activation: false,
        payment: false,
        blocks: true,
      }));
      showNotice(
        "success",
        pilotWaived
          ? "Vault position ready. No Pipeline Credits were taken during pilot testing."
          : `${result?.spend?.total_credit_cost || "The quoted"} Pipeline Credits were used. Add your Vault lesson now.`
      );
    } catch (err: any) {
      if (!mountedRef.current) return;
      showNotice(
        "error",
        structuredErrorMessage(
          err,
          pilotWaived
            ? "The free pilot space could not be opened."
            : "The Pipeline Credit debit could not be completed."
        )
      );
    } finally {
      if (mountedRef.current) setSpendingPipelineCredits(false);
    }
  }

  async function requestVaultCreditQuote(quantityTotal: number) {
    if (!shop?.id) {
      showNotice("error", "Shop record is not ready.");
      return;
    }
    if (!pipelineQuotesEnabled && !vaultPilotReady) {
      showNotice("info", pipelineCommercialGuidance);
      return;
    }
    if (vaultFeatureOff) {
      showNotice("error", vaultFeatureOffText);
      return;
    }
    const safeQuantity = Math.min(
      maxVaultActivationSlots,
      Math.max(1, Number(quantityTotal || 1))
    );
    if (availableVaultSlots <= 0 || safeQuantity > availableVaultSlots) {
      showNotice("info", `Vault has ${availableVaultSlots} available position${availableVaultSlots === 1 ? "" : "s"} right now.`);
      return;
    }
    if (!vaultCreditPriceConfigured && !pipelinePilotWaived) {
      showNotice("info", "The GSN operator has not configured the future Vault credit price yet.");
      return;
    }
    setCreatingPayment(true);
    try {
      const result = await createPipelineCreditServiceQuote({
        service_code: "vault.slot",
        quantity: safeQuantity,
        region_code: "global",
        context: {
          clan_id: Number(shop.clan_id || selectedClanId || 0),
          shop_id: Number(shop.id),
          hosting_period: "month",
        },
        idempotency_key: `vault-quote-${shop.id}-${safeQuantity}-${Date.now()}`,
      });
      if (!mountedRef.current) return;
      const quote = (result?.quote || null) as PipelineCreditQuote | null;
      if (!quote?.quote_key) {
        showNotice("error", "GSN did not return a usable Vault activation record.");
        return;
      }
      if (quote.charge_mode === "pilot_waived" || quote.commercial_status === "pilot") {
        await completeVaultActivation(quote, true);
        return;
      }
      setVaultCreditQuote(quote);
      setVaultCreditQuoteAgreed(false);
      setOpenVaultPanels((prev) => ({ ...prev, activation: false, payment: true }));
      showNotice(
        quote.has_sufficient_balance ? "success" : "info",
        quote.has_sufficient_balance
          ? `Review the exact Vault cost: ${quote.total_credit_cost} Pipeline Credits.`
          : `This Vault costs ${quote.total_credit_cost} Pipeline Credits. Your balance is ${quote.balance}.`
      );
    } catch (err: any) {
      if (!mountedRef.current) return;
      showNotice("error", structuredErrorMessage(err, "Vault activation could not start."));
    } finally {
      if (mountedRef.current) setCreatingPayment(false);
    }
  }

  async function spendVaultPipelineCredits() {
    if (!vaultCreditQuote?.quote_key) {
      showNotice("info", "Request the exact Vault credit cost first.");
      return;
    }
    if (vaultCreditQuote.spendable === false) {
      showNotice("info", "This Vault activation is not open yet.");
      return;
    }
    if (!vaultCreditQuoteAgreed) {
      showNotice("info", `Agree to use ${vaultCreditQuote.total_credit_cost} Pipeline Credits first.`);
      return;
    }
    if (!vaultCreditQuote.has_sufficient_balance) {
      showNotice(
        "error",
        "You do not have enough Pipeline Credits for this Vault activation. No credits were taken and no Vault block was opened."
      );
      return;
    }
    await completeVaultActivation(vaultCreditQuote, false);
  }

  async function saveUnifiedVaultWelcome() {
    if (!shop?.id) {
      showNotice("error", "Shop record is not ready.");
      return;
    }
    if (!vaultWelcomeMessage.trim() && !vaultVoiceFile && !vaultStatus?.voice?.voice_attachment_id) {
      showNotice("error", "Add written text or record a Vault welcome first.");
      return;
    }
    setSavingVaultWelcomeMessage(true);
    setSavingVaultVoice(Boolean(vaultVoiceFile));
    try {
      const result = await updateVaultWelcomeMessage(
        Number(shop.id),
        vaultWelcomeMessage
      );
      setVaultWelcomeMessage(firstTruthy(result?.vault_welcome_message));
      if (vaultVoiceFile) {
        await uploadVaultWelcomeVoice(Number(shop.id), vaultVoiceFile);
        setVaultVoiceFile(null);
      }
      await loadPage();
      showNotice(
        "success",
        "Vault welcome published. Written and recorded content remain separate from Shop and Spotlight."
      );
    } catch (err: any) {
      showNotice(
        "error",
        structuredErrorMessage(err, "Vault written welcome could not be saved.")
      );
    } finally {
      setSavingVaultWelcomeMessage(false);
      setSavingVaultVoice(false);
    }
  }

  async function submitProduct() {
    if (preparingImage || preparingVideo) {
      setFormNotice({
        tone: "info",
        text: "Please wait while GSN prepares the selected media, then tap save again.",
      });
      return;
    }
    if (!shop?.id) {
      setFormNotice({ tone: "error", text: "Shop record is not ready." });
      return;
    }
    if (vaultFeatureOff) {
      setFormNotice({ tone: "error", text: vaultFeatureOffText });
      showNotice("error", vaultFeatureOffText);
      return;
    }
    if (!editingProductId && vaultProducts.length >= VAULT_SLOT_LIMIT) {
      setFormNotice({ tone: "error", text: "All six video categories are in use. Edit an existing lesson before adding another." });
      return;
    }
    if (!firstTruthy(productName)) {
      setFormNotice({ tone: "error", text: "Add the lesson title first." });
      return;
    }
    if (videoSound && !videoSound.rightsConfirmed) {
      setFormNotice({
        tone: "error",
        text: "Confirm that you created the added sound or have permission to use it.",
      });
      return;
    }

    setSavingProduct(true);
    try {
      const currentImageUrl = firstTruthy(imageUrlInput) || null;
      const currentImageIsProtected = !currentImageUrl || /(?:r2:\/\/|\/)(?:vault\/private)\//i.test(currentImageUrl);
      const pendingCover = Boolean(selectedImageFile);
      const nextImageUrl = currentImageIsProtected && !pendingCover ? currentImageUrl : null;
      let nextVideoUrl = firstTruthy(videoUrlInput) || null;

      if (selectedVideoFile) {
        setFormNotice({
          tone: "info",
          text: "Lesson details saved. GSN will show the hosting quote before any Pipeline Credits are taken.",
        });
      }

      const body: Record<string, unknown> = {
        clan_id: Number(shop.clan_id || selectedClanId || 0),
        shop_id: Number(shop.id),
        name: firstTruthy(productName),
        description: firstTruthy(productDescription) || null,
        price: firstTruthy(productPrice) || null,
        currency: firstTruthy(productCurrency, "NGN"),
        video_url: nextVideoUrl,
        visibility_mode: "vault_private",
        vault_slot_number: selectedSlot,
      };
      if (nextImageUrl) body.image_url = nextImageUrl;
      if (editingProductId && (pendingCover || Boolean(currentImageUrl && !currentImageIsProtected))) {
        body.clear_image = true;
      }
      const path = editingProductId
        ? `/marketplace/products/${editingProductId}`
        : "/marketplace/products";
      const method = editingProductId ? "PATCH" : "POST";
      const saved = await apiJson<any>(path, {
        method,
        body: JSON.stringify(body),
      });
      if (!mountedRef.current) return;
      const savedId = Number(
        saved?.item?.id || saved?.product?.id || saved?.id || editingProductId || 0
      );
      if (savedId > 0) {
        rememberShopProductMedia(savedId, {
          image_url: nextImageUrl || undefined,
          video_url: nextVideoUrl || undefined,
        });
        setVaultSlotMap(
          rememberVaultProductSlot(shop.id, savedId, selectedSlot)
        );
        setEditingProductId(savedId);
      }
      setImageUrlInput(nextImageUrl || "");
      setImagePreviewUrl(imagePreviewUrl);
      await loadPage();
      if (!mountedRef.current) return;
      setVaultWizardStep(2);
      setFormNotice({
        tone: "success",
        text: "✓ Lesson saved. Next: check the preview cost.",
      });
      showNotice(
        "success",
        `✓ Saved to ${VAULT_CATEGORY_OPTIONS.find((option) => option.slot === selectedSlot)?.label || `category ${selectedSlot}`}. Check the preview cost below.`
      );
    } catch (err: any) {
      if (!mountedRef.current) return;
      const rawText = safeStr(err?.message);
      const text = /failed to fetch|networkerror|load failed/i.test(rawText) && !/could not reach the API endpoint/i.test(rawText)
        ? "Lesson was not saved because protected media storage could not be reached. Check the approved R2 connection, then try again."
        : rawText || "The video lesson could not be saved.";
      setFormNotice({ tone: "error", text });
      showNotice("error", text);
    } finally {
      if (mountedRef.current) setSavingProduct(false);
    }
  }

  async function attachVaultCoverAfterPreview(lease: VaultPreviewLease) {
    const coverFile = selectedImageFile;
    const productId = Number(editingProductId || 0);
    if (!coverFile || productId <= 0) return;

    setSavingProduct(true);
    try {
      const uploadRes = await uploadMarketplaceImageFile(
        coverFile,
        Number(shop?.clan_id || selectedClanId || 0) || null,
        "vault",
        null,
        { leaseId: Number(lease.lease_id), productId }
      );
      const storageRef = firstTruthy(
        uploadRes?.storage_ref,
        uploadRes?.image_url,
        uploadRes?.url,
        uploadRes?.file_url,
        uploadRes?.path,
        uploadRes?.item?.image_url,
        uploadRes?.data?.image_url
      );
      if (!storageRef) {
        throw new Error("The paid cover upload completed without a protected storage reference.");
      }
      await apiJson<any>(`/marketplace/products/${productId}`, {
        method: "PATCH",
        body: JSON.stringify({
          clan_id: Number(shop?.clan_id || selectedClanId || 0),
          image_url: storageRef,
        }),
      });
      setImageUrlInput(storageRef);
      setImagePreviewUrl("");
      setSelectedImageFile(null);
      showNotice("success", "Preview published and the poster was attached using the same confirmed hosting spend.");
      await loadPage();
    } catch (err: any) {
      const text = safeStr(err?.message) || "The preview was published, but the optional poster could not be attached.";
      showNotice("error", `${text} The preview remains published; no second Pipeline Credit debit was attempted.`);
    } finally {
      if (mountedRef.current) setSavingProduct(false);
    }
  }

  async function deleteProduct(item: ProductRecord) {
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        "Delete this Vault lesson permanently? Its private media will be removed, active access links will be revoked, and any linked Spotlight will stop. It cannot be restored."
      )
    ) {
      return;
    }

    setSavingProduct(true);
    try {
      await apiJson<any>(`/marketplace/products/${Number(item.id)}`, {
        method: "DELETE",
      });
      forgetShopProductMedia(item.id);
      if (!mountedRef.current) return;
      if (shop?.id) {
        setVaultSlotMap(forgetVaultProductSlot(shop.id, item.id));
      }
      await loadPage();
      if (!mountedRef.current) return;
      setOpenVaultPanels((prev) => ({ ...prev, blocks: true, link: false }));
      showNotice(
        "success",
        "Vault lesson permanently deleted. Upload it again if you need it later."
      );
    } catch (err: any) {
      if (!mountedRef.current) return;
      showNotice(
        "error",
        safeStr(err?.message) || "Vault lesson could not be permanently deleted."
      );
    } finally {
      if (mountedRef.current) setSavingProduct(false);
    }
  }

  async function createViewingLink() {
    if (!shop?.id) {
      showNotice("error", "Shop record is not ready.");
      return;
    }
    if (!selectedProduct?.id) {
      showNotice("error", "Add content to this Vault block before creating its private link.");
      return;
    }
    if (vaultFeatureOff) {
      showNotice("error", vaultFeatureOffText);
      return;
    }
    setCreatingLink(true);
    try {
      const link = await createVaultShopAccessLink({
        shop_id: shop.id,
        product_id: selectedProduct.id,
        expires_at: vaultDefaultExpiry(vaultLinkDefaultHours),
        max_views: 20,
        watermark_enabled: true,
      });
      if (!mountedRef.current) return;
      setVaultLinks((prev) => [link, ...prev]);
      const url = vaultLinkUrl(link);
      const copied = url ? await safeCopy(buildVaultInvitePackage(url, link)) : false;
      if (!mountedRef.current) return;
      showNotice(
        "success",
        url
          ? `Vault link for position #${selectedSlot} created.${copied ? " Link copied." : " Copy was blocked, so use the link panel below."}`
          : `Vault link for position #${selectedSlot} created. The link panel will show it when it is ready.`
      );
    } catch (err: any) {
      if (!mountedRef.current) return;
      showNotice("error", safeStr(err?.message) || "Vault access link could not be created.");
    } finally {
      if (mountedRef.current) setCreatingLink(false);
    }
  }

  async function copySelectedBlockLink() {
    if (!selectedBlockLinkUrl) {
      showNotice("info", "Create this lesson link before copying it.");
      return;
    }

    const copied = await safeCopy(buildVaultInvitePackage(selectedBlockLinkUrl, selectedBlockPrimaryLink));
    showNotice(
      copied ? "success" : "error",
      copied
        ? `Vault position #${selectedSlot} link copied.`
        : "Clipboard copy was blocked. Use the private link shown in this panel."
    );
  }

  function openSelectedBlockLink() {
    if (!selectedBlockLinkUrl) {
      showNotice("info", "Create this lesson link before opening the private view.");
      return;
    }

    const opened = window.open(selectedBlockLinkUrl, "_blank", "noopener,noreferrer");
    showNotice(
      opened ? "success" : "error",
      opened
        ? "Opening private Vault view now."
        : "The browser blocked the private view window. Copy the link and open it manually."
    );
  }

  async function extendLink(link: VaultLinkItem) {
    const id = firstTruthy(link.id);
    if (!id) return;
    if (vaultFeatureOff) {
      showNotice("error", vaultFeatureOffText);
      return;
    }
    setBusyLinkId(id);
    try {
      const updated = await extendVaultShopAccessLink(id, vaultDefaultExpiry(vaultLinkDefaultHours));
      if (!mountedRef.current) return;
      setVaultLinks((prev) => prev.map((item) => firstTruthy(item.id) === id ? updated : item));
      showNotice("success", `Vault link extended for ${vaultLinkDefaultHours} more hours.`);
    } catch (err: any) {
      if (!mountedRef.current) return;
      showNotice("error", safeStr(err?.message) || "Vault link could not be extended.");
    } finally {
      if (mountedRef.current) setBusyLinkId("");
    }
  }

  async function revokeLink(link: VaultLinkItem) {
    const id = firstTruthy(link.id);
    if (!id) return;
    setBusyLinkId(id);
    try {
      const updated = await revokeVaultShopAccessLink(id);
      if (!mountedRef.current) return;
      setVaultLinks((prev) => prev.map((item) => firstTruthy(item.id) === id ? updated : item));
      showNotice("success", "Vault link revoked.");
    } catch (err: any) {
      if (!mountedRef.current) return;
      showNotice("error", safeStr(err?.message) || "Vault link could not be revoked.");
    } finally {
      if (mountedRef.current) setBusyLinkId("");
    }
  }

  if (loading) {
    return (
      <div style={{ maxWidth: 1120, margin: "0 auto", display: "grid", gap: 16 }}>
        <section style={pageCard()}>
          <div style={helperText()}>Loading Vault lessons...</div>
        </section>
      </div>
    );
  }

  const vaultWelcomeConfigured = Boolean(
    vaultWelcomeMessage.trim() || vaultStatus?.voice?.voice_attachment_id
  );
  const vaultOwnerRows = [
    {
      key: "welcome",
      icon: "audio-speaker",
      title: "Vault welcome",
      detail: "Write or record your protected welcome",
      status: vaultWelcomeConfigured ? "Ready" : "Not set",
      actionLabel: "Open",
    },
    {
      key: "lessons",
      icon: "media-video",
      title: "My videos",
      detail: "Open six positions to upload, edit or remove",
      status: `${confirmedVaultSlots}/${VAULT_SLOT_LIMIT} active`,
      actionLabel: "Open six positions",
    },
    {
      key: "teaching",
      icon: "spotlight-megaphone",
      title: "Teaching, seminars & mentorship",
      detail: "Recorded lessons, live sessions and GSN guidance",
      status: "One place",
      actionLabel: "Open",
    },
    {
      key: "account",
      icon: "identity-card",
      title: "My profile & account",
      detail: "PC balance, transactions and account settings",
      status: `${customerPipelineCreditBalance} PC`,
      actionLabel: "Open",
    },
    {
      key: "sharing",
      icon: "vault-safe",
      title: "Access & sharing",
      detail: "Control private Vault links and expiry",
      status: "Open",
      actionLabel: "Open",
    },
  ];

  return (
    <div style={vaultPageShell(isCompact)}>
      {notice ? <div style={noticeCard(notice.tone)}>{notice.text}</div> : null}

      <div data-vault-hub-content="true" style={{ display: editorOpen ? "none" : "contents" }}>
      <section data-vault-hub="true" style={{ display: "none", ...vaultLightPanel(), order: 0, padding: isCompact ? 14 : 18 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ color: gmfnBrand.colors.ink, fontSize: isCompact ? 23 : 28, lineHeight: 1.05, fontWeight: 950 }}>Vault Lessons</div>
            <div style={{ marginTop: 4, color: gmfnBrand.colors.inkSoft, fontSize: 12, fontWeight: 760 }}>My Vault (Owner)</div>
          </div>
        </div>
        <div style={{ marginTop: 5, color: gmfnBrand.colors.inkSoft, fontSize: 13, lineHeight: 1.35 }}>Manage your learning content, external sessions and access.</div>
        <div style={{ marginTop: 14, display: "grid", gap: 7 }}>
          {vaultOwnerRows.map((row) => (
            <StableButton
              key={row.key}
              kind="secondary"
              onClick={() => {
                if (row.key === "welcome") openVaultHubPanel("welcome");
                if (row.key === "lessons") openVaultHubPanel("blocks");
                if (row.key === "teaching") openVaultHubPanel("teaching");
                if (row.key === "account") openVaultHubPanel("account");
                if (row.key === "sharing") openVaultHubPanel("link");
              }}
              debugId={`vault-control.hub.${row.key}`}
              style={{
                width: "100%",
                minHeight: isCompact ? 66 : 72,
                display: "grid",
                gridTemplateColumns: "34px minmax(0,1fr) auto",
                alignItems: "center",
                gap: 10,
                padding: "9px 10px",
                borderRadius: 15,
                border: "1px solid rgba(23,58,92,0.13)",
                background: "linear-gradient(180deg, #FFFFFF 0%, #F6FAFE 100%)",
                color: gmfnBrand.colors.ink,
                textAlign: "left",
              }}
            >
              <GsnRealisticIcon name={row.icon as any} size={29} label={row.title} />
              <div style={{ minWidth: 0 }}>
                <div style={{ color: gmfnBrand.colors.ink, fontSize: 14, lineHeight: 1.15, fontWeight: 900 }}>{row.title}</div>
                {!isCompact ? <div style={{ marginTop: 3, color: gmfnBrand.colors.inkSoft, fontSize: 11, lineHeight: 1.25, fontWeight: 700 }}>{row.detail}</div> : null}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 7, justifyContent: "flex-end", flexWrap: "wrap" }}>
                <span style={{ ...badge(row.key === "lessons" ? confirmedVaultSlots > 0 : row.key === "welcome" ? vaultWelcomeConfigured : true), whiteSpace: "nowrap" }}>{row.status}</span>
                <span style={{ minHeight: 38, display: "inline-flex", alignItems: "center", paddingInline: 11, borderRadius: 10, background: "rgba(11,31,51,0.06)", color: gmfnBrand.colors.ink, fontSize: 12, fontWeight: 900, whiteSpace: "nowrap" }}>
                  {row.actionLabel}
                </span>
              </div>
            </StableButton>
          ))}
        </div>
        {!isCompact ? <div style={{ marginTop: 10, ...helperText() }}>
          Vault lessons and access links remain protected. Teaching sessions use the existing external-session workflow; this screen does not claim native live streaming or a separate mentor marketplace.
        </div> : null}
      </section>

      <section data-vault-hub-legacy="true" style={{ ...pageCard("linear-gradient(180deg, #F8FBFF 0%, #FFFFFF 100%)"), padding: 0, overflow: "hidden", border: "1px solid rgba(23,58,92,0.14)", order: 0 }}>
        <div style={{ padding: isCompact ? "16px 16px 12px" : "20px 24px 14px", display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ color: gmfnBrand.colors.inkSoft, fontSize: 12, fontWeight: 850 }}>GSN</div>
            <div style={{ color: gmfnBrand.colors.ink, fontSize: isCompact ? 22 : 28, lineHeight: 1.05, fontWeight: 950 }}>Global Support Network</div>
          </div>
          <span style={{ ...vaultHeroBadge(vaultProducts.length > 0), background: "#0B2B4A", color: "#FFE69A", border: "none" }}>{vaultProducts.length} / {VAULT_SLOT_LIMIT} lessons</span>
        </div>
        <div style={{ margin: "0 12px", borderRadius: 24, overflow: "hidden", position: "relative", minHeight: isCompact ? 260 : 330, background: "#09253F" }}>
          <div aria-hidden="true" style={{ position: "relative", minHeight: isCompact ? 260 : 330 }}>
            <UniversalShopSignboard
              shopName={shopName}
              businessName={businessName}
              personalName={personalName}
              shopImageUrl={shop?.image_url}
              compact={isCompact}
              context="vault"
            />
          </div>
          <div style={{ padding: isCompact ? 18 : 26, background: "linear-gradient(180deg, #09253F 0%, #0B2B4A 100%)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, color: "#FFFFFF" }}>
              <GsnRealisticIcon name="vault-safe" size={48} label="GSN Vault" imageStyle={{ padding: 3 }} />
              <div><div style={{ fontSize: isCompact ? 28 : 38, fontWeight: 950, lineHeight: 0.98 }}>GSN <span style={{ color: "#F6D77A" }}>Vault</span></div><div style={{ marginTop: 6, fontSize: isCompact ? 13 : 16, fontWeight: 850 }}>Skill Acquisition &amp; Mentorship</div></div>
            </div>
            <div><div style={{ color: "#FFFFFF", fontSize: isCompact ? 13 : 16, fontWeight: 850, letterSpacing: 0.35 }}>Showcase <span style={{ color: "#F6D77A" }}>•</span> Demonstrate <span style={{ color: "#F6D77A" }}>•</span> Learn <span style={{ color: "#F6D77A" }}>•</span> Be Mentored</div><div style={{ marginTop: 12, maxWidth: 580, color: "#F4F8FC", fontSize: isCompact ? 18 : 24, lineHeight: 1.1, fontWeight: 950 }}>A learning space for practical skills, demonstrations and real mentoring.</div></div>
          </div>
        </div>
        <div style={{ padding: isCompact ? 16 : 24 }}>
          <div style={{ display: "grid", gridTemplateColumns: isCompact ? "repeat(2, minmax(0, 1fr))" : "repeat(6, minmax(0, 1fr))", gap: 8 }}>
            {[["Production", "shop-storefront"], ["Technical Services", "records-folder"], ["Teaching & Education", "certificate-seal"], ["Business", "market-stall"], ["Skill Acquisition", "vault-safe"], ["Demonstrations", "spotlight-megaphone"]].map(([label, icon], index) => (
              <StableButton
                key={label}
                kind="secondary"
                onClick={() => openLessonEditorForPosition(index + 1)}
                disabled={vaultFeatureOff || creatingPayment || spendingPipelineCredits}
                debugId={`vault-control.category.${index + 1}`}
                style={{ minHeight: isCompact ? 86 : 104, padding: "10px 8px", display: "grid", placeItems: "center", alignContent: "center", gap: 5, textAlign: "center", borderRadius: 16, border: "1px solid rgba(12,79,168,0.14)", background: "linear-gradient(180deg, #FFFFFF 0%, #F2F7FC 100%)", color: gmfnBrand.colors.ink, fontSize: 12, lineHeight: 1.12, fontWeight: 900 }}
              >
                <GsnRealisticIcon name={icon as any} size={30} label={label} />
                <span>{label}</span>
              </StableButton>
            ))}
          </div>
          <div style={{ marginTop: 14, display: "grid", gridTemplateColumns: isCompact ? "1fr" : "repeat(2, minmax(0, 1fr))", gap: 12 }}>
            <div style={{ padding: 14, borderRadius: 20, border: "1px solid rgba(12,79,168,0.15)", background: "linear-gradient(145deg, #EAF4FF 0%, #FFFFFF 100%)" }}>
              <div style={{ display: "flex", gap: 10, alignItems: "center" }}><GsnRealisticIcon name="media-video" size={42} label="Recorded lessons" /><div><div style={{ color: gmfnBrand.colors.ink, fontSize: 19, fontWeight: 950 }}>Recorded Lessons</div><div style={{ color: gmfnBrand.colors.inkSoft, fontSize: 12, fontWeight: 750 }}>{vaultProducts.length ? `${vaultProducts.length} published lesson${vaultProducts.length === 1 ? "" : "s"}` : "No lessons yet"}</div></div></div>
              <div style={{ marginTop: 10, color: gmfnBrand.colors.inkSoft, fontSize: 13, lineHeight: 1.35 }}>Step-by-step teaching you can prepare and share through protected Vault access.</div>
              <StableButton kind="primary" stableHeight={44} fullWidth onClick={() => openLessonEditorForPosition(selectedSlot)} debugId="vault-control.hub.browse-recorded-lessons" style={{ marginTop: 12 }}>Open video lessons</StableButton>
            </div>
            <div style={{ display: "none", padding: 14, borderRadius: 20, border: "1px solid rgba(192,35,48,0.14)", background: "linear-gradient(145deg, #FFF2F3 0%, #FFFFFF 100%)" }}>
              <div style={{ marginTop: 10, color: gmfnBrand.colors.ink, fontSize: 19, fontWeight: 950 }}>Live Teaching</div><div style={{ marginTop: 3, color: gmfnBrand.colors.inkSoft, fontSize: 12, fontWeight: 750 }}>Use an approved external meeting link.</div>
              <StableButton kind="danger" stableHeight={44} fullWidth onClick={() => openVaultHubPanel("teaching")} debugId="vault-control.hub.arrange-live-teaching" style={{ marginTop: 12 }}>Arrange teaching session</StableButton>
            </div>
          </div>
          <div style={{ display: "none", marginTop: 12, gap: 8 }}>
            <StableButton kind="secondary" stableHeight={56} fullWidth onClick={() => openVaultHubPanel("teaching")} debugId="vault-control.hub.teaching-sessions" style={{ justifyContent: "space-between", paddingInline: 16 }}><span>Teaching sessions</span><span aria-hidden="true">View and arrange</span></StableButton>
            <StableButton kind="secondary" stableHeight={56} fullWidth onClick={() => showNotice("info", "GSN Mentor guidance is available through the assistant. This Vault page does not invent a separate human mentor directory.")} debugId="vault-control.hub.find-mentor" style={{ justifyContent: "space-between", paddingInline: 16 }}><span>Get a Mentor</span><span aria-hidden="true">Open GSN guidance</span></StableButton>
          </div>
          <PrimaryButton onClick={() => openLessonEditorForPosition(1)} disabled={vaultFeatureOff || creatingPayment || spendingPipelineCredits} busy={creatingPayment || spendingPipelineCredits} busyLabel="Opening lesson..." stableHeight={52} fullWidth debugId="vault-control.hub.create-lesson" style={{ marginTop: 14, background: "linear-gradient(135deg, #1976E8 0%, #0B56B8 100%)", color: "#FFFFFF" }}><span aria-hidden="true" style={{ fontSize: 21, lineHeight: 1 }}>+</span> Create a video lesson</PrimaryButton>
          <div style={{ marginTop: 9, color: gmfnBrand.colors.inkSoft, fontSize: 12, lineHeight: 1.35, fontWeight: 750 }}>Choose a category, add the lesson information, then review the exact Pipeline Credit hosting cost before the final upload.</div>
        </div>
      </section>

      <section
        data-vault-private-first-view="true"
        data-vault-next-panel={vaultGuidedPanel}
        style={{
          display: "none",
          ...pageCard("linear-gradient(145deg, #061827 0%, #0B2B4A 100%)"),
          padding: isCompact ? 18 : 24,
          border: "1px solid rgba(243,208,106,0.24)",
          boxShadow: "0 18px 42px rgba(2,12,27,0.24), inset 0 1px 0 rgba(255,255,255,0.08)",
          order: 0,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ minWidth: 0, flex: "1 1 360px" }}>
            <div style={{ ...sectionLabel(), color: gmfnBrand.colors.gold, fontSize: 13 }}>Vault lessons</div>
            <h1 style={{ margin: "6px 0 0", color: "#FFFFFF", fontSize: isCompact ? 25 : 32, lineHeight: 1.08, fontWeight: 950 }}>
              Practical Skills &amp; Business Lessons
            </h1>
            <div style={{ marginTop: 6, color: "#D9E7F4", fontSize: 13, lineHeight: 1.35, fontWeight: 760 }}>
              {shopName} · {vaultProducts.length} of {VAULT_SLOT_LIMIT} lesson categories in use.
            </div>
            <div style={{ marginTop: 3, color: "#D9E7F4", fontSize: 12, lineHeight: 1.35, fontWeight: 700 }}>
              Learn, explore and discover something valuable. Publish focused production, service and business lessons.
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
            <span style={vaultHeroBadge(vaultProducts.length > 0)}>{vaultProducts.length} / {VAULT_SLOT_LIMIT} lessons</span>
            <span style={vaultHeroBadge(pipelinePilotWaived)}>Preview hosting</span>
          </div>
        </div>
        <div data-vault-next-step="true" style={{ marginTop: 12, display: "grid", gap: 8 }}>
          <div style={{ color: gmfnBrand.colors.gold, fontSize: 11, fontWeight: 950, letterSpacing: 0.8, textTransform: "uppercase" }}>What to do next</div>
          <PrimaryButton
            onClick={() => openLessonEditorForPosition(1)}
            disabled={vaultFeatureOff || creatingPayment || spendingPipelineCredits}
            busy={creatingPayment || spendingPipelineCredits}
            busyLabel="Opening lesson..."
            stableHeight={50}
            debugId="vault-control.create-lesson"
            style={{ ...brandActionButton("primary"), width: "100%", background: "linear-gradient(135deg, #1976E8 0%, #0B56B8 100%)", color: "#FFFFFF" }}
          >
            <span aria-hidden="true" style={{ fontSize: 21, lineHeight: 1 }}>+</span> Create lesson
          </PrimaryButton>
          <div style={{ color: "#D9E7F4", fontSize: 12, fontWeight: 760, lineHeight: 1.35 }}>
            {pipelinePilotWaived ? "Continue free" : "Review credit cost"} · {vaultNextStepTitle} · {vaultNextStepDetail}
          </div>
        </div>
      </section>

      <div data-vault-workspace-group="lesson-management" style={{ display: isCompact ? "none" : undefined, ...sectionLabel(), color: gmfnBrand.colors.ink, order: 1 }}>Lesson management</div>

      <section data-vault-panel="account" data-vault-account-shortcut="true" data-vault-workspace-group="account" style={{ display: "none", ...vaultLightPanel(), order: 1 }}>
        {panelHeader("account", 0, "My profile & account", "Pipeline Credits, transactions and account settings")}
        {openVaultPanels.account ? <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
          <div style={{ ...helperText(), maxWidth: 720 }}>
            Pipeline Credits, Add Credit, transactions and account settings use the existing account surfaces.
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <StableCtaLink to="/app/my-gmfn-and-i" kind="secondary" debugId="vault-control.account.pipeline-credits">
              Credits and transactions
            </StableCtaLink>
            <StableCtaLink to="/app/finance" kind="secondary" debugId="vault-control.account.add-credit">
              Add Credit
            </StableCtaLink>
            <div style={{ ...helperText(), flex: "1 1 280px", minWidth: 220 }}>
            Creator earnings remain in the existing Protected Sales records until a genuine creator-earnings aggregate is exposed. Visitor appreciation is handled on the protected Vault access page, not in this owner menu.
            </div>
          </div>
          <div style={{ ...vaultDisciplineCard(), ...helperText() }}>
            <strong style={{ color: gmfnBrand.colors.ink }}>Available Pipeline Credits:</strong>{" "}
            {pipelineCreditBalance?.account?.balance || "0.00"} PC
          </div>
          {Array.isArray(pipelineCreditBalance?.entries) && pipelineCreditBalance.entries.length ? (
            <div style={{ ...vaultDisciplineCard(), ...helperText() }}>
              <strong style={{ color: gmfnBrand.colors.ink }}>Recent transactions</strong>
              <div style={{ marginTop: 6, display: "grid", gap: 4 }}>
                {pipelineCreditBalance.entries.slice(0, 8).map((entry: any) => (
                  <div key={entry.id}>
                    {entry.entry_type}: {entry.credit_amount} PC · {entry.created_at ? new Date(entry.created_at).toLocaleString() : "time unavailable"}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div> : null}
      </section>

      <section data-vault-panel="welcome" data-vault-merchant-introduction="true" data-vault-workspace-group="welcome" style={{ display: "none", ...vaultLightPanel(), order: 1 }}>
        {panelHeader("welcome", 0, "Vault welcome", "Write or record the protected Vault welcome")}
        {openVaultPanels.welcome ? <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
          <div style={{ ...helperText(), maxWidth: 720 }}>
            Write or record one protected Vault welcome. It remains separate from the Shop welcome and Spotlight.
          </div>
          <div style={{ ...helperText(), maxWidth: 720 }}>
            Write and record one protected Vault welcome in the same composer. Audio remains protected, does not autoplay, and is available only through an authorised Vault access link.
          </div>
          {vaultStatus?.voice?.voice_attachment_id ? (
            <ShopVoiceNotePlayer
              attachmentId={Number(vaultStatus.voice.voice_attachment_id)}
              durationSeconds={vaultStatus.voice.voice_duration_seconds}
              speakerName={vaultStatus.voice.voice_speaker_name}
              speakerGmfnId={vaultStatus.voice.voice_speaker_gmfn_id}
              shopName={shopName}
              canDelete
              debugId="vault-control.merchant-introduction.listen"
              label="Vault merchant introduction"
              onDeleted={() => void loadPage()}
            />
          ) : null}
          <UnifiedVoiceTextComposer
            text={vaultWelcomeMessage}
            onTextChange={setVaultWelcomeMessage}
            voiceFile={vaultVoiceFile}
            onVoiceChange={setVaultVoiceFile}
            onVoiceRecordingChange={setVaultVoiceRecording}
            voiceRecording={vaultVoiceRecording}
            debugPrefix="vault-control.welcome"
            placeholder="Welcome to my private Vault."
            textareaLabel="Vault written welcome"
            startLabel="Record Vault welcome"
            disabled={vaultFeatureOff || savingVaultWelcomeMessage || savingVaultVoice}
            maxLength={4000}
            maxSeconds={60}
            continueDisabled={
              savingVaultWelcomeMessage ||
              savingVaultVoice ||
              vaultVoiceRecording ||
              (!vaultWelcomeMessage.trim() && !vaultVoiceFile)
            }
            continueLabel="Publish Vault welcome"
            onContinue={() => void saveUnifiedVaultWelcome()}
            minHeight={190}
          />
        </div> : null}
      </section>

      <div data-vault-workspace-group="teaching-and-seminars" style={{ display: isCompact && !openVaultPanels.teaching ? "none" : undefined }}>
        <section data-vault-panel="teaching" style={{ display: "none", marginTop: 16, ...vaultLightPanel() }}>
          {panelHeader("teaching", 0, "Teaching, seminars & mentorship", "Keep recorded lessons, external live sessions and GSN guidance together")}
          {openVaultPanels.teaching ? (
          <>
            <div style={{ ...vaultDisciplineCard(), ...helperText(), marginTop: 14 }}>
              Recorded lessons are managed from <strong style={{ color: gmfnBrand.colors.ink }}>My videos</strong>. This panel is for supporting material, scheduled seminars and external live sessions. GSN guidance remains available through the existing assistant; a separate human mentor directory is not connected.
            </div>
            <VaultOwnerContextPanel
              token={activeVaultContextToken}
              shopId={shop?.id ? Number(shop.id) : null}
              blockId={selectedProduct?.vault_block_id ? Number(selectedProduct.vault_block_id) : null}
              lessonLabel={firstTruthy(selectedProduct?.name, `Vault position #${selectedSlot}`)}
              disabled={vaultFeatureOff || loading}
            />
          </>
          ) : null}
        </section>
      </div>

      <section
        data-vault-activation-panel="true"
        data-vault-workspace-group="lesson-management"
        style={{ display: isCompact && !openVaultPanels.activation ? "none" : undefined, ...vaultLightPanel(), order: (vaultPhonePanelOrder("activation") || 0) + 1 }}
      >
        {panelHeader(
          "activation",
          1,
          pipelinePilotWaived ? "Start your free Vault lesson" : "Activate Vault hosting",
          `${confirmedVaultSlots} of ${VAULT_SLOT_LIMIT} spaces active.`
        )}
        {!isCompact || openVaultPanels.activation ? (
          <div style={{ marginTop: 14, display: "grid", gap: 14 }}>
            <div style={{ color: gmfnBrand.colors.inkSoft, fontSize: 15, fontWeight: 800, lineHeight: 1.45 }}>
              {pipelineCommercialGuidance}
            </div>
            {!pipelinePilotWaived ? <div aria-label="Vault hosting periods" role="list" style={{ display: "grid", gap: 8 }}>
              <div style={{ ...fieldLabelStyle(), marginBottom: 0 }}>Designed hosting periods</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
                {["One day", "One week", "One month · pilot", "One year"].map((period) => {
                  const released = period === "One month · pilot";
                  return (
                    <div
                      key={period}
                      role="listitem"
                      style={{
                        border: `1px solid ${released ? gmfnBrand.colors.gold : "rgba(16,42,67,0.16)"}`,
                        borderRadius: 12,
                        padding: "9px 10px",
                        color: released ? gmfnBrand.colors.ink : gmfnBrand.colors.inkSoft,
                        background: released ? "rgba(214,165,74,0.12)" : "rgba(16,42,67,0.035)",
                        fontSize: 13,
                        fontWeight: 900,
                        textAlign: "center",
                      }}
                    >
                      {period}
                    </div>
                  );
                })}
              </div>
            </div> : (
              <div style={{ ...vaultDisciplineCard(), ...helperText() }}>
                <strong style={{ color: gmfnBrand.colors.ink }}>30-day pilot · position 1</strong>
                <div style={{ marginTop: 4 }}>Pilot activation is free today. Positions 2-6 remain locked until separately approved.</div>
              </div>
            )}
            <div
              role="radiogroup"
              aria-label="Spaces to activate"
              style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}
            >
              {Array.from({ length: VAULT_RELEASED_PILOT_POSITIONS }, (_, index) => index + 1).map((slot) => {
                const selected = Number(paymentSlots) === slot;
                const unavailable = slot > availableVaultSlots;
                return (
                  <StableButton
                    key={slot}
                    kind={selected ? "primary" : "secondary"}
                    role="radio"
                    aria-checked={selected}
                    disabled={unavailable}
                    onClick={() => {
                      setPaymentSlots(slot);
                      setVaultCreditQuote(null);
                      setVaultCreditQuoteAgreed(false);
                    }}
                    style={{ ...slotChoiceButton(selected, isCompact), opacity: unavailable ? 0.48 : 1 }}
                    debugId={`vault-control.payment-slot.${slot}`}
                  >
                    <span>Position {slot}</span>
                    <span style={{ fontSize: 11, fontWeight: 900, opacity: 0.9 }}>
                      {unavailable ? "not available" : "pilot release"}
                    </span>
                  </StableButton>
                );
              })}
            </div>
            <PrimaryButton
              onClick={() => void requestVaultCreditQuote(paymentSlots)}
              disabled={
                vaultFeatureOff ||
                creatingPayment ||
                spendingPipelineCredits ||
                !shop?.id ||
                (!vaultCreditPriceConfigured && !pipelinePilotWaived) ||
                availableVaultSlots <= 0 ||
                !pipelineQuotesEnabled ||
                (!pipelineSpendsEnabled && !pipelinePilotWaived)
              }
              busy={creatingPayment || spendingPipelineCredits}
              busyLabel={pipelinePilotWaived ? "Opening your space..." : "Getting exact cost..."}
              style={{ ...brandActionButton("primary"), minHeight: 58, width: "100%" }}
              debugId="vault-control.request-credit-quote"
            >
              {pipelinePilotWaived ? "Continue free" : "Review credit cost"}
            </PrimaryButton>
            <div style={{ ...vaultDisciplineCard(), ...helperText() }}>
              {pipelinePilotWaived
                ? `Future price: ${selectedVaultPaymentLabel}. Pilot charge today: 0 credits.`
                : pipelineDebitsEnabled
                  ? `${selectedVaultPaymentLabel}. Your balance is ${customerPipelineCreditBalance} credits.`
                  : selectedVaultBundleText}
            </div>
            {vaultFeatureOff ? <div style={noticeCard("error")}>{vaultFeatureOffText}</div> : null}
          </div>
        ) : null}
      </section>
      {!pipelinePilotWaived && pipelineQuotesEnabled ? (
      <section data-vault-panel="payment" data-vault-payment-panel="true" style={{ display: "none", ...vaultLightPanel(), order: vaultPhonePanelOrder("payment") }}>
        {panelHeader(
          "payment",
          2,
          "Confirm Pipeline Credit use",
          vaultCreditQuote
            ? `${vaultCreditQuote.total_credit_cost} credits for ${vaultCreditQuote.quantity} position${vaultCreditQuote.quantity === 1 ? "" : "s"}`
            : "Request the exact server quote after choosing an available position."
        )}
        {openVaultPanels.payment ? vaultCreditQuote ? (
          <div style={{ marginTop: 14, display: "grid", gap: 14 }}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: isCompact ? "1fr" : "repeat(3, minmax(0, 1fr))",
                gap: 10,
              }}
            >
              {[
                ["Exact debit", `${vaultCreditQuote.total_credit_cost} credits`],
                ["Current balance", `${vaultCreditQuote.balance} credits`],
                ["Balance after", `${vaultCreditQuote.resulting_balance} credits`],
              ].map(([label, value]) => (
                <div key={label} style={innerCard("#FFFFFF")}>
                  <div style={sectionLabel()}>{label}</div>
                  <div style={{ marginTop: 7, color: gmfnBrand.colors.ink, fontWeight: 950, fontSize: 20 }}>
                    {value}
                  </div>
                </div>
              ))}
            </div>

            {vaultCreditQuote.spendable === false ? (
              <div style={noticeCard("info")}>
                This is a non-spendable Shadow/Pilot preview. No credits can be taken and no Vault block will be opened.
              </div>
            ) : !vaultCreditQuote.has_sufficient_balance ? (
              <div style={noticeCard("error")}>
                You do not have enough Pipeline Credits for this quote. No credits were taken and no Vault block was opened.
              </div>
            ) : (
              <div style={noticeCard("info")}>
                This quote uses Vault price version {vaultCreditQuote.service_version || vaultCreditQuote.service_version_id || "recorded by GSN"} and expires {safeDateTime(vaultCreditQuote.expires_at) || "in 15 minutes"}. A later operator price change will not rewrite this accepted quote.
              </div>
            )}

            <StableButton
              kind={vaultCreditQuoteAgreed ? "primary" : "secondary"}
              onClick={() => setVaultCreditQuoteAgreed((current) => !current)}
              disabled={vaultFeatureOff || vaultCreditQuote.spendable === false || !vaultCreditQuote.has_sufficient_balance || spendingPipelineCredits}
              debugId="vault-control.agree-pipeline-credit-quote"
              style={{ minHeight: 56, width: "100%" }}
            >
              {vaultCreditQuoteAgreed
                ? `Agreed: use ${vaultCreditQuote.total_credit_cost} Pipeline Credits`
                : `Agree to use ${vaultCreditQuote.total_credit_cost} Pipeline Credits`}
            </StableButton>

            <PrimaryButton
              onClick={() => void spendVaultPipelineCredits()}
              disabled={
                vaultFeatureOff ||
                vaultCreditQuote.spendable === false ||
                !vaultCreditQuoteAgreed ||
                !vaultCreditQuote.has_sufficient_balance ||
                spendingPipelineCredits
              }
              busy={spendingPipelineCredits}
              busyLabel="Checking and unlocking..."
              debugId="vault-control.spend-pipeline-credits"
              style={{ minHeight: 60, width: "100%" }}
            >
              Check balance, use credits and unlock
            </PrimaryButton>

            <SubtleButton
              onClick={() => {
                setVaultCreditQuote(null);
                setVaultCreditQuoteAgreed(false);
                setOpenVaultPanels((prev) => ({ ...prev, activation: true, payment: false }));
              }}
              disabled={spendingPipelineCredits}
              debugId="vault-control.change-credit-quote"
            >
              Change position selection
            </SubtleButton>
          </div>
        ) : activeVaultPayment ? (
          <>
            <div style={{ marginTop: 14, display: "grid", gridTemplateColumns: isCompact ? "1fr" : "1fr 1fr", gap: 14 }}>
              {[vaultPaymentTransferLines.slice(0, Math.ceil(vaultPaymentTransferLines.length / 2)), vaultPaymentTransferLines.slice(Math.ceil(vaultPaymentTransferLines.length / 2))].map((group, groupIndex) => (
                <div key={groupIndex} style={{ border: "1px solid rgba(23,58,92,0.14)", borderRadius: 18, overflow: "hidden", background: "linear-gradient(180deg, #FFFFFF 0%, #F7FBFF 100%)", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.88)" }}>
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
                onClick={() => void copyVaultPaymentInstruction()}
                style={brandActionButton("secondary", vaultPaymentTransferLines.length === 0)}
                debugId="vault-control.copy-payment-details"
              >
                Copy payment details
              </SecondaryButton>
              <SubtleButton
                onClick={() => void loadPage()}
                style={brandActionButton("soft")}
                debugId="vault-control.check-payment-status"
              >
                {labelWithIcon("search", "Check payment status")}
              </SubtleButton>
            </div>
            <PaymentProofSubmissionPanel
              payment={activeVaultPayment as any}
              clanId={Number(shop?.clan_id || selectedClanId || (activeVaultPayment as any)?.clan_id || 0)}
              compact={isCompact}
              title="Upload proof after transfer"
              debugIdPrefix="vault-control.payment-proof"
              onNotice={(tone, text) => showNotice(tone, text)}
              onUploaded={async (updated) => {
                setVaultInstruction(updated as ExpectedPaymentRecord);
                await loadPage();
              }}
            />
          </>
        ) : (
          <div style={{ marginTop: 14, ...noticeCard("info") }}>
            Choose an available position above, then request the exact Pipeline Credit quote. No credits are taken until you review and agree to that server quote.
          </div>
        ) : null}
      </section>

      ) : null}

      <section
        id="vault-private-block-room"
        data-vault-panel="blocks"
        data-vault-offer-panel="true"
        style={{ display: "none", ...vaultLightPanel(), order: vaultPhonePanelOrder("blocks") }}
      >
        {panelHeader(
          "blocks",
          3,
          "My six video positions",
          `${confirmedVaultSlots} / ${VAULT_SLOT_LIMIT} active. Locked positions remain visible until activated.`
        )}
        {openVaultPanels.blocks ? (
          <div style={{ marginTop: 14, display: "grid", gridTemplateColumns: isCompact ? "1fr" : "1fr 1fr", gap: 16 }}>
            <div style={{ ...innerCard("linear-gradient(180deg, #FFFFFF 0%, #F1F7FD 100%)"), border: "1px solid rgba(23,58,92,0.14)" }}>
          <div style={stepTitle()}><span style={stepBadge()}>3</span>Choose a position</div>
          <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
            <span style={badge(true)}>Active position</span><span style={badge(false)}>Locked</span><span style={badge(false)}>Empty</span>
          </div>
          {confirmedVaultSlots <= 0 ? (
            <div style={{ marginTop: 14, ...noticeCard("info") }}>
              {pipelinePilotWaived ? "No Vault position is open yet. Start the free pilot above." : "No Vault position is open yet. Review the credit cost above to continue."}
            </div>
          ) : null}
          <div style={{ marginTop: 14, display: "grid", gap: 8 }}>
            {vaultInnerSlots.map((item, index) => {
              const slotNumber = index + 1;
              const selected = selectedSlot === slotNumber;
              const active = activeVaultSlotNumbers.has(slotNumber);
              const lessonLabel = firstTruthy(item?.name, `Lesson ${slotNumber}`);
              return (
                <StableButton
                  key={slotNumber}
                  kind={selected ? "primary" : "secondary"}
                  onClick={() => {
                    setSelectedSlot(slotNumber);
                    if (!active) {
                      showNotice("info", `Position #${slotNumber} is locked. Use Pipeline Credits to activate it before adding content.`);
                      return;
                    }
                    openLessonEditorForPosition(slotNumber);
                  }}
                  style={{
                    ...slotChoiceButton(selected),
                    minHeight: 64,
                    display: "grid",
                    gridTemplateColumns: "minmax(0,1fr) auto",
                    alignItems: "center",
                    gap: 12,
                    textAlign: "left",
                    padding: "10px 12px",
                    opacity: active ? 1 : 0.82,
                    border: selected
                      ? "1px solid rgba(8,48,110,0.46)"
                      : active
                        ? "1px solid rgba(12,79,168,0.22)"
                        : "1px solid rgba(9,27,46,0.12)",
                  }}
                    debugId={`vault-control.block-slot.${slotNumber}.select`}
                  >
                  <span style={{ display: "grid", gap: 3 }}>
                    <span style={{ fontSize: 15, fontWeight: 950 }}>Position {slotNumber}</span>
                    <span style={{ fontSize: 12, fontWeight: 800, opacity: 0.9 }}>{!active ? "Locked" : item ? `Active · ${lessonLabel}` : "Empty"}</span>
                  </span>
                  <span style={{ fontSize: 12, fontWeight: 900, opacity: 0.9, whiteSpace: "nowrap" }}>{!active ? "Locked" : item ? "Edit lesson" : "Add lesson"}</span>
                </StableButton>
              );
            })}
          </div>
          <div style={{ marginTop: 14, ...vaultDisciplineCard(), background: "linear-gradient(145deg, #EEF6FF 0%, #FFFFFF 100%)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <div>
                <div style={{ color: gmfnBrand.colors.ink, fontSize: 17, fontWeight: 950 }}>Seminar option</div>
                <div style={{ marginTop: 4, ...helperText() }}>Use any active video position for a recorded seminar, or arrange an external teaching session.</div>
              </div>
              <GsnRealisticIcon name="media-video" size={32} label="Seminar option" />
            </div>
            <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: isCompact ? "1fr" : "repeat(2, minmax(0, 1fr))", gap: 8 }}>
              <StableButton
                kind="secondary"
                onClick={() => openVaultHubPanel("teaching")}
                debugId="vault-control.block-slot.arrange-session"
                style={{ minHeight: 44 }}
              >
                Arrange external session
              </StableButton>
              <StableButton
                kind="primary"
                onClick={() => openLessonEditorForPosition(selectedSlot)}
                disabled={vaultFeatureOff || creatingPayment || spendingPipelineCredits}
                debugId="vault-control.block-slot.record-lesson"
                style={{ minHeight: 44 }}
              >
                Record lesson
              </StableButton>
            </div>
          </div>
        </div>

        <div style={{ ...innerCard("linear-gradient(180deg, #FFFFFF 0%, #F1F7FD 100%)"), border: "1px solid rgba(23,58,92,0.14)" }}>
          <div style={stepTitle()}>
            <span style={stepBadge()}>4</span>
            {labelWithIcon("lock", "Selected private position")}
          </div>
          <div style={{ marginTop: 14, borderRadius: 18, overflow: "hidden", minHeight: 160, background: gmfnBrand.gradients.hero }}>
            {selectedProduct ? (
              <SpotlightMediaFrame
                imageUrl={resolveAssetSrc(selectedProduct.image_url)}
                videoUrl={resolveAssetSrc(selectedProduct.video_url)}
                videoPoster={resolveAssetSrc(selectedProduct.image_url) || undefined}
                alt={firstTruthy(selectedProduct.name, `Vault position #${selectedSlot}`)}
                frameStyle={{ width: "100%", height: "100%", minHeight: 160, borderRadius: 18, border: "none" }}
                mediaStyle={{ width: "100%", height: "100%", objectFit: "cover" }}
                autoPlayVideo={Boolean(selectedProduct.video_url)}
                mutedVideo={Boolean(selectedProduct.video_url)}
                loopVideo={Boolean(selectedProduct.video_url)}
                showAudioUnlock={Boolean(selectedProduct.video_url)}
                audioUnlockLabel="Sound on"
              />
            ) : (
              <div style={{ height: 160, display: "grid", placeItems: "center", color: "#FFFFFF", fontWeight: 950 }}>{selectedSeatIsActive ? `Position #${selectedSlot} is empty` : `Position #${selectedSlot} is locked`}</div>
            )}
          </div>
          <div style={{ marginTop: 14, color: gmfnBrand.colors.ink, fontSize: 24, fontWeight: 950 }}>Position #{selectedSlot}</div>
          <div style={{ marginTop: 8, display: "flex", gap: 8, flexWrap: "wrap" }}>
            <span style={badge(selectedSeatIsActive)}>{selectedSeatIsActive ? "Active position" : "Locked"}</span>
            <span style={badge(Boolean(selectedProduct))}>{selectedProduct ? "In use" : "Empty"}</span>
            <span style={badge(false)}>Private Vault</span>
          </div>
          <div style={{ marginTop: 12, ...helperText() }}>
            {selectedProduct ? firstTruthy(selectedProduct.description, "This private position has no note yet.") : selectedSeatIsActive ? "Add the private content for this position. Use a picture, a short video, or both." : "Activate this position with Pipeline Credits before adding content."}
          </div>
          <div style={{ marginTop: 14 }}>
            {!selectedSeatIsActive ? (
              <SecondaryButton
                onClick={() => showNotice("info", `Activate Vault position #${selectedSlot} with Pipeline Credits above before adding content.`)}
                style={brandActionButton("secondary")}
                debugId="vault-control.selected-block.locked"
              >
                Locked until activated
              </SecondaryButton>
            ) : selectedProduct ? (
              <div style={actionGrid(isCompact, 160)}>
                <PrimaryButton
                  onClick={() => startEdit(selectedProduct, selectedSlot)}
                  disabled={vaultFeatureOff}
                  style={brandActionButton("primary", vaultFeatureOff)}
                  debugId="vault-control.selected-block.edit"
                >
                  Edit position #{selectedSlot}
                </PrimaryButton>
                <SecondaryButton
                  onClick={() => void deleteProduct(selectedProduct)}
                  disabled={savingProduct}
                  busy={savingProduct}
                  busyLabel="Deleting..."
                  style={brandActionButton("secondary", savingProduct)}
                  debugId="vault-control.selected-block.delete"
                >
                  Delete permanently
                </SecondaryButton>
              </div>
            ) : (
              <PrimaryButton
                onClick={() => startAdd(selectedSlot)}
                disabled={vaultFeatureOff}
                style={{ ...brandActionButton("primary", vaultFeatureOff), width: "100%" }}
                debugId="vault-control.selected-block.add"
              >
                Add lesson
              </PrimaryButton>
            )}
          </div>
        </div>
          </div>
        ) : null}
      </section>

      <section
        data-vault-panel="link"
        data-vault-link-panel="true"
        style={{ display: "none", ...vaultLightPanel(), order: vaultPhonePanelOrder("link") }}
      >
        {panelHeader(
          "link",
          5,
          "Lesson access link",
          selectedBlockPrimaryLink ? `${selectedBlockLinkStatus}. Position #${selectedSlot} link is available.` : `No link yet for Position #${selectedSlot}.`
        )}
        {openVaultPanels.link ? (
        <>
        <div style={{ marginTop: 10, ...helperText() }}>
          Share Position #{selectedSlot} only. The viewer sees this offer, your shop identity, and the link expiry. No other Vault position opens from this link.
        </div>
        {vaultFeatureOff ? (
          <div style={{ marginTop: 12, ...noticeCard("error") }}>
            {vaultFeatureOffText}
          </div>
        ) : null}
        <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
          <span style={badge(Boolean(selectedBlockPrimaryLink))}>{selectedBlockPrimaryLink ? selectedBlockLinkStatus : "No link"}</span>
          <span style={badge(Boolean(selectedProduct))}>{selectedProduct ? `Lesson #${selectedProduct.id}` : "No lesson yet"}</span>
          {selectedProduct?.vault_block_id ? <span style={badge(true)}>Position record #{selectedProduct.vault_block_id}</span> : null}
        </div>
        {selectedBlockPrimaryLink ? (
          <div style={{ marginTop: 8, ...helperText() }}>
            {selectedBlockLinkedAt ? `Created: ${safeDateTime(selectedBlockLinkedAt)}. ` : ""}Expires: {safeDateTime(selectedBlockLinkExpiresAt) || "No expiry returned yet"}.
          </div>
        ) : null}
        <div style={{ marginTop: 14, ...actionGrid(isCompact, 150) }}>
          <PrimaryButton
            onClick={() => {
              if (identityBlocked) {
                showNotice("info", "Complete identity review before sharing private Vault links.");
                return;
              }
              if (vaultFeatureOff) {
                showNotice("error", vaultFeatureOffText);
                return;
              }
              if (!selectedSeatIsActive) {
                showNotice("info", `Position #${selectedSlot} is locked. Activate it before creating a private link.`);
                return;
              }
              if (!selectedProduct) {
                showNotice("info", `Add lesson content to position #${selectedSlot} before creating its link.`);
                return;
              }
              void createViewingLink();
            }}
            disabled={vaultFeatureOff || creatingLink}
            style={{ ...brandActionButton("primary", vaultFeatureOff || creatingLink), gridColumn: isCompact ? "auto" : "1 / -1" }}
            busy={creatingLink}
            busyLabel="Creating link..."
            debugId="vault-control.link.create-or-replace"
          >
            {creatingLink ? "Creating link..." : selectedBlockPrimaryLink ? "Replace lesson link" : "Create lesson link"}
          </PrimaryButton>
          <SubtleButton
            onClick={() => void copySelectedBlockLink()}
            style={brandActionButton("soft", !selectedBlockLinkUrl)}
            debugId="vault-control.link.copy"
          >
            Copy lesson link
          </SubtleButton>
          <SocialTagShareButton
            target={buildVaultSocialShareTarget()}
            disabled={!selectedBlockLinkUrl}
            buttonLabel="Share block"
            stableHeight={54}
            debugId="vault-control.link.social-share"
            onResult={(tone, text) => showNotice(tone, text)}
            style={brandActionButton("secondary", !selectedBlockLinkUrl)}
          />
          <SecondaryButton
            onClick={openSelectedBlockLink}
            style={brandActionButton("secondary", !selectedBlockLinkUrl)}
            debugId="vault-control.link.open-private-view"
          >
            Open private view
          </SecondaryButton>
          <SecondaryButton
            onClick={() => selectedBlockPrimaryLink ? void extendLink(selectedBlockPrimaryLink) : showNotice("info", "Create this lesson link before extending it.")}
            disabled={vaultFeatureOff || Boolean(selectedBlockPrimaryLink && busyLinkId === firstTruthy(selectedBlockPrimaryLink.id))}
            busy={Boolean(selectedBlockPrimaryLink && busyLinkId === firstTruthy(selectedBlockPrimaryLink.id))}
            busyLabel="Extending..."
            style={brandActionButton("secondary", vaultFeatureOff || Boolean(selectedBlockPrimaryLink && busyLinkId === firstTruthy(selectedBlockPrimaryLink.id)))}
            debugId="vault-control.link.extend"
          >
            Extend link
          </SecondaryButton>
          <SecondaryButton
            onClick={() => selectedBlockPrimaryLink ? void revokeLink(selectedBlockPrimaryLink) : showNotice("info", "There is no lesson link to revoke yet.")}
            disabled={Boolean(selectedBlockPrimaryLink && busyLinkId === firstTruthy(selectedBlockPrimaryLink.id)) || vaultLinkStatus(selectedBlockPrimaryLink) === "revoked"}
            busy={Boolean(selectedBlockPrimaryLink && busyLinkId === firstTruthy(selectedBlockPrimaryLink.id))}
            busyLabel="Revoking..."
            style={brandActionButton("secondary", Boolean(selectedBlockPrimaryLink && busyLinkId === firstTruthy(selectedBlockPrimaryLink.id)) || vaultLinkStatus(selectedBlockPrimaryLink) === "revoked")}
            debugId="vault-control.link.revoke"
          >
            Revoke link
          </SecondaryButton>
        </div>
        </>
        ) : null}
      </section>

      </div>

      {editorOpen ? (
        <section data-vault-offer-editor="true" style={{ ...vaultLightPanel(), order: isCompact ? 1 : undefined }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
            {[
              [1, "Lesson details"],
              [2, "Preview & publish"],
            ].map(([step, label]) => (
              <div key={step} style={{ padding: "10px 12px", borderRadius: 12, background: vaultWizardStep >= Number(step) ? "#E8F2FF" : "#F4F7FA", color: vaultWizardStep >= Number(step) ? "#0B56B8" : "#536B82", fontSize: 12, fontWeight: 900 }}>
                {vaultWizardStep > Number(step) ? "✓ " : `${step}. `}{label}
              </div>
            ))}
          </div>
          <div style={{ display: "none" }}>
            {vaultWizardStep === 1 ? "Step 1 of 2 · Lesson information" : "Step 2 of 2 · Review and finish"}
          </div>
          <div style={{ marginTop: 8, ...helperText() }}>
            {vaultWizardStep === 1
              ? "Choose a category, upload the lesson, and add its details."
              : "Check the free preview, PC cost, and renewal, then publish."}
          </div>
          {vaultFeatureOff ? <div style={{ marginTop: 12, ...noticeCard("error") }}>{vaultFeatureOffText}</div> : null}
          {formNotice ? <div style={{ marginTop: 12, ...noticeCard(formNotice.tone) }}>{formNotice.text}</div> : null}
          <div style={{ marginTop: 14, display: vaultWizardStep === 1 ? "grid" : "none", gridTemplateColumns: isCompact ? "1fr" : "minmax(0,1fr) 320px", gap: 14 }}>
            <div style={{ ...innerCard("linear-gradient(180deg, #FFFFFF 0%, #F1F7FD 100%)"), border: "1px solid rgba(23,58,92,0.14)" }}>
              <div style={{ display: "grid", gap: 12 }}>
                <div style={{ ...fieldLabelStyle(), gap: 8 }}>
                  Category
                  <div style={{ display: "grid", gridTemplateColumns: isCompact ? "repeat(2, minmax(0, 1fr))" : "repeat(6, minmax(0, 1fr))", gap: 8 }}>
                    {VAULT_CATEGORY_OPTIONS.map(({ slot: slotNumber, label }) => {
                      const occupied = Boolean(vaultInnerSlots[slotNumber - 1]);
                      return (
                        <StableButton
                          key={slotNumber}
                          type="button"
                          kind={selectedSlot === slotNumber ? "primary" : "secondary"}
                          debugId={`vault-control.category.${slotNumber}`}
                          aria-pressed={selectedSlot === slotNumber}
                          disabled={vaultFeatureOff}
                          onClick={() => {
                            setSelectedSlot(slotNumber);
                            if (occupied && Number(editingProductId || 0) !== Number(vaultInnerSlots[slotNumber - 1]?.id || 0)) {
                              startEdit(vaultInnerSlots[slotNumber - 1] as ProductRecord, slotNumber);
                            }
                          }}
                          style={{ ...slotChoiceButton(selectedSlot === slotNumber, isCompact) }}
                        >
                          <span>{label}</span>
                            <small>{occupied ? "Used" : "Available"}</small>
                        </StableButton>
                      );
                    })}
                  </div>
                </div>
                <label style={fieldLabelStyle()}>
                  Preview hosting
                  <select
                    value={vaultRetentionDays}
                    onChange={(event) => setVaultRetentionDays(Number(event.target.value) as VaultPreviewRetentionDays)}
                    style={inputStyle()}
                  >
                    <option value={1}>1 day</option>
                    <option value={7}>1 week</option>
                    <option value={14}>2 weeks</option>
                    <option value={30}>1 month</option>
                    <option value={365}>1 year</option>
                  </select>
                  <span style={{ ...brandHelperText(), fontSize: 12 }}>
                    How long should the free preview stay available?
                  </span>
                </label>
                <label style={fieldLabelStyle()}>
                  Make a video
                  <input
                    data-gmfn-action-root="true"
                    data-cta-id="vault-control.editor.make-video"
                    type="file"
                    accept="video/*,.mp4,.webm,.mov"
                    capture="environment"
                    onChange={(event) => void prepareVideo(event.target.files?.[0] || null)}
                    style={inputStyle()}
                  />
                  <span style={{ ...brandHelperText(), fontSize: 12 }}>
                    Record a new lesson video with your phone camera.
                  </span>
                </label>
                <label style={fieldLabelStyle()}>
                  Choose a video
                  <input
                    data-gmfn-action-root="true"
                    data-cta-id="vault-control.editor.choose-video"
                    type="file"
                    accept="video/*,.mp4,.webm,.mov"
                    onChange={(event) => void prepareVideo(event.target.files?.[0] || null)}
                    style={inputStyle()}
                  />
                  <span style={{ ...brandHelperText(), fontSize: 12 }}>
                    Upload a lesson video that is already saved on your phone or computer.
                  </span>
                </label>
                <label style={fieldLabelStyle()}>
                  Add a poster (optional)
                  <input
                    data-gmfn-action-root="true"
                    data-cta-id="vault-control.editor.poster-file"
                    type="file"
                    accept="image/*,.jpg,.jpeg,.png,.webp"
                    onChange={(event) => void prepareImage(event.target.files?.[0] || null)}
                    style={inputStyle()}
                  />
                  <span style={{ ...brandHelperText(), fontSize: 12 }}>
                    Attach a picture or poster to announce the lesson. The video remains optional until you are ready to add it.
                  </span>
                </label>
                <div style={{ ...brandHelperText(), fontSize: 12 }}>
                  {VAULT_VIDEO_QUALITY_GUIDANCE} Free preview maximum: 3 minutes. Source maximum: 10 minutes.
                </div>
                {selectedVideoFile ? (
                  <>
                  <div style={{ ...brandHelperText(), fontSize: 12 }}>
                    Original length: <strong>{formatVideoDuration(originalVideoDurationSeconds)}</strong>. Preview maximum: 3 minutes.
                    {originalVideoDurationSeconds == null ? " GSN will verify the original length securely before calculating the quote." : ""}
                  </div>
                  <VideoSoundEditor
                    value={videoSound}
                    onChange={setVideoSound}
                    disabled={preparingVideo || savingProduct}
                    debugIdPrefix="vault-control.editor.video-sound"
                  />
                  <SecondaryButton
                    type="button"
                    onClick={() => {
                      setSelectedVideoFile(null);
                      setOriginalVideoDurationSeconds(null);
                      setVideoUrlInput("");
                      setVideoPreviewUrl("");
                      setVideoSound(null);
                    }}
                    fullWidth
                    debugId="vault-control.editor.remove-video"
                  >
                    Remove video
                  </SecondaryButton>
                  </>
                ) : (
                  <div style={{ ...brandHelperText(), fontSize: 12 }}>
                    Choose the full lesson video. GSN will prepare the free preview from it.
                  </div>
                )}
                {selectedImageFile ? (
                  <>
                    <div style={{ ...brandHelperText(), fontSize: 12 }}>
                      Poster ready: <strong>{selectedImageFile.name}</strong>
                    </div>
                    <SecondaryButton
                      type="button"
                      onClick={() => {
                        setSelectedImageFile(null);
                        setImagePreviewUrl(firstTruthy(imageUrlInput));
                      }}
                      fullWidth
                      debugId="vault-control.editor.remove-poster"
                    >
                      Remove poster
                    </SecondaryButton>
                  </>
                ) : null}
                <label style={fieldLabelStyle()}>
                  Title
                  <input value={productName} onChange={(event) => setProductName(event.target.value)} placeholder="Example: Practical production lesson" style={inputStyle()} />
                </label>
                <label style={fieldLabelStyle()}>
                  Description
                  <textarea value={productDescription} onChange={(event) => setProductDescription(event.target.value)} placeholder="What is included and who is it for?" style={textAreaStyle()} />
                </label>
                <div style={{ ...fieldLabelStyle(), gap: 8 }}>
                  Full lesson price (private sale)
                  <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 120px", gap: 8 }}>
                    <input value={productPrice} onChange={(event) => setProductPrice(event.target.value)} inputMode="decimal" placeholder="Optional reference amount" style={inputStyle()} />
                    <select value={productCurrency} onChange={(event) => setProductCurrency(event.target.value)} style={inputStyle()}>
                      <option value="NGN">NGN</option>
                      <option value="GBP">GBP</option>
                    </select>
                  </div>
                  <span style={{ ...brandHelperText(), fontSize: 12 }}>Private price only. GSN does not collect it or take commission.</span>
                </div>
                <div style={actionGrid(isCompact, 160)}>
                  <PrimaryButton
                    onClick={() => void submitProduct()}
                    disabled={vaultFeatureOff || savingProduct || Boolean(videoSound && !videoSound.rightsConfirmed)}
                    busy={preparingImage || preparingVideo || savingProduct}
                    busyLabel={preparingImage || preparingVideo ? "Preparing media..." : "Saving..."}
                    style={brandActionButton("primary", vaultFeatureOff || savingProduct)}
                    debugId="vault-control.editor.save"
                  >
                    {preparingImage || preparingVideo
                      ? "Preparing media..."
                      : savingProduct
                        ? "Saving lesson..."
                        : "Save and continue"}
                  </PrimaryButton>
                  <SecondaryButton
                    onClick={() => { resetProductForm(); setEditorOpen(false); }}
                    style={brandActionButton("secondary")}
                    debugId="vault-control.editor.close"
                  >
                    Back
                  </SecondaryButton>
                </div>
              </div>
            </div>
            <div style={{ ...innerCard("linear-gradient(145deg, #071424 0%, #0D2640 48%, #173A5C 100%)"), border: "1px solid rgba(243,208,106,0.20)" }}>
              <div style={{ ...sectionLabel(), color: gmfnBrand.colors.gold }}>
                {labelWithIcon("eye", "Preview")}
              </div>
              <div style={{ marginTop: 12, borderRadius: 18, overflow: "hidden", minHeight: 220, background: "#061827" }}>
                {firstTruthy(videoPreviewUrl, videoUrlInput) ? (
                  <SpotlightMediaFrame
                    imageUrl={resolveAssetSrc(firstTruthy(imagePreviewUrl, imageUrlInput))}
                    videoUrl={resolveAssetSrc(firstTruthy(videoPreviewUrl, videoUrlInput))}
                    videoPoster={resolveAssetSrc(firstTruthy(imagePreviewUrl, imageUrlInput)) || undefined}
                    alt={firstTruthy(productName, "Vault preview")}
                    frameStyle={{ width: "100%", minHeight: 220, height: 220, borderRadius: 18, border: "none" }}
                    mediaStyle={{ width: "100%", height: "100%", objectFit: "cover" }}
                    autoPlayVideo
                    mutedVideo
                    loopVideo
                    preloadVideo="auto"
                    showVideoControls
                    showAudioUnlock
                    audioUnlockLabel="Sound on"
                  />
                ) : firstTruthy(imagePreviewUrl, imageUrlInput) ? (
                  <img src={resolveAssetSrc(firstTruthy(imagePreviewUrl, imageUrlInput))} alt="Vault preview" style={{ width: "100%", height: 220, objectFit: "cover", display: "block" }} />
                ) : (
                  <div style={{ height: 220, display: "grid", placeItems: "center", color: "#FFFFFF", fontWeight: 900 }}>Preview appears here</div>
                )}
              </div>
            </div>
          </div>
          {vaultWizardStep === 2 ? (
            <div style={{ marginTop: 14, display: "grid", gap: 12 }}>
              <div style={{ ...innerCard("linear-gradient(180deg, #FFFFFF 0%, #F1F7FD 100%)"), border: "1px solid rgba(23,58,92,0.14)" }}>
                <div style={{ color: gmfnBrand.colors.ink, fontSize: 19, fontWeight: 950 }}>{firstTruthy(productName, `Vault position #${selectedSlot}`)}</div>
                <div style={{ marginTop: 6, ...helperText() }}>{firstTruthy(productDescription, "No lesson description added.")}</div>
                <div style={{ marginTop: 10, ...helperText() }}>{VAULT_CATEGORY_OPTIONS.find((option) => option.slot === selectedSlot)?.label || `Category ${selectedSlot}`} · One free preview will be prepared from the selected video.</div>
              </div>
              {selectedProduct?.id && selectedProduct.vault_block_id ? (
                <VaultPreviewHostingPanel
                  productId={Number(selectedProduct.id)}
                  blockId={Number(selectedProduct.vault_block_id)}
                  productName={selectedProduct.name}
                  sourceFile={selectedVideoFile}
                  autoQuote
                  retentionDays={vaultRetentionDays}
                  onRetentionDaysChange={setVaultRetentionDays}
                  autoRenewEnabled={vaultAutoRenewEnabled}
                  onAutoRenewEnabledChange={setVaultAutoRenewEnabled}
                  compact={isCompact}
                  disabled={vaultFeatureOff || savingProduct}
                  onNotice={(tone, text) => showNotice(tone, text)}
                  onPublished={async (lease) => {
                    await attachVaultCoverAfterPreview(lease);
                    await loadPage();
                  }}
                />
              ) : (
                <div style={{ ...noticeCard("error") }}>The lesson record was not returned after saving. Do not debit anything; go back and retry.</div>
              )}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
