import React from "react";
import { useNavigate } from "react-router-dom";
import { entryFieldStyle, entryLabelStyle } from "../components/CommunityEntryShell";
import { StableButton, StableDisclosureSummary } from "../components/StableButton";
import { changeInstitutionOfficerAuthority, getInstitutionOfficers, getMyInstitutionAuthorityClaims, getMyInstitutionOfficerAuthorities, inviteInstitutionOfficer, respondToInstitutionOfficerInvitation, type InstitutionAuthorityClaimItem, type InstitutionOfficerAuthorityItem } from "../lib/api";
import { APP_ROUTES } from "../lib/appRoutes";
import { structuredErrorMessage } from "../lib/structuredErrors";
import { brandHelperText, brandInnerCard, brandPageCard, brandSectionLabel, brandSoftCard, gmfnBrand } from "../styles/gmfnBrand";

const clean = (value: unknown) => String(value ?? "").trim();
const readableStatus = (value: unknown) => clean(value).replace(/_/g, " ") || "unknown";

export default function InstitutionOfficerAuthorityPage() {
  const navigate = useNavigate();
  const [claims, setClaims] = React.useState<InstitutionAuthorityClaimItem[]>([]);
  const [myAuthorities, setMyAuthorities] = React.useState<InstitutionOfficerAuthorityItem[]>([]);
  const [officers, setOfficers] = React.useState<InstitutionOfficerAuthorityItem[]>([]);
  const [email, setEmail] = React.useState("");
  const [startsAt, setStartsAt] = React.useState("");
  const [endsAt, setEndsAt] = React.useState("");
  const [busyId, setBusyId] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [message, setMessage] = React.useState("");
  const approvedClaim = claims.find((item) => clean(item.status).toLowerCase() === "approved") || null;
  const invitations = myAuthorities.filter((item) => item.status === "invited");
  const currentRoles = myAuthorities.filter((item) => item.status !== "invited");

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [claimResponse, authorityResponse] = await Promise.all([getMyInstitutionAuthorityClaims(), getMyInstitutionOfficerAuthorities()]);
      const nextClaims = Array.isArray(claimResponse.items) ? claimResponse.items : [];
      setClaims(nextClaims); setMyAuthorities(Array.isArray(authorityResponse.items) ? authorityResponse.items : []);
      const approved = nextClaims.find((item) => item.status === "approved");
      if (approved) { const officerResponse = await getInstitutionOfficers(approved.public_id); setOfficers(Array.isArray(officerResponse.items) ? officerResponse.items : []); } else setOfficers([]);
      setMessage("");
    } catch (error) { setMessage(structuredErrorMessage(error, "Institution officer authority could not be loaded. Nothing was changed.")); }
    finally { setLoading(false); }
  }, []);
  React.useEffect(() => { void load(); }, [load]);

  async function respond(item: InstitutionOfficerAuthorityItem, response: "accept" | "decline") {
    if (busyId) return; setBusyId(item.public_id); setMessage("");
    try { const result = await respondToInstitutionOfficerInvitation(item.public_id, response); setMyAuthorities((rows) => rows.map((row) => row.public_id === item.public_id ? result.authority : row)); setMessage(response === "accept" ? "Invitation accepted. You may answer certificate checks within this authority scope." : "Invitation declined. No authority was granted."); }
    catch (error) { setMessage(structuredErrorMessage(error, "Your response was not saved.")); }
    finally { setBusyId(""); }
  }

  async function invite() {
    if (!approvedClaim || !clean(email) || busyId) return; setBusyId("invite"); setMessage("");
    try { const response = await inviteInstitutionOfficer(approvedClaim.public_id, { officer_email: clean(email), starts_at: startsAt ? new Date(startsAt).toISOString() : null, ends_at: endsAt ? new Date(endsAt).toISOString() : null }); setOfficers((rows) => [response.authority, ...rows]); setEmail(""); setStartsAt(""); setEndsAt(""); setMessage("Officer invited. They receive no authority until they accept."); }
    catch (error) { setMessage(structuredErrorMessage(error, "The officer invitation was not sent.")); }
    finally { setBusyId(""); }
  }

  async function endAuthority(item: InstitutionOfficerAuthorityItem, action: "suspend" | "revoke") {
    if (busyId) return; setBusyId(item.public_id); setMessage("");
    try { const response = await changeInstitutionOfficerAuthority(item.public_id, action, action === "revoke" ? "appointment_ended" : "temporary_review"); setOfficers((rows) => rows.map((row) => row.public_id === item.public_id ? response.authority : row)); setMessage(action === "revoke" ? "Officer authority revoked." : "Officer authority suspended."); }
    catch (error) { setMessage(structuredErrorMessage(error, "The officer authority was not changed.")); }
    finally { setBusyId(""); }
  }

  return <main data-testid="institution-officer-authority-page" style={{ width: "min(100%, 720px)", margin: "0 auto", padding: "4px 10px 30px", display: "grid", gap: 14, boxSizing: "border-box", color: gmfnBrand.colors.ink }}>
    <section style={{ ...brandPageCard(), background: gmfnBrand.gradients.hero, color: gmfnBrand.colors.darkText, boxShadow: gmfnBrand.shadows.hero, display: "grid", gap: 8 }}><div style={{ ...brandSectionLabel(), color: gmfnBrand.colors.gold }}>Institution officers</div><h1 style={{ margin: 0, fontSize: "clamp(28px, 7vw, 38px)" }}>Certificate authority</h1><p style={{ margin: 0, color: gmfnBrand.colors.darkMuted, lineHeight: 1.5 }}>Accept an invitation or appoint a GSN member to answer certificate verification requests. The scope is certificate verification only.</p></section>
    {message ? <div role="status" style={{ ...brandSoftCard("#F8FBFF"), fontWeight: 800 }}>{message}</div> : null}
    {loading ? <section style={brandPageCard()}>Checking institution authority...</section> : null}
    {!loading && invitations.length ? <section style={{ ...brandPageCard(), display: "grid", gap: 12 }}><div><div style={brandSectionLabel()}>Your invitation</div><h2 style={{ margin: "5px 0 0" }}>Choose whether to serve</h2></div>{invitations.map((item) => <div key={item.public_id} style={{ ...brandInnerCard("#FFF8E6"), display: "grid", gap: 10 }}><strong style={{ fontSize: 19 }}>{item.institution_display_name || "Institution"}</strong><p style={{ margin: 0, ...brandHelperText() }}>You are invited to answer certificate verification requests. This does not grant wider institution control.</p><div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}><StableButton kind="primary" busy={busyId === item.public_id} onClick={() => void respond(item, "accept")} debugId={`institution-officers.accept.${item.public_id}`}>Accept</StableButton><StableButton kind="secondary" disabled={Boolean(busyId)} onClick={() => void respond(item, "decline")} debugId={`institution-officers.decline.${item.public_id}`}>Decline</StableButton></div></div>)}</section> : null}
    {!loading && currentRoles.length ? <details style={brandPageCard()}><StableDisclosureSummary debugId="institution-officers.my-roles" stableHeight={48} style={{ fontWeight: 950 }}>Your certificate roles ({currentRoles.length})</StableDisclosureSummary><div style={{ marginTop: 10, display: "grid", gap: 9 }}>{currentRoles.map((item) => <div key={item.public_id} style={{ ...brandInnerCard("#F8FBFF"), display: "grid", gap: 6 }}><strong>{item.institution_display_name || "Institution"}</strong><span style={brandHelperText()}>Status: {readableStatus(item.status)} - certificate verification only</span>{item.status === "active" ? <StableButton kind="primary" fullWidth onClick={() => navigate(APP_ROUTES.INSTITUTION_VERIFICATION_TASKS)} debugId={`institution-officers.tasks.${item.public_id}`}>Open certificate tasks</StableButton> : null}</div>)}</div></details> : null}
    {!loading && approvedClaim ? <section style={{ ...brandPageCard(), display: "grid", gap: 14 }}><div><div style={brandSectionLabel()}>Institution representative</div><h2 style={{ margin: "5px 0 0", fontSize: 24 }}>{approvedClaim.institution_display_name || "Institution"}</h2><p style={{ margin: "5px 0 0", ...brandHelperText() }}>Invite one person using the email address on their GSN account.</p></div><label style={entryLabelStyle}>Officer GSN account email<input value={email} onChange={(event) => setEmail(event.target.value)} type="email" placeholder="officer@example.com" style={entryFieldStyle} /></label><details style={brandInnerCard("#F8FBFF")}><StableDisclosureSummary debugId="institution-officers.dates" stableHeight={48} style={{ fontWeight: 950 }}>Add start or end date (optional)</StableDisclosureSummary><div style={{ marginTop: 10, display: "grid", gap: 10 }}><label style={entryLabelStyle}>Starts<input type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} style={entryFieldStyle} /></label><label style={entryLabelStyle}>Ends<input type="datetime-local" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} style={entryFieldStyle} /></label></div></details><p style={{ margin: 0, ...brandHelperText() }}>The invitation creates no active authority. The officer must accept first.</p><StableButton kind="primary" fullWidth busy={busyId === "invite"} disabled={!clean(email) || Boolean(busyId)} onClick={invite} debugId="institution-officers.invite">Invite certificate officer</StableButton></section> : null}
    {!loading && !approvedClaim && !invitations.length ? <section style={{ ...brandPageCard(), display: "grid", gap: 10, textAlign: "center" }}><h2 style={{ margin: 0 }}>No institution authority is ready</h2><p style={{ margin: 0, ...brandHelperText() }}>First submit an institution representative claim. GSN must approve it before officers can be appointed.</p><StableButton kind="primary" fullWidth onClick={() => navigate(APP_ROUTES.INSTITUTION_CLAIM)} debugId="institution-officers.open-claim">Open institution claim</StableButton></section> : null}
    {!loading && approvedClaim && officers.length ? <details style={brandPageCard()}><StableDisclosureSummary debugId="institution-officers.current" stableHeight={48} style={{ fontWeight: 950 }}>Current and previous officers ({officers.length})</StableDisclosureSummary><div style={{ marginTop: 10, display: "grid", gap: 9 }}>{officers.map((item) => <div key={item.public_id} style={{ ...brandInnerCard("#F8FBFF"), display: "grid", gap: 8 }}><strong>{item.officer_display_name || item.officer_email || "Officer"}</strong><span style={brandHelperText()}>Status: {readableStatus(item.status)} - certificate verification only</span>{item.status === "active" ? <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}><StableButton kind="soft" disabled={Boolean(busyId)} onClick={() => void endAuthority(item, "suspend")} debugId={`institution-officers.suspend.${item.public_id}`}>Suspend</StableButton><StableButton kind="secondary" disabled={Boolean(busyId)} onClick={() => void endAuthority(item, "revoke")} debugId={`institution-officers.revoke.${item.public_id}`}>Revoke</StableButton></div> : item.status === "invited" ? <StableButton kind="secondary" fullWidth disabled={Boolean(busyId)} onClick={() => void endAuthority(item, "revoke")} debugId={`institution-officers.revoke.${item.public_id}`}>Cancel invitation</StableButton> : null}</div>)}</div></details> : null}
  </main>;
}
