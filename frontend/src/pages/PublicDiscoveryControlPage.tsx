import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import PageTopNav from "../components/PageTopNav";
import { StableButton } from "../components/StableButton";
import {
  getMe,
  getPublicDiscoveryOwnerEnquiries,
  getPublicDiscoveryOwnerPreview,
  updatePublicDiscoveryPublication,
} from "../lib/api";
import {
  institutionalInnerCard,
  institutionalPageCard,
  institutionalSoftCard,
} from "../lib/institutionalSurface";
import { entryFieldStyle } from "../components/CommunityEntryShell";
import { gmfnBrand } from "../styles/gmfnBrand";

type PublicationState = "published" | "hidden" | "paused" | "withdrawn";

import SocialTagShareButton from '../components/SocialTagShareButton';
import {
  publicDiscoveryUrl,
  publicShopShareUrl,
  publicShopSocialPreviewUrl,
} from '../lib/publicLinks';
import { emitActionResponse } from "../lib/actionResponseProtocol";

function errorMessage(error: any): string {
  const detail = error?.detail || error?.response?.detail;
  return String(detail?.message || detail || error?.message || "GSN could not update public discovery.");
}

export default function PublicDiscoveryControlPage() {
  const [preview, setPreview] = useState<any>(null);
  const [ownerGmfnId, setOwnerGmfnId] = useState('');
  const [busyProductId, setBusyProductId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [expiryByProduct, setExpiryByProduct] = useState<Record<number, string>>({});
  const [enquiries, setEnquiries] = useState<any[]>([]);
  const [searchParams] = useSearchParams();
  const highlightedEnquiryId = searchParams.get("enquiry_id") || "";

  const load = useCallback(async () => {
    setError("");
    try {
      const [nextPreview, nextEnquiries, me] = await Promise.all([
        getPublicDiscoveryOwnerPreview(),
        getPublicDiscoveryOwnerEnquiries(),
        getMe(),
      ]);
      setPreview(nextPreview);
      setEnquiries(Array.isArray(nextEnquiries?.items) ? nextEnquiries.items : []);
      setOwnerGmfnId(String(me?.gmfn_id || '').trim());
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!highlightedEnquiryId) return;
    document.getElementById(`public-discovery-enquiry-${highlightedEnquiryId}`)?.scrollIntoView({
      block: "center",
      behavior: "smooth",
    });
  }, [highlightedEnquiryId, enquiries.length]);

  async function changeState(item: any, state: PublicationState) {
    const productId = Number(item?.product_id || 0);
    if (!productId) return;
    if (
      state === "published" &&
      !window.confirm(
        "Publish this product for people outside your communities to find? Its direct shop link remains separate."
      )
    ) {
      return;
    }
    setBusyProductId(productId);
    setError("");
    setSuccess("");
    try {
      const updated = await updatePublicDiscoveryPublication(productId, {
        state,
        confirm_publication: state === "published",
        authority_version: preview?.authority_version,
        notice_version: preview?.notice_version,
        expires_at: expiryByProduct[productId]
          ? new Date(`${expiryByProduct[productId]}T23:59:59Z`).toISOString()
          : null,
      });
      const savedState = String(
        updated?.publication?.effective_state || updated?.publication?.state || state
      ) as PublicationState;
      setPreview((current: any) => {
        if (!current) return current;
        return {
          ...current,
          items: (current.items || []).map((currentItem: any) =>
            Number(currentItem.product_id) === productId
              ? {
                  ...currentItem,
                  effective_state: savedState,
                  publication: updated?.publication || currentItem.publication,
                }
              : currentItem
          ),
        };
      });
      setSuccess(
        state === "published"
          ? "This product is now published for wider discovery."
          : `This product is now ${state}. Its direct shop link was not changed.`
      );
      emitActionResponse({
        tone: "success",
        title: state === "published" ? "Published" : "Discovery updated",
        message:
          state === "published"
            ? "People outside your communities can now find this product."
            : `This product is now ${state}.`,
      });
      await load();
    } catch (caught) {
      const message = errorMessage(caught);
      setError(message);
      emitActionResponse({ tone: "error", title: "Could not update discovery", message });
    } finally {
      setBusyProductId(null);
    }
  }

  return (
    <main
      style={{
        width: "min(100%, 760px)",
        margin: "0 auto",
        padding: "18px 14px 42px",
        display: "grid",
        gap: 14,
      }}
    >
      <PageTopNav
        sectionLabel="Shop Control"
        title="Public discovery"
        subtitle="Choose which products people outside your communities may find."
        homeTo="/app/dashboard"
        homeLabel="Dashboard"
        backTo="/app/shop-control"
        backLabel="Shop Control"
      />

      <section style={{ ...institutionalPageCard("#0B1F33"), color: "#FFFFFF", padding: 18 }}>
        <div style={{ color: "#F2C766", fontSize: 12, fontWeight: 900, textTransform: "uppercase" }}>
          Wider public search
        </div>
        <h1 style={{ margin: "8px 0 6px", fontSize: "clamp(26px, 7vw, 36px)" }}>
          Publish deliberately
        </h1>
        <p style={{ margin: 0, color: "#D7E2EE", lineHeight: 1.55 }}>
          Products stay out of wider search until you publish them here.
        </p>
      </section>

      {preview ? (
        <section style={{ ...institutionalSoftCard("#F7FAFE"), padding: 16, display: "grid", gap: 8 }}>
          <strong style={{ color: gmfnBrand.colors.ink }}>
            {preview.ready ? "Public discovery is ready" : "Public discovery is not active"}
          </strong>
          <span style={{ color: gmfnBrand.colors.inkSoft, lineHeight: 1.5 }}>
            {preview.legacy_notice}
          </span>
          <span style={{ color: gmfnBrand.colors.inkSoft, lineHeight: 1.5 }}>
            {preview.direct_shop_rule}
          </span>
        </section>
      ) : null}

      <section style={{ ...institutionalSoftCard('#F7FAFE'), padding: 16, display: 'grid', gap: 12 }}>
        <div>
          <div style={{ color: gmfnBrand.colors.accent, fontSize: 12, fontWeight: 900, textTransform: 'uppercase' }}>
            Two ways to be found
          </div>
          <h2 style={{ margin: '6px 0 4px', color: gmfnBrand.colors.ink, fontSize: 22 }}>
            Share the right GSN link
          </h2>
          <p style={{ margin: 0, color: gmfnBrand.colors.inkSoft, lineHeight: 1.5 }}>
            Share your shop with people who already know what you sell. Share the general GSN search on Facebook, Instagram, TikTok or other public places so people can ask for what they need.
          </p>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
          <div style={{ ...institutionalInnerCard('#FFFFFF'), padding: 12, display: 'grid', gap: 8 }}>
            <strong style={{ color: gmfnBrand.colors.ink }}>Your shop link</strong>
            <span style={{ color: gmfnBrand.colors.inkSoft, lineHeight: 1.4 }}>
              Opens your shop and its published products directly.
            </span>
            <SocialTagShareButton
              target={{
                title: `${preview?.shop?.name || 'My GSN Shop'} on GSN`,
                socialMessage: 'See what I sell and contact me on GSN.',
                socialUrl: ownerGmfnId ? publicShopSocialPreviewUrl({ gmfnId: ownerGmfnId }) : '',
                url: ownerGmfnId ? publicShopShareUrl({ gmfnId: ownerGmfnId }) : '',
              }}
              disabled={!ownerGmfnId}
              buttonLabel='Share my shop'
              buttonKind='primary'
              fullWidth
              stableHeight={46}
              debugId='public-discovery.share-direct-shop'
              onResult={(tone, text) => {
                setError(tone === 'error' ? text : '');
                setSuccess(tone === 'success' ? text : '');
                if (tone === "success" || tone === "error") {
                  emitActionResponse({
                    tone,
                    title: tone === "success" ? "Link ready" : "Could not share link",
                    message: text,
                  });
                }
              }}
            />
          </div>
          <div style={{ ...institutionalInnerCard('#FFFFFF'), padding: 12, display: 'grid', gap: 8 }}>
            <strong style={{ color: gmfnBrand.colors.ink }}>General GSN search</strong>
            <span style={{ color: gmfnBrand.colors.inkSoft, lineHeight: 1.4 }}>
              Opens a public search where someone can say what they need and compare published offers.
            </span>
            <SocialTagShareButton
              target={{
                title: 'Find products and services on GSN',
                socialMessage: 'Looking for something? Search public GSN offers and contact a seller.',
                url: publicDiscoveryUrl(),
              }}
              buttonLabel='Share GSN search'
              buttonKind='secondary'
              fullWidth
              stableHeight={46}
              debugId='public-discovery.share-general-search'
              onResult={(tone, text) => {
                setError(tone === 'error' ? text : '');
                setSuccess(tone === 'success' ? text : '');
                if (tone === "success" || tone === "error") {
                  emitActionResponse({
                    tone,
                    title: tone === "success" ? "Link ready" : "Could not share link",
                    message: text,
                  });
                }
              }}
            />
          </div>
        </div>
      </section>

      {error ? (
        <div role="alert" style={{ ...institutionalSoftCard("#FFF2F2"), padding: 14, color: "#8A2020" }}>
          {error}
        </div>
      ) : null}
      {success ? (
        <div role="status" style={{ ...institutionalSoftCard("#EEF9F2"), padding: 14, color: "#185A34" }}>
          {success}
        </div>
      ) : null}

      <section style={{ ...institutionalSoftCard("#F7FAFE"), padding: 16, display: "grid", gap: 12 }}>
        <div>
          <div style={{ color: gmfnBrand.colors.accent, fontSize: 12, fontWeight: 900, textTransform: "uppercase" }}>
            Private seller inbox
          </div>
          <h2 style={{ margin: "6px 0 4px", color: gmfnBrand.colors.ink, fontSize: 22 }}>
            Enquiries from public search
          </h2>
          <p style={{ margin: 0, color: gmfnBrand.colors.inkSoft, lineHeight: 1.5 }}>
            People can ask about a published offer without signing up. Only you can see their contact and request details here.
          </p>
        </div>
        {enquiries.length ? (
          <div style={{ display: "grid", gap: 10 }}>
            {enquiries.map((enquiry) => {
              const isHighlighted = enquiry.enquiry_id === highlightedEnquiryId;
              return (
                <article
                  key={enquiry.enquiry_id}
                  id={`public-discovery-enquiry-${enquiry.enquiry_id}`}
                  style={{
                    ...institutionalInnerCard("#FFFFFF"),
                    padding: 14,
                    display: "grid",
                    gap: 6,
                    border: isHighlighted ? "2px solid #F2C766" : undefined,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                    <strong style={{ color: gmfnBrand.colors.ink }}>{enquiry.offer_name}</strong>
                    <span style={{ color: gmfnBrand.colors.accent, fontWeight: 900, textTransform: "capitalize" }}>
                      {enquiry.status}
                    </span>
                  </div>
                  <div style={{ color: gmfnBrand.colors.inkSoft }}>
                    {enquiry.buyer_name} · {enquiry.buyer_contact}
                  </div>
                  <div style={{ color: gmfnBrand.colors.ink, fontWeight: 800 }}>
                    {enquiry.quantity} · {enquiry.buyer_area}
                  </div>
                  {enquiry.message ? <div style={{ color: gmfnBrand.colors.inkSoft }}>{enquiry.message}</div> : null}
                </article>
              );
            })}
          </div>
        ) : (
          <div style={{ color: gmfnBrand.colors.inkSoft }}>No public enquiries yet.</div>
        )}
      </section>

      <section style={{ display: "grid", gap: 12 }}>
        {(preview?.items || []).map((item: any) => {
          const productId = Number(item.product_id);
          const busy = busyProductId === productId;
          return (
            <article
              key={productId}
              style={{ ...institutionalInnerCard("#FFFFFF"), padding: 16, display: "grid", gap: 12 }}
            >
              <div>
                <div style={{ color: gmfnBrand.colors.ink, fontWeight: 900, fontSize: 18 }}>
                  {item.name}
                </div>
                <div style={{ color: gmfnBrand.colors.inkSoft, marginTop: 4 }}>
                  Status: {String(item.effective_state || "").replace(/_/g, " ")}
                </div>
              </div>
              <label style={{ display: "grid", gap: 6, color: gmfnBrand.colors.inkSoft, fontWeight: 800 }}>
                Optional expiry date
                <input
                  type="date"
                  value={expiryByProduct[productId] || ""}
                  onChange={(event) =>
                    setExpiryByProduct((current) => ({
                      ...current,
                      [productId]: event.target.value,
                    }))
                  }
                  style={entryFieldStyle}
                />
              </label>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))",
                  gap: 8,
                }}
              >
                <StableButton
                  kind="primary"
                  busy={busy && item.effective_state !== "published"}
                  disabled={busy || !item.eligible_to_publish}
                  onClick={() => void changeState(item, "published")}
                  debugId={`public-discovery.publish.${productId}`}
                >
                  Publish
                </StableButton>
                <StableButton
                  disabled={busy}
                  onClick={() => void changeState(item, "paused")}
                  debugId={`public-discovery.pause.${productId}`}
                >
                  Pause
                </StableButton>
                <StableButton
                  disabled={busy}
                  onClick={() => void changeState(item, "hidden")}
                  debugId={`public-discovery.hide.${productId}`}
                >
                  Hide
                </StableButton>
                <StableButton
                  kind="danger"
                  disabled={busy}
                  onClick={() => void changeState(item, "withdrawn")}
                  debugId={`public-discovery.withdraw.${productId}`}
                >
                  Withdraw
                </StableButton>
              </div>
            </article>
          );
        })}
      </section>

      {preview && !(preview.items || []).length ? (
        <section style={{ ...institutionalSoftCard("#F7FAFE"), padding: 16 }}>
          Add a product to your shop before publishing it for public discovery.
        </section>
      ) : null}
    </main>
  );
}
