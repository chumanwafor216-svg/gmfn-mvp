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
  const helpfulOption = visibleOptions.find((option) => option.value === "helpful");
  const otherOptions = visibleOptions.filter((option) => option.value !== "helpful");
  const [busyValue, setBusyValue] = useState<MarketWisdomFeedbackValue | null>(null);
  const [result, setResult] = useState<{ tone: "success" | "error"; text: string } | null>(null);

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
        text: "GSN could not save that choice. Your lesson has not changed.",
      });
    } finally {
      setBusyValue(null);
    }
  }

  return (
    <div
      data-dashboard-market-wisdom-feedback="optional"
      style={{
        marginTop: 10,
        padding: "10px 11px",
        borderRadius: 14,
        border: "1px solid rgba(15,59,116,0.12)",
        background: "rgba(255,255,255,0.68)",
      }}
    >
      <div style={{ display: "flex", gap: 8, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
        <div>
          <div style={{ color: "#173654", fontSize: 12.5, fontWeight: 900 }}>
            Was this lesson useful?
          </div>
          <div style={{ marginTop: 2, color: "#617085", fontSize: 10.5, lineHeight: 1.4 }}>
            This improves future lesson choices. It is not a public like count.
          </div>
        </div>

        {helpfulOption ? (
          <StableButton
            debugId="dashboard.market-wisdom.feedback.helpful"
            type="button"
            busy={busyValue === helpfulOption.value}
            disabled={Boolean(busyValue)}
            stableHeight={38}
            onClick={() => submit(helpfulOption)}
            style={{ padding: "7px 12px", fontSize: 11.5, background: "rgba(220,252,231,0.88)", color: "#0F5132", border: "1px solid rgba(15,118,110,0.18)" }}
            title={helpfulOption.effect}
          >
            Useful
          </StableButton>
        ) : null}
      </div>

      {result ? (
        <div role="status" style={{ marginTop: 8, borderRadius: 11, padding: "8px 9px", color: result.tone === "success" ? "#0F5132" : "#991B1B", background: result.tone === "success" ? "rgba(220,252,231,0.72)" : "rgba(254,226,226,0.80)", fontSize: 10.8, lineHeight: 1.4 }}>
          {result.text}
        </div>
      ) : null}

      {otherOptions.length > 0 ? (
        <details style={{ marginTop: 8 }}>
          <StableDisclosureSummary
            debugId="dashboard.market-wisdom.feedback"
            stableHeight={34}
            style={{ color: "#52667B", fontSize: 10.8, fontWeight: 850 }}
          >
            Choose a different response
          </StableDisclosureSummary>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 7, marginTop: 7 }}>
            {otherOptions.map((option) => (
              <StableButton
                key={option.value}
                debugId={"dashboard.market-wisdom.feedback." + option.value}
                type="button"
                busy={busyValue === option.value}
                disabled={Boolean(busyValue)}
                stableHeight={40}
                onClick={() => submit(option)}
                style={{ minWidth: 0, width: "100%", padding: "7px 8px", fontSize: 10.5, background: "rgba(255,255,255,0.94)", color: "#173654", border: "1px solid rgba(23,54,84,0.13)" }}
                title={option.effect}
              >
                {option.label}
              </StableButton>
            ))}
          </div>
          <div style={{ marginTop: 8, color: "#617085", fontSize: 10.3, lineHeight: 1.4 }}>
            {boundary}
          </div>
        </details>
      ) : null}
    </div>
  );
}