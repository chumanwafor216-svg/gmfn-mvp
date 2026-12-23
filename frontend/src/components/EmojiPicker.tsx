import React, { useEffect, useRef } from "react";
import { SubtleButton } from "./StableButton";

const EMOJI_OPTIONS = [
  ["\u{1F642}", "Smile"],
  ["\u{1F602}", "Laughing"],
  ["\u{1F44B}", "Greeting"],
  ["\u{1F44D}", "Agree"],
  ["\u{1F64F}", "Thanks"],
  ["\u{1F44F}", "Appreciation"],
  ["\u{1F91D}", "Cooperation"],
  ["\u{1F389}", "Celebrate"],
  ["\u{2753}", "Question"],
  ["\u{1F914}", "Thinking"],
  ["\u{26A0}\u{FE0F}", "Concern"],
  ["\u{2705}", "Confirm"],
] as const;

type EmojiPickerProps = {
  open: boolean;
  onClose: () => void;
  onSelect: (emoji: string) => void;
  debugId: string;
};

export default function EmojiPicker({ open, onClose, onSelect, debugId }: EmojiPickerProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    function handlePointerDown(event: PointerEvent) {
      if (!panelRef.current?.contains(event.target as Node)) onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [onClose, open]);

  if (!open) return null;

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Choose an emoji"
      data-gsn-emoji-picker="true"
      style={{
        position: "absolute",
        left: 0,
        bottom: "calc(100% + 7px)",
        zIndex: 5,
        width: "min(248px, calc(100vw - 32px))",
        padding: 8,
        display: "grid",
        gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
        gap: 5,
        borderRadius: 14,
        border: "1px solid rgba(13,95,168,0.18)",
        background: "#FFFFFF",
        boxShadow: "0 12px 28px rgba(15,55,95,0.18)",
      }}
    >
      {EMOJI_OPTIONS.map(([emoji, label]) => (
        <SubtleButton
          key={emoji}
          type="button"
          aria-label={label}
          data-cta-id={`${debugId}.${label.toLowerCase()}`}
          onClick={() => onSelect(emoji)}
          style={{
            minHeight: 44,
            borderRadius: 10,
            border: "1px solid rgba(13,95,168,0.12)",
            background: "#F8FBFF",
            color: "#0B1F33",
            fontSize: 22,
            cursor: "pointer",
          }}
        >
          {emoji}
        </SubtleButton>
      ))}
    </div>
  );
}
