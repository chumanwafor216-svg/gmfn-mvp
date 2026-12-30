import React, { useState } from "react";
import { confirmPasskeyEnrollmentPassword, enrollPasskey } from "../lib/api";
import { PrimaryButton, SecondaryButton } from "./StableButton";

type Props = {
  isCompact?: boolean;
  onDismiss: () => void;
  onComplete: () => void;
};

function errorText(error: any): string {
  return String(error?.message || "Passkey setup could not be completed.");
}

export default function PasskeyEnrollmentCompanion({
  isCompact = false,
  onDismiss,
  onComplete,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function enable() {
    setBusy(true);
    setError("");
    try {
      await enrollPasskey();
      onComplete();
    } catch (err: any) {
      const message = errorText(err);
      if (/reverification|expired|confirm your password/i.test(message)) {
        setConfirmOpen(true);
      } else if (/cancel/i.test(message)) {
        setError("Passkey setup was cancelled. You can continue with your normal GSN sign-in.");
      } else {
        setError("Passkey setup could not be completed. You can continue with your normal GSN sign-in.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function confirmAndEnable() {
    if (!password.trim()) {
      setError("Enter your GSN password to continue.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await confirmPasskeyEnrollmentPassword(password);
      setPassword("");
      await enrollPasskey();
      onComplete();
    } catch (err: any) {
      const message = errorText(err);
      setError(
        /password confirmation did not match/i.test(message)
          ? "That password did not match. Try again or choose Not now."
          : /cancel/i.test(message)
          ? "Passkey setup was cancelled. You can continue with your normal GSN sign-in."
          : "Passkey setup could not be completed. You can continue with your normal GSN sign-in."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-label="Enable passkey"
      aria-modal="true"
      data-gsn-passkey-enrollment-companion="true"
      style={{
        position: "fixed",
        left: isCompact ? 14 : "50%",
        right: isCompact ? 14 : "auto",
        bottom: isCompact ? 14 : 24,
        transform: isCompact ? undefined : "translateX(-50%)",
        width: isCompact ? "auto" : "min(92vw, 460px)",
        zIndex: 1000,
        borderRadius: 24,
        border: "1px solid rgba(243,208,106,0.52)",
        background: "linear-gradient(180deg, #102A43 0%, #071827 100%)",
        color: "#FFFFFF",
        padding: isCompact ? 16 : 20,
        boxShadow: "0 20px 60px rgba(0,0,0,0.34)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
        <div>
          <div style={{ color: "#F3D06A", fontSize: 12, fontWeight: 900, letterSpacing: 1.4, textTransform: "uppercase" }}>
            Make sign-in easier
          </div>
          <div style={{ marginTop: 5, fontSize: 20, lineHeight: 1.15, fontWeight: 950 }}>
            Enable a passkey for this device?
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss passkey suggestion"
          data-gsn-passkey-enrollment-dismiss="true"
          style={{ border: 0, background: "transparent", color: "rgba(255,255,255,0.72)", fontSize: 24, lineHeight: 1, cursor: "pointer" }}
        >
          ×
        </button>
      </div>
      <div style={{ marginTop: 9, color: "rgba(235,243,252,0.82)", fontSize: 13, lineHeight: 1.45 }}>
        Use your device’s own screen lock or security key next time. GSN stores only the public credential; your fingerprint, face data and device secret stay on your device.
      </div>
      {confirmOpen ? (
        <div style={{ marginTop: 13, display: "grid", gap: 9 }}>
          <div style={{ color: "#F3D06A", fontSize: 12, fontWeight: 800 }}>
            Your sign-in is no longer fresh. Confirm your GSN password here to continue.
          </div>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            aria-label="GSN password for passkey setup"
            placeholder="GSN password"
            style={{ width: "100%", boxSizing: "border-box", minHeight: 48, borderRadius: 14, border: "1px solid rgba(255,255,255,0.24)", background: "rgba(255,255,255,0.10)", color: "#FFFFFF", padding: "0 13px", fontSize: 15 }}
          />
        </div>
      ) : null}
      {error ? <div role="alert" style={{ marginTop: 10, color: "#FFD5D5", fontSize: 12, lineHeight: 1.4 }}>{error}</div> : null}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 9, marginTop: 14 }}>
        <PrimaryButton
          type="button"
          busy={busy}
          busyLabel="Waiting for device..."
          stableHeight={48}
          debugId="login.passkey-enrollment.enable"
          onClick={confirmOpen ? confirmAndEnable : enable}
          style={{ background: "linear-gradient(180deg, #F3D06A 0%, #C7972E 100%)", color: "#10253B" }}
        >
          {confirmOpen ? "Confirm and enable" : "Enable passkey"}
        </PrimaryButton>
        <SecondaryButton
          type="button"
          disabled={busy}
          stableHeight={48}
          debugId="login.passkey-enrollment.not-now"
          onClick={onDismiss}
          style={{ borderColor: "rgba(255,255,255,0.30)", color: "#FFFFFF", background: "rgba(255,255,255,0.08)" }}
        >
          Not now
        </SecondaryButton>
      </div>
    </div>
  );
}
