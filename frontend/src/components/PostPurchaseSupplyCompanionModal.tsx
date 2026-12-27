import { useEffect, useMemo, useState } from "react";
import { getSurfaceSupplyMatches, type DemandSupplyMatchItem } from "../lib/api";
import { StableButton, StableCtaLink } from "./StableButton";

type Props = {
  productId: number;
  productTitle: string;
  clanId: number;
  onClose: () => void;
};

function relationshipLabel(value: unknown): string {
  const relationship = String(value || "exact").toLowerCase();
  if (relationship === "substitute") return "Similar option";
  if (relationship === "complement") return "Useful alongside it";
  return "Same product type";
}

function matchPrice(match: DemandSupplyMatchItem): string {
  if (!match.listed_price) return "Price to confirm with the seller";
  return match.currency
    ? `${match.currency} ${match.listed_price}`
    : String(match.listed_price);
}

export default function PostPurchaseSupplyCompanionModal({
  productId,
  productTitle,
  clanId,
  onClose,
}: Props) {
  const [matches, setMatches] = useState<DemandSupplyMatchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void getSurfaceSupplyMatches({
      query: productTitle,
      surface: "shop",
      clan_id: clanId,
      context_id: productId,
      limit: 25,
    })
      .then((response) => {
        if (!active) return;
        setMatches(
          (Array.isArray(response?.matches) ? response.matches : []).filter(
            (match) =>
              Number(match?.product_id || 0) !== productId &&
              String(match?.availability_status || "").toLowerCase() === "available"
          )
        );
      })
      .catch(() => {
        if (active) setError("Related products could not be loaded. Your purchase request is still open.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [clanId, productId, productTitle]);

  const grouped = useMemo(() => {
    const groups: Record<string, DemandSupplyMatchItem[]> = {
      exact: [],
      substitute: [],
      complement: [],
    };
    for (const match of matches) {
      const key = String((match as any).relationship_kind || "exact").toLowerCase();
      (groups[key] || groups.exact).push(match);
    }
    return groups;
  }, [matches]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Related products after purchase"
      data-post-purchase-supply-companion="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 80,
        display: "grid",
        alignItems: "end",
        padding: 12,
        background: "rgba(2,12,27,0.68)",
      }}
    >
      <section
        style={{
          width: "100%",
          maxWidth: 620,
          maxHeight: "min(78vh, 720px)",
          margin: "0 auto",
          overflowY: "auto",
          boxSizing: "border-box",
          padding: 18,
          borderRadius: 22,
          background: "#FFFFFF",
          color: "#0B1F33",
          boxShadow: "0 18px 54px rgba(2,12,27,0.5)",
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <div style={{ display: "grid", gap: 5 }}>
            <strong style={{ fontSize: 20 }}>Related products</strong>
            <span style={{ color: "#52677C", fontSize: 13 }}>
              Read-only community matches after your {productTitle} request.
            </span>
          </div>
          <StableButton type="button" kind="secondary" onClick={onClose} debugId="post-purchase-companion.close">
            Close
          </StableButton>
        </div>

        <div
          style={{
            marginTop: 12,
            padding: 10,
            borderRadius: 14,
            background: "#F4F8FC",
            color: "#52677C",
            fontSize: 12,
            lineHeight: 1.45,
          }}
        >
          These are owner-declared available listings resolved by the existing DemandBox matcher. They are not recommendations, enquiries or purchases. Confirm quantity, price and terms with each seller.
        </div>

        {loading ? <p>Checking related community listings…</p> : null}
        {error ? <p style={{ color: "#9F1239", fontWeight: 700 }}>{error}</p> : null}
        {!loading && !error && matches.length === 0 ? (
          <p data-post-purchase-supply-companion-empty="true" style={{ color: "#52677C" }}>
            No confirmed related listing qualifies in this community. Your original private request remains unchanged. If you want voluntary wider-area sourcing, continue through the existing request controls; nothing is sent from this popup.
          </p>
        ) : null}
        {!loading && !error && matches.length > 0 ? (
          <div style={{ display: "grid", gap: 14, marginTop: 14 }}>
            {(["exact", "substitute", "complement"] as const).map((kind) =>
              grouped[kind].length ? (
                <div key={kind} style={{ display: "grid", gap: 8 }}>
                  <strong style={{ fontSize: 13 }}>{kind === "exact" ? "Exact matches" : kind === "substitute" ? "Similar options" : "Complements"}</strong>
                  {grouped[kind].map((match) => (
                    <div
                      key={`${kind}-${match.product_id}-${match.shop_id}`}
                      data-post-purchase-supply-match={kind}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "minmax(0, 1fr) auto",
                        gap: 10,
                        alignItems: "center",
                        padding: 11,
                        border: "1px solid #D5E2EE",
                        borderRadius: 14,
                      }}
                    >
                      <div style={{ display: "grid", gap: 3, minWidth: 0 }}>
                        <strong style={{ overflowWrap: "anywhere" }}>{match.product_title}</strong>
                        <span style={{ color: "#52677C", fontSize: 12 }}>{match.shop_name} · {relationshipLabel((match as any).relationship_kind)}</span>
                        <span style={{ color: "#0B1F33", fontSize: 12, fontWeight: 800 }}>{matchPrice(match)}</span>
                      </div>
                      {match.public_shop_path ? (
                        <StableCtaLink to={match.public_shop_path} kind="secondary" debugId={`post-purchase-companion.view.${match.product_id}`}>
                          View shop
                        </StableCtaLink>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : null
            )}
          </div>
        ) : null}

        <div style={{ marginTop: 16 }}>
          <StableButton type="button" kind="primary" fullWidth onClick={onClose} debugId="post-purchase-companion.continue">
            Continue to my private request
          </StableButton>
        </div>
      </section>
    </div>
  );
}
