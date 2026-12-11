import React, { useEffect, useRef, useState } from "react";
import { deleteDemandAudio, fetchDemandAudioBlob } from "../lib/api";
import AudioWavePlayer, { AudioWaveSignal } from "./AudioWavePlayer";
import { GsnLegacyIcon } from "./GsnLegacyIcon";
import {
  DangerButton,
  SecondaryButton,
  SubtleButton,
} from "./StableButton";

type ProtectedVoiceNotePlayerProps = {
  attachmentId?: number | null;
  durationSeconds?: number | null;
  deletedAt?: string | null;
  canDelete?: boolean;
  compact?: boolean;
  onDeleted?: () => void | Promise<void>;
  onPlaybackStart?: () => void | Promise<void>;
  debugId: string;
  label?: string;
};

export default function ProtectedVoiceNotePlayer({
  attachmentId,
  durationSeconds,
  deletedAt,
  canDelete = false,
  compact = false,
  onDeleted,
  onPlaybackStart,
  debugId,
  label = "Voice note",
}: ProtectedVoiceNotePlayerProps) {
  const [audioUrl, setAudioUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [localDeletedAt, setLocalDeletedAt] = useState("");
  const [error, setError] = useState("");
  const playbackReceiptSentRef = useRef(false);
  const effectiveDeletedAt = localDeletedAt || String(deletedAt || "");

  useEffect(() => {
    playbackReceiptSentRef.current = false;
  }, [attachmentId]);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  async function loadAudio() {
    if (!attachmentId) return;
    setLoading(true);
    setError("");
    try {
      const blob = await fetchDemandAudioBlob(attachmentId);
      setAudioUrl(URL.createObjectURL(blob));
    } catch (err: any) {
      setError(String(err?.message || "Voice note could not be opened."));
    } finally {
      setLoading(false);
    }
  }

  async function permanentlyDelete() {
    if (!attachmentId) return;
    setDeleting(true);
    setError("");
    try {
      const result = await deleteDemandAudio(attachmentId);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioUrl("");
      setLocalDeletedAt(result.deleted_at);
      setConfirmingDelete(false);
      await onDeleted?.();
    } catch (err: any) {
      setError(String(err?.message || "Voice note could not be deleted."));
    } finally {
      setDeleting(false);
    }
  }

  if (effectiveDeletedAt) {
    return (
      <div
        data-gsn-demand-voice-deleted="true"
        data-gsn-demand-voice-presentation="hero-removed"
        aria-label="Voice recording removed"
        style={{
          padding: compact ? "5px 8px" : "12px 14px",
          borderRadius: compact ? 12 : 18,
          border: "2px solid rgba(15,114,200,0.22)",
          background: "linear-gradient(180deg, #F2F9FF 0%, #FFFFFF 64%, #FFF8E7 100%)",
          color: "#475569",
          fontSize: compact ? 9.5 : 10.5,
          lineHeight: 1.25,
          display: "grid",
          justifyItems: "center",
          textAlign: "center",
          gap: compact ? 3 : 7,
          boxShadow: compact ? "none" : "0 10px 24px rgba(7,59,114,0.10), inset 0 1px 0 rgba(255,255,255,0.96)",
        }}
      >
        <span
          aria-hidden="true"
          style={{
            position: "relative",
            display: "block",
            width: compact ? "min(100%, 150px)" : "min(100%, 220px)",
            opacity: 0.92,
            overflow: "hidden",
          }}
        >
          <AudioWaveSignal mode={compact ? "inline" : "hero"} />
          <span
            style={{
              position: "absolute",
              left: "16%",
              right: "16%",
              top: "50%",
              height: 3,
              borderRadius: 999,
              background: "#9F2424",
              boxShadow: "0 0 0 2px rgba(255,255,255,0.76)",
              transform: "rotate(-18deg)",
            }}
          />
        </span>
        <span>
          <strong style={{ display: "block", color: "#173A59", fontSize: compact ? 11 : 13 }}>Recording removed</strong>
          The sender deleted the audio. The request or reply and its history remain.
        </span>
      </div>
    );
  }

  if (!attachmentId) return null;

  return (
    <div
      data-gsn-protected-voice-player="true"
      data-gsn-demand-voice-presentation="hero-live"
      style={{
        padding: compact ? 2 : 4,
        borderRadius: compact ? 10 : 12,
        border: "1px solid rgba(13,95,168,0.10)",
        background: "#F8FBFF",
        display: compact ? "flex" : "grid",
        alignItems: compact ? "center" : undefined,
        flexWrap: compact ? "wrap" : undefined,
        justifyContent: compact ? "space-between" : undefined,
        gap: compact ? 6 : 4,
      }}
    >
      <div style={{ display: compact ? "flex" : "grid", alignItems: "center", gap: compact ? 5 : 6, flex: compact ? "0 0 auto" : undefined, color: "#0B1F33", fontWeight: 900, fontSize: compact ? 10 : 11 }}>
        <GsnLegacyIcon name="speaker" size={compact ? 14 : 18} />
        <span>{label}</span>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 6 }}>
          {Number(durationSeconds || 0) > 0 ? (
            <span style={{ color: "#587087", fontSize: 11, fontWeight: 800 }}>
              {Math.ceil(Number(durationSeconds))}s
            </span>
          ) : null}
          {canDelete && !confirmingDelete ? (
            <SubtleButton
              type="button"
              onClick={() => setConfirmingDelete(true)}
              stableHeight={compact ? 26 : 30}
              minWidth={0}
              debugId={debugId + ".delete.open"}
              style={{ minHeight: compact ? 26 : 30, height: compact ? 26 : 30, padding: "3px 7px", borderRadius: 999, color: "#9F2424", fontSize: compact ? 9.5 : 10.5, boxShadow: "none" }}
            >
              Delete
            </SubtleButton>
          ) : null}
        </div>
      </div>
      <div style={{ flex: compact ? "1 1 180px" : undefined, minWidth: compact ? 150 : undefined }}>
        <AudioWavePlayer
          src={audioUrl}
          durationSeconds={durationSeconds}
          loading={loading}
          onRequestSource={loadAudio}
          onPlaybackStart={async () => {
            if (playbackReceiptSentRef.current) return;
            playbackReceiptSentRef.current = true;
            try {
              await onPlaybackStart?.();
            } catch {
              playbackReceiptSentRef.current = false;
            }
          }}
          onPlaybackError={setError}
          debugId={debugId}
          compact
        />
      </div>
      {canDelete && confirmingDelete ? (
          <div
            data-gsn-demand-voice-delete-confirmation="true"
            style={{
              padding: 11,
              borderRadius: 14,
              border: "1px solid rgba(153,27,27,0.18)",
              background: "#FFF7F7",
              display: "grid",
              gap: 9,
            }}
          >
            <div style={{ color: "#7F1D1D", fontSize: 12, lineHeight: 1.5 }}>
              Delete this recording permanently? Listening stops immediately.
              GSN keeps the request or reply, sender, time, and deletion event.
              This cannot be undone.
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <SecondaryButton
                type="button"
                onClick={() => setConfirmingDelete(false)}
                disabled={deleting}
                stableHeight={46}
                debugId={debugId + ".delete.keep"}
              >
                Keep voice note
              </SecondaryButton>
              <DangerButton
                type="button"
                onClick={() => void permanentlyDelete()}
                disabled={deleting}
                busy={deleting}
                busyLabel="Deleting..."
                stableHeight={46}
                debugId={debugId + ".delete.confirm"}
              >
                Delete permanently
              </DangerButton>
            </div>
          </div>
      ) : null}
      {error ? <div role="alert" style={{ color: "#A33B16", fontSize: 12 }}>{error}</div> : null}
    </div>
  );
}
