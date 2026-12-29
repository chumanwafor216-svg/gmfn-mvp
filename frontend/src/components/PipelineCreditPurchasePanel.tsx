import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  createPipelineCreditCustomerAcquisition,
  getMyMemberCredits,
  getMyPipelineCreditServiceBalance,
  getPipelineCreditServiceCatalogue,
  getSettlementConfig,
  listMyPipelineCreditCustomerAcquisitions,
  type MemberCreditSelf,
  type PipelineCreditAcquisitionPack,
  type PipelineCreditCustomerAcquisition,
} from "../lib/api";
import { PrimaryButton, SecondaryButton, StableDisclosureSummary } from "./StableButton";

type Props = { isCompact: boolean; selectedCommunityId?: number | null };
type PipelineBalance = { account?: { market_balances?: Record<string, string> } | null };
type Catalogue = { acquisition_packs?: PipelineCreditAcquisitionPack[]; acquisition_instruction_connected?: boolean; acquisition_checkout_connected?: boolean };
type Settlement = Record<string, unknown> & { configured?: boolean };

const cardStyle: React.CSSProperties = { borderRadius: 16, border: "1px solid rgba(15,23,42,0.08)", background: "rgba(248,251,255,0.96)", padding: 12, minWidth: 0 };
const labelStyle: React.CSSProperties = { color: "#64748B", fontSize: 10.5, fontWeight: 1000, letterSpacing: 0.55, textTransform: "uppercase" };
const helperStyle: React.CSSProperties = { color: "#526174", fontSize: 12.5, fontWeight: 720, lineHeight: 1.45 };

function key(prefix: string): string {
  const random = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
  return `${prefix}-${random}`.slice(0, 128);
}

function amount(value: string | number, currency: string): string {
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency: String(currency).toUpperCase() }).format(Number(value || 0)); } catch { return `${currency} ${Number(value || 0).toFixed(2)}`; }
}

function availableMethods(pack: PipelineCreditAcquisitionPack | null): Array<"bank_transfer" | "stripe"> {
  if (!pack) return [];
  const declared = pack.payment_methods || {};
  const methods: Array<"bank_transfer" | "stripe"> = [];
  if (declared.bank_transfer) methods.push("bank_transfer");
  if (declared.stripe) methods.push("stripe");
  return methods.length ? methods : [Number(pack.cash_amount) >= 10 ? "stripe" : "bank_transfer"];
}

function isExpired(row: PipelineCreditCustomerAcquisition): boolean {
  if (String(row.payment_status || "").toLowerCase() === "expired") return true;
  if (String(row.customer_state || "").toLowerCase() !== "waiting_for_payment" || !row.due_at) return false;
  return new Date(row.due_at).getTime() <= Date.now();
}

function state(row: PipelineCreditCustomerAcquisition): string {
  if (isExpired(row)) return "Expired — do not pay";
  if (row.customer_state === "credit_awarded") return "Credit awarded";
  if (row.customer_state === "payment_received_award_pending") return "Payment verified; award pending";
  if (row.customer_state === "payment_received_review_required") return "Payment received; review required";
  return row.payment_method === "stripe" ? "Stripe payment pending verification" : "Waiting for bank verification";
}

