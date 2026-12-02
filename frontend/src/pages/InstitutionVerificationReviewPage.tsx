import React from "react";

import { entryFieldStyle, entryLabelStyle } from "../components/CommunityEntryShell";
import { StableButton, StableDisclosureSummary } from "../components/StableButton";
import {
  getOpenInstitutionCertificateVerificationReviews,
  resolveInstitutionCertificateVerificationReview,
  type InstitutionCertificateVerificationResolutionType,
  type InstitutionCertificateVerificationReviewItem,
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

type ResolutionOption = {
  type: InstitutionCertificateVerificationResolutionType;
  label: string;
  meaning: string;
  tone: "positive" | "caution" | "negative";
};

const RESOLUTION_OPTIONS: ResolutionOption[] = [
  {
    type: "confirmed_issued",
    label: "Confirmed issued",
    meaning: "The reviewed evidence supports changing the public result to issued by the institution.",
    tone: "positive",
  },
  {
    type: "not_confirmed",
    label: "Not confirmed",
    meaning: "The reviewed evidence still does not confirm the certificate record.",
    tone: "negative",
  },
  {
    type: "unable_to_verify",
    label: "Unable to verify",
    meaning: "The available information is still not enough to reach a reliable answer.",
    tone: "caution",
  },
  {
    type: "record_needs_correction",
    label: "Details need correction",
    meaning: "The supplied record details must be corrected before a reliable answer is possible.",
    tone: "caution",
  },
  {
    type: "withdrawn",
    label: "Withdraw the outcome",
    meaning: "Remove the previous outcome from use while preserving the response and review history.",
    tone: "negative",
  },
];

function clean(value: unknown): string {
  return String(value ?? "").trim();
}

function readableDate(value: unknown): string {
  const date = new Date(clean(value));
  if (!Number.isFinite(date.getTime())) return "Not recorded";
  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function responseLabel(value: unknown): string {
  const status = clean(value).toLowerCase();
  return {
    confirmed_issued: "Confirmed issued",
    not_confirmed: "Not confirmed",
    unable_to_verify: "Unable to verify",
    record_needs_correction: "Details need correction",
    withdrawn: "Withdrawn",
  }[status] || "No recorded response";
}

function selectedBackground(tone: ResolutionOption["tone"]): string {
  if (tone === "positive") return "#EEF9F1";
  if (tone === "caution") return "#FFF8E6";
  return "#FEF2F2";
}

function FactRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "minmax(108px, 0.42fr) minmax(0, 1fr)",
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

export default function InstitutionVerificationReviewPage() {
  const [reviews, setReviews] = React.useState<InstitutionCertificateVerificationReviewItem[]>([]);
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [resolution, setResolution] = React.useState<InstitutionCertificateVerificationResolutionType | "">("");
  const [reasonCode, setReasonCode] = React.useState("");
  const [privateNote, setPrivateNote] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [loadFailed, setLoadFailed] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [message, setMessage] = React.useState("");

  const activeReview = reviews[activeIndex] || null;

  const loadReviews = React.useCallback(async () => {
    setLoading(true);
    try {
      const response = await getOpenInstitutionCertificateVerificationReviews();
      const items = Array.isArray(response.items) ? response.items : [];
      setReviews(items);
      setActiveIndex((current) => Math.min(current, Math.max(0, items.length - 1)));
      setLoadFailed(false);
      setMessage("");
    } catch (error) {
      setReviews([]);
      setActiveIndex(0);
      setLoadFailed(true);
      setMessage(
        structuredErrorMessage(
          error,
          "Certificate review cases are not available right now. No outcome was changed."
        )
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  React.useEffect(() => {
    setResolution("");
    setReasonCode("");
    setPrivateNote("");
  }, [activeReview?.request_id]);

  async function resolveReview() {
    if (!activeReview || !resolution || !clean(reasonCode) || submitting) return;
    setSubmitting(true);
    setMessage("");
    try {
      await resolveInstitutionCertificateVerificationReview(activeReview.request_id, {
        resolution_type: resolution,
        reason_code: clean(reasonCode),
        private_note: clean(privateNote) || null,
      });
      setReviews((current) =>
        current.filter((item) => item.request_id !== activeReview.request_id)
      );
      setActiveIndex(0);
      setResolution("");
      setReasonCode("");
      setPrivateNote("");
      setMessage(
        "Review resolved. The public result was updated and the original response remains in history."
      );
    } catch (error) {
      setMessage(
        structuredErrorMessage(
          error,
          "The review was not resolved. Your selected outcome and note are still here."
        )
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main
      data-testid="institution-verification-review-page"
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
          boxShadow: gmfnBrand.shadows.hero,
          display: "grid",
          gap: 8,
        }}
      >
        <div style={{ ...brandSectionLabel(), color: gmfnBrand.colors.gold }}>
          Platform admin review
        </div>
        <h1 style={{ margin: 0, fontSize: "clamp(27px, 7vw, 38px)", lineHeight: 1.05 }}>
          Certificate review queue
        </h1>
        <p style={{ margin: 0, color: gmfnBrand.colors.darkMuted, fontSize: 15, lineHeight: 1.55 }}>
          A requester says the current institution result may be wrong. Review one case and record one final outcome.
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
            {loading ? "Checking reviews" : `${reviews.length} waiting`}
          </span>
        </div>
      </section>

      {message ? (
        <div role="status" style={{ ...brandSoftCard("#F8FBFF"), fontWeight: 800, display: "grid", gap: 10 }}>
          <span>{message}</span>
          {loadFailed ? (
            <StableButton kind="secondary" fullWidth onClick={loadReviews} debugId="institution-verification-reviews.retry-load">
              Try again
            </StableButton>
          ) : null}
        </div>
      ) : null}

      {!loading && !loadFailed && !activeReview ? (
        <section style={{ ...brandPageCard(), display: "grid", gap: 10, textAlign: "center" }}>
          <div style={{ fontSize: 22, fontWeight: 950 }}>No certificate reviews are waiting</div>
          <p style={{ margin: 0, ...brandHelperText() }}>
            New requester reviews will appear here. Completed reviews leave this queue.
          </p>
          <StableButton kind="secondary" fullWidth onClick={loadReviews} debugId="institution-verification-reviews.check-again">
            Check again
          </StableButton>
        </section>
      ) : null}

      {activeReview ? (
        <section style={{ ...brandPageCard(), display: "grid", gap: 14 }}>
          <header style={{ display: "grid", gap: 6 }}>
            <div style={brandSectionLabel()}>
              Review {activeIndex + 1} of {reviews.length}
            </div>
            <h2 style={{ margin: 0, fontSize: 24, lineHeight: 1.15 }}>
              {activeReview.institution_display_name}
            </h2>
            <p style={{ margin: 0, ...brandHelperText(), fontSize: 13 }}>
              The current public result is under review until this case is resolved.
            </p>
          </header>

          <div style={brandInnerCard("#FFFFFF")}>
            <FactRow label="Holder" value={activeReview.holder_entered_name} />
            <FactRow label="Award" value={activeReview.award_label} />
            <FactRow label="Reference ending" value={activeReview.certificate_reference_last4 ? `.... ${activeReview.certificate_reference_last4}` : "Not provided"} />
            <FactRow label="Original answer" value={responseLabel(activeReview.original_response?.response_type)} />
            <FactRow label="Review reason" value={activeReview.review?.reason_code} />
            <FactRow label="Review requested" value={readableDate(activeReview.review?.requested_at)} />
          </div>

          <details style={brandInnerCard("#F8FBFF")}>
            <StableDisclosureSummary
              debugId="institution-verification-reviews.private-context-toggle"
              stableHeight={48}
              style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: 10, alignItems: "center", fontWeight: 950 }}
            >
              <span>Open private review context</span>
              <span aria-hidden="true" style={{ color: gmfnBrand.colors.accentStrong, fontSize: 20 }}>+</span>
            </StableDisclosureSummary>
            <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
              <FactRow label="Requester note" value={activeReview.review?.private_note || "No private note"} />
              <FactRow label="Institution reason" value={activeReview.original_response?.safe_reason_code || "No short reason"} />
              <FactRow label="Institution note" value={activeReview.original_response?.private_note || "No private note"} />
              <FactRow label="Private evidence" value={activeReview.private_evidence_reference || "No private evidence reference"} />
              <p style={{ margin: 0, ...brandHelperText(), fontSize: 12 }}>
                This information is private. It must not appear on the public result.
              </p>
            </div>
          </details>

          {reviews.length > 1 ? (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <StableButton kind="soft" disabled={activeIndex === 0 || submitting} onClick={() => setActiveIndex((index) => Math.max(0, index - 1))} debugId="institution-verification-reviews.previous">
                Previous
              </StableButton>
              <StableButton kind="soft" disabled={activeIndex >= reviews.length - 1 || submitting} onClick={() => setActiveIndex((index) => Math.min(reviews.length - 1, index + 1))} debugId="institution-verification-reviews.next">
                Next
              </StableButton>
            </div>
          ) : null}

          <section style={{ ...brandSoftCard("#F8FBFF"), display: "grid", gap: 12 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 20 }}>What should the public result show?</h3>
              <p style={{ margin: "5px 0 0", ...brandHelperText(), fontSize: 13 }}>
                Choosing an option does not change the result. The change happens only when you resolve the review.
              </p>
            </div>

            <div style={{ display: "grid", gap: 9 }}>
              {RESOLUTION_OPTIONS.map((option) => {
                const selected = resolution === option.type;
                return (
                  <label
                    key={option.type}
                    style={{
                      ...brandInnerCard(selected ? selectedBackground(option.tone) : "#FFFFFF"),
                      minHeight: 76,
                      display: "grid",
                      gridTemplateColumns: "24px minmax(0, 1fr)",
                      gap: 10,
                      alignItems: "start",
                      border: selected ? `2px solid ${gmfnBrand.colors.accentStrong}` : `1px solid ${gmfnBrand.colors.lineStrong}`,
                      cursor: submitting ? "default" : "pointer",
                    }}
                  >
                    <input
                      type="radio"
                      name={`institution-verification-review-${activeReview.request_id}`}
                      value={option.type}
                      checked={selected}
                      disabled={submitting}
                      onChange={() => setResolution(option.type)}
                      style={{ width: 20, height: 20, margin: "2px 0 0", accentColor: gmfnBrand.colors.accentStrong }}
                    />
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: "block", fontSize: 16, fontWeight: 950, lineHeight: 1.2 }}>{option.label}</span>
                      <span style={{ display: "block", marginTop: 4, ...brandHelperText(), fontSize: 12, lineHeight: 1.42 }}>{option.meaning}</span>
                    </span>
                  </label>
                );
              })}
            </div>

            <label style={entryLabelStyle}>
              Resolution reason
              <input
                value={reasonCode}
                maxLength={80}
                onChange={(event) => setReasonCode(event.target.value)}
                placeholder="For example: institution rechecked the record"
                style={entryFieldStyle}
              />
            </label>

            <details style={brandInnerCard("#FFFFFF")}>
              <StableDisclosureSummary
                debugId="institution-verification-reviews.resolution-note-toggle"
                stableHeight={48}
                style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: 10, alignItems: "center", fontWeight: 950 }}
              >
                <span>Add a private resolution note</span>
                <span aria-hidden="true" style={{ color: gmfnBrand.colors.accentStrong, fontSize: 20 }}>+</span>
              </StableDisclosureSummary>
              <label style={{ ...entryLabelStyle, marginTop: 12 }}>
                Private admin note (optional)
                <textarea
                  value={privateNote}
                  maxLength={1000}
                  rows={4}
                  onChange={(event) => setPrivateNote(event.target.value)}
                  placeholder="Record private context for the review history."
                  style={{ ...entryFieldStyle, resize: "vertical" }}
                />
              </label>
            </details>

            <p style={{ margin: 0, color: gmfnBrand.colors.inkSoft, fontSize: 13, lineHeight: 1.5, fontWeight: 800 }}>
              Resolving updates the public projection without deleting the original institution response or review history.
            </p>
            <StableButton
              kind="primary"
              fullWidth
              busy={submitting}
              busyLabel="Resolving review..."
              disabled={!resolution || !clean(reasonCode) || submitting}
              onClick={resolveReview}
              debugId="institution-verification-reviews.resolve"
            >
              {resolution && clean(reasonCode) ? "Resolve review" : "Choose outcome and add reason"}
            </StableButton>
          </section>
        </section>
      ) : null}
    </main>
  );
}
