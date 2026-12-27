import { FormEvent, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  createPublicDiscoveryGuestDemand,
  getAccessToken,
  createPublicDiscoveryGuestEnquiry,
  searchPublicMerchantDiscovery,
  type PublicDiscoveryResult,
} from "../lib/api";
import {
  CommunityEntryShell,
  EntryNotice,
  entryFieldStyle,
  entryLabelStyle,
} from "../components/CommunityEntryShell";
import { StableButton, StableCtaLink } from "../components/StableButton";
import { writePublicDiscoveryDemandDraft } from "../lib/publicBuyerContinuation";
import { brandInnerCard, brandHelperText, gmfnBrand } from "../styles/gmfnBrand";

type SearchFilters = {
  q: string;
  category: string;
  area: string;
};

function errorMessage(error: any): string {
  const detail = error?.detail || error?.response?.detail;
  return String(detail?.message || detail || error?.message || "Public discovery is not available.");
}

function isNoRecipientError(error: any): boolean {
  return (
    Number(error?.status || 0) === 409 &&
    String(error?.message || "").toLowerCase().includes("no published merchant")
  );
}

function safeReturnPath(value: string | null): string {
  const candidate = String(value || "").trim();
  return candidate.startsWith("/") && !candidate.startsWith("//")
    ? candidate
    : "/app/marketplace";
}

