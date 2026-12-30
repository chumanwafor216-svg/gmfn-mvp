import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  acceptRecordedProductInspection,
  cancelRecordedProductInspection,
  createRecordedProductInspection,
  fetchRecordedProductInspectionBlob,
  listRecordedProductInspections,
  rejectRecordedProductInspection,
  submitRecordedProductInspectionRecording,
  type RecordedProductInspectionItem,
} from "../lib/api";
import { PrimaryButton, SecondaryButton, StableButton } from "./StableButton";

type Props = {
  requestId: number;
  currentUserId: number;
  requestOwnerId: number;
  sourceResponseId?: number;
  productId?: number;
  protectedTradeId?: number;
  persistent?: boolean;
  conversationKind?: "request" | "response";
  inspectionId?: number;
  requesterName?: string;
  recipientName?: string;
  requesterReference?: string;
  recipientReference?: string;
  onRequestCreated?: () => void;
};

const enabled = String(import.meta.env.VITE_RECORDED_PRODUCT_INSPECTION_ENABLED || "")
  .trim()
  .toLowerCase() === "true";

function chooseMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  for (const value of ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]) {
    if (MediaRecorder.isTypeSupported(value)) return value;
  }
  return undefined;
}

export default function RecordedProductInspectionPanel({
  requestId,
  currentUserId,
  requestOwnerId,
  sourceResponseId,
  productId,
  protectedTradeId,
  persistent = false,
  conversationKind,
  inspectionId,
  requesterName,
  recipientName,
  requesterReference,
  recipientReference,
  onRequestCreated,
}: Props) {
  const [items, setItems] = useState<RecordedProductInspectionItem[]>([]);
  const [instruction, setInstruction] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [livePreviewReady, setLivePreviewReady] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordingBlob, setRecordingBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [playingId, setPlayingId] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const stopTimerRef = useRef<number | null>(null);
  const recordingIntervalRef = useRef<number | null>(null);
  const recordingRemainingRef = useRef(10);
  const recordingInspectionIdRef = useRef<number | null>(null);
  const previewUrlRef = useRef("");

  const scopedItems = useMemo(
    () => protectedTradeId
      ? items.filter((item) => Number(item.protected_trade_id || 0) === Number(protectedTradeId))
      : items,
    [items, protectedTradeId],
  );
  const latestPending = useMemo(
    () => [...scopedItems].reverse().find((item) => item.status === "requested"),
    [scopedItems],
  );
  const sellerPending = latestPending && latestPending.seller_user_id === currentUserId;
  const buyerPending = latestPending && latestPending.requesting_user_id === currentUserId;
  const displayedItem = inspectionId
    ? scopedItems.find((item) => Number(item.id) === Number(inspectionId)) || null
    : null;

  async function refresh() {
    try {
      setItems(await listRecordedProductInspections(requestId, protectedTradeId));
    } catch (error: any) {
      setNotice(String(error?.message || "Inspection records could not be loaded."));
    }
  }

  useEffect(() => {
    if (enabled) void refresh();
  }, [protectedTradeId, requestId]);

  useEffect(() => {
    setLivePreviewReady(false);
    if (!recording) return undefined;

    const video = liveVideoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return undefined;

    let cancelled = false;
    const markFrameReady = () => {
      if (!cancelled && video.videoWidth > 0 && video.videoHeight > 0) {
        setLivePreviewReady(true);
      }
    };
    const frameVideo = video as HTMLVideoElement & {
      requestVideoFrameCallback?: (callback: () => void) => number;
    };

    video.srcObject = stream;
    video.addEventListener("loadeddata", markFrameReady);
    video.addEventListener("canplay", markFrameReady);
    void video.play().then(markFrameReady).catch(() => undefined);
    if (typeof frameVideo.requestVideoFrameCallback === "function") {
      frameVideo.requestVideoFrameCallback(markFrameReady);
    }

    return () => {
      cancelled = true;
      video.removeEventListener("loadeddata", markFrameReady);
      video.removeEventListener("canplay", markFrameReady);
      if (video.srcObject === stream) video.srcObject = null;
    };
  }, [recording]);

  useEffect(() => () => {
    if (stopTimerRef.current) window.clearTimeout(stopTimerRef.current);
    if (recordingIntervalRef.current) window.clearInterval(recordingIntervalRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
  }, []);

  if (!enabled) return null;

  async function requestInspection() {
    setBusy(true);
    setNotice("");
    try {
      await createRecordedProductInspection({
        request_id: requestId,
        response_id: sourceResponseId,
        product_id: productId,
        protected_trade_id: protectedTradeId,
        client_request_id: `inspection-${requestId}-${Date.now()}`,
        instruction: instruction.trim() || undefined,
      });
      setInstruction("");
      await refresh();
      onRequestCreated?.();
      setNotice("Inspection requested. The seller will see it in this protected conversation.");
    } catch (error: any) {
      setNotice(String(error?.message || "The inspection request could not be saved."));
    } finally {
      setBusy(false);
    }
  }

  function releaseCapture() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    recorderRef.current = null;
    if (liveVideoRef.current) liveVideoRef.current.srcObject = null;
    if (stopTimerRef.current) window.clearTimeout(stopTimerRef.current);
    stopTimerRef.current = null;
    if (recordingIntervalRef.current) window.clearInterval(recordingIntervalRef.current);
    recordingIntervalRef.current = null;
    setRecording(false);
    setLivePreviewReady(false);
  }

  async function startRecording(requestedInspectionId?: number) {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setNotice("This browser cannot record an inspection. Use a modern camera-enabled browser.");
      return;
    }
    const exactInspectionId = requestedInspectionId ?? latestPending?.id ?? null;
    if (!exactInspectionId) {
      setNotice("This recording is no longer attached to a pending inspection request.");
      return;
    }
    const exactItem = scopedItems.find((item) => Number(item.id) === Number(exactInspectionId));
    if (!exactItem || exactItem.status !== "requested" || Number(exactItem.seller_user_id) !== Number(currentUserId)) {
      setNotice("This recording is no longer attached to that seller's pending inspection request.");
      return;
    }
    recordingInspectionIdRef.current = Number(exactInspectionId);
    setNotice("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: true });
      const recorder = new MediaRecorder(stream, chooseMimeType() ? { mimeType: chooseMimeType() } : undefined);
      streamRef.current = stream;
      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "video/webm" });
        setRecordingBlob(blob);
        const nextUrl = URL.createObjectURL(blob);
        previewUrlRef.current = nextUrl;
        setPreviewUrl(nextUrl);
        releaseCapture();
      };
      recorder.start(250);
      setRecording(true);
      recordingRemainingRef.current = 10;
      setRecordingSeconds(10);
      recordingIntervalRef.current = window.setInterval(() => {
        const remaining = Math.max(0, recordingRemainingRef.current - 1);
        recordingRemainingRef.current = remaining;
        setRecordingSeconds(remaining);
        if (remaining === 0 && recorder.state === "recording") recorder.stop();
      }, 1000);
      stopTimerRef.current = window.setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, 10_000);
    } catch (error: any) {
      recordingInspectionIdRef.current = null;
      releaseCapture();
      setNotice(String(error?.message || "Camera and microphone permission is required."));
    }
  }

  function stopRecording() {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }

  function retakeRecording() {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = "";
    setPreviewUrl("");
    setRecordingBlob(null);
    setRecordingSeconds(10);
    void startRecording(recordingInspectionIdRef.current ?? undefined);
  }

  async function submitRecording() {
    const exactInspectionId = recordingInspectionIdRef.current;
    const pending = exactInspectionId == null
      ? null
      : scopedItems.find((item) => Number(item.id) === Number(exactInspectionId)) || null;
    if (!pending || pending.status !== "requested" || !recordingBlob) {
      setNotice("This recording is no longer attached to the original pending inspection request.");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      await submitRecordedProductInspectionRecording(pending.id, recordingBlob);
      setRecordingBlob(null);
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = "";
      setPreviewUrl("");
      recordingInspectionIdRef.current = null;
      await refresh();
      setNotice("Inspection recording submitted.");
    } catch (error: any) {
      setNotice(String(error?.message || "The recording could not be submitted."));
    } finally {
      setBusy(false);
    }
  }

  async function cancelRequest(item: RecordedProductInspectionItem) {
    setBusy(true);
    setNotice("");
    try {
      const next = await cancelRecordedProductInspection(item.id);
      setItems((current) => current.map((candidate) => candidate.id === next.id ? next : candidate));
      setNotice("Video evidence request cancelled.");
    } catch (error: any) {
      setNotice(String(error?.message || "The video evidence request could not be cancelled."));
    } finally {
      setBusy(false);
    }
  }

  async function decide(item: RecordedProductInspectionItem, accepted: boolean) {
    setBusy(true);
    try {
      const next = accepted
        ? await acceptRecordedProductInspection(item.id)
        : await rejectRecordedProductInspection(item.id, "Buyer requested another inspection.");
      setItems((current) => current.map((candidate) => candidate.id === next.id ? next : candidate));
    } catch (error: any) {
      setNotice(String(error?.message || "The inspection decision could not be saved."));
    } finally {
      setBusy(false);
    }
  }

  async function togglePlayback(item: RecordedProductInspectionItem) {
    if (playingId === item.id) {
      setPlayingId(0);
      return;
    }
    setBusy(true);
    try {
      const blob = await fetchRecordedProductInspectionBlob(item.id);
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      const url = URL.createObjectURL(blob);
      previewUrlRef.current = url;
      setPreviewUrl(url);
      setPlayingId(item.id);
    } catch (error: any) {
      setNotice(String(error?.message || "The protected recording could not be loaded."));
    } finally {
      setBusy(false);
    }
  }

  async function downloadRecording(item: RecordedProductInspectionItem) {
    setBusy(true);
    try {
      const blob = await fetchRecordedProductInspectionBlob(item.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = item.original_filename || `gsn-inspection-${item.id}.webm`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error: any) {
      setNotice(String(error?.message || "The protected recording could not be downloaded."));
    } finally {
      setBusy(false);
    }
  }

  function participantLabel(name: string | undefined, reference: string | undefined, fallback: string) {
    const safeName = String(name || fallback).trim() || fallback;
    const safeReference = String(reference || "").trim();
    return safeReference ? `${safeName} (${safeReference})` : safeName;
  }

  function renderInspectionCard(item: RecordedProductInspectionItem, compactCard = false) {
    const isSeller = Number(item.seller_user_id) === Number(currentUserId);
    const isRequester = Number(item.requesting_user_id) === Number(currentUserId);
    const pendingForSeller = item.status === "requested" && isSeller;
    const pendingForRequester = item.status === "requested" && isRequester;
    const submitted = item.status === "submitted" || item.status === "accepted" || item.status === "rejected";
    const cardKind = conversationKind || (item.status === "requested" ? "request" : "response");
    const responseCard = cardKind === "response";
    const statusLabel = item.status === "requested"
      ? "Pending"
      : cardKind === "request" && item.status === "submitted"
        ? "Submitted"
      : item.status === "submitted"
        ? "Ready to play"
        : item.status === "accepted"
          ? "Accepted"
          : item.status === "cancelled"
            ? "Cancelled"
            : "Another recording requested";
    return (
      <div
        key={item.id}
        data-gsn-video-evidence-card={cardKind}
        style={{
          display: "grid",
          gap: 8,
          padding: compactCard ? 10 : 12,
          borderRadius: 15,
          border: "1px solid rgba(172,125,29,0.28)",
          borderTop: "3px solid #D6AA45",
          background: "linear-gradient(145deg, #FFFFFF 0%, #FFFDF5 68%, #F4F8FF 100%)",
          boxShadow: "0 8px 18px rgba(7,20,36,0.08)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <strong style={{ color: "#123B63", fontSize: compactCard ? 12 : 13 }}>GSN Video Evidence</strong>
          <span style={{ marginLeft: "auto", padding: "4px 7px", borderRadius: 999, background: statusLabel === "Pending" ? "#FFF4CC" : "#EAF3FF", color: statusLabel === "Pending" ? "#7A5A10" : "#0B4FA8", fontSize: 9.5, fontWeight: 950 }}>{statusLabel}</span>
        </div>
        <div style={{ color: "#41556B", fontSize: 10.5, lineHeight: 1.4 }}>
          {item.instruction ? item.instruction : "Show the actual item clearly, without importing or editing a recording."}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 6, color: "#526579", fontSize: 10 }}>
          <span>Requester: {participantLabel(requesterName, requesterReference, "Requester")}</span>
          <span>Recipient: {participantLabel(recipientName, recipientReference, "Recipient")}</span>
          <span>Reference: {item.client_request_id}</span>
          <span>Requested: {new Date(item.created_at).toLocaleString()}</span>
        </div>
        {pendingForSeller ? (
          <div style={{ display: "grid", gap: 7 }}>
            <span style={{ color: "#49677F", fontSize: 10.5, lineHeight: 1.35 }}>Allow camera and microphone when your device asks. GSN records directly in this chat for up to 10 seconds.</span>
            {!recording && !recordingBlob ? <StableButton type="button" debugId={`recorded-inspection.${item.id}.record`} onClick={() => void startRecording(item.id)} disabled={busy}>Record evidence</StableButton> : null}
            {recording ? <div style={{ display: "grid", gap: 7, padding: 8, borderRadius: 12, background: "#07172C" }}>
              <video ref={liveVideoRef} autoPlay muted playsInline aria-label="Live camera preview" data-gsn-video-evidence-preview={livePreviewReady ? "ready" : "waiting"} style={{ width: "100%", aspectRatio: "16 / 9", objectFit: "cover", borderRadius: 9, background: "#000" }} />
              <span role="status" aria-live="polite" data-gsn-video-evidence-preview-status={livePreviewReady ? "ready" : "waiting"} style={{ color: livePreviewReady ? "#D8FFD8" : "#FFF4CC", fontSize: 10, textAlign: "center" }}>{livePreviewReady ? "Camera preview live" : "Starting camera preview…"}</span>
              <span role="status" aria-live="polite" data-gsn-video-evidence-countdown={String(recordingSeconds)} style={{ color: "#FFF4CC", fontSize: 24, lineHeight: 1, fontWeight: 1000, textAlign: "center" }}>{recordingSeconds}<span style={{ display: "block", marginTop: 4, color: "#BFD4EA", fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase" }}>seconds remaining</span></span>
              <StableButton type="button" debugId={`recorded-inspection.${item.id}.stop`} onClick={stopRecording}>Stop now</StableButton>
            </div> : null}
            {previewUrl && recordingBlob ? <><video controls playsInline src={previewUrl} style={{ width: "100%", borderRadius: 10 }} /><div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 7 }}><SecondaryButton type="button" debugId={`recorded-inspection.${item.id}.retake`} onClick={retakeRecording} disabled={busy}>Retake</SecondaryButton><PrimaryButton type="button" debugId={`recorded-inspection.${item.id}.send`} onClick={() => void submitRecording()} disabled={busy}>Send</PrimaryButton></div></> : null}
          </div>
        ) : null}
        {pendingForRequester ? <span style={{ color: "#49677F", fontSize: 10.5 }}>Pending — the recipient has not submitted the recording.</span> : null}
        {submitted && responseCard ? (
          <>
            <div style={{ color: "#526579", fontSize: 10, lineHeight: 1.4 }}>
              Submitted: {item.submitted_at ? new Date(item.submitted_at).toLocaleString() : "server time recorded"} · Duration: {item.duration_seconds != null ? `${item.duration_seconds}s` : "verified on server"}
            </div>
            <div style={{ color: "#526579", fontSize: 10, lineHeight: 1.4 }}>The untouched original and server hash are retained in protected storage.</div>
            {item.sha256 ? <div style={{ color: "#526579", fontSize: 9.5, lineHeight: 1.35, overflowWrap: "anywhere" }}>SHA-256: <code>{item.sha256}</code></div> : null}
            {item.media_status === "available" ? <SecondaryButton type="button" debugId={`recorded-inspection.${item.id}.toggle-playback`} onClick={() => void togglePlayback(item)} disabled={busy}>{playingId === item.id ? "Hide recording" : "Play protected recording"}</SecondaryButton> : null}
            {item.media_status === "available" ? <SecondaryButton type="button" debugId={`recorded-inspection.${item.id}.download`} onClick={() => void downloadRecording(item)} disabled={busy}>Download protected recording</SecondaryButton> : null}
            {item.status === "submitted" && isRequester ? <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 7 }}><StableButton type="button" debugId={`recorded-inspection.${item.id}.approve`} onClick={() => void decide(item, true)} disabled={busy}>Approve</StableButton><SecondaryButton type="button" debugId={`recorded-inspection.${item.id}.request-another`} onClick={() => void decide(item, false)} disabled={busy}>Request another</SecondaryButton></div> : null}
          </>
        ) : null}
        {pendingForRequester ? <SecondaryButton type="button" debugId={`recorded-inspection.${item.id}.cancel`} onClick={() => void cancelRequest(item)} disabled={busy}>Cancel request</SecondaryButton> : null}
        {playingId === item.id && previewUrl ? <video controls autoPlay playsInline src={previewUrl} style={{ width: "100%", marginTop: 2, borderRadius: 10 }} /> : null}
      </div>
    );
  }

  return (
    <section aria-label="Video Evidence" data-gsn-recorded-product-inspection="enabled" style={{ marginTop: 10, padding: persistent ? 0 : 12, borderRadius: 14, border: persistent ? "none" : "1px solid rgba(11,78,125,0.18)", background: persistent ? "transparent" : "rgba(255,255,255,0.72)" }}>
      {persistent ? (displayedItem ? renderInspectionCard(displayedItem) : <span role="status" style={{ color: "#49677F", fontSize: 11 }}>Loading protected video evidence…</span>) : null}
      {!persistent ? <>
      <strong style={{ color: "#123B63", fontSize: 13 }}>Recorded Product Inspection</strong>
      <p style={{ margin: "5px 0 9px", color: "#49677F", fontSize: 11, lineHeight: 1.4 }}>
        Request a short, unedited video of the actual item before deciding. The camera recording stops at 10 seconds. This does not confirm payment or delivery.
      </p>
      {buyerPending ? <span style={{ color: "#49677F", fontSize: 11 }}>Waiting for the seller to record this inspection.</span> : null}
      {sellerPending ? (
        <div style={{ display: "grid", gap: 8 }}>
          <span style={{ color: "#49677F", fontSize: 11 }}>Record the actual item directly in the browser. Imported videos are not accepted.</span>
{!recording && !recordingBlob ? <StableButton type="button" debugId="recorded-inspection.start-recording" onClick={() => void startRecording(latestPending?.id)} disabled={busy}>Record Video Evidence</StableButton> : null}
{recording ? <div style={{ display: "grid", gap: 7, padding: 8, borderRadius: 12, background: "#07172C" }}><video ref={liveVideoRef} autoPlay muted playsInline aria-label="Live camera preview" data-gsn-video-evidence-preview={livePreviewReady ? "ready" : "waiting"} style={{ width: "100%", aspectRatio: "16 / 9", objectFit: "cover", borderRadius: 9, background: "#000" }} /><span role="status" aria-live="polite" data-gsn-video-evidence-preview-status={livePreviewReady ? "ready" : "waiting"} style={{ color: livePreviewReady ? "#D8FFD8" : "#FFF4CC", fontSize: 10, textAlign: "center" }}>{livePreviewReady ? "Camera preview live" : "Starting camera preview…"}</span><span role="status" aria-live="polite" data-gsn-video-evidence-countdown={String(recordingSeconds)} style={{ color: "#FFF4CC", fontSize: 24, lineHeight: 1, fontWeight: 1000, textAlign: "center" }}>{recordingSeconds}<span style={{ display: "block", marginTop: 4, color: "#BFD4EA", fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase" }}>seconds remaining</span></span><StableButton type="button" debugId="recorded-inspection.stop-recording" onClick={stopRecording}>Stop now</StableButton></div> : null}
{previewUrl && recordingBlob ? <><video controls playsInline src={previewUrl} style={{ width: "100%", borderRadius: 10 }} /><div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 7 }}><SecondaryButton type="button" debugId="recorded-inspection.retake" onClick={retakeRecording} disabled={busy}>Retake</SecondaryButton><PrimaryButton type="button" debugId="recorded-inspection.submit-recording" onClick={() => void submitRecording()} disabled={busy}>Send</PrimaryButton></div></> : null}
        </div>
      ) : null}
      {!latestPending && currentUserId === requestOwnerId ? (
        <div style={{ display: "grid", gap: 8 }}>
          <textarea value={instruction} onChange={(event) => setInstruction(event.target.value)} maxLength={500} placeholder="What should the seller show? (optional)" rows={2} />
<StableButton type="button" debugId="recorded-inspection.request" onClick={() => void requestInspection()} disabled={busy}>Request Video Evidence</StableButton>
        </div>
      ) : null}
      {scopedItems.map((item) => <div key={item.id} style={{ marginTop: 10 }}>{renderInspectionCard(item, true)}</div>)}
      {notice ? <p role="status" style={{ margin: "8px 0 0", color: "#8B5B00", fontSize: 11 }}>{notice}</p> : null}
      </> : null}
      {persistent && notice ? <p role="status" style={{ margin: "8px 0 0", color: "#8B5B00", fontSize: 11 }}>{notice}</p> : null}
    </section>
  );
}
