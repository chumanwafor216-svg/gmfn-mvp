import React from "react";

import AuthorityResponseChoices, {
  type AuthorityResponseOption,
} from "../components/AuthorityResponseChoices";
import { entryFieldStyle, entryLabelStyle } from "../components/CommunityEntryShell";
import { StableButton, StableDisclosureSummary } from "../components/StableButton";
import {
  getMyInstitutionCertificateVerificationTasks,
  respondToInstitutionCertificateVerificationTask,
  type InstitutionCertificateVerificationRequestItem,
  type InstitutionCertificateVerificationResponseType,
} from "../lib/api";
import { structuredErrorMessage } from "../lib/structuredErrors";
import {
  brandBadge,
  brandHelperText,
  brandInnerCard,
  brandPageCard,
  brandSectionLabel,
  brandSoftCard,
  gmfnBrand,
} from "../styles/gmfnBrand";

const RESPONSE_OPTIONS: AuthorityResponseOption[] = [
  {
    type: "confirmed_issued",
    label: "Issued by us",
    meaning: "Your institution's records confirm that it issued this certificate.",
    tone: "positive",
  },
  {
    type: "not_confirmed",
    label: "Not confirmed",
    meaning: "Your institution checked but did not confirm this certificate record.",
    tone: "negative",
  },
  {
    type: "unable_to_verify",
    label: "Cannot verify",
    meaning: "The information supplied is not enough to reach a result.",
    tone: "caution",
  },
  {
    type: "record_needs_correction",
    label: "Details need correction",
    meaning: "The requester needs to correct one or more supplied record details.",
    tone: "caution",
  },
];

function clean(value: unknown): string {
  return String(value ?? "").trim();
}

function readableDate(value: unknown): string {
  const date = new Date(clean(value));
  if (!Number.isFinite(date.getTime())) return "Not provided";
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function EvidenceRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "minmax(112px, 0.42fr) minmax(0, 1fr)",
        gap: 10,
        padding: "10px 0",
        borderBottom: `1px solid ${gmfnBrand.colors.line}`,
      }}
    >
      <span style={{ color: gmfnBrand.colors.label, fontSize: 12, fontWeight: 900 }}>
        {label}
      </span>
      <span
        style={{
          color: gmfnBrand.colors.ink,
          fontSize: 14,
          fontWeight: 800,
          overflowWrap: "anywhere",
        }}
      >
        {value || "Not provided"}
      </span>
    </div>
  );
}

