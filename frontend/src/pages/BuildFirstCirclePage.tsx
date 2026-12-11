import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PageTopNav from "../components/PageTopNav";
import GsnSnapshotPaperCard from "../components/GsnSnapshotPaperCard";
import { GsnLegacyIcon, type GsnIconName } from "../components/GsnLegacyIcon";
import SocialTagShareButton from "../components/SocialTagShareButton";
import VoiceNoteRecorder from "../components/VoiceNoteRecorder";
import {
  PrimaryButton,
  SecondaryButton,
  StableCtaLink,
  StableButton,
  SubtleButton,
} from "../components/StableButton";
import {
  createClanInvite,
  getCommunityDomain,
  getClanInviteLink,
  getCurrentClan,
  getMe,
  getSelectedClanId,
  getCommunityDomainInviteTemplate,
  listMyCommunityDomains,
  safeCopy,
  updateCommunityDomainInviteTemplate,
  type ClanInviteRelationshipEvidencePayload,
} from "../lib/api";
import { resolveCtaTarget, type CtaIntent } from "../lib/ctaTargets";
import * as firstCircle from "../lib/firstCircle";
import {
  buildGsnInviteLinkMessage,
  buildGsnInviteLinkPackage,
} from "../lib/gsnSnapshotPaper";
import {
  joinInvitePreviewOnlyMessage,
  normalizedJoinInviteUrl,
} from "../lib/joinLinks";

import { shareJoinInviteWithBillboard } from "../lib/joinInviteShare";
type FirstCircleContact = {
  id: string;
  name: string;
  relationship: string;
  phone?: string;
  email?: string;
  note?: string;
  selected?: boolean;
  source?: "manual" | "device" | "quick";
};

type FirstCircleDraft = {
  memberRole: string;
  contacts: FirstCircleContact[];
};

type ManualFormState = {
  name: string;
  relationship: string;
  phone: string;
  email: string;
  note: string;
  selected: boolean;
};

type InviteEvidenceFormState = {
  relationshipType: string;
  knownDuration: string;
  confidenceLevel: string;
  relationshipContext: string;
};

type QuickPersonRow = {
  value: string;
};

type CollapseState = {
  progress: boolean;
  role: boolean;
  add: boolean;
  contacts: boolean;
  invite: boolean;
};

type NoticeTone = "success" | "error";
type FocusedAction = "invite" | null;

const UI_STORAGE_KEY = "gmfn.buildFirstCircle.sections.v3";
const DRAFT_FALLBACK_KEY = "gmfn.firstCircle.fallback.v1";
const COMMUNITY_DOMAIN_INVITE_MESSAGE_KEY =
  "gmfn.buildFirstCircle.communityDomainInviteMessage.v1";
const COMMUNITY_DOMAIN_INVITE_CONTEXT_KEY =
  "gmfn.buildFirstCircle.communityDomainInviteContext.v1";
const SLOW_FIRST_CIRCLE_LOAD_MS = 8000;

const ROLE_OPTIONS = firstCircle.FIRST_CIRCLE_ROLE_OPTIONS.map(
  (option) => option.value
);
const COMMUNITY_DOMAIN_ROLE_OPTIONS = [
  "charity_ngo",
  "church_group",
  "school_group",
  "student_group",
  "community_association",
];

const COMMON_RELATIONSHIPS = firstCircle.FIRST_CIRCLE_RELATIONSHIP_OPTIONS.map(
  (option) => option.value
);

const INVITE_RELATIONSHIP_SOURCE_OPTIONS = [
  { value: "blood_or_family", label: "Blood or family relation" },
  { value: "existing_whatsapp_or_official_group", label: "Existing WhatsApp or official group" },
  { value: "charity_or_ngo", label: "Charity / NGO" },
  { value: "church_or_faith_group", label: "Church or faith group" },
  { value: "school_or_parent_body", label: "School or parent body" },
  { value: "union_or_association", label: "Union or association" },
  { value: "school_days", label: "School days" },
  { value: "marketplace_trade", label: "Marketplace or trade" },
  { value: "work_or_colleague", label: "Work or colleague" },
  { value: "neighbourhood", label: "Neighbour or area" },
  { value: "faith_or_association", label: "Faith group or association" },
  { value: "cooperative_or_savings", label: "Cooperative or savings group" },
  { value: "friendship", label: "Friendship" },
  { value: "known_through_trusted_person", label: "Known through someone trusted" },
];

const KNOWN_DURATION_OPTIONS = [
  { value: "organisation_record", label: "Organisation record" },
  { value: "under_6_months", label: "Under 6 months" },
  { value: "6_to_24_months", label: "6 months to 2 years" },
  { value: "2_to_5_years", label: "2 to 5 years" },
  { value: "over_5_years", label: "Over 5 years" },
];

const CONFIDENCE_OPTIONS = [
  { value: "known_directly", label: "I know this person directly" },
  { value: "known_through_family_or_group", label: "Known through family or group" },
  { value: "known_through_trade", label: "Known through trade or service" },
];

type CommunityDomainInviteContext = {
  domainId: string;
  clanId: string;
  domainName: string;
  domainCode: string;
  domainType: string;
  templateKey: string;
  groupType: string;
};

function safeStr(x: any): string {
  return String(x ?? "").trim();
}

function firstTruthy(...values: any[]): string {
  for (const value of values) {
    const text = safeStr(value);
    if (text) return text;
  }
  return "";
}

function pageCard(bg = "#FFFFFF"): React.CSSProperties {
  return {
    borderRadius: 24,
    border: "1px solid rgba(123,161,204,0.20)",
    background:
      bg === "#FFFFFF"
        ? "linear-gradient(180deg, rgba(8,17,31,0.98) 0%, rgba(11,31,51,0.97) 56%, rgba(23,54,84,0.95) 100%)"
        : bg,
    padding: 20,
    boxShadow:
      "0 22px 48px rgba(2,6,23,0.22), 0 2px 8px rgba(15,23,42,0.04)",
    overflow: "hidden",
  };
}

function softCard(bg = "#F8FBFF"): React.CSSProperties {
  return {
    borderRadius: 18,
    border: "1px solid rgba(123,161,204,0.16)",
    background:
      bg === "#F8FBFF" || bg === "#FFFFFF"
        ? "linear-gradient(180deg, rgba(13,28,45,0.96) 0%, rgba(18,40,64,0.94) 100%)"
        : bg,
    padding: 16,
    boxShadow:
      "0 14px 30px rgba(2,6,23,0.18), inset 0 1px 0 rgba(255,255,255,0.06)",
  };
}

function innerCard(bg = "#FFFFFF"): React.CSSProperties {
  return {
    borderRadius: 16,
    border: "1px solid rgba(123,161,204,0.14)",
    background:
      bg === "#FFFFFF" || bg === "#F8FBFF" || bg === "#FCFEFF"
        ? "linear-gradient(180deg, rgba(15,33,54,0.94) 0%, rgba(21,45,71,0.92) 100%)"
        : bg,
    padding: 14,
    boxShadow:
      "0 14px 28px rgba(2,6,23,0.16), inset 0 1px 0 rgba(255,255,255,0.06)",
  };
}

function statTile(): React.CSSProperties {
  return {
    borderRadius: 16,
    border: "1px solid rgba(123,161,204,0.14)",
    background:
      "linear-gradient(180deg, rgba(15,33,54,0.94) 0%, rgba(21,45,71,0.92) 100%)",
    padding: 14,
    boxShadow:
      "0 14px 28px rgba(2,6,23,0.16), inset 0 1px 0 rgba(255,255,255,0.06)",
  };
}

function sectionLabel(): React.CSSProperties {
  return {
    fontSize: 12,
    color: "#9CB4CF",
    fontWeight: 900,
    letterSpacing: 0.35,
    textTransform: "uppercase",
  };
}

function badge(primary = false): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    minHeight: 30,
    borderRadius: 999,
    padding: "6px 10px",
    background: primary
      ? "rgba(32,76,133,0.36)"
      : "rgba(255,255,255,0.08)",
    color: primary ? "#CFE3FF" : "#E6EEF8",
    fontSize: 12,
    fontWeight: 900,
    whiteSpace: "normal",
  };
}

function collapseToggle(): React.CSSProperties {
  return {
    minHeight: 42,
    height: 42,
    maxHeight: 42,
    padding: "0 14px",
    borderRadius: 12,
    border: "1px solid rgba(11,31,51,0.10)",
    background: "#FFFFFF",
    color: "#24415C",
    fontWeight: 800,
    fontSize: 13,
    textAlign: "center",
    cursor: "pointer",
    whiteSpace: "nowrap",
    overflow: "hidden",
    overflowWrap: "normal",
    textOverflow: "ellipsis",
    lineHeight: 1.2,
  };
}

function actionRow(compact = false): React.CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: compact ? "1fr" : "repeat(2, minmax(0, 1fr))",
    gap: 10,
    alignItems: "stretch",
    width: "100%",
  };
}

function compactButtonStyle(primary = false): React.CSSProperties {
  return {
    minHeight: 48,
    height: 48,
    maxHeight: 48,
    borderRadius: 14,
    padding: "0 14px",
    fontSize: 13,
    fontWeight: 950,
    lineHeight: 1.15,
    whiteSpace: "nowrap",
    overflow: "hidden",
    overflowWrap: "normal",
    textOverflow: "ellipsis",
    border: primary
      ? "1px solid rgba(172,204,255,0.42)"
      : "1px solid rgba(203,220,240,0.20)",
    boxShadow: primary
      ? "0 14px 26px rgba(11,99,209,0.24), inset 0 1px 0 rgba(255,255,255,0.16)"
      : "0 10px 20px rgba(2,6,23,0.16), inset 0 1px 0 rgba(255,255,255,0.08)",
  };
}

function inviteMessageGrid(compact = false): React.CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: compact ? "minmax(0, 1fr)" : "48px minmax(0, 1fr) auto",
    gap: compact ? 12 : 14,
    alignItems: "start",
  };
}

function inviteMessageTitleRow(compact = false): React.CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: compact ? "42px minmax(0, 1fr)" : "minmax(0, 1fr)",
    gap: compact ? 10 : 0,
    alignItems: "center",
    minWidth: 0,
  };
}

function firstCircleIconText(
  name: GsnIconName,
  label: React.ReactNode,
  size = 20
): React.ReactElement {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        minWidth: 0,
        maxWidth: "100%",
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
      }}
    >
      <GsnLegacyIcon name={name} size={size} style={{ flex: "0 0 auto" }} />
      <span
        style={{
          minWidth: 0,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {label}
      </span>
    </span>
  );
}

function firstCircleStepIcon(
  name: GsnIconName,
  step: string,
  tone: "blue" | "green" | "violet" = "blue"
): React.ReactElement {
  const toneStyle =
    tone === "green"
      ? {
          background: "rgba(34,197,94,0.16)",
          border: "1px solid rgba(187,247,208,0.18)",
        }
      : tone === "violet"
        ? {
            background: "rgba(124,58,237,0.18)",
            border: "1px solid rgba(221,214,254,0.18)",
          }
        : {
            background: "rgba(37,99,235,0.18)",
            border: "1px solid rgba(191,219,254,0.18)",
          };

  return (
    <span
      aria-hidden="true"
      style={{
        width: 48,
        height: 48,
        borderRadius: 16,
        display: "grid",
        placeItems: "center",
        position: "relative",
        boxShadow:
          "0 12px 22px rgba(2,6,23,0.22), inset 0 1px 0 rgba(255,255,255,0.10)",
        ...toneStyle,
      }}
    >
      <GsnLegacyIcon name={name} size={38} />
      <span
        style={{
          position: "absolute",
          right: -5,
          bottom: -5,
          width: 20,
          height: 20,
          borderRadius: 999,
          display: "grid",
          placeItems: "center",
          background: "#F8FBFF",
          color: "#08233A",
          fontSize: 11,
          fontWeight: 1000,
          border: "1px solid rgba(8,35,58,0.16)",
        }}
      >
        {step}
      </span>
    </span>
  );
}

function roleIconName(role: string): GsnIconName {
  const value = safeStr(role).toLowerCase();
  if (value.includes("charity") || value.includes("ngo")) return "community";
  if (value.includes("church") || value.includes("faith")) return "community";
  if (value.includes("school") || value.includes("student")) return "community";
  if (value.includes("association") || value.includes("union")) return "community";
  if (value.includes("service")) return "briefcase";
  if (value.includes("supplier") || value.includes("buyer")) return "shop";
  if (value.includes("dealer") || value.includes("trader")) return "wallet";
  return "community";
}

function heroLinkStyle(): React.CSSProperties {
  return {
    minHeight: 52,
    height: 52,
    maxHeight: 52,
    borderRadius: 15,
    background: "rgba(255,255,255,0.04)",
    color: "#F8FBFF",
    border: "1px solid rgba(203,220,240,0.22)",
    fontSize: 14,
    fontWeight: 950,
    padding: "0 14px",
    whiteSpace: "nowrap",
  };
}

function shareGrid(compact = false): React.CSSProperties {
  return {
    marginTop: 14,
    display: "grid",
    gridTemplateColumns: compact ? "repeat(2, minmax(0, 1fr))" : "repeat(3, minmax(0, 1fr))",
    gap: 10,
  };
}

function inputStyle(): React.CSSProperties {
  return {
    width: "100%",
    minHeight: 44,
    borderRadius: 14,
    border: "1px solid rgba(11,31,51,0.10)",
    background: "#FFFFFF",
    padding: "11px 12px",
    fontSize: 14,
    color: "#0B1F33",
    outline: "none",
    boxSizing: "border-box",
  };
}

function textAreaStyle(): React.CSSProperties {
  return {
    ...inputStyle(),
    minHeight: 96,
    resize: "vertical",
    lineHeight: 1.6,
  };
}

function helperText(): React.CSSProperties {
  return {
    color: "#C8D8EA",
    fontSize: 14,
    lineHeight: 1.75,
  };
}

