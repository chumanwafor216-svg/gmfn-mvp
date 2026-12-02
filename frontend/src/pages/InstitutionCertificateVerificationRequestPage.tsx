import React from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { entryFieldStyle, entryLabelStyle } from "../components/CommunityEntryShell";
import { StableButton, StableDisclosureSummary } from "../components/StableButton";
import {
  createInstitutionCertificateVerificationRequest,
  getMyInstitutionCertificateVerificationRequests,
  requestInstitutionCertificateVerificationReview,
  searchPublicEntrepreneurMarketDirectory,
  type InstitutionCertificateVerificationRequestItem,
  type PublicEntrepreneurMarketDirectoryItem,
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

type SelectedInstitution = {
  profileId: string;
  name: string;
};

function clean(value: unknown): string {
  return String(value ?? "").trim();
}

function statusLabel(value: unknown): string {
  const status = clean(value).toLowerCase();
  return {
    pending: "Waiting for the institution",
    confirmed_issued: "Institution confirmed it issued the record",
    not_confirmed: "Institution did not confirm the record",
    unable_to_verify: "Institution could not verify it",
    record_needs_correction: "Record details need correction",
    expired: "Request expired",
    under_review: "Under review",
    withdrawn: "Outcome withdrawn",
  }[status] || "Status unavailable";
}

function shortDate(value: unknown): string {
  const date = new Date(clean(value));
  if (!Number.isFinite(date.getTime())) return "";
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function institutionFromDirectory(
  item: PublicEntrepreneurMarketDirectoryItem
): SelectedInstitution | null {
  const capability = item.certificate_verification;
  const profileId = clean(capability?.institution_profile_public_id);
  if (!capability?.available || !profileId) return null;
  return { profileId, name: clean(item.display_name) || "Issuing institution" };
}

export default function InstitutionCertificateVerificationRequestPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialProfileId = clean(searchParams.get("institution_profile_id"));
  const initialName = clean(searchParams.get("institution_name"));
  const [selectedInstitution, setSelectedInstitution] = React.useState<SelectedInstitution | null>(
    initialProfileId
      ? { profileId: initialProfileId, name: initialName || "Selected issuing institution" }
      : null
  );
  const [institutionQuery, setInstitutionQuery] = React.useState(initialName);
  const [directoryItems, setDirectoryItems] = React.useState<PublicEntrepreneurMarketDirectoryItem[]>([]);
  const [directoryBusy, setDirectoryBusy] = React.useState(false);
  const [directoryMessage, setDirectoryMessage] = React.useState("");
  const [holderName, setHolderName] = React.useState("");
  const [certificateReference, setCertificateReference] = React.useState("");
  const [awardLabel, setAwardLabel] = React.useState("");
  const [purpose, setPurpose] = React.useState("");
  const [programLabel, setProgramLabel] = React.useState("");
  const [issueDate, setIssueDate] = React.useState("");
  const [evidenceReference, setEvidenceReference] = React.useState("");
  const [expiresInDays, setExpiresInDays] = React.useState("7");
  const [requests, setRequests] = React.useState<InstitutionCertificateVerificationRequestItem[]>([]);
  const [requestsMessage, setRequestsMessage] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [submitMessage, setSubmitMessage] = React.useState("");
  const [reviewReasonById, setReviewReasonById] = React.useState<Record<string, string>>({});
  const [reviewNoteById, setReviewNoteById] = React.useState<Record<string, string>>({});
  const [reviewBusyId, setReviewBusyId] = React.useState("");
  const [reviewMessageById, setReviewMessageById] = React.useState<Record<string, string>>({});

  const canSubmit = Boolean(
    selectedInstitution &&
      clean(holderName).length >= 2 &&
      clean(certificateReference).length >= 3 &&
      clean(awardLabel).length >= 2 &&
      clean(purpose).length >= 3
  );

  const loadRequests = React.useCallback(async () => {
    try {
      const response = await getMyInstitutionCertificateVerificationRequests();
      setRequests(Array.isArray(response.items) ? response.items : []);
      setRequestsMessage("");
    } catch (error) {
      setRequests([]);
      setRequestsMessage(
        structuredErrorMessage(
          error,
          "Your certificate checks are not available right now."
        )
      );
    }
  }, []);

  React.useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  async function searchInstitutions() {
    const query = clean(institutionQuery);
    if (query.length < 2) {
      setDirectoryMessage("Type at least two letters from the institution name.");
      return;
    }
    setDirectoryBusy(true);
    setDirectoryMessage("");
    try {
      const response = await searchPublicEntrepreneurMarketDirectory({
        q: query,
        entry_type: "institution",
        limit: 5,
      });
      const items = Array.isArray(response.items) ? response.items : [];
      setDirectoryItems(items);
      setDirectoryMessage(
        items.length
          ? "Choose the institution that issued the certificate."
          : "No connected institution matched this search. Check the spelling or ask the institution whether it uses GSN certificate checks."
      );
    } catch (error) {
      setDirectoryItems([]);
      setDirectoryMessage(
        structuredErrorMessage(
          error,
          "Institution search is not available right now. No institution was selected."
        )
      );
    } finally {
      setDirectoryBusy(false);
    }
  }

  async function submitRequest(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedInstitution || !canSubmit || submitting) return;
    setSubmitting(true);
    setSubmitMessage("");
    try {
      const response = await createInstitutionCertificateVerificationRequest({
        institution_profile_public_id: selectedInstitution.profileId,
        holder_entered_name: clean(holderName),
        certificate_reference: clean(certificateReference),
        award_label: clean(awardLabel),
        program_label: clean(programLabel) || null,
        issue_date: clean(issueDate) || null,
        private_evidence_reference: clean(evidenceReference) || null,
        purpose: clean(purpose),
        expires_in_days: Math.max(1, Math.min(30, Number(expiresInDays) || 7)),
      });
      setSubmitMessage(
        `Request sent to ${response.request.institution_display_name}. This means the institution has been asked; it has not answered yet.`
      );
      setHolderName("");
      setCertificateReference("");
      setAwardLabel("");
      setPurpose("");
      setProgramLabel("");
      setIssueDate("");
      setEvidenceReference("");
      setExpiresInDays("7");
      await loadRequests();
    } catch (error) {
      setSubmitMessage(
        structuredErrorMessage(
          error,
          "The request was not sent. Your details are still here so you can check them and try again."
        )
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function askForReview(item: InstitutionCertificateVerificationRequestItem) {
    const requestId = clean(item.request_id);
    const reasonCode = clean(reviewReasonById[requestId]);
    if (!requestId || !reasonCode || reviewBusyId) {
      if (requestId && !reasonCode) {
        setReviewMessageById((current) => ({
          ...current,
          [requestId]: "Choose why you are asking for review.",
        }));
      }
      return;
    }
    setReviewBusyId(requestId);
    setReviewMessageById((current) => ({ ...current, [requestId]: "" }));
    try {
      await requestInstitutionCertificateVerificationReview(requestId, {
        reason_code: reasonCode,
        private_note: clean(reviewNoteById[requestId]) || null,
      });
      setReviewMessageById((current) => ({
        ...current,
        [requestId]: "Review requested. The public result now shows that this check is under review.",
      }));
      await loadRequests();
    } catch (error) {
      setReviewMessageById((current) => ({
        ...current,
        [requestId]: structuredErrorMessage(
          error,
          "The review request was not sent. Your note is still here so you can try again."
        ),
      }));
    } finally {
      setReviewBusyId("");
    }
  }

  return (
    <main
      data-testid="institution-certificate-verification-request-page"
      style={{
        width: "min(100%, 760px)",
        margin: "0 auto",
        display: "grid",
        gap: 14,
        padding: "4px 10px 28px",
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
        <div style={{ ...brandSectionLabel(), color: gmfnBrand.colors.gold }}>Institution verification</div>
        <h1 style={{ margin: 0, fontSize: "clamp(27px, 7vw, 38px)", lineHeight: 1.05 }}>
          Ask the issuing institution
        </h1>
        <p style={{ margin: 0, color: gmfnBrand.colors.darkMuted, lineHeight: 1.55, fontWeight: 720 }}>
          Send the certificate details to an authorised institution officer for a recorded answer.
        </p>
        <p style={{ margin: 0, color: "#F7D983", fontSize: 13, lineHeight: 1.45, fontWeight: 820 }}>
          GSN carries the request and records the answer. GSN does not guarantee the certificate.
        </p>
      </section>

      <form onSubmit={submitRequest} style={{ ...brandPageCard(), display: "grid", gap: 14 }}>
        <div>
          <div style={brandSectionLabel()}>Issuing institution</div>
          <h2 style={{ margin: "5px 0 0", fontSize: 22 }}>Who should answer?</h2>
        </div>

        {selectedInstitution ? (
          <div style={{ ...brandSoftCard("#EFF8F2"), display: "grid", gap: 9 }}>
            <div style={{ fontWeight: 950, fontSize: 18 }}>{selectedInstitution.name}</div>
            <div style={{ ...brandHelperText(), margin: 0 }}>
              GSN will send this request only if the institution still has an active authorised officer.
            </div>
            <StableButton
              type="button"
              kind="soft"
              stableHeight={44}
              onClick={() => {
                setSelectedInstitution(null);
                setDirectoryItems([]);
                setSubmitMessage("");
              }}
              debugId="institution-verification.change-institution"
            >
              Change institution
            </StableButton>
          </div>
        ) : (
          <div style={{ ...brandSoftCard(), display: "grid", gap: 10 }}>
            <label style={entryLabelStyle}>
              Institution name
              <input
                value={institutionQuery}
                onChange={(event) => setInstitutionQuery(event.target.value)}
                placeholder="For example, Enugu Skills Institute"
                style={entryFieldStyle}
              />
            </label>
            <StableButton
              type="button"
              kind="secondary"
              fullWidth
              stableHeight={48}
              busy={directoryBusy}
              busyLabel="Searching"
              onClick={() => void searchInstitutions()}
              debugId="institution-verification.search"
            >
              Find institution
            </StableButton>
            {directoryMessage ? <div style={brandHelperText()}>{directoryMessage}</div> : null}
            {directoryItems.map((item) => {
              const selection = institutionFromDirectory(item);
              return (
                <div key={item.publication_public_id} style={{ ...brandInnerCard(), display: "grid", gap: 7 }}>
                  <div style={{ fontWeight: 950 }}>{item.display_name}</div>
                  {item.summary ? <div style={brandHelperText()}>{item.summary}</div> : null}
                  {selection ? (
                    <StableButton
                      type="button"
                      kind="primary"
                      stableHeight={44}
                      onClick={() => {
                        setSelectedInstitution(selection);
                        setDirectoryItems([]);
                        setDirectoryMessage("");
                      }}
                      debugId={`institution-verification.select.${item.entry_public_id}`}
                    >
                      Choose this institution
                    </StableButton>
                  ) : (
                    <div style={brandBadge(false)}>Certificate checks are not available here</div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div>
          <div style={brandSectionLabel()}>Certificate details</div>
          <h2 style={{ margin: "5px 0 0", fontSize: 22 }}>What should the institution check?</h2>
        </div>

        <label style={entryLabelStyle}>
          Name written on the certificate
          <input value={holderName} onChange={(event) => setHolderName(event.target.value)} style={entryFieldStyle} />
        </label>
        <label style={entryLabelStyle}>
          Certificate or reference number
          <input
            value={certificateReference}
            onChange={(event) => setCertificateReference(event.target.value)}
            autoCapitalize="characters"
            style={entryFieldStyle}
          />
        </label>
        <label style={entryLabelStyle}>
          Award or certificate name
          <input value={awardLabel} onChange={(event) => setAwardLabel(event.target.value)} style={entryFieldStyle} />
        </label>
        <label style={entryLabelStyle}>
          Why do you need this check?
          <textarea
            value={purpose}
            onChange={(event) => setPurpose(event.target.value)}
            placeholder="For example, before offering work"
            rows={3}
            style={{ ...entryFieldStyle, minHeight: 92, resize: "vertical" }}
          />
        </label>

        <details style={brandSoftCard()}>
          <StableDisclosureSummary
            debugId="institution-verification.optional-details"
            stableHeight={48}
            style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}
          >
            <span style={{ fontWeight: 950 }}>Add details</span>
            <span style={brandBadge(false)}>Optional</span>
          </StableDisclosureSummary>
          <div style={{ display: "grid", gap: 12, paddingTop: 12 }}>
            <label style={entryLabelStyle}>
              Programme or course
              <input value={programLabel} onChange={(event) => setProgramLabel(event.target.value)} style={entryFieldStyle} />
            </label>
            <label style={entryLabelStyle}>
              Issue date
              <input type="date" value={issueDate} onChange={(event) => setIssueDate(event.target.value)} style={entryFieldStyle} />
            </label>
            <label style={entryLabelStyle}>
              Supporting evidence reference or link
              <input
                value={evidenceReference}
                onChange={(event) => setEvidenceReference(event.target.value)}
                placeholder="Keep sensitive documents outside this field"
                style={entryFieldStyle}
              />
            </label>
            <label style={entryLabelStyle}>
              Give the institution this many days
              <select value={expiresInDays} onChange={(event) => setExpiresInDays(event.target.value)} style={entryFieldStyle}>
                <option value="3">3 days</option>
                <option value="7">7 days</option>
                <option value="14">14 days</option>
                <option value="30">30 days</option>
              </select>
            </label>
          </div>
        </details>

        {submitMessage ? (
          <div style={{ ...brandInnerCard(submitMessage.startsWith("Request sent") ? "#EFF8F2" : "#FFF7ED"), fontWeight: 800, lineHeight: 1.55 }}>
            {submitMessage}
          </div>
        ) : null}

        <StableButton
          type="submit"
          kind="primary"
          fullWidth
          stableHeight={56}
          disabled={!canSubmit}
          busy={submitting}
          busyLabel="Sending request"
          debugId="institution-verification.send-request"
        >
          Send verification request
        </StableButton>
      </form>

      <details style={brandPageCard()}>
        <StableDisclosureSummary
          debugId="institution-verification.my-checks"
          stableHeight={52}
          style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}
        >
          <span style={{ fontWeight: 950, fontSize: 18 }}>My certificate checks</span>
          <span style={brandBadge(requests.length > 0)}>{requests.length}</span>
        </StableDisclosureSummary>
        <div style={{ display: "grid", gap: 10, paddingTop: 12 }}>
          {requestsMessage ? <div style={brandHelperText()}>{requestsMessage}</div> : null}
          {!requestsMessage && requests.length === 0 ? (
            <div style={brandHelperText()}>You have not sent a certificate check yet.</div>
          ) : null}
          {requests.map((item) => {
            const requestId = clean(item.request_id);
            const canRequestReview =
              clean(item.status).toLowerCase() === "responded" &&
              !["under_review", "withdrawn"].includes(clean(item.outcome_status).toLowerCase());
            return (
            <article key={item.request_id} style={{ ...brandInnerCard(), display: "grid", gap: 9 }}>
              <div style={{ fontWeight: 950 }}>{item.institution_display_name}</div>
              <div style={{ color: gmfnBrand.colors.inkSoft, fontWeight: 820 }}>{item.award_label}</div>
              <div style={brandBadge(item.outcome_status === "confirmed_issued")}>
                {statusLabel(item.outcome_status || item.status)}
              </div>
              <div style={{ ...brandHelperText(), fontSize: 13 }}>
                Reference ending {item.certificate_reference_last4 || "-"}
                {item.created_at ? ` - Sent ${shortDate(item.created_at)}` : ""}
              </div>
              {item.public_token ? (
                <StableButton
                  type="button"
                  kind="secondary"
                  fullWidth
                  stableHeight={44}
                  onClick={() =>
                    navigate(
                      `/verify/institution-certificate/${encodeURIComponent(item.public_token)}`
                    )
                  }
                  debugId={`institution-verification.${requestId}.open-result`}
                >
                  Open public result
                </StableButton>
              ) : null}
              {canRequestReview ? (
                <details style={brandSoftCard("#FFF9EC")}>
                  <StableDisclosureSummary
                    debugId={`institution-verification.${requestId}.review-toggle`}
                    stableHeight={44}
                    style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}
                  >
                    <span style={{ fontWeight: 950 }}>Ask for review</span>
                    <span style={brandBadge(false)}>Optional</span>
                  </StableDisclosureSummary>
                  <div style={{ display: "grid", gap: 10, paddingTop: 10 }}>
                    <p style={{ ...brandHelperText(), margin: 0 }}>
                      Use this only when you believe the recorded answer needs another check.
                    </p>
                    <label style={entryLabelStyle}>
                      Why should GSN review it?
                      <select
                        value={reviewReasonById[requestId] || ""}
                        onChange={(event) =>
                          setReviewReasonById((current) => ({
                            ...current,
                            [requestId]: event.target.value,
                          }))
                        }
                        style={entryFieldStyle}
                      >
                        <option value="">Choose one reason</option>
                        <option value="details_were_correct">The details I sent were correct</option>
                        <option value="answer_may_be_wrong">I believe the answer may be wrong</option>
                        <option value="other_concern">I have another concern</option>
                      </select>
                    </label>
                    <label style={entryLabelStyle}>
                      Private note (optional)
                      <textarea
                        value={reviewNoteById[requestId] || ""}
                        onChange={(event) =>
                          setReviewNoteById((current) => ({
                            ...current,
                            [requestId]: event.target.value,
                          }))
                        }
                        rows={3}
                        maxLength={1000}
                        style={{ ...entryFieldStyle, minHeight: 88, resize: "vertical" }}
                      />
                    </label>
                    {reviewMessageById[requestId] ? (
                      <div style={{ ...brandHelperText(), fontWeight: 820 }}>
                        {reviewMessageById[requestId]}
                      </div>
                    ) : null}
                    <StableButton
                      type="button"
                      kind="primary"
                      fullWidth
                      stableHeight={46}
                      busy={reviewBusyId === requestId}
                      busyLabel="Sending review request"
                      onClick={() => void askForReview(item)}
                      debugId={`institution-verification.${requestId}.request-review`}
                    >
                      Ask GSN to review
                    </StableButton>
                  </div>
                </details>
              ) : null}
            </article>
          );
          })}
        </div>
      </details>
    </main>
  );
}
