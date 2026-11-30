import React, { useMemo, useState } from "react";
import { StableButton, StableDisclosureSummary } from "../StableButton";

export type LegacyThinkApplyChallenge = {
  label?: string;
  title?: string;
  scenario_label?: string;
  scenario?: string;
  mentor_explanation?: string;
  question?: string;
  evaluation_dimensions?: string[];
  evaluation_available?: boolean;
  evaluation_boundary?: string;
};

type Props = {
  challenge: LegacyThinkApplyChallenge | null | undefined;
};

function safeText(value: unknown): string {
  return String(value ?? "").trim();
}

export default function DashboardLegacyThinkApply({ challenge }: Props) {
  const [draft, setDraft] = useState("");
  const [shareStatus, setShareStatus] = useState("");
  const dimensions = useMemo(
    () =>
      Array.isArray(challenge?.evaluation_dimensions)
        ? challenge.evaluation_dimensions.map(safeText).filter(Boolean).slice(0, 4)
        : [],
    [challenge?.evaluation_dimensions]
  );
  const scenario = safeText(challenge?.scenario);
  const mentorExplanation = safeText(challenge?.mentor_explanation);
  const question = safeText(challenge?.question);

  if (!scenario || !question) return null;

  async function shareAnswer() {
    const answer = draft.trim();
    if (!answer) return;

    const text = [
      "A GSN Legacy real-life example",
      scenario,
      question,
      `My answer: ${answer}`,
    ].join("\n\n");

    setShareStatus("");
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({ title: "My Legacy answer", text });
        setShareStatus("Your answer was shared because you chose to share it.");
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setShareStatus("Your answer was copied. You can paste it where you choose.");
        return;
      }
      window.open(
        `https://wa.me/?text=${encodeURIComponent(text)}`,
        "_blank",
        "noopener,noreferrer"
      );
      setShareStatus("WhatsApp opened with your answer ready. You still choose whether to send it.");
    } catch (error) {
      if ((error as Error)?.name !== "AbortError") {
        setShareStatus("Your answer was not shared. It remains only on this screen.");
      }
    }
  }

  return (
    <details
      data-dashboard-legacy-think-apply="one-scenario-question"
      style={{
        marginTop: 12,
        borderRadius: 15,
        border: "1px solid rgba(184,137,45,0.22)",
        background: "rgba(255,252,242,0.72)",
        overflow: "hidden",
      }}
    >
      <StableDisclosureSummary
        debugId="dashboard.market-wisdom.think-apply"
        stableHeight={48}
        style={{
          padding: "9px 11px",
          color: "#173654",
          fontSize: 12.5,
          fontWeight: 950,
        }}
      >
        Try the lesson with a real example
      </StableDisclosureSummary>

      <div style={{ display: "grid", gap: 10, padding: "0 11px 12px" }}>
        <div style={{ color: "#8A5B12", fontSize: 10.5, fontWeight: 950, letterSpacing: 0.55, textTransform: "uppercase" }}>
          {safeText(challenge?.scenario_label) || "Here is the situation"}
        </div>

        <div style={{ color: "#40566D", fontSize: 12.5, fontWeight: 700, lineHeight: 1.55 }}>
          {scenario}
        </div>

        {mentorExplanation ? (
          <div
            style={{
              padding: "10px 11px",
              borderRadius: 13,
              borderLeft: "4px solid #257A62",
              background: "rgba(234,248,241,0.82)",
              color: "#264F46",
              fontSize: 12.2,
              fontWeight: 700,
              lineHeight: 1.55,
            }}
          >
            <strong style={{ color: "#17614E" }}>
              What the mentor would point out:
            </strong>{" "}
            {mentorExplanation}
          </div>
        ) : null}

        <div style={{ padding: "10px 11px", borderRadius: 13, borderLeft: "4px solid #C6922E", background: "rgba(255,255,255,0.80)", color: "#0B1F33", fontSize: 13, fontWeight: 850, lineHeight: 1.5 }}>
          {question}
        </div>

        <label style={{ display: "grid", gap: 6, color: "#173654", fontSize: 11.8, fontWeight: 900 }}>
          Write your answer in your own words
          <textarea
            data-dashboard-legacy-reasoning-draft="local-only"
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              setShareStatus("");
            }}
            rows={4}
            maxLength={1600}
            placeholder="Say what important fact is missing, what you would explain first, and why it would help."
            style={{
              width: "100%",
              boxSizing: "border-box",
              resize: "vertical",
              minHeight: 96,
              padding: "10px 11px",
              borderRadius: 12,
              border: "1px solid rgba(23,54,84,0.18)",
              background: "rgba(255,255,255,0.92)",
              color: "#0B1F33",
              font: "inherit",
              fontSize: 12.5,
              fontWeight: 650,
              lineHeight: 1.5,
              outline: "none",
            }}
          />
        </label>

        {dimensions.length > 0 ? (
          <div>
            <div style={{ color: "#173654", fontSize: 11.3, fontWeight: 900, lineHeight: 1.4 }}>
              Before you finish, check that you:
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
              {dimensions.map((dimension) => (
                <span key={dimension} style={{ padding: "5px 8px", borderRadius: 999, border: "1px solid rgba(23,54,84,0.11)", background: "rgba(255,255,255,0.72)", color: "#52667B", fontSize: 10.3, fontWeight: 800 }}>
                  {dimension}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        <StableButton
          debugId="dashboard.market-wisdom.share-answer"
          type="button"
          disabled={!draft.trim()}
          onClick={() => void shareAnswer()}
          style={{
            minHeight: 38,
            padding: "8px 10px",
            borderRadius: 12,
            border: "1px solid rgba(23,54,84,0.14)",
            background: "rgba(255,255,255,0.92)",
            color: "#173654",
            fontSize: 11.5,
            fontWeight: 900,
            opacity: draft.trim() ? 1 : 0.55,
          }}
        >
          Copy or share my answer
        </StableButton>

        <div role="note" style={{ color: "#617085", fontSize: 10.5, fontWeight: 750, lineHeight: 1.45 }}>
          {shareStatus || safeText(challenge?.evaluation_boundary) ||
            "Your answer stays on this screen. GSN does not send, save, or grade it."}
        </div>
      </div>
    </details>
  );
}