import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PrimaryButton, StableButton, SubtleButton } from "./StableButton";
import {
  getPwaInstallEnvironment,
  hasNativeInstallPrompt,
  isGsnStandaloneDisplay,
  promptGsnInstall,
  subscribePwaInstall,
  wasInstalledThisSession,
  type PwaInstallEnvironment,
} from "../lib/pwaInstall";

type Tone = "dark" | "light";
type Guide = "android" | "iphone";
type Props = {
  tone?: Tone;
  compact?: boolean;
  surface?: string;
  title?: string;
  collapsedLauncher?: boolean;
};

function installState() {
  return {
    installed: isGsnStandaloneDisplay() || wasInstalledThisSession(),
    nativePrompt: hasNativeInstallPrompt(),
  };
}

function stepsFor(guide: Guide, environment: PwaInstallEnvironment): string[] {
  if (environment.inAppBrowser) {
    return guide === "iphone"
      ? [
          "Open this same page in Safari from the menu inside WhatsApp or the app you are using.",
          "In Safari, tap Share.",
          "Tap Add to Home Screen, then tap Add.",
        ]
      : [
          "Open this same page in Chrome or Samsung Internet from the menu inside WhatsApp or the app you are using.",
          "Open the browser menu.",
          "Choose Install app or Add to Home screen, then confirm.",
        ];
  }
  if (guide === "iphone") {
    return [
      "Open this page in Safari.",
      "Tap the Share button.",
      "Tap Add to Home Screen, then tap Add.",
    ];
  }
  if (environment.browser === "samsung") {
    return [
      "Open the Samsung Internet menu.",
      "Tap Add page to, then choose Home screen.",
      "Tap Add to confirm the GSN shortcut.",
    ];
  }
  if (environment.platform === "desktop") {
    return [
      "Look for the install icon in the address bar, or open the browser menu.",
      "Choose Install GSN or Install app.",
      "Confirm only if the browser shows GSN and this website address.",
    ];
  }
  return [
    "Open the Chrome browser menu.",
    "Tap Install app or Add to Home screen.",
    "Confirm only if the browser shows GSN and this website address.",
  ];
}

const modalButton: React.CSSProperties = {
  width: "100%",
  minHeight: 54,
  border: "1px solid rgba(243,208,106,.55)",
  borderRadius: 17,
  background: "linear-gradient(135deg,#0D78C8,#0A4D91 62%,#082F5F)",
  color: "#FFF",
  boxShadow: "0 14px 28px rgba(8,76,139,.25),0 0 16px rgba(47,190,255,.16)",
  padding: "0 16px",
  fontSize: 16,
  fontWeight: 950,
  cursor: "pointer",
};