function ResultCard({
  item,
  initialArea,
  source,
}: {
  item: PublicDiscoveryResult;
  initialArea: string;
  source: "public-discovery" | "similar-products";
}) {
  const terms = [...(item.categories || []), ...(item.capability_terms || [])].slice(0, 3);
  const [showEnquiry, setShowEnquiry] = useState(false);
  const [buyerName, setBuyerName] = useState("");
  const [buyerContact, setBuyerContact] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [buyerArea, setBuyerArea] = useState(initialArea);
  const [message, setMessage] = useState("");
  const [enquiryBusy, setEnquiryBusy] = useState(false);
  const [enquiryError, setEnquiryError] = useState("");
  const [enquirySuccess, setEnquirySuccess] = useState("");
  const [guestAccessUrl, setGuestAccessUrl] = useState("");

  async function submitEnquiry(event: FormEvent) {
    event.preventDefault();
    setEnquiryBusy(true);
    setEnquiryError("");
    setEnquirySuccess("");
    try {
      const result = await createPublicDiscoveryGuestEnquiry({
        publication_id: item.publication_id,
        buyer_name: buyerName.trim(),
        buyer_contact: buyerContact.trim(),
        quantity: quantity.trim(),
        buyer_area: buyerArea.trim(),
        message: message.trim() || undefined,
      });
      setEnquirySuccess(`Sent to ${item.shop_name}. The seller will see ${item.offer_name}, ${quantity.trim()}, and ${buyerArea.trim()}.`);
      setGuestAccessUrl(result.guest_access_url);
      setShowEnquiry(false);
    } catch (caught) {
      setEnquiryError(errorMessage(caught));
    } finally {
      setEnquiryBusy(false);
    }
  }
  return (
    <article
      style={{
        ...brandInnerCard(),
        padding: 14,
        display: "grid",
        gap: 12,
        border: `1px solid ${gmfnBrand.colors.line}`,
      }}
    >
      {item.image_url ? (
        <img
          src={item.image_url}
          alt=""
          style={{
            width: "100%",
            maxHeight: 220,
            objectFit: "cover",
            borderRadius: 16,
            background: "#E8EEF5",
          }}
        />
      ) : null}
      <div style={{ display: "grid", gap: 6 }}>
        <div style={{ color: gmfnBrand.colors.accent, fontSize: 12, fontWeight: 900 }}>
          {item.shop_name}
        </div>
        <h2 style={{ margin: 0, color: gmfnBrand.colors.ink, fontSize: 21 }}>
          {item.offer_name}
        </h2>
        {item.offer_description ? (
          <p style={{ ...brandHelperText(), margin: 0 }}>{item.offer_description}</p>
        ) : null}
        {item.price ? (
          <strong style={{ color: gmfnBrand.colors.ink }}>
            {[item.currency, item.price].filter(Boolean).join(" ")}
          </strong>
        ) : null}
        {terms.length ? (
          <div style={{ ...brandHelperText(), margin: 0 }}>{terms.join(" · ")}</div>
        ) : null}
        <div style={{ ...brandHelperText(), margin: 0 }}>
          {item.service_areas?.length
            ? item.service_areas.join(" · ")
            : item.remote_available
              ? "Remote service"
              : "Ask the shop about service area"}
          {" · "}
          Ask seller to confirm availability
        </div>
        <div style={{ ...brandHelperText(), margin: 0 }}>
          {item.contact_available
            ? "A public contact route is available in the shop."
            : "Open the shop to view its published information."}
        </div>
      </div>
      <div style={{ display: "grid", gap: 8 }}>
        <StableButton
          type="button"
          kind="primary"
          fullWidth
          onClick={() => {
            setShowEnquiry((current) => !current);
            setEnquiryError("");
          }}
          debugId={`public-discovery.enquire.${item.publication_id}`}
        >
          {showEnquiry ? "Close enquiry" : "Ask this seller"}
        </StableButton>
        <StableCtaLink
          to={`${item.shop_path}?product_id=${encodeURIComponent(String(item.offer_id))}&source=${source}`}
          kind="secondary"
          fullWidth
          debugId={`public-discovery.open.${item.publication_id}`}
        >
          Open shop
        </StableCtaLink>
      </div>
      {showEnquiry ? (
        <form onSubmit={submitEnquiry} style={{ display: "grid", gap: 10, padding: 14, borderRadius: 16, background: "#F5F8FC", border: `1px solid ${gmfnBrand.colors.line}` }}>
          <div style={{ color: gmfnBrand.colors.ink, fontWeight: 900 }}>Send a simple enquiry — no sign-up or download</div>
          <label style={entryLabelStyle}>Your name<input required value={buyerName} onChange={(event) => setBuyerName(event.target.value)} style={entryFieldStyle} /></label>
          <label style={entryLabelStyle}>Phone or WhatsApp<input required value={buyerContact} onChange={(event) => setBuyerContact(event.target.value)} style={entryFieldStyle} /></label>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
            <label style={entryLabelStyle}>Quantity<input required value={quantity} onChange={(event) => setQuantity(event.target.value)} placeholder="Example: 1 bag" style={entryFieldStyle} /></label>
            <label style={entryLabelStyle}>Where do you need it?<input required value={buyerArea} onChange={(event) => setBuyerArea(event.target.value)} placeholder="Example: New Haven, Enugu" style={entryFieldStyle} /></label>
          </div>
          <label style={entryLabelStyle}>Extra detail (optional)<textarea value={message} onChange={(event) => setMessage(event.target.value)} rows={3} style={{ ...entryFieldStyle, resize: "vertical" }} /></label>
          {enquiryError ? <EntryNotice tone="error">{enquiryError}</EntryNotice> : null}
          <StableButton type="submit" kind="primary" fullWidth busy={enquiryBusy} busyLabel="Sending..." debugId={`public-discovery.send.${item.publication_id}`}>Send enquiry</StableButton>
        </form>
      ) : null}
      {enquirySuccess ? <EntryNotice tone="success">{enquirySuccess}{guestAccessUrl ? <><br /><StableCtaLink to={guestAccessUrl} kind="secondary" fullWidth>Open private enquiry link</StableCtaLink></> : null}</EntryNotice> : null}
    </article>
  );
}

