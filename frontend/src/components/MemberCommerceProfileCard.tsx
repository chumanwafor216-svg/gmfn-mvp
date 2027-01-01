import React, { useEffect, useMemo, useState } from "react";
import {
  getMyMemberCommerceProfile,
  getPublishedCommerceTaxonomy,
  updateMyMemberCommerceProfile,
  type MemberCommerceCapability,
  type MemberRecurringNeed,
} from "../lib/api";
import {
  REGIONAL_EVIDENCE_REQUIREMENTS,
  countryOptions,
} from "../lib/identityEvidenceRequirements";
import { emitWorkspaceDataChanged } from "../lib/workspaceEvents";
import { PrimaryButton, SecondaryButton } from "./StableButton";

type CapabilityDraft = Pick<
  MemberCommerceCapability,
  | "description"
  | "role_code"
  | "availability_status"
  | "coverage_scope_type"
  | "country_code"
  | "region_name"
  | "locality_name"
> & {
  clan_id?: number;
  concept_public_id?: string | null;
};

type NeedDraft = Pick<
  MemberRecurringNeed,
  "title" | "description" | "category" | "area" | "cadence" | "seeking_suppliers"
> & { clan_id?: number };

type SimpleChoice = "make" | "sell" | "service" | "other";
type FieldErrors = Record<string, string>;

const emptyCapability: CapabilityDraft = {
  description: "",
  role_code: "other",
  availability_status: "unspecified",
  coverage_scope_type: "remote",
  country_code: "",
  region_name: "",
  locality_name: "",
};

const emptyNeed: NeedDraft = {
  title: "",
  description: "",
  category: "",
  area: "",
  cadence: "",
  seeking_suppliers: false,
};

const SIMPLE_CHOICES: Array<{ value: SimpleChoice; label: string; roleCode: string }> = [
  { value: "make", label: "I make things", roleCode: "manufactures" },
  { value: "sell", label: "I sell things", roleCode: "sells" },
  { value: "service", label: "I provide services", roleCode: "professional_service" },
  { value: "other", label: "Other", roleCode: "other" },
];

const DETAIL_ROLE_LABELS: Record<string, string> = {
  other: "Other activity",
  professional_service: "Professional service",
  repairs: "Repairs",
  installs: "Installation",
  delivers: "Delivery",
  teaches_trains: "Teaching or training",
  manufactures: "Making or manufacturing",
  sells: "Selling",
  rents: "Renting",
};

const DETAIL_ROLE_OPTIONS = [
  "other",
  "professional_service",
  "repairs",
  "installs",
  "delivers",
  "teaches_trains",
  "manufactures",
  "sells",
  "rents",
];

function capabilityFromApi(item: MemberCommerceCapability): CapabilityDraft {
  return {
    description: item.description,
    role_code: item.role_code,
    availability_status: item.availability_status,
    coverage_scope_type: item.coverage_scope_type,
    country_code: item.country_code || "",
    region_name: item.region_name || "",
    locality_name: item.locality_name || "",
    clan_id: item.clan_id,
    concept_public_id: item.concept_public_id || null,
  };
}

function needFromApi(item: MemberRecurringNeed): NeedDraft {
  return {
    title: item.title,
    description: item.description || "",
    category: item.category || "",
    area: item.area || "",
    cadence: item.cadence || "",
    seeking_suppliers: item.seeking_suppliers,
    clan_id: item.clan_id,
  };
}

function simpleChoiceForRole(roleCode: string): SimpleChoice {
  if (roleCode === "manufactures") return "make";
  if (roleCode === "sells" || roleCode === "rents") return "sell";
  if (roleCode === "other") return "other";
  return "service";
}

function categoryKindsForRole(roleCode: string): Set<string> {
  if (roleCode === "manufactures" || roleCode === "sells" || roleCode === "rents") {
    return new Set(["product", "hybrid"]);
  }
  if (roleCode === "other") return new Set(["product", "service", "hybrid"]);
  return new Set(["service", "hybrid"]);
}

