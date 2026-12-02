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
  buildGsnMentorAnswer,
  getGsnMentorFeature,
  resolveGsnMentorQuery,
  type GsnMentorClarificationOption,
} from "./GsnMentorKnowledge";
import {
  PrimaryButton,
  SecondaryButton,
  SubtleButton,
} from "./StableButton";
import { GsnRealisticIcon } from "./GsnRealisticIcon";
import {
  requestPersonalAssistantTranscription,
  searchPublicEntrepreneurMarketDirectory,
  type PublicEntrepreneurMarketDirectoryItem,
} from "../lib/api";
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
  currentX: number;
  currentY: number;
  moved: boolean;
};

type Props = {
  communityId?: number | null;
  isCompact: boolean;
  memberKey: string;
  memberRole?: string;
};

const QUICK_ACTIONS = [
  {
    label: "Guide me",
    prompt: "Guide me to onboard",
    icon: "community-building",
  },
  {
    label: "Create a Reel",
    prompt: "Create a Reel",
    icon: "media-video",
  },
  {
    label: "Invite a friend",
    prompt: "Invite a friend",
    icon: "join-person-plus",
  },
] as const;

const LAUNCHER_POSITION_KEY = "gsn.personal-assistant.launcher-position.v1";
const LAUNCHER_SIZE = 56;
const LAUNCHER_EDGE_GAP = 12;
const LAUNCHER_TOP_GAP = 72;
const LAUNCHER_BOTTOM_GAP = 96;

