import React from "react";
import { humanStatus } from "./statusLanguage";

type UnknownRecord = Record<string, unknown>;

type SetupPrimaryNextAction = UnknownRecord & {
  label?: unknown;
};

type SetupReadinessItem = UnknownRecord & {
  lane_key?: unknown;
  label?: unknown;
  ready?: unknown;
  next_step?: unknown;
  state?: unknown;
};

type SetupReadinessSurface = UnknownRecord & {
  items?: unknown;
  ready_total?: unknown;
  total?: unknown;
  blocked_total?: unknown;
  primary_next_action?: SetupPrimaryNextAction | null;
};

type SetupPlanStep = UnknownRecord & {
  step_key?: unknown;
  label?: unknown;
  completed?: unknown;
  missing_items?: unknown;
  requires_admin?: unknown;
};

type SetupPlanSurface = UnknownRecord & {
  steps?: unknown;
  completed_steps?: unknown;
  setup_phase?: unknown;
  primary_next_action?: SetupPrimaryNextAction | null;
};

type SetupIntelligenceCardsProps = {
  isBaseReadinessLoading?: boolean;
  isAdmin?: boolean;
  setupReadiness?: SetupReadinessSurface | null;
  setupPlan?: SetupPlanSurface | null;
  setupIntention?: string;
  selectedSettings?: Array<[string, string]>;
};

function cleanText(value: unknown, fallback = ""): string {
  const text = String(value ?? "").trim();
  return text || fallback;
}

function compactStatus(value: unknown): string {
  return humanStatus(value);
}

function countValue(value: unknown): string {
  const numberValue = Number(value ?? 0);
  return Number.isFinite(numberValue) ? String(numberValue) : "0";
}

function whiteCard(): React.CSSProperties {
  return {
    borderRadius: 24,
    background: "rgba(255,255,255,0.94)",
    border: "1px solid rgba(255,255,255,0.78)",
    boxShadow: "0 18px 42px rgba(6,20,38,0.10)",
    padding: 18,
    color: "#091B2E",
  };
}

function sectionLabel(): React.CSSProperties {
  return {
    fontSize: 12,
    color: "#506A82",
    fontWeight: 900,
    letterSpacing: 0,
    textTransform: "uppercase",
  };
}

function helperText(): React.CSSProperties {
  return {
    color: "#4F647A",
    fontSize: 14,
    lineHeight: 1.45,
  };
}

function statusBadge(status: unknown): React.CSSProperties {
  const text = compactStatus(status).toLowerCase();
  const warning =
    text.includes("draft") ||
    text.includes("quote") ||
    text.includes("not") ||
    text.includes("needs") ||
    text.includes("pending") ||
    text.includes("optional");
  const danger = text.includes("suspended") || text.includes("expired") || text.includes("closed");
  const palette = danger
    ? { bg: "rgba(153,27,27,0.10)", color: "#991B1B", border: "rgba(153,27,27,0.20)" }
    : warning
    ? { bg: "rgba(146,94,8,0.11)", color: "#925E08", border: "rgba(146,94,8,0.22)" }
    : { bg: "rgba(22,101,52,0.10)", color: "#166534", border: "rgba(22,101,52,0.22)" };

  return {
    display: "inline-flex",
    alignItems: "center",
    minHeight: 30,
    borderRadius: 999,
    padding: "6px 10px",
    background: palette.bg,
    color: palette.color,
    border: `1px solid ${palette.border}`,
    fontSize: 12,
    fontWeight: 900,
    textTransform: "capitalize",
  };
}

function setupReadinessItems(
  setupReadiness: SetupReadinessSurface | null | undefined
): SetupReadinessItem[] {
  return Array.isArray(setupReadiness?.items)
    ? (setupReadiness.items as SetupReadinessItem[])
    : [];
}

function setupPlanSteps(setupPlan: SetupPlanSurface | null | undefined): SetupPlanStep[] {
  return Array.isArray(setupPlan?.steps) ? (setupPlan.steps as SetupPlanStep[]) : [];
}

const SETUP_SCOPE_NOTE =
  "Setup guidance only: no membership, billing, authority, payment, public-page, money, or private-evidence changes.";

