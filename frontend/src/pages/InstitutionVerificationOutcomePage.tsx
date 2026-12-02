import React from "react";
import { useParams } from "react-router-dom";

import { StableButton } from "../components/StableButton";
import {
  getPublicInstitutionCertificateVerificationOutcome,
  type PublicInstitutionCertificateVerificationOutcome,
} from "../lib/api";
import { structuredErrorMessage } from "../lib/structuredErrors";
import {
  brandBadge,
  brandHelperText,
  brandInnerCard,
  brandPageCard,
  brandSectionLabel,
  gmfnBrand,
} from "../styles/gmfnBrand";

type OutcomePresentation = {
  title: string;
  nextStep: string;
  background: string;
  accent: string;
};

const OUTCOME_PRESENTATIONS: Record<string, OutcomePresentation> = {
  pending: {
    title: "Waiting for the institution",
    nextStep: "Check again later. No answer is not the same as a negative answer.",
    background: "#F2F7FF",
    accent: "#2563EB",
  },
  confirmed_issued: {
    title: "Institution confirmed it issued this record",
    nextStep: "Use this recorded institution response together with your normal decision checks.",
    background: "#ECFDF3",
    accent: "#15803D",
  },
  not_confirmed: {
    title: "Institution did not confirm this record",
    nextStep: "Do not treat the certificate as confirmed. Ask the holder or institution what should happen next.",
    background: "#FFF1F2",
    accent: "#B42318",
  },
  unable_to_verify: {
    title: "Institution could not verify this record",
    nextStep: "This is not confirmation or rejection. More accurate information may be needed.",
    background: "#FFF8E7",
    accent: "#A15C00",
  },
  record_needs_correction: {
    title: "The supplied details need correction",
    nextStep: "Check the certificate details before sending a new request.",
    background: "#FFF8E7",
    accent: "#A15C00",
  },
  expired: {
    title: "The request expired without an answer",
    nextStep: "An expired request is not evidence that the certificate is false.",
    background: "#F4F4F5",
    accent: "#52525B",
  },
  under_review: {
    title: "This result is under review",
    nextStep: "Do not treat the earlier result as final while the review is open.",
    background: "#F5F3FF",
    accent: "#6D28D9",
  },
  withdrawn: {
    title: "This outcome was withdrawn",
    nextStep: "Do not rely on the withdrawn result as current institution evidence.",
    background: "#F4F4F5",
    accent: "#52525B",
  },
};

function clean(value: unknown): string {
  return String(value ?? "").trim();
}

function formatDate(value: unknown): string {
  const date = new Date(clean(value));
  if (!Number.isFinite(date.getTime())) return "Not available";
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function factRow(label: string, value: string) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "minmax(112px, 0.7fr) minmax(0, 1.3fr)",
        gap: 12,
        alignItems: "start",
        padding: "10px 0",
        borderBottom: "1px solid rgba(15, 42, 75, 0.1)",
      }}
    >
      <span style={{ color: gmfnBrand.colors.inkSoft, fontWeight: 820 }}>{label}</span>
      <span style={{ color: gmfnBrand.colors.ink, fontWeight: 930, overflowWrap: "anywhere" }}>
        {value}
      </span>
    </div>
  );
}

