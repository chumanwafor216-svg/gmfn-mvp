import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { EntryBackLink } from "../components/EntryControls";
import GSNBrandMonument from "../components/GSNBrandMonument";
import { GsnLegacyIcon, type GsnIconName } from "../components/GsnLegacyIcon";
import GsnInstallPrompt from "../components/GsnInstallPrompt";
import PasskeyEnrollmentCompanion from "../components/PasskeyEnrollmentCompanion";
import {
  PrimaryButton,
  SecondaryButton,
  StableCtaLink,
  StableDisclosureSummary,
  SubtleButton,
} from "../components/StableButton";
import {
  getAccessToken,
  getMe,
  getMeWithToken,
  getPasskeyAvailability,
  loginAndStore,
  loginWithPasskey,
  requestPasskeyEnrollmentGrant,
  resetPasswordWithRecovery,
  startPasswordRecovery,
} from "../lib/api";
import {
  peekPublishRecoveryTarget,
  publishRecoveryTarget,
} from "../lib/publishRecovery";
import {
  buildSignInSupportMessage,
  GSN_SIGN_IN_SUPPORT_EMAIL,
  GSN_SIGN_IN_SUPPORT_WHATSAPP_NUMBER,
  signInSupportEmailUrl,
  signInSupportWhatsAppUrl,
} from "../lib/gsnSupportContacts";
import { APP_ROUTES, DEFAULT_AUTHENTICATED_ROUTE } from "../lib/appRoutes";
import { structuredErrorDetail } from "../lib/structuredErrors";
import { safeAuthenticatedReturnTarget } from "../lib/nav";

const LOGIN_SESSION_NOTICE_MS = 12_000;
const BACKGROUND_SESSION_NOTICE =
  "GSN secured your member session when the app left the screen. Sign in again to continue.";
const LOGIN_SHORTCUT_REMINDER_MS = 10_000;
const PASSKEY_COMPANION_SHOWN_KEY = "gsn.passkey.enrollment-companion-shown";

function pageShell(compact = false): React.CSSProperties {
  return {
    minHeight: "100vh",
    width: "100%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background:
      "radial-gradient(circle at 86% 6%, rgba(84,123,169,0.12) 0%, rgba(84,123,169,0.00) 28%), radial-gradient(circle at 18% 88%, rgba(58,92,134,0.12) 0%, rgba(58,92,134,0.00) 28%), linear-gradient(180deg, #06111C 0%, #0A1B2B 46%, #102A43 100%)",
    color: "#FFFFFF",
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
    padding: compact ? "16px 18px" : "22px",
    boxSizing: "border-box",
    overflowX: "hidden",
  };
}

function heroCard(): React.CSSProperties {
  return {
    width: "100%",
    borderRadius: 36,
    background:
      "linear-gradient(180deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.03) 100%)",
    border: "1px solid rgba(220,231,243,0.18)",
    boxShadow:
      "0 36px 84px rgba(0,8,18,0.36), inset 0 1px 0 rgba(255,255,255,0.08)",
    padding: 22,
    boxSizing: "border-box",
    maxWidth: "min(760px, 100%)",
    backdropFilter: "blur(10px)",
    position: "relative",
    overflow: "hidden",
  };
}

function softCard(bg = "#F8FBFF"): React.CSSProperties {
  return {
    borderRadius: 18,
    background:
      bg === "#FFFFFF"
        ? "linear-gradient(180deg, rgba(248,251,255,0.98) 0%, rgba(232,239,247,0.96) 100%)"
        : bg,
    border: "1px solid rgba(17,37,58,0.11)",
    padding: 18,
    boxSizing: "border-box",
    maxWidth: "100%",
    boxShadow:
      "0 16px 32px rgba(8,18,34,0.08), inset 0 1px 0 rgba(255,255,255,0.76)",
  };
}

function inputStyle(): React.CSSProperties {
  return {
    width: "100%",
    padding: "13px 14px",
    borderRadius: 14,
    border: "1px solid rgba(28,76,126,0.18)",
    outline: "none",
    fontSize: 14,
    color: "#0B1F33",
    background:
      "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(246,250,255,0.98) 100%)",
    boxSizing: "border-box",
    boxShadow:
      "inset 0 1px 0 rgba(255,255,255,0.86), 0 6px 14px rgba(10,24,49,0.04)",
    touchAction: "manipulation",
    WebkitTapHighlightColor: "transparent",
  };
}

function primaryBtn(disabled = false): React.CSSProperties {
  return {
    position: "relative",
    zIndex: 2,
    isolation: "isolate",
    width: "100%",
    minHeight: 54,
    height: 54,
    maxHeight: 54,
    padding: "0 14px",
    borderRadius: 24,
    border: disabled
      ? "1px solid rgba(161,179,199,0.48)"
      : "1px solid rgba(255,255,255,0.78)",
    background: disabled
      ? "linear-gradient(180deg, #D7DEE8 0%, #C8D2DF 100%)"
      : "linear-gradient(180deg, #FFFFFF 0%, #F2F6FB 58%, #DEE8F3 100%)",
    color: disabled ? "#6B7B8D" : "#10253B",
    fontWeight: 1000,
    cursor: disabled ? "not-allowed" : "pointer",
    fontSize: 14.5,
    opacity: disabled ? 0.82 : 1,
    textAlign: "center",
    boxShadow: disabled
      ? "0 8px 16px rgba(15,23,42,0.07), inset 0 1px 0 rgba(255,255,255,0.52)"
      : "0 12px 22px rgba(1,13,32,0.22), inset 0 1px 0 rgba(255,255,255,0.90), inset 0 -5px 9px rgba(120,142,170,0.09)",
    textShadow: "none",
  };
}

function secondaryBtn(): React.CSSProperties {
  return {
    position: "relative",
    zIndex: 2,
    isolation: "isolate",
    width: "100%",
    minHeight: 46,
    height: 46,
    maxHeight: 46,
    padding: "0 15px",
    borderRadius: 18,
    background:
      "linear-gradient(180deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.045) 100%)",
    color: "#F3D06A",
    fontWeight: 1000,
    border: "1px solid rgba(243,208,106,0.26)",
    cursor: "pointer",
    fontSize: 14.5,
    lineHeight: 1.15,
    textAlign: "center",
    boxShadow:
      "0 10px 20px rgba(0,8,18,0.14), inset 0 1px 0 rgba(255,255,255,0.12), inset 0 -4px 8px rgba(6,18,35,0.10)",
  };
}

function supportBtn(): React.CSSProperties {
  return {
    ...secondaryBtn(),
    width: "100%",
    minHeight: 52,
    height: 52,
    maxHeight: 52,
    borderRadius: 15,
    padding: "7px 12px",
    fontSize: 13.5,
    lineHeight: 1.12,
    justifySelf: "stretch",
    boxShadow:
      "0 8px 18px rgba(0,8,18,0.15), inset 0 1px 0 rgba(255,255,255,0.12)",
  };
}

function compactActionRail(): React.CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: "1fr",
    gap: 10,
    justifyItems: "stretch",
    alignItems: "stretch",
  };
}

function quietDisclosureStyle(): React.CSSProperties {
  return {
    marginTop: 6,
    padding: 0,
    border: "none",
    background: "transparent",
  };
}

function quietDisclosureSummaryStyle(): React.CSSProperties {
  return {
    width: "fit-content",
    minHeight: 32,
    margin: "0 auto",
    padding: "6px 10px",
    color: "rgba(226,232,240,0.82)",
    fontSize: 12.5,
    fontWeight: 850,
    lineHeight: 1.2,
    cursor: "pointer",
  };
}

