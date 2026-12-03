import React from "react";
import { entryFieldStyle, entryLabelStyle } from "../components/CommunityEntryShell";
import { StableButton } from "../components/StableButton";
import { decideInstitutionAuthorityClaim, getInstitutionAuthorityClaimReviewQueue, type InstitutionAuthorityClaimItem } from "../lib/api";
import { structuredErrorMessage } from "../lib/structuredErrors";
import { brandHelperText, brandInnerCard, brandPageCard, brandSectionLabel, brandSoftCard, gmfnBrand } from "../styles/gmfnBrand";

const clean = (value: unknown) => String(value ?? "").trim();
function Fact({ label, value }: { label: string; value: React.ReactNode }) { return <div style={{ display: "grid", gap: 3, padding: "9px 0", borderBottom: `1px solid ${gmfnBrand.colors.line}` }}><span style={{ ...brandSectionLabel(), fontSize: 11 }}>{label}</span><span style={{ fontWeight: 800, overflowWrap: "anywhere" }}>{value || "Not provided"}</span></div>; }

export default function InstitutionClaimReviewPage() {
  const [items, setItems] = React.useState<InstitutionAuthorityClaimItem[]>([]);
  const [index, setIndex] = React.useState(0);
  const [decision, setDecision] = React.useState<"approve" | "reject" | "">("");
  const [reference, setReference] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const active = items[index] || null;

  const load = React.useCallback(async () => { setLoading(true); try { const response = await getInstitutionAuthorityClaimReviewQueue(); setItems(Array.isArray(response.items) ? response.items : []); setIndex(0); setMessage(""); } catch (error) { setMessage(structuredErrorMessage(error, "Institution claims are not available right now. No decision was made.")); } finally { setLoading(false); } }, []);
  React.useEffect(() => { void load(); }, [load]);
  React.useEffect(() => { setDecision(""); setReference(""); setReason(""); }, [active?.public_id]);

  async function submitDecision() {
    if (!active || !decision || busy) return;
    if (decision === "approve" && !clean(reference)) return;
    if (decision === "reject" && !clean(reason)) return;
    setBusy(true); setMessage("");
    try { await decideInstitutionAuthorityClaim(active.public_id, decision, { review_reference: clean(reference) || null, reason_code: clean(reason) || null }); setItems((rows) => rows.filter((row) => row.public_id !== active.public_id)); setIndex(0); setMessage(decision === "approve" ? "Claim approved. The representative may now appoint certificate officers." : "Claim rejected. The reason remains in the claim history."); }
    catch (error) { setMessage(structuredErrorMessage(error, "The claim decision was not saved.")); }
    finally { setBusy(false); }
  }

  const canSubmit = decision === "approve" ? Boolean(clean(reference)) : decision === "reject" ? Boolean(clean(reason)) : false;
  return <main data-testid="institution-claim-review-page" style={{ width: "min(100%, 720px)", margin: "0 auto", padding: "4px 10px 30px", display: "grid", gap: 14, boxSizing: "border-box", color: gmfnBrand.colors.ink }}>
    <section style={{ ...brandPageCard(), background: gmfnBrand.gradients.hero, color: gmfnBrand.colors.darkText, boxShadow: gmfnBrand.shadows.hero, display: "grid", gap: 8 }}><div style={{ ...brandSectionLabel(), color: gmfnBrand.colors.gold }}>Platform admin</div><h1 style={{ margin: 0, fontSize: "clamp(28px, 7vw, 38px)" }}>Institution claim review</h1><p style={{ margin: 0, color: gmfnBrand.colors.darkMuted, lineHeight: 1.5 }}>Check one representative claim at a time. Choosing approve or reject changes nothing until you press the final decision button.</p><b>{loading ? "Checking queue" : `${items.length} waiting`}</b></section>
    {message ? <div role="status" style={{ ...brandSoftCard("#F8FBFF"), fontWeight: 800 }}>{message}</div> : null}
    {!loading && !active ? <section style={{ ...brandPageCard(), textAlign: "center", display: "grid", gap: 10 }}><h2 style={{ margin: 0 }}>No institution claims are waiting</h2><p style={{ margin: 0, ...brandHelperText() }}>New claims will appear here.</p><StableButton kind="secondary" fullWidth onClick={load} debugId="institution-claims.refresh">Check again</StableButton></section> : null}
    {active ? <section style={{ ...brandPageCard(), display: "grid", gap: 14 }}><div><div style={brandSectionLabel()}>Claim {index + 1} of {items.length}</div><h2 style={{ margin: "5px 0 0", fontSize: 24 }}>{active.institution_display_name || "Institution"}</h2></div><div style={brandInnerCard("#FFFFFF")}><Fact label="Claimant title" value={active.claimant_title} /><Fact label="Authority basis" value={active.authority_basis.replace(/_/g, " ")} /><Fact label="Evidence type" value={active.evidence_type.replace(/_/g, " ")} /><Fact label="Evidence summary" value={active.evidence_summary} /></div>{items.length > 1 ? <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}><StableButton kind="soft" disabled={index === 0 || busy} onClick={() => setIndex((value) => Math.max(0, value - 1))} debugId="institution-claims.previous">Previous</StableButton><StableButton kind="soft" disabled={index >= items.length - 1 || busy} onClick={() => setIndex((value) => Math.min(items.length - 1, value + 1))} debugId="institution-claims.next">Next</StableButton></div> : null}<section style={{ ...brandSoftCard("#F8FBFF"), display: "grid", gap: 12 }}><h3 style={{ margin: 0 }}>Record the decision</h3><label style={{ ...brandInnerCard(decision === "approve" ? "#EEF9F1" : "#FFFFFF"), display: "flex", gap: 10, fontWeight: 950 }}><input type="radio" checked={decision === "approve"} onChange={() => setDecision("approve")} /> Approve representative authority</label><label style={{ ...brandInnerCard(decision === "reject" ? "#FEF2F2" : "#FFFFFF"), display: "flex", gap: 10, fontWeight: 950 }}><input type="radio" checked={decision === "reject"} onChange={() => setDecision("reject")} /> Reject this claim</label>{decision === "approve" ? <label style={entryLabelStyle}>Review reference<input value={reference} maxLength={160} onChange={(event) => setReference(event.target.value)} placeholder="Internal evidence review reference" style={entryFieldStyle} /></label> : null}{decision ? <label style={entryLabelStyle}>{decision === "reject" ? "Reason for rejection" : "Decision note (optional)"}<input value={reason} maxLength={80} onChange={(event) => setReason(event.target.value)} placeholder={decision === "reject" ? "Give a clear, short reason" : "Optional short reason"} style={entryFieldStyle} /></label> : null}<p style={{ margin: 0, ...brandHelperText() }}>Approval confirms authority to act for this institution in GSN. It does not accredit or endorse the institution.</p><StableButton kind="primary" fullWidth busy={busy} disabled={!canSubmit || busy} onClick={submitDecision} debugId="institution-claims.decide">{canSubmit ? (decision === "approve" ? "Approve claim" : "Reject claim") : "Choose a decision and complete the required field"}</StableButton></section></section> : null}
  </main>;
}
