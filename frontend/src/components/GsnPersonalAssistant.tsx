import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  matchGuideItem,
  type NextActionGuideItem,
} from "./NextActionGuide";
import VoiceNoteRecorder, {
  type VoiceNoteRecorderHandle,
} from "./VoiceNoteRecorder";
import GsnMicrophoneIcon from "./GsnMicrophoneIcon";
import {
  isFeatureExplanationRequest,
  matchGsnFeature,
} from "./GsnFeatureGuide";
import {
  PrimaryButton,
  SecondaryButton,
  SubtleButton,
} from "./StableButton";
import { GsnRealisticIcon } from "./GsnRealisticIcon";
import { requestPersonalAssistantTranscription } from "../lib/api";
import { APP_ROUTES, routeWithCommunity } from "../lib/appRoutes";

type AssistantMessage = {
  role: "member" | "assistant";
  text: string;
};

type LauncherPosition = {
  x: number;
  y: number;
};

type LauncherDragState = LauncherPosition & {
  pointerId: number;
  startX: number;
  startY: number;
  moved: boolean;
};

type Props = {
  communityId?: number | null;
  isCompact: boolean;
  memberKey: string;
};

const QUICK_ACTIONS = [
  "Guide me to onboard",
  "Sign up",
  "Create a Reel",
  "Invite a friend",
  "View my ID card",
  "Send my ID card",
] as const;

const LAUNCHER_POSITION_KEY = "gsn.personal-assistant.launcher-position.v1";
const LAUNCHER_SIZE = 56;
const LAUNCHER_EDGE_GAP = 12;
const LAUNCHER_TOP_GAP = 72;
const LAUNCHER_BOTTOM_GAP = 96;

function clampLauncherPosition(position: LauncherPosition): LauncherPosition {
  if (typeof window === "undefined") return position;
  const maximumX = Math.max(
    LAUNCHER_EDGE_GAP,
    window.innerWidth - LAUNCHER_SIZE - LAUNCHER_EDGE_GAP
  );
  const maximumY = Math.max(
    LAUNCHER_TOP_GAP,
    window.innerHeight - LAUNCHER_SIZE - LAUNCHER_BOTTOM_GAP
  );
  return {
    x: Math.min(maximumX, Math.max(LAUNCHER_EDGE_GAP, position.x)),
    y: Math.min(maximumY, Math.max(LAUNCHER_TOP_GAP, position.y)),
  };
}

function saveLauncherPosition(position: LauncherPosition) {
  try {
    window.localStorage.setItem(LAUNCHER_POSITION_KEY, JSON.stringify(position));
  } catch {
    // The launcher still works for this visit when storage is unavailable.
  }
}