function noticeCard(tone: NoticeTone): React.CSSProperties {
  return {
    ...softCard(tone === "success" ? "#F3FBF5" : "#FEF2F2"),
    color: tone === "success" ? "#166534" : "#991B1B",
    border:
      tone === "success"
        ? "1px solid rgba(34,197,94,0.16)"
        : "1px solid rgba(239,68,68,0.16)",
    fontWeight: 800,
  };
}

function readLocalJSON<T>(key: string, fallback: T): T {
  try {
    if (typeof window === "undefined") return fallback;
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJSON(key: string, value: any) {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

function defaultCollapseState(): CollapseState {
  return {
    progress: true,
    role: true,
    add: true,
    contacts: true,
    invite: true,
  };
}

function normalizeCollapseState(raw: any): CollapseState {
  const base = defaultCollapseState();

  return {
    progress: Boolean(raw?.progress ?? base.progress),
    role: Boolean(raw?.role ?? base.role),
    add: Boolean(raw?.add ?? base.add),
    contacts: Boolean(raw?.contacts ?? base.contacts),
    invite: Boolean(raw?.invite ?? base.invite),
  };
}

function defaultDraft(): FirstCircleDraft {
  return {
    memberRole: "",
    contacts: [],
  };
}

function defaultManualForm(): ManualFormState {
  return {
    name: "",
    relationship: "",
    phone: "",
    email: "",
    note: "",
    selected: true,
  };
}

function defaultInviteEvidenceForm(): InviteEvidenceFormState {
  return {
    relationshipType: "",
    knownDuration: "",
    confidenceLevel: "known_directly",
    relationshipContext: "",
  };
}

function makeId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch {
    // ignore
  }

  return `fc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function loadDraft(): FirstCircleDraft {
  const fn = (firstCircle as any).loadFirstCircleDraft;
  if (typeof fn === "function") {
    try {
      const result = fn();
      if (result && typeof result === "object") {
        return {
          memberRole: safeStr(result.memberRole),
          contacts: Array.isArray(result.contacts) ? result.contacts : [],
        };
      }
    } catch {
      // ignore
    }
  }

  return readLocalJSON<FirstCircleDraft>(DRAFT_FALLBACK_KEY, defaultDraft());
}

function saveDraft(draft: FirstCircleDraft) {
  const fn =
    (firstCircle as any).saveFirstCircleDraft ||
    (firstCircle as any).persistFirstCircleDraft ||
    (firstCircle as any).setFirstCircleDraft;

  if (typeof fn === "function") {
    try {
      fn(draft);
    } catch {
      // ignore
    }
  }

  writeLocalJSON(DRAFT_FALLBACK_KEY, draft);
}

function clearSavedDraft() {
  const fn =
    (firstCircle as any).clearFirstCircleDraft ||
    (firstCircle as any).resetFirstCircleDraft;

  if (typeof fn === "function") {
    try {
      fn();
    } catch {
      // ignore
    }
  }

  try {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(DRAFT_FALLBACK_KEY);
    }
  } catch {
    // ignore
  }
}

function roleText(value: string): string {
  const raw = safeStr(value);
  if (!raw) return "Not chosen";

  const fn = (firstCircle as any).roleLabel;
  if (typeof fn === "function") {
    try {
      const label = safeStr(fn(raw));
      if (label && label !== "Member") return label;
    } catch {
      // ignore
    }
  }

  return raw
    ? value
        .split("-")
        .join("_")
        .split("_")
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ")
    : "Not chosen";
}

function relationshipText(value: string): string {
  const fn = (firstCircle as any).relationshipLabel;
  if (typeof fn === "function") {
    try {
      return safeStr(fn(value)) || value;
    } catch {
      // ignore
    }
  }

  return value
    ? value
        .split("-")
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ")
    : "Relationship";
}

function contactInviteReady(contact: FirstCircleContact): boolean {
  const fn = (firstCircle as any).isContactInviteReady;
  if (typeof fn === "function") {
    try {
      return Boolean(fn(contact));
    } catch {
      // ignore
    }
  }

  return Boolean(safeStr(contact.phone) || safeStr(contact.email));
}

function suggestedRelationships(role: string): string[] {
  const fn = (firstCircle as any).getSuggestedRelationshipsForRole;
  if (typeof fn === "function") {
    try {
      const result = fn(role);
      if (Array.isArray(result) && result.length > 0) {
        return result.map((item: any) => safeStr(item)).filter(Boolean);
      }
    } catch {
      // ignore
    }
  }

  return COMMON_RELATIONSHIPS;
}

function progressForDraft(draft: FirstCircleDraft, communityDomainMode = false) {
  const selectedCount = draft.contacts.filter((item) => item.selected).length;
  const readyCount = draft.contacts.filter(
    (item) => item.selected && contactInviteReady(item)
  ).length;
  const targetCount = communityDomainMode ? 1 : 3;
  const missingReadyCount = Math.max(targetCount - readyCount, 0);

  let nextStepText = "First choose what you mostly do.";
  if (communityDomainMode && draft.memberRole) {
    nextStepText =
      "Prepare one official group invite link. Members request access; owner/admin approves.";
  } else if (draft.memberRole && readyCount === 0) {
    nextStepText = "Now add three real people with phone or email.";
  } else if (draft.memberRole && missingReadyCount > 0) {
    nextStepText = `Add ${missingReadyCount} more ready ${
      missingReadyCount === 1 ? "person" : "people"
    }.`;
  } else if (selectedCount > readyCount) {
    nextStepText = "Some selected people still need phone or email.";
  } else {
    nextStepText = "Your first circle is ready to review and copy.";
  }

  return {
    selectedCount,
    readyCount,
    targetCount,
    nextStepText,
  };
}

function isCommunityDomainCircleMode(): boolean {
  if (typeof window === "undefined") return false;

  const params = new URLSearchParams(window.location.search || "");
  const mode = safeStr(params.get("mode")).toLowerCase();
  const source = safeStr(params.get("source")).toLowerCase();

  return mode === "community-domain" || source === "community-domain";
}

function domainInviteGroupType(value: unknown): string {
  const text = safeStr(value).toLowerCase().replace(/[^a-z0-9]+/g, "_");
  if (!text) return "";
  if (/(charity|ngo|nonprofit|non_profit|project_network|health|hospital)/.test(text)) {
    return "charity_ngo";
  }
  if (/(church|faith|religious|ministry)/.test(text)) {
    return "church_group";
  }
  if (/(school|parent|academy|education)/.test(text)) {
    return "school_group";
  }
  if (/(student|campus|university)/.test(text)) {
    return "student_group";
  }
  if (/(union|association|cooperative|coop|diaspora|market|professional|town)/.test(text)) {
    return "community_association";
  }
  return "";
}

function communityDomainInviteContextFromSearch(): CommunityDomainInviteContext {
  if (typeof window === "undefined") {
    return {
      domainId: "",
      clanId: "",
      domainName: "",
      domainCode: "",
      domainType: "",
      templateKey: "",
      groupType: "",
    };
  }

  const params = new URLSearchParams(window.location.search || "");
  const domainType = firstTruthy(
    params.get("domain_type"),
    params.get("community_domain_type")
  );
  const templateKey = firstTruthy(
    params.get("template_key"),
    params.get("community_domain_template")
  );
  const explicitGroupType = firstTruthy(params.get("group_type"));

  return {
    domainId: firstTruthy(params.get("community_domain_id"), params.get("domain_id")),
    clanId: firstTruthy(params.get("community_domain_clan_id"), params.get("clan_id")),
    domainName: firstTruthy(
      params.get("community_domain_name"),
      params.get("domain_display_name"),
      params.get("domain_name")
    ),
    domainCode: firstTruthy(params.get("community_domain_code"), params.get("domain_code")),
    domainType,
    templateKey,
    groupType:
      domainInviteGroupType(explicitGroupType) ||
      domainInviteGroupType(domainType) ||
      domainInviteGroupType(templateKey),
  };
}

function normalizeCommunityDomainInviteContext(
  value: any
): CommunityDomainInviteContext {
  const domain = value?.community_domain || value?.domain || value || {};
  const resolvedTemplate = domain?.resolved_template || {};
  const domainType = firstTruthy(
    domain?.domain_type,
    value?.domain_type,
    resolvedTemplate?.domain_type
  );
  const templateKey = firstTruthy(
    domain?.template_key,
    value?.template_key,
    resolvedTemplate?.template_key,
    domainType
  );
  const explicitGroupType = firstTruthy(value?.groupType, value?.group_type);

  return {
    domainId: firstTruthy(domain?.id, value?.domainId, value?.domain_id),
    clanId: firstTruthy(
      domain?.clan_id,
      domain?.root_clan_id,
      value?.clanId,
      value?.clan_id
    ),
    domainName: firstTruthy(
      domain?.display_name,
      domain?.name,
      value?.domainName,
      value?.domain_name
    ),
    domainCode: firstTruthy(
      domain?.domain_name,
      domain?.domain_code,
      value?.domainCode,
      value?.domain_code
    ),
    domainType,
    templateKey,
    groupType:
      domainInviteGroupType(explicitGroupType) ||
      domainInviteGroupType(domainType) ||
      domainInviteGroupType(templateKey),
  };
}

function communityDomainInviteContextHasIdentity(
  context: CommunityDomainInviteContext
): boolean {
  return Boolean(
    safeStr(context.domainId) ||
      safeStr(context.domainName) ||
      safeStr(context.domainCode)
  );
}

function mergeCommunityDomainInviteContext(
  primary: CommunityDomainInviteContext,
  secondary: CommunityDomainInviteContext
): CommunityDomainInviteContext {
  return {
    domainId: firstTruthy(primary.domainId, secondary.domainId),
    clanId: firstTruthy(primary.clanId, secondary.clanId),
    domainName: firstTruthy(primary.domainName, secondary.domainName),
    domainCode: firstTruthy(primary.domainCode, secondary.domainCode),
    domainType: firstTruthy(primary.domainType, secondary.domainType),
    templateKey: firstTruthy(primary.templateKey, secondary.templateKey),
    groupType: firstTruthy(primary.groupType, secondary.groupType),
  };
}

function savedCommunityDomainContextBelongsHere(
  context: CommunityDomainInviteContext,
  selectedClanId: number
): boolean {
  if (!communityDomainInviteContextHasIdentity(context)) return false;
  if (!selectedClanId) return true;
  const contextClanId = Number(context.clanId || 0);
  return Boolean(contextClanId && contextClanId === selectedClanId);
}

function readSavedCommunityDomainInviteContext(): CommunityDomainInviteContext {
  return normalizeCommunityDomainInviteContext(
    readLocalJSON(COMMUNITY_DOMAIN_INVITE_CONTEXT_KEY, {})
  );
}

function writeSavedCommunityDomainInviteContext(
  context: CommunityDomainInviteContext
) {
  if (!communityDomainInviteContextHasIdentity(context)) return;
  writeLocalJSON(COMMUNITY_DOMAIN_INVITE_CONTEXT_KEY, context);
}

function communityDomainInviteName(context: CommunityDomainInviteContext): string {
  const explicitName = firstTruthy(context.domainName);
  if (explicitName) return explicitName;

  const code = safeStr(context.domainCode);
  if (!code) return "this Community Domain";

  return code
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function communityDomainInvitePreset(role: string): {
  label: string;
  audience: string;
  opening: (communityName: string) => string;
  purpose: string;
} {
  const value = safeStr(role).toLowerCase();

  if (value === "charity_ngo") {
    return {
      label: "Charity / NGO message",
      audience: "supporters, volunteers, trustees, and community partners",
      opening: (communityName) =>
        `${communityName} is inviting its supporters, volunteers, trustees, and community partners to join its GSN Community Domain.`,
      purpose:
        "Use this link to request access so the NGO team can confirm who belongs in the official circle.",
    };
  }

  if (value === "church_group") {
    return {
      label: "Church / faith message",
      audience: "members, ministers, workers, and trusted helpers",
      opening: (communityName) =>
        `${communityName} is inviting members, ministers, workers, and trusted helpers to join its GSN Community Domain.`,
      purpose:
        "Use this link to request access so the church or faith leadership can confirm the right members.",
    };
  }

  if (value === "school_group") {
    return {
      label: "School / parent message",
      audience: "parents, staff, governors, and school community members",
      opening: (communityName) =>
        `${communityName} is inviting parents, staff, governors, and school community members to join its GSN Community Domain.`,
      purpose:
        "Use this link to request access so the school group can confirm your role before entry.",
    };
  }

  if (value === "student_group") {
    return {
      label: "Student group message",
      audience: "students, officers, mentors, and approved supporters",
      opening: (communityName) =>
        `${communityName} is inviting students, officers, mentors, and approved supporters to join its GSN Community Domain.`,
      purpose:
        "Use this link to request access so the group admins can confirm the right student circle.",
    };
  }

  if (value === "community_association") {
    return {
      label: "Association / union message",
      audience: "members, officers, organisers, and approved partners",
      opening: (communityName) =>
        `${communityName} is inviting members, officers, organisers, and approved partners to join its GSN Community Domain.`,
      purpose:
        "Use this link to request access so the association admins can confirm membership before entry.",
    };
  }

  return {
    label: "General community message",
    audience: "members and trusted group participants",
    opening: (communityName) =>
      `${communityName} is inviting members and trusted group participants to join its GSN Community Domain.`,
    purpose:
      "Use this link to request access so the owner/admin can confirm who belongs in this community.",
  };
}

function buildCommunityDomainGroupInviteMessage(params: {
  communityName: string;
  inviteLink: string;
  inviterName: string;
  gmfnId: string;
  groupType?: string;
}): string {
  const communityName = safeStr(params.communityName) || "this community";
  const inviterName = safeStr(params.inviterName);
  const preset = communityDomainInvitePreset(params.groupType || "");
  const link =
    safeStr(params.inviteLink) ||
    "Link appears after you tap WhatsApp, Share, or Copy.";

  const lines = [
    preset.opening(communityName),
    preset.purpose,
    "Open the link, enter your own details, and request access with your own GSN identity.",
    "Owner/admin approval remains required before entry.",
    "No bulk import: every member joins for themselves.",
    link,
    inviterName ? `Inviter: ${inviterName}` : "",
    params.gmfnId ? `GSN ID: ${safeStr(params.gmfnId)}` : "",
  ];

  return lines.filter(Boolean).join("\n");
}

function finalCommunityDomainInviteMessage(params: {
  baseMessage: string;
  inviteLink: string;
  inviterName: string;
  gmfnId: string;
}): string {
  const link =
    safeStr(params.inviteLink) ||
    "Link appears after you tap WhatsApp, Share, or Copy.";
  const fallbackLink = "Link appears after you tap WhatsApp, Share, or Copy.";
  let message = safeStr(params.baseMessage).replace(fallbackLink, link);

  if (!message) {
    message = link;
  } else if (link && !message.includes(link)) {
    message = `${message}\n${link}`;
  }

  const lower = message.toLowerCase();
  const boundaryLines = [
    lower.includes("own gsn identity")
      ? ""
      : "Each person must request access with their own GSN identity.",
    lower.includes("approval") ? "" : "Owner/admin approval remains required before entry.",
    lower.includes("bulk import")
      ? ""
      : "No bulk import: every member joins for themselves.",
  ].filter(Boolean);

  const identityLines = [
    safeStr(params.inviterName) && !lower.includes("inviter:")
      ? `Inviter: ${safeStr(params.inviterName)}`
      : "",
    safeStr(params.gmfnId) && !lower.includes("gsn id:")
      ? `GSN ID: ${safeStr(params.gmfnId)}`
      : "",
  ].filter(Boolean);

  return [message, ...boundaryLines, ...identityLines].filter(Boolean).join("\n");
}

function inviteBundleText(params: {
  draft: FirstCircleDraft;
  memberName: string;
  gmfnId: string;
  communityName: string;
}): string {
  const fn = (firstCircle as any).buildInviteBundle;
  if (typeof fn === "function") {
    try {
      const out = fn(params);
      if (safeStr(out)) return safeStr(out);
    } catch {
      // ignore
    }
  }

  const readyContacts = params.draft.contacts.filter(
    (item) => item.selected && contactInviteReady(item)
  );

  const header = [
    `Invite from: ${params.memberName}`,
    params.gmfnId ? `GSN ID: ${params.gmfnId}` : "",
    params.communityName ? `Community: ${params.communityName}` : "",
    "",
    "Trusted first-circle contacts:",
  ]
    .filter(Boolean)
    .join("\n");

  const lines = readyContacts.map((item, index) => {
    return `${index + 1}. ${item.name} - ${relationshipText(item.relationship)}${
      item.phone ? ` - ${item.phone}` : ""
    }${item.email ? ` - ${item.email}` : ""}`;
  });

  return [header, ...lines].join("\n");
}

export default function BuildFirstCirclePage() {
  const selectedClanId = Number(getSelectedClanId() || 0);
  const routeCommunityDomainCircleMode = useMemo(
    () => isCommunityDomainCircleMode(),
    []
  );
  const routeCommunityDomainInviteContext = useMemo(
    () => communityDomainInviteContextFromSearch(),
    []
  );
  const savedCommunityDomainInviteContext = useMemo(
    () => readSavedCommunityDomainInviteContext(),
    []
  );
  const [linkedCommunityDomainInviteContext, setLinkedCommunityDomainInviteContext] =
    useState<CommunityDomainInviteContext>({
      domainId: "",
      clanId: "",
      domainName: "",
      domainCode: "",
      domainType: "",
      templateKey: "",
      groupType: "",
    });
  const communityDomainInviteContext = useMemo(
    () =>
      mergeCommunityDomainInviteContext(
        mergeCommunityDomainInviteContext(
          routeCommunityDomainInviteContext,
          linkedCommunityDomainInviteContext
        ),
        savedCommunityDomainInviteContext
      ),
    [
      linkedCommunityDomainInviteContext,
      routeCommunityDomainInviteContext,
      savedCommunityDomainInviteContext,
    ]
  );
  const communityDomainCircleMode =
    routeCommunityDomainCircleMode ||
    communityDomainInviteContextHasIdentity(linkedCommunityDomainInviteContext) ||
    savedCommunityDomainContextBelongsHere(
      savedCommunityDomainInviteContext,
      selectedClanId
    );

  const [isCompact, setIsCompact] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.innerWidth <= 980;
  });

  const [collapsed, setCollapsed] = useState<CollapseState>(() =>
    normalizeCollapseState(readLocalJSON(UI_STORAGE_KEY, defaultCollapseState()))
  );

  const [loading, setLoading] = useState(true);
  const [slowLoad, setSlowLoad] = useState(false);
  const [notice, setNotice] = useState<{
    tone: NoticeTone;
    text: string;
  } | null>(null);

  const [me, setMe] = useState<any>(null);
  const [currentClan, setCurrentClan] = useState<any>(null);
  const [inviteLink, setInviteLink] = useState("");
  const [inviteLoading, setInviteLoading] = useState(false);
  const [draft, setDraft] = useState<FirstCircleDraft>(defaultDraft());
  const [manualForm, setManualForm] = useState<ManualFormState>(defaultManualForm());
  const [inviteEvidence, setInviteEvidence] = useState<InviteEvidenceFormState>(
    defaultInviteEvidenceForm()
  );
  const [inviterName, setInviterName] = useState("");
  const [customInviteMessage, setCustomInviteMessage] = useState("");
  const [savedInviteMessage, setSavedInviteMessage] = useState("");
  const [inviteMessageEdited, setInviteMessageEdited] = useState(false);
  const [inviteTemplateSaving, setInviteTemplateSaving] = useState(false);
  const [inviteTemplateLoadedFromDomain, setInviteTemplateLoadedFromDomain] =
    useState(false);
  const [quickRows, setQuickRows] = useState<QuickPersonRow[]>(defaultQuickRows());
  const [pickingContacts, setPickingContacts] = useState(false);
  const [voiceIntroduction, setVoiceIntroduction] = useState<File | null>(null);
  const [voiceIntroductionRecording, setVoiceIntroductionRecording] = useState(false);
  const [focusedAction, setFocusedAction] = useState<FocusedAction>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    function handleResize() {
      setIsCompact(window.innerWidth <= 980);
    }

    handleResize();
    window.addEventListener("resize", handleResize);

    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    writeLocalJSON(UI_STORAGE_KEY, collapsed);
  }, [collapsed]);

  useEffect(() => {
    if (!notice) return;

    const timer = window.setTimeout(() => {
      setNotice(null);
    }, 2600);

    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!loading) {
      setSlowLoad(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setSlowLoad(true);
    }, SLOW_FIRST_CIRCLE_LOAD_MS);

    return () => window.clearTimeout(timer);
  }, [loading]);

  useEffect(() => {
    const clanId = Number(
      firstTruthy(currentClan?.id, currentClan?.clan_id, selectedClanId)
    );
    const routeDomainId = safeStr(routeCommunityDomainInviteContext.domainId);
    if (!routeCommunityDomainCircleMode && !clanId && !routeDomainId) return;

    let alive = true;

    Promise.all([
      routeDomainId ? getCommunityDomain(routeDomainId).catch(() => null) : null,
      listMyCommunityDomains().catch(() => null),
    ])
      .then(([routeDomainPayload, payload]) => {
        if (!alive) return;
        const routeContext =
          routeDomainPayload && normalizeCommunityDomainInviteContext(routeDomainPayload);
        if (
          routeContext &&
          communityDomainInviteContextHasIdentity(routeContext)
        ) {
          setLinkedCommunityDomainInviteContext(routeContext);
          writeSavedCommunityDomainInviteContext(routeContext);
          return;
        }

        const rows = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.items)
            ? payload.items
            : [];
        const match =
          rows.find((row: any) => {
            const domain = row?.community_domain || row?.domain || row || {};
            const domainId = safeStr(domain?.id);
            const linkedClanId = Number(domain?.clan_id || 0);
            return (
              (routeDomainId && domainId === routeDomainId) ||
              (clanId > 0 && linkedClanId === clanId)
            );
          }) || null;
        const nextContext = normalizeCommunityDomainInviteContext(match);
        if (!communityDomainInviteContextHasIdentity(nextContext)) return;
        setLinkedCommunityDomainInviteContext(nextContext);
        writeSavedCommunityDomainInviteContext(nextContext);
      })
      .catch(() => {
        // Best effort only; route params and saved context still keep the page usable.
      });

    return () => {
      alive = false;
    };
  }, [
    currentClan,
    routeCommunityDomainCircleMode,
    routeCommunityDomainInviteContext.domainId,
    selectedClanId,
  ]);

  useEffect(() => {
    let alive = true;

    (async () => {
      setLoading(true);

      try {
        const [meRes, clanRes] = await Promise.all([
          getMe().catch(() => null),
          getCurrentClan().catch(() => null),
        ]);

        if (!alive) return;

        const loadedDraft = loadDraft();

        setMe(meRes || null);
        setCurrentClan(clanRes || null);
        setDraft(loadedDraft);
        setQuickRows(() => {
          const quickContacts = loadedDraft.contacts.filter((item) =>
            safeStr(item.id).startsWith("quick-person-")
          );
          if (!quickContacts.length) return defaultQuickRows();

          return defaultQuickRows().map((row, index) => {
            const contact = quickContacts.find(
              (item) => safeStr(item.id) === `quick-person-${index + 1}`
            );
            if (!contact) return row;
            const detail = safeStr(contact.email || contact.phone);
            return {
              value: [safeStr(contact.name), detail].filter(Boolean).join(", "),
            };
          });
        });
        setManualForm((prev) => ({
          ...prev,
          relationship:
            prev.relationship ||
            suggestedRelationships(safeStr(loadedDraft.memberRole))[0] ||
            "",
        }));
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    saveDraft(draft);
  }, [draft]);

  useEffect(() => {
    if (!communityDomainCircleMode) return;
    const currentRole = safeStr(draft.memberRole);
    if (
      currentRole &&
      COMMUNITY_DOMAIN_ROLE_OPTIONS.includes(currentRole)
    ) {
      return;
    }

    const fallbackRole = COMMUNITY_DOMAIN_ROLE_OPTIONS.includes(
      communityDomainInviteContext.groupType
    )
      ? communityDomainInviteContext.groupType
      : "community_association";

    setDraft({
      memberRole: fallbackRole,
      contacts: [],
    });
    setQuickRows(defaultQuickRows());
  }, [
    communityDomainCircleMode,
    communityDomainInviteContext.groupType,
    draft.memberRole,
  ]);

  useEffect(() => {
    const clanId = Number(
      firstTruthy(currentClan?.id, currentClan?.clan_id, selectedClanId)
    );
    if (!clanId) return;

    let alive = true;
    setInviteLoading(true);

    getClanInviteLink(clanId)
      .then((out) => {
        if (!alive) return;
        setInviteLink(normalizedJoinInviteUrl(out));
      })
      .catch(() => {
        if (!alive) return;
        setInviteLink("");
      })
      .finally(() => {
        if (alive) setInviteLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [currentClan, selectedClanId]);

  const communityName = useMemo(() => {
    if (communityDomainCircleMode) {
      return communityDomainInviteName(communityDomainInviteContext);
    }

    return (
      firstTruthy(
        currentClan?.marketplace_name,
        currentClan?.name,
        currentClan?.display_name,
        currentClan?.title
      ) || (selectedClanId ? `Community ${selectedClanId}` : "your community")
    );
  }, [
    communityDomainCircleMode,
    communityDomainInviteContext,
    currentClan,
    selectedClanId,
  ]);
  const communityDomainIdentityReady =
    communityDomainCircleMode &&
    communityDomainInviteContextHasIdentity(communityDomainInviteContext);
  const communityDomainIdentityBadge = communityDomainCircleMode
    ? communityDomainIdentityReady
      ? `Community Domain: ${communityName}`
      : "Community Domain identity: loading"
    : `Community: ${communityName}`;
  const communityDomainInviteActionsDisabled =
    communityDomainCircleMode && !communityDomainIdentityReady;

  const memberName = useMemo(() => {
    return (
      firstTruthy(
        me?.display_name,
        me?.nickname,
        me?.name,
        me?.first_name,
        me?.email
      ) || "Member"
    );
  }, [me]);

  useEffect(() => {
    if (inviterName || !memberName || memberName === "Member") return;
    setInviterName(memberName);
  }, [inviterName, memberName]);

  const gmfnId = useMemo(() => {
    return firstTruthy(me?.gmfn_id);
  }, [me]);

  const progress = useMemo(
    () => progressForDraft(draft, communityDomainCircleMode),
    [communityDomainCircleMode, draft]
  );
  const roleHints = useMemo(
    () => suggestedRelationships(safeStr(draft.memberRole)),
    [draft.memberRole]
  );

  const readyContacts = useMemo(() => {
    return draft.contacts.filter(
      (item) => item.selected && contactInviteReady(item)
    );
  }, [draft.contacts]);

  const selectedCount = useMemo(() => {
    return draft.contacts.filter((item) => item.selected).length;
  }, [draft.contacts]);

  const defaultEvidenceRelationship = useMemo(() => {
    return (
      safeStr(inviteEvidence.relationshipType) ||
      ""
    );
  }, [inviteEvidence.relationshipType]);

  const inviteSenderName = firstTruthy(inviterName, memberName);
  const selectedGroupType = safeStr(
    draft.memberRole ||
      (communityDomainCircleMode ? communityDomainInviteContext.groupType : "")
  );
  const inviteMessagePreset = useMemo(
    () => communityDomainInvitePreset(selectedGroupType),
    [selectedGroupType]
  );
  const inviteMessageStorageKey = useMemo(() => {
    const communityKey = safeStr(
      firstTruthy(
        communityDomainCircleMode ? communityDomainInviteContext.domainId : "",
        communityDomainCircleMode ? communityDomainInviteContext.domainCode : "",
        currentClan?.id,
        currentClan?.clan_id,
        selectedClanId
      )
    ) || "default";
    return `${COMMUNITY_DOMAIN_INVITE_MESSAGE_KEY}.${communityKey}.${selectedGroupType || "general"}`;
  }, [
    communityDomainCircleMode,
    communityDomainInviteContext.domainCode,
    communityDomainInviteContext.domainId,
    currentClan,
    selectedClanId,
    selectedGroupType,
  ]);
  const communityDomainInviteTemplateId = useMemo(
    () => safeStr(communityDomainInviteContext.domainId),
    [communityDomainInviteContext.domainId]
  );
  const defaultCommunityDomainInviteMessage = useMemo(
    () =>
      buildCommunityDomainGroupInviteMessage({
        communityName,
        inviteLink,
        inviterName: inviteSenderName,
        gmfnId,
        groupType: selectedGroupType,
      }),
    [communityName, gmfnId, inviteLink, inviteSenderName, selectedGroupType]
  );
  const defaultCommunityDomainInviteMessageRef = useRef(
    defaultCommunityDomainInviteMessage
  );

  useEffect(() => {
    defaultCommunityDomainInviteMessageRef.current =
      defaultCommunityDomainInviteMessage;
  }, [defaultCommunityDomainInviteMessage]);

  const communityDomainInviteMessage = useMemo(() => {
    if (!communityDomainCircleMode) return "";
    return finalCommunityDomainInviteMessage({
      baseMessage: inviteMessageEdited
        ? customInviteMessage
        : defaultCommunityDomainInviteMessage,
      inviteLink,
      inviterName: inviteSenderName,
      gmfnId,
    });
  }, [
    communityDomainCircleMode,
    customInviteMessage,
    defaultCommunityDomainInviteMessage,
    gmfnId,
    inviteLink,
    inviteMessageEdited,
    inviteSenderName,
  ]);

  useEffect(() => {
    if (!communityDomainCircleMode) return;

    const saved = readLocalJSON<{ message?: string }>(inviteMessageStorageKey, {});
    const savedMessage = safeStr(saved?.message);
    if (savedMessage) {
      setCustomInviteMessage(savedMessage);
      setSavedInviteMessage(savedMessage);
      setInviteMessageEdited(true);
      return;
    }

    const initialMessage = defaultCommunityDomainInviteMessageRef.current;
    setCustomInviteMessage(initialMessage);
    setSavedInviteMessage(initialMessage);
    setInviteMessageEdited(false);
  }, [communityDomainCircleMode, inviteMessageStorageKey]);

  useEffect(() => {
    if (!communityDomainCircleMode || !communityDomainInviteTemplateId) {
      setInviteTemplateLoadedFromDomain(false);
      return;
    }

    let alive = true;
    setInviteTemplateLoadedFromDomain(false);

    getCommunityDomainInviteTemplate(communityDomainInviteTemplateId)
      .then((payload) => {
        if (!alive) return;
        const template = payload?.invite_template || {};
        const message = safeStr(template?.message);
        if (!message) {
          setInviteTemplateLoadedFromDomain(true);
          return;
        }
        setCustomInviteMessage(message);
        setSavedInviteMessage(message);
        setInviteMessageEdited(true);
        setInviteTemplateLoadedFromDomain(true);
        writeLocalJSON(inviteMessageStorageKey, { message });
      })
      .catch(() => {
        if (alive) setInviteTemplateLoadedFromDomain(false);
      });

    return () => {
      alive = false;
    };
  }, [
    communityDomainCircleMode,
    communityDomainInviteTemplateId,
    inviteMessageStorageKey,
  ]);

  useEffect(() => {
    if (!communityDomainCircleMode || inviteMessageEdited) return;
    setCustomInviteMessage(defaultCommunityDomainInviteMessage);
    setSavedInviteMessage(defaultCommunityDomainInviteMessage);
  }, [
    communityDomainCircleMode,
    defaultCommunityDomainInviteMessage,
    inviteMessageEdited,
  ]);

  const inviteMessageDirty =
    communityDomainCircleMode &&
    inviteMessageEdited &&
    safeStr(customInviteMessage) !== safeStr(savedInviteMessage);

  const buildJoinInviteMessageForLink = useCallback((link: string): string => {
    if (communityDomainCircleMode) {
      return buildGsnInviteLinkPackage({
        title: "GSN Community Domain Invite",
        purpose:
          "Open this invite to request entry into the named GSN Community Domain.",
        communityLabel: "Community Domain",
        senderName: inviteSenderName,
        senderGsnId: gmfnId,
        communityName,
        inviteLink: link,
        messageLines: [communityDomainInviteMessage],
      });
    }

    const lines = [
      "Hi! I am inviting you to join me on GSN.",
      `I am building my trusted first circle for ${communityName}.`,
      "GSN asks how people are known so the trust record can show that this invite came through a real relationship.",
      "If you already know me and this community, use this invite link to request to join.",
      link,
      gmfnId ? `My GSN ID: ${gmfnId}` : "",
    ].filter(Boolean);

    return buildGsnInviteLinkPackage({
      senderName: inviteSenderName,
      senderGsnId: gmfnId,
      communityName,
      inviteLink: link,
      messageLines: lines,
    });
  }, [
    communityDomainCircleMode,
    communityDomainInviteMessage,
    communityName,
    gmfnId,
    inviteSenderName,
  ]);

  const buildCompactInviteMessageForLink = useCallback((link: string): string => {
    if (communityDomainCircleMode) {
      return finalCommunityDomainInviteMessage({
        baseMessage: inviteMessageEdited
          ? customInviteMessage
          : buildCommunityDomainGroupInviteMessage({
              communityName,
              inviteLink: link,
              inviterName: inviteSenderName,
              gmfnId,
              groupType: selectedGroupType,
            }),
        inviteLink: link,
        inviterName: inviteSenderName,
        gmfnId,
      });
    }

    return buildGsnInviteLinkMessage({
      senderName: inviteSenderName,
      senderGsnId: gmfnId,
      communityName,
      inviteLink: link,
      note: "Open this invite to request access.",
    });
  }, [
    communityDomainCircleMode,
    communityName,
    customInviteMessage,
    gmfnId,
    inviteMessageEdited,
    inviteSenderName,
    selectedGroupType,
  ]);

  const joinInviteMessage = useMemo(() => {
    return buildJoinInviteMessageForLink(inviteLink);
  }, [buildJoinInviteMessageForLink, inviteLink]);

  const buildInviteBundleForLink = useCallback((link: string): string => {
    const rawBundle = inviteBundleText({
      draft,
      memberName,
      gmfnId,
      communityName,
    });

    return buildGsnInviteLinkPackage({
      senderName: inviteSenderName,
      senderGsnId: gmfnId,
      communityName,
      inviteLink: link,
      messageLines: [rawBundle],
    });
  }, [communityName, draft, gmfnId, inviteSenderName, memberName]);

  const inviteBundle = useMemo(() => {
    return buildInviteBundleForLink(inviteLink);
  }, [buildInviteBundleForLink, inviteLink]);

  const readyCount = communityDomainCircleMode
    ? Number(inviteLink ? 1 : 0)
    : Number(progress.readyCount || 0);
  const targetCount = communityDomainCircleMode
    ? 1
    : Number(progress.targetCount || 3);
  const hasRole = Boolean(safeStr(selectedGroupType));
  const remainingReady = Math.max(targetCount - readyCount, 0);
  const activeStep = !hasRole
    ? 1
    : communityDomainCircleMode
      ? 3
      : remainingReady > 0
        ? 2
        : 3;
  const progressPercent = Math.max(
    0,
    Math.min(100, Math.round((readyCount / Math.max(targetCount, 1)) * 100))
  );
  const isInviteFocused = focusedAction === "invite";
  const activeStepTitle =
    activeStep === 1
      ? communityDomainCircleMode
        ? "Choose group type"
        : "Pick your aim"
      : activeStep === 2
      ? "Add trusted people"
      : communityDomainCircleMode
        ? "Share group invite"
        : "Copy the invite message";
  const activeStepText =
    activeStep === 1
      ? communityDomainCircleMode
        ? "Pick the closest type for this Community Domain."
        : "Choose what you mostly do. GSN will suggest the right people next."
      : activeStep === 2
      ? `Add ${remainingReady} more ${
          remainingReady === 1 ? "person" : "people"
        } with phone or email.`
      : communityDomainCircleMode
        ? "Post one link to the existing group. Members request access; admin approves."
        : "Review the list, then copy the message.";

  function showNotice(tone: NoticeTone, text: string) {
    setNotice({ tone, text });
  }

  function blockCommunityDomainInviteUntilIdentityReady(): boolean {
    if (!communityDomainInviteActionsDisabled) return false;
    showNotice(
      "error",
      "Wait for the registered Community Domain name before sharing this invite."
    );
    return true;
  }

  async function saveCommunityDomainInviteMessage() {
    if (!communityDomainCircleMode) return;

    const nextMessage = safeStr(customInviteMessage);
    if (!nextMessage) {
      showNotice("error", "Write the invite message before saving.");
      return;
    }

    writeLocalJSON(inviteMessageStorageKey, { message: nextMessage });
    if (communityDomainInviteTemplateId) {
      setInviteTemplateSaving(true);
      try {
        const payload = await updateCommunityDomainInviteTemplate(
          communityDomainInviteTemplateId,
          {
            message: nextMessage,
            group_type: selectedGroupType,
            inviter_name: inviteSenderName,
          }
        );
        const remoteMessage = safeStr(payload?.invite_template?.message) || nextMessage;
        setCustomInviteMessage(remoteMessage);
        setSavedInviteMessage(remoteMessage);
        setInviteMessageEdited(true);
        setInviteTemplateLoadedFromDomain(true);
        writeLocalJSON(inviteMessageStorageKey, { message: remoteMessage });
        showNotice(
          "success",
          "Invite message saved to this Community Domain. Copy, WhatsApp, and Share now use it."
        );
        return;
      } catch (err: any) {
        setCustomInviteMessage(nextMessage);
        setSavedInviteMessage(nextMessage);
        setInviteMessageEdited(true);
        showNotice(
          "error",
          safeStr(err?.message) ||
            "GSN could not save this to the Community Domain. A local copy was kept on this device only."
        );
        return;
      } finally {
        setInviteTemplateSaving(false);
      }
    }

    setCustomInviteMessage(nextMessage);
    setSavedInviteMessage(nextMessage);
    setInviteMessageEdited(true);
    showNotice(
      "success",
      "Invite message saved on this device. It will save to the domain once the domain ID is available."
    );
  }

  function openInviteFocus() {
    setNotice(null);
    setFocusedAction("invite");
  }

  function closeFocusedAction() {
    setFocusedAction(null);
  }

  function toggleSection(key: keyof CollapseState) {
    setCollapsed((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }

  function updateDraft(next: FirstCircleDraft) {
    setDraft(next);
    saveDraft(next);
  }

  function setRole(role: string) {
    const nextRelationship = suggestedRelationships(role)[0] || "trusted";
    const quickContacts = quickRows
      .map((row, index) => quickPersonContact(row.value, index, nextRelationship))
      .filter(Boolean) as FirstCircleContact[];

    updateDraft({
      ...draft,
      memberRole: role,
      contacts: [
        ...quickContacts,
        ...draft.contacts.filter(
          (item) => !safeStr(item.id).startsWith("quick-person-")
        ),
      ],
    });

    setManualForm((prev) => ({
      ...prev,
      relationship: prev.relationship || nextRelationship,
    }));
  }

  function updateQuickRow(index: number, value: string) {
    const nextRows = quickRows.map((row, rowIndex) =>
      rowIndex === index ? { value } : row
    );
    const defaultRelationship =
      roleHints[0] || safeStr(manualForm.relationship) || "trusted";
    const quickContacts = nextRows
      .map((row, rowIndex) =>
        quickPersonContact(row.value, rowIndex, defaultRelationship)
      )
      .filter(Boolean) as FirstCircleContact[];

    setQuickRows(nextRows);
    updateDraft({
      ...draft,
      contacts: [
        ...quickContacts,
        ...draft.contacts.filter(
          (item) => !safeStr(item.id).startsWith("quick-person-")
        ),
      ],
    });
  }

  function addManualContact() {
    const name = safeStr(manualForm.name);
    const relationship = safeStr(manualForm.relationship);
    const phone = safeStr(manualForm.phone);
    const email = safeStr(manualForm.email);

    if (!name) {
      showNotice("error", "Add the person's name first.");
      return;
    }

    if (!relationship) {
      showNotice("error", "Choose the relationship first.");
      return;
    }

    const nextContact: FirstCircleContact = {
      id: makeId(),
      name,
      relationship,
      phone: phone || undefined,
      email: email || undefined,
      note: safeStr(manualForm.note) || undefined,
      selected: Boolean(manualForm.selected),
      source: "manual",
    };

    updateDraft({
      ...draft,
      contacts: [nextContact, ...draft.contacts],
    });

    setManualForm({
      name: "",
      relationship: relationship,
      phone: "",
      email: "",
      note: "",
      selected: true,
    });

    showNotice("success", "Trusted person added.");
  }

  async function addFromPhoneContacts() {
    try {
      setPickingContacts(true);

      const navAny = navigator as any;
      if (!navAny?.contacts?.select) {
        showNotice(
          "error",
          "Phone contact access is not supported on this browser yet. Use manual add here, or test on a supported phone browser."
        );
        return;
      }

      const picked = await navAny.contacts.select(["name", "tel", "email"], {
        multiple: true,
      });

      if (!Array.isArray(picked) || picked.length === 0) {
        showNotice("error", "No phone contact was selected.");
        return;
      }

      const defaultRelationship =
        roleHints[0] || COMMON_RELATIONSHIPS[0] || "friend";

      const newContacts: FirstCircleContact[] = picked
        .map((item: any) => {
          const name = Array.isArray(item?.name)
            ? safeStr(item.name[0])
            : safeStr(item?.name);
          const phone = Array.isArray(item?.tel)
            ? safeStr(item.tel[0])
            : safeStr(item?.tel);
          const email = Array.isArray(item?.email)
            ? safeStr(item.email[0])
            : safeStr(item?.email);

          if (!name) return null;

          return {
            id: makeId(),
            name,
            relationship: defaultRelationship,
            phone: phone || undefined,
            email: email || undefined,
            selected: true,
            source: "device" as const,
          };
        })
        .filter(Boolean) as FirstCircleContact[];

      if (newContacts.length === 0) {
        showNotice("error", "The selected phone contacts could not be read.");
        return;
      }

      updateDraft({
        ...draft,
        contacts: [...newContacts, ...draft.contacts],
      });

      setFocusedAction(null);
      setCollapsed((prev) => ({ ...prev, contacts: false }));
      showNotice("success", `${newContacts.length} phone contact(s) added.`);
    } catch (err: any) {
      showNotice(
        "error",
        safeStr(err?.message) || "Phone contacts could not be opened."
      );
    } finally {
      setPickingContacts(false);
    }
  }

  function toggleSelected(contactId: string) {
    updateDraft({
      ...draft,
      contacts: draft.contacts.map((item) =>
        item.id === contactId ? { ...item, selected: !item.selected } : item
      ),
    });
  }

  function removeContact(contactId: string) {
    updateDraft({
      ...draft,
      contacts: draft.contacts.filter((item) => item.id !== contactId),
    });
  }

  function activeClanId(): number {
    return Number(firstTruthy(currentClan?.id, currentClan?.clan_id, selectedClanId));
  }

  function buildRelationshipEvidencePayload(): ClanInviteRelationshipEvidencePayload {
    const relationshipContext =
      safeStr(inviteEvidence.relationshipContext) ||
      (communityDomainCircleMode
        ? "This invite is being shared to an existing organisation group. Members request access individually and owner/admin approval remains required."
        : "") ||
      safeStr(readyContacts[0]?.note) ||
      "This invite is being shared through my First Circle, with people I already know in real life.";

    return {
      evidence_source: communityDomainCircleMode
        ? "community_domain_first_circle"
        : "first_circle",
      invitation_context: communityDomainCircleMode
        ? "community_domain_group_migration_invite"
        : "trusted_community_invite",
      relationship_type:
        defaultEvidenceRelationship ||
        (communityDomainCircleMode
          ? "existing_whatsapp_or_official_group"
          : ""),
      known_duration:
        safeStr(inviteEvidence.knownDuration) ||
        (communityDomainCircleMode ? "organisation_record" : "not_stated"),
      confidence_level: safeStr(inviteEvidence.confidenceLevel) || "known_directly",
      relationship_context: relationshipContext,
      first_circle_role: safeStr(draft.memberRole) || null,
      first_circle_ready_count: readyContacts.length,
      first_circle_selected_count: selectedCount,
    };
  }

  async function prepareTrustedInviteLink(): Promise<string> {
    if (blockCommunityDomainInviteUntilIdentityReady()) return "";

    const clanId = activeClanId();
    if (!clanId) {
      showNotice("error", "Select a community before creating an invite.");
      return "";
    }

    if (!communityDomainCircleMode && !safeStr(inviteEvidence.relationshipType)) {
      showNotice("error", "Choose how you know the person before creating the invite.");
      return "";
    }

    if (!communityDomainCircleMode && !safeStr(inviteEvidence.knownDuration)) {
      showNotice("error", "Choose how long you have known the person before creating the invite.");
      return "";
    }

    setInviteLoading(true);
    try {
      const out = await createClanInvite(clanId, {
        relationship_evidence: buildRelationshipEvidencePayload(),
      });
      const nextLink = normalizedJoinInviteUrl(out);
      if (!nextLink) {
        showNotice("error", "Invite link is not ready yet.");
        return "";
      }

      setInviteLink(nextLink);
      return nextLink;
    } catch (err: any) {
      showNotice(
        "error",
        safeStr(err?.message) ||
          "GSN could not prepare the trusted invite yet. Please try again."
      );
      return "";
    } finally {
      setInviteLoading(false);
    }
  }

  async function copyInviteBundle() {
    if (!communityDomainCircleMode && readyContacts.length === 0) {
      showNotice("error", "No ready invite message is available yet.");
      return;
    }

    const trustedLink = await prepareTrustedInviteLink();
    if (!trustedLink) return;

    const copied = await safeCopy(buildCompactInviteMessageForLink(trustedLink));
    showNotice(
      copied ? "success" : "error",
      copied
        ? "Trusted invite message copied."
        : "Copy did not complete. Select the message and copy it manually."
    );
  }

  async function copyJoinInvite() {
    const trustedLink = await prepareTrustedInviteLink();
    if (!trustedLink) return;

    const copied = await safeCopy(buildCompactInviteMessageForLink(trustedLink));
    if (!copied) {
      showNotice(
        "error",
        "Copy did not complete. Select the invite message and copy it manually."
      );
      return;
    }

    setFocusedAction(null);
    showNotice("success", "Invite message copied.");
  }

  async function shareJoinInvite() {
    const trustedLink = await prepareTrustedInviteLink();
    if (!trustedLink) return;

    const trustedMessage = buildCompactInviteMessageForLink(trustedLink);

    const result = await shareJoinInviteWithBillboard({
      link: trustedLink,
      text: trustedMessage,
      title: `Join ${communityName} on GSN`,
    });
    if (result === "cancelled") return;
    if (result === "billboard") {
      setFocusedAction(null);
      showNotice("success", "Invite billboard attached. Choose WhatsApp to send it.");
      return;
    }
    if (result === "link") {
      setFocusedAction(null);
      showNotice("success", "Invite share opened.");
      return;
    }

    const copied = await safeCopy(trustedMessage);
    showNotice(
      copied ? "success" : "error",
      copied
        ? "Trusted invite message copied."
        : "Copy did not complete. Select the invite message and copy it manually."
    );
  }

  async function shareVoiceIntroduction() {
    if (!voiceIntroduction) {
      showNotice("error", "Record a short voice introduction before sharing it.");
      return;
    }

    const trustedLink = await prepareTrustedInviteLink();
    if (!trustedLink) return;

    const trustedMessage = buildCompactInviteMessageForLink(trustedLink);
    const result = await shareJoinInviteWithBillboard({
      link: trustedLink,
      text: trustedMessage,
      title: `Join ${communityName} on GSN`,
      voiceFile: voiceIntroduction,
    });
    if (result === "cancelled") return;
    if (result === "voice") {
      showNotice("success", "Voice introduction and invite share opened. Choose WhatsApp or another app.");
      return;
    }
    if (result === "link") {
      showNotice("error", "The invite share opened, but this device could not attach the voice introduction.");
      return;
    }

    showNotice(
      "error",
      "This device could not attach the voice introduction. Use the regular invite share or copy the invite instead."
    );
  }
  async function prepareInviteShareMenu(): Promise<boolean> {
    if (blockCommunityDomainInviteUntilIdentityReady()) return false;
    if (inviteLink) return true;
    const trustedLink = await prepareTrustedInviteLink();
    return Boolean(trustedLink);
  }

  async function openWhatsAppInvite() {
    const trustedLink = await prepareTrustedInviteLink();
    if (!trustedLink) return;

    const opened = window.open(
      `https://wa.me/?text=${encodeURIComponent(
        joinInvitePreviewOnlyMessage(trustedLink)
      )}`,
      "_blank",
      "noopener,noreferrer"
    );
    if (!opened) {
      showNotice("error", "WhatsApp could not open. Copy the invite message instead.");
      return;
    }
    setFocusedAction(null);
    showNotice("success", "WhatsApp invite opened. Choose a group or contact there.");
  }

  async function openEmailInvite() {
    const trustedLink = await prepareTrustedInviteLink();
    if (!trustedLink) return;

    const subject = `Join ${communityName} on GSN`;
    showNotice("success", "Opening email invite now.");
    setFocusedAction(null);
    window.location.href = `mailto:?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(buildCompactInviteMessageForLink(trustedLink))}`;
  }

  async function openFacebookInvite() {
    const trustedLink = await prepareTrustedInviteLink();
    if (!trustedLink) return;

    const opened = window.open(
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
        trustedLink
      )}`,
      "_blank",
      "noopener,noreferrer"
    );
    if (!opened) {
      showNotice("error", "Facebook could not open. Copy the invite link instead.");
      return;
    }
    setFocusedAction(null);
    showNotice("success", "Facebook invite opened.");
  }

  function resetDraft() {
    const next = defaultDraft();
    clearSavedDraft();
    setDraft(next);
    setManualForm(defaultManualForm());
    setQuickRows(defaultQuickRows());
    showNotice("success", "First-circle draft cleared.");
  }

  function routeTarget(intent: CtaIntent, debugId: string): string {
    return resolveCtaTarget(intent, { communityId: selectedClanId, debugId }).to as string;
  }

  const routes = {
    dashboard: routeTarget("dashboard", "build-first-circle.route.dashboard"),
    community: routeTarget("communityHome", "build-first-circle.route.community"),
  };
  const quickRoleOptions = (
    communityDomainCircleMode
      ? COMMUNITY_DOMAIN_ROLE_OPTIONS
      : ["supplier", "buyer", "dealer", "trader", "service_provider"]
  ).filter((role) => (ROLE_OPTIONS as string[]).includes(role));
  const visibleRoleOptions = communityDomainCircleMode
    ? quickRoleOptions
    : ROLE_OPTIONS;
  const showLegacyFirstCirclePanels = false;

  if (loading) {
    return (
      <div
        style={{
          maxWidth: 1180,
          margin: "0 auto",
          paddingBottom: 40,
          display: "grid",
          gap: 18,
        }}
      >
        <PageTopNav
          sectionLabel="Focused task"
          title="First Circle"
          subtitle="Loading trusted people..."
          homeTo={routes.dashboard}
          homeLabel="Dashboard"
          backTo={routes.community}
          backLabel="Community Home"
        />

        <section style={pageCard()}>
          <div
            style={{
              color: "#DCEBFB",
              lineHeight: 1.8,
              display: "flex",
              alignItems: "center",
              gap: 10,
              fontWeight: 900,
            }}
          >
            <GsnLegacyIcon name="refresh" size={30} />
            <span>
              {slowLoad
                ? "This is taking longer than expected."
                : "Loading first-circle workspace..."}
            </span>
          </div>
          {slowLoad ? (
            <p
              style={{
                margin: "10px 0 0",
                color: "#C8D8EA",
                fontSize: 14,
                lineHeight: 1.65,
                maxWidth: 680,
              }}
            >
              Your saved first-circle draft stays on this phone. You can wait,
              open Community Home, or return to Dashboard and come back.
            </p>
          ) : null}
        </section>
      </div>
    );
  }

  return (
    <div
      style={{
        maxWidth: 1180,
        margin: "0 auto",
        paddingBottom: 40,
        display: "grid",
        gap: 18,
      }}
    >
      <section
        style={{
          ...pageCard(
            "radial-gradient(circle at 86% 24%, rgba(44,96,151,0.28) 0%, rgba(44,96,151,0.00) 30%), linear-gradient(135deg, #06101E 0%, #09233D 58%, #0B3A69 100%)"
          ),
          borderRadius: 22,
          padding: isCompact ? 24 : 34,
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1fr) 300px",
            gap: 18,
            alignItems: "center",
          }}
        >
          <div>
            <div style={{ ...sectionLabel(), color: "#3B82F6", fontSize: 13 }}>
              Focused task
            </div>
            <div
              style={{
                marginTop: 8,
                color: "#FFFFFF",
                fontWeight: 1000,
                fontSize: isCompact ? 42 : 56,
                lineHeight: 0.98,
              }}
            >
              {communityDomainCircleMode ? "Group Invite" : "First Circle"}
            </div>
            <div
              style={{
                marginTop: 12,
                color: "#C8D8EA",
                fontSize: isCompact ? 16 : 18,
                fontWeight: 800,
              }}
            >
              {communityDomainCircleMode
                ? "Move an existing group into GSN with one approved join link."
                : "Add people you already trust."}
            </div>
            <div
              style={{
                marginTop: 22,
                display: "grid",
                gridTemplateColumns: isCompact ? "1fr" : "repeat(2, minmax(0, 220px))",
                gap: 12,
              }}
            >
              <StableCtaLink
                to={routes.dashboard}
                stableHeight={52}
                debugId="build-first-circle.hero.dashboard"
                style={heroLinkStyle()}
              >
                {firstCircleIconText("home", "Dashboard", 20)}
              </StableCtaLink>
              <StableCtaLink
                to={routes.community}
                stableHeight={52}
                debugId="build-first-circle.hero.community"
                style={heroLinkStyle()}
              >
                {firstCircleIconText("community", "Community", 20)}
              </StableCtaLink>
            </div>
          </div>
          <div
            aria-hidden="true"
            style={{
              minHeight: isCompact ? 80 : 190,
              borderRadius: 28,
              border: "1px solid rgba(203,220,240,0.10)",
              opacity: 0.55,
              display: "grid",
              placeItems: "center",
              color: "rgba(203,220,240,0.32)",
              fontSize: 0,
              fontWeight: 1000,
              background:
                "radial-gradient(circle, rgba(203,220,240,0.14) 0%, rgba(203,220,240,0.04) 58%, rgba(203,220,240,0.00) 100%)",
            }}
          >
            <GsnLegacyIcon
              name="community"
              size={isCompact ? 78 : 132}
              style={{
                filter: "drop-shadow(0 22px 34px rgba(2,6,23,0.32))",
              }}
            />
          </div>
        </div>
      </section>

      {notice ? <div style={noticeCard(notice.tone)}>{notice.text}</div> : null}

      <section
        style={{
          ...pageCard(
            "linear-gradient(180deg, #06101E 0%, #08223C 48%, #0A3156 100%)"
          ),
          borderRadius: 22,
          padding: isCompact ? 18 : 32,
        }}
      >
        <div>
          <div
            style={{
              color: "#F8FBFF",
              fontWeight: 1000,
              fontSize: isCompact ? 34 : 42,
              lineHeight: 1.05,
            }}
          >
            {communityDomainCircleMode ? "Bring members in" : "Add trusted people"}
          </div>
          <div
            style={{
              marginTop: 10,
              color: "#C8D8EA",
              fontSize: isCompact ? 15 : 17,
              fontWeight: 750,
              lineHeight: 1.45,
            }}
          >
            {communityDomainCircleMode
              ? "Share one official link with the existing WhatsApp or member group."
              : "Start with family, buyers, suppliers, partners."}
          </div>

          <div
            style={{
              marginTop: 16,
              display: "grid",
              gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1fr) minmax(220px, 0.9fr)",
              gap: 12,
            }}
          >
            <span style={badge(true)}>{communityDomainIdentityBadge}</span>
            <span style={badge(false)}>GSN ID: {gmfnId || "Not issued yet"}</span>
          </div>
          {communityDomainCircleMode && !communityDomainIdentityReady ? (
            <div
              style={{
                marginTop: 10,
                ...helperText(),
                color: "#FFE8A3",
                fontSize: 13,
                fontWeight: 850,
              }}
            >
              Waiting for the registered Community Domain identity. Do not share
              this invite until the domain name is visible here.
            </div>
          ) : null}

          <div
            style={{
              marginTop: 18,
              display: "grid",
              gridTemplateColumns: "auto minmax(0, 1fr)",
              gap: 14,
              alignItems: "center",
            }}
          >
            <div style={{ color: "#E6EEF8", fontWeight: 950 }}>
              {communityDomainCircleMode ? "Invite link" : "People"} {readyCount}/{targetCount}
            </div>
            <div
              aria-label={`First circle progress ${progressPercent}%`}
              style={{
                height: 12,
                borderRadius: 999,
                background: "rgba(203,220,240,0.12)",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: `${Math.max(progressPercent, readyCount > 0 ? 8 : 0)}%`,
                  height: "100%",
                  borderRadius: 999,
                  background: "linear-gradient(90deg, #2563EB 0%, #F0C94B 100%)",
                }}
              />
            </div>
          </div>
        </div>

        <div style={{ marginTop: 18, display: "grid", gap: 12 }}>
          <div style={innerCard("#FFFFFF")}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "48px minmax(0, 1fr) auto",
                gap: 14,
                alignItems: "start",
              }}
            >
              {firstCircleStepIcon("briefcase", "1")}
              <div>
                <div style={{ color: "#FFFFFF", fontSize: 24, fontWeight: 1000 }}>
                  {communityDomainCircleMode ? "Choose group type" : "Pick your aim"}
                </div>
                <div style={{ marginTop: 6, ...helperText() }}>
                  {communityDomainCircleMode
                    ? "What kind of group is moving into GSN?"
                    : "What do you mostly do?"}
                </div>
                <select
                  value={safeStr(draft.memberRole)}
                  onChange={(event) => setRole(event.target.value)}
                  style={{
                    ...inputStyle(),
                    marginTop: 12,
                    minHeight: 54,
                    background: "rgba(8,22,38,0.72)",
                    color: "#E6EEF8",
                    border: "1px solid rgba(203,220,240,0.20)",
                  }}
                >
                  <option value="">Choose one</option>
                  {visibleRoleOptions.map((role) => (
                    <option key={role} value={role}>
                      {roleText(role)}
                    </option>
                  ))}
                </select>
                <div style={{ marginTop: 14, ...helperText(), fontSize: 13 }}>
                  {communityDomainCircleMode ? "Common group types" : "Suggested roles"}
                </div>
                <div
                  style={{
                    marginTop: 8,
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 8,
                  }}
                >
                  {quickRoleOptions.map((role) => {
                    const active = safeStr(draft.memberRole) === role;
                    return (
                      <StableButton
                        key={role}
                        kind={active ? "primary" : "secondary"}
                        onClick={() => setRole(role)}
                        stableHeight={52}
                        debugId={`build-first-circle.quick-role.${role}`}
                        style={{
                          borderRadius: 14,
                          minHeight: 44,
                          height: 44,
                          maxHeight: 44,
                          padding: "0 14px",
                          fontWeight: 950,
                          fontSize: 13,
                        }}
                      >
                        {firstCircleIconText(roleIconName(role), roleText(role), 18)}
                      </StableButton>
                    );
                  })}
                </div>
              </div>
              <GsnLegacyIcon
                name="chevronDown"
                size={24}
                style={{ opacity: 0.72 }}
              />
            </div>
          </div>

          <div style={innerCard("#FFFFFF")}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "48px minmax(0, 1fr) auto",
                gap: 14,
                alignItems: "start",
              }}
            >
              {firstCircleStepIcon("join-person-plus", "2")}
              <div>
                <div style={{ color: "#FFFFFF", fontSize: 24, fontWeight: 1000 }}>
                  {communityDomainCircleMode ? "Inviter name" : "Add 3 people"}
                </div>
                <div style={{ marginTop: 6, ...helperText() }}>
                  {communityDomainCircleMode
                    ? "Show who is sending this to the existing group."
                    : "Phone or email makes invites easy."}
                </div>
                {communityDomainCircleMode ? (
                  <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
                    <input
                      value={inviterName}
                      onChange={(event) => setInviterName(event.target.value)}
                      placeholder="Inviter name"
                      aria-label="Inviter name"
                      style={{
                        ...inputStyle(),
                        minHeight: 50,
                        background: "rgba(8,22,38,0.72)",
                        color: "#E6EEF8",
                        border: "1px solid rgba(203,220,240,0.20)",
                      }}
                    />
                    <div style={{ ...helperText(), fontSize: 13 }}>
                      WhatsApp and Share will carry this name with the join link.
                    </div>
                  </div>
                ) : (
                  <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
                    {quickRows.map((row, index) => (
                      <label
                        key={index}
                        style={{
                          display: "grid",
                          gridTemplateColumns: "minmax(0, 1fr) 34px",
                          gap: 8,
                          alignItems: "center",
                        }}
                      >
                        <input
                          value={row.value}
                          onChange={(event) => updateQuickRow(index, event.target.value)}
                          placeholder="Name, phone or email"
                          aria-label={`Trusted person ${index + 1}`}
                          style={{
                            ...inputStyle(),
                            minHeight: 50,
                            background: "rgba(8,22,38,0.72)",
                            color: "#E6EEF8",
                            border: "1px solid rgba(203,220,240,0.20)",
                          }}
                        />
                        <span
                          aria-hidden="true"
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 999,
                            display: "grid",
                            placeItems: "center",
                            background: "rgba(203,220,240,0.12)",
                            color: "#C8D8EA",
                            fontWeight: 1000,
                          }}
                        >
                          {index + 1}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
              <GsnLegacyIcon
                name="chevronDown"
                size={24}
                style={{ opacity: 0.72 }}
              />
            </div>
          </div>

          <div style={innerCard("#FFFFFF")}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "48px minmax(0, 1fr)",
                gap: 14,
                alignItems: "center",
              }}
            >
              {firstCircleStepIcon("check", "3", "green")}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1fr) auto auto",
                  gap: 12,
                  alignItems: "center",
                }}
              >
                <div>
                  <div style={{ color: "#FFFFFF", fontSize: 24, fontWeight: 1000 }}>
                    {communityDomainCircleMode ? "Approval path" : "Check people"}
                  </div>
                  <div style={{ marginTop: 6, ...helperText() }}>
                    {communityDomainCircleMode
                      ? "Members enter with their own GSN identity and wait for owner/admin approval."
                      : "Review your list before inviting."}
                  </div>
                </div>
                <span
                  style={{
                    ...badge(readyContacts.length > 0),
                    justifyContent: "center",
                  }}
                >
                  {communityDomainCircleMode
                    ? "Admin approval"
                    : `${readyContacts.length} contacts`}
                </span>
                <SecondaryButton
                  onClick={() => toggleSection("contacts")}
                  stableHeight={48}
                  debugId="build-first-circle.open-list"
                  style={{
                    ...compactButtonStyle(false),
                    minWidth: isCompact ? undefined : 132,
                  }}
                >
                  {firstCircleIconText(
                    collapsed.contacts ? "eye" : "lock",
                    collapsed.contacts ? "Open list" : "Close list",
                    18
                  )}
                </SecondaryButton>
              </div>
            </div>

            {!collapsed.contacts ? (
              <div style={{ marginTop: 14, display: "grid", gap: 10 }}>
                {draft.contacts.length === 0 ? (
                  <div style={{ ...helperText(), color: "#C8D8EA" }}>
                    No trusted person has been added yet.
                  </div>
                ) : (
                  draft.contacts.map((item) => (
                    <div
                      key={item.id}
                      style={{
                        borderRadius: 14,
                        border: "1px solid rgba(203,220,240,0.14)",
                        background: "rgba(8,22,38,0.56)",
                        padding: 12,
                        display: "grid",
                        gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1fr) auto",
                        gap: 10,
                        alignItems: "center",
                      }}
                    >
                      <div>
                        <div style={{ color: "#F8FBFF", fontWeight: 950 }}>
                          {safeStr(item.name || "Contact")}
                        </div>
                        <div style={{ marginTop: 6, ...helperText(), fontSize: 13 }}>
                          {[
                            relationshipText(item.relationship),
                            safeStr(item.phone || item.email),
                            contactInviteReady(item)
                              ? "Invite ready"
                              : "Needs phone or email",
                          ]
                            .filter(Boolean)
                            .join(" - ")}
                        </div>
                      </div>
                      <div
                        style={{
                          ...actionRow(isCompact),
                          minWidth: isCompact ? undefined : 220,
                        }}
                      >
                        <StableButton
                          kind={item.selected ? "primary" : "secondary"}
                          onClick={() => toggleSelected(item.id)}
                          stableHeight={48}
                          debugId={`build-first-circle.contact.${item.id}.toggle-selected`}
                          style={compactButtonStyle(item.selected)}
                        >
                          {firstCircleIconText(
                            item.selected ? "check" : "join-person-plus",
                            item.selected ? "Included" : "Include",
                            18
                          )}
                        </StableButton>
                        <SubtleButton
                          onClick={() => removeContact(item.id)}
                          stableHeight={48}
                          debugId={`build-first-circle.contact.${item.id}.remove`}
                          style={compactButtonStyle(false)}
                        >
                          {firstCircleIconText("lock", "Remove", 18)}
                        </SubtleButton>
                      </div>
                    </div>
                  ))
                )}
              </div>
            ) : null}
          </div>

          <div style={innerCard("#FFFFFF")}>
            <div style={inviteMessageGrid(isCompact)}>
              {!isCompact ? firstCircleStepIcon("document", "4", "violet") : null}
              <div>
                <div style={inviteMessageTitleRow(isCompact)}>
                  {isCompact ? firstCircleStepIcon("document", "4", "violet") : null}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ color: "#FFFFFF", fontSize: 24, fontWeight: 1000 }}>
                      Invite message
                    </div>
                    <div style={{ marginTop: 6, ...helperText() }}>
                      {communityDomainCircleMode
                        ? "Short copy for WhatsApp groups and share menus."
                        : "A ready message to invite your people."}
                    </div>
                  </div>
                </div>
                {communityDomainCircleMode ? (
                  <div
                    style={{
                      marginTop: 12,
                      display: "grid",
                      gap: 10,
                    }}
                  >
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: isCompact
                          ? "1fr"
                          : "minmax(0, 1fr) auto auto",
                        gap: 10,
                        alignItems: "center",
                      }}
                    >
                      <div>
                        <div style={sectionLabel()}>Domain invite template</div>
                        <div style={{ marginTop: 4, ...helperText(), fontSize: 13 }}>
                          {communityName} uses the {inviteMessagePreset.label} for{" "}
                          {inviteMessagePreset.audience}.
                        </div>
                      </div>
                      <PrimaryButton
                        onClick={() => {
                          void saveCommunityDomainInviteMessage();
                        }}
                        disabled={!inviteMessageDirty || inviteTemplateSaving}
                        busy={inviteTemplateSaving}
                        busyLabel="Saving..."
                        stableHeight={44}
                        debugId="build-first-circle.save-programme-message"
                        style={{
                          ...compactButtonStyle(true),
                          minHeight: 44,
                          height: 44,
                          maxHeight: 44,
                        }}
                      >
                        {firstCircleIconText("check", "Save message", 18)}
                      </PrimaryButton>
                      <SubtleButton
                        onClick={() => {
                          try {
                            window.localStorage.removeItem(inviteMessageStorageKey);
                          } catch {
                            // Storage can fail in private browsing; resetting state still helps.
                          }
                          setInviteMessageEdited(false);
                          setCustomInviteMessage(defaultCommunityDomainInviteMessage);
                          setSavedInviteMessage(defaultCommunityDomainInviteMessage);
                          showNotice("success", "Invite message reset to the selected programme.");
                        }}
                        stableHeight={44}
                        debugId="build-first-circle.reset-programme-message"
                        style={{
                          ...compactButtonStyle(false),
                          minHeight: 44,
                          height: 44,
                          maxHeight: 44,
                        }}
                      >
                        {firstCircleIconText("refresh", "Use template", 18)}
                      </SubtleButton>
                    </div>
                    <label style={{ display: "grid", gap: 8 }}>
                      <span style={sectionLabel()}>Editable invite text</span>
                      <textarea
                        value={
                          inviteMessageEdited
                            ? customInviteMessage
                            : defaultCommunityDomainInviteMessage
                        }
                        onChange={(event) => {
                          setInviteMessageEdited(true);
                          setCustomInviteMessage(event.target.value);
                        }}
                        aria-label="Editable invite text"
                        style={{
                          ...textAreaStyle(),
                          minHeight: isCompact ? 150 : 132,
                          resize: "none",
                          background: "rgba(8,22,38,0.72)",
                          color: "#E6EEF8",
                          border: "1px solid rgba(203,220,240,0.20)",
                          fontSize: 16,
                        }}
                      />
                    </label>
                    <div style={{ ...helperText(), fontSize: 13 }}>
                      Copy, WhatsApp, and Share use this domain-branded text. GSN
                      keeps identity, approval, and no-bulk-import lines on the final
                      invite. {communityDomainInviteTemplateId
                        ? inviteTemplateLoadedFromDomain
                          ? "Saved wording is read from the Community Domain record."
                          : "If a saved domain message exists, GSN will load it here."
                        : "No domain ID is available yet, so saving is device-only."}
                    </div>
                    <div
                      style={{
                        borderRadius: 14,
                        border: "1px solid rgba(203,220,240,0.18)",
                        background: "rgba(8,22,38,0.62)",
                        padding: 12,
                        display: "grid",
                        gap: 8,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          gap: 10,
                          alignItems: "center",
                          flexWrap: "wrap",
                        }}
                      >
                        <span style={sectionLabel()}>Live message preview</span>
                        <span
                          style={{
                            ...badge(!inviteMessageDirty),
                            minHeight: 26,
                            padding: "4px 9px",
                            fontSize: 11,
                          }}
                        >
                          {inviteMessageDirty ? "Unsaved edit" : "Saved"}
                        </span>
                      </div>
                      <pre
                        aria-label="Live outgoing invite message preview"
                        style={{
                          margin: 0,
                          whiteSpace: "pre-wrap",
                          overflowWrap: "anywhere",
                          fontFamily: "inherit",
                          color: "#E6EEF8",
                          fontSize: 13,
                          lineHeight: 1.55,
                        }}
                      >
                        {communityDomainInviteMessage}
                      </pre>
                    </div>
                  </div>
                ) : null}
                <GsnSnapshotPaperCard
                  paperText={
                    communityDomainCircleMode
                      ? joinInviteMessage
                      : readyContacts.length > 0
                        ? inviteBundle
                        : joinInviteMessage
                  }
                  compact={isCompact}
                  icon="community"
                  maxBodyLines={communityDomainCircleMode && isCompact ? 3 : isCompact ? 5 : 8}
                  previewMode={communityDomainCircleMode && isCompact ? "compact" : "full"}
                  style={{
                    marginTop: 12,
                    width: "100%",
                    maxWidth: "100%",
                    boxSizing: "border-box",
                  }}
                />
                <div style={{ ...actionRow(isCompact), marginTop: 14 }}>
                  <SecondaryButton
                    onClick={() => {
                      void copyInviteBundle();
                    }}
                    disabled={communityDomainInviteActionsDisabled}
                    stableHeight={48}
                    debugId="build-first-circle.copy-invite"
                    style={compactButtonStyle(false)}
                  >
                    {firstCircleIconText("copy", "Copy invite", 18)}
                  </SecondaryButton>
                  <PrimaryButton
                    onClick={openWhatsAppInvite}
                    disabled={communityDomainInviteActionsDisabled}
                    stableHeight={48}
                    debugId="build-first-circle.share-whatsapp"
                    style={{
                      ...compactButtonStyle(true),
                      background: "#15803D",
                      border: "1px solid rgba(187,247,208,0.22)",
                    }}
                  >
                    {firstCircleIconText("phone", "WhatsApp", 18)}
                  </PrimaryButton>
                  <SocialTagShareButton
                    target={{
                      title: `Join ${communityName} on GSN`,
                      message: buildCompactInviteMessageForLink(inviteLink),
                      socialMessage: `Join ${communityName} on GSN. Open the invite link and request access.`,
                      url: inviteLink,
                    }}
                    disabled={communityDomainInviteActionsDisabled}
                    buttonLabel="Share"
                    stableHeight={48}
                    debugId="build-first-circle.tag-invite"
                    style={compactButtonStyle(false)}
                    onBeforeOpen={prepareInviteShareMenu}
                    onResult={showNotice}
                  />
                </div>
              </div>
              {!isCompact ? (
                <GsnLegacyIcon
                  name="chevronDown"
                  size={24}
                  style={{ opacity: 0.72 }}
                />
              ) : null}
            </div>
          </div>
        </div>

        <div
          style={{
            marginTop: 16,
            borderRadius: 18,
            border: "1px solid rgba(203,220,240,0.12)",
            background: "rgba(20,48,78,0.68)",
            padding: isCompact ? 14 : 18,
            color: "#DCEBFB",
            fontWeight: 900,
            textAlign: "center",
          }}
        >
          {communityDomainCircleMode
            ? "No bulk import: every member still enters with their own GSN identity."
            : "Trust is our network. Your circle builds the future."}
        </div>
      </section>

      {showLegacyFirstCirclePanels ? (
      <>
      <section
        style={pageCard("linear-gradient(180deg, #08111F 0%, #0B1F33 52%, #102A43 100%)")}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1.1fr) 320px",
            gap: 16,
            alignItems: "start",
          }}
        >
          <div>
            <div style={sectionLabel()}>Aim</div>

            <div
              style={{
                marginTop: 10,
                color: "#F8FBFF",
                fontWeight: 900,
                fontSize: isCompact ? 28 : 34,
                lineHeight: 1.1,
              }}
            >
              Add trusted people
            </div>

            <div style={{ marginTop: 12, ...helperText(), color: "#D7E3F1", maxWidth: 860 }}>
              Start with people you can call today: family, buyers, sellers,
              suppliers, savings partners, or community officers.
            </div>

            <div
              style={{
                marginTop: 14,
                display: "flex",
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              <span style={badge(true)}>{communityDomainIdentityBadge}</span>
              <span style={badge(false)}>
                Role: {roleText(draft.memberRole)}
              </span>
              <span style={badge(false)}>GSN ID: {gmfnId || "Not issued yet"}</span>
            </div>
          </div>

          <div style={softCard("#FFFFFF")}>
            <div style={sectionLabel()}>Do this now</div>

            <div
              style={{
                marginTop: 10,
                color: "#F8FBFF",
                fontWeight: 900,
                fontSize: 20,
                lineHeight: 1.25,
              }}
            >
              {activeStepTitle}
            </div>

            <div style={{ marginTop: 10, ...helperText() }}>
              {activeStepText}
            </div>

            <div
              style={{
                marginTop: 14,
                height: 10,
                borderRadius: 999,
                background: "rgba(11,31,51,0.08)",
                overflow: "hidden",
              }}
              aria-label={`First circle progress ${progressPercent}%`}
            >
              <div
                style={{
                  width: `${progressPercent}%`,
                  height: "100%",
                  borderRadius: 999,
                  background:
                    "linear-gradient(90deg, #0B63D1 0%, #F0C94B 100%)",
                }}
              />
            </div>

            <div
              style={{
                marginTop: 12,
                display: "flex",
                gap: 8,
                flexWrap: "wrap",
                alignItems: "center",
              }}
            >
              <span style={badge(hasRole)}>Aim</span>
              <span style={badge(readyCount > 0)}>
                People {readyCount}/{targetCount}
              </span>
              <PrimaryButton
                onClick={openInviteFocus}
                disabled={inviteLoading}
                busy={inviteLoading}
                busyLabel="Preparing..."
                stableHeight={48}
                debugId="build-first-circle.focus-invite"
                style={compactButtonStyle(true)}
              >
                {firstCircleIconText("join-person-plus", "Invite", 18)}
              </PrimaryButton>
            </div>
          </div>
        </div>
      </section>

      {isInviteFocused ? (
      <section style={pageCard()}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1fr) auto",
            gap: 14,
            alignItems: "center",
          }}
        >
          <div>
            <div style={sectionLabel()}>Invite first</div>
            <div
              style={{
                marginTop: 8,
                color: "#F8FBFF",
                fontSize: 22,
                fontWeight: 900,
                lineHeight: 1.18,
              }}
            >
              Pick people from the handles you already use
            </div>
            <div style={{ marginTop: 8, ...helperText() }}>
              Use contacts, WhatsApp, email, Facebook, share, or copy. Then add
              the real people you want in your first circle.
            </div>
          </div>

          <div
            style={{
              display: "flex",
              gap: 10,
              flexWrap: "wrap",
              justifyContent: isCompact ? "flex-start" : "flex-end",
            }}
          >
            <span style={badge(Boolean(inviteLink))}>
              {inviteLoading
                ? "Invite loading"
                : inviteLink
                  ? "Invite link ready"
                  : "Invite link not ready"}
            </span>
            <SubtleButton
              onClick={closeFocusedAction}
              stableHeight={52}
              debugId="build-first-circle.close-invite-focus"
              style={collapseToggle()}
            >
              {firstCircleIconText("lock", "Close", 18)}
            </SubtleButton>
          </div>
        </div>

        <div
          style={{
            marginTop: 14,
            display: "grid",
            gridTemplateColumns: isCompact
              ? "1fr"
              : "minmax(0, 0.95fr) minmax(0, 1.05fr)",
            gap: 12,
            alignItems: "start",
          }}
        >
          <div style={innerCard("#FCFEFF")}>
            <div style={sectionLabel()}>Why GSN asks</div>
            <div style={{ marginTop: 8, ...helperText() }}>
              Every invite becomes part of the community trust record. GSN keeps
              a short note on how you know the person so outsiders can see that
              access came through a real relationship, not a random link.
            </div>
          </div>

          <div style={innerCard("#FCFEFF")}>
            <div style={sectionLabel()}>Relationship evidence</div>

            <div
              style={{
                marginTop: 12,
                display: "grid",
                gridTemplateColumns: isCompact ? "1fr" : "1fr 1fr",
                gap: 10,
              }}
            >
              <div>
                <div style={sectionLabel()}>Known from</div>
                <select
                  value={safeStr(inviteEvidence.relationshipType)}
                  onChange={(e) =>
                    setInviteEvidence((prev) => ({
                      ...prev,
                      relationshipType: e.target.value,
                    }))
                  }
                  style={{ ...inputStyle(), marginTop: 8 }}
                >
                  <option value="">Choose one</option>
                  {INVITE_RELATIONSHIP_SOURCE_OPTIONS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div style={sectionLabel()}>Known duration</div>
                <select
                  value={inviteEvidence.knownDuration}
                  onChange={(e) =>
                    setInviteEvidence((prev) => ({
                      ...prev,
                      knownDuration: e.target.value,
                    }))
                  }
                  style={{ ...inputStyle(), marginTop: 8 }}
                >
                  <option value="">Choose duration</option>
                  {KNOWN_DURATION_OPTIONS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ marginTop: 10 }}>
              <div style={sectionLabel()}>Confidence</div>
              <select
                value={inviteEvidence.confidenceLevel}
                onChange={(e) =>
                  setInviteEvidence((prev) => ({
                    ...prev,
                    confidenceLevel: e.target.value,
                  }))
                }
                style={{ ...inputStyle(), marginTop: 8 }}
              >
                {CONFIDENCE_OPTIONS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ marginTop: 10 }}>
              <div style={sectionLabel()}>Short note</div>
              <textarea
                value={inviteEvidence.relationshipContext}
                onChange={(e) =>
                  setInviteEvidence((prev) => ({
                    ...prev,
                    relationshipContext: e.target.value,
                  }))
                }
                placeholder="Example: We trade weekly in the same market, or our families know each other."
                style={{ ...textAreaStyle(), minHeight: 82, marginTop: 8 }}
              />
            </div>
          </div>
        </div>

        <div style={shareGrid(isCompact)}>
          <PrimaryButton
            onClick={() => {
              void addFromPhoneContacts();
            }}
            disabled={pickingContacts}
            busy={pickingContacts}
            busyLabel="Opening..."
            stableHeight={48}
            debugId="build-first-circle.quick.phone-contacts"
            style={compactButtonStyle(true)}
          >
            {firstCircleIconText("phone", "Phone book", 18)}
          </PrimaryButton>
          <SecondaryButton
            onClick={() => {
              void openWhatsAppInvite();
            }}
            disabled={communityDomainInviteActionsDisabled}
            stableHeight={48}
            debugId="build-first-circle.quick.whatsapp"
            style={compactButtonStyle(false)}
          >
            {firstCircleIconText("phone", "WhatsApp", 18)}
          </SecondaryButton>
          <SecondaryButton
            onClick={() => {
              void openEmailInvite();
            }}
            disabled={communityDomainInviteActionsDisabled}
            stableHeight={48}
            debugId="build-first-circle.quick.email"
            style={compactButtonStyle(false)}
          >
            {firstCircleIconText("document", "Email", 18)}
          </SecondaryButton>
          <SecondaryButton
            onClick={() => {
              void openFacebookInvite();
            }}
            disabled={communityDomainInviteActionsDisabled}
            stableHeight={48}
            debugId="build-first-circle.quick.facebook"
            style={compactButtonStyle(false)}
          >
            {firstCircleIconText("globe", "Facebook", 18)}
          </SecondaryButton>
          <SecondaryButton
            onClick={() => {
              void shareJoinInvite();
            }}
            disabled={communityDomainInviteActionsDisabled}
            stableHeight={48}
            debugId="build-first-circle.quick.share"
            style={compactButtonStyle(false)}
          >
            {firstCircleIconText("navigation", "Share", 18)}
          </SecondaryButton>
          <SecondaryButton
            onClick={() => {
              void copyJoinInvite();
            }}
            disabled={communityDomainInviteActionsDisabled}
            stableHeight={48}
            debugId="build-first-circle.quick.copy"
            style={compactButtonStyle(false)}
          >
            {firstCircleIconText("copy", "Copy", 18)}
          </SecondaryButton>
        </div>
          <div style={{ ...innerCard("#FCFEFF"), marginTop: 14 }}>
            <div style={sectionLabel()}>Optional voice introduction</div>
            <div style={{ marginTop: 8, ...helperText() }}>
              Record a short introduction to send with the invite. GSN keeps it
              on this device until you choose to share it; it is not uploaded to
              GSN or treated as proof of identity.
            </div>
            <div style={{ marginTop: 12 }}>
              <VoiceNoteRecorder
                value={voiceIntroduction}
                onChange={setVoiceIntroduction}
                onRecordingChange={setVoiceIntroductionRecording}
                maxSeconds={30}
                disabled={communityDomainInviteActionsDisabled}
                debugPrefix="build-first-circle.voice-introduction"
                compact
                startLabel="Record voice introduction"
              />
            </div>
            <SecondaryButton
              onClick={() => {
                void shareVoiceIntroduction();
              }}
              disabled={
                communityDomainInviteActionsDisabled ||
                !voiceIntroduction ||
                voiceIntroductionRecording
              }
              stableHeight={48}
              debugId="build-first-circle.share-voice-introduction"
              style={{ ...compactButtonStyle(false), marginTop: 10 }}
            >
              {firstCircleIconText("navigation", "Share invite + voice", 18)}
            </SecondaryButton>
          </div>
      </section>
      ) : null}

      {!isInviteFocused ? (
      <>
      <section style={pageCard()}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <div>
            <div style={sectionLabel()}>Aim</div>
            <div style={{ marginTop: 8, ...helperText() }}>
              Pick the closest one. You can change it later.
            </div>
          </div>
        </div>

        <div style={{ marginTop: 14, display: "grid", gap: 12 }}>
          {isCompact ? (
            <div>
              <div style={sectionLabel()}>Role</div>
              <select
                value={safeStr(draft.memberRole)}
                onChange={(event) => setRole(event.target.value)}
                style={{ ...inputStyle(), marginTop: 8, minHeight: 52 }}
              >
                <option value="">Choose one</option>
                {ROLE_OPTIONS.map((role) => (
                  <option key={role} value={role}>
                    {roleText(role)}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div
              style={{
                display: "flex",
                gap: 10,
                flexWrap: "wrap",
              }}
            >
              {ROLE_OPTIONS.map((role) => {
                const active = safeStr(draft.memberRole) === role;

                return (
                  <StableButton
                    key={role}
                    kind={active ? "primary" : "secondary"}
                    onClick={() => {
                      setRole(role);
                    }}
                    stableHeight={48}
                    debugId={`build-first-circle.role.${role}`}
                    style={compactButtonStyle(active)}
                  >
                    {firstCircleIconText(roleIconName(role), roleText(role), 18)}
                  </StableButton>
                );
              })}
            </div>
          )}

          <div style={innerCard("#F8FBFF")}>
            <div style={sectionLabel()}>Suggested people</div>

            <div
              style={{
                marginTop: 10,
                display: "flex",
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              {roleHints.length > 0 ? (
                roleHints.slice(0, 5).map((item) => (
                  <span key={item} style={badge(false)}>
                    {relationshipText(item)}
                  </span>
                ))
              ) : (
                <span style={badge(false)}>Choose a role first</span>
              )}
            </div>
          </div>
        </div>
      </section>

      <section style={pageCard()}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <div>
            <div style={sectionLabel()}>People</div>
            <div style={{ marginTop: 8, ...helperText() }}>
              Add three real people. Phone or email makes each invite ready.
            </div>
          </div>
        </div>

        {hasRole ? (
          <div
            style={{
              marginTop: 16,
              display: "grid",
              gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1.02fr) 320px",
              gap: 16,
              alignItems: "start",
            }}
          >
            <div style={innerCard("#FCFEFF")}>
              <div style={sectionLabel()}>Add manually</div>

              <div style={{ marginTop: 14, display: "grid", gap: 12 }}>
                <div>
                  <div style={sectionLabel()}>Name</div>
                  <input
                    value={manualForm.name}
                    onChange={(e) =>
                      setManualForm((prev) => ({ ...prev, name: e.target.value }))
                    }
                    placeholder="Person's name"
                    style={{ ...inputStyle(), marginTop: 8 }}
                  />
                </div>

                <div>
                  <div style={sectionLabel()}>Relationship</div>
                  <select
                    value={manualForm.relationship}
                    onChange={(e) =>
                      setManualForm((prev) => ({
                        ...prev,
                        relationship: e.target.value,
                      }))
                    }
                    style={{ ...inputStyle(), marginTop: 8 }}
                  >
                    <option value="">Choose relationship</option>
                    {Array.from(new Set([...roleHints, ...COMMON_RELATIONSHIPS])).map(
                      (item) => (
                        <option key={item} value={item}>
                          {relationshipText(item)}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: isCompact ? "1fr" : "1fr 1fr",
                    gap: 12,
                  }}
                >
                  <div>
                    <div style={sectionLabel()}>Phone</div>
                    <input
                      value={manualForm.phone}
                      onChange={(e) =>
                        setManualForm((prev) => ({ ...prev, phone: e.target.value }))
                      }
                      placeholder="Phone number"
                      style={{ ...inputStyle(), marginTop: 8 }}
                    />
                  </div>

                  <div>
                    <div style={sectionLabel()}>Email</div>
                    <input
                      value={manualForm.email}
                      onChange={(e) =>
                        setManualForm((prev) => ({ ...prev, email: e.target.value }))
                      }
                      placeholder="Email address"
                      style={{ ...inputStyle(), marginTop: 8 }}
                    />
                  </div>
                </div>

                <div>
                  <div style={sectionLabel()}>Note</div>
                  <textarea
                    value={manualForm.note}
                    onChange={(e) =>
                      setManualForm((prev) => ({ ...prev, note: e.target.value }))
                    }
                    placeholder="Why this person matters..."
                    style={{ ...textAreaStyle(), marginTop: 8 }}
                  />
                </div>

                <label
                  style={{
                    display: "flex",
                    gap: 10,
                    alignItems: "flex-start",
                    color: "#E6EEF8",
                    fontSize: 14,
                    lineHeight: 1.6,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={manualForm.selected}
                    onChange={(e) =>
                      setManualForm((prev) => ({
                        ...prev,
                        selected: e.target.checked,
                      }))
                    }
                  />
                  <span>Select this person for the first circle</span>
                </label>

                <div style={actionRow(isCompact)}>
                  <PrimaryButton
                    onClick={() => {
                      addManualContact();
                    }}
                    stableHeight={48}
                    debugId="build-first-circle.add-person"
                    style={compactButtonStyle(true)}
                  >
                    {firstCircleIconText("join-person-plus", "Add person", 18)}
                  </PrimaryButton>

                  <SecondaryButton
                    onClick={() => {
                      setManualForm(defaultManualForm());
                    }}
                    stableHeight={48}
                    debugId="build-first-circle.clear-form"
                    style={compactButtonStyle(false)}
                  >
                    {firstCircleIconText("refresh", "Clear", 18)}
                  </SecondaryButton>
                </div>
              </div>
            </div>

            <div style={softCard("#FFFFFF")}>
              <div style={sectionLabel()}>Choose from phone contacts</div>

              <div style={{ marginTop: 10, ...helperText() }}>
                If your phone browser allows it, choose contacts directly.
              </div>

              <div style={{ marginTop: 14 }}>
                <SecondaryButton
                  onClick={() => {
                    void addFromPhoneContacts();
                  }}
                  disabled={pickingContacts}
                  busy={pickingContacts}
                  busyLabel="Opening..."
                  stableHeight={48}
                  debugId="build-first-circle.choose-phone-contacts"
                  style={compactButtonStyle(false)}
                >
                  {firstCircleIconText("phone", "Phone contacts", 18)}
                </SecondaryButton>
              </div>

              <div style={{ marginTop: 14, ...helperText(), fontSize: 13 }}>
                If this does not open, use manual add.
              </div>
            </div>
          </div>
        ) : (
          <div style={{ marginTop: 16, ...innerCard("#F8FBFF") }}>
            <div
              style={{
                color: "#F8FBFF",
                fontWeight: 900,
                fontSize: 16,
                lineHeight: 1.35,
              }}
            >
              Choose Step 1 first.
            </div>
            <div style={{ marginTop: 8, ...helperText() }}>
              Once you choose what you mostly do, GSN will suggest the right
              kinds of trusted people to add here.
            </div>
          </div>
        )}
      </section>

      <section style={pageCard()}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <div>
            <div style={sectionLabel()}>Check people</div>
            <div style={{ marginTop: 8, ...helperText() }}>
              Review your people. Keep only names you truly know.
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <span style={badge(false)}>{draft.contacts.length} contacts</span>
            <SubtleButton
              onClick={() => {
                toggleSection("contacts");
              }}
              stableHeight={52}
              debugId="build-first-circle.toggle-contacts"
              style={collapseToggle()}
            >
              {firstCircleIconText(
                collapsed.contacts ? "eye" : "lock",
                collapsed.contacts ? "Open" : "Hide",
                18
              )}
            </SubtleButton>
          </div>
        </div>

        {!collapsed.contacts ? (
          <div style={{ marginTop: 16, display: "grid", gap: 10 }}>
            {draft.contacts.length === 0 ? (
              <div style={{ color: "#64748B", lineHeight: 1.8 }}>
                No trusted person has been added yet.
              </div>
            ) : (
              draft.contacts.map((item) => (
                <div key={item.id} style={innerCard("#FCFEFF")}>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: isCompact
                        ? "1fr"
                        : "minmax(0, 1.12fr) minmax(0, 0.88fr) auto",
                      gap: 12,
                      alignItems: "center",
                    }}
                  >
                    <div>
                      <div
                        style={{
                          color: "#F8FBFF",
                          fontSize: 17,
                          fontWeight: 900,
                          lineHeight: 1.35,
                        }}
                      >
                        {safeStr(item.name || "Contact")}
                      </div>

                      <div style={{ marginTop: 8, display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <span style={badge(item.selected)}>
                          {item.selected ? "In first circle" : "Saved only"}
                        </span>
                        <span style={badge(false)}>{relationshipText(item.relationship)}</span>
                        <span style={badge(false)}>
                          {contactInviteReady(item) ? "Invite ready" : "Needs phone or email"}
                        </span>
                        {safeStr(item.source) ? (
                          <span style={badge(false)}>
                            {item.source === "device" ? "From phone" : "Manual"}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div style={{ ...helperText(), fontSize: 13 }}>
                      {[
                        safeStr(item.phone) ? `Phone: ${safeStr(item.phone)}` : "",
                        safeStr(item.email) ? `Email: ${safeStr(item.email)}` : "",
                        safeStr(item.note) || "",
                      ]
                        .filter(Boolean)
                        .join(" - ") || "No extra note yet"}
                    </div>

                    <div style={actionRow(true)}>
                      <StableButton
                        kind={item.selected ? "primary" : "secondary"}
                        onClick={() => {
                          toggleSelected(item.id);
                        }}
                        stableHeight={48}
                        debugId={`build-first-circle.contact.${item.id}.toggle-selected`}
                        style={compactButtonStyle(item.selected)}
                      >
                        {firstCircleIconText(
                          item.selected ? "check" : "join-person-plus",
                          item.selected ? "Included" : "Include",
                          18
                        )}
                      </StableButton>

                      <SubtleButton
                        onClick={() => {
                          removeContact(item.id);
                        }}
                        stableHeight={48}
                        debugId={`build-first-circle.contact.${item.id}.remove`}
                        style={compactButtonStyle(false)}
                      >
                        {firstCircleIconText("lock", "Remove", 18)}
                      </SubtleButton>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : null}
      </section>

      <section style={pageCard()}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <div>
            <div style={sectionLabel()}>Invite message</div>
            <div style={{ marginTop: 8, ...helperText() }}>
              Copy the invite message when ready.
            </div>
          </div>

          <SubtleButton
            onClick={() => {
              toggleSection("invite");
            }}
            stableHeight={52}
            debugId="build-first-circle.toggle-invite"
            style={collapseToggle()}
            >
            {firstCircleIconText(
              collapsed.invite ? "eye" : "lock",
              collapsed.invite ? "Open" : "Hide",
              18
            )}
          </SubtleButton>
        </div>

        {!collapsed.invite ? (
          <div
            style={{
              marginTop: 16,
              display: "grid",
              gridTemplateColumns: isCompact ? "1fr" : "minmax(0, 1.05fr) 320px",
              gap: 16,
              alignItems: "start",
            }}
          >
            <div style={innerCard("#FCFEFF")}>
              <div style={sectionLabel()}>Message preview</div>

              <GsnSnapshotPaperCard
                paperText={inviteBundle || joinInviteMessage}
                compact={isCompact}
                icon="community"
                maxBodyLines={isCompact ? 5 : 8}
                style={{ marginTop: 12 }}
              />
            </div>

            <div style={softCard("#FFFFFF")}>
              <div style={sectionLabel()}>Message status</div>

              <div style={{ marginTop: 10, display: "grid", gap: 10 }}>
                <div style={statTile()}>
                  <div style={sectionLabel()}>Ready contacts</div>
                  <div
                    style={{
                      marginTop: 8,
                      color: "#0B63D1",
                      fontSize: 24,
                      fontWeight: 900,
                    }}
                  >
                    {readyContacts.length}
                  </div>
                </div>

                  <div style={actionRow(true)}>
                    <PrimaryButton
                      onClick={() => {
                        void copyInviteBundle();
                      }}
                      disabled={communityDomainInviteActionsDisabled}
                      stableHeight={48}
                      debugId="build-first-circle.copy-invite-bundle"
                      style={compactButtonStyle(true)}
                  >
                    {firstCircleIconText("copy", "Copy message", 18)}
                  </PrimaryButton>

                  <SecondaryButton
                    onClick={() => {
                      resetDraft();
                    }}
                    stableHeight={48}
                    debugId="build-first-circle.reset"
                    style={compactButtonStyle(false)}
                  >
                    {firstCircleIconText("refresh", "Reset", 18)}
                  </SecondaryButton>
                </div>

                <div style={{ ...helperText(), fontSize: 13 }}>
                  Copy only when the list is real and ready.
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </section>
      </>
      ) : null}
      </>
      ) : null}
    </div>
  );
}

function defaultQuickRows(): QuickPersonRow[] {
  return [{ value: "" }, { value: "" }, { value: "" }];
}

function quickPersonContact(
  value: string,
  index: number,
  relationship: string
): FirstCircleContact | null {
  const raw = safeStr(value);
  if (!raw) return null;

  const parts = raw
    .split(",")
    .map((part) => safeStr(part))
    .filter(Boolean);
  const name = parts[0] || raw;
  const contactDetail = parts.slice(1).join(" ");
  const email = contactDetail.includes("@") ? contactDetail : "";
  const phone = email ? "" : contactDetail;

  return {
    id: `quick-person-${index + 1}`,
    name,
    relationship: relationship || "trusted",
    phone: phone || undefined,
    email: email || undefined,
    selected: true,
    source: "quick",
  };
}
