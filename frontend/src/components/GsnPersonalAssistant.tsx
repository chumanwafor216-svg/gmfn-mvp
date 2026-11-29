import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  matchGuideItem,
  type NextActionGuideItem,
} from "./NextActionGuide";
import VoiceNoteRecorder from "./VoiceNoteRecorder";
import {
  PrimaryButton,
  SecondaryButton,
  SubtleButton,
} from "./StableButton";
import { GsnRealisticIcon } from "./GsnRealisticIcon";
import {
  requestPersonalAssistantTranscription,
  type BoundedAIAssistanceResult,
} from "../lib/api";
import { APP_ROUTES, routeWithCommunity } from "../lib/appRoutes";

type AssistantMessage = {
  role: "member" | "assistant";
  text: string;
};

type PersistedAssistantState = {
  version: 1;
  messages: AssistantMessage[];
  draft: string;
};

type Props = {
  communityId?: number | null;
  isCompact: boolean;
  memberKey: string;
};

const SESSION_KEY_PREFIX = "gsn.personal-assistant.v1";

const NAVIGATION_ITEMS: NextActionGuideItem[] = [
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

function sessionKey(memberKey: string): string {
  return `${SESSION_KEY_PREFIX}:${safeText(memberKey)}`;
}

function initialState(memberKey: string): PersistedAssistantState {
  const fallback: PersistedAssistantState = {
    version: 1,
    messages: [
      {
        role: "assistant",
        text: "What would you like to do? Tell me normally, for example: I want to send my TrustSlip.",
      },
    ],
    draft: "",
  };
  if (typeof window === "undefined") return fallback;
  try {
    if (!safeText(memberKey)) return fallback;
    const parsed = JSON.parse(
      window.sessionStorage.getItem(sessionKey(memberKey)) || "null"
    );
    if (parsed?.version !== 1 || !Array.isArray(parsed.messages)) return fallback;
    return {
      version: 1,
      messages: parsed.messages.slice(-12),
      draft: safeText(parsed.draft),
    };
  } catch {
    return fallback;
  }
}

export default function GsnPersonalAssistant({
  communityId = null,
  isCompact,
  memberKey,
}: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const restored = React.useMemo(() => initialState(memberKey), [memberKey]);
  const [open, setOpen] = React.useState(false);
  const [messages, setMessages] = React.useState<AssistantMessage[]>(restored.messages);
  const [draft, setDraft] = React.useState(restored.draft);
  const [pendingItem, setPendingItem] = React.useState<NextActionGuideItem | null>(null);
  const [voiceOpen, setVoiceOpen] = React.useState(false);
  const [voiceFile, setVoiceFile] = React.useState<File | null>(null);
  const [voiceResult, setVoiceResult] = React.useState<BoundedAIAssistanceResult | null>(null);
  const [voiceBusy, setVoiceBusy] = React.useState(false);
  const [voiceError, setVoiceError] = React.useState("");
  const voiceIdentity = React.useRef<{ file: File; id: string } | null>(null);

  React.useEffect(() => {
    if (!safeText(memberKey)) return;
    try {
      window.sessionStorage.setItem(
        sessionKey(memberKey),
        JSON.stringify({ version: 1, messages: messages.slice(-12), draft })
      );
    } catch {
      // The assistant remains usable when storage is blocked.
    }
  }, [draft, memberKey, messages]);

  function submit(raw = draft) {
    const memberText = safeText(raw);
    if (!memberText) return;
    const item = matchGuideItem(memberText, NAVIGATION_ITEMS);
    setMessages((current) => [
      ...current.slice(-10),
      { role: "member", text: memberText },
      {
        role: "assistant",
        text: item
          ? `${item.detail} I will open the existing GSN page only after you confirm.`
          : "I could not safely match that yet. Try TrustSlip, Spotlight, Shop, Demand Box, Community, Marketplace, Finance, loans, trust, notifications, profile, or help.",
      },
    ]);
    setPendingItem(item);
    setDraft("");
  }

  function openPendingItem() {
    if (!pendingItem?.to) return;
    const target = routeWithCommunity(pendingItem.to, communityId);
    setMessages((current) => [
      ...current.slice(-11),
      { role: "assistant", text: `Opening ${pendingItem.label}. The destination keeps its own checks and confirmations.` },
    ]);
    setPendingItem(null);
    setOpen(false);
    navigate(target, { state: { gsnAssistantOrigin: `${location.pathname}${location.search}` } });
  }

  async function transcribeVoice() {
    if (!voiceFile) return;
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
      setVoiceResult(result);
      if (result.status === "succeeded" && safeText(result.suggestion_text)) {
        setDraft(safeText(result.suggestion_text));
      } else if (result.status === "unknown") {
        setVoiceError("GSN cannot confirm whether transcription finished. Retry checks the same attempt.");
      } else {
        setVoiceError("That recording could not be transcribed. Record again or type your request.");
      }
    } catch (error) {
      setVoiceError(error instanceof Error && error.message ? error.message : "Voice transcription could not finish.");
    } finally {
      setVoiceBusy(false);
    }
  }

  function resetConversation() {
    setMessages([
      {
        role: "assistant",
        text: "What would you like to do? You can type or speak your request.",
      },
    ]);
    setDraft("");
    setPendingItem(null);
    setVoiceFile(null);
    setVoiceResult(null);
    setVoiceError("");
    voiceIdentity.current = null;
  }

  return (
    <div data-gsn-personal-assistant-shell="true">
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
            <SubtleButton type="button" onClick={() => setOpen(false)} debugId="gsn-assistant.close" stableHeight={40} minWidth={40} aria-label="Close GSN assistant">×</SubtleButton>
          </div>

          <div style={{ marginTop: 10, color: "#D6E5F1", fontSize: 12.5, lineHeight: 1.45 }}>
            Type or speak normally. AI may transcribe your voice; GSN's approved route rules decide where you go. Nothing is sent, published, paid or confirmed here.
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

          <div style={{ marginTop: 12, display: "flex", gap: 7, flexWrap: "wrap" }}>
            {["Send my TrustSlip", "Create a Spotlight", "Open Demand Box"].map((label) => (
              <SubtleButton key={label} type="button" onClick={() => submit(label)} debugId={`gsn-assistant.suggestion.${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`} stableHeight={34} minWidth={0}>{label}</SubtleButton>
            ))}
          </div>

          {pendingItem ? (
            <div style={{ marginTop: 12, borderRadius: 16, background: "#FFF8E2", border: "1px solid rgba(196,145,24,0.24)", padding: 12, color: "#102A43" }}>
              <div style={{ fontWeight: 950 }}>{pendingItem.label}</div>
              <div style={{ marginTop: 4, fontSize: 12.5, lineHeight: 1.4 }}>Opening the page does not complete the action.</div>
              <PrimaryButton type="button" onClick={openPendingItem} debugId={`gsn-assistant.open.${pendingItem.id}`} fullWidth stableHeight={46} style={{ marginTop: 9 }}>Take me there</PrimaryButton>
            </div>
          ) : null}

          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="What do you want to do?"
            aria-label="Tell the GSN assistant what you want to do"
            style={{
              width: "100%",
              minHeight: 76,
              marginTop: 12,
              borderRadius: 16,
              border: "1px solid rgba(16,42,67,0.16)",
              background: "#FFFFFF",
              color: "#102A43",
              padding: "11px 12px",
              font: "inherit",
              resize: "vertical",
              boxSizing: "border-box",
            }}
          />
          <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: "1fr auto", gap: 8 }}>
            <PrimaryButton type="button" onClick={() => submit()} disabled={!safeText(draft)} debugId="gsn-assistant.submit" stableHeight={46}>Ask GSN</PrimaryButton>
            <SecondaryButton type="button" onClick={() => setVoiceOpen((current) => !current)} debugId="gsn-assistant.voice.toggle" stableHeight={46}>{voiceOpen ? "Hide voice" : "Speak"}</SecondaryButton>
          </div>

          {voiceOpen ? (
            <div style={{ marginTop: 10, borderRadius: 18, background: "#FFFFFF", color: "#102A43", padding: 10 }}>
              <VoiceNoteRecorder value={voiceFile} onChange={(file) => { setVoiceFile(file); setVoiceResult(null); setVoiceError(""); voiceIdentity.current = null; }} maxSeconds={30} compact debugPrefix="gsn-assistant.voice" startLabel="Record what you want to do" />
              {voiceFile ? <PrimaryButton type="button" onClick={() => void transcribeVoice()} busy={voiceBusy} busyLabel="Transcribing..." disabled={voiceBusy} debugId="gsn-assistant.voice.transcribe" fullWidth stableHeight={44} style={{ marginTop: 8 }}>Put voice into the text box</PrimaryButton> : null}
              {voiceResult?.status === "succeeded" ? <div style={{ marginTop: 7, fontSize: 12, color: "#35566F" }}>{voiceResult.simulated ? "Local simulated transcript loaded. Correct it before asking GSN." : "Voice transcript loaded. Correct misunderstood words before asking GSN."}</div> : null}
              {voiceError ? <div role="alert" style={{ marginTop: 7, fontSize: 12, color: "#9C2F1A" }}>{voiceError}</div> : null}
            </div>
          ) : null}

          <SubtleButton type="button" onClick={resetConversation} debugId="gsn-assistant.reset" fullWidth stableHeight={38} style={{ marginTop: 9 }}>Start again</SubtleButton>
        </section>
      ) : null}

      {!open ? (
        <PrimaryButton
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded="false"
          aria-label="Open GSN personal assistant"
          debugId="gsn-assistant.launcher"
          data-gsn-personal-assistant-launcher="true"
          style={{
            position: "fixed",
            right: isCompact ? 12 : 24,
            bottom: isCompact ? "calc(76px + env(safe-area-inset-bottom, 0px))" : 22,
            zIndex: 211,
            width: "auto",
            minWidth: isCompact ? 126 : 154,
            minHeight: 52,
            borderRadius: 999,
            paddingInline: 14,
            boxShadow: "0 14px 34px rgba(2,20,38,0.32)",
            border: "1px solid rgba(242,209,111,0.72)",
            background: "linear-gradient(135deg, #0B63D1 0%, #123A64 74%, #0A263F 100%)",
          }}
        >
          <GsnRealisticIcon name="trust-shield" size={32} decorative />
          Ask GSN
        </PrimaryButton>
      ) : null}
    </div>
  );
}
