import React, { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

type Stage = "intake" | "location" | "results" | "selected" | "guest" | "conversation" | "no-match" | "sourcing";
type Scenario = "match" | "no-match";
type SearchMode = "near" | "area" | "anywhere";

type Listing = {
  id: string;
  shop: string;
  title: string;
  detail: string;
  area: string;
  price: string;
  fulfilment: string;
  response: string;
};

const listings: Listing[] = [
  { id: "beans-new-haven", shop: "New Haven Family Foods", title: "2 bags of brown beans", detail: "Cleaned and ready for collection", area: "New Haven, Enugu", price: "GBP 46 per bag", fulfilment: "Collection or local delivery", response: "Usually replies today" },
  { id: "beans-independence", shop: "Independence Market Shop", title: "Brown beans, 50kg bag", detail: "Large household and trader quantities", area: "Independence Layout, Enugu", price: "GBP 44 per bag", fulfilment: "Collection; delivery can be discussed", response: "Usually replies within 24 hours" },
  { id: "beans-katsina", shop: "Katsina Grain Store", title: "Katsina white beans", detail: "Source-market price; transport is separate", area: "Katsina State, Nigeria", price: "GBP 31 per bag", fulfilment: "Delivery to be arranged", response: "Usually replies within 48 hours" },
];

declare global {
  interface Window {
    __GSN_ROUTE3_DEMO_RESULTS__?: { stage: Stage; actions: string[]; scenario: Scenario; source: string; searchMode: SearchMode; sourceArea: string; destinationArea: string };
  }
}

function queryChoice<T extends string>(name: string, values: readonly T[], fallback: T): T {
  const value = new URLSearchParams(window.location.search).get(name) as T | null;
  return value && values.includes(value) ? value : fallback;
}

function App() {
  const source = queryChoice("source", ["web", "whatsapp"] as const, "web");
  const scenario = queryChoice("scenario", ["match", "no-match"] as const, "match");
  const [stage, setStage] = useState<Stage>("intake");
  const [need, setNeed] = useState(scenario === "match" ? "I need a bag of beans" : "I need a specialised machine part");
  const [searchMode, setSearchMode] = useState<SearchMode>("near");
  const [sourceArea, setSourceArea] = useState("New Haven, Enugu");
  const [destinationArea, setDestinationArea] = useState("");
  const [selected, setSelected] = useState<Listing | null>(null);
  const [actions, setActions] = useState<string[]>([]);

  const record = (action: string, next: Stage) => {
    const nextActions = [...actions, action];
    setActions(nextActions);
    window.__GSN_ROUTE3_DEMO_RESULTS__ = { stage: next, actions: nextActions, scenario, source, searchMode, sourceArea, destinationArea };
    setStage(next);
  };

  const requestSummary = useMemo(() => need.trim() || "No request entered yet", [need]);
  const locationSummary = searchMode === "near" ? `Near ${sourceArea || "your area"}` : searchMode === "area" ? `From ${sourceArea || "the chosen area"}` : "Anywhere GSN has a published offer";

  return (
    <main className="demo-shell" data-demo-shell="route3-isolated">
      <header className="demo-header">
        <span className="eyebrow">Local simulation - no external services</span>
        <h1>Find something through GSN</h1>
        <p>A stranger describes a need, chooses where to search, compares genuine published offers, and reaches a seller without creating an account first.</p>
        <div className="source-pill">{source === "whatsapp" ? "WhatsApp-style entrance - simulated" : "Public web entrance - simulated"}</div>
      </header>

      <section className="phone" aria-label="Route 3 buyer journey">
        <div className="phone-topbar"><span>GSN public market</span><strong>{stageLabel(stage)}</strong></div>

        {stage === "intake" ? (
          <section className="card" data-demo-stage="intake">
            <span className="step-label">1 - Tell us what you need</span>
            <h2>What do you need?</h2>
            <label className="field-label" htmlFor="need">Use ordinary words</label>
            <textarea id="need" value={need} onChange={(event) => setNeed(event.target.value)} rows={3} />
            <p className="helper">You do not need to know a seller or understand GSN first.</p>
            <button className="primary" data-demo-action="continue-to-location" data-demo-primary="true" onClick={() => record("Describe need", "location")}>Continue</button>
          </section>
        ) : null}

        {stage === "location" ? (
          <section className="card" data-demo-stage="location">
            <span className="step-label">2 - Where should we look?</span>
            <h2>Choose the search area</h2>
            <p className="request-line"><strong>Your request:</strong> {requestSummary}</p>
            <div className="choice-grid" role="group" aria-label="Search area">
              <button className={searchMode === "near" ? "choice active" : "choice"} data-demo-action="search-near" onClick={() => setSearchMode("near")}>Near me<span>Use your current area</span></button>
              <button className={searchMode === "area" ? "choice active" : "choice"} data-demo-action="search-area" onClick={() => setSearchMode("area")}>Another place<span>For example, Katsina State</span></button>
              <button className={searchMode === "anywhere" ? "choice active" : "choice"} data-demo-action="search-anywhere" onClick={() => setSearchMode("anywhere")}>Anywhere<span>Show published offers</span></button>
            </div>
            {searchMode !== "anywhere" ? <label className="field-label" htmlFor="source-area">Where should the goods come from?</label> : null}
            {searchMode !== "anywhere" ? <input id="source-area" value={sourceArea} onChange={(event) => setSourceArea(event.target.value)} placeholder="Town, city or state" /> : null}
            <p className="helper">This is the source area. It can be different from where you want the goods delivered.</p>
            <button className="primary" data-demo-action="show-offers" data-demo-primary="true" onClick={() => record("Choose search area", scenario === "match" ? "results" : "no-match")}>Show offers</button>
          </section>
        ) : null}

        {stage === "results" ? (
          <section className="card" data-demo-stage="results">
            <span className="step-label">3 - Compare published offers</span>
            <h2>Offers from GSN sellers</h2>
            <p className="request-line"><strong>{requestSummary}</strong><span>{locationSummary}</span></p>
            <div className="notice success">These are published seller offers. GSN has not invented the price or confirmed stock.</div>
            <div className="listing-stack">
              {listings.map((listing) => (
                <article className="listing" key={listing.id}>
                  <div><strong>{listing.title}</strong><span>{listing.shop}</span><small>{listing.price} - {listing.area}</small><small>{listing.fulfilment} - {listing.response}</small></div>
                  <button className="secondary" data-demo-action="select-seller" onClick={() => { setSelected(listing); record("Choose seller offer", "selected"); }}>Compare</button>
                </article>
              ))}
            </div>
            <p className="helper">A lower source price may still cost more after transport. Check the full arrangement before agreeing.</p>
          </section>
        ) : null}

        {stage === "selected" && selected ? (
          <section className="card" data-demo-stage="selected">
            <span className="step-label">4 - Check the arrangement</span>
            <h2>{selected.shop}</h2>
            <div className="conversation-context"><strong>{selected.title} - {selected.price}</strong><span>{selected.area} - {selected.fulfilment}</span></div>
            <label className="field-label" htmlFor="destination-area">Where should it go? <span className="optional">Optional if you will collect</span></label>
            <input id="destination-area" value={destinationArea} onChange={(event) => setDestinationArea(event.target.value)} placeholder="Town or delivery area" />
            <p className="helper">The seller still confirms availability, delivery cost and final terms in the conversation.</p>
            <button className="primary" data-demo-action="continue-as-guest" data-demo-primary="true" onClick={() => record("Continue as guest", "guest")}>Continue as guest</button>
          </section>
        ) : null}

        {stage === "guest" && selected ? (
          <section className="card" data-demo-stage="guest">
            <span className="step-label">5 - Start the conversation</span>
            <h2>No account needed to begin</h2>
            <p>Give the seller a way to reply. You can create a full GSN account later if you want one.</p>
            <div className="preserved"><strong>Saved request</strong><span>{requestSummary}</span><span>{selected.shop} - {locationSummary}</span><span>{destinationArea ? `Delivery to ${destinationArea}` : "Collection or delivery to be discussed"}</span></div>
            <label className="field-label" htmlFor="guest-name">Your name</label>
            <input id="guest-name" placeholder="Your name" />
            <label className="field-label" htmlFor="guest-contact">Phone or WhatsApp number</label>
            <input id="guest-contact" placeholder="Phone or WhatsApp number" />
            <button className="primary" data-demo-action="open-guest-conversation" data-demo-primary="true" onClick={() => record("Open guest conversation", "conversation")}>Open conversation</button>
          </section>
        ) : null}

        {stage === "conversation" && selected ? (
          <section className="card" data-demo-stage="conversation" data-conversation-context="preserved">
            <span className="step-label">6 - Seller conversation</span>
            <h2>Ask {selected.shop}</h2>
            <div className="conversation-context"><strong>{requestSummary}</strong><span>{selected.title} - {selected.area}</span><span>{destinationArea ? `Delivery to ${destinationArea}` : "Collection or delivery to be agreed"}</span></div>
            <p className="helper">The seller can confirm price, availability, collection or delivery. This is not a payment or delivery guarantee.</p>
            <button className="primary" data-demo-action="send-enquiry" data-demo-primary="true" onClick={() => record("Send enquiry", "conversation")}>Send enquiry</button>
            <div className="done" data-run-complete="true">Stranger journey complete. The request reached the correct seller context without a membership or app download.</div>
          </section>
        ) : null}

        {stage === "no-match" ? (
          <section className="card" data-demo-stage="no-match">
            <span className="step-label">3 - No suitable published result</span>
            <h2>No matching offer yet</h2>
            <p>GSN could not find a published seller for this wording and area. That does not mean nobody can help.</p>
            <div className="notice">Your wording and search area will be kept so you do not have to type them again.</div>
            <button className="primary" data-demo-action="post-sourcing-request" data-demo-primary="true" onClick={() => record("Post sourcing request", "sourcing")}>Ask the community to help</button>
          </section>
        ) : null}

        {stage === "sourcing" ? (
          <section className="card" data-demo-stage="sourcing">
            <span className="step-label">4 - Demand Box handoff</span>
            <h2>Need preserved for Demand Box</h2>
            <p>{requestSummary}</p>
            <div className="done" data-run-complete="true">Search area: {locationSummary}. Next step: choose the permitted community scope and post the need. This simulation did not post anything.</div>
          </section>
        ) : null}
      </section>
    </main>
  );
}

function stageLabel(stage: Stage): string {
  if (stage === "intake") return "Describe";
  if (stage === "location") return "Search area";
  if (stage === "results") return "Offers";
  if (stage === "selected") return "Review";
  if (stage === "guest") return "Guest contact";
  if (stage === "conversation") return "Conversation";
  if (stage === "no-match") return "No result";
  return "Demand Box";
}

createRoot(document.getElementById("root")!).render(<App />);


