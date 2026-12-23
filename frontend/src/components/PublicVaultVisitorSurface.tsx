import React, { useEffect, useMemo, useState } from "react";
import { PrimaryButton, SecondaryButton, SubtleButton } from "./StableButton";
import OriginLink from "./OriginLink";
import productionCategoryPlaceholder from "../assets/vault/vault-category-production.svg";
import technicalCategoryPlaceholder from "../assets/vault/vault-category-technical-services.svg";
import teachingCategoryPlaceholder from "../assets/vault/vault-category-teaching-education.svg";
import businessCategoryPlaceholder from "../assets/vault/vault-category-business.svg";
import skillCategoryPlaceholder from "../assets/vault/vault-category-skill-acquisition.svg";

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

type VaultVisitorCategoryKey =
  | "production"
  | "technical-services"
  | "teaching-education"
  | "business"
  | "skill-acquisition"
  | "demonstrations";

type VaultVisitorCategory = {
  key: VaultVisitorCategoryKey;
  label: string;
  shortLabel: string;
  benefit: string;
  expectation: string;
  accent: string;
  image: string;
};

const VAULT_VISITOR_CATEGORIES: VaultVisitorCategory[] = [
  {
    key: "production",
    label: "Production",
    shortLabel: "Make and package",
    benefit: "See useful products made step by step.",
    expectation: "Practical demonstrations that help you understand the process before you decide whether the full lesson is right for you.",
    accent: "#5A35A5",
    image: productionCategoryPlaceholder,
  },
  {
    key: "technical-services",
    label: "Technical Services",
    shortLabel: "Solve practical problems",
    benefit: "Learn how skilled services are carried out.",
    expectation: "Clear demonstrations of tools, decisions and techniques you can follow at your own pace.",
    accent: "#0B4EA2",
    image: technicalCategoryPlaceholder,
  },
  {
    key: "teaching-education",
    label: "Teaching & Education",
    shortLabel: "Understand the subject",
    benefit: "Build knowledge through guided teaching.",
    expectation: "Lessons designed to explain the subject clearly, with a short preview before full access is arranged.",
    accent: "#D28B00",
    image: teachingCategoryPlaceholder,
  },
  {
    key: "business",
    label: "Business",
    shortLabel: "Grow a useful venture",
    benefit: "Learn practical ways to plan, sell and improve.",
    expectation: "Real-world guidance that connects ideas to decisions you can use in your own work.",
    accent: "#148A50",
    image: businessCategoryPlaceholder,
  },
  {
    key: "skill-acquisition",
    label: "Skill Acquisition",
    shortLabel: "Learn by doing",
    benefit: "Develop a skill with real mentoring.",
    expectation: "Step-by-step practice, examples and creator guidance to help you move from watching to doing.",
    accent: "#1B5E9E",
    image: skillCategoryPlaceholder,
  },
  {
    key: "demonstrations",
    label: "Demonstrations",
    shortLabel: "See it in action",
    benefit: "See a product, service or process demonstrated clearly.",
    expectation: "Focused demonstrations that show how something works, performs or is used before you arrange the full lesson with the creator.",
    accent: "#B24A1B",
    image: productionCategoryPlaceholder,
  },
];