export default function InstitutionVerificationOutcomePage() {
  const { publicToken } = useParams<{ publicToken: string }>();
  const token = clean(publicToken);
  const [outcome, setOutcome] = React.useState<PublicInstitutionCertificateVerificationOutcome | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");
  const [copyMessage, setCopyMessage] = React.useState("");

  const loadOutcome = React.useCallback(async () => {
    if (!token) {
      setError("This certificate-result link is incomplete.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      setOutcome(await getPublicInstitutionCertificateVerificationOutcome(token));
    } catch (loadError) {
      setOutcome(null);
      setError(
        structuredErrorMessage(
          loadError,
          "This institution result is not available right now. Check the link and try again."
        )
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  React.useEffect(() => {
    void loadOutcome();
  }, [loadOutcome]);

  async function copyResultLink() {
    setCopyMessage("");
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopyMessage("Result link copied.");
    } catch {
      setCopyMessage("Copy the link from your browser address bar.");
    }
  }

  const status = clean(outcome?.status).toLowerCase() || "pending";
  const presentation = OUTCOME_PRESENTATIONS[status] || OUTCOME_PRESENTATIONS.pending;

  return (
    <main
      data-testid="institution-verification-outcome-page"
      style={{
        width: "min(100%, 720px)",
        margin: "0 auto",
        padding: "18px 12px 36px",
        boxSizing: "border-box",
        display: "grid",
        gap: 14,
        color: gmfnBrand.colors.ink,
      }}
    >
      <section
        style={{
          borderRadius: 26,
          padding: "22px 20px",
          background: gmfnBrand.gradients.hero,
          color: gmfnBrand.colors.darkText,
          boxShadow: gmfnBrand.shadows.hero,
          display: "grid",
          gap: 8,
        }}
      >
        <div style={{ ...brandSectionLabel(), color: gmfnBrand.colors.gold }}>
          GSN institution response
        </div>
        <h1 style={{ margin: 0, fontSize: "clamp(27px, 7vw, 38px)", lineHeight: 1.05 }}>
          Certificate check result
        </h1>
        <p style={{ margin: 0, color: gmfnBrand.colors.darkMuted, lineHeight: 1.5, fontWeight: 720 }}>
          This page shows the connected institution&apos;s recorded answer without exposing private records.
        </p>
      </section>

      {loading ? (
        <section style={{ ...brandPageCard(), textAlign: "center", fontWeight: 850 }}>
          Opening certificate result...
        </section>
      ) : error ? (
        <section style={{ ...brandPageCard(), display: "grid", gap: 12 }}>
          <div style={{ fontWeight: 950, fontSize: 21 }}>Result could not be opened</div>
          <div style={brandHelperText()}>{error}</div>
          <StableButton
            type="button"
            kind="secondary"
            fullWidth
            stableHeight={48}
            onClick={() => void loadOutcome()}
            debugId="institution-verification-outcome.retry"
          >
            Try again
          </StableButton>
        </section>
      ) : outcome ? (
        <>
          <section style={{ ...brandPageCard(), display: "grid", gap: 14 }}>
            <div
              style={{
                ...brandInnerCard(presentation.background),
                borderLeft: `5px solid ${presentation.accent}`,
                display: "grid",
                gap: 9,
              }}
            >
              <div style={{ ...brandBadge(status === "confirmed_issued"), width: "fit-content" }}>
                Institution response
              </div>
              <h2 style={{ margin: 0, fontSize: "clamp(23px, 6vw, 31px)", lineHeight: 1.14 }}>
                {presentation.title}
              </h2>
              <p style={{ margin: 0, lineHeight: 1.55, fontWeight: 790 }}>
                {outcome.summary}
              </p>
            </div>

            <div style={{ ...brandInnerCard(), paddingTop: 2, paddingBottom: 2 }}>
              {factRow("Institution", clean(outcome.institution?.name) || "Connected institution")}
              {factRow("Reference", clean(outcome.certificate_reference_fragment) || "Not available")}
              {factRow("Response date", formatDate(outcome.response_date))}
              {factRow("Request expires", formatDate(outcome.request_expires_at))}
              {outcome.recheck_at ? factRow("Recheck after", formatDate(outcome.recheck_at)) : null}
            </div>

            <div style={{ ...brandInnerCard(presentation.background), display: "grid", gap: 5 }}>
              <strong>What to do next</strong>
              <span style={{ lineHeight: 1.5, fontWeight: 730 }}>{presentation.nextStep}</span>
            </div>

            <p style={{ ...brandHelperText(), margin: 0, lineHeight: 1.55 }}>
              {outcome.disclaimer}
            </p>
          </section>

          <section style={{ ...brandPageCard(), display: "grid", gap: 10 }}>
            <StableButton
              type="button"
              kind="primary"
              fullWidth
              stableHeight={52}
              onClick={() => void copyResultLink()}
              debugId="institution-verification-outcome.copy-link"
            >
              Copy result link
            </StableButton>
            {copyMessage ? <div style={{ ...brandHelperText(), textAlign: "center" }}>{copyMessage}</div> : null}
            <a
              href="/"
              style={{
                color: gmfnBrand.colors.ink,
                textAlign: "center",
                fontWeight: 900,
                textDecoration: "none",
                padding: 10,
              }}
            >
              Open GSN
            </a>
          </section>
        </>
      ) : null}
    </main>
  );
}
