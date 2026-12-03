import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { navigateWithOrigin } from "../lib/nav";
import PageTopNav from "../components/PageTopNav";
import {
  PrimaryButton,
  SecondaryButton,
  StableButton,
  StableCtaLink,
  SubtleButton,
} from "../components/StableButton";
import { GsnLegacyIcon, type GsnIconName } from "../components/GsnLegacyIcon";
import { refreshGsnAppBadge } from "../lib/appBadge";
import {
  acceptOpportunityRelayOffer,
  declineOpportunityRelayOffer,
  getMyNotifications,
  getMySettings,
  getSelectedClanId,
  markAllNotificationsRead,
  markNotificationRead,
} from "../lib/api";
import {
  ACTION_TARGETS as NOTIFICATION_TARGETS,
  normalizeActionTargetPath,
  splitActionTargetSuffix as splitPathSuffix,
} from "../lib/actionTargetRoutes";
import { resolveCtaTarget, type CtaIntent } from "../lib/ctaTargets";
import {
  buildGuidanceSnapshot,
  type GuidanceInboxBucketKey,
  type GuidanceNotice,
  type GuidanceSnapshot,
} from "../lib/guidance";
import type { ActionResponse } from "../lib/actionResponseProtocol";

type RelayNoticeFields = {
  relayOfferId?: number;
  relayStatus?: string;
  relayCategory?: string;
  relayArea?: string;
  relayExpiresAt?: string;
};

type ActionableNotice = GuidanceNotice & RelayNoticeFields;

type RawNotificationRow = RelayNoticeFields & {
  id: string;
  kind: string;
  kindLabel: string;
  title: string;
  detail: string;
  ctaLabel: string;
  ctaTo: string;
  unread: boolean;
  createdAt: string;
};

type SettingsState = {
  notificationsMode: "summary" | "detailed";
  unreadFirst: boolean;
  openActionsDirectly: boolean;
};

type CollapseState = {
  focus: boolean;
  buckets: boolean;
  rawFeed: boolean;
  reading: boolean;
};

const DEFAULT_SETTINGS: SettingsState = {
  notificationsMode: "summary",
  unreadFirst: true,
  openActionsDirectly: true,
};

const NOTIFICATIONS_UI_STORAGE_KEY = "gmfn.notifications.ui.v3";

const BUCKET_ORDER: GuidanceInboxBucketKey[] = [
  "actNow",
  "dueSoon",
  "watchAndWait",
  "generalUpdates",
];

function notificationIconText(
  name: GsnIconName,
  label: React.ReactNode,
  size = 22
) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        minWidth: 0,
        maxWidth: "100%",
      }}
    >
      <GsnLegacyIcon name={name} size={size} />
      <span style={{ minWidth: 0 }}>{label}</span>
    </span>
  );
}

function notificationIconTile(
  name: GsnIconName,
  size = 56,
  bg = "rgba(219,234,254,0.12)",
  radius: number | string = 18
) {
  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        display: "grid",
        placeItems: "center",
        background: bg,
        overflow: "hidden",
      }}
    >
      <GsnLegacyIcon name={name} size={Math.max(28, Math.round(size * 0.78))} />
    </span>
  );
}

function bucketIconName(bucket: GuidanceInboxBucketKey): GsnIconName {
  if (bucket === "actNow") return "alert";
  if (bucket === "dueSoon") return "calendar";
  if (bucket === "watchAndWait") return "eye";
  return "document";
}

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
    border: "1px solid rgba(17,42,68,0.10)",
    background: bg,
    padding: 18,
    boxShadow:
      "0 16px 36px rgba(11,31,51,0.10), inset 0 1px 0 rgba(255,255,255,0.94)",
    overflow: "hidden",
  };
}

function softCard(bg = "#F8FBFF"): React.CSSProperties {
  return {
    borderRadius: 18,
    border: "1px solid rgba(17,42,68,0.10)",
    background: bg,
    padding: 14,
    boxShadow:
      "0 10px 24px rgba(11,31,51,0.07), inset 0 1px 0 rgba(255,255,255,0.90)",
  };
}

function innerCard(bg = "#FFFFFF"): React.CSSProperties {
  return {
    borderRadius: 16,
    border: "1px solid rgba(17,42,68,0.10)",
    background: bg,
    padding: 14,
    boxShadow:
      "0 10px 22px rgba(11,31,51,0.06), inset 0 1px 0 rgba(255,255,255,0.92)",
  };
}

function sectionLabel(): React.CSSProperties {
  return {
    fontSize: 12,
    color: "#50647C",
    fontWeight: 900,
    letterSpacing: 1.7,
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
    border: primary
      ? "1px solid rgba(245,158,11,0.22)"
      : "1px solid rgba(17,42,68,0.10)",
    background: primary ? "#FFF7E0" : "#EFF6FF",
    color: primary ? "#8A5A00" : "#0B63D1",
    fontSize: 12,
    fontWeight: 900,
    whiteSpace: "normal",
  };
}

function collapseToggle(): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    minWidth: 108,
    padding: "10px 16px",
    borderRadius: 18,
    border: "1px solid rgba(255,255,255,0.16)",
    background:
      "linear-gradient(180deg, rgba(18,54,86,0.96) 0%, rgba(12,38,65,0.94) 100%)",
    color: "#F8FBFF",
    fontWeight: 900,
    fontSize: 13,
    letterSpacing: 0.15,
    textAlign: "center",
    cursor: "pointer",
    whiteSpace: "normal",
    boxShadow:
      "0 10px 22px rgba(2,12,27,0.14), inset 0 1px 0 rgba(255,255,255,0.10)",
  };
}

function phoneUtilityButton(): React.CSSProperties {
  return {
    minWidth: 78,
    minHeight: 40,
    padding: "8px 12px",
    borderRadius: 14,
    border: "1px solid rgba(17,42,68,0.14)",
    background: "#F3F7FB",
    color: "#12304C",
    fontSize: 13,
    fontWeight: 900,
  };
}

function statTile(): React.CSSProperties {
  return {
    borderRadius: 16,
    border: "1px solid rgba(17,42,68,0.10)",
    background:
      "linear-gradient(180deg, #FFFFFF 0%, #F8FBFF 100%)",
    padding: 14,
    boxShadow:
      "0 10px 24px rgba(11,31,51,0.07), inset 0 1px 0 rgba(255,255,255,0.90)",
  };
}

function compactPanelTitle(): React.CSSProperties {
  return {
    color: "#07172C",
    fontSize: 18,
    fontWeight: 950,
    lineHeight: 1.2,
  };
}

function helperText(): React.CSSProperties {
  return {
    color: "#465A72",
    fontSize: 14,
    lineHeight: 1.55,
  };
}

function actionNoticeCard(tone: ActionResponse["tone"]): React.CSSProperties {
  const isSuccess = tone === "success";
  const isError = tone === "error";

  return {
    ...softCard(isSuccess ? "#ECFDF5" : isError ? "#FEF2F2" : "#EFF6FF"),
    color: isSuccess ? "#065F46" : isError ? "#991B1B" : "#1E3A8A",
    border: isSuccess
      ? "1px solid rgba(16,185,129,0.30)"
      : isError
        ? "1px solid rgba(239,68,68,0.28)"
        : "1px solid rgba(59,130,246,0.24)",
    fontWeight: 900,
    lineHeight: 1.55,
  };
}

function actionRow(isPhone = false): React.CSSProperties {
  return isPhone
    ? {
        display: "grid",
        gridTemplateColumns: "1fr",
        gap: 10,
        alignItems: "stretch",
      }
    : {
        display: "flex",
        gap: 10,
        flexWrap: "wrap",
        alignItems: "stretch",
      };
}

function containsAny(text: string, tokens: string[]): boolean {
  return tokens.some((token) => text.includes(token));
}

function isCommunityConfirmationOutcomeNotice(raw: any): boolean {
  const kind = safeStr(raw?.kind).toLowerCase();
  return (
    kind === "community_confirmation.outcome_updated" ||
    kind === "community_confirmation.request_expired"
  );
}

