import React, { useMemo, useState } from "react";
import { StableDisclosureSummary } from "../StableButton";

export type LegacyThinkApplyChallenge = {
  label?: string;
  title?: string;
  scenario_label?: string;
  scenario?: string;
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
  const dimensions = useMemo(
    () =>
      Array.isArray(challenge?.evaluation_dimensions)
        ? challenge.evaluation_dimensions.map(safeText).filter(Boolean).slice(0, 5)
        : [],
    [challenge?.evaluation_dimensions]
  );
  const scenario = safeText(challenge?.scenario);
  const question = safeText(challenge?.question);

  if (!scenario || !question) return null;

  return (
    <details
      data-dashboard-legacy-think-apply="one-scenario-question"
      style={{
        marginTop: 12,
        borderRadius: 16,
        border: "1px solid rgba(184,137,45,0.24)",
        background:
          "linear-gradient(180deg, rgba(255,252,242,0.96) 0%, rgba(248,241,225,0.92) 100%)",
        overflow: "hidden",
      }}
    >
      <StableDisclosureSummary
        debugId="dashboard.market-wisdom.think-apply"
        stableHeight={50}
        style={{
          padding: "10px 12px",
          color: "#173654",
          fontSize: 13,
          fontWeight: 950,
        }}
      >
        Think &amp; Apply · Today's real-life challenge
      </StableDisclosureSummary>

      <div style={{ display: "grid", gap: 11, padding: "0 12px 13px" }}>
        <div
          style={{
            color: "#8A5B12",
            fontSize: 10.5,
            fontWeight: 950,
            letterSpacing: 0.7,
            textTransform: "uppercase",
          }}
        >
          {safeText(challenge?.scenario_label) || "Real-life situation"}
        </div>

        <div
          style={{
            color: "#243B53",
            fontSize: 12.5,
            fontWeight: 700,
            lineHeight: 1.55,
          }}
        >
          {scenario}
        </div>

        <div
          style={{
            padding: "11px 12px",
            borderRadius: 14,
            borderLeft: "4px solid #C6922E",
            background: "rgba(255,255,255,0.78)",
            color: "#0B1F33",
            fontSize: 13.5,
            fontWeight: 850,
            lineHeight: 1.52,
          }}
        >
          {question}
        </div>

        <label
          style={{
            display: "grid",
            gap: 7,
            color: "#173654",
            fontSize: 12,
            fontWeight: 900,
          }}
        >
          Write what you would do and why
          <textarea
            data-dashboard-legacy-reasoning-draft="local-only"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={5}
            maxLength={2400}
            placeholder="Explain the problem you see, another possible reason, your first action, and why you chose it."
            style={{
              width: "100%",
              boxSizing: "border-box",
              resize: "vertical",
              minHeight: 112,
              padding: "11px 12px",
              borderRadius: 13,
              border: "1px solid rgba(23,54,84,0.18)",
              background: "rgba(255,255,255,0.92)",
              color: "#0B1F33",
              font: "inherit",
              fontSize: 13,
              fontWeight: 650,
              lineHeight: 1.5,
              outline: "none",
            }}
          />
        </label>

        {dimensions.length > 0 ? (
          <div>
            <div
              style={{
                color: "#173654",
                fontSize: 11.5,
                fontWeight: 900,
                lineHeight: 1.45,
              }}
            >
              Before you finish, check that your answer shows:
            </div>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 6,
                marginTop: 7,
              }}
            >
              {dimensions.map((dimension) => (
                <span
                  key={dimension}
                  style={{
                    padding: "5px 8px",
                    borderRadius: 999,
                    border: "1px solid rgba(23,54,84,0.12)",
                    background: "rgba(255,255,255,0.72)",
                    color: "#52667B",
                    fontSize: 10.5,
                    fontWeight: 800,
                  }}
                >
                  {dimension}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        <div
          role="note"
          style={{
            color: "#52667B",
            fontSize: 10.5,
            fontWeight: 750,
            lineHeight: 1.45,
          }}
        >
          {safeText(challenge?.evaluation_boundary) ||
            "Your draft stays on this screen. It is not sent or graded."}
        </div>
      </div>
    </details>
  );
}