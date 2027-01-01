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
    shortLabel: "Make useful products",
    benefit: "See useful products made step by step.",
    expectation: "Practical demonstrations that help you understand the process before you decide whether the full lesson is right for you.",
    accent: "#5A35A5",
    image: productionCategoryPlaceholder,
  },
  {
    key: "technical-services",
    label: "Technical Services",
    shortLabel: "Repair and maintain",
    benefit: "Learn how skilled services are carried out.",
    expectation: "Clear demonstrations of tools, decisions and techniques you can follow at your own pace.",
    accent: "#0B4EA2",
    image: technicalCategoryPlaceholder,
  },
  {
    key: "teaching-education",
    label: "Teaching & Education",
    shortLabel: "Build your knowledge",
    benefit: "Build knowledge through guided teaching.",
    expectation: "Lessons designed to explain the subject clearly, with a short preview before full access is arranged.",
    accent: "#D28B00",
    image: teachingCategoryPlaceholder,
  },
  {
    key: "business",
    label: "Business",
    shortLabel: "Start and grow",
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
    shortLabel: "Watch each step",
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
  const [selectedCategoryKey, setSelectedCategoryKey] = useState<VaultVisitorCategoryKey>("production");
  const [showLiveDetails, setShowLiveDetails] = useState(false);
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
  const selectedCategory = VAULT_VISITOR_CATEGORIES.find((category) => category.key === selectedCategoryKey) || VAULT_VISITOR_CATEGORIES[0];
  const selectedCategoryIndex = VAULT_VISITOR_CATEGORIES.findIndex((category) => category.key === selectedCategory.key);
  const selectedLesson = selectedCategoryIndex >= 0
    ? sortedLessons.find((lesson) => Number(lesson.slot_number) === selectedCategoryIndex + 1) || null
    : null;
  const liveLabel = isLive ? "Live now" : upcomingSession ? "Upcoming" : "Coming soon";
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
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: isCompact ? 9 : 12 }}>
        <section aria-label="Live streams" data-vault-live-stream="true" style={{ order: 2, display: "grid", gap: 9, padding: isCompact ? 10 : 14, borderRadius: 18, background: "linear-gradient(180deg, #FFF8F5 0%, #FFF1ED 100%)", border: "1px solid rgba(219,77,52,0.16)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
            <span style={{ color: "#B12D1F", fontSize: isCompact ? 11 : 13, fontWeight: 950 }}>LIVE STREAMS</span>
            <span style={{ padding: "5px 10px", borderRadius: 999, color: isLive ? "#B12D1F" : "#7A5B25", background: "rgba(249,239,210,0.9)", fontSize: isCompact ? 10 : 11, fontWeight: 900 }}>{liveLabel}</span>
          </div>
          {upcomingSession?.teaser_video_url ? (
            <video src={upcomingSession.teaser_video_url} controls preload="metadata" playsInline style={{ width: "100%", height: isCompact ? 180 : 240, objectFit: "cover", borderRadius: 14, background: "#07172C" }} />
          ) : (
            <img src={posterUrl} alt={upcomingSession?.title ? `Live stream: ${upcomingSession.title}` : "Live stream placeholder"} style={{ width: "100%", height: isCompact ? 180 : 240, objectFit: "cover", borderRadius: 14, display: "block" }} />
          )}
          <div style={{ color: "#07172C", fontSize: isCompact ? 16 : 20, lineHeight: 1.15, fontWeight: 950 }}>
            {upcomingSession?.title || "Learn live. Ask questions."}
          </div>
          <div style={{ color: "#587087", fontSize: isCompact ? 11 : 12, lineHeight: 1.4 }}>
            {upcomingSession?.purpose || "Teaching · Demonstrations · Q&A"}
          </div>
          <div style={{ padding: 9, borderRadius: 12, background: "rgba(255,255,255,0.72)", color: "#7A5B25", fontSize: isCompact ? 11 : 12, fontWeight: 900 }}>
            <span aria-hidden="true" style={{ marginRight: 7 }}>🗓</span>
            {upcomingSession?.scheduled_at ? `${new Date(upcomingSession.scheduled_at).toLocaleString()} · ${countdown}` : "No sessions scheduled yet"}
          </div>
          {upcomingSession?.join_url ? (
            <OriginLink to={upcomingSession.join_url} data-cta-id="shop-gallery.vault.visitor.open-live-stream" target="_blank" rel="noreferrer" style={{ color: "#0B4EA2", fontSize: isCompact ? 11 : 12, fontWeight: 900, textDecoration: "underline" }}>
              Open live-stream link
            </OriginLink>
          ) : (
            <div style={{ color: "#7A5B25", fontSize: isCompact ? 10 : 11, lineHeight: 1.35 }}>Join link appears when published.</div>
          )}
          {!ownerPreview ? (
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 8 }}>
              <PrimaryButton type="button" onClick={onNotify} disabled={notifyDisabled} minWidth={0} fullWidth stableHeight={isCompact ? 42 : 46} debugId="shop-gallery.vault.visitor.notify-live">
                {notifyPressed ? "Notifications on" : "Notify me"}
              </PrimaryButton>
              <SecondaryButton type="button" onClick={onRequestAccess} minWidth={0} fullWidth stableHeight={isCompact ? 42 : 46} debugId="shop-gallery.vault.visitor.request-invitation">
                Request invite
              </SecondaryButton>
            </div>
          ) : null}
          <SubtleButton type="button" onClick={() => setShowLiveDetails((current) => !current)} aria-expanded={showLiveDetails} debugId="shop-gallery.vault.visitor.live-details" style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: isCompact ? 38 : 42, padding: "7px 12px", borderRadius: 12, border: "1px solid rgba(11,45,74,0.18)", background: "rgba(255,255,255,0.72)", color: "#07172C", fontSize: isCompact ? 12 : 13, fontWeight: 900 }}>
            <span>Details</span>
            <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>{showLiveDetails ? "⌃" : "⌄"}</span>
          </SubtleButton>
          {showLiveDetails ? (
            <div style={{ display: "grid", gap: 8 }}>
              {ownerPreview ? <div style={{ padding: 9, borderRadius: 12, background: "rgba(255,255,255,0.72)", color: "#7A5B25", fontSize: isCompact ? 10 : 11, lineHeight: 1.35 }}>Owner preview: visitors will be able to receive notifications and request an invitation here.</div> : null}
              {!ownerPreview ? <div style={{ color: "#7A5B25", fontSize: isCompact ? 10 : 11, lineHeight: 1.35 }}>Get notified when a session is scheduled. Invitations and any session arrangement stay directly with the creator.</div> : null}
            </div>
          ) : null}
        </section>

        <section aria-label="Recorded lessons" data-vault-recorded-lessons="true" style={{ order: 1, display: "grid", gap: isCompact ? 7 : 9, padding: isCompact ? 8 : 12, borderRadius: 18, background: "linear-gradient(180deg, #F4FAFF 0%, #EAF3FF 100%)", border: "1px solid rgba(13,95,168,0.16)" }}>
          <div style={{ color: "#0B4EA2", fontSize: isCompact ? 10.5 : 13, fontWeight: 950 }}>RECORDED LESSONS</div>
          <div style={{ color: "#07172C", fontSize: isCompact ? 17 : 24, lineHeight: 1.08, fontWeight: 950 }}>Choose a learning area</div>
          <>
              <div data-vault-category-pager="true" style={{ display: "grid", gap: isCompact ? 6 : 8, padding: isCompact ? "2px 0 0" : "4px 0 2px", borderBottom: "1px solid rgba(13,95,168,0.16)" }}>
                <div style={{ display: "grid", gridTemplateColumns: "auto 1fr auto", gap: 6, alignItems: "center" }}>
                  <SubtleButton type="button" aria-label="Previous learning area" debugId="shop-gallery.vault.visitor.category.previous" onClick={() => selectCategoryAt((selectedCategoryIndex + VAULT_VISITOR_CATEGORIES.length - 1) % VAULT_VISITOR_CATEGORIES.length)} style={{ width: isCompact ? 34 : 42, height: isCompact ? 34 : 42, padding: 0, borderRadius: 11, border: "1px solid rgba(13,95,168,0.25)", background: "#FFFFFF", color: "#0B4EA2", fontSize: isCompact ? 20 : 24, lineHeight: 1, cursor: "pointer" }}>
                    ‹
                  </SubtleButton>
                  <div style={{ textAlign: "center", color: "#526C84", fontSize: isCompact ? 11 : 12, fontWeight: 850 }}>{selectedCategoryIndex + 1} of {VAULT_VISITOR_CATEGORIES.length}</div>
                  <SubtleButton type="button" aria-label="Next learning area" debugId="shop-gallery.vault.visitor.category.next" onClick={() => selectCategoryAt((selectedCategoryIndex + 1) % VAULT_VISITOR_CATEGORIES.length)} style={{ width: isCompact ? 34 : 42, height: isCompact ? 34 : 42, padding: 0, borderRadius: 11, border: "1px solid rgba(13,95,168,0.25)", background: "#FFFFFF", color: "#0B4EA2", fontSize: isCompact ? 20 : 24, lineHeight: 1, cursor: "pointer" }}>
                    ›
                  </SubtleButton>
                </div>
                <div style={{ display: "flex", gap: 5, justifyContent: "center", flexWrap: "wrap" }}>
                  {VAULT_VISITOR_CATEGORIES.map((category, categoryIndex) => (
                    <SubtleButton key={category.key} type="button" aria-label={`Open ${category.label}`} debugId={`shop-gallery.vault.visitor.category.page.${category.key}`} onClick={() => selectCategoryAt(categoryIndex)} style={{ minWidth: isCompact ? 30 : 36, minHeight: isCompact ? 29 : 34, padding: "4px 7px", borderRadius: 999, border: "1px solid rgba(13,95,168,0.22)", background: categoryIndex === selectedCategoryIndex ? "#0BAF9E" : "#FFFFFF", color: categoryIndex === selectedCategoryIndex ? "#FFFFFF" : "#07172C", fontSize: isCompact ? 10.5 : 12, fontWeight: 950, cursor: "pointer" }}>
                      {categoryIndex + 1}
                    </SubtleButton>
                  ))}
                </div>
                <div style={{ textAlign: "center", color: "#526C84", fontSize: isCompact ? 9.5 : 11, lineHeight: 1.2 }}>
                  {VAULT_VISITOR_CATEGORIES.map((category, categoryIndex) => <React.Fragment key={category.key}>{categoryIndex > 0 ? " · " : ""}<span style={{ fontWeight: categoryIndex === selectedCategoryIndex ? 950 : 700, color: categoryIndex === selectedCategoryIndex ? "#0B4EA2" : "inherit" }}>{categoryIndex + 1} {category.label}</span></React.Fragment>)}
                </div>
              </div>
              <article data-vault-category-detail={selectedCategory.key} data-vault-card-design="products-services" style={{ display: "grid", gap: 0, borderRadius: 16, border: 0, background: "#FFFFFF", overflow: "hidden", boxShadow: "0 8px 24px rgba(8,38,67,0.08)", width: "100%", maxWidth: "100%", boxSizing: "border-box", position: "relative" }}>
              <div style={{ position: "relative", display: "block", background: "#F7F7F4" }}>
              {selectedLesson?.preview_video_url ? (
                <video src={selectedLesson.preview_video_url} controls preload="metadata" playsInline style={{ width: "100%", height: isCompact ? "auto" : 300, aspectRatio: isCompact ? "4 / 5" : undefined, objectFit: "cover", background: "#F7F7F4", display: "block" }} />
              ) : (
                <img src={selectedCategoryImage} alt={`${selectedCategory.label} preview`} style={{ width: "100%", height: isCompact ? "auto" : 300, aspectRatio: isCompact ? "4 / 5" : undefined, objectFit: "cover", background: "#F7F7F4", display: "block" }} />
              )}
              <span style={{ position: "absolute", top: 8, left: 8, zIndex: 3, padding: "4px 8px", borderRadius: 999, color: "#FFFFFF", background: "rgba(6,24,39,0.72)", border: "1px solid rgba(255,255,255,0.72)", boxShadow: "0 5px 12px rgba(2,12,27,0.22)", backdropFilter: "blur(5px)", fontSize: 10, fontWeight: 900, lineHeight: 1 }}>{selectedLesson ? "LESSON AVAILABLE" : "COMING SOON"}</span>
              </div>
              <div style={{ display: "grid", minHeight: 0, height: "auto", alignContent: "start", gap: isCompact ? 7 : 8, padding: isCompact ? "12px 10px 12px" : "10px 12px 11px", boxSizing: "border-box", background: "#FFFFFF" }}>
              <div style={{ margin: 0, padding: 0, color: "#07172C", fontSize: isCompact ? 13 : 16, lineHeight: 1.08, fontWeight: 900, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{selectedLesson?.title || selectedCategory.label}</div>
              <div style={{ paddingTop: 2, color: "#07172C", fontSize: isCompact ? 11.2 : 14, lineHeight: 1.05, fontWeight: 900, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: isCompact ? "100%" : undefined }}>{selectedLesson?.description || selectedCategory.shortLabel}</div>
              <div style={{ display: "none" }}>
                <strong style={{ color: "#123B63" }}>What you can expect</strong>
                <span>{selectedLesson ? "Watch the free preview first. Full lesson access is arranged directly with the creator." : selectedCategory.expectation}</span>
                {selectedLesson ? <span>{lessonDuration(selectedLesson.duration_seconds)} · {lessonBuyerPrice(selectedLesson)}</span> : null}
              </div>
              {selectedLesson ? <SubtleButton type="button" onClick={onRequestAccess} minWidth={0} fullWidth stableHeight={isCompact ? 40 : 44} debugId={`shop-gallery.vault.visitor.lesson.${selectedLesson.id}.request-access`}>Ask about the full lesson</SubtleButton> : null}
              </div>
              </article>
          </>
        </section>
      </div>
      {!ownerPreview ? (
        <PrimaryButton
          type="button"
          onClick={onNeed}
          debugId="shop-gallery.vault.visitor.what-do-you-need"
          aria-label="What do you need?"
          data-public-shop-demand-entry="true"
          data-vault-visitor-need-action="true"
          className="public-shop-demand-entry"
          style={{ width: "100%", display: "grid", textAlign: "left", font: "inherit", cursor: "pointer" }}
        >
          <span className="public-shop-demand-icon" aria-hidden="true">
            <span className="public-shop-demand-headset" aria-hidden="true">
              <span className="public-shop-demand-headset-band" />
              <span className="public-shop-demand-headset-ear public-shop-demand-headset-ear-left" />
              <span className="public-shop-demand-headset-ear public-shop-demand-headset-ear-right" />
              <span className="public-shop-demand-headset-mic" />
            </span>
          </span>
          <div className="public-shop-demand-copy">
            <div className="public-shop-demand-title">Find something you need.</div>
            <div className="public-shop-demand-helper">Open a private General Chat with this merchant.</div>
            <div className="public-shop-demand-cta-label">What do you need?</div>
          </div>
          <span className="public-shop-demand-action" aria-hidden="true" style={{ flexShrink: 0, display: "grid", placeItems: "center" }}>
            ›
          </span>
        </PrimaryButton>
      ) : null}
      {voiceNote ? <section aria-label="Creator voice note" data-vault-creator-voice="true" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: 10, alignItems: "center", padding: isCompact ? 10 : 12, borderRadius: 16, background: "#FFFFFF", border: "1px solid rgba(13,95,168,0.14)" }}><div><div style={{ color: "#123B63", fontSize: isCompact ? 11 : 13, fontWeight: 950 }}>Message from the creator</div><div style={{ marginTop: 3, color: "#587087", fontSize: isCompact ? 10 : 11 }}>Listen to the owner's latest public voice note.</div></div>{voiceNote}</section> : null}
    </div>
  );
}
