import React, { useEffect, useMemo, useState } from "react";
import {
  getPwaInstallEnvironment,
  hasNativeInstallPrompt,
  isGsnStandaloneDisplay,
  promptGsnInstall,
  subscribePwaInstall,
  wasInstalledThisSession,
  type PwaInstallEnvironment,
} from "../lib/pwaInstall";
import {
  GSN_FULL_ORIGIN,
  isGsnLiteHost,
  liteShopUrl,
  liteCurrentLocationUrl,
  rememberLiteInstallTarget,
} from "../lib/gsnLite";

type Props = {
  gmfnId?: string | null;
  shopName?: string | null;
  compact?: boolean;
};

function installState() {
  return isGsnStandaloneDisplay() || wasInstalledThisSession();
}

function guideText(environment: PwaInstallEnvironment): string[] {
  if (environment.inAppBrowser) {
    return [
      "Open this same diary in Safari or Chrome from the app menu.",
      environment.platform === "ios"
        ? "In Safari, tap Share, Add to Home Screen, then Add."
        : "In Chrome, open the menu and choose Install app or Add to Home screen.",
    ];
  }
  if (environment.platform === "ios") {
    return ["Open this diary in Safari.", "Tap Share, Add to Home Screen, then Add."];
  }
  return [
    "Open the browser menu or install icon.",
    "Choose Install GSN Lite or Add to Home screen, then confirm this website address.",
  ];
}

export default function GsnLiteInstallPrompt({ gmfnId, shopName, compact = false }: Props) {
  const environment = useMemo(() => getPwaInstallEnvironment(), []);
  const [installed, setInstalled] = useState(installState);
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("");
  const inLite = isGsnLiteHost();
  const displayName = String(shopName || "this shop").trim() || "this shop";

  useEffect(() => subscribePwaInstall(() => setInstalled(installState())), []);

  if (installed) return null;

  function beginInstall() {
    const value = String(gmfnId || "").trim();
    if (!inLite) {
      const currentLocation = liteCurrentLocationUrl();
      window.location.assign(currentLocation || `${liteShopUrl(value)}${window.location.search}${window.location.hash}`);
      return;
    }

    if (hasNativeInstallPrompt()) {
      void promptGsnInstall().then((choice) => {
        if (choice?.outcome === "accepted") {
          rememberLiteInstallTarget();
          setStatus("GSN Lite is ready on your home screen.");
          setInstalled(true);
        } else if (choice?.outcome === "dismissed") {
          setStatus("No change was made. You can install GSN Lite later.");
        }
      });
      return;
    }
    setOpen(true);
  }

  function confirmManualInstall() {
    rememberLiteInstallTarget();
    setOpen(false);
    setStatus("GSN Lite launch target saved for this installed app.");
  }

  return (
    <>
      <div
        data-gsn-lite-install-prompt="true"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          padding: compact ? "10px 12px" : "12px 14px",
          borderRadius: 18,
          border: "1px solid rgba(26,129,207,.22)",
          background: "linear-gradient(135deg,#F7FBFF,#EAF4FF)",
          color: "#0A2C4E",
          boxShadow: "0 10px 24px rgba(7,62,111,.10)",
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 950, fontSize: compact ? 13 : 15 }}>GSN Lite</div>
          <div style={{ marginTop: 2, fontSize: compact ? 11 : 12, color: "#3A5B76" }}>
            Your shops, always within reach.
          </div>
          {status ? (
            <div role="status" style={{ marginTop: 5, fontSize: 11, fontWeight: 800, color: "#166534" }}>
              {status}
            </div>
          ) : null}
        </div>
        <button
          type="button"
          data-gsn-lite-install="true"
          onClick={beginInstall}
          style={{
            flexShrink: 0,
            minHeight: 40,
            border: 0,
            borderRadius: 999,
            padding: "8px 14px",
            background: "linear-gradient(135deg,#1379CF,#0E55A0)",
            color: "#FFF",
            font: "inherit",
            fontSize: 12,
            fontWeight: 950,
            cursor: "pointer",
          }}
        >
          Install GSN Lite
        </button>
      </div>
      <a
        href={`${GSN_FULL_ORIGIN}/welcome`}
        data-gsn-lite-full-link="true"
        style={{ display: "inline-block", marginTop: 7, color: "#2B6DA8", fontSize: 11, fontWeight: 800 }}
      >
        Join full GSN
      </a>
      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install GSN Lite"
          onMouseDown={(event) => event.target === event.currentTarget && setOpen(false)}
          style={{ position: "fixed", inset: 0, zIndex: 10000, display: "grid", placeItems: "center", padding: 16, background: "rgba(2,12,22,.7)" }}
        >
          <div style={{ width: "min(100%, 420px)", borderRadius: 22, padding: 20, background: "#FFF", color: "#0A2C4E", boxShadow: "0 24px 60px rgba(0,0,0,.3)" }}>
            <h2 style={{ margin: 0, fontSize: 20 }}>Install GSN Lite</h2>
            <p style={{ margin: "8px 0 14px", color: "#47657D", fontSize: 13 }}>
              This keeps {displayName} as the first diary only after you confirm installation. Other shared links still open their own diary and do not replace it.
            </p>
            <ol style={{ margin: 0, paddingLeft: 20, color: "#214661", fontSize: 13, lineHeight: 1.6 }}>
              {guideText(environment).map((step) => <li key={step}>{step}</li>)}
            </ol>
            <button type="button" onClick={confirmManualInstall} style={{ marginTop: 18, width: "100%", minHeight: 44, borderRadius: 999, border: "1px solid #C9D9E8", background: "#F5FAFF", color: "#123E61", font: "inherit", fontWeight: 900, cursor: "pointer" }}>
              I installed GSN Lite
            </button>
            <button type="button" onClick={() => setOpen(false)} style={{ marginTop: 8, width: "100%", minHeight: 40, border: 0, background: "transparent", color: "#47657D", font: "inherit", fontWeight: 800, cursor: "pointer" }}>
              Not now
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