function GuestDemandForm({
  initialQuery,
  initialCategory,
  initialArea,
  shopId,
  directMerchant = false,
}: {
  initialQuery: string;
  initialCategory: string;
  initialArea: string;
  shopId?: number;
  directMerchant?: boolean;
}) {
  const [buyerName, setBuyerName] = useState("");
  const [buyerContact, setBuyerContact] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [buyerArea, setBuyerArea] = useState(initialArea);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [noRecipient, setNoRecipient] = useState(false);
  const [success, setSuccess] = useState("");
  const [guestAccess, setGuestAccess] = useState<Array<{ enquiry_id: string; guest_access_url: string }>>([]);
  const demandClientRequestId = useRef(
    `public-demand-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`
  );

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    setNoRecipient(false);
    try {
      const result = await createPublicDiscoveryGuestDemand({
        query: initialQuery.trim() || initialCategory.trim(),
        category: initialCategory.trim() || undefined,
        shop_id: shopId,
        buyer_name: buyerName.trim(),
        buyer_contact: buyerContact.trim(),
        quantity: quantity.trim(),
        buyer_area: buyerArea.trim(),
        message: message.trim() || undefined,
        client_request_id: demandClientRequestId.current,
      });
      setSuccess(
        directMerchant
          ? "Your request was sent directly to this shop. The merchant can use the contact you provided to reply."
          : `Your request was sent to ${result.recipient_count} eligible published shop${result.recipient_count === 1 ? "" : "s"}. They can use the contact you provided to reply.`
      );
      setGuestAccess(result.guest_access || []);
    } catch (caught) {
      if (isNoRecipientError(caught)) {
        setNoRecipient(true);
        setError("No eligible published shop received this request. Nothing was sent.");
      } else {
        setError(errorMessage(caught));
      }
    } finally {
      setBusy(false);
    }
  }

  if (success) return <div style={{ display: "grid", gap: 10 }}><EntryNotice tone="success">{success}</EntryNotice>{guestAccess.map((item) => <StableCtaLink key={item.enquiry_id} to={item.guest_access_url} kind="secondary" fullWidth>Open private enquiry link</StableCtaLink>)}</div>;

  return (
    <form
      onSubmit={submit}
      style={{
        display: "grid",
        gap: 10,
        padding: 14,
        borderRadius: 16,
        background: "#F5F8FC",
        border: `1px solid ${gmfnBrand.colors.line}`,
      }}
    >
      {directMerchant ? (
        <div style={{ color: gmfnBrand.colors.ink, fontWeight: 900 }}>
          Can't find it? I can help.
        </div>
      ) : null}
      <div style={{ color: gmfnBrand.colors.ink, fontWeight: 900 }}>
        {directMerchant
          ? "Send a request to this shop — no sign-up required"
          : "Ask eligible local shops — no sign-up required"}
      </div>
      <div style={{ ...brandHelperText(), margin: 0 }}>
        {directMerchant
          ? "This request goes only to the shop you opened. Private conversations still require a GSN account."
          : "GSN will send only this request and your chosen contact to published shops that are eligible for the area or category. Private conversations still require a GSN account."}
      </div>
      <label style={entryLabelStyle}>
        Your name
        <input required value={buyerName} onChange={(event) => setBuyerName(event.target.value)} style={entryFieldStyle} />
      </label>
      <label style={entryLabelStyle}>
        Phone or WhatsApp
        <input required value={buyerContact} onChange={(event) => setBuyerContact(event.target.value)} style={entryFieldStyle} />
      </label>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
        <label style={entryLabelStyle}>
          Quantity
          <input required value={quantity} onChange={(event) => setQuantity(event.target.value)} placeholder="Example: 1 bag" style={entryFieldStyle} />
        </label>
        <label style={entryLabelStyle}>
          Where do you need it?
          <input required value={buyerArea} onChange={(event) => setBuyerArea(event.target.value)} placeholder="Example: New Haven, Enugu" style={entryFieldStyle} />
        </label>
      </div>
      <label style={entryLabelStyle}>
        Extra detail (optional)
        <textarea value={message} onChange={(event) => setMessage(event.target.value)} rows={3} style={{ ...entryFieldStyle, resize: "vertical" }} />
      </label>
      {error ? <EntryNotice tone="error">{error}</EntryNotice> : null}
      {noRecipient ? (
        <div style={{ ...brandHelperText(), margin: 0 }}>
          Try a wider area and submit again, or use the protected DemandBox continuation below. GSN will not claim a request was sent unless an eligible shop actually receives it.
        </div>
      ) : null}
      <StableButton type="submit" kind="primary" fullWidth busy={busy} busyLabel="Sending..." debugId="public-discovery.send-demand">
        Send this demand
      </StableButton>
    </form>
  );
}
export default function PublicMerchantDiscoveryPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const initialParams = useRef(new URLSearchParams(location.search));
  const initialQuery = String(initialParams.current.get("q") || "").trim();
  const directMerchantShopId = Number(initialParams.current.get("shop_id") || 0) || undefined;
  const directMerchantMode = initialParams.current.get("source") === "shop-diary" && Boolean(directMerchantShopId);
  const similarProductsMode = initialParams.current.get("source") === "similar-products";
  const sourceProductId = Number(initialParams.current.get("product_id") || 0);
  const returnTo = safeReturnPath(initialParams.current.get("return_to"));
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState("");
  const [area, setArea] = useState("");
  const [items, setItems] = useState<PublicDiscoveryResult[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [nextCursor, setNextCursor] = useState<number | null>(null);
  const [coverageComplete, setCoverageComplete] = useState(true);
  const [scannedPublicationCount, setScannedPublicationCount] = useState(0);
  const [evaluatedPublicationCount, setEvaluatedPublicationCount] = useState(0);
  const [activeFilters, setActiveFilters] = useState<SearchFilters>({
    q: initialQuery,
    category: "",
    area: "",
  });
  const [busy, setBusy] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searched, setSearched] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const requestSequence = useRef(0);

  async function runSearch(filters: SearchFilters, cursor = 0, append = false) {
    const requestId = requestSequence.current + 1;
    requestSequence.current = requestId;
    if (append) setLoadingMore(true);
    else setBusy(true);
    setNotice(null);
    try {
      const response = await searchPublicMerchantDiscovery({
        ...filters,
        cursor,
      });
      if (requestSequence.current !== requestId) return;
      const rawResponseItems = Array.isArray(response?.items) ? response.items : [];
      const responseItems = similarProductsMode
        ? rawResponseItems.filter((item) => Number(item.offer_id) !== sourceProductId)
        : rawResponseItems;
      setItems((current) => {
        if (!append) return responseItems;
        const known = new Set(current.map((item) => item.publication_id));
        return [...current, ...responseItems.filter((item) => !known.has(item.publication_id))];
      });
      setSuggestions(Array.isArray(response?.suggestions) ? response.suggestions : []);
      setTotal(Number(response?.total || 0));
      setNextCursor(response?.next_cursor == null ? null : Number(response.next_cursor));
      setCoverageComplete(response?.coverage_complete !== false);
      setScannedPublicationCount(Number(response?.scanned_publication_count || 0));
      setEvaluatedPublicationCount(Number(response?.evaluated_publication_count || 0));
      setActiveFilters(filters);
      setSearched(true);
    } catch (error) {
      if (requestSequence.current !== requestId) return;
      if (!append) {
        setItems([]);
        setSuggestions([]);
        setTotal(0);
        setNextCursor(null);
        setCoverageComplete(true);
        setScannedPublicationCount(0);
        setEvaluatedPublicationCount(0);
      }
      setSearched(true);
      setNotice(errorMessage(error));
    } finally {
      if (requestSequence.current !== requestId) return;
      if (append) setLoadingMore(false);
      else setBusy(false);
    }
  }

  useEffect(() => {
    void runSearch({ q: initialQuery, category: "", area: "" });
    return () => {
      requestSequence.current += 1;
    };
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    void runSearch({
      q: query.trim(),
      category: category.trim(),
      area: area.trim(),
    });
  }

  function continueInDemandBox() {
    writePublicDiscoveryDemandDraft({
      query: activeFilters.q,
      category: activeFilters.category,
      area: activeFilters.area,
      createdAtMs: Date.now(),
    });
    const demandPath = "/app/demand-box?mode=create&source=public-discovery";
    navigate(
      getAccessToken()
        ? demandPath
        : "/login?next=" + encodeURIComponent(demandPath)
    );
  }

  return (
    <CommunityEntryShell
      eyebrow={similarProductsMode ? "Similar products" : "Public shops"}
      title={similarProductsMode ? `More like “${initialQuery}”` : "Find products and services"}
      summary={
        similarProductsMode
          ? "Compare owner-published products. Each seller keeps their own price and currency."
          : "Search products that their shop owners chose to publish beyond their communities."
      }
      backTo={similarProductsMode ? returnTo : "/cover"}
      backLabel={similarProductsMode ? "Back to product" : "Back to GSN"}
      exitLabel={null}
    >
      <form onSubmit={submit} style={{ display: "grid", gap: 12 }}>
        <label style={entryLabelStyle}>
          What do you need?
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Example: car repair or school uniforms"
            style={entryFieldStyle}
          />
        </label>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
            gap: 10,
          }}
        >
          <label style={entryLabelStyle}>
            Category
            <input
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              placeholder="Example: repairs"
              style={entryFieldStyle}
            />
          </label>
          <label style={entryLabelStyle}>
            General service area
            <input
              value={area}
              onChange={(event) => setArea(event.target.value)}
              placeholder="Example: Enugu or remote"
              style={entryFieldStyle}
            />
          </label>
        </div>
        <StableButton
          type="submit"
          kind="primary"
          fullWidth
          busy={busy}
          busyLabel="Searching…"
          debugId="public-discovery.search"
        >
          Find products and services
        </StableButton>
      </form>

      {notice ? (
        <div style={{ marginTop: 14 }}>
          <EntryNotice tone="error">{notice}</EntryNotice>
        </div>
      ) : null}

      {!notice && searched && !busy && items.length === 0 ? (
        <div style={{ marginTop: 14, display: "grid", gap: 10 }}>
          <EntryNotice>
            {coverageComplete
              ? "No published product matched this search. Try fewer words, another category, or a wider area."
              : `No match was found among the ${evaluatedPublicationCount} most recent published offers checked. Older published offers may still exist; try fewer words, another category, or a wider area.`}
          </EntryNotice>
          <GuestDemandForm
            initialQuery={activeFilters.q || query}
            initialCategory={activeFilters.category || category}
            initialArea={activeFilters.area || area}
            shopId={directMerchantShopId}
            directMerchant={directMerchantMode}
          />
          <StableButton
            type="button"
            kind="secondary"
            fullWidth
            onClick={continueInDemandBox}
            debugId="public-discovery.ask-community"
          >
            Ask your community for this in protected GSN DemandBox
          </StableButton>
          <div style={{ ...brandHelperText(), margin: 0 }}>
            The protected DemandBox path requires sign-in. Review the carried
            wording before posting; nothing is sent automatically.
          </div>
        </div>
      ) : null}

      {!notice && directMerchantMode && searched && !busy && items.length > 0 ? (
        <section data-public-discovery-direct-merchant="true" style={{ marginTop: 14, display: "grid", gap: 10 }}>
          <EntryNotice>Can't find it? I can help.</EntryNotice>
          <GuestDemandForm
            initialQuery={activeFilters.q || query}
            initialCategory={activeFilters.category || category}
            initialArea={activeFilters.area || area}
            shopId={directMerchantShopId}
            directMerchant
          />
        </section>
      ) : null}

      {!notice && searched && !coverageComplete ? (
        <div style={{ marginTop: 14 }}>
          <EntryNotice tone="info">
            Search coverage is incomplete. GSN evaluated {evaluatedPublicationCount} recent published offers and used {scannedPublicationCount} raw records to detect the scan boundary, so the result count is a minimum rather than a complete total.
          </EntryNotice>
        </div>
      ) : null}

      {suggestions.length ? (
        <div style={{ ...brandHelperText(), marginTop: 14 }}>
          Try: {suggestions.join(" · ")}
        </div>
      ) : null}

      {items.length ? (
        <section style={{ display: "grid", gap: 12, marginTop: 16 }}>
          <div style={{ color: gmfnBrand.colors.inkSoft, fontWeight: 850 }}>
            {similarProductsMode
              ? `Showing ${items.length} ${items.length === 1 ? "similar product" : "similar products"}`
              : `Showing ${items.length} of ${coverageComplete ? "" : "at least "}${total} ${total === 1 ? "published result" : "published results"}`}
          </div>
          {items.map((item) => (
            <ResultCard
              key={item.publication_id}
              item={item}
              initialArea={activeFilters.area}
              source={similarProductsMode ? "similar-products" : "public-discovery"}
            />
          ))}
        </section>
      ) : null}
      {nextCursor !== null ? (
        <div style={{ marginTop: 12 }}>
          <StableButton
            type="button"
            kind="secondary"
            fullWidth
            busy={loadingMore}
            busyLabel="Loading more..."
            onClick={() => void runSearch(activeFilters, nextCursor, true)}
            debugId="public-discovery.load-more"
          >
            Show more results
          </StableButton>
        </div>
      ) : null}
    </CommunityEntryShell>
  );
}
