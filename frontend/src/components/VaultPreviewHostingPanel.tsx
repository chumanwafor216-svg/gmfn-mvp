import { useEffect, useState } from "react";

import {
  completeVaultPreviewUpload,
  createVaultPreviewQuote,
  createVaultPreviewRenewalQuote,
  prepareVaultPreviewFile,
  renewVaultPreview,
  spendVaultPreviewQuote,
  uploadVaultPreviewToPermit,
  type VaultPreviewLease,
  type VaultPreviewQuote,
} from "../lib/api";
import { prepareSpotlightVideoFile } from "../lib/spotlightMediaPrep";
import { PrimaryButton, SecondaryButton } from "./StableButton";

type NoticeTone = "success" | "error" | "info";

export type VaultPreviewRetentionDays = 1 | 7 | 14 | 30 | 365;

type Props = {
  productId: number;
  blockId?: number | null;
  productName?: string | null;
  compact?: boolean;
  disabled?: boolean;
  sourceFile?: File | null;
  autoQuote?: boolean;
  retentionDays?: VaultPreviewRetentionDays;
  onRetentionDaysChange?: (days: VaultPreviewRetentionDays) => void;
  autoRenewEnabled?: boolean;
  onAutoRenewEnabledChange?: (enabled: boolean) => void;
  onNotice?: (tone: NoticeTone, text: string) => void;
  onPublished?: (lease: VaultPreviewLease) => void | Promise<void>;
};

const RETENTION_OPTIONS = [
  { days: 1, label: "1 day" },
  { days: 7, label: "1 week" },
  { days: 14, label: "2 weeks" },
  { days: 30, label: "1 month" },
  { days: 365, label: "1 year" },
] as const;

const PREVIEW_DURATION_OPTIONS = [
  { seconds: 60, label: "1 minute" },
  { seconds: 90, label: "1.5 minutes" },
  { seconds: 120, label: "2 minutes" },
  { seconds: 180, label: "3 minutes (maximum)" },
] as const;

const PREVIEW_MAX_SOURCE_BYTES = 200 * 1024 * 1024;
const PREVIEW_MAX_SOURCE_SECONDS = 10 * 60;
const PREVIEW_MAX_OUTPUT_BYTES = 100 * 1024 * 1024;

function idempotencyKey(prefix: string): string {
  const random = typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);
  return `${prefix}-${Date.now()}-${random}`;
}

