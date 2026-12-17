import React, { useEffect, useMemo, useState } from "react";
import { StableButton } from "./StableButton";
import {
  getDigitalAppreciationCatalogue,
  getDigitalPracticeBalance,
  recordDigitalVaultReaction,
  sendDigitalVaultAppreciationGift,
  type DigitalAppreciationCatalogue,
} from "../lib/api";
import { getAccessToken } from "../lib/authSession";

type VaultAppreciationPanelProps = {
  vaultAccessToken: string;
  creatorName: string;
  returnPath: string;
};

const EMBLEM_SYMBOLS: Record<string, string> = {
  rose: "ðŸŒ¹",
  goat: "ðŸ",
  diamond: "ðŸ’Ž",
};

function requestKey(prefix: string, code: string): string {
  const random = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `vault-appreciation-${prefix}-${code}-${random}`.slice(0, 150);
}

export default function VaultAppreciationPanel({
  vaultAccessToken,
  creatorName,
  returnPath,
}: VaultAppreciationPanelProps) {
  const [open, setOpen] = useState(false);
  const [catalogue, setCatalogue] = useState<DigitalAppreciationCatalogue | null>(null);
  const [practiceBalance, setPracticeBalance] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!open || catalogue) return;
    let alive = true;
    void getDigitalAppreciationCatalogue()
      .then((result) => {
        if (alive) setCatalogue(result);
      })
      .catch(() => {
        if (alive) setNotice("Appreciation is temporarily unavailable.");
      });
    if (getAccessToken()) {
      void getDigitalPracticeBalance()
        .then((result) => {
          if (alive) setPracticeBalance(result.balance);
        })
        .catch(() => {
          if (alive) setPracticeBalance(null);
        });
    }
    return () => {
      alive = false;
    };
  }, [catalogue, open]);

  const emblems = useMemo(
    () => (catalogue?.practice_enabled ? catalogue.emblems : []),
    [catalogue]
  );

  async function sendReaction(code: string) {
    if (!getAccessToken()) {
      window.location.assign(`/login?next=${encodeURIComponent(returnPath)}`);
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      await recordDigitalVaultReaction({
        vault_access_token: vaultAccessToken,
        reaction_code: code,
        idempotency_key: requestKey("reaction", code),
      });
      setNotice("Free appreciation sent.");
    } catch (error: any) {
      setNotice(error?.message || "The free reaction could not be recorded.");
    } finally {
      setBusy(false);
    }
  }

  async function sendGift(code: string) {
    if (!getAccessToken()) {
      window.location.assign(`/login?next=${encodeURIComponent(returnPath)}`);
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const result = await sendDigitalVaultAppreciationGift({
        vault_access_token: vaultAccessToken,
        emblem_code: code,
        idempotency_key: requestKey("gift", code),
      });
      setPracticeBalance(result?.gift?.practice_balance ?? practiceBalance);
      setNotice(`${EMBLEM_SYMBOLS[code] || "âœ¨"} sent to ${creatorName}.`);
    } catch (error: any) {
      setNotice(error?.message || "The appreciation could not be recorded.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-label="Vault appreciation"
      style={{
        marginTop: 14,
        borderRadius: 18,
        padding: 14,
        background: "linear-gradient(180deg, #F8FBFF 0%, #EEF5FC 100%)",
        border: "1px solid rgba(11,31,51,0.10)",
        color: "#0B1F33",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontWeight: 950, fontSize: 15 }}>Appreciate {creatorName}</div>
          <div style={{ color: "#5F7287", fontSize: 12, marginTop: 3 }}>Free reactions and practice emblems</div>
        </div>
        <StableButton
          kind="secondary"
          stableHeight={42}
          debugId="vault.show-appreciation"
          onClick={() => {
            setOpen((value) => !value);
            setNotice("");
          }}
        >
          {open ? "Close" : "Show appreciation"}
        </StableButton>
      </div>

      {open ? (
        <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
          <div style={{ fontSize: 12, color: "#51657A" }}>
            The creator is identified from this protected Vault link. Practice credits are synthetic and cannot settle or debit purchased credits.
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {[
              ["ðŸ‘", "Applause", "applause"],
              ["â¤ï¸", "Heart", "heart"],
            ].map(([symbol, label, code]) => (
              <StableButton
                key={code}
                kind="secondary"
                stableHeight={40}
                busy={busy}
                debugId={`vault.free-reaction.${code}`}
                onClick={() => void sendReaction(code)}
              >
                {symbol} {label} Â· free
              </StableButton>
            ))}
          </div>
          {practiceBalance !== null ? (
            <div style={{ fontSize: 12, fontWeight: 850, color: "#24415C" }}>Practice balance: {practiceBalance} PC</div>
          ) : null}
          {catalogue && !catalogue.practice_enabled ? (
            <div style={{ fontSize: 13, color: "#51657A" }}>Practice appreciation is not enabled for this environment.</div>
          ) : null}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8 }}>
            {emblems.map((emblem) => (
              <StableButton
                key={emblem.code}
                kind="secondary"
                fullWidth
                stableHeight={60}
                busy={busy}
                debugId={`vault.premium-emblem.${emblem.code}`}
                onClick={() => void sendGift(emblem.code)}
                style={{ flexDirection: "column", gap: 2, padding: "5px 8px" }}
              >
                <span style={{ fontSize: 22 }} aria-hidden="true">{EMBLEM_SYMBOLS[emblem.code] || "âœ¨"}</span>
                <span style={{ fontSize: 11 }}>{emblem.label} Â· {emblem.credit_price} PC</span>
              </StableButton>
            ))}
          </div>
          {notice ? <div role="status" style={{ fontSize: 13, fontWeight: 800, color: "#24415C" }}>{notice}</div> : null}
        </div>
      ) : null}
    </section>
  );
}