function clampLauncherPosition(position: LauncherPosition): LauncherPosition {
  if (typeof window === "undefined") return position;
  const visibleViewport = window.visualViewport;
  const viewportLeft = visibleViewport?.offsetLeft || 0;
  const viewportTop = visibleViewport?.offsetTop || 0;
  const viewportWidth = visibleViewport?.width || window.innerWidth;
  const viewportHeight = visibleViewport?.height || window.innerHeight;
  const maximumX = Math.max(
    viewportLeft + LAUNCHER_EDGE_GAP,
    viewportLeft + viewportWidth - LAUNCHER_SIZE - LAUNCHER_EDGE_GAP
  );
  const maximumY = Math.max(
    viewportTop + LAUNCHER_TOP_GAP,
    viewportTop + viewportHeight - LAUNCHER_SIZE - LAUNCHER_BOTTOM_GAP
  );
  return {
    x: Math.min(maximumX, Math.max(viewportLeft + LAUNCHER_EDGE_GAP, position.x)),
    y: Math.min(maximumY, Math.max(viewportTop + LAUNCHER_TOP_GAP, position.y)),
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
    id: "institution-certificate-verification",
    label: "Ask an institution to check a certificate",
    detail:
      "Open the certificate-check page. You will choose the issuing institution and review the certificate facts before sending anything.",
    technical: "Institution certificate verification",
    to: APP_ROUTES.INSTITUTION_CERTIFICATE_VERIFICATION,
    keywords: ["verify certificate", "check certificate", "school certificate"],
    tone: "primary",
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

function directoryArea(item: PublicEntrepreneurMarketDirectoryItem): string {
  return [
    item.geography?.locality_name,
    item.geography?.region_name,
    item.geography?.country_code,
  ]
    .map(safeText)
    .filter(Boolean)
    .join(", ");
}

function directorySearchAnswer(
  searchText: string,
  items: PublicEntrepreneurMarketDirectoryItem[],
  coverageComplete: boolean
): string {
  if (items.length === 0) {
    return `This live GSN directory search found no current published match for “${searchText}”. That does not mean no such provider or institution exists anywhere. You can post the exact need in Demand Box so an eligible member can respond.`;
  }
  const resultText = items
    .slice(0, 3)
    .map((item, index) => {
      const area = directoryArea(item);
      const summary = safeText(item.summary);
      const details = [area, summary].filter(Boolean).join(" — ");
      return `${index + 1}. ${safeText(item.display_name)}${details ? ` (${details})` : ""}`;
    })
    .join(" ");
  const coverage = coverageComplete
    ? ""
    : " This search covered only the current directory scan, so other eligible publications may not be shown.";
  return `Live GSN directory results for “${searchText}”: ${resultText}.${coverage} These are current publication records ordered by publication time, not quality. GSN does not endorse or guarantee a listed provider or institution.`;
}

function institutionCertificatePendingItem(
  items: PublicEntrepreneurMarketDirectoryItem[]
): NextActionGuideItem | null {
  const item = items.find(
    (candidate) =>
      candidate.result_type === "institution" &&
      candidate.certificate_verification?.available &&
      safeText(candidate.certificate_verification.institution_profile_public_id)
  );
  const profileId = safeText(
    item?.certificate_verification?.institution_profile_public_id
  );
  if (!item || !profileId) return null;

  const params = new URLSearchParams({
    institution_profile_id: profileId,
    institution_name: safeText(item.display_name),
  });
  return {
    id: `institution-certificate-verification-${profileId}`,
    label: `Ask ${safeText(item.display_name)} to check a certificate`,
    detail:
      "I found a currently connected institution path. Open it only after you confirm, then review the certificate facts before sending the request.",
    technical: "Institution certificate verification",
    to: `${APP_ROUTES.INSTITUTION_CERTIFICATE_VERIFICATION}?${params.toString()}`,
    tone: "primary",
  };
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
  memberRole = "member",
}: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = React.useState(false);
  const [messages, setMessages] = React.useState<AssistantMessage[]>([]);
  const [draft, setDraft] = React.useState("");
  const [pendingItem, setPendingItem] = React.useState<NextActionGuideItem | null>(null);
  const [clarificationOptions, setClarificationOptions] = React.useState<
    GsnMentorClarificationOption[]
  >([]);
  const [voiceOpen, setVoiceOpen] = React.useState(false);
  const [voiceFile, setVoiceFile] = React.useState<File | null>(null);
  const [voiceRecording, setVoiceRecording] = React.useState(false);
  const [voiceBusy, setVoiceBusy] = React.useState(false);
  const [mentorBusy, setMentorBusy] = React.useState(false);
  const [voiceError, setVoiceError] = React.useState("");
  const [feedbackOpen, setFeedbackOpen] = React.useState(false);
  const [launcherPosition, setLauncherPosition] = React.useState<LauncherPosition | null>(null);
  const [launcherDragging, setLauncherDragging] = React.useState(false);
  const voiceIdentity = React.useRef<{ file: File; id: string } | null>(null);
  const voiceRecorderRef = React.useRef<VoiceNoteRecorderHandle | null>(null);
  const sendLockRef = React.useRef(false);
  const mentorBusyRef = React.useRef(false);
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
    window.visualViewport?.addEventListener("resize", keepLauncherOnScreen);
    window.visualViewport?.addEventListener("scroll", keepLauncherOnScreen);
    return () => {
      window.removeEventListener("resize", keepLauncherOnScreen);
      window.visualViewport?.removeEventListener("resize", keepLauncherOnScreen);
      window.visualViewport?.removeEventListener("scroll", keepLauncherOnScreen);
    };
  }, []);

  const moveLauncher = React.useCallback((
    pointerId: number,
    clientX: number,
    clientY: number,
    preventDefault: () => void,
  ) => {
    const drag = launcherDragRef.current;
    if (!drag || drag.pointerId !== pointerId) return;
    const deltaX = clientX - drag.startX;
    const deltaY = clientY - drag.startY;
    if (!drag.moved && Math.hypot(deltaX, deltaY) < 3) return;
    drag.moved = true;
    drag.currentX = clientX;
    drag.currentY = clientY;
    setLauncherDragging(true);
    preventDefault();
    setLauncherPosition(
      clampLauncherPosition({ x: drag.x + deltaX, y: drag.y + deltaY })
    );
  }, []);

  const finishLauncherMove = React.useCallback((
    pointerId: number,
    clientX: number,
    clientY: number,
  ) => {
    const drag = launcherDragRef.current;
    if (!drag || drag.pointerId !== pointerId) return;
    launcherDragRef.current = null;
    setLauncherDragging(false);
    if (!drag.moved) return;
    suppressLauncherClickRef.current = true;
    window.setTimeout(() => {
      suppressLauncherClickRef.current = false;
    }, 250);
    const moved = clampLauncherPosition({
      x: drag.x + clientX - drag.startX,
      y: drag.y + clientY - drag.startY,
    });
    const visibleViewport = window.visualViewport;
    const viewportLeft = visibleViewport?.offsetLeft || 0;
    const viewportWidth = visibleViewport?.width || window.innerWidth;
    const snapped = clampLauncherPosition({
      x:
        moved.x + LAUNCHER_SIZE / 2 < viewportLeft + viewportWidth / 2
          ? viewportLeft + LAUNCHER_EDGE_GAP
          : viewportLeft + viewportWidth - LAUNCHER_SIZE - LAUNCHER_EDGE_GAP,
      y: moved.y,
    });
    setLauncherPosition(snapped);
    saveLauncherPosition(snapped);
  }, []);

  const cancelLauncherMove = React.useCallback((pointerId?: number) => {
    const drag = launcherDragRef.current;
    if (!drag || (pointerId !== undefined && drag.pointerId !== pointerId)) return;
    launcherDragRef.current = null;
    setLauncherDragging(false);
    if (!drag.moved) return;
    suppressLauncherClickRef.current = true;
    window.setTimeout(() => {
      suppressLauncherClickRef.current = false;
    }, 250);
    setLauncherPosition((current) => {
      const next = clampLauncherPosition(
        current || {
          x: drag.x + drag.currentX - drag.startX,
          y: drag.y + drag.currentY - drag.startY,
        },
      );
      saveLauncherPosition(next);
      return next;
    });
  }, []);

  React.useEffect(() => {
    function handlePointerMove(event: PointerEvent) {
      moveLauncher(event.pointerId, event.clientX, event.clientY, () => event.preventDefault());
    }
    function handlePointerUp(event: PointerEvent) {
      finishLauncherMove(event.pointerId, event.clientX, event.clientY);
    }
    function handlePointerCancel(event: PointerEvent) {
      cancelLauncherMove(event.pointerId);
    }
    function handleWindowBlur() {
      cancelLauncherMove();
    }

    window.addEventListener("pointermove", handlePointerMove, { capture: true, passive: false });
    window.addEventListener("pointerup", handlePointerUp, true);
    window.addEventListener("pointercancel", handlePointerCancel, true);
    window.addEventListener("blur", handleWindowBlur);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove, true);
      window.removeEventListener("pointerup", handlePointerUp, true);
      window.removeEventListener("pointercancel", handlePointerCancel, true);
      window.removeEventListener("blur", handleWindowBlur);
    };
  }, [cancelLauncherMove, finishLauncherMove, moveLauncher]);

  async function submit(raw = draft) {
    const memberText = safeText(raw);
    if (!memberText || mentorBusyRef.current) return;
    const resolution = resolveGsnMentorQuery(memberText, {
      pathname: location.pathname,
      hash: location.hash,
      role: memberRole,
    });
    setDraft("");

    if (resolution.kind === "live-directory-search") {
      setMessages((current) => [
        ...current.slice(-10),
        { role: "member", text: memberText },
      ]);
      setClarificationOptions([]);
      setPendingItem(null);
      setFeedbackOpen(false);
      mentorBusyRef.current = true;
      setMentorBusy(true);
      try {
        const result = await searchPublicEntrepreneurMarketDirectory({
          q: resolution.searchText,
          entry_type: resolution.entryType,
          limit: 3,
        });
        const items = Array.isArray(result.items) ? result.items : [];
        setMessages((current) => [
          ...current.slice(-10),
          {
            role: "assistant",
            text: directorySearchAnswer(
              resolution.searchText,
              items,
              result.coverage_complete !== false
            ),
          },
        ]);
        setPendingItem(
          institutionCertificatePendingItem(items) ||
            (items.length === 0
              ? NAVIGATION_ITEMS.find((candidate) => candidate.id === "demand-box") || null
              : null)
        );
      } catch {
        setMessages((current) => [
          ...current.slice(-10),
          {
            role: "assistant",
            text: "The live GSN directory is not available right now, so I have not searched or confirmed a provider. You can post the exact need in Demand Box, but GSN cannot promise that a suitable person will respond.",
          },
        ]);
        setPendingItem(
          NAVIGATION_ITEMS.find((candidate) => candidate.id === "demand-box") || null
        );
      } finally {
        mentorBusyRef.current = false;
        setMentorBusy(false);
        setFeedbackOpen(true);
      }
      return;
    }

    const item =
      resolution.kind === "unknown"
        ? matchGuideItem(memberText, NAVIGATION_ITEMS)
        : null;
    const feature = resolution.kind === "match" ? resolution.feature : null;
    const featureRoute = feature?.navigationId
      ? NAVIGATION_ITEMS.find((candidate) => candidate.id === feature.navigationId) || null
      : null;
    const assistantText =
      resolution.kind === "clarify"
        ? resolution.question
        : feature
        ? buildGsnMentorAnswer(feature)
        : item
        ? `${item.detail} I will open the existing GSN page only after you confirm.`
        : "I do not want to guess. Tell me the result you want in a few simple words. For example: show people what I sell, find a repairer, keep GSN on my phone, or send my TrustSlip.";

    setMessages((current) => [
      ...current.slice(-10),
      { role: "member", text: memberText },
      { role: "assistant", text: assistantText },
    ]);
    setClarificationOptions(
      resolution.kind === "clarify" ? resolution.options : []
    );
    setPendingItem(
      resolution.kind === "clarify"
        ? null
        : resolution.kind === "match"
        ? featureRoute
        : item
    );
    setFeedbackOpen(resolution.kind !== "clarify");
  }

  function chooseClarificationOption(option: GsnMentorClarificationOption) {
    const feature = getGsnMentorFeature(option.featureId);
    if (!feature) return;
    const featureRoute = feature.navigationId
      ? NAVIGATION_ITEMS.find((candidate) => candidate.id === feature.navigationId) || null
      : null;
    setMessages((current) => [
      ...current.slice(-10),
      { role: "member", text: option.label },
      { role: "assistant", text: buildGsnMentorAnswer(feature) },
    ]);
    setClarificationOptions([]);
    setPendingItem(featureRoute);
    setFeedbackOpen(true);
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
    if (sendLockRef.current || voiceBusy || mentorBusy || voiceRecording) return;
    if (!voiceFile) {
      await submit();
      return;
    }
    sendLockRef.current = true;
    try {
      const transcript = await transcribeVoice();
      if (!transcript) return;
      await submit(transcript);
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
    setClarificationOptions([]);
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
          data-gsn-assistant-mentor-card="true"
          style={{
            position: "fixed",
            right: isCompact ? 10 : 22,
            bottom: isCompact ? "calc(92px + env(safe-area-inset-bottom, 0px))" : 88,
            width: isCompact ? "calc(100vw - 20px)" : 430,
            maxHeight: isCompact ? "min(78dvh, 720px)" : "min(82vh, 760px)",
            overflowY: "auto",
            zIndex: 210,
            borderRadius: 28,
            border: "2px solid rgba(178,104,255,0.9)",
            background: "radial-gradient(circle at 16% 9%, rgba(35,178,255,0.25), transparent 28%), radial-gradient(circle at 86% 18%, rgba(157,62,255,0.26), transparent 32%), linear-gradient(155deg, #07162E 0%, #111650 48%, #090F35 100%)",
            boxShadow: "0 0 0 4px rgba(91,210,255,0.16), 0 0 34px rgba(150,70,255,0.58), 0 28px 76px rgba(2,8,28,0.58)",
            padding: 14,
            color: "#FFFFFF",
          }}
        >
          <div
            data-gsn-assistant-identity="mentor"
            style={{
              display: "grid",
              gridTemplateColumns: isCompact ? "78px minmax(0, 1fr) 40px" : "92px minmax(0, 1fr) 42px",
              alignItems: "center",
              gap: 8,
              minHeight: isCompact ? 88 : 102,
            }}
          >
            <div
              aria-hidden="true"
              style={{
                width: isCompact ? 78 : 92,
                height: isCompact ? 78 : 92,
                display: "grid",
                placeItems: "center",
                borderRadius: 24,
                background: "radial-gradient(circle, rgba(44,205,255,0.28), rgba(145,65,255,0.08) 62%, transparent 72%)",
                filter: "drop-shadow(0 0 14px rgba(83,202,255,0.48))",
              }}
            >
              <img
                src="/gsn-personal-assistant-logo.png"
                alt=""
                data-gsn-assistant-identity-image="true"
                draggable="false"
                style={{ width: "100%", height: "100%", objectFit: "contain", pointerEvents: "none" }}
              />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: isCompact ? 15 : 17, fontWeight: 950, letterSpacing: 0.7, lineHeight: 1.05 }}>GSN PERSONAL</div>
              <div style={{ color: "#FFC533", fontSize: isCompact ? 20 : 24, fontWeight: 1000, letterSpacing: 0.8, lineHeight: 1.08 }}>ASSISTANT</div>
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  marginTop: 8,
                  borderRadius: 999,
                  padding: "6px 10px",
                  background: "linear-gradient(100deg, #6826D7, #963DF3)",
                  boxShadow: "0 0 18px rgba(151,61,243,0.36)",
                  fontSize: 11.5,
                  fontWeight: 900,
                  whiteSpace: "nowrap",
                }}
              >
                <span aria-hidden="true">◆</span>
                Your GSN Mentor
              </div>
            </div>
            <SubtleButton
              type="button"
              onClick={() => { resetConversation(); setOpen(false); }}
              debugId="gsn-assistant.close"
              stableHeight={40}
              minWidth={40}
              aria-label="Finish and close GSN assistant"
              style={{ alignSelf: "start", borderRadius: 14, background: "#FFFFFF", color: "#0B1535", border: "1px solid rgba(255,255,255,0.82)", boxShadow: "0 8px 22px rgba(0,0,0,0.22)", fontSize: 22 }}
            >
              ×
            </SubtleButton>
          </div>

          <div style={{ marginTop: 8, borderLeft: "4px solid #FFC52F", paddingLeft: 11 }}>
            <div style={{ fontSize: isCompact ? 25 : 28, fontWeight: 1000, letterSpacing: -0.5, lineHeight: 1.08 }}>How can I help?</div>
            <div style={{ marginTop: 6, color: "#EDF4FF", fontSize: 13.5, lineHeight: 1.46, fontWeight: 650 }}>
              Tell me what you want to understand or do. Type your question or use the microphone, and I will guide you one step at a time.
            </div>
          </div>

          <div style={{ marginTop: 12, display: "grid", gap: 9 }}>
            {messages.slice(-6).map((message, index) => (
              <div
                key={`${message.role}-${index}-${message.text.slice(0, 12)}`}
                data-gsn-assistant-message-role={message.role}
                style={{
                  justifySelf: message.role === "member" ? "end" : "start",
                  maxWidth: "92%",
                  borderRadius: message.role === "member" ? "16px 16px 5px 16px" : "16px 16px 16px 5px",
                  padding: "10px 12px",
                  background: message.role === "member" ? "linear-gradient(120deg, #226DDA, #7447E8)" : "#FFFFFF",
                  color: message.role === "member" ? "#FFFFFF" : "#102A43",
                  border: message.role === "member" ? "1px solid rgba(124,202,255,0.42)" : "1px solid rgba(16,42,67,0.1)",
                  boxShadow: message.role === "member" ? "0 8px 24px rgba(32,70,178,0.28)" : "0 8px 22px rgba(0,0,0,0.16)",
                  fontSize: 13.5,
                  lineHeight: 1.45,
                  fontWeight: message.role === "member" ? 800 : 700,
                }}
              >
                {message.text}
              </div>
            ))}
          </div>

          {clarificationOptions.length > 0 ? (
            <div
              data-gsn-assistant-clarification="true"
              aria-label="Choose what you mean"
              style={{
                marginTop: 12,
                display: "grid",
                gap: 8,
                borderRadius: 18,
                padding: 10,
                background: "rgba(255,255,255,0.10)",
                border: "1px solid rgba(199,220,255,0.30)",
              }}
            >
              {clarificationOptions.map((option) => (
                <SecondaryButton
                  key={option.featureId}
                  type="button"
                  onClick={() => chooseClarificationOption(option)}
                  debugId={`gsn-assistant.clarify.${option.featureId}`}
                  stableHeight={52}
                  fullWidth
                  style={{
                    height: "auto",
                    minHeight: 52,
                    padding: "9px 12px",
                    borderRadius: 15,
                    textAlign: "left",
                    whiteSpace: "normal",
                  }}
                >
                  <span style={{ display: "grid", gap: 2, width: "100%" }}>
                    <span style={{ fontWeight: 950 }}>{option.label}</span>
                    <span style={{ fontSize: 11.5, lineHeight: 1.3, fontWeight: 700 }}>
                      {option.explanation}
                    </span>
                  </span>
                </SecondaryButton>
              ))}
            </div>
          ) : null}
          <div
            aria-label="Common GSN help"
            data-gsn-assistant-primary-paths="true"
            style={{
              marginTop: 13,
              display: "grid",
              gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
              gap: 8,
            }}
          >
            {QUICK_ACTIONS.map((action) => (
              <SubtleButton
                key={action.prompt}
                type="button"
                onClick={() => void submit(action.prompt)}
                debugId={`gsn-assistant.suggestion.${action.prompt.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                stableHeight={88}
                minWidth={0}
                aria-label={action.prompt}
                style={{
                  width: "100%",
                  borderRadius: 22,
                  border: "1px solid rgba(204,222,255,0.86)",
                  background: "linear-gradient(160deg, #FFFFFF, #EEF0FF)",
                  color: "#101B42",
                  boxShadow: "0 8px 24px rgba(0,0,0,0.22), inset 0 1px 0 rgba(255,255,255,0.9)",
                  padding: "8px 5px",
                  whiteSpace: "normal",
                }}
              >
                <span style={{ display: "grid", placeItems: "center", gap: 4, width: "100%" }}>
                  <GsnRealisticIcon name={action.icon} size={34} decorative />
                  <span style={{ fontSize: 11.5, lineHeight: 1.12, fontWeight: 950 }}>{action.label}</span>
                </span>
              </SubtleButton>
            ))}
          </div>

          {pendingItem ? (
            <div style={{ marginTop: 12, borderRadius: 17, background: "#FFF8E2", border: "1px solid rgba(255,205,74,0.72)", padding: 12, color: "#102A43", boxShadow: "0 10px 26px rgba(0,0,0,0.18)" }}>
              <div style={{ fontWeight: 950 }}>{pendingItem.label}</div>
              <div style={{ marginTop: 4, fontSize: 12.5, lineHeight: 1.4 }}>You will review the next step before anything is completed.</div>
              <PrimaryButton type="button" onClick={openPendingItem} debugId={`gsn-assistant.open.${pendingItem.id}`} fullWidth stableHeight={46} style={{ marginTop: 9 }}>Take me there</PrimaryButton>
            </div>
          ) : null}

          {feedbackOpen ? (
            <div style={{ marginTop: 9, display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap", color: "#D9E8FF", fontSize: 12 }}>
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
              marginTop: 13,
              borderRadius: 22,
              border: "1px solid rgba(205,219,255,0.88)",
              background: "linear-gradient(160deg, #FFFFFF, #F6F7FF)",
              color: "#102A43",
              padding: "12px 112px 50px 12px",
              minHeight: 108,
              boxShadow: "0 12px 30px rgba(0,0,0,0.24), inset 0 1px 0 #FFFFFF",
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
                minHeight: 76,
                border: "none",
                background: "transparent",
                color: "#102A43",
                padding: 2,
                font: "inherit",
                fontSize: 15,
                fontWeight: 700,
                lineHeight: 1.38,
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
            <div style={{ position: "absolute", right: 9, bottom: 9, display: "flex", gap: 8 }}>
            <SecondaryButton
              type="button"
              onClick={() => {
                if (voiceOpen || voiceFile) return;
                setVoiceOpen(true);
                setVoiceError("");
                void voiceRecorderRef.current?.start();
              }}
              disabled={voiceBusy || mentorBusy || voiceRecording || Boolean(voiceFile)}
              debugId="gsn-assistant.voice.toggle"
              stableHeight={48}
              minWidth={52}
              aria-label="Use microphone"
              title="Use microphone"
              style={{ borderRadius: 15, background: "#FFFFFF", border: "1px solid #CCD5EA", color: "#111C43" }}
            >
              <GsnMicrophoneIcon size={24} />
            </SecondaryButton>
              <PrimaryButton
                type="button"
                onClick={() => void sendCurrent()}
                disabled={voiceBusy || mentorBusy || voiceRecording || (!safeText(draft) && !voiceFile)}
                busy={voiceBusy || mentorBusy}
                busyLabel="..."
                debugId="gsn-assistant.submit"
                stableHeight={48}
                minWidth={52}
                aria-label="Send to GSN"
                title="Send to GSN"
                style={{ borderRadius: 15, background: "linear-gradient(135deg, #7050F1, #8D55F4)", boxShadow: "0 8px 20px rgba(112,80,241,0.35)" }}
              >
                <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none">
                  <path d="M4 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </PrimaryButton>
            </div>
          </div>

          <SubtleButton
            type="button"
            onClick={resetConversation}
            debugId="gsn-assistant.reset"
            fullWidth
            stableHeight={42}
            style={{
              marginTop: 10,
              borderRadius: 18,
              background: "linear-gradient(100deg, #E8E3FF, #D7CCFF)",
              color: "#121C43",
              border: "1px solid rgba(255,255,255,0.72)",
              fontWeight: 950,
              boxShadow: "0 8px 20px rgba(0,0,0,0.18)",
            }}
          >
            Finish and clear
          </SubtleButton>
        </section>
      ) : null}

      {!open ? (
        <div
          data-gsn-personal-assistant-launcher-positioner="true"
          data-gsn-personal-assistant-launcher-draggable="true"
          onPointerDownCapture={(event) => {
            if (event.button !== 0) return;
            const bounds = event.currentTarget.getBoundingClientRect();
            launcherDragRef.current = {
              pointerId: event.pointerId,
              startX: event.clientX,
              startY: event.clientY,
              currentX: event.clientX,
              currentY: event.clientY,
              x: bounds.left,
              y: bounds.top,
              moved: false,
            };
            try {
              event.currentTarget.setPointerCapture(event.pointerId);
            } catch {}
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
