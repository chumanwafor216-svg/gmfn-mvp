import React, { useEffect, useMemo, useState } from "react";
import PageTopNav from "../components/PageTopNav";
import { StableButton } from "../components/StableButton";
import {
  getPipelineCreditPricingCatalogue,
  getPipelineCreditProviderGates,
  previewPipelineCreditSpotlightTerms,
  updatePipelineCreditAcquisitionPack,
  updatePipelineCreditCommercialControl,
  updatePipelineCreditPricingPolicy,
  updatePipelineCreditServicePrice,
  updatePipelineCreditSpotlightTerms,
} from "../lib/api";
import { structuredErrorMessage } from "../lib/structuredErrors";
import {
  brandHelperText,
  brandInnerCard,
  brandPageCard,
  brandSectionLabel,
  brandSoftCard,
  gmfnBrand,
} from "../styles/gmfnBrand";

type CommercialLifecycle =
  | "research"
  | "draft"
  | "shadow"
  | "pilot"
  | "enforced"
  | "suspended";

type AcquisitionLifecycle = CommercialLifecycle | "retired";

type CreditEnforcementMode = "pilot" | "enforced" | "not_ready";

type ServicePrice = {
  service_code: string;
  service_label: string;
  connected: boolean;
  configured: boolean;
  version?: number | null;
  credit_cost?: string | null;
  pricing_mode?: "fixed_credits" | "conversion" | "storage_byte_retention" | null;
  duration_days?: number | null;
  unit_label?: string | null;
  credit_market?: string | null;
  terms?: Record<string, any> | null;
};

type PricingCatalogue = {
  pricing_policy?: {
    currency?: string | null;
    credits_per_currency_unit?: string | null;
    version?: number | null;
    status?: string | null;
  } | null;
  acquisition_pricing_rules?: {
    minimum_price_percent_of_base?: string | null;
    maximum_price_percent_of_base?: string | null;
  } | null;
  commercial_control?: {
    lifecycle_status?: string | null;
    quotes_enabled?: boolean;
    spends_enabled?: boolean;
    debits_enabled?: boolean;
    pilot_waiver_enabled?: boolean;
    version?: number | null;
    commercial_control_version?: number | null;
  } | null;
  commercial_control_version?: number | null;
  services?: ServicePrice[];
  acquisition_packs?: unknown;
  packs?: unknown;
  spotlight_terms?: Record<string, any> | null;
  spotlight_terms_history?: Array<Record<string, any>>;
};

type ProviderGate = {
  workflow_key?: string;
  label?: string;
  status?: string;
  integration_status?: string;
  account_configured?: boolean;
  cost_configured?: boolean;
  account_exists?: boolean;
  balance?: string | null;
  cost_per_attempt?: string | null;
};

const COMMERCIAL_STATUSES: Array<Exclude<CommercialLifecycle, "suspended">> = [
  "research",
  "draft",
  "shadow",
  "pilot",
  "enforced",
];

const DEFAULT_SPOTLIGHT_TERMS: Record<string, any> = {
  approval_status: "draft",
  effective_date: "",
  standard_credit_cost: "1.00",
  external_multiplier: "2.00",
  opportunities_per_package: 30,
  regional_timezone: "Europe/London",
  viewer_daily_cap: 3,
  overall_paid_exposure_limit: "",
  frequency: { daily_cap: 3, window_days: 1, longer_window_days: 7 },
  dayparts: [
    { code: "morning", label: "Off-peak", band: "off_peak", start: "05:00", end: "12:00", opportunities: 10, credit_cost: "1.00", capacity_limit: 10 },
    { code: "afternoon", label: "Standard", band: "standard", start: "12:00", end: "18:00", opportunities: 10, credit_cost: "1.00", capacity_limit: 10 },
    { code: "evening", label: "Peak", band: "peak", start: "18:00", end: "00:00", opportunities: 10, credit_cost: "1.00", capacity_limit: 10 },
  ],
  cost_parameters: {
    delivery_cost_per_package: "",
    processing_cost_per_package: "",
    support_cost_per_package: "",
    owner_share_percent: "",
  },
};

function fieldStyle(): React.CSSProperties {
  return {
    width: "100%",
    minHeight: 48,
    borderRadius: 14,
    border: `1px solid ${gmfnBrand.colors.lineStrong}`,
    background: "#FFFFFF",
    color: gmfnBrand.colors.ink,
    padding: "10px 12px",
    fontSize: 16,
    fontWeight: 800,
    boxSizing: "border-box",
  };
}

function statusBadge(active: boolean): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    borderRadius: 999,
    padding: "6px 10px",
    color: active ? "#166534" : "#7C2D12",
    background: active ? "#DCFCE7" : "#FFEDD5",
    fontSize: 12,
    fontWeight: 900,
    whiteSpace: "nowrap",
  };
}

function rowsFrom<T = any>(input: any): T[] {
  if (Array.isArray(input)) return input as T[];
  if (Array.isArray(input?.items)) return input.items as T[];
  if (Array.isArray(input?.data?.items)) return input.data.items as T[];
  if (Array.isArray(input?.results)) return input.results as T[];
  if (Array.isArray(input?.rows)) return input.rows as T[];
  return [];
}

function normalizeStatus(value: unknown): CommercialLifecycle {
  const status = String(value || "research").trim().toLowerCase();
  return ["research", "draft", "shadow", "pilot", "enforced", "suspended"].includes(status)
    ? (status as CommercialLifecycle)
    : "research";
}

function normalizeAcquisitionStatus(value: unknown): AcquisitionLifecycle {
  const status = String(value || "draft").trim().toLowerCase();
  return ["research", "draft", "shadow", "pilot", "enforced", "suspended", "retired"].includes(status)
    ? (status as AcquisitionLifecycle)
    : "draft";
}

