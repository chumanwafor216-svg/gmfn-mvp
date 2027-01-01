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
  const selectedCategoryImage = selectedLesson?.cover_url
    || (selectedCategory?.key === "production" || selectedCategory?.key === "demonstrations"
      ? placeholderImage
      : selectedCategory?.image)
    || placeholderImage;

  function selectCategoryAt(index: number) {
    const category = VAULT_VISITOR_CATEGORIES[index];
    if (category) setSelectedCategoryKey(category.key);
  }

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

        <section aria-label="Recorded lessons" data-vault-recorded-lessons="true" style={{ order: 1, display: "grid", gap: 10, padding: isCompact ? 10 : 14, borderRadius: 18, background: "linear-gradient(180deg, #F4FAFF 0%, #EAF3FF 100%)", border: "1px solid rgba(13,95,168,0.16)" }}>
          <div style={{ color: "#0B4EA2", fontSize: isCompact ? 11 : 13, fontWeight: 950 }}>RECORDED LESSONS</div>
          <div style={{ color: "#07172C", fontSize: isCompact ? 18 : 24, lineHeight: 1.12, fontWeight: 950 }}>{selectedCategory ? "Choose a learning area" : "What would you like to learn?"}</div>
          <div style={{ color: "#587087", fontSize: isCompact ? 11 : 13, lineHeight: 1.4 }}>{selectedCategory ? "Swipe or select a page." : "Explore six practical learning areas."}</div>
          {!selectedCategory ? (
            <div data-vault-recorded-category-grid="true" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: isCompact ? 9 : 12 }}>
              {VAULT_VISITOR_CATEGORIES.map((category, categoryIndex) => {
                const lesson = sortedLessons.find((item) => Number(item.slot_number) === categoryIndex + 1);
                const image = lesson?.cover_url
                  || (category.key === "production" || category.key === "demonstrations" ? placeholderImage : category.image)
                  || placeholderImage;
                return (
                  <SubtleButton key={category.key} type="button" debugId={`shop-gallery.vault.visitor.category.${category.key}`} onClick={() => selectCategoryAt(categoryIndex)} data-vault-category={category.key} style={{ display: "grid", gap: 0, minWidth: 0, padding: 0, overflow: "hidden", border: "1px solid rgba(13,95,168,0.18)", borderRadius: 16, background: "rgba(255,255,255,0.94)", color: "inherit", textAlign: "left", cursor: "pointer", font: "inherit", boxShadow: "0 4px 12px rgba(8,38,67,0.08)" }}>
                    <div style={{ position: "relative", height: isCompact ? 112 : 166, background: `linear-gradient(135deg, ${category.accent}, #07172C)` }}>
                      <img src={image} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", opacity: lesson?.cover_url || category.key === "production" || category.key === "demonstrations" ? 1 : 0.9 }} />
                      <span style={{ position: "absolute", left: 7, bottom: 7, padding: "4px 7px", borderRadius: 999, background: "rgba(7,23,44,0.84)", color: "#FFFFFF", fontSize: isCompact ? 8.5 : 10, fontWeight: 950 }}>{lesson ? "LESSON AVAILABLE" : "COMING SOON"}</span>
                    </div>
                    <span style={{ display: "grid", gap: 2, padding: isCompact ? "7px 8px 9px" : "10px 12px 12px" }}>
                      <strong style={{ color: "#07172C", fontSize: isCompact ? 11.5 : 14, lineHeight: 1.15 }}>{category.label}</strong>
                      <span style={{ color: "#587087", fontSize: isCompact ? 10 : 11.5, lineHeight: 1.25 }}>{lesson ? lesson.title : category.shortLabel}</span>
                    </span>
                  </SubtleButton>
                );
              })}
            </div>
          ) : (
            <>
              <div data-vault-category-pager="true" style={{ display: "grid", gap: 10, padding: isCompact ? "8px 0 2px" : "10px 0 4px", borderBottom: "1px solid rgba(13,95,168,0.16)" }}>
                <div style={{ display: "grid", gridTemplateColumns: "auto 1fr auto", gap: 8, alignItems: "center" }}>
                  <SubtleButton type="button" aria-label="Previous learning area" debugId="shop-gallery.vault.visitor.category.previous" onClick={() => selectCategoryAt((selectedCategoryIndex + VAULT_VISITOR_CATEGORIES.length - 1) % VAULT_VISITOR_CATEGORIES.length)} style={{ width: isCompact ? 38 : 44, height: isCompact ? 38 : 44, padding: 0, borderRadius: 12, border: "1px solid rgba(13,95,168,0.25)", background: "#FFFFFF", color: "#0B4EA2", fontSize: isCompact ? 22 : 25, lineHeight: 1, cursor: "pointer" }}>
                    ‹
                  </SubtleButton>
                  <div style={{ textAlign: "center", color: "#526C84", fontSize: isCompact ? 11 : 12, fontWeight: 850 }}>{selectedCategoryIndex + 1} of {VAULT_VISITOR_CATEGORIES.length}</div>
                  <SubtleButton type="button" aria-label="Next learning area" debugId="shop-gallery.vault.visitor.category.next" onClick={() => selectCategoryAt((selectedCategoryIndex + 1) % VAULT_VISITOR_CATEGORIES.length)} style={{ width: isCompact ? 38 : 44, height: isCompact ? 38 : 44, padding: 0, borderRadius: 12, border: "1px solid rgba(13,95,168,0.25)", background: "#FFFFFF", color: "#0B4EA2", fontSize: isCompact ? 22 : 25, lineHeight: 1, cursor: "pointer" }}>
                    ›
                  </SubtleButton>
                </div>
                <div style={{ display: "flex", gap: 6, justifyContent: "center", flexWrap: "wrap" }}>
                  {VAULT_VISITOR_CATEGORIES.map((category, categoryIndex) => (
                    <SubtleButton key={category.key} type="button" aria-label={`Open ${category.label}`} debugId={`shop-gallery.vault.visitor.category.page.${category.key}`} onClick={() => selectCategoryAt(categoryIndex)} style={{ minWidth: isCompact ? 34 : 38, minHeight: isCompact ? 32 : 36, padding: "5px 8px", borderRadius: 999, border: "1px solid rgba(13,95,168,0.22)", background: categoryIndex === selectedCategoryIndex ? "#0BAF9E" : "#FFFFFF", color: categoryIndex === selectedCategoryIndex ? "#FFFFFF" : "#07172C", fontSize: isCompact ? 11 : 12, fontWeight: 950, cursor: "pointer" }}>
                      {categoryIndex + 1}
                    </SubtleButton>
                  ))}
                </div>
                <div style={{ textAlign: "center", color: "#526C84", fontSize: isCompact ? 10 : 11, lineHeight: 1.4 }}>
                  {VAULT_VISITOR_CATEGORIES.map((category, categoryIndex) => <React.Fragment key={category.key}>{categoryIndex > 0 ? " · " : ""}<span style={{ fontWeight: categoryIndex === selectedCategoryIndex ? 950 : 700, color: categoryIndex === selectedCategoryIndex ? "#0B4EA2" : "inherit" }}>{categoryIndex + 1} {category.label}</span></React.Fragment>)}
                </div>
              </div>
              <article data-vault-category-detail={selectedCategory.key} style={{ display: "grid", gap: 9, padding: 10, borderRadius: 14, background: "rgba(255,255,255,0.86)", border: `1px solid ${selectedCategory.accent}33` }}>
              <SubtleButton type="button" debugId="shop-gallery.vault.visitor.back-to-topics" onClick={() => setSelectedCategoryKey(null)} style={{ justifySelf: "start", border: 0, padding: 0, background: "transparent", color: "#0B4EA2", font: "inherit", fontSize: isCompact ? 10.5 : 12, fontWeight: 950, cursor: "pointer" }}>
                Back to all six topics
              </SubtleButton>
              {selectedLesson?.preview_video_url ? (
                <video src={selectedLesson.preview_video_url} controls preload="metadata" playsInline style={{ width: "100%", maxHeight: 210, borderRadius: 11, background: "#07172C" }} />
              ) : (
                <img src={selectedCategoryImage} alt={`${selectedCategory.label} preview`} style={{ width: "100%", height: isCompact ? 150 : 210, objectFit: "cover", borderRadius: 11, background: selectedCategory.accent }} />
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
            </>
          )}
        </section>
      </div>
      {voiceNote ? <section aria-label="Creator voice note" data-vault-creator-voice="true" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: 10, alignItems: "center", padding: isCompact ? 10 : 12, borderRadius: 16, background: "#FFFFFF", border: "1px solid rgba(13,95,168,0.14)" }}><div><div style={{ color: "#123B63", fontSize: isCompact ? 11 : 13, fontWeight: 950 }}>Message from the creator</div><div style={{ marginTop: 3, color: "#587087", fontSize: isCompact ? 10 : 11 }}>Listen to the owner's latest public voice note.</div></div>{voiceNote}</section> : null}
    </div>
  );
}
