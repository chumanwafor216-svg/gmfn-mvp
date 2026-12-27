import React, { useEffect, useMemo, useState } from "react";
import { getSurfaceSupplyMatches } from "../lib/api";

type Surface = "shop" | "spotlight" | "direct" | "vault";

type Match = {
  product_id?: number;
  product_title?: string;
  shop_name?: string;
  listed_price?: string | number | null;
  currency?: string | null;
  relationship_kind?: "exact" | "substitute" | "complement" | string;
};

type Props = {
  surface: Surface;
  clanId?: number | null;
  contextId?: number | null;
  vaultAccessToken?: string | null;
  initialQuery?: string;
};

const labels: Record<Surface, string> = {
  shop: "Shop supply matches",
  spotlight: "Spotlight supply matches",
  direct: "Direct supply matches",
  vault: "Authorised Vault supply matches",
};

function money(match: Match): string {
  const price = String(match.listed_price ?? "").trim();
  const currency = String(match.currency ?? "").trim();
  return price ? `${currency ? `${currency} ` : ""}${price}` : "Price not stated";
}

function MatchGroup({ title, items }: { title: string; items: Match[] }) {
  if (items.length === 0) return null;
  return (
    <div data-surface-match-group={title.toLowerCase()} style={{ display: "grid", gap: 8 }}>
      <strong style={{ color: "#0B1F33", fontSize: 13 }}>{title}</strong>
      {items.map((item) => (
        <div
          key={`${item.relationship_kind}-${item.product_id}-${item.shop_name}`}
          data-surface-match-relationship={item.relationship_kind || "exact"}
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 1fr) auto",
            gap: 8,
            padding: "9px 10px",
            borderRadius: 12,
            background: "#F8FBFF",
            border: "1px solid rgba(13,95,168,0.12)",
          }}
        >
          <span>
            <strong>{item.product_title || "Marketplace item"}</strong>
            <small style={{ display: "block", color: "#52677F", marginTop: 2 }}>
              {item.shop_name || "Marketplace shop"}
            </small>
          </span>
          <span style={{ color: "#0B1F33", fontWeight: 800 }}>{money(item)}</span>
        </div>
      ))}
    </div>
  );
}

export default function SurfaceSupplyMatchesPanel({
  surface,
  clanId,
  contextId,
  vaultAccessToken,
  initialQuery = "",
}: Props) {
  const [query, setQuery] = useState(initialQuery);
  const [matches, setMatches] = useState<Match[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const runSearch = async (value: string) => {
    const trimmed = value.trim();
    if (trimmed.length < 2) {
      setError("Enter at least two letters to search the existing supply matcher.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response = await getSurfaceSupplyMatches({
        query: trimmed,
        surface,
        clan_id: clanId,
        context_id: contextId,
        vault_access_token: vaultAccessToken,
      });
      setMatches(Array.isArray(response?.matches) ? response.matches : []);
      setLoaded(true);
    } catch (reason: any) {
      setMatches([]);
      setLoaded(false);
      setError(String(reason?.message || "Supply matching is unavailable right now."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuery.trim().length >= 2 && (surface !== "spotlight" || contextId)) {
      void runSearch(initialQuery);
    }
  }, [initialQuery, surface, contextId, clanId, vaultAccessToken]);

  const grouped = useMemo(
    () => ({
      exact: matches.filter((item) => item.relationship_kind === "exact"),
      substitute: matches.filter((item) => item.relationship_kind === "substitute"),
      complement: matches.filter((item) => item.relationship_kind === "complement"),
    }),
    [matches]
  );

  if (surface === "direct" || surface === "vault") return null;

  return (
    <section
      data-surface-supply-matches={surface}
      style={{
        marginTop: 14,
        padding: 14,
        borderRadius: 18,
        background: "linear-gradient(180deg, #FFFFFF 0%, #F4FAFF 100%)",
        border: "1px solid rgba(13,95,168,0.16)",
      }}
    >
      <div style={{ color: "#0B1F33", fontWeight: 900 }}>{labels[surface]}</div>
      <div style={{ color: "#52677F", fontSize: 12, marginTop: 3 }}>
        Read-only results from the shared DemandBox matcher. Nothing is purchased, contacted or published here.
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void runSearch(query);
        }}
        style={{ display: "flex", gap: 8, marginTop: 10 }}
      >
        <input
          aria-label={`${labels[surface]} search`}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search supply"
          style={{ flex: 1, minWidth: 0, borderRadius: 10, border: "1px solid #B9CFE2", padding: "9px 10px" }}
        />
        <button type="submit" disabled={loading} style={{ border: 0, borderRadius: 10, padding: "9px 12px", background: "#135FC5", color: "#fff", fontWeight: 800 }}>
          {loading ? "Searching…" : "Search"}
        </button>
      </form>
      {error ? <div role="alert" style={{ marginTop: 9, color: "#A5222A", fontSize: 12 }}>{error}</div> : null}
      {!error && loaded && matches.length === 0 ? <div style={{ marginTop: 10, color: "#52677F", fontSize: 13 }}>No exact, substitute or complementary supply was found.</div> : null}
      {matches.length > 0 ? (
        <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
          <MatchGroup title="Exact matches" items={grouped.exact} />
          <MatchGroup title="Substitutes" items={grouped.substitute} />
          <MatchGroup title="Complements" items={grouped.complement} />
        </div>
      ) : null}
    </section>
  );
}
