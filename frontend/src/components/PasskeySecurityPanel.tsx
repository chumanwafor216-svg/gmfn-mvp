import React, { useEffect, useState } from "react";
import { GsnLegacyIcon } from "./GsnLegacyIcon";
import { PrimaryButton, SecondaryButton, SubtleButton } from "./StableButton";
import { enrollPasskey, getPasskeyAvailability, listPasskeys, removePasskey } from "../lib/api";

type Props = { isCompact?: boolean };

export default function PasskeySecurityPanel({ isCompact = false }: Props) {
  const [passkeys, setPasskeys] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [available, setAvailable] = useState(false);

  async function refresh() {
    try {
      const result = await listPasskeys();
      setPasskeys(Array.isArray(result?.passkeys) ? result.passkeys : []);
    } catch {
      setPasskeys([]);
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      const supported = await getPasskeyAvailability();
      if (!active) return;
      setAvailable(supported);
      if (supported) await refresh();
    })();
    return () => { active = false; };
  }, []);

  if (!available) return null;

  async function addPasskey() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await enrollPasskey();
      await refresh();
      setMessage("Passkey added. Your device will ask for its own screen-lock or security-key consent when you use it.");
    } catch (err: any) {
      setError(String(err?.message || "Passkey could not be added. Verify private recovery first, then try again."));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: number) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await removePasskey(id);
      await refresh();
      setMessage("Passkey removed from this GSN account.");
    } catch (err: any) {
      setError(String(err?.message || "Passkey could not be removed."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      data-identity-integrity-secondary-section="passkeys"
      style={{
        marginTop: 14,
        borderRadius: 22,
        border: "1px solid rgba(37,78,119,0.14)",
        background: "linear-gradient(180deg, #FFFFFF 0%, #F6FAFF 100%)",
        padding: isCompact ? 14 : 18,
        boxShadow: "0 14px 30px rgba(8,18,34,0.07)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ width: 42, height: 42, borderRadius: 14, display: "grid", placeItems: "center", background: "#EAF2FF", color: "#123A63" }}>
            <GsnLegacyIcon name="shield" size={28} />
          </span>
          <div>
            <div style={{ color: "#0B1F33", fontWeight: 950, fontSize: 17 }}>Passkeys</div>
            <div style={{ color: "#526579", fontSize: 13, lineHeight: 1.4 }}>Use your device security instead of typing a password.</div>
          </div>
        </div>
        <SubtleButton type="button" onClick={() => setOpen((value) => !value)} stableHeight={46} debugId="identity-integrity.toggle-passkeys">
          {open ? "Hide" : "Manage"}
        </SubtleButton>
      </div>

      {open ? (
        <div style={{ marginTop: 14, display: "grid", gap: 12 }}>
          <div style={{ color: "#526579", fontSize: 13, lineHeight: 1.5 }}>
            GSN stores only the public credential and counter. It never receives your fingerprint, face data, or device secret. Verify private recovery recently before adding or removing a passkey.
          </div>
          {error ? <div style={{ borderRadius: 14, padding: 12, background: "#FFF1F2", color: "#9F1239", fontWeight: 750, fontSize: 13 }}>{error}</div> : null}
          {message ? <div style={{ borderRadius: 14, padding: 12, background: "#ECFDF5", color: "#166534", fontWeight: 750, fontSize: 13 }}>{message}</div> : null}
          {passkeys.length ? (
            <div style={{ display: "grid", gap: 8 }}>
              {passkeys.map((passkey) => (
                <div key={passkey.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, border: "1px solid rgba(37,78,119,0.12)", borderRadius: 14, padding: 12, background: "#FFFFFF" }}>
                  <div>
                    <div style={{ color: "#0B1F33", fontWeight: 850 }}>{passkey.label || "Passkey"}</div>
                    <div style={{ color: "#64748B", fontSize: 11, marginTop: 3 }}>Added {passkey.created_at ? new Date(passkey.created_at).toLocaleString() : "recently"}</div>
                  </div>
                  <SecondaryButton type="button" disabled={busy} onClick={() => remove(Number(passkey.id))} stableHeight={42} debugId={`identity-integrity.passkey.remove.${passkey.id}`}>
                    Remove
                  </SecondaryButton>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ color: "#64748B", fontSize: 13 }}>No passkey is registered on this account yet.</div>
          )}
          <PrimaryButton type="button" busy={busy} busyLabel="Waiting for device..." onClick={addPasskey} stableHeight={52} fullWidth={isCompact} debugId="identity-integrity.passkey.add">
            <GsnLegacyIcon name="shield" size={28} />
            Add a passkey
          </PrimaryButton>
        </div>
      ) : null}
    </section>
  );
}