export default function GsnInstallPrompt({
  tone = "dark",
  compact = false,
  surface = "general",
  title = "Keep GSN nearby",
  collapsedLauncher = false,
}: Props) {
  const environment = useMemo(() => getPwaInstallEnvironment(), []);
  const [state, setState] = useState(installState);
  const [open, setOpen] = useState(false);
  const [guide, setGuide] = useState<Guide>(
    environment.platform === "ios" ? "iphone" : "android"
  );
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => subscribePwaInstall(() => setState(installState())), []);

  useEffect(() => {
    const media = window.matchMedia?.("(display-mode: standalone)");
    const update = () => setState(installState());
    media?.addEventListener?.("change", update);
    return () => media?.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    if (!open) return;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = oldOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (state.installed) return null;

  const nativeReady =
    state.nativePrompt &&
    !environment.inAppBrowser &&
    environment.platform !== "ios";

  async function addToPhone() {
    if (!nativeReady) {
      setStatus(
        environment.inAppBrowser
          ? "This in-app browser cannot install GSN safely. Open the same page in your phone browser, then follow these steps."
          : "Your browser has not offered a direct install button. Follow these steps."
      );
      return;
    }
    setBusy(true);
    setStatus("");
    try {
      const choice = await promptGsnInstall();
      setStatus(
        choice?.outcome === "accepted"
          ? "Your browser accepted the request. Finish any confirmation it shows. This reminder disappears only after the browser confirms installation."
          : "Nothing was installed. You can try again later or use the steps below."
      );
    } catch {
      setStatus(
        "The browser could not open its install prompt. Nothing was changed; use the steps below."
      );
    } finally {
      setBusy(false);
      setState(installState());
    }
  }

  const dark = tone === "dark";
  const launcher: React.CSSProperties = {
    width: "100%",
    minHeight: collapsedLauncher || compact ? 58 : 66,
    borderRadius: collapsedLauncher || compact ? 18 : 22,
    border: dark
      ? "1px solid rgba(243,208,106,.34)"
      : "1px solid rgba(13,95,168,.18)",
    background: dark
      ? "linear-gradient(135deg,rgba(14,42,68,.98),rgba(6,22,38,.98))"
      : "linear-gradient(180deg,#FFF,#EFF7FF)",
    boxShadow:
      "0 15px 32px rgba(0,8,18,.24),0 0 17px rgba(50,196,255,.11),inset 0 1px rgba(255,255,255,.14)",
    color: dark ? "#F8FBFF" : "#0B1F33",
    padding: compact ? "8px 11px" : "9px 13px",
    display: "grid",
    gridTemplateColumns: "42px minmax(0,1fr) auto",
    alignItems: "center",
    gap: 10,
    textAlign: "left",
    cursor: "pointer",
    font: "inherit",
    boxSizing: "border-box",
  };

  const dialog =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            data-gsn-install-dialog={surface}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setOpen(false);
            }}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 10000,
              display: "grid",
              placeItems: "center",
              padding: 16,
              background: "rgba(2,12,22,.74)",
              backdropFilter: "blur(8px)",
            }}
          >
            <div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={`gsn-install-title-${surface}`}
              tabIndex={-1}
              style={{
                width: "min(100%,470px)",
                maxHeight: "88vh",
                overflowY: "auto",
                borderRadius: 28,
                border: "1px solid rgba(243,208,106,.5)",
                background: "linear-gradient(180deg,#FFF,#EEF6FF)",
                boxShadow:
                  "0 30px 90px rgba(0,0,0,.48),0 0 28px rgba(47,190,255,.18)",
                color: "#0B1F33",
                padding: compact ? 18 : 22,
                boxSizing: "border-box",
                outline: "none",
              }}
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "52px minmax(0,1fr) 44px",
                  gap: 12,
                  alignItems: "start",
                }}
              >
                <img
                  src="/gsn-app-icon-ios-180-v14.png"
                  alt=""
                  style={{ width: 52, height: 52, objectFit: "contain" }}
                />
                <div>
                  <h2
                    id={`gsn-install-title-${surface}`}
                    style={{ margin: 0, fontSize: 24, lineHeight: 1.08 }}
                  >
                    {title}
                  </h2>
                  <p
                    style={{
                      margin: "7px 0 0",
                      color: "#48647E",
                      fontSize: 14,
                      lineHeight: 1.45,
                      fontWeight: 750,
                    }}
                  >
                    Open GSN anytime without searching for the link again.
                  </p>
                </div>
                <SubtleButton
                  type="button"
                  aria-label="Close install guide"
                  onClick={() => setOpen(false)}
                  stableHeight={44}
                  minWidth={44}
                  debugId={`gsn-install.${surface}.close`}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 14,
                    border: "1px solid #CAD8E6",
                    background: "#FFF",
                    color: "#173A5C",
                    fontSize: 26,
                    cursor: "pointer",
                  }}
                >
                  ×
                </SubtleButton>
              </div>

              <PrimaryButton
                type="button"
                data-gsn-install-native={nativeReady ? "available" : "manual"}
                onClick={() => void addToPhone()}
                disabled={busy}
                stableHeight={54}
                debugId={`gsn-install.${surface}.add`}
                style={{
                  ...modalButton,
                  marginTop: 18,
                  cursor: busy ? "wait" : "pointer",
                }}
              >
                {busy ? "Opening your browser…" : "Add GSN to my phone"}
              </PrimaryButton>

              {status ? (
                <p
                  role="status"
                  style={{
                    margin: "12px 0 0",
                    padding: "10px 12px",
                    borderRadius: 13,
                    background: "#FFF7DD",
                    color: "#654A08",
                    fontSize: 13,
                    lineHeight: 1.45,
                    fontWeight: 800,
                  }}
                >
                  {status}
                </p>
              ) : null}

              <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
                {(["android", "iphone"] as Guide[]).map((name) => (
                  <SubtleButton
                    key={name}
                    type="button"
                    onClick={() => setGuide(name)}
                    stableHeight={42}
                    minWidth={96}
                    debugId={`gsn-install.${surface}.guide.${name}`}
                    style={{
                      minHeight: 42,
                      borderRadius: 999,
                      border:
                        guide === name
                          ? "1px solid #2B79C2"
                          : "1px solid #C4D3E2",
                      background: guide === name ? "#E8F3FF" : "#FFF",
                      color: guide === name ? "#0B4F8A" : "#39536C",
                      fontWeight: 900,
                      padding: "0 16px",
                      cursor: "pointer",
                    }}
                  >
                    {name === "iphone" ? "iPhone" : "Android"}
                  </SubtleButton>
                ))}
              </div>

              <div
                style={{
                  marginTop: 13,
                  borderRadius: 18,
                  border: "1px solid #C9D8E7",
                  background: "rgba(255,255,255,.9)",
                  padding: "13px 15px",
                }}
              >
                <strong style={{ color: "#0B4F8A", fontSize: 12 }}>
                  {environment.inAppBrowser
                    ? "FIRST LEAVE THE IN-APP BROWSER"
                    : `${guide === "iphone" ? "IPHONE" : "ANDROID"} STEPS`}
                </strong>
                <ol
                  style={{
                    margin: "9px 0 0",
                    paddingLeft: 21,
                    color: "#173A5C",
                    fontSize: 14,
                    lineHeight: 1.55,
                    fontWeight: 760,
                  }}
                >
                  {stepsFor(guide, environment).map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </div>

              <p
                style={{
                  margin: "13px 0 0",
                  color: "#5A7187",
                  fontSize: 12.5,
                  lineHeight: 1.45,
                  fontWeight: 700,
                }}
              >
                GSN never asks you to disable Play Protect or another phone
                security check. Closing this guide installs nothing and keeps
                you on this page.
              </p>
              <SubtleButton
                type="button"
                onClick={() => setOpen(false)}
                stableHeight={46}
                debugId={`gsn-install.${surface}.later`}
                style={{
                  width: "100%",
                  minHeight: 46,
                  marginTop: 12,
                  borderRadius: 15,
                  border: "1px solid #BFCFDE",
                  background: "#FFF",
                  color: "#28465F",
                  fontWeight: 900,
                  cursor: "pointer",
                }}
              >
                Maybe later
              </SubtleButton>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <section
      aria-label={title}
      data-gsn-install-surface={surface}
      style={{ width: "100%", maxWidth: "100%" }}
    >
      <StableButton
        type="button"
        data-gsn-install-launcher={surface}
        aria-label={title}
        onClick={() => {
          setStatus("");
          setOpen(true);
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        stableHeight={collapsedLauncher || compact ? 58 : 66}
        debugId={`gsn-install.${surface}.launcher`}
        style={launcher}
      >
        <img
          src="/gsn-app-icon-ios-180-v14.png"
          alt=""
          style={{ width: 42, height: 42, objectFit: "contain" }}
        />
        <span style={{ minWidth: 0, display: "grid", gap: 3 }}>
          <strong style={{ fontSize: compact ? 13.5 : 15, lineHeight: 1.12 }}>
            {title}
          </strong>
          <span
            style={{
              color: dark ? "rgba(226,238,249,.82)" : "#587087",
              fontSize: compact ? 10.5 : 12,
              fontWeight: 760,
              lineHeight: 1.22,
            }}
          >
            Open GSN anytime without searching for the link again.
          </span>
        </span>
        <span
          aria-hidden="true"
          style={{ color: "#F3D06A", fontSize: 22, fontWeight: 1000 }}
        >
          ›
        </span>
      </StableButton>
      {dialog}
    </section>
  );
}
