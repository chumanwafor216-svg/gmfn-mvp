import React from "react";
import VoiceNoteRecorder from "../../components/VoiceNoteRecorder";
import { PrimaryButton, SecondaryButton, SubtleButton } from "../../components/StableButton";
import {
  requestSpotlightTranscription,
  requestSpotlightValueCoaching,
  type BoundedAIAssistanceResult,
} from "../../lib/api";
import {
  buildSpotlightValueCoaching,
  spotlightCoachingContext,
  type SpotlightCoachingMediaKind,
} from "../../lib/spotlightValueCoaching";
import { revealElementWithoutJump } from "../../lib/mobileRevealStability";

type Props = {
  shopId: number;
  productName: string;
  productDescription?: string | null;
  message: string;
  setMessage: React.Dispatch<React.SetStateAction<string>>;
  mediaKind: SpotlightCoachingMediaKind;
  onDraftWordsChanged: () => void;
  isCompact: boolean;
};

type BusyStage = "idle" | "transcribing" | "drafting";

function safeText(value: unknown): string {
  return String(value ?? "").trim();
}

function newRequestId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

async function audioDurationSeconds(file: File): Promise<number> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<number>((resolve, reject) => {
      const audio = document.createElement("audio");
      const timer = window.setTimeout(() => reject(new Error("duration_timeout")), 5000);
      audio.preload = "metadata";
      audio.onloadedmetadata = () => {
        window.clearTimeout(timer);
        const duration = Number(audio.duration);
        if (Number.isFinite(duration) && duration > 0) resolve(duration);
        else reject(new Error("duration_unavailable"));
      };
      audio.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error("duration_unavailable"));
      };
      audio.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function transcriptionFailureMessage(codeValue: unknown): string {
  const code = safeText(codeValue).toLowerCase();
  if (code.includes("insufficient_quota")) {
    return "GSN voice drafting is unavailable because the platform AI account has no provider allowance. Your recording remains on this phone and is not published. Type your message while the account is restored.";
  }
  if (code.includes("429") || code.includes("rate_limit")) {
    return "GSN voice drafting is at provider capacity. Your recording remains on this phone and is not published. Wait before retrying, or type your message now.";
  }
  return "GSN could not transcribe this recording. It remains on this phone and is not published. Record again or type your message.";
}

