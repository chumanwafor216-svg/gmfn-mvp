import React from "react";
import VoiceNoteRecorder from "../../components/VoiceNoteRecorder";
import {
  PrimaryButton,
  SecondaryButton,
  StableDisclosureSummary,
  SubtleButton,
} from "../../components/StableButton";
import {
  requestSpotlightTranscription,
  type BoundedAIAssistanceResult,
} from "../../lib/api";
import type {
  ShopControlSpotlightFlowStep,
  ShopControlSpotlightMediaChoice,
} from "./ShopControlSpotlightWorkflowTypes";

type AssistantStage = "goal" | "product" | "item" | "price" | "message" | "media" | "ready";
type AssistantHistoryItem = {
  role: "member" | "guide";
  text: string;
  source?: "voice" | "typing";
};
type AssistantProduct = {
  id: number;
  name?: string | null;
  price?: string | null;
  currency?: string | null;
  is_active?: boolean;
  visibility_mode?: string | null;
};
type PersistedAssistantSession = {
  version: 1;
  shopId: number;
  clanId: number | null;
  communityName: string;
  stage: AssistantStage;
  history: AssistantHistoryItem[];
  input: string;
  selectedProductId: number | null;
  productName: string;
  priceNote: string;
  message: string;
  mediaChoice: ShopControlSpotlightMediaChoice;
  flowStep: ShopControlSpotlightFlowStep;
};
type Props = {
  shopId: number;
  clanId?: number | null;
  communityName: string;
  products: AssistantProduct[];
  selectedProductId: number | null;
  onProductSelected: (productId: number | null) => void;
  productName: string;
  setProductName: React.Dispatch<React.SetStateAction<string>>;
  priceNote: string;
  setPriceNote: React.Dispatch<React.SetStateAction<string>>;
  message: string;
  setMessage: React.Dispatch<React.SetStateAction<string>>;
  mediaChoice: ShopControlSpotlightMediaChoice;
  setMediaChoice: React.Dispatch<React.SetStateAction<ShopControlSpotlightMediaChoice>>;
  flowStep: ShopControlSpotlightFlowStep;
  setFlowStep: React.Dispatch<React.SetStateAction<ShopControlSpotlightFlowStep>>;
  isCompact: boolean;
};

const SESSION_PREFIX = "gsn.spotlight.guided-assistant.v1";

function sessionKey(shopId: number): string {
  return SESSION_PREFIX + "." + shopId;
}

function safeText(value: unknown): string {
  return String(value ?? "").trim();
}

function normalised(value: unknown): string {
  return safeText(value).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function visibleProducts(products: AssistantProduct[]): AssistantProduct[] {
  return products.filter((product) => {
    const mode = safeText(product.visibility_mode || "community_visible").toLowerCase();
    return product.is_active !== false && ["community_visible", "community", "public"].includes(mode);
  });
}

function promptForStage(stage: AssistantStage): string {
  const prompts: Record<AssistantStage, string> = {
    goal: "What do you want help with?",
    product: "Which existing Shop product should this Spotlight promote?",
    item: "What item or offer are you promoting?",
    price: "What price or important detail should customers see?",
    message: "What should the customer do next?",
    media: "Will you add a picture, a short video, or both?",
    ready: "Your words are prepared. Add the real media below, then use the existing preview.",
  };
  return prompts[stage];
}

function newRequestId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return prefix + "-" + Date.now() + "-" + Math.random().toString(36).slice(2);
}

