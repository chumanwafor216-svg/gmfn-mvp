import React, { useMemo, useState } from "react";
import { StableButton, StableDisclosureSummary } from "../StableButton";

export type MarketWisdomFeedbackValue =
  | "helpful"
  | "already_doing"
  | "not_relevant"
  | "wrong_context";

export type MarketWisdomFeedbackOption = {
  value: MarketWisdomFeedbackValue;
  label: string;
  effect: string;
  suppression_scope?: string;
};

type Props = {
  options: MarketWisdomFeedbackOption[];
  boundary: string;
  onSubmit: (
    value: MarketWisdomFeedbackValue
  ) => Promise<{ effect?: string } | void>;
};

function safeOptions(input: MarketWisdomFeedbackOption[]) {
  const allowed = new Set<MarketWisdomFeedbackValue>([
    "helpful",
    "already_doing",
    "not_relevant",
    "wrong_context",
  ]);
  return input.filter(
    (option) =>
      allowed.has(option.value) &&
      String(option.label || "").trim() &&
      String(option.effect || "").trim()
  );
}

export default function DashboardMarketWisdomFeedback({
  options,
  boundary,
  onSubmit,
}: Props) {
  const visibleOptions = useMemo(() => safeOptions(options), [options]);
  const [busyValue, setBusyValue] =
    useState<MarketWisdomFeedbackValue | null>(null);
  const [result, setResult] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  if (visibleOptions.length === 0) return null;

  async function submit(option: MarketWisdomFeedbackOption) {
    setBusyValue(option.value);
    setResult(null);
    try {
      const response = await onSubmit(option.value);
      setResult({
        tone: "success",
        text: String(response?.effect || "").trim() || option.effect,
      });
    } catch {
      setResult({
        tone: "error",
        text: "GSN could not save that feedback. Your current reading has not changed.",
      });
    } finally {
      setBusyValue(null);
    }
  }

  return (
    <details
      data-dashboard-market-wisdom-feedback="optional"
      style={{
        marginTop: 10,
        borderRadius: 14,
        border: "1px solid rgba(15,59,116,0.12)",
        background: "rgba(255,255,255,0.72)",
        overflow: "hidden",
      }}
    >
      <StableDisclosureSummary
        debugId="dashboard.market-wisdom.feedback"
        stableHeight={44}
        style={{
          padding: "8px 12px",
          color: "#173654",
          fontSize: 12.5,
          fontWeight: 900,
        }}
      >
        Help GSN choose better guidance
      </StableDisclosureSummary>

      <div
        style={{
          display: "grid",
          gap: 10,
          padding: "0 12px 12px",
        }}
      >
        <div
          style={{
            color: "#52667B",
            fontSize: 12,
            lineHeight: 1.5,
          }}
        >
          Choose only if you want to. Each option changes guidance selection,
          not your standing.
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            gap: 8,
          }}
        >
          {visibleOptions.map((option) => (
            <StableButton
              key={option.value}
              debugId={"dashboard.market-wisdom.feedback." + option.value}
              type="button"
              busy={busyValue === option.value}
              disabled={Boolean(busyValue)}
              stableHeight={44}
              onClick={() => submit(option)}
              style={{
                minWidth: 0,
                width: "100%",
                padding: "8px 10px",
                fontSize: 12,
                background: "rgba(255,255,255,0.96)",
                color: "#173654",
                border: "1px solid rgba(23,54,84,0.14)",
              }}
              title={option.effect}
            >
              {option.label}
            </StableButton>
          ))}
        </div>

        {result ? (
          <div
            role="status"
            style={{
              borderRadius: 12,
              padding: "9px 10px",
              color: result.tone === "success" ? "#0F5132" : "#991B1B",
              background:
                result.tone === "success"
                  ? "rgba(220,252,231,0.78)"
                  : "rgba(254,226,226,0.82)",
              border:
                result.tone === "success"
                  ? "1px solid rgba(15,118,110,0.16)"
                  : "1px solid rgba(185,28,28,0.16)",
              fontSize: 11.8,
              lineHeight: 1.45,
            }}
          >
            {result.text}
          </div>
        ) : null}

        <div
          style={{
            color: "#617085",
            fontSize: 11.2,
            lineHeight: 1.45,
          }}
        >
          {boundary}
        </div>
      </div>
    </details>
  );
}