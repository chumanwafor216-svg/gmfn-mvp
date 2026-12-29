import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createPipelineCreditCustomerAcquisition,
  getMyMemberCredits,
  getMyPipelineCreditServiceBalance,
  getPipelineCreditServiceCatalogue,
  getSettlementConfig,
  listMyPipelineCreditCustomerAcquisitions,
  type PipelineCreditAcquisitionPack,
  type PipelineCreditCustomerAcquisition,
  type MemberCreditSelf,
} from "../lib/api";
import { PrimaryButton, SecondaryButton, StableDisclosureSummary } from "./StableButton";
import PipelineCreditPurchasePanel from "./PipelineCreditPurchasePanel";

type Props = { isCompact: boolean; selectedCommunityId?: number | null };
type PipelineBalance = {
  account?: { balance?: string; market_balances?: Record<string, string> } | null;
  entries?: Array<{ id: number; entry_type: string; credit_amount: string; balance_after: string; created_at: string }>;
};
type CommerceCatalogue = {
  acquisition_packs?: PipelineCreditAcquisitionPack[];
  acquisition_instruction_connected?: boolean;
  acquisition_checkout_connected?: boolean;
};
type Settlement = Record<string, unknown> & { configured?: boolean; country?: string; country_label?: string };

const shellStyle: React.CSSProperties = {
  gridColumn: "1 / -1",
  borderRadius: 20,
  border: "1px solid rgba(214,170,69,0.30)",
  background: "linear-gradient(180deg, rgba(255,253,247,0.995) 0%, rgba(255,255,255,0.99) 100%)",
  boxShadow: "0 18px 38px rgba(7,20,36,0.11), 0 0 0 1px rgba(255,255,255,0.72), inset 0 1px 0 rgba(255,255,255,0.98)",
  overflow: "hidden",
};
const cardStyle: React.CSSProperties = { borderRadius: 16, border: "1px solid rgba(15,23,42,0.08)", background: "rgba(248,251,255,0.96)", padding: 12, minWidth: 0 };
const labelStyle: React.CSSProperties = { color: "#64748B", fontSize: 10.5, fontWeight: 1000, letterSpacing: 0.55, textTransform: "uppercase" };
const helperStyle: React.CSSProperties = { color: "#526174", fontSize: 12.5, fontWeight: 720, lineHeight: 1.45 };

function newAttemptKey(prefix: string): string {
  const random = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
  return `${prefix}-${random}`.slice(0, 128);
}

function safeError(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (/suspended|disabled/i.test(message)) return "Bank-transfer credit purchases are paused for the free pilot.";
  if (/settlement_not_configured|receiving bank account/i.test(message)) return "This regional receiving account is not configured. No order was created; do not transfer money yet.";
  return message || "This information could not be loaded right now.";
}

function formatAmount(amount: string | number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: String(currency).toUpperCase() }).format(Number(amount || 0));
  } catch {
    return `${currency} ${Number(amount || 0).toFixed(2)}`;
  }
}

function formatWhen(value: string | null | undefined): string {
  const parsed = value ? new Date(value) : null;
  return parsed && !Number.isNaN(parsed.getTime()) ? parsed.toLocaleString() : "Time unavailable";
}

function stateLabel(value: string): string {
  const labels: Record<string, string> = {
    waiting_for_payment: "Waiting for payment",
    payment_received_award_pending: "Payment verified; award pending",
    payment_received_review_required: "Payment received; review required",
    credit_awarded: "Credit awarded",
  };
  return labels[value] || value.replace(/_/g, " ");
}

function marketForCountry(country: string): string {
  return String(country).toUpperCase() === "GB" ? "gb-pilot" : "ng-pilot";
}

function paymentMethodsForPack(pack: PipelineCreditAcquisitionPack | null): Array<"bank_transfer" | "stripe"> {
  if (!pack) return [];
  const declared = pack.payment_methods || {};
  const methods: Array<"bank_transfer" | "stripe"> = [];
  if (declared.bank_transfer) methods.push("bank_transfer");
  if (declared.stripe) methods.push("stripe");
  return methods.length ? methods : [Number(pack.cash_amount) >= 10 ? "stripe" : "bank_transfer"];
}