export default function InstitutionVerificationTaskPage() {
  const [tasks, setTasks] = React.useState<
    InstitutionCertificateVerificationRequestItem[]
  >([]);
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [selectedResponse, setSelectedResponse] = React.useState<
    InstitutionCertificateVerificationResponseType | ""
  >("");
  const [safeReason, setSafeReason] = React.useState("");
  const [privateNote, setPrivateNote] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [loadFailed, setLoadFailed] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [message, setMessage] = React.useState("");

  const activeTask = tasks[activeIndex] || null;

  const loadTasks = React.useCallback(async () => {
    setLoading(true);
    try {
      const response = await getMyInstitutionCertificateVerificationTasks();
      const items = Array.isArray(response.items) ? response.items : [];
      setTasks(items);
      setActiveIndex((current) =>
        Math.min(current, Math.max(0, items.length - 1))
      );
      setLoadFailed(false);
      setMessage("");
    } catch (error) {
      setTasks([]);
      setActiveIndex(0);
      setLoadFailed(true);
      setMessage(
        structuredErrorMessage(
          error,
          "Certificate checks are not available right now. No response was recorded."
        )
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  React.useEffect(() => {
    setSelectedResponse("");
    setSafeReason("");
    setPrivateNote("");
  }, [activeTask?.request_id]);

  async function sendResponse() {
    if (!activeTask || !selectedResponse || submitting) return;
    setSubmitting(true);
    setMessage("");
    try {
      await respondToInstitutionCertificateVerificationTask(activeTask.request_id, {
        response_type: selectedResponse,
        safe_reason_code: clean(safeReason) || null,
        private_note: clean(privateNote) || null,
      });
      setTasks((current) =>
        current.filter((item) => item.request_id !== activeTask.request_id)
      );
      setActiveIndex(0);
      setSelectedResponse("");
      setSafeReason("");
      setPrivateNote("");
      setMessage(
        "Institution response recorded. The requester can now see the privacy-safe outcome."
      );
    } catch (error) {
      setMessage(
        structuredErrorMessage(
          error,
          "The response was not recorded. Check the task status and try again."
        )
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main
      data-testid="institution-verification-task-page"
      style={{
        width: "min(100%, 760px)",
        margin: "0 auto",
        display: "grid",
        gap: 14,
        padding: "4px 10px 30px",
        boxSizing: "border-box",
        color: gmfnBrand.colors.ink,
      }}
    >
      <section
        style={{
          borderRadius: 24,
          padding: "22px 20px",
          background: gmfnBrand.gradients.hero,
          color: gmfnBrand.colors.darkText,
          boxShadow:
            "0 0 0 1px rgba(88,220,255,0.52), 0 0 24px rgba(41,202,255,0.18), 0 0 38px rgba(139,92,246,0.12), 0 28px 58px rgba(2,12,27,0.28)",
          display: "grid",
          gap: 8,
        }}
      >
        <div style={{ ...brandSectionLabel(), color: gmfnBrand.colors.gold }}>
          Authorised institution task
        </div>
        <h1
          style={{
            margin: 0,
            fontSize: "clamp(27px, 7vw, 38px)",
            lineHeight: 1.05,
          }}
        >
          Certificate checks to answer
        </h1>
        <p
          style={{
            margin: 0,
            color: gmfnBrand.colors.darkMuted,
            fontSize: 15,
            lineHeight: 1.55,
          }}
        >
          Check the institution record carefully. Choose one answer and send it once.
        </p>
        <div>
          <span
            style={{
              ...brandBadge(true),
              color: gmfnBrand.colors.darkText,
              borderColor: "rgba(255,255,255,0.22)",
              background: "rgba(255,255,255,0.10)",
            }}
          >
            {loading ? "Checking tasks" : `${tasks.length} waiting`}
          </span>
        </div>
      </section>

      {message ? (
        <div
          role="status"
          style={{
            ...brandSoftCard("#F8FBFF"),
            color: gmfnBrand.colors.inkSoft,
            fontWeight: 800,
            display: "grid",
            gap: 10,
          }}
        >
          <span>{message}</span>
          {loadFailed ? (
            <StableButton
              kind="secondary"
              fullWidth
              onClick={loadTasks}
              debugId="institution-verification-tasks.retry-load"
            >
              Try again
            </StableButton>
          ) : null}
        </div>
      ) : null}

      {!loading && !loadFailed && !activeTask ? (
        <section
          style={{
            ...brandPageCard(),
            display: "grid",
            gap: 10,
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: 22, fontWeight: 950 }}>
            No certificate checks need your answer
          </div>
          <p style={{ margin: 0, ...brandHelperText() }}>
            You are up to date. New requests will appear here only while your institution
            authority is active.
          </p>
          <StableButton
            kind="secondary"
            fullWidth
            onClick={loadTasks}
            debugId="institution-verification-tasks.check-again"
          >
            Check again
          </StableButton>
        </section>
      ) : null}

      {activeTask ? (
        <section style={{ ...brandPageCard(), display: "grid", gap: 14 }}>
          <header style={{ display: "grid", gap: 6 }}>
            <div style={brandSectionLabel()}>
              Request {activeIndex + 1} of {tasks.length}
            </div>
            <h2 style={{ margin: 0, fontSize: 24, lineHeight: 1.15 }}>
              {activeTask.institution_display_name}
            </h2>
            <p style={{ margin: 0, ...brandHelperText(), fontSize: 13 }}>
              Requested for: {activeTask.purpose}
            </p>
          </header>

          <div style={brandInnerCard("#FFFFFF")}>
            <EvidenceRow label="Certificate holder" value={activeTask.holder_entered_name} />
            <EvidenceRow label="Award" value={activeTask.award_label} />
            <EvidenceRow
              label="Programme"
              value={activeTask.program_label || "Not provided"}
            />
            <EvidenceRow
              label="Reference ending"
              value={
                activeTask.certificate_reference_last4
                  ? `•••• ${activeTask.certificate_reference_last4}`
                  : "Not provided"
              }
            />
            <EvidenceRow
              label="Issue date"
              value={
                activeTask.issue_date
                  ? readableDate(activeTask.issue_date)
                  : "Not provided"
              }
            />
            <EvidenceRow
              label="Request expires"
              value={readableDate(activeTask.expires_at)}
            />
            {activeTask.private_evidence_reference ? (
              <EvidenceRow
                label="Private evidence"
                value={activeTask.private_evidence_reference}
              />
            ) : null}
          </div>

          {tasks.length > 1 ? (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 10,
              }}
            >
              <StableButton
                kind="soft"
                disabled={activeIndex === 0 || submitting}
                onClick={() =>
                  setActiveIndex((index) => Math.max(0, index - 1))
                }
                debugId="institution-verification-tasks.previous"
              >
                Previous
              </StableButton>
              <StableButton
                kind="soft"
                disabled={activeIndex >= tasks.length - 1 || submitting}
                onClick={() =>
                  setActiveIndex((index) =>
                    Math.min(tasks.length - 1, index + 1)
                  )
                }
                debugId="institution-verification-tasks.next"
              >
                Next
              </StableButton>
            </div>
          ) : null}

          <section
            style={{
              ...brandSoftCard("#F8FBFF"),
              display: "grid",
              gap: 12,
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: 20 }}>
                What do your records show?
              </h3>
              <p
                style={{
                  margin: "5px 0 0",
                  ...brandHelperText(),
                  fontSize: 13,
                }}
              >
                Choose one answer. Nothing is recorded until you press Send institution
                response.
              </p>
            </div>
            <AuthorityResponseChoices
              name={`institution-verification-response-${activeTask.request_id}`}
              value={selectedResponse}
              options={RESPONSE_OPTIONS}
              disabled={submitting}
              onChange={setSelectedResponse}
            />

            <details style={brandInnerCard("#FFFFFF")}>
              <StableDisclosureSummary
                debugId="institution-verification-tasks.private-note-toggle"
                stableHeight={48}
                style={{
                  display: "grid",
                  gridTemplateColumns: "minmax(0, 1fr) auto",
                  gap: 10,
                  alignItems: "center",
                  color: gmfnBrand.colors.ink,
                  fontWeight: 950,
                }}
              >
                <span>Add a private note</span>
                <span
                  aria-hidden="true"
                  style={{ color: gmfnBrand.colors.accentStrong, fontSize: 20 }}
                >
                  +
                </span>
              </StableDisclosureSummary>
              <div style={{ marginTop: 12, display: "grid", gap: 12 }}>
                <label style={entryLabelStyle}>
                  Short reason (optional)
                  <input
                    value={safeReason}
                    maxLength={80}
                    onChange={(event) => setSafeReason(event.target.value)}
                    placeholder="For example: reference not found"
                    style={entryFieldStyle}
                  />
                </label>
                <label style={entryLabelStyle}>
                  Private institution note (optional)
                  <textarea
                    value={privateNote}
                    maxLength={1000}
                    rows={4}
                    onChange={(event) => setPrivateNote(event.target.value)}
                    placeholder="Add internal context that should not appear on the public result."
                    style={{ ...entryFieldStyle, resize: "vertical" }}
                  />
                </label>
                <p
                  style={{
                    margin: 0,
                    ...brandHelperText(),
                    fontSize: 12,
                  }}
                >
                  The private note is not shown on the public verification result.
                </p>
              </div>
            </details>

            <div style={{ display: "grid", gap: 9 }}>
              <p
                style={{
                  margin: 0,
                  color: gmfnBrand.colors.inkSoft,
                  fontSize: 13,
                  lineHeight: 1.5,
                  fontWeight: 800,
                }}
              >
                This response is recorded once. It is the institution's response, not a
                guarantee by GSN.
              </p>
              <StableButton
                kind="primary"
                fullWidth
                busy={submitting}
                busyLabel="Sending response..."
                disabled={!selectedResponse || submitting}
                onClick={sendResponse}
                debugId="institution-verification-tasks.send-response"
              >
                {selectedResponse
                  ? "Send institution response"
                  : "Choose an answer"}
              </StableButton>
            </div>
          </section>
        </section>
      ) : null}
    </main>
  );
}
