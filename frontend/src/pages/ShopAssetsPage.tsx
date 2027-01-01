import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PageTopNav from "../components/PageTopNav";
import GSNBrandMark from "../components/GSNBrandMark";
import SocialTagShareButton from "../components/SocialTagShareButton";
import UniversalShopSignboard from "../components/shop/UniversalShopSignboard";
import {
  PrimaryButton,
  SecondaryButton,
  StableButton,
  StableCtaLink,
  StableDisclosureSummary,
  SubtleButton,
} from "../components/StableButton";
import SpotlightMediaFrame from "../components/SpotlightMediaFrame";
import ShopVoiceNotePlayer from "../components/ShopVoiceNotePlayer";
import VoiceNoteRecorder from "../components/VoiceNoteRecorder";
import VideoSoundEditor from "../components/VideoSoundEditor";
import {
  institutionalInnerCard,
  institutionalPageCard,
  institutionalSoftCard,
  institutionalStatTile,
} from "../lib/institutionalSurface";
import { GsnLegacyIcon, type GsnIconName } from "../components/GsnLegacyIcon";
import { resolveCtaTarget, type CtaIntent } from "../lib/ctaTargets";
import {
  buildGsnPublicShopLinkMessage,
} from "../lib/gsnSnapshotPaper";
import {
  OWNER_SHOP_HASHES,
  PAID_REPOST_HASH,
  SHOP_DIARY_SPOTLIGHT_HANDOFF_STORAGE_KEY,
} from "../lib/ownerShopHandles";
import {
  getMe,
  getMyMarketplaceShop,
  getPublicMarketplaceShopByGmfnId,
  getMyShopDiaryEntries,
  createShopDiaryEntry,
  requestShopUpdateWritingAssistance,
  requestProductDescriptionAssistance,
  requestPersonalAssistantTranscription,
  createShopDiaryVoiceEntry,
  uploadProductVoice,
  uploadShopWelcomeVoice,
  recordMarketplaceAttentionEvent,
  listProtectedTrades,
  getSelectedClanId,
  listMyCommunityDomains,
  safeCopy,
  type ProtectedTradeRecord,
  type ShopDiaryEntryRecord,
  type ShopUpdateWritingAssistanceResult,
  uploadMarketplaceImageFile as uploadMarketplaceImageFileApi,
  uploadMarketplaceVideoFile as uploadMarketplaceVideoFileApi,
  type MarketplaceVideoSoundOptions,
} from "../lib/api";
import {
  communityDomainFeatureIsOff,
  communityDomainFeatureModeFromPayload,
  communityDomainFeatureOffMessage,
} from "../lib/communityDomainFeaturePolicy";
import {
  publicShopShareStoryUrl,
  publicShopShareUrl,
  publicShopUpdateSocialPreviewUrl,
  publicShopUpdateUrl,
} from "../lib/publicLinks";
import {
  createShopGalleryCoverFromVideo,
  SHOP_GALLERY_IMAGE_UPLOAD_TARGET_BYTES,
} from "../lib/shopGalleryMediaProtocol";
import type { ShareResultChannel, ShareTarget } from "../lib/share";
import {
  forgetShopProductMedia,
  rememberShopProductMedia,
} from "../lib/shopProductMediaCache";
import { preparePublicShopSharePosterFile } from "../lib/publicShopShare";
import { marketplaceGovernanceErrorMessage } from "../lib/structuredErrors";
import { resolveProfileImageUrl } from "../lib/profileImage";
import {
  SPOTLIGHT_MAX_VIDEO_BYTES,
  SPOTLIGHT_PILOT_MAX_VIDEO_SECONDS,
  SPOTLIGHT_VIDEO_QUALITY_GUIDANCE,
} from "../lib/spotlightPilot";
import {
  prepareSpotlightImageFile,
  prepareSpotlightVideoFile,
} from "../lib/spotlightMediaPrep";

type ShopRecord = {
  id: number;
  clan_id?: number | null;
  owner_user_id?: number | null;
  gmfn_id?: string | null;
  owner_gmfn_id?: string | null;
  owner_name?: string | null;
  owner_display_name?: string | null;
  business_name?: string | null;
  name?: string | null;
  description?: string | null;
  whatsapp_number?: string | null;
  telegram_handle?: string | null;
  image_url?: string | null;
  marketplace_name?: string | null;
  clan_name?: string | null;
  community_name?: string | null;
  is_active?: boolean;
  created_at?: string | null;
  shop_product_slots_free?: number | null;
  shop_product_slots_extra?: number | null;
  shop_product_slots_total?: number | null;
  voice_attachment_id?: number | null;
  voice_duration_seconds?: number | null;
  voice_deleted_at?: string | null;
  voice_speaker_name?: string | null;
  voice_speaker_gmfn_id?: string | null;
};

type ProductRecord = {
  id: number;
  shop_id: number;
  clan_id?: number;
  seller_user_id?: number;
  seller_gmfn_id?: string | null;
  name?: string | null;
  description?: string | null;
  price?: string | null;
  currency?: string | null;
  image_url?: string | null;
  image_urls?: string[] | null;
  original_image_url?: string | null;
  enhanced_image_url?: string | null;
  media_enhancement_status?: string | null;
  media_enhancement?: {
    status?: string | null;
    original_image_url_available?: boolean;
    enhanced_image_url_available?: boolean;
  } | null;
  video_url?: string | null;
  original_video_url?: string | null;
  compatible_original_video_url?: string | null;
  enhanced_video_url?: string | null;
  video_enhancement_status?: string | null;
  video_enhancement?: {
    status?: string | null;
    original_video_url_available?: boolean;
    compatible_original_video_url_available?: boolean;
    enhanced_video_url_available?: boolean;
  } | null;
  visibility_mode?: string | null;
  public_block_number?: number | string | null;
  slot_number?: number | string | null;
  is_active?: boolean;
  created_at?: string | null;
  origin_clan_id?: number;
  origin_shop_id?: number;
  origin_shop_name?: string | null;
  shop_product_slots_free?: number | null;
  shop_product_slots_extra?: number | null;
  shop_product_slots_total?: number | null;
  voice_attachment_id?: number | null;
  voice_duration_seconds?: number | null;
  voice_deleted_at?: string | null;
  voice_speaker_name?: string | null;
  voice_speaker_gmfn_id?: string | null;
};

type NoticeTone = "success" | "error" | "info";
type ProductJourneyStep = 1 | 2 | 3;
type CollapseState = {
  guidance: boolean;
  signboard: boolean;
  products: boolean;
  posted: boolean;
};

type ShopAssetsPageProps = {
  embedded?: boolean;
  embeddedSection?: "products" | "diary" | "picture";
  preferredClanId?: number | null;
  preferredGmfnId?: string | null;
  focusedProductReturnPath?: string | null;
  focusedShopReturnPath?: string | null;
  seedShop?: ShopRecord | null;
  seedProducts?: ProductRecord[] | null;
  onProductSaved?: (product: ProductRecord) => void;
  onProductDeleted?: (productId: number) => void;
};

const SHOP_ASSETS_UI_STORAGE_KEY = "gmfn.shopAssets.sections.v2";
const PUBLIC_SHOP_STANDARD_SLOT_COUNT = 12;
const PUBLIC_SHOP_EXTRA_SLOT_LIMIT = 0;
const PUBLIC_SHOP_MAX_SLOT_COUNT =
  PUBLIC_SHOP_STANDARD_SLOT_COUNT + PUBLIC_SHOP_EXTRA_SLOT_LIMIT;
const PUBLIC_GALLERY_VISIBILITY_MODES = new Set([
  "community_visible",
  "public",
  "community",
  "public_gallery",
  "shop_gallery",
]);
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

function safePositiveNumber(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return parsed;
}

function clampPublicShopSlotTotal(value: unknown): number {
  const parsed = Math.floor(safePositiveNumber(value, PUBLIC_SHOP_STANDARD_SLOT_COUNT));
  return Math.min(
    PUBLIC_SHOP_MAX_SLOT_COUNT,
    Math.max(PUBLIC_SHOP_STANDARD_SLOT_COUNT, parsed)
  );
}
function pageCard(bg = "#FFFFFF"): React.CSSProperties {
  return {
    ...institutionalPageCard(bg),
    border: "1px solid rgba(20,52,83,0.24)",
    boxShadow:
      "0 30px 62px rgba(7,20,36,0.12), 0 8px 18px rgba(7,20,36,0.045), inset 0 1px 0 rgba(255,255,255,0.88), inset 0 -14px 28px rgba(18,52,86,0.06)",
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

function statTile(): React.CSSProperties {
  return {
    ...institutionalStatTile(),
    border: "1px solid rgba(20,52,83,0.16)",
  };
}

function sectionLabel(): React.CSSProperties {
  return {
    fontSize: 12,
    color: "#4E6680",
    fontWeight: 900,
    letterSpacing: 0,
    textTransform: "uppercase",
  };
}

function helperText(): React.CSSProperties {
  return {
    color: "#4E6680",
    fontSize: 14,
    lineHeight: 1.75,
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
    background: primary ? "rgba(29,95,212,0.12)" : "rgba(160,178,201,0.18)",
    color: primary ? "#0B63D1" : "#31506D",
    fontSize: 12,
    fontWeight: 900,
    whiteSpace: "normal",
  };
}

function iconBadge(
  icon: GsnIconName,
  label: React.ReactNode,
  primary = false
) {
  return (
    <span style={badge(primary)}>
      <span
        aria-hidden="true"
        style={{
          flex: "0 0 auto",
          width: 20,
          height: 20,
          borderRadius: 7,
          display: "inline-grid",
          placeItems: "center",
          color: primary ? "#F8D876" : "#0B63D1",
          background: "rgba(255,255,255,0.94)",
          border: primary
            ? "1px solid rgba(226,192,106,0.30)"
            : "1px solid rgba(13,95,168,0.14)",
          boxShadow:
            "0 7px 14px rgba(6,24,39,0.08), inset 0 1px 0 rgba(255,255,255,0.96)",
        }}
      >
        <GsnLegacyIcon name={icon} size={18} />
      </span>
      <span>{label}</span>
    </span>
  );
}

function labelWithIcon(icon: GsnIconName, label: React.ReactNode) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 7,
        minWidth: 0,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          flex: "0 0 auto",
          width: 22,
          height: 22,
          borderRadius: 8,
          display: "inline-grid",
          placeItems: "center",
          color: "#0B63D1",
          background: "rgba(255,255,255,0.94)",
          border: "1px solid rgba(13,95,168,0.14)",
          boxShadow:
            "0 8px 16px rgba(6,24,39,0.08), inset 0 1px 0 rgba(255,255,255,0.96)",
        }}
      >
        <GsnLegacyIcon name={icon} size={18} />
      </span>
      <span>{label}</span>
    </span>
  );
}

function ownerActionGrid(isCompact: boolean): React.CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: isCompact ? "1fr" : "repeat(auto-fit, minmax(148px, 1fr))",
    gridAutoRows: isCompact ? "56px" : "48px",
    gap: isCompact ? 12 : 10,
    alignItems: "stretch",
    overflowAnchor: "none",
  };
}

function workbenchActionGrid(isCompact: boolean): React.CSSProperties {
  return {
    ...ownerActionGrid(isCompact),
    gridTemplateColumns: isCompact
      ? "repeat(2, minmax(0, 1fr))"
      : "repeat(auto-fit, minmax(148px, 1fr))",
    gap: isCompact ? 8 : 10,
  };
}

function inputStyle(): React.CSSProperties {
  return {
    width: "100%",
    minHeight: 44,
    borderRadius: 14,
    border: "1px solid rgba(122,152,195,0.20)",
    background: "linear-gradient(180deg, #FFFFFF 0%, #EEF5FF 100%)",
    padding: "11px 12px",
    fontSize: 14,
    color: "#0B1F33",
    outline: "none",
    boxSizing: "border-box",
  };
}

function textAreaStyle(): React.CSSProperties {
  return {
    ...inputStyle(),
    minHeight: 96,
    resize: "vertical",
    lineHeight: 1.6,
  };
}