function quietSecondaryActionStyle(): React.CSSProperties {
  return {
    ...secondaryBtn(),
    width: "100%",
    minWidth: 0,
    minHeight: 44,
    height: 44,
    maxHeight: 44,
    padding: "0 8px",
    borderRadius: 12,
    border: "1px solid rgba(220,231,243,0.18)",
    background: "rgba(255,255,255,0.035)",
    boxShadow: "none",
    color: "#E5EDF6",
    fontSize: 12.5,
    fontWeight: 850,
  };
}


function passwordRevealButtonStyle(dark = false): React.CSSProperties {
  return {
    width: 42,
    minWidth: 42,
    height: 42,
    minHeight: 42,
    maxHeight: 42,
    display: "inline-grid",
    placeItems: "center",
    borderRadius: 999,
    border: dark
      ? "1px solid rgba(243,208,106,0.24)"
      : "1px solid rgba(28,76,126,0.14)",
    background: dark
      ? "rgba(255,255,255,0.06)"
      : "linear-gradient(180deg, rgba(255,255,255,0.96) 0%, rgba(235,242,250,0.96) 100%)",
    color: dark ? "#F3D06A" : "#10253B",
    cursor: "pointer",
    padding: 0,
    boxSizing: "border-box",
    boxShadow: dark
      ? "inset 0 1px 0 rgba(255,255,255,0.08)"
      : "0 6px 14px rgba(10,24,49,0.07), inset 0 1px 0 rgba(255,255,255,0.78)",
    touchAction: "manipulation",
    WebkitTapHighlightColor: "transparent",
  };
}

function passwordFieldShellStyle(): React.CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) 46px",
    alignItems: "center",
    gap: 6,
  };
}

function PasswordEyeGlyph({ hidden }: { hidden: boolean }): React.ReactElement {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx="12"
        cy="12"
        r="2.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      {hidden ? (
        <path
          d="M4 20 20 4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      ) : null}
    </svg>
  );
}

function loginIconText(
  name: GsnIconName,
  label: React.ReactNode,
  size = 24
): React.ReactElement {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        minWidth: 0,
        maxWidth: "100%",
        width: "100%",
        lineHeight: 1.12,
        whiteSpace: "normal",
      }}
    >
      <GsnLegacyIcon
        name={name}
        size={size}
        decorative
        style={{ display: "inline-grid", flex: "0 0 auto" }}
      />
      <span
        style={{
          minWidth: 0,
          maxWidth: "100%",
          overflowWrap: "normal",
          textAlign: "center",
          whiteSpace: "normal",
          wordBreak: "normal",
        }}
      >
        {label}
      </span>
    </span>
  );
}


function noticeStyle(
  kind: "error" | "info" | "success" | "warning"
): React.CSSProperties {
  if (kind === "error") {
    return {
      borderRadius: 16,
      background: "#FEF2F2",
      border: "1px solid #FECACA",
      color: "#991B1B",
      padding: 16,
      lineHeight: 1.7,
      fontSize: 14,
    };
  }

  if (kind === "success") {
    return {
      borderRadius: 16,
      background: "#ECFDF5",
      border: "1px solid #A7F3D0",
      color: "#065F46",
      padding: 16,
      lineHeight: 1.7,
      fontSize: 14,
    };
  }

  if (kind === "warning") {
    return {
      borderRadius: 16,
      background: "#FFFBEB",
      border: "1px solid #FDE68A",
      color: "#92400E",
      padding: 16,
      lineHeight: 1.7,
      fontSize: 14,
    };
  }

  return {
    borderRadius: 16,
    background: "#F8FBFF",
    border: "1px solid rgba(11,31,51,0.08)",
    color: "#35516B",
    padding: 16,
    lineHeight: 1.7,
    fontSize: 14,
  };
}

function labelText(): React.CSSProperties {
  return {
    fontSize: 12,
    color: "#64748B",
    fontWeight: 1000,
    letterSpacing: 0.2,
    textTransform: "uppercase",
  };
}

function helperText(): React.CSSProperties {
  return {
    color: "#5F768D",
    lineHeight: 1.75,
    fontSize: 14,
  };
}

function safeStr(x: any): string {
  return String(x ?? "").trim();
}

function looksLikeCommunityId(value: unknown): boolean {
  const normalized = safeStr(value).toUpperCase().replace(/\s+/g, "");
  return /^(?:GMFN|GSN)-C-[A-Z0-9-]+$/.test(normalized);
}

function recoveryAdminReviewPath(gsnId: string, phone: string): string {
  const params = new URLSearchParams();
  const cleanPhone = safeStr(phone);
  const cleanGsnId = safeStr(gsnId).toUpperCase();
  if (cleanPhone) params.set("phone_e164", cleanPhone);
  if (cleanGsnId) params.set("gmfn_id", cleanGsnId);
  params.set("source", "password_recovery");
  const query = params.toString();
  return query ? `${APP_ROUTES.IDENTITY_RISK}?${query}` : APP_ROUTES.IDENTITY_RISK;
}

