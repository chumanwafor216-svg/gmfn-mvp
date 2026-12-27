import { useEffect, useState } from "react";
import { getSurfaceSupplyMatches, type DemandSupplyMatchItem } from "../lib/api";
import { StableButton, StableCtaLink } from "./StableButton";

type Props = {
  productId: number;
  productTitle: string;
  clanId: number;
  demandArea?: string | null;
  onClose: () => void;
};

function matchPrice(match: DemandSupplyMatchItem): string {
  return match.currency
    ? `${match.currency} ${match.listed_price}`
    : String(match.listed_price || "");
}

export default function PostPurchaseSupplyCompanionModal({
  productId,
  productTitle,
  clanId,
  demandArea,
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
      area: demandArea || undefined,
      relationship_kind: "complement",
      limit: 3,
    })
      .then((response) => {
        if (!active) return;
        setMatches(
          (Array.isArray(response?.matches) ? response.matches : [])
            .filter(
              (match) =>
                Number(match?.product_id || 0) !== productId &&
                String(match?.relationship_kind || "").toLowerCase() === "complement" &&
                String(match?.availability_status || "").toLowerCase() === "available" &&
                Boolean(match?.listed_price) &&
                Boolean(match?.public_shop_path) &&
                Boolean(match?.image_url || (match?.image_urls || []).length)
            )
            .slice(0, 3)
        );
      })
      .catch(() => {
        if (active) setError("Related products could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [clanId, demandArea, productId, productTitle]);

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
              Available products that go with your {productTitle} purchase.
            </span>
          </div>
          <StableButton type="button" kind="secondary" onClick={onClose} debugId="post-purchase-companion.close">
            Close
          </StableButton>
        </div>

        {loading ? <p>Checking related products…</p> : null}
        {error ? <p style={{ color: "#9F1239", fontWeight: 700 }}>{error}</p> : null}
        {!loading && !error && matches.length === 0 ? (
          <p data-post-purchase-supply-companion-empty="true" style={{ color: "#52677C" }}>
            No available complementary product qualifies for this purchase.
          </p>
        ) : null}
        {!loading && !error && matches.length > 0 ? (
          <div style={{ display: "grid", gap: 12, marginTop: 14 }}>
            {matches.map((match) => {
              const imageUrl = match.image_url || (match.image_urls || [])[0] || "";
              const area = (match.availability_area || []).filter(Boolean).join(" · ");
              return (
                <div
                  key={`complement-${match.product_id}-${match.shop_id}`}
                  data-post-purchase-supply-match="complement"
                  style={{
                    display: "grid",
                    gridTemplateColumns: "84px minmax(0, 1fr)",
                    gap: 12,
                    alignItems: "center",
                    padding: 11,
                    border: "1px solid #D5E2EE",
                    borderRadius: 14,
                  }}
                >
                  <img
                    src={imageUrl}
                    alt=""
                    style={{ width: 84, height: 84, objectFit: "cover", borderRadius: 12, background: "#E8EFF6" }}
                  />
                  <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
                    <strong style={{ overflowWrap: "anywhere" }}>{match.product_title}</strong>
                    <span style={{ color: "#52677C", fontSize: 12 }}>{match.shop_name}</span>
                    {area ? <span style={{ color: "#52677C", fontSize: 12 }}>{area}</span> : null}
                    <span style={{ color: "#0B1F33", fontSize: 12, fontWeight: 800 }}>{matchPrice(match)}</span>
                    <StableCtaLink to={match.public_shop_path || "#"} kind="secondary" debugId={`post-purchase-companion.view.${match.product_id}`}>
                      Open product
                    </StableCtaLink>
                  </div>
                </div>
              );
            })}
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