function isExpired(acquisition: PipelineCreditCustomerAcquisition): boolean {
  if (String(acquisition.payment_status || "").toLowerCase() === "expired") return true;
  if (String(acquisition.customer_state || "").toLowerCase() !== "waiting_for_payment" || !acquisition.due_at) return false;
  const dueAt = new Date(acquisition.due_at).getTime();
  return Number.isFinite(dueAt) && dueAt <= Date.now();
}

function customerStateLabel(acquisition: PipelineCreditCustomerAcquisition): string {
  return isExpired(acquisition) ? "Expired — do not transfer" : stateLabel(acquisition.customer_state);
}

function field(value: unknown): string {
  return String(value ?? "").trim();
}

function LegacyPipelineCreditsSection({ isCompact, selectedCommunityId }: Props) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [balance, setBalance] = useState<PipelineBalance | null>(null);
  const [catalogue, setCatalogue] = useState<CommerceCatalogue | null>(null);
  const [acquisitions, setAcquisitions] = useState<PipelineCreditCustomerAcquisition[]>([]);
  const [legacyMemberCredits, setLegacyMemberCredits] = useState<MemberCreditSelf | null>(null);
  const [country, setCountry] = useState("GB");
  const [settlement, setSettlement] = useState<Settlement | null>(null);
  const [selectedPackId, setSelectedPackId] = useState<number | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<"bank_transfer" | "stripe">("bank_transfer");
  const [instruction, setInstruction] = useState<PipelineCreditCustomerAcquisition | null>(null);
  const [checkoutUrl, setCheckoutUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const attemptRef = useRef("");

  const refresh = useCallback(async (quiet = false) => {
    if (!quiet) setRefreshing(true);
    const results = await Promise.allSettled([
      getMyPipelineCreditServiceBalance(),
      getPipelineCreditServiceCatalogue(),
      listMyPipelineCreditCustomerAcquisitions(20),
      getSettlementConfig(country),
      getMyMemberCredits(20),
    ]);
    const failures: unknown[] = [];
    const nextBalance = results[0];
    const nextCatalogue = results[1];
    const nextAcquisitions = results[2];
    const nextSettlement = results[3];
    const nextLegacyMemberCredits = results[4];
    if (nextBalance.status === "fulfilled") setBalance(nextBalance.value as PipelineBalance);
    else failures.push(nextBalance.reason);
    if (nextCatalogue.status === "fulfilled") setCatalogue(nextCatalogue.value as CommerceCatalogue);
    else failures.push(nextCatalogue.reason);
    if (nextAcquisitions.status === "fulfilled") {
      const rows = (nextAcquisitions.value as { acquisitions?: PipelineCreditCustomerAcquisition[] }).acquisitions || [];
      setAcquisitions(rows);
      setInstruction((current) => {
        const active = current
          ? rows.find((row) => row.id === current.id)
          : rows.find((row) => ["waiting_for_payment", "payment_received_award_pending", "payment_received_review_required"].includes(row.customer_state));
        return active || current;
      });
    } else failures.push(nextAcquisitions.reason);
    if (nextSettlement.status === "fulfilled") setSettlement(nextSettlement.value as Settlement);
    else failures.push(nextSettlement.reason);
    if (nextLegacyMemberCredits.status === "fulfilled") {
      setLegacyMemberCredits(nextLegacyMemberCredits.value as MemberCreditSelf);
    } else {
      setLegacyMemberCredits(null);
    }
    setLoadError(failures.length ? safeError(failures[0]) : "");
    setLoading(false);
    setRefreshing(false);
  }, [country]);

  useEffect(() => {
    if (!open || !instruction || instruction.customer_state === "credit_awarded" || isExpired(instruction)) return undefined;
    const interval = window.setInterval(() => {
      void refresh(true);
    }, 5000);
    return () => window.clearInterval(interval);
  }, [open, instruction, refresh]);

  useEffect(() => { void refresh(true); }, [refresh]);

  const packs = useMemo(() => (catalogue?.acquisition_packs || []).filter((pack) =>
    ["pilot", "enforced"].includes(String(pack.lifecycle_status).toLowerCase()) &&
    pack.country_codes.map((value) => String(value).toUpperCase()).includes(country) &&
    String(pack.currency).toUpperCase() === (country === "GB" ? "GBP" : "NGN")
  ), [catalogue, country]);
  const selectedPack = packs.find((pack) => pack.id === selectedPackId) || packs[0] || null;
  const selectedMarket = String(selectedPack?.profile_code || marketForCountry(country)).trim().toLowerCase();
  const selectedMarketBalance = balance?.account?.market_balances?.[selectedMarket] || "0.00";
  const globalBalance = balance?.account?.market_balances?.global || "0.00";
  const balanceText = loading ? "Loading balance" : `${selectedMarketBalance} PC`;

  useEffect(() => {
    if (!packs.some((pack) => pack.id === selectedPackId)) setSelectedPackId(packs[0]?.id || null);
  }, [packs, selectedPackId]);

  useEffect(() => {
    const methods = paymentMethodsForPack(selectedPack);
    if (!methods.includes(paymentMethod)) setPaymentMethod(methods[0] || "bank_transfer");
  }, [selectedPack, paymentMethod]);

  async function chooseCountry(next: string) {
    setCountry(next);
    setInstruction(null);
    setCheckoutUrl("");
    setSettlement(null);
    setActionError("");
    attemptRef.current = "";
  }

  async function createInstruction() {
    if (!selectedPack) return;
    if (!selectedCommunityId) {
      setActionError("Select a community before preparing a Pipeline Credit purchase.");
      return;
    }
    setBusy(true);
    setActionError("");
    if (!attemptRef.current) attemptRef.current = newAttemptKey(`profile-bank-pc-${country}-${selectedPack.id}`);
    try {
      const result = await createPipelineCreditCustomerAcquisition({ clan_id: selectedCommunityId, pack_version_id: selectedPack.id, country_code: country, payment_method: paymentMethod, idempotency_key: attemptRef.current });
      setInstruction(result.acquisition);
      setCheckoutUrl(String(result.payment_attempt?.checkout_url || result.acquisition.provider_checkout_url || ""));
      setSettlement(paymentMethod === "bank_transfer" ? result.settlement as Settlement | null : null);
      setAcquisitions((rows) => [result.acquisition, ...rows.filter((row) => row.id !== result.acquisition.id)]);
      await refresh(true);
    } catch (error) {
      setActionError(safeError(error));
    } finally {
      setBusy(false);
    }
  }

  async function copyReference(reference: string | null) {
    if (!reference) return;
    try {
      await navigator.clipboard.writeText(reference);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setActionError("Copy was unavailable. Select the reference manually.");
    }
  }

  function showInstruction(row: PipelineCreditCustomerAcquisition) {
    setInstruction(row);
    const rowMethod = row.payment_method === "stripe" ? "stripe" : "bank_transfer";
    setPaymentMethod(rowMethod);
    setCheckoutUrl(String(row.provider_checkout_url || ""));
    setSettlement(rowMethod === "bank_transfer" ? (row.settlement || null) as Settlement | null : null);
    setCountry(row.settlement_country || "GB");
    setActionError("");
  }

  const shownSettlement = (instruction ? instruction.settlement : settlement) as Settlement | null;
  const savedSettlementUnavailable = Boolean(
    instruction && (!shownSettlement || shownSettlement.configured === false || !field(shownSettlement.account_number))
  );
  const instructionExpired = Boolean(instruction && isExpired(instruction));
  const instructionAwarded = instruction?.customer_state === "credit_awarded";
  const availablePaymentMethods = paymentMethodsForPack(selectedPack);
  const isStripePurchase = paymentMethod === "stripe";
  return (
    <details data-my-pipeline-credits="true" open={open} onToggle={(event) => setOpen(event.currentTarget.open)} style={shellStyle}>
      <StableDisclosureSummary debugId="my-gsn.pipeline-credits.toggle" stableHeight={58} aria-label={`My Pipeline Credits, ${selectedMarket} balance ${balanceText}`} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: isCompact ? "10px 12px" : "12px 16px", color: "#07172C", background: "rgba(255,255,255,0.92)", fontWeight: 1000 }}>
        <span style={{ display: "grid", gap: 3, minWidth: 0 }}><span style={{ fontSize: isCompact ? 14 : 16 }}>My Pipeline Credits</span><span style={{ color: "#526174", fontSize: 12, fontWeight: 850 }}>{balanceText}</span></span>
        <span aria-hidden="true" style={{ color: "#A06D08", fontSize: 20 }}>{open ? "−" : "+"}</span>
      </StableDisclosureSummary>
      <div style={{ padding: isCompact ? "0 12px 12px" : "0 16px 16px", display: "grid", gap: 12 }}>
        <div style={{ ...cardStyle, background: "linear-gradient(180deg, #071C31 0%, #082846 100%)", color: "#FFFFFF" }}>
          <div style={{ color: "#D8C17A", fontSize: 10.5, fontWeight: 1000, textTransform: "uppercase" }}>Spendable {selectedMarket} Pipeline Credit balance</div>
          <div style={{ marginTop: 5, fontSize: 25, fontWeight: 1000 }}>{balanceText}</div>
          <div style={{ marginTop: 6, color: "#DCEBFA", fontSize: 12.5, lineHeight: 1.4, fontWeight: 750 }}>Only the selected market bucket is spendable here. A missing market bucket is zero; global and legacy entitlements are not silently combined with this balance.</div>
          {balance?.account ? <div style={{ marginTop: 6, color: "#DCEBFA", fontSize: 12, lineHeight: 1.4, fontWeight: 750 }}>Global bucket: {globalBalance} PC · separate from {selectedMarket}</div> : null}
        </div>
        {loadError ? <div role="status" style={{ ...cardStyle, color: "#8A4B08", background: "#FFF8E7", ...helperStyle }}>{loadError}</div> : null}
        {actionError ? <div role="alert" style={{ ...cardStyle, color: "#991B1B", background: "#FEF2F2", ...helperStyle }}>{actionError}</div> : null}
        <section aria-labelledby="pipeline-credit-purchase-heading" style={cardStyle}>
          <div id="pipeline-credit-purchase-heading" style={labelStyle}>Buy Pipeline Credits</div>
          <p style={{ margin: "7px 0 0", ...helperStyle }}>Choose one approved regional pack and one payment method. PC stays pending until GSN verifies the payment; returning from checkout alone never awards credits.</p>
          <div style={{ marginTop: 10, display: "grid", gap: 9 }}>
            <label style={{ display: "grid", gap: 5, color: "#07172C", fontSize: 12.5, fontWeight: 900 }}>Receiving market<select aria-label="Pipeline Credit receiving market" value={country} onChange={(event) => void chooseCountry(event.target.value)} style={{ minHeight: 44, borderRadius: 12, border: "1px solid rgba(15,23,42,0.16)", padding: "8px 10px", background: "#FFFFFF", color: "#07172C", fontWeight: 850 }}><option value="GB">United Kingdom (GBP)</option><option value="NG">Nigeria (NGN)</option></select></label>
            {packs.length ? <label style={{ display: "grid", gap: 5, color: "#07172C", fontSize: 12.5, fontWeight: 900 }}>Approved regional pack<select aria-label="Approved regional Pipeline Credit pack" value={selectedPack?.id || ""} onChange={(event) => { setSelectedPackId(Number(event.target.value)); setInstruction(null); setSettlement(null); setActionError(""); attemptRef.current = ""; }} style={{ minHeight: 44, borderRadius: 12, border: "1px solid rgba(15,23,42,0.16)", padding: "8px 10px", background: "#FFFFFF", color: "#07172C", fontWeight: 850 }}>{packs.map((pack) => <option key={pack.id} value={pack.id}>{pack.profile_label} · {pack.credit_quantity} PC · {formatAmount(pack.cash_amount, pack.currency)}</option>)}</select></label> : <div style={{ ...helperStyle, color: "#8A4B08" }}>No approved {country === "GB" ? "GBP" : "NGN"} pack is available for this market.</div>}
            {selectedPack ? <div style={{ ...helperStyle, background: "#FFFFFF", borderRadius: 12, padding: 10 }}>Exact amount: <strong>{formatAmount(selectedPack.cash_amount, selectedPack.currency)}</strong> for <strong>{selectedPack.credit_quantity} PC</strong>. This version is not currency-converted.</div> : null}
            {!instruction ? <PrimaryButton type="button" fullWidth busy={busy} busyLabel="Preparing bank instructions…" disabled={!selectedPack || !catalogue?.acquisition_instruction_connected} debugId="my-gsn.pipeline-credits.bank-instructions" onClick={() => void createInstruction()}>Show bank instructions</PrimaryButton> : null}
          </div>
        </section>
        {instruction ? <section aria-labelledby="pipeline-credit-bank-instruction-heading" data-pipeline-credit-bank-instruction="true" data-pipeline-credit-auto-refresh={!instructionAwarded && !instructionExpired ? "5000" : "stopped"} style={cardStyle}><div id="pipeline-credit-bank-instruction-heading" style={labelStyle}>{instructionAwarded ? "Confirmed purchase receipt" : instructionExpired ? "Expired bank instruction" : "Pending bank instruction"}</div><div style={{ marginTop: 8, color: "#07172C", fontSize: 14, fontWeight: 1000 }}>{customerStateLabel(instruction)}</div>{instructionAwarded ? <><div style={{ marginTop: 6, ...helperStyle }}>Trusted reconciliation confirmed this purchase. Do not transfer again for this receipt.</div><div style={{ marginTop: 9, display: "grid", gap: 6, ...helperStyle }}><div><strong>Purchased:</strong> {instruction.credit_quantity} PC</div><div><strong>Paid:</strong> {formatAmount(instruction.cash_amount, instruction.currency)}</div><div><strong>Reference:</strong> {instruction.reference || "Unavailable"}</div><div><strong>Market:</strong> {instruction.credit_market}</div></div><SecondaryButton type="button" onClick={() => { setInstruction(null); setSettlement(null); setActionError(""); attemptRef.current = ""; }} style={{ marginTop: 10, minHeight: 40 }}>Start another purchase</SecondaryButton></> : instructionExpired ? <><div style={{ marginTop: 6, ...helperStyle }}>This instruction is no longer payable. Do not transfer money using this reference. Start a new purchase to receive a fresh instruction.</div><div style={{ marginTop: 9, ...helperStyle }}>Saved receiving-account snapshot: {savedSettlementUnavailable ? "unavailable; no current account was substituted" : `${field(shownSettlement?.account_name) || "account"} · ${field(shownSettlement?.account_number)}`}</div><SecondaryButton type="button" onClick={() => { setInstruction(null); setSettlement(null); setActionError(""); attemptRef.current = ""; }} style={{ marginTop: 10, minHeight: 40 }}>Start a new purchase</SecondaryButton></> : <>{savedSettlementUnavailable ? <div style={{ marginTop: 6, ...helperStyle, color: "#991B1B" }}>The saved receiving-account snapshot is unavailable. Do not transfer money; current account configuration is not being substituted.</div> : <><div style={{ marginTop: 6, ...helperStyle }}>Transfer exactly <strong>{formatAmount(instruction.cash_amount, instruction.currency)}</strong> to the {field(shownSettlement?.["bank_name"]) || "regional receiving account"} account below.</div><div style={{ marginTop: 9, display: "grid", gap: 6, ...helperStyle }}><div><strong>Beneficiary:</strong> {field(shownSettlement?.["account_name"])}</div><div><strong>Account:</strong> {field(shownSettlement?.["account_number"])}</div>{shownSettlement?.["sort_code"] ? <div><strong>Sort code:</strong> {field(shownSettlement["sort_code"])}</div> : null}{shownSettlement?.["bank_code"] ? <div><strong>Bank code:</strong> {field(shownSettlement["bank_code"])}</div> : null}<div><strong>Currency:</strong> {instruction.currency}</div><div><strong>Reference:</strong> <span style={{ color: "#07172C", fontWeight: 1000 }}>{instruction.reference || "Not available"}</span> <SecondaryButton type="button" onClick={() => void copyReference(instruction.reference)} style={{ marginLeft: 6, minHeight: 32, padding: "4px 8px", fontSize: 11 }}>{copied ? "Copied" : "Copy"}</SecondaryButton></div><div><strong>Valid until:</strong> {formatWhen(instruction.due_at)}</div></div><div style={{ marginTop: 9, ...helperStyle }}>Your bank/provider must report the transfer to GSN. The app never treats a screenshot, manual entry or Stripe Checkout success as bank confirmation.</div></>}</>}</section> : null}
        <section aria-labelledby="pipeline-credit-activity-heading" style={cardStyle}><div id="pipeline-credit-activity-heading" style={labelStyle}>Bank acquisition receipt</div>{acquisitions.length ? <div style={{ marginTop: 9, display: "grid", gap: 8 }}>{acquisitions.slice(0, 5).map((row) => <div key={row.id} style={{ ...cardStyle, background: "#FFFFFF" }}><div style={{ color: "#07172C", fontSize: 13, fontWeight: 1000 }}>{customerStateLabel(row)}</div><div style={{ marginTop: 4, ...helperStyle }}>{row.credit_quantity} PC · {formatAmount(row.cash_amount, row.currency)} · Reference {row.reference || "Unavailable"}</div>{row.customer_state !== "credit_awarded" && !isExpired(row) ? <SecondaryButton type="button" onClick={() => showInstruction(row)} style={{ marginTop: 8, minHeight: 40, fontSize: 12 }}>Reopen instructions</SecondaryButton> : null}</div>)}</div> : <p style={{ margin: "7px 0 0", ...helperStyle }}>No bank acquisition orders are recorded yet.</p>}</section>
        <section aria-labelledby="legacy-member-credit-heading" data-legacy-member-credits="true" style={cardStyle}>
          <div id="legacy-member-credit-heading" style={labelStyle}>Existing member credits (separate entitlement)</div>
          <p style={{ margin: "7px 0 0", ...helperStyle }}>These historical MemberServiceCreditAccount credits are not Pipeline Credits and are not migrated, duplicated or consumed by bank-acquired PC.</p>
          {legacyMemberCredits ? <>
            <div style={{ marginTop: 8, color: "#07172C", fontSize: 14, fontWeight: 1000 }}>{legacyMemberCredits.balance_units} legacy credits available</div>
            {legacyMemberCredits.entries.length ? <div style={{ marginTop: 8, display: "grid", gap: 5 }}>{legacyMemberCredits.entries.slice(0, 4).map((entry) => <div key={entry.id} style={{ ...helperStyle, display: "flex", justifyContent: "space-between", gap: 8 }}><span>{entry.entry_type.replace(/_/g, " ")} · {formatWhen(entry.created_at)}</span><strong>{entry.units_delta > 0 ? "+" : ""}{entry.units_delta}</strong></div>)}</div> : <div style={{ marginTop: 7, ...helperStyle }}>No historical member-credit entries are recorded.</div>}
          </> : <div style={{ marginTop: 8, ...helperStyle }}>Legacy member-credit history is temporarily unavailable; the separate account has not been changed.</div>}
        </section>
        <SecondaryButton type="button" fullWidth busy={refreshing} busyLabel="Refreshing…" debugId="my-gsn.pipeline-credits.refresh" onClick={() => void refresh(false)}>Refresh balance and bank status</SecondaryButton>
      </div>
    </details>
  );
}

export default function MyPipelineCreditsSection(props: Props) {
  return <PipelineCreditPurchasePanel {...props} />;
}
