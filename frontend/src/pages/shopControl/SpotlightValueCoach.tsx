import React from "react";
import {
  SecondaryButton,
  StableDisclosureSummary,
  SubtleButton,
} from "../../components/StableButton";
import {
  requestSpotlightValueCoaching,
  type BoundedAIAssistanceResult,
} from "../../lib/api";
import {
  buildSpotlightValueCoaching,
  spotlightCoachingContext,
  type SpotlightCoachingMediaKind,
} from "../../lib/spotlightValueCoaching";

type LearningSignal = {
  diagnosisCode: string;
  confidence: "low" | "medium" | "high";
  observation: string;
  interpretation: string;
  possibleExplanations: string[];
  actions: string[];
  recheckPoint: string;
};

type Props = {
  shopId: number;
  productName: string;
  productDescription?: string | null;
  commercialGoal: string;
  mediaKind: SpotlightCoachingMediaKind;
  learningSignal?: LearningSignal | null;
  setCommercialGoal: React.Dispatch<React.SetStateAction<string>>;
  onDraftWordsChanged: () => void;
  isCompact: boolean;
};

function clean(value: unknown): string {
  return String(value ?? "").trim();
}

function newRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `spotlight-coaching-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function eligibleLearningSignal(signal?: LearningSignal | null): signal is LearningSignal {
  if (!signal || signal.confidence === "low" || !clean(signal.actions[0])) return false;
  return !["SHOP_SETUP_GAP", "GATHERING_DATA"].includes(signal.diagnosisCode);
}

export default function SpotlightValueCoach({
  shopId,
  productName,
  productDescription,
  commercialGoal,
  mediaKind,
  learningSignal,
  setCommercialGoal,
  onDraftWordsChanged,
  isCompact,
}: Props) {
  const coaching = React.useMemo(
    () =>
      buildSpotlightValueCoaching({
        productName,
        productDescription,
        commercialGoal,
        mediaKind,
      }),
    [commercialGoal, mediaKind, productDescription, productName]
  );
  const context = React.useMemo(
    () =>
      spotlightCoachingContext(
        { productName, productDescription, commercialGoal, mediaKind },
        coaching
      ),
    [coaching, commercialGoal, mediaKind, productDescription, productName]
  );
  const [result, setResult] = React.useState<BoundedAIAssistanceResult | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");
  const [previousMessage, setPreviousMessage] = React.useState<string | null>(null);
  const requestIdentityRef = React.useRef<{ context: string; requestId: string } | null>(null);
  const currentContextRef = React.useRef(context);

  React.useEffect(() => {
    currentContextRef.current = context;
    setResult(null);
    setError("");
    requestIdentityRef.current = null;
  }, [context]);

  function applyWording(value: string) {
    const next = clean(value);
    if (!next || next === commercialGoal) return;
    setPreviousMessage(commercialGoal);
    setCommercialGoal(next);
    onDraftWordsChanged();
  }

  function restoreWording() {
    if (previousMessage === null) return;
    setCommercialGoal(previousMessage);
    setPreviousMessage(null);
    onDraftWordsChanged();
  }

  async function refineWording() {
    setLoading(true);
    setError("");
    const requestContext = context;
    try {
      const identity = requestIdentityRef.current?.context === context
        ? requestIdentityRef.current
        : { context, requestId: newRequestId() };
      requestIdentityRef.current = identity;
      const response = await requestSpotlightValueCoaching({
        shop_id: shopId,
        client_request_id: identity.requestId,
        context_text: context,
      });
      if (currentContextRef.current !== requestContext) return;
      setResult(response);
      if (response.status === "unknown") {
        setError("GSN cannot confirm whether the optional refinement finished. Retrying checks the same attempt; the reviewed advice remains available.");
      } else if (response.status !== "succeeded" || !clean(response.suggestion_text)) {
        setError("Optional refinement is unavailable. Use the reviewed advice or continue with your own words.");
      }
    } catch {
      setError("Optional refinement is switched off or unavailable. The reviewed advice and your draft are unchanged.");
    } finally {
      setLoading(false);
    }
  }

  const refinedWording = result?.status === "succeeded"
    ? clean(result.suggestion_text)
    : "";
  const hasLearningSignal = eligibleLearningSignal(learningSignal);

  return (
    <section
      data-gsn-spotlight-value-coach="reviewed-fallback-with-optional-ai"
      style={{
        marginTop: 12,
        borderRadius: 18,
        border: "1px solid rgba(13,95,168,0.18)",
        background: "linear-gradient(180deg, #FFF9E8 0%, #FFFFFF 100%)",
        padding: isCompact ? 12 : 14,
        color: "#0B1F33",
      }}
    >
      <div style={{ color: "#8A5A00", fontSize: 11.5, fontWeight: 950, textTransform: "uppercase", letterSpacing: 0.5 }}>
        One useful idea after choosing your media
      </div>
      <div style={{ marginTop: 6, fontSize: isCompact ? 15 : 16, fontWeight: 950, lineHeight: 1.4 }}>
        {coaching.show}
      </div>
      <div style={{ marginTop: 7, color: "#52677C", fontSize: 12, fontWeight: 750, lineHeight: 1.45 }}>
        This reviewed suggestion uses your product words and media type. GSN has not inspected the file or verified what it proves.
      </div>

      <details style={{ marginTop: 9 }}>
        <StableDisclosureSummary
          debugId="shop-control.spotlight.coach.details"
          stableHeight={42}
          style={{ color: "#0F5EAA", fontSize: 13, fontWeight: 950 }}
        >
          See the problem, proof and short wording
        </StableDisclosureSummary>
        <div style={{ marginTop: 8, display: "grid", gap: 8 }}>
          {[
            ["Problem this may solve", coaching.problem],
            ["What this media can show", coaching.mediaFit],
            ["A simple improvement", coaching.improvement],
            ["Truth check", coaching.truthBoundary],
          ].map(([label, value]) => (
            <div key={label} style={{ borderRadius: 12, background: "#FFFFFF", border: "1px solid rgba(13,95,168,0.10)", padding: "9px 10px" }}>
              <div style={{ fontSize: 12, fontWeight: 950 }}>{label}</div>
              <div style={{ marginTop: 3, color: "#385773", fontSize: 12.5, lineHeight: 1.4 }}>{value}</div>
            </div>
          ))}

          <div style={{ borderRadius: 12, background: "#EEF6FF", padding: "10px 11px" }}>
            <div style={{ fontSize: 12, fontWeight: 950 }}>Suggested short wording</div>
            <div style={{ marginTop: 4, color: "#17426B", fontSize: 13, fontWeight: 800, lineHeight: 1.4 }}>
              {coaching.shortMessage}
            </div>
            <SubtleButton
              type="button"
              onClick={() => applyWording(coaching.shortMessage)}
              debugId="shop-control.spotlight.coach.use-reviewed-wording"
              stableHeight={36}
              minWidth={0}
              style={{ marginTop: 8 }}
            >
              Use this wording
            </SubtleButton>
          </div>

          {hasLearningSignal ? (
            <div data-gsn-spotlight-learning-signal="existing-shop-analytics" style={{ borderRadius: 12, background: "#F7FBFF", padding: "10px 11px" }}>
              <div style={{ fontSize: 12, fontWeight: 950 }}>One experiment from existing Shop activity</div>
              <div style={{ marginTop: 4, color: "#385773", fontSize: 12.5, lineHeight: 1.4 }}>
                {learningSignal.observation} This does not establish what caused the result.
              </div>
              <div style={{ marginTop: 5, color: "#17426B", fontSize: 12.5, fontWeight: 850, lineHeight: 1.4 }}>
                Try one change: {learningSignal.actions[0]}
              </div>
              <div style={{ marginTop: 4, color: "#52677C", fontSize: 12, lineHeight: 1.4 }}>
                Review point: {learningSignal.recheckPoint}
              </div>
            </div>
          ) : null}

          <div style={{ borderTop: "1px solid rgba(13,95,168,0.12)", paddingTop: 9 }}>
            <SecondaryButton
              type="button"
              onClick={() => void refineWording()}
              disabled={loading}
              busy={loading}
              busyLabel="Refining..."
              fullWidth
              debugId="shop-control.spotlight.coach.refine"
            >
              Refine the short wording (optional)
            </SecondaryButton>
            <div style={{ marginTop: 6, color: "#52677C", fontSize: 11.5, lineHeight: 1.4 }}>
              This is optional. It cannot change your media, submit the advert or publish it.
            </div>
          </div>

          {result?.simulated ? (
            <div data-gsn-ai-simulation-disclosure="spotlight-value-coaching" style={{ color: "#8A4B08", fontSize: 12, fontWeight: 900, lineHeight: 1.4 }}>
              Local test suggestion — not live AI. Provider submissions: {result.provider_submissions}; logical attempts: {result.logical_attempt_count}.
            </div>
          ) : null}
          {refinedWording ? (
            <div style={{ borderRadius: 12, background: "#F3F9F5", border: "1px solid rgba(46,155,98,0.20)", padding: "10px 11px" }}>
              <div style={{ fontSize: 12, fontWeight: 950 }}>Optional refined wording</div>
              <div style={{ marginTop: 4, color: "#24543A", fontSize: 13, fontWeight: 800, lineHeight: 1.4 }}>{refinedWording}</div>
              <SubtleButton
                type="button"
                onClick={() => applyWording(refinedWording)}
                debugId="shop-control.spotlight.coach.use-refined-wording"
                stableHeight={36}
                minWidth={0}
                style={{ marginTop: 8 }}
              >
                Apply to my draft
              </SubtleButton>
            </div>
          ) : null}
          {previousMessage !== null ? (
            <SubtleButton
              type="button"
              onClick={restoreWording}
              debugId="shop-control.spotlight.coach.restore-wording"
              stableHeight={34}
              minWidth={0}
            >
              Restore my previous wording
            </SubtleButton>
          ) : null}
          {error ? <div role="alert" style={{ color: "#9F2424", fontSize: 12, fontWeight: 850, lineHeight: 1.4 }}>{error}</div> : null}
        </div>
      </details>
    </section>
  );
}
