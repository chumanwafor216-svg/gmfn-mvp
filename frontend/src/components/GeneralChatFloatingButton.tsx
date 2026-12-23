import React from "react";
import { useNavigate } from "react-router-dom";
import { getSelectedClanId } from "../lib/api";
import { APP_ROUTES } from "../lib/appRoutes";
import { StableButton } from "./StableButton";

type Props = { communityId?: number | null; isCompact: boolean };
type FloatingPosition = { x: number; y: number };
type FloatingDragState = FloatingPosition & { pointerId: number; startX: number; startY: number; currentX: number; currentY: number; moved: boolean };

const CHAT_POSITION_KEY = "gsn.general-chat.launcher-position.v1";
const CHAT_EDGE_GAP = 12;
const CHAT_TOP_GAP = 72;
const CHAT_BOTTOM_GAP = 104;

function clampChatPosition(position: FloatingPosition, size: number): FloatingPosition {
  if (typeof window === "undefined") return position;
  const viewport = window.visualViewport;
  const left = viewport?.offsetLeft || 0;
  const top = viewport?.offsetTop || 0;
  const width = viewport?.width || window.innerWidth;
  const height = viewport?.height || window.innerHeight;
  const maxX = Math.max(left + CHAT_EDGE_GAP, left + width - size - CHAT_EDGE_GAP);
  const maxY = Math.max(top + CHAT_TOP_GAP, top + height - size - CHAT_BOTTOM_GAP);
  return {
    x: Math.min(maxX, Math.max(left + CHAT_EDGE_GAP, position.x)),
    y: Math.min(maxY, Math.max(top + CHAT_TOP_GAP, position.y)),
  };
}

function saveChatPosition(position: FloatingPosition) {
  try { window.localStorage.setItem(CHAT_POSITION_KEY, JSON.stringify(position)); } catch {}
}