function formatExpiry(value?: string | null): string {
  if (!value) return "not set";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function formatPreviewDuration(seconds?: number | null): string {
  const safeSeconds = Math.max(0, Math.round(Number(seconds || 0)));
  if (!safeSeconds) return "not verified yet";
  const minutes = Math.floor(safeSeconds / 60);
  const remainder = safeSeconds % 60;
  return remainder ? `${minutes}m ${remainder}s` : `${minutes} minutes`;
}

export default function VaultPreviewHostingPanel({
  productId,
  blockId,
  productName,
  compact = false,
  disabled = false,
  sourceFile = null,
  autoQuote = false,
  retentionDays: controlledRetentionDays,
  onRetentionDaysChange,
  autoRenewEnabled: controlledAutoRenewEnabled,
  onAutoRenewEnabledChange,
  onNotice,
  onPublished,
}: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [preparedFile, setPreparedFile] = useState<File | null>(null);
  const [previewDurationSeconds, setPreviewDurationSeconds] = useState<60 | 90 | 120 | 180>(180);
  const [uncontrolledRetentionDays, setUncontrolledRetentionDays] = useState<VaultPreviewRetentionDays>(7);
  const [uncontrolledAutoRenewEnabled, setUncontrolledAutoRenewEnabled] = useState(false);
  const retentionDays = controlledRetentionDays ?? uncontrolledRetentionDays;
  const autoRenewEnabled = controlledAutoRenewEnabled ?? uncontrolledAutoRenewEnabled;
  const [quote, setQuote] = useState<VaultPreviewQuote | null>(null);
  const [validatedDurationSeconds, setValidatedDurationSeconds] = useState<number | null>(null);
  const [lease, setLease] = useState<VaultPreviewLease | null>(null);
  const [renewalQuote, setRenewalQuote] = useState<VaultPreviewQuote | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!sourceFile) return;
    setFile(sourceFile);
    setPreparedFile(null);
    setQuote(null);
    setValidatedDurationSeconds(null);
    setLease(null);
    setRenewalQuote(null);
    setMessage("The lesson video is ready. Choose the free preview length and hosting duration below.");
  }, [sourceFile]);

  useEffect(() => {
    if (!autoQuote || !file || quote || busy) return;
    void requestQuote();
  }, [autoQuote, file, previewDurationSeconds, retentionDays, autoRenewEnabled]);

  function report(tone: NoticeTone, text: string) {
    setMessage(text);
    onNotice?.(tone, text);
  }

  async function preparePreview(): Promise<File | null> {
    if (!file) {
      report("error", "Choose the preview video first.");
      return null;
    }
    const prepared = await prepareSpotlightVideoFile(file, {
      maxBytes: PREVIEW_MAX_OUTPUT_BYTES,
      maxSourceBytes: PREVIEW_MAX_SOURCE_BYTES,
      maxDurationSeconds: previewDurationSeconds,
      maxSourceDurationSeconds: PREVIEW_MAX_SOURCE_SECONDS,
    });
    if (prepared.requiresServerPreparation) {
      const serverPrepared = await prepareVaultPreviewFile({ file });
      setPreparedFile(serverPrepared);
      return serverPrepared;
    }
    setPreparedFile(prepared.file);
    return prepared.file;
  }

  async function requestQuote() {
    if (!file) {
      report("error", "Choose the preview video first.");
      return;
    }
    setBusy(true);
    try {
      const previewFile = await preparePreview();
      if (!previewFile) return;
      const response = await createVaultPreviewQuote({
        product_id: productId,
        block_id: blockId,
        retention_days: retentionDays,
        auto_renew_enabled: autoRenewEnabled,
        idempotency_key: idempotencyKey("vault-preview-quote"),
        file: previewFile,
      });
      setQuote(response.quote);
      setValidatedDurationSeconds(
        Number(response.validation?.duration_seconds) > 0
          ? Number(response.validation.duration_seconds)
          : previewDurationSeconds,
      );
      report(
        "info",
        `The preview passed validation. Review ${response.quote.total_credit_cost} Pipeline Credits before payment.`,
      );
    } catch (error: any) {
      report("error", error?.message || "The preview could not be validated before payment.");
    } finally {
      setBusy(false);
    }
  }

  async function publishPreview() {
    const previewFile = preparedFile || file;
    if (!quote || !previewFile) {
      report("error", "Request the exact preview quote first.");
      return;
    }
    if (!quote.has_sufficient_balance) {
      report("info", "You need more PC. Add credits, then return to finish this preview.");
      if (typeof window !== "undefined") window.location.href = "/app/finance?lane=pipeline-credits";
      return;
    }
    setBusy(true);
    try {
      const spent = await spendVaultPreviewQuote({
        quote_key: quote.quote_key,
        idempotency_key: idempotencyKey("vault-preview-spend"),
      });
      const permit = spent.spend.result;
      if (!permit.upload_url || !permit.lease_id) {
        throw new Error("GSN did not return a valid preview upload permit.");
      }
      await uploadVaultPreviewToPermit({
        upload_url: permit.upload_url,
        file: previewFile,
        content_type: previewFile.type,
      });
      const completed = await completeVaultPreviewUpload(permit.lease_id);
      setLease(completed.lease);
      setQuote(null);
      report("success", `Preview published until ${formatExpiry(completed.lease.expires_at)}.`);
      await onPublished?.(completed.lease);
    } catch (error: any) {
      report("error", error?.message || "The preview could not be published. Any failed verification is reconciled automatically.");
    } finally {
      setBusy(false);
    }
  }

  async function requestRenewalQuote() {
    if (!lease) return;
    setBusy(true);
    try {
      const response = await createVaultPreviewRenewalQuote({
        lease_id: lease.lease_id,
        idempotency_key: idempotencyKey("vault-preview-renewal-quote"),
      });
      setRenewalQuote(response.quote);
      report("info", `Review ${response.quote.total_credit_cost} Pipeline Credits before renewing this preview.`);
    } catch (error: any) {
      report("error", error?.message || "The renewal quote could not be created.");
    } finally {
      setBusy(false);
    }
  }

  async function renewPreview() {
    if (!lease || !renewalQuote) return;
    if (!renewalQuote.has_sufficient_balance) {
      report("info", "You need more PC for renewal. Add credits, then return to renew this preview.");
      if (typeof window !== "undefined") window.location.href = "/app/finance?lane=pipeline-credits";
      return;
    }
    setBusy(true);
    try {
      const response = await renewVaultPreview({
        lease_id: lease.lease_id,
        quote_key: renewalQuote.quote_key,
        idempotency_key: idempotencyKey("vault-preview-renewal-spend"),
      });
      setLease(response.spend.result);
      setRenewalQuote(null);
      report("success", `Preview renewed until ${formatExpiry(response.spend.result.expires_at)}.`);
      onPublished?.(response.spend.result);
    } catch (error: any) {
      report("error", error?.message || "The preview could not be renewed. No automatic renewal was applied.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      data-vault-preview-hosting="true"
      style={{
        marginTop: 14,
        padding: compact ? 12 : 16,
        borderRadius: 18,
        border: "1px solid rgba(23,58,92,0.16)",
        background: "linear-gradient(145deg, #F4F9FF 0%, #FFFFFF 100%)",
        display: "grid",
        gap: 12,
      }}
    >
      <div>
        <div style={{ color: "#0B1F33", fontWeight: 950, fontSize: 17 }}>
          Publish free preview{productName ? ` · ${productName}` : ""}
        </div>
        <div style={{ marginTop: 5, color: "#536B82", fontSize: 13, lineHeight: 1.5 }}>
          Choose the preview length and hosting time. GSN will show the exact PC cost before anything is charged.
        </div>
      </div>
      {!sourceFile ? (
        <label style={{ display: "grid", gap: 6, color: "#0B1F33", fontWeight: 850, fontSize: 13 }}>
          Choose a video (maximum source: 10 minutes)
            <input
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              data-gmfn-action-root="true"
              data-cta-id="vault-preview-hosting.video-file"
            disabled={disabled || busy}
            onChange={(event) => {
              setFile(event.target.files?.[0] || null);
              setPreparedFile(null);
              setQuote(null);
              setValidatedDurationSeconds(null);
              setLease(null);
              setRenewalQuote(null);
              setMessage("");
            }}
          />
          <span style={{ color: "#536B82", fontWeight: 650, lineHeight: 1.4 }}>
            Upload a video that is already saved on your phone or computer.
          </span>
        </label>
      ) : null}
      <label style={{ display: "grid", gap: 6, color: "#0B1F33", fontWeight: 850, fontSize: 13 }}>
        Preview length
        <select
          value={previewDurationSeconds}
          disabled={disabled || busy}
          onChange={(event) => {
            setPreviewDurationSeconds(Number(event.target.value) as 60 | 90 | 120 | 180);
            setPreparedFile(null);
            setQuote(null);
            setValidatedDurationSeconds(null);
            setRenewalQuote(null);
          }}
          style={{ minHeight: 44, borderRadius: 10, border: "1px solid rgba(11,31,51,0.18)", padding: "0 10px" }}
        >
          {PREVIEW_DURATION_OPTIONS.map((option) => (
            <option key={option.seconds} value={option.seconds}>{option.label}</option>
          ))}
        </select>
        <span style={{ color: "#536B82", fontWeight: 650, lineHeight: 1.4 }}>
          Free preview only. Maximum 3 minutes.
        </span>
      </label>
      <div
        data-vault-preview-cost-summary="true"
        style={{
          display: "grid",
          gridTemplateColumns: compact ? "1fr" : "repeat(3, minmax(0, 1fr))",
          gap: 8,
          padding: 12,
          borderRadius: 12,
          background: "#EEF6FF",
          color: "#0B1F33",
          fontSize: 12,
        }}
      >
        <div>
          <div style={{ color: "#536B82", fontWeight: 800 }}>Payable PC</div>
          <strong style={{ display: "block", marginTop: 3, fontSize: 16 }}>
            {quote
              ? `${quote.total_credit_cost} PC`
              : busy && autoQuote
                ? "Calculating..."
                : "Not calculated"}
          </strong>
        </div>
        <div>
          <div style={{ color: "#536B82", fontWeight: 800 }}>Preview duration</div>
          <strong style={{ display: "block", marginTop: 3, fontSize: 16 }}>
            {formatPreviewDuration(
              validatedDurationSeconds || previewDurationSeconds,
            )}
          </strong>
        </div>
        <div>
          <div style={{ color: "#536B82", fontWeight: 800 }}>Hosting duration</div>
          <strong style={{ display: "block", marginTop: 3, fontSize: 16 }}>
            {RETENTION_OPTIONS.find((option) => option.days === retentionDays)?.label}
          </strong>
        </div>
      </div>
      <label style={{ display: "grid", gap: 6, color: "#0B1F33", fontWeight: 850, fontSize: 13 }}>
        Keep preview for
        <select
          value={retentionDays}
          disabled={disabled || busy}
          onChange={(event) => {
            const nextRetentionDays = Number(event.target.value) as VaultPreviewRetentionDays;
            setUncontrolledRetentionDays(nextRetentionDays);
            onRetentionDaysChange?.(nextRetentionDays);
            setQuote(null);
            setRenewalQuote(null);
          }}
          style={{ minHeight: 44, borderRadius: 10, border: "1px solid rgba(11,31,51,0.18)", padding: "0 10px" }}
        >
          {RETENTION_OPTIONS.map((option) => (
            <option key={option.days} value={option.days}>{option.label}</option>
          ))}
        </select>
      </label>
      <label style={{ display: "grid", gap: 6, color: "#0B1F33", fontWeight: 850, fontSize: 13 }}>
        Renewal
        <select
          value={autoRenewEnabled ? "automatic" : "one_time"}
          disabled={disabled || busy}
          onChange={(event) => {
            const nextAutoRenewEnabled = event.target.value === "automatic";
            setUncontrolledAutoRenewEnabled(nextAutoRenewEnabled);
            onAutoRenewEnabledChange?.(nextAutoRenewEnabled);
            setQuote(null);
            setRenewalQuote(null);
          }}
          style={{ minHeight: 44, borderRadius: 10, border: "1px solid rgba(11,31,51,0.18)", padding: "0 10px" }}
        >
          <option value="one_time">One-time hosting</option>
          <option value="automatic">Automatic renewal when the lease expires</option>
        </select>
        <span style={{ color: "#536B82", fontWeight: 650, lineHeight: 1.4 }}>
          Automatic renewal charges the same PC amount when this period ends.
        </span>
      </label>
      {quote ? (
        <div style={{ padding: 12, borderRadius: 12, background: "#FFF8E8", color: "#6B4F16", fontSize: 13, lineHeight: 1.5 }}>
          <strong>{quote.total_credit_cost} PC payable</strong> for a {formatPreviewDuration(validatedDurationSeconds || previewDurationSeconds)} free preview hosted for {RETENTION_OPTIONS.find((option) => option.days === retentionDays)?.label}. Balance after: {quote.resulting_balance} PC.
        </div>
      ) : null}
      {lease ? (
        <div style={{ padding: 12, borderRadius: 12, background: "#EAF8F0", color: "#14532D", fontSize: 13, lineHeight: 1.5 }}>
          ✓ Published. Expires {formatExpiry(lease.expires_at)}. {lease.auto_renew_enabled ? "Auto-renewal is on." : "One-time hosting."}
        </div>
      ) : null}
      {lease ? (
        <SecondaryButton
          type="button"
          debugId="vault-preview-hosting.renew-quote"
          disabled={disabled || busy}
          onClick={() => void requestRenewalQuote()}
          style={{ minHeight: 44, border: "1px solid rgba(20,83,45,0.25)", borderRadius: 12, background: "#FFFFFF", color: "#14532D", fontWeight: 900, cursor: "pointer", opacity: disabled || busy ? 0.55 : 1 }}
        >
          {busy && !renewalQuote ? "Checking renewal..." : "Renew manually"}
        </SecondaryButton>
      ) : null}
      {renewalQuote ? (
        <div style={{ display: "grid", gap: 8 }}>
          <div style={{ padding: 12, borderRadius: 12, background: "#FFF8E8", color: "#6B4F16", fontSize: 13, lineHeight: 1.5 }}>
            Renewal: <strong>{renewalQuote.total_credit_cost} PC</strong>. Balance after: {renewalQuote.resulting_balance} PC.
          </div>
          <SecondaryButton
            type="button"
            debugId="vault-preview-hosting.renew"
            disabled={disabled || busy}
            onClick={() => void renewPreview()}
            style={{ minHeight: 46, border: "1px solid rgba(20,83,45,0.35)", borderRadius: 12, background: renewalQuote.has_sufficient_balance ? "#198754" : "#EEF4FB", color: renewalQuote.has_sufficient_balance ? "#FFFFFF" : "#0B4C9B", fontWeight: 900, cursor: "pointer", opacity: disabled || busy ? 0.55 : 1 }}
          >
            {busy ? "Renewing..." : renewalQuote.has_sufficient_balance ? `Confirm renewal · ${renewalQuote.total_credit_cost} PC` : "Add PC to continue"}
          </SecondaryButton>
        </div>
      ) : null}
      {message ? <div style={{ color: "#536B82", fontSize: 13 }}>{message}</div> : null}
      <PrimaryButton
        type="button"
        debugId="vault-preview-hosting.calculate-cost"
        disabled={disabled || busy || !file}
        onClick={() => void requestQuote()}
        style={{ minHeight: 46, border: 0, borderRadius: 12, background: "#0B5ED7", color: "#FFFFFF", fontWeight: 900, cursor: "pointer", opacity: disabled || busy || !file ? 0.55 : 1 }}
      >
        {busy && !quote ? "Checking video..." : autoQuote && !quote ? "Calculating PC cost..." : "Calculate PC cost"}
      </PrimaryButton>
      {quote ? (
        <SecondaryButton
          type="button"
          debugId="vault-preview-hosting.publish"
          disabled={disabled || busy}
          onClick={() => void publishPreview()}
          style={{ minHeight: 46, border: "1px solid rgba(11,94,215,0.35)", borderRadius: 12, background: quote.has_sufficient_balance ? "#FFFFFF" : "#EEF4FB", color: "#0B4C9B", fontWeight: 900, cursor: "pointer", opacity: disabled || busy ? 0.55 : 1 }}
        >
          {busy ? "Publishing..." : quote.has_sufficient_balance ? `Publish · debit ${quote.total_credit_cost} PC` : "Add PC to continue"}
        </SecondaryButton>
      ) : null}
    </div>
  );
}
