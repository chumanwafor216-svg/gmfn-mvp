import React from "react";
import { useNavigate } from "react-router-dom";
import { getSelectedClanId } from "../lib/api";
import { APP_ROUTES } from "../lib/appRoutes";

type Props = { communityId?: number | null; isCompact: boolean };

function ChatBubbleIcon({ size = 34 }: { size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 32 32" fill="none"><path d="M5.5 7.5h14a5 5 0 0 1 5 5v5a5 5 0 0 1-5 5h-7.8l-4.9 3v-3.8a5 5 0 0 1-6.3-4.8v-4.4a5 5 0 0 1 5-5Z" fill="currentColor"/><path d="M14.5 8.5v-1a4 4 0 0 1 4-4h7a4 4 0 0 1 4 4v3.4a4 4 0 0 1-2.3 3.6v3.2l-3.1-2.2" stroke="#0B4D7A" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"/><circle cx="9" cy="15" r="1.2" fill="#0B4D7A"/><circle cx="13" cy="15" r="1.2" fill="#0B4D7A"/><circle cx="17" cy="15" r="1.2" fill="#0B4D7A"/></svg>;
}

export default function GeneralChatFloatingButton({ communityId, isCompact }: Props) {
  const navigate = useNavigate();
  function openChatDirectory() {
    const selectedId = Number(getSelectedClanId() || communityId || 0);
    navigate(selectedId ? `${APP_ROUTES.CHAT}?clan_id=${encodeURIComponent(String(selectedId))}` : APP_ROUTES.COMMUNITY);
  }
  return <button type="button" data-gsn-general-chat-floating="true" aria-label="Open General Chat members directory" title="General Chat" onClick={openChatDirectory} style={{ position: "fixed", right: isCompact ? 14 : 26, bottom: isCompact ? "calc(104px + env(safe-area-inset-bottom, 0px))" : 26, zIndex: 212, width: isCompact ? 56 : 60, height: isCompact ? 56 : 60, minWidth: isCompact ? 56 : 60, borderRadius: "50%", border: "2px solid rgba(242,209,111,.92)", background: "linear-gradient(145deg,#1268d4 0%,#0a4caa 58%,#073875 100%)", color: "#fff", boxShadow: "0 0 0 4px rgba(35,218,255,.16),0 14px 30px rgba(2,20,38,.38)", cursor: "pointer", display: "grid", placeItems: "center", padding: 0 }}><ChatBubbleIcon size={isCompact ? 34 : 38} /></button>;
}
