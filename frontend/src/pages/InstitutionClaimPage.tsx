import React from "react";
import { useNavigate } from "react-router-dom";
import { entryFieldStyle, entryLabelStyle } from "../components/CommunityEntryShell";
import { StableButton, StableDisclosureSummary } from "../components/StableButton";
import { createInstitutionAuthorityClaim, getMyInstitutionAuthorityClaims, searchClaimableInstitutions, withdrawInstitutionAuthorityClaim, type ClaimableInstitutionItem, type InstitutionAuthorityClaimItem } from "../lib/api";
import { APP_ROUTES } from "../lib/appRoutes";
import { structuredErrorMessage } from "../lib/structuredErrors";
import { brandHelperText, brandInnerCard, brandPageCard, brandSectionLabel, brandSoftCard, gmfnBrand } from "../styles/gmfnBrand";

const clean = (value: unknown) => String(value ?? "").trim();
const statusLabel = (value: unknown) => ({ submitted: "Waiting for GSN review", approved: "Approved", rejected: "Not approved", suspended: "Suspended", withdrawn: "Withdrawn" } as Record<string, string>)[clean(value).toLowerCase()] || clean(value) || "Unknown";

export default function InstitutionClaimPage() {
  const navigate = useNavigate();
  const [claims, setClaims] = React.useState<InstitutionAuthorityClaimItem[]>([]);
  const [selected, setSelected] = React.useState<ClaimableInstitutionItem | null>(null);
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<ClaimableInstitutionItem[]>([]);
  const [title, setTitle] = React.useState("");
  const [basis, setBasis] = React.useState<InstitutionAuthorityClaimItem["authority_basis"]>("authorised_representative");
  const [evidenceType, setEvidenceType] = React.useState<InstitutionAuthorityClaimItem["evidence_type"]>("official_email");
  const [summary, setSummary] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [message, setMessage] = React.useState("");
  const current = claims.find((item) => ["submitted", "approved"].includes(clean(item.status).toLowerCase())) || null;

  React.useEffect(() => { void (async () => { try { const response = await getMyInstitutionAuthorityClaims(); setClaims(Array.isArray(response.items) ? response.items : []); } catch (error) { setMessage(structuredErrorMessage(error, "Your institution claim could not be loaded. Nothing was changed.")); } finally { setLoading(false); } })(); }, []);

  async function search() {
    if (clean(query).length < 2 || busy) return;
    setBusy(true); setMessage("");
    try { const response = await searchClaimableInstitutions(clean(query)); const items = Array.isArray(response.items) ? response.items : []; setResults(items); if (!items.length) setMessage("No registered institution matched. Check the spelling or ask a GSN administrator to register it first."); }
    catch (error) { setResults([]); setMessage(structuredErrorMessage(error, "Institution search is not available right now. No institution was selected.")); }
    finally { setBusy(false); }
  }

  async function submit() {
    if (!selected || clean(title).length < 2 || clean(summary).length < 10 || busy) return;
    setBusy(true); setMessage("");
    try { const response = await createInstitutionAuthorityClaim({ institution_profile_public_id: selected.institution_profile_public_id, claimant_title: clean(title), authority_basis: basis, evidence_type: evidenceType, evidence_summary: clean(summary) }); setClaims((items) => [response.claim, ...items]); setMessage("Claim submitted. GSN must review the evidence before you can appoint certificate officers."); }
    catch (error) { setMessage(structuredErrorMessage(error, "The claim was not submitted. Your information is still on this screen.")); }
    finally { setBusy(false); }
  }

  async function withdraw() {
    if (!current || current.status !== "submitted" || busy) return;
    setBusy(true); setMessage("");
    try { const response = await withdrawInstitutionAuthorityClaim(current.public_id); setClaims((items) => items.map((item) => item.public_id === response.claim.public_id ? response.claim : item)); setMessage("Claim withdrawn. You can submit a corrected claim when ready."); }
    catch (error) { setMessage(structuredErrorMessage(error, "The claim was not withdrawn.")); }
    finally { setBusy(false); }
  }

  return <main data-testid="institution-claim-page" style={{ width: "min(100%, 720px)", margin: "0 auto", padding: "4px 10px 30px", display: "grid", gap: 14, boxSizing: "border-box", color: gmfnBrand.colors.ink }}>
    <section style={{ ...brandPageCard(), background: gmfnBrand.gradients.hero, color: gmfnBrand.colors.darkText, boxShadow: gmfnBrand.shadows.hero, display: "grid", gap: 8 }}><div style={{ ...brandSectionLabel(), color: gmfnBrand.colors.gold }}>Institution authority</div><h1 style={{ margin: 0, fontSize: "clamp(28px, 7vw, 38px)" }}>Connect your institution</h1><p style={{ margin: 0, color: gmfnBrand.colors.darkMuted, lineHeight: 1.5 }}>Tell GSN which institution you represent and what evidence supports your role. Approval confirms representative authority only; it is not accreditation.</p></section>
    {message ? <div role="status" style={{ ...brandSoftCard("#F8FBFF"), fontWeight: 800 }}>{message}</div> : null}
    {loading ? <section style={brandPageCard()}>Checking your institution claim...</section> : current ? <section style={{ ...brandPageCard(), display: "grid", gap: 14 }}>
      <div><div style={brandSectionLabel()}>Current claim</div><h2 style={{ margin: "5px 0 0", fontSize: 24 }}>{current.institution_display_name || "Institution"}</h2></div>
      <div style={brandInnerCard(current.status === "approved" ? "#EEF9F1" : "#FFF8E6")}><strong style={{ fontSize: 19 }}>{statusLabel(current.status)}</strong><p style={{ margin: "6px 0 0", ...brandHelperText() }}>{current.status === "approved" ? "You may now appoint people who can answer certificate verification requests for this institution." : "GSN is checking the evidence. No officer authority exists until approval."}</p></div>
      <details style={brandInnerCard("#F8FBFF")}><StableDisclosureSummary debugId="institution-claim.details" stableHeight={48} style={{ fontWeight: 950 }}>Open submitted details</StableDisclosureSummary><div style={{ marginTop: 10, display: "grid", gap: 8 }}><div><b>Your title:</b> {current.claimant_title}</div><div><b>Authority basis:</b> {current.authority_basis.replace(/_/g, " ")}</div><div><b>Evidence:</b> {current.evidence_summary}</div>{current.decision_reason_code ? <div><b>Decision reason:</b> {current.decision_reason_code}</div> : null}</div></details>
      {current.status === "approved" ? <StableButton kind="primary" fullWidth onClick={() => navigate(APP_ROUTES.INSTITUTION_OFFICER_AUTHORITY)} debugId="institution-claim.manage-officers">Manage certificate officers</StableButton> : <StableButton kind="secondary" fullWidth busy={busy} onClick={withdraw} debugId="institution-claim.withdraw">Withdraw this claim</StableButton>}
    </section> : <section style={{ ...brandPageCard(), display: "grid", gap: 14 }}>
      <div><div style={brandSectionLabel()}>Step 1</div><h2 style={{ margin: "5px 0 0", fontSize: 23 }}>Choose the registered institution</h2></div>
      {selected ? <div style={{ ...brandInnerCard("#EEF9F1"), display: "grid", gap: 8 }}><strong style={{ fontSize: 18 }}>{selected.institution_display_name}</strong><span style={brandHelperText()}>{selected.institution_type || "Institution"}{selected.country_code ? ` - ${selected.country_code}` : ""}</span><StableButton kind="soft" onClick={() => { setSelected(null); setResults([]); }} debugId="institution-claim.change-institution">Change institution</StableButton></div> : <div style={{ display: "grid", gap: 9 }}><label style={entryLabelStyle}>Institution name<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Type at least two letters" style={entryFieldStyle} /></label><StableButton kind="secondary" fullWidth busy={busy} disabled={clean(query).length < 2 || busy} onClick={search} debugId="institution-claim.search">Find institution</StableButton>{results.map((item) => <div key={item.institution_profile_public_id} style={{ ...brandInnerCard("#FFFFFF"), display: "grid", gap: 7 }}><strong>{item.institution_display_name}</strong><span style={brandHelperText()}>{item.institution_type || "Institution"}</span><StableButton kind="soft" onClick={() => { setSelected(item); setResults([]); }} debugId={`institution-claim.select.${item.institution_profile_public_id}`}>Choose this institution</StableButton></div>)}</div>}
      {selected ? <><div><div style={brandSectionLabel()}>Step 2</div><h2 style={{ margin: "5px 0 0", fontSize: 23 }}>Explain your authority</h2></div><label style={entryLabelStyle}>Your role or job title<input value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} placeholder="For example: Registrar" style={entryFieldStyle} /></label><label style={entryLabelStyle}>Why you can represent this institution<select value={basis} onChange={(event) => setBasis(event.target.value as InstitutionAuthorityClaimItem["authority_basis"])} style={entryFieldStyle}><option value="owner">Owner</option><option value="director">Director</option><option value="registrar">Registrar</option><option value="authorised_representative">Authorised representative</option><option value="other">Other</option></select></label><label style={entryLabelStyle}>Main evidence<select value={evidenceType} onChange={(event) => setEvidenceType(event.target.value as InstitutionAuthorityClaimItem["evidence_type"])} style={entryFieldStyle}><option value="official_email">Official institution email</option><option value="employment_letter">Employment letter</option><option value="board_resolution">Board resolution</option><option value="government_registry">Government registry</option><option value="other">Other</option></select></label><label style={entryLabelStyle}>What should the reviewer check?<textarea value={summary} maxLength={1000} rows={4} onChange={(event) => setSummary(event.target.value)} placeholder="Describe the evidence and where the reviewer can confirm it." style={{ ...entryFieldStyle, resize: "vertical" }} /></label><p style={{ margin: 0, ...brandHelperText() }}>Submitting does not approve the claim. A GSN administrator must review it first.</p><StableButton kind="primary" fullWidth busy={busy} disabled={busy || clean(title).length < 2 || clean(summary).length < 10} onClick={submit} debugId="institution-claim.submit">Submit institution claim</StableButton></> : null}
    </section>}
    {claims.filter((item) => item !== current).length ? <details style={brandPageCard()}><StableDisclosureSummary debugId="institution-claim.history" stableHeight={48} style={{ fontWeight: 950 }}>Previous claims ({claims.filter((item) => item !== current).length})</StableDisclosureSummary><div style={{ marginTop: 10, display: "grid", gap: 8 }}>{claims.filter((item) => item !== current).map((item) => <div key={item.public_id} style={brandInnerCard("#F8FBFF")}><b>{item.institution_display_name || "Institution"}</b><div style={brandHelperText()}>{statusLabel(item.status)}</div></div>)}</div></details> : null}
  </main>;
}
