import React, { useEffect, useState } from "react";
import {
  getDigitalAppreciationCatalogue,
  getMyDigitalGiftAccount,
  reconcileMyDigitalGiftAccount,
  type DigitalAppreciationCatalogue,
  type DigitalGiftAccount,
} from "../lib/api";
import { StableButton } from "./StableButton";
import { DIGITAL_APPRECIATION_SYMBOLS } from "../lib/digitalAppreciationVisuals";

const EMBLEM_SYMBOLS = DIGITAL_APPRECIATION_SYMBOLS;

export default function CreatorGiftAccountCard() {
  const [account, setAccount] = useState<DigitalGiftAccount | null>(null);
  const [catalogue, setCatalogue] = useState<DigitalAppreciationCatalogue | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [open, setOpen] = useState(false);

  async function load() {
    setLoading(true);
    setNotice("");
    const [accountResult, catalogueResult] = await Promise.allSettled([
      getMyDigitalGiftAccount(),
      getDigitalAppreciationCatalogue(),
    ]);
    if (accountResult.status === "fulfilled") {
      setAccount(accountResult.value.account);
    } else {
      setNotice("Gift Account is not available right now. Please try again.");
    }
    if (catalogueResult.status === "fulfilled") {
      setCatalogue(catalogueResult.value);
    } else {
      setCatalogue(null);
      if (accountResult.status === "fulfilled") {
        setNotice("Gift catalogue is temporarily unavailable; your account remains available.");
      }
    }
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, []);

  async function reconcile() {
    setBusy(true);
    setNotice("");
    try {
      await reconcileMyDigitalGiftAccount();
      await load();
      setNotice("Practice gifts reconciled. No cash settlement is enabled.");
    } catch (error: any) {
      setNotice(error?.message || "Gift reconciliation could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      id="vault-creator-gifts"
      aria-label="Creator Gift Account"
      style={{
        marginTop: 16,
        borderRadius: 18,
        padding: 16,
        background: "linear-gradient(180deg, #F8FBFF 0%, #EEF5FC 100%)",
        border: "1px solid rgba(11,31,51,0.10)",
        color: "#0B1F33",
      }}
    >
      <StableButton
        kind="soft"
        stableHeight={44}
        debugId="vault.creator-gift-account.toggle"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        style={{ width: "100%", justifyContent: "space-between", padding: 0, color: "#0B1F33", fontWeight: 950, fontSize: 17 }}
      >
        Creator Gifts <span style={{ color: "#5F7287", fontSize: 12, fontWeight: 800 }}>· practice appreciation</span>
        <span aria-hidden="true">{open ? "−" : "+"}</span>
      </StableButton>
      {open ? <>
      <div style={{ marginTop: 10, color: "#5F7287", fontSize: 13 }}>
        Open to review the approved practice catalogue and gift history. No cash settlement is enabled.
      </div>
      <div
        aria-label="Available appreciation emblems"
        style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8, marginTop: 12 }}
      >
        {(catalogue?.emblems || []).map((emblem) => (
          <div
            key={emblem.code}
            style={{ padding: "10px 8px", borderRadius: 14, background: "#FFFFFF", border: "1px solid rgba(11,31,51,0.10)", textAlign: "center" }}
          >
            <div aria-hidden="true" style={{ fontSize: 25 }}>{EMBLEM_SYMBOLS[emblem.code] || "✨"}</div>
            <div style={{ marginTop: 3, fontWeight: 900, fontSize: 12 }}>{emblem.label}</div>
            <div style={{ marginTop: 2, color: "#5F7287", fontSize: 11 }}>{emblem.credit_price} PC · practice</div>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
        {(account?.gifts || []).map((gift) => (
          <span key={gift.emblem_code} style={{ fontSize: 14, fontWeight: 900 }}>
            {EMBLEM_SYMBOLS[gift.emblem_code] || "✨"} {gift.quantity}
          </span>
        ))}
        {loading ? <span style={{ color: "#5F7287", fontSize: 13 }}>Loading account…</span> : null}
        {!loading && !account?.gifts?.length ? <span style={{ color: "#5F7287", fontSize: 13 }}>No gifts recorded yet.</span> : null}
      </div>
      <div style={{ marginTop: 10, display: "grid", gap: 4, fontSize: 13, color: "#24415C" }}>
        <div>Total gifts: {account?.total_gifts ?? 0}</div>
        <div>Recorded practice value: {account?.reconciled_value ?? "0.00"} PC</div>
        <div>Status: {account?.reconciliation_status || "empty"}</div>
      </div>
      {account?.history?.length ? (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 13, fontWeight: 900 }}>Gift history</div>
          <div style={{ marginTop: 8, display: "grid", gap: 6 }}>
            {account.history.slice(-8).reverse().map((item, index) => (
              <div key={`${item.created_at || "gift"}-${index}`} style={{ fontSize: 12, color: "#51657A" }}>
                {EMBLEM_SYMBOLS[item.emblem_code] || "✨"} {item.quantity} · {item.context_id || "Vault lesson"} · {item.reconciliation_status}
              </div>
            ))}
          </div>
        </div>
      ) : null}
      <StableButton
        kind="secondary"
        stableHeight={42}
        busy={busy}
        busyLabel="Reconciling..."
        debugId="vault.creator-gift-account.reconcile"
        style={{ marginTop: 12 }}
        onClick={() => void reconcile()}
      >
        Reconcile practice gifts
      </StableButton>
      {notice ? <div role="status" style={{ marginTop: 10, fontSize: 13, fontWeight: 800, color: "#24415C" }}>{notice}</div> : null}
      </> : null}
    </section>
  );
}