export default function PipelineCreditPricingPage() {
  const [catalogue, setCatalogue] = useState<PricingCatalogue | null>(null);
  const [providerGates, setProviderGates] = useState<ProviderGate[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null);
  const [selectedStatus, setSelectedStatus] = useState<Exclude<CommercialLifecycle, "suspended">>("research");
  const [commercialNote, setCommercialNote] = useState("");
  const [pricingRate, setPricingRate] = useState("50");
  const [selectedCode, setSelectedCode] = useState("vault.slot");
  const [creditCost, setCreditCost] = useState("");
  const [durationDays, setDurationDays] = useState("30");
  const [unitLabel, setUnitLabel] = useState("block");
  const [creditMarket, setCreditMarket] = useState("global");
  const [storageRate, setStorageRate] = useState("");
  const [providerOperationCost, setProviderOperationCost] = useState("");
  const [gsnHostingCost, setGsnHostingCost] = useState("");
  const [futureRateDate, setFutureRateDate] = useState("");
  const [futureStorageRate, setFutureStorageRate] = useState("");
  const [profileCode, setProfileCode] = useState("");
  const [profileLabel, setProfileLabel] = useState("");
  const [countryCodes, setCountryCodes] = useState("");
  const [packCurrency, setPackCurrency] = useState("");
  const [packCode, setPackCode] = useState("");
  const [creditQuantity, setCreditQuantity] = useState("");
  const [cashAmount, setCashAmount] = useState("");
  const [packStatus, setPackStatus] = useState<AcquisitionLifecycle>("draft");
  const [packNote, setPackNote] = useState("");
  const [spotlightDraft, setSpotlightDraft] = useState<Record<string, any>>(DEFAULT_SPOTLIGHT_TERMS);
  const [spotlightPreview, setSpotlightPreview] = useState<any>(null);

  function applyCatalogueResult(result: any) {
    const next = result?.catalogue || result;
    if (next?.spotlight_terms) {
      setSpotlightDraft(next.spotlight_terms as Record<string, any>);
    }
    if (next?.services || next?.commercial_control || next?.acquisition_packs || next?.packs) {
      setCatalogue(next as PricingCatalogue);
      return;
    }
    setCatalogue((current) => ({ ...(current || {}), commercial_control: next }));
  }

  async function loadCatalogue() {
    setLoading(true);
    try {
      const result = await getPipelineCreditPricingCatalogue({
        region_code: "global",
        currency: "GBP",
      });
      setCatalogue(result || null);
      const control = result?.commercial_control || {};
      const currentStatus = normalizeStatus(control.lifecycle_status);
      setSelectedStatus(currentStatus === "suspended" ? "research" : currentStatus);
      setCommercialNote(String(control.decision_note || ""));
      setPricingRate(String(result?.pricing_policy?.credits_per_currency_unit || "50"));
      if (result?.spotlight_terms) setSpotlightDraft(result.spotlight_terms);
    } catch (error) {
      setNotice({ tone: "error", text: structuredErrorMessage(error, "Pricing catalogue could not be loaded.") });
    } finally {
      setLoading(false);
    }
  }

  async function loadProviderGates() {
    try {
      const result = await getPipelineCreditProviderGates();
      setProviderGates(rowsFrom<ProviderGate>(result));
    } catch (error) {
      setNotice({ tone: "info", text: structuredErrorMessage(error, "Provider readiness could not be loaded.") });
    }
  }

  useEffect(() => {
    void loadCatalogue();
    void loadProviderGates();
  }, []);

  const services = useMemo(() => catalogue?.services || [], [catalogue]);
  const selected = useMemo(
    () => services.find((service) => service.service_code === selectedCode) || services[0] || null,
    [selectedCode, services]
  );
  const commercialControl = catalogue?.commercial_control || {};
  const currentStatus = normalizeStatus(commercialControl.lifecycle_status);
  const currentMode: CreditEnforcementMode =
    currentStatus === "pilot" ? "pilot" : currentStatus === "enforced" ? "enforced" : "not_ready";
  const commercialVersion =
    commercialControl.version ??
    commercialControl.commercial_control_version ??
    catalogue?.commercial_control_version ??
    null;
  const latestPacks = rowsFrom<any>(catalogue?.acquisition_packs || catalogue?.packs);
  const r2ProviderGate = providerGates.find((gate) => gate.workflow_key === "storage.cloudflare_r2.presigned_upload");

  function updateSpotlightDraft(path: string, value: any) {
    setSpotlightDraft((current) => {
      const next = JSON.parse(JSON.stringify(current));
      const parts = path.split(".");
      let target = next;
      parts.slice(0, -1).forEach((part) => {
        target[part] = target[part] || {};
        target = target[part];
      });
      target[parts[parts.length - 1]] = value;
      return next;
    });
  }

  async function previewSpotlightTerms() {
    setBusy("spotlight-preview");
    setNotice(null);
    try {
      const result = await previewPipelineCreditSpotlightTerms({ terms: spotlightDraft, credit_market: selected?.credit_market || "global" });
      setSpotlightPreview(result);
      setNotice({ tone: "info", text: "Spotlight terms previewed on the server. Nothing was published." });
    } catch (error) {
      setNotice({ tone: "error", text: structuredErrorMessage(error, "Spotlight terms could not be previewed.") });
    } finally {
      setBusy("");
    }
  }

  async function saveSpotlightTerms() {
    setBusy("spotlight-save");
    setNotice(null);
    try {
      const result = await updatePipelineCreditSpotlightTerms({ terms: spotlightDraft, credit_market: selected?.credit_market || "global" });
      applyCatalogueResult(result);
      setSpotlightPreview(null);
      setNotice({ tone: "success", text: "Spotlight terms published as a new service-version record. Existing quotes and bookings remain unchanged." });
    } catch (error) {
      setNotice({ tone: "error", text: structuredErrorMessage(error, "Spotlight terms could not be published.") });
    } finally {
      setBusy("");
    }
  }

  useEffect(() => {
    if (!selected) return;
    setSelectedCode(selected.service_code);
    setCreditCost(selected.credit_cost || "");
    setDurationDays(String(selected.duration_days || 1));
    setUnitLabel(selected.unit_label || "unit");
    setCreditMarket(selected.credit_market || "global");
    const selectedTerms = selected.terms?.storage_pricing || selected.terms || {};
    setStorageRate(String(selectedTerms.storage_rate_per_gib_day || ""));
    setProviderOperationCost(String(selectedTerms.provider_operation_cost || ""));
    setGsnHostingCost(String(selectedTerms.gsn_hosting_cost || ""));
    const futureRate = Array.isArray(selectedTerms.storage_rate_schedule)
      ? selectedTerms.storage_rate_schedule.find((entry: any) => entry && entry.effective_date && entry.storage_rate_per_gib_day)
      : null;
    setFutureRateDate(String(futureRate?.effective_date || ""));
    setFutureStorageRate(String(futureRate?.storage_rate_per_gib_day || ""));
  }, [selected]);

  async function saveCommercialControl(status: CommercialLifecycle) {
    const note = commercialNote.trim();
    if (status === "enforced" && !note) {
      setNotice({ tone: "error", text: "Add a decision note before enabling Enforced status." });
      return;
    }
    setBusy("commercial");
    setNotice(null);
    try {
      const result = await updatePipelineCreditCommercialControl({
        lifecycle_status: status,
        decision_note: note || null,
      });
      applyCatalogueResult(result);
      setNotice({ tone: "success", text: `Commercial status saved as ${status}.` });
    } catch (error) {
      setNotice({ tone: "error", text: structuredErrorMessage(error, "Commercial status could not be saved.") });
    } finally {
      setBusy("");
    }
  }

  async function saveServicePrice() {
    if (!selected) return;
    const isVaultPreview = selected.service_code === "vault.preview_hosting";
    if (isVaultPreview && (!storageRate.trim() || !providerOperationCost.trim() || !gsnHostingCost.trim())) {
      setNotice({ tone: "error", text: "Enter the storage rate, provider operation cost and GSN hosting cost for the Vault tariff." });
      return;
    }
    if (!isVaultPreview && !creditCost.trim()) {
      setNotice({ tone: "error", text: "Enter the direct Pipeline Credit cost for this service." });
      return;
    }
    if ((futureRateDate.trim() && !futureStorageRate.trim()) || (!futureRateDate.trim() && futureStorageRate.trim())) {
      setNotice({ tone: "error", text: "Enter both the future rate effective date and future storage rate, or leave both blank." });
      return;
    }
    setBusy("service");
    setNotice(null);
    try {
      const result = await updatePipelineCreditServicePrice(selected.service_code, {
        region_code: "global",
        pricing_mode: isVaultPreview ? "storage_byte_retention" : "fixed_credits",
        credit_cost: isVaultPreview ? "0.01" : creditCost,
        duration_days: isVaultPreview ? 1 : Math.max(1, Number(durationDays || 1)),
        unit_label: isVaultPreview ? "preview lease" : unitLabel.trim() || "unit",
        credit_market: creditMarket.trim().toLowerCase() || "global",
        terms: isVaultPreview
          ? {
              storage_rate_per_gib_day: storageRate.trim(),
              provider_operation_cost: providerOperationCost.trim(),
              gsn_hosting_cost: gsnHostingCost.trim(),
              margin_percent: "0.00",
              minimum_credit_cost: "0.00",
              ...(futureRateDate.trim()
                ? {
                    storage_rate_schedule: [
                      {
                        effective_date: futureRateDate.trim(),
                        storage_rate_per_gib_day: futureStorageRate.trim(),
                      },
                    ],
                  }
                : {}),
            }
          : undefined,
      });
      applyCatalogueResult(result);
      setNotice({ tone: "success", text: `${selected.service_label} now has a new active price version.` });
    } catch (error) {
      setNotice({ tone: "error", text: structuredErrorMessage(error, "The service price could not be saved.") });
    } finally {
      setBusy("");
    }
  }

  async function savePricingPolicy() {
    if (!pricingRate.trim() || Number(pricingRate) <= 0) {
      setNotice({ tone: "error", text: "Enter a Pipeline Credit rate greater than zero." });
      return;
    }
    setBusy("pricing-policy");
    setNotice(null);
    try {
      const result = await updatePipelineCreditPricingPolicy({
        region_code: "global",
        currency: "GBP",
        credits_per_currency_unit: pricingRate.trim(),
      });
      applyCatalogueResult(result);
      setNotice({ tone: "success", text: `GBP pricing policy saved: £1 = ${pricingRate.trim()} Pipeline Credits.` });
    } catch (error) {
      setNotice({ tone: "error", text: structuredErrorMessage(error, "The Pipeline Credit pricing policy could not be saved.") });
    } finally {
      setBusy("");
    }
  }

  const pricingRules = catalogue?.acquisition_pricing_rules || {};
  const packPricePercent = (() => {
    const credits = Number(creditQuantity);
    const cash = Number(cashAmount);
    const rate = Number(pricingRate);
    if (!credits || !cash || !rate || credits <= 0 || cash <= 0 || rate <= 0) return null;
    return ((cash / (credits / rate)) * 100).toFixed(2);
  })();

  async function saveAcquisitionPack() {
    const code = profileCode.trim();
    const label = profileLabel.trim();
    const countries = countryCodes.split(",").map((value) => value.trim().toUpperCase()).filter(Boolean);
    if (!code || !label || !countries.length || !packCurrency.trim() || !packCode.trim() || !creditQuantity.trim() || !cashAmount.trim()) {
      setNotice({ tone: "error", text: "Complete the acquisition pack profile, countries, currency, amounts and lifecycle status." });
      return;
    }
    setBusy("pack");
    setNotice(null);
    try {
      const result = await updatePipelineCreditAcquisitionPack(code, {
        profile_label: label,
        country_codes: countries,
        currency: packCurrency.trim().toUpperCase(),
        pack_code: packCode.trim(),
        credit_quantity: creditQuantity.trim(),
        cash_amount: cashAmount.trim(),
        lifecycle_status: packStatus,
        decision_note: packNote.trim() || null,
      });
      applyCatalogueResult(result);
      setNotice({ tone: "success", text: `${code} acquisition pack profile was versioned and saved.` });
    } catch (error) {
      setNotice({ tone: "error", text: structuredErrorMessage(error, "The acquisition pack could not be saved.") });
    } finally {
      setBusy("");
    }
  }

  return (
    <div style={{ minHeight: "100vh", padding: "18px 14px 48px", background: gmfnBrand.gradients.pageWash, boxSizing: "border-box" }}>
      <div style={{ maxWidth: 1080, margin: "0 auto", display: "grid", gap: 16 }}>
        <PageTopNav
          sectionLabel="Command Centre"
          title="Pipeline Credit Pricing"
          subtitle="Control commercial readiness, global service debits and future acquisition profiles from one protected operator surface."
          homeTo="/app/command-center"
          homeLabel="Command Centre"
          backTo="/app/command-center"
          backLabel="Command Centre"
        />

        <section style={brandPageCard(gmfnBrand.gradients.hero)}>
          <div style={{ ...brandSectionLabel(), color: gmfnBrand.colors.gold }}>Protected operator control</div>
          <h1 style={{ margin: "10px 0 0", color: "#FFFFFF", fontSize: 30, lineHeight: 1.12 }}>One server-owned Pipeline Credit source</h1>
          <p style={{ margin: "12px 0 0", ...brandHelperText(), color: gmfnBrand.colors.darkMuted }}>
            The operator decides whether commerce is ready. Connected services use only the saved global debit price, while acquisition packs remain a future cash-to-credit definition. Checkout is not connected on this screen.
          </p>
        </section>

        {notice ? (
          <div role="status" style={{ ...brandInnerCard(notice.tone === "success" ? "#ECFDF5" : notice.tone === "info" ? "#EFF6FF" : "#FEF2F2"), color: notice.tone === "success" ? "#166534" : notice.tone === "info" ? "#1D4ED8" : "#991B1B", fontWeight: 850 }}>
            {notice.text}
          </div>
        ) : null}

        <section style={brandPageCard()}>
          <div style={brandSectionLabel()}>A · Commercial status</div>
          <h2 style={{ margin: "8px 0 0", color: gmfnBrand.colors.ink }}>Decide what Pipeline Credit commerce may do</h2>
          <p style={{ margin: "8px 0 0", ...brandHelperText() }}>
            Current lifecycle: <strong>{currentStatus}</strong>. Quotes: <strong>{commercialControl.quotes_enabled === true ? "enabled" : "disabled"}</strong>. Service fulfilment: <strong>{commercialControl.spends_enabled === true ? "enabled" : "disabled"}</strong>. Credit debits: <strong>{commercialControl.debits_enabled === true ? "enabled" : "disabled"}</strong>. Immutable control version: <strong>{commercialVersion ?? "not reported"}</strong>.
          </p>
          <div style={{ marginTop: 14, ...brandInnerCard(currentMode === "enforced" ? "#FFF8E6" : currentMode === "pilot" ? "#ECFDF5" : "#F8FBFF"), display: "grid", gap: 10 }}>
            <div>
              <div style={brandSectionLabel()}>Credit enforcement switch</div>
              <h3 style={{ margin: "8px 0 0", color: gmfnBrand.colors.ink }}>
                {currentMode === "enforced" ? "ON · Pipeline Credits are required" : currentMode === "pilot" ? "OFF · Safe pilot zero-debit mode" : "Not active · Choose a safe operating mode"}
              </h3>
              <p style={{ margin: "7px 0 0", ...brandHelperText() }}>
                OFF lets connected pilot services fulfil without deducting credits. ON requires the exact server quote and an atomic Pipeline Credit debit. This switch does not bypass provider safety controls or make unconnected services live.
              </p>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 10 }}>
              <StableButton
                kind={currentMode === "pilot" ? "primary" : "secondary"}
                busy={busy === "commercial"}
                busyLabel="Turning off..."
                onClick={() => void saveCommercialControl("pilot")}
                debugId="pipeline-credit-pricing.set-pilot-zero-debit"
                fullWidth
              >
                Turn OFF · Pilot zero debit
              </StableButton>
              <StableButton
                kind={currentMode === "enforced" ? "primary" : "secondary"}
                busy={busy === "commercial"}
                busyLabel="Turning on..."
                onClick={() => void saveCommercialControl("enforced")}
                debugId="pipeline-credit-pricing.set-enforced-credit-debit"
                fullWidth
              >
                Turn ON · Require credits
              </StableButton>
            </div>
          </div>
          <div style={{ marginTop: 14, ...brandInnerCard("#F8FBFF"), display: "grid", gap: 10 }}>
            <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>
              Selected commercial lifecycle
              <select aria-label="Selected commercial lifecycle" value={selectedStatus} onChange={(event) => setSelectedStatus(event.target.value as Exclude<CommercialLifecycle, "suspended">)} style={fieldStyle()}>
                {COMMERCIAL_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
              </select>
            </label>
            <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>
              Commercial decision note
              <textarea aria-label="Commercial decision note" value={commercialNote} onChange={(event) => setCommercialNote(event.target.value)} rows={3} placeholder="Record why this lifecycle is appropriate." style={{ ...fieldStyle(), resize: "vertical" }} />
            </label>
            <StableButton kind="primary" busy={busy === "commercial"} busyLabel="Applying..." onClick={() => void saveCommercialControl(selectedStatus)} debugId="pipeline-credit-pricing.apply-commercial-status" fullWidth>
              Apply selected status
            </StableButton>
            <StableButton kind="danger" busy={busy === "commercial"} busyLabel="Suspending..." onClick={() => void saveCommercialControl("suspended")} debugId="pipeline-credit-pricing.suspend-commercial-status" fullWidth>
              Suspend now
            </StableButton>
          </div>
          <div style={{ marginTop: 12, ...brandHelperText(), fontSize: 13 }}>
            Shadow calculates non-spendable quotes. Pilot fulfils connected services with a recorded zero-credit waiver. Enforced permits real credit debits. Suspended blocks new quotes and fulfilment.
          </div>
        </section>

        <section style={brandPageCard()}>
          <div style={brandSectionLabel()}>B · Real provider readiness</div>
          <h2 style={{ margin: "8px 0 0", color: gmfnBrand.colors.ink }}>See what can safely spend Pipeline Credits</h2>
          <p style={{ margin: "8px 0 0", ...brandHelperText() }}>
            This is a server-readiness report, not a provider activation button. Safe Pilot OFF waives customer service debits, but it must not bypass the provider gate or issue a real R2 upload URL without an authorised account, configured cost and available balance.
          </p>
          {providerGates.length ? (
            <div style={{ marginTop: 14, display: "grid", gap: 8 }}>
              {providerGates.map((gate) => {
                const ready = gate.status === "meter_ready";
                const configured = Boolean(gate.account_configured && gate.cost_configured && gate.account_exists);
                return (
                  <div key={gate.workflow_key || gate.label} style={{ ...brandSoftCard(ready ? "#ECFDF5" : "#FFF7ED"), display: "grid", gap: 6 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                      <strong style={{ color: gmfnBrand.colors.ink }}>{gate.label || gate.workflow_key || "Provider workflow"}</strong>
                      <span style={statusBadge(ready)}>{ready ? "Meter ready" : "Blocked / review"}</span>
                    </div>
                    <div style={{ ...brandHelperText(), fontSize: 12.5 }}>
                      {gate.status || "not reported"} · {gate.integration_status || "integration status not reported"} · server account {configured ? "configured" : "not fully configured"}{gate.cost_per_attempt ? ` · ${gate.cost_per_attempt} PC per attempt` : ""}{gate.balance ? ` · balance ${gate.balance} PC` : ""}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ marginTop: 14, ...brandInnerCard("#FFF7ED"), ...brandHelperText() }}>
              Provider readiness has not been reported yet. The safe default is to keep real provider spend blocked.
            </div>
          )}
          {r2ProviderGate && r2ProviderGate.status !== "meter_ready" ? (
            <div style={{ marginTop: 12, ...brandHelperText(), fontSize: 13 }}>
              R2 is currently not ready for a real upload URL. Configure the server-side R2 secrets plus the Pipeline Credit account and cost named by the provider-gate response, then verify the account balance on the server.
            </div>
          ) : null}
        </section>

        <section style={brandPageCard()}>
          <div style={brandSectionLabel()}>B · Base denomination</div>
          <h2 style={{ margin: "8px 0 0", color: gmfnBrand.colors.ink }}>Set the official Pipeline Credit rate</h2>
          <p style={{ margin: "8px 0 0", ...brandHelperText() }}>
            This versioned global policy is the base cash-to-credit denomination. The approved starting point is <strong>£1 = 50 Pipeline Credits</strong>. Changing it creates a new policy version; existing acquisition instructions keep their immutable pack terms.
          </p>
          <div style={{ marginTop: 14, ...brandInnerCard("#F8FBFF"), display: "grid", gap: 12 }}>
            <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>
              GBP credits per £1
              <input aria-label="GBP credits per pound" inputMode="decimal" value={pricingRate} onChange={(event) => setPricingRate(event.target.value)} placeholder="50" style={fieldStyle()} />
            </label>
            <div style={{ ...brandHelperText(), fontSize: 13 }}>
              Current policy: <strong>{catalogue?.pricing_policy?.credits_per_currency_unit || "not configured"} PC/GBP</strong>{catalogue?.pricing_policy?.version ? ` · version ${catalogue.pricing_policy.version}` : ""}. This is an adjustment control, not a live payment switch.
            </div>
            <StableButton kind="primary" busy={busy === "pricing-policy"} busyLabel="Saving..." onClick={savePricingPolicy} debugId="pipeline-credit-pricing.save-base-policy" fullWidth>
              Save new GBP rate version
            </StableButton>
          </div>
        </section>

        <section style={brandPageCard()}>
          <div style={brandSectionLabel()}>C · Spotlight & Advertising</div>
          <h2 style={{ margin: "8px 0 0", color: gmfnBrand.colors.ink }}>Version the paid placement contract</h2>
          <p style={{ margin: "8px 0 0", ...brandHelperText() }}>
            Ordinary discovery remains free. Paid Spotlight charges per selected eligible member-community rotation/date; Paid Repost uses the external multiplier. Preview first, then publish a new server-owned terms version. This does not enable payment or commercial delivery.
          </p>
          <div style={{ marginTop: 14, ...brandInnerCard("#F8FBFF"), display: "grid", gap: 12 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10 }}>
              <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>Standard rotation PC price<input aria-label="Spotlight standard rotation PC price" inputMode="decimal" value={spotlightDraft.standard_credit_cost || ""} onChange={(event) => updateSpotlightDraft("standard_credit_cost", event.target.value)} style={fieldStyle()} /></label>
              <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>External Paid Repost multiplier<input aria-label="Spotlight external multiplier" inputMode="decimal" value={spotlightDraft.external_multiplier || ""} onChange={(event) => updateSpotlightDraft("external_multiplier", event.target.value)} style={fieldStyle()} /></label>
              <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>Opportunities per package<input aria-label="Spotlight opportunities per package" inputMode="numeric" value={spotlightDraft.opportunities_per_package || ""} onChange={(event) => updateSpotlightDraft("opportunities_per_package", Number(event.target.value || 0))} style={fieldStyle()} /></label>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10 }}>
              <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>Regional timezone<input aria-label="Spotlight regional timezone" value={spotlightDraft.regional_timezone || ""} onChange={(event) => updateSpotlightDraft("regional_timezone", event.target.value)} placeholder="Europe/London" style={fieldStyle()} /></label>
              <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>Daily qualifying-view cap<input aria-label="Spotlight daily qualifying view cap" inputMode="numeric" value={spotlightDraft.frequency?.daily_cap || ""} onChange={(event) => updateSpotlightDraft("frequency.daily_cap", Number(event.target.value || 0))} style={fieldStyle()} /></label>
              <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>Longer-window cap (optional)<input aria-label="Spotlight longer-window cap" inputMode="numeric" value={spotlightDraft.frequency?.longer_window_cap || ""} onChange={(event) => updateSpotlightDraft("frequency.longer_window_cap", event.target.value || null)} placeholder="Unavailable until count is set" style={fieldStyle()} /></label>
              <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>Longer window (days)<input aria-label="Spotlight longer frequency window" inputMode="numeric" value={spotlightDraft.frequency?.longer_window_days || ""} onChange={(event) => updateSpotlightDraft("frequency.longer_window_days", Number(event.target.value || 0))} style={fieldStyle()} /></label>
              <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>Overall paid exposure limit<input aria-label="Spotlight overall paid exposure limit" inputMode="numeric" value={spotlightDraft.overall_paid_exposure_limit || ""} onChange={(event) => updateSpotlightDraft("overall_paid_exposure_limit", event.target.value || null)} placeholder="Optional" style={fieldStyle()} /></label>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10 }}>
              <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>Effective date<input aria-label="Spotlight terms effective date" type="date" value={spotlightDraft.effective_date || ""} onChange={(event) => updateSpotlightDraft("effective_date", event.target.value)} style={fieldStyle()} /></label>
              <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>Approval status<select aria-label="Spotlight terms approval status" value={spotlightDraft.approval_status || "draft"} onChange={(event) => updateSpotlightDraft("approval_status", event.target.value)} style={fieldStyle()}>{["draft", "pending_review", "approved", "retired"].map((status) => <option key={status} value={status}>{status}</option>)}</select></label>
            </div>
            <div>
              <div style={{ ...brandSectionLabel(), marginBottom: 8 }}>Band and capacity controls</div>
              <div style={{ display: "grid", gap: 8 }}>
                {(Array.isArray(spotlightDraft.dayparts) ? spotlightDraft.dayparts : []).map((daypart: any, index: number) => (
                  <div key={daypart.code || index} style={{ ...brandSoftCard("#FFFFFF"), display: "grid", gap: 8 }}>
                    <strong style={{ color: gmfnBrand.colors.ink }}>{daypart.label || daypart.code || `Band ${index + 1}`}</strong>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))", gap: 8 }}>
                      <label style={{ display: "grid", gap: 4, color: gmfnBrand.colors.inkSoft, fontWeight: 800 }}>Band<select aria-label={`${daypart.code} band`} value={daypart.band || "standard"} onChange={(event) => updateSpotlightDraft(`dayparts.${index}.band`, event.target.value)} style={fieldStyle()}>{["off_peak", "standard", "peak"].map((band) => <option key={band} value={band}>{band}</option>)}</select></label>
                      <label style={{ display: "grid", gap: 4, color: gmfnBrand.colors.inkSoft, fontWeight: 800 }}>Start<input aria-label={`${daypart.code} start time`} value={daypart.start || ""} onChange={(event) => updateSpotlightDraft(`dayparts.${index}.start`, event.target.value)} style={fieldStyle()} /></label>
                      <label style={{ display: "grid", gap: 4, color: gmfnBrand.colors.inkSoft, fontWeight: 800 }}>End<input aria-label={`${daypart.code} end time`} value={daypart.end || ""} onChange={(event) => updateSpotlightDraft(`dayparts.${index}.end`, event.target.value)} style={fieldStyle()} /></label>
                      <label style={{ display: "grid", gap: 4, color: gmfnBrand.colors.inkSoft, fontWeight: 800 }}>Slot price (PC)<input aria-label={`${daypart.code} slot price`} inputMode="decimal" value={daypart.credit_cost || ""} onChange={(event) => updateSpotlightDraft(`dayparts.${index}.credit_cost`, event.target.value)} style={fieldStyle()} /></label>
                      <label style={{ display: "grid", gap: 4, color: gmfnBrand.colors.inkSoft, fontWeight: 800 }}>Opportunities<input aria-label={`${daypart.code} opportunities`} inputMode="numeric" value={daypart.opportunities || ""} onChange={(event) => updateSpotlightDraft(`dayparts.${index}.opportunities`, Number(event.target.value || 0))} style={fieldStyle()} /></label>
                      <label style={{ display: "grid", gap: 4, color: gmfnBrand.colors.inkSoft, fontWeight: 800 }}>Capacity limit<input aria-label={`${daypart.code} capacity limit`} inputMode="numeric" value={daypart.capacity_limit || ""} onChange={(event) => updateSpotlightDraft(`dayparts.${index}.capacity_limit`, Number(event.target.value || 0))} style={fieldStyle()} /></label>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10 }}>
              {(["delivery_cost_per_package", "processing_cost_per_package", "support_cost_per_package", "owner_share_percent"] as const).map((field) => (
                <label key={field} style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>{field.replace(/_/g, " ")}<input aria-label={`Spotlight ${field}`} inputMode="decimal" value={spotlightDraft.cost_parameters?.[field] || ""} onChange={(event) => updateSpotlightDraft(`cost_parameters.${field}`, event.target.value || null)} placeholder="Not set" style={fieldStyle()} /></label>
              ))}
            </div>
            <div style={{ ...brandHelperText(), fontSize: 13 }}>Blank cost and owner-share values remain unknown. They are not treated as zero, and publishing terms does not approve a revenue-share percentage.</div>
            {spotlightPreview ? <div role="status" style={{ ...brandInnerCard("#EFF6FF"), color: "#1D4ED8", display: "grid", gap: 5 }}><strong>Server preview · not published</strong><span>Member rotation: {spotlightPreview.quote_preview?.member_rotation_standard || "—"} PC · External Repost: {spotlightPreview.quote_preview?.external_repost_standard || "—"} PC · {spotlightPreview.quote_preview?.opportunities_per_package || "—"} opportunities · cap {spotlightPreview.quote_preview?.daily_view_cap || "—"}</span></div> : null}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
              <StableButton kind="secondary" busy={busy === "spotlight-preview"} busyLabel="Previewing..." onClick={() => void previewSpotlightTerms()} debugId="pipeline-credit-pricing.preview-spotlight-terms" fullWidth>Preview Spotlight terms</StableButton>
              <StableButton kind="primary" busy={busy === "spotlight-save"} busyLabel="Publishing..." onClick={() => void saveSpotlightTerms()} debugId="pipeline-credit-pricing.publish-spotlight-terms" fullWidth>Publish new terms version</StableButton>
            </div>
          </div>
          <div style={{ marginTop: 14, ...brandSectionLabel() }}>Spotlight terms audit history</div>
          {catalogue?.spotlight_terms_history?.length ? <div style={{ marginTop: 8, display: "grid", gap: 8 }}>{catalogue.spotlight_terms_history.slice(0, 8).map((row: any) => <div key={`${row.id || row.version}`} style={brandSoftCard("#FFFFFF")}><div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", color: gmfnBrand.colors.ink, fontWeight: 900 }}><span>Version {row.version ?? "?"}</span><span>{row.status || "unknown"} · {row.terms?.approval_status || "invalid terms"}</span></div><div style={{ marginTop: 4, ...brandHelperText(), fontSize: 13 }}>{row.created_at || "No timestamp"} · {row.terms?.effective_date || "No effective date"} · {row.terms?.standard_credit_cost || "—"} PC standard · {row.terms?.opportunities_per_package || "—"} opportunities</div></div>)}</div> : <div style={{ marginTop: 8, ...brandHelperText() }}>No Spotlight terms versions are recorded yet; the server defaults remain disabled until a reviewed version is published.</div>}
        </section>

        <section style={brandPageCard()}>
          <div style={brandSectionLabel()}>D · Global service costs</div>
          <h2 style={{ margin: "8px 0 0", color: gmfnBrand.colors.ink }}>Set the service credit price</h2>
          <p style={{ margin: "8px 0 0", ...brandHelperText() }}>
            This is the operator-controlled service price. Pilot records it without charging; Enforced mode debits it. Vault is the first connected lane.
          </p>
          {loading ? <div style={{ marginTop: 16, ...brandHelperText() }}>Loading the operator catalogue...</div> : (
            <div style={{ marginTop: 16, display: "grid", gap: 8 }}>
              {services.map((service) => (
                <StableButton
                  key={service.service_code}
                  kind={selectedCode === service.service_code ? "primary" : "secondary"}
                  onClick={() => setSelectedCode(service.service_code)}
                  debugId={`pipeline-credit-pricing.select-service.${service.service_code}`}
                  style={{ ...brandSoftCard(selectedCode === service.service_code ? "#EEF6FF" : "#FFFFFF"), width: "100%", display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 10, alignItems: "center", textAlign: "left" }}
                >
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: "block", color: gmfnBrand.colors.ink, fontWeight: 900 }}>{service.service_label}</span>
                    <span style={{ display: "block", marginTop: 4, ...brandHelperText(), fontSize: 12.5 }}>{service.service_code} · {service.configured ? `${service.credit_cost} credits / ${service.unit_label}` : "Price vacant"}</span>
                  </span>
                  <span style={statusBadge(Boolean(service.connected))}>{service.connected ? "Connected" : "Not connected"}</span>
                </StableButton>
              ))}
            </div>
          )}
          {selected ? (
            <div style={{ marginTop: 16, ...brandInnerCard("#F8FBFF") }}>
              <div style={brandSectionLabel()}>Selected service</div>
              <h3 style={{ margin: "8px 0 0", color: gmfnBrand.colors.ink }}>{selected.service_label}</h3>
              <div style={{ marginTop: 12, display: "grid", gap: 12 }}>
                <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>
                  {selected.service_code === "vault.preview_hosting" ? "Cost-only Vault tariff" : "Direct Pipeline Credit cost"}
                  {selected.service_code === "vault.preview_hosting" ? (
                    <span style={{ ...brandHelperText(), fontSize: 12.5 }}>
                      Vault calculates PC from prepared preview bytes and the selected retention days. No margin or minimum is applied.
                    </span>
                  ) : (
                    <input aria-label="Direct Pipeline Credit cost" inputMode="decimal" value={creditCost} onChange={(event) => setCreditCost(event.target.value)} placeholder="Example: 12" style={fieldStyle()} />
                  )}
                </label>
                {selected.service_code === "vault.preview_hosting" ? (
                  <>
                    <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>
                      Storage rate · PC / GiB-day
                      <input aria-label="Vault storage rate per GiB-day" inputMode="decimal" value={storageRate} onChange={(event) => setStorageRate(event.target.value)} placeholder="0.02101044" style={fieldStyle()} />
                    </label>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
                      <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>
                        Provider operation cost · PC
                        <input aria-label="Vault provider operation cost" inputMode="decimal" value={providerOperationCost} onChange={(event) => setProviderOperationCost(event.target.value)} placeholder="0.000205" style={fieldStyle()} />
                      </label>
                      <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>
                        GSN hosting allocation · PC
                        <input aria-label="Vault GSN hosting allocation" inputMode="decimal" value={gsnHostingCost} onChange={(event) => setGsnHostingCost(event.target.value)} placeholder="0.00" style={fieldStyle()} />
                      </label>
                    </div>
                    <div style={{ ...brandHelperText(), fontSize: 12.5 }}>
                      Optional rate change: the new rate applies from the selected UTC date and is blended into long retention quotes.
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
                      <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>
                        Future rate effective date
                        <input aria-label="Vault future storage rate effective date" type="date" value={futureRateDate} onChange={(event) => setFutureRateDate(event.target.value)} style={fieldStyle()} />
                      </label>
                      <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>
                        Future storage rate · PC / GiB-day
                        <input aria-label="Vault future storage rate" inputMode="decimal" value={futureStorageRate} onChange={(event) => setFutureStorageRate(event.target.value)} placeholder="0.02591355" style={fieldStyle()} />
                      </label>
                    </div>
                  </>
                ) : null}
                {selected.service_code !== "vault.preview_hosting" ? <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
                  <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>
                    Duration days
                    <input aria-label="Service duration days" inputMode="numeric" value={durationDays} onChange={(event) => setDurationDays(event.target.value)} style={fieldStyle()} />
                  </label>
                  <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>
                    Unit label
                    <input aria-label="Service unit label" value={unitLabel} onChange={(event) => setUnitLabel(event.target.value)} style={fieldStyle()} />
                  </label>
                </div> : null}
                <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>
                  Credit market bucket
                  <input aria-label="Service credit market bucket" value={creditMarket} onChange={(event) => setCreditMarket(event.target.value)} placeholder="global or gb-pilot" style={fieldStyle()} />
                  <span style={{ ...brandHelperText(), fontSize: 12.5 }}>This operator-defined bucket must match the acquisition pack profile that funded the credits. It is not inferred from phone location, IP address, or VPN.</span>
                </label>
                <StableButton kind="primary" busy={busy === "service"} busyLabel="Saving..." onClick={saveServicePrice} debugId="pipeline-credit-pricing.save-service" fullWidth>
                  Save new price version
                </StableButton>
                <div style={{ ...brandHelperText(), fontSize: 12.5 }}>
                  {selected.configured ? `Active version ${selected.version ?? "not reported"}: ${selected.credit_cost} Pipeline Credits per ${selected.unit_label} for ${selected.duration_days} days.` : "This service is vacant. Users cannot receive a spendable quote until an operator saves the first version."}
                </div>
              </div>
            </div>
          ) : null}
        </section>

        <section style={brandPageCard()}>
          <div style={brandSectionLabel()}>D · Country acquisition packs</div>
          <h2 style={{ margin: "8px 0 0", color: gmfnBrand.colors.ink }}>Define how credits may later be acquired</h2>
          <p style={{ margin: "8px 0 0", ...brandHelperText() }}>
            Packs affect how credits may later be acquired, not how a connected service debits credits. For live packs, local cash must be between {pricingRules.minimum_price_percent_of_base || "10.00"}% and {pricingRules.maximum_price_percent_of_base || "100.00"}% of the policy-derived base price. Checkout remains disconnected, so saving a pack does not make payment available.
          </p>
          <div style={{ marginTop: 14, ...brandInnerCard("#F8FBFF"), display: "grid", gap: 12 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
              <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>Profile code<input aria-label="Acquisition pack profile code" value={profileCode} onChange={(event) => setProfileCode(event.target.value)} placeholder="Example: UK_STANDARD" style={fieldStyle()} /></label>
              <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>Profile label<input aria-label="Acquisition pack profile label" value={profileLabel} onChange={(event) => setProfileLabel(event.target.value)} placeholder="Example: Standard profile" style={fieldStyle()} /></label>
            </div>
            <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>Countries, comma-separated<input aria-label="Acquisition pack country codes" value={countryCodes} onChange={(event) => setCountryCodes(event.target.value)} placeholder="GB, NG" style={fieldStyle()} /></label>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
              <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>Currency<input aria-label="Acquisition pack currency" value={packCurrency} onChange={(event) => setPackCurrency(event.target.value)} placeholder="GBP" style={fieldStyle()} /></label>
              <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>Pack code<input aria-label="Acquisition pack code" value={packCode} onChange={(event) => setPackCode(event.target.value)} placeholder="PACK-100" style={fieldStyle()} /></label>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
              <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>Local cash amount<input aria-label="Acquisition pack local cash amount" inputMode="decimal" value={cashAmount} onChange={(event) => setCashAmount(event.target.value)} placeholder="100" style={fieldStyle()} /></label>
              <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>Credit quantity<input aria-label="Acquisition pack credit quantity" inputMode="decimal" value={creditQuantity} onChange={(event) => setCreditQuantity(event.target.value)} placeholder="100" style={fieldStyle()} /></label>
            </div>
            <div style={{ ...brandHelperText(), fontSize: 13 }}>
              {packPricePercent ? `This pack is ${packPricePercent}% of its policy-derived base price.` : "Enter the cash amount and credit quantity to preview the regional price percentage."} The server enforces the 10% floor and 100% ceiling for pilot and enforced packs.
            </div>
            <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>Acquisition pack lifecycle status<select aria-label="Acquisition pack lifecycle status" value={packStatus} onChange={(event) => setPackStatus(event.target.value as AcquisitionLifecycle)} style={fieldStyle()}>{["research", "draft", "shadow", "pilot", "enforced", "suspended", "retired"].map((status) => <option key={status} value={status}>{status}</option>)}</select></label>
            <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>Acquisition pack decision note<textarea aria-label="Acquisition pack decision note" value={packNote} onChange={(event) => setPackNote(event.target.value)} rows={3} placeholder="Record the reason for this pack version." style={{ ...fieldStyle(), resize: "vertical" }} /></label>
            <StableButton kind="primary" busy={busy === "pack"} busyLabel="Saving..." onClick={saveAcquisitionPack} debugId="pipeline-credit-pricing.save-acquisition-pack" fullWidth>
              Save acquisition pack version
            </StableButton>
          </div>
          <div style={{ marginTop: 14, ...brandSectionLabel() }}>Latest pack versions</div>
          {latestPacks.length ? (
            <div style={{ marginTop: 8, display: "grid", gap: 8 }}>{latestPacks.slice(0, 6).map((pack, index) => <div key={`${pack.profile_code || pack.pack_code || "pack"}-${pack.version || index}`} style={brandSoftCard("#FFFFFF")}><div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", color: gmfnBrand.colors.ink, fontWeight: 900 }}><span>{pack.profile_code || pack.pack_code || "Unnamed profile"}</span><span>{normalizeAcquisitionStatus(pack.lifecycle_status)} · v{pack.version ?? "?"}</span></div><div style={{ marginTop: 4, ...brandHelperText(), fontSize: 13 }}>{pack.profile_label || "No profile label"} · {pack.country_codes?.join?.(", ") || "Countries not reported"} · {pack.cash_amount || "—"} {pack.currency || ""} for {pack.credit_quantity || "—"} credits</div></div>)}</div>
          ) : <div style={{ marginTop: 8, ...brandHelperText() }}>No acquisition pack versions have been recorded yet.</div>}
        </section>
      </div>
    </div>
  );
}