export default function CommunityDomainSetupIntelligenceCards({
  isBaseReadinessLoading = false,
  isAdmin = false,
  setupReadiness,
  setupPlan,
  setupIntention = "",
  selectedSettings = [],
}: SetupIntelligenceCardsProps): React.ReactElement {
  const blockedSetupReadinessItems = setupReadinessItems(setupReadiness).filter(
    (item) => !item.ready
  );
  const visibleSetupPlanSteps = setupPlanSteps(setupPlan);
  const openSetupPlanSteps = visibleSetupPlanSteps.filter((step) => !step.completed);
  const cleanIntention = cleanText(setupIntention);
  const intentionMentionsMemberAction =
    /\b(member|members|people|participant|participants)\b[\s\S]{0,80}\b(post|submit|contribute|invite|sell|buy|pay|vote|manage|organise|organize)\b/i.test(
      cleanIntention
    );
  const selectedSettingsAreRestricted =
    selectedSettings.length > 0 &&
    selectedSettings.every(([, value]) =>
      /^(off|admin only)$/i.test(cleanText(value))
    );
  const possibleIntentionMismatch =
    intentionMentionsMemberAction && selectedSettingsAreRestricted;

  return (
    <>
      <div style={whiteCard()}>
        <div style={{ display: "grid", gap: 10 }}>
          <div style={sectionLabel()}>Setup readiness</div>
          <h2 style={{ margin: 0, fontSize: 23, lineHeight: 1.12 }}>
            {isBaseReadinessLoading && !setupReadiness
              ? "Loading readiness checks"
              : setupReadiness
              ? `${countValue(setupReadiness.ready_total)} of ${countValue(
                  setupReadiness.total
                )} checks ready`
              : "Readiness is not available yet"}
          </h2>
          <div style={helperText()}>
            {isBaseReadinessLoading && !setupReadiness
              ? "GSN is loading the setup checklist while the main Community Domain dashboard remains usable."
              : setupReadiness
              ? `${countValue(
                  setupReadiness.blocked_total
                )} setup checks still need attention before this domain is ready.`
              : "GSN could not load the setup checklist for this view."}
          </div>
          {blockedSetupReadinessItems.length ? (
            <div style={{ display: "grid", gap: 8 }}>
              {blockedSetupReadinessItems.slice(0, 3).map((item) => (
                <div
                  key={cleanText(item.lane_key, cleanText(item.label, "setup-check"))}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "minmax(0, 1fr)",
                    gap: 10,
                    alignItems: "center",
                    borderRadius: 14,
                    border: "1px solid rgba(146,94,8,0.16)",
                    background: "rgba(255,247,226,0.62)",
                    padding: "10px 10px 10px 12px",
                  }}
                >
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: "block", fontWeight: 950 }}>
                      {cleanText(item.label, "Setup check")}
                    </span>
                    <span
                      style={{
                        display: "block",
                        color: "#4F647A",
                        fontSize: 12.5,
                        lineHeight: 1.45,
                        marginTop: 3,
                      }}
                    >
                      {cleanText(item.next_step, "Review this setup area before launch.")}
                    </span>
                  </span>
                  <span style={statusBadge(item.state)}>{compactStatus(item.state)}</span>
                </div>
              ))}
            </div>
          ) : setupReadiness ? (
            <div style={{ ...helperText(), fontSize: 13 }}>
              No setup blocker is visible in this readiness checklist.
            </div>
          ) : null}
          <div style={{ ...helperText(), fontSize: 13 }}>{SETUP_SCOPE_NOTE}</div>
        </div>
      </div>

      <div style={whiteCard()}>
        <div style={{ display: "grid", gap: 10 }}>
          <div style={sectionLabel()}>Intention and real settings</div>
          <h2 style={{ margin: 0, fontSize: 23, lineHeight: 1.12 }}>
            Check that the setup matches the community you described
          </h2>
          <div style={helperText()}>
            {cleanIntention
              ? cleanIntention
              : "No intended-community description is saved in the current setup draft yet."}
          </div>
          {selectedSettings.length ? (
            <div style={{ display: "grid", gap: 7 }}>
              {selectedSettings.slice(0, 6).map(([label, value]) => (
                <div
                  key={`community-setting-${label}`}
                  style={{
                    borderRadius: 13,
                    border: "1px solid rgba(9,27,46,0.10)",
                    background: "rgba(248,251,255,0.86)",
                    padding: "9px 10px",
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 10,
                    alignItems: "center",
                    flexWrap: "wrap",
                  }}
                >
                  <span style={{ fontWeight: 900 }}>{label}</span>
                  <span style={statusBadge(value)}>{value}</span>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ ...helperText(), fontSize: 13 }}>
              Current feature-policy settings are not available in this view.
            </div>
          )}
          <div
            style={{
              ...helperText(),
              fontSize: 13,
              borderRadius: 13,
              padding: "9px 10px",
              background: possibleIntentionMismatch
                ? "rgba(255,247,226,0.76)"
                : "rgba(240,253,244,0.72)",
              border: possibleIntentionMismatch
                ? "1px solid rgba(146,94,8,0.18)"
                : "1px solid rgba(22,101,52,0.14)",
            }}
          >
            {possibleIntentionMismatch
              ? "Possible mismatch: the description appears to expect member participation, while all visible feature settings are Off or Admin only. Review the existing feature-policy controls before applying changes."
              : cleanIntention
              ? "This bounded check found no obvious participation mismatch in the visible settings. That is not approval: an authorised organiser must still review each real setting before applying changes."
              : "First useful step: add a clear public profile or governance/services description, then compare it with the existing feature-policy controls."}
          </div>
          <div style={{ ...helperText(), fontSize: 13 }}>
            {isAdmin
              ? "You may review and change settings through the existing setup controls. This guidance has not changed them."
              : "Only an authorised organiser/admin may change these settings. This guidance is read-only for your current role."}
          </div>
          <div style={{ ...helperText(), fontSize: 13 }}>{SETUP_SCOPE_NOTE}</div>
        </div>
      </div>

      <div style={whiteCard()}>
        <div style={{ display: "grid", gap: 10 }}>
          <div style={sectionLabel()}>Setup plan</div>
          <h2 style={{ margin: 0, fontSize: 23, lineHeight: 1.12 }}>
            {isBaseReadinessLoading && !setupPlan
              ? "Loading setup plan"
              : setupPlan
              ? `${countValue(setupPlan.completed_steps)} of ${countValue(
                  visibleSetupPlanSteps.length
                )} steps complete`
              : "Setup plan is not available yet"}
          </h2>
          <div style={helperText()}>
            {isBaseReadinessLoading && !setupPlan
              ? "GSN is loading the setup plan while the main Community Domain dashboard remains usable."
              : setupPlan
              ? `Current phase: ${compactStatus(setupPlan.setup_phase)}. ${cleanText(
                  setupPlan.primary_next_action?.label,
                  "Review the next setup step with a Community Domain admin."
                )}.`
              : "GSN could not load the setup plan for this view."}
          </div>
          {openSetupPlanSteps.length ? (
            <div style={{ display: "grid", gap: 8 }}>
              {openSetupPlanSteps.slice(0, 3).map((step) => {
                const missingCount = Array.isArray(step.missing_items)
                  ? step.missing_items.length
                  : 0;
                return (
                  <div
                    key={cleanText(step.step_key, cleanText(step.label, "setup-step"))}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "minmax(0, 1fr)",
                      gap: 10,
                      alignItems: "center",
                      borderRadius: 14,
                      border: "1px solid rgba(9,27,46,0.10)",
                      background: "rgba(255,255,255,0.72)",
                      padding: "10px 10px 10px 12px",
                    }}
                  >
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: "block", fontWeight: 950 }}>
                        {cleanText(step.label, compactStatus(cleanText(step.step_key, "Setup step")))}
                      </span>
                      <span
                        style={{
                          display: "block",
                          color: "#4F647A",
                          fontSize: 12.5,
                          lineHeight: 1.45,
                          marginTop: 3,
                        }}
                      >
                        {missingCount
                          ? `${countValue(missingCount)} missing item${
                              missingCount === 1 ? "" : "s"
                            } before this step is complete.`
                          : "This step still needs owner/admin review before completion is relied on."}
                      </span>
                    </span>
                    <span style={statusBadge(step.requires_admin ? "admin guided" : "planning only")}>
                      {step.requires_admin ? "Admin" : "Planning only"}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : setupPlan ? (
            <div style={{ ...helperText(), fontSize: 13 }}>
              No open setup step is visible in this setup plan.
            </div>
          ) : null}
          <div style={{ ...helperText(), fontSize: 13 }}>{SETUP_SCOPE_NOTE}</div>
        </div>
      </div>
    </>
  );
}
