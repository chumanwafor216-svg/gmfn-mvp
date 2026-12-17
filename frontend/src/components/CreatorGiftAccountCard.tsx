import React, { useEffect, useState } from "react";
import { getMyDigitalGiftAccount, reconcileMyDigitalGiftAccount, type DigitalGiftAccount } from "../lib/api";
import { StableButton } from "./StableButton";

const EMBLEM_SYMBOLS: Record<string, string> = { rose: "ðŸŒ¹", goat: "ðŸ", diamond: "ðŸ’Ž" };

export default function CreatorGiftAccountCard() {
  const [account, setAccount] = useState<DigitalGiftAccount | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function load() {
    try {
      const result = await getMyDigitalGiftAccount();
      setAccount(result.account);
    } catch (error: any) {
      setNotice(error?.message || "Gift Account is not available right now.");
    }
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
      <div style={{ fontWeight: 950, fontSize: 17 }}>Creator Gift Account</div>
      <div style={{ color: "#5F7287", fontSize: 13, marginTop: 4 }}>
        Practice appreciation received through eligible Vault content.
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
        {(account?.gifts || []).map((gift) => (
          <span key={gift.emblem_code} style={{ fontSize: 14, fontWeight: 900 }}>
            {EMBLEM_SYMBOLS[gift.emblem_code] || "âœ¨"} {gift.quantity}
          </span>
        ))}
        {!account?.gifts?.length ? <span style={{ color: "#5F7287", fontSize: 13 }}>No gifts recorded yet.</span> : null}
      </div>
      <div style={{ marginTop: 10, display: "grid", gap: 4, fontSize: 13, color: "#24415C" }}>
        <div>Total gifts: {account?.total_gifts ?? 0}</div>
        <div>Recorded practice value: {account?.reconciled_value ?? "0.00"} PC</div>
        <div>Status: {account?.reconciliation_status || "empty"}</div>
      </div>
      {account?.history?.length ? (
        <details style={{ marginTop: 12 }}>
          <summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 900 }}>Session and content history</summary>
          <div style={{ marginTop: 8, display: "grid", gap: 6 }}>
            {account.history.slice(-8).reverse().map((item, index) => (
              <div key={`${item.created_at || "gift"}-${index}`} style={{ fontSize: 12, color: "#51657A" }}>
                {EMBLEM_SYMBOLS[item.emblem_code] || "âœ¨"} {item.quantity} Â· {item.context_id || "Vault content"} Â· {item.reconciliation_status}
              </div>
            ))}
          </div>
        </details>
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
    </section>
  );
}

