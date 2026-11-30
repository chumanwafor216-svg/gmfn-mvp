import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { StableButton } from "./StableButton";
import VideoSoundEditor from "./VideoSoundEditor";
import VoiceNoteRecorder, { type VoiceNoteRecorderHandle } from "./VoiceNoteRecorder";
import GsnMicrophoneIcon from "./GsnMicrophoneIcon";
import {
  uploadMarketplaceImageFile,
  uploadMarketplaceVideoFile,
  type MarketplaceVideoSoundOptions,
} from "../lib/api";
import {
  SPOTLIGHT_MAX_IMAGE_BYTES,
  SPOTLIGHT_MAX_VIDEO_BYTES,
  SPOTLIGHT_PILOT_MAX_VIDEO_SECONDS,
  SPOTLIGHT_VIDEO_QUALITY_GUIDANCE,
} from "../lib/spotlightPilot";
import {
  prepareSpotlightImageFile,
  prepareSpotlightVideoFile,
} from "../lib/spotlightMediaPrep";
import {
  authenticatedStaticNeonAction,
  authenticatedStaticNeonFrame,
} from "../design/authenticatedNeon";

type NoticeAttachmentKind = "link" | "video" | "poster" | "document";
type CommunityNoticeModalMode = "notice" | "market_need_pulse";
type ComposerPanel =
  | "media"
  | "document"
  | "link"
  | "poll"
  | "availability"
  | "duration"
  | "public"
  | "settings"
  | null;

type Props = {
  open: boolean;
  communityName: string;
  busy?: boolean;
  postingPolicy?: "members" | "admins" | string;
  submitMode?: "post" | "review";
  mode?: CommunityNoticeModalMode;
  pulseDestination?: "notice_board" | "demand_box";
  clanId?: number | null;
  onClose: () => void;
  onSubmit: (
    body: string,
    options?: {
      expiry_policy?: NoticeExpiryPolicy;
      expires_at?: string;
      public_qr_enabled?: boolean;
      availability_enabled?: boolean;
      full_body?: string | null;
      attachment_url?: string | null;
      attachment_label?: string | null;
      attachment_kind?: NoticeAttachmentKind | null;
      poll_question?: string | null;
      poll_options?: string[] | null;
      poll_selection_mode?: "single" | "multiple";
      poll_audience?: "members" | "public_link";
      notice_mode?: CommunityNoticeModalMode;
    },
    voiceNote?: File | null
  ) => Promise<void> | void;
};

type NoticeExpiryPolicy = "standard" | "urgent" | "event" | "pinned";

function countWords(value: string): number {
  return value.trim().split(/\s+/).filter(Boolean).length;
}

function firstWords(value: string, maxWords: number): string {
  return value.trim().split(/\s+/).filter(Boolean).slice(0, maxWords).join(" ");
}