const NAVIGATION_ITEMS: NextActionGuideItem[] = [
  {
    id: "onboarding-guide",
    label: "Open my GSN guide",
    detail:
      "I will open the GSN guide. It explains the main features and helps you choose a good first step.",
    to: APP_ROUTES.GUIDE + "?tab=guide",
    keywords: [
      "guide me to onboard",
      "onboard me",
      "onboarding",
      "getting started",
      "show me around",
      "how do i start",
      "new to gsn",
    ],
    tone: "primary",
  },
  {
    id: "sign-up",
    label: "Open GSN sign-up",
    detail:
      "I will open the welcome page. A new member can start a community or find one to join.",
    to: APP_ROUTES.WELCOME + "?entry=create",
    keywords: [
      "sign up",
      "signup",
      "register",
      "create account",
      "new member",
      "join gsn",
    ],
    tone: "primary",
  },
  {
    id: "shop-reel",
    label: "Create a Shop Reel",
    detail:
      "I will open the Shop Reel tools. You can choose a real picture or video, review the Reel and decide whether to share it.",
    technical: "GSN Shop Reel",
    to: APP_ROUTES.SHOP + "#gsn-shop-reel",
    keywords: [
      "create a reel",
      "create reel",
      "shop reel",
      "make a reel",
      "reel",
    ],
  },
  {
    id: "invite-friend",
    label: "Invite a friend",
    detail:
      "I will open Build First Circle, where you can prepare and share an official GSN invite.",
    to: APP_ROUTES.BUILD_FIRST_CIRCLE,
    keywords: [
      "invite a friend",
      "invite friend",
      "invite someone",
      "send invite",
      "share invite",
      "build first circle",
    ],
  },
  {
    id: "view-id-card",
    label: "View my GSN ID card",
    detail:
      "I will open your official GSN ID card on its own, so it is easy to read.",
    technical: "GSN ID Card",
    to: APP_ROUTES.CCI + "?view=card&display=card-only",
    keywords: [
      "view my id card",
      "view id card",
      "show my id card",
      "open my id card",
      "gsn id card",
    ],
  },
  {
    id: "send-id-card",
    label: "Send my GSN ID card",
    detail:
      "I will open your GSN ID card and its sharing choices. You will choose how to send it.",
    technical: "Share GSN ID Card",
    to: APP_ROUTES.CCI + "?view=card&display=card-only&action=share",
    keywords: [
      "send my id card",
      "send id card",
      "share my id card",
      "share id card",
      "send gsn card",
    ],
  },
  {
    id: "trust-slip",
    label: "Prepare or share my TrustSlip",
    detail:
      "Open your TrustSlip purpose choices. You will choose why you are sharing it and review the paper before anything leaves GSN.",
    technical: "TrustSlip",
    to: `${APP_ROUTES.TRUST_SLIP}#trust-slip-purpose-selection`,
    keywords: [
      "send trustslip",
      "send trust slip",
      "share trustslip",
      "share trust slip",
      "prepare trustslip",
      "trust paper",
      "trust document",
    ],
    tone: "primary",
  },
  {
    id: "spotlight",
    label: "Create a Spotlight advert",
    detail:
      "Open the existing Spotlight workflow. Your Shop, product, media, review and publish controls remain unchanged.",
    technical: "Spotlight",
    to: APP_ROUTES.FREE_SPOTLIGHT,
    keywords: ["advertise", "advert", "promote", "promotion", "sell my product"],
  },
  {
    id: "shop",
    label: "Work on my Shop",
    detail: "Open your existing Shop controls, products, services and updates.",
    to: APP_ROUTES.SHOP_ME,
    keywords: ["shop", "product", "service", "shop update", "add product"],
  },
  {
    id: "demand-box",
    label: "Open Demand Box",
    detail:
      "Open needs, product matches, purchase requests and their private conversations.",
    technical: "Demand Box",
    to: APP_ROUTES.DEMAND_BOX,
    keywords: ["demand", "need", "buy", "request to buy", "purchase request"],
  },
  {
    id: "community",
    label: "Open Community Home",
    detail: "Return to your selected community and its approved member actions.",
    to: APP_ROUTES.COMMUNITY,
    keywords: ["community", "my people", "community home"],
  },
  {
    id: "marketplace",
    label: "Open Marketplace",
    detail: "Browse the existing opportunity, buying and selling entry points.",
    to: APP_ROUTES.MARKETPLACE,
    keywords: ["market", "marketplace", "buy something", "find seller"],
  },
  {
    id: "finance",
    label: "Open Finance",
    detail: "Open your existing money records and payment evidence without moving money.",
    to: APP_ROUTES.FINANCE,
    keywords: ["finance", "money", "payment record", "bank details"],
  },
  {
    id: "loans",
    label: "Open Loan Support",
    detail: "Open the existing loan and community-support journey.",
    to: APP_ROUTES.LOANS,
    keywords: ["loan", "borrow", "borrowing", "repay", "guarantor"],
  },
  {
    id: "trust",
    label: "Open Trust Passport",
    detail: "Review your existing trust identity and evidence routes.",
    to: APP_ROUTES.TRUST,
    keywords: ["trust", "trust passport", "trust record", "trust score"],
  },
  {
    id: "notifications",
    label: "Open my notifications",
    detail: "Open your Action Inbox and recent GSN notifications.",
    to: APP_ROUTES.NOTIFICATIONS,
    keywords: ["notification", "inbox", "attention", "message"],
  },
  {
    id: "dashboard",
    label: "Open my Dashboard",
    detail: "I will open your Dashboard and its current GSN guidance.",
    to: APP_ROUTES.DASHBOARD,
    keywords: ["dashboard", "market wisdom", "business guidance"],
  },
  {
    id: "commitments",
    label: "Open Focus Commitments",
    detail: "I will open Focus Commitments so you can choose or update one practical step.",
    to: APP_ROUTES.COMMITMENTS,
    keywords: ["focus commitments", "commitment", "my next step", "goal"],
  },
  {
    id: "profile",
    label: "Open My GSN",
    detail: "Open your identity, communities, settings and member guide.",
    to: APP_ROUTES.PROFILE,
    keywords: ["profile", "my gsn", "settings", "account"],
  },
  {
    id: "help",
    label: "Open Help Desk",
    detail: "Open the existing support and help route.",
    to: APP_ROUTES.HELP_DESK,
    keywords: ["help", "support", "problem", "stuck", "complaint"],
  },
];