function noticeCard(tone: NoticeTone): React.CSSProperties {
  if (tone === "success") {
    return {
      ...softCard("#F3FBF5"),
      color: "#166534",
      border: "1px solid rgba(34,197,94,0.16)",
      fontWeight: 800,
    };
  }

  if (tone === "error") {
    return {
      ...softCard("#FEF2F2"),
      color: "#991B1B",
      border: "1px solid rgba(239,68,68,0.16)",
      fontWeight: 800,
    };
  }

  return {
    ...softCard("#F8FBFF"),
    color: "#24415C",
    border: "1px solid rgba(11,31,51,0.08)",
    fontWeight: 800,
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

function writeLocalJSON(key: string, value: unknown) {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

function defaultCollapseState(): CollapseState {
  return {
    guidance: true,
    signboard: false,
    products: false,
    posted: true,
  };
}

function routeTarget(intent: CtaIntent, communityId: number, debugId: string): string {
  return resolveCtaTarget(intent, { communityId, debugId }).to as string;
}
const SHOP_DIARY_CONFIRMED_TRADE_STATES = new Set([
  "MUTUALLY_CONFIRMED",
  "PROVIDER_REPORTED_COMPLETED",
  "REQUESTER_REPORTED_RECEIVED",
]);

type ShopDiarySpotlightHandoffPayload = {
  source: "shop_diary";
  diaryEntryId: number;
  title: string;
  message: string;
  imageUrl?: string | null;
  videoUrl?: string | null;
  productId?: number | null;
  productName?: string | null;
  evidenceClass?: string | null;
  evidenceLabel?: string | null;
  occurredAt?: string | null;
  shopName?: string | null;
  createdAt: string;
};

function isConfirmedShopTradeForDiary(
  trade: ProtectedTradeRecord,
  shopId: number | null | undefined
): boolean {
  const tradeShopId = Number(trade?.shop_id || 0);
  const targetShopId = Number(shopId || 0);
  if (!tradeShopId || !targetShopId || tradeShopId !== targetShopId) return false;
  return SHOP_DIARY_CONFIRMED_TRADE_STATES.has(safeStr(trade?.derived_outcome_state));
}

function protectedTradeOptionLabel(trade: ProtectedTradeRecord): string {
  const code = firstTruthy(trade?.trade_code, trade?.id ? `Trade #${trade.id}` : "Trade Evidence");
  const item = firstTruthy(trade?.item_title, trade?.terms_summary);
  const outcome = firstTruthy(trade?.derived_outcome_label, trade?.derived_outcome_state);
  return [code, item, outcome].filter(Boolean).join(" - ");
}

function appendShopDiarySpotlightHandoff(to: string, entryId: number): string {
  const [baseAndQuery] = to.split("#");
  const params = new URLSearchParams();
  params.set("spotlight_source", "shop_diary");
  params.set("diary_entry_id", String(entryId));
  const separator = baseAndQuery.includes("?") ? "&" : "?";
  return `${baseAndQuery}${separator}${params.toString()}#${OWNER_SHOP_HASHES.freeSpotlight}`;
}

function buildShopDiarySpotlightHandoffPayload(
  entry: ShopDiaryEntryRecord,
  shopName: string
): ShopDiarySpotlightHandoffPayload {
  return {
    source: "shop_diary",
    diaryEntryId: Number(entry.id),
    title: firstTruthy(entry.product_name, entry.activity_label, "Shop update"),
    message: safeStr(entry.note),
    imageUrl: safeStr(entry.image_url) || null,
    videoUrl: safeStr(entry.video_url) || null,
    productId: Number(entry.product_id || 0) || null,
    productName: firstTruthy(entry.product_name) || null,
    evidenceClass: firstTruthy(entry.evidence_class) || null,
    evidenceLabel: firstTruthy(entry.evidence_label) || null,
    occurredAt: firstTruthy(entry.occurred_at, entry.created_at) || null,
    shopName: firstTruthy(shopName) || null,
    createdAt: new Date().toISOString(),
  };
}

function writeShopDiarySpotlightHandoff(entry: ShopDiaryEntryRecord, shopName: string) {
  try {
    if (typeof window === "undefined") return;
    window.sessionStorage.setItem(
      SHOP_DIARY_SPOTLIGHT_HANDOFF_STORAGE_KEY,
      JSON.stringify(buildShopDiarySpotlightHandoffPayload(entry, shopName))
    );
  } catch {
    // The Spotlight publisher still opens; it just will not receive diary prefill.
  }
}

function normalizeCollapseState(raw: unknown): CollapseState {
  const src = (raw ?? {}) as Partial<CollapseState>;
  const base = defaultCollapseState();

  return {
    guidance: Boolean(src.guidance ?? base.guidance),
    signboard: Boolean(src.signboard ?? base.signboard),
    products: Boolean(src.products ?? base.products),
    posted: Boolean(src.posted ?? base.posted),
  };
}

function initialCollapseState(embedded: boolean): CollapseState {
  const stored = normalizeCollapseState(
    readLocalJSON<Partial<CollapseState>>(
      SHOP_ASSETS_UI_STORAGE_KEY,
      defaultCollapseState()
    )
  );

  if (!embedded) return stored;

  return {
    ...stored,
    posted: false,
  };
}

function getToken(): string {
  try {
    return localStorage.getItem("access_token") || "";
  } catch {
    return "";
  }
}

function apiBase(): string {
  const raw =
    (typeof import.meta !== "undefined" &&
      (import.meta as any)?.env &&
      (import.meta as any).env.VITE_API_BASE_URL) ||
    "/api";

  const base = String(raw || "").trim().replace(/\/+$/, "");
  if (!base || !/^https?:\/\//i.test(base)) return base;

  try {
    const url = new URL(base);
    const path = url.pathname.replace(/\/+$/, "");
    if (path.toLowerCase() === "/api") {
      return url.origin;
    }

    url.search = "";
    url.hash = "";
    url.pathname = path;
    return url.toString().replace(/\/+$/, "");
  } catch {
    return base;
  }
}

function apiUrl(path: string): string {
  const raw = safeStr(path);
  if (/^https?:\/\//i.test(raw)) return raw;

  let cleanPath = raw.startsWith("/") ? raw : `/${raw}`;
  if (cleanPath.startsWith("/api/")) cleanPath = cleanPath.slice(4);

  return `${apiBase()}${cleanPath}`;
}

function shopAssetsRequestErrorMessage(error: any, fallback = ""): string {
  const governedMessage = marketplaceGovernanceErrorMessage(error);
  const message = safeStr(governedMessage || error?.message || error);
  const lower = message.toLowerCase();
  if (
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("load failed") ||
    lower.includes("server did not finish") ||
    lower.includes("check your connection")
  ) {
    return (
      "GSN could not finish this request. Your current form is still here. Check your connection, keep GSN open, then try again."
    );
  }
  return message || fallback || "Shop Gallery could not complete that request.";
}

const SHOP_ASSETS_JSON_TIMEOUT_MS = 30000;

async function fetchShopAssetsJson(
  input: RequestInfo | URL,
  init: RequestInit
): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(
    () => controller.abort(),
    SHOP_ASSETS_JSON_TIMEOUT_MS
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

async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getToken();
  const headers = new Headers(init?.headers || {});
  if (!headers.has("Accept")) headers.set("Accept", "application/json");
  if (!headers.has("Content-Type") && !(init?.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetchShopAssetsJson(apiUrl(path), {
      ...init,
      headers,
      credentials: "include",
    });
  } catch (err: any) {
    throw new Error(shopAssetsRequestErrorMessage(err));
  }

  const text = await res.text();
  const contentType = String(res.headers.get("content-type") || "").toLowerCase();

  if (!res.ok) {
    let message = text || `HTTP ${res.status}`;
    try {
      const parsed = text ? JSON.parse(text) : {};
      const detail = parsed?.detail;
      message =
        detail && typeof detail === "object"
          ? JSON.stringify(detail)
          : detail || parsed?.message || message;
    } catch {
      // Keep the original response text.
    }
    throw new Error(String(message));
  }

  if (!text) return {} as T;
  if (contentType.includes("application/json")) return JSON.parse(text) as T;

  try {
    return JSON.parse(text) as T;
  } catch {
    return { raw: text } as T;
  }
}

async function uploadMarketplaceImageFile(
  file: File,
  clanId?: number | null,
  deliveryProfile: "marketplace" | "spotlight" | "vault" = "marketplace"
): Promise<string> {
  const data = await uploadMarketplaceImageFileApi(
    file,
    clanId ?? null,
    deliveryProfile
  );
  const url =
    firstTruthy(
      deliveryProfile === "vault" ? data?.storage_ref : null,
      data?.image_url,
      data?.public_url,
      data?.url,
      data?.path,
      data?.item?.image_url,
      data?.item?.public_url,
      data?.item?.url,
      data?.data?.image_url,
      data?.data?.public_url,
      data?.data?.url
    ) || "";

  if (url) return url;

  throw new Error(
    "We could not prepare an image from that upload. Paste an image URL instead and continue."
  );
}

async function uploadMarketplaceImagePreparation(
  file: File,
  originalFile: File | null,
  clanId?: number | null,
  deliveryProfile: "marketplace" | "spotlight" | "vault" = "marketplace"
): Promise<{ url: string; originalUrl: string }> {
  const data = await uploadMarketplaceImageFileApi(
    file,
    clanId ?? null,
    deliveryProfile,
    originalFile,
    null,
    deliveryProfile === "marketplace" ? "studio" : "conservative"
  );
  const url = firstTruthy(
    deliveryProfile === "vault" ? data?.storage_ref : null,
    data?.enhanced_url,
    data?.url,
    data?.public_url
  );
  const originalUrl = deliveryProfile === "vault" ? "" : firstTruthy(data?.original_url);
  if (!url) {
    throw new Error("We could not prepare an enhanced image for this shop item.");
  }
  return { url, originalUrl };
}

async function uploadMarketplaceVideoFile(
  file: File,
  durationSeconds?: number | null,
  clanId?: number | null,
  sound?: MarketplaceVideoSoundOptions | null
): Promise<{
  url: string;
  originalUrl: string;
  compatibleOriginalUrl: string;
}> {
  const data = await uploadMarketplaceVideoFileApi(
    file,
    durationSeconds ?? null,
    clanId ?? null,
    null,
    sound
  );
  const url =
    firstTruthy(
      data?.video_url,
      data?.url,
      data?.path,
      data?.item?.video_url,
      data?.item?.url,
      data?.data?.video_url,
      data?.data?.url
    ) || "";

  if (url) {
    return {
      url,
      originalUrl: firstTruthy(data?.original_url),
      compatibleOriginalUrl: firstTruthy(data?.compatible_original_url),
    };
  }

  throw new Error(
    "We could not prepare a video from that upload. Paste a video URL instead and continue."
  );
}

function buildShopLink(gmfnId: string): string {
  if (!gmfnId) return "";
  return publicShopShareUrl({ gmfnId });
}


function appendShopUpdateShareAttribution(
  url: string,
  channel?: ShareResultChannel
): string {
  const rawUrl = safeStr(url);
  if (!rawUrl) return "";

  try {
    const parsed = new URL(
      rawUrl,
      typeof window !== "undefined" ? window.location.origin : "https://gsn.local"
    );
    parsed.searchParams.set("gsn_share", "share_shop_update");
    parsed.searchParams.set("utm_source", "gsn_shop_diary");
    if (channel) parsed.searchParams.set("gsn_channel", channel);
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

function isLivePublicDiaryEntry(entry: ShopDiaryEntryRecord | null | undefined): boolean {
  if (!entry || entry.is_public === false || entry.is_active === false) return false;
  if (safeStr(entry.evidence_class).toLowerCase() === "gsn_insight") return false;
  const timestamp = new Date(entry.occurred_at || entry.created_at || "").getTime();
  return Number.isFinite(timestamp) && timestamp >= Date.now() - 24 * 60 * 60 * 1000;
}

function createShopUpdateShareEventId(
  entryId: number,
  channel?: ShareResultChannel
): string {
  const randomPart =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2);
  return `shop-update-share-${entryId}-${channel || "unknown"}-${randomPart}`;
}

function buildProductDeepLink(
  gmfnId: string,
  productId: number,
  block?: number
): string {
  if (!gmfnId || !productId) return "";
  return publicShopShareUrl({ gmfnId, productId, block });
}

function extractProductLabel(description: string): string {
  const match = safeStr(description).match(/^\[LABEL:(.+?)\]\s*/i);
  return match ? safeStr(match[1]) : "";
}

function stripProductLabel(description: string): string {
  return safeStr(description).replace(/^\[LABEL:(.+?)\]\s*/i, "");
}

function extractPublicBlockNumber(description: string): number {
  const match = safeStr(description).match(/^\[BLOCK:(\d{1,2})\]\s*/i);
  const blockNumber = Number(match?.[1] || 0);
  return blockNumber >= 1 && blockNumber <= PUBLIC_SHOP_MAX_SLOT_COUNT ? blockNumber : 0;
}

function stripPublicBlockNumber(description: string): string {
  return safeStr(description).replace(/^\[BLOCK:\d{1,2}\]\s*/i, "");
}

function stripProductMetadata(description: string): string {
  return stripProductLabel(stripPublicBlockNumber(description));
}

function composeProductDescription(
  label: string,
  description: string,
  publicBlockNumber = 0
): string {
  const cleanBlock =
    publicBlockNumber >= 1 && publicBlockNumber <= PUBLIC_SHOP_MAX_SLOT_COUNT
      ? `[BLOCK:${publicBlockNumber}]`
      : "";
  const cleanLabel = safeStr(label);
  const cleanDescription = safeStr(description);
  const parts: string[] = [];

  if (cleanBlock) parts.push(cleanBlock);
  if (cleanLabel) parts.push(`[LABEL:${cleanLabel}]`);
  if (cleanDescription) parts.push(cleanDescription);

  return parts.join(" ").trim();
}

function publicBlockNumberForProduct(item: ProductRecord | null | undefined): number {
  const explicitBlock = Number(
    firstTruthy(
      item?.public_block_number,
      item?.slot_number,
      (item as any)?.source_product_slot_number,
      (item as any)?.sourceProductSlotNumber,
      (item as any)?.block,
      (item as any)?.block_number
    )
  );
  if (explicitBlock >= 1 && explicitBlock <= PUBLIC_SHOP_MAX_SLOT_COUNT) return explicitBlock;

  return extractPublicBlockNumber(firstTruthy(item?.description));
}

function unwrapProductRecord(raw: any): any {
  return raw?.item || raw?.product || raw?.data || raw;
}

function normalizeProductRecord(raw: any): ProductRecord | null {
  if (!raw) return null;
  const src = unwrapProductRecord(raw);
  if (!src) return null;

  const id = Number(src?.id || 0);
  const shopId = Number(src?.shop_id || src?.shopId || 0);
  const publicBlockNumber = Number(
    firstTruthy(
      src?.public_block_number,
      src?.slot_number,
      src?.source_product_slot_number,
      src?.sourceProductSlotNumber,
      src?.block,
      src?.block_number
    )
  );
  const rawDescription = firstTruthy(src?.description, src?.detail, src?.summary);

  return {
    ...src,
    id,
    shop_id: shopId,
    clan_id: Number(src?.clan_id || src?.community_id || 0) || undefined,
    seller_user_id: Number(src?.seller_user_id || 0) || undefined,
    seller_gmfn_id: firstTruthy(src?.seller_gmfn_id, src?.owner_gmfn_id),
    name: firstTruthy(src?.name, src?.title, src?.product_name),
    description: rawDescription,
    price: firstTruthy(src?.price, src?.amount),
    currency: firstTruthy(src?.currency, src?.currency_code, "NGN"),
    image_url: firstTruthy(
      src?.image_url,
      src?.thumbnail_url,
      src?.photo_url,
      src?.cover_image_url
    ),
    image_urls: Array.from(
      new Set(
        (Array.isArray(src?.image_urls) ? src.image_urls : [])
          .map((value: any) => firstTruthy(value))
          .filter(Boolean)
          .concat(firstTruthy(src?.image_url))
      )
    ).slice(0, 8),
    video_url: firstTruthy(src?.video_url),
    media_enhancement: src?.media_enhancement || null,
    visibility_mode: firstTruthy(src?.visibility_mode, "community_visible"),
    public_block_number:
      publicBlockNumber >= 1 && publicBlockNumber <= PUBLIC_SHOP_MAX_SLOT_COUNT
        ? publicBlockNumber
        : extractPublicBlockNumber(rawDescription),
    slot_number: firstTruthy(src?.slot_number),
    is_active: src?.is_active,
    created_at: firstTruthy(src?.created_at),
    origin_clan_id: Number(src?.origin_clan_id || src?.source_clan_id || 0) || undefined,
    origin_shop_id: Number(src?.origin_shop_id || src?.source_shop_id || 0) || undefined,
    origin_shop_name: firstTruthy(src?.origin_shop_name, src?.source_shop_name),
  };
}

function normalizeProductRecords(items: any[]): ProductRecord[] {
  return items
    .map((item) => normalizeProductRecord(item))
    .filter(Boolean) as ProductRecord[];
}

function productDisplayRank(item: ProductRecord | null | undefined): {
  createdMs: number;
  id: number;
} {
  const createdMs = Date.parse(firstTruthy(item?.created_at));
  return {
    createdMs: Number.isFinite(createdMs) ? createdMs : 0,
    id: Number(item?.id || 0),
  };
}

function isNewerProductCandidate(
  candidate: ProductRecord,
  current: ProductRecord | null | undefined
): boolean {
  if (!current) return true;

  const candidateRank = productDisplayRank(candidate);
  const currentRank = productDisplayRank(current);
  if (candidateRank.createdMs !== currentRank.createdMs) {
    return candidateRank.createdMs > currentRank.createdMs;
  }

  return candidateRank.id > currentRank.id;
}

const SHOP_DIARY_ACTIVITY_OPTIONS = [
  { value: "work_completed", label: "Work completed" },
  { value: "sale_order", label: "Sale/order" },
  { value: "product_update", label: "New stock/product update" },
  { value: "business_milestone", label: "Business milestone" },
  { value: "event_activity", label: "Event/activity" },
  { value: "customer_delivery", label: "Customer delivery" },
  { value: "other_update", label: "Other update" },
] as const;
function arrangePublicProductsIntoSlots(
  items: ProductRecord[],
  slotCount = PUBLIC_SHOP_STANDARD_SLOT_COUNT
): (ProductRecord | null)[] {
  const safeSlotCount = clampPublicShopSlotTotal(slotCount);
  const slots: (ProductRecord | null)[] = Array.from({ length: safeSlotCount }, () => null);
  const overflow: ProductRecord[] = [];

  items.forEach((item) => {
    const blockNumber = publicBlockNumberForProduct(item);
    if (blockNumber >= 1 && blockNumber <= safeSlotCount) {
      if (isNewerProductCandidate(item, slots[blockNumber - 1])) {
        slots[blockNumber - 1] = item;
      }
      return;
    }

    overflow.push(item);
  });

  overflow.forEach((item) => {
    const emptyIndex = slots.findIndex((slot) => slot === null);
    if (emptyIndex >= 0) {
      slots[emptyIndex] = item;
    }
  });

  return slots;
}

function isPublicGalleryProduct(item: ProductRecord | null | undefined): boolean {
  const mode = firstTruthy(item?.visibility_mode, "community_visible").toLowerCase();
  return PUBLIC_GALLERY_VISIBILITY_MODES.has(mode) && item?.is_active !== false;
}

function mergeProductsById(...groups: ProductRecord[][]): ProductRecord[] {
  const out: ProductRecord[] = [];
  const seen = new Map<number, number>();
  const seenFallback = new Set<string>();

  groups.forEach((items) => {
    items.forEach((item) => {
      const id = Number(item?.id || 0);
      if (id > 0) {
        const existingIndex = seen.get(id);
        if (existingIndex !== undefined) {
          const existing = out[existingIndex] || {};
          const enriched: ProductRecord = { ...existing };
          Object.entries(item || {}).forEach(([key, value]) => {
            if (value !== undefined && value !== null && value !== "") {
              (enriched as any)[key] = value;
            }
          });
          out[existingIndex] = enriched;
          return;
        }
        seen.set(id, out.length);
      } else {
        const fallbackKey = [
          Number(item?.shop_id || 0),
          publicBlockNumberForProduct(item),
          firstTruthy(item?.name),
          firstTruthy(item?.image_url, item?.video_url),
        ].join("|");
        if (seenFallback.has(fallbackKey)) return;
        seenFallback.add(fallbackKey);
      }
      out.push(item);
    });
  });

  return out;
}

function apiAssetOrigin(): string {
  if (typeof window === "undefined") return "";

  const configured =
    (typeof import.meta !== "undefined" &&
      (import.meta as any)?.env?.VITE_API_BASE_URL) ||
    "/api";
  const trimmed = String(configured || "").trim().replace(/\/+$/, "");

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      return new URL(trimmed).origin;
    } catch {
      return window.location.origin;
    }
  }

  return window.location.origin;
}

function resolveAssetSrc(raw: unknown): string {
  const value = safeStr(raw);
  if (!value) return "";

  if (
    value.startsWith("http://") ||
    value.startsWith("https://") ||
    value.startsWith("blob:") ||
    value.startsWith("data:")
  ) {
    return value;
  }

  const origin = apiAssetOrigin();
  if (!origin) return value;

  return `${origin}${value.startsWith("/") ? value : `/${value}`}`;
}

export default function ShopAssetsPage(props: ShopAssetsPageProps = {}) {
  const embedded = Boolean(props.embedded);
  const embeddedSection = props.embeddedSection || "products";
  const pictureTaskFocused = embedded && embeddedSection === "picture";
  const ownerProductManageRequest = useMemo(() => {
    if (typeof window === "undefined") {
      return { productId: 0, blockNumber: 0, source: "" };
    }
    const params = new URLSearchParams(window.location.search);
    return {
      productId: safePositiveNumber(params.get("manage_product_id"), 0),
      blockNumber: safePositiveNumber(params.get("manage_block"), 0),
      source: firstTruthy(params.get("source")),
    };
  }, []);
  const ownerProductManageFocusRequested = Boolean(
    ["public-shop-product", "spotlight-product"].includes(
      ownerProductManageRequest.source
    ) &&
      (
        ownerProductManageRequest.productId > 0 ||
        ownerProductManageRequest.blockNumber > 0
      )
  );
  const ownerProductCreateFocusRequested = Boolean(
    ownerProductManageFocusRequested &&
      ownerProductManageRequest.productId <= 0 &&
      ownerProductManageRequest.blockNumber > 0
  );
  const ownerProductManageAppliedRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ tone: NoticeTone; text: string } | null>(
    null
  );
  const mountedRef = useRef(false);
  const hasLoadedOnceRef = useRef(false);
  const loadSeqRef = useRef(0);
  const deletedProductIdsRef = useRef<Set<number>>(new Set());
  const productImagePrepJobRef = useRef(0);
  const productVideoPrepJobRef = useRef(0);
  const [isCompact, setIsCompact] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.innerWidth <= 980;
  });
  const [collapsed, setCollapsed] = useState<CollapseState>(() =>
    initialCollapseState(embedded)
  );

  const [me, setMe] = useState<any>(null);
  const [shop, setShop] = useState<ShopRecord | null>(null);
  const [products, setProducts] = useState<ProductRecord[]>([]);

  const [shopName, setShopName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [shopDescription, setShopDescription] = useState("");
  const [shopWhatsApp, setShopWhatsApp] = useState("");
  const [shopTelegram, setShopTelegram] = useState("");
  const [shopImageUrlInput, setShopImageUrlInput] = useState("");
  const [shopSelectedFile, setShopSelectedFile] = useState<File | null>(null);
  const [shopPreviewUrl, setShopPreviewUrl] = useState("");
  const [savingShop, setSavingShop] = useState(false);
  const [uploadingShopImage, setUploadingShopImage] = useState(false);
  const [preparingProfilePortrait, setPreparingProfilePortrait] = useState(false);
  const [welcomeVoice, setWelcomeVoice] = useState<File | null>(null);
  const [savingWelcomeVoice, setSavingWelcomeVoice] = useState(false);

  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [productName, setProductName] = useState("");
  const [productLabel, setProductLabel] = useState("");
  const [productDescription, setProductDescription] = useState("");
  const [productPrice, setProductPrice] = useState("");
  const [productCurrency, setProductCurrency] = useState("NGN");
  const [productVisibility, setProductVisibility] = useState("community_visible");
  const [productImageUrlInput, setProductImageUrlInput] = useState("");
  const [productImageUrls, setProductImageUrls] = useState<string[]>([]);
  const [productImageUploadMode, setProductImageUploadMode] = useState<"replace" | "append">("replace");
  const [productSelectedFile, setProductSelectedFile] = useState<File | null>(null);
  const [productOriginalFile, setProductOriginalFile] = useState<File | null>(null);
  const [productPreviewUrl, setProductPreviewUrl] = useState("");
  const [productOriginalPreviewUrl, setProductOriginalPreviewUrl] = useState("");
  const [productMediaEnhancementApproved, setProductMediaEnhancementApproved] =
    useState(false);
  const [productVideoUrlInput, setProductVideoUrlInput] = useState("");
  const [productSelectedVideoFile, setProductSelectedVideoFile] = useState<File | null>(null);
  const [productVideoSound, setProductVideoSound] = useState<MarketplaceVideoSoundOptions | null>(null);
  const [productVideoDurationSeconds, setProductVideoDurationSeconds] = useState<number | null>(null);
  const [productVideoPreviewUrl, setProductVideoPreviewUrl] = useState("");
  const [productOriginalVideoPreviewUrl, setProductOriginalVideoPreviewUrl] = useState("");
  const [productVideoEnhancementApproved, setProductVideoEnhancementApproved] =
    useState(false);
  const [productVoice, setProductVoice] = useState<File | null>(null);
  const [productVoiceDurationSeconds, setProductVoiceDurationSeconds] = useState<number | null>(null);
  const [productDescriptionAssistance, setProductDescriptionAssistance] =
    useState<ShopUpdateWritingAssistanceResult | null>(null);
  const [productDescriptionAssistanceBusy, setProductDescriptionAssistanceBusy] =
    useState(false);
  const [productDescriptionTranscriptionBusy, setProductDescriptionTranscriptionBusy] =
    useState(false);
  const [productDescriptionTranscription, setProductDescriptionTranscription] =
    useState<ShopUpdateWritingAssistanceResult | null>(null);
  const productDescriptionRequestRef = useRef<{ source: string; requestId: string } | null>(null);
  const productImageInputRef = useRef<HTMLInputElement | null>(null);
  const productVideoInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedPublicSlot, setSelectedPublicSlot] = useState(
    ownerProductManageRequest.blockNumber || 1
  );
  const selectedPublicSlotRef = useRef(selectedPublicSlot);
  selectedPublicSlotRef.current = selectedPublicSlot;
  const [productEditorOpen, setProductEditorOpen] = useState(false);
  const [productJourneyStep, setProductJourneyStep] =
    useState<ProductJourneyStep>(1);
  const guidedProductCreate = embedded && isCompact && !editingProductId;
  const [productFormNotice, setProductFormNotice] = useState<{
    tone: NoticeTone;
    text: string;
  } | null>(null);
  const [galleryActionNotice, setGalleryActionNotice] = useState<{
    tone: NoticeTone;
    text: string;
    slotNumber: number;
  } | null>(null);
  const [lastSavedPublicBlock, setLastSavedPublicBlock] = useState<{
    productId: number;
    slotNumber: number;
    wasEditing: boolean;
  } | null>(null);
  const [publicBlocksOpen, setPublicBlocksOpen] = useState(
    ownerProductManageFocusRequested || !isCompact
  );
  const [preparingProductImage, setPreparingProductImage] = useState(false);
  const [preparingProductVideo, setPreparingProductVideo] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [deletingProductId, setDeletingProductId] = useState<number | null>(null);
  const [communityDomainPolicyPayload, setCommunityDomainPolicyPayload] =
    useState<any>(null);
  const [diaryEntries, setDiaryEntries] = useState<ShopDiaryEntryRecord[]>([]);
  const [diaryActivityType, setDiaryActivityType] = useState("other_update");
  const [diaryOccurredAt, setDiaryOccurredAt] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [diaryNote, setDiaryNote] = useState("");
  const [writingAssistance, setWritingAssistance] =
    useState<ShopUpdateWritingAssistanceResult | null>(null);
  const [writingAssistanceBusy, setWritingAssistanceBusy] = useState(false);
  const [writingRestoreState, setWritingRestoreState] = useState<{
    original: string;
    appliedSuggestion: string;
    newerDraft: string;
  } | null>(null);
  const writingRequestRef = useRef<{ source: string; requestId: string } | null>(null);
  const [diaryVoice, setDiaryVoice] = useState<File | null>(null);
  const [diaryLinkedProductId, setDiaryLinkedProductId] = useState("");
  const [diaryLinkedTradeId, setDiaryLinkedTradeId] = useState("");
  const [diaryTradeOptions, setDiaryTradeOptions] = useState<ProtectedTradeRecord[]>([]);
  const [savingDiaryEntry, setSavingDiaryEntry] = useState(false);
  const [diaryNotice, setDiaryNotice] = useState<{
    tone: NoticeTone;
    text: string;
  } | null>(null);
  const [recentlyPublishedDiaryEntry, setRecentlyPublishedDiaryEntry] =
    useState<ShopDiaryEntryRecord | null>(null);

  const selectedClanId = Number(props.preferredClanId || getSelectedClanId() || 0);
  const routes = useMemo(
    () => ({
      dashboard: routeTarget("dashboard", selectedClanId, "shop-assets.route.dashboard"),
      shop: routeTarget("shop", selectedClanId, "shop-assets.route.shop-control"),
    }),
    [selectedClanId]
  );
  const domainPolicyFallbackName = useMemo(
    () =>
      firstTruthy(
        shop?.marketplace_name,
        shop?.community_name,
        shop?.clan_name,
        "this Community Domain"
      ),
    [shop?.clan_name, shop?.community_name, shop?.marketplace_name]
  );
  const marketplaceShopsDomainFeatureMatch = useMemo(
    () =>
      communityDomainFeatureModeFromPayload(
        communityDomainPolicyPayload,
        selectedClanId,
        "marketplace_shops"
      ),
    [communityDomainPolicyPayload, selectedClanId]
  );
  const marketplaceShopsFeatureOff = communityDomainFeatureIsOff(
    marketplaceShopsDomainFeatureMatch
  );
  const marketplaceShopsFeatureOffText = communityDomainFeatureOffMessage(
    "Marketplace Shops",
    marketplaceShopsDomainFeatureMatch?.domainName || domainPolicyFallbackName
  );
  const shopDiaryDomainFeatureMatch = useMemo(
    () =>
      communityDomainFeatureModeFromPayload(
        communityDomainPolicyPayload,
        selectedClanId,
        "shop_diary"
      ),
    [communityDomainPolicyPayload, selectedClanId]
  );
  const shopDiaryFeatureOff = communityDomainFeatureIsOff(
    shopDiaryDomainFeatureMatch
  );
  const shopDiaryFeatureOffText = communityDomainFeatureOffMessage(
    "Shop updates",
    shopDiaryDomainFeatureMatch?.domainName || domainPolicyFallbackName
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      loadSeqRef.current += 1;
      productImagePrepJobRef.current += 1;
      productVideoPrepJobRef.current += 1;
    };
  }, []);

  useEffect(() => {
    let alive = true;

    if (!selectedClanId) {
      setCommunityDomainPolicyPayload(null);
      return () => {
        alive = false;
      };
    }

    listMyCommunityDomains()
      .then((payload) => {
        if (alive) setCommunityDomainPolicyPayload(payload);
      })
      .catch(() => {
        if (alive) setCommunityDomainPolicyPayload(null);
      });

    return () => {
      alive = false;
    };
  }, [selectedClanId]);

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
    const timer = window.setTimeout(() => setNotice(null), 2800);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!embedded) {
      writeLocalJSON(SHOP_ASSETS_UI_STORAGE_KEY, collapsed);
      return;
    }

    const stored = readLocalJSON<Partial<CollapseState>>(
      SHOP_ASSETS_UI_STORAGE_KEY,
      defaultCollapseState()
    );
    writeLocalJSON(SHOP_ASSETS_UI_STORAGE_KEY, {
      ...stored,
      signboard: collapsed.signboard,
    });
  }, [collapsed, embedded]);

  useEffect(() => {
    return () => {
      if (shopPreviewUrl.startsWith("blob:")) URL.revokeObjectURL(shopPreviewUrl);
      if (productPreviewUrl.startsWith("blob:")) URL.revokeObjectURL(productPreviewUrl);
      if (productVideoPreviewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(productVideoPreviewUrl);
      }
    };
  }, [shopPreviewUrl, productPreviewUrl, productVideoPreviewUrl]);


  const showNotice = useCallback((tone: NoticeTone, text: string) => {
    setNotice({ tone, text });
  }, []);

  const showProductFormNotice = useCallback((tone: NoticeTone, text: string) => {
    setProductFormNotice({ tone, text });
    showNotice(tone, text);
  }, [showNotice]);

  const showGalleryActionNotice = useCallback((
    tone: NoticeTone,
    text: string,
    slotNumber = selectedPublicSlotRef.current
  ) => {
    setGalleryActionNotice({ tone, text, slotNumber });
    showNotice(tone, text);
  }, [showNotice]);

  function fallbackShopName(): string {
    return (
      safeStr(shopName) ||
      safeStr(businessName) ||
      firstTruthy(me?.display_name, me?.email).replace(/@.*$/, "").trim() ||
      firstTruthy(me?.gmfn_id) ||
      "My GSN Shop"
    );
  }

  function toggleSection(key: keyof CollapseState) {
    setCollapsed((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }

  function setSectionCollapsed(key: keyof CollapseState, value: boolean) {
    setCollapsed((prev) => ({
      ...prev,
      [key]: value,
    }));
  }

  function canApplyLoad(seq: number): boolean {
    return mountedRef.current && loadSeqRef.current === seq;
  }

  const loadPage = useCallback(async (): Promise<ProductRecord[]> => {
    const loadSeq = loadSeqRef.current + 1;
    loadSeqRef.current = loadSeq;
    const seedProducts = normalizeProductRecords(props.seedProducts || []).filter(
      (item) => !deletedProductIdsRef.current.has(Number(item?.id || 0))
    );
    const seedShop = (props.seedShop || null) as ShopRecord | null;
    if (!hasLoadedOnceRef.current) setLoading(true);
    setShop(seedShop);
    setProducts(seedProducts);

    try {
      let loadedProducts: ProductRecord[] = [];
      const meRes = await getMe().catch(() => null);
      if (!canApplyLoad(loadSeq)) return seedProducts;
      setMe(meRes || null);

      const gmfnId = firstTruthy(
        props.preferredGmfnId,
        seedShop?.owner_gmfn_id,
        seedShop?.gmfn_id,
        meRes?.gmfn_id
      );

      let shopRes = await getMyMarketplaceShop({
        clan_id: selectedClanId || undefined,
        header_clan_id: selectedClanId || undefined,
        product_limit: 300,
      }).catch(() => null);
      if (!canApplyLoad(loadSeq)) return seedProducts;
      if (!shopRes?.item && selectedClanId > 0) {
        shopRes = await getMyMarketplaceShop({
          product_limit: 300,
        }).catch(() => shopRes);
        if (!canApplyLoad(loadSeq)) return seedProducts;
      }

      if (!shopRes?.item && gmfnId) {
        shopRes = await apiJson<any>(
          `/api/marketplace/shops/by-gmfn/${encodeURIComponent(gmfnId)}?clan_id=${selectedClanId || 0}`
        ).catch(() => shopRes);
        if (!canApplyLoad(loadSeq)) return seedProducts;
        if (!shopRes?.item && selectedClanId > 0) {
          shopRes = await apiJson<any>(
            `/api/marketplace/shops/by-gmfn/${encodeURIComponent(gmfnId)}`
          ).catch(() => shopRes);
          if (!canApplyLoad(loadSeq)) return seedProducts;
        }
      }

      if (!shopRes?.item && !gmfnId) {
        if (!canApplyLoad(loadSeq)) return seedProducts;
        setShop(seedShop);
        setProducts(seedProducts);
        return seedProducts;
      }

      let shopItem = (shopRes?.item || seedShop || null) as ShopRecord | null;
      let nextProducts: ProductRecord[] = mergeProductsById(
        seedProducts,
        Array.isArray(shopRes?.products)
          ? normalizeProductRecords(shopRes.products)
          : []
      );
      const effectiveGmfnId = firstTruthy(
        shopRes?.gmfn_id,
        shopRes?.item?.owner_gmfn_id,
        shopRes?.item?.gmfn_id,
        gmfnId
      );

      let publicShopRes = effectiveGmfnId
        ? await getPublicMarketplaceShopByGmfnId(effectiveGmfnId, {
            clan_id: selectedClanId || undefined,
            product_limit: 200,
            broadcast_limit: 1,
          }).catch(() => null)
        : null;
      if (!canApplyLoad(loadSeq)) return seedProducts;
      if (!publicShopRes && effectiveGmfnId && selectedClanId > 0) {
        publicShopRes = await getPublicMarketplaceShopByGmfnId(effectiveGmfnId, {
          product_limit: 200,
          broadcast_limit: 1,
        }).catch(() => null);
      }
      if (!canApplyLoad(loadSeq)) return seedProducts;
      const publicShopItem = (publicShopRes?.item || null) as ShopRecord | null;
      const publicShopProducts: ProductRecord[] = Array.isArray(publicShopRes?.products)
        ? normalizeProductRecords(publicShopRes.products)
        : [];
      if (!shopItem && publicShopItem) {
        shopItem = publicShopItem;
      }

      if (shopItem?.id) {
        const productsRes = await apiJson<any>(
          `/api/marketplace/products?clan_id=${selectedClanId || 0}&shop_id=${shopItem.id}&include_private_manage=true&only_active=false&limit=200`
        ).catch(() => ({ items: nextProducts }));

        if (!canApplyLoad(loadSeq)) return seedProducts;
        const [diaryRes, tradeRes] = await Promise.all([
          getMyShopDiaryEntries({
            shop_id: Number(shopItem.id),
            limit: 30,
          }).catch(() => ({ items: [] })),
          listProtectedTrades({ limit: 100 }).catch(() => []),
        ]);
        if (!canApplyLoad(loadSeq)) return seedProducts;
        setDiaryEntries(Array.isArray(diaryRes?.items) ? diaryRes.items : []);
        setDiaryTradeOptions(
          Array.isArray(tradeRes)
            ? tradeRes.filter((trade) => isConfirmedShopTradeForDiary(trade, Number(shopItem?.id || 0)))
            : []
        );
        const managedProducts = Array.isArray(productsRes?.items)
          ? normalizeProductRecords(productsRes.items)
          : [];
        nextProducts = mergeProductsById(nextProducts, managedProducts);
      } else {
        setDiaryEntries([]);
        setDiaryTradeOptions([]);
      }

      nextProducts = mergeProductsById(nextProducts, publicShopProducts).filter(
        (item) => !deletedProductIdsRef.current.has(Number(item?.id || 0))
      );
      setShop(shopItem);

      if (shopItem) {
        setShopName(firstTruthy(shopItem?.name));
        setBusinessName(firstTruthy(shopItem?.business_name));
        setShopDescription(firstTruthy(shopItem?.description));
        setShopWhatsApp(firstTruthy(shopItem?.whatsapp_number));
        setShopTelegram(firstTruthy(shopItem?.telegram_handle));
        setShopImageUrlInput(firstTruthy(shopItem?.image_url));
        setShopPreviewUrl(firstTruthy(shopItem?.image_url));
      } else {
        setShopName("");
        setBusinessName("");
        setShopDescription("");
        setShopWhatsApp("");
        setShopTelegram("");
        setShopImageUrlInput("");
        setShopPreviewUrl("");
      }

      setProducts(nextProducts);
      loadedProducts = nextProducts;
      return loadedProducts;
    } catch (err: any) {
      if (!canApplyLoad(loadSeq)) return seedProducts;
      const message = shopAssetsRequestErrorMessage(err);
      setShop(seedShop);
      setProducts(seedProducts);
      showGalleryActionNotice(
        "error",
        message,
        selectedPublicSlotRef.current
      );
      return seedProducts;
    } finally {
      if (canApplyLoad(loadSeq)) {
        hasLoadedOnceRef.current = true;
        setLoading(false);
      }
    }
  }, [
    props.preferredGmfnId,
    props.seedProducts,
    props.seedShop,
    selectedClanId,
    showGalleryActionNotice,
  ]);

  useEffect(() => {
    void loadPage();
  }, [loadPage]);

  const gmfnIdValue = useMemo(
    () => firstTruthy(shop?.owner_gmfn_id, shop?.gmfn_id),
    [shop]
  );
  const gmfnId = useMemo(() => firstTruthy(gmfnIdValue, "Not issued yet"), [gmfnIdValue]);
  const shopLink = useMemo(() => buildShopLink(gmfnIdValue), [gmfnIdValue]);
  function buildShopDiaryShareTarget(entry: ShopDiaryEntryRecord): ShareTarget {
    const entryId = Number(entry.id || 0);
    const shopTitle = firstTruthy(shop?.name, shop?.owner_name, "GSN public shop");
    const publicUrl = appendShopUpdateShareAttribution(
      publicShopUpdateUrl({
        gmfnId: gmfnIdValue,
        entryId,
        clanId: Number(entry.clan_id || shop?.clan_id || selectedClanId || 0) || null,
      })
    );
    const socialUrl = appendShopUpdateShareAttribution(
      publicShopUpdateSocialPreviewUrl(entryId)
    );
    const activityLabel = firstTruthy(entry.activity_label, "Shop Update");
    const note = safeStr(entry.note);

    return {
      title: `${activityLabel} - ${shopTitle}`,
      message: [note, "Open this live Shop Update on GSN."].filter(Boolean).join("\n\n"),
      socialMessage: [note, `Live Shop Update from ${shopTitle}. Open it on GSN.`]
        .filter(Boolean)
        .join(" "),
      socialUrl,
      url: publicUrl,
    };
  }

  const shopShareName = useMemo(
    () => firstTruthy(shop?.name, shop?.owner_name, "GSN public shop"),
    [shop]
  );
  const shopSharePosterUrl = useMemo(
    () => publicShopShareStoryUrl(gmfnIdValue),
    [gmfnIdValue]
  );
  const prepareShopSharePoster = useCallback(
    (signal: AbortSignal) =>
      preparePublicShopSharePosterFile(shopSharePosterUrl, shopShareName, signal),
    [shopShareName, shopSharePosterUrl]
  );
  function buildShopDiaryNativeFileShare(entry: ShopDiaryEntryRecord) {
    if (!shopSharePosterUrl || !shopLink) return undefined;
    const target = buildShopDiaryShareTarget(entry);
    return {
      sourceKey: shopSharePosterUrl,
      caption: [
        `My GSN Shop – ${shopShareName}`,
        shopLink,
        target.url ? "Open this live Shop Update: " + target.url : "",
      ]
        .filter(Boolean)
        .join("\n"),
      statusLink: shopLink,
      prepareFile: prepareShopSharePoster,
      mediaKind: "image" as const,
      label: "Share shop picture",
    };
  }
  function recordShopDiaryShare(
    entry: ShopDiaryEntryRecord,
    channel?: ShareResultChannel
  ) {
    const entryId = Number(entry.id || 0);
    if (!entryId || !shop?.id) return;
    const sourcePath = appendShopUpdateShareAttribution(
      publicShopUpdateUrl({
        gmfnId: gmfnIdValue,
        entryId,
        clanId: Number(entry.clan_id || shop?.clan_id || selectedClanId || 0) || null,
      }),
      channel
    );
    void recordMarketplaceAttentionEvent({
      event_type: "share_action",
      shop_id: Number(shop.id),
      product_id: Number(entry.product_id || 0) || null,
      clan_id: Number(entry.clan_id || shop?.clan_id || selectedClanId || 0) || null,
      source: "shop_diary_update",
      source_path: sourcePath,
      client_event_id: createShopUpdateShareEventId(entryId, channel),
    }).catch(() => null);
  }

  function handleShopDiaryShareResult(
    entry: ShopDiaryEntryRecord,
    tone: "success" | "error",
    text: string,
    channel?: ShareResultChannel
  ) {
    if (tone === "success") recordShopDiaryShare(entry, channel);
    setDiaryNotice({ tone, text });
  }

  const marketplaceBasePath = useMemo(
    () =>
      routeTarget(
        "marketplace",
        selectedClanId,
        "shop-assets.route.paid-repost"
      ),
    [selectedClanId]
  );

  function buildPaidRepostPath(product: ProductRecord, blockNumber: number): string {
    const productId = Number(product?.id || 0);
    const params = new URLSearchParams();
    if (productId > 0) params.set("repost_product_id", String(productId));
    if (blockNumber >= 1 && blockNumber <= PUBLIC_SHOP_MAX_SLOT_COUNT) params.set("block", String(blockNumber));
    params.set("source", "shop-control-gallery");
    const joiner = marketplaceBasePath.includes("?") ? "&" : "?";
    return `${marketplaceBasePath}${joiner}${params.toString()}#${PAID_REPOST_HASH}`;
  }

  function buildPublicShopMessage(
    link: string,
    product?: ProductRecord | null,
    blockNumber?: number
  ): string {
    if (!link) return "";

    const visibleBlock =
      blockNumber ||
      Number(product?.public_block_number || product?.slot_number || 0);
    const itemName = firstTruthy(
      product?.name,
      extractProductLabel(firstTruthy(product?.description)),
      product ? "Public shop item" : "",
      visibleBlock > 0 ? `Shop item ${visibleBlock}` : ""
    );

    return buildGsnPublicShopLinkMessage({
      shopName: firstTruthy(shopName, shop?.name, "My GSN Shop"),
      ownerName: firstTruthy(shop?.owner_display_name, shop?.owner_name, me?.display_name),
      gsnId: gmfnIdValue,
      communityName: firstTruthy(
        shop?.marketplace_name,
        shop?.community_name,
        shop?.clan_name
      ),
      itemName,
      shopLink: link,
    });
  }

  const publicProducts = useMemo(
    () => products.filter((item) => isPublicGalleryProduct(item)),
    [products]
  );
  const editingProductRecord = useMemo(
    () =>
      editingProductId
        ? products.find((item) => Number(item.id) === Number(editingProductId)) || null
        : null,
    [editingProductId, products]
  );

  const selectedDiaryTrade = useMemo(
    () =>
      diaryTradeOptions.find(
        (trade) => Number(trade?.id || 0) === Number(diaryLinkedTradeId || 0)
      ) || null,
    [diaryLinkedTradeId, diaryTradeOptions]
  );

  const vaultProducts = useMemo(
    () =>
      products.filter(
        (item) =>
          firstTruthy(item?.visibility_mode, "community_visible") === "vault_private" &&
          item?.is_active !== false
      ),
    [products]
  );

  const hiddenProducts = useMemo(
    () => products.filter((item) => item?.is_active === false),
    [products]
  );

  const publicProductSlotsTotal = useMemo(() => {
    const fromShop = safePositiveNumber(shop?.shop_product_slots_total, 0);
    if (fromShop > 0) return clampPublicShopSlotTotal(fromShop);

    const fromProducts = products
      .map((item) => safePositiveNumber(item?.shop_product_slots_total, 0))
      .filter((value) => value > 0);
    if (fromProducts.length > 0) return clampPublicShopSlotTotal(Math.max(...fromProducts));

    return PUBLIC_SHOP_STANDARD_SLOT_COUNT;
  }, [products, shop]);

  useEffect(() => {
    if (selectedPublicSlot > publicProductSlotsTotal) {
      setSelectedPublicSlot(publicProductSlotsTotal);
    }
  }, [publicProductSlotsTotal, selectedPublicSlot]);

  const publicGallerySlots = useMemo(
    () => arrangePublicProductsIntoSlots(publicProducts, publicProductSlotsTotal),
    [publicProductSlotsTotal, publicProducts]
  );
  const occupiedPublicSlotCount = useMemo(
    () => publicGallerySlots.filter(Boolean).length,
    [publicGallerySlots]
  );

  const selectedPublicProduct = publicGallerySlots[selectedPublicSlot - 1] || null;
  const ownerProductManageTargetActive = Boolean(
    ownerProductManageRequest.source === "public-shop-product" &&
      selectedPublicProduct &&
      (
        (
          ownerProductManageRequest.productId > 0 &&
          Number(selectedPublicProduct.id || 0) === ownerProductManageRequest.productId
        ) ||
        (
          ownerProductManageRequest.productId <= 0 &&
          ownerProductManageRequest.blockNumber === selectedPublicSlot
        )
      )
  );

  useEffect(() => {
    if (
      loading ||
      ownerProductManageAppliedRef.current ||
      (
        ownerProductManageRequest.productId <= 0 &&
        ownerProductManageRequest.blockNumber <= 0
      )
    ) {
      return;
    }

    const matchedSlotIndex = publicGallerySlots.findIndex((item, index) => {
      if (
        ownerProductManageRequest.productId > 0 &&
        Number(item?.id || 0) === ownerProductManageRequest.productId
      ) {
        return true;
      }

      return (
        ownerProductManageRequest.productId <= 0 &&
        ownerProductManageRequest.blockNumber > 0 &&
        index + 1 === ownerProductManageRequest.blockNumber
      );
    });
    if (matchedSlotIndex < 0) return;

    const matchedSlot = matchedSlotIndex + 1;
    ownerProductManageAppliedRef.current = true;
    if (
      ownerProductManageRequest.source === "spotlight-product" &&
      !publicGallerySlots[matchedSlotIndex]
    ) {
      openAddForPublicSlot(matchedSlot);
      return;
    }
    setSelectedPublicSlot(matchedSlot);
    setGalleryActionNotice({
      tone: "info",
      text: publicGallerySlots[matchedSlotIndex]
        ? "This is the shop item you opened. Change its picture, video, or details, or delete it permanently."
        : "This shop space is ready. Tap + Add item to add your product or service.",
      slotNumber: matchedSlot,
    });

    const frame = window.requestAnimationFrame(() => {
      const target = document.getElementById("shop-assets-selected-public-block");
      const numberedBlocks = target?.closest("details");
      if (numberedBlocks instanceof HTMLDetailsElement) numberedBlocks.open = true;
      window.requestAnimationFrame(() => {
        target?.scrollIntoView({ behavior: "auto", block: "center" });
        target?.focus({ preventScroll: true });
      });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [
    loading,
    ownerProductManageRequest.blockNumber,
    ownerProductManageRequest.productId,
    ownerProductManageRequest.source,
    publicGallerySlots,
  ]);

  function resetDiaryForm() {
    setDiaryActivityType("other_update");
    setDiaryOccurredAt(new Date().toISOString().slice(0, 10));
    setDiaryNote("");
    setWritingAssistance(null);
    setWritingRestoreState(null);
    writingRequestRef.current = null;
    setDiaryLinkedProductId("");
    setDiaryLinkedTradeId("");
    setDiaryVoice(null);
  }

  async function requestWritingHelp() {
    const original = safeStr(diaryNote);
    if (!shop?.id || !original) {
      setDiaryNotice({ tone: "error", text: "Write your Shop Update first." });
      return;
    }
    const existingIdentity = writingRequestRef.current;
    const requestId =
      existingIdentity?.source === original
        ? existingIdentity.requestId
        : typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `shop-writing-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    writingRequestRef.current = { source: original, requestId };
    setWritingAssistanceBusy(true);
    setDiaryNotice(null);
    try {
      const result = await requestShopUpdateWritingAssistance({
        shop_id: Number(shop.id),
        client_request_id: requestId,
        original_text: original,
      });
      setWritingAssistance(result);
      if (result.status === "succeeded") {
        setDiaryNotice({
          tone: "success",
          text: result.simulated
            ? "A local test suggestion is ready. It is not live AI. Check it before applying it to your draft."
            : "A clearer option is ready. Check it before applying it to your draft.",
        });
      } else if (result.status === "unknown") {
        setDiaryNotice({
          tone: "error",
          text: "GSN cannot confirm whether that writing request finished. Your draft is unchanged. Retry checks the same request; it does not spend another allowance.",
        });
      } else if (result.status === "rejected") {
        setDiaryNotice({
          tone: "error",
          text: "GSN rejected that suggestion because it may have changed your meaning. Your original draft is unchanged.",
        });
      } else {
        setDiaryNotice({
          tone: "error",
          text: "Writing assistance could not finish. Your original draft is unchanged.",
        });
      }
    } catch (err: any) {
      setDiaryNotice({
        tone: "error",
        text: shopAssetsRequestErrorMessage(
          err,
          "Writing assistance could not finish. Your draft is unchanged."
        ),
      });
    } finally {
      setWritingAssistanceBusy(false);
    }
  }

  async function requestProductDescriptionHelp() {
    const original = safeStr(productDescription);
    if (!shop?.id || !original) {
      showProductFormNotice(
        "error",
        !shop?.id
          ? "Save shop information before requesting optional writing help."
          : "Write a product or service description first."
      );
      return;
    }
    const existingIdentity = productDescriptionRequestRef.current;
    const requestId =
      existingIdentity?.source === original
        ? existingIdentity.requestId
        : typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `product-description-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    productDescriptionRequestRef.current = { source: original, requestId };
    setProductDescriptionAssistanceBusy(true);
    try {
      const result = await requestProductDescriptionAssistance({
        shop_id: Number(shop.id),
        client_request_id: requestId,
        original_text: original,
      });
      setProductDescriptionAssistance(result);
      showProductFormNotice(
        result.status === "succeeded" ? "success" : "error",
        result.status === "succeeded"
          ? "A wording option is ready. Review it before applying it to the draft."
          : "The product draft was not changed. Keep editing manually or try again later."
      );
    } catch (err: any) {
      showProductFormNotice(
        "error",
        shopAssetsRequestErrorMessage(
          err,
          "Optional writing help could not finish. Your draft is unchanged."
        )
      );
    } finally {
      setProductDescriptionAssistanceBusy(false);
    }
  }

  async function transcribeProductDescriptionVoice() {
    if (!productVoice) {
      showProductFormNotice("error", "Record the optional product voice note first.");
      return;
    }
    if (!productVoiceDurationSeconds || productVoiceDurationSeconds <= 0) {
      showProductFormNotice("error", "Record the voice note again so its duration can be checked.");
      return;
    }
    setProductDescriptionTranscriptionBusy(true);
    try {
      const result = await requestPersonalAssistantTranscription({
        client_request_id:
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `product-description-voice-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        duration_seconds: productVoiceDurationSeconds,
        clan_id: Number(shop?.clan_id || selectedClanId || 0) || null,
        audio: productVoice,
      });
      setProductDescriptionTranscription(result);
      showProductFormNotice(
        result.status === "succeeded" ? "success" : "error",
        result.status === "succeeded"
          ? "A transcript is ready. Review it before using it as the draft."
          : "The voice note remains unchanged; no transcript was applied."
      );
    } catch (err: any) {
      showProductFormNotice(
        "error",
        shopAssetsRequestErrorMessage(
          err,
          "Voice transcription could not finish. Your recording and draft are unchanged."
        )
      );
    } finally {
      setProductDescriptionTranscriptionBusy(false);
    }
  }

  function applyProductDescriptionSuggestion(suggestion: string | null | undefined) {
    const next = safeStr(suggestion);
    if (!next) return;
    setProductDescription(next);
    setProductDescriptionAssistance(null);
    setProductDescriptionTranscription(null);
    showProductFormNotice("success", "The wording was copied into the draft. Review it before posting.");
  }

  function applyWritingSuggestion() {
    const original = safeStr(writingAssistance?.original_text);
    const suggestion = safeStr(writingAssistance?.suggestion_text);
    if (!original || !suggestion || diaryNote !== original) {
      setDiaryNotice({
        tone: "error",
        text: "Your draft changed after this suggestion was prepared. Nothing was replaced.",
      });
      return;
    }
    setDiaryNote(suggestion);
    setWritingRestoreState({ original, appliedSuggestion: suggestion, newerDraft: "" });
    setDiaryNotice({
      tone: "success",
      text: "Suggestion applied to the draft only. Publish remains a separate action.",
    });
  }

  function restoreWritingOriginal() {
    if (!writingRestoreState) return;
    const newerDraft =
      diaryNote !== writingRestoreState.appliedSuggestion && diaryNote !== writingRestoreState.original
        ? diaryNote
        : writingRestoreState.newerDraft;
    setWritingRestoreState({ ...writingRestoreState, newerDraft });
    setDiaryNote(writingRestoreState.original);
  }

  function restoreNewerWritingDraft() {
    if (!writingRestoreState?.newerDraft) return;
    setDiaryNote(writingRestoreState.newerDraft);
  }

  async function saveWelcomeVoice() {
    if (!shop?.id || !welcomeVoice) {
      setDiaryNotice({
        tone: "error",
        text: "Record the shop welcome voice before saving it.",
      });
      return;
    }
    setSavingWelcomeVoice(true);
    setDiaryNotice(null);
    try {
      await uploadShopWelcomeVoice(Number(shop.id), welcomeVoice);
      setWelcomeVoice(null);
      await loadPage();
      setDiaryNotice({
        tone: "success",
        text: "Public shop message saved. Visitors can play it from the coming-soon shop space.",
      });
    } catch (err: any) {
      setDiaryNotice({
        tone: "error",
        text: shopAssetsRequestErrorMessage(err, "Shop welcome voice could not be saved."),
      });
    } finally {
      setSavingWelcomeVoice(false);
    }
  }


  async function submitDiaryEntry() {
    if (shopDiaryFeatureOff) {
      setDiaryNotice({ tone: "error", text: shopDiaryFeatureOffText });
      return;
    }
    if (!shop?.id) {
      setDiaryNotice({ tone: "error", text: "Save your shop details before publishing an update." });
      return;
    }
    if (!safeStr(diaryNote) && !diaryVoice) {
      setDiaryNotice({ tone: "error", text: "Add a short message or voice note first." });
      return;
    }

    setSavingDiaryEntry(true);
    setRecentlyPublishedDiaryEntry(null);
    setDiaryNotice(null);
    try {
      const diaryClanId = Number(shop?.clan_id || selectedClanId || 0) || null;
      const occurred = safeStr(diaryOccurredAt)
        ? new Date(`${diaryOccurredAt}T12:00:00`).toISOString()
        : new Date().toISOString();
      const diaryPayload = {
        clan_id: diaryClanId,
        shop_id: Number(shop.id),
        activity_type: diaryActivityType,
        note: safeStr(diaryNote),
        occurred_at: occurred,
        product_id: Number(diaryLinkedProductId || 0) || null,
        protected_trade_id: selectedDiaryTrade ? Number(selectedDiaryTrade.id || 0) : null,
        evidence_class: selectedDiaryTrade ? "counterparty_confirmed" : "owner_update",
        is_public: true,
      };
      const createdEntry = diaryVoice
        ? await createShopDiaryVoiceEntry(diaryPayload, diaryVoice)
        : await createShopDiaryEntry({
            ...diaryPayload,
            image_url: null,
            video_url: null,
          });
      const diaryRes = await getMyShopDiaryEntries({ shop_id: Number(shop.id), limit: 30 }).catch(() => ({ items: [] }));
      setDiaryEntries(Array.isArray(diaryRes?.items) ? diaryRes.items : []);
      setRecentlyPublishedDiaryEntry(isLivePublicDiaryEntry(createdEntry) ? createdEntry : null);
      resetDiaryForm();
      setDiaryNotice({
        tone: "success",
        text: isLivePublicDiaryEntry(createdEntry)
          ? "Shop update published. Share it now while it is live."
          : "Shop update saved in your history. It is not public because Shop Updates stay live for 24 hours.",
      });
    } catch (err: any) {
      setDiaryNotice({ tone: "error", text: shopAssetsRequestErrorMessage(err) });
    } finally {
      setSavingDiaryEntry(false);
    }
  }
  async function copyText(
    text: string,
    successMessage: string,
    missingMessage = "Nothing to copy yet."
  ) {
    if (!text) {
      showNotice("error", missingMessage);
      return;
    }

    const copied = await safeCopy(text);
    showNotice(
      copied ? "success" : "error",
      copied
        ? successMessage
        : "Clipboard copy was blocked. Refresh the public shop link before sharing."
    );
  }

  function openShopLink() {
    if (!shopLink) {
      showNotice(
        "error",
        "Public shop link is not ready yet. Refresh the shop identity, then try again."
      );
      return;
    }

    const opened = window.open(shopLink, "_blank", "noopener,noreferrer");
    showNotice(
      opened ? "success" : "error",
      opened
        ? "Opening public shop now."
        : "The browser blocked the public shop window. Copy the public link and open it manually."
    );
  }

  function setShopPreviewFromFile(file: File | null) {
    setShopSelectedFile(file);

    if (shopPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(shopPreviewUrl);
    }

    if (file) {
      const next = URL.createObjectURL(file);
      setShopPreviewUrl(next);
    } else {
      setShopPreviewUrl(firstTruthy(shopImageUrlInput));
    }
  }

  async function selectProfilePortraitForPublicShop() {
    const profileImageUrl = resolveProfileImageUrl(safeStr(me?.profile_image_url));
    if (!profileImageUrl) {
      showNotice("error", "Add a GSN profile portrait first, then return to Shop picture.");
      return;
    }

    setPreparingProfilePortrait(true);
    try {
      const response = await fetch(profileImageUrl);
      if (!response.ok) {
        throw new Error("Your GSN portrait could not be opened.");
      }

      const blob = await response.blob();
      if (!blob.type.toLowerCase().startsWith("image/")) {
        throw new Error("Your GSN portrait is not an eligible image file.");
      }

      const extensionByType: Record<string, string> = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
      };
      const extension = extensionByType[blob.type.toLowerCase()] || "jpg";
      const profilePortraitFile = new File(
        [blob],
        "gsn-profile-portrait." + extension,
        { type: blob.type || "image/jpeg" }
      );

      if (!mountedRef.current) return;
      setShopImageUrlInput("");
      setShopPreviewFromFile(profilePortraitFile);
      showNotice(
        "info",
        "Portrait selected for public shop use. Check the preview, then tap Save picture."
      );
    } catch (err: any) {
      if (!mountedRef.current) return;
      showNotice(
        "error",
        safeStr(err?.message) ||
          "Your portrait could not be prepared. Download it and choose it as a shop picture instead."
      );
    } finally {
      if (mountedRef.current) {
        setPreparingProfilePortrait(false);
      }
    }
  }

  async function setProductPreviewFromFile(file: File | null) {
    productImagePrepJobRef.current += 1;
    const prepJob = productImagePrepJobRef.current;
    setProductFormNotice(null);
    setPreparingProductImage(false);

    if (productPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(productPreviewUrl);
    }

    if (!file) {
      setProductSelectedFile(null);
      setProductOriginalFile(null);
      setProductPreviewUrl(firstTruthy(productImageUrlInput));
      if (productOriginalPreviewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(productOriginalPreviewUrl);
      }
      setProductOriginalPreviewUrl("");
      setProductMediaEnhancementApproved(false);
      return;
    }

    try {
      setPreparingProductImage(true);
      const prepared = await prepareSpotlightImageFile(file, {
        maxBytes: SHOP_GALLERY_IMAGE_UPLOAD_TARGET_BYTES,
      });

      if (productImagePrepJobRef.current !== prepJob) return;

      setProductSelectedFile(prepared.file);
      setProductOriginalFile(file);
      const next = URL.createObjectURL(prepared.file);
      setProductPreviewUrl(next);
      if (productOriginalPreviewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(productOriginalPreviewUrl);
      }
      setProductOriginalPreviewUrl(URL.createObjectURL(file));
      setProductMediaEnhancementApproved(false);
      showProductFormNotice(
        "info",
        prepared.message ||
          `${safeStr(prepared.file.name) || "Selected picture"} is ready for this shop item.`
      );
    } catch (err: any) {
      if (productImagePrepJobRef.current !== prepJob) return;
      setProductSelectedFile(null);
      setProductOriginalFile(null);
      setProductPreviewUrl(firstTruthy(productImageUrlInput));
      setProductOriginalPreviewUrl("");
      setProductMediaEnhancementApproved(false);
      showProductFormNotice(
        "error",
        safeStr(err?.message) || "This picture could not be prepared for the shop gallery."
      );
    } finally {
      if (productImagePrepJobRef.current === prepJob) {
        setPreparingProductImage(false);
      }
    }
  }

  async function setProductVideoPreviewFromFile(file: File | null) {
    setProductVideoSound(null);
    productVideoPrepJobRef.current += 1;
    const prepJob = productVideoPrepJobRef.current;
    setProductFormNotice(null);
    setPreparingProductVideo(false);

    if (productVideoPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(productVideoPreviewUrl);
    }
    if (productOriginalVideoPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(productOriginalVideoPreviewUrl);
    }

    if (!file) {
      setProductSelectedVideoFile(null);
      setProductVideoDurationSeconds(null);
      setProductVideoPreviewUrl(firstTruthy(productVideoUrlInput));
      setProductOriginalVideoPreviewUrl("");
      setProductVideoEnhancementApproved(false);
      return;
    }

    try {
      setPreparingProductVideo(true);
      const prepared = await prepareSpotlightVideoFile(file, {
        maxBytes: SPOTLIGHT_MAX_VIDEO_BYTES,
        maxDurationSeconds: SPOTLIGHT_PILOT_MAX_VIDEO_SECONDS,
      });

      if (productVideoPrepJobRef.current !== prepJob) return;

      setProductSelectedVideoFile(prepared.file);
      setProductVideoDurationSeconds(prepared.durationSeconds ?? null);
      const next = URL.createObjectURL(prepared.file);
      setProductVideoPreviewUrl(next);
      setProductOriginalVideoPreviewUrl(URL.createObjectURL(file));
      setProductVideoEnhancementApproved(false);
      let coverMessage = "";

      if (!safeStr(productImageUrlInput) && !safeStr(productPreviewUrl)) {
        try {
          const cover = await createShopGalleryCoverFromVideo(prepared.file);
          if (productVideoPrepJobRef.current !== prepJob) return;
          setProductSelectedFile(cover.file);
          setProductOriginalFile(cover.file);
          const coverPreview = URL.createObjectURL(cover.file);
          setProductPreviewUrl(coverPreview);
          coverMessage = ` ${cover.message}`;
        } catch {
          if (productVideoPrepJobRef.current !== prepJob) return;
          coverMessage =
            " GSN kept your video. If the cover does not appear, add a picture as the cover before posting.";
        }
      }

      showProductFormNotice(
        "info",
        prepared.message
          ? `${prepared.message.replace("spotlight-ready", "shop-gallery-ready")}${coverMessage}`
          : `${safeStr(prepared.file.name) || "Selected video"} is ready for this shop item.${coverMessage}`
      );
    } catch (err: any) {
      if (productVideoPrepJobRef.current !== prepJob) return;
      setProductSelectedVideoFile(null);
      setProductVideoDurationSeconds(null);
      setProductVideoPreviewUrl(firstTruthy(productVideoUrlInput));
      setProductOriginalVideoPreviewUrl("");
      setProductVideoEnhancementApproved(false);
      showProductFormNotice(
        "error",
        safeStr(err?.message) ||
          "This phone could not prepare that video for the shop gallery."
      );
    } finally {
      if (productVideoPrepJobRef.current === prepJob) {
        setPreparingProductVideo(false);
      }
    }
  }

  async function saveShopSignboard(extra?: { clear_image?: boolean; image_url?: string | null }) {
    if (marketplaceShopsFeatureOff) {
      showNotice("error", marketplaceShopsFeatureOffText);
      return;
    }

    setSavingShop(true);

    try {
      let nextImageUrl = safeStr(extra?.image_url ?? shopImageUrlInput) || null;

      if (shopSelectedFile) {
        setUploadingShopImage(true);
        nextImageUrl = await uploadMarketplaceImageFile(shopSelectedFile);
        if (!mountedRef.current) return;
      }

      const body: any = {
        clan_id: Number(shop?.clan_id || selectedClanId || 0) || null,
        name: fallbackShopName(),
        business_name: safeStr(businessName) || null,
        description: safeStr(shopDescription) || null,
        whatsapp_number: safeStr(shopWhatsApp) || null,
        telegram_handle: safeStr(shopTelegram) || null,
      };

      if (shop?.id && extra?.clear_image) {
        body.clear_image = true;
      } else {
        body.image_url = nextImageUrl;
      }

      const res = await apiJson<any>(shop?.id ? `/api/marketplace/shops/${shop.id}` : "/api/marketplace/shops", {
        method: shop?.id ? "PATCH" : "POST",
        body: JSON.stringify(body),
      });

      if (!mountedRef.current) return;
      if (res?.submitted_for_review) {
        showNotice(
          "success",
          safeStr(res?.message) || "Shop details were sent for community admin review."
        );
        return;
      }

      const updated = (res?.item || shop) as ShopRecord;
      setShop(updated);
      setShopName(firstTruthy(updated?.name));
      setBusinessName(firstTruthy(updated?.business_name));
      setShopDescription(firstTruthy(updated?.description));
      setShopWhatsApp(firstTruthy(updated?.whatsapp_number));
      setShopTelegram(firstTruthy(updated?.telegram_handle));
      setShopImageUrlInput(firstTruthy(updated?.image_url));
      setShopPreviewUrl(firstTruthy(updated?.image_url));
      setShopSelectedFile(null);
      setCollapsed((prev) => ({
        ...prev,
        signboard: true,
        products: false,
      }));
      showNotice("success", "Shop information saved. Shop info control closed.");
    } catch (err: any) {
      if (!mountedRef.current) return;
      showNotice("error", shopAssetsRequestErrorMessage(err, "Shop signboard could not be saved."));
    } finally {
      if (mountedRef.current) {
        setSavingShop(false);
        setUploadingShopImage(false);
      }
    }
  }

  async function ensureShopRecordForProduct(): Promise<ShopRecord | null> {
    if (shop?.id) return shop;

    if (marketplaceShopsFeatureOff) {
      showProductFormNotice("error", marketplaceShopsFeatureOffText);
      showGalleryActionNotice("error", marketplaceShopsFeatureOffText);
      return null;
    }

    const body = {
      clan_id: Number(selectedClanId || 0) || null,
      name: fallbackShopName(),
      business_name: safeStr(businessName) || null,
      description: safeStr(shopDescription) || null,
      whatsapp_number: safeStr(shopWhatsApp) || null,
      telegram_handle: safeStr(shopTelegram) || null,
      image_url: safeStr(shopImageUrlInput) || null,
    };

    const res = await apiJson<any>("/api/marketplace/shops", {
      method: "POST",
      body: JSON.stringify(body),
    });

    if (!mountedRef.current) return null;
    if (res?.submitted_for_review) {
      const message =
        safeStr(res?.message) || "Shop details were sent for community admin review.";
      showProductFormNotice("success", message);
      showGalleryActionNotice("success", message);
      return null;
    }

    const nextShop = (res?.item || null) as ShopRecord | null;
    if (!nextShop?.id) return null;

    setShop(nextShop);
    setShopName(firstTruthy(nextShop?.name, body.name));
    setBusinessName(firstTruthy(nextShop?.business_name, body.business_name));
    setShopDescription(firstTruthy(nextShop?.description, shopDescription));
    setShopWhatsApp(firstTruthy(nextShop?.whatsapp_number, shopWhatsApp));
    setShopTelegram(firstTruthy(nextShop?.telegram_handle, shopTelegram));
    setShopImageUrlInput(firstTruthy(nextShop?.image_url, shopImageUrlInput));
    setShopPreviewUrl(firstTruthy(nextShop?.image_url, shopPreviewUrl));
    return nextShop;
  }

  function resetProductForm() {
    setProductJourneyStep(1);
    setEditingProductId(null);
    setProductName("");
    setProductLabel("");
    setProductDescription("");
    setProductPrice("");
    setProductCurrency("NGN");
    setProductVisibility("community_visible");
    setProductImageUrlInput("");
    setProductImageUrls([]);
    setProductImageUploadMode("replace");
    setProductSelectedFile(null);
    setProductOriginalFile(null);
    setProductOriginalPreviewUrl("");
    setProductMediaEnhancementApproved(false);
    setProductVideoUrlInput("");
    setProductSelectedVideoFile(null);
    setProductVideoSound(null);
    setProductVideoDurationSeconds(null);
    setProductOriginalVideoPreviewUrl("");
    setProductVideoEnhancementApproved(false);
    setProductVoice(null);
    setProductVoiceDurationSeconds(null);
    setProductDescriptionAssistance(null);
    setProductDescriptionTranscription(null);
    productDescriptionRequestRef.current = null;

    if (productPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(productPreviewUrl);
    }
    setProductPreviewUrl("");

    if (productVideoPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(productVideoPreviewUrl);
    }
    if (productOriginalVideoPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(productOriginalVideoPreviewUrl);
    }
    setProductVideoPreviewUrl("");
    setProductFormNotice(null);
  }

  function startEditProduct(item: ProductRecord) {
    setEditingProductId(Number(item.id));
    setProductName(firstTruthy(item?.name));
    setProductLabel(extractProductLabel(firstTruthy(item?.description)));
    setProductDescription(stripProductMetadata(firstTruthy(item?.description)));
    setProductPrice(firstTruthy(item?.price));
    setProductCurrency(firstTruthy(item?.currency, "NGN"));
    setProductVisibility(firstTruthy(item?.visibility_mode, "community_visible"));
    setProductImageUrlInput(firstTruthy(item?.image_url));
    setProductImageUrls(
      Array.from(
        new Set(
          (Array.isArray(item?.image_urls) ? item.image_urls : [])
            .map((value) => firstTruthy(value))
            .filter(Boolean)
            .concat(firstTruthy(item?.image_url))
        )
      ).slice(0, 8)
    );
    setProductImageUploadMode("replace");
    setProductSelectedFile(null);
    setProductOriginalFile(null);
    setProductOriginalPreviewUrl(firstTruthy(item?.original_image_url));
    setProductMediaEnhancementApproved(false);
    setProductVideoUrlInput(firstTruthy(item?.video_url));
    setProductSelectedVideoFile(null);
    setProductVideoSound(null);
    setProductVideoDurationSeconds(null);
    setProductOriginalVideoPreviewUrl(
      firstTruthy(item?.compatible_original_video_url, item?.original_video_url)
    );
    setProductVideoEnhancementApproved(false);
    setProductVoice(null);
    setProductVoiceDurationSeconds(null);
    setProductDescriptionAssistance(null);
    setProductDescriptionTranscription(null);
    productDescriptionRequestRef.current = null;

    if (productPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(productPreviewUrl);
    }
    setProductPreviewUrl(firstTruthy(item?.image_url));

    if (productVideoPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(productVideoPreviewUrl);
    }
    setProductVideoPreviewUrl(firstTruthy(item?.video_url));
  }

  function openAddForPublicSlot(slotNumber: number) {
    if (marketplaceShopsFeatureOff) {
      setSelectedPublicSlot(slotNumber);
      showGalleryActionNotice("error", marketplaceShopsFeatureOffText, slotNumber);
      return;
    }

    setSelectedPublicSlot(slotNumber);
    setGalleryActionNotice(null);
    setLastSavedPublicBlock(null);
    resetProductForm();
    setProductFormNotice(null);
    setProductVisibility("community_visible");
    setProductEditorOpen(true);
    setCollapsed((prev) => ({ ...prev, products: false }));
    revealProductEditor();
  }

  function revealSelectedPublicBlock() {
    if (typeof window === "undefined") return;
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const target = document.getElementById("shop-assets-selected-public-block");
        target?.scrollIntoView({ behavior: "auto", block: "center" });
        target?.focus({ preventScroll: true });
      });
    });
  }

  function revealProductEditor() {
    if (typeof window === "undefined") return;
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const target = document.getElementById("shop-assets-product-editor");
        target?.scrollIntoView({ behavior: "auto", block: "start" });
        target?.focus({ preventScroll: true });
      });
    });
  }

  function openEditForPublicSlot(item: ProductRecord, slotNumber: number) {
    if (marketplaceShopsFeatureOff) {
      setSelectedPublicSlot(slotNumber);
      showGalleryActionNotice("error", marketplaceShopsFeatureOffText, slotNumber);
      return;
    }

    setSelectedPublicSlot(slotNumber);
    setGalleryActionNotice(null);
    setLastSavedPublicBlock(null);
    startEditProduct(item);
    setProductFormNotice(null);
    setProductEditorOpen(true);
    setCollapsed((prev) => ({ ...prev, products: false }));
    revealProductEditor();
  }

  function openQuickAddProduct() {
    if (marketplaceShopsFeatureOff) {
      setPublicBlocksOpen(true);
      showGalleryActionNotice("error", marketplaceShopsFeatureOffText, selectedPublicSlot);
      revealSelectedPublicBlock();
      return;
    }

    const firstEmptySlotIndex = publicGallerySlots.findIndex((slot) => !slot);
    if (firstEmptySlotIndex >= 0) {
      openAddForPublicSlot(firstEmptySlotIndex + 1);
      return;
    }

    setPublicBlocksOpen(true);
    showGalleryActionNotice(
      "error",
      "All 12 shop spaces are filled. Remove or replace an item before adding another.",
      selectedPublicSlot
    );
    revealSelectedPublicBlock();
  }

  function closeProductEditor() {
    resetProductForm();
    setProductEditorOpen(false);
  }

  function openProductJourneyStep(step: ProductJourneyStep) {
    setProductFormNotice(null);
    setProductJourneyStep(step);
    revealProductEditor();
  }

  function continueProductJourneyToDetails() {
    if (preparingProductImage || preparingProductVideo) {
      showProductFormNotice(
        "info",
        "Please wait while GSN prepares your picture or video."
      );
      return;
    }

    if (
      !productSelectedFile &&
      !productSelectedVideoFile &&
      !safeStr(productImageUrlInput) &&
      !safeStr(productVideoUrlInput)
    ) {
      showProductFormNotice("error", "Add a picture or video before continuing.");
      return;
    }

    if (productVideoSound && !productVideoSound.rightsConfirmed) {
      showProductFormNotice(
        "error",
        "Confirm that you created the added sound or have permission to use it."
      );
      return;
    }

    openProductJourneyStep(2);
  }

  function previewProductJourney() {
    if (!safeStr(productName)) {
      showProductFormNotice("error", "Add the item name first.");
      return;
    }

    if (!safeStr(productPrice)) {
      showProductFormNotice("error", "Add the item price first.");
      return;
    }

    openProductJourneyStep(3);
  }

  function renderProductSubmitButton() {
    return (
      <PrimaryButton
        onClick={() => void submitProduct()}
        disabled={
          marketplaceShopsFeatureOff ||
          savingProduct ||
          preparingProductImage ||
          preparingProductVideo ||
          Boolean(productVideoSound && !productVideoSound.rightsConfirmed)
        }
        busy={savingProduct || preparingProductImage || preparingProductVideo}
        busyLabel={
          preparingProductImage || preparingProductVideo
            ? "Preparing media..."
            : editingProductId
            ? "Updating..."
            : "Posting..."
        }
        fullWidth
        stableHeight={isCompact ? 56 : 48}
        debugId="shop-assets.product.submit"
      >
        {editingProductId ? "Save changes" : "Post item"}
      </PrimaryButton>
    );
  }

  async function submitProduct() {
    if (marketplaceShopsFeatureOff) {
      showProductFormNotice("error", marketplaceShopsFeatureOffText);
      showGalleryActionNotice("error", marketplaceShopsFeatureOffText, selectedPublicSlot);
      return;
    }

    if (preparingProductImage || preparingProductVideo) {
      showProductFormNotice(
        "info",
        "Please wait while GSN prepares the selected media, then tap Post item again."
      );
      return;
    }

    if (!safeStr(productName)) {
      showProductFormNotice("error", "Add the item name first.");
      return;
    }

    if (!safeStr(productPrice)) {
      showProductFormNotice("error", "Add the item price first.");
      return;
    }
    if (productVideoSound && !productVideoSound.rightsConfirmed) {
      showProductFormNotice(
        "error",
        "Confirm that you created the added sound or have permission to use it."
      );
      return;
    }

    const targetVisibility = safeStr(productVisibility || "community_visible");
    const editingProduct = editingProductId
      ? products.find((item) => Number(item.id) === Number(editingProductId))
      : null;
    const editingAlreadyPublic =
      editingProduct?.is_active !== false &&
      firstTruthy(editingProduct?.visibility_mode, "community_visible") ===
        "community_visible";

    if (
      targetVisibility === "community_visible" &&
      !editingAlreadyPublic &&
      occupiedPublicSlotCount >= publicProductSlotsTotal
    ) {
      showProductFormNotice(
        "error",
        "All 12 public shop spaces are filled. Remove or replace an item before adding another."
      );
      return;
    }

    setSavingProduct(true);

    try {
      const activeShop = await ensureShopRecordForProduct();
      if (!mountedRef.current) return;
      if (!activeShop?.id) {
        showProductFormNotice(
          "error",
          "GSN could not prepare your public shop yet. Save shop info once, then post the item again."
        );
        setSavingProduct(false);
        return;
      }

      const wasEditingProduct = Boolean(editingProductId);
      let nextImageUrl = safeStr(productImageUrlInput) || null;
      let nextOriginalImageUrl = safeStr(editingProduct?.original_image_url) || null;
      let nextEnhancedImageUrl = safeStr(editingProduct?.enhanced_image_url) || null;
      let nextVideoUrl = safeStr(productVideoUrlInput) || null;
      let nextOriginalVideoUrl = safeStr(editingProduct?.original_video_url) || null;
      let nextCompatibleOriginalVideoUrl =
        safeStr(editingProduct?.compatible_original_video_url) || null;
      let nextEnhancedVideoUrl = safeStr(editingProduct?.enhanced_video_url) || null;
      const editingImageUrl = safeStr(editingProduct?.image_url);
      const editingVideoUrl = safeStr(editingProduct?.video_url);
      let nextImageUrls = Array.from(
        new Set(
          (productImageUrls.length ? productImageUrls : [editingImageUrl])
            .map((value) => safeStr(value))
            .filter(Boolean)
        )
      ).slice(0, 8);

      if (productSelectedFile) {
        const prepared = await uploadMarketplaceImagePreparation(
          productSelectedFile,
          productOriginalFile,
          Number(activeShop?.clan_id || selectedClanId || 0) || null,
          targetVisibility === "vault_private" ? "vault" : "marketplace"
        );
        nextImageUrl = prepared.url;
        nextEnhancedImageUrl = prepared.url;
        nextOriginalImageUrl = prepared.originalUrl || null;
        nextImageUrls =
          productImageUploadMode === "append" && nextImageUrls.length
            ? [...nextImageUrls, prepared.url].slice(0, 8)
            : [prepared.url, ...nextImageUrls.slice(1)].slice(0, 8);
        if (!mountedRef.current) return;
      }

      if (!productSelectedFile && nextImageUrls.length && nextImageUrl !== nextImageUrls[0]) {
        nextImageUrls = [nextImageUrl, ...nextImageUrls.slice(1)].filter(
          (value): value is string => Boolean(value)
        ).slice(0, 8);
      }
      nextImageUrl = nextImageUrls[0] || nextImageUrl;

      if (productSelectedFile && !productMediaEnhancementApproved) {
        showProductFormNotice(
          "error",
          "Compare the original and prepared picture, then approve the enhancement before posting."
        );
        setSavingProduct(false);
        return;
      }

      if (productSelectedVideoFile) {
        if (!productVideoEnhancementApproved) {
          showProductFormNotice(
            "error",
            "Compare the original and prepared video, then approve the finish before posting."
          );
          setSavingProduct(false);
          return;
        }
        const preparedVideo = await uploadMarketplaceVideoFile(
          productSelectedVideoFile,
          productVideoDurationSeconds,
          null,
          productVideoSound
        );
        nextVideoUrl = preparedVideo.url;
        nextEnhancedVideoUrl = preparedVideo.url;
        nextOriginalVideoUrl = preparedVideo.originalUrl || null;
        nextCompatibleOriginalVideoUrl = preparedVideo.compatibleOriginalUrl || null;
        if (!nextOriginalVideoUrl) {
          throw new Error("GSN could not retain the original video for reversal.");
        }
        if (!nextCompatibleOriginalVideoUrl) {
          throw new Error("GSN could not prepare a browser-compatible original for reversal.");
        }
        if (!mountedRef.current) return;
      }

      if (!nextImageUrl) {
        if (productSelectedVideoFile) {
          try {
            const cover = await createShopGalleryCoverFromVideo(productSelectedVideoFile);
            if (!mountedRef.current) return;
            nextImageUrl = await uploadMarketplaceImageFile(
              cover.file,
              Number(activeShop?.clan_id || selectedClanId || 0) || null,
              targetVisibility === "vault_private" ? "vault" : "marketplace"
            );
            if (!mountedRef.current) return;
            showProductFormNotice("info", cover.message);
          } catch {
            if (!mountedRef.current) return;
            if (nextVideoUrl) {
              nextImageUrl = nextVideoUrl;
            }
          }
        } else if (nextVideoUrl) {
          nextImageUrl = nextVideoUrl;
        }

        if (!nextImageUrl) {
          showProductFormNotice(
            "error",
            `Shop space ${selectedPublicSlot} needs a picture or a video before it can be posted.`
          );
          setSavingProduct(false);
          return;
        }
      }

      const pictureChangedWithoutNewVideo =
        Boolean(editingProduct) &&
        !productSelectedVideoFile &&
        Boolean(editingVideoUrl) &&
        safeStr(nextVideoUrl) === editingVideoUrl &&
        (Boolean(productSelectedFile) ||
          (Boolean(safeStr(productImageUrlInput)) &&
            safeStr(productImageUrlInput) !== editingImageUrl));
      if (pictureChangedWithoutNewVideo) {
        nextVideoUrl = null;
      }

      const body = {
        clan_id: Number(activeShop?.clan_id || selectedClanId || 0),
        shop_id: Number(activeShop.id),
        name: safeStr(productName),
        description: composeProductDescription(
          productLabel,
          productDescription,
          targetVisibility === "community_visible" ? selectedPublicSlot : 0
        ),
        price: safeStr(productPrice),
        currency: safeStr(productCurrency || "NGN"),
        image_url: nextImageUrl,
        image_urls: nextImageUrls,
        original_image_url: nextOriginalImageUrl,
        enhanced_image_url: nextEnhancedImageUrl,
        media_enhancement_status: productSelectedFile
          ? productMediaEnhancementApproved
            ? "approved"
            : "pending_approval"
          : undefined,
        video_url: nextVideoUrl,
        original_video_url: nextOriginalVideoUrl,
        compatible_original_video_url: nextCompatibleOriginalVideoUrl,
        enhanced_video_url: nextEnhancedVideoUrl,
        video_enhancement_status: productSelectedVideoFile
          ? productVideoEnhancementApproved
            ? "approved"
            : "pending_approval"
          : undefined,
        visibility_mode: targetVisibility,
      };

      const path = editingProductId
        ? `/api/marketplace/products/${editingProductId}`
        : "/api/marketplace/products";

      const method = editingProductId ? "PATCH" : "POST";

      const saveRes = await apiJson<any>(path, {
        method,
        body: JSON.stringify(body),
      });

      if (!mountedRef.current) return;
      if (saveRes?.submitted_for_review) {
        const message =
          safeStr(saveRes?.message) || "Product listing was sent for community admin review.";
        await loadPage();
        if (!mountedRef.current) return;
        showProductFormNotice("success", message);
        showGalleryActionNotice("success", message, selectedPublicSlot);
        setLastSavedPublicBlock(null);
        resetProductForm();
        setProductEditorOpen(false);
        setPublicBlocksOpen(true);
        revealSelectedPublicBlock();
        return;
      }

      const savedId = Number(
        saveRes?.item?.id ||
          saveRes?.product?.id ||
          saveRes?.data?.id ||
          saveRes?.id ||
          editingProductId ||
          0
      );
      let productVoiceError = "";
      if (savedId > 0 && productVoice) {
        try {
          await uploadProductVoice(savedId, productVoice);
        } catch (err: any) {
          productVoiceError = shopAssetsRequestErrorMessage(
            err,
            "The item was saved, but its voice note could not be attached."
          );
        }
      }
      const refreshedProducts = await loadPage();
      if (!mountedRef.current) return;
      let hydratedProducts = refreshedProducts;
      if (savedId > 0 && (nextImageUrl || nextVideoUrl)) {
        rememberShopProductMedia(savedId, {
          image_url: nextImageUrl,
          video_url: nextVideoUrl,
        });
        hydratedProducts = refreshedProducts.map((item) =>
          Number(item?.id) === savedId
            ? {
                ...item,
                image_url: firstTruthy(item?.image_url, nextImageUrl),
                image_urls: Array.isArray(item?.image_urls) && item.image_urls.length
                  ? item.image_urls
                  : nextImageUrls,
                video_url: firstTruthy(item?.video_url, nextVideoUrl),
              }
            : item
        );
        setProducts(hydratedProducts);
      }
      if (targetVisibility === "community_visible") {
        const savedSlotNumber = selectedPublicSlot;
        setSelectedPublicSlot(savedSlotNumber);
        setLastSavedPublicBlock(
          savedId > 0
            ? {
                productId: savedId,
                slotNumber: savedSlotNumber,
                wasEditing: wasEditingProduct,
              }
            : null
        );
        showGalleryActionNotice(
          "success",
          nextVideoUrl
            ? `Shop item ${savedSlotNumber} saved with video. Open the public shop, open the item, then tap Sound on to hear the audio.`
            : `Shop item ${savedSlotNumber} saved with picture. It is now visible in your public shop.`,
          savedSlotNumber
        );
      } else {
        setLastSavedPublicBlock(null);
        showGalleryActionNotice(
          "success",
          wasEditingProduct ? "Private item updated." : "Private item posted.",
          selectedPublicSlot
        );
      }
      if (productVoiceError) {
        setEditingProductId(savedId || editingProductId);
        setProductFormNotice({ tone: "error", text: productVoiceError });
        setProductEditorOpen(true);
        setPublicBlocksOpen(true);
        return;
      }
      const savedProduct = hydratedProducts.find(
        (item) => Number(item?.id || 0) === savedId
      );
      if (savedProduct) {
        props.onProductSaved?.(savedProduct);
      }
      resetProductForm();
      setProductEditorOpen(false);
      setPublicBlocksOpen(true);
      setCollapsed((prev) => ({
        ...prev,
        products: true,
        posted: false,
      }));
      revealSelectedPublicBlock();
    } catch (err: any) {
      if (!mountedRef.current) return;
      const message = shopAssetsRequestErrorMessage(
        err,
        "Product could not be saved. Check the picture, video format, and file size."
      );
      showProductFormNotice("error", message);
      showGalleryActionNotice("error", message, selectedPublicSlot);
    } finally {
      if (mountedRef.current) setSavingProduct(false);
    }
  }

  async function revertProductMedia() {
    const product = products.find((item) => Number(item.id) === Number(editingProductId));
    if (!editingProductId || product?.media_enhancement?.original_image_url_available !== true) return;
    setSavingProduct(true);
    try {
      await apiJson<any>(`/api/marketplace/products/${editingProductId}`, {
        method: "PATCH",
        body: JSON.stringify({
          media_enhancement_status: "reverted",
        }),
      });
      await loadPage();
      if (mountedRef.current) {
        setProductMediaEnhancementApproved(false);
        showProductFormNotice("success", "The original listing picture is live again. The prepared version was retained.");
      }
    } catch (error: any) {
      showProductFormNotice("error", safeStr(error?.message) || "The original picture could not be restored.");
    } finally {
      if (mountedRef.current) setSavingProduct(false);
    }
  }

  async function revertProductVideo() {
    const product = products.find((item) => Number(item.id) === Number(editingProductId));
    if (
      !editingProductId ||
      product?.video_enhancement?.original_video_url_available !== true
    ) {
      return;
    }
    setSavingProduct(true);
    try {
      await apiJson<any>(`/api/marketplace/products/${editingProductId}`, {
        method: "PATCH",
        body: JSON.stringify({
          video_enhancement_status: "reverted",
        }),
      });
      await loadPage();
      if (mountedRef.current) {
        const compatibleOriginalVideoUrl = firstTruthy(
          product?.compatible_original_video_url,
          product?.original_video_url
        );
        setProductVideoUrlInput(compatibleOriginalVideoUrl);
        setProductVideoPreviewUrl(compatibleOriginalVideoUrl);
        setProductOriginalVideoPreviewUrl(compatibleOriginalVideoUrl);
        setProductVideoEnhancementApproved(false);
        showProductFormNotice(
          "success",
          "The original listing video is live again. The prepared version was retained."
        );
      }
    } catch (error: any) {
      showProductFormNotice(
        "error",
        safeStr(error?.message) || "The original video could not be restored."
      );
    } finally {
      if (mountedRef.current) setSavingProduct(false);
    }
  }

  async function deleteProduct(productId: number) {
    const deletedSlotNumber = selectedPublicSlot;
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        "Delete this product permanently? This removes the shop item and reposts. Vault media and active Vault links will be retired, and any linked Spotlight will stop. It cannot be restored; upload it again if needed."
      )
    ) {
      return;
    }

    setDeletingProductId(productId);
    setLastSavedPublicBlock((current) =>
      current?.productId === productId ? null : current
    );

    try {
      await apiJson<any>(`/api/marketplace/products/${productId}`, {
        method: "DELETE",
      });
      forgetShopProductMedia(productId);
      deletedProductIdsRef.current.add(productId);
      props.onProductDeleted?.(productId);
      if (!mountedRef.current) return;
      setProducts((current) =>
        current.filter((item) => Number(item?.id || 0) !== productId)
      );
      if (editingProductId === productId) {
        closeProductEditor();
      }
      showNotice(
        "success",
        "Product permanently deleted. Upload it again if you need it later."
      );
      showGalleryActionNotice(
        "success",
        `Shop space ${deletedSlotNumber} is empty. The product was permanently deleted; upload it again if you need it later.`,
        deletedSlotNumber
      );
      setPublicBlocksOpen(true);
      revealSelectedPublicBlock();
      void loadPage();
    } catch (err: any) {
      if (!mountedRef.current) return;
      const message = safeStr(err?.message) || "Product could not be permanently deleted.";
      showNotice("error", message);
      showGalleryActionNotice("error", message, deletedSlotNumber);
      setPublicBlocksOpen(true);
      revealSelectedPublicBlock();
    } finally {
      if (mountedRef.current) setDeletingProductId(null);
    }
  }

  if (loading) {
    return (
      <div style={{ maxWidth: embedded ? "none" : 1180, margin: "0 auto", display: "grid", gap: 18 }}>
        {!embedded ? (
          <PageTopNav
            sectionLabel="Shop Control"
            title="Pictures & Products"
            subtitle="Loading your shop picture and items..."
            homeTo={routes.dashboard}
            homeLabel="Dashboard"
            backTo={routes.shop}
            backLabel="Shop Control"
          />
        ) : null}

        <section style={pageCard()}>
          <div style={helperText()}>Loading shop assets...</div>
        </section>
      </div>
    );
  }

  return (
    <div
      style={{
        maxWidth: embedded ? "none" : 1180,
        margin: "0 auto",
        paddingBottom: embedded ? 0 : 40,
        display: "grid",
        gap: 18,
      }}
    >
      {!embedded ? (
        <PageTopNav
          sectionLabel="Shop Control"
          title="Pictures & Products"
          subtitle="Set your shop picture, add public items, or prepare a private Vault offer."
          homeTo={routes.dashboard}
          homeLabel="Dashboard"
          backTo={routes.shop}
          backLabel="Shop Control"
        />
      ) : null}

      {notice ? <div style={noticeCard(notice.tone)}>{notice.text}</div> : null}

      {!embedded ? (
        <>
      <section
        style={{
          ...pageCard(
            "linear-gradient(180deg, #08111F 0%, #0B1F33 52%, #102A43 100%)"
          ),
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            right: isCompact ? 10 : 10,
            top: isCompact ? 10 : -18,
            opacity: 0.075,
            pointerEvents: "none",
            transform: isCompact ? "rotate(-6deg)" : "rotate(-4deg)",
          }}
        >
          <GSNBrandMark width={isCompact ? 116 : 172} height={isCompact ? 144 : 216} />
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1.08fr) 320px",
            gap: 16,
            alignItems: "start",
            position: "relative",
            zIndex: 1,
          }}
        >
          <div>
            <div style={{ ...sectionLabel(), color: "#D8B95B" }}>Manage your shop</div>

            <div
              style={{
                marginTop: 10,
                color: "#F8FBFF",
                fontWeight: 900,
                fontSize: isCompact ? 28 : 34,
                lineHeight: 1.12,
              }}
            >
              {firstTruthy(shop?.name, "Your shop")}
            </div>

            <div
              style={{
                marginTop: 12,
                ...helperText(),
                maxWidth: 860,
                color: "#D7E3F1",
              }}
            >
              Change the shop picture, manage items everyone can see, or prepare a private Vault offer.
            </div>

            <div
              style={{
                marginTop: 14,
                display: "flex",
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              {iconBadge("image", <>Shop picture: {safeStr(shopPreviewUrl) ? "Ready" : "Needed"}</>, true)}
              {iconBadge("shop", <>Shop items: {occupiedPublicSlotCount} / {publicProductSlotsTotal}</>, occupiedPublicSlotCount > 0)}
              {iconBadge("lock", <>Vault lesson positions: {vaultProducts.length} / 5</>, vaultProducts.length > 0)}
              {iconBadge("document", <>Not shown: {hiddenProducts.length}</>)}
            </div>

            <div
              style={{
                marginTop: 16,
                ...workbenchActionGrid(isCompact),
              }}
            >
              <StableCtaLink
                to={routes.shop}
                fullWidth
                stableHeight={isCompact ? 56 : 48}
                debugId="shop-assets.back-shop-control"
              >
                Back to Shop Control
              </StableCtaLink>

              <PrimaryButton
                onClick={openShopLink}
                fullWidth
                stableHeight={isCompact ? 56 : 48}
                debugId="shop-assets.open-public-shop"
              >
                Open public shop
              </PrimaryButton>

              <SecondaryButton
                onClick={() =>
                  copyText(
                    buildPublicShopMessage(shopLink),
                    "Shop link and message copied.",
                    "Public shop link is not ready yet. Refresh the shop identity, then try again."
                  )
                }
                fullWidth
                stableHeight={isCompact ? 56 : 48}
                style={isCompact ? { gridColumn: "1 / -1" } : undefined}
                debugId="shop-assets.copy-public-link"
              >
                Copy shop link
              </SecondaryButton>
            </div>
          </div>

          <div
            style={{
              ...softCard("rgba(255,255,255,0.96)"),
              border: "1px solid rgba(212,175,55,0.14)",
              boxShadow: "0 18px 38px rgba(2,12,27,0.16)",
            }}
          >
            <div style={sectionLabel()}>At a glance</div>

            <div
              style={{
                marginTop: 12,
                display: "grid",
                gridTemplateColumns: isCompact ? "1fr" : "1fr 1fr",
                gap: 10,
              }}
            >
              <div style={statTile()}>
                <div style={sectionLabel()}>{labelWithIcon("shop", "Shop items")}</div>
                <div
                  style={{
                    marginTop: 8,
                    color: "#0B1F33",
                    fontWeight: 900,
                    fontSize: 22,
                  }}
                >
                  {occupiedPublicSlotCount}
                </div>
                <div style={{ marginTop: 6, ...helperText(), fontSize: 12 }}>
                  Items people can see
                </div>
              </div>

              <div style={statTile()}>
                <div style={sectionLabel()}>{labelWithIcon("lock", "Vault")}</div>
                <div
                  style={{
                    marginTop: 8,
                    color: "#0B1F33",
                    fontWeight: 900,
                    fontSize: 22,
                  }}
                >
                  {vaultProducts.length}
                </div>
                <div style={{ marginTop: 6, ...helperText(), fontSize: 12 }}>
                  Private offers
                </div>
              </div>

              <div style={statTile()}>
                <div style={sectionLabel()}>{labelWithIcon("document", "Not shown")}</div>
                <div
                  style={{
                    marginTop: 8,
                    color: "#0B1F33",
                    fontWeight: 900,
                    fontSize: 22,
                  }}
                >
                  {hiddenProducts.length}
                </div>
                <div style={{ marginTop: 6, ...helperText(), fontSize: 12 }}>
                  Older items to review
                </div>
              </div>
            </div>
          </div>
        </div>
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
            <div style={sectionLabel()}>Start here</div>
            <div style={{ marginTop: 8, ...helperText(), maxWidth: 760 }}>
              Set the shop picture first, add public items next, then use Vault only for private offers.
            </div>
          </div>

          <SubtleButton
            onClick={() => toggleSection("guidance")}
            debugId="shop-assets.toggle-guidance"
          >
            {collapsed.guidance ? "Open" : "Collapse"}
          </SubtleButton>
        </div>

        {!collapsed.guidance ? (
          <div
            style={{
              marginTop: 14,
              display: "grid",
              gridTemplateColumns: isCompact ? "1fr" : "repeat(3, minmax(0, 1fr))",
              gap: 12,
            }}
          >
            <div style={innerCard("#FCFEFF")}>
              <div style={sectionLabel()}>{labelWithIcon("image", "1. Shop picture")}</div>
              <div style={{ marginTop: 8, ...helperText(), color: "#0B1F33" }}>
                Make the shop face clear before people see the product shelf.
              </div>
            </div>

            <div style={innerCard("#FFFFFF")}>
              <div style={sectionLabel()}>{labelWithIcon("cart", "2. Shop items")}</div>
              <div style={{ marginTop: 8, ...helperText(), color: "#0B1F33" }}>
                Add products or services that everyone may browse and share.
              </div>
            </div>

            <div style={innerCard("#FFFBEF")}>
              <div style={sectionLabel()}>{labelWithIcon("lock", "3. Vault lessons")}</div>
              <div style={{ marginTop: 8, ...helperText(), color: "#0B1F33" }}>
                Publish focused lessons and supporting materials through controlled Vault access.
              </div>
            </div>
          </div>
        ) : null}
      </section>
        </>
      ) : null}

      {!embedded || pictureTaskFocused ? (
      <section
        id="shop-assets-picture"
        data-shop-picture-first-view={pictureTaskFocused ? "true" : undefined}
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
            <div style={sectionLabel()}>{labelWithIcon("image", pictureTaskFocused ? "Shop picture" : "Public shop picture")}</div>
            <div style={{ marginTop: 8, ...helperText() }}>
              {pictureTaskFocused
                ? "Every public shop uses the approved My GSN Shop entrance. Choose the supporting picture GSN should keep for this shop."
                : "The animated entrance is shared by every GSN shop. This picture belongs to this shop only. It does not change the community picture or any other member's shop."}
            </div>
          </div>

          {!pictureTaskFocused ? (
            <SubtleButton
              onClick={() => setSectionCollapsed("signboard", !collapsed.signboard)}
              stableHeight={48}
              fullWidth={isCompact}
              debugId="shop-assets.toggle-signboard"
            >
              {collapsed.signboard ? "Open" : "Collapse"}
            </SubtleButton>
          ) : null}
        </div>

        {!collapsed.signboard || pictureTaskFocused ? (
        <div
          style={{
            marginTop: 14,
            display: "grid",
            gridTemplateColumns: isCompact ? "1fr" : "340px minmax(0, 1fr)",
            gap: 18,
            alignItems: "start",
          }}
        >
          <div>
            <div
              style={{
                width: "100%",
                height: 260,
                borderRadius: 28,
                overflow: "hidden",
                border: "1px solid rgba(212,175,55,0.18)",
                background:
                  "linear-gradient(180deg, #0A1625 0%, #11263B 56%, #193A58 100%)",
                position: "relative",
                padding: 10,
                boxShadow:
                  "0 22px 48px rgba(2,12,27,0.24), inset 0 1px 0 rgba(255,255,255,0.04)",
              }}
            >
              <div
                style={{
                  position: "relative",
                  width: "100%",
                  height: "100%",
                  minHeight: 240,
                  borderRadius: 22,
                  overflow: "hidden",
                  border: "1px solid rgba(212,175,55,0.14)",
                  background:
                    "linear-gradient(180deg, #11263B 0%, #193A58 100%)",
                }}
              >
                <UniversalShopSignboard
                  shopName={firstTruthy(shopName, shop?.name, businessName, "My Shop")}
                  businessName={firstTruthy(businessName, shop?.business_name, me?.business_name)}
                  personalName={firstTruthy(shop?.owner_display_name, shop?.owner_name, me?.display_name, me?.name)}
                  shopImageUrl={shopPreviewUrl}
                  compact={isCompact}
                  context="owner-preview"
                />

                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    background:
                      "linear-gradient(180deg, rgba(0,0,0,0.02) 0%, rgba(0,0,0,0.08) 54%, rgba(0,0,0,0.50) 100%)",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "flex-end",
                    padding: 18,
                    color: "#FFFFFF",
                  }}
                >
                  <div style={{ marginTop: 6, fontSize: 13, opacity: 0.95 }}>
                    {firstTruthy(shop?.marketplace_name, shop?.community_name, "Selected community")}
                  </div>
                  <div style={{ marginTop: 6, fontSize: 13, opacity: 0.95 }}>
                    {gmfnId}
                  </div>
                </div>
              </div>
            </div>
            {safeStr(shopPreviewUrl) ? (
              <div
                data-shop-supporting-picture-preview="true"
                style={{
                  marginTop: 10,
                  display: "grid",
                  gridTemplateColumns: "56px minmax(0, 1fr)",
                  gap: 10,
                  alignItems: "center",
                  padding: 10,
                  borderRadius: 16,
                  border: "1px solid rgba(212,175,55,0.18)",
                  background: "rgba(255,255,255,0.92)",
                }}
              >
                <img
                  src={shopPreviewUrl}
                  alt="Current supporting shop picture"
                  width={56}
                  height={56}
                  style={{
                    width: 56,
                    height: 56,
                    display: "block",
                    objectFit: "cover",
                    borderRadius: 13,
                    border: "1px solid rgba(212,175,55,0.24)",
                  }}
                />
                <div style={{ ...helperText(), fontSize: 12.5, lineHeight: 1.35 }}>
                  Supporting shop picture saved. The public billboard uses the universal Blessed Satch template.
                </div>
              </div>
            ) : null}
          </div>

          <div style={{ display: "grid", gap: 14 }}>
            <div
              style={{
                ...innerCard("rgba(255,255,255,0.98)"),
                border: "1px solid rgba(212,175,55,0.12)",
                boxShadow: "0 16px 34px rgba(2,12,27,0.10)",
              }}
            >
              <div style={sectionLabel()}>{pictureTaskFocused ? "Choose a picture" : "Picture control"}</div>

              <div style={{ marginTop: 10, ...helperText() }}>
                {pictureTaskFocused
                  ? "Choose a clear picture, check the preview, then save it."
                  : "Save the shop name, contact handles, note, and optional picture together. You can save this information without adding a picture."}
              </div>

              {marketplaceShopsFeatureOff ? (
                <div style={{ marginTop: 12, ...noticeCard("error") }}>
                  {marketplaceShopsFeatureOffText}
                </div>
              ) : null}

              <div style={{ marginTop: 14, display: "grid", gap: 12 }}>
                <input
                  type="file"
                  data-gmfn-action-root="true"
                  data-cta-id="shop-assets.profile.image-file"
                  accept="image/*"
                  onChange={(e) => setShopPreviewFromFile(e.target.files?.[0] || null)}
                  style={inputStyle()}
                />

                {pictureTaskFocused ? (
                  <>
                    {safeStr(me?.profile_image_url) ? (
                      <details
                        data-shop-profile-portrait-option="true"
                        style={{ ...innerCard("#FFFFFF"), padding: 12 }}
                      >
                        <StableDisclosureSummary
                          debugId="shop-assets.picture.profile-portrait-option"
                          stableHeight={44}
                          style={{ color: "#0B2D4A", fontSize: 13, fontWeight: 950 }}
                        >
                          Use my GSN portrait (optional)
                        </StableDisclosureSummary>
                        <div
                          style={{
                            marginTop: 10,
                            display: "grid",
                            gridTemplateColumns: "54px minmax(0, 1fr)",
                            gap: 12,
                            alignItems: "center",
                          }}
                        >
                          <img
                            src={resolveProfileImageUrl(safeStr(me?.profile_image_url))}
                            alt="Your current GSN profile portrait"
                            width={54}
                            height={54}
                            loading="lazy"
                            decoding="async"
                            style={{
                              width: 54,
                              height: 54,
                              display: "block",
                              objectFit: "cover",
                              borderRadius: 16,
                              border: "1px solid rgba(212,175,55,0.26)",
                            }}
                          />
                          <div style={helperText()}>
                            This creates a separate public shop copy. Your shop picture will not
                            change automatically when your profile portrait changes.
                          </div>
                        </div>
                        <SecondaryButton
                          onClick={() => void selectProfilePortraitForPublicShop()}
                          disabled={
                            preparingProfilePortrait ||
                            savingShop ||
                            uploadingShopImage ||
                            marketplaceShopsFeatureOff
                          }
                          busy={preparingProfilePortrait}
                          busyLabel="Preparing portrait..."
                          fullWidth
                          stableHeight={48}
                          debugId="shop-assets.picture.use-profile-portrait"
                          style={{ marginTop: 12 }}
                        >
                          Use this portrait publicly
                        </SecondaryButton>
                      </details>
                    ) : null}

                    <details data-shop-picture-link-option="true" style={{ ...innerCard("#FFFFFF"), padding: 12 }}>
                      <StableDisclosureSummary
                        debugId="shop-assets.picture.link-option"
                        stableHeight={44}
                        style={{ color: "#0B2D4A", fontSize: 13, fontWeight: 950 }}
                      >
                        Use a picture link instead (optional)
                      </StableDisclosureSummary>
                      <input
                        value={shopImageUrlInput}
                        onChange={(e) => {
                          setShopImageUrlInput(e.target.value);
                          if (!shopSelectedFile) {
                            setShopPreviewUrl(e.target.value);
                          }
                        }}
                        placeholder="Paste public shop image URL"
                        style={{ ...inputStyle(), marginTop: 10 }}
                      />
                    </details>
                  </>
                ) : (
                  <input
                    value={shopImageUrlInput}
                    onChange={(e) => {
                      setShopImageUrlInput(e.target.value);
                      if (!shopSelectedFile) {
                        setShopPreviewUrl(e.target.value);
                      }
                    }}
                    placeholder="Or paste public shop image URL"
                    style={inputStyle()}
                  />
                )}

                {!pictureTaskFocused ? (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: isCompact ? "1fr" : "1fr 1fr",
                    gap: 12,
                  }}
                >
                  <div>
                    <div style={sectionLabel()}>Shop display name (optional short trading name)</div>
                    <input
                      value={shopName}
                      onChange={(e) => setShopName(e.target.value)}
                      placeholder="Optional short display name"
                      style={{ ...inputStyle(), marginTop: 8 }}
                    />
                  </div>

                  <div>
                    <div style={sectionLabel()}>Business name (full name)</div>
                    <input
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="Full business name, if applicable"
                      style={{ ...inputStyle(), marginTop: 8 }}
                    />
                  </div>

                  <div>
                    <div style={sectionLabel()}>WhatsApp</div>
                    <input
                      value={shopWhatsApp}
                      onChange={(e) => setShopWhatsApp(e.target.value)}
                      placeholder="WhatsApp number"
                      style={{ ...inputStyle(), marginTop: 8 }}
                    />
                  </div>

                  <div>
                    <div style={sectionLabel()}>Telegram</div>
                    <input
                      value={shopTelegram}
                      onChange={(e) => setShopTelegram(e.target.value)}
                      placeholder="Telegram handle"
                      style={{ ...inputStyle(), marginTop: 8 }}
                    />
                  </div>

                  <div style={{ gridColumn: isCompact ? "auto" : "1 / span 2" }}>
                    <div style={sectionLabel()}>Short shop note</div>
                    <textarea
                      value={shopDescription}
                      onChange={(e) => setShopDescription(e.target.value)}
                      placeholder="Say what this shop offers in one short note."
                      style={{ ...textAreaStyle(), marginTop: 8 }}
                    />
                  </div>
                </div>
                ) : null}

                <div style={ownerActionGrid(isCompact)}>
                  <PrimaryButton
                    onClick={() => void saveShopSignboard()}
                    disabled={savingShop || uploadingShopImage || marketplaceShopsFeatureOff}
                    busy={savingShop || uploadingShopImage}
                    busyLabel={savingShop ? "Saving..." : "Uploading..."}
                    fullWidth
                    stableHeight={isCompact ? 56 : 48}
                    debugId="shop-assets.signboard.save"
                  >
                    {pictureTaskFocused ? "Save picture" : "Save shop info"}
                  </PrimaryButton>

                  <SecondaryButton
                    onClick={() => {
                      setShopSelectedFile(null);
                      setPreparingProfilePortrait(false);
                      if (shopPreviewUrl.startsWith("blob:")) {
                        URL.revokeObjectURL(shopPreviewUrl);
                      }
                      setShopPreviewUrl(firstTruthy(shop?.image_url));
                      setShopImageUrlInput(firstTruthy(shop?.image_url));
                    }}
                    fullWidth
                    stableHeight={isCompact ? 56 : 48}
                    debugId="shop-assets.signboard.reset-preview"
                  >
                    Reset preview
                  </SecondaryButton>

                  <SecondaryButton
                    onClick={() =>
                      void saveShopSignboard({
                        clear_image: true,
                        image_url: null,
                      })
                    }
                    disabled={
                      savingShop ||
                      uploadingShopImage ||
                      marketplaceShopsFeatureOff ||
                      !safeStr(shopPreviewUrl)
                    }
                    busy={savingShop || uploadingShopImage}
                    busyLabel={savingShop ? "Saving..." : "Uploading..."}
                    fullWidth
                    stableHeight={isCompact ? 56 : 48}
                    debugId="shop-assets.signboard.remove-picture"
                  >
                    Remove picture
                  </SecondaryButton>
                </div>
              </div>
            </div>
          </div>
        </div>
        ) : null}
      </section>
      ) : null}

      {!embedded || embeddedSection === "diary" ? (
      <section
        id="shop-assets-diary"
        data-shop-update-first-view="true"
        style={{ ...pageCard("#FFFFFF"), scrollMarginTop: embedded ? 118 : 24 }}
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
            <div style={sectionLabel()}>{labelWithIcon("document", "Shop update")}</div>
            <div style={{ marginTop: 8, ...helperText(), maxWidth: 760 }}>
              Write one short message for people who visit your shop. Use Shop items when you need a picture or video.
            </div>
          </div>
          {iconBadge("document", <>{diaryEntries.length} updates</>, diaryEntries.length > 0)}
        </div>

        {diaryNotice ? (
          <div style={{ marginTop: 12, ...noticeCard(diaryNotice.tone) }}>
            {diaryNotice.text}
          </div>
        ) : shopDiaryFeatureOff ? (
          <div style={{ marginTop: 12, ...noticeCard("error") }}>
            {shopDiaryFeatureOffText}
          </div>
        ) : null}

        <details
          style={{ marginTop: 12, ...innerCard("#F8FBFF"), padding: isCompact ? 12 : 14 }}
        >
          <StableDisclosureSummary
            debugId="shop-assets.welcome-voice.toggle"
            stableHeight={46}
            style={{ color: "#0B1F33", fontWeight: 950, fontSize: 14 }}
          >
            Public shop message
          </StableDisclosureSummary>
          <div style={{ marginTop: 12, display: "grid", gap: 12 }}>
            <div style={{ ...helperText(), fontSize: 12.5, lineHeight: 1.45 }}>
              Record one public message for visitors. Use it for a welcome, product news, or another important announcement. It stays until you replace or delete it.
            </div>
            {Number(shop?.voice_attachment_id || 0) > 0 || shop?.voice_deleted_at ? (
              <ShopVoiceNotePlayer
                attachmentId={Number(shop?.voice_attachment_id || 0)}
                durationSeconds={shop?.voice_duration_seconds}
                deletedAt={shop?.voice_deleted_at}
                speakerName={shop?.voice_speaker_name || me?.display_name}
                speakerGmfnId={shop?.voice_speaker_gmfn_id || me?.gmfn_id}
                shopName={firstTruthy(shopName, shop?.name)}
                canDelete={Number(shop?.voice_attachment_id || 0) > 0}
                onDeleted={async () => {
                  await loadPage();
                }}
                label="Current shop welcome"
                debugId="shop-assets.welcome-voice.listen"
              />
            ) : null}
            <VoiceNoteRecorder
              value={welcomeVoice}
              onChange={setWelcomeVoice}
              maxSeconds={60}
              disabled={savingWelcomeVoice}
              debugPrefix="shop-assets.welcome-voice.record"
              compact
            />
            <PrimaryButton
              type="button"
              onClick={() => void saveWelcomeVoice()}
              disabled={!welcomeVoice || savingWelcomeVoice || !shop?.id}
              busy={savingWelcomeVoice}
              busyLabel="Saving welcome..."
              fullWidth
              stableHeight={50}
              debugId="shop-assets.welcome-voice.save"
            >
              {shop?.voice_attachment_id ? "Replace shop message" : "Save shop message"}
            </PrimaryButton>
          </div>
        </details>

        {recentlyPublishedDiaryEntry ? (
          <div
            style={{
              marginTop: 12,
              ...innerCard("linear-gradient(180deg, #FFFDF7 0%, #FFFFFF 100%)"),
              display: "flex",
              alignItems: isCompact ? "stretch" : "center",
              justifyContent: "space-between",
              flexDirection: isCompact ? "column" : "row",
              gap: 10,
            }}
          >
            <div>
              <div style={{ color: "#07172C", fontSize: 15, fontWeight: 950 }}>
                Ready to share
              </div>
              <div style={{ marginTop: 4, ...helperText(), fontSize: 12.5, lineHeight: 1.4 }}>
                GSN prepared the caption and correct Shop destination. Choose WhatsApp, phone share, or a social channel and review before sending. Opening sharing is not proof that anything was submitted or published.
              </div>
            </div>
            <SocialTagShareButton
              target={buildShopDiaryShareTarget(recentlyPublishedDiaryEntry)}
              nativeFileShare={buildShopDiaryNativeFileShare(recentlyPublishedDiaryEntry)}
              managedPublishing={{
                sources: [{ key: "public-shop", source_type: "public_shop", label: shopShareName, description: "The rich public shop preview." }],
                shopName: shopShareName,
              }}
              buttonLabel="Share update"
              buttonKind="primary"
              minWidth={isCompact ? "100%" : 170}
              fullWidth={isCompact}
              stableHeight={isCompact ? 52 : 46}
              debugId={`shop-assets.diary.${recentlyPublishedDiaryEntry.id}.share-now`}
              onResult={(tone, text, channel) =>
                handleShopDiaryShareResult(recentlyPublishedDiaryEntry, tone, text, channel)
              }
            />
          </div>
        ) : null}


        <div
          style={{
            marginTop: 14,
            display: "grid",
            gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1.1fr) minmax(280px, 0.9fr)",
            gap: 14,
            alignItems: "start",
          }}
        >
          <div data-shop-update-composer="true" style={innerCard("#FCFEFF")}>
            <div style={{ display: "grid", gap: 12 }}>
              <div>
                <div style={sectionLabel()}>What should visitors know?</div>
                <textarea value={diaryNote} onChange={(event) => setDiaryNote(event.target.value)} placeholder="For example: Available today. Message me to order." style={{ ...textAreaStyle(), marginTop: 8, minHeight: 96, fontSize: isCompact ? 16 : 15 }} />
                <div style={{ marginTop: 8, display: "grid", gap: 8 }}>
                  <SecondaryButton
                    onClick={() => void requestWritingHelp()}
                    disabled={writingAssistanceBusy || !safeStr(diaryNote)}
                    busy={writingAssistanceBusy}
                    busyLabel="Checking your words..."
                    fullWidth={isCompact}
                    stableHeight={isCompact ? 48 : 42}
                    debugId="shop-assets.diary.writing-assistance"
                  >
                    Make this clearer (optional)
                  </SecondaryButton>
                  <div style={{ ...helperText(), fontSize: 12.5, lineHeight: 1.45 }}>
                    GSN may suggest clearer wording. It does not publish, change your draft, or charge Pipeline Credit unless you explicitly apply the suggestion.
                  </div>
                </div>
                {writingAssistance ? (
                  <div
                    data-shop-update-writing-assistance-result={writingAssistance.status}
                    style={{ ...innerCard("#F8FBFF"), marginTop: 10, padding: 12 }}
                  >
                    <div style={{ color: "#0B1F33", fontSize: 13.5, fontWeight: 950 }}>
                      {writingAssistance.status === "succeeded"
                        ? "Check the suggestion"
                        : writingAssistance.status === "unknown"
                        ? "Outcome not confirmed"
                        : writingAssistance.status === "rejected"
                        ? "Suggestion not offered"
                        : "Writing help unavailable"}
                    </div>
                    {writingAssistance.simulated ? (
                      <div style={{ marginTop: 7, ...helperText(), color: "#8A4B08", fontSize: 12.5 }}>
                        Local test suggestion — not live AI assistance.
                      </div>
                    ) : null}
                    {writingAssistance.status === "succeeded" && writingAssistance.suggestion_text ? (
                      <>
                        <div style={{ marginTop: 8, display: "grid", gap: 7 }}>
                          <div style={{ ...helperText(), fontSize: 12 }}>Your original remains saved in this form.</div>
                          <div style={{ color: "#10243A", fontSize: 13.5, lineHeight: 1.5, fontWeight: 750 }}>
                            {writingAssistance.suggestion_text}
                          </div>
                        </div>
                        <div style={{ marginTop: 10, ...ownerActionGrid(isCompact) }}>
                          <StableButton
                            type="button"
                            onClick={applyWritingSuggestion}
                            disabled={diaryNote !== safeStr(writingAssistance.original_text)}
                            stableHeight={isCompact ? 46 : 42}
                            debugId="shop-assets.diary.writing-assistance.apply"
                          >
                            Apply to draft
                          </StableButton>
                          {writingRestoreState ? (
                            <SecondaryButton
                              onClick={restoreWritingOriginal}
                              stableHeight={isCompact ? 46 : 42}
                              debugId="shop-assets.diary.writing-assistance.restore-original"
                            >
                              Restore original
                            </SecondaryButton>
                          ) : null}
                          {writingRestoreState?.newerDraft ? (
                            <SecondaryButton
                              onClick={restoreNewerWritingDraft}
                              stableHeight={isCompact ? 46 : 42}
                              debugId="shop-assets.diary.writing-assistance.restore-newer"
                            >
                              Restore newer edits
                            </SecondaryButton>
                          ) : null}
                        </div>
                        {diaryNote !== safeStr(writingAssistance.original_text) && !writingRestoreState ? (
                          <div style={{ marginTop: 8, ...helperText(), color: "#8A4B08" }}>
                            Your draft changed after this suggestion was prepared, so GSN will not replace it.
                          </div>
                        ) : null}
                      </>
                    ) : (
                      <div style={{ marginTop: 7, ...helperText(), fontSize: 12.5 }}>
                        {writingAssistance.status === "unknown"
                          ? "Retry checks this same request. Your original draft remains unchanged."
                          : writingAssistance.status === "rejected"
                          ? "The suggestion may have changed a price, condition, availability, delivery detail, or other meaning."
                          : "Keep editing your original draft or try again later."}
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
              <VoiceNoteRecorder
                value={diaryVoice}
                onChange={setDiaryVoice}
                maxSeconds={60}
                disabled={savingDiaryEntry}
                debugPrefix="shop-assets.diary.voice"
                compact
              />
              <details style={{ ...innerCard("#FFFFFF"), padding: isCompact ? 12 : 14 }}>
                <StableDisclosureSummary debugId="shop-assets.diary.more-options" stableHeight={44} style={{ color: "#0B1F33", fontWeight: 950, fontSize: 14 }}>
                  More details (optional)
                </StableDisclosureSummary>
                <div style={{ marginTop: 12, display: "grid", gap: 12 }}>
                  <div style={{ display: "grid", gridTemplateColumns: isCompact ? "1fr" : "1fr 1fr", gap: 12 }}>
                    <div>
                      <div style={sectionLabel()}>Activity type</div>
                      <select value={diaryActivityType} onChange={(event) => setDiaryActivityType(event.target.value)} style={{ ...inputStyle(), marginTop: 8 }}>
                        {SHOP_DIARY_ACTIVITY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </select>
                    </div>
                    <div>
                      <div style={sectionLabel()}>When?</div>
                      <input type="date" value={diaryOccurredAt} onChange={(event) => setDiaryOccurredAt(event.target.value)} style={{ ...inputStyle(), marginTop: 8 }} />
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: isCompact ? "1fr" : "1fr 1fr", gap: 12 }}>
                    <div>
                      <div style={sectionLabel()}>Related shop item (optional)</div>
                      <select value={diaryLinkedProductId} onChange={(event) => setDiaryLinkedProductId(event.target.value)} style={{ ...inputStyle(), marginTop: 8 }}>
                        <option value="">No product link</option>
                        {publicProducts.map((item) => <option key={`diary-product-${item.id}`} value={String(item.id)}>{firstTruthy(item.name, `Shop item ${publicBlockNumberForProduct(item)}`)}</option>)}
                      </select>
                    </div>
                    <div>
                      <div style={sectionLabel()}>Trade Evidence (optional)</div>
                      <select value={diaryLinkedTradeId} onChange={(event) => setDiaryLinkedTradeId(event.target.value)} style={{ ...inputStyle(), marginTop: 8 }}>
                        <option value="">No Trade Evidence link</option>
                        {diaryTradeOptions.map((trade) => <option key={`diary-trade-${trade.id}`} value={String(trade.id || "")}>{protectedTradeOptionLabel(trade)}</option>)}
                      </select>
                      <div style={{ marginTop: 7, ...helperText(), fontSize: 12.5, lineHeight: 1.45 }}>
                        {diaryTradeOptions.length > 0 ? "Only confirmed Trade Evidence for this shop can strengthen this update." : "No confirmed Trade Evidence is linked to this shop yet."}
                      </div>
                    </div>
                  </div>
                </div>
              </details>
              <div style={ownerActionGrid(isCompact)}>
                <PrimaryButton onClick={() => void submitDiaryEntry()} disabled={savingDiaryEntry || shopDiaryFeatureOff} busy={savingDiaryEntry} busyLabel="Adding..." fullWidth stableHeight={isCompact ? 56 : 48} debugId="shop-assets.diary.submit">Publish update</PrimaryButton>
                <SecondaryButton onClick={resetDiaryForm} fullWidth stableHeight={isCompact ? 56 : 48} debugId="shop-assets.diary.reset">Clear</SecondaryButton>
              </div>
            </div>
          </div>
          <details open={!isCompact} style={{ ...innerCard("#FFFFFF"), padding: isCompact ? 12 : 14 }}>
            <StableDisclosureSummary debugId="shop-assets.diary.recent.toggle" stableHeight={44} style={{ color: "#0B1F33", fontWeight: 950, fontSize: 14 }}>
              Recent updates ({diaryEntries.length})
            </StableDisclosureSummary>
            <div style={{ marginTop: 8, ...helperText() }}>Owner updates stay separate from product offers. Evidence links remain inside the opened history.</div>
            <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
              {diaryEntries.length > 0 ? diaryEntries.slice(0, 4).map((entry) => (
                <div key={`owner-diary-${entry.id}`} style={{ ...innerCard("#F8FBFF"), padding: 12 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                    <strong style={{ color: "#0B1F33", fontSize: 13 }}>{entry.activity_label || "Other update"}</strong>
                    <span style={badge(entry.evidence_class === "counterparty_confirmed")}>{entry.evidence_label || "Owner update"}</span>
                  </div>
                  <div style={{ marginTop: 6, color: "#526C84", fontSize: 12.5, lineHeight: 1.35 }}>{new Date(entry.occurred_at || entry.created_at || Date.now()).toLocaleDateString()}{entry.product_name ? ` - ${entry.product_name}` : ""}{entry.protected_trade_code ? ` - Trade Evidence ${entry.protected_trade_code}` : ""}</div>
                  <div style={{ marginTop: 6, color: "#07172C", fontSize: 13.5, fontWeight: 700, lineHeight: 1.35 }}>{entry.note}</div>
                  {Number(entry.voice_attachment_id || 0) > 0 || entry.voice_deleted_at ? (
                    <div style={{ marginTop: 9 }}>
                      <ShopVoiceNotePlayer
                        attachmentId={Number(entry.voice_attachment_id || 0)}
                        durationSeconds={entry.voice_duration_seconds}
                        deletedAt={entry.voice_deleted_at}
                        speakerName={entry.voice_speaker_name}
                        speakerGmfnId={entry.voice_speaker_gmfn_id}
                        shopName={firstTruthy(shopName, shop?.name)}
                        canDelete={Number(entry.voice_attachment_id || 0) > 0}
                        onDeleted={async () => {
                          await loadPage();
                        }}
                        label="Shop Update voice"
                        debugId={`shop-assets.diary.${entry.id}.voice.listen`}
                      />
                    </div>
                  ) : null}
                  <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: isCompact ? "1fr" : "repeat(auto-fit, minmax(140px, 1fr))", gap: 8 }}>
                    {isLivePublicDiaryEntry(entry) ? (
                      <SocialTagShareButton
                        target={buildShopDiaryShareTarget(entry)}
                        nativeFileShare={buildShopDiaryNativeFileShare(entry)}
                        managedPublishing={{
                          sources: [{ key: "public-shop", source_type: "public_shop", label: shopShareName, description: "The rich public shop preview." }],
                          shopName: shopShareName,
                        }}
                        buttonLabel="Share update"
                        buttonKind="secondary"
                        fullWidth
                        stableHeight={isCompact ? 46 : 42}
                        debugId={`shop-assets.diary.${entry.id}.share`}
                        onResult={(tone, text, channel) =>
                          handleShopDiaryShareResult(entry, tone, text, channel)
                        }
                      />
                    ) : null}
                    <StableCtaLink
                      to={appendShopDiarySpotlightHandoff(routes.shop, Number(entry.id))}
                      onClick={() => writeShopDiarySpotlightHandoff(entry, firstTruthy(shopName, shop?.name))}
                      fullWidth
                      kind="soft"
                      stableHeight={isCompact ? 46 : 42}
                      debugId={`shop-assets.diary.${entry.id}.promote`}
                    >
                      Promote this update
                    </StableCtaLink>
                    {entry.protected_trade_id ? (
                      <StableCtaLink
                        to={marketplaceBasePath.includes("#") ? marketplaceBasePath : `${marketplaceBasePath}#marketplace-trade-evidence`}
                        kind="soft"
                        fullWidth
                        stableHeight={isCompact ? 46 : 42}
                        debugId={`shop-assets.diary.${entry.id}.supporting-record`}
                      >
                        Evidence
                      </StableCtaLink>
                    ) : null}
                  </div>
                </div>
              )) : <div style={{ ...helperText(), padding: 12 }}>No shop updates yet. Publish the first message when you have something real to share.</div>}
            </div>
          </details>
        </div>
      </section>
      ) : null}
      {embedded && embeddedSection === "products" ? (
        <section data-shop-items-first-view="true" style={pageCard("#FFFFFF")}>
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
              <div style={sectionLabel()}>
                {ownerProductManageFocusRequested
                  ? ownerProductCreateFocusRequested
                    ? "Add a shop item"
                    : "Manage this product"
                  : "Shop items"}
              </div>
              <div style={{ marginTop: 8, ...helperText(), maxWidth: 760 }}>
                {ownerProductManageFocusRequested
                  ? ownerProductCreateFocusRequested
                    ? "This space is ready for the product or service you want customers to see."
                    : "Choose Change media or details, or Delete permanently. Other shop tools stay out of the way."
                  : "Add an item, or open Your shop items to change what customers can see."}
              </div>
            </div>

            {!ownerProductManageFocusRequested ? (
              <div
              style={{
                display: "flex",
                gap: 8,
                alignItems: "center",
                flexWrap: "wrap",
                justifyContent: isCompact ? "stretch" : "flex-end",
                width: isCompact ? "100%" : undefined,
              }}
            >
              {iconBadge(
                "shop",
                <>{occupiedPublicSlotCount} of {publicProductSlotsTotal} spaces filled</>,
                occupiedPublicSlotCount > 0
              )}
              <PrimaryButton
                onClick={openQuickAddProduct}
                fullWidth={isCompact}
                stableHeight={isCompact ? 52 : 46}
                minWidth={isCompact ? undefined : 152}
                debugId="shop-assets.product.quick-add"
              >
                + Add item
              </PrimaryButton>
            </div>
            ) : null}
          </div>

          {marketplaceShopsFeatureOff ? (
            <div style={{ marginTop: 14, ...noticeCard("error") }}>
              {marketplaceShopsFeatureOffText}
            </div>
          ) : null}

          <details
            open={ownerProductManageFocusRequested || publicBlocksOpen}
            onToggle={(event) => {
              if (!ownerProductManageFocusRequested) {
                setPublicBlocksOpen(event.currentTarget.open);
              }
            }}
            style={{ marginTop: 14, ...innerCard("#FCFEFF"), padding: isCompact ? 12 : 14 }}
          >
            <StableDisclosureSummary debugId="shop-assets.products.blocks.toggle" stableHeight={44} style={{ color: "#0B1F33", fontWeight: 950, fontSize: 14 }}>
              {ownerProductManageFocusRequested
                ? ownerProductCreateFocusRequested
                  ? "This shop space"
                  : "This product"
                : "Your shop items"}
            </StableDisclosureSummary>
            {!ownerProductManageFocusRequested ? (
            <div
            style={{
              marginTop: 16,
              display: "grid",
              gridTemplateColumns: isCompact
                ? "repeat(3, minmax(0, 1fr))"
                : "repeat(6, minmax(0, 1fr))",
              gap: 10,
            }}
          >
            {publicGallerySlots.map((item, index) => {
              const slotNumber = index + 1;
              const isSelected = selectedPublicSlot === slotNumber;
              const itemImage = resolveAssetSrc(item?.image_url);
              const itemVideo = resolveAssetSrc(item?.video_url);
              const itemName = firstTruthy(item?.name, `Shop item ${slotNumber}`);

              return (
                <StableButton
                  key={slotNumber}
                  kind="secondary"
                  onClick={() => setSelectedPublicSlot(slotNumber)}
                  stableHeight={isCompact ? 126 : 118}
                  style={{
                    borderRadius: 18,
                    padding: 8,
                    border: isSelected
                      ? "2px solid rgba(212,175,55,0.92)"
                      : "1px solid rgba(20,52,83,0.16)",
                    background: item
                      ? "linear-gradient(180deg, #FFFFFF 0%, #F8FBFF 100%)"
                      : "linear-gradient(180deg, #F8FBFF 0%, #EDF5FF 100%)",
                    boxShadow: isSelected
                      ? "0 16px 30px rgba(212,175,55,0.18)"
                      : "0 10px 24px rgba(7,20,36,0.08)",
                    color: "#0B1F33",
                    textAlign: "left",
                    display: "grid",
                    gridTemplateRows: "18px 48px minmax(0, 1fr)",
                    gap: 6,
                  }}
                  debugId={`shop-assets.public-slot.${slotNumber}.select`}
                  aria-label={`Select shop space ${slotNumber}`}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 6,
                      minWidth: 0,
                    }}
                  >
                    <span
                      style={{
                        fontWeight: 950,
                        fontSize: 12,
                        whiteSpace: "nowrap",
                        flexShrink: 0,
                      }}
                    >
                      Item {slotNumber}
                    </span>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 900,
                        color: item ? "#168447" : "#64748B",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        minWidth: 0,
                      }}
                    >
                      {item ? "Live" : "Available"}
                    </span>
                  </div>

                  <div
                    style={{
                      height: 48,
                      borderRadius: 12,
                      overflow: "hidden",
                      background: item
                        ? "linear-gradient(180deg, #0A1625 0%, #193A58 100%)"
                        : "rgba(122,152,195,0.10)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      border: "1px solid rgba(20,52,83,0.12)",
                    }}
                  >
                    {itemVideo ? (
                      <video
                        src={itemVideo}
                        poster={itemImage || undefined}
                        muted
                        playsInline
                        preload="metadata"
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                          display: "block",
                        }}
                      />
                    ) : itemImage ? (
                      <img
                        src={itemImage}
                        alt={itemName}
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                          display: "block",
                        }}
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 999,
                          display: "inline-grid",
                          placeItems: "center",
                          color: "#8A5A00",
                          fontSize: 26,
                          fontWeight: 1000,
                          lineHeight: 1,
                          background: "linear-gradient(180deg, #FFFFFF 0%, #FFF7D6 100%)",
                          border: "1px solid rgba(214,170,69,0.44)",
                          boxShadow: "0 8px 18px rgba(7,20,36,0.10)",
                        }}
                      >
                        +
                      </span>
                    )}
                  </div>

                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 900,
                      color: "#31506D",
                      lineHeight: 1.25,
                      overflow: "hidden",
                      display: "-webkit-box",
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical",
                    }}
                  >
                    {item ? itemName : "Add item"}
                  </div>
                </StableButton>
              );
            })}
          </div>
            ) : null}

          <div
            style={{
              marginTop: 16,
              display: "grid",
              gridTemplateColumns: isCompact ? "1fr" : "280px minmax(0, 1fr)",
              gap: 14,
              alignItems: "stretch",
            }}
          >
            <div
              style={{
                borderRadius: 24,
                overflow: "hidden",
                minHeight: 190,
                background:
                  "linear-gradient(180deg, #0A1625 0%, #11263B 56%, #193A58 100%)",
                border: "1px solid rgba(212,175,55,0.18)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {selectedPublicProduct?.video_url ? (
                <video
                  src={resolveAssetSrc(selectedPublicProduct.video_url)}
                  poster={resolveAssetSrc(selectedPublicProduct.image_url) || undefined}
                  controls
                  playsInline
                  preload="metadata"
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    display: "block",
                    background: "#0B1F33",
                  }}
                />
              ) : selectedPublicProduct?.image_url ? (
                <img
                  src={resolveAssetSrc(selectedPublicProduct.image_url)}
                  alt={firstTruthy(selectedPublicProduct.name, `Shop item ${selectedPublicSlot}`)}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    display: "block",
                  }}
                />
              ) : (
                <div style={{ color: "#D7E3F1", fontWeight: 900 }}>
                  No picture or video yet
                </div>
              )}
            </div>

            <div
              id="shop-assets-selected-public-block"
              data-owner-product-manage-target={selectedPublicProduct?.id || ""}
              data-owner-product-manage-mode={
                ownerProductManageFocusRequested ? "focused" : undefined
              }
              tabIndex={-1}
              style={{ ...innerCard("#FCFEFF"), scrollMarginTop: embedded ? 118 : 24 }}
            >
              <div style={sectionLabel()}>
                {ownerProductManageFocusRequested
                  ? ownerProductCreateFocusRequested
                    ? "Add to this shop space"
                    : "Manage this shop item"
                  : "Selected shop item"}
              </div>
              <div
                style={{
                  marginTop: 8,
                  color: "#0B1F33",
                  fontWeight: 950,
                  fontSize: isCompact ? 24 : 28,
                  lineHeight: 1.12,
                }}
              >
                Shop item {selectedPublicSlot}
              </div>

              <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
                {iconBadge(
                  selectedPublicProduct ? "check" : "hash",
                  selectedPublicProduct ? "Live in your shop" : "Ready to use",
                  Boolean(selectedPublicProduct)
                )}
                {iconBadge("shop", "Products & Services")}
                {selectedPublicProduct?.video_url ? iconBadge("video", "Video") : null}
              </div>

              {galleryActionNotice?.slotNumber === selectedPublicSlot ? (
                <div style={{ marginTop: 12, ...noticeCard(galleryActionNotice.tone) }}>
                  {galleryActionNotice.text}
                </div>
              ) : null}

              {ownerProductManageFocusRequested &&
              galleryActionNotice?.slotNumber === selectedPublicSlot &&
              galleryActionNotice.tone === "success" &&
              (selectedPublicProduct
                ? props.focusedProductReturnPath
                : props.focusedShopReturnPath) ? (
                <StableCtaLink
                  to={
                    selectedPublicProduct
                      ? String(props.focusedProductReturnPath)
                      : String(props.focusedShopReturnPath)
                  }
                  kind="secondary"
                  fullWidth
                  stableHeight={isCompact ? 56 : 48}
                  debugId="shop-assets.focused-product.return"
                  style={{ marginTop: 10 }}
                >
                  {selectedPublicProduct ? "View updated product" : "Back to public shop"}
                </StableCtaLink>
              ) : null}

              {!ownerProductManageFocusRequested &&
              galleryActionNotice?.slotNumber === selectedPublicSlot &&
              galleryActionNotice.tone === "success" &&
              lastSavedPublicBlock?.slotNumber === selectedPublicSlot &&
              lastSavedPublicBlock.productId > 0 &&
              gmfnIdValue ? (
                <StableCtaLink
                  to={buildProductDeepLink(
                    gmfnIdValue,
                    lastSavedPublicBlock.productId,
                    lastSavedPublicBlock.slotNumber
                  )}
                  kind="secondary"
                  fullWidth
                  stableHeight={isCompact ? 56 : 48}
                  debugId="shop-assets.ordinary-product.view-public"
                  style={{ marginTop: 10 }}
                >
                  {lastSavedPublicBlock.wasEditing
                    ? "View updated product"
                    : "View product in public shop"}
                </StableCtaLink>
              ) : null}

              <div style={{ marginTop: 12, ...helperText(), maxWidth: 620 }}>
                {selectedPublicProduct
                  ? firstTruthy(
                      stripProductMetadata(firstTruthy(selectedPublicProduct.description)),
                      firstTruthy(selectedPublicProduct.name, "This item has no description yet.")
                    )
                  : "Add a product or service here with a picture or short video."}
              </div>

              {selectedPublicProduct ? (
                <div
                  style={{
                    marginTop: 12,
                    color: "#0B1F33",
                    fontWeight: 900,
                    fontSize: 16,
                  }}
                >
                  {firstTruthy(selectedPublicProduct.name, "Public item")}{" "}
                  {firstTruthy(selectedPublicProduct.price, "0")}{" "}
                  {firstTruthy(selectedPublicProduct.currency, "NGN")}
                </div>
              ) : null}

              <div
                style={{
                  marginTop: 14,
                  ...ownerActionGrid(isCompact),
                  minHeight: selectedPublicProduct ? (isCompact ? 236 : 108) : isCompact ? 68 : 54,
                }}
              >
                {selectedPublicProduct ? (
                  <>
                    <PrimaryButton
                      onClick={() => openEditForPublicSlot(selectedPublicProduct, selectedPublicSlot)}
                      fullWidth
                      stableHeight={isCompact ? 56 : 48}
                      debugId={`shop-assets.public-slot.${selectedPublicSlot}.edit`}
                    >
                      Change media or details
                    </PrimaryButton>

                    <SecondaryButton
                      onClick={() => void deleteProduct(Number(selectedPublicProduct.id))}
                      disabled={deletingProductId === Number(selectedPublicProduct.id)}
                      busy={deletingProductId === Number(selectedPublicProduct.id)}
                      busyLabel="Deleting..."
                      fullWidth
                      stableHeight={isCompact ? 56 : 48}
                      debugId={`shop-assets.public-slot.${selectedPublicSlot}.delete`}
                    >
                      Delete permanently
                    </SecondaryButton>

                    {!ownerProductManageTargetActive ? (
                      <>
                    <SubtleButton
                      onClick={() =>
                        copyText(
                          buildPublicShopMessage(
                            buildProductDeepLink(
                              gmfnIdValue,
                              Number(selectedPublicProduct.id),
                              selectedPublicSlot
                            ),
                            selectedPublicProduct,
                            selectedPublicSlot
                          ),
                          "Shop item link and message copied. It opens this item in the public shop."
                        )
                      }
                      fullWidth
                      stableHeight={isCompact ? 56 : 48}
                      debugId={`shop-assets.public-slot.${selectedPublicSlot}.copy-link`}
                    >
                      Copy shop link
                    </SubtleButton>

                    {Number(selectedPublicProduct.id || 0) > 0 ? (
                      <StableCtaLink
                        to={buildPaidRepostPath(
                          selectedPublicProduct,
                          selectedPublicSlot
                        )}
                        fullWidth
                        stableHeight={isCompact ? 56 : 48}
                        debugId={`shop-assets.public-slot.${selectedPublicSlot}.paid-repost`}
                        aria-label={`Repost shop item ${selectedPublicSlot} into another community Spotlight`}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          width: "100%",
                          minHeight: isCompact ? 56 : 48,
                          borderRadius: 999,
                          padding: "0 14px",
                          textDecoration: "none",
                          fontSize: isCompact ? 15 : 14,
                          fontWeight: 950,
                          background:
                            "linear-gradient(180deg, #123A63 0%, #0B2544 100%)",
                          color: "#FFFFFF",
                          border: "1px solid rgba(12, 44, 78, 0.22)",
                          boxShadow:
                            "0 12px 24px rgba(8, 30, 54, 0.18), inset 0 1px 0 rgba(255,255,255,0.12)",
                          whiteSpace: "nowrap",
                          boxSizing: "border-box",
                        }}
                      >
                        Repost
                      </StableCtaLink>
                    ) : (
                      <SecondaryButton
                        disabled
                        fullWidth
                        stableHeight={isCompact ? 56 : 48}
                        debugId={`shop-assets.public-slot.${selectedPublicSlot}.paid-repost-unavailable`}
                      >
                        Repost unavailable
                      </SecondaryButton>
                    )}
                      </>
                    ) : null}
                  </>
                ) : (
                  <PrimaryButton
                    onClick={() => openAddForPublicSlot(selectedPublicSlot)}
                    fullWidth
                    stableHeight={isCompact ? 56 : 48}
                    debugId={`shop-assets.public-slot.${selectedPublicSlot}.add`}
                  >
                    + Add item
                  </PrimaryButton>
                )}
              </div>
            </div>
          </div>
          </details>
        </section>
      ) : null}

      {(!embedded || productEditorOpen) ? (
      <section
        id="shop-assets-product-editor"
        data-product-create-journey={guidedProductCreate ? "true" : undefined}
        data-product-journey-step={guidedProductCreate ? productJourneyStep : undefined}
        tabIndex={-1}
        style={{ ...pageCard("#FFFFFF"), scrollMarginTop: embedded ? 118 : 24 }}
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
            <div style={sectionLabel()}>
              {guidedProductCreate
                ? productJourneyStep === 1
                  ? "Picture or video"
                  : productJourneyStep === 2
                  ? "Describe your item"
                  : "Ready to post?"
                : editingProductId
                ? "Edit shop item"
                : embedded
                ? "Add shop item"
                : "Add shop or Vault item"}
            </div>
            <div style={{ marginTop: 8, ...helperText() }}>
              {guidedProductCreate
                ? productJourneyStep === 1
                  ? "Add a picture, a short video, or both."
                  : productJourneyStep === 2
                  ? "Add the name and price. Voice and more details are optional."
                  : "Check what customers will see, then post the item."
                : embedded
                ? "Add a picture or short video, the item name, and its price."
                : "Add one item at a time. Choose whether everyone can see it or only approved Vault visitors."}
            </div>
          </div>

          <SubtleButton
            onClick={() => {
              if (embedded) {
                closeProductEditor();
              } else {
                toggleSection("products");
              }
            }}
            debugId="shop-assets.toggle-products"
          >
            {embedded ? "Close form" : collapsed.products ? "Open" : "Collapse"}
          </SubtleButton>
        </div>

        {guidedProductCreate ? (
          <div
            data-product-journey-progress="true"
            aria-label={`Step ${productJourneyStep} of 3`}
            style={{
              marginTop: 14,
              display: "grid",
              gridTemplateColumns: "auto 1fr auto 1fr auto",
              alignItems: "start",
              gap: 8,
            }}
          >
            {([1, 2, 3] as ProductJourneyStep[]).map((step, index) => {
              const complete = productJourneyStep > step;
              const active = productJourneyStep === step;
              const labels = ["Picture/video", "Details", "Review"];
              return (
                <React.Fragment key={step}>
                  {index > 0 ? (
                    <span
                      aria-hidden="true"
                      style={{
                        height: 3,
                        marginTop: 17,
                        borderRadius: 999,
                        background: complete || active ? "#0B63D1" : "#D7E3F1",
                      }}
                    />
                  ) : null}
                  <span
                    style={{
                      minWidth: 62,
                      display: "grid",
                      justifyItems: "center",
                      gap: 6,
                      color: active || complete ? "#0B1F33" : "#6A7F93",
                      fontSize: 11,
                      fontWeight: 900,
                      textAlign: "center",
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 999,
                        display: "inline-grid",
                        placeItems: "center",
                        color: active || complete ? "#FFFFFF" : "#60758A",
                        background: complete
                          ? "#2E9B62"
                          : active
                          ? "linear-gradient(180deg, #146CDD 0%, #0B4EA2 100%)"
                          : "#EDF3FA",
                        border: active
                          ? "2px solid rgba(214,170,69,0.82)"
                          : "1px solid rgba(20,52,83,0.14)",
                        boxShadow: active
                          ? "0 9px 20px rgba(11,78,162,0.22)"
                          : "none",
                      }}
                    >
                      {complete ? "✓" : step}
                    </span>
                    <span>{labels[index]}</span>
                  </span>
                </React.Fragment>
              );
            })}
          </div>
        ) : null}

        {guidedProductCreate && productJourneyStep === 3 && productFormNotice ? (
          <div style={{ marginTop: 12, ...noticeCard(productFormNotice.tone) }}>
            {productFormNotice.text}
          </div>
        ) : null}

        {(!collapsed.products || embedded) ? (
        <div
          style={{
            marginTop: 14,
            display: "grid",
            gridTemplateColumns: guidedProductCreate
              ? "1fr"
              : isCompact
              ? "1fr"
              : "minmax(0, 1fr) 340px",
            gap: 18,
            alignItems: "start",
          }}
        >
          <div
            style={{
              ...innerCard("#FCFEFF"),
              display:
                guidedProductCreate && productJourneyStep === 3
                  ? "none"
                  : undefined,
            }}
          >
            <div style={sectionLabel()}>
              {guidedProductCreate
                ? productJourneyStep === 1
                  ? "Picture or video"
                  : "Details"
                : embedded
                ? editingProductId
                  ? `Change shop item ${selectedPublicSlot}`
                  : `Add item to shop space ${selectedPublicSlot}`
                : editingProductId
                ? `Change item #${editingProductId}`
                : "Add item"}
            </div>

            <div style={{ marginTop: 10, ...helperText() }}>
              {guidedProductCreate
                ? productJourneyStep === 1
                  ? "Choose what customers will see first."
                  : "Tell customers what the item is and how much it costs."
                : editingProductId
                ? ownerProductManageFocusRequested
                  ? "Change only what you need, then tap Save changes."
                  : "Choose a new picture or video only when you want to replace the current one. Then save the item."
                : "Choose a picture or short video, add the name and price, then post it to your shop."}
            </div>

            {productFormNotice ? (
              <div style={{ marginTop: 12, ...noticeCard(productFormNotice.tone) }}>
                {productFormNotice.text}
              </div>
            ) : marketplaceShopsFeatureOff ? (
              <div style={{ marginTop: 12, ...noticeCard("error") }}>
                {marketplaceShopsFeatureOffText}
              </div>
            ) : null}

            <div style={{ marginTop: 14, display: "grid", gap: 12 }}>
              <div
                style={{
                  ...innerCard("linear-gradient(180deg, #FFFFFF 0%, #EEF6FF 100%)"),
                  padding: isCompact ? 12 : 14,
                  display:
                    guidedProductCreate && productJourneyStep !== 1
                      ? "none"
                      : undefined,
                }}
              >
                <div style={sectionLabel()}>{labelWithIcon("image", "Picture / video")}</div>
                <div style={{ marginTop: 7, ...helperText(), fontSize: 13, lineHeight: 1.45 }}>
                  Add the item picture, short video, or both. GSN prepares heavy media quietly when needed.
                </div>
                <input
                  ref={productImageInputRef}
                  type="file"
                  data-gmfn-action-root="true"
                  data-cta-id="shop-assets.product.image-file"
                  accept="image/*"
                  onChange={(e) => void setProductPreviewFromFile(e.target.files?.[0] || null)}
                  style={{ display: "none" }}
                />
                <input
                  ref={productVideoInputRef}
                  type="file"
                  data-gmfn-action-root="true"
                  data-cta-id="shop-assets.product.video-file"
                  accept="video/*,.mp4,.webm,.mov"
                  onChange={(e) => void setProductVideoPreviewFromFile(e.target.files?.[0] || null)}
                  style={{ display: "none" }}
                />
                <div style={{ marginTop: 12, ...ownerActionGrid(isCompact) }}>
                  <StableButton
                    type="button"
                    onClick={() => {
                      setProductImageUploadMode("replace");
                      productImageInputRef.current?.click();
                    }}
                    fullWidth
                    stableHeight={isCompact ? 56 : 48}
                    debugId="shop-assets.product.pick-picture"
                  >
                    {labelWithIcon(
                      "image",
                      productSelectedFile || safeStr(productImageUrlInput)
                        ? "Change picture"
                        : "Add picture"
                    )}
                  </StableButton>
                  <StableButton
                    type="button"
                    onClick={() => {
                      setProductImageUploadMode("append");
                      productImageInputRef.current?.click();
                    }}
                    fullWidth
                    stableHeight={isCompact ? 56 : 48}
                    debugId="shop-assets.product.add-gallery-picture"
                    disabled={!editingProductId || productImageUrls.length >= 8}
                  >
                    Add another picture
                  </StableButton>
                  <StableButton
                    type="button"
                    onClick={() => productVideoInputRef.current?.click()}
                    fullWidth
                    stableHeight={isCompact ? 56 : 48}
                    debugId="shop-assets.product.pick-video"
                  >
                    {labelWithIcon(
                      "video",
                      productSelectedVideoFile || safeStr(productVideoUrlInput)
                        ? "Change video"
                        : "Add video"
                    )}
                  </StableButton>
                </div>
                <div style={{ marginTop: 10, ...helperText(), fontSize: 12 }}>
                  {SPOTLIGHT_VIDEO_QUALITY_GUIDANCE}
                </div>
                <div
                  data-shop-product-photo-guidance="true"
                  style={{
                    marginTop: 10,
                    padding: "9px 10px",
                    borderRadius: 12,
                    background: "rgba(11,108,227,0.07)",
                    border: "1px solid rgba(11,108,227,0.14)",
                    color: "#31506D",
                    fontSize: 12,
                    lineHeight: 1.4,
                  }}
                >
                  For the strongest product photo: use daylight, a clean background, a level phone and the full item in frame. Add a close-up when labels, texture or a small detail matters.
                </div>
                {productSelectedVideoFile ? (
                  <VideoSoundEditor
                    value={productVideoSound}
                    onChange={setProductVideoSound}
                    disabled={preparingProductVideo || savingProduct}
                    debugIdPrefix="shop-assets.product.video-sound"
                  />
                ) : null}
                <details style={{ marginTop: 12 }}>
                  <StableDisclosureSummary debugId="shop-assets.product.media-options.toggle" stableHeight={42} style={{ color: "#31506D", fontWeight: 950, fontSize: 13 }}>
                    More media options
                  </StableDisclosureSummary>
                  <div style={{ marginTop: 10, display: "grid", gap: 10 }}>
                    <input
                      value={productImageUrlInput}
                      onChange={(e) => {
                        setProductFormNotice(null);
                        setProductImageUrlInput(e.target.value);
                        if (!productSelectedFile) {
                          setProductPreviewUrl(e.target.value);
                        }
                      }}
                      placeholder="Paste item image URL"
                      style={inputStyle()}
                    />
                    {productImageUrls.length > 0 ? (
                      <div
                        data-shop-product-gallery-manager="true"
                        style={{ display: "grid", gap: 7 }}
                      >
                        <div style={{ color: "#31506D", fontSize: 12, fontWeight: 900 }}>
                          Product photographs ({productImageUrls.length}/8)
                        </div>
                        {productImageUrls.map((url, imageIndex) => (
                          <div
                            key={`${url}-${imageIndex}`}
                            style={{
                              display: "grid",
                              gridTemplateColumns: "46px minmax(0, 1fr) auto auto auto",
                              alignItems: "center",
                              gap: 6,
                            }}
                          >
                            <img
                              src={resolveAssetSrc(url)}
                              alt={`Product photograph ${imageIndex + 1}`}
                              style={{ width: 46, height: 40, objectFit: "contain", background: "#FFFFFF", borderRadius: 7 }}
                            />
                            <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 11 }}>
                              Photograph {imageIndex + 1}
                            </span>
                            <SubtleButton
                              type="button"
                              onClick={() => {
                                if (imageIndex === 0) return;
                                setProductImageUrls((current) => {
                                  const next = [...current];
                                  [next[imageIndex - 1], next[imageIndex]] = [next[imageIndex], next[imageIndex - 1]];
                                  setProductImageUrlInput(next[0] || "");
                                  return next;
                                });
                              }}
                              disabled={imageIndex === 0}
                              debugId={`shop-assets.product.gallery.${imageIndex}.up`}
                              aria-label="Move photograph earlier"
                            >↑</SubtleButton>
                            <SubtleButton
                              type="button"
                              onClick={() => {
                                if (imageIndex >= productImageUrls.length - 1) return;
                                setProductImageUrls((current) => {
                                  const next = [...current];
                                  [next[imageIndex], next[imageIndex + 1]] = [next[imageIndex + 1], next[imageIndex]];
                                  setProductImageUrlInput(next[0] || "");
                                  return next;
                                });
                              }}
                              disabled={imageIndex >= productImageUrls.length - 1}
                              debugId={`shop-assets.product.gallery.${imageIndex}.down`}
                              aria-label="Move photograph later"
                            >↓</SubtleButton>
                            <SubtleButton
                              type="button"
                              onClick={() => {
                                setProductImageUrls((current) => {
                                  const next = current.filter((_, currentIndex) => currentIndex !== imageIndex);
                                  setProductImageUrlInput(next[0] || "");
                                  return next;
                                });
                              }}
                              disabled={productImageUrls.length <= 1}
                              debugId={`shop-assets.product.gallery.${imageIndex}.remove`}
                              aria-label={`Remove photograph ${imageIndex + 1}`}
                            >
                              Remove
                            </SubtleButton>
                          </div>
                        ))}
                      </div>
                    ) : null}
                    {productSelectedVideoFile || safeStr(productVideoUrlInput) ? (
                      <SecondaryButton
                        type="button"
                        onClick={() => {
                          setProductFormNotice(null);
                          setProductSelectedVideoFile(null);
                          setProductVideoDurationSeconds(null);
                          setProductVideoUrlInput("");
                          setProductVideoPreviewUrl("");
                          setProductVideoSound(null);
                        }}
                        fullWidth
                        stableHeight={48}
                        debugId="shop-assets.product.remove-video"
                      >
                        Remove video
                      </SecondaryButton>
                    ) : (
                      <div style={{ ...helperText(), fontSize: 12 }}>
                        New pasted video links are not accepted. Uploading lets GSN verify the real file.
                      </div>
                    )}
                  </div>
                </details>
              </div>
              <div
                style={{
                  display:
                    guidedProductCreate && productJourneyStep !== 2
                      ? "none"
                      : "grid",
                  gridTemplateColumns: isCompact ? "1fr" : "1fr 1fr",
                  gap: 12,
                }}
              >
                <div>
                  <div style={sectionLabel()}>Item name</div>
                  <input
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    placeholder="Item name"
                    style={{ ...inputStyle(), marginTop: 8 }}
                  />
                </div>

                <div>
                  <div style={sectionLabel()}>Short tag</div>
                  <input
                    value={productLabel}
                    onChange={(e) => setProductLabel(e.target.value)}
                    placeholder="Optional tag"
                    style={{ ...inputStyle(), marginTop: 8 }}
                  />
                </div>

                <div>
                  <div style={sectionLabel()}>Price</div>
                  <input
                    value={productPrice}
                    onChange={(e) => setProductPrice(e.target.value)}
                    placeholder="Price"
                    style={{ ...inputStyle(), marginTop: 8 }}
                  />
                </div>

                <div>
                  <div style={sectionLabel()}>Currency code</div>
                  <input
                    value={productCurrency}
                    onChange={(e) => setProductCurrency(e.target.value)}
                    placeholder="USD / GBP / NGN"
                    style={{ ...inputStyle(), marginTop: 8 }}
                  />
                </div>

                {!embedded ? (
                <div>
                  <div style={sectionLabel()}>Where should it appear?</div>
                  <select
                    value={productVisibility}
                    onChange={(e) => setProductVisibility(e.target.value)}
                    style={{ ...inputStyle(), marginTop: 8 }}
                  >
                    <option value="community_visible">Products & Services</option>
                    <option value="vault_private">Vault lesson</option>
                  </select>
                </div>

                ) : null}

                <div style={{ gridColumn: isCompact ? "auto" : "1 / span 2" }}>
                  <div style={sectionLabel()}>Short description</div>
                  <textarea
                    value={productDescription}
                    onChange={(e) => setProductDescription(e.target.value)}
                    placeholder="Describe the item in simple words."
                    style={{ ...textAreaStyle(), marginTop: 8 }}
                  />
                  <div style={{ marginTop: 8, display: "grid", gap: 8 }}>
                    <SecondaryButton
                      onClick={() => void requestProductDescriptionHelp()}
                      disabled={productDescriptionAssistanceBusy || !safeStr(productDescription)}
                      busy={productDescriptionAssistanceBusy}
                      busyLabel="Checking your words..."
                      fullWidth={isCompact}
                      stableHeight={isCompact ? 46 : 42}
                      debugId="shop-assets.product.description-writing-assistance"
                    >
                      Improve wording (optional)
                    </SecondaryButton>
                    <div style={{ ...helperText(), fontSize: 12.5, lineHeight: 1.4 }}>
                      GSN suggests wording only. Your manual text, price, availability and specifications remain authoritative; nothing is published automatically.
                    </div>
                    {productDescriptionAssistance?.status === "succeeded" && productDescriptionAssistance.suggestion_text ? (
                      <div data-product-description-writing-assistance-result="succeeded" style={{ ...innerCard("#F8FBFF"), padding: 10 }}>
                        <div style={{ ...helperText(), fontSize: 12 }}>Original draft remains in the form.</div>
                        <div style={{ marginTop: 6, color: "#10243A", fontSize: 13.5, lineHeight: 1.45, fontWeight: 750 }}>
                          {productDescriptionAssistance.suggestion_text}
                        </div>
                        <StableButton
                          type="button"
                          onClick={() => applyProductDescriptionSuggestion(productDescriptionAssistance.suggestion_text)}
                          stableHeight={42}
                          style={{ marginTop: 8 }}
                          debugId="shop-assets.product.description-writing-assistance.apply"
                        >
                          Apply to draft
                        </StableButton>
                      </div>
                    ) : null}
                    {productDescriptionTranscription?.status === "succeeded" && productDescriptionTranscription.suggestion_text ? (
                      <div data-product-description-transcription-result="succeeded" style={{ ...innerCard("#F8FBFF"), padding: 10 }}>
                        <div style={{ ...helperText(), fontSize: 12 }}>Transcript ready for review.</div>
                        <div style={{ marginTop: 6, color: "#10243A", fontSize: 13.5, lineHeight: 1.45, fontWeight: 750 }}>
                          {productDescriptionTranscription.suggestion_text}
                        </div>
                        <StableButton
                          type="button"
                          onClick={() => applyProductDescriptionSuggestion(productDescriptionTranscription.suggestion_text)}
                          stableHeight={42}
                          style={{ marginTop: 8 }}
                          debugId="shop-assets.product.description-transcription.apply"
                        >
                          Use transcript in draft
                        </StableButton>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>

              <div
                style={{
                  ...innerCard("#F8FBFF"),
                  padding: isCompact ? 12 : 14,
                  display:
                    guidedProductCreate && productJourneyStep !== 2
                      ? "none"
                      : undefined,
                }}
              >
                <div style={sectionLabel()}>Item voice note</div>
                <div style={{ marginTop: 7, ...helperText(), fontSize: 12.5 }}>
                  Add a separate voice explanation. The item name, price, and visibility still apply.
                </div>
                {editingProductRecord ? (
                  <div style={{ marginTop: 10 }}>
                    <ShopVoiceNotePlayer
                      attachmentId={Number(editingProductRecord.voice_attachment_id || 0)}
                      durationSeconds={editingProductRecord.voice_duration_seconds}
                      deletedAt={editingProductRecord.voice_deleted_at}
                      speakerName={editingProductRecord.voice_speaker_name}
                      speakerGmfnId={editingProductRecord.voice_speaker_gmfn_id}
                      shopName={firstTruthy(shopName, shop?.name)}
                      canDelete={Number(editingProductRecord.voice_attachment_id || 0) > 0}
                      onDeleted={async () => {
                        await loadPage();
                      }}
                      label="Current item voice"
                      debugId={`shop-assets.product.${editingProductRecord.id}.voice.listen`}
                    />
                  </div>
                ) : null}
                <div style={{ marginTop: 10 }}>
                  <VoiceNoteRecorder
                    value={productVoice}
                    onChange={setProductVoice}
                    onDurationChange={setProductVoiceDurationSeconds}
                    maxSeconds={60}
                    disabled={savingProduct}
                    debugPrefix="shop-assets.product.voice"
                    compact
                  />
                  <SecondaryButton
                    onClick={() => void transcribeProductDescriptionVoice()}
                    disabled={productDescriptionTranscriptionBusy || !productVoice}
                    busy={productDescriptionTranscriptionBusy}
                    busyLabel="Transcribing..."
                    fullWidth={isCompact}
                    stableHeight={isCompact ? 46 : 42}
                    debugId="shop-assets.product.voice.transcribe-description"
                    style={{ marginTop: 8 }}
                  >
                    Use voice as description (optional)
                  </SecondaryButton>
                  <div style={{ marginTop: 6, ...helperText(), fontSize: 12.5, lineHeight: 1.4 }}>
                    Transcription is a draft aid. Review and edit the words before posting; the original recording stays attached.
                  </div>
                </div>
              </div>

              {guidedProductCreate ? (
                productJourneyStep === 1 ? (
                  <div style={{ display: "grid", gap: 10 }}>
                    <PrimaryButton
                      onClick={continueProductJourneyToDetails}
                      busy={preparingProductImage || preparingProductVideo}
                      busyLabel="Preparing media..."
                      fullWidth
                      stableHeight={56}
                      debugId="shop-assets.product.journey.continue"
                    >
                      Continue
                    </PrimaryButton>
                    <SubtleButton
                      onClick={closeProductEditor}
                      fullWidth
                      stableHeight={52}
                      debugId="shop-assets.product.journey.close-media"
                    >
                      Close
                    </SubtleButton>
                  </div>
                ) : (
                  <div style={{ display: "grid", gap: 10 }}>
                    <PrimaryButton
                      onClick={previewProductJourney}
                      fullWidth
                      stableHeight={56}
                      debugId="shop-assets.product.journey.preview"
                    >
                      Preview item
                    </PrimaryButton>
                    <div style={workbenchActionGrid(true)}>
                      <SecondaryButton
                        onClick={() => openProductJourneyStep(1)}
                        fullWidth
                        stableHeight={52}
                        debugId="shop-assets.product.journey.back-media"
                      >
                        Back
                      </SecondaryButton>
                      <SubtleButton
                        onClick={closeProductEditor}
                        fullWidth
                        stableHeight={52}
                        debugId="shop-assets.product.journey.close-details"
                      >
                        Close
                      </SubtleButton>
                    </div>
                  </div>
                )
              ) : (
                <div style={ownerActionGrid(isCompact)}>
                  {renderProductSubmitButton()}

                  <SecondaryButton
                    onClick={embedded ? closeProductEditor : resetProductForm}
                    fullWidth
                    stableHeight={isCompact ? 56 : 48}
                    debugId="shop-assets.product.clear-or-close"
                  >
                    {embedded ? "Close form" : "Clear form"}
                  </SecondaryButton>

                  {!ownerProductManageFocusRequested ? (
                    <SubtleButton
                      onClick={() =>
                        copyText(
                          buildPublicShopMessage(shopLink),
                          "Shop link and message copied.",
                          "Public shop link is not ready yet. Refresh the shop identity, then try again."
                        )
                      }
                      fullWidth
                      stableHeight={isCompact ? 56 : 48}
                      debugId="shop-assets.product.copy-shop-link"
                    >
                      Copy shop link
                    </SubtleButton>
                  ) : null}
                </div>
              )}
            </div>
          </div>

          <div
            style={{
              ...innerCard("rgba(255,255,255,0.98)"),
              border: "1px solid rgba(212,175,55,0.12)",
              boxShadow: "0 16px 34px rgba(2,12,27,0.10)",
              display:
                guidedProductCreate && productJourneyStep !== 3
                  ? "none"
                  : undefined,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                flexWrap: "wrap",
              }}
            >
              <div style={sectionLabel()}>
                {guidedProductCreate ? "Ready to post?" : "Preview before saving"}
              </div>
              {guidedProductCreate ? (
                <span
                  style={{
                    minHeight: 28,
                    display: "inline-flex",
                    alignItems: "center",
                    borderRadius: 999,
                    padding: "4px 9px",
                    color: "#526C84",
                    background: "#F1F5F9",
                    border: "1px solid rgba(20,52,83,0.12)",
                    fontSize: 11,
                    fontWeight: 900,
                  }}
                >
                  Not posted yet
                </span>
              ) : null}
            </div>

            <div
              style={{
                marginTop: 12,
                borderRadius: 24,
                overflow: "hidden",
                border: "1px solid rgba(212,175,55,0.16)",
                background:
                  "linear-gradient(180deg, #0A1625 0%, #11263B 56%, #193A58 100%)",
                padding: 10,
                boxShadow:
                  "0 20px 42px rgba(2,12,27,0.18), inset 0 1px 0 rgba(255,255,255,0.04)",
              }}
            >
              <div
                style={{
                  width: "100%",
                  height: 220,
                  background:
                    "linear-gradient(180deg, #11263B 0%, #193A58 100%)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  overflow: "hidden",
                  borderRadius: 18,
                  border: "1px solid rgba(212,175,55,0.12)",
                }}
              >
                {safeStr(productPreviewUrl) ? (
                  <img
                    src={resolveAssetSrc(productPreviewUrl)}
                    alt={firstTruthy(productName, "Preview")}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "contain",
                      display: "block",
                    }}
                  />
                ) : (
                  <div style={{ color: "#D7E3F1", fontWeight: 800 }}>
                    Item preview
                  </div>
                )}
              </div>

              {productSelectedFile && productOriginalPreviewUrl ? (
                <div
                  data-shop-media-enhancement-review="true"
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                    gap: 8,
                    marginTop: 10,
                  }}
                >
                  {[
                    ["Original", productOriginalPreviewUrl],
                    ["Prepared", productPreviewUrl],
                  ].map(([label, source]) => (
                    <div key={label} style={{ display: "grid", gap: 5 }}>
                      <div style={{ color: "#D7E3F1", fontSize: 11, fontWeight: 900 }}>
                        {label}
                      </div>
                      <img
                        src={resolveAssetSrc(source)}
                        alt={`${label} media preview`}
                        style={{
                          width: "100%",
                          height: 96,
                          objectFit: "contain",
                          borderRadius: 12,
                          display: "block",
                        }}
                      />
                    </div>
                  ))}
                </div>
              ) : null}

              {productSelectedFile ? (
                <label
                  data-shop-media-enhancement-approval="true"
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 8,
                    marginTop: 10,
                    color: "#F8FBFF",
                    fontSize: 12,
                    fontWeight: 800,
                    lineHeight: 1.35,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={productMediaEnhancementApproved}
                    onChange={(event) =>
                      setProductMediaEnhancementApproved(event.target.checked)
                    }
                    style={{ marginTop: 2 }}
                  />
                  <span>
                    I approve this conservative prepared image for my listing. GSN keeps the original and lets me revert it later.
                  </span>
                </label>
              ) : null}

              {editingProductId &&
              products.find((item) => Number(item.id) === Number(editingProductId))
                ?.media_enhancement?.original_image_url_available === true ? (
                <SecondaryButton
                  onClick={() => void revertProductMedia()}
                  fullWidth
                  stableHeight={42}
                  debugId="shop-assets.product.media-revert-original"
                  style={{ marginTop: 10 }}
                >
                  Revert to original picture
                </SecondaryButton>
              ) : null}

              {productOriginalVideoPreviewUrl &&
              (productSelectedVideoFile || productVideoUrlInput) ? (
                <div
                  data-shop-video-enhancement-review="true"
                  style={{
                    display: "grid",
                    gridTemplateColumns: isCompact
                      ? "1fr"
                      : "repeat(2, minmax(0, 1fr))",
                    gap: 8,
                    marginTop: 10,
                  }}
                >
                  {[
                    ["Original", productOriginalVideoPreviewUrl],
                    [
                      "Prepared",
                      productVideoPreviewUrl || productVideoUrlInput,
                    ],
                  ].map(([label, source]) => (
                    <div key={label} style={{ display: "grid", gap: 5 }}>
                      <div style={{ color: "#D7E3F1", fontSize: 11, fontWeight: 900 }}>
                        {label}
                      </div>
                      <SpotlightMediaFrame
                        imageUrl={resolveAssetSrc(productPreviewUrl)}
                        videoUrl={resolveAssetSrc(source)}
                        videoPoster={resolveAssetSrc(productPreviewUrl)}
                        alt={`${label} video preview`}
                        frameStyle={{
                          height: isCompact ? 150 : 128,
                          minHeight: isCompact ? 150 : 128,
                          borderRadius: 12,
                        }}
                        mediaStyle={{ width: "100%", height: "100%", objectFit: "cover" }}
                        showVideoControls
                      />
                    </div>
                  ))}
                </div>
              ) : null}

              {productSelectedVideoFile ? (
                <label
                  data-shop-video-enhancement-approval="true"
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 8,
                    marginTop: 10,
                    color: "#F8FBFF",
                    fontSize: 12,
                    fontWeight: 800,
                    lineHeight: 1.35,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={productVideoEnhancementApproved}
                    onChange={(event) =>
                      setProductVideoEnhancementApproved(event.target.checked)
                    }
                    style={{ marginTop: 2 }}
                  />
                  <span>
                    I approve this conservative prepared video for my listing. GSN keeps the original and lets me revert it later.
                  </span>
                </label>
              ) : null}

              {editingProductId &&
              products.find((item) => Number(item.id) === Number(editingProductId))
                ?.video_enhancement?.original_video_url_available === true ? (
                <SecondaryButton
                  onClick={() => void revertProductVideo()}
                  fullWidth
                  stableHeight={42}
                  debugId="shop-assets.product.video-revert-original"
                  style={{ marginTop: 10 }}
                >
                  Revert to original video
                </SecondaryButton>
              ) : null}

              {safeStr(productVideoPreviewUrl || productVideoUrlInput) ? (
                <div style={{ marginTop: 10 }}>
                  <SpotlightMediaFrame
                    imageUrl={resolveAssetSrc(productPreviewUrl)}
                    videoUrl={resolveAssetSrc(productVideoPreviewUrl || productVideoUrlInput)}
                    videoPoster={resolveAssetSrc(productPreviewUrl)}
                    alt={firstTruthy(productName, "Item video preview")}
                    frameStyle={{
                      height: 180,
                      minHeight: 180,
                      borderRadius: 18,
                      border: "1px solid rgba(212,175,55,0.12)",
                    }}
                    mediaStyle={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                    }}
                    showVideoControls
                  />
                </div>
              ) : null}

              <div style={{ padding: 14, color: "#F8FBFF" }}>
                <div
                  style={{
                    display: "flex",
                    gap: 8,
                    flexWrap: "wrap",
                    marginBottom: 8,
                  }}
                >
                  {iconBadge(
                    "tag",
                    editingProductId ? `Item #${editingProductId}` : "Item number after post",
                    true
                  )}

                  {safeStr(productLabel) ? (
                    iconBadge("tag", <>Tag: {safeStr(productLabel)}</>)
                  ) : null}

                  {iconBadge(
                    firstTruthy(productVisibility, "community_visible") === "vault_private"
                      ? "lock"
                      : "shop",
                    firstTruthy(productVisibility, "community_visible") === "vault_private"
                      ? "Vault lesson"
                      : "Products & Services"
                  )}

                  {safeStr(productVideoPreviewUrl || productVideoUrlInput) ? (
                    iconBadge("video", "Video attached")
                  ) : null}
                </div>

                <div
                  style={{
                    color: "#F8FBFF",
                    fontWeight: 900,
                    fontSize: 16,
                    lineHeight: 1.35,
                  }}
                >
                  {firstTruthy(productName, "Item name")}
                </div>

                <div
                  style={{
                    marginTop: 8,
                    ...helperText(),
                    fontSize: 13,
                    color: "#D7E3F1",
                  }}
                >
                  {firstTruthy(productDescription, "Short description preview")}
                </div>

                <div
                  style={{
                    marginTop: 10,
                    color: "#F8FBFF",
                    fontWeight: 900,
                    fontSize: 15,
                  }}
                >
                  {firstTruthy(productPrice, "0")} {firstTruthy(productCurrency, "NGN")}
                </div>
              </div>
            </div>

            {guidedProductCreate ? (
              <div
                data-product-journey-review="true"
                style={{ marginTop: 12, display: "grid", gap: 12 }}
              >
                {productVoice ? (
                  <div style={{ ...innerCard("#F8FBFF"), padding: 10 }}>
                    <div style={{ marginBottom: 8, ...sectionLabel() }}>
                      Voice message
                    </div>
                    <VoiceNoteRecorder
                      value={productVoice}
                      onChange={setProductVoice}
                      maxSeconds={60}
                      disabled={savingProduct}
                      debugPrefix="shop-assets.product.review-voice"
                      compact
                    />
                  </div>
                ) : null}

                <div style={ownerActionGrid(true)}>
                  {renderProductSubmitButton()}
                  <SecondaryButton
                    onClick={() => openProductJourneyStep(2)}
                    fullWidth
                    stableHeight={56}
                    debugId="shop-assets.product.journey.edit-details"
                  >
                    Edit details
                  </SecondaryButton>
                  <SubtleButton
                    onClick={closeProductEditor}
                    fullWidth
                    stableHeight={52}
                    debugId="shop-assets.product.journey.close-review"
                  >
                    Close
                  </SubtleButton>
                </div>
              </div>
            ) : null}
          </div>
        </div>
        ) : null}
      </section>
      ) : null}

      {!embedded ? (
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
            <div style={sectionLabel()}>Your saved items</div>
            <div style={{ marginTop: 8, ...helperText() }}>
              Open this only when you need to edit, permanently delete, or copy an item link.
            </div>
          </div>

          <SubtleButton
            onClick={() => toggleSection("posted")}
            debugId="shop-assets.toggle-posted"
          >
            {collapsed.posted ? "Open" : "Collapse"}
          </SubtleButton>
        </div>

        {!collapsed.posted ? (
        <div
          style={{
            marginTop: 14,
            display: "grid",
            gridTemplateColumns: isCompact ? "1fr" : "repeat(2, minmax(0, 1fr))",
            gap: 12,
          }}
        >
          {products.length === 0 ? (
            <div style={{ ...helperText(), gridColumn: "1 / -1" }}>
              You have not added an item yet.
            </div>
          ) : (
            products.map((item) => {
              const label = extractProductLabel(firstTruthy(item?.description));
              const cleanDescription = stripProductMetadata(firstTruthy(item?.description));
              const explicitPublicSlotNumber = publicBlockNumberForProduct(item);
              const fallbackPublicSlotNumber =
                publicGallerySlots.findIndex((product) => product?.id === item?.id) + 1;
              const publicSlotNumber =
                explicitPublicSlotNumber || fallbackPublicSlotNumber;
              const productLink = buildProductDeepLink(
                gmfnId,
                Number(item.id),
                publicSlotNumber > 0 ? publicSlotNumber : undefined
              );
              const isHidden = item?.is_active === false;
              const itemName = firstTruthy(item?.name, "Shop item");
              const itemImage = resolveAssetSrc(item?.image_url);
              const itemVideo = resolveAssetSrc(item?.video_url);
              const isBusy = deletingProductId === Number(item.id);

              return (
                <div
                  key={item.id}
                  style={{
                    ...innerCard(
                      isHidden
                        ? "linear-gradient(180deg, #243244 0%, #2F4054 56%, #405267 100%)"
                        : "linear-gradient(180deg, #0A1625 0%, #11263B 56%, #193A58 100%)"
                    ),
                    border: isHidden
                      ? "1px solid rgba(148,163,184,0.26)"
                      : "1px solid rgba(212,175,55,0.16)",
                    boxShadow: isHidden
                      ? "0 18px 38px rgba(15,23,42,0.16)"
                      : "0 18px 40px rgba(2,12,27,0.20)",
                    opacity: isHidden ? 0.92 : 1,
                  }}
                >
                  <div
                    style={{
                      width: "100%",
                      height: 220,
                      borderRadius: 16,
                      overflow: "hidden",
                      background:
                        isHidden
                          ? "linear-gradient(180deg, #334155 0%, #475569 100%)"
                          : "linear-gradient(180deg, #11263B 0%, #193A58 100%)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      border: "1px solid rgba(212,175,55,0.12)",
                    }}
                  >
                    {itemVideo ? (
                      <video
                        src={itemVideo}
                        poster={itemImage || undefined}
                        controls
                        playsInline
                        preload="metadata"
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                          display: "block",
                          background: "#0B1F33",
                        }}
                      />
                    ) : itemImage ? (
                      <img
                        src={itemImage}
                        alt={itemName}
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                          display: "block",
                        }}
                      />
                    ) : (
                      <div style={{ color: "#D7E3F1", fontWeight: 800 }}>
                        No image
                      </div>
                    )}
                  </div>

                  <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {iconBadge("tag", <>Item #{item.id}</>, true)}
                    {publicSlotNumber > 0 &&
                    firstTruthy(item?.visibility_mode, "community_visible") !== "vault_private" ? (
                      iconBadge("hash", <>Shop item {publicSlotNumber}</>)
                    ) : null}
                    {iconBadge(
                      isHidden ? "document" : "check",
                      isHidden ? "Legacy hidden item" : "Live",
                      !isHidden
                    )}
                    {label ? iconBadge("tag", <>Tag: {label}</>) : null}
                    {itemVideo ? iconBadge("video", "Video") : null}
                    {iconBadge(
                      firstTruthy(item?.visibility_mode, "community_visible") === "vault_private"
                        ? "lock"
                        : "shop",
                      firstTruthy(item?.visibility_mode, "community_visible") === "vault_private"
                        ? "Vault lesson"
                        : "Products & Services"
                    )}
                  </div>

                  <div
                    style={{
                      marginTop: 10,
                      color: "#F8FBFF",
                      fontWeight: 900,
                      fontSize: 16,
                      lineHeight: 1.35,
                    }}
                  >
                    {itemName}
                  </div>

                  <div
                    style={{
                      marginTop: 8,
                      ...helperText(),
                      fontSize: 13,
                      color: "#D7E3F1",
                    }}
                  >
                    {firstTruthy(cleanDescription, "No description")}
                  </div>

                  <div
                    style={{
                      marginTop: 10,
                      color: "#F8FBFF",
                      fontWeight: 900,
                      fontSize: 15,
                    }}
                  >
                    {firstTruthy(item?.price, "0")} {firstTruthy(item?.currency, "NGN")}
                  </div>

                  <div
                    style={{
                      marginTop: 12,
                      ...ownerActionGrid(isCompact),
                    }}
                  >
                    {!isHidden ? (
                      <StableButton
                        onClick={() => {
                          if (
                            firstTruthy(item?.visibility_mode, "community_visible") !==
                            "vault_private"
                          ) {
                            setSelectedPublicSlot(publicSlotNumber > 0 ? publicSlotNumber : 1);
                          }
                          startEditProduct(item);
                        }}
                        kind="primary"
                        fullWidth
                        stableHeight={isCompact ? 56 : 48}
                        debugId={`shop-assets.product.${item.id}.edit`}
                      >
                        Edit
                      </StableButton>
                    ) : null}

                    <SecondaryButton
                      onClick={() => void deleteProduct(Number(item.id))}
                      disabled={isBusy}
                      busy={deletingProductId === Number(item.id)}
                      busyLabel="Deleting..."
                      fullWidth
                      stableHeight={isCompact ? 56 : 48}
                      debugId={`shop-assets.product.${item.id}.delete`}
                    >
                      Delete permanently
                    </SecondaryButton>

                    {!isHidden ? (
                      <SubtleButton
                        onClick={() => {
                        void copyText(
                          buildPublicShopMessage(
                            productLink,
                            item,
                            publicSlotNumber > 0 ? publicSlotNumber : undefined
                          ),
                          "Shop item link and message copied. It opens this item in the public shop.",
                          "This item link is not ready yet. Refresh the shop identity, then try again."
                        );
                        }}
                        fullWidth
                        stableHeight={isCompact ? 56 : 48}
                        debugId={`shop-assets.product.${item.id}.copy-link`}
                      >
                        Copy shop link
                      </SubtleButton>
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
        </div>
        ) : null}
      </section>
      ) : null}
    </div>
  );
}
