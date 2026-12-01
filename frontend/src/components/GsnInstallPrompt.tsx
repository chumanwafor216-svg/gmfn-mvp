import React, { useEffect, useMemo, useState } from "react";

import { PrimaryButton, SubtleButton } from "./StableButton";
import {
  isGsnStandaloneDisplay,
  isIosManualInstallTarget,
  subscribePwaInstall,
  wasInstalledThisSession,
} from "../lib/pwaInstall";

type InstallPromptTone = "dark" | "light";

type GsnInstallPromptProps = {
  tone?: InstallPromptTone;
  compact?: boolean;
  surface?: string;
  autoDismissMs?: number;
  dismissible?: boolean;
  title?: string;
  collapsedLauncher?: boolean;
};

type InstallState = {
  installed: boolean;
};

const GSN_SHORTCUT_SETUP_SESSION_KEY = "gsn.shortcut.setup.requested";
const GSN_CANONICAL_SHORTCUT_URL = "/cover?source=pwa";
const GSN_SHORTCUT_RETURN_SESSION_KEY = "gsn.shortcut.returnTo";

function requestCanonicalShortcutSetup(): void {
  try {
    window.sessionStorage?.setItem(GSN_SHORTCUT_SETUP_SESSION_KEY, "true");
  } catch {}

  window.location.assign(GSN_CANONICAL_SHORTCUT_URL);
}

function requestLightweightAndroidShortcutSetup(): void {
  try {
    const returnTo = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    window.sessionStorage?.setItem(GSN_SHORTCUT_RETURN_SESSION_KEY, returnTo);
  } catch {
    // The lightweight setup remains usable when session storage is blocked.
  }

  // Leave the React page before Chrome opens its own shortcut menu. This
  // releases animated artwork and app-shell work on low-memory Android phones.
  window.location.replace("/phone-shortcut.html");
}

function readInstallState(): InstallState {
  return {
    installed: isGsnStandaloneDisplay() || wasInstalledThisSession(),
  };
}

function outerCardStyle(tone: InstallPromptTone, compact: boolean): React.CSSProperties {
  const dark = tone === "dark";

  return {
    borderRadius: compact ? 18 : 22,
    border: dark
      ? "1px solid rgba(243,208,106,0.24)"
      : "1px solid rgba(13,95,168,0.14)",
    background: dark
      ? "linear-gradient(180deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.045) 100%)"
      : "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(238,246,255,0.94) 100%)",
    boxShadow: dark
      ? "0 20px 38px rgba(0,8,18,0.22), inset 0 1px 0 rgba(255,255,255,0.10)"
      : "0 16px 34px rgba(8,38,67,0.10), inset 0 1px 0 rgba(255,255,255,0.86)",
    color: dark ? "#F8FBFF" : "#0B1F33",
    padding: compact ? 12 : 14,
    display: "grid",
    gap: compact ? 9 : 10,
    width: "100%",
    maxWidth: "100%",
    boxSizing: "border-box",
    overflow: "hidden",
    overflowAnchor: "none",
  };
}

function markStyle(tone: InstallPromptTone, compact: boolean): React.CSSProperties {
  return {
    width: compact ? 34 : 40,
    height: compact ? 34 : 40,
    borderRadius: 12,
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
    background: tone === "dark" ? "rgba(255,255,255,0.08)" : "rgba(8,35,58,0.05)",
    border: "1px solid rgba(243,208,106,0.24)",
    boxShadow:
      "0 10px 22px rgba(6,24,39,0.16), inset 0 1px 0 rgba(255,255,255,0.18)",
    overflow: "hidden",
  };
}

function primaryStyle(compact: boolean): React.CSSProperties {
  return {
    width: "100%",
    minHeight: compact ? 42 : 46,
    height: compact ? 42 : 46,
    maxHeight: compact ? 42 : 46,
    borderRadius: 999,
    padding: compact ? "0 12px" : "0 14px",
    fontSize: compact ? 13 : 13.5,
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  };
}

function helperTextStyle(tone: InstallPromptTone, compact: boolean): React.CSSProperties {
  return {
    margin: 0,
    color: tone === "dark" ? "rgba(226,232,240,0.78)" : "#526C84",
    fontSize: compact ? 12 : 12.8,
    lineHeight: 1.4,
    fontWeight: 700,
  };
}

function manualSteps(isIos: boolean): string[] {
  if (isIos) {
    return [
      "If you are inside WhatsApp, open this page in Safari first.",
      "Tap Share, then Add to Home Screen.",
      "Tap Add, press the phone Home button, then find GSN on a home-screen page.",
    ];
  }

  return [
    "Open your browser menu. Look for Install and create shortcut, Add to Home screen, or Add page to.",
    "If Install is unavailable, choose Create shortcut. Tap Add; some phones say Add to Desktop.",
    "Press the phone Home button. Swipe left or right through the home-screen pages. Do not open All Apps.",
  ];
}

