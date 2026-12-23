import React, { useEffect, useState } from "react";
import { StableButton } from "./StableButton";
import OriginLink from "./OriginLink";
import {
  bookVaultMeeting,
  createVaultCreatorConversation,
  getAccessToken,
  listVaultComments,
  listVaultEducationalResources,
  listVaultMeetings,
  type VaultComment,
  type VaultEducationalResource,
} from "../lib/api";

type VaultContextPanelProps = {
  token: string;
  returnPath: string;
};

function clientId(prefix: string): string {
  const id = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${id}`.slice(0, 80);
}

export default function VaultContextPanel({ token, returnPath }: VaultContextPanelProps) {
  const [action, setAction] = useState<"comment" | "ask_creator" | null>(null);
  const [message, setMessage] = useState("");
  const [resources, setResources] = useState<VaultEducationalResource[]>([]);
  const [comments, setComments] = useState<VaultComment[]>([]);
  const [meetings, setMeetings] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [bookingMeetingId, setBookingMeetingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let alive = true;
    const meetingsRequest = getAccessToken()
      ? listVaultMeetings(token)
      : Promise.resolve({ ok: true, meetings: [] });
    void Promise.all([listVaultEducationalResources(token), listVaultComments(token), meetingsRequest])
      .then(([resourceResult, commentResult, meetingResult]) => {
        if (!alive) return;
        setResources(Array.isArray(resourceResult?.resources) ? resourceResult.resources : []);
        setComments(Array.isArray(commentResult?.comments) ? commentResult.comments : []);
        setMeetings(Array.isArray(meetingResult?.meetings) ? meetingResult.meetings : []);
      })
      .catch(() => {
        if (!alive) return;
        setResources([]);
        setComments([]);
        setMeetings([]);
      });
    return () => {
      alive = false;
    };
  }, [token]);

  function requireSignIn() {
    if (getAccessToken()) return true;
    window.location.assign(`/login?next=${encodeURIComponent(returnPath)}`);
    return false;
  }

  async function sendMessage(event: React.FormEvent) {
    event.preventDefault();
    if (!action || !message.trim() || busy || !requireSignIn()) return;
    setBusy(true);
    setNotice("");
    try {
      const result = await createVaultCreatorConversation({
        token,
        action,
        message: message.trim(),
        client_request_id: clientId(`vault-${action}`),
      });
      setMessage("");
      setAction(null);
      if (action === "ask_creator" && result?.chat_id) {
        window.location.assign(`/app/chat?chat_id=${encodeURIComponent(String(result.chat_id))}`);
        return;
      }
      setNotice(
        result?.shared
          ? result.reused
            ? "Your learning comment is already recorded for active Vault learners."
            : "Your comment is now visible to active Vault learners."
          : result?.reused
            ? "Your private question is already recorded."
            : "Your private question was sent to the creator."
      );
    } catch (error: any) {
      setNotice(error?.message || "The protected message could not be sent.");
    } finally {
      setBusy(false);
    }
  }

  async function bookMeeting(meetingId: string) {
    if (bookingMeetingId || !requireSignIn()) return;
    setBookingMeetingId(meetingId);
    setNotice("");
    try {
      const result = await bookVaultMeeting({ token, meetingId, reminderOptIn: true });
      setMeetings((current) => current.map((meeting) => (
        String(meeting.meeting_id) === meetingId
          ? { ...meeting, booking_status: "confirmed", booking_id: result?.booking_id, reminder_opt_in: true, join_available: false, external_meeting_url: null }
          : meeting
      )));
      setNotice(result?.message || "You are booked for this teaching session.");
    } catch (error: any) {
      setNotice(error?.message || "The teaching session could not be booked.");
    } finally {
      setBookingMeetingId(null);
    }
  }

  return (
    <section
      aria-label="Vault learning and creator controls"
      style={{
        marginTop: 14,
        padding: 14,
        borderRadius: 16,
        border: "1px solid rgba(212,175,55,0.18)",
        background: "rgba(248,251,255,0.96)",
        color: "#0B1F33",
      }}
    >
      <div style={{ fontWeight: 950, fontSize: 16 }}>Continue learning</div>
      <div style={{ marginTop: 6, color: "#51657A", fontSize: 13, lineHeight: 1.45 }}>
        Comment is shared only with active learners holding access to this Vault lesson. Ask Creator opens a private chat with the creator.
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
        <StableButton kind="secondary" stableHeight={40} debugId="vault.context.comment" onClick={() => setAction("comment")}>
          Comment
        </StableButton>
        <StableButton kind="secondary" stableHeight={40} debugId="vault.context.ask-creator" onClick={() => setAction("ask_creator")}>
          Ask Creator
        </StableButton>
      </div>
      {action ? (
        <form onSubmit={(event) => void sendMessage(event)} style={{ marginTop: 12, display: "grid", gap: 8 }}>
          <label style={{ fontWeight: 850, fontSize: 13 }} htmlFor="vault-context-message">
            {action === "comment" ? "Your shared learning comment" : "Your private question to the creator"}
          </label>
          <textarea
            id="vault-context-message"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            maxLength={2000}
            rows={4}
            required
            style={{ borderRadius: 12, border: "1px solid #CBD5E1", padding: 10, font: "inherit", resize: "vertical" }}
          />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <StableButton kind="primary" stableHeight={40} busy={busy} debugId="vault.context.send" type="submit">
              Send securely
            </StableButton>
            <StableButton kind="secondary" stableHeight={40} disabled={busy} debugId="vault.context.cancel" type="button" onClick={() => setAction(null)}>
              Cancel
            </StableButton>
          </div>
        </form>
      ) : null}
      {comments.length ? (
        <div style={{ marginTop: 18, display: "grid", gap: 8 }}>
          <div style={{ fontWeight: 900 }}>Learning discussion</div>
          {comments.map((comment) => (
            <article key={comment.id} style={{ padding: 10, borderRadius: 12, background: "#EEF4FB" }}>
              <strong>{comment.author_display_name}</strong>
              <div style={{ marginTop: 4, lineHeight: 1.4 }}>{comment.message}</div>
              {comment.responses.map((response) => (
                <div key={response.id} style={{ marginTop: 8, paddingLeft: 10, borderLeft: "2px solid #CBD5E1" }}>
                  <strong>{response.author_display_name}</strong>
                  <div style={{ marginTop: 3, lineHeight: 1.4 }}>{response.message}</div>
                </div>
              ))}
            </article>
          ))}
        </div>
      ) : null}
      {resources.length ? (
        <div style={{ marginTop: 18, display: "grid", gap: 8 }}>
          <div style={{ fontWeight: 900 }}>Lesson materials</div>
          {resources.map((resource) => (
            <OriginLink
              key={resource.id}
              to={resource.delivery_url || "#"}
              target={resource.delivery_url ? "_blank" : undefined}
              rel={resource.delivery_url ? "noreferrer" : undefined}
              style={{ padding: 10, borderRadius: 12, background: "#EEF4FB", color: "#0B1F33", textDecoration: "none" }}
            >
              <strong>{resource.title}</strong>
              <span style={{ display: "block", color: "#51657A", fontSize: 12, marginTop: 3 }}>
                {resource.resource_kind}{resource.access_mode === "protected" ? " · protected access" : " · free resource"}
              </span>
              {resource.description ? <span style={{ display: "block", marginTop: 4, fontSize: 13 }}>{resource.description}</span> : null}
            </OriginLink>
          ))}
        </div>
      ) : null}
      {meetings.filter((meeting) => String(meeting.status || meeting.meeting_status || "scheduled") !== "cancelled").length ? (
        <div style={{ marginTop: 18, display: "grid", gap: 8 }}>
          <div style={{ fontWeight: 900 }}>Scheduled teaching</div>
          {meetings
            .filter((meeting) => String(meeting.status || meeting.meeting_status || "scheduled") !== "cancelled")
            .map((meeting) => (
              <article key={String(meeting.meeting_id)} style={{ padding: 10, borderRadius: 12, background: "#EEF4FB" }}>
                <strong>{meeting.title}</strong>
                <div style={{ marginTop: 4, color: "#51657A", fontSize: 12 }}>
                  {meeting.scheduled_at ? new Date(meeting.scheduled_at).toLocaleString() : "Time to be confirmed"}
                  {meeting.meeting_provider ? ` · ${meeting.meeting_provider}` : ""}
                </div>
                {meeting.external_meeting_url && meeting.join_available ? (
                  <OriginLink to={meeting.external_meeting_url} data-cta-id={`vault.context.join.${String(meeting.meeting_id)}`} target="_blank" rel="noreferrer" style={{ display: "inline-block", marginTop: 8, color: "#0B5CAD", fontWeight: 900 }}>
                    Join now
                  </OriginLink>
                ) : meeting.booking_status === "confirmed" ? (
                  <div style={{ marginTop: 8, color: "#176B45", fontWeight: 900 }}>You&apos;re booked · the join link appears shortly before the session.</div>
                ) : (
                  <StableButton
                    kind="primary"
                    stableHeight={38}
                    busy={bookingMeetingId === String(meeting.meeting_id)}
                    debugId={`vault.context.book.${String(meeting.meeting_id)}`}
                    onClick={() => void bookMeeting(String(meeting.meeting_id))}
                  >
                    Book a place
                  </StableButton>
                )}
              </article>
            ))}
        </div>
      ) : null}
      {notice ? <div role="status" style={{ marginTop: 10, color: "#51657A", fontSize: 12, fontWeight: 800 }}>{notice}</div> : null}
    </section>
  );
}