export default function SpotlightGuidedAssistant({
  shopId,
  productName,
  productDescription,
  message,
  setMessage,
  mediaKind,
  onDraftWordsChanged,
  isCompact,
}: Props) {
  const [voiceFile, setVoiceFile] = React.useState<File | null>(null);
  const [recordedDuration, setRecordedDuration] = React.useState<number | null>(null);
  const [busyStage, setBusyStage] = React.useState<BusyStage>("idle");
  const [transcript, setTranscript] = React.useState("");
  const [draft, setDraft] = React.useState("");
  const [error, setError] = React.useState("");
  const [transcriptionResult, setTranscriptionResult] = React.useState<BoundedAIAssistanceResult | null>(null);
  const [draftResult, setDraftResult] = React.useState<BoundedAIAssistanceResult | null>(null);
  const voiceIdentityRef = React.useRef<{ file: File; requestId: string } | null>(null);
  const draftIdentityRef = React.useRef<{ context: string; requestId: string } | null>(null);
  const busy = busyStage !== "idle";
  const mediaLabel = mediaKind === "both" ? "picture and video" : mediaKind;
  const approved = Boolean(safeText(draft)) && safeText(draft) === safeText(message);

  function coachingContext(source: string): string {
    const coaching = buildSpotlightValueCoaching({
      productName,
      productDescription,
      commercialGoal: source,
      mediaKind,
    });
    return spotlightCoachingContext(
      { productName, productDescription, commercialGoal: source, mediaKind },
      coaching
    );
  }

  async function requestDraft(sourceValue: string): Promise<void> {
    const source = safeText(sourceValue);
    if (!source) return;
    setBusyStage("drafting");
    setError("");
    const context = coachingContext(source);
    const identity = draftIdentityRef.current?.context === context
      ? draftIdentityRef.current
      : { context, requestId: newRequestId("spotlight-voice-draft") };
    draftIdentityRef.current = identity;
    try {
      const result = await requestSpotlightValueCoaching({
        shop_id: shopId,
        client_request_id: identity.requestId,
        context_text: context,
      });
      setDraftResult(result);
      if (result.status === "succeeded" && safeText(result.suggestion_text)) {
        setDraft(safeText(result.suggestion_text));
        return;
      }
      if (result.status === "unknown") {
        setDraft(source);
        setError("GSN cannot confirm whether the AI draft finished. Your transcript is safe below. Tap Draft these words again to check the same attempt.");
        return;
      }
      setDraft(source);
      setError("Your transcript is ready, but live AI drafting is unavailable. Edit it below or use it as your draft.");
      draftIdentityRef.current = null;
    } catch {
      setDraft(source);
      setError("Your transcript is ready, but live AI drafting is unavailable. Edit it below or use it as your draft.");
      draftIdentityRef.current = null;
    } finally {
      setBusyStage("idle");
    }
  }

  async function transcribeAndDraft(): Promise<void> {
    if (!voiceFile || busy) return;
    setBusyStage("transcribing");
    setError("");
    setTranscriptionResult(null);
    setDraftResult(null);
    try {
      const duration = recordedDuration || await audioDurationSeconds(voiceFile);
      const identity = voiceIdentityRef.current?.file === voiceFile
        ? voiceIdentityRef.current
        : { file: voiceFile, requestId: newRequestId("spotlight-voice") };
      voiceIdentityRef.current = identity;
      const result = await requestSpotlightTranscription({
        shop_id: shopId,
        client_request_id: identity.requestId,
        duration_seconds: duration,
        audio: voiceFile,
      });
      setTranscriptionResult(result);
      if (result.status === "succeeded" && safeText(result.suggestion_text)) {
        const nextTranscript = safeText(result.suggestion_text);
        setTranscript(nextTranscript);
        setDraft(nextTranscript);
        draftIdentityRef.current = null;
        await requestDraft(nextTranscript);
        return;
      }
      if (result.status === "unknown") {
        setError("GSN cannot confirm whether transcription finished. Your recording remains here. Tap Transcribe and draft again to check the same attempt.");
        return;
      }
      setError(transcriptionFailureMessage(result.rejection_code));
      voiceIdentityRef.current = null;
    } catch {
      setError("Voice transcription could not finish. Your recording remains on this phone and is not published.");
      voiceIdentityRef.current = null;
    } finally {
      setBusyStage("idle");
    }
  }

  function approveDraft(): void {
    const nextDraft = safeText(draft);
    if (!nextDraft) return;
    setMessage(nextDraft);
    onDraftWordsChanged();
    window.requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(`[data-spotlight-publish-actions="persistent"]`);
      if (target) {
        revealElementWithoutJump(target, {
          surface: "spotlight-guided-assistant",
          targetId: "spotlight-publish-actions",
          reason: "draft-approved",
        });
      }
    });
  }

  function resetVoiceDraft(): void {
    setVoiceFile(null);
    setRecordedDuration(null);
    setTranscript("");
    setDraft("");
    setError("");
    setTranscriptionResult(null);
    setDraftResult(null);
    voiceIdentityRef.current = null;
    draftIdentityRef.current = null;
  }

  return (
    <section
      data-gsn-spotlight-guided-assistant="transcript-ai-draft-review"
      style={{
        marginTop: 12,
        borderRadius: 18,
        border: "1px solid rgba(15,94,170,0.18)",
        background: "linear-gradient(180deg, #F7FBFF 0%, #FFFFFF 100%)",
        padding: isCompact ? 12 : 14,
        display: "grid",
        gap: 10,
      }}
    >
      <div>
        <div style={{ color: "#0B1F33", fontSize: 15, fontWeight: 950 }}>
          Say what customers should know
        </div>
        <div style={{ marginTop: 5, color: "#52677C", fontSize: 12.5, lineHeight: 1.45 }}>
          Record once. GSN transcribes your words, drafts a short description for this {mediaLabel}, then waits for your approval. The recording is not published and AI does not inspect the media.
        </div>
      </div>

      <VoiceNoteRecorder
        value={voiceFile}
        onChange={(file) => {
          setVoiceFile(file);
          setRecordedDuration(null);
          setTranscript("");
          setDraft("");
          setError("");
          setTranscriptionResult(null);
          setDraftResult(null);
          voiceIdentityRef.current = null;
          draftIdentityRef.current = null;
        }}
        onDurationChange={setRecordedDuration}
        maxSeconds={30}
        disabled={busy}
        debugPrefix="shop-control.spotlight.voice-draft"
        compact
        startLabel="Record what you want customers to know"
      />

      {voiceFile ? (
        <PrimaryButton
          type="button"
          onClick={() => void transcribeAndDraft()}
          disabled={busy}
          busy={busy}
          busyLabel={busyStage === "drafting" ? "Drafting your words..." : "Transcribing..."}
          fullWidth
          debugId="shop-control.spotlight.voice-draft.transcribe"
        >
          Transcribe and draft
        </PrimaryButton>
      ) : null}

      {transcript ? (
        <div style={{ display: "grid", gap: 7 }}>
          <label htmlFor="shop-control-spotlight-voice-transcript" style={{ color: "#17426B", fontSize: 12.5, fontWeight: 950 }}>
            Your transcript
          </label>
          <textarea
            id="shop-control-spotlight-voice-transcript"
            value={transcript}
            onChange={(event) => {
              setTranscript(event.target.value);
              setDraft("");
              setDraftResult(null);
              setError("");
              draftIdentityRef.current = null;
            }}
            style={{
              width: "100%",
              minHeight: 82,
              borderRadius: 14,
              border: "1px solid rgba(15,94,170,0.22)",
              padding: "11px 12px",
              color: "#0B1F33",
              background: "#FFFFFF",
              font: "inherit",
              resize: "vertical",
              boxSizing: "border-box",
            }}
          />
          <div style={{ color: "#52677C", fontSize: 11.5, lineHeight: 1.4 }}>
            Correct any misunderstood words before approving the draft.
          </div>
          {!draft ? (
            <SecondaryButton
              type="button"
              onClick={() => void requestDraft(transcript)}
              disabled={busy || !safeText(transcript)}
              busy={busyStage === "drafting"}
              busyLabel="Drafting..."
              fullWidth
              debugId="shop-control.spotlight.voice-draft.redraft"
            >
              Draft these words
            </SecondaryButton>
          ) : null}
        </div>
      ) : null}

      {draft ? (
        <div style={{ display: "grid", gap: 7, borderRadius: 14, background: "#FFF9E8", padding: 11 }}>
          <label htmlFor="shop-control-spotlight-ai-draft" style={{ color: "#704600", fontSize: 12.5, fontWeight: 950 }}>
            Draft for customers
          </label>
          <textarea
            id="shop-control-spotlight-ai-draft"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            style={{
              width: "100%",
              minHeight: 82,
              borderRadius: 14,
              border: "1px solid rgba(184,137,45,0.34)",
              padding: "11px 12px",
              color: "#0B1F33",
              background: "#FFFFFF",
              font: "inherit",
              resize: "vertical",
              boxSizing: "border-box",
            }}
          />
          <PrimaryButton
            type="button"
            onClick={approveDraft}
            disabled={!safeText(draft) || approved}
            fullWidth
            debugId="shop-control.spotlight.voice-draft.approve"
          >
            {approved ? "Draft added to Spotlight" : "Use this draft and continue"}
          </PrimaryButton>
          {approved ? (
            <div style={{ color: "#17663D", fontSize: 12, fontWeight: 850, lineHeight: 1.4 }}>
              Approved. Check the customer message, then use Check and publish.
            </div>
          ) : null}
        </div>
      ) : null}

      {transcriptionResult?.simulated || draftResult?.simulated ? (
        <div data-gsn-ai-simulation-disclosure="spotlight-voice-draft" style={{ color: "#8A4B08", fontSize: 12, fontWeight: 900, lineHeight: 1.4 }}>
          Local test result - not live AI transcription or drafting.
        </div>
      ) : null}
      {error ? (
        <div role="alert" style={{ color: "#9F2424", fontSize: 12.5, fontWeight: 850, lineHeight: 1.45 }}>
          {error}
        </div>
      ) : null}
      {(voiceFile || transcript || draft) && !busy ? (
        <SubtleButton
          type="button"
          onClick={resetVoiceDraft}
          debugId="shop-control.spotlight.voice-draft.reset"
          stableHeight={34}
          minWidth={0}
        >
          Clear voice draft
        </SubtleButton>
      ) : null}
    </section>
  );
}
