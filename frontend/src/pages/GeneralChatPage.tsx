import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import PageTopNav from "../components/PageTopNav";
import {
  acceptDirectChat,
  blockDirectChat,
  createDirectChat,
  createMarketplaceRequestResponse,
  declineDirectChat,
  listDirectChats,
  listMarketplaceRequestResponses,
  markMarketplaceRequestResponsesRead,
  reportDirectChat,
  terminateDirectChat,
  type DirectChatItem,
  type MarketplaceRequestResponseItem,
} from "../lib/api";

const page: React.CSSProperties = {
  minHeight: "100%",
  padding: "18px 16px 100px",
  background: "linear-gradient(180deg, #061525 0%, #0b2740 52%, #eef5fb 52%, #f8fbff 100%)",
};

const card: React.CSSProperties = {
  borderRadius: 24,
  padding: 18,
  background: "#ffffff",
  border: "1px solid rgba(107, 174, 222, 0.38)",
  boxShadow: "0 16px 34px rgba(2, 24, 45, 0.16)",
};

function makeClientId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `chat-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

function normalizeGsnId(value: unknown): string {
  const raw = String(value || "").trim().toUpperCase();
  if (!raw) return "";
  return raw.startsWith("GSN-") ? `GMFN-${raw.slice(4)}` : raw;
}
export default function GeneralChatPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const requestedClanId = useMemo(() => {
    const value = new URLSearchParams(location.search).get("clan_id");
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }, [location.search]);
  const requestedChatId = useMemo(() => {
    const value = new URLSearchParams(location.search).get("chat_id");
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }, [location.search]);
  const requestedMemberGmfnId = useMemo(() => normalizeGsnId(new URLSearchParams(location.search).get("member_gmfn_id")), [location.search]);
  const [chats, setChats] = useState<DirectChatItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(requestedChatId);
  const [messages, setMessages] = useState<MarketplaceRequestResponseItem[]>([]);
  const [gmfnId, setGmfnId] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const memberLaunchRef = React.useRef("");

  const selected = chats.find((chat) => chat.id === selectedId) || null;

  async function refreshChats(preferredId?: number | null) {
    const next = await listDirectChats();
    setChats(next);
    const target = preferredId ?? selectedId ?? requestedChatId;
    if (target && next.some((chat) => chat.id === target)) {
      setSelectedId(target);
    } else if (!selectedId && next[0]) {
      setSelectedId(next[0].id);
    }
    return next;
  }

  async function refreshMessages(chat: DirectChatItem) {
    if (chat.status !== "accepted") {
      setMessages([]);
      return;
    }
    const next = await listMarketplaceRequestResponses(chat.id);
    setMessages(next);
    await markMarketplaceRequestResponsesRead(chat.id, chat.peer_user_id);
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    (async () => {
      try {
        let next = await listDirectChats();
        if (!active) return;
        let target = requestedChatId && next.some((chat) => chat.id === requestedChatId) ? requestedChatId : null;
        if (!target && requestedMemberGmfnId) {
          const existing = next.find((chat) => normalizeGsnId(chat.peer_gmfn_id) === requestedMemberGmfnId);
          if (existing) {
            target = existing.id;
          } else {
            const launchKey = `${requestedClanId}:${requestedMemberGmfnId}`;
            if (memberLaunchRef.current !== launchKey) {
              memberLaunchRef.current = launchKey;
              try {
                const created = await createDirectChat({ recipient_gmfn_id: requestedMemberGmfnId, clan_id: requestedClanId, client_request_id: makeClientId() });
                target = created.id;
                next = await listDirectChats();
                if (active) setNotice(created.status === "pending" ? "Chat request sent. The other member must accept it first." : "Chat opened.");
              } catch (cause) {
                memberLaunchRef.current = "";
                throw cause;
              }
            }
          }
        }
        if (!target) target = next[0]?.id ?? null;
        setChats(next);
        setSelectedId(target);
      } catch (cause) {
        if (active) setError(String((cause as any)?.message || cause || "Could not load chats."));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [requestedChatId, requestedClanId, requestedMemberGmfnId]);
  useEffect(() => {
    if (!selected) {
      setMessages([]);
      return;
    }
    refreshMessages(selected).catch((cause) => setError(String((cause as any)?.message || cause || "Could not load messages.")));
  }, [selected?.id, selected?.status]);

  async function startChat(event: React.FormEvent) {
    event.preventDefault();
    const target = gmfnId.trim();
    if (!target) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const chat = await createDirectChat({ recipient_gmfn_id: target, clan_id: requestedClanId, client_request_id: makeClientId() });
      setGmfnId("");
      await refreshChats(chat.id);
      setNotice(chat.status === "pending" ? "Chat request sent. The other member must accept it first." : "Chat opened.");
    } catch (cause) {
      setError(String((cause as any)?.message || cause || "Could not start the chat."));
    } finally {
      setBusy(false);
    }
  }

  async function decideChat(chat: DirectChatItem, decision: "accept" | "decline") {
    setBusy(true);
    setError("");
    try {
      const next = decision === "accept" ? await acceptDirectChat(chat.id) : await declineDirectChat(chat.id);
      await refreshChats(next.id);
      setNotice(decision === "accept" ? "Chat accepted. You can now message each other." : "Chat request declined.");
    } catch (cause) {
      setError(String((cause as any)?.message || cause || "Could not update the chat request."));
    } finally {
      setBusy(false);
    }
  }

  async function moderateChat(chat: DirectChatItem, action: "block" | "report" | "terminate") {
    if (action !== "report" && !window.confirm(action === "block" ? "Block this member? They will not be able to continue this chat." : "End this conversation?")) return;
    setBusy(true);
    setError("");
    try {
      if (action === "report") {
        const reason = window.prompt("What should GSN review?", "Unwanted or unsafe contact") || "No reason supplied";
        await reportDirectChat(chat.id, reason);
        setNotice("Report sent to GSN for review.");
      } else {
        const next = action === "block" ? await blockDirectChat(chat.id) : await terminateDirectChat(chat.id);
        await refreshChats(next.id);
        setNotice(action === "block" ? "This chat is blocked." : "This conversation has ended.");
      }
    } catch (cause) {
      setError(String((cause as any)?.message || cause || "Could not update this chat."));
    } finally {
      setBusy(false);
    }
  }

  async function sendMessage(event: React.FormEvent) {
    event.preventDefault();
    if (!selected || selected.status !== "accepted" || !message.trim()) return;
    setBusy(true);
    setError("");
    try {
      await createMarketplaceRequestResponse(selected.id, {
        text: message.trim(),
        client_response_id: makeClientId(),
      });
      setMessage("");
      await refreshMessages(selected);
    } catch (cause) {
      setError(String((cause as any)?.message || cause || "Could not send the message."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={page}>
      <PageTopNav
        sectionLabel="GSN chat"
        title="Private chat"
        subtitle="Talk to a GSN member without starting a sale."
        homeTo="/app/dashboard"
        homeLabel="Dashboard"
        backTo="/app/community"
        backLabel="Community"
      />

      <section style={{ ...card, marginTop: 16 }}>
        <h2 style={{ margin: 0, color: "#112b4a", fontSize: 22 }}>Start a private chat</h2>
        <p style={{ color: "#52677f", lineHeight: 1.55, margin: "8px 0 14px" }}>
          Find an active member by name in the community directory, or use an exact GSN ID to contact someone outside the selected community. They must accept before either person can send messages.
        </p>
        <form onSubmit={startChat} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input
            value={gmfnId}
            onChange={(event) => setGmfnId(event.target.value)}
            placeholder="Enter an exact GSN ID"
            aria-label="GSN ID"
            style={{ flex: "1 1 220px", minHeight: 48, borderRadius: 14, border: "1px solid #b9d0e4", padding: "0 14px", fontSize: 16 }}
          />
          <button type="submit" disabled={busy || !gmfnId.trim()} style={{ minHeight: 48, border: 0, borderRadius: 14, padding: "0 18px", background: "#135fc5", color: "white", fontWeight: 800 }}>
            Send request
          </button>
        </form>
      </section>

      {(error || notice) && (
        <div role={error ? "alert" : "status"} style={{ ...card, marginTop: 12, color: error ? "#9a2d2d" : "#145b43", background: error ? "#fff1f1" : "#effbf5" }}>
          {error || notice}
        </div>
      )}

      <section style={{ ...card, marginTop: 16 }}>
        <h2 style={{ margin: 0, color: "#112b4a", fontSize: 22 }}>Your chats</h2>
        {loading ? <p>Loading chats...</p> : chats.length === 0 ? <p style={{ color: "#52677f" }}>No private chats yet.</p> : (
          <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
            {chats.map((chat) => (
              <button key={chat.id} type="button" onClick={() => { setSelectedId(chat.id); navigate(`/app/chat?chat_id=${chat.id}`); }} style={{ textAlign: "left", borderRadius: 16, border: chat.id === selectedId ? "2px solid #135fc5" : "1px solid #c9dbea", background: "#f7fbff", padding: 14 }}>
                <strong style={{ color: "#112b4a" }}>{chat.peer_display_name}</strong>
                <span style={{ display: "block", color: "#61758b", marginTop: 4 }}>{chat.peer_gmfn_id || "GSN member"} - {chat.status}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      {selected && (
        <section style={{ ...card, marginTop: 16 }}>
          <h2 style={{ margin: 0, color: "#112b4a", fontSize: 22 }}>{selected.peer_display_name}</h2>
          {selected.status === "pending" && selected.role === "recipient" && (
            <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
              <button type="button" disabled={busy} onClick={() => decideChat(selected, "accept")} style={{ border: 0, borderRadius: 12, padding: "12px 16px", background: "#16804f", color: "white", fontWeight: 800 }}>Accept</button>
              <button type="button" disabled={busy} onClick={() => decideChat(selected, "decline")} style={{ border: "1px solid #c4d2df", borderRadius: 12, padding: "12px 16px", background: "white", color: "#314b64", fontWeight: 800 }}>Decline</button>
            </div>
          )}
          {selected.status === "pending" && selected.role === "sender" && <p style={{ color: "#52677f" }}>Waiting for this member to accept your request.</p>}
          {selected.status === "declined" && <p style={{ color: "#9a2d2d" }}>This chat request was declined.</p>}
          {selected.status === "blocked" && <p style={{ color: "#9a2d2d" }}>This chat is blocked. No more messages can be sent.</p>}
          {selected.status === "terminated" && <p style={{ color: "#52677f" }}>This conversation has ended.</p>}
          <details style={{ marginTop: 14 }}>
            <summary style={{ cursor: "pointer", color: "#52677f", fontWeight: 750 }}>Chat controls</summary>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
              {selected.status !== "terminated" && <button type="button" disabled={busy} onClick={() => moderateChat(selected, "terminate")} style={{ border: "1px solid #c4d2df", borderRadius: 12, padding: "10px 12px", background: "white", color: "#314b64", fontWeight: 750 }}>End chat</button>}
              {selected.status !== "blocked" && selected.status !== "terminated" && <button type="button" disabled={busy} onClick={() => moderateChat(selected, "block")} style={{ border: "1px solid #e7b6b6", borderRadius: 12, padding: "10px 12px", background: "#fff7f7", color: "#9a2d2d", fontWeight: 750 }}>Block</button>}
              <button type="button" disabled={busy} onClick={() => moderateChat(selected, "report")} style={{ border: "1px solid #e7b6b6", borderRadius: 12, padding: "10px 12px", background: "#fff7f7", color: "#9a2d2d", fontWeight: 750 }}>Report</button>
            </div>
          </details>
          {selected.status === "accepted" && (
            <>
              <div style={{ display: "grid", gap: 8, margin: "14px 0", maxHeight: 360, overflowY: "auto" }}>
                {messages.length === 0 ? <p style={{ color: "#52677f" }}>No messages yet. Say hello.</p> : messages.map((item) => (
                  <div key={item.id} style={{ display: "flex", width: "100%", minWidth: 0, justifyContent: item.is_mine ? "flex-end" : "flex-start" }}>
                    <div style={{ minWidth: 0, maxWidth: "88%", padding: "10px 13px", borderRadius: 16, background: item.is_mine ? "#dceeff" : "#f1f5f9", color: "#18324c", overflowWrap: "anywhere" }}>
                      {item.text || "Voice or attachment"}
                    </div>
                  </div>
                ))}
              </div>
              <form onSubmit={sendMessage} style={{ display: "flex", gap: 8 }}>
                <input value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Write a message" aria-label="Message" style={{ flex: 1, minHeight: 48, borderRadius: 14, border: "1px solid #b9d0e4", padding: "0 14px", fontSize: 16 }} />
                <button type="submit" disabled={busy || !message.trim()} style={{ minHeight: 48, border: 0, borderRadius: 14, padding: "0 18px", background: "#135fc5", color: "white", fontWeight: 800 }}>Send</button>
              </form>
            </>
          )}
        </section>
      )}
    </main>
  );
}