function trustPassportNotificationTarget(target: string, raw: any): string {
  const normalizedTarget = normalizeActionTargetPath(target);
  const { path, suffix } = splitPathSuffix(normalizedTarget);

  if (path !== NOTIFICATION_TARGETS.TRUST) {
    return normalizedTarget;
  }

  const parsed = new URL(`${path}${suffix}`, "http://local");
  if (!parsed.searchParams.has("focus")) {
    const text = rawNotificationText(raw);
    parsed.searchParams.set(
      "focus",
      containsAny(text, ["repair", "weaken", "weakened", "pressure", "follow-up"])
        ? "repair"
        : "evidence"
    );
  }
  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

function communityConfirmationOutcomeDecisionTarget(target: string): string {
  const normalizedTarget = normalizeActionTargetPath(target);
  const { path, suffix } = splitPathSuffix(normalizedTarget);

  if (!/^\/community-confirmations\/public\/[^/?#]+$/.test(path)) {
    return normalizedTarget;
  }

  const parsed = new URL(`${path}${suffix}`, "http://local");
  if (!parsed.searchParams.has("focus")) {
    parsed.searchParams.set("focus", "decision");
  }
  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

function resolveNoticeTarget(raw: any): string {
  const explicit = normalizeActionTargetPath(
    raw?.action_url || raw?.cta_to || raw?.ctaTo || raw?.to
  );
  if (explicit && explicit !== NOTIFICATION_TARGETS.NOTIFICATIONS) {
    if (isCommunityConfirmationOutcomeNotice(raw)) {
      return communityConfirmationOutcomeDecisionTarget(explicit);
    }

    if (splitPathSuffix(explicit).path === NOTIFICATION_TARGETS.TRUST) {
      return trustPassportNotificationTarget(explicit, raw);
    }

    const explicitText = rawNotificationText(raw);
    if (
      explicit === NOTIFICATION_TARGETS.LOANS &&
      containsAny(explicitText, [
        "pool deposit",
        "deposit confirmed",
        "deposit was confirmed",
      ])
    ) {
      return NOTIFICATION_TARGETS.FINANCE;
    }
    return explicit;
  }

  const text = [
    safeStr(raw?.kind),
    safeStr(raw?.title),
    safeStr(raw?.message),
    safeStr(raw?.detail),
    safeStr(raw?.description),
    safeStr(raw?.action_label),
  ]
    .join(" ")
    .toLowerCase();

  if (
    containsAny(text, ["institution_claim_review", "institution claim needs review", "review claim"])
  ) {
    return NOTIFICATION_TARGETS.INSTITUTION_CLAIM_REVIEWS;
  }

  if (
    containsAny(text, ["institution_claim_decision", "institution_claim_suspended", "institution claim approved", "institution claim rejected"])
  ) {
    return NOTIFICATION_TARGETS.INSTITUTION_CLAIM;
  }

  if (
    containsAny(text, ["institution_officer_invitation", "institution_authority_changed", "certificate officer invitation"])
  ) {
    return NOTIFICATION_TARGETS.INSTITUTION_OFFICER_AUTHORITY;
  }

  if (
    containsAny(text, [
      "institution_verification_task",
      "certificate verification needs your answer",
      "open verification task",
    ])
  ) {
    return NOTIFICATION_TARGETS.INSTITUTION_VERIFICATION_TASKS;
  }

  if (
    containsAny(text, [
      "institution_verification_review_requested",
      "institution verification review requested",
      "open review queue",
    ])
  ) {
    return NOTIFICATION_TARGETS.INSTITUTION_VERIFICATION_REVIEWS;
  }

  if (
    containsAny(text, [
      "institution_verification_answered",
      "institution_verification_review_resolved",
      "institution verification answered",
      "institution verification review completed",
      "open verification result",
    ])
  ) {
    return NOTIFICATION_TARGETS.INSTITUTION_CERTIFICATE_VERIFICATION;
  }

  if (
    containsAny(text, [
      "build first circle",
      "first circle",
      "grow your circle",
      "circle invite",
    ])
  ) {
    return NOTIFICATION_TARGETS.BUILD_FIRST_CIRCLE;
  }

  if (
    containsAny(text, [
      "merchant verify",
      "trustslip",
      "trust slip",
      "verify qr",
      "scan qr",
      "qr verify",
    ])
  ) {
    return NOTIFICATION_TARGETS.TRUST_SLIP;
  }

  if (
    containsAny(text, [
      "demand",
      "buyer need",
      "market need",
      "open need",
      "request for goods",
      "request for item",
      "sourcing",
    ])
  ) {
    return NOTIFICATION_TARGETS.DEMAND_BOX;
  }

  if (
    containsAny(text, [
      "settings",
      "preference",
      "notifications mode",
      "quiet notifications",
    ])
  ) {
    return NOTIFICATION_TARGETS.SETTINGS;
  }

  if (containsAny(text, ["my gmfn and i", "guide"])) {
    return NOTIFICATION_TARGETS.GUIDE;
  }

  if (
    containsAny(text, [
      "commitment builder",
      "focus commitment",
      "commitment checkpoint",
      "replan",
      "check in",
      "savings target",
      "repayment target",
      "business target",
      "retirement readiness",
      "follow-through",
    ])
  ) {
    return NOTIFICATION_TARGETS.COMMITMENT_BUILDER;
  }

  return NOTIFICATION_TARGETS.NOTIFICATIONS;
}

function normalizeNotificationCtaLabel(
  ctaTo: string,
  rawLabel: any,
  fallback: string
): string {
  const direct = safeStr(rawLabel);
  const normalizedTarget = normalizeActionTargetPath(ctaTo);
  const targetPath = splitPathSuffix(normalizedTarget).path;
  const genericLabel =
    !direct ||
    /^(open|continue|review|view|open finances|view finances|open support|view support|deposit|deposit to pool|open deposit|make deposit|open payment)$/i.test(
      direct
    );

  if (normalizedTarget === NOTIFICATION_TARGETS.COMMITMENT_BUILDER) {
    return "Open Focus Commitments";
  }

  if (targetPath === NOTIFICATION_TARGETS.LOANS && (genericLabel || /finance/i.test(direct))) {
    return "Open Loan Support";
  }

  if (targetPath === NOTIFICATION_TARGETS.FINANCE && (genericLabel || /finance/i.test(direct))) {
    return "Open Finance File";
  }

  if (targetPath === NOTIFICATION_TARGETS.MONEY_IN && genericLabel) {
    return "Open Money In";
  }

  if (targetPath === NOTIFICATION_TARGETS.MONEY_OUT && genericLabel) {
    return "Open Money Out";
  }

  if (targetPath === NOTIFICATION_TARGETS.DEMAND_BOX && genericLabel) {
    return "Open DemandBox";
  }

  if (
    targetPath === NOTIFICATION_TARGETS.INSTITUTION_CLAIM_REVIEWS && genericLabel
  ) return "Review institution claim";

  if (targetPath === NOTIFICATION_TARGETS.INSTITUTION_CLAIM && genericLabel) {
    return "Open institution claim";
  }

  if (targetPath === NOTIFICATION_TARGETS.INSTITUTION_OFFICER_AUTHORITY && genericLabel) {
    return "Open certificate authority";
  }

  if (
    targetPath === NOTIFICATION_TARGETS.INSTITUTION_VERIFICATION_REVIEWS &&
    genericLabel
  ) {
    return "Open review queue";
  }

  if (
    targetPath === NOTIFICATION_TARGETS.INSTITUTION_CERTIFICATE_VERIFICATION &&
    genericLabel
  ) {
    return "Open certificate result";
  }

  if (targetPath === NOTIFICATION_TARGETS.TRUST && normalizedTarget.includes("focus=repair")) {
    return "Open trust repair";
  }

  if (targetPath === NOTIFICATION_TARGETS.TRUST && normalizedTarget.includes("focus=evidence")) {
    return "Open trust evidence";
  }

  if (
    targetPath === NOTIFICATION_TARGETS.COMMUNITY_CONFIRMATION_INBOX &&
    (genericLabel || /^(respond|respond now|review request|open request)$/i.test(direct))
  ) {
    return "Respond";
  }

  if (
    /^\/community-confirmations\/public\/[^/]+$/.test(targetPath) &&
    normalizedTarget.includes("focus=decision") &&
    (genericLabel || /^(open result|open expired result|view result)$/i.test(direct))
  ) {
    return "Record decision";
  }

  if (
    targetPath === NOTIFICATION_TARGETS.COMMUNITY_CONFIRMATION_POLICY &&
    normalizedTarget.includes("member_witness_request=") &&
    (genericLabel || /^(record witness|view witness result|review request|open request|respond)$/i.test(direct))
  ) {
    return /result/i.test(direct) ? "View witness result" : "Record witness";
  }

  if (
    targetPath === NOTIFICATION_TARGETS.COMMUNITY_CONFIRMATION_POLICY &&
    (genericLabel || /^(review request|open request|respond)$/i.test(direct))
  ) {
    return "Review responders";
  }
  if (/^\/app\/community\/[^/]+\/join-requests$/.test(targetPath) && genericLabel) {
    return "Review Join Request";
  }

  if (targetPath === "/activate-membership" && genericLabel) {
    return "Activate Membership";
  }

  if (/^\/join-approval\/[^/]+$/.test(targetPath) && genericLabel) {
    return "View Decision";
  }

  if (normalizedTarget === NOTIFICATION_TARGETS.GUIDE) {
    if (
      !direct ||
      /^(open|continue|review first)$/i.test(direct) ||
      /my gmfn and i/i.test(direct)
    ) {
      return "Open My GSN and I";
    }
  }

  return direct || fallback;
}

function notificationKindLabel(raw: any, fallback: string): string {
  const kind = safeStr(raw?.kind).toLowerCase();
  if (kind === "institution_claim_review") return "Institution claim review";
  if (kind === "institution_claim_decision" || kind === "institution_claim_suspended") return "Institution claim";
  if (kind === "institution_officer_invitation" || kind === "institution_authority_changed") return "Certificate authority";
  if (kind === "institution_verification_task") {
    return "Institution certificate check";
  }
  if (kind === "institution_verification_answered") {
    return "Certificate result";
  }
  if (kind === "institution_verification_review_resolved") {
    return "Certificate review";
  }
  if (kind === "institution_verification_review_requested") {
    return "Certificate review request";
  }
  if (kind === "community_verification.request_confirmation") {
    return "Community verification";
  }
  if (kind === "community_confirmation.request_to_respond") {
    return "Community confirmation";
  }
  if (kind === "community_confirmation.outcome_updated") {
    return "Confirmation result";
  }
  if (kind === "community_confirmation.request_expired") {
    return "Confirmation expired";
  }
  if (kind === "community_member_witness.request_to_respond") {
    return "Member witness";
  }
  if (kind === "community_member_witness.outcome_updated") {
    return "Witness result";
  }
  if (kind === "opportunity_relay.offer") {
    return "Connection relay";
  }
  return fallback;
}

function normalizeSettings(raw: any): SettingsState {
  return {
    notificationsMode:
      safeStr(raw?.notificationsMode || raw?.notifications_mode) === "detailed"
        ? "detailed"
        : "summary",
    unreadFirst: Boolean(raw?.unreadFirst ?? raw?.unread_first ?? true),
    openActionsDirectly: Boolean(
      raw?.openActionsDirectly ?? raw?.open_actions_directly ?? true
    ),
  };
}

function rawNotificationText(raw: any): string {
  return [
    safeStr(raw?.kind),
    safeStr(raw?.title),
    safeStr(raw?.message),
    safeStr(raw?.detail),
    safeStr(raw?.description),
    safeStr(raw?.action_label),
    safeStr(raw?.action_url),
  ]
    .join(" ")
    .toLowerCase();
}

function isJoinReviewNotification(raw: any): boolean {
  const kind = safeStr(raw?.kind).toLowerCase();
  const text = rawNotificationText(raw);

  return (
    kind === "approval_request" ||
    kind === "approval_rejected" ||
    kind === "approval_approved" ||
    text.includes("join request") ||
    text.includes("wants to join") ||
    text.includes("community review") ||
    text.includes("/join-approval/") ||
    text.includes("/join-requests")
  );
}

function isJoinReviewRequestNotification(raw: any): boolean {
  const kind = safeStr(raw?.kind).toLowerCase();
  const text = rawNotificationText(raw);
  return (
    kind === "approval_request" ||
    text.includes("pending join request") ||
    text.includes("new join request") ||
    text.includes("wants to join")
  );
}

function isJoinReviewRejectedNotification(raw: any): boolean {
  const kind = safeStr(raw?.kind).toLowerCase();
  const text = rawNotificationText(raw);
  return (
    kind === "approval_rejected" ||
    text.includes("not approved") ||
    text.includes("view decision")
  );
}

function joinReviewKindLabel(raw: any): string {
  if (isJoinReviewRequestNotification(raw)) return "Join review";
  if (isJoinReviewRejectedNotification(raw)) return "Join decision";
  return "Join update";
}

function positiveInt(value: any): number {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : 0;
}

function relayOfferIdFromTarget(target: any): number {
  const raw = safeStr(target);
  if (!raw || !raw.includes("relay_offer_id")) return 0;
  try {
    const parsed = new URL(raw, "http://local");
    return positiveInt(parsed.searchParams.get("relay_offer_id"));
  } catch {
    return 0;
  }
}

function relayFieldsFromRaw(raw: any): RelayNoticeFields {
  const relayOffer = raw?.relay_offer || raw?.relayOffer || {};
  const relayOfferId =
    positiveInt(relayOffer?.offer_id) ||
    positiveInt(raw?.relayOfferId) ||
    relayOfferIdFromTarget(raw?.action_url || raw?.cta_to || raw?.ctaTo || raw?.to);

  return {
    relayOfferId: relayOfferId || undefined,
    relayStatus: firstTruthy(relayOffer?.status, raw?.relayStatus),
    relayCategory: firstTruthy(relayOffer?.opportunity_category, raw?.relayCategory),
    relayArea: firstTruthy(relayOffer?.opportunity_area, raw?.relayArea),
    relayExpiresAt: firstTruthy(relayOffer?.expires_at, raw?.relayExpiresAt),
  };
}

function relayOfferIdFromNotice(notice: Partial<ActionableNotice> | null | undefined): number {
  return (
    positiveInt(notice?.relayOfferId) ||
    relayOfferIdFromTarget((notice as any)?.ctaTo || (notice as any)?.cta_to || (notice as any)?.to)
  );
}

function isRelayOfferNotice(notice: Partial<ActionableNotice> | null | undefined): boolean {
  return (
    safeStr(notice?.kind).toLowerCase() === "opportunity_relay.offer" ||
    relayOfferIdFromNotice(notice) > 0
  );
}

function relayOfferStatus(notice: Partial<ActionableNotice> | null | undefined): string {
  return safeStr(notice?.relayStatus || (notice as any)?.relay_status).toLowerCase();
}

function isActiveRelayOfferNotice(notice: Partial<ActionableNotice> | null | undefined): boolean {
  if (!isRelayOfferNotice(notice) || relayOfferIdFromNotice(notice) <= 0) return false;
  const status = relayOfferStatus(notice);
  return !status || status === "offered" || status === "active" || status === "pending";
}

function relayOfferStatusText(notice: Partial<ActionableNotice> | null | undefined): string {
  const status = relayOfferStatus(notice);
  if (status === "accepted") {
    return "Connection helped. GSN can now look for relevant supply in the connected community.";
  }
  if (status === "declined") {
    return "Not now saved. This relay offer is no longer waiting on you.";
  }
  if (status === "expired") return "This relay offer has expired.";
  if (status === "cancelled") return "This relay offer has been cancelled.";
  if (status === "unavailable" || status === "stale") return "This relay offer is no longer available.";
  return "This relay offer is no longer active.";
}

function relayTimeRemainingText(expiresAt: any): string {
  const raw = safeStr(expiresAt);
  if (!raw) return "Response window set by GSN.";
  const expires = new Date(raw);
  if (!Number.isFinite(expires.getTime())) return `Expires ${raw}.`;
  const diffMs = expires.getTime() - Date.now();
  if (diffMs <= 0) return "Expired.";
  const minutes = Math.ceil(diffMs / 60000);
  if (minutes < 60) return `Expires in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
  const hours = Math.ceil(minutes / 60);
  if (hours < 48) return `Expires in ${hours} hour${hours === 1 ? "" : "s"}.`;
  const days = Math.ceil(hours / 24);
  return `Expires in ${days} day${days === 1 ? "" : "s"}.`;
}

function relayNoticeDetail(fields: RelayNoticeFields): string {
  const category = safeStr(fields.relayCategory) || "General opportunity";
  const area = safeStr(fields.relayArea);
  const areaText = area ? ` Broad area: ${area}.` : "";
  return (
    `Category: ${category}.${areaText} ${relayTimeRemainingText(fields.relayExpiresAt)} ` +
    "A legitimate opportunity may be able to move through communities you belong to. " +
    "Helping connect lets GSN look for relevant supply in the connected community. " +
    "It is not a recommendation, endorsement, payment proof, TrustScore, or CCI signal."
  );
}

function rawRowToGuidanceNotice(row: RawNotificationRow): ActionableNotice {
  return normalizeGuidanceNotice({
    id: row.id,
    kind: row.kind,
    title: row.title,
    detail: row.detail,
    ctaLabel: row.ctaLabel,
    ctaTo: row.ctaTo,
    bucket: "actNow" as GuidanceInboxBucketKey,
    unread: row.unread,
    relayOfferId: row.relayOfferId,
    relayStatus: row.relayStatus,
    relayCategory: row.relayCategory,
    relayArea: row.relayArea,
    relayExpiresAt: row.relayExpiresAt,
  }) as ActionableNotice;
}

function normalizeRawNotificationRow(raw: any): RawNotificationRow {
  if (safeStr(raw?.kind).toLowerCase() === "opportunity_relay.offer") {
    const ctaTo = resolveNoticeTarget(raw);
    const relayFields = relayFieldsFromRaw(raw);
    return {
      id: firstTruthy(raw?.id, raw?.notification_id, raw?.title, raw?.message),
      kind: "opportunity_relay.offer",
      kindLabel: "Connection relay",
      title: firstTruthy(raw?.title, "Help connect"),
      detail: relayNoticeDetail(relayFields),
      ctaLabel: "Help connect",
      ctaTo,
      unread: !raw?.is_read,
      createdAt: firstTruthy(raw?.created_at),
      ...relayFields,
    };
  }

  if (isJoinReviewNotification(raw)) {
    const isReview = isJoinReviewRequestNotification(raw);
    const isRejected = isJoinReviewRejectedNotification(raw);
    const ctaTo = resolveNoticeTarget(raw);

    return {
      id: firstTruthy(raw?.id, raw?.notification_id, raw?.title, raw?.message),
      kind: firstTruthy(raw?.kind, raw?.title, "approval_request"),
      kindLabel: notificationKindLabel(raw, joinReviewKindLabel(raw)),
      title: firstTruthy(
        raw?.title,
        isReview
          ? "Someone is waiting to join"
          : isRejected
          ? "Join request was not approved"
          : "Join request update"
      ),
      detail: firstTruthy(
        raw?.message,
        raw?.detail,
        isReview
          ? "Someone is waiting for community review. Open the review page and decide whether to approve or reject the request."
          : isRejected
          ? "This request was not approved. Open the decision page to review the outcome."
          : "Open the join review lane to continue with the correct next step."
      ),
      ctaLabel: normalizeNotificationCtaLabel(
        ctaTo,
        raw?.action_label,
        isReview ? "Open join review" : "Open decision"
      ),
      ctaTo,
      unread: !raw?.is_read,
      createdAt: firstTruthy(raw?.created_at),
    };
  }

  const ctaTo = resolveNoticeTarget(raw);

  return {
    id: firstTruthy(raw?.id, raw?.notification_id, raw?.title, raw?.message),
    kind: firstTruthy(raw?.kind, raw?.title, "update"),
    kindLabel: notificationKindLabel(raw, firstTruthy(raw?.kind, raw?.title, "Update")),
    title: firstTruthy(raw?.title, raw?.kind, "Update"),
    detail: firstTruthy(
      raw?.message,
      raw?.detail,
      "Review this update and continue from the right page."
    ),
    ctaLabel: normalizeNotificationCtaLabel(ctaTo, raw?.action_label, "Open"),
    ctaTo,
    unread: !raw?.is_read,
    createdAt: firstTruthy(raw?.created_at),
    ...relayFieldsFromRaw(raw),
  };
}

function safeDateTime(x: any): string {
  const raw = safeStr(x);
  if (!raw) return "";
  const d = new Date(raw);
  if (!Number.isFinite(d.getTime())) return raw;
  return d.toLocaleString();
}

function isTrustOnboardingRow(row: RawNotificationRow | null | undefined): boolean {
  const kind = safeStr(row?.kind).toLowerCase();
  const title = safeStr(row?.title).toLowerCase();
  const detail = safeStr(row?.detail).toLowerCase();

  return (
    kind === "trust.onboarding" ||
    kind === "trust.verification-results" ||
    title.includes("starter trust") ||
    title.includes("onboarding checks") ||
    detail.includes("starter trust") ||
    detail.includes("verification checks")
  );
}

function normalizeGuidanceNotice(item: GuidanceNotice): ActionableNotice {
  return {
    ...item,
    ctaTo: normalizeActionTargetPath(item.ctaTo),
  } as ActionableNotice;
}

function bucketTitle(bucket: GuidanceInboxBucketKey): string {
  if (bucket === "actNow") return "Act now";
  if (bucket === "dueSoon") return "Due soon";
  if (bucket === "watchAndWait") return "Waiting";
  return "Updates";
}

function bucketDescription(bucket: GuidanceInboxBucketKey): string {
  if (bucket === "actNow") {
    return "Needs your answer.";
  }
  if (bucket === "dueSoon") {
    return "Handle soon.";
  }
  if (bucket === "watchAndWait") {
    return "No action yet.";
  }
  return "Read later.";
}

function bucketTone(
  bucket: GuidanceInboxBucketKey
): { bg: string; border: string; text: string } {
  if (bucket === "actNow") {
    return {
      bg: "#FFF5F5",
      border: "1px solid rgba(239,68,68,0.16)",
      text: "#991B1B",
    };
  }

  if (bucket === "dueSoon") {
    return {
      bg: "#FFFBEF",
      border: "1px solid rgba(245,158,11,0.16)",
      text: "#92400E",
    };
  }

  if (bucket === "watchAndWait") {
    return {
      bg: "#F8FBFF",
      border: "1px solid rgba(11,99,209,0.12)",
      text: "#0B63D1",
    };
  }

  return {
    bg: "#F8FAFC",
    border: "1px solid rgba(148,163,184,0.16)",
    text: "#334155",
  };
}

function truncateText(text: string, limit: number): string {
  if (text.length <= limit) return text;
  return `${text.slice(0, limit).trim()}...`;
}

function sortGuidanceNotices(
  rows: GuidanceNotice[],
  unreadFirst: boolean
): GuidanceNotice[] {
  const next = [...rows];

  next.sort((a, b) => {
    if (unreadFirst) {
      const aUnread = a.unread ? 1 : 0;
      const bUnread = b.unread ? 1 : 0;
      if (aUnread !== bUnread) return bUnread - aUnread;
    }

    return safeStr(a.title).localeCompare(safeStr(b.title));
  });

  return next;
}

function sortRawNotifications(
  rows: RawNotificationRow[],
  unreadFirst: boolean
): RawNotificationRow[] {
  const next = [...rows];

  next.sort((a, b) => {
    if (unreadFirst) {
      const aUnread = a.unread ? 1 : 0;
      const bUnread = b.unread ? 1 : 0;
      if (aUnread !== bUnread) return bUnread - aUnread;
    }

    const aTime = new Date(a.createdAt || 0).getTime();
    const bTime = new Date(b.createdAt || 0).getTime();
    return bTime - aTime;
  });

  return next;
}

function markGuidanceSnapshotReadLocally(
  snapshot: GuidanceSnapshot | null,
  id: string
): GuidanceSnapshot | null {
  if (!snapshot) return snapshot;

  const patch = (rows: GuidanceNotice[]) =>
    rows.map((item) =>
      safeStr(item.id) === id ? { ...item, unread: false } : item
    );

  const nextActionInboxSummary = {
    ...snapshot.actionInboxSummary,
    actNow: patch(snapshot.actionInboxSummary.actNow || []),
    dueSoon: patch(snapshot.actionInboxSummary.dueSoon || []),
    watchAndWait: patch(snapshot.actionInboxSummary.watchAndWait || []),
    generalUpdates: patch(snapshot.actionInboxSummary.generalUpdates || []),
  };

  const unreadCount = [
    ...nextActionInboxSummary.actNow,
    ...nextActionInboxSummary.dueSoon,
    ...nextActionInboxSummary.watchAndWait,
    ...nextActionInboxSummary.generalUpdates,
  ].filter((item) => item.unread).length;

  return {
    ...snapshot,
    actionInboxSummary: {
      ...nextActionInboxSummary,
      unreadCount,
    },
  };
}

function markGuidanceSnapshotAllReadLocally(
  snapshot: GuidanceSnapshot | null
): GuidanceSnapshot | null {
  if (!snapshot) return snapshot;

  const patch = (rows: GuidanceNotice[]) =>
    rows.map((item) => ({ ...item, unread: false }));

  return {
    ...snapshot,
    actionInboxSummary: {
      ...snapshot.actionInboxSummary,
      actNow: patch(snapshot.actionInboxSummary.actNow || []),
      dueSoon: patch(snapshot.actionInboxSummary.dueSoon || []),
      watchAndWait: patch(snapshot.actionInboxSummary.watchAndWait || []),
      generalUpdates: patch(snapshot.actionInboxSummary.generalUpdates || []),
      unreadCount: 0,
    },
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
    focus: false,
    buckets: true,
    rawFeed: true,
    reading: true,
  };
}

function normalizeCollapseState(raw: any): CollapseState {
  const base = defaultCollapseState();

  return {
    focus: Boolean(raw?.focus ?? base.focus),
    buckets: Boolean(raw?.buckets ?? base.buckets),
    rawFeed: Boolean(raw?.rawFeed ?? base.rawFeed),
    reading: Boolean(raw?.reading ?? base.reading),
  };
}

function routeTarget(intent: CtaIntent, communityId: number, debugId: string): string {
  return resolveCtaTarget(intent, { communityId, debugId }).to as string;
}

export default function NotificationsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const selectedClanId = Number(getSelectedClanId() || 0);
  const routes = useMemo(
    () => ({
      dashboard: routeTarget("dashboard", selectedClanId, "notifications.route.dashboard"),
      trust: routeTarget("trust", selectedClanId, "notifications.route.trust"),
    }),
    [selectedClanId]
  );

  const [isCompact, setIsCompact] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.innerWidth <= 980;
  });
  const [isPhone, setIsPhone] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.innerWidth <= 640;
  });

  const [settings, setSettings] = useState<SettingsState>(DEFAULT_SETTINGS);
  const [guidanceSnapshot, setGuidanceSnapshot] = useState<GuidanceSnapshot | null>(
    null
  );
  const [guidanceLoading, setGuidanceLoading] = useState(false);
  const [rawNotifications, setRawNotifications] = useState<RawNotificationRow[]>(
    []
  );
  const [rawLoading, setRawLoading] = useState(false);
  const [selectedNotice, setSelectedNotice] = useState<ActionableNotice | null>(null);
  const [selectedBucket, setSelectedBucket] =
    useState<GuidanceInboxBucketKey | null>(null);
  const [actionNotice, setActionNotice] = useState<ActionResponse | null>(null);
  const [clearingUnread, setClearingUnread] = useState(false);

  const [collapsed, setCollapsed] = useState<CollapseState>(() =>
    normalizeCollapseState(
      readLocalJSON(NOTIFICATIONS_UI_STORAGE_KEY, defaultCollapseState())
    )
  );

  useEffect(() => {
    if (typeof window === "undefined") return;

    function handleResize() {
      setIsCompact(window.innerWidth <= 980);
      setIsPhone(window.innerWidth <= 640);
    }

    handleResize();
    window.addEventListener("resize", handleResize);

    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    writeLocalJSON(NOTIFICATIONS_UI_STORAGE_KEY, collapsed);
  }, [collapsed]);

  useEffect(() => {
    if (!actionNotice) return;

    const timer = window.setTimeout(() => setActionNotice(null), 2800);
    return () => window.clearTimeout(timer);
  }, [actionNotice]);

  useEffect(() => {
    let alive = true;
    let intervalId: number | null = null;
    let openingAcknowledgement: Promise<void> | null = null;

    function acknowledgeOpenedNotifications(): Promise<void> {
      if (openingAcknowledgement) return openingAcknowledgement;

      openingAcknowledgement = (async () => {
        try {
          await markAllNotificationsRead();
          if (!alive) return;
          await refreshGsnAppBadge({ force: true });
        } catch {
          // Keep the visible Clear badge fallback when acknowledgement fails.
        }
      })();

      return openingAcknowledgement;
    }

    async function loadAll() {
      setGuidanceLoading(true);
      setRawLoading(true);

      try {
        await acknowledgeOpenedNotifications();

        const [settingsRes, guidanceRes, rawRes] = await Promise.all([
          getMySettings().catch(() => null),
          buildGuidanceSnapshot().catch(() => null),
          getMyNotifications(20, false, { fresh: true }).catch(() => ({
            items: [],
          })),
        ]);

        if (!alive) return;

        setSettings(normalizeSettings(settingsRes || {}));
        setGuidanceSnapshot(guidanceRes);

        const rows = (
          Array.isArray(rawRes?.items)
            ? rawRes.items
            : Array.isArray(rawRes)
            ? rawRes
            : []
        ).map((item: any) => normalizeRawNotificationRow(item));

        setRawNotifications(rows);
      } finally {
        if (alive) {
          setGuidanceLoading(false);
          setRawLoading(false);
        }
      }
    }

    void loadAll();

    function handleVisibilityRefresh() {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }

      void loadAll();
    }

    if (typeof window !== "undefined") {
      window.addEventListener("focus", handleVisibilityRefresh);
      intervalId = window.setInterval(() => {
        void loadAll();
      }, 15000);
    }

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityRefresh);
    }

    return () => {
      alive = false;

      if (typeof window !== "undefined") {
        window.removeEventListener("focus", handleVisibilityRefresh);
        if (intervalId !== null) {
          window.clearInterval(intervalId);
        }
      }

      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityRefresh);
      }
    };
  }, []);

  const bucketRows = useMemo(() => {
    const summary = guidanceSnapshot?.actionInboxSummary;

    const normalizeAndSort = (rows: GuidanceNotice[]) =>
      sortGuidanceNotices(rows.map(normalizeGuidanceNotice), settings.unreadFirst);

    return {
      actNow: normalizeAndSort(summary?.actNow || []),
      dueSoon: normalizeAndSort(summary?.dueSoon || []),
      watchAndWait: normalizeAndSort(summary?.watchAndWait || []),
      generalUpdates: normalizeAndSort(summary?.generalUpdates || []),
    };
  }, [guidanceSnapshot, settings.unreadFirst]);

  const unreadCount = guidanceSnapshot?.actionInboxSummary?.unreadCount || 0;

  const rawFeed = useMemo(
    () => sortRawNotifications(rawNotifications, settings.unreadFirst).slice(0, 10),
    [rawNotifications, settings.unreadFirst]
  );

  const requestedRelayOfferId = useMemo(
    () => relayOfferIdFromTarget(location.search),
    [location.search]
  );

  useEffect(() => {
    if (!requestedRelayOfferId) return;
    const relayRow = rawNotifications.find(
      (row) => relayOfferIdFromNotice(row) === requestedRelayOfferId
    );
    if (!relayRow) return;

    setCollapsed((prev) => ({ ...prev, focus: false, buckets: false }));
    setSelectedBucket("actNow");
    setSelectedNotice(rawRowToGuidanceNotice(relayRow));
  }, [requestedRelayOfferId, rawNotifications]);

  const onboardingTrustNotice = useMemo(() => {
    const preferred = rawNotifications.find(
      (row) => isTrustOnboardingRow(row) && row.unread
    );
    if (preferred) return preferred;

    return rawNotifications.find((row) => isTrustOnboardingRow(row)) || null;
  }, [rawNotifications]);

  const operationalFocus = useMemo(() => {
    if (onboardingTrustNotice) {
      return normalizeGuidanceNotice({
        id: safeStr(onboardingTrustNotice.id) || "trust-onboarding-focus",
        kind: safeStr(onboardingTrustNotice.kind) || "trust.onboarding",
        title: safeStr(onboardingTrustNotice.title) || "Starter trust has been established",
        detail:
          safeStr(onboardingTrustNotice.detail) ||
          "Your starter trust record was saved and your trust page is ready to review.",
        ctaLabel: safeStr(onboardingTrustNotice.ctaLabel) || "Open Trust Passport",
        ctaTo: trustPassportNotificationTarget(safeStr(onboardingTrustNotice.ctaTo) || NOTIFICATION_TARGETS.TRUST, onboardingTrustNotice),
        bucket: "actNow" as GuidanceInboxBucketKey,
        unread: Boolean(onboardingTrustNotice.unread),
      });
    }
    if (bucketRows.actNow.length > 0) return bucketRows.actNow[0];
    if (bucketRows.dueSoon.length > 0) return bucketRows.dueSoon[0];
    if (guidanceSnapshot?.recoveryPath) {
      return normalizeGuidanceNotice({
        id: "recovery-focus",
        kind: guidanceSnapshot.recoveryPath.kind,
        title: guidanceSnapshot.recoveryPath.title,
        detail: guidanceSnapshot.recoveryPath.detail,
        ctaLabel: guidanceSnapshot.recoveryPath.ctaLabel,
        ctaTo: guidanceSnapshot.recoveryPath.ctaTo,
        bucket: "actNow" as GuidanceInboxBucketKey,
        unread: true,
      });
    }
    return null;
  }, [bucketRows, guidanceSnapshot, onboardingTrustNotice]);

  async function markAsRead(id: string) {
    if (!/^\d+$/.test(id)) {
      setActionNotice({
        tone: "info",
        text: "This notice is already local guidance. There is no server record to mark as read.",
      });
      return;
    }

    const out = await markNotificationRead(Number(id)).catch((err: any) => {
      setActionNotice({
        tone: "error",
        text:
          safeStr(err?.message) ||
          "GSN could not mark this notice as read. Check your connection and try again.",
      });
      return null;
    });

    if (!out) return;

    setGuidanceSnapshot((prev) => markGuidanceSnapshotReadLocally(prev, id));
    setRawNotifications((prev) =>
      prev.map((item) =>
        safeStr(item.id) === id ? { ...item, unread: false } : item
      )
    );
    setSelectedNotice((prev) =>
      prev && safeStr(prev.id) === id ? { ...prev, unread: false } : prev
    );
    void refreshGsnAppBadge({ force: true });
    setActionNotice({
      tone: "success",
      text: "Notice marked as read.",
    });
  }

  async function clearUnreadNotifications() {
    setClearingUnread(true);
    try {
      await markAllNotificationsRead();
      setGuidanceSnapshot((prev) => markGuidanceSnapshotAllReadLocally(prev));
      setRawNotifications((prev) =>
        prev.map((item) => ({ ...item, unread: false }))
      );
      setSelectedNotice((prev) =>
        prev ? { ...prev, unread: false } : prev
      );
      await refreshGsnAppBadge({ force: true });
      setActionNotice({ tone: "success", text: "Notification badge cleared." });
    } catch (err: any) {
      setActionNotice({
        tone: "error",
        text:
          safeStr(err?.message) ||
          "GSN could not clear the badge. Check your connection and try again.",
      });
    } finally {
      setClearingUnread(false);
    }
  }

  async function openNoticeDestination(notice: GuidanceNotice) {
    const normalizedNotice = normalizeGuidanceNotice(notice);
    const noticeId = safeStr(normalizedNotice.id);

    if (normalizedNotice.unread && /^\d+$/.test(noticeId)) {
      await markAsRead(noticeId);
    }

    navigateWithOrigin(navigate, normalizedNotice.ctaTo, location);
  }

  function markNoticeReviewedLocally(id: string, relayStatus?: string) {
    if (!id) return;

    setGuidanceSnapshot((prev) => markGuidanceSnapshotReadLocally(prev, id));
    setRawNotifications((prev) =>
      prev.map((item) =>
        safeStr(item.id) === id
          ? { ...item, unread: false, relayStatus: relayStatus || item.relayStatus }
          : item
      )
    );
    setSelectedNotice((prev) =>
      prev && safeStr(prev.id) === id
        ? { ...prev, unread: false, relayStatus: relayStatus || prev.relayStatus }
        : prev
    );
    void refreshGsnAppBadge({ force: true });
  }

  function relayActionErrorText(err: any): string {
    const status = Number(err?.status || 0);
    const message = safeStr(err?.message).toLowerCase();

    if (status === 403 || message.includes("membership")) {
      return "GSN could not confirm your bridge membership for this relay offer now. The offer has not been treated as accepted.";
    }
    if (status === 404) {
      return "This relay offer is no longer available.";
    }
    if (status === 409 || message.includes("expired") || message.includes("no longer active")) {
      return "This relay offer is no longer active. It may have expired, been cancelled, the source demand may have closed, or another bridge may already have helped.";
    }
    return "GSN could not update this relay offer. Check your connection and try again.";
  }

  async function handleRelayOfferAction(
    notice: Partial<ActionableNotice>,
    action: "accept" | "decline"
  ) {
    const offerId = relayOfferIdFromNotice(notice);
    const noticeId = safeStr(notice.id);
    if (!offerId) {
      setActionNotice({
        tone: "error",
        text: "This relay offer is missing its server offer reference.",
      });
      return;
    }

    try {
      if (action === "accept") {
        await acceptOpportunityRelayOffer(offerId);
        markNoticeReviewedLocally(noticeId, "accepted");
        setActionNotice({
          tone: "success",
          text: "Connection helped. GSN can now look for relevant supply in the connected community.",
        });
        return;
      }

      await declineOpportunityRelayOffer(offerId, { decline_reason: "Not now" });
      markNoticeReviewedLocally(noticeId, "declined");
      setActionNotice({
        tone: "success",
        text: "Not now saved. This relay offer will no longer wait on you.",
      });
    } catch (err: any) {
      const status = Number(err?.status || 0);
      if (status === 404 || status === 409) {
        markNoticeReviewedLocally(noticeId, "unavailable");
      }
      setActionNotice({
        tone: status === 403 ? "error" : "info",
        text: relayActionErrorText(err),
      });
    }
  }

  async function handlePrimaryNoticeAction(notice: GuidanceNotice) {
    const normalizedNotice = normalizeGuidanceNotice(notice);
    const noticeId = safeStr(normalizedNotice.id);

    if (isActiveRelayOfferNotice(normalizedNotice)) {
      await handleRelayOfferAction(normalizedNotice, "accept");
      return;
    }

    if (isRelayOfferNotice(normalizedNotice)) {
      setSelectedNotice(normalizedNotice);
      setActionNotice({ tone: "info", text: relayOfferStatusText(normalizedNotice) });
      return;
    }

    if (settings.openActionsDirectly) {
      await openNoticeDestination(normalizedNotice);
      return;
    }

    if (noticeId) {
      void markAsRead(noticeId);
    }

    setSelectedNotice(normalizedNotice);
    setActionNotice({
      tone: "info",
      text: "Notice opened here first. Review it, then choose the next action.",
    });
  }

  function toggleSection(key: keyof CollapseState) {
    setCollapsed((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }

  const loadingInbox = guidanceLoading || rawLoading;
  const focusNotice =
    operationalFocus ||
    normalizeGuidanceNotice({
      id: "empty-focus",
      kind: "empty",
      title: "No urgent action is waiting",
      detail: "You can check due soon items or return to Dashboard.",
      ctaLabel: "Go to Dashboard",
      ctaTo: routes.dashboard,
      bucket: "watchAndWait" as GuidanceInboxBucketKey,
      unread: false,
    });
  const selectedBucketRows = selectedBucket ? bucketRows[selectedBucket] : [];
  const bucketRowHeight = isPhone ? 58 : 86;
  const hasUnreadNotifications =
    unreadCount > 0 || rawNotifications.some((item) => item.unread);

  function showUrgentItems() {
    setCollapsed((prev) => ({ ...prev, focus: false, buckets: false }));
    setSelectedBucket("actNow");
    if (bucketRows.actNow.length > 0) {
      setSelectedNotice(bucketRows.actNow[0]);
      setActionNotice({
        tone: "info",
        text: "First urgent item opened below.",
      });
      return;
    }
    setActionNotice({
      tone: "info",
      text: "No urgent item is waiting now. Check Due soon or return to Dashboard.",
    });
  }

  function openBucket(bucket: GuidanceInboxBucketKey) {
    setCollapsed((prev) => ({ ...prev, buckets: true }));
    setSelectedBucket(bucket);
    const first = bucketRows[bucket][0];
    if (!first) {
      setSelectedNotice(null);
      setActionNotice({
        tone: "info",
        text: `${bucketTitle(bucket)} has no waiting item right now.`,
      });
      return;
    }
    setSelectedNotice(first);
    setActionNotice({
      tone: "info",
      text: `${bucketTitle(bucket)} opened. Use Open page when you are ready.`,
    });
  }

  return (
    <div
      style={{
        maxWidth: 980,
        margin: "0 auto",
        padding: isPhone ? "0 2px 34px" : "0 10px 40px",
        display: "grid",
        gap: isPhone ? 12 : 16,
      }}
    >
      {!isPhone ? (
        <PageTopNav
          sectionLabel="Identity & Settings"
          title="Action Inbox"
          homeTo={routes.dashboard}
          homeLabel="Dashboard"
          backTo={routes.dashboard}
        />
      ) : null}

      {actionNotice ? (
        <section style={actionNoticeCard(actionNotice.tone)}>
          {actionNotice.text}
        </section>
      ) : null}

      {!isPhone ? (
      <section
        style={{
          ...pageCard("linear-gradient(135deg, #061827 0%, #082B4A 64%, #0B3862 100%)"),
          minHeight: isPhone ? 168 : 190,
          padding: isPhone ? 18 : 32,
          borderRadius: 24,
          color: "#F8FBFF",
          position: "relative",
          boxShadow:
            "0 22px 50px rgba(7,31,53,0.24), inset 0 1px 0 rgba(255,255,255,0.12)",
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: isPhone ? "64px minmax(0, 1fr)" : "96px minmax(0, 1fr) 230px",
            gap: isPhone ? 14 : 22,
            alignItems: "center",
          }}
        >
          {notificationIconTile(
            "document",
            isPhone ? 64 : 92,
            "linear-gradient(180deg, #0B63D1 0%, #064AAD 100%)",
            20
          )}

          <div>
            <div
              style={{
                color: "#FFFFFF",
                fontSize: isPhone ? 30 : 42,
                fontWeight: 950,
                lineHeight: 1.03,
              }}
            >
              Action Inbox
            </div>
            <div
              style={{
                marginTop: 8,
                color: "#D7E3F1",
                fontSize: isPhone ? 15 : 19,
                fontWeight: 750,
                lineHeight: 1.45,
                maxWidth: 430,
              }}
            >
              Check what is waiting for you, then open the right page to answer it.
            </div>
            <div style={{ marginTop: 20, maxWidth: 260 }}>
              <StableCtaLink
                to={routes.dashboard}
                kind="secondary"
                stableHeight={52}
                debugId="notifications.hero.dashboard"
              >
                {notificationIconText("home", "Go to Dashboard")}
              </StableCtaLink>
            </div>
          </div>

          {!isPhone ? (
            <div
              aria-hidden="true"
              style={{
                justifySelf: "end",
                width: 190,
                height: 150,
                borderRadius: 30,
                opacity: 0.18,
                border: "10px solid #B8D7F7",
                transform: "rotate(-2deg)",
              }}
            />
          ) : null}
        </div>
      </section>
      ) : null}

      {!isPhone ? (
      <section style={pageCard("#FFFFFF")}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "52px minmax(0, 1fr)",
            gap: 12,
            alignItems: "center",
          }}
        >
          {notificationIconTile("document", 52, "#F0F7FF", 14)}
          <div>
            <div style={sectionLabel()}>Inbox summary</div>
            <div
              style={{
                marginTop: 2,
                color: "#07172C",
                fontSize: isPhone ? 20 : 24,
                fontWeight: 950,
                lineHeight: 1.15,
              }}
            >
              What needs your attention
            </div>
          </div>
        </div>

        <div
          style={{
            marginTop: 16,
            display: "grid",
            gridTemplateColumns: isPhone
              ? "1fr 1fr"
              : isCompact
              ? "repeat(4, minmax(0, 1fr))"
              : "repeat(4, minmax(0, 1fr))",
            gap: isPhone ? 10 : 16,
          }}
        >
          <div style={statTile()}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <GsnLegacyIcon name="document" size={24} />
              <div style={sectionLabel()}>Unread</div>
            </div>
            <div
              style={{
                marginTop: 8,
                color: "#0B63D1",
                fontWeight: 950,
                fontSize: isPhone ? 32 : 42,
                lineHeight: 1,
                textAlign: "center",
              }}
            >
              {unreadCount}
            </div>
            <div style={{ ...helperText(), textAlign: "center", marginTop: 6 }}>
              New items
            </div>
          </div>

          <div style={statTile()}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <GsnLegacyIcon name="alert" size={24} />
              <div style={sectionLabel()}>Act now</div>
            </div>
            <div
              style={{
                marginTop: 8,
                color: "#DC2626",
                fontWeight: 950,
                fontSize: isPhone ? 32 : 42,
                lineHeight: 1,
                textAlign: "center",
              }}
            >
              {bucketRows.actNow.length}
            </div>
            <div style={{ ...helperText(), textAlign: "center", marginTop: 6 }}>
              Waiting now
            </div>
          </div>

          <div style={statTile()}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <GsnLegacyIcon name="calendar" size={24} />
              <div style={sectionLabel()}>Due soon</div>
            </div>
            <div
              style={{
                marginTop: 8,
                color: "#F97316",
                fontWeight: 950,
                fontSize: isPhone ? 32 : 42,
                lineHeight: 1,
                textAlign: "center",
              }}
            >
              {bucketRows.dueSoon.length}
            </div>
            <div style={{ ...helperText(), textAlign: "center", marginTop: 6 }}>
              Due soon
            </div>
          </div>

          <div style={statTile()}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <GsnLegacyIcon name="eye" size={24} />
              <div style={sectionLabel()}>Watch</div>
            </div>
            <div
              style={{
                marginTop: 8,
                color: "#0B63D1",
                fontWeight: 950,
                fontSize: isPhone ? 32 : 42,
                lineHeight: 1,
                textAlign: "center",
              }}
            >
              {bucketRows.watchAndWait.length}
            </div>
            <div style={{ ...helperText(), textAlign: "center", marginTop: 6 }}>
              Keep an eye
            </div>
          </div>
        </div>

        <div style={{ marginTop: 16 }}>
          <PrimaryButton
            onClick={showUrgentItems}
            fullWidth
            stableHeight={56}
            debugId="notifications.show-urgent"
          >
            {notificationIconText("alert", "Show urgent items (Act now)")}
          </PrimaryButton>
        </div>

      </section>
      ) : null}

      <section
        data-gsn-action-inbox-phone-focus={isPhone ? "true" : undefined}
        style={{
          ...pageCard(
            isPhone
              ? "#FFFFFF"
              : "linear-gradient(180deg, #061827 0%, #082B4A 100%)"
          ),
          ...(isPhone
            ? {
                padding: 14,
                borderRadius: 18,
                display: selectedNotice ? "none" : undefined,
              }
            : {}),
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            alignItems: "center",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: isPhone ? "1fr" : "56px minmax(0, 1fr)",
              gap: 12,
              alignItems: "center",
            }}
          >
            {!isPhone
              ? notificationIconTile(
                  "navigation",
                  56,
                  "rgba(219,234,254,0.12)",
                  999
                )
              : null}
            <div>
              {!isPhone ? (
                <div style={{ ...sectionLabel(), color: "#AFC4DA" }}>
                  Notifications
                </div>
              ) : null}
              <div
                style={{
                  color: isPhone ? "#07172C" : "#F8FBFF",
                  fontSize: isPhone ? 12 : 28,
                  fontWeight: 950,
                  lineHeight: isPhone ? 1 : 1.15,
                  letterSpacing: isPhone ? 1.5 : undefined,
                  textTransform: isPhone ? "uppercase" : undefined,
                }}
              >
                {isPhone ? "Next" : operationalFocus ? "What needs you now" : "You are all caught up"}
              </div>
            </div>
          </div>
          {!isPhone ? (
            <SubtleButton
              onClick={() => toggleSection("focus")}
              style={collapseToggle()}
              stableHeight={48}
              debugId="notifications.toggle-focus"
            >
              {notificationIconText(
                collapsed.focus ? "chevronDown" : "chevronUp",
                collapsed.focus ? "Open" : "Collapse",
                20
              )}
            </SubtleButton>
          ) : null}
        </div>

        {isPhone || !collapsed.focus ? (
          <div
            style={{
              marginTop: isPhone ? 10 : 18,
              ...(isPhone ? {} : innerCard("#FFFFFF")),
            }}
          >
            <div
              style={{
                display: "grid",
                gridTemplateColumns: isPhone ? "1fr" : "minmax(0, 1fr) 290px",
                gap: 14,
                alignItems: "center",
              }}
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: isPhone ? "1fr" : "72px minmax(0, 1fr)",
                  gap: 14,
                  alignItems: "center",
                }}
              >
                {!isPhone ? notificationIconTile("alert", 72, "#FFF7E0", 18) : null}
                <div>
                  <div
                    style={{
                      color: "#07172C",
                      fontSize: isPhone ? 18 : 20,
                      fontWeight: 950,
                      lineHeight: 1.2,
                    }}
                  >
                    {isPhone
                      ? notificationKindLabel(focusNotice, focusNotice.title)
                      : focusNotice.title}
                    {!isPhone && focusNotice.unread ? (
                      <span style={{ marginLeft: 8, ...badge(true) }}>
                        Needs your attention
                      </span>
                    ) : null}
                  </div>
                  {!isPhone ? (
                    <div style={{ marginTop: 8, ...helperText() }}>
                      {truncateText(focusNotice.detail, 150)}
                    </div>
                  ) : null}
                </div>
              </div>

              <div style={{ display: "grid", gap: 10, marginTop: isPhone ? 10 : 0 }}>
                <PrimaryButton
                  onClick={() => void handlePrimaryNoticeAction(focusNotice)}
                  fullWidth
                  stableHeight={isPhone ? 48 : 54}
                  debugId="notifications.focus.primary"
                >
                  {isPhone
                    ? isActiveRelayOfferNotice(focusNotice)
                      ? "Help connect"
                      : isRelayOfferNotice(focusNotice)
                      ? "Review status"
                      : focusNotice.ctaLabel
                    : notificationIconText(
                        "navigation",
                        isActiveRelayOfferNotice(focusNotice)
                          ? "Help connect"
                          : isRelayOfferNotice(focusNotice)
                          ? "Review status"
                          : focusNotice.ctaLabel
                      )}
                </PrimaryButton>

                {!isPhone ? (
                <StableCtaLink
                  to={focusNotice.ctaTo}
                  stableHeight={50}
                  debugId="notifications.focus.open-page"
                  onClick={(event) => {
                    if (!isRelayOfferNotice(focusNotice)) {
                      event.preventDefault();
                      void openNoticeDestination(focusNotice);
                      return;
                    }
                    event.preventDefault();
                    if (isActiveRelayOfferNotice(focusNotice)) {
                      void handleRelayOfferAction(focusNotice, "accept");
                      return;
                    }
                    setSelectedNotice(focusNotice as ActionableNotice);
                    setActionNotice({ tone: "info", text: relayOfferStatusText(focusNotice) });
                  }}
                >
                  {notificationIconText(
                    "navigation",
                    isActiveRelayOfferNotice(focusNotice)
                      ? "Help connect"
                      : isRelayOfferNotice(focusNotice)
                      ? "Review status"
                      : "Open page"
                  )}
                </StableCtaLink>
                ) : null}

                {!isPhone && (isActiveRelayOfferNotice(focusNotice) || (!isRelayOfferNotice(focusNotice) && focusNotice.unread && /^\d+$/.test(safeStr(focusNotice.id)))) ? (
                  <SecondaryButton
                    onClick={() =>
                      isActiveRelayOfferNotice(focusNotice)
                        ? void handleRelayOfferAction(focusNotice, "decline")
                        : void markAsRead(safeStr(focusNotice.id))
                    }
                    stableHeight={50}
                    debugId="notifications.focus.mark-read"
                  >
                    {notificationIconText("check", isActiveRelayOfferNotice(focusNotice) ? "Not now" : "Mark as read")}
                  </SecondaryButton>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

      </section>

      <section
        data-gsn-action-inbox-phone-more={isPhone ? "true" : undefined}
        style={{
          ...pageCard(
            isPhone
              ? "#FFFFFF"
              : "linear-gradient(180deg, #061827 0%, #082B4A 100%)"
          ),
          ...(isPhone
            ? {
                padding: "10px 12px",
                borderRadius: 18,
                display: selectedNotice ? "none" : undefined,
              }
            : {}),
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            alignItems: "center",
            flexWrap: isPhone ? "nowrap" : "wrap",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: isPhone ? "1fr" : "56px minmax(0, 1fr)",
              gap: 12,
              alignItems: "center",
            }}
          >
            {!isPhone
              ? notificationIconTile("document", 56, "rgba(219,234,254,0.12)", 999)
              : null}
            <div>
              <div style={{ ...sectionLabel(), color: isPhone ? "#50647C" : "#AFC4DA" }}>
                {isPhone ? "More" : "All waiting items"}
              </div>
              {!isPhone ? (
                <div
                  style={{
                    color: "#F8FBFF",
                    fontSize: 28,
                    fontWeight: 950,
                    lineHeight: 1.15,
                  }}
                >
                  Handle in order
                </div>
              ) : null}
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {isPhone && hasUnreadNotifications ? (
              <SubtleButton
                onClick={() => void clearUnreadNotifications()}
                busy={clearingUnread}
                busyLabel="Clearing"
                style={phoneUtilityButton()}
                stableHeight={40}
                debugId="notifications.clear-unread"
              >
                Clear badge
              </SubtleButton>
            ) : null}
            <SubtleButton
              onClick={() => toggleSection("buckets")}
              style={isPhone ? phoneUtilityButton() : collapseToggle()}
              stableHeight={isPhone ? 40 : 48}
              debugId="notifications.toggle-buckets"
            >
              {isPhone
                ? collapsed.buckets
                  ? "Open"
                  : "Close"
                : notificationIconText(
                    collapsed.buckets ? "chevronDown" : "chevronUp",
                    collapsed.buckets ? "Open" : "Collapse",
                    20
                  )}
            </SubtleButton>
          </div>
        </div>

        {!collapsed.buckets ? (
          loadingInbox ? (
            <div style={{ marginTop: 14, color: "#D7E3F1", lineHeight: 1.8 }}>
              Loading your waiting items...
            </div>
          ) : (
            <div
              style={{
                marginTop: isPhone ? 10 : 18,
                overflow: "hidden",
                borderRadius: isPhone ? 14 : 18,
                background: "#FFFFFF",
                border: "1px solid rgba(17,42,68,0.10)",
              }}
            >
              {BUCKET_ORDER.map((bucket, index) => {
                const rows = bucketRows[bucket];
                const tone = bucketTone(bucket);
                const isLast = index === BUCKET_ORDER.length - 1;
                const icon = bucketIconName(bucket);

                return (
                  <StableButton
                    key={bucket}
                    type="button"
                    onClick={() => openBucket(bucket)}
                    fullWidth
                    stableHeight={bucketRowHeight}
                    debugId={`notifications.bucket.${bucket}`}
                    style={{
                      display: "grid",
                      gridTemplateColumns: isPhone
                        ? "34px minmax(0, 1fr) 34px 16px"
                        : "56px minmax(0, 1fr) 54px 24px",
                      gap: isPhone ? 8 : 12,
                      alignItems: "center",
                      justifyContent: "stretch",
                      minHeight: bucketRowHeight,
                      height: bucketRowHeight,
                      maxHeight: bucketRowHeight,
                      background: "#FFFFFF",
                      border: "none",
                      borderBottom: isLast ? "none" : "1px solid rgba(17,42,68,0.08)",
                      borderRadius: 0,
                      boxShadow: "none",
                      color: "#07172C",
                      padding: isPhone ? "7px 8px" : "10px 14px",
                      textAlign: "left",
                      overflow: "hidden",
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: isPhone ? 32 : 44,
                        height: isPhone ? 32 : 44,
                        borderRadius: isPhone ? 11 : 14,
                        display: "grid",
                        placeItems: "center",
                        background: tone.bg,
                        color: tone.text,
                        fontSize: isPhone ? 19 : 23,
                        fontWeight: 950,
                      }}
                    >
                      <GsnLegacyIcon name={icon} size={isPhone ? 24 : 34} />
                    </span>
                    <span style={{ minWidth: 0 }}>
                      <span
                        style={{
                          display: "block",
                          color: "#07172C",
                          fontSize: isPhone ? 14 : 20,
                          fontWeight: 950,
                          lineHeight: 1.16,
                        }}
                      >
                        {bucketTitle(bucket)}
                      </span>
                      {!isPhone ? (
                      <span
                        style={{
                          marginTop: 5,
                          color: "#465A72",
                          fontSize: 15,
                          fontWeight: 700,
                          lineHeight: 1.25,
                          overflow: "hidden",
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                        }}
                      >
                        {bucketDescription(bucket)}
                      </span>
                      ) : null}
                    </span>
                    <span
                      style={{
                        justifySelf: "center",
                        minWidth: isPhone ? 32 : 44,
                        minHeight: isPhone ? 32 : 44,
                        borderRadius: 999,
                        display: "grid",
                        placeItems: "center",
                        background: tone.bg,
                        color: tone.text,
                        fontWeight: 950,
                        fontSize: isPhone ? 15 : 19,
                      }}
                    >
                      {rows.length}
                    </span>
                    <span
                      aria-hidden="true"
                      style={{ color: "#07172C", fontSize: 26, fontWeight: 950 }}
                    >
                      <GsnLegacyIcon name="navigation" size={isPhone ? 17 : 22} />
                    </span>
                  </StableButton>
                );
              })}
            </div>
          )
        ) : null}
      </section>

      {selectedNotice ? (
        <section style={pageCard("#FFFFFF")}>
          <div style={sectionLabel()}>Selected item</div>
          <div style={{ marginTop: 8, color: "#07172C", fontSize: 22, fontWeight: 950 }}>
            {selectedNotice.title}
          </div>
          <div style={{ marginTop: 8, ...helperText() }}>
            {selectedNotice.detail}
          </div>
          {isRelayOfferNotice(selectedNotice) && !isActiveRelayOfferNotice(selectedNotice) ? (
            <div style={{ marginTop: 10, ...innerCard("#F8FBFF") }}>
              <div style={helperText()}>{relayOfferStatusText(selectedNotice)}</div>
            </div>
          ) : null}
          <div style={{ marginTop: 14, ...actionRow(isPhone) }}>
            {isActiveRelayOfferNotice(selectedNotice) || !isRelayOfferNotice(selectedNotice) ? (
              <StableCtaLink
                to={selectedNotice.ctaTo}
                kind="primary"
                stableHeight={52}
                debugId="notifications.selected.open"
                onClick={(event) => {
                  if (!isActiveRelayOfferNotice(selectedNotice)) {
                    event.preventDefault();
                    void openNoticeDestination(selectedNotice);
                    return;
                  }
                  event.preventDefault();
                  void handleRelayOfferAction(selectedNotice, "accept");
                }}
              >
                {notificationIconText(
                  "navigation",
                  isActiveRelayOfferNotice(selectedNotice)
                    ? "Help connect"
                    : selectedNotice.ctaLabel || "Open page"
                )}
              </StableCtaLink>
            ) : null}
            {(isActiveRelayOfferNotice(selectedNotice) || (!isRelayOfferNotice(selectedNotice) && selectedNotice.unread && /^\d+$/.test(safeStr(selectedNotice.id)))) ? (
              <SecondaryButton
                onClick={() =>
                  isActiveRelayOfferNotice(selectedNotice)
                    ? void handleRelayOfferAction(selectedNotice, "decline")
                    : void markAsRead(safeStr(selectedNotice.id))
                }
                stableHeight={52}
                debugId="notifications.selected.mark-read"
              >
                {notificationIconText("check", isActiveRelayOfferNotice(selectedNotice) ? "Not now" : "Mark as read")}
              </SecondaryButton>
            ) : null}
            <SubtleButton
              onClick={() => setSelectedNotice(null)}
              stableHeight={52}
              debugId="notifications.selected.close"
            >
              {notificationIconText("chevronUp", "Close")}
            </SubtleButton>
          </div>
        </section>
      ) : null}

      {selectedBucket ? (
        <section style={pageCard("#FFFFFF")}>
          <div style={sectionLabel()}>Open items in {bucketTitle(selectedBucket)}</div>

          <div style={{ marginTop: 14, display: "grid", gap: 10 }}>
            {selectedBucketRows.length === 0 ? (
              <div style={innerCard("#F8FBFF")}>
                <div style={helperText()}>
                  Nothing is waiting in this group right now.
                </div>
              </div>
            ) : (
              selectedBucketRows.map((notice) => (
                <div
                  key={`${selectedBucket}-${notice.id}`}
                  style={innerCard("#F8FBFF")}
                >
                  <div style={compactPanelTitle()}>{notice.title}</div>
                  <div style={{ marginTop: 8, ...helperText() }}>
                    {settings.notificationsMode === "detailed"
                      ? notice.detail
                      : truncateText(notice.detail, isPhone ? 130 : 170)}
                  </div>

                  <div style={{ marginTop: 12, ...actionRow(isPhone) }}>
                    <PrimaryButton
                      onClick={() => void handlePrimaryNoticeAction(notice)}
                      stableHeight={52}
                      debugId={`notifications.notice.${notice.id}.primary`}
                    >
                      {notificationIconText(
                        settings.openActionsDirectly ? "navigation" : "eye",
                        isActiveRelayOfferNotice(notice)
                          ? "Help connect"
                          : isRelayOfferNotice(notice)
                          ? "Review status"
                          : settings.openActionsDirectly
                          ? notice.ctaLabel
                          : "Review first"
                      )}
                    </PrimaryButton>

                    <StableCtaLink
                      to={notice.ctaTo}
                      stableHeight={52}
                      debugId={`notifications.notice.${notice.id}.open-page`}
                      onClick={(event) => {
                        if (!isRelayOfferNotice(notice)) {
                          event.preventDefault();
                          void openNoticeDestination(notice);
                          return;
                        }
                        event.preventDefault();
                        setSelectedNotice(notice as ActionableNotice);
                      }}
                    >
                      {notificationIconText("navigation", isRelayOfferNotice(notice) ? "Review offer" : "Open page")}
                    </StableCtaLink>

                    {(isActiveRelayOfferNotice(notice) || (!isRelayOfferNotice(notice) && notice.unread && /^\d+$/.test(safeStr(notice.id)))) ? (
                      <SubtleButton
                        onClick={() =>
                          isActiveRelayOfferNotice(notice)
                            ? void handleRelayOfferAction(notice, "decline")
                            : void markAsRead(safeStr(notice.id))
                        }
                        stableHeight={52}
                        debugId={`notifications.notice.${notice.id}.mark-read`}
                      >
                        {notificationIconText("check", isActiveRelayOfferNotice(notice) ? "Not now" : "Mark as read")}
                      </SubtleButton>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      ) : null}

      {!isPhone ? (
      <section
        style={{
          ...softCard("#EAF3FF"),
          display: "grid",
          gridTemplateColumns: isPhone
            ? "52px minmax(0, 1fr)"
            : "52px minmax(0, 1fr) 92px",
          gap: 14,
          alignItems: "center",
        }}
      >
        {notificationIconTile("shield", 52, "#DBEAFE", 14)}
        <div>
          <div
            style={{
              color: "#12304C",
              fontSize: isPhone ? 17 : 20,
              fontWeight: 950,
              lineHeight: 1.15,
            }}
          >
            Stay consistent. Build trust.
          </div>
          <div style={{ marginTop: 4, ...helperText() }}>
            Every action here helps your identity and community grow stronger.
          </div>
        </div>
        <div
          aria-hidden="true"
          style={{
            display: isPhone ? "none" : undefined,
            justifySelf: "end",
            opacity: 0.18,
          }}
        >
          <GsnLegacyIcon name="vault" size={78} />
        </div>
      </section>
      ) : null}

      {!isPhone || !collapsed.buckets ? (
      <section style={pageCard("#FFFFFF")}>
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
            <div style={sectionLabel()}>
              {isPhone ? "Past notifications" : "Recent notifications"}
            </div>
            {!isPhone ? (
              <div style={{ marginTop: 6, ...helperText() }}>
                Latest messages remain available without crowding the first screen.
              </div>
            ) : null}
          </div>

          <SubtleButton
            onClick={() => toggleSection("rawFeed")}
            style={collapseToggle()}
            stableHeight={48}
            debugId="notifications.toggle-raw-feed"
          >
            {notificationIconText(
              collapsed.rawFeed ? "chevronDown" : "chevronUp",
              collapsed.rawFeed ? "Open" : "Hide",
              20
            )}
          </SubtleButton>
        </div>

        {!collapsed.rawFeed ? (
          <div style={{ marginTop: 14, display: "grid", gap: 10 }}>
            {rawLoading ? (
              <div style={{ color: "#64748B", lineHeight: 1.8 }}>
                Loading recent notifications...
              </div>
            ) : rawFeed.length === 0 ? (
              <div style={innerCard("#F8FBFF")}>
                <div style={helperText()}>
                  No recent notification is shown right now.
                </div>
              </div>
            ) : (
              rawFeed.map((item) => (
                <StableCtaLink
                  key={`feed-${item.id}-${item.createdAt}`}
                  to={item.ctaTo}
                  kind="secondary"
                  fullWidth
                  stableHeight={isPhone ? 188 : 158}
                  debugId={`notifications.feed.${item.id}.open`}
                  onClick={(event) => {
                    if (isRelayOfferNotice(item)) {
                      event.preventDefault();
                      setSelectedBucket("actNow");
                      setSelectedNotice(rawRowToGuidanceNotice(item));
                      return;
                    }
                    event.preventDefault();
                    void openNoticeDestination(rawRowToGuidanceNotice(item));
                  }}
                  style={{
                    ...innerCard("#F8FBFF"),
                    display: "grid",
                    alignItems: "start",
                    justifyContent: "stretch",
                    gap: 0,
                    textAlign: "left",
                    color: "#07172C",
                    padding: 14,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 10,
                      alignItems: "start",
                    }}
                  >
                    <div style={compactPanelTitle()}>{item.title}</div>
                    <span style={{ ...badge(false), flexShrink: 0 }}>
                      {isRelayOfferNotice(item) ? "Review" : "Open"}
                    </span>
                  </div>
                  <div style={{ marginTop: 8, ...helperText() }}>
                    {settings.notificationsMode === "detailed"
                      ? item.detail
                      : truncateText(item.detail, isPhone ? 120 : 150)}
                  </div>
                  <div
                    style={{
                      marginTop: 8,
                      display: "flex",
                      gap: 8,
                      flexWrap: "wrap",
                    }}
                  >
                    <span style={badge(false)}>{item.kindLabel || item.kind}</span>
                    {item.unread ? (
                      <span style={badge(true)}>Unread</span>
                    ) : (
                      <span style={badge(false)}>Reviewed</span>
                    )}
                    <span style={badge(false)}>{safeDateTime(item.createdAt)}</span>
                  </div>
                </StableCtaLink>
              ))
            )}
          </div>
        ) : null}
      </section>
      ) : null}

      {!isPhone ? (
      <section style={pageCard("#FFFFFF")}>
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
            <div style={sectionLabel()}>What the labels mean</div>
            <div style={{ marginTop: 6, ...helperText() }}>
              Use this when you are not sure where to start.
            </div>
          </div>

          <SubtleButton
            onClick={() => toggleSection("reading")}
            style={collapseToggle()}
            stableHeight={48}
            debugId="notifications.toggle-reading"
          >
            {notificationIconText(
              collapsed.reading ? "chevronDown" : "chevronUp",
              collapsed.reading ? "Open" : "Hide",
              20
            )}
          </SubtleButton>
        </div>

        {!collapsed.reading ? (
          <div
            style={{
              marginTop: 14,
              display: "grid",
              gridTemplateColumns: isPhone ? "1fr" : "repeat(2, minmax(0, 1fr))",
              gap: 10,
            }}
          >
            {BUCKET_ORDER.map((bucket) => {
              const tone = bucketTone(bucket);
              return (
                <div key={`meaning-${bucket}`} style={innerCard(tone.bg)}>
                  <div
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 8,
                      color: tone.text,
                      fontSize: 16,
                      fontWeight: 950,
                      lineHeight: 1.2,
                    }}
                  >
                    <GsnLegacyIcon name={bucketIconName(bucket)} size={24} />
                    {bucketTitle(bucket)}
                  </div>
                  <div style={{ marginTop: 8, ...helperText() }}>
                    {bucketDescription(bucket)}
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
      </section>
      ) : null}
    </div>
  );
}
