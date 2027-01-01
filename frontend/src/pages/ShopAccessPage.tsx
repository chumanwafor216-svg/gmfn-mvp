import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import ExplainToggle from "../components/ExplainToggle";
import { GsnLegacyIcon, type GsnIconName } from "../components/GsnLegacyIcon";
import SpotlightMediaFrame from "../components/SpotlightMediaFrame";
import UniversalShopSignboard from "../components/shop/UniversalShopSignboard";
import ShopVoiceNotePlayer from "../components/ShopVoiceNotePlayer";
import VaultAppreciationPanel from "../components/VaultAppreciationPanel";
import VaultEngagementBar from "../components/VaultEngagementBar";
import VaultContextPanel from "../components/VaultContextPanel";
import { StableButton, StableCtaLink } from "../components/StableButton";
import {
  TrustPaperAuthorityStrip,
  TrustPaperSecurityNote,
  TrustPaperWatermark,
} from "../components/TrustPaperMarks";
import {
  createMarketplacePurchaseIntention,
  getAccessToken,
  getVaultVideoProductDownloadUrl,
  getVaultVideoProductEntitlement,
  purchaseVaultVideoWithPipelineCredit,
  recordVaultShopAccessOpen,
  refundVaultVideoBeforeDelivery,
  resumeVaultShopAccess,
  type VaultShopAccessProduct,
  type VaultShopAccessView,
  type VaultVideoEntitlement,
} from "../lib/api";
import { publicShopPath } from "../lib/publicLinks";

type NoticeTone = "error" | "info";

type VaultPurchaseDraft = {
  vaultToken: string;
  productId: number;
  shopId: number;
  clanId: number | null;
  intentType: "buy_now" | "request_quote";
  quantity: number;
  fulfilmentMethod: "collection" | "delivery" | "on_request";
  clientRequestId: string;
  continuationToken: string;
  purchaseAccessToken: string | null;
  purchaseMode: "pipeline_credit" | "private_negotiation";
};

const VAULT_PURCHASE_DRAFT_KEY = "gsn.vault.purchase-draft.v1";

function safeStr(value: unknown): string {
  return String(value ?? "").trim();
}

function positiveNumber(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function newVaultPurchaseRequestId(productId: number): string {
  const randomPart =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : Date.now() + "-" + Math.random().toString(36).slice(2, 12);
  return ("vault-purchase-" + productId + "-" + randomPart).slice(0, 80);
}

function readVaultPurchaseDraft(vaultToken: string): VaultPurchaseDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const parsed = JSON.parse(
      window.sessionStorage.getItem(VAULT_PURCHASE_DRAFT_KEY) || "null"
    );
    const productId = positiveNumber(parsed?.productId);
    const shopId = positiveNumber(parsed?.shopId);
    const quantity = positiveNumber(parsed?.quantity);
    const continuationToken = safeStr(parsed?.continuationToken);
    const clientRequestId = safeStr(parsed?.clientRequestId);
    if (
      safeStr(parsed?.vaultToken) !== vaultToken ||
      !productId ||
      !shopId ||
      !quantity ||
      !continuationToken ||
      clientRequestId.length < 8
    ) {
      return null;
    }
    return {
      vaultToken,
      productId,
      shopId,
      clanId: positiveNumber(parsed?.clanId),
      intentType:
        parsed?.intentType === "request_quote" ? "request_quote" : "buy_now",
      quantity: Math.min(quantity, 99),
      fulfilmentMethod: ["collection", "delivery", "on_request"].includes(
        parsed?.fulfilmentMethod
      )
        ? parsed.fulfilmentMethod
        : "collection",
      clientRequestId,
      continuationToken,
      purchaseAccessToken: safeStr(parsed?.purchaseAccessToken) || null,
      purchaseMode:
        parsed?.purchaseMode === "private_negotiation"
          ? "private_negotiation"
          : "pipeline_credit",
    };
  } catch {
    return null;
  }
}

function writeVaultPurchaseDraft(draft: VaultPurchaseDraft | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!draft) {
      window.sessionStorage.removeItem(VAULT_PURCHASE_DRAFT_KEY);
      return;
    }
    window.sessionStorage.setItem(
      VAULT_PURCHASE_DRAFT_KEY,
      JSON.stringify(draft)
    );
  } catch {
  }
}

function firstTruthy(...values: unknown[]): string {
  for (const value of values) {
    const text = safeStr(value);
    if (text) return text;
  }
  return "";
}

function pageShell(): React.CSSProperties {
  return {
    minHeight: "100vh",
    background:
      "radial-gradient(circle at 84% 8%, rgba(84,123,169,0.12) 0%, rgba(84,123,169,0.00) 28%), radial-gradient(circle at 18% 88%, rgba(58,92,134,0.12) 0%, rgba(58,92,134,0.00) 28%), linear-gradient(180deg, #06111C 0%, #0A1B2B 46%, #102A43 100%)",
    padding: "34px 22px",
    boxSizing: "border-box",
  };
}

function pageCard(bg = "#FFFFFF"): React.CSSProperties {
  return {
    position: "relative",
    borderRadius: 24,
    border: "1px solid rgba(17,37,58,0.11)",
    background: bg,
    padding: 20,
    boxShadow:
      "0 24px 56px rgba(8,18,34,0.10), inset 0 1px 0 rgba(255,255,255,0.72)",
    overflow: "hidden",
  };
}

function innerCard(bg = "#FFFFFF"): React.CSSProperties {
  return {
    borderRadius: 16,
    border: "1px solid rgba(17,37,58,0.10)",
    background: bg,
    padding: 14,
    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.72)",
  };
}

function sectionLabel(): React.CSSProperties {
  return {
    fontSize: 12,
    color: "#5D7389",
    fontWeight: 900,
    letterSpacing: 0.35,
    textTransform: "uppercase",
  };
}

function helperText(): React.CSSProperties {
  return {
    color: "#5F7287",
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
    background: primary
      ? "linear-gradient(180deg, rgba(235,244,255,0.98) 0%, rgba(218,233,249,0.88) 100%)"
      : "linear-gradient(180deg, rgba(248,251,254,0.96) 0%, rgba(232,239,247,0.86) 100%)",
    color: primary ? "#1D4ED8" : "#51657A",
    fontSize: 12,
    fontWeight: 900,
    whiteSpace: "normal",
    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.74)",
  };
}

function shopAccessIconText(
  name: GsnIconName,
  label: React.ReactNode,
  size = 24
) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
      <GsnLegacyIcon name={name} size={size} />
      <span>{label}</span>
    </span>
  );
}

