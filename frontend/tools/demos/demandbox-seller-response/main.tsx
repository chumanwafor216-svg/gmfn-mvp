import React, { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

type DemoRole = "responder" | "requester-no-reply" | "unrelated";
type VoiceState = "idle" | "recording" | "ready";
type SentMessage =
  | { id: number; kind: "text"; text: string }
  | { id: number; kind: "voice"; durationSeconds: number };

const QUICK_REPLIES = ["I can help.", "Unavailable.", "I need more details."] as const;

declare global {
  interface Window {
    __GSN_SELLER_RESPONSE_DEMO__?: {
      quickReplySelections: string[];
      sentMessages: SentMessage[];
      role: DemoRole;
      productionWrites: 0;
      agreementsCreated: 0;
      tradeRecordsCreated: 0;
    };
  }
}

function queryRole(): DemoRole {
  const value = new URLSearchParams(window.location.search).get("role");
  if (value === "requester-no-reply" || value === "unrelated") return value;
  return "responder";
}

function Waveform({ muted = false }: { muted?: boolean }) {
  const bars = [16, 28, 21, 36, 26, 42, 31, 48, 28, 38, 22, 32, 18];
  return (
    <span className={`waveform${muted ? " waveform--muted" : ""}`} aria-hidden="true">
      {bars.map((height, index) => (
        <span key={`${height}-${index}`} style={{ height }} />
      ))}
    </span>
  );
}

function App() {
  const role = queryRole();
  const [draft, setDraft] = useState("");
  const [voiceState, setVoiceState] = useState<VoiceState>("idle");
  const [selectedQuickReply, setSelectedQuickReply] = useState("");
  const [sentMessages, setSentMessages] = useState<SentMessage[]>([]);
  const [notice, setNotice] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const nextIdRef = useRef(1);
  const quickReplySelectionsRef = useRef<string[]>([]);

  const publishState = (nextMessages = sentMessages) => {
    window.__GSN_SELLER_RESPONSE_DEMO__ = {
      quickReplySelections: [...quickReplySelectionsRef.current],
      sentMessages: nextMessages,
      role,
      productionWrites: 0,
      agreementsCreated: 0,
      tradeRecordsCreated: 0,
    };
  };

  const chooseQuickReply = (value: string) => {
    setDraft(value);
    setSelectedQuickReply(value);
    setVoiceState("idle");
    setNotice("Reply added. You can edit it before sending.");
    quickReplySelectionsRef.current = [...quickReplySelectionsRef.current, value];
    publishState();
    window.setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const startVoice = () => {
    setDraft("");
    setSelectedQuickReply("");
    setVoiceState("recording");
    setNotice("Local demonstration only. Tap Stop when the voice reply is ready.");
  };

  const stopVoice = () => {
    setVoiceState("ready");
    setNotice("Voice reply ready. Nothing has been sent yet.");
  };

  const send = () => {
    const cleanText = draft.trim();
    if (!cleanText && voiceState !== "ready") {
      setNotice("Write a reply or prepare a voice note first.");
      return;
    }

    const message: SentMessage = cleanText
      ? { id: nextIdRef.current++, kind: "text", text: cleanText }
      : { id: nextIdRef.current++, kind: "voice", durationSeconds: 12 };
    const nextMessages = [...sentMessages, message];
    setSentMessages(nextMessages);
    setDraft("");
    setSelectedQuickReply("");
    setVoiceState("idle");
    setNotice("Private reply delivered in this local simulation. No agreement or trade record was created.");
    publishState(nextMessages);
  };

  React.useEffect(() => {
    publishState();
    // This local study intentionally has no network, analytics, or persistence.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="demo-shell" data-demo-shell="isolated" data-demo-role={role}>
      <header className="demo-header">
        <span>GSN LOCAL DESIGN STUDY</span>
        <h1>Seller response simplification</h1>
        <p>Quick replies fill the existing private message. The seller remains in control of editing and sending.</p>
        <div className="simulation-pill">No production route · No messages sent · No trade records</div>
      </header>

      <section className="phone" aria-label="DemandBox private response demonstration">
        <div className="phone-topbar">
          <div>
            <span>DEMAND BOX</span>
            <strong>Private response</strong>
          </div>
          <span className="privacy-badge">🔒 Private</span>
        </div>

        {role === "unrelated" ? (
          <div className="blocked-state" data-permission-state="denied">
            <div className="blocked-state__icon">🔒</div>
            <h2>This request is not available</h2>
            <p>Only an authorised requester or responding community member can open this private exchange.</p>
          </div>
        ) : (
          <div className="phone-content">
            <article className="request-card" data-original-request="visible">
              <div className="request-card__heading">
                <span className="request-avatar">AM</span>
                <div>
                  <span>AMAKA · REQUESTER</span>
                  <strong>Need pumpkin leaves</strong>
                </div>
              </div>
              <p>I need ₦500 worth of fresh pumpkin leaves today. I can collect at the market or arrange a familiar bus.</p>
              <button type="button" className="voice-request" aria-label="Play original request voice note">
                <span className="play-dot">▶</span>
                <Waveform muted />
                <span>0:18</span>
              </button>
            </article>

            <section className="private-thread" aria-label="Private DemandBox conversation">
              <div className="privacy-note">Only Amaka and this responding member can read or play this exchange.</div>

              {sentMessages.length ? (
                <div className="message-list" data-message-list="true">
                  {sentMessages.map((message) => (
                    <article className="message message--seller" key={message.id}>
                      <strong>YOU · SELLER</strong>
                      {message.kind === "text" ? (
                        <p data-sent-text="true">{message.text}</p>
                      ) : (
                        <div className="sent-voice" data-sent-voice="true">
                          <span className="play-dot">▶</span>
                          <Waveform />
                          <span>0:{message.durationSeconds}</span>
                        </div>
                      )}
                      <small>Now</small>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="empty-thread">No private replies yet. Start the conversation below.</div>
              )}
            </section>

            {role === "requester-no-reply" ? (
              <section className="permission-state" data-permission-state="requester-waits">
                <strong>Waiting for a response</strong>
                <p>When a member replies, the requester can answer that person here.</p>
              </section>
            ) : (
              <section className="composer" data-private-composer="enabled">
                <div className="composer__heading">
                  <div>
                    <span>QUICK REPLIES</span>
                    <strong>Choose, edit, then send</strong>
                  </div>
                  <span className="optional-label">Optional</span>
                </div>

                <div className="quick-replies" aria-label="Optional quick replies">
                  {QUICK_REPLIES.map((reply) => (
                    <button
                      type="button"
                      key={reply}
                      className="quick-reply"
                      aria-pressed={selectedQuickReply === reply}
                      data-quick-reply={reply}
                      onClick={() => chooseQuickReply(reply)}
                    >
                      {reply}
                    </button>
                  ))}
                </div>

                <label className="reply-field">
                  <span className="sr-only">Private reply</span>
                  <textarea
                    ref={textareaRef}
                    value={draft}
                    maxLength={1500}
                    placeholder="Write a private reply"
                    data-reply-draft="true"
                    onChange={(event) => {
                      setDraft(event.target.value);
                      setSelectedQuickReply("");
                      setVoiceState("idle");
                    }}
                  />
                </label>

                <div className="voice-controls" data-voice-state={voiceState}>
                  {voiceState === "idle" ? (
                    <button type="button" className="voice-button" data-demo-action="record-voice" onClick={startVoice}>
                      <span className="record-dot" /> Record voice reply
                    </button>
                  ) : voiceState === "recording" ? (
                    <button type="button" className="voice-button voice-button--stop" data-demo-action="stop-voice" onClick={stopVoice}>
                      <span className="stop-square" /> Stop recording
                    </button>
                  ) : (
                    <div className="voice-ready" data-voice-ready="true">
                      <span className="play-dot">▶</span>
                      <Waveform />
                      <span>0:12</span>
                      <button type="button" onClick={() => setVoiceState("idle")}>Remove</button>
                    </div>
                  )}
                </div>

                <button type="button" className="send-button" data-demo-action="send-reply" onClick={send}>
                  Send private reply
                </button>
                <p className="boundary-note">A reply is a message. It is not an agreement, payment or Protected Trade record.</p>
              </section>
            )}

            {notice ? <div className="notice" role="status" data-demo-notice="true">{notice}</div> : null}

            {sentMessages.length ? (
              <section className="customer-preview" data-customer-received="true">
                <span>CUSTOMER VIEW</span>
                <strong>Amaka receives the same private reply</strong>
                <div className="customer-preview__message">
                  {sentMessages.at(-1)?.kind === "text" ? (
                    <p>{(sentMessages.at(-1) as Extract<SentMessage, { kind: "text" }>).text}</p>
                  ) : (
                    <div className="sent-voice">
                      <span className="play-dot">▶</span>
                      <Waveform />
                      <span>0:12</span>
                    </div>
                  )}
                </div>
              </section>
            ) : null}
          </div>
        )}
      </section>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
