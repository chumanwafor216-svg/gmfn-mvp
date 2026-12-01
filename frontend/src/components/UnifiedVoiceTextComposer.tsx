import React, { useEffect, useRef } from "react";
import GsnMicrophoneIcon from "./GsnMicrophoneIcon";
import VoiceNoteRecorder, {
  type VoiceNoteRecorderHandle,
} from "./VoiceNoteRecorder";
import { StableButton } from "./StableButton";
import GsnFaintWatermarkField from "./GsnFaintWatermarkField";

type Props = {
  text: string;
  onTextChange: (value: string) => void;
  voiceFile: File | null;
  onVoiceChange: (file: File | null) => void;
  onVoiceRecordingChange: (recording: boolean) => void;
  voiceRecording: boolean;
  debugPrefix: string;
  placeholder: string;
  textareaLabel: string;
  startLabel: string;
  disabled?: boolean;
  maxLength?: number;
  maxSeconds?: number;
  attachmentOpen?: boolean;
  onAttachmentToggle?: () => void;
  attachmentLabel?: string;
  onContinue?: () => void;
  continueDisabled?: boolean;
  continueLabel?: string;
  minHeight?: number;
};

function PaperclipIcon({ size = 24 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path
        d="m20.5 11.5-8.7 8.7a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7L9 17.4a2 2 0 0 1-2.8-2.8l8.3-8.3"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ArrowRightIcon({ size = 26 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path
        d="M5 12h14M13 6l6 6-6 6"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function UnifiedVoiceTextComposer({
  text,
  onTextChange,
  voiceFile,
  onVoiceChange,
  onVoiceRecordingChange,
  voiceRecording,
  debugPrefix,
  placeholder,
  textareaLabel,
  startLabel,
  disabled = false,
  maxLength = 500,
  maxSeconds = 60,
  attachmentOpen = false,
  onAttachmentToggle,
  attachmentLabel = "Add options",
  onContinue,
  continueDisabled = false,
  continueLabel = "Continue",
  minHeight = 164,
}: Props) {
  const voiceRecorderRef = useRef<VoiceNoteRecorderHandle>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (voiceRecording || !textarea) return;
    textarea.style.height = "auto";
    const nextHeight = Math.min(Math.max(textarea.scrollHeight, 78), 190);
    textarea.style.height = `${nextHeight}px`;
    textarea.style.overflowY = textarea.scrollHeight > 190 ? "auto" : "hidden";
  }, [text, voiceRecording]);

  return (
    <div
      data-gsn-unified-voice-text-composer="true"
      data-debug-id={`${debugPrefix}.composer`}
      style={{
        position: "relative",
        isolation: "isolate",
        width: "100%",
        minWidth: 0,
        maxWidth: "100%",
        boxSizing: "border-box",
        minHeight,
        padding: "16px 14px 76px",
        borderRadius: 24,
        border: "1px solid rgba(15, 46, 78, 0.16)",
        background: "linear-gradient(180deg, #FFFFFF 0%, #F9FCFF 100%)",
        boxShadow:
          "0 14px 30px rgba(7, 31, 58, 0.10), inset 0 1px 0 rgba(255,255,255,0.98), 0 0 0 2px rgba(77,214,255,0.10)",
        overflow: "hidden",
      }}
    >
      <GsnFaintWatermarkField variant="composer" />
      {!voiceRecording ? (
        <textarea
          ref={textareaRef}
          value={text}
          onChange={(event) => onTextChange(event.target.value)}
          maxLength={maxLength}
          placeholder={placeholder}
          aria-label={textareaLabel}
          style={{
            position: "relative",
            zIndex: 1,
            display: "block",
            width: "100%",
            minWidth: 0,
            maxWidth: "100%",
            minHeight: 78,
            maxHeight: 190,
            resize: "none",
            overflowY: "hidden",
            border: 0,
            background: "transparent",
            color: "#07172C",
            font: "inherit",
            fontSize: 18,
            fontWeight: 720,
            lineHeight: 1.45,
            outline: "none",
            boxSizing: "border-box",
          }}
        />
      ) : null}

      <VoiceNoteRecorder
        ref={voiceRecorderRef}
        value={voiceFile}
        onChange={onVoiceChange}
        onRecordingChange={onVoiceRecordingChange}
        maxSeconds={maxSeconds}
        disabled={disabled}
        debugPrefix={`${debugPrefix}.voice`}
        embeddedComposer
        startLabel={startLabel}
      />

      {voiceFile && !voiceRecording ? (
        <div
          role="status"
          aria-live="polite"
          style={{
            marginTop: 7,
            paddingRight: onAttachmentToggle || onContinue ? 156 : 0,
            color: "#48657D",
            fontSize: 12,
            fontWeight: 800,
            lineHeight: 1.35,
          }}
        >
          Voice message ready.
        </div>
      ) : null}

      {!voiceRecording ? (
        <div
          style={{
            position: "absolute",
            zIndex: 2,
            right: 12,
            bottom: 12,
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-end",
            gap: 8,
          }}
        >
          {onAttachmentToggle ? (
            <StableButton
              type="button"
              debugId={`${debugPrefix}.attachment-toggle`}
              onClick={onAttachmentToggle}
              disabled={disabled}
              kind="secondary"
              stableHeight={48}
              minWidth={48}
              aria-label={attachmentLabel}
              aria-expanded={attachmentOpen}
              style={{
                padding: 0,
                borderRadius: 15,
                color: attachmentOpen ? "#0758C7" : "#0B2D4A",
                background: attachmentOpen ? "#EDF7FF" : "#FFFFFF",
                border: attachmentOpen
                  ? "1px solid rgba(7,88,199,0.30)"
                  : "1px solid rgba(16,37,59,0.14)",
              }}
            >
              <PaperclipIcon />
            </StableButton>
          ) : null}

          <StableButton
            type="button"
            debugId={`${debugPrefix}.voice-start`}
            onClick={() => void voiceRecorderRef.current?.start()}
            disabled={disabled}
            kind="secondary"
            stableHeight={48}
            minWidth={48}
            aria-label={voiceFile ? `Record ${startLabel.toLowerCase()} again` : startLabel}
            style={{
              padding: 0,
              borderRadius: 15,
              color: "#0B2D4A",
              background: "#FFFFFF",
              border: "1px solid rgba(16,37,59,0.14)",
            }}
          >
            <GsnMicrophoneIcon size={24} />
          </StableButton>

          {onContinue ? (
            <StableButton
              type="button"
              debugId={`${debugPrefix}.continue`}
              onClick={onContinue}
              disabled={disabled || continueDisabled}
              kind="primary"
              stableHeight={48}
              minWidth={54}
              aria-label={continueLabel}
              style={{
                padding: 0,
                borderRadius: 15,
                color: "#FFFFFF",
                background:
                  "linear-gradient(135deg, #0B8EF2 0%, #315DDA 54%, #6B42D8 100%)",
                boxShadow:
                  "0 10px 22px rgba(49,93,218,0.26), 0 0 14px rgba(54,211,255,0.24)",
              }}
            >
              <ArrowRightIcon />
            </StableButton>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