function shopAccessIconTile(name: GsnIconName, size = 54) {
  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: 18,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flex: `0 0 ${size}px`,
        background:
          "linear-gradient(180deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.06) 100%)",
        border: "1px solid rgba(255,255,255,0.16)",
        boxShadow:
          "0 18px 34px rgba(2,8,23,0.22), inset 0 1px 0 rgba(255,255,255,0.10)",
      }}
    >
      <GsnLegacyIcon name={name} size={Math.max(30, size - 14)} />
    </span>
  );
}

function shopAccessStatusIcon(status: string): GsnIconName {
  if (status === "active") return "check";
  if (status === "expired" || status === "revoked" || status === "exhausted") {
    return "alert";
  }
  if (status === "product_inactive" || status === "block_inactive") return "lock";
  return "shield";
}

function restrictionIcon(label: string): GsnIconName {
  if (label.startsWith("Download")) return "document";
  if (label.startsWith("Print")) return "briefcase";
  if (label.startsWith("Reshare")) return "globe";
  return "shield";
}

function noticeCard(tone: NoticeTone): React.CSSProperties {
  return {
    ...pageCard(tone === "error" ? "#FEF2F2" : "#F8FBFF"),
    border:
      tone === "error"
        ? "1px solid rgba(239,68,68,0.16)"
        : "1px solid rgba(11,31,51,0.08)",
    color: tone === "error" ? "#991B1B" : "#24415C",
  };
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

  if (value.startsWith("/")) {
    return `${apiOrigin()}${value}`;
  }

  return `${apiOrigin()}/${value.replace(/^\/+/, "")}`;
}

function statusLabel(status: string): string {
  if (status === "active") return "Access active";
  if (status === "expired") return "Link expired";
  if (status === "revoked") return "Link revoked";
  if (status === "exhausted") return "View limit reached";
  if (status === "product_inactive") return "Private block unavailable";
  if (status === "block_inactive") return "Private block unavailable";
  return "Access unavailable";
}

function safeDateTime(value: unknown): string {
  const raw = safeStr(value);
  if (!raw) return "Not set";
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw;
  return dt.toLocaleString();
}

function productPriceText(product: VaultShopAccessProduct): string {
  const price = safeStr(product?.pipeline_credit_price);
  if (!price) return "Pipeline Credit price not configured";
  return `${price} Pipeline Credits`;
}

type VaultLearningCategory = {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
  icon: GsnIconName;
  tint: string;
  lessonSubtitle: string;
};

const VAULT_LEARNING_CATEGORIES: VaultLearningCategory[] = [
  {
    id: "production",
    label: "Production",
    shortLabel: "Making and production",
    description: "Practical demonstrations that show how a product is made from start to finish.",
    icon: "shop",
    tint: "#FFF3D6",
    lessonSubtitle: "Make useful products",
  },
  {
    id: "technical-services",
    label: "Technical Services",
    shortLabel: "Technical services",
    description: "Hands-on technical work, repairs, setup and service processes explained clearly.",
    icon: "briefcase",
    tint: "#E8F3FF",
    lessonSubtitle: "Repair and maintain",
  },
  {
    id: "teaching-education",
    label: "Teaching & Education",
    shortLabel: "Teaching and education",
    description: "Structured learning content for people who want to understand, practise and improve.",
    icon: "document",
    tint: "#F1E9FF",
    lessonSubtitle: "Build your knowledge",
  },
  {
    id: "business",
    label: "Business",
    shortLabel: "Business skills",
    description: "Business processes, practical ideas and guidance for building useful, sustainable work.",
    icon: "chart",
    tint: "#E7F8EE",
    lessonSubtitle: "Start and grow",
  },
  {
    id: "skill-acquisition",
    label: "Skill Acquisition",
    shortLabel: "Learn a practical skill",
    description: "Short demonstrations and mentoring-led content for developing a practical skill.",
    icon: "spark",
    tint: "#EAF2FF",
    lessonSubtitle: "Learn by doing",
  },
  {
    id: "demonstrations",
    label: "Demonstrations",
    shortLabel: "Watch a practical demonstration",
    description: "Step-by-step demonstrations that make practical work easier to follow.",
    icon: "video",
    tint: "#FFF0F0",
    lessonSubtitle: "Watch each step",
  },
];

function vaultLearningCategoryForProduct(
  product: VaultShopAccessProduct | null | undefined
): string {
  const searchText = [product?.name, product?.description].map(safeStr).join(" ").toLowerCase();
  if (/technical|repair|installation|plumb|electri|weld|maintenan/.test(searchText)) {
    return "technical-services";
  }
  if (/teach|education|lesson|course|training|seminar|mentor/.test(searchText)) {
    return "teaching-education";
  }
  if (/business|marketing|sales|enterprise|finance|account/.test(searchText)) {
    return "business";
  }
  if (/skill|craft|tailor|bake|cook|acquisition/.test(searchText)) {
    return "skill-acquisition";
  }
  return "production";
}