export default function GsnInstallPrompt({
  tone = "dark",
  compact = false,
  surface = "general",
  autoDismissMs,
  dismissible = false,
  title = "Keep GSN nearby",
  collapsedLauncher = false,
}: GsnInstallPromptProps) {
  const [state, setState] = useState<InstallState>(() => readInstallState());
  const [manualOpen, setManualOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [returnedFromPhoneMenu, setReturnedFromPhoneMenu] = useState(false);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    return subscribePwaInstall(() => {
      setState(readInstallState());
    });
  }, []);

  useEffect(() => {
    function updateDisplayState() {
      setState(readInstallState());
    }

    window
      .matchMedia?.("(display-mode: standalone)")
      ?.addEventListener?.("change", updateDisplayState);

    return () => {
      window
        .matchMedia?.("(display-mode: standalone)")
        ?.removeEventListener?.("change", updateDisplayState);
    };
  }, []);

  useEffect(() => {
    if (
      !visible ||
      state.installed ||
      manualOpen ||
      !autoDismissMs ||
      autoDismissMs <= 0
    ) {
      return;
    }

    const timerId = window.setTimeout(() => {
      setVisible(false);
    }, autoDismissMs);

    return () => window.clearTimeout(timerId);
  }, [autoDismissMs, manualOpen, state.installed, visible]);

  const isIos = useMemo(() => isIosManualInstallTarget(), []);
  const isCanonicalShortcutSurface =
    surface === "cover" &&
    typeof window !== "undefined" &&
    window.location.pathname === "/cover";

  useEffect(() => {
    if (!isCanonicalShortcutSurface) return;

    try {
      if (window.sessionStorage?.getItem(GSN_SHORTCUT_SETUP_SESSION_KEY) !== "true") {
        return;
      }
      window.sessionStorage.removeItem(GSN_SHORTCUT_SETUP_SESSION_KEY);
    } catch {
      return;
    }

    setManualOpen(true);
    setMessage(
      isIos
        ? "Create the GSN icon from this page so it always opens from the same starting place."
        : "Create the GSN shortcut from this page so every new icon opens from the same starting place.",
    );
  }, [isCanonicalShortcutSurface, isIos]);

  useEffect(() => {
    if (!manualOpen || isIos || !isCanonicalShortcutSurface) return;

    let leftForPhoneMenu = false;
    const markAway = () => {
      leftForPhoneMenu = true;
    };
    const showReturnHelp = () => {
      if (!leftForPhoneMenu || document.hidden) return;
      leftForPhoneMenu = false;
      setReturnedFromPhoneMenu(true);
    };
    const handleVisibilityChange = () => {
      if (document.hidden) {
        markAway();
        return;
      }
      showReturnHelp();
    };

    window.addEventListener("blur", markAway);
    window.addEventListener("focus", showReturnHelp);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("blur", markAway);
      window.removeEventListener("focus", showReturnHelp);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isCanonicalShortcutSurface, isIos, manualOpen]);

  if (state.installed || !visible) return null;

  function handleInstall() {
    if (!isIos) {
      requestLightweightAndroidShortcutSetup();
      return;
    }

    if (!isCanonicalShortcutSurface) {
      requestCanonicalShortcutSetup();
      return;
    }

    setManualOpen((current) => !current);
    setReturnedFromPhoneMenu(false);
    setMessage(
      isIos
        ? "iPhone uses Safari's Share button for this. Follow these steps."
        : "Install may say unavailable. Create shortcut is the correct choice for this GSN pilot.",
    );
  }

  const label = isIos && isCanonicalShortcutSurface
    ? "Show iPhone screen steps"
    : "Open phone shortcut setup";
  const describedBy = `gsn-install-${surface.replace(/[^a-z0-9-]+/gi, "-")}`;
  const steps = manualSteps(isIos);
  const collapsedTitleIncludesSteps = /\b3\s+steps\b/i.test(title);

  if (collapsedLauncher && !manualOpen) {
    return (
      <section
        aria-label={title}
        data-gsn-install-surface={surface}
        style={{ width: '100%', maxWidth: '100%' }}
      >
        <SubtleButton
          type='button'
          onClick={handleInstall}
          stableHeight={52}
          debugId={`gsn-install.${surface}.setup`}
          aria-expanded={false}
          style={{
            width: '100%',
            minHeight: 52,
            height: 52,
            padding: '7px 12px',
            borderRadius: 18,
            border:
              tone === 'dark'
                ? '1px solid rgba(243,208,106,0.28)'
                : '1px solid rgba(13,95,168,0.14)',
            background:
              tone === 'dark'
                ? 'linear-gradient(180deg, rgba(15,37,58,0.94) 0%, rgba(7,22,38,0.96) 100%)'
                : 'linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(238,246,255,0.96) 100%)',
            boxShadow:
              '0 16px 34px rgba(0,8,18,0.30), inset 0 1px 0 rgba(255,255,255,0.14)',
            color: tone === 'dark' ? '#F8FBFF' : '#0B1F33',
            display: 'grid',
            gridTemplateColumns: collapsedTitleIncludesSteps
              ? '38px minmax(0, 1fr)'
              : '38px minmax(0, 1fr) auto',
            alignItems: 'center',
            gap: 10,
            textAlign: 'left',
          }}
        >
          <img
            src='/gsn-app-icon-ios-180-v14.png'
            alt=''
            style={{ width: 38, height: 38, objectFit: 'contain' }}
          />
          <span
            style={{
              minWidth: 0,
              fontSize: 13.5,
              fontWeight: 1000,
              lineHeight: 1.15,
            }}
          >
            {title}
          </span>
          {!collapsedTitleIncludesSteps ? (
            <span
              aria-hidden='true'
              style={{ color: '#F3D06A', fontSize: 12, fontWeight: 1000 }}
            >
              3 steps
            </span>
          ) : null}
        </SubtleButton>
      </section>
    );
  }

  return (
    <section
      aria-label={title}
      style={outerCardStyle(tone, compact)}
      data-gsn-install-surface={surface}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: dismissible
            ? "auto minmax(0, 1fr) auto"
            : "auto minmax(0, 1fr)",
          gap: 10,
          alignItems: "center",
          minWidth: 0,
        }}
      >
        <div style={markStyle(tone, compact)} aria-hidden="true">
          <img
            src="/gsn-app-icon-ios-180-v14.png"
            alt=""
            style={{
              width: "100%",
              height: "100%",
              display: "block",
              objectFit: "contain",
            }}
          />
        </div>
        <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
          <div
            style={{
              color: tone === "dark" ? "#F8FBFF" : "#0B1F33",
              fontSize: compact ? 14.5 : 16,
              fontWeight: 1000,
              lineHeight: 1.18,
            }}
          >
            {title}
          </div>
          <p id={describedBy} style={helperTextStyle(tone, compact)}>
            {isIos
              ? "On iPhone, add GSN through Safari's Share button."
              : "Put a GSN icon on your phone screen."}
          </p>
        </div>
        {dismissible ? (
          <SubtleButton
            type="button"
            aria-label="Close phone shortcut reminder"
            onClick={() => setVisible(false)}
            stableHeight={44}
            minWidth={44}
            debugId={`gsn-install.${surface}.dismiss`}
            style={{
              width: 44,
              height: 44,
              minWidth: 44,
              padding: 0,
              borderRadius: 12,
              border:
                tone === "dark"
                  ? "1px solid rgba(220,231,243,0.18)"
                  : "1px solid rgba(11,31,51,0.12)",
              background:
                tone === "dark"
                  ? "rgba(6,24,39,0.36)"
                  : "rgba(255,255,255,0.72)",
              color: tone === "dark" ? "#F8FBFF" : "#24415C",
              fontSize: 24,
              lineHeight: 1,
            }}
          >
            {String.fromCharCode(215)}
          </SubtleButton>
        ) : null}
      </div>

      <PrimaryButton
        type="button"
        onClick={handleInstall}
        stableHeight={52}
        debugId={`gsn-install.${surface}.setup`}
        aria-expanded={manualOpen}
        aria-describedby={describedBy}
        style={primaryStyle(compact)}
      >
        {manualOpen ? "Hide steps" : label}
      </PrimaryButton>

      {message ? <p style={helperTextStyle(tone, compact)}>{message}</p> : null}

      {manualOpen ? (
        <div
          style={{
            borderRadius: 14,
            border:
              tone === "dark"
                ? "1px solid rgba(220,231,243,0.16)"
                : "1px solid rgba(13,95,168,0.12)",
            background:
              tone === "dark"
                ? "rgba(6,24,39,0.42)"
                : "rgba(255,255,255,0.72)",
            padding: compact ? "9px 10px" : "10px 12px",
          }}
        >
          <ol
            style={{
              margin: 0,
              paddingLeft: 18,
              color: tone === "dark" ? "rgba(248,251,255,0.88)" : "#0B1F33",
              fontSize: compact ? 12 : 12.8,
              lineHeight: 1.45,
              fontWeight: 800,
            }}
          >
            {steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <div
            data-gsn-shortcut-home-screen-handoff="true"
            style={{
              marginTop: 10,
              borderRadius: 12,
              border: "1px solid rgba(243,208,106,0.34)",
              background:
                tone === "dark" ? "rgba(8,31,52,0.88)" : "rgba(255,248,218,0.92)",
              padding: compact ? "10px" : "11px 12px",
              display: "grid",
              gap: 5,
            }}
          >
            <strong
              style={{
                color: tone === "dark" ? "#F3D06A" : "#7A4B00",
                fontSize: compact ? 12.5 : 13.2,
                lineHeight: 1.25,
              }}
            >
              {returnedFromPhoneMenu
                ? "Shortcut added? Press Home now."
                : "Find GSN in the right place"}
            </strong>
            <span style={helperTextStyle(tone, compact)}>
              A browser shortcut appears on a home-screen page. It does not appear in All Apps.
            </span>
            <span style={helperTextStyle(tone, compact)}>
              Already have two GSN icons? Long-press and remove the older or wrong one, then keep
              the fresh icon. Removing a shortcut does not remove your GSN account.
            </span>
          </div>
        </div>
      ) : null}
    </section>
  );
}