type PublicVaultVisitorSurfaceProps = {
  isCompact: boolean;
  lessons: PublicVaultVisitorLesson[];
  upcomingSession: PublicVaultVisitorSession | null;
  placeholderImage: string;
  ownerPreview?: boolean;
  voiceNote?: React.ReactNode;
  notifyPressed?: boolean;
  notifyDisabled?: boolean;
  onNotify: () => void;
  onNeed: () => void;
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

function lessonBuyerPrice(lesson: PublicVaultVisitorLesson): string {
  const price = String(lesson.price || "").trim();
  const currency = String(lesson.currency || "").trim().toUpperCase();
  if (price && currency && !["PC", "PIPELINE_CREDIT", "PIPELINE CREDITS"].includes(currency)) {
    return `Creator price: ${currency} ${price}`;
  }
  return "Full lesson arranged directly with the creator";
}

export default function PublicVaultVisitorSurface({
  isCompact,
  lessons,
  upcomingSession,
  placeholderImage,
  ownerPreview = false,
  voiceNote,
  notifyPressed = false,
  notifyDisabled = false,
  onNotify,
  onNeed,
  onRequestAccess,
}: PublicVaultVisitorSurfaceProps) {
  const [selectedCategoryKey, setSelectedCategoryKey] = useState<VaultVisitorCategoryKey | null>(null);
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
  const selectedCategory = selectedCategoryKey
    ? VAULT_VISITOR_CATEGORIES.find((category) => category.key === selectedCategoryKey) || null
    : null;
  const selectedCategoryIndex = selectedCategory
    ? VAULT_VISITOR_CATEGORIES.findIndex((category) => category.key === selectedCategory.key)
    : -1;
  const selectedLesson = selectedCategoryIndex >= 0
    ? sortedLessons.find((lesson) => Number(lesson.slot_number) === selectedCategoryIndex + 1) || null
    : null;
  const liveLabel = isLive ? "LIVE NOW" : upcomingSession ? "UPCOMING" : "COMING SOON";

  return (
    <div data-vault-visitor-surface="true" style={{ display: "grid", gap: isCompact ? 12 : 16, marginTop: isCompact ? 10 : 16 }}>
      <div style={{ color: "#123B63", fontSize: isCompact ? 12 : 15, fontWeight: 950 }}>
        Learn something useful, at your pace
      </div>
      {!ownerPreview ? (
        <div data-vault-visitor-need-action="true" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: isCompact ? "9px 10px" : "11px 12px", borderRadius: 14, border: "1px solid rgba(11,45,74,0.14)", background: "linear-gradient(135deg, #F7FBFF 0%, #EDF5FF 100%)" }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ color: "#07172C", fontSize: isCompact ? 12 : 13, fontWeight: 950 }}>Looking for something else?</div>
            <div style={{ marginTop: 2, color: "#617085", fontSize: isCompact ? 10.5 : 12, fontWeight: 700 }}>Tell the shop owner what you need.</div>
          </div>
          <PrimaryButton type="button" onClick={onNeed} minWidth={0} stableHeight={isCompact ? 40 : 44} debugId="shop-gallery.vault.visitor.what-do-you-need" aria-label="What do you need?" style={{ flexShrink: 0, minWidth: isCompact ? 142 : 166, padding: "7px 12px", borderRadius: 999, fontSize: isCompact ? 11.5 : 13, whiteSpace: "nowrap", background: "linear-gradient(180deg, #0C5E9C 0%, #073B68 100%)", border: "1px solid rgba(7,59,104,0.78)" }}>
            What do you need?
          </PrimaryButton>
        </div>
      ) : null}
      <div style={{ display: "grid", gridTemplateColumns: isCompact ? "minmax(0, 1fr)" : "repeat(2, minmax(0, 1fr))", gap: isCompact ? 12 : 16 }}>
        <section aria-label="Live streams" data-vault-live-stream="true" style={{ order: 2, display: "grid", gap: 9, padding: isCompact ? 10 : 14, borderRadius: 18, background: "linear-gradient(180deg, #FFF8F5 0%, #FFF1ED 100%)", border: "1px solid rgba(219,77,52,0.16)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
            <span style={{ color: "#B12D1F", fontSize: isCompact ? 11 : 13, fontWeight: 950 }}>LIVE STREAMS</span>
            <span style={{ color: isLive ? "#B12D1F" : "#7A5B25", fontSize: isCompact ? 10 : 11, fontWeight: 900 }}>{liveLabel}</span>
          </div>
          {upcomingSession?.teaser_video_url ? (
            <video src={upcomingSession.teaser_video_url} controls preload="metadata" playsInline style={{ width: "100%", height: isCompact ? 150 : 210, objectFit: "cover", borderRadius: 14, background: "#07172C" }} />
          ) : (
            <img src={posterUrl} alt={upcomingSession?.title ? `Live stream: ${upcomingSession.title}` : "Live stream placeholder"} style={{ width: "100%", height: isCompact ? 150 : 210, objectFit: "cover", borderRadius: 14, display: "block" }} />
          )}
          <div style={{ color: "#07172C", fontSize: isCompact ? 16 : 20, lineHeight: 1.15, fontWeight: 950 }}>
            {upcomingSession?.title || "Join live demonstrations when they happen"}
          </div>
          <div style={{ color: "#587087", fontSize: isCompact ? 11 : 12, lineHeight: 1.4 }}>
            {upcomingSession?.purpose || "Watch practical teaching, demonstrations and Q&A in real time when a session is published."}
          </div>
          <div style={{ padding: 9, borderRadius: 12, background: "rgba(255,255,255,0.72)", color: "#7A5B25", fontSize: isCompact ? 11 : 12, fontWeight: 900 }}>
            {upcomingSession?.scheduled_at ? `${new Date(upcomingSession.scheduled_at).toLocaleString()} · ${countdown}` : "Upcoming dates will appear here."}
          </div>
          {upcomingSession?.join_url ? (
            <OriginLink to={upcomingSession.join_url} data-cta-id="shop-gallery.vault.visitor.open-live-stream" target="_blank" rel="noreferrer" style={{ color: "#0B4EA2", fontSize: isCompact ? 11 : 12, fontWeight: 900, textDecoration: "underline" }}>
              Open live-stream link
            </OriginLink>
          ) : (
            <div style={{ color: "#7A5B25", fontSize: isCompact ? 10 : 11, lineHeight: 1.35 }}>The live-stream link will appear when the creator publishes it.</div>
          )}
          {ownerPreview ? (
            <div style={{ padding: 9, borderRadius: 12, background: "rgba(255,255,255,0.72)", color: "#7A5B25", fontSize: isCompact ? 10 : 11, lineHeight: 1.35 }}>Owner preview: visitors will be able to receive notifications and request an invitation here.</div>
          ) : (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 8 }}>
                <PrimaryButton type="button" onClick={onNotify} disabled={notifyDisabled} minWidth={0} fullWidth stableHeight={isCompact ? 42 : 46} debugId="shop-gallery.vault.visitor.notify-live">
                  {notifyPressed ? "Notifications on" : "Notify me"}
                </PrimaryButton>
                <SecondaryButton type="button" onClick={onRequestAccess} minWidth={0} fullWidth stableHeight={isCompact ? 42 : 46} debugId="shop-gallery.vault.visitor.request-invitation">
                  Request invitation
                </SecondaryButton>
              </div>
              <div style={{ color: "#7A5B25", fontSize: isCompact ? 10 : 11, lineHeight: 1.35 }}>Get notified when a session is scheduled. Invitations and any session arrangement stay directly with the creator.</div>
            </>
          )}
        </section>

        <section aria-label="Recorded videos" data-vault-recorded-lessons="true" style={{ order: 1, display: "grid", gap: 9, padding: isCompact ? 10 : 14, borderRadius: 18, background: "linear-gradient(180deg, #F4FAFF 0%, #EAF3FF 100%)", border: "1px solid rgba(13,95,168,0.16)" }}>
          <div style={{ color: "#0B4EA2", fontSize: isCompact ? 11 : 13, fontWeight: 950 }}>RECORDED VIDEOS</div>
          <div style={{ color: "#07172C", fontSize: isCompact ? 16 : 20, lineHeight: 1.15, fontWeight: 950 }}>{selectedCategory ? selectedCategory.label : "Choose a topic that helps you"}</div>
          <div style={{ color: "#587087", fontSize: isCompact ? 11 : 12, lineHeight: 1.4 }}>{selectedCategory ? selectedCategory.benefit : "Browse six practical learning areas. Open one to see what you can expect."}</div>
          {!selectedCategory ? (
            <div data-vault-recorded-category-grid="true" style={{ display: "grid", gridTemplateColumns: isCompact ? "repeat(2, minmax(0, 1fr))" : "repeat(3, minmax(0, 1fr))", gap: 8 }}>
              {VAULT_VISITOR_CATEGORIES.map((category, categoryIndex) => {
                const lesson = sortedLessons.find((item) => Number(item.slot_number) === categoryIndex + 1);
                return (
                  <SubtleButton key={category.key} type="button" debugId={`shop-gallery.vault.visitor.category.${category.key}`} onClick={() => setSelectedCategoryKey(category.key)} data-vault-category={category.key} style={{ display: "grid", gap: 6, minWidth: 0, padding: 0, overflow: "hidden", border: "1px solid rgba(13,95,168,0.14)", borderRadius: 14, background: "rgba(255,255,255,0.84)", color: "inherit", textAlign: "left", cursor: "pointer", font: "inherit" }}>
                    <div style={{ position: "relative", height: isCompact ? 74 : 98, background: `linear-gradient(135deg, ${category.accent}, #07172C)` }}>
                      <img src={lesson?.cover_url || category.image} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", opacity: lesson?.cover_url ? 1 : 0.9 }} />
                      <span style={{ position: "absolute", left: 7, bottom: 7, padding: "3px 6px", borderRadius: 999, background: "rgba(7,23,44,0.78)", color: "#FFFFFF", fontSize: isCompact ? 8.5 : 10, fontWeight: 950 }}>{lesson ? "LESSON AVAILABLE" : "COMING SOON"}</span>
                    </div>
                    <span style={{ display: "grid", gap: 2, padding: "0 8px 9px" }}>
                      <strong style={{ color: "#07172C", fontSize: isCompact ? 10.5 : 12 }}>{category.label}</strong>
                      <span style={{ color: "#587087", fontSize: isCompact ? 9.5 : 10.5, lineHeight: 1.25 }}>{lesson ? lesson.title : category.shortLabel}</span>
                    </span>
                  </SubtleButton>
                );
              })}
            </div>
          ) : (
            <article data-vault-category-detail={selectedCategory.key} style={{ display: "grid", gap: 9, padding: 10, borderRadius: 14, background: "rgba(255,255,255,0.86)", border: `1px solid ${selectedCategory.accent}33` }}>
              <SubtleButton type="button" debugId="shop-gallery.vault.visitor.back-to-topics" onClick={() => setSelectedCategoryKey(null)} style={{ justifySelf: "start", border: 0, padding: 0, background: "transparent", color: "#0B4EA2", font: "inherit", fontSize: isCompact ? 10.5 : 12, fontWeight: 950, cursor: "pointer" }}>
                Back to all six topics
              </SubtleButton>
              {selectedLesson?.preview_video_url ? (
                <video src={selectedLesson.preview_video_url} controls preload="metadata" playsInline style={{ width: "100%", maxHeight: 210, borderRadius: 11, background: "#07172C" }} />
              ) : (
                <img src={selectedLesson?.cover_url || selectedCategory.image} alt={`${selectedCategory.label} preview`} style={{ width: "100%", height: isCompact ? 150 : 210, objectFit: "cover", borderRadius: 11, background: selectedCategory.accent }} />
              )}
              <div style={{ color: "#07172C", fontSize: isCompact ? 15 : 19, lineHeight: 1.15, fontWeight: 950 }}>{selectedLesson?.title || `${selectedCategory.label} lessons are coming soon`}</div>
              <div style={{ color: "#24415C", fontSize: isCompact ? 10.5 : 12, lineHeight: 1.45 }}>{selectedLesson?.description || selectedCategory.expectation}</div>
              <div style={{ display: "grid", gap: 4, padding: 9, borderRadius: 11, background: "#F4FAFF", color: "#587087", fontSize: isCompact ? 10 : 11, lineHeight: 1.35 }}>
                <strong style={{ color: "#123B63" }}>What you can expect</strong>
                <span>{selectedLesson ? "Watch the free preview first. Full lesson access is arranged directly with the creator." : selectedCategory.expectation}</span>
                {selectedLesson ? <span>{lessonDuration(selectedLesson.duration_seconds)} · {lessonBuyerPrice(selectedLesson)}</span> : null}
              </div>
              {selectedLesson ? <SubtleButton type="button" onClick={onRequestAccess} minWidth={0} fullWidth stableHeight={isCompact ? 40 : 44} debugId={`shop-gallery.vault.visitor.lesson.${selectedLesson.id}.request-access`}>Ask about the full lesson</SubtleButton> : <div style={{ padding: 9, borderRadius: 11, background: "#FFF8E8", color: "#7A5B25", fontSize: isCompact ? 10 : 11, fontWeight: 900 }}>This topic will show a free preview when a creator publishes a lesson here.</div>}
            </article>
          )}
        </section>
      </div>
      {voiceNote ? <section aria-label="Creator voice note" data-vault-creator-voice="true" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: 10, alignItems: "center", padding: isCompact ? 10 : 12, borderRadius: 16, background: "#FFFFFF", border: "1px solid rgba(13,95,168,0.14)" }}><div><div style={{ color: "#123B63", fontSize: isCompact ? 11 : 13, fontWeight: 950 }}>Message from the creator</div><div style={{ marginTop: 3, color: "#587087", fontSize: isCompact ? 10 : 11 }}>Listen to the owner's latest public voice note.</div></div>{voiceNote}</section> : null}
    </div>
  );
}
