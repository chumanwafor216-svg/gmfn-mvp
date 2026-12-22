import React, { useEffect, useMemo, useState } from "react";
import { PrimaryButton, SecondaryButton, SubtleButton } from "./StableButton";

export type PublicVaultVisitorLesson = {
  id: number;
  slot_number: number;
  title: string;
  description?: string | null;
  cover_url?: string | null;
  preview_video_url?: string | null;
  full_lesson_available?: boolean;
  price?: string | null;
  currency?: string | null;
  duration_seconds?: number | null;
};

export type PublicVaultVisitorSession = {
  meeting_id?: string | null;
  title: string;
  purpose?: string | null;
  scheduled_at?: string | null;
  status?: string | null;
  join_url?: string | null;
  poster_url?: string | null;
  teaser_video_url?: string | null;
};

type PublicVaultVisitorSurfaceProps = {
  isCompact: boolean;
  lessons: PublicVaultVisitorLesson[];
  upcomingSession: PublicVaultVisitorSession | null;
  placeholderImage: string;
  voiceNote?: React.ReactNode;
  notifyPressed?: boolean;
  notifyDisabled?: boolean;
  onNotify: () => void;
  onRequestAccess: () => void;
};

function countdownLabel(scheduledAt?: string | null): string {
  if (!scheduledAt) return "Date to be announced";
  const remaining = Date.parse(scheduledAt) - Date.now();
  if (!Number.isFinite(remaining)) return "Date to be confirmed";
  if (remaining <= 0) return "Starting now";
  const totalMinutes = Math.max(1, Math.floor(remaining / 60000));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h to go`;
  if (hours > 0) return `${hours}h ${minutes}m to go`;
  return `${minutes}m to go`;
}

function lessonDuration(seconds?: number | null): string {
  const total = Number(seconds || 0);
  if (!Number.isFinite(total) || total <= 0) return "Duration to be confirmed";
  const minutes = Math.max(1, Math.round(total / 60));
  return `${minutes} min`;
}

function lessonPrice(lesson: PublicVaultVisitorLesson): string {
  const price = String(lesson.price || "").trim();
  const currency = String(lesson.currency || "").trim().toUpperCase();
  if (!price) return "Pipeline Credit price to be confirmed";
  if (currency === "PC" || currency === "PIPELINE_CREDIT" || currency === "PIPELINE CREDITS") {
    return `${price} Pipeline Credits`;
  }
  return `${currency || "Creator"} price: ${price}`;
}

export default function PublicVaultVisitorSurface({
  isCompact,
  lessons,
  upcomingSession,
  placeholderImage,
  voiceNote,
  notifyPressed = false,
  notifyDisabled = false,
  onNotify,
  onRequestAccess,
}: PublicVaultVisitorSurfaceProps) {
  const [expandedLessonId, setExpandedLessonId] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const liveStatus = String(upcomingSession?.status || "").toLowerCase();
  const isLive = liveStatus === "live" || liveStatus === "in_progress" || liveStatus === "started";

  useEffect(() => {
    if (!upcomingSession?.scheduled_at) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, [upcomingSession?.scheduled_at]);

  const countdown = useMemo(() => {
    void now;
    return countdownLabel(upcomingSession?.scheduled_at);
  }, [now, upcomingSession?.scheduled_at]);
  const posterUrl = upcomingSession?.poster_url || placeholderImage;
  const sortedLessons = useMemo(
    () => lessons.slice().sort((left, right) => Number(left.slot_number || 0) - Number(right.slot_number || 0)),
    [lessons],
  );

  return (
    <div data-vault-visitor-surface="true" style={{ display: "grid", gap: isCompact ? 12 : 16, marginTop: isCompact ? 10 : 16 }}>
      <div style={{ color: "#123B63", fontSize: isCompact ? 12 : 15, fontWeight: 950 }}>
        GSN Vault · demonstrations, live teaching and recorded mentoring
      </div>
      <div style={{ display: "grid", gridTemplateColumns: isCompact ? "minmax(0, 1fr)" : "repeat(2, minmax(0, 1fr))", gap: isCompact ? 12 : 16 }}>
        <section aria-label="Live streaming" data-vault-live-stream="true" style={{ order: 2, display: "grid", gap: 9, padding: isCompact ? 10 : 14, borderRadius: 18, background: "linear-gradient(180deg, #FFF8F5 0%, #FFF1ED 100%)", border: "1px solid rgba(219,77,52,0.16)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
            <span style={{ color: "#B12D1F", fontSize: isCompact ? 11 : 13, fontWeight: 950 }}>LIVE STREAMING</span>
            <span style={{ color: isLive ? "#B12D1F" : "#7A5B25", fontSize: isCompact ? 10 : 11, fontWeight: 900 }}>{isLive ? "LIVE NOW" : countdown}</span>
          </div>
          {upcomingSession?.teaser_video_url ? (
            <video src={upcomingSession.teaser_video_url} controls preload="metadata" playsInline style={{ width: "100%", height: isCompact ? 150 : 210, objectFit: "cover", borderRadius: 14, background: "#07172C" }} />
          ) : (
            <img src={posterUrl} alt={upcomingSession?.title ? `Live stream: ${upcomingSession.title}` : "Live stream demonstration placeholder"} style={{ width: "100%", height: isCompact ? 150 : 210, objectFit: "cover", borderRadius: 14, display: "block" }} />
          )}
          <div style={{ color: "#07172C", fontSize: isCompact ? 16 : 20, lineHeight: 1.15, fontWeight: 950 }}>
            {upcomingSession?.title || "The owner is preparing a live demonstration"}
          </div>
          <div style={{ color: "#587087", fontSize: isCompact ? 11 : 12, lineHeight: 1.4 }}>
            {upcomingSession?.purpose || "A live production, service, teaching or business demonstration will appear here when published."}
          </div>
          <div style={{ padding: 9, borderRadius: 12, background: "rgba(255,255,255,0.72)", color: "#7A5B25", fontSize: isCompact ? 11 : 12, fontWeight: 900 }}>
            {upcomingSession?.scheduled_at ? new Date(upcomingSession.scheduled_at).toLocaleString() : "The owner is setting up this live stream."}
          </div>
          {upcomingSession?.join_url ? (
            <a
              href={upcomingSession.join_url}
              target="_blank"
              rel="noreferrer"
              style={{ color: "#0B4EA2", fontSize: isCompact ? 11 : 12, fontWeight: 900, textDecoration: "underline" }}
            >
              Open live-stream link
            </a>
          ) : (
            <div style={{ color: "#7A5B25", fontSize: isCompact ? 10 : 11, lineHeight: 1.35 }}>The live-stream link will appear when the owner publishes it.</div>
          )}
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 8 }}>
            <PrimaryButton type="button" onClick={onNotify} disabled={notifyDisabled} minWidth={0} fullWidth stableHeight={isCompact ? 42 : 46} debugId="shop-gallery.vault.visitor.notify-live">
              {notifyPressed ? "Notifications on" : "Notify me"}
            </PrimaryButton>
            <SecondaryButton type="button" onClick={onRequestAccess} minWidth={0} fullWidth stableHeight={isCompact ? 42 : 46} debugId="shop-gallery.vault.visitor.request-invitation">
              Request invitation
            </SecondaryButton>
          </div>
          <div style={{ color: "#7A5B25", fontSize: isCompact ? 10 : 11, lineHeight: 1.35 }}>The creator arranges invitations and any full lesson or session sale directly; GSN does not take a sales commission.</div>
        </section>

        <section aria-label="Recorded videos" data-vault-recorded-lessons="true" style={{ order: 1, display: "grid", gap: 9, padding: isCompact ? 10 : 14, borderRadius: 18, background: "linear-gradient(180deg, #F4FAFF 0%, #EAF3FF 100%)", border: "1px solid rgba(13,95,168,0.16)" }}>
          <div style={{ color: "#0B4EA2", fontSize: isCompact ? 11 : 13, fontWeight: 950 }}>RECORDED VIDEOS</div>
          <div style={{ color: "#07172C", fontSize: isCompact ? 16 : 20, lineHeight: 1.15, fontWeight: 950 }}>Learn at your own pace</div>
          <div style={{ color: "#587087", fontSize: isCompact ? 11 : 12, lineHeight: 1.4 }}>Preview each mentoring topic, then request the full lesson through the configured access route.</div>
          {sortedLessons.length ? sortedLessons.map((lesson) => {
            const expanded = expandedLessonId === lesson.id;
            return (
              <article key={lesson.id} style={{ display: "grid", gap: 7, padding: 9, borderRadius: 13, background: "rgba(255,255,255,0.8)", border: "1px solid rgba(13,95,168,0.12)" }}>
                <button type="button" onClick={() => setExpandedLessonId(expanded ? null : lesson.id)} aria-expanded={expanded} style={{ display: "grid", gridTemplateColumns: lesson.cover_url ? "52px minmax(0, 1fr) auto" : "minmax(0, 1fr) auto", gap: 8, alignItems: "center", border: 0, padding: 0, background: "transparent", color: "inherit", textAlign: "left", cursor: "pointer", font: "inherit" }}>
                  {lesson.cover_url ? <img src={lesson.cover_url} alt="" style={{ width: 52, height: 42, objectFit: "cover", borderRadius: 9 }} /> : null}
                  <span style={{ minWidth: 0 }}>
                    <strong style={{ display: "block", color: "#07172C", fontSize: isCompact ? 11 : 13 }}>{lesson.title || `Video ${lesson.slot_number}`}</strong>
                    <span style={{ display: "block", marginTop: 2, color: "#587087", fontSize: isCompact ? 10 : 11 }}>{lessonDuration(lesson.duration_seconds)} · {lessonPrice(lesson)}</span>
                  </span>
                  <span aria-hidden="true" style={{ color: "#0B4EA2", fontSize: 18 }}>{expanded ? "−" : "+"}</span>
                </button>
                {expanded ? (
                  <div style={{ display: "grid", gap: 7, paddingTop: 7, borderTop: "1px solid rgba(13,95,168,0.12)" }}>
                    {lesson.preview_video_url ? <video src={lesson.preview_video_url} controls preload="metadata" playsInline style={{ width: "100%", maxHeight: 170, borderRadius: 10, background: "#07172C" }} /> : null}
                    <div style={{ color: "#24415C", fontSize: isCompact ? 10.5 : 12, lineHeight: 1.4 }}>{lesson.description || "The content creator has not added the lesson summary yet."}</div>
                    <div style={{ color: "#7A5B25", fontSize: isCompact ? 10.5 : 11, fontWeight: 900 }}>{lessonPrice(lesson)}</div>
                    <SubtleButton type="button" onClick={onRequestAccess} minWidth={0} fullWidth stableHeight={isCompact ? 40 : 44} debugId={`shop-gallery.vault.visitor.lesson.${lesson.id}.request-access`}>Request full lesson access</SubtleButton>
                    <div style={{ color: "#587087", fontSize: isCompact ? 10 : 11, lineHeight: 1.35 }}>After authorised access, the existing Vault flow can provide questions, comments, ratings and likes for this lesson.</div>
                  </div>
                ) : null}
              </article>
            );
          }) : <div style={{ padding: 12, borderRadius: 12, background: "rgba(255,255,255,0.72)", color: "#587087", fontSize: isCompact ? 11 : 12 }}>The owner has not published recorded lessons yet.</div>}
        </section>
      </div>
      {voiceNote ? <section aria-label="Creator voice note" data-vault-creator-voice="true" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: 10, alignItems: "center", padding: isCompact ? 10 : 12, borderRadius: 16, background: "#FFFFFF", border: "1px solid rgba(13,95,168,0.14)" }}><div><div style={{ color: "#123B63", fontSize: isCompact ? 11 : 13, fontWeight: 950 }}>Message from the creator</div><div style={{ marginTop: 3, color: "#587087", fontSize: isCompact ? 10 : 11 }}>Listen to the owner’s latest public voice note.</div></div>{voiceNote}</section> : null}
    </div>
  );
}