function ChatBubbleIcon({ size = 34 }: { size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 32 32" fill="none"><path d="M5.5 7.5h14a5 5 0 0 1 5 5v5a5 5 0 0 1-5 5h-7.8l-4.9 3v-3.8a5 5 0 0 1-6.3-4.8v-4.4a5 5 0 0 1 5-5Z" fill="currentColor"/><path d="M14.5 8.5v-1a4 4 0 0 1 4-4h7a4 4 0 0 1 4 4v3.4a4 4 0 0 1-2.3 3.6v3.2l-3.1-2.2" stroke="#0B4D7A" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"/><circle cx="9" cy="15" r="1.2" fill="#0B4D7A"/><circle cx="13" cy="15" r="1.2" fill="#0B4D7A"/><circle cx="17" cy="15" r="1.2" fill="#0B4D7A"/></svg>;
}

export default function GeneralChatFloatingButton({ communityId, isCompact }: Props) {
  const navigate = useNavigate();
  const size = isCompact ? 56 : 60;
  const [position, setPosition] = React.useState<FloatingPosition | null>(null);
  const [dragging, setDragging] = React.useState(false);
  const dragRef = React.useRef<FloatingDragState | null>(null);
  const suppressClickRef = React.useRef(false);

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CHAT_POSITION_KEY);
      if (!saved) return;
      const parsed = JSON.parse(saved) as Partial<FloatingPosition>;
      if (Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
        setPosition(clampChatPosition({ x: Number(parsed.x), y: Number(parsed.y) }, size));
      }
    } catch {}
  }, [size]);

  React.useEffect(() => {
    function keepOnScreen() {
      setPosition((current) => {
        if (!current) return null;
        const next = clampChatPosition(current, size);
        saveChatPosition(next);
        return next;
      });
    }
    window.addEventListener("resize", keepOnScreen);
    window.visualViewport?.addEventListener("resize", keepOnScreen);
    window.visualViewport?.addEventListener("scroll", keepOnScreen);
    return () => {
      window.removeEventListener("resize", keepOnScreen);
      window.visualViewport?.removeEventListener("resize", keepOnScreen);
      window.visualViewport?.removeEventListener("scroll", keepOnScreen);
    };
  }, [size]);

  React.useEffect(() => {
    function onPointerMove(event: PointerEvent) {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const deltaX = event.clientX - drag.startX;
      const deltaY = event.clientY - drag.startY;
      if (!drag.moved && Math.hypot(deltaX, deltaY) < 3) return;
      drag.moved = true;
      drag.currentX = event.clientX;
      drag.currentY = event.clientY;
      setDragging(true);
      event.preventDefault();
      setPosition(clampChatPosition({ x: drag.x + deltaX, y: drag.y + deltaY }, size));
    }
    function finishPointer(event: PointerEvent) {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      dragRef.current = null;
      setDragging(false);
      if (!drag.moved) return;
      suppressClickRef.current = true;
      window.setTimeout(() => { suppressClickRef.current = false; }, 250);
      const moved = clampChatPosition({ x: drag.x + event.clientX - drag.startX, y: drag.y + event.clientY - drag.startY }, size);
      const viewport = window.visualViewport;
      const left = viewport?.offsetLeft || 0;
      const width = viewport?.width || window.innerWidth;
      const snapped = clampChatPosition({ x: moved.x + size / 2 < left + width / 2 ? left + CHAT_EDGE_GAP : left + width - size - CHAT_EDGE_GAP, y: moved.y }, size);
      setPosition(snapped);
      saveChatPosition(snapped);
    }
    function cancelPointer() {
      const drag = dragRef.current;
      dragRef.current = null;
      setDragging(false);
      if (drag?.moved) {
        suppressClickRef.current = true;
        window.setTimeout(() => { suppressClickRef.current = false; }, 250);
      }
    }
    window.addEventListener("pointermove", onPointerMove, { capture: true, passive: false });
    window.addEventListener("pointerup", finishPointer, true);
    window.addEventListener("pointercancel", cancelPointer, true);
    window.addEventListener("blur", cancelPointer);
    return () => {
      window.removeEventListener("pointermove", onPointerMove, true);
      window.removeEventListener("pointerup", finishPointer, true);
      window.removeEventListener("pointercancel", cancelPointer, true);
      window.removeEventListener("blur", cancelPointer);
    };
  }, [size]);

  function openChatDirectory() {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    const selectedId = Number(getSelectedClanId() || communityId || 0);
    navigate(selectedId ? `${APP_ROUTES.CHAT}?clan_id=${encodeURIComponent(String(selectedId))}` : APP_ROUTES.COMMUNITY);
  }

  return <div data-gsn-general-chat-floating-positioner="true" data-gsn-general-chat-floating-draggable="true" onPointerDownCapture={(event) => {
    if (event.button !== 0) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, currentX: event.clientX, currentY: event.clientY, x: bounds.left, y: bounds.top, moved: false };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch {}
  }} style={{ position: "fixed", left: position ? position.x : undefined, right: position ? undefined : isCompact ? 14 : 26, top: position ? position.y : undefined, bottom: position ? undefined : isCompact ? "calc(104px + env(safe-area-inset-bottom, 0px))" : 26, zIndex: 212, width: size, height: size, touchAction: "none", cursor: dragging ? "grabbing" : "grab", userSelect: "none" }}>
    <StableButton type="button" debugId="general-chat.floating-launcher" data-gsn-general-chat-floating="true" aria-label="Open General Chat members directory. Drag to move." title="General Chat. Drag to move." onClick={openChatDirectory} style={{ width: size, height: size, minWidth: size, borderRadius: "50%", border: "2px solid rgba(242,209,111,.92)", background: "linear-gradient(145deg,#1268d4 0%,#0a4caa 58%,#073875 100%)", color: "#fff", boxShadow: dragging ? "0 18px 42px rgba(2,20,38,.48)" : "0 0 0 4px rgba(35,218,255,.16),0 14px 30px rgba(2,20,38,.38)", cursor: "inherit", display: "grid", placeItems: "center", padding: 0 }}><ChatBubbleIcon size={isCompact ? 34 : 38} /></StableButton>
  </div>;
}
