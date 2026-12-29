import React, { useEffect, useState } from "react";
import {
  beginMerchantStripeOnboarding,
  getMerchantStripeReadiness,
  syncMerchantStripeReadiness,
  type MerchantStripeReadiness,
} from "../lib/api";
import { PrimaryButton, SecondaryButton } from "./StableButton";

function statusLabel(readiness: MerchantStripeReadiness | null): string {
  if (!readiness?.configured) return "Not connected";
  if (readiness.eligible) return "Ready for merchant checkout";
  if (readiness.onboarding_status === "suspended") return "Suspended — action required";
  return "Setup in progress";
}

export default function MerchantStripeConnectCard() {
  const [readiness, setReadiness] = useState<MerchantStripeReadiness | null>(null);
  const [busy, setBusy] = useState<"load" | "connect" | "sync" | "">("load");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getMerchantStripeReadiness()
      .then((next) => {
        if (active) setReadiness(next);
      })
      .catch(() => {
        if (active) setError("Stripe readiness could not be loaded. Bank transfer remains available.");
      })
      .finally(() => {
        if (active) setBusy("");
      });
    return () => {
      active = false;
    };
  }, []);

  async function connect() {
    setError("");
    setBusy("connect");
    try {
      const returnUrl = `${window.location.origin}${window.location.pathname}${window.location.search}`;
      const result = await beginMerchantStripeOnboarding({
        country: readiness?.country || "GB",
        return_url: returnUrl,
        refresh_url: returnUrl,
      });
      if (!result.onboarding_url) throw new Error("Stripe did not return an onboarding link.");
      window.location.assign(result.onboarding_url);
    } catch (nextError: any) {
      setError(String(nextError?.message || "Stripe connection could not be started."));
      setBusy("");
    }
  }

  async function refresh() {
    setError("");
    setBusy("sync");
    try {
      setReadiness(await syncMerchantStripeReadiness());
    } catch (nextError: any) {
      setError(String(nextError?.message || "Stripe readiness could not be refreshed."));
    } finally {
      setBusy("");
    }
  }

  const hasAccount = Boolean(readiness?.connected_account_id);
  const actionLabel = hasAccount ? "Resume Stripe setup" : "Connect Stripe once";

  return (
    <section
      data-gsn-merchant-stripe-connect="true"
      style={{
        marginTop: 18,
        padding: 18,
        borderRadius: 22,
        border: "1px solid rgba(214,170,69,0.32)",
        background: "linear-gradient(180deg, #FFFDF7 0%, #F7FAFD 100%)",
        color: "#102A43",
        boxShadow: "0 14px 28px rgba(15,23,42,0.08)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
        <div style={{ display: "grid", gap: 5 }}>
          <strong style={{ fontSize: 18 }}>Merchant checkout connection</strong>
          <span style={{ color: "#52677C", fontSize: 12, lineHeight: 1.45 }}>
            Connect your own Stripe account once. Eligible checkout payments go directly to that merchant account, not to GSN Pipeline Credits.
          </span>
        </div>
        <span
          data-gsn-merchant-stripe-status="true"
          style={{
            flexShrink: 0,
            padding: "6px 9px",
            borderRadius: 999,
            background: readiness?.eligible ? "#E5F7EC" : "#FFF4D6",
            color: readiness?.eligible ? "#17663D" : "#855B00",
            fontSize: 11,
            fontWeight: 900,
          }}
        >
          {statusLabel(readiness)}
        </span>
      </div>
      {readiness?.connected_account_id ? (
        <div style={{ marginTop: 10, color: "#52677C", fontSize: 11, lineHeight: 1.4 }}>
          Account connected: {readiness.connected_account_id}. Charges: {readiness.charges_enabled ? "enabled" : "not enabled"}; payouts: {readiness.payouts_enabled ? "enabled" : "not enabled"}.
        </div>
      ) : null}
      <div style={{ marginTop: 12, display: "flex", flexWrap: "wrap", gap: 8 }}>
        <PrimaryButton
          type="button"
          onClick={() => void connect()}
          disabled={busy !== ""}
          busy={busy === "connect"}
          busyLabel="Opening Stripe"
          stableHeight={44}
          debugId="merchant-stripe-connect.start"
          style={{ borderRadius: 12, fontSize: 12 }}
        >
          {actionLabel}
        </PrimaryButton>
        {hasAccount ? (
          <SecondaryButton
            type="button"
            onClick={() => void refresh()}
            disabled={busy !== ""}
            busy={busy === "sync"}
            busyLabel="Refreshing"
            stableHeight={44}
            debugId="merchant-stripe-connect.refresh"
            style={{ borderRadius: 12, fontSize: 12 }}
          >
            Refresh readiness
          </SecondaryButton>
        ) : null}
      </div>
      {error ? <div role="alert" style={{ marginTop: 10, color: "#9B1C1C", fontSize: 11, lineHeight: 1.4 }}>{error}</div> : null}
      <div style={{ marginTop: 10, color: "#6B7280", fontSize: 10.5, lineHeight: 1.4 }}>
        Stripe confirmation is verified separately from delivery, release and settlement. No payment is activated by this screen while GSN checkout remains disabled.
      </div>
    </section>
  );
}