export default function ShopAccessPage() {
  const params = useParams<{ token?: string }>();
  const token = safeStr(params.token);
  const navigate = useNavigate();
  const location = useLocation();

  const [loading, setLoading] = useState(true);
  const [errorText, setErrorText] = useState("");
  const [view, setView] = useState<VaultShopAccessView | null>(null);
  const [purchaseDraft, setPurchaseDraft] =
    useState<VaultPurchaseDraft | null>(null);
  const [purchaseBusy, setPurchaseBusy] = useState(false);
  const [purchaseNotice, setPurchaseNotice] = useState("");
  const [recordedVideosOpen, setRecordedVideosOpen] = useState(false);
  const [selectedLearningCategoryId, setSelectedLearningCategoryId] =
    useState<string | null>(null);
  const [videoDeliveryUrls, setVideoDeliveryUrls] = useState<Record<string, string>>({});
  const [videoEntitlements, setVideoEntitlements] = useState<Record<string, VaultVideoEntitlement>>({});
  const accessLoadSeqRef = useRef(0);
  const accessLoadContextRef = useRef("");

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.title = "GSN | Vault Access";
    }
  }, []);

  useEffect(() => {
    let alive = true;
    const contextKey = token;
    const loadSeq = accessLoadSeqRef.current + 1;
    accessLoadSeqRef.current = loadSeq;
    accessLoadContextRef.current = contextKey;

    function isCurrentAccessLoad() {
      return (
        alive &&
        accessLoadSeqRef.current === loadSeq &&
        accessLoadContextRef.current === contextKey
      );
    }

    async function load() {
      if (!token) {
        setView(null);
        setErrorText("This Vault link is missing its access code.");
        setLoading(false);
        return;
      }

      setLoading(true);
      setErrorText("");
      setView(null);
      setRecordedVideosOpen(false);
      setSelectedLearningCategoryId(null);

      try {
        const savedDraft = readVaultPurchaseDraft(token);
        if (getAccessToken() && savedDraft) {
          const resumed = await resumeVaultShopAccess(
            token,
            savedDraft.continuationToken
          );
          if (!isCurrentAccessLoad()) return;
          const resumedDraft = {
            ...savedDraft,
            purchaseAccessToken:
              safeStr(resumed?.purchase_access_token) || null,
          };
        writeVaultPurchaseDraft(resumedDraft);
        setPurchaseDraft(resumedDraft);
        setView(resumed || null);
        if (savedDraft.purchaseMode === "pipeline_credit") {
          const productId = positiveNumber(savedDraft.productId);
          const purchaseAccessToken = safeStr(resumed?.purchase_access_token);
          if (productId && purchaseAccessToken) {
            try {
              const entitlement = await getVaultVideoProductEntitlement({
                product_id: productId,
                vault_purchase_access_token: purchaseAccessToken,
              });
              if (isCurrentAccessLoad()) {
                setVideoEntitlements((current) => ({
                  ...current,
                  [String(productId)]: entitlement,
                }));
              }
            } catch {
              // The saved draft can outlive an entitlement; the normal purchase path remains available.
            }
          }
        }
        return;
        }

        const res = await recordVaultShopAccessOpen(token);
        if (!isCurrentAccessLoad()) return;
        setPurchaseDraft(savedDraft);
        setView(res || null);

        const nextStatus = safeStr(res?.status).toLowerCase();

        if (nextStatus !== "active") {
          setErrorText(
            firstTruthy(
              res?.disclaimer,
              res?.raw?.detail,
              "This Vault access link is not active."
            )
          );
        }
      } catch (err: any) {
        if (!isCurrentAccessLoad()) return;
        setView(null);
        setErrorText(
          (safeStr(err?.message) ||
            "This Vault access link could not be opened.") +
            (readVaultPurchaseDraft(token)
              ? " Your saved request was not submitted. Ask the sender for a fresh Vault link if this access has expired or been withdrawn."
              : "")
        );
      } finally {
        if (isCurrentAccessLoad()) setLoading(false);
      }
    }

    void load();
    return () => {
      alive = false;
    };
  }, [token]);

  const status = useMemo(
    () => safeStr(view?.status).toLowerCase() || "invalid",
    [view]
  );

  const products = useMemo(
    () => (Array.isArray(view?.products) ? view?.products : []),
    [view]
  );

  const featuredVaultProduct = products[0] || null;
  const featuredLearningCategoryId = useMemo(
    () => vaultLearningCategoryForProduct(featuredVaultProduct),
    [featuredVaultProduct]
  );
  const activeLearningCategoryId =
    selectedLearningCategoryId || featuredLearningCategoryId;
  const activeLearningCategory =
    VAULT_LEARNING_CATEGORIES.find(
      (category) => category.id === activeLearningCategoryId
    ) || VAULT_LEARNING_CATEGORIES[0];
  const activeLearningProduct = useMemo(
    () =>
      products.find(
        (product) =>
          vaultLearningCategoryForProduct(product) === activeLearningCategoryId
      ) || null,
    [activeLearningCategoryId, products]
  );
  const selectedLearningProducts = activeLearningProduct
    ? [activeLearningProduct]
    : [];

  const publicShopRoute = useMemo(() => {
    const gmfnId = safeStr(view?.gmfn_id);
    return gmfnId ? publicShopPath(gmfnId) : "";
  }, [view]);

  const restrictionBadges = useMemo(() => {
    const policy = view?.policy || {};
    return [
      `Download: ${policy.allow_download ? "Allowed" : "Restricted"}`,
      `Print: ${policy.allow_print ? "Allowed" : "Restricted"}`,
      `Reshare: ${policy.allow_reshare ? "Allowed" : "Restricted"}`,
      `Watermark: ${policy.watermark_enabled === false ? "Off" : "On"}`,
    ];
  }, [view]);

  function updateVaultPurchaseDraft(
    update: Partial<
      Pick<VaultPurchaseDraft, "quantity" | "fulfilmentMethod">
    >
  ) {
    setPurchaseDraft((current) => {
      if (!current) return current;
      const next = { ...current, ...update };
      writeVaultPurchaseDraft(next);
      return next;
    });
  }

  async function beginVaultPurchase(
    product: VaultShopAccessProduct,
    requestedMode: "auto" | "pipeline_credit" | "private_negotiation" = "auto"
  ) {
    const productId = positiveNumber(product?.id);
    const shopId = positiveNumber(product?.shop_id || view?.shop_id);
    const clanId = positiveNumber(product?.clan_id);
    const continuationToken = safeStr(
      view?.transaction_continuation_token ||
        purchaseDraft?.continuationToken
    );
    if (!productId || !shopId || !continuationToken) {
      setPurchaseNotice(
        "GSN could not revalidate this exact private offer. Ask the sender for a fresh Vault link."
      );
      return;
    }

    const isDirectVideoPurchase = Boolean(
      safeStr(product?.video_url) && safeStr(product?.pipeline_credit_price)
    );
    const purchaseMode: VaultPurchaseDraft["purchaseMode"] =
      requestedMode === "private_negotiation"
        ? "private_negotiation"
        : isDirectVideoPurchase
          ? "pipeline_credit"
          : "private_negotiation";
    const intentType = safeStr(product?.pipeline_credit_price)
      ? "buy_now"
      : "request_quote";
    const saved = readVaultPurchaseDraft(token);
    const draft: VaultPurchaseDraft =
      saved &&
      saved.productId === productId &&
      saved.shopId === shopId &&
      saved.intentType === intentType
        ? saved
        : {
            vaultToken: token,
            productId,
            shopId,
            clanId,
            intentType,
            quantity: 1,
            fulfilmentMethod:
              intentType === "request_quote" ? "on_request" : "collection",
            clientRequestId: newVaultPurchaseRequestId(productId),
            continuationToken,
            purchaseAccessToken: null,
            purchaseMode,
          };
    writeVaultPurchaseDraft(draft);
    setPurchaseDraft(draft);
    setPurchaseNotice("");

    if (!getAccessToken()) {
      const returnPath = location.pathname + location.search;
      navigate(`/login?next=${encodeURIComponent(returnPath)}`);
      return;
    }

    setPurchaseBusy(true);
    try {
      const resumed = await resumeVaultShopAccess(
        token,
        draft.continuationToken
      );
      const next = {
        ...draft,
        purchaseAccessToken:
          safeStr(resumed?.purchase_access_token) || null,
      };
      writeVaultPurchaseDraft(next);
      setPurchaseDraft(next);
      setView(resumed);
    } catch (error: any) {
      setPurchaseNotice(
        (safeStr(error?.message) ||
          "GSN could not revalidate this private offer.") +
          " Your choices are still saved. Ask the sender for a fresh link if access has expired or been withdrawn."
      );
    } finally {
      setPurchaseBusy(false);
    }
  }

  async function submitVaultPurchase(product: VaultShopAccessProduct) {
    const draft = purchaseDraft;
    if (!draft || purchaseBusy || !getAccessToken()) return;
    setPurchaseBusy(true);
    setPurchaseNotice("");
    try {
      const resumed = await resumeVaultShopAccess(
        token,
        draft.continuationToken
      );
      const purchaseAccessToken = safeStr(
        resumed?.purchase_access_token
      );
      if (!purchaseAccessToken) {
        throw new Error("GSN could not confirm private purchase access.");
      }
      const isDirectVideoPurchase =
        draft.purchaseMode === "pipeline_credit" &&
        Boolean(safeStr(product?.video_url) && safeStr(product?.pipeline_credit_price));
      if (isDirectVideoPurchase) {
        const purchased = await purchaseVaultVideoWithPipelineCredit({
          product_id: draft.productId,
          idempotency_key: draft.clientRequestId,
          vault_purchase_access_token: purchaseAccessToken,
        });
        const nextDraft = { ...draft, purchaseAccessToken };
        writeVaultPurchaseDraft(nextDraft);
        setPurchaseDraft(nextDraft);
        setVideoEntitlements((current) => ({
          ...current,
          [String(draft.productId)]: purchased,
        }));
        setView(resumed);
        setPurchaseNotice("Purchase complete. Your Pipeline Credits were used automatically. You can cancel a mistaken purchase before you accept the secure download.");
        return;
      }
      const created = await createMarketplacePurchaseIntention({
        product_id: draft.productId,
        shop_id: draft.shopId,
        clan_id: draft.clanId,
        client_request_id: draft.clientRequestId,
        intent_type: draft.intentType,
        quantity: draft.quantity,
        fulfilment_method: draft.fulfilmentMethod,
        origin_source: "vault",
        vault_purchase_access_token: purchaseAccessToken,
      });
      writeVaultPurchaseDraft(null);
      setPurchaseDraft(null);
      navigate(
        `/app/demand-box?demand_id=${created.id}&queue=mine&focus=conversation`,
        {
          state: {
            originPath: location.pathname + location.search,
            originSource: "vault",
            productTitle: firstTruthy(product?.name, "Vault product"),
          },
        }
      );
    } catch (error: any) {
      setPurchaseNotice(
        (safeStr(error?.message) ||
          "GSN could not record this purchase request right now.") +
          " Your choices are still here. Retry will use the same request identity and will not intentionally create a duplicate."
      );
    } finally {
      setPurchaseBusy(false);
    }
  }

  async function acceptAndDownloadVaultVideo(product: VaultShopAccessProduct) {
    const productId = positiveNumber(product?.id);
    const purchaseAccessToken = safeStr(purchaseDraft?.purchaseAccessToken);
    if (!productId || !purchaseAccessToken || purchaseBusy) return;
    setPurchaseBusy(true);
    setPurchaseNotice("");
    try {
      const delivered = await getVaultVideoProductDownloadUrl({
        product_id: productId,
        vault_purchase_access_token: purchaseAccessToken,
      });
      setVideoEntitlements((current) => ({
        ...current,
        [String(productId)]: delivered,
      }));
      const deliveryUrl = safeStr(delivered?.delivery_url);
      if (deliveryUrl) {
        setVideoDeliveryUrls((current) => ({
          ...current,
          [String(productId)]: deliveryUrl,
        }));
        setPurchaseNotice("Secure download prepared. Open the link below to receive the full video.");
      }
    } catch (error: any) {
      setPurchaseNotice(
        safeStr(error?.message) || "GSN could not prepare the secure download."
      );
    } finally {
      setPurchaseBusy(false);
    }
  }

  async function cancelMistakenVaultPurchase(product: VaultShopAccessProduct) {
    const productId = positiveNumber(product?.id);
    const purchaseAccessToken = safeStr(purchaseDraft?.purchaseAccessToken);
    if (!productId || !purchaseAccessToken || purchaseBusy) return;
    setPurchaseBusy(true);
    setPurchaseNotice("");
    try {
      const refunded = await refundVaultVideoBeforeDelivery({
        product_id: productId,
        vault_purchase_access_token: purchaseAccessToken,
      });
      setVideoEntitlements((current) => ({
        ...current,
        [String(productId)]: refunded,
      }));
      writeVaultPurchaseDraft(null);
      setPurchaseDraft(null);
      setPurchaseNotice("The mistaken purchase was cancelled and the Pipeline Credits were restored.");
    } catch (error: any) {
      setPurchaseNotice(
        safeStr(error?.message) ||
          "This purchase can no longer be cancelled automatically. Use Support to report a delivery or content problem."
      );
    } finally {
      setPurchaseBusy(false);
    }
  }

  if (loading) {
    return (
      <div style={pageShell()}>
        <div style={{ maxWidth: 1040, margin: "0 auto", display: "grid", gap: 18 }}>
          <section style={pageCard("linear-gradient(180deg, #08111F 0%, #0B1F33 52%, #102A43 100%)")}>
            <div style={sectionLabel()}>
              {shopAccessIconText("vault", "Vault access", 22)}
            </div>
            <div style={{ marginTop: 10, color: "#F8FBFF", fontSize: 30, fontWeight: 1000 }}>
              {shopAccessIconText("refresh", "Opening private access", 34)}
            </div>
            <div style={{ marginTop: 12, ...helperText(), color: "#D7E3F1" }}>
              Checking this private link and opening the shared shop view.
            </div>
          </section>
        </div>
      </div>
    );
  }

  if (status !== "active") {
    return (
      <div style={pageShell()}>
        <div style={{ maxWidth: 1040, margin: "0 auto", display: "grid", gap: 18 }}>
          <section style={noticeCard("error")}>
            <div style={sectionLabel()}>
              {shopAccessIconText("vault", "Vault access", 22)}
            </div>
            <div
              style={{
                marginTop: 10,
                display: "flex",
                alignItems: "center",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              {shopAccessIconTile(shopAccessStatusIcon(status), 50)}
              <div style={{ fontSize: 30, fontWeight: 1000 }}>
                {statusLabel(status)}
              </div>
            </div>
            <div style={{ marginTop: 12, lineHeight: 1.75 }}>
              {errorText || "This private access link is not available anymore."}
            </div>
            <div style={{ marginTop: 14 }}>
              <ExplainToggle
                label="What this does"
                what="This result shows that the private vault link cannot be used right now."
                why="It helps you tell the difference between a restricted link and a normal open shop page."
                next="Check the status and expiry details here, then return to the sender or request a fresh access link if you still need entry."
                tone="light"
              />
            </div>
            <div style={{ marginTop: 14, display: "flex", gap: 8, flexWrap: "wrap" }}>
              <span style={badge(false)}>
                {shopAccessIconText(
                  shopAccessStatusIcon(status),
                  `Status: ${status || "invalid"}`,
                  20
                )}
              </span>
              <span style={badge(false)}>
                {shopAccessIconText(
                  "calendar",
                  `Expiry: ${safeDateTime(view?.policy?.expires_at)}`,
                  20
                )}
              </span>
              <span style={badge(false)}>
                {shopAccessIconText(
                  "eye",
                  `Views: ${safeStr(view?.policy?.views_used || 0)} / ${safeStr(
                    view?.policy?.max_views || "Unlimited"
                  )}`,
                  20
                )}
              </span>
            </div>
            <div style={{ marginTop: 16 }}>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <StableCtaLink
                  to="/welcome"
                  kind="secondary"
                  stableHeight={52}
                  debugId="shop-access.invalid.back-welcome"
                >
                  {shopAccessIconText("home", "Back to Welcome")}
                </StableCtaLink>
                {publicShopRoute ? (
                  <StableCtaLink
                    to={publicShopRoute}
                    kind="primary"
                    stableHeight={52}
                    debugId="shop-access.invalid.open-public-shop"
                  >
                    {shopAccessIconText("shop", "Open public shop face")}
                  </StableCtaLink>
                ) : null}
              </div>
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div style={pageShell()}>
      <div style={{ maxWidth: 1040, margin: "0 auto", display: "grid", gap: 18 }}>
        <section
          style={pageCard(
            "linear-gradient(180deg, #08111F 0%, #0B1F33 52%, #102A43 100%)"
          )}
        >
          <TrustPaperWatermark
            name="lock"
            color="#F6D77A"
            size={230}
            opacity={0.055}
            style={{ right: -42, bottom: -48 }}
          />
          <div style={sectionLabel()}>
            {shopAccessIconText("vault", "Vault access", 22)}
          </div>
          <div style={{ marginTop: 12 }}>
            <UniversalShopSignboard
              shopName={firstTruthy(view?.shop_name, "Private vault shop")}
              businessName={firstTruthy(view?.business_name, view?.shop_name)}
              personalName={view?.owner_name}
              shopImageUrl={firstTruthy(view?.banner_url, view?.image_url)}
              compact
              context="vault"
            />
          </div>
          <div style={{ marginTop: 12, ...helperText(), maxWidth: 860, color: "#D7E3F1" }}>
            Shared privately by {firstTruthy(view?.owner_name, view?.gmfn_id, "the shop owner")}.
          </div>

          <div style={{ marginTop: 14, display: "flex", gap: 8, flexWrap: "wrap" }}>
            <span style={badge(true)}>
              {shopAccessIconText("check", "Private link open", 20)}
            </span>
            <span style={badge(false)}>
              {shopAccessIconText("calendar", `Expires: ${safeDateTime(view?.policy?.expires_at)}`, 20)}
            </span>
          </div>
          <TrustPaperAuthorityStrip
            title="GSN Private Vault Access Paper"
            reference={firstTruthy(view?.gmfn_id, view?.shop_name, "Private vault access")}
            classification="Restricted access evidence"
            compact
            tone="dark"
            style={{ marginTop: 16 }}
          />
          <VaultEngagementBar
            vaultAccessToken={token}
            shopId={view?.shop_id}
            allowReshare={view?.policy?.allow_reshare === true}
            returnPath={location.pathname + location.search}
          />
          <VaultContextPanel
            token={token}
            returnPath={location.pathname + location.search}
          />
          <VaultAppreciationPanel
            vaultAccessToken={token}
            creatorName={firstTruthy(view?.owner_name, view?.gmfn_id, "the creator")}
            returnPath={location.pathname + location.search}
          />
        </section>

        {safeStr(view?.banner_url || view?.image_url) ? (
          <section style={{ ...pageCard("#FFFFFF"), order: 2 }}>
            <div
              style={{
                width: "100%",
                minHeight: 300,
                borderRadius: 28,
                overflow: "hidden",
                background:
                  "linear-gradient(180deg, #0A1625 0%, #11263B 56%, #193A58 100%)",
                border: "1px solid rgba(212,175,55,0.16)",
                padding: 10,
                boxShadow:
                  "0 22px 48px rgba(2,12,27,0.22), inset 0 1px 0 rgba(255,255,255,0.04)",
              }}
            >
              <div
                style={{
                  width: "100%",
                  minHeight: 280,
                  borderRadius: 22,
                  overflow: "hidden",
                  border: "1px solid rgba(212,175,55,0.12)",
                }}
              >
                <img
                  src={firstTruthy(view?.banner_url, view?.image_url)}
                  alt={firstTruthy(view?.shop_name, "Vault shop")}
                  style={{
                    width: "100%",
                    height: "100%",
                    minHeight: 300,
                    objectFit: "cover",
                    display: "block",
                  }}
                />
              </div>
            </div>
          </section>
        ) : null}

        <section style={{ ...pageCard("#FFFFFF"), order: 3 }}>
          <details>
            <summary style={{ cursor: "pointer", color: "#0B1F33", fontSize: 18, fontWeight: 950 }}>
              Link details
            </summary>
            <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
              <div style={{ ...helperText(), color: "#0B1F33" }}>
                Views: {safeStr(view?.policy?.views_used || 0)} / {safeStr(view?.policy?.max_views || "Unlimited")}
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {restrictionBadges.map((item) => (
                  <span key={item} style={badge(false)}>
                    {shopAccessIconText(restrictionIcon(item), item, 20)}
                  </span>
                ))}
              </div>
              <TrustPaperSecurityNote
                reference={firstTruthy(view?.gmfn_id, view?.shop_name, "private vault access")}
                compact
              />
            </div>
          </details>
        </section>
        {view?.vault_welcome_message || view?.voice?.voice_attachment_id ? (
          <section style={{ ...pageCard("#FFFFFF"), order: 4 }} data-vault-merchant-introduction="true">
            <div style={sectionLabel()}>
              {shopAccessIconText("shop", "Vault welcome", 22)}
            </div>
            {view.vault_welcome_message ? (
              <div style={{ marginTop: 10, ...helperText(), maxWidth: 860, whiteSpace: "pre-wrap" }}>
                {view.vault_welcome_message}
              </div>
            ) : null}
            {view.voice?.voice_attachment_id ? (
              <div style={{ marginTop: 14, ...helperText(), maxWidth: 860 }}>
                Listen when convenient. Playback is protected by this Vault link and never starts automatically.
              </div>
            ) : null}
            {view.voice?.voice_attachment_id ? (
              <div style={{ marginTop: 14 }}>
                <ShopVoiceNotePlayer
                  attachmentId={Number(view.voice.voice_attachment_id)}
                  durationSeconds={view.voice.voice_duration_seconds}
                  speakerName={view.voice.voice_speaker_name}
                  speakerGmfnId={view.voice.voice_speaker_gmfn_id}
                  shopName={view.shop_name}
                  vaultToken={token}
                  debugId="shop-access.vault-merchant-introduction.listen"
                  label="Vault merchant introduction"
                />
              </div>
            ) : null}
          </section>
        ) : null}
        <section style={{ ...pageCard("#FFFFFF"), order: 1 }}>
          <div style={sectionLabel()}>
            {shopAccessIconText("shop", "Private products", 22)}
          </div>
          <div style={{ marginTop: 10, ...helperText(), maxWidth: 860 }}>
            Only the private offers shared through this access link are shown here.
          </div>
          {safeStr(view?.disclaimer) ? (
            <div style={{ marginTop: 14, ...noticeCard("info") }}>
              {safeStr(view?.disclaimer)}
            </div>
          ) : null}

          {purchaseNotice && !purchaseDraft ? (
            <div role="alert" style={{ marginTop: 14, ...noticeCard("error") }}>
              {purchaseNotice}
            </div>
          ) : null}

          <div
            style={{
              marginTop: 16,
              padding: 16,
              borderRadius: 20,
              background:
                "linear-gradient(180deg, #F5FAFF 0%, #EAF3FC 100%)",
              border: "1px solid rgba(28,103,180,0.16)",
            }}
          >
            <div style={sectionLabel()}>
              {shopAccessIconText("video", "Learning space", 22)}
            </div>
            <div
              style={{
                marginTop: 8,
                color: "#0B1F33",
                fontSize: 24,
                fontWeight: 1000,
                lineHeight: 1.15,
              }}
            >
              Learn through a free preview
            </div>
            <div style={{ marginTop: 8, ...helperText(), color: "#48657F" }}>
              Explore six practical learning areas, then open one offering to see its
                short preview and what the full production video includes.
            </div>

            {!recordedVideosOpen ? (
              <StableButton
                kind="primary"
                fullWidth
                stableHeight={54}
                style={{ marginTop: 14 }}
                debugId="shop-access.recorded-videos.open"
                onClick={() => {
                  setRecordedVideosOpen(true);
                  setSelectedLearningCategoryId(null);
                }}
              >
                {shopAccessIconText("video", "Choose a learning area", 22)}
              </StableButton>
            ) : selectedLearningCategoryId ? (
              <div style={{ marginTop: 14 }}>
                <StableButton
                  kind="secondary"
                  stableHeight={44}
                  debugId="shop-access.recorded-videos.back-to-categories"
                  onClick={() => setSelectedLearningCategoryId(null)}
                >
                  {shopAccessIconText("chevronDown", "Back to learning areas", 18)}
                </StableButton>
                <div
                  style={{
                    marginTop: 12,
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    padding: 14,
                    borderRadius: 18,
                    background: activeLearningCategory.tint,
                    border: "1px solid rgba(11,31,51,0.10)",
                  }}
                >
                  <span
                    style={{
                      width: 54,
                      height: 54,
                      borderRadius: 16,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flex: "0 0 54px",
                      background: "rgba(255,255,255,0.74)",
                    }}
                  >
                    <GsnLegacyIcon name={activeLearningCategory.icon} size={34} />
                  </span>
                  <div>
                    <div style={{ color: "#0B1F33", fontSize: 21, fontWeight: 1000 }}>
                      {activeLearningCategory.label}
                    </div>
                    <div style={{ marginTop: 4, ...helperText(), fontSize: 13 }}>
                      {activeLearningCategory.description}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div
                style={{
                  marginTop: 14,
                  display: "grid",
                  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                  gap: 10,
                  maxWidth: 760,
                }}
                data-vault-learning-category-grid="true"
              >
                {VAULT_LEARNING_CATEGORIES.map((category) => {
                  const hasOffering = products.some(
                    (product) => vaultLearningCategoryForProduct(product) === category.id
                  );
                  return (
                    <StableButton
                      key={category.id}
                      kind="secondary"
                      stableHeight={176}
                      fullWidth
                      debugId={`shop-access.learning-category.${category.id}`}
                      style={{
                        minWidth: 0,
                        padding: 10,
                        flexDirection: "column",
                        gap: 8,
                        background: category.tint,
                        color: "#0B1F33",
                        border: "1px solid rgba(11,31,51,0.10)",
                        fontSize: 15,
                        fontWeight: 950,
                      }}
                      onClick={() => setSelectedLearningCategoryId(category.id)}
                    >
                      <span
                        style={{
                          width: "100%",
                          minHeight: 76,
                          borderRadius: 14,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          background: "linear-gradient(135deg, rgba(255,255,255,0.92), rgba(255,255,255,0.46))",
                        }}
                      >
                        <GsnLegacyIcon name={category.icon} size={42} />
                      </span>
                      <span>{category.label}</span>
                      <span style={{ fontSize: 12, fontWeight: 750, color: "#48657F" }}>
                        {category.lessonSubtitle}
                      </span>
                      <span style={{ fontSize: 10, color: hasOffering ? "#176A3A" : "#6B7D90" }}>
                        {hasOffering ? "LESSON AVAILABLE" : "COMING SOON"}
                      </span>
                    </StableButton>
                  );
                })}
              </div>
            )}
          </div>

          {selectedLearningCategoryId ? <div
            style={{
              marginTop: 16,
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
              gap: 12,
            }}
          >
            {selectedLearningProducts.length === 0 ? (
              <div style={{ ...helperText(), gridColumn: "1 / -1" }}>
                {shopAccessIconText(
                  "document",
                  `No ${activeLearningCategory.shortLabel.toLowerCase()} offering has been published here yet.`,
                  24
                )}
              </div>
            ) : (
              selectedLearningProducts.map((product, index) => {
                const productImageUrl = resolveAssetSrc(product?.image_url);
                const productVideoUrl = resolveAssetSrc(product?.video_url);
                const productTitle = firstTruthy(product?.name, "Vault product");
                const productId = positiveNumber(product?.id);
                const isDirectVideoPurchase = Boolean(
                  productVideoUrl && safeStr(product?.pipeline_credit_price)
                );
                const deliveryUrl = productId
                  ? safeStr(videoDeliveryUrls[String(productId)])
                  : "";
                const directEntitlement = productId
                  ? videoEntitlements[String(productId)]
                  : undefined;
                const directPurchasePending =
                  directEntitlement?.status === "paid_pending_delivery";
                const directPurchaseDelivered = Boolean(
                  directEntitlement?.delivery_started
                );
                const directPurchaseRefunded =
                  directEntitlement?.status === "refunded";
                const isDraftProduct =
                  Boolean(productId) &&
                  purchaseDraft?.productId === productId;
                const actionLabel = isDirectVideoPurchase
                    ? directPurchaseRefunded
                    ? "Purchase refunded"
                    : deliveryUrl
                    ? "Download full video"
                    : directPurchasePending || directPurchaseDelivered
                      ? directPurchasePending
                        ? "Accept and download"
                        : "Get download link"
                    : "Buy with Pipeline Credits"
                  : safeStr(product?.pipeline_credit_price)
                    ? "Request to buy"
                    : "Discuss privately";

                return (
                  <div
                    key={`${safeStr(product?.id) || index}`}
                    style={{
                      ...innerCard(
                        "linear-gradient(180deg, #0A1625 0%, #11263B 56%, #193A58 100%)"
                      ),
                      border: "1px solid rgba(212,175,55,0.16)",
                      boxShadow: "0 18px 40px rgba(2,12,27,0.22)",
                    }}
                  >
                    <div
                      style={{
                        width: "100%",
                        height: 220,
                        borderRadius: 16,
                        overflow: "hidden",
                        background:
                          "linear-gradient(180deg, #11263B 0%, #193A58 100%)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        border: "1px solid rgba(212,175,55,0.12)",
                      }}
                    >
                      {productVideoUrl || productImageUrl ? (
                        <SpotlightMediaFrame
                          imageUrl={productImageUrl}
                          videoUrl={productVideoUrl}
                          videoPoster={productImageUrl || undefined}
                          alt={productTitle}
                          frameStyle={{
                            width: "100%",
                            height: "100%",
                            minHeight: 220,
                            borderRadius: 16,
                            border: "none",
                            boxShadow: "none",
                          }}
                          mediaStyle={{
                            width: "100%",
                            height: "100%",
                            objectFit: "cover",
                          }}
                          autoPlayVideo={false}
                          mutedVideo={false}
                          loopVideo={false}
                          showVideoControls={Boolean(productVideoUrl)}
                          maxVideoSeconds={productVideoUrl ? 180 : null}
                          preloadVideo="metadata"
                          audioUnlockLabel="Sound on"
                        />
                      ) : (
                        <div style={{ color: "#D7E3F1", fontWeight: 800 }}>
                          No media shared
                        </div>
                      )}
                    </div>

                    <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <span style={badge(true)}>
                        {shopAccessIconText("lock", "Private block", 20)}
                      </span>
                      {productVideoUrl ? (
                        <span style={badge(false)}>
                          {shopAccessIconText("video", "Free preview · up to 3 minutes", 20)}
                        </span>
                      ) : null}
                      {safeStr(view?.watermark_text) ? (
                        <span style={badge(false)}>
                          {shopAccessIconText("shield", safeStr(view?.watermark_text), 20)}
                        </span>
                      ) : null}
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
                      {productTitle}
                    </div>

                    <div
                      style={{
                        marginTop: 8,
                        ...helperText(),
                        fontSize: 13,
                        color: "#D7E3F1",
                      }}
                    >
                      {firstTruthy(product?.description, "No product description was shared.")}
                    </div>

                    <div
                      style={{
                        marginTop: 10,
                        color: "#F8FBFF",
                        fontWeight: 900,
                        fontSize: 15,
                      }}
                    >
                      {shopAccessIconText("wallet", productPriceText(product), 22)}
                    </div>

                    <div
                      style={{
                        marginTop: 10,
                        padding: "10px 12px",
                        borderRadius: 12,
                        background: "rgba(255,255,255,0.10)",
                        color: "#D7E3F1",
                        fontSize: 13,
                        lineHeight: 1.5,
                      }}
                    >
                      This is a free preview of the production offering. The
                      complete video is not included in the preview.
                    </div>

                    <div style={{ marginTop: 14 }}>
                      <StableButton
                        kind="primary"
                        fullWidth
                        stableHeight={52}
                        busy={purchaseBusy && isDraftProduct}
                        busyLabel="Checking private access..."
                        disabled={directPurchaseRefunded}
                        debugId={`shop-access.product.${productId || index}.purchase`}
                        onClick={() => {
                          if (deliveryUrl && typeof window !== "undefined") {
                            window.open(deliveryUrl, "_blank", "noopener,noreferrer");
                            return;
                          }
                          if (
                            isDirectVideoPurchase &&
                            (directPurchasePending || directPurchaseDelivered)
                          ) {
                            void acceptAndDownloadVaultVideo(product);
                            return;
                          }
                          if (!directPurchaseRefunded) void beginVaultPurchase(product);
                        }}
                      >
                        {shopAccessIconText("cart", actionLabel, 22)}
                      </StableButton>
                    </div>

                    {isDirectVideoPurchase && !deliveryUrl ? (
                      <div style={{ marginTop: 10 }}>
                        <StableButton
                          kind="secondary"
                          fullWidth
                          stableHeight={46}
                          busy={purchaseBusy && isDraftProduct && purchaseDraft?.purchaseMode === "private_negotiation"}
                          busyLabel="Checking private access..."
                          debugId={`shop-access.product.${productId || index}.private-negotiation`}
                          onClick={() => void beginVaultPurchase(product, "private_negotiation")}
                        >
                          Discuss privately with creator
                        </StableButton>
                      </div>
                    ) : null}

                    {deliveryUrl ? (
                      <div
                        style={{
                          marginTop: 10,
                          padding: "10px 12px",
                          borderRadius: 12,
                          background: "rgba(26, 171, 91, 0.16)",
                          color: "#DFF9E8",
                          fontSize: 13,
                          lineHeight: 1.5,
                          fontWeight: 800,
                        }}
                      >
                        Your full production video is ready. The secure download
                        link expires after a short time.
                        <StableCtaLink
                          to={deliveryUrl}
                          debugId={`shop-access.product.${productId || index}.download-full-video`}
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            display: "inline-block",
                            marginTop: 8,
                            color: "#FFFFFF",
                            textDecoration: "underline",
                          }}
                        >
                          Download full video
                        </StableCtaLink>
                      </div>
                    ) : null}

                    {isDirectVideoPurchase && directPurchasePending && isDraftProduct ? (
                      <div
                        style={{
                          marginTop: 10,
                          padding: "10px 12px",
                          borderRadius: 12,
                          background: "rgba(255,247,230,0.16)",
                          color: "#FFF0C2",
                          fontSize: 13,
                          lineHeight: 1.5,
                        }}
                      >
                        Your Pipeline Credits have been used, but delivery has not
                        started. You may cancel this mistaken purchase before
                        accepting the secure download.
                        <div style={{ marginTop: 10 }}>
                          <StableButton
                            kind="secondary"
                            fullWidth
                            stableHeight={44}
                            busy={purchaseBusy}
                            busyLabel="Restoring credits..."
                            debugId={`shop-access.product.${productId || index}.cancel-mistaken-purchase`}
                            onClick={() => void cancelMistakenVaultPurchase(product)}
                          >
                            Cancel mistaken purchase
                          </StableButton>
                        </div>
                      </div>
                    ) : null}

                    {isDirectVideoPurchase && directEntitlement?.delivery_started ? (
                      <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                        <div style={{ ...helperText(), color: "#D7E3F1" }}>
                          Delivery has started. Change-of-mind cancellation is not
                          automatic after delivery, but content faults or a wrong
                          video can be reported to GSN Support.
                        </div>
                        <StableCtaLink
                          to="/app/support"
                          kind="secondary"
                          fullWidth
                          stableHeight={44}
                          debugId={`shop-access.product.${productId || index}.report-video-problem`}
                        >
                          Report a video problem
                        </StableCtaLink>
                      </div>
                    ) : null}

                      <div
                        style={{
                          marginTop: 14,
                          ...innerCard("#F8FBFF"),
                          color: "#0B1F33",
                        }}
                      >
                        <div style={{ fontSize: 17, fontWeight: 950 }}>
                          Check before sending
                        </div>
                        <div style={{ marginTop: 6, ...helperText() }}>
                          {isDirectVideoPurchase
                            ? "Confirm this exact offer. GSN will debit your Pipeline Credit balance automatically, but the full video will not be delivered until you accept the secure download."
                            : "Confirm this exact private offer, then send one private request to the seller."}
                        </div>
                        {productVideoUrl ? (
                          <div
                            style={{
                              marginTop: 12,
                              padding: "12px 14px",
                              borderRadius: 14,
                              background: "#FFF7E6",
                              color: "#6B4F16",
                              fontSize: 13,
                              lineHeight: 1.55,
                              fontWeight: 750,
                            }}
                          >
                            {isDirectVideoPurchase
                              ? "Automatic checkout: the short preview is free. The complete production video is released only after the Pipeline Credit purchase succeeds and you accept the secure download."
                              : "Private negotiation: the creator and customer may discuss a separate delivery arrangement outside the automatic Pipeline Credit checkout."}
                          </div>
                        ) : (
                          <div
                            style={{
                              marginTop: 12,
                              display: "grid",
                              gridTemplateColumns:
                                "repeat(auto-fit, minmax(150px, 1fr))",
                              gap: 10,
                            }}
                          >
                            <label style={{ display: "grid", gap: 6 }}>
                              <span style={{ fontSize: 13, fontWeight: 900 }}>
                                Quantity
                              </span>
                              <input
                                type="number"
                                min={1}
                                max={99}
                                value={purchaseDraft?.quantity ?? 1}
                                onChange={(event) =>
                                  updateVaultPurchaseDraft({
                                    quantity: Math.max(
                                      1,
                                      Math.min(
                                        99,
                                        Number(event.target.value) || 1
                                      )
                                    ),
                                  })
                                }
                                style={{
                                  minHeight: 48,
                                  borderRadius: 12,
                                  border: "1px solid rgba(11,31,51,0.18)",
                                  padding: "0 12px",
                                  fontSize: 16,
                                }}
                              />
                            </label>
                            <label style={{ display: "grid", gap: 6 }}>
                              <span style={{ fontSize: 13, fontWeight: 900 }}>
                                Fulfilment
                              </span>
                              <select
                                value={purchaseDraft?.fulfilmentMethod ?? "on_request"}
                                onChange={(event) =>
                                  updateVaultPurchaseDraft({
                                    fulfilmentMethod: event.target.value as
                                      | "collection"
                                      | "delivery"
                                      | "on_request",
                                  })
                                }
                                style={{
                                  minHeight: 48,
                                  borderRadius: 12,
                                  border: "1px solid rgba(11,31,51,0.18)",
                                  padding: "0 12px",
                                  fontSize: 16,
                                  background: "#FFFFFF",
                                }}
                              >
                                <option value="collection">Collection</option>
                                <option value="delivery">Delivery</option>
                                <option value="on_request">To be agreed</option>
                              </select>
                            </label>
                          </div>
                        )}
                        <div style={{ marginTop: 10, ...helperText(), fontSize: 13 }}>
                          Sending this request is not an agreement. Any later
                          agreement is not payment, and a payment report is not
                          bank verification.
                          {productVideoUrl
                            ? isDirectVideoPurchase
                              ? " This video uses automatic Pipeline Credit checkout; private negotiation remains a separate option."
                              : " This video has no configured Pipeline Credit price, so use the private conversation for a separate arrangement."
                            : " The seller will confirm the final terms in the private conversation."}
                        </div>
                        {purchaseNotice ? (
                          <div
                            role="alert"
                            style={{
                              marginTop: 10,
                              color: "#991B1B",
                              fontSize: 13,
                              lineHeight: 1.55,
                              fontWeight: 750,
                            }}
                          >
                            {purchaseNotice}
                          </div>
                        ) : null}
                        <div style={{ marginTop: 12 }}>
                          <StableButton
                            kind="primary"
                            fullWidth
                            stableHeight={52}
                            busy={purchaseBusy}
                            busyLabel="Sending request..."
                            disabled={!purchaseDraft?.purchaseAccessToken}
                            debugId={`shop-access.product.${productId || index}.confirm-purchase`}
                            onClick={() => submitVaultPurchase(product)}
                          >
                            Confirm request
                          </StableButton>
                        </div>
                      </div>
                  </div>
                );
              })
            )}
          </div> : null}
        </section>
      </div>
    </div>
  );
}
