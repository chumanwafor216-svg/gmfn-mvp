import React, { useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { GsnRealisticIcon } from "../../../src/components/GsnRealisticIcon";
import {
  PrimaryButton,
  SecondaryButton,
  SubtleButton,
} from "../../../src/components/StableButton";
import "./styles.css";

type JourneyVariant = "current" | "proposed";
type DemoIdentity = "owner" | "anonymous" | "non-owner" | "invalid";
type DemoSource = "demand" | "generic" | "spotlight";
type DemoContact = "available" | "unavailable";
type JourneyStage = "request" | "matches" | "shop" | "contact" | "external" | "return" | "done";

type AuthorityResult = {
  state: "validated" | "anonymous" | "forbidden" | "mismatch" | "not-applicable";
  demandId?: number;
  productId?: number;
  shopId?: number;
  demandTitle?: string;
  productTitle?: string;
  shopName?: string;
  contactAvailable?: boolean;
};

type StudyAnswers = {
  product: string;
  demand: string;
  agreement: string;
};

type JourneyMetrics = {
  actions: string[];
  contactActions: number;
  elapsedMs: number | null;
  incorrectNavigation: number;
  coordinatorAssistance: number;
  answers: StudyAnswers;
};

declare global {
  interface Window {
    __GSN_CONTINUITY_DEMO_RESULTS__?: Record<string, JourneyMetrics>;
  }
}

const authoritativeHandoff = {
  demandId: 73,
  productId: 810,
  shopId: 81,
  ownerUserId: 216,
  demandTitle: "Need school transport",
  productTitle: "Weekday school driver",
  shopName: "Awka Family Transport",
};

function validateSimulatedHandoff(identity: DemoIdentity, source: DemoSource, contact: DemoContact): AuthorityResult {
  if (source !== "demand") return { state: "not-applicable" };
  if (identity === "anonymous") return { state: "anonymous" };
  if (identity === "non-owner") return { state: "forbidden" };
  if (identity === "invalid") return { state: "mismatch" };
  return {
    state: "validated",
    demandId: authoritativeHandoff.demandId,
    productId: authoritativeHandoff.productId,
    shopId: authoritativeHandoff.shopId,
    demandTitle: authoritativeHandoff.demandTitle,
    productTitle: authoritativeHandoff.productTitle,
    shopName: authoritativeHandoff.shopName,
    contactAvailable: contact === "available",
  };
}

function queryChoice<T extends string>(name: string, allowed: readonly T[], fallback: T): T {
  const value = new URLSearchParams(window.location.search).get(name) as T | null;
  return value && allowed.includes(value) ? value : fallback;
}

function initialStage(source: DemoSource): JourneyStage {
  return source === "demand" ? "matches" : "shop";
}

function journeyTitle(variant: JourneyVariant): string {
  return variant === "current" ? "Current journey" : "Proposed journey";
}

function expectedContactActionCount(variant: JourneyVariant, source: DemoSource, authority: AuthorityResult): number {
  if (source !== "demand") return 3;
  if (variant === "proposed" && authority.state === "validated" && authority.contactAvailable) return 2;
  return 4;
}

function countContactActions(actions: string[]): number {
  return actions.filter((action) => action !== "Return to request").length;
}

function genericMessage(): string {
  return "Hello, I found Awka Family Transport on GSN. I would like to chat with the owner.";
}

function contextualMessage(authority: AuthorityResult): string {
  return `Hello, I am asking about ${authority.productTitle} for my GSN request: ${authority.demandTitle}.`;
}

function StudyOption({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="study-option"
      aria-pressed={active}
      data-study-action="true"
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function JourneyDemo({
  variant,
  identity,
  source,
  contact,
  showStudy,
}: {
  variant: JourneyVariant;
  identity: DemoIdentity;
  source: DemoSource;
  contact: DemoContact;
  showStudy: boolean;
}) {
  const authority = useMemo(() => validateSimulatedHandoff(identity, source, contact), [contact, identity, source]);
  const [stage, setStage] = useState<JourneyStage>(() => initialStage(source));
  const [actions, setActions] = useState<string[]>([]);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);
  const [incorrectNavigation, setIncorrectNavigation] = useState(0);
  const [coordinatorAssistance, setCoordinatorAssistance] = useState(0);
  const [answers, setAnswers] = useState<StudyAnswers>({ product: "", demand: "", agreement: "" });
  const startedAtRef = useRef<number | null>(null);
  const resultKey = `${variant}:${identity}:${source}`;
  const validatedDemand = variant === "proposed" && authority.state === "validated" && source === "demand";
  const simplified = validatedDemand && authority.contactAvailable === true;
  const expectedContactActions = expectedContactActionCount(variant, source, authority);
  const expectedFullActions = expectedContactActions + (source === "demand" ? 1 : 0);

  const publishMetrics = (next: Partial<JourneyMetrics> = {}) => {
    const metrics: JourneyMetrics = {
      actions,
      contactActions: countContactActions(actions),
      elapsedMs,
      incorrectNavigation,
      coordinatorAssistance,
      answers,
      ...next,
    };
    window.__GSN_CONTINUITY_DEMO_RESULTS__ = {
      ...(window.__GSN_CONTINUITY_DEMO_RESULTS__ || {}),
      [resultKey]: metrics,
    };
  };

  const recordAction = (label: string, nextStage: JourneyStage, incorrect = false) => {
    const now = performance.now();
    const startedAt = startedAtRef.current ?? now;
    startedAtRef.current = startedAt;
    const nextActions = [...actions, label];
    const nextContactActions = countContactActions(nextActions);
    const nextIncorrect = incorrectNavigation + (incorrect ? 1 : 0);
    const nextElapsed = nextStage === "done" ? Math.max(0, Math.round(now - startedAt)) : elapsedMs;
    setActions(nextActions);
    setIncorrectNavigation(nextIncorrect);
    setElapsedMs(nextElapsed);
    setStage(nextStage);
    publishMetrics({
      actions: nextActions,
      contactActions: nextContactActions,
      incorrectNavigation: nextIncorrect,
      elapsedMs: nextElapsed,
    });
  };

  const reset = () => {
    startedAtRef.current = null;
    setStage(initialStage(source));
    setActions([]);
    setElapsedMs(null);
    setIncorrectNavigation(0);
    setCoordinatorAssistance(0);
    setAnswers({ product: "", demand: "", agreement: "" });
    window.__GSN_CONTINUITY_DEMO_RESULTS__ = {
      ...(window.__GSN_CONTINUITY_DEMO_RESULTS__ || {}),
      [resultKey]: {
        actions: [],
        contactActions: 0,
        elapsedMs: null,
        incorrectNavigation: 0,
        coordinatorAssistance: 0,
        answers: { product: "", demand: "", agreement: "" },
      },
    };
  };

  const updateAnswer = (key: keyof StudyAnswers, value: string) => {
    const nextAnswers = { ...answers, [key]: value };
    setAnswers(nextAnswers);
    publishMetrics({ answers: nextAnswers });
  };

  const addAssistance = () => {
    const next = coordinatorAssistance + 1;
    setCoordinatorAssistance(next);
    publishMetrics({ coordinatorAssistance: next });
  };

  const returnToRequest = () => {
    recordAction("Back to request", "request", true);
  };

  const sourceLabel = source === "demand" ? "DemandBox match" : source === "spotlight" ? "Spotlight visit" : "Generic Shop visit";
  const authorityBoundary = authority.state === "validated"
    ? "Original request, product and Shop validated for the signed-in requester."
    : authority.state === "anonymous"
      ? "Request context hidden. Sign-in authority is absent, so ordinary Shop contact remains."
      : authority.state === "forbidden"
        ? "Request context hidden. This signed-in member does not own the request."
        : authority.state === "mismatch"
          ? "Request context hidden. The request, product and Shop do not form an authoritative match."
          : "This visit did not originate from DemandBox. Existing Shop contact remains unchanged.";

  return (
    <section className="journey-column" data-demo-journey={variant} data-demo-source={source} data-demo-identity={identity}>
      <div className="journey-heading">
        <h2>{journeyTitle(variant)}</h2>
        <span className="journey-badge">Contact {expectedContactActions} · full task {expectedFullActions}</span>
      </div>
      <div className="journey-phone">
        <header className="phone-topbar">
          <div className="phone-topbar__title">
            <span>{sourceLabel}</span>
            <strong>{stage === "request" || stage === "matches" ? "Demand Box" : "Public Shop"}</strong>
          </div>
          <span className="action-counter" data-action-count={actions.length}>{actions.length} actions</span>
        </header>

        <main className="phone-content">
          {stage === "request" ? (
            <article className="stage-card" data-demo-stage="request">
              <div className="stage-card__identity">
                <GsnRealisticIcon name="community-building" size={46} decorative />
                <div className="stage-card__copy">
                  <small>Blessed Satch family Marketplace</small>
                  <h3>{authoritativeHandoff.demandTitle}</h3>
                </div>
              </div>
              <p style={{ margin: 0, color: "#425e78", lineHeight: 1.48 }}>
                A driver is needed on weekday mornings.
              </p>
              <PrimaryButton
                fullWidth
                stableHeight={54}
                debugId={`${variant}.view-matches`}
                data-demo-action="view-matches"
                data-demo-primary="true"
                onClick={() => recordAction("View matches", "matches")}
              >
                View matches
              </PrimaryButton>
            </article>
          ) : null}

          {stage === "matches" ? (
            <article className="stage-card" data-demo-stage="matches">
              <div className="stage-card__copy">
                <small>Possible match</small>
                <h3>{variant === "proposed" ? "Ask this seller" : "Check this listing"}</h3>
                <p>Availability and suitability are not confirmed.</p>
              </div>
              {validatedDemand ? (
                <div className="request-context request-context--compact" data-request-context="validated">
                  <GsnRealisticIcon name="shopping-cart" size={36} decorative />
                  <div className="request-context__copy">
                    <small>For your request</small>
                    <strong>{authority.demandTitle}</strong>
                  </div>
                </div>
              ) : null}
              <div className="match-row">
                <GsnRealisticIcon name="shop-storefront" size={44} decorative />
                <div>
                  <strong>{authoritativeHandoff.productTitle}</strong>
                  <span>{authoritativeHandoff.shopName} · same community</span>
                </div>
              </div>
              {simplified ? (
                <>
                  <div className="authority-note" data-authority-state="validated">{authorityBoundary}</div>
                  <PrimaryButton
                    fullWidth
                    stableHeight={56}
                    debugId={`${variant}.ask-seller`}
                    data-demo-action="ask-seller"
                    data-demo-primary="true"
                    onClick={() => recordAction("Ask seller", "external")}
                  >
                    <GsnRealisticIcon name="phone-contact" size={34} decorative />
                    Ask seller
                  </PrimaryButton>
                  <div className="match-secondary-actions">
                    <SecondaryButton
                      fullWidth
                      stableHeight={46}
                      debugId={`${variant}.view-shop`}
                      data-demo-action="view-shop"
                      onClick={() => recordAction("View Shop", "shop")}
                    >
                      View Shop
                    </SecondaryButton>
                    <SubtleButton
                      fullWidth
                      stableHeight={46}
                      debugId={`${variant}.back-to-request`}
                      data-demo-action="back-to-request"
                      onClick={returnToRequest}
                    >
                      Back to request
                    </SubtleButton>
                  </div>
                </>
              ) : validatedDemand && authority.contactAvailable === false ? (
                <>
                  <div className="fallback-note" data-authority-state="contact-unavailable">
                    Seller contact is unavailable. No request details will be shared. You can still view the Shop.
                  </div>
                  <SecondaryButton
                    fullWidth
                    stableHeight={50}
                    debugId={`${variant}.view-shop`}
                    data-demo-action="view-shop"
                    data-demo-primary="true"
                    onClick={() => recordAction("View Shop", "shop")}
                  >
                    View Shop
                  </SecondaryButton>
                  <SubtleButton
                    fullWidth
                    stableHeight={44}
                    debugId={`${variant}.back-to-request`}
                    data-demo-action="back-to-request"
                    onClick={returnToRequest}
                  >
                    Back to request
                  </SubtleButton>
                </>
              ) : (
                <PrimaryButton
                  fullWidth
                  stableHeight={54}
                  debugId={`${variant}.open-supply`}
                  data-demo-action="open-supply"
                  data-demo-primary="true"
                  onClick={() => recordAction("Open supply", "shop")}
                >
                  Open supply
                </PrimaryButton>
              )}
            </article>
          ) : null}

          {stage === "shop" ? (
            <article className="stage-card" data-demo-stage="shop">
              <div className="stage-card__identity">
                <GsnRealisticIcon name="shop-storefront" size={48} decorative />
                <div className="stage-card__copy">
                  <small>Public Shop</small>
                  <h3>{authoritativeHandoff.shopName}</h3>
                  <p>{authoritativeHandoff.productTitle}</p>
                </div>
              </div>

              {simplified ? (
                <>
                  <div className="request-context" data-request-context="validated">
                    <GsnRealisticIcon name="shopping-cart" size={42} decorative />
                    <div className="request-context__copy">
                      <small>From your request</small>
                      <strong>{authority.demandTitle}</strong>
                    </div>
                  </div>
                  <div className="authority-note" data-authority-state="validated">{authorityBoundary}</div>
                  <PrimaryButton
                    fullWidth
                    stableHeight={56}
                    debugId={`${variant}.ask-seller`}
                    data-demo-action="ask-seller"
                    data-demo-primary="true"
                    onClick={() => recordAction("Ask seller", "external")}
                  >
                    <GsnRealisticIcon name="phone-contact" size={34} decorative />
                    Ask seller
                  </PrimaryButton>
                  <SecondaryButton
                    fullWidth
                    stableHeight={48}
                    debugId={`${variant}.back-to-request`}
                    data-demo-action="back-to-request"
                    onClick={returnToRequest}
                  >
                    Back to request
                  </SecondaryButton>
                </>
              ) : validatedDemand && authority.contactAvailable === false ? (
                <>
                  <div className="fallback-note" data-authority-state="contact-unavailable">
                    Seller contact is unavailable. No request details will be shared.
                  </div>
                  <SecondaryButton
                    fullWidth
                    stableHeight={48}
                    debugId={`${variant}.back-to-request`}
                    data-demo-action="back-to-request"
                    data-demo-primary="true"
                    onClick={returnToRequest}
                  >
                    Back to request
                  </SecondaryButton>
                </>
              ) : (
                <>
                  {variant === "proposed" ? (
                    <div className={authority.state === "not-applicable" ? "authority-note" : "fallback-note"} data-authority-state={authority.state}>
                      {authorityBoundary}
                    </div>
                  ) : null}
                  <PrimaryButton
                    fullWidth
                    stableHeight={56}
                    debugId={`${variant}.whatsapp`}
                    data-demo-action="whatsapp"
                    data-demo-primary="true"
                    onClick={() => recordAction("WhatsApp", "contact")}
                  >
                    <GsnRealisticIcon name="phone-contact" size={34} decorative />
                    WhatsApp
                  </PrimaryButton>
                </>
              )}
            </article>
          ) : null}

          {stage === "contact" ? (
            <article className="stage-card" data-demo-stage="contact">
              <div className="stage-card__copy">
                <small>Contact the Shop</small>
                <h3>Choose how to contact</h3>
                <p>This is the existing generic Shop contact panel.</p>
              </div>
              <div className="secondary-actions">
                <PrimaryButton
                  fullWidth
                  stableHeight={52}
                  debugId={`${variant}.chat`}
                  data-demo-action="chat"
                  data-demo-primary="true"
                  onClick={() => recordAction("Chat", "external")}
                >
                  Chat
                </PrimaryButton>
                <SecondaryButton
                  fullWidth
                  stableHeight={52}
                  debugId={`${variant}.call`}
                  data-demo-action="call"
                  onClick={() => recordAction("Call", "external")}
                >
                  Call
                </SecondaryButton>
              </div>
            </article>
          ) : null}

          {stage === "external" ? (
            <article className="stage-card" data-demo-stage="external">
              <div className="stage-card__identity">
                <GsnRealisticIcon name="phone-contact" size={48} decorative />
                <div className="stage-card__copy">
                  <small>Intercepted WhatsApp preview</small>
                  <h3>No message will be sent</h3>
                </div>
              </div>
              <div className="simulation-preview" data-external-contact="intercepted">
                <strong>Message preview</strong>
                <span>{simplified ? contextualMessage(authority) : genericMessage()}</span>
              </div>
              <div className="agreement-boundary">
                Contacting the seller does not mean an agreement has been reached.
              </div>
              <PrimaryButton
                fullWidth
                stableHeight={56}
                debugId={`${variant}.simulated-send`}
                data-demo-action="simulated-send"
                data-demo-primary="true"
                onClick={() => recordAction("Send", source === "demand" ? "return" : "done")}
              >
                Simulate send
              </PrimaryButton>
            </article>
          ) : null}

          {stage === "return" ? (
            <article className="stage-card" data-demo-stage="return">
              <div className="stage-card__identity">
                <GsnRealisticIcon name="community-building" size={46} decorative />
                <div className="stage-card__copy">
                  <small>Contact step complete</small>
                  <h3>Return to your request</h3>
                </div>
              </div>
              <div className="simulation-preview">
                <strong>No message was sent</strong>
                <span>For the full task, return to {authoritativeHandoff.demandTitle}.</span>
              </div>
              <PrimaryButton
                fullWidth
                stableHeight={56}
                debugId={`${variant}.return-to-request`}
                data-demo-action="return-to-request"
                data-demo-primary="true"
                onClick={() => recordAction("Return to request", "done")}
              >
                Back to request
              </PrimaryButton>
            </article>
          ) : null}

          {stage === "done" ? (
            <article className="completion-panel" data-run-complete="true">
              <h3>{source === "demand" ? "Returned to request" : "Journey complete"}</h3>
              <p>
                {source === "demand"
                  ? "The original request is restored. Contact was simulated; no message, agreement or trade record was created."
                  : "The contact was simulated. No message, analytics event, agreement or trade record was created."}
              </p>
              {source === "demand" ? (
                <div className="request-context request-context--compact" data-returned-request="true">
                  <GsnRealisticIcon name="shopping-cart" size={36} decorative />
                  <div className="request-context__copy">
                    <small>Original request</small>
                    <strong>{authoritativeHandoff.demandTitle}</strong>
                    <span>{authoritativeHandoff.productTitle}</span>
                  </div>
                </div>
              ) : null}
              <div className="study-summary">
                <div><strong data-result-actions>{actions.length}</strong><span>full actions</span></div>
                <div><strong data-result-contact-actions>{countContactActions(actions)}</strong><span>contact actions</span></div>
                <div><strong data-result-errors>{incorrectNavigation}</strong><span>wrong turns</span></div>
                <div><strong data-result-assistance>{coordinatorAssistance}</strong><span>assists</span></div>
                <div><strong data-result-time>{elapsedMs ?? 0}ms</strong><span>local elapsed</span></div>
              </div>

              {showStudy ? (
                <div className="study-questions" data-study-questions="true">
                  <div className="study-question">
                    <strong>What product were you asking about?</strong>
                    <div className="study-options">
                      {[
                        ["driver", authoritativeHandoff.productTitle],
                        ["general", "The Shop generally"],
                        ["unsure", "Not sure"],
                      ].map(([value, label]) => (
                        <StudyOption key={value} active={answers.product === value} onClick={() => updateAnswer("product", value)}>{label}</StudyOption>
                      ))}
                    </div>
                  </div>
                  <div className="study-question">
                    <strong>Which request started this?</strong>
                    <div className="study-options">
                      {[
                        ["transport", authoritativeHandoff.demandTitle],
                        ["browse", "I was only browsing"],
                        ["unsure", "Not sure"],
                      ].map(([value, label]) => (
                        <StudyOption key={value} active={answers.demand === value} onClick={() => updateAnswer("demand", value)}>{label}</StudyOption>
                      ))}
                    </div>
                  </div>
                  <div className="study-question">
                    <strong>Has an agreement been reached?</strong>
                    <div className="study-options">
                      {[
                        ["no", "No"],
                        ["yes", "Yes"],
                        ["unsure", "Not sure"],
                      ].map(([value, label]) => (
                        <StudyOption key={value} active={answers.agreement === value} onClick={() => updateAnswer("agreement", value)}>{label}</StudyOption>
                      ))}
                    </div>
                  </div>
                </div>
              ) : null}

              <SubtleButton fullWidth stableHeight={44} debugId={`${variant}.reset`} data-study-action="true" onClick={reset}>
                Reset local demo
              </SubtleButton>
            </article>
          ) : null}
        </main>
      </div>

      {showStudy ? (
        <div className="research-controls">
          <span>Researcher only: record a coordinator prompt.</span>
          <button type="button" data-study-action="true" data-demo-assistance onClick={addAssistance}>
            Assistance +1
          </button>
        </div>
      ) : null}
    </section>
  );
}

function App() {
  const view = queryChoice("view", ["compare", "single"] as const, "compare");
  const variant = queryChoice("variant", ["current", "proposed"] as const, "current");
  const identity = queryChoice("identity", ["owner", "anonymous", "non-owner", "invalid"] as const, "owner");
  const source = queryChoice("source", ["demand", "generic", "spotlight"] as const, "demand");
  const contact = queryChoice("contact", ["available", "unavailable"] as const, "available");
  const showStudy = new URLSearchParams(window.location.search).get("study") !== "0";

  return (
    <div className="demo-shell" data-demo-shell="isolated" data-demo-network="none">
      <header className="demo-header">
        <span className="demo-header__eyebrow">Local validation only</span>
        <h1>DemandBox to seller continuity</h1>
        <p>
          A production-safe comparison of the existing seller-contact journey and a simulated continuity improvement.
        </p>
        <div className="simulation-notice" data-simulation-boundary="true">
          No production data · no analytics writes · no WhatsApp message · no agreement or trade record
        </div>
      </header>

      {view === "compare" ? (
        <div className="comparison-grid" data-demo-view="compare">
          <JourneyDemo variant="current" identity="owner" source="demand" contact="available" showStudy={showStudy} />
          <JourneyDemo variant="proposed" identity="owner" source="demand" contact="available" showStudy={showStudy} />
        </div>
      ) : (
        <div className="single-grid" data-demo-view="single">
          <JourneyDemo variant={variant} identity={identity} source={source} contact={contact} showStudy={showStudy} />
        </div>
      )}

      <footer className="demo-footer">
        The proposed journey validates context against a simulated copy of the existing authenticated trade-handoff contract. It does not change GSN product code.
      </footer>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

