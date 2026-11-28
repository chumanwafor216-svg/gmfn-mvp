import React from "react";
import { SecondaryButton } from "../../components/StableButton";
import {
  requestShopAnalyticsGuidance,
  type BoundedAIAssistanceResult,
} from "../../lib/api";
import type { ShopAnalyticsWisdom } from "../../lib/shopAnalyticsWisdom";

type Props = {
  shopId: number;
  wisdom: ShopAnalyticsWisdom;
  isCompact: boolean;
};

function requestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "shop-guidance-" + Date.now() + "-" + Math.random().toString(36).slice(2);
}

function guidanceContext(wisdom: ShopAnalyticsWisdom): string {
  return [
    "Authorised observation: " + wisdom.observation,
    "Current interpretation: " + wisdom.interpretation,
    "Confidence: " + wisdom.confidence + ".",
    "Possible explanations, not proven causes: " + wisdom.possibleExplanations.join(" "),
    "Achievable next action: " + (wisdom.actions[0] || wisdom.primaryActionLabel),
    "Review point: " + wisdom.recheckPoint,
  ].join("\n");
}

export default function ShopAnalyticsGuidanceAssistant({
  shopId,
  wisdom,
  isCompact,
}: Props) {
  const context = React.useMemo(() => guidanceContext(wisdom), [wisdom]);
  const identityRef = React.useRef<{ context: string; requestId: string } | null>(null);
  const [result, setResult] = React.useState<BoundedAIAssistanceResult | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    if (identityRef.current?.context === context) return;
    identityRef.current = null;
    setResult(null);
    setError("");
  }, [context]);

  async function explain() {
    const identity = identityRef.current;
    const currentRequestId = identity?.context === context ? identity.requestId : requestId();
    identityRef.current = { context, requestId: currentRequestId };
    setBusy(true);
    setError("");
    try {
      const next = await requestShopAnalyticsGuidance({
        shop_id: shopId,
        client_request_id: currentRequestId,
        context_text: context,
      });
      setResult(next);
      if (next.status !== "succeeded") {
        setError(
          next.status === "unknown"
            ? "GSN cannot confirm whether that explanation finished. The factual reading above remains authoritative."
            : "Optional explanation was not available. Use the factual reading and next action above."
        );
      }
    } catch (caught) {
      setError(
        caught instanceof Error && caught.message
          ? caught.message
          : "Optional explanation was not available. The factual reading above is unchanged."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      data-gsn-shop-analytics-guidance-assistant="bounded"
      style={{
        marginTop: 12,
        borderRadius: 16,
        border: "1px solid rgba(15,94,170,0.14)",
        background: "linear-gradient(180deg, #F7FBFF 0%, #FFFFFF 100%)",
        padding: isCompact ? 11 : 12,
        display: "grid",
        gap: 9,
      }}
    >
      <div>
        <div style={{ color: "#0B1F33", fontSize: 13, fontWeight: 950 }}>
          Need simpler words?
        </div>
        <div style={{ marginTop: 3, color: "#52677C", fontSize: 12, fontWeight: 780, lineHeight: 1.4 }}>
          Optional model assistance may rephrase this authorised reading. It cannot replace the facts, prove a cause, or take the action.
        </div>
      </div>
      <SecondaryButton
        type="button"
        onClick={() => void explain()}
        disabled={busy}
        busy={busy}
        busyLabel="Preparing explanation..."
        fullWidth={isCompact}
        debugId="shop-control.analytics.guidance.explain"
      >
        Explain this more simply
      </SecondaryButton>
      {result?.status === "succeeded" && result.suggestion_text ? (
        <div style={{ borderRadius: 14, background: "#FFFFFF", padding: 10, color: "#18324A", fontSize: 12.5, fontWeight: 780, lineHeight: 1.45 }}>
          {result.simulated ? (
            <div
              data-gsn-ai-simulation-disclosure="shop-analytics-guidance"
              style={{ marginBottom: 6, color: "#8A4B08", fontWeight: 950 }}
            >
              Local test explanation — not live AI assistance.
            </div>
          ) : null}
          {result.suggestion_text}
          <div style={{ marginTop: 7, color: "#52677C", fontSize: 11.5 }}>
            Logical attempts: {result.logical_attempt_count}. Provider submissions:{" "}
            {result.provider_submissions}.
          </div>
        </div>
      ) : null}
      {error ? (
        <div role="alert" style={{ color: "#9F2424", fontSize: 12, fontWeight: 850, lineHeight: 1.4 }}>
          {error}
        </div>
      ) : null}
    </div>
  );
}