function safeText(value: unknown): string {
  return String(value ?? "").trim();
}

function requestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `personal-assistant-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

async function audioDurationSeconds(file: File): Promise<number> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<number>((resolve, reject) => {
      const audio = document.createElement("audio");
      const timer = window.setTimeout(() => reject(new Error("Voice duration was unavailable.")), 5000);
      audio.preload = "metadata";
      audio.onloadedmetadata = () => {
        window.clearTimeout(timer);
        const duration = Number(audio.duration);
        if (Number.isFinite(duration) && duration > 0) resolve(duration);
        else reject(new Error("Voice duration was unavailable."));
      };
      audio.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error("Voice duration was unavailable."));
      };
      audio.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function GsnPersonalAssistant({
  communityId = null,
  isCompact,
  memberKey,
}: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = React.useState(false);
  const [messages, setMessages] = React.useState<AssistantMessage[]>([]);
  const [draft, setDraft] = React.useState("");
  const [pendingItem, setPendingItem] = React.useState<NextActionGuideItem | null>(null);
  const [voiceOpen, setVoiceOpen] = React.useState(false);
  const [voiceFile, setVoiceFile] = React.useState<File | null>(null);
  const [voiceRecording, setVoiceRecording] = React.useState(false);
  const [voiceBusy, setVoiceBusy] = React.useState(false);
  const [voiceError, setVoiceError] = React.useState("");
  const [feedbackOpen, setFeedbackOpen] = React.useState(false);
  const [launcherPosition, setLauncherPosition] = React.useState<LauncherPosition | null>(null);
  const [launcherDragging, setLauncherDragging] = React.useState(false);
  const voiceIdentity = React.useRef<{ file: File; id: string } | null>(null);
  const voiceRecorderRef = React.useRef<VoiceNoteRecorderHandle | null>(null);
  const sendLockRef = React.useRef(false);
  const launcherDragRef = React.useRef<LauncherDragState | null>(null);
  const suppressLauncherClickRef = React.useRef(false);

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(LAUNCHER_POSITION_KEY);
      if (!saved) return;
      const parsed = JSON.parse(saved) as Partial<LauncherPosition>;
      if (Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
        setLauncherPosition(
          clampLauncherPosition({ x: Number(parsed.x), y: Number(parsed.y) })
        );
      }
    } catch {
      // Ignore a damaged or unavailable saved position and use the safe default.
    }
  }, []);

  React.useEffect(() => {
    function keepLauncherOnScreen() {
      setLauncherPosition((current) => {
        if (!current) return null;
        const next = clampLauncherPosition(current);
        saveLauncherPosition(next);
        return next;
      });
    }
    window.addEventListener("resize", keepLauncherOnScreen);
    return () => window.removeEventListener("resize", keepLauncherOnScreen);
  }, []);

  function moveLauncher(event: React.PointerEvent<HTMLDivElement>) {
    const drag = launcherDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(deltaX, deltaY) < 5) return;
    drag.moved = true;
    setLauncherDragging(true);
    event.preventDefault();
    setLauncherPosition(
      clampLauncherPosition({ x: drag.x + deltaX, y: drag.y + deltaY })
    );
  }

  function finishLauncherMove(event: React.PointerEvent<HTMLDivElement>) {
    const drag = launcherDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    launcherDragRef.current = null;
    setLauncherDragging(false);
    if (!drag.moved) return;
    suppressLauncherClickRef.current = true;
    window.setTimeout(() => {
      suppressLauncherClickRef.current = false;
    }, 250);
    const moved = clampLauncherPosition({
      x: drag.x + event.clientX - drag.startX,
      y: drag.y + event.clientY - drag.startY,
    });
    const snapped = clampLauncherPosition({
      x:
        moved.x + LAUNCHER_SIZE / 2 < window.innerWidth / 2
          ? LAUNCHER_EDGE_GAP
          : window.innerWidth - LAUNCHER_SIZE - LAUNCHER_EDGE_GAP,
      y: moved.y,
    });
    setLauncherPosition(snapped);
    saveLauncherPosition(snapped);
  }

  function submit(raw = draft) {
    const memberText = safeText(raw);
    if (!memberText) return;
    const feature = isFeatureExplanationRequest(memberText)
      ? matchGsnFeature(memberText)
      : null;
    const item = matchGuideItem(memberText, NAVIGATION_ITEMS);
    const featureRoute = feature?.navigationId
      ? NAVIGATION_ITEMS.find((candidate) => candidate.id === feature.navigationId) || null
      : null;
    setMessages((current) => [
      ...current.slice(-10),
      { role: "member", text: memberText },
      {
        role: "assistant",
        text: feature
          ? [
              feature.answer,
              "Why it matters: " + feature.whyItMatters,
              "For example: " + feature.example,
              feature.nextStep,
              feature.connectsTo ? "It connects with " + feature.connectsTo + "." : "",
            ].filter(Boolean).join(" ")
          : item
          ? `${item.detail} I will open the existing GSN page only after you confirm.`
          : "I am not sure which GSN feature you mean yet. You can ask what a feature does, or tell me what you want to do, and I will help you find the next step.",
      },
    ]);
    setPendingItem(feature ? featureRoute : item);
    setFeedbackOpen(true);
    setDraft("");
  }

  function openPendingItem() {
    if (!pendingItem?.to) return;
    const target = routeWithCommunity(pendingItem.to, communityId);
    resetConversation();
    setOpen(false);
    navigate(target, { state: { gsnAssistantOrigin: `${location.pathname}${location.search}` } });
  }

  async function transcribeVoice(): Promise<string | null> {
    if (!voiceFile) return null;
    setVoiceBusy(true);
    setVoiceError("");
    try {
      const duration = await audioDurationSeconds(voiceFile);
      const identity = voiceIdentity.current;
      const clientRequestId = identity?.file === voiceFile ? identity.id : requestId();
      voiceIdentity.current = { file: voiceFile, id: clientRequestId };
      const result = await requestPersonalAssistantTranscription({
        client_request_id: clientRequestId,
        duration_seconds: duration,
        clan_id: communityId,
        audio: voiceFile,
      });
      if (result.status === "succeeded" && safeText(result.suggestion_text)) {
        return safeText(result.suggestion_text);
      } else if (result.status === "unknown") {
        setVoiceError("GSN is still checking this recording. It is safe here. Tap Send again to check the same attempt.");
      } else {
        const code = safeText(result.rejection_code);
        setVoiceError(
          code.includes("provider_http_") || code.includes("retry_exhausted")
            ? "The voice service is busy right now. Your recording is still here. Wait a moment, then tap Send again."
            : "GSN could not understand this recording yet. It is still here, so you can play it, record again, or tap Send to retry."
        );
        voiceIdentity.current = null;
      }
      return null;
    } catch (error) {
      setVoiceError(
        error instanceof Error && error.message
          ? error.message + " Your recording is still here."
          : "Voice understanding could not finish. Your recording is still here."
      );
      return null;
    } finally {
      setVoiceBusy(false);
    }
  }

  async function sendCurrent() {
    if (sendLockRef.current || voiceBusy || voiceRecording) return;
    if (!voiceFile) {
      submit();
      return;
    }
    sendLockRef.current = true;
    try {
      const transcript = await transcribeVoice();
      if (!transcript) return;
      submit(transcript);
      setVoiceFile(null);
      setVoiceOpen(false);
      voiceIdentity.current = null;
    } finally {
      sendLockRef.current = false;
    }
  }

  function resetConversation() {
    setMessages([]);
    setDraft("");
    setPendingItem(null);
    setVoiceFile(null);
    setVoiceOpen(false);
    setVoiceRecording(false);
    setVoiceError("");
    setFeedbackOpen(false);
    voiceIdentity.current = null;
  }

  return (
    <div
      data-gsn-personal-assistant-shell="true"
      data-gsn-assistant-member={safeText(memberKey) ? "member" : "unknown"}
    >
      {open ? (
        <section
          role="dialog"
          aria-modal="false"
          aria-label="GSN personal assistant"
          data-gsn-personal-assistant-panel="true"
          style={{
            position: "fixed",
            right: isCompact ? 10 : 22,
            bottom: isCompact ? "calc(92px + env(safe-area-inset-bottom, 0px))" : 88,
            width: isCompact ? "calc(100vw - 20px)" : 410,
            maxHeight: isCompact ? "min(72vh, 650px)" : "min(76vh, 700px)",
            overflowY: "auto",
            zIndex: 210,
            borderRadius: 24,
            border: "1px solid rgba(238,196,86,0.48)",
            background: "linear-gradient(180deg, #071B2D 0%, #0B2943 42%, #F8FBFF 42.2%, #F8FBFF 100%)",
            boxShadow: "0 24px 70px rgba(2,14,26,0.36)",
            padding: 14,
            color: "#FFFFFF",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <GsnRealisticIcon name="trust-shield" size={42} decorative />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ color: "#F2D16F", fontSize: 12, fontWeight: 950, letterSpacing: 0.8 }}>GSN PERSONAL ASSISTANT</div>
              <div style={{ fontSize: 20, fontWeight: 950 }}>How can I help?</div>
            </div>
            <SubtleButton type="button" onClick={() => { resetConversation(); setOpen(false); }} debugId="gsn-assistant.close" stableHeight={40} minWidth={40} aria-label="Finish and close GSN assistant">×</SubtleButton>
          </div>

          <div style={{ marginTop: 10, color: "#D6E5F1", fontSize: 12.5, lineHeight: 1.45 }}>
            Tell me what you want to understand or do. Type your question or use the microphone, and I will guide you one step at a time.
          </div>

          <div style={{ marginTop: 14, display: "grid", gap: 9 }}>
            {messages.slice(-6).map((message, index) => (
              <div
                key={`${message.role}-${index}-${message.text.slice(0, 12)}`}
                style={{
                  justifySelf: message.role === "member" ? "end" : "start",
                  maxWidth: "92%",
                  borderRadius: message.role === "member" ? "16px 16px 5px 16px" : "16px 16px 16px 5px",
                  padding: "10px 12px",
                  background: message.role === "member" ? "#0B63D1" : "#FFFFFF",
                  color: message.role === "member" ? "#FFFFFF" : "#102A43",
                  border: message.role === "member" ? "none" : "1px solid rgba(16,42,67,0.1)",
                  fontSize: 13.5,
                  lineHeight: 1.45,
                  fontWeight: message.role === "member" ? 800 : 700,
                }}
              >
                {message.text}
              </div>
            ))}
          </div>

          <div
            aria-label="Common GSN help"
            style={{
              marginTop: 12,
              display: "flex",
              gap: 7,
              overflowX: "auto",
              paddingBottom: 4,
              scrollbarWidth: "thin",
            }}
          >
            {QUICK_ACTIONS.map((label) => (
              <SubtleButton
                key={label}
                type="button"
                onClick={() => submit(label)}
                debugId={`gsn-assistant.suggestion.${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                stableHeight={36}
                minWidth={0}
                style={{ flex: "0 0 auto", whiteSpace: "nowrap" }}
              >
                {label}
              </SubtleButton>
            ))}
          </div>

          {pendingItem ? (
            <div style={{ marginTop: 12, borderRadius: 16, background: "#FFF8E2", border: "1px solid rgba(196,145,24,0.24)", padding: 12, color: "#102A43" }}>
              <div style={{ fontWeight: 950 }}>{pendingItem.label}</div>
              <div style={{ marginTop: 4, fontSize: 12.5, lineHeight: 1.4 }}>You will review the next step before anything is completed.</div>
              <PrimaryButton type="button" onClick={openPendingItem} debugId={`gsn-assistant.open.${pendingItem.id}`} fullWidth stableHeight={46} style={{ marginTop: 9 }}>Take me there</PrimaryButton>
            </div>
          ) : null}

          {feedbackOpen ? (
            <div style={{ marginTop: 9, display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap", color: "#35566F", fontSize: 12 }}>
              <span>Did this help?</span>
              <SubtleButton
                type="button"
                onClick={() => {
                  setFeedbackOpen(false);
                  setMessages((current) => [
                    ...current.slice(-11),
                    { role: "assistant", text: "Thank you. I will keep guiding you this way in this conversation." },
                  ]);
                }}
                debugId="gsn-assistant.feedback.helpful"
                stableHeight={32}
                minWidth={0}
              >
                Yes
              </SubtleButton>
              <SubtleButton
                type="button"
                onClick={() => {
                  setFeedbackOpen(false);
                  setMessages((current) => [
                    ...current.slice(-11),
                    { role: "assistant", text: "Thank you for telling me. Ask again in your own words, and I will try a shorter and simpler answer." },
                  ]);
                }}
                debugId="gsn-assistant.feedback.simpler"
                stableHeight={32}
                minWidth={0}
              >
                Try simpler words
              </SubtleButton>
            </div>
          ) : null}

          <div
            data-gsn-assistant-unified-composer="true"
            style={{
              position: "relative",
              marginTop: 12,
              borderRadius: 18,
              border: "1px solid rgba(16,42,67,0.16)",
              background: "#FFFFFF",
              color: "#102A43",
              padding: "10px 108px 48px 10px",
              minHeight: 88,
            }}
          >
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  void sendCurrent();
                }
              }}
              placeholder="Ask a question or tell me what you want to do"
              aria-label="Tell the GSN assistant what you want to do"
              style={{
                display: voiceOpen || voiceFile ? "none" : "block",
                width: "100%",
                minHeight: 64,
                border: "none",
                background: "transparent",
                color: "#102A43",
                padding: 2,
                font: "inherit",
                resize: "vertical",
                boxSizing: "border-box",
                outline: "none",
              }}
            />
            <div style={{ display: voiceOpen || voiceFile ? "block" : "none" }}>
              <VoiceNoteRecorder
                ref={voiceRecorderRef}
                value={voiceFile}
                onChange={(file) => {
                  setVoiceFile(file);
                  setVoiceError("");
                  voiceIdentity.current = null;
                  if (!file && !voiceRecording) setVoiceOpen(false);
                }}
                onRecordingChange={(recording) => {
                  setVoiceRecording(recording);
                  if (recording) setVoiceOpen(true);
                }}
                maxSeconds={30}
                compact
                embeddedComposer
                debugPrefix="gsn-assistant.voice"
                startLabel="Record what you want to do"
              />
              {voiceBusy ? <div aria-live="polite" style={{ fontSize: 12, color: "#35566F", fontWeight: 800 }}>Understanding your voice...</div> : null}
              {voiceError ? <div role="alert" style={{ marginTop: 7, fontSize: 12, color: "#9C2F1A", fontWeight: 800 }}>{voiceError}</div> : null}
            </div>
            <div style={{ position: "absolute", right: 8, bottom: 8, display: "flex", gap: 7 }}>
            <SecondaryButton
              type="button"
              onClick={() => {
                if (voiceOpen || voiceFile) return;
                setVoiceOpen(true);
                setVoiceError("");
                void voiceRecorderRef.current?.start();
              }}
              disabled={voiceBusy || voiceRecording || Boolean(voiceFile)}
              debugId="gsn-assistant.voice.toggle"
              stableHeight={46}
              minWidth={52}
              aria-label="Use microphone"
              title="Use microphone"
            >
              <GsnMicrophoneIcon size={24} />
            </SecondaryButton>
              <PrimaryButton
                type="button"
                onClick={() => void sendCurrent()}
                disabled={voiceBusy || voiceRecording || (!safeText(draft) && !voiceFile)}
                busy={voiceBusy}
                busyLabel="..."
                debugId="gsn-assistant.submit"
                stableHeight={46}
                minWidth={52}
                aria-label="Send to GSN"
                title="Send to GSN"
              >
                <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none">
                  <path d="M4 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </PrimaryButton>
            </div>
          </div>

          <SubtleButton type="button" onClick={resetConversation} debugId="gsn-assistant.reset" fullWidth stableHeight={38} style={{ marginTop: 9 }}>Finish and clear</SubtleButton>
        </section>
      ) : null}

      {!open ? (
        <div
          data-gsn-personal-assistant-launcher-positioner="true"
          data-gsn-personal-assistant-launcher-draggable="true"
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            const bounds = event.currentTarget.getBoundingClientRect();
            event.currentTarget.setPointerCapture(event.pointerId);
            launcherDragRef.current = {
              pointerId: event.pointerId,
              startX: event.clientX,
              startY: event.clientY,
              x: bounds.left,
              y: bounds.top,
              moved: false,
            };
          }}
          onPointerMove={moveLauncher}
          onPointerUp={finishLauncherMove}
          onPointerCancel={(event) => {
            if (launcherDragRef.current?.pointerId !== event.pointerId) return;
            launcherDragRef.current = null;
            setLauncherDragging(false);
          }}
          style={{
            position: "fixed",
            left: launcherPosition ? launcherPosition.x : undefined,
            right: launcherPosition ? undefined : isCompact ? 12 : 24,
            top: launcherPosition ? launcherPosition.y : "50%",
            transform: launcherPosition ? undefined : "translateY(-50%)",
            zIndex: 211,
            width: 56,
            height: 56,
            touchAction: "none",
            cursor: launcherDragging ? "grabbing" : "grab",
            userSelect: "none",
          }}
        >
          <PrimaryButton
            type="button"
            onClick={() => {
              if (suppressLauncherClickRef.current) {
                suppressLauncherClickRef.current = false;
                return;
              }
              setOpen(true);
            }}
            aria-expanded="false"
            aria-label="Open GSN personal assistant. Drag to move."
            debugId="gsn-assistant.launcher"
            data-gsn-personal-assistant-launcher="true"
            style={{
              width: 56,
              minWidth: 56,
              minHeight: 56,
              borderRadius: 999,
              padding: 0,
              boxShadow: launcherDragging
                ? "0 18px 42px rgba(2,20,38,0.4)"
                : "0 14px 34px rgba(2,20,38,0.32)",
              border: "1px solid rgba(242,209,111,0.72)",
              background: "#071B2D",
            }}
            title="Ask GSN. Drag to move."
          >
            <img
              src="/gsn-personal-assistant-logo.png"
              alt=""
              aria-hidden="true"
              data-gsn-assistant-logo="true"
              draggable="false"
              style={{ width: 52, height: 52, borderRadius: "50%", objectFit: "cover", pointerEvents: "none" }}
            />
          </PrimaryButton>
        </div>
      ) : null}
    </div>
  );
}