function friendlyFieldName(field: string): string {
  const names: Record<string, string> = {
    description: "What you do",
    role_code: "What you do",
    availability_status: "Availability",
    coverage_scope_type: "Where you work",
    country_code: "Country",
    region_name: "Region",
    locality_name: "Town or area",
    clan_id: "Community",
    title: "Recurring need",
  };
  return names[field] || "This field";
}

function friendlySaveError(error: unknown): { message: string; fieldErrors: FieldErrors } {
  const raw = String((error as { message?: unknown })?.message || "");
  const fieldErrors: FieldErrors = {};
  const matches = [...raw.matchAll(/(?:body\.)?capabilities\.(\d+)\.([a-z_]+)/g)];
  matches.forEach((match) => {
    const key = `capabilities.${match[1]}.${match[2]}`;
    fieldErrors[key] = `${friendlyFieldName(match[2])} needs your attention.`;
  });
  const needMatches = [...raw.matchAll(/(?:body\.)?recurring_needs\.(\d+)\.([a-z_]+)/g)];
  needMatches.forEach((match) => {
    const key = `recurring_needs.${match[1]}.${match[2]}`;
    fieldErrors[key] = `${friendlyFieldName(match[2])} needs your attention.`;
  });
  if (/choose a community|active member of this community/i.test(raw)) {
    return {
      message: "Choose the community for each activity, then try again.",
      fieldErrors,
    };
  }
  if (/country|coverage|locality|region/i.test(raw) && !Object.keys(fieldErrors).length) {
    fieldErrors["profile.location"] = "Check the country, region and town you entered.";
  }
  return {
    message: Object.keys(fieldErrors).length
      ? "Please check the highlighted field and try again."
      : "We could not save this yet. Please check your entries and try again.",
    fieldErrors,
  };
}

type Props = {
  clanId?: number;
  compact?: boolean;
};