async function audioDurationSeconds(file: File): Promise<number> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<number>((resolve, reject) => {
      const audio = document.createElement("audio");
      const timer = window.setTimeout(() => reject(new Error("duration_timeout")), 5000);
      audio.preload = "metadata";
      audio.onloadedmetadata = () => {
        window.clearTimeout(timer);
        const duration = Number(audio.duration);
        if (Number.isFinite(duration) && duration > 0) resolve(duration);
        else reject(new Error("duration_unavailable"));
      };
      audio.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error("duration_unavailable"));
      };
      audio.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function SpotlightGuidedAssistant({
  shopId,
  clanId = null,
  communityName,
  products,
  selectedProductId,
  onProductSelected,
  productName,
  setProductName,
  priceNote,
  setPriceNote,
  message,
  setMessage,
  mediaChoice,
  setMediaChoice,
  flowStep,
  setFlowStep,
  isCompact,
}: Props) {
  const initialSession = React.useMemo<PersistedAssistantSession | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.sessionStorage.getItem(sessionKey(shopId));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as PersistedAssistantSession;
      if (
        parsed?.version !== 1 ||
        Number(parsed.shopId) !== Number(shopId) ||
        Number(parsed.clanId || 0) !== Number(clanId || 0)
      ) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }, [clanId, shopId]);
  const [stage, setStage] = React.useState<AssistantStage>(initialSession?.stage || "goal");
  const [history, setHistory] = React.useState<AssistantHistoryItem[]>(
    initialSession?.history || [{
      role: "guide",
      text: "I can guide this Spotlight setup. I will not publish or confirm anything for you.",
    }]
  );
  const [input, setInput] = React.useState(initialSession?.input || "");
  const [inputSource, setInputSource] = React.useState<"voice" | "typing">("typing");
  const [voiceFile, setVoiceFile] = React.useState<File | null>(null);
  const [transcribing, setTranscribing] = React.useState(false);
  const [transcriptionResult, setTranscriptionResult] =
    React.useState<BoundedAIAssistanceResult | null>(null);
  const [voiceError, setVoiceError] = React.useState("");
  const voiceIdentityRef = React.useRef<{ file: File; requestId: string } | null>(null);
  const availableProducts = React.useMemo(() => visibleProducts(products), [products]);

  React.useEffect(() => {
    if (!initialSession) return;
    const restoredProduct = availableProducts.find(
      (product) => Number(product.id) === Number(initialSession.selectedProductId || 0)
    );
    if (restoredProduct) onProductSelected(Number(restoredProduct.id));
    else if (initialSession.selectedProductId === null) onProductSelected(null);
    if (!safeText(productName) && safeText(initialSession.productName)) {
      setProductName(initialSession.productName);
    }
    if (!safeText(priceNote) && safeText(initialSession.priceNote)) {
      setPriceNote(initialSession.priceNote);
    }
    if (!safeText(message) && safeText(initialSession.message)) {
      setMessage(initialSession.message);
    }
    setMediaChoice(initialSession.mediaChoice || "image");
    if (initialSession.flowStep !== "preview") setFlowStep("upload");
  }, []);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const snapshot: PersistedAssistantSession = {
      version: 1,
      shopId,
      clanId: clanId ? Number(clanId) : null,
      communityName,
      stage,
      history: history.slice(-12),
      input,
      selectedProductId,
      productName,
      priceNote,
      message,
      mediaChoice,
      flowStep,
    };
    window.sessionStorage.setItem(sessionKey(shopId), JSON.stringify(snapshot));
  }, [
    clanId, communityName, flowStep, history, input, mediaChoice, message,
    priceNote, productName, selectedProductId, shopId, stage,
  ]);

  function addExchange(memberText: string, guideText: string, nextStage: AssistantStage) {
    setHistory((current) => [
      ...current,
      { role: "member", text: memberText, source: inputSource },
      { role: "guide", text: guideText },
    ]);
    setStage(nextStage);
    setInput("");
    setInputSource("typing");
    setTranscriptionResult(null);
    setVoiceFile(null);
    voiceIdentityRef.current = null;
  }

  function chooseProduct(product: AssistantProduct) {
    onProductSelected(Number(product.id));
    addExchange(
      safeText(product.name) || "Product " + product.id,
      "That exact Shop product is linked. Its saved name and listed price remain the source of truth.",
      "message"
    );
  }

  function useAnswer() {
    const answer = safeText(input);
    if (!answer) return;
    if (stage === "goal") {
      const goal = normalised(answer);
      if (!["spotlight", "promote", "promotion", "advert", "advertise"].some((word) => goal.includes(word))) {
        addExchange(
          answer,
          "This guide is limited to one Spotlight. Say or type that you want to set up or promote with Spotlight.",
          "goal"
        );
        return;
      }
      addExchange(
        answer,
        "I will keep this inside " + (communityName || "your current community") + " and use the existing Spotlight workflow.",
        "product"
      );
      return;
    }
    if (stage === "product") {
      const answerKey = normalised(answer);
      if (["general", "shop", "no product"].some((value) => answerKey.includes(value))) {
        onProductSelected(null);
        addExchange(
          answer,
          "This general Shop promotion will open the Shop instead of creating a product-specific purchase request.",
          "item"
        );
        return;
      }
      const match = availableProducts.find((product) => {
        const productKey = normalised(product.name);
        return productKey && (answerKey.includes(productKey) || productKey.includes(answerKey));
      });
      if (!match) {
        addExchange(
          answer,
          "I could not safely match that to a current visible Shop product. Choose an exact product button or type general promotion.",
          "product"
        );
        return;
      }
      chooseProduct(match);
      return;
    }
    if (stage === "item") {
      setProductName(answer);
      addExchange(answer, "Item saved in the existing Spotlight draft.", "price");
      return;
    }
    if (stage === "price") {
      setPriceNote(answer);
      addExchange(answer, "Price or important detail saved in the existing Spotlight draft.", "message");
      return;
    }
    if (stage === "message") {
      setMessage(answer);
      addExchange(answer, "Customer instruction saved. No request or publication was created.", "media");
      return;
    }
    if (stage === "media") {
      const mediaAnswer = normalised(answer);
      const choice: ShopControlSpotlightMediaChoice = mediaAnswer.includes("both")
        ? "both"
        : mediaAnswer.includes("video")
        ? "video"
        : "image";
      setMediaChoice(choice);
      setFlowStep("upload");
      const mediaLabel = choice === "both" ? "a picture and a short video" : "a " + choice;
      addExchange(
        answer,
        "The draft expects " + mediaLabel + ". Choose the real file below; preview and publish remain separate.",
        "ready"
      );
      return;
    }
    addExchange(
      answer,
      "Your correction is noted in this guide. Edit the existing Spotlight fields below before previewing.",
      "ready"
    );
  }

  async function transcribeVoice() {
    if (!voiceFile) return;
    setVoiceError("");
    setTranscribing(true);
    try {
      const duration = await audioDurationSeconds(voiceFile);
      const currentIdentity = voiceIdentityRef.current;
      const requestId = currentIdentity?.file === voiceFile
        ? currentIdentity.requestId
        : newRequestId("spotlight-voice");
      voiceIdentityRef.current = { file: voiceFile, requestId };
      const result = await requestSpotlightTranscription({
        shop_id: shopId,
        client_request_id: requestId,
        duration_seconds: duration,
        audio: voiceFile,
      });
      setTranscriptionResult(result);
      if (result.status === "succeeded" && safeText(result.suggestion_text)) {
        setInput(safeText(result.suggestion_text));
        setInputSource("voice");
      } else if (result.status === "unknown") {
        setVoiceError(
          "GSN cannot confirm whether transcription finished. Retry checks the same logical attempt."
        );
      } else {
        setVoiceError("That recording could not be transcribed. Record again or type the answer.");
      }
    } catch (error) {
      setVoiceError(
        error instanceof Error && error.message
          ? error.message
          : "Voice transcription could not finish. Your draft is unchanged."
      );
    } finally {
      setTranscribing(false);
    }
  }

  function resetGuide() {
    setStage("goal");
    setHistory([{ role: "guide", text: "Guide restarted. Your existing Spotlight draft remains unchanged." }]);
    setInput("");
    setInputSource("typing");
    setVoiceFile(null);
    setTranscriptionResult(null);
    setVoiceError("");
    voiceIdentityRef.current = null;
  }

  return (
    <details
      data-gsn-spotlight-guided-assistant="shared-typed-voice-task"
      style={{
        marginTop: 14,
        borderRadius: 20,
        border: "1px solid rgba(15,94,170,0.18)",
        background: "linear-gradient(180deg, #F7FBFF 0%, #FFFFFF 100%)",
        padding: isCompact ? 12 : 14,
      }}
    >
      <StableDisclosureSummary
        debugId="shop-control.spotlight.guide.toggle"
        stableHeight={46}
        style={{ color: "#0B1F33", fontWeight: 950 }}
      >
        Guide me with voice or typing (optional)
      </StableDisclosureSummary>
      <div style={{ marginTop: 12, display: "grid", gap: 12 }}>
        <div style={{ borderRadius: 16, background: "#FFFFFF", border: "1px solid rgba(15,94,170,0.12)", padding: 12 }}>
          <div style={{ color: "#0B1F33", fontSize: 15, fontWeight: 950 }}>{promptForStage(stage)}</div>
          <div style={{ marginTop: 5, color: "#52677C", fontSize: 12.5, lineHeight: 1.45 }}>
            Voice and typing use the same draft and deterministic next step. Nothing publishes here.
          </div>
        </div>

        {stage === "product" && availableProducts.length ? (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {availableProducts.slice(0, 6).map((product) => (
              <SubtleButton
                key={"spotlight-guide-product-" + product.id}
                type="button"
                onClick={() => chooseProduct(product)}
                debugId={"shop-control.spotlight.guide.product." + product.id}
                stableHeight={36}
                minWidth={0}
              >
                {safeText(product.name) || "Product " + product.id}
              </SubtleButton>
            ))}
            <SubtleButton
              type="button"
              onClick={() => {
                onProductSelected(null);
                addExchange(
                  "General promotion",
                  "This will promote the Shop without a product-specific purchase request.",
                  "item"
                );
              }}
              debugId="shop-control.spotlight.guide.product.general"
              stableHeight={36}
              minWidth={0}
            >
              General promotion
            </SubtleButton>
          </div>
        ) : null}

        <textarea
          value={input}
          onChange={(event) => {
            setInput(event.target.value);
            setInputSource("typing");
          }}
          placeholder="Type your answer, or transcribe a voice answer below."
          aria-label="Spotlight guide answer"
          style={{
            width: "100%",
            minHeight: 84,
            borderRadius: 16,
            border: "1px solid rgba(15,94,170,0.22)",
            padding: "12px 14px",
            color: "#0B1F33",
            background: "#FFFFFF",
            font: "inherit",
            resize: "vertical",
            boxSizing: "border-box",
          }}
        />
        {inputSource === "voice" ? (
          <div style={{ color: "#17426B", fontSize: 12.5, fontWeight: 800 }}>
            Transcript loaded into the same answer box. Correct misunderstood words before using it.
          </div>
        ) : null}

        <VoiceNoteRecorder
          value={voiceFile}
          onChange={(file) => {
            setVoiceFile(file);
            setTranscriptionResult(null);
            setVoiceError("");
            voiceIdentityRef.current = null;
          }}
          maxSeconds={30}
          disabled={transcribing}
          debugPrefix="shop-control.spotlight.guide.voice"
          compact
          startLabel="Record this answer"
        />
        {voiceFile ? (
          <SecondaryButton
            type="button"
            onClick={() => void transcribeVoice()}
            disabled={transcribing}
            busy={transcribing}
            busyLabel="Transcribing..."
            fullWidth
            debugId="shop-control.spotlight.guide.voice.transcribe"
          >
            Put recording into answer box
          </SecondaryButton>
        ) : null}
        {transcriptionResult?.simulated ? (
          <div
            data-gsn-ai-simulation-disclosure="spotlight-transcription"
            style={{ color: "#8A4B08", fontSize: 12.5, fontWeight: 900, lineHeight: 1.4 }}
          >
            Local test transcript — not live AI transcription. Provider submissions:{" "}
            {transcriptionResult.provider_submissions}; logical attempts:{" "}
            {transcriptionResult.logical_attempt_count}.
          </div>
        ) : null}
        {voiceError ? (
          <div role="alert" style={{ color: "#9F2424", fontSize: 12.5, fontWeight: 850 }}>{voiceError}</div>
        ) : null}

        <PrimaryButton
          type="button"
          onClick={useAnswer}
          disabled={!safeText(input)}
          fullWidth
          debugId="shop-control.spotlight.guide.use-answer"
        >
          Use this answer
        </PrimaryButton>

        {history.length > 1 ? (
          <details>
            <StableDisclosureSummary
              debugId="shop-control.spotlight.guide.history"
              stableHeight={40}
              style={{ color: "#24415C", fontWeight: 900, fontSize: 13 }}
            >
              Review this guided task
            </StableDisclosureSummary>
            <div style={{ marginTop: 8, display: "grid", gap: 7 }}>
              {history.slice(-8).map((item, index) => (
                <div
                  key={item.role + "-" + index + "-" + item.text}
                  style={{
                    borderRadius: 12,
                    padding: "8px 10px",
                    background: item.role === "guide" ? "#EEF6FF" : "#FFF8E7",
                    color: "#18324A",
                    fontSize: 12.5,
                    lineHeight: 1.4,
                  }}
                >
                  <strong>{item.role === "guide" ? "GSN guide" : "You"}:</strong>{" "}
                  {item.text}{item.source ? " (" + item.source + ")" : ""}
                </div>
              ))}
            </div>
          </details>
        ) : null}
        <SubtleButton
          type="button"
          onClick={resetGuide}
          debugId="shop-control.spotlight.guide.reset"
          stableHeight={34}
          minWidth={0}
        >
          Restart guide without clearing draft
        </SubtleButton>
      </div>
    </details>
  );
}
