import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  acceptRecordedProductInspection,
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
}: Props) {
  const [items, setItems] = useState<RecordedProductInspectionItem[]>([]);
  const [instruction, setInstruction] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordingBlob, setRecordingBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [playingId, setPlayingId] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const stopTimerRef = useRef<number | null>(null);
  const recordingIntervalRef = useRef<number | null>(null);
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
    if (stopTimerRef.current) window.clearTimeout(stopTimerRef.current);
    stopTimerRef.current = null;
    setRecording(false);
  }

  async function startRecording() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setNotice("This browser cannot record an inspection. Use a modern camera-enabled browser.");
      return;
    }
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
      setRecordingSeconds(0);
      recordingIntervalRef.current = window.setInterval(() => {
        setRecordingSeconds((current) => Math.min(60, current + 1));
      }, 1000);
      stopTimerRef.current = window.setTimeout(() => recorder.stop(), 60_000);
    } catch (error: any) {
      releaseCapture();
      setNotice(String(error?.message || "Camera and microphone permission is required."));
    }
  }

  function stopRecording() {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }

  async function submitRecording() {
    if (!latestPending || !recordingBlob) return;
    setBusy(true);
    setNotice("");
    try {
      await submitRecordedProductInspectionRecording(latestPending.id, recordingBlob);
      setRecordingBlob(null);
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = "";
      setPreviewUrl("");
      await refresh();
      setNotice("Inspection recording submitted.");
    } catch (error: any) {
      setNotice(String(error?.message || "The recording could not be submitted."));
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

  return (
    <section aria-label="Video Evidence" data-gsn-recorded-product-inspection="enabled" style={{ marginTop: 10, padding: 12, borderRadius: 14, border: "1px solid rgba(11,78,125,0.18)", background: "rgba(255,255,255,0.72)" }}>
      <strong style={{ color: "#123B63", fontSize: 13 }}>Recorded Product Inspection</strong>
      <p style={{ margin: "5px 0 9px", color: "#49677F", fontSize: 11, lineHeight: 1.4 }}>
        Request a short, unedited video of the actual item before deciding. About 30 seconds is recommended; recordings stop at 60 seconds. This does not confirm payment or delivery.
      </p>
      {buyerPending ? <span style={{ color: "#49677F", fontSize: 11 }}>Waiting for the seller to record this inspection.</span> : null}
      {sellerPending ? (
        <div style={{ display: "grid", gap: 8 }}>
          <span style={{ color: "#49677F", fontSize: 11 }}>Record the actual item directly in the browser. Aim for about 30 seconds; imported videos are not accepted.</span>
{!recording && !recordingBlob ? <StableButton type="button" debugId="recorded-inspection.start-recording" onClick={() => void startRecording()} disabled={busy}>Record Video Evidence</StableButton> : null}
{recording ? <><span role="status" style={{ color: "#8B5B00", fontSize: 11 }}>Recording {recordingSeconds}s / 60s</span><StableButton type="button" debugId="recorded-inspection.stop-recording" onClick={stopRecording}>Stop recording</StableButton></> : null}
{previewUrl && recordingBlob ? <><video controls src={previewUrl} style={{ width: "100%", borderRadius: 10 }} /><PrimaryButton type="button" debugId="recorded-inspection.submit-recording" onClick={() => void submitRecording()} disabled={busy}>Submit Video Evidence</PrimaryButton></> : null}
        </div>
      ) : null}
      {!latestPending && currentUserId === requestOwnerId ? (
        <div style={{ display: "grid", gap: 8 }}>
          <textarea value={instruction} onChange={(event) => setInstruction(event.target.value)} maxLength={500} placeholder="What should the seller show? (optional)" rows={2} />
<StableButton type="button" debugId="recorded-inspection.request" onClick={() => void requestInspection()} disabled={busy}>Request Video Evidence</StableButton>
        </div>
      ) : null}
      {scopedItems.filter((item) => item.status === "submitted" || item.status === "accepted" || item.status === "rejected").map((item) => (
        <div key={item.id} style={{ marginTop: 10, paddingTop: 8, borderTop: "1px solid rgba(11,78,125,0.12)" }}>
          <span style={{ color: "#49677F", fontSize: 11 }}>Video evidence {item.status}. {item.expires_at ? `Available until ${new Date(item.expires_at).toLocaleDateString()}.` : ""}</span>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
{item.media_status === "available" ? <><SecondaryButton type="button" debugId={`recorded-inspection.${item.id}.toggle-playback`} onClick={() => void togglePlayback(item)} disabled={busy}>{playingId === item.id ? "Hide recording" : "Play recording"}</SecondaryButton><SecondaryButton type="button" debugId={`recorded-inspection.${item.id}.download`} onClick={() => void downloadRecording(item)} disabled={busy}>Download</SecondaryButton></> : null}
{item.status === "submitted" && currentUserId === requestOwnerId ? <><StableButton type="button" debugId={`recorded-inspection.${item.id}.approve`} onClick={() => void decide(item, true)} disabled={busy}>Approve evidence</StableButton><SecondaryButton type="button" debugId={`recorded-inspection.${item.id}.request-another`} onClick={() => void decide(item, false)} disabled={busy}>Request another recording</SecondaryButton></> : null}
          </div>
          {playingId === item.id && previewUrl ? <video controls autoPlay src={previewUrl} style={{ width: "100%", marginTop: 7, borderRadius: 10 }} /> : null}
        </div>
      ))}
      {notice ? <p role="status" style={{ margin: "8px 0 0", color: "#8B5B00", fontSize: 11 }}>{notice}</p> : null}
    </section>
  );
}