export default function PipelineCreditPurchasePanel({ isCompact, selectedCommunityId }: Props) {
  const [open, setOpen] = useState(false);
  const [country, setCountry] = useState("GB");
  const [balance, setBalance] = useState<PipelineBalance | null>(null);
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [rows, setRows] = useState<PipelineCreditCustomerAcquisition[]>([]);
  const [legacy, setLegacy] = useState<MemberCreditSelf | null>(null);
  const [settlement, setSettlement] = useState<Settlement | null>(null);
  const [selectedPackId, setSelectedPackId] = useState<number | null>(null);
  const [method, setMethod] = useState<"bank_transfer" | "stripe">("bank_transfer");
  const [active, setActive] = useState<PipelineCreditCustomerAcquisition | null>(null);
  const [checkoutUrl, setCheckoutUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const refresh = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    const [nextBalance, nextCatalogue, nextRows, nextSettlement, nextLegacy] = await Promise.allSettled([
      getMyPipelineCreditServiceBalance(), getPipelineCreditServiceCatalogue({ region_code: "global", currency: country === "GB" ? "GBP" : "NGN" }),
      listMyPipelineCreditCustomerAcquisitions(20), getSettlementConfig(country), getMyMemberCredits(20),
    ]);
    if (nextBalance.status === "fulfilled") setBalance(nextBalance.value as PipelineBalance);
    if (nextCatalogue.status === "fulfilled") setCatalogue(nextCatalogue.value as Catalogue);
    if (nextRows.status === "fulfilled") {
      const next = (nextRows.value as { acquisitions?: PipelineCreditCustomerAcquisition[] }).acquisitions || [];
      setRows(next);
      setActive((current) => current ? next.find((row) => row.id === current.id) || current : null);
    }
    if (nextSettlement.status === "fulfilled") setSettlement(nextSettlement.value as Settlement);
    if (nextLegacy.status === "fulfilled") setLegacy(nextLegacy.value as MemberCreditSelf);
    if (!quiet) setLoading(false);
  }, [country]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (!open || !active || active.customer_state === "credit_awarded" || isExpired(active)) return undefined;
    const timer = window.setInterval(() => void refresh(true), 5000);
    return () => window.clearInterval(timer);
  }, [active, open, refresh]);

  const packs = useMemo(() => (catalogue?.acquisition_packs || []).filter((pack) =>
    ["pilot", "enforced"].includes(String(pack.lifecycle_status).toLowerCase()) &&
    pack.country_codes.map((value) => String(value).toUpperCase()).includes(country) &&
    String(pack.currency).toUpperCase() === (country === "GB" ? "GBP" : "NGN") &&
    (country !== "GB" || ((Number(pack.cash_amount) === 1 && Number(pack.credit_quantity) === 50) || (Number(pack.cash_amount) === 10 && Number(pack.credit_quantity) === 500)))
  ), [catalogue, country]);
  const selectedPack = packs.find((pack) => pack.id === selectedPackId) || packs[0] || null;
  const methods = availableMethods(selectedPack);
  const market = String(selectedPack?.profile_code || (country === "GB" ? "gb-pilot" : "ng-pilot")).toLowerCase();
  const marketBalance = balance?.account?.market_balances?.[market] || "0.00";
  const activeMethod = active?.payment_method === "stripe" ? "stripe" : method;
  const activeSettlement = activeMethod === "bank_transfer" ? (active?.settlement || settlement) as Settlement | null : null;
  const hasBankDetails = Boolean(activeSettlement && activeSettlement.configured !== false && String(activeSettlement.account_number || "").trim());

  useEffect(() => {
    if (!packs.some((pack) => pack.id === selectedPackId)) setSelectedPackId(packs[0]?.id || null);
  }, [packs, selectedPackId]);
  useEffect(() => {
    if (!methods.includes(method)) setMethod(methods[0] || "bank_transfer");
  }, [method, methods]);

  async function startPurchase() {
    if (!selectedPack || !selectedCommunityId) { setError("Select a community before preparing a Pipeline Credit purchase."); return; }
    setBusy(true); setError("");
    try {
      const result = await createPipelineCreditCustomerAcquisition({
        clan_id: selectedCommunityId, pack_version_id: selectedPack.id, country_code: country,
        payment_method: method, idempotency_key: key(`profile-pc-${country}-${selectedPack.id}-${method}`),
      });
      setActive(result.acquisition);
      setCheckoutUrl(String(result.payment_attempt?.checkout_url || result.acquisition.provider_checkout_url || ""));
      setSettlement(method === "bank_transfer" ? result.settlement as Settlement | null : null);
      setRows((current) => [result.acquisition, ...current.filter((row) => row.id !== result.acquisition.id)]);
      await refresh(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "GSN could not prepare this purchase.");
    } finally { setBusy(false); }
  }

  function selectPack(id: number) { setSelectedPackId(id); setActive(null); setCheckoutUrl(""); setError(""); }
  function selectMethod(next: string) { setMethod(next === "stripe" ? "stripe" : "bank_transfer"); setActive(null); setCheckoutUrl(""); setError(""); }
  function reopen(row: PipelineCreditCustomerAcquisition) { setActive(row); setMethod(row.payment_method === "stripe" ? "stripe" : "bank_transfer"); setCheckoutUrl(row.provider_checkout_url || ""); setSettlement(row.payment_method === "bank_transfer" ? row.settlement as Settlement | null : null); setError(""); }
  async function copyReference(reference: string | null) { if (!reference) return; try { await navigator.clipboard.writeText(reference); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { setError("Copy was unavailable. Select the reference manually."); } }

  return <details data-my-pipeline-credits="true" open={open} onToggle={(event) => setOpen(event.currentTarget.open)} style={{ gridColumn: "1 / -1", borderRadius: 20, border: "1px solid rgba(214,170,69,0.30)", background: "linear-gradient(180deg, rgba(255,253,247,0.995) 0%, rgba(255,255,255,0.99) 100%)", overflow: "hidden" }}>
    <StableDisclosureSummary debugId="my-gsn.pipeline-credits.toggle" stableHeight={58} aria-label={`My Pipeline Credits, ${marketBalance} PC`} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: isCompact ? "10px 12px" : "12px 16px", color: "#07172C", background: "rgba(255,255,255,0.92)", fontWeight: 1000 }}><span style={{ display: "grid", gap: 3 }}><span style={{ fontSize: isCompact ? 14 : 16 }}>My Pipeline Credits</span><span style={{ color: "#526174", fontSize: 12, fontWeight: 850 }}>{loading ? "Loading balance" : `${marketBalance} PC`}</span></span><span aria-hidden="true" style={{ color: "#A06D08", fontSize: 20 }}>{open ? "−" : "+"}</span></StableDisclosureSummary>
    <div style={{ padding: isCompact ? "0 12px 12px" : "0 16px 16px", display: "grid", gap: 12 }}>
      <div style={{ ...cardStyle, background: "linear-gradient(180deg, #071C31 0%, #082846 100%)", color: "#FFFFFF" }}><div style={{ color: "#D8C17A", fontSize: 10.5, fontWeight: 1000, textTransform: "uppercase" }}>Spendable {market} Pipeline Credit balance</div><div style={{ marginTop: 5, fontSize: 25, fontWeight: 1000 }}>{marketBalance} PC</div><div style={{ marginTop: 6, color: "#DCEBFA", fontSize: 12.5, lineHeight: 1.4, fontWeight: 750 }}>Customer Pipeline Credits remain separate from merchant sales, community funds and legacy member credits.</div></div>
      {error ? <div role="alert" style={{ ...cardStyle, color: "#991B1B", background: "#FEF2F2", ...helperStyle }}>{error}</div> : null}
      <section aria-labelledby="pipeline-credit-purchase-heading" style={cardStyle}><div id="pipeline-credit-purchase-heading" style={labelStyle}>Buy Pipeline Credits</div><p style={{ margin: "7px 0 0", ...helperStyle }}>Choose one approved regional pack and one payment method. PC stays pending until GSN verifies payment; a checkout return alone never awards credits.</p><div style={{ marginTop: 10, display: "grid", gap: 9 }}>
        <label style={{ display: "grid", gap: 5, color: "#07172C", fontSize: 12.5, fontWeight: 900 }}>Receiving market<select aria-label="Pipeline Credit receiving market" value={country} onChange={(event) => { setCountry(event.target.value); setActive(null); setCheckoutUrl(""); setError(""); }} style={{ minHeight: 44, borderRadius: 12, border: "1px solid rgba(15,23,42,0.16)", padding: "8px 10px", background: "#FFFFFF", color: "#07172C", fontWeight: 850 }}><option value="GB">United Kingdom (GBP)</option><option value="NG">Nigeria (NGN)</option></select></label>
        {packs.length ? <label style={{ display: "grid", gap: 5, color: "#07172C", fontSize: 12.5, fontWeight: 900 }}>Approved regional pack<select aria-label="Approved regional Pipeline Credit pack" value={selectedPack?.id || ""} onChange={(event) => selectPack(Number(event.target.value))} style={{ minHeight: 44, borderRadius: 12, border: "1px solid rgba(15,23,42,0.16)", padding: "8px 10px", background: "#FFFFFF", color: "#07172C", fontWeight: 850 }}>{packs.map((pack) => <option key={pack.id} value={pack.id}>{pack.profile_label} · {pack.credit_quantity} PC · {amount(pack.cash_amount, pack.currency)}</option>)}</select></label> : <div style={{ ...helperStyle, color: "#8A4B08" }}>No approved {country === "GB" ? "GBP" : "NGN"} pack is available for this market.</div>}
        {selectedPack ? <div style={{ ...helperStyle, background: "#FFFFFF", borderRadius: 12, padding: 10 }}>Exact amount: <strong>{amount(selectedPack.cash_amount, selectedPack.currency)}</strong> for <strong>{selectedPack.credit_quantity} PC</strong>.</div> : null}
        {selectedPack && methods.length ? <label style={{ display: "grid", gap: 5, color: "#07172C", fontSize: 12.5, fontWeight: 900 }}>Payment method<select aria-label="Pipeline Credit payment method" value={method} onChange={(event) => selectMethod(event.target.value)} style={{ minHeight: 44, borderRadius: 12, border: "1px solid rgba(15,23,42,0.16)", padding: "8px 10px", background: "#FFFFFF", color: "#07172C", fontWeight: 850 }}>{methods.map((item) => <option key={item} value={item}>{item === "stripe" ? "Card with Stripe" : "Verified bank transfer"}</option>)}</select></label> : null}
        {!active ? <PrimaryButton type="button" fullWidth busy={busy} busyLabel={method === "stripe" ? "Preparing secure checkout…" : "Preparing bank instructions…"} disabled={!selectedPack || !selectedCommunityId || (method === "stripe" ? !catalogue?.acquisition_checkout_connected : !catalogue?.acquisition_instruction_connected)} debugId={method === "stripe" ? "my-gsn.pipeline-credits.stripe-checkout" : "my-gsn.pipeline-credits.bank-instructions"} onClick={() => void startPurchase()}>{method === "stripe" ? "Continue to secure Stripe checkout" : "Show bank instructions"}</PrimaryButton> : null}
      </div></section>
      {active ? <section aria-labelledby="pipeline-credit-payment-heading" data-pipeline-credit-payment="true" data-pipeline-credit-payment-method={activeMethod} style={cardStyle}><div id="pipeline-credit-payment-heading" style={labelStyle}>{active.customer_state === "credit_awarded" ? "Confirmed purchase receipt" : activeMethod === "stripe" ? "Stripe checkout pending verification" : "Pending bank instruction"}</div><div style={{ marginTop: 8, color: "#07172C", fontSize: 14, fontWeight: 1000 }}>{state(active)}</div>{active.customer_state === "credit_awarded" ? <><div style={{ marginTop: 6, ...helperStyle }}>Verified payment was allocated once to the purchaser’s regional Pipeline Credit balance. Do not pay again for this receipt.</div><SecondaryButton type="button" onClick={() => { setActive(null); setCheckoutUrl(""); }} style={{ marginTop: 10, minHeight: 40 }}>Start another purchase</SecondaryButton></> : activeMethod === "stripe" ? <><div style={{ marginTop: 6, ...helperStyle }}>The card amount is fixed at <strong>{amount(active.cash_amount, active.currency)}</strong> for <strong>{active.credit_quantity} PC</strong>. A local receiving bank is not required for this card route.</div>{checkoutUrl ? <PrimaryButton type="button" fullWidth onClick={() => window.open(checkoutUrl, "_blank", "noopener,noreferrer")} style={{ marginTop: 10 }}>Open secure Stripe checkout</PrimaryButton> : <div style={{ marginTop: 9, ...helperStyle, color: "#991B1B" }}>Secure checkout is not available yet. No card charge was started.</div>}<div style={{ marginTop: 9, ...helperStyle }}>GSN awards PC only after the signed provider confirmation. Retry and duplicate receipts remain bound to this order.</div></> : <>{!hasBankDetails ? <div style={{ marginTop: 6, ...helperStyle, color: "#991B1B" }}>The saved receiving-account snapshot is unavailable. Do not transfer money; no current account is substituted.</div> : <><div style={{ marginTop: 6, ...helperStyle }}>Transfer exactly <strong>{amount(active.cash_amount, active.currency)}</strong> to the regional receiving account.</div><div style={{ marginTop: 9, display: "grid", gap: 6, ...helperStyle }}><div><strong>Beneficiary:</strong> {String(activeSettlement?.account_name || "")}</div><div><strong>Account:</strong> {String(activeSettlement?.account_number || "")}</div>{activeSettlement?.sort_code ? <div><strong>Sort code:</strong> {String(activeSettlement.sort_code)}</div> : null}<div><strong>Reference:</strong> {active.reference || "Unavailable"} <SecondaryButton type="button" onClick={() => void copyReference(active.reference)} style={{ marginLeft: 6, minHeight: 32, padding: "4px 8px", fontSize: 11 }}>{copied ? "Copied" : "Copy"}</SecondaryButton></div></div><div style={{ marginTop: 9, ...helperStyle }}>Only bank reconciliation can confirm this transfer. A screenshot or card checkout return never awards PC.</div></>}</>}</section> : null}
      <section aria-labelledby="pipeline-credit-activity-heading" style={cardStyle}><div id="pipeline-credit-activity-heading" style={labelStyle}>Purchase history</div>{rows.length ? <div style={{ marginTop: 9, display: "grid", gap: 8 }}>{rows.slice(0, 5).map((row) => <div key={row.id} style={{ ...cardStyle, background: "#FFFFFF" }}><div style={{ color: "#07172C", fontSize: 13, fontWeight: 1000 }}>{state(row)}</div><div style={{ marginTop: 4, ...helperStyle }}>{row.credit_quantity} PC · {amount(row.cash_amount, row.currency)} · {row.payment_method === "stripe" ? "Stripe" : "bank transfer"}</div>{row.customer_state !== "credit_awarded" && !isExpired(row) ? <SecondaryButton type="button" onClick={() => reopen(row)} style={{ marginTop: 8, minHeight: 40, fontSize: 12 }}>Resume purchase</SecondaryButton> : null}</div>)}</div> : <p style={{ margin: "7px 0 0", ...helperStyle }}>No Pipeline Credit purchases are recorded yet.</p>}</section>
      <section aria-labelledby="legacy-member-credit-heading" data-legacy-member-credits="true" style={cardStyle}><div id="legacy-member-credit-heading" style={labelStyle}>Existing member credits (separate entitlement)</div><p style={{ margin: "7px 0 0", ...helperStyle }}>Historical MemberServiceCreditAccount credits are not Pipeline Credits and are not migrated, duplicated or consumed by these purchases.</p>{legacy ? <div style={{ marginTop: 8, color: "#07172C", fontSize: 14, fontWeight: 1000 }}>{legacy.balance_units} legacy credits available</div> : <div style={{ marginTop: 8, ...helperStyle }}>Legacy member-credit history is temporarily unavailable; the separate account has not been changed.</div>}</section>
      <SecondaryButton type="button" fullWidth busy={loading} busyLabel="Refreshing…" debugId="my-gsn.pipeline-credits.refresh" onClick={() => void refresh()}>Refresh balance and payment status</SecondaryButton>
    </div>
  </details>;
}
