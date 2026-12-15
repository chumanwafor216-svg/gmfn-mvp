import { FormEvent, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { StableButton, StableCtaLink } from "../components/StableButton";
import { CommunityEntryShell, EntryNotice, entryFieldStyle, entryLabelStyle } from "../components/CommunityEntryShell";
import {
  claimPublicGuestEnquiry,
  getAccessToken,
  getPublicGuestEnquiry,
  recoverPublicGuestEnquiryAccess,
  renewPublicGuestEnquiryAccess,
  sendPublicGuestMessage,
  type PublicGuestEnquiryView,
} from "../lib/api";
import { syncPublicGuestWebPushSubscription } from "../lib/webPush";
import { brandHelperText, gmfnBrand } from "../styles/gmfnBrand";

function errorMessage(error: any): string {
  const detail = error?.detail || error?.response?.detail;
  return String(detail?.message || detail || error?.message || "This guest enquiry is not available.");
}

function clientMessageId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `guest-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

export default function PublicGuestEnquiryPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { publicId = "" } = useParams();
  const guestToken = useMemo(() => {
    const hash = String(location.hash || "").replace(/^#/, "");
    const hashToken = new URLSearchParams(hash).get("token") || "";
    if (hashToken) return hashToken;
    try {
      return window.localStorage.getItem(`gsn.public-guest-token.${publicId}`) || "";
    } catch {
      return "";
    }
  }, [location.hash, publicId]);
  const [view, setView] = useState<PublicGuestEnquiryView | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function enableReplyNotifications() {
    if (!guestToken || !publicId) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await syncPublicGuestWebPushSubscription({
        publicId,
        guestToken,
        requestPermission: true,
      });
      if (result.ok) {
        try {
          window.localStorage.setItem(`gsn.public-guest-token.${publicId}`, guestToken);
        } catch {
          // The private link remains usable even when local storage is unavailable.
        }
        setNotice("This browser will notify you when the merchant replies. The notification does not contain your private access token.");
      } else if (result.status === "permission-denied") {
        setError("Browser notifications are blocked. Allow notifications for GSN in browser settings, then try again.");
      } else if (result.status === "not-configured") {
        setError("Guest notifications are not enabled on this environment yet. Keep this private link and check it again later.");
      } else if (result.status === "unsupported") {
        setError("This browser does not support background reply notifications. Keep this private link and check it again later.");
      } else {
        setError(result.message || "Guest notification registration could not be completed.");
      }
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    if (!publicId || !guestToken) return;
    try {
      const nextView = await getPublicGuestEnquiry(publicId, guestToken);
      setView(nextView);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  async function recover() {
    setBusy(true);
    setError("");
    try {
      const result = await recoverPublicGuestEnquiryAccess(publicId);
      window.location.replace(result.guest_access_url);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function renew() {
    setBusy(true);
    setError("");
    try {
      const result = await renewPublicGuestEnquiryAccess(publicId, guestToken);
      window.location.replace(result.guest_access_url);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (guestToken && location.hash) {
      try {
        window.localStorage.removeItem(`gsn.public-guest-token.${publicId}`);
      } catch {
        // Continue using the token in the URL when storage is unavailable.
      }
    }
    void refresh();
    if (!guestToken) return undefined;
    const interval = window.setInterval(() => void refresh(), 30_000);
    return () => window.clearInterval(interval);
  }, [publicId, guestToken]);

  async function sendMessage(event: FormEvent) {
    event.preventDefault();
    if (!text.trim() || !guestToken) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await sendPublicGuestMessage(publicId, guestToken, {
        client_message_id: clientMessageId(),
        text: text.trim(),
      });
      setText("");
      setNotice("Message sent. Keep this private link to see the merchant reply.");
      await refresh();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function claim() {
    if (!guestToken) return;
    setBusy(true);
    setError("");
    try {
      const result = await claimPublicGuestEnquiry(publicId, guestToken);
      try {
        window.localStorage.removeItem(`gsn.public-guest-token.${publicId}`);
      } catch {
        // Server-side claim and revocation remain authoritative.
      }
      navigate(result.conversation_path);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <CommunityEntryShell
      eyebrow="Private enquiry"
      title={view ? view.offer_name : "Open your enquiry"}
      summary="This short-lived link is limited to this enquiry. It does not expose private shop, community, or member information."
      backTo="/discover"
      backLabel="Back to discovery"
      exitLabel={null}
    >
      {!guestToken ? <EntryNotice tone="error">This link is missing its private access token. Recover it after signing in with the verified phone used for the enquiry.</EntryNotice> : null}
      {error ? <EntryNotice tone="error">{error}</EntryNotice> : null}
      {notice ? <EntryNotice tone="success">{notice}</EntryNotice> : null}
      {!guestToken ? (
        getAccessToken() ? (
          <StableButton type="button" kind="primary" fullWidth busy={busy} busyLabel="Recovering..." onClick={() => void recover()}>Recover private link</StableButton>
        ) : (
          <StableCtaLink to={`/login?next=${encodeURIComponent(`${location.pathname}${location.search}`)}`} kind="primary" fullWidth>Sign in to recover</StableCtaLink>
        )
      ) : null}
      {error && !view && guestToken && getAccessToken() ? (
        <StableButton type="button" kind="primary" fullWidth busy={busy} busyLabel="Recovering..." onClick={() => void recover()}>Recover private link after sign-in</StableButton>
      ) : null}
      {view ? (
        <div style={{ display: "grid", gap: 14 }}>
          <section style={{ padding: 16, borderRadius: 18, background: "#F5F8FC", border: `1px solid ${gmfnBrand.colors.line}` }}>
            <strong style={{ color: gmfnBrand.colors.ink }}>{view.shop_name}</strong>
            <div style={{ ...brandHelperText(), marginTop: 7 }}>Quantity: {view.quantity} · Area: {view.buyer_area}</div>
            {view.message ? <p style={{ ...brandHelperText(), marginBottom: 0 }}>{view.message}</p> : null}
          </section>
          <section style={{ padding: 14, borderRadius: 16, border: `1px solid ${gmfnBrand.colors.line}`, background: "#F5F8FC" }}>
            <strong style={{ color: gmfnBrand.colors.ink }}>Merchant reply notifications</strong>
            <p style={{ ...brandHelperText(), margin: "7px 0 12px" }}>Opt in on this browser to receive a generic alert when the merchant replies. GSN does not put your private access token or enquiry text in the notification.</p>
            <StableButton type="button" kind="secondary" fullWidth busy={busy} busyLabel="Enabling..." onClick={() => void enableReplyNotifications()}>Notify me when merchant replies</StableButton>
          </section>
          <section aria-label="Enquiry messages" style={{ display: "grid", gap: 8 }}>
            {view.messages.length ? view.messages.map((message) => (
              <div key={message.id} style={{ justifySelf: message.direction === "guest" ? "end" : "start", maxWidth: "88%", padding: "10px 12px", borderRadius: 14, background: message.direction === "guest" ? "#E9F3FF" : "#FFF7DF", color: gmfnBrand.colors.ink }}>
                <strong style={{ display: "block", fontSize: 11 }}>{message.direction === "guest" ? "You" : view.shop_name}</strong>
                <div style={{ marginTop: 4, lineHeight: 1.45 }}>{message.text}</div>
              </div>
            )) : <div style={{ ...brandHelperText() }}>No reply yet. You can send one short follow-up below.</div>}
          </section>
          {!view.claimed ? (
            <form onSubmit={sendMessage} style={{ display: "grid", gap: 10 }}>
              <label style={entryLabelStyle}>Message merchant<textarea value={text} onChange={(event) => setText(event.target.value)} rows={3} maxLength={1500} style={{ ...entryFieldStyle, resize: "vertical" }} placeholder="Ask about availability, timing, or collection." /></label>
              <StableButton type="submit" kind="primary" fullWidth busy={busy} busyLabel="Sending..." disabled={!guestToken || !text.trim()}>Send message</StableButton>
            </form>
          ) : null}
          <section style={{ padding: 14, borderRadius: 16, border: `1px solid ${gmfnBrand.colors.line}`, background: "#FFFDF5" }}>
            {view.guest_access_expires_at ? <p style={{ ...brandHelperText(), margin: "0 0 10px" }}>Private link active until {new Date(view.guest_access_expires_at).toLocaleString()}.</p> : null}
            <StableButton type="button" kind="secondary" fullWidth busy={busy} busyLabel="Renewing..." onClick={() => void renew()}>Renew private link</StableButton>
          </section>
          <section style={{ padding: 14, borderRadius: 16, border: `1px solid ${gmfnBrand.colors.line}`, background: "#FFFDF5" }}>
            <strong style={{ color: gmfnBrand.colors.ink }}>Continue securely in GSN</strong>
            <p style={{ ...brandHelperText(), margin: "7px 0 12px" }}>To use identity checks, protected conversation controls, and Protected Sales, claim this enquiry with the GSN account whose verified phone matches the contact you gave the merchant.</p>
            {getAccessToken() ? <StableButton type="button" kind="primary" fullWidth busy={busy} busyLabel="Claiming..." onClick={() => void claim()}>Claim enquiry and continue</StableButton> : <StableCtaLink to={`/login?next=${encodeURIComponent(`${location.pathname}${location.search}${location.hash}`)}`} kind="primary" fullWidth>Sign in to claim</StableCtaLink>}
          </section>
        </div>
      ) : null}
    </CommunityEntryShell>
  );
}