function isAllowedAttachmentUrl(value: string): boolean {
  const raw = value.trim();
  if (!raw) return true;
  if (/^\/uploads\/marketplace\/(?:images|videos)\/[^?#\s]+(?:[?#][^\s]*)?$/i.test(raw)) {
    return true;
  }
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function uploadResultUrl(data: any, mediaKind: "image" | "video"): string {
  const value = String(
    data?.[mediaKind === "image" ? "image_url" : "video_url"] ||
      data?.url ||
      data?.file_url ||
      data?.path ||
      data?.item?.[mediaKind === "image" ? "image_url" : "video_url"] ||
      data?.data?.[mediaKind === "image" ? "image_url" : "video_url"] ||
      ""
  ).trim();
  if (!value) {
    throw new Error(
      mediaKind === "image"
        ? "Image upload completed but did not return a usable link."
        : "Video upload completed but did not return a usable link."
    );
  }
  return value;
}

function PaperclipIcon({ size = 24 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="m20.5 11.5-8.7 8.7a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7L9 17.4a2 2 0 0 1-2.8-2.8l8.3-8.3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ArrowRightIcon({ size = 26 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

type AttachmentOptionIconKind =
  | "media"
  | "document"
  | "poll"
  | "availability"
  | "duration"
  | "qr"
  | "link"
  | "settings";

function AttachmentOptionIcon({ kind }: { kind: AttachmentOptionIconKind }) {
  const common = {
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  return (
    <span style={attachmentOptionIconStyle(kind)} aria-hidden="true">
      <svg width="23" height="23" viewBox="0 0 24 24" fill="none">
        {kind === "media" ? (
          <>
            <rect x="3" y="4" width="18" height="16" rx="3" {...common} />
            <path d="m6 16 4-4 3 3 2-2 3 3" {...common} />
            <circle cx="16.5" cy="8.5" r="1.5" {...common} />
          </>
        ) : null}
        {kind === "document" ? (
          <>
            <path d="M6 2.8h8l4 4V21H6z" {...common} />
            <path d="M14 3v4h4M9 12h6M9 16h6" {...common} />
          </>
        ) : null}
        {kind === "poll" ? (
          <>
            <path d="M5 20V11M12 20V5M19 20v-7" {...common} />
            <path d="M3 20h18" {...common} />
          </>
        ) : null}
        {kind === "availability" ? (
          <>
            <circle cx="9" cy="8" r="3" {...common} />
            <path d="M3.5 20c.5-4 2.3-6 5.5-6 2.1 0 3.7.9 4.6 2.6M15 10l2 2 4-4" {...common} />
          </>
        ) : null}
        {kind === "duration" ? (
          <>
            <circle cx="12" cy="12" r="8.5" {...common} />
            <path d="M12 7v5l3 2" {...common} />
          </>
        ) : null}
        {kind === "qr" ? (
          <>
            <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v6h-6v-2" {...common} />
          </>
        ) : null}
        {kind === "link" ? (
          <>
            <path d="m10 14 4-4M8.5 16.5l-1 1a3.5 3.5 0 0 1-5-5l3-3a3.5 3.5 0 0 1 5 0M15.5 7.5l1-1a3.5 3.5 0 0 1 5 5l-3 3a3.5 3.5 0 0 1-5 0" {...common} />
          </>
        ) : null}
        {kind === "settings" ? (
          <>
            <circle cx="12" cy="12" r="3" {...common} />
            <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" {...common} />
          </>
        ) : null}
      </svg>
    </span>
  );
}

export default function CommunityNoticeModal({
  open,
  communityName,
  busy = false,
  postingPolicy = "members",
  submitMode = "post",
  mode = "notice",
  pulseDestination = "notice_board",
  clanId = null,
  onClose,
  onSubmit,
}: Props) {
  const [body, setBody] = useState("");
  const [includeFullBody, setIncludeFullBody] = useState(false);
  const [fullBody, setFullBody] = useState("");
  const [expiryPolicy, setExpiryPolicy] = useState<NoticeExpiryPolicy>("standard");
  const [eventExpiresAt, setEventExpiresAt] = useState("");
  const [publicQrEnabled, setPublicQrEnabled] = useState(false);
  const isMarketNeedPulse = mode === "market_need_pulse";
  const isDemandBoxPulse = isMarketNeedPulse && pulseDestination === "demand_box";
  const [availabilityEnabled, setAvailabilityEnabled] = useState(isMarketNeedPulse);
  const [pollEnabled, setPollEnabled] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState(["", ""]);
  const [pollSelectionMode, setPollSelectionMode] = useState<"single" | "multiple">("single");
  const [pollAudience, setPollAudience] = useState<"members" | "public_link">("members");
  const [attachmentPanelOpen, setAttachmentPanelOpen] = useState(false);
  const [attachmentKind, setAttachmentKind] = useState<NoticeAttachmentKind>("link");
  const [attachmentUrl, setAttachmentUrl] = useState("");
  const [attachmentLabel, setAttachmentLabel] = useState("");
  const [attachmentUploadMessage, setAttachmentUploadMessage] = useState("");
  const [attachmentUploading, setAttachmentUploading] = useState(false);
  const [attachmentError, setAttachmentError] = useState("");
  const [pendingVideoFile, setPendingVideoFile] = useState<File | null>(null);
  const [pendingVideoDuration, setPendingVideoDuration] = useState<number | null>(null);
  const [pendingVideoSound, setPendingVideoSound] = useState<MarketplaceVideoSoundOptions | null>(null);
  const [submitError, setSubmitError] = useState("");
  const [voiceNote, setVoiceNote] = useState<File | null>(null);
  const [voiceRecording, setVoiceRecording] = useState(false);
  const [composerPanel, setComposerPanel] = useState<ComposerPanel>(null);
  const [composerPrepared, setComposerPrepared] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const voiceRecorderRef = useRef<VoiceNoteRecorderHandle>(null);
  const composerTextareaRef = useRef<HTMLTextAreaElement>(null);
  const submitInFlightRef = useRef(false);
  const voiceEnabled = !isMarketNeedPulse;
  const words = useMemo(() => countWords(body), [body]);
  const bodyNeedsCompactPreview = words > 50;
  const submittedBody = (
    bodyNeedsCompactPreview ? firstWords(body, 50) : body.trim()
  ) || (voiceNote && voiceEnabled ? "Voice announcement" : "");
  const submittedFullBody = includeFullBody && fullBody.trim()
    ? fullBody.trim()
    : bodyNeedsCompactPreview
    ? body.trim()
    : "";
  const submittedFullWords = countWords(submittedFullBody);
  const attachmentUrlTrimmed = attachmentUrl.trim();
  const attachmentUrlInvalid = Boolean(attachmentUrlTrimmed) && !isAllowedAttachmentUrl(attachmentUrlTrimmed);
  const eventExpiryMissing = expiryPolicy === "event" && !eventExpiresAt;
  const cleanPollOptions = pollOptions.map((option) => option.trim()).filter(Boolean);
  const pollOptionsUnique = new Set(cleanPollOptions.map((option) => option.toLowerCase())).size === cleanPollOptions.length;
  const pollInvalid = Boolean(
    pollEnabled &&
      (!pollQuestion.trim() || cleanPollOptions.length < 2 || !pollOptionsUnique)
  );
  useEffect(() => {
    if (open && isMarketNeedPulse) {
      setAvailabilityEnabled(true);
    }
    if (open) {
      setSubmitError("");
      submitInFlightRef.current = false;
    }
  }, [isMarketNeedPulse, open]);

  useEffect(() => {
    const textarea = composerTextareaRef.current;
    if (!open || isMarketNeedPulse || voiceRecording || !textarea) return;
    textarea.style.height = "auto";
    const nextHeight = Math.min(Math.max(textarea.scrollHeight, 74), 190);
    textarea.style.height = String(nextHeight) + "px";
    textarea.style.overflowY = textarea.scrollHeight > 190 ? "auto" : "hidden";
  }, [body, isMarketNeedPulse, open, voiceRecording]);

  const blocked =
    (!body.trim() && !(voiceNote && voiceEnabled)) ||
    submittedFullWords > 600 ||
    attachmentUrlInvalid ||
    Boolean(pendingVideoFile) ||
    attachmentUploading ||
    pollInvalid ||
    eventExpiryMissing ||
    busy ||
    submitting;
  const isReviewSubmission = submitMode === "review";

  if (!open) return null;

  function clearAttachmentState(nextKind: NoticeAttachmentKind = "link") {
    setAttachmentKind(nextKind);
    setAttachmentUrl("");
    setAttachmentLabel("");
    setAttachmentUploadMessage("");
    setAttachmentError("");
    setPendingVideoFile(null);
    setPendingVideoDuration(null);
    setPendingVideoSound(null);
  }

  async function pickAttachmentFile(file: File | null, mediaKind: "image" | "video") {
    setAttachmentError("");
    setAttachmentUploadMessage("");
    if (!file) return;
    setAttachmentUploading(true);
    try {
      if (mediaKind === "image") {
        const prepared = await prepareSpotlightImageFile(file, {
          maxBytes: SPOTLIGHT_MAX_IMAGE_BYTES,
        });
        const data = await uploadMarketplaceImageFile(prepared.file, clanId || null);
        const url = uploadResultUrl(data, "image");
        setAttachmentUrl(url);
        setAttachmentLabel((current) => current.trim() || "Open poster");
        setAttachmentUploadMessage(
          prepared.message || "Poster image attached. It will open from the notice."
        );
        return;
      }

      const prepared = await prepareSpotlightVideoFile(file, {
        maxBytes: SPOTLIGHT_MAX_VIDEO_BYTES,
        maxDurationSeconds: SPOTLIGHT_PILOT_MAX_VIDEO_SECONDS,
      });
      setPendingVideoFile(prepared.file);
      setPendingVideoDuration(prepared.durationSeconds ?? null);
      setPendingVideoSound(null);
      setAttachmentUrl("");
      setAttachmentLabel((current) => current.trim() || "Open video");
      setAttachmentUploadMessage(
        prepared.message || "Video ready. Add sound if needed, then tap Prepare video."
      );
    } catch (error: any) {
      setAttachmentError(
        String(error?.detail?.message || error?.detail || error?.message || error)
          .trim() || "This attachment could not be uploaded."
      );
    } finally {
      setAttachmentUploading(false);
    }
  }

  function updatePollOption(index: number, value: string) {
    setPollOptions((current) =>
      current.map((option, optionIndex) => (optionIndex === index ? value : option))
    );
  }

  function addPollOption() {
    setPollOptions((current) => (current.length >= 7 ? current : [...current, ""]));
  }

  function removePollOption(index: number) {
    setPollOptions((current) => {
      if (current.length <= 2) return current;
      return current.filter((_, optionIndex) => optionIndex !== index);
    });
  }

  async function preparePendingVideoUpload() {
    if (!pendingVideoFile || attachmentUploading) return;
    if (pendingVideoSound && !pendingVideoSound.rightsConfirmed) {
      setAttachmentError(
        "Confirm that you created the added sound or have permission to use it."
      );
      return;
    }
    setAttachmentUploading(true);
    setAttachmentError("");
    try {
      const data = await uploadMarketplaceVideoFile(
        pendingVideoFile,
        pendingVideoDuration,
        clanId || null,
        null,
        pendingVideoSound
      );
      const url = uploadResultUrl(data, "video");
      setAttachmentUrl(url);
      setPendingVideoFile(null);
      setPendingVideoDuration(null);
      setAttachmentUploadMessage(
        pendingVideoSound
          ? "Video and sound are prepared. They will open from the notice."
          : "Video is prepared. It will open from the notice."
      );
      setPendingVideoSound(null);
    } catch (error: any) {
      setAttachmentError(
        String(error?.detail?.message || error?.detail || error?.message || error)
          .trim() || "This video could not be uploaded."
      );
    } finally {
      setAttachmentUploading(false);
    }
  }

  async function submitNotice() {
    if (blocked || submitInFlightRef.current) return;
    submitInFlightRef.current = true;
    setSubmitError("");
    setSubmitting(true);
    try {
      await onSubmit(submittedBody, {
        expiry_policy: expiryPolicy,
        expires_at:
          expiryPolicy === "event" && eventExpiresAt
            ? new Date(eventExpiresAt).toISOString()
            : undefined,
        public_qr_enabled: publicQrEnabled,
        availability_enabled: isMarketNeedPulse || availabilityEnabled,
        notice_mode: isMarketNeedPulse ? "market_need_pulse" : "notice",
        full_body: submittedFullBody || undefined,
        attachment_url: attachmentUrlTrimmed || undefined,
        attachment_label: attachmentUrlTrimmed ? attachmentLabel.trim() || undefined : undefined,
        attachment_kind: attachmentUrlTrimmed ? attachmentKind : undefined,
        poll_question: pollEnabled ? pollQuestion.trim() : undefined,
        poll_options: pollEnabled ? cleanPollOptions : undefined,
        poll_selection_mode: pollEnabled ? pollSelectionMode : undefined,
        poll_audience: pollEnabled ? pollAudience : undefined,
      }, voiceEnabled ? voiceNote : null);
    } catch (error: any) {
      setSubmitError(
        String(error?.detail?.message || error?.detail || error?.message || error)
          .trim() || "This message could not be posted. Please check the notice and try again."
      );
      setSubmitting(false);
      submitInFlightRef.current = false;
      return;
    }
    setBody("");
    setExpiryPolicy("standard");
    setIncludeFullBody(false);
    setFullBody("");
    setEventExpiresAt("");
    setPublicQrEnabled(false);
    setAvailabilityEnabled(false);
    setPollEnabled(false);
    setPollQuestion("");
    setPollOptions(["", ""]);
    setPollSelectionMode("single");
    setPollAudience("members");
    setAttachmentPanelOpen(false);
    setComposerPanel(null);
    setComposerPrepared(false);
    setSubmitting(false);
    submitInFlightRef.current = false;
    setVoiceNote(null);
    clearAttachmentState();
  }

  function openComposerPanel(panel: Exclude<ComposerPanel, null>) {
    setComposerPrepared(false);
    setAttachmentPanelOpen(false);
    setComposerPanel(panel);
    if (panel === "poll") setPollEnabled(true);
    if (panel === "media" && attachmentKind !== "video" && attachmentKind !== "poster") {
      clearAttachmentState("poster");
    }
    if (panel === "document" && attachmentKind !== "document") {
      clearAttachmentState("document");
    }
    if (panel === "link" && attachmentKind !== "link") {
      clearAttachmentState("link");
    }
  }

  function prepareComposer() {
    if (!body.trim() && !(voiceNote && voiceEnabled)) return;
    setAttachmentPanelOpen(false);
    setComposerPanel(null);
    setComposerPrepared(true);
  }

  const dialog = (
    <div
      style={overlayStyle}
      role="dialog"
      aria-modal="true"
      aria-label={isMarketNeedPulse ? "Ask community question" : isReviewSubmission ? "Submit community record" : "Post community notice"}
    >
      <div style={modalStyle} data-gsn-community-announcement-composer={isMarketNeedPulse ? "legacy-pulse" : "unified"}>
        <div style={headerStyle}>
          <div style={{ minWidth: 0 }}>
            <div style={eyebrowStyle}>{isMarketNeedPulse ? "DemandBox question" : "Community announcement"}</div>
            <h3 style={titleStyle}>
              {isMarketNeedPulse ? "Ask" : isReviewSubmission ? "Submit for review" : "Post to"} {communityName || "this community"}
            </h3>
          </div>
          <StableButton
            type="button"
            debugId="community-notice-modal.close"
            onClick={onClose}
            disabled={busy || submitting}
            kind="secondary"
            stableHeight={44}
            minWidth={44}
            aria-label="Close announcement composer"
            style={closeButtonStyle}
          >
            <span aria-hidden="true">&times;</span>
          </StableButton>
        </div>
        <p style={copyStyle}>
          {isDemandBoxPulse
            ? "Ask one simple community-need question. GSN posts it in DemandBox, where responders use the private contact path instead of turning the Community Bulletin into a reply thread."
            : isMarketNeedPulse
            ? "Ask one simple market-need question from the official board. Members answer yes, maybe, or no. GSN records a demand signal, not a buyer list or sales proof."
            : "Write or record your announcement. Tap the paperclip for more options."}
        </p>

        {isMarketNeedPulse ? (
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            maxLength={500}
            placeholder="Do you need this service this month?"
            style={textareaStyle}
          />
        ) : (
          <div style={composerShellStyle} data-debug-id="community-notice-modal.unified-composer">
            {!voiceRecording ? (
              <textarea
                ref={composerTextareaRef}
                value={body}
                onChange={(event) => {
                  setBody(event.target.value);
                  setComposerPrepared(false);
                }}
                maxLength={500}
                placeholder="Meeting Saturday 4 pm."
                aria-label="Announcement message"
                style={composerTextareaStyle}
              />
            ) : null}
            <VoiceNoteRecorder
              ref={voiceRecorderRef}
              value={voiceNote}
              onChange={(file) => {
                setVoiceNote(file);
                setComposerPrepared(false);
              }}
              onRecordingChange={setVoiceRecording}
              maxSeconds={60}
              disabled={busy || submitting}
              debugPrefix="community-notice-modal.voice.record"
              embeddedComposer
              startLabel="Record announcement"
            />
            {voiceNote && !voiceRecording ? (
              <p role="status" aria-live="polite" style={voiceReadyStatusStyle}>
                Voice note ready. It will stay attached as audio; no transcript is required.
              </p>
            ) : null}
            <div style={composerControlsStyle}>
              <StableButton
                type="button"
                debugId="community-notice-modal.attachment-toggle"
                onClick={() => {
                  setComposerPrepared(false);
                  setComposerPanel(null);
                  setAttachmentPanelOpen((current) => !current);
                }}
                disabled={busy || submitting || voiceRecording}
                kind="secondary"
                stableHeight={48}
                minWidth={48}
                aria-label="Add to announcement"
                aria-expanded={attachmentPanelOpen}
                style={composerIconButtonStyle}
              >
                <PaperclipIcon />
              </StableButton>
              <StableButton
                type="button"
                debugId="community-notice-modal.voice-start"
                onClick={() => void voiceRecorderRef.current?.start()}
                disabled={busy || submitting || voiceRecording}
                kind="secondary"
                stableHeight={48}
                minWidth={48}
                aria-label={voiceNote ? "Record announcement again" : "Record announcement"}
                style={composerIconButtonStyle}
              >
                <GsnMicrophoneIcon size={24} />
              </StableButton>
              <StableButton
                type="button"
                debugId="community-notice-modal.continue"
                onClick={prepareComposer}
                disabled={(!body.trim() && !voiceNote) || busy || submitting || voiceRecording}
                kind="primary"
                stableHeight={48}
                minWidth={54}
                aria-label="Continue to review announcement"
                style={composerContinueStyle}
              >
                <ArrowRightIcon />
              </StableButton>
            </div>
          </div>
        )}

        {composerPrepared && !isMarketNeedPulse ? (
          <p data-debug-id="community-notice-modal.ready" style={readyNoteStyle}>
            Ready to review. Check any options below, then tap {isReviewSubmission ? "Submit record" : "Post notice"}.
          </p>
        ) : null}

        {submitError ? <p style={submitErrorStyle}>{submitError}</p> : null}

        {isMarketNeedPulse ? (
          <StableButton
            type="button"
            debugId="community-notice-modal.attachment-toggle"
            onClick={() => setAttachmentPanelOpen((current) => !current)}
            disabled={busy}
            kind="secondary"
            stableHeight={44}
            fullWidth
            style={attachmentToggleStyle}
          >
            {attachmentPanelOpen ? "Close attachment" : "+ Add attachment"}
          </StableButton>
        ) : null}

        {attachmentPanelOpen && !isMarketNeedPulse ? (
          <div style={attachmentMenuStyle} data-debug-id="community-notice-modal.attachment-menu">
            <div style={attachmentMenuTitleStyle}>Add to announcement</div>
            <div style={attachmentMenuGridStyle}>
              <StableButton type="button" kind="secondary" stableHeight={58} style={attachmentMenuItemStyle("media")} debugId="community-notice-modal.add-media" onClick={() => openComposerPanel("media")}>
                <AttachmentOptionIcon kind="media" />
                <span>Photo / video</span>
              </StableButton>
              <StableButton type="button" kind="secondary" stableHeight={58} style={attachmentMenuItemStyle("document")} debugId="community-notice-modal.add-document" onClick={() => openComposerPanel("document")}>
                <AttachmentOptionIcon kind="document" />
                <span>Document</span>
              </StableButton>
              <StableButton type="button" kind="secondary" stableHeight={58} style={attachmentMenuItemStyle("poll")} debugId="community-notice-modal.add-poll" onClick={() => openComposerPanel("poll")}>
                <AttachmentOptionIcon kind="poll" />
                <span>Choice poll</span>
              </StableButton>
              {!isReviewSubmission ? (
                <StableButton type="button" kind="secondary" stableHeight={58} style={attachmentMenuItemStyle("availability")} debugId="community-notice-modal.add-availability" onClick={() => openComposerPanel("availability")}>
                  <AttachmentOptionIcon kind="availability" />
                  <span>Ask availability</span>
                </StableButton>
              ) : null}
              <StableButton type="button" kind="secondary" stableHeight={58} style={attachmentMenuItemStyle("duration")} debugId="community-notice-modal.add-duration" onClick={() => openComposerPanel("duration")}>
                <AttachmentOptionIcon kind="duration" />
                <span>Board duration</span>
              </StableButton>
              {!isReviewSubmission ? (
                <StableButton type="button" kind="secondary" stableHeight={58} style={attachmentMenuItemStyle("qr")} debugId="community-notice-modal.add-public-qr" onClick={() => openComposerPanel("public")}>
                  <AttachmentOptionIcon kind="qr" />
                  <span>Public QR</span>
                </StableButton>
              ) : null}
              <StableButton type="button" kind="secondary" stableHeight={58} style={attachmentMenuItemStyle("link")} debugId="community-notice-modal.add-link" onClick={() => openComposerPanel("link")}>
                <AttachmentOptionIcon kind="link" />
                <span>Public link</span>
              </StableButton>
              <StableButton type="button" kind="secondary" stableHeight={58} style={attachmentMenuItemStyle("settings")} debugId="community-notice-modal.add-settings" onClick={() => openComposerPanel("settings")}>
                <AttachmentOptionIcon kind="settings" />
                <span>Notice settings</span>
              </StableButton>
            </div>
          </div>
        ) : null}

        {(isMarketNeedPulse && attachmentPanelOpen) ||
        (!isMarketNeedPulse && (composerPanel === "media" || composerPanel === "document" || composerPanel === "link")) ? (
          <div style={attachmentPanelStyle}>
            <div style={fieldGroupStyle}>
              <label style={fieldLabelStyle} htmlFor="community-notice-attachment-kind">
                Attachment type
              </label>
              <select
                id="community-notice-attachment-kind"
                value={attachmentKind}
                onChange={(event) => clearAttachmentState(event.target.value as NoticeAttachmentKind)}
                style={fieldStyle}
              >
                {isMarketNeedPulse || composerPanel === "link" ? <option value="link">Public link</option> : null}
                {isMarketNeedPulse || composerPanel === "media" ? <option value="video">Video from phone</option> : null}
                {isMarketNeedPulse || composerPanel === "media" ? <option value="poster">Poster image from phone</option> : null}
                {isMarketNeedPulse || composerPanel === "document" ? <option value="document">Document link</option> : null}
              </select>
            </div>
            {attachmentKind === "video" || attachmentKind === "poster" ? (
              <div style={fieldGroupStyle}>
                <label
                  style={fieldLabelStyle}
                  htmlFor="community-notice-attachment-file"
                >
                  {attachmentKind === "video" ? "Choose video" : "Choose poster"}
                </label>
                <input
                  id="community-notice-attachment-file"
                  data-gmfn-action-root="true"
                  data-cta-id="community-notice-modal.attachment-file"
                  type="file"
                  accept={
                    attachmentKind === "video"
                      ? "video/*,.mp4,.webm,.mov"
                      : "image/*,.jpg,.jpeg,.png,.webp"
                  }
                  onChange={(event) =>
                    pickAttachmentFile(
                      event.currentTarget.files?.[0] || null,
                      attachmentKind === "video" ? "video" : "image"
                    )
                  }
                  disabled={busy || attachmentUploading}
                  style={fileFieldStyle}
                />
              </div>
            ) : null}
            <div style={fieldGroupStyle}>
              <label style={fieldLabelStyle} htmlFor="community-notice-attachment-url">
                {attachmentKind === "document"
                  ? "Public document link"
                  : attachmentKind === "link"
                  ? "Public attachment link"
                  : "Uploaded attachment link"}
              </label>
              <input
                id="community-notice-attachment-url"
                type={attachmentKind === "video" || attachmentKind === "poster" ? "text" : "url"}
                value={attachmentUrl}
                onChange={(event) => setAttachmentUrl(event.target.value)}
                maxLength={1000}
                placeholder={
                  attachmentKind === "video" || attachmentKind === "poster"
                    ? "Choose a file above"
                    : "https://..."
                }
                readOnly={attachmentKind === "video" || attachmentKind === "poster"}
                style={attachmentUrlInvalid ? invalidFieldStyle : fieldStyle}
              />
            </div>
            <div style={fieldGroupStyle}>
              <label style={fieldLabelStyle} htmlFor="community-notice-attachment-label">
                Button label
              </label>
              <input
                id="community-notice-attachment-label"
                type="text"
                value={attachmentLabel}
                onChange={(event) => setAttachmentLabel(event.target.value)}
                maxLength={80}
                placeholder="Open attachment"
                style={fieldStyle}
              />
            </div>
            {attachmentUploading ? (
              <p style={attachmentHelpStyle}>Uploading attachment...</p>
            ) : null}
            {attachmentKind === "video" ? (
              <p style={attachmentHelpStyle}>
                {SPOTLIGHT_VIDEO_QUALITY_GUIDANCE}
              </p>
            ) : null}
            {attachmentKind === "video" && pendingVideoFile ? (
              <>
                <VideoSoundEditor
                  value={pendingVideoSound}
                  onChange={setPendingVideoSound}
                  disabled={attachmentUploading || busy}
                  debugIdPrefix="community-notice-modal.video-sound"
                />
                <StableButton
                  type="button"
                  kind="primary"
                  fullWidth
                  stableHeight={48}
                  disabled={Boolean(pendingVideoSound && !pendingVideoSound.rightsConfirmed)}
                  onClick={() => void preparePendingVideoUpload()}
                  debugId="community-notice-modal.prepare-video"
                >
                  Prepare video
                </StableButton>
              </>
            ) : null}
            {attachmentUploadMessage ? (
              <p style={successTextStyle}>{attachmentUploadMessage}</p>
            ) : null}
            {attachmentError ? (
              <p style={errorTextStyle}>{attachmentError}</p>
            ) : attachmentUrlInvalid ? (
              <p style={errorTextStyle}>
                Use a public http/https link or choose a supported GSN media file.
              </p>
            ) : null}
            <p style={attachmentHelpStyle}>
              Video and poster choices open your phone gallery. Document attachments use a public document link for now.
            </p>
            {isMarketNeedPulse ? (
              <label style={checkboxRowStyle}>
                <input
                  type="checkbox"
                  checked={includeFullBody}
                  onChange={(event) => setIncludeFullBody(event.target.checked)}
                  disabled={busy}
                />
                <span>Attach longer text</span>
              </label>
            ) : null}
          </div>
        ) : null}

        {!isMarketNeedPulse && composerPanel === "settings" ? (
          <div style={attachmentPanelStyle} data-debug-id="community-notice-modal.settings-panel">
            <label style={checkboxRowStyle}>
              <input
                type="checkbox"
                checked={includeFullBody}
                onChange={(event) => setIncludeFullBody(event.target.checked)}
                disabled={busy || submitting}
              />
              <span>Attach longer text</span>
            </label>
            <p style={attachmentHelpStyle}>
              The board stays short. Members can open the notice to read the complete message.
            </p>
          </div>
        ) : null}

        {includeFullBody && (isMarketNeedPulse || composerPanel === "settings") ? (
          <textarea
            value={fullBody}
            onChange={(event) => setFullBody(event.target.value)}
            maxLength={4000}
            placeholder="Add the longer message here. The main board stays short; readers open the full notice or scan the QR for the complete detail."
            style={fullTextareaStyle}
          />
        ) : null}

        {isMarketNeedPulse || composerPanel === "duration" ? (
          <div style={attachmentPanelStyle} data-debug-id="community-notice-modal.duration-panel">
            <p style={attachmentHelpStyle}>
              Expired notices leave the active board but remain in Community Memory.
            </p>
            <div style={fieldGroupStyle}>
              <label style={fieldLabelStyle} htmlFor="community-notice-expiry">
                Active board time
              </label>
              <select
                id="community-notice-expiry"
                value={expiryPolicy}
                onChange={(event) => setExpiryPolicy(event.target.value as NoticeExpiryPolicy)}
                style={fieldStyle}
              >
                <option value="standard">Normal - 7 days</option>
                <option value="urgent">Urgent - 48 hours</option>
                <option value="event">Until event date</option>
                <option value="pinned">Pinned until admin changes it</option>
              </select>
            </div>
            {expiryPolicy === "event" ? (
              <div style={fieldGroupStyle}>
                <label style={fieldLabelStyle} htmlFor="community-notice-event-expiry">
                  Event ends
                </label>
                <input
                  id="community-notice-event-expiry"
                  type="datetime-local"
                  value={eventExpiresAt}
                  onChange={(event) => setEventExpiresAt(event.target.value)}
                  style={fieldStyle}
                />
              </div>
            ) : null}
          </div>
        ) : null}

        {!isReviewSubmission && !isMarketNeedPulse && composerPanel === "availability" ? (
          <div style={attachmentPanelStyle} data-debug-id="community-notice-modal.availability-panel">
            <label style={checkboxRowStyle}>
              <input
                type="checkbox"
                checked={availabilityEnabled}
                onChange={(event) => setAvailabilityEnabled(event.target.checked)}
                disabled={busy || submitting}
              />
              <span>Ask members if they are available</span>
            </label>
            <p style={attachmentHelpStyle}>
              Members can answer without turning the announcement into a reply thread.
            </p>
          </div>
        ) : null}

        {!isReviewSubmission && !isMarketNeedPulse && composerPanel === "public" ? (
          <div style={attachmentPanelStyle} data-debug-id="community-notice-modal.public-panel">
            <label style={checkboxRowStyle}>
              <input
                type="checkbox"
                checked={publicQrEnabled}
                onChange={(event) => setPublicQrEnabled(event.target.checked)}
                disabled={busy || submitting || (pollEnabled && pollAudience === "public_link")}
              />
              <span>
                {pollEnabled && pollAudience === "public_link"
                  ? "Public announcement link required for this poll"
                  : "Create public QR for this message"}
              </span>
            </label>
            <p style={attachmentHelpStyle}>
              The QR opens only the public announcement. It does not open private community areas.
            </p>
          </div>
        ) : null}

        {!isReviewSubmission && isMarketNeedPulse ? (
          <>
            <div style={checkboxRowStyle}>
              <span>
                {isDemandBoxPulse
                  ? "Responses stay in DemandBox or the approved private contact path"
                  : "Collect yes, maybe, or no responses"}
              </span>
            </div>
            {!isDemandBoxPulse ? (
              <label style={checkboxRowStyle}>
                <input
                  type="checkbox"
                  checked={publicQrEnabled}
                  onChange={(event) => setPublicQrEnabled(event.target.checked)}
                  disabled={busy}
                />
                <span>Create public QR for this message</span>
              </label>
            ) : null}
          </>
        ) : null}

        {!isMarketNeedPulse && composerPanel === "poll" ? (
          <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
            <StableButton
              type="button"
              kind="secondary"
              fullWidth
              stableHeight={44}
              disabled={busy}
              onClick={() => setPollEnabled((current) => !current)}
              debugId="community-notice-modal.poll-toggle"
              aria-expanded={pollEnabled}
            >
              {pollEnabled ? "Remove choice poll" : "Add choice poll"}
            </StableButton>
            {pollEnabled ? (
              <div style={attachmentPanelStyle} data-debug-id="community-notice-modal.poll-panel">
                <div style={fieldGroupStyle}>
                  <div style={fieldLabelStyle}>Who can vote?</div>
                  <div
                    role="group"
                    aria-label="Who can vote?"
                    data-debug-id="community-notice-modal.poll-audience"
                    style={pollAudienceGridStyle}
                  >
                    <StableButton
                      type="button"
                      kind={pollAudience === "members" ? "primary" : "secondary"}
                      aria-pressed={pollAudience === "members"}
                      onClick={() => setPollAudience("members")}
                      debugId="community-notice-modal.poll-audience.members"
                      stableHeight={52}
                    >
                      Members only
                    </StableButton>
                    <StableButton
                      type="button"
                      kind={pollAudience === "public_link" ? "primary" : "secondary"}
                      aria-pressed={pollAudience === "public_link"}
                      onClick={() => {
                        setPollAudience("public_link");
                        setPublicQrEnabled(true);
                      }}
                      debugId="community-notice-modal.poll-audience.public-link"
                      stableHeight={52}
                    >
                      Anyone with the link
                    </StableButton>
                  </div>
                  <p style={attachmentHelpStyle}>
                    {pollAudience === "public_link"
                      ? "People outside the community can vote from the shared announcement. They cannot post announcements or enter private community areas."
                      : "Only signed-in active community members can vote."}
                  </p>
                </div>
                <div style={fieldGroupStyle}>
                  <label style={fieldLabelStyle} htmlFor="community-notice-poll-selection-mode">
                    How may each person answer?
                  </label>
                  <select
                    id="community-notice-poll-selection-mode"
                    value={pollSelectionMode}
                    onChange={(event) => setPollSelectionMode(event.target.value as "single" | "multiple")}
                    style={fieldStyle}
                  >
                    <option value="single">Choose one answer</option>
                    <option value="multiple">Choose more than one answer</option>
                  </select>
                </div>
                <div style={fieldGroupStyle}>
                  <label style={fieldLabelStyle} htmlFor="community-notice-poll-question">
                    Poll question
                  </label>
                  <input
                    id="community-notice-poll-question"
                    type="text"
                    value={pollQuestion}
                    onChange={(event) => setPollQuestion(event.target.value)}
                    maxLength={180}
                    placeholder="Which day is best for you?"
                    style={fieldStyle}
                  />
                </div>
                <div style={{ display: "grid", gap: 8 }}>
                  {pollOptions.map((option, index) => (
                    <div
                      key={`poll-option-${index}`}
                      style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: 8 }}
                    >
                      <input
                        type="text"
                        value={option}
                        onChange={(event) => updatePollOption(index, event.target.value)}
                        maxLength={60}
                        placeholder={`Choice ${index + 1}${index === 0 ? " - Monday" : index === 1 ? " - Tuesday" : ""}`}
                        aria-label={`Poll choice ${index + 1}`}
                        style={fieldStyle}
                      />
                      {pollOptions.length > 2 ? (
                        <StableButton
                          type="button"
                          kind="secondary"
                          stableHeight={46}
                          onClick={() => removePollOption(index)}
                          debugId={`community-notice-modal.poll-remove.${index}`}
                        >
                          Remove
                        </StableButton>
                      ) : null}
                    </div>
                  ))}
                </div>
                {pollOptions.length < 7 ? (
                  <StableButton
                    type="button"
                    kind="secondary"
                    fullWidth
                    stableHeight={44}
                    onClick={addPollOption}
                    debugId="community-notice-modal.poll-add-option"
                  >
                    + Add another choice
                  </StableButton>
                ) : null}
                <p style={attachmentHelpStyle}>
                  {pollSelectionMode === "multiple"
                    ? "People may tap several answers, then OK."
                    : "People tap one answer, then OK."}{" "}
                  {pollAudience === "public_link"
                    ? "The public link is created automatically; public responses are anonymous browser counts."
                    : "Only active community members can vote."}
                </p>
                {pollInvalid ? (
                  <p style={errorTextStyle}>
                    Add a question and at least two different choices.
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {!isMarketNeedPulse &&
        (voiceNote ||
          attachmentUrlTrimmed ||
          pollEnabled ||
          availabilityEnabled ||
          expiryPolicy !== "standard" ||
          publicQrEnabled ||
          includeFullBody) ? (
          <div style={composerSummaryStyle} data-debug-id="community-notice-modal.summary">
            {voiceNote ? <span style={summaryChipStyle}>Voice ready</span> : null}
            {attachmentUrlTrimmed ? <span style={summaryChipStyle}>Attachment ready</span> : null}
            {pollEnabled ? <span style={summaryChipStyle}>Choice poll</span> : null}
            {availabilityEnabled ? <span style={summaryChipStyle}>Availability</span> : null}
            {expiryPolicy !== "standard" ? (
              <span style={summaryChipStyle}>
                {expiryPolicy === "urgent"
                  ? "48 hours"
                  : expiryPolicy === "event"
                  ? "Until event date"
                  : "Pinned"}
              </span>
            ) : null}
            {publicQrEnabled ? <span style={summaryChipStyle}>Public QR</span> : null}
            {includeFullBody ? <span style={summaryChipStyle}>Long text</span> : null}
          </div>
        ) : null}

        {bodyNeedsCompactPreview ? (
          <p
            data-debug-id="community-notice-modal.compact-preview-note"
            style={compactPreviewNoteStyle}
          >
            GSN will show the first 50 words on the board and keep your complete
            message behind Open notice.
          </p>
        ) : null}

        {isMarketNeedPulse || composerPanel === "settings" ? (
        <details
          data-debug-id="community-notice-modal.settings-summary"
          style={settingsDetailsStyle}
        >
          <summary style={settingsSummaryStyle}>Notice settings</summary>
          <div style={metaRowStyle}>
            <span style={chipStyle}>
              {bodyNeedsCompactPreview ? "50-word board preview" : `${words}/50 preview words`}
            </span>
          <span style={chipStyle}>
            {isDemandBoxPulse
              ? "DemandBox request"
              : isReviewSubmission
              ? "Admin review required"
              : postingPolicy === "admins"
              ? "Admin-only board"
              : "Members can post"}
          </span>
          <span style={eventExpiryMissing ? warningStyle : chipStyle}>
            {expiryPolicy === "standard"
              ? "Visible 7 days"
              : expiryPolicy === "urgent"
              ? "Visible 48 hours"
              : expiryPolicy === "event"
              ? "Until event date"
              : "Pinned"}
          </span>
          {submittedFullBody ? (
            <span style={submittedFullWords > 600 ? warningStyle : chipStyle}>
              {submittedFullWords}/600 full words
            </span>
          ) : null}
          <span style={chipStyle}>No comments</span>
          <span style={chipStyle}>{isDemandBoxPulse ? "Private response path" : isMarketNeedPulse ? "Need pulse" : availabilityEnabled ? "Availability poll" : "No attendance poll"}</span>
          {pollEnabled ? (
            <span style={chipStyle}>
              {pollAudience === "public_link" ? "Public-link poll" : "Members-only poll"}
            </span>
          ) : null}
          {attachmentUrlTrimmed ? <span style={chipStyle}>Attachment ready</span> : null}
          </div>
        </details>
        ) : null}

        {!isReviewSubmission && publicQrEnabled ? (
          <p data-debug-id="community-notice-modal.share-after-post" style={shareAfterPostStyle}>
            Post first. GSN will then open this announcement and show Share announcement.
          </p>
        ) : null}

        {attachmentUploading || submitting || busy ? (
          <p role="status" aria-live="polite" style={sendingStatusStyle}>
            {attachmentUploading
              ? "Preparing your attachment. Please wait."
              : isReviewSubmission
              ? "Submitting your announcement for review. Please wait."
              : "Posting your announcement. Please wait."}
          </p>
        ) : null}

        <div style={actionsStyle}>
          <StableButton
            type="button"
            debugId="community-notice-modal.cancel"
            onClick={onClose}
            disabled={busy || submitting}
            stableHeight={48}
            fullWidth
          >
            Cancel
          </StableButton>
          <StableButton
            type="button"
            debugId="community-notice-modal.post"
            onClick={submitNotice}
            disabled={blocked}
            busy={busy || submitting || attachmentUploading}
            busyLabel={attachmentUploading ? "Uploading..." : isReviewSubmission ? "Submitting..." : "Posting..."}
            stableHeight={48}
            kind="primary"
            fullWidth
            style={blocked ? undefined : postButtonStyle}
          >
            {isMarketNeedPulse ? "Ask Community" : isReviewSubmission ? "Submit record" : "Post notice"}
          </StableButton>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(dialog, document.body) : dialog;
}

const overlayStyle: React.CSSProperties = {
  position: "fixed",
  inset: 0,
  zIndex: 5600,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: "max(14px, env(safe-area-inset-top)) 14px max(22px, env(safe-area-inset-bottom))",
  overflowY: "auto",
  overflowX: "hidden",
  boxSizing: "border-box",
  overscrollBehavior: "contain",
  background:
    "radial-gradient(circle at 12% 16%, rgba(31,220,255,0.20) 0%, rgba(31,220,255,0) 30%), radial-gradient(circle at 88% 76%, rgba(220,72,255,0.18) 0%, rgba(220,72,255,0) 32%), rgba(3, 14, 31, 0.78)",
};

const modalStyle: React.CSSProperties = {
  width: "100%",
  maxWidth: 440,
  minWidth: 0,
  borderRadius: 18,
  background: "#FFFFFF",
  padding: 16,
  maxHeight: "calc(100dvh - max(36px, env(safe-area-inset-top) + env(safe-area-inset-bottom)))",
  paddingBottom: 0,
  overflowY: "auto",
  overflowX: "hidden",
  scrollPaddingBottom: 86,
  boxSizing: "border-box",
  touchAction: "pan-y",
  overscrollBehavior: "contain",
  WebkitOverflowScrolling: "touch",
  ...authenticatedStaticNeonFrame("cyanViolet", "vivid"),
};

const headerStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "flex-start",
  justifyContent: "space-between",
  gap: 12,
};

const closeButtonStyle: React.CSSProperties = {
  padding: 0,
  borderRadius: 14,
  fontSize: 26,
  lineHeight: 1,
};

const composerShellStyle: React.CSSProperties = {
  position: "relative",
  borderRadius: 20,
  background: "linear-gradient(180deg, #FFFFFF 0%, #F8FCFF 100%)",
  padding: "12px 12px 72px",
  minHeight: 154,
  ...authenticatedStaticNeonAction("cyanViolet", "quiet"),
};

const composerTextareaStyle: React.CSSProperties = {
  width: "100%",
  height: 74,
  minHeight: 74,
  maxHeight: 190,
  resize: "none",
  overflowY: "hidden",
  border: 0,
  background: "transparent",
  color: "#07172C",
  fontSize: 18,
  fontWeight: 750,
  lineHeight: 1.45,
  outline: "none",
  boxSizing: "border-box",
};

const composerControlsStyle: React.CSSProperties = {
  position: "absolute",
  right: 12,
  bottom: 12,
  display: "flex",
  alignItems: "center",
  justifyContent: "flex-end",
  gap: 8,
};

const composerIconButtonStyle: React.CSSProperties = {
  padding: 0,
  borderRadius: 15,
  color: "#0B2D4A",
  background: "#FFFFFF",
  border: "1px solid rgba(16,37,59,0.14)",
};

const composerContinueStyle: React.CSSProperties = {
  padding: 0,
  borderRadius: 15,
  color: "#FFFFFF",
  background: "linear-gradient(135deg, #0B8EF2 0%, #315DDA 52%, #7B3FE4 100%)",
  ...authenticatedStaticNeonAction("cyanViolet", "strong"),
};

const readyNoteStyle: React.CSSProperties = {
  margin: "8px 0 0",
  color: "#155A32",
  fontSize: 12.5,
  fontWeight: 850,
  lineHeight: 1.4,
};

const voiceReadyStatusStyle: React.CSSProperties = {
  margin: "6px 164px 0 2px",
  color: "#48657D",
  fontSize: 12,
  fontWeight: 800,
  lineHeight: 1.35,
};

const sendingStatusStyle: React.CSSProperties = {
  margin: "10px 0 0",
  color: "#0B4778",
  fontSize: 12.5,
  fontWeight: 850,
  lineHeight: 1.4,
};

const attachmentMenuStyle: React.CSSProperties = {
  position: "relative",
  marginTop: 10,
  borderRadius: 20,
  background:
    "radial-gradient(circle at 8% 8%, rgba(31,220,255,0.10) 0%, rgba(31,220,255,0) 34%), radial-gradient(circle at 92% 86%, rgba(242,207,119,0.12) 0%, rgba(242,207,119,0) 36%), linear-gradient(180deg, #FCFEFF 0%, #F3F8FD 100%)",
  padding: 12,
  ...authenticatedStaticNeonFrame("cyanGold", "soft"),
};

const attachmentMenuTitleStyle: React.CSSProperties = {
  color: "#0B2D4A",
  fontSize: 13,
  fontWeight: 950,
  marginBottom: 9,
};

const attachmentMenuGridStyle: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
  gap: 8,
};

const attachmentOptionPalette: Record<
  AttachmentOptionIconKind,
  { color: string; background: string; border: string; shadow: string }
> = {
  media: {
    color: "#6D28D9",
    background: "linear-gradient(145deg, #F5F0FF 0%, #FCEEFF 100%)",
    border: "rgba(168,85,247,0.30)",
    shadow: "rgba(168,85,247,0.18)",
  },
  document: {
    color: "#0758C7",
    background: "linear-gradient(145deg, #EEF7FF 0%, #E9F5FF 100%)",
    border: "rgba(14,165,233,0.30)",
    shadow: "rgba(14,165,233,0.18)",
  },
  poll: {
    color: "#A16207",
    background: "linear-gradient(145deg, #FFF8DE 0%, #FFF2C7 100%)",
    border: "rgba(234,179,8,0.34)",
    shadow: "rgba(234,179,8,0.19)",
  },
  availability: {
    color: "#16713B",
    background: "linear-gradient(145deg, #ECFDF3 0%, #E8FFF6 100%)",
    border: "rgba(34,197,94,0.30)",
    shadow: "rgba(34,197,94,0.17)",
  },
  duration: {
    color: "#B4235A",
    background: "linear-gradient(145deg, #FFF0F6 0%, #FFF4EC 100%)",
    border: "rgba(244,63,94,0.28)",
    shadow: "rgba(244,63,94,0.16)",
  },
  qr: {
    color: "#5B21B6",
    background: "linear-gradient(145deg, #F3EFFF 0%, #EEF2FF 100%)",
    border: "rgba(124,58,237,0.28)",
    shadow: "rgba(124,58,237,0.17)",
  },
  link: {
    color: "#0369A1",
    background: "linear-gradient(145deg, #ECFEFF 0%, #EAF4FF 100%)",
    border: "rgba(6,182,212,0.30)",
    shadow: "rgba(6,182,212,0.17)",
  },
  settings: {
    color: "#394A67",
    background: "linear-gradient(145deg, #F2F5FA 0%, #F6F1FF 100%)",
    border: "rgba(100,116,139,0.26)",
    shadow: "rgba(100,116,139,0.15)",
  },
};

function attachmentMenuItemStyle(
  kind: AttachmentOptionIconKind
): React.CSSProperties {
  const palette = attachmentOptionPalette[kind];
  return {
    minWidth: 0,
    padding: "8px 7px",
    borderRadius: 15,
    display: "flex",
    flexDirection: "column",
    gap: 4,
    fontSize: 11.5,
    fontWeight: 900,
    color: "#13243D",
    background: "rgba(255,255,255,0.94)",
    border: `1px solid ${palette.border}`,
    boxShadow: `0 0 11px ${palette.shadow}, inset 0 1px 0 rgba(255,255,255,0.95)`,
  };
}

function attachmentOptionIconStyle(
  kind: AttachmentOptionIconKind
): React.CSSProperties {
  const palette = attachmentOptionPalette[kind];
  return {
    width: 34,
    height: 34,
    borderRadius: 12,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    color: palette.color,
    background: palette.background,
    border: `1px solid ${palette.border}`,
    boxShadow: `0 0 12px ${palette.shadow}`,
  };
}

const composerSummaryStyle: React.CSSProperties = {
  marginTop: 9,
  display: "flex",
  flexWrap: "wrap",
  gap: 6,
};

const summaryChipStyle: React.CSSProperties = {
  borderRadius: 999,
  border: "1px solid rgba(25,164,170,0.22)",
  background: "#F1FBFA",
  color: "#0B5C5A",
  padding: "5px 8px",
  fontSize: 11.5,
  fontWeight: 900,
};

const eyebrowStyle: React.CSSProperties = {
  width: "fit-content",
  color: "#0758C7",
  fontSize: 12,
  fontWeight: 900,
  textTransform: "uppercase",
  letterSpacing: "0.055em",
  padding: "5px 9px",
  borderRadius: 999,
  background:
    "linear-gradient(90deg, rgba(31,220,255,0.10), rgba(220,72,255,0.08), rgba(242,207,119,0.10))",
  border: "1px solid rgba(91,226,255,0.32)",
};

const titleStyle: React.CSSProperties = {
  margin: "6px 0 0",
  color: "#07172C",
  fontSize: 21,
  lineHeight: 1.18,
};

const copyStyle: React.CSSProperties = {
  margin: "8px 0 12px",
  color: "#617085",
  fontSize: 13,
  lineHeight: 1.45,
  fontWeight: 750,
};

const textareaStyle: React.CSSProperties = {
  width: "100%",
  minHeight: 96,
  resize: "none",
  borderRadius: 14,
  border: "1px solid rgba(16,37,59,0.16)",
  padding: 12,
  color: "#07172C",
  fontSize: 15,
  fontWeight: 750,
  lineHeight: 1.45,
  outline: "none",
  boxSizing: "border-box",
};

const fullTextareaStyle: React.CSSProperties = {
  ...textareaStyle,
  marginTop: 8,
  minHeight: 154,
  background: "#F8FBFF",
};

const attachmentToggleStyle: React.CSSProperties = {
  marginTop: 10,
  justifyContent: "center",
};

const attachmentPanelStyle: React.CSSProperties = {
  marginTop: 10,
  borderRadius: 16,
  border: "1px solid rgba(16,37,59,0.12)",
  background: "#F8FBFF",
  padding: 12,
  display: "grid",
  gap: 8,
};

const fieldGroupStyle: React.CSSProperties = {
  marginTop: 10,
  display: "grid",
  gap: 6,
};

const fieldLabelStyle: React.CSSProperties = {
  color: "#48657D",
  fontSize: 12,
  fontWeight: 900,
};

const pollAudienceGridStyle: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
  gap: 8,
};

const fieldStyle: React.CSSProperties = {
  width: "100%",
  minHeight: 46,
  borderRadius: 14,
  border: "1px solid rgba(16,37,59,0.16)",
  background: "#FFFFFF",
  color: "#07172C",
  padding: "0 12px",
  fontSize: 16,
  fontWeight: 800,
  boxSizing: "border-box",
  outline: "none",
};

const invalidFieldStyle: React.CSSProperties = {
  ...fieldStyle,
  borderColor: "#FCA5A5",
  background: "#FFFAFA",
};

const fileFieldStyle: React.CSSProperties = {
  ...fieldStyle,
  padding: "10px 12px",
  height: "auto",
  lineHeight: 1.25,
};

const attachmentHelpStyle: React.CSSProperties = {
  margin: 0,
  color: "#617085",
  fontSize: 12,
  lineHeight: 1.4,
  fontWeight: 750,
};

const successTextStyle: React.CSSProperties = {
  ...attachmentHelpStyle,
  color: "#155A32",
};

const errorTextStyle: React.CSSProperties = {
  ...attachmentHelpStyle,
  color: "#7F1D1D",
};

const submitErrorStyle: React.CSSProperties = {
  ...errorTextStyle,
  marginTop: 8,
  padding: "9px 10px",
  borderRadius: 12,
  border: "1px solid rgba(185,28,28,0.20)",
  background: "#FFFAFA",
  fontSize: 12.5,
};

const compactPreviewNoteStyle: React.CSSProperties = {
  margin: "10px 0 0",
  padding: "9px 10px",
  borderRadius: 12,
  border: "1px solid rgba(21,90,50,0.16)",
  background: "#F4FBF6",
  color: "#155A32",
  fontSize: 12.5,
  fontWeight: 800,
  lineHeight: 1.4,
};

const settingsDetailsStyle: React.CSSProperties = {
  marginTop: 10,
  borderRadius: 14,
  border: "1px solid rgba(16,37,59,0.10)",
  background: "#F8FBFF",
};

const settingsSummaryStyle: React.CSSProperties = {
  cursor: "pointer",
  padding: "11px 12px",
  color: "#0B2D4A",
  fontSize: 13,
  fontWeight: 900,
};

const shareAfterPostStyle: React.CSSProperties = {
  margin: "10px 0 0",
  color: "#48657D",
  fontSize: 12.5,
  fontWeight: 800,
  lineHeight: 1.4,
};

const checkboxRowStyle: React.CSSProperties = {
  marginTop: 10,
  display: "flex",
  alignItems: "center",
  gap: 8,
  color: "#48657D",
  fontSize: 13,
  fontWeight: 850,
};
const metaRowStyle: React.CSSProperties = {
  marginTop: 10,
  padding: "0 10px 10px",
  display: "flex",
  flexWrap: "wrap",
  gap: 8,
};

const chipStyle: React.CSSProperties = {
  borderRadius: 999,
  border: "1px solid rgba(16,37,59,0.10)",
  background: "#F8FBFF",
  color: "#48657D",
  padding: "5px 8px",
  fontSize: 12,
  fontWeight: 900,
};

const warningStyle: React.CSSProperties = {
  ...chipStyle,
  color: "#7F1D1D",
  background: "#FFFAFA",
  borderColor: "#FECACA",
};

const actionsStyle: React.CSSProperties = {
  position: "sticky",
  bottom: 0,
  zIndex: 2,
  margin: "14px -16px 0",
  padding: "10px 16px max(14px, env(safe-area-inset-bottom))",
  display: "grid",
  gridTemplateColumns: "minmax(0, 0.82fr) minmax(0, 1.18fr)",
  gap: 8,
  background: "linear-gradient(180deg, rgba(255,255,255,0.82), #FFFFFF 24%)",
  borderTop: "1px solid rgba(16,37,59,0.08)",
};
const postButtonStyle: React.CSSProperties = {
  color: "#FFFFFF",
  background: "linear-gradient(135deg, #0758C7 0%, #315DDA 48%, #7B3FE4 100%)",
  ...authenticatedStaticNeonAction("cyanGold", "strong"),
};