export default function MemberCommerceProfileCard({ clanId, compact = false }: Props) {
  const [capabilities, setCapabilities] = useState<CapabilityDraft[]>([]);
  const [needs, setNeeds] = useState<NeedDraft[]>([]);
  const [notify, setNotify] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [needsExpanded, setNeedsExpanded] = useState(false);
  const [notice, setNotice] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [countryInputs, setCountryInputs] = useState<Record<number, string>>({});
  const [taxonomy, setTaxonomy] = useState<Awaited<ReturnType<typeof getPublishedCommerceTaxonomy>>>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    Promise.all([getMyMemberCommerceProfile(), getPublishedCommerceTaxonomy().catch(() => null)])
      .then(([profile, publishedTaxonomy]) => {
        if (!alive) return;
        const nextCapabilities = profile.capabilities.map(capabilityFromApi);
        setTaxonomy(publishedTaxonomy);
        setCapabilities(nextCapabilities);
        setNeeds(profile.recurring_needs.map(needFromApi));
        setNotify(profile.demand_opportunity_alerts_enabled);
        setCountryInputs(Object.fromEntries(nextCapabilities.map((item, index) => [index, countryNameForCode(item.country_code)])));
      })
      .catch(() => {
        if (alive) setNotice("Your saved profile could not be loaded yet.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  function updateCapability(index: number, key: keyof CapabilityDraft, value: string | number | undefined) {
    setCapabilities((current) => current.map((item, itemIndex) => (
      itemIndex === index ? { ...item, [key]: value } : item
    )));
    setFieldErrors((current) => {
      const next = { ...current };
      delete next[`capabilities.${index}.${String(key)}`];
      delete next["profile.location"];
      return next;
    });
  }

  function updateNeed(index: number, key: keyof NeedDraft, value: string | boolean | number | undefined) {
    setNeeds((current) => current.map((item, itemIndex) => (
      itemIndex === index ? { ...item, [key]: value } : item
    )));
    setFieldErrors((current) => {
      const next = { ...current };
      delete next[`recurring_needs.${index}.${String(key)}`];
      return next;
    });
  }

  function openEditor() {
    setExpanded(true);
    setNotice("");
    setFieldErrors({});
    if (!capabilities.length) {
      setCapabilities([{ ...emptyCapability, clan_id: clanId }]);
      setCountryInputs({ 0: "" });
    }
  }

  function addCapability() {
    setCapabilities((current) => [...current, { ...emptyCapability, clan_id: clanId }]);
    setCountryInputs((current) => ({ ...current, [capabilities.length]: "" }));
  }

  function removeCapability(index: number) {
    setCapabilities((current) => current.filter((_, itemIndex) => itemIndex !== index));
    setCountryInputs((current) => {
      const next: Record<number, string> = {};
      Object.entries(current).forEach(([key, value]) => {
        const itemIndex = Number(key);
        if (itemIndex < index) next[itemIndex] = value;
        if (itemIndex > index) next[itemIndex - 1] = value;
      });
      return next;
    });
  }

  function selectSimpleChoice(index: number, choice: SimpleChoice) {
    const selected = SIMPLE_CHOICES.find((item) => item.value === choice);
    if (selected) updateCapability(index, "role_code", selected.roleCode);
  }

  function changeCountry(index: number, value: string) {
    setCountryInputs((current) => ({ ...current, [index]: value }));
    const selected = REGIONAL_EVIDENCE_REQUIREMENTS.find(
      (item) => item.country.toLowerCase() === value.trim().toLowerCase()
    );
    updateCapability(index, "country_code", selected?.code || (value.trim() ? "" : ""));
  }

  async function save() {
    setSaving(true);
    setNotice("");
    setFieldErrors({});
    try {
      const savedProfile = await updateMyMemberCommerceProfile({
        capabilities: capabilities
          .filter((item) => item.description.trim())
          .map((item) => ({ ...item, clan_id: item.clan_id || clanId })),
        recurring_needs: needs
          .filter((item) => item.title.trim())
          .map((item) => ({ ...item, clan_id: item.clan_id || clanId })),
        demand_opportunity_alerts_enabled: notify,
      });
      const nextCapabilities = savedProfile.capabilities.map(capabilityFromApi);
      setCapabilities(nextCapabilities);
      setNeeds(savedProfile.recurring_needs.map(needFromApi));
      setNotify(Boolean(savedProfile.demand_opportunity_alerts_enabled));
      setCountryInputs(Object.fromEntries(nextCapabilities.map((item, index) => [index, countryNameForCode(item.country_code)])));
      setNotice("Saved. Your profile is ready for your community.");
      setExpanded(false);
      setNeedsExpanded(false);
      emitWorkspaceDataChanged({ kind: "member-commerce-profile.saved" });
    } catch (error) {
      const result = friendlySaveError(error);
      setNotice(result.message);
      setFieldErrors(result.fieldErrors);
    } finally {
      setSaving(false);
    }
  }

  const hasSavedProfile = capabilities.some((item) => item.description.trim());
  const summary = capabilities
    .filter((item) => item.description.trim())
    .map((item) => item.description.trim())
    .slice(0, 3);
  const extraSummaryCount = Math.max(0, capabilities.filter((item) => item.description.trim()).length - summary.length);

  const inputStyle: React.CSSProperties = {
    width: "100%",
    boxSizing: "border-box",
    border: "1px solid rgba(18,49,77,0.18)",
    borderRadius: 12,
    padding: "10px 12px",
    color: "#102A43",
    background: "#FFFFFF",
    minHeight: 42,
  };

  const labelStyle: React.CSSProperties = {
    display: "grid",
    gap: 5,
    color: "#304B63",
    fontSize: 13,
    lineHeight: 1.35,
  };

  const categoryOptions = useMemo(() => (item: CapabilityDraft) => {
    const allowedKinds = categoryKindsForRole(item.role_code);
    const activeConcepts = (taxonomy?.concepts || [])
      .filter((concept) => concept.lifecycle_status !== "retired")
      .filter((concept) => !concept.concept_kind || allowedKinds.has(concept.concept_kind));
    const selected = (taxonomy?.concepts || []).find((concept) => concept.public_id === item.concept_public_id);
    const combined = selected && !activeConcepts.some((concept) => concept.public_id === selected.public_id)
      ? [selected, ...activeConcepts]
      : activeConcepts;
    return combined.sort((left, right) => (left.sort_order || 0) - (right.sort_order || 0) || left.canonical_label.localeCompare(right.canonical_label));
  }, [taxonomy]);

  if (loading) return <div style={{ color: "#5D7185", fontSize: 13 }}>Loading your saved profile…</div>;

  if (!expanded) {
    return (
      <section style={{ display: "grid", gap: 10 }} data-member-commerce-profile="compact">
        <div style={{ color: "#304B63", fontSize: 13, lineHeight: 1.45 }}>
          {hasSavedProfile
            ? <>{summary.join(" · ")}{extraSummaryCount ? ` · +${extraSummaryCount} more` : ""}</>
            : "Tell your community what you make, sell or provide."}
        </div>
        {hasSavedProfile ? (
          <div style={{ color: "#617085", fontSize: 12 }}>
            {capabilities.find((item) => item.availability_status === "available") ? "Available to connect" : "You choose when to be contacted"}
          </div>
        ) : null}
        <SecondaryButton type="button" onClick={openEditor} debugId="member-commerce.open-editor">
          {hasSavedProfile ? "Edit" : "Add what you do"}
        </SecondaryButton>
        {notice ? <div role="status" style={{ color: notice.includes("could not") ? "#A63D40" : "#1F6B4F", fontSize: 13 }}>{notice}</div> : null}
      </section>
    );
  }

  return (
    <section style={{ display: "grid", gap: 14 }} data-member-commerce-profile="editor">
      <div>
        <strong style={{ color: "#102A43" }}>What do you do?</strong>
        <div style={{ marginTop: 5, color: "#5D7185", fontSize: 13, lineHeight: 1.45 }}>
          Add one or more activities. You do not need to own a shop.
        </div>
      </div>

      {capabilities.map((item, index) => {
        const simpleChoice = simpleChoiceForRole(item.role_code);
        const countryValue = countryInputs[index] ?? countryNameForCode(item.country_code);
        return (
          <div key={`capability-${index}`} style={{ display: "grid", gap: 11, padding: 12, borderRadius: 14, background: "rgba(246,249,252,0.9)" }}>
            <div style={{ display: "grid", gap: 8 }}>
              <span style={{ color: "#304B63", fontSize: 13, fontWeight: 800 }}>What do you do?</span>
              <div style={{ display: "grid", gridTemplateColumns: compact ? "1fr 1fr" : "repeat(4, minmax(0, 1fr))", gap: 7 }}>
                {SIMPLE_CHOICES.map((choice) => (
                  <button
                    key={choice.value}
                    type="button"
                    onClick={() => selectSimpleChoice(index, choice.value)}
                    aria-pressed={simpleChoice === choice.value}
                    data-debug-id={`member-commerce.simple-choice-${index}-${choice.value}`}
                    style={{
                      minHeight: 42,
                      borderRadius: 11,
                      border: simpleChoice === choice.value ? "2px solid #0D5FA8" : "1px solid rgba(18,49,77,0.16)",
                      background: simpleChoice === choice.value ? "#EAF3FF" : "#FFFFFF",
                      color: "#102A43",
                      fontWeight: 750,
                      padding: "8px 7px",
                      cursor: "pointer",
                    }}
                  >
                    {choice.label}
                  </button>
                ))}
              </div>
            </div>
            <label style={labelStyle}>
              <span>Describe it in your own words</span>
              <input value={item.description} onChange={(event) => updateCapability(index, "description", event.target.value)} placeholder="For example, I make wardrobes" aria-label={`What you do, activity ${index + 1}`} style={inputStyle} />
              {fieldErrors[`capabilities.${index}.description`] ? <span style={{ color: "#A63D40" }}>{fieldErrors[`capabilities.${index}.description`]}</span> : null}
            </label>
            <label style={labelStyle}>
              <span>Specific type (optional)</span>
              <select value={item.role_code} onChange={(event) => updateCapability(index, "role_code", event.target.value)} style={inputStyle} aria-label={`Specific type, activity ${index + 1}`}>
                {DETAIL_ROLE_OPTIONS.map((roleCode) => <option key={roleCode} value={roleCode}>{DETAIL_ROLE_LABELS[roleCode]}</option>)}
              </select>
            </label>
            <label style={labelStyle}>
              <span>Approved business category (optional)</span>
              <select
                value={item.concept_public_id || ""}
                onChange={(event) => updateCapability(index, "concept_public_id", event.target.value || undefined)}
                style={inputStyle}
                aria-label={`Business category, activity ${index + 1}`}
                disabled={!taxonomy?.concepts?.length}
              >
                <option value="">No suitable category — keep my description for review</option>
                {categoryOptions(item).map((concept) => (
                  <option key={concept.public_id} value={concept.public_id}>{concept.canonical_label}</option>
                ))}
              </select>
            </label>
            <label style={labelStyle}>
              <span>Where do you work?</span>
              <select value={item.coverage_scope_type} onChange={(event) => updateCapability(index, "coverage_scope_type", event.target.value)} style={inputStyle} aria-label={`Where you work, activity ${index + 1}`}>
                <option value="remote">Anywhere or online</option>
                <option value="locality">Town or area</option>
                <option value="region">Region</option>
                <option value="country">Country</option>
              </select>
            </label>
            {item.coverage_scope_type !== "remote" ? (
              <div style={{ display: "grid", gridTemplateColumns: compact ? "1fr" : "repeat(3, minmax(0, 1fr))", gap: 9 }}>
                <label style={labelStyle}>
                  <span>Country</span>
                  <input
                    list="member-commerce-country-list"
                    value={countryValue}
                    onChange={(event) => changeCountry(index, event.target.value)}
                    placeholder="Start typing a country"
                    aria-label={`Country, activity ${index + 1}`}
                    style={inputStyle}
                  />
                </label>
                <label style={labelStyle}>
                  <span>Region</span>
                  <input value={item.region_name || ""} onChange={(event) => updateCapability(index, "region_name", event.target.value)} placeholder="Region" aria-label={`Region, activity ${index + 1}`} style={inputStyle} />
                </label>
                <label style={labelStyle}>
                  <span>Town or area</span>
                  <input value={item.locality_name || ""} onChange={(event) => updateCapability(index, "locality_name", event.target.value)} placeholder="Town or area" aria-label={`Town or area, activity ${index + 1}`} style={inputStyle} />
                </label>
                {fieldErrors[`capabilities.${index}.country_code`] || fieldErrors["profile.location"] ? (
                  <span style={{ color: "#A63D40", gridColumn: "1 / -1" }}>{fieldErrors[`capabilities.${index}.country_code`] || fieldErrors["profile.location"]}</span>
                ) : null}
              </div>
            ) : null}
            <label style={labelStyle}>
              <span>Are you available?</span>
              <select value={item.availability_status} onChange={(event) => updateCapability(index, "availability_status", event.target.value)} style={inputStyle} aria-label={`Availability, activity ${index + 1}`}>
                <option value="unspecified">Choose later</option>
                <option value="available">Available</option>
                <option value="on_request">Available on request</option>
                <option value="unavailable">Not available now</option>
              </select>
            </label>
            <SecondaryButton type="button" onClick={() => removeCapability(index)} debugId={`member-commerce.remove-capability-${index}`}>
              Remove activity
            </SecondaryButton>
          </div>
        );
      })}

      <SecondaryButton type="button" onClick={addCapability} debugId="member-commerce.add-capability">
        + Add another activity
      </SecondaryButton>

      <div style={{ borderTop: "1px solid rgba(18,49,77,0.12)", paddingTop: 12 }}>
        <button type="button" onClick={() => setNeedsExpanded((current) => !current)} aria-expanded={needsExpanded} data-debug-id="member-commerce.recurring-needs-toggle" style={{ border: 0, background: "transparent", padding: 0, color: "#102A43", fontWeight: 850, cursor: "pointer" }}>
          {needsExpanded ? "Hide recurring needs" : "Add recurring needs (optional)"}
        </button>
        {needsExpanded ? (
          <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
            <div style={{ color: "#5D7185", fontSize: 13, lineHeight: 1.45 }}>
              Keep this separate from what you do. GSN will only look for suppliers when you give clear consent.
            </div>
            {needs.map((item, index) => (
              <div key={`need-${index}`} style={{ display: "grid", gap: 9, padding: 12, borderRadius: 14, background: "rgba(246,249,252,0.9)" }}>
                <label style={labelStyle}><span>What do you regularly need?</span><input value={item.title} onChange={(event) => updateNeed(index, "title", event.target.value)} placeholder="For example, timber" aria-label={`Recurring need ${index + 1}`} style={inputStyle} /></label>
                <label style={labelStyle}><span>Category</span><input value={item.category || ""} onChange={(event) => updateNeed(index, "category", event.target.value)} placeholder="Category" aria-label="Need category" style={inputStyle} /></label>
                <div style={{ display: "grid", gridTemplateColumns: compact ? "1fr" : "repeat(2, minmax(0, 1fr))", gap: 9 }}>
                  <label style={labelStyle}><span>Supplier area</span><input value={item.area || ""} onChange={(event) => updateNeed(index, "area", event.target.value)} placeholder="Area" aria-label="Supplier area" style={inputStyle} /></label>
                  <label style={labelStyle}><span>How often?</span><input value={item.cadence || ""} onChange={(event) => updateNeed(index, "cadence", event.target.value)} placeholder="How often?" aria-label="Need cadence" style={inputStyle} /></label>
                </div>
                <label style={{ display: "flex", alignItems: "flex-start", gap: 9, color: "#304B63", fontSize: 13 }}>
                  <input type="checkbox" checked={Boolean(item.seeking_suppliers)} onChange={(event) => updateNeed(index, "seeking_suppliers", event.target.checked)} />
                  <span>I consent to GSN looking for suppliers for this need.</span>
                </label>
                <SecondaryButton type="button" onClick={() => setNeeds((current) => current.filter((_, itemIndex) => itemIndex !== index))} debugId={`member-commerce.remove-need-${index}`}>
                  Remove recurring need
                </SecondaryButton>
              </div>
            ))}
            <SecondaryButton type="button" onClick={() => setNeeds((current) => [...current, { ...emptyNeed, clan_id: clanId }])} debugId="member-commerce.add-recurring-need">
              Add recurring need
            </SecondaryButton>
            <label style={{ display: "flex", alignItems: "flex-start", gap: 9, color: "#304B63", fontSize: 13 }}>
              <input type="checkbox" checked={notify} onChange={(event) => setNotify(event.target.checked)} />
              <span><strong>Notify me when someone needs what I offer.</strong><span style={{ display: "block", marginTop: 3, color: "#5D7185" }}>This consent is separate from being available to work.</span></span>
            </label>
          </div>
        ) : null}
      </div>

      <datalist id="member-commerce-country-list">
        {countryOptions().filter((country) => country !== "Other").map((country) => <option key={country} value={country} />)}
      </datalist>
      <div style={{ display: "grid", gap: 8 }}>
        <PrimaryButton type="button" onClick={() => void save()} busy={saving} busyLabel="Saving…" disabled={saving} debugId="member-commerce.save">
          Save
        </PrimaryButton>
        <SecondaryButton type="button" onClick={() => setExpanded(false)} disabled={saving} debugId="member-commerce.cancel">
          Cancel
        </SecondaryButton>
      </div>
      {notice ? <div role="status" style={{ color: notice.includes("could not") || notice.includes("check") ? "#A63D40" : "#1F6B4F", fontSize: 13 }}>{notice}</div> : null}
    </section>
  );
}

function countryNameForCode(code: string | null | undefined): string {
  const normalized = String(code || "").trim().toUpperCase();
  return REGIONAL_EVIDENCE_REQUIREMENTS.find((item) => item.code === normalized)?.country || normalized;
}