function isNetworkSessionError(error: unknown): boolean {
  const message = safeStr((error as any)?.message || error).toLowerCase();
  return (
    message.includes("failed to fetch") ||
    message.includes("networkerror") ||
    message.includes("network error") ||
    message.includes("server did not finish") ||
    message.includes("check your connection")
  );
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function getMeWithTokenRetry(token: string): Promise<any> {
  try {
    return await getMeWithToken(token);
  } catch (error) {
    if (!isNetworkSessionError(error)) throw error;
    await wait(650);
    return getMeWithToken(token, { fresh: true });
  }
}

function signInSessionError(error: unknown, tokenStored: boolean): string {
  const status = Number((error as any)?.status);
  const message = safeStr((error as any)?.message || error);
  const lowerMessage = message.toLowerCase();

  if (!tokenStored) {
    return (
      "Sign-in accepted, but this browser did not keep you signed in. " +
      "Return to Welcome, open Sign in again, and try once more. If the same message returns, pause and report this sign-in recovery message."
    );
  }

  if (status === 401 || status === 403) {
    return (
      "Sign-in accepted, but the live system did not recognize your signed-in session when opening your member record. " +
      "Return to Welcome, open Sign in again, and try once more. If it repeats, use Activate Membership to confirm this account is active before signing in."
    );
  }

  if (
    lowerMessage.includes("failed to fetch") ||
    lowerMessage.includes("networkerror") ||
    lowerMessage.includes("network error") ||
    lowerMessage.includes("server did not finish") ||
    lowerMessage.includes("check your connection")
  ) {
    return (
      "Sign-in accepted, but the browser could not reach the member record check. " +
      "Check the connection, return to Welcome, and open Sign in again. If it repeats on the live site, pause and report this sign-in recovery message."
    );
  }

  return (
    "Sign-in accepted, but the live system could not open your member session. " +
    "Return to Welcome, open Sign in again, and try once more. If the same message returns, pause and report this sign-in recovery message."
  );
}

function joinRedirectFromLoginSearch(searchParams: URLSearchParams): string {
  const inviteCode =
    safeStr(searchParams.get("invite_code")) ||
    safeStr(searchParams.get("invite")) ||
    safeStr(searchParams.get("join_code")) ||
    safeStr(searchParams.get("code"));

  if (!inviteCode) return "";

  const next = new URLSearchParams(searchParams);
  next.delete("force");
  next.delete("session");
  next.set("invite_code", inviteCode);

  const finalQuery = next.toString();
  return finalQuery ? `/join?${finalQuery}` : "/join";
}


export default function LoginPage() {
  const nav = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const routeState = useMemo(
    () =>
      ((location.state as {
        from?: { pathname?: string; search?: string; hash?: string };
        sign_in_identifier?: string;
        sign_in_notice?: string;
        create_entry?: {
          clan_name?: string;
          clan_description?: string;
          email?: string;
        };
      }) || {}),
    [location.state]
  );

  const founderContext = routeState.create_entry || {};
  const founderEmail = safeStr(founderContext.email || "");
  const routedSignInIdentifier = safeStr(routeState.sign_in_identifier);
  const routedSignInNotice = safeStr(routeState.sign_in_notice);
  const inviteGsnId =
    safeStr(searchParams.get("gsn_id")) ||
    safeStr(searchParams.get("gmfn_id"));
  const founderCommunityName = safeStr(founderContext.clan_name || "");
  const forceLogin = searchParams.get("force") === "1";
  const sessionExpired = searchParams.get("session") === "expired";
  const sessionClosed = searchParams.get("session") === "closed";
  const activationComplete = searchParams.get("activation") === "complete";
  const publishRecoveryReturnTarget = useMemo(
    () => peekPublishRecoveryTarget(),
    []
  );
  const recoveryRequested =
    searchParams.get("recovery") === "1" || searchParams.get("mode") === "recovery";
  const recoveryPhoneFromQuery = safeStr(
    searchParams.get("phone_e164") || searchParams.get("phone")
  );

  const redirectTarget = useMemo(() => {
    const inviteTarget = joinRedirectFromLoginSearch(searchParams);
    if (inviteTarget) return inviteTarget;
    if (publishRecoveryReturnTarget) return publishRecoveryReturnTarget;
    const nextTarget = safeAuthenticatedReturnTarget(searchParams.get("next"));
    if (nextTarget) return nextTarget;
    if (routeState.from?.pathname && routeState.from.pathname !== "/login") {
      return `${routeState.from.pathname}${routeState.from.search || ""}${
        routeState.from.hash || ""
      }`;
    }
    return DEFAULT_AUTHENTICATED_ROUTE;
  }, [publishRecoveryReturnTarget, routeState, searchParams]);

  const [isCompact, setIsCompact] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.innerWidth <= 920;
  });

  const [email, setEmail] = useState(
    routedSignInIdentifier || founderEmail || inviteGsnId || ""
  );
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [passkeyAvailable, setPasskeyAvailable] = useState(false);
  const [passkeyCompanionOpen, setPasskeyCompanionOpen] = useState(false);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passkeyAutoChecking, setPasskeyAutoChecking] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(() =>
    activationComplete
      ? "This one-time activation link has already been used. Your GSN account is active, so sign in with your GSN ID and password."
      : sessionClosed
      ? BACKGROUND_SESSION_NOTICE
      : sessionExpired
      ? publishRecoveryReturnTarget
        ? "Your previous sign-in expired before GSN could finish the action. Sign in again and GSN will return you to Spotlight. For phone security, choose the picture or video again before publishing."
        : "Your previous sign-in expired while GSN was closed. Sign in again to continue."
      : routedSignInNotice || null
  );
  const [msg, setMsg] = useState<string | null>(null);
  const [activationPath, setActivationPath] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(recoveryRequested);
  const [recoveryStep, setRecoveryStep] = useState<"claim" | "answers">("claim");
  const [recoveryGsnId, setRecoveryGsnId] = useState(inviteGsnId || "");
  const [recoveryPhone, setRecoveryPhone] = useState(recoveryPhoneFromQuery);
  const [recoveryPrompts, setRecoveryPrompts] = useState<string[]>([]);
  const [recoveryAnswers, setRecoveryAnswers] = useState(["", "", ""]);
  const [recoveryNewPassword, setRecoveryNewPassword] = useState("");
  const [recoveryConfirmPassword, setRecoveryConfirmPassword] = useState("");
  const [recoveryNewPasswordVisible, setRecoveryNewPasswordVisible] = useState(false);
  const [recoveryConfirmPasswordVisible, setRecoveryConfirmPasswordVisible] = useState(false);
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryMessage, setRecoveryMessage] = useState<string | null>(null);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [recoveryReviewCopyStatus, setRecoveryReviewCopyStatus] = useState("");
  const [recoveryManualReview, setRecoveryManualReview] = useState<{
    title: string;
    message: string;
    firstStep: string;
  } | null>(null);
  const recoverySupportMessage = useMemo(
    () =>
      buildSignInSupportMessage({
        gmfn_id: safeStr(recoveryGsnId).toUpperCase(),
        phone_e164: safeStr(recoveryPhone),
        error:
          recoveryManualReview?.message ||
          recoveryError ||
          "Password recovery is blocked.",
      }),
    [recoveryError, recoveryGsnId, recoveryManualReview?.message, recoveryPhone]
  );
  const recoveryAdminPath = useMemo(
    () => recoveryAdminReviewPath(recoveryGsnId, recoveryPhone),
    [recoveryGsnId, recoveryPhone]
  );

  const innerRailWidth = "min(100%, 760px)";

  useEffect(() => {
    if (!recoveryRequested) return;
    setRecoveryOpen(true);
    if (recoveryPhoneFromQuery) {
      setRecoveryPhone(recoveryPhoneFromQuery);
    }
    if (inviteGsnId) {
      setRecoveryGsnId(inviteGsnId);
    }
  }, [inviteGsnId, recoveryPhoneFromQuery, recoveryRequested]);
  useEffect(() => {
    if (typeof window === "undefined") return;

    function handleResize() {
      setIsCompact(window.innerWidth <= 920);
    }

    handleResize();
    window.addEventListener("resize", handleResize);

    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.title = "GSN | Sign In";
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const available = await getPasskeyAvailability();
      if (!active) return;
      setPasskeyAvailable(available);
      if (!available || recoveryRequested) return;
      setPasskeyAutoChecking(true);
      setPasskeyBusy(true);
      try {
        await onPasskeySignIn();
      } catch (error: any) {
        if (!active) return;
        const message = safeStr(error?.message || error).toLowerCase();
        setErr(
          message.includes("cancel")
            ? "Passkey sign-in was cancelled. You can use your password instead."
            : "Passkey sign-in could not be completed on this device. Use your password or recovery instead."
        );
        setPasskeyAutoChecking(false);
      } finally {
        if (active) setPasskeyBusy(false);
      }
    })();
    return () => { active = false; };
  }, [recoveryRequested]);

  useEffect(() => {
    if (!sessionClosed) return;
    setSessionNotice(BACKGROUND_SESSION_NOTICE);
  }, [sessionClosed]);

  useEffect(() => {
    if (!sessionNotice) return;

    const timerId = window.setTimeout(() => {
      setSessionNotice(null);
    }, LOGIN_SESSION_NOTICE_MS);

    return () => window.clearTimeout(timerId);
  }, [sessionNotice]);

  function navigateAfterPasswordSignIn() {
    nav(publishRecoveryTarget() || redirectTarget, { replace: true });
  }

  async function maybeOfferPasskeyCompanion(): Promise<boolean> {
    if (typeof window === "undefined") return false;
    if (window.sessionStorage.getItem(PASSKEY_COMPANION_SHOWN_KEY) === "1") return false;

    const available = passkeyAvailable || (await getPasskeyAvailability());
    if (!available) return false;

    try {
      const result = await requestPasskeyEnrollmentGrant();
      if (!result?.eligible) return false;
      window.sessionStorage.setItem(PASSKEY_COMPANION_SHOWN_KEY, "1");
      setPasskeyCompanionOpen(true);
      return true;
    } catch {
      return false;
    }
  }

  useEffect(() => {
    (async () => {
      try {
        if (!getAccessToken()) return;
        if (forceLogin) return;

        const me = await getMe();
        if (me?.id) {
          nav(publishRecoveryTarget() || redirectTarget, { replace: true });
        }
      } catch {
        // ignore stale token during test phase
      }
    })();
  }, [nav, redirectTarget, forceLogin]);

  async function onSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();

    setBusy(true);
    setErr(null);
    setSessionNotice(null);
    setMsg(null);
    setActivationPath(null);

    try {
      const u = safeStr(email);
      const p = String(password || "");

      if (!u) throw new Error("Enter your phone, email, or GSN ID.");
      if (!p) throw new Error("Enter your password.");
      if (looksLikeCommunityId(u)) {
        throw new Error(
          "That is a Community ID. Enter your phone, email, or member GSN ID instead."
        );
      }
      if (looksLikeCommunityId(p)) {
        setPassword("");
        throw new Error(
          "A Community ID is not your password. Enter the password you created during activation. No password yet? Open Help and choose Activate membership."
        );
      }

      const loginResult = await loginAndStore(u, p);
      const token = safeStr(loginResult?.access_token);
      const tokenStored = Boolean(safeStr(getAccessToken()));
      let sessionError: unknown = null;
      const me = token
        ? await getMeWithTokenRetry(token).catch((error) => {
            sessionError = error;
            return null;
          })
        : null;

      if (!tokenStored) {
        throw new Error(signInSessionError(null, false));
      }

      if (!me?.id) {
        if (isNetworkSessionError(sessionError)) {
          setMsg("Sign-in accepted. Opening your workspace...");
          setTimeout(() => {
            navigateAfterPasswordSignIn();
          }, 500);
          return;
        }

        throw new Error(signInSessionError(sessionError, tokenStored));
      }

      if (await maybeOfferPasskeyCompanion()) return;

      setMsg("Sign-in successful. Opening your workspace...");
      setTimeout(() => {
        navigateAfterPasswordSignIn();
      }, 500);
    } catch (e: any) {
      const raw = String(
        e?.message ||
          "Unable to sign in. Confirm that your account is already active."
      );
      const detail = structuredErrorDetail(e);

      if (
        detail?.code === "account_activation_pending" ||
        detail?.next_action === "activate_membership"
      ) {
        const nextPath = safeStr(detail?.activation_path) || "/activate-membership";
        setActivationPath(nextPath);
        setErr(
          safeStr(detail?.message) ||
            "This identity exists, but membership activation is not finished yet. Activate membership first, then sign in."
        );
        setSupportOpen(true);
        return;
      }

      if (
        raw.toLowerCase().includes("invalid credentials") ||
        raw.toLowerCase().includes("not yet activated")
      ) {
        setErr(
          "Sign-in details did not match. Check the ID and password, then try again. First sign-in? Activate membership first."
        );
        setSupportOpen(true);
      } else {
        setErr(raw);
      }
    } finally {
      setBusy(false);
    }
  }

  async function onPasskeySignIn() {
    const result = await loginWithPasskey({ mediation: "optional" });
    const token = safeStr(result?.access_token);
    const me = token ? await getMeWithTokenRetry(token) : null;
    if (!me?.id) throw new Error("Passkey sign-in could not open the GSN session.");
    setPasskeyAutoChecking(false);
    setMsg("Passkey sign-in successful. Opening your workspace...");
    setTimeout(() => {
      nav(publishRecoveryTarget() || redirectTarget, { replace: true });
    }, 500);
  }

  async function handlePasskeySignIn() {
    if (passkeyBusy) return;
    setErr(null);
    setMsg(null);
    setPasskeyBusy(true);
    setPasskeyAutoChecking(true);
    try {
      await onPasskeySignIn();
    } catch (error: any) {
      const message = safeStr(error?.message || error).toLowerCase();
      setErr(
        message.includes("cancel")
          ? "Passkey sign-in was cancelled. You can use your password instead."
          : "Passkey sign-in could not be completed on this device. Use your password or recovery instead."
      );
      setPasskeyAutoChecking(false);
    } finally {
      setPasskeyBusy(false);
    }
  }

  function openCreateRoute() {
    nav("/create");
  }

  function openActivationRoute() {
    nav(activationPath || "/activate-membership");
  }

  function openRecoveryLane() {
    setSupportOpen(false);
    setRecoveryOpen((current) => !current);
    setRecoveryError(null);
    setRecoveryMessage(null);
    setRecoveryManualReview(null);
    setRecoveryReviewCopyStatus("");
    if (!recoveryGsnId && safeStr(email).toUpperCase().includes("-U-")) {
      setRecoveryGsnId(safeStr(email).toUpperCase());
    }
  }

  async function copyRecoveryReviewPacket() {
    const packet = [
      recoverySupportMessage,
      `Owner/admin review: ${recoveryAdminPath}`,
      "Safe steps: open Identity Risk, check phone lineage, match the GSN ID, confirm owner proof, then issue a temporary password only from the audited admin control.",
    ].join("\n");

    try {
      await navigator.clipboard.writeText(packet);
      setRecoveryReviewCopyStatus("Recovery review packet copied.");
    } catch {
      setRecoveryReviewCopyStatus("Copy was blocked. Select and send the GSN ID, recorded phone, and screenshot to support.");
    }
  }

  async function beginPasswordRecovery() {
    setRecoveryBusy(true);
    setRecoveryError(null);
    setRecoveryMessage(null);
    setRecoveryManualReview(null);
    setRecoveryReviewCopyStatus("");
    setErr(null);
    setMsg(null);

    try {
      const gsnId = safeStr(recoveryGsnId).toUpperCase();
      const phone = safeStr(recoveryPhone);
      if (!gsnId) throw new Error("Enter the GSN ID for this account.");
      if (!phone) throw new Error("Enter the phone number recorded on this account.");

      const out = await startPasswordRecovery({
        gmfn_id: gsnId,
        phone_e164: phone,
      });
      const prompts = Array.isArray(out?.prompts) ? out.prompts.slice(0, 3) : [];
      if (prompts.length !== 3) {
        throw new Error(
          "Private recovery questions are not ready for this account. Ask the community owner or GSN support to review it."
        );
      }

      setRecoveryPrompts(prompts);
      setRecoveryAnswers(["", "", ""]);
      setRecoveryStep("answers");
      setRecoveryMessage(
        `Account found${out?.phone_mask ? ` for phone ending ${out.phone_mask}` : ""}. Answer the private recovery questions to set a new password.`
      );
    } catch (error: any) {
      const detail = structuredErrorDetail(error);
      const code = safeStr(detail?.code).toLowerCase();
      const nextAction = safeStr(detail?.next_action).toLowerCase();
      const message =
        safeStr(detail?.message || error?.message || error) ||
        "Password recovery could not start for those details.";

      if (
        code === "recovery_not_configured" ||
        nextAction === "manual_review"
      ) {
        setRecoveryError(null);
        setRecoveryManualReview({
          title: "Owner review needed",
          message,
          firstStep:
            "Ask the community owner or GSN support to review this account. Do not keep retrying from this screen.",
        });
        setSupportOpen(true);
      } else {
        setRecoveryError(message);
      }
    } finally {
      setRecoveryBusy(false);
    }
  }

  async function completePasswordRecovery() {
    setRecoveryBusy(true);
    setRecoveryError(null);
    setRecoveryMessage(null);
    setRecoveryManualReview(null);
    setErr(null);
    setMsg(null);

    try {
      const answers = recoveryAnswers.map((item) => safeStr(item));
      if (answers.some((item) => !item)) {
        throw new Error("Answer all three private recovery questions.");
      }
      if (!recoveryNewPassword || recoveryNewPassword.length < 6) {
        throw new Error("Choose a new password with at least 6 characters.");
      }
      if (recoveryNewPassword !== recoveryConfirmPassword) {
        throw new Error("The new password and confirmation must match.");
      }

      const out = await resetPasswordWithRecovery({
        gmfn_id: safeStr(recoveryGsnId).toUpperCase(),
        phone_e164: safeStr(recoveryPhone),
        answers,
        new_password: recoveryNewPassword,
        confirm_password: recoveryConfirmPassword,
      });

      const token = safeStr(out?.access_token);
      let sessionError: unknown = null;
      const me = token
        ? await getMeWithTokenRetry(token).catch((error) => {
            sessionError = error;
            return null;
          })
        : null;

      if (!me?.id && !isNetworkSessionError(sessionError)) {
        throw new Error(signInSessionError(sessionError, Boolean(token)));
      }

      setRecoveryMessage("Password reset. Opening your workspace...");
      setRecoveryNewPasswordVisible(false);
      setRecoveryConfirmPasswordVisible(false);
      setTimeout(() => {
        nav(publishRecoveryTarget() || redirectTarget, { replace: true });
      }, 500);
    } catch (error: any) {
      const detail = structuredErrorDetail(error);
      setRecoveryError(
        safeStr(detail?.message || error?.message || error) ||
          "Password recovery could not finish."
      );
    } finally {
      setRecoveryBusy(false);
    }
  }

  return (
    <div style={pageShell(isCompact)}>
      {passkeyCompanionOpen ? (
        <PasskeyEnrollmentCompanion
          isCompact={isCompact}
          onDismiss={() => {
            setPasskeyCompanionOpen(false);
            navigateAfterPasswordSignIn();
          }}
          onComplete={() => {
            setPasskeyCompanionOpen(false);
            navigateAfterPasswordSignIn();
          }}
        />
      ) : null}
      <div
        style={{
          ...heroCard(),
          display: "grid",
          gap: isCompact ? 13 : 18,
          borderRadius: isCompact ? 30 : 36,
          padding: isCompact ? 18 : 22,
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            background:
              "radial-gradient(circle at top, rgba(201,154,39,0.07) 0%, rgba(201,154,39,0) 26%), radial-gradient(circle at bottom, rgba(110,145,186,0.08) 0%, rgba(110,145,186,0) 30%)",
          }}
        />
        <div
          style={{
            position: "relative",
            zIndex: 1,
          }}
        >
          <div
            style={{
              width: innerRailWidth,
              margin: "0 auto",
              display: "grid",
              gridTemplateColumns: isCompact
                ? "44px minmax(0, 1fr) minmax(58px, auto)"
                : "56px 1fr auto",
              alignItems: "center",
              gap: isCompact ? 8 : 12,
              position: "relative",
              zIndex: 1,
            }}
          >
            <div style={{ display: "flex", justifyContent: "flex-start" }}>
              <EntryBackLink to="/welcome?entry_from=login" />
            </div>

            <div style={{ textAlign: "center", display: "grid", gap: 6 }}>
              <div
                style={{
                  fontSize: 14,
                  color: "#F3D06A",
                  fontWeight: 900,
                  letterSpacing: 3.8,
                  textTransform: "uppercase",
                }}
              >
                GSN
              </div>
            </div>

            {isCompact ? <div aria-hidden="true" /> : (
              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <SubtleButton
                  type="button"
                  onClick={() => setGuideOpen((current) => !current)}
                  minWidth={132}
                  stableHeight={52}
                  debugId="login.open-help"
                  style={{
                    ...secondaryBtn(),
                    width: "auto",
                    minHeight: 38,
                    height: 38,
                    maxHeight: 38,
                    padding: "0 16px",
                    borderRadius: 999,
                    color: "#F8FBFF",
                    fontSize: 12,
                    letterSpacing: 0.2,
                    textTransform: "none",
                    whiteSpace: "nowrap",
                  }}
                >
                  {loginIconText("document", "About Sign In", 22)}
                </SubtleButton>
              </div>
            )}
          </div>

          <div
            style={{
              width: innerRailWidth,
              margin: isCompact ? "10px auto 0" : "18px auto 0",
              fontSize: isCompact ? 34 : 44,
              fontWeight: 1000,
              color: "#F8FBFF",
              lineHeight: isCompact ? 1.08 : 1.1,
              textAlign: "center",
            }}
          >
            Welcome back
          </div>

          {guideOpen ? (
            <div
              style={{
                marginTop: 16,
                width: innerRailWidth,
                marginLeft: "auto",
                marginRight: "auto",
                borderRadius: 22,
                border: "1px solid rgba(255,255,255,0.42)",
                background:
                  "linear-gradient(180deg, rgba(244,248,252,0.99) 0%, rgba(228,235,243,0.98) 34%, rgba(210,221,233,0.95) 68%, rgba(191,205,220,0.92) 100%)",
                boxShadow:
                  "0 26px 62px rgba(5,16,38,0.30), inset 0 1px 0 rgba(255,255,255,0.84), inset 0 -18px 30px rgba(92,114,138,0.10)",
                padding: 24,
                color: "#17324D",
                lineHeight: 1.8,
                position: "relative",
                overflow: "hidden",
                zIndex: 1,
              }}
            >
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  pointerEvents: "none",
                  background:
                    "radial-gradient(circle at top, rgba(201,154,39,0.10) 0%, rgba(201,154,39,0) 24%), radial-gradient(circle at bottom right, rgba(84,123,169,0.10) 0%, rgba(84,123,169,0) 30%)",
                }}
              />
              <div
                style={{
                  display: "grid",
                  gap: 6,
                  justifyItems: "center",
                  textAlign: "center",
                  marginBottom: 14,
                  position: "relative",
                  zIndex: 1,
                }}
              >
                <div
                  style={{
                    ...labelText(),
                    color: "#B18A3C",
                    letterSpacing: 3.4,
                    textShadow: "0 1px 0 rgba(255,255,255,0.76)",
                  }}
                >
                  Sign in guide
                </div>
                <div
                  style={{
                    color: "#0B1F33",
                    fontSize: 30,
                    fontWeight: 1000,
                    lineHeight: 1.06,
                    letterSpacing: 0.2,
                    textShadow:
                      "0 1px 0 rgba(255,255,255,0.92), 0 10px 24px rgba(10,24,49,0.12)",
                  }}
                >
                  Already have an account?
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  marginBottom: 10,
                  position: "relative",
                  zIndex: 1,
                }}
              >
                <SecondaryButton
                  onClick={() => setGuideOpen(false)}
                  minWidth="auto"
                  stableHeight={52}
                  debugId="login.guide.collapse"
                  style={{
                    ...secondaryBtn(),
                    width: "auto",
                    minHeight: 42,
                    height: 42,
                    maxHeight: 42,
                    borderRadius: 14,
                    border: "1px solid rgba(16,37,59,0.12)",
                    background:
                      "linear-gradient(180deg, rgba(255,255,255,0.92) 0%, rgba(229,237,249,0.96) 100%)",
                    color: "#123055",
                    boxShadow: "0 10px 24px rgba(10,24,49,0.14)",
                  }}
                >
                  {loginIconText("lock", "Collapse", 22)}
                </SecondaryButton>
              </div>

              <div style={{ display: "grid", gap: 18 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "center",
                    paddingTop: 4,
                    paddingBottom: 6,
                    position: "relative",
                    zIndex: 1,
                  }}
                >
                  <div
                    style={{
                      borderRadius: 30,
                      padding: "12px 18px",
                      background:
                        "linear-gradient(180deg, rgba(255,255,255,0.56) 0%, rgba(223,231,239,0.22) 100%)",
                      border: "1px solid rgba(255,255,255,0.48)",
                      boxShadow:
                        "0 18px 36px rgba(10,24,49,0.12), inset 0 1px 0 rgba(255,255,255,0.82), inset 0 -10px 18px rgba(123,149,181,0.08)",
                      minWidth: 184,
                      minHeight: 42,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "#24415C",
                      fontWeight: 900,
                      fontSize: 12,
                      letterSpacing: 2.2,
                      textTransform: "uppercase",
                      textShadow: "0 1px 0 rgba(255,255,255,0.8)",
                    }}
                  >
                    Existing member
                  </div>
                </div>

                <div
                  style={{
                    display: "grid",
                    gap: 12,
                    position: "relative",
                    zIndex: 1,
                  }}
                >
                  <div
                    style={{
                      borderRadius: 16,
                      border: "1px solid rgba(16,37,59,0.10)",
                      background:
                        "linear-gradient(180deg, rgba(250,252,254,0.82) 0%, rgba(235,241,247,0.70) 100%)",
                      boxShadow:
                        "inset 0 1px 0 rgba(255,255,255,0.82), 0 8px 20px rgba(10,24,49,0.06)",
                      padding: "13px 14px",
                    }}
                  >
                    <strong style={{ color: "#10253B" }}>1. Active account.</strong>{" "}
                    Use this page only after activation.
                  </div>
                  <div
                    style={{
                      borderRadius: 16,
                      border: "1px solid rgba(16,37,59,0.10)",
                      background:
                        "linear-gradient(180deg, rgba(250,252,254,0.82) 0%, rgba(235,241,247,0.70) 100%)",
                      boxShadow:
                        "inset 0 1px 0 rgba(255,255,255,0.82), 0 8px 20px rgba(10,24,49,0.06)",
                      padding: "13px 14px",
                    }}
                  >
                    <strong style={{ color: "#10253B" }}>2. Sign in.</strong>{" "}
                    Enter your email or phone and password.
                  </div>
                  <div
                    style={{
                      borderRadius: 16,
                      border: "1px solid rgba(16,37,59,0.10)",
                      background:
                        "linear-gradient(180deg, rgba(250,252,254,0.82) 0%, rgba(235,241,247,0.70) 100%)",
                      boxShadow:
                        "inset 0 1px 0 rgba(255,255,255,0.82), 0 8px 20px rgba(10,24,49,0.06)",
                      padding: "13px 14px",
                    }}
                  >
                    <strong style={{ color: "#10253B" }}>3. Not active?</strong>{" "}
                    Open Help, then choose Activate membership.
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "center",
            position: "relative",
            zIndex: 1,
            marginTop: isCompact ? -2 : 2,
            marginBottom: isCompact ? -2 : 0,
          }}
          aria-hidden="true"
        >
          <div
            style={{
              borderRadius: 999,
              padding: 8,
              background:
                "radial-gradient(circle, rgba(243,208,106,0.18) 0%, rgba(243,208,106,0.00) 66%)",
              boxShadow: "0 18px 34px rgba(0,8,18,0.22)",
            }}
          >
            <GSNBrandMonument
              width={isCompact ? 64 : 78}
              height={isCompact ? 104 : 128}
            />
          </div>
        </div>

        {founderEmail || founderCommunityName ? (
          <div
            style={{
              ...softCard("#FFFFFF"),
              maxWidth: "100%",
              position: "relative",
              zIndex: 1,
              borderRadius: 22,
              background:
                "linear-gradient(180deg, rgba(248,251,253,0.99) 0%, rgba(233,239,245,0.98) 62%, rgba(216,226,238,0.96) 100%)",
            }}
          >
            <div style={labelText()}>Saved details</div>

            <div
              style={{
                marginTop: 10,
                color: "#0B1F33",
                fontWeight: 1000,
                fontSize: 20,
              }}
            >
              Details carried forward
            </div>

            <div
              style={{
                marginTop: 10,
                display: "grid",
                gap: 6,
                ...helperText(),
              }}
            >
              {founderCommunityName ? (
                <div>
                  <strong style={{ color: "#0B1F33" }}>Community:</strong>{" "}
                  {founderCommunityName}
                </div>
              ) : null}

              {founderEmail ? (
                <div>
                  <strong style={{ color: "#0B1F33" }}>Email:</strong>{" "}
                  {founderEmail}
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        <div
          style={{
            position: "relative",
            zIndex: 1,
          }}
        >
          <div
            style={{
              display: "grid",
              gap: 18,
              width: innerRailWidth,
              margin: "0 auto",
            }}
          >
          {err ? (
            <div style={{ marginBottom: 16, ...compactActionRail() }}>
              <div style={noticeStyle("error")}>{err}</div>
              {activationPath ? (
                <SecondaryButton
                  onClick={openActivationRoute}
                  minWidth={220}
                  stableHeight={52}
                  debugId="login.error.activate-membership"
                  style={supportBtn()}
                >
                  {loginIconText("join-person-plus", "Activate membership", 24)}
                </SecondaryButton>
              ) : null}
            </div>
          ) : null}

          {sessionNotice ? (
            <div
              role="status"
              aria-live="polite"
              style={{
                marginBottom: 16,
                ...noticeStyle("success"),
                display: "grid",
                gridTemplateColumns: "minmax(0, 1fr) auto",
                gap: 12,
                alignItems: "start",
              }}
            >
              <span>{sessionNotice}</span>
              <SubtleButton
                type="button"
                aria-label="Close sign-in message"
                onClick={() => setSessionNotice(null)}
                stableHeight={44}
                minWidth={44}
                debugId="login.session-expired.dismiss"
                style={{
                  width: 44,
                  height: 44,
                  minWidth: 44,
                  padding: 0,
                  borderRadius: 12,
                  border: "1px solid rgba(6,95,70,0.18)",
                  background: "rgba(255,255,255,0.58)",
                  color: "#065F46",
                  fontSize: 24,
                  lineHeight: 1,
                }}
              >
                {String.fromCharCode(215)}
              </SubtleButton>
            </div>
          ) : null}

          {msg ? (
            <div style={{ marginBottom: 16, ...noticeStyle("success") }}>{msg}</div>
          ) : null}

          {passkeyAutoChecking ? (
            <div
              role="status"
              aria-live="polite"
              data-gsn-passkey-auto-sign-in="checking"
              style={{
                marginBottom: 16,
                borderRadius: 22,
                border: "1px solid rgba(243,208,106,0.30)",
                background: "linear-gradient(180deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.045) 100%)",
                color: "#F8FBFF",
                padding: "18px 16px",
                textAlign: "center",
                fontWeight: 850,
                lineHeight: 1.45,
                boxShadow: "0 18px 34px rgba(0,8,18,0.18)",
              }}
            >
              Checking for your GSN passkey. Confirm with your phone screen lock if your device asks.
            </div>
          ) : null}

          {passkeyAvailable && !passkeyAutoChecking ? (
            <div
              style={{
                marginBottom: 16,
                borderRadius: 22,
                border: "1px solid rgba(243,208,106,0.42)",
                background: "linear-gradient(180deg, rgba(243,208,106,0.13) 0%, rgba(255,255,255,0.06) 100%)",
                padding: "14px 16px 12px",
                boxShadow: "0 18px 34px rgba(0,8,18,0.18)",
              }}
            >
              <SecondaryButton
                type="button"
                onClick={handlePasskeySignIn}
                disabled={busy || passkeyBusy || recoveryBusy}
                stableHeight={54}
                fullWidth
                debugId="login.passkey.sign-in"
                style={{
                  borderColor: "rgba(243,208,106,0.72)",
                  color: "#FFF7D6",
                  background: "rgba(243,208,106,0.14)",
                  fontWeight: 950,
                  fontSize: 16,
                }}
              >
                {passkeyBusy ? "Waiting for your device..." : "Sign in with passkey"}
              </SecondaryButton>
              <div style={{ marginTop: 8, textAlign: "center", color: "rgba(235,243,252,0.78)", fontSize: 12, lineHeight: 1.4 }}>
                Use your device screen lock or security key. Password and recovery remain available.
              </div>
            </div>
          ) : null}

          <form
            onSubmit={onSubmit}
            autoComplete="on"
            hidden={passkeyAutoChecking}
            aria-hidden={passkeyAutoChecking}
          >
            <div
              style={{
                borderRadius: 26,
                border: "1px solid rgba(243,208,106,0.24)",
                background:
                  "linear-gradient(180deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.045) 100%)",
                boxShadow:
                  "0 24px 46px rgba(0,8,18,0.26), inset 0 1px 0 rgba(255,255,255,0.12), inset 0 -12px 24px rgba(6,18,35,0.12)",
                padding: isCompact ? 18 : 22,
                overflow: "hidden",
              }}
            >
            <div
              data-gsn-sign-in-form="text-first"
              style={{
                display: "grid",
                gap: 14,
                gridTemplateColumns: "1fr",
              }}
            >
              <div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "minmax(0, 1fr)",
                    alignItems: "center",
                    borderRadius: 18,
                    border: "1px solid rgba(220,231,243,0.32)",
                    background:
                      "linear-gradient(180deg, rgba(8,26,47,0.82) 0%, rgba(7,22,38,0.82) 100%)",
                    boxShadow:
                      "inset 0 1px 0 rgba(255,255,255,0.09), 0 12px 22px rgba(0,8,18,0.14)",
                    padding: "0 4px",
                  }}
                >
                  <input
                    id="gsn-sign-in-identifier"
                    name="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    aria-label="Phone number, email, or GSN ID"
                    placeholder="Enter phone, email, or GSN ID"
                    autoComplete="username webauthn"
                    inputMode="text"
                    autoCapitalize="none"
                    spellCheck={false}
                    style={{
                      ...inputStyle(),
                      border: "none",
                      boxShadow: "none",
                      background: "transparent",
                      color: "#F8FBFF",
                      minHeight: 52,
                    }}
                  />
                </div>
              </div>

              <div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "minmax(0, 1fr) 48px",
                    alignItems: "center",
                    columnGap: 2,
                    borderRadius: 18,
                    border: "1px solid rgba(220,231,243,0.32)",
                    background:
                      "linear-gradient(180deg, rgba(8,26,47,0.82) 0%, rgba(7,22,38,0.82) 100%)",
                    boxShadow:
                      "inset 0 1px 0 rgba(255,255,255,0.09), 0 12px 22px rgba(0,8,18,0.14)",
                    padding: "0 4px",
                  }}
                >
                  <input
                    id="gsn-sign-in-password"
                    name="password"
                    type={passwordVisible ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    aria-label="Password"
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    style={{
                      ...inputStyle(),
                      border: "none",
                      boxShadow: "none",
                      background: "transparent",
                      color: "#F8FBFF",
                      minHeight: 52,
                    }}
                  />
                  <SubtleButton
                    type="button"
                    onClick={() => setPasswordVisible((current) => !current)}
                    aria-label={passwordVisible ? "Hide password" : "Show password"}
                    title={passwordVisible ? "Hide password" : "Show password"}
                    debugId="login.password.visibility-toggle"
                    stableHeight={42}
                    minWidth={42}
                    style={passwordRevealButtonStyle(true)}
                  >
                    <PasswordEyeGlyph hidden={!passwordVisible} />
                  </SubtleButton>
                </div>
              </div>
            </div>

            <div
              style={{
                marginTop: 12,
                display: "flex",
                justifyContent: "center",
              }}
            >
              <PrimaryButton
                type="submit"
                busy={busy}
                busyLabel="Signing in..."
                fullWidth
                stableHeight={54}
                debugId="login.submit"
                style={primaryBtn(busy)}
              >
                Sign in to GSN
              </PrimaryButton>
            </div>

            <details style={quietDisclosureStyle()}>
              <StableDisclosureSummary
                debugId="login.secondary-options.toggle"
                style={quietDisclosureSummaryStyle()}
              >
                Help
              </StableDisclosureSummary>
              <div
                style={{
                  marginTop: 6,
                  display: "grid",
                  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                  gap: 8,
                }}
              >
                <SecondaryButton
                  type="button"
                  onClick={() => {
                    setSupportOpen((current) => !current);
                    setRecoveryOpen(false);
                  }}
                  disabled={busy || recoveryBusy}
                  stableHeight={44}
                  debugId="login.support.open"
                  style={quietSecondaryActionStyle()}
                >
                  Sign-in support
                </SecondaryButton>
                <SecondaryButton
                  type="button"
                  onClick={openRecoveryLane}
                  disabled={busy || recoveryBusy}
                  stableHeight={44}
                  debugId="login.password-recovery.open"
                  style={quietSecondaryActionStyle()}
                >
                  Forgot password
                </SecondaryButton>
                <SecondaryButton
                  onClick={openActivationRoute}
                  disabled={busy}
                  stableHeight={44}
                  debugId="login.activate-approved"
                  style={quietSecondaryActionStyle()}
                >
                  Activate membership
                </SecondaryButton>
                <SecondaryButton
                  onClick={openCreateRoute}
                  disabled={busy}
                  stableHeight={44}
                  debugId="login.start-community"
                  style={quietSecondaryActionStyle()}
                >
                  Start a new community
                </SecondaryButton>
              </div>
            </details>

            {supportOpen ? (
              <div
                style={{
                  ...softCard("#F8FBFF"),
                  marginTop: 14,
                  display: "grid",
                  gap: 12,
                  color: "#0B1F33",
                }}
              >
                <div style={{ display: "grid", gap: 5 }}>
                  <div style={{ fontSize: 18, fontWeight: 1000 }}>
                    Sign-in help
                  </div>
                  <div style={{ ...helperText(), fontSize: 13.5 }}>
                    Send your GSN ID, phone number, community, and a screenshot.
                    Never send your password.
                  </div>
                </div>
                <div
                  style={{
                    display: "grid",
                    gap: 10,
                    gridTemplateColumns: isCompact
                      ? "1fr"
                      : "repeat(2, minmax(0, 1fr))",
                  }}
                >
                  <StableCtaLink
                    to={signInSupportWhatsAppUrl(recoverySupportMessage)}
                    target="_blank"
                    rel="noreferrer"
                    stableHeight={50}
                    debugId="login.support.whatsapp"
                    style={{
                      ...supportBtn(),
                      background:
                        "linear-gradient(180deg, #ECFDF5 0%, #D1FAE5 100%)",
                      border: "1px solid rgba(22,101,52,0.20)",
                      color: "#065F46",
                    }}
                  >
                    {loginIconText("community", "WhatsApp support", 22)}
                  </StableCtaLink>
                  <StableCtaLink
                    to={signInSupportEmailUrl(recoverySupportMessage)}
                    stableHeight={50}
                    debugId="login.support.email"
                    style={{
                      ...supportBtn(),
                      background:
                        "linear-gradient(180deg, #FFFFFF 0%, #EAF3FF 100%)",
                      border: "1px solid rgba(28,76,126,0.16)",
                      color: "#123055",
                    }}
                  >
                    {loginIconText("document", "Email support", 22)}
                  </StableCtaLink>
                </div>
                <div
                  style={{
                    ...helperText(),
                    fontSize: 12.5,
                    color: "#526579",
                    lineHeight: 1.55,
                  }}
                >
                  WhatsApp: {GSN_SIGN_IN_SUPPORT_WHATSAPP_NUMBER}. Email:{" "}
                  {GSN_SIGN_IN_SUPPORT_EMAIL}.
                </div>
              </div>
            ) : null}

            {recoveryOpen ? (
              <div
                style={{
                  ...softCard("#F8FBFF"),
                  marginTop: 14,
                  display: "grid",
                  gap: 12,
                  color: "#0B1F33",
                }}
              >
                <div style={{ display: "grid", gap: 5 }}>
                  <div style={{ fontSize: 18, fontWeight: 1000 }}>
                    Recover your password
                  </div>
                  <div style={{ color: "#526579", fontSize: 13.5, lineHeight: 1.55 }}>
                    Enter your GSN ID, account phone number, and recovery answers.
                  </div>
                </div>

                {recoveryError ? (
                  <div style={noticeStyle("error")}>{recoveryError}</div>
                ) : null}
                {recoveryManualReview ? (
                  <div style={noticeStyle("warning")}>
                    <div style={{ fontWeight: 1000, marginBottom: 6 }}>
                      {recoveryManualReview.title}
                    </div>
                    <div>{recoveryManualReview.message}</div>
                    <div style={{ marginTop: 8 }}>
                      <strong>First step:</strong> {recoveryManualReview.firstStep}
                    </div>
                    <div style={{ marginTop: 8 }}>
                      <strong>Owner/support review:</strong> Open Identity Risk,
                      check the phone lineage, match the GSN ID, confirm owner
                      proof, then issue a temporary password from the admin control.
                    </div>
                    <div
                      style={{
                        marginTop: 12,
                        display: "grid",
                        gridTemplateColumns: isCompact
                          ? "1fr"
                          : "repeat(2, minmax(0, 1fr))",
                        gap: 10,
                      }}
                    >
                      <SecondaryButton
                        type="button"
                        stableHeight={48}
                        debugId="login.password-recovery.copy-review-packet"
                        style={{
                          ...supportBtn(),
                          background:
                            "linear-gradient(180deg, #FFFFFF 0%, #F9FBFF 100%)",
                          border: "1px solid rgba(146,64,14,0.20)",
                          color: "#7C2D12",
                        }}
                        onClick={() => void copyRecoveryReviewPacket()}
                      >
                        {loginIconText("document", "Copy review packet", 21)}
                      </SecondaryButton>
                      <StableCtaLink
                        to={recoveryAdminPath}
                        stableHeight={48}
                        debugId="login.password-recovery.admin-review"
                        style={{
                          ...supportBtn(),
                          background:
                            "linear-gradient(180deg, #F0FDF4 0%, #DCFCE7 100%)",
                          border: "1px solid rgba(22,101,52,0.20)",
                          color: "#166534",
                        }}
                      >
                        {loginIconText("shield", "Owner/admin review", 21)}
                      </StableCtaLink>
                    </div>
                    {recoveryReviewCopyStatus ? (
                      <div style={{ marginTop: 8, fontWeight: 900 }}>
                        {recoveryReviewCopyStatus}
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {recoveryMessage ? (
                  <div style={noticeStyle("success")}>{recoveryMessage}</div>
                ) : null}

                {recoveryStep === "claim" ? (
                  <div style={{ display: "grid", gap: 10 }}>
                    <input
                      value={recoveryGsnId}
                      onChange={(event) => {
                        setRecoveryGsnId(event.target.value);
                        setRecoveryReviewCopyStatus("");
                      }}
                      aria-label="GSN ID for password recovery"
                      placeholder="GSN ID, for example GSN-U-B7AC7BC0"
                      autoComplete="username"
                      style={inputStyle()}
                    />
                    <input
                      value={recoveryPhone}
                      onChange={(event) => {
                        setRecoveryPhone(event.target.value);
                        setRecoveryReviewCopyStatus("");
                      }}
                      aria-label="Phone number for password recovery"
                      placeholder="Phone number on the account"
                      autoComplete="tel"
                      inputMode="tel"
                      style={inputStyle()}
                    />
                    <PrimaryButton
                      type="button"
                      busy={recoveryBusy}
                      busyLabel="Checking..."
                      stableHeight={52}
                      debugId="login.password-recovery.start"
                      style={primaryBtn(recoveryBusy)}
                      onClick={beginPasswordRecovery}
                    >
                      {loginIconText("id", "Check recovery", 22)}
                    </PrimaryButton>
                  </div>
                ) : (
                  <div style={{ display: "grid", gap: 10 }}>
                    {recoveryPrompts.map((prompt, index) => (
                      <input
                        key={`recovery-answer-${index}`}
                        value={recoveryAnswers[index] || ""}
                        onChange={(event) =>
                          setRecoveryAnswers((current) => {
                            const next = [...current];
                            next[index] = event.target.value;
                            return next;
                          })
                        }
                        aria-label={`Recovery answer ${index + 1}`}
                        placeholder={prompt || `Recovery answer ${index + 1}`}
                        autoComplete="off"
                        style={inputStyle()}
                      />
                    ))}
                    <div style={passwordFieldShellStyle()}>
                      <input
                        type={recoveryNewPasswordVisible ? "text" : "password"}
                        value={recoveryNewPassword}
                        onChange={(event) => setRecoveryNewPassword(event.target.value)}
                        aria-label="New password"
                        placeholder="New password"
                        autoComplete="new-password"
                        style={inputStyle()}
                      />
                      <SubtleButton
                        type="button"
                        onClick={() =>
                          setRecoveryNewPasswordVisible((current) => !current)
                        }
                        aria-label={
                          recoveryNewPasswordVisible
                            ? "Hide new password"
                            : "Show new password"
                        }
                        title={
                          recoveryNewPasswordVisible
                            ? "Hide new password"
                            : "Show new password"
                        }
                        debugId="login.password-recovery.new-password-toggle"
                        stableHeight={42}
                        minWidth={42}
                        style={passwordRevealButtonStyle(false)}
                      >
                        <PasswordEyeGlyph hidden={!recoveryNewPasswordVisible} />
                      </SubtleButton>
                    </div>
                    <div style={passwordFieldShellStyle()}>
                      <input
                        type={recoveryConfirmPasswordVisible ? "text" : "password"}
                        value={recoveryConfirmPassword}
                        onChange={(event) => setRecoveryConfirmPassword(event.target.value)}
                        aria-label="Confirm new password"
                        placeholder="Confirm new password"
                        autoComplete="new-password"
                        style={inputStyle()}
                      />
                      <SubtleButton
                        type="button"
                        onClick={() =>
                          setRecoveryConfirmPasswordVisible((current) => !current)
                        }
                        aria-label={
                          recoveryConfirmPasswordVisible
                            ? "Hide confirm new password"
                            : "Show confirm new password"
                        }
                        title={
                          recoveryConfirmPasswordVisible
                            ? "Hide confirm new password"
                            : "Show confirm new password"
                        }
                        debugId="login.password-recovery.confirm-password-toggle"
                        stableHeight={42}
                        minWidth={42}
                        style={passwordRevealButtonStyle(false)}
                      >
                        <PasswordEyeGlyph hidden={!recoveryConfirmPasswordVisible} />
                      </SubtleButton>
                    </div>
                    <PrimaryButton
                      type="button"
                      busy={recoveryBusy}
                      busyLabel="Resetting..."
                      stableHeight={52}
                      debugId="login.password-recovery.reset"
                      style={primaryBtn(recoveryBusy)}
                      onClick={completePasswordRecovery}
                    >
                      {loginIconText("lock", "Reset password", 22)}
                    </PrimaryButton>
                    <SecondaryButton
                      type="button"
                      disabled={recoveryBusy}
                      stableHeight={50}
                      debugId="login.password-recovery.back"
                      style={supportBtn()}
                      onClick={() => {
                        setRecoveryStep("claim");
                        setRecoveryPrompts([]);
                        setRecoveryAnswers(["", "", ""]);
                        setRecoveryNewPasswordVisible(false);
                        setRecoveryConfirmPasswordVisible(false);
                        setRecoveryMessage(null);
                        setRecoveryError(null);
                        setRecoveryManualReview(null);
                      }}
                    >
                      {loginIconText("navigation", "Use different details", 22)}
                    </SecondaryButton>
                  </div>
                )}
              </div>
            ) : null}
            </div>
          </form>

          <GsnInstallPrompt
            tone="dark"
            compact={isCompact}
            surface="login"
            autoDismissMs={LOGIN_SHORTCUT_REMINDER_MS}
            dismissible
          />

          </div>
        </div>
      </div>
    </div>
  );
}
