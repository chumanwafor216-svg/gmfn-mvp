import React, { useEffect, useState } from "react";
import {
  getMyMemberCommerceProfile,
  getPublishedCommerceTaxonomy,
  updateMyMemberCommerceProfile,
  type MemberCommerceCapability,
  type MemberRecurringNeed,
} from "../lib/api";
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
  const [notice, setNotice] = useState("");
  const [taxonomy, setTaxonomy] = useState<Awaited<ReturnType<typeof getPublishedCommerceTaxonomy>>>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    Promise.all([getMyMemberCommerceProfile(), getPublishedCommerceTaxonomy().catch(() => null)])
      .then(([profile, publishedTaxonomy]) => {
        if (!alive) return;
        setTaxonomy(publishedTaxonomy);
        setCapabilities(profile.capabilities.map((item) => ({
          description: item.description,
          role_code: item.role_code,
          availability_status: item.availability_status,
          coverage_scope_type: item.coverage_scope_type,
          country_code: item.country_code || "",
          region_name: item.region_name || "",
          locality_name: item.locality_name || "",
          clan_id: item.clan_id,
          concept_public_id: item.concept_public_id || null,
        })));
        setNeeds(profile.recurring_needs.map((item) => ({
          title: item.title,
          description: item.description || "",
          category: item.category || "",
          area: item.area || "",
          cadence: item.cadence || "",
          seeking_suppliers: item.seeking_suppliers,
          clan_id: item.clan_id,
        })));
        setNotify(profile.demand_opportunity_alerts_enabled);
      })
      .catch(() => {
        if (alive) setNotice("Your member capability profile could not be loaded yet.");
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
  }

  function updateNeed(index: number, key: keyof NeedDraft, value: string | boolean | number | undefined) {
    setNeeds((current) => current.map((item, itemIndex) => (
      itemIndex === index ? { ...item, [key]: value } : item
    )));
  }

  async function save() {
    setSaving(true);
    setNotice("");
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
      setCapabilities(savedProfile.capabilities.map((item) => ({
        description: item.description,
        role_code: item.role_code,
        availability_status: item.availability_status,
        coverage_scope_type: item.coverage_scope_type,
        country_code: item.country_code || "",
        region_name: item.region_name || "",
        locality_name: item.locality_name || "",
        clan_id: item.clan_id,
        concept_public_id: item.concept_public_id || null,
      })));
      setNeeds(savedProfile.recurring_needs.map((item) => ({
        title: item.title,
        description: item.description || "",
        category: item.category || "",
        area: item.area || "",
        cadence: item.cadence || "",
        seeking_suppliers: item.seeking_suppliers,
        clan_id: item.clan_id,
      })));
      setNotify(Boolean(savedProfile.demand_opportunity_alerts_enabled));
      setNotice("Member capability profile saved.");
    } catch (error: any) {
      setNotice(String(error?.message || "The member capability profile could not be saved."));
    } finally {
      setSaving(false);
    }
  }

  const inputStyle: React.CSSProperties = {
    width: "100%",
    boxSizing: "border-box",
    border: "1px solid rgba(18,49,77,0.18)",
    borderRadius: 12,
    padding: "10px 12px",
    color: "#102A43",
    background: "#FFFFFF",
  };

  if (loading) return <div style={{ color: "#5D7185", fontSize: 13 }}>Loading your capability profile…</div>;

  return (
    <section style={{ display: "grid", gap: 14 }} data-member-commerce-profile="editor">
      <div>
        <strong style={{ color: "#102A43" }}>What can you offer?</strong>
        <div style={{ marginTop: 5, color: "#5D7185", fontSize: 13, lineHeight: 1.45 }}>
          Add more than one activity, even if you do not own a shop. These are member declarations, not proof of stock or qualification.
        </div>
      </div>
      {capabilities.map((item, index) => (
        <div key={`capability-${index}`} style={{ display: "grid", gap: 9, padding: 12, borderRadius: 14, background: "rgba(246,249,252,0.9)" }}>
          <input value={item.description} onChange={(event) => updateCapability(index, "description", event.target.value)} placeholder="Activity or service" aria-label={`Activity ${index + 1}`} style={inputStyle} />
          <div style={{ display: "grid", gridTemplateColumns: compact ? "1fr" : "repeat(2, minmax(0, 1fr))", gap: 9 }}>
            <select value={item.role_code} onChange={(event) => updateCapability(index, "role_code", event.target.value)} style={inputStyle} aria-label="Activity type">
              <option value="other">Other activity</option>
              <option value="professional_service">Professional service</option>
              <option value="repairs">Repairs</option>
              <option value="installs">Installation</option>
              <option value="delivers">Delivery</option>
              <option value="teaches_trains">Teaching or training</option>
              <option value="manufactures">Manufacturing</option>
              <option value="sells">Selling</option>
              <option value="rents">Renting</option>
            </select>
            <select value={item.availability_status} onChange={(event) => updateCapability(index, "availability_status", event.target.value)} style={inputStyle} aria-label="Availability">
              <option value="unspecified">Availability not set</option>
              <option value="available">Available</option>
              <option value="on_request">On request</option>
              <option value="unavailable">Unavailable</option>
            </select>
            <select
              value={item.concept_public_id || ""}
              onChange={(event) => updateCapability(index, "concept_public_id", event.target.value || undefined)}
              style={inputStyle}
              aria-label="Activity category"
              disabled={!taxonomy?.concepts?.length}
            >
              <option value="">Unclassified — retain description for review</option>
              {(taxonomy?.concepts || [])
                .filter((concept) => concept.lifecycle_status !== "retired")
                .sort((left, right) => (left.sort_order || 0) - (right.sort_order || 0) || left.canonical_label.localeCompare(right.canonical_label))
                .map((concept) => (
                  <option key={concept.public_id} value={concept.public_id}>
                    {concept.canonical_label}
                  </option>
                ))}
            </select>
          </div>
          <select value={item.coverage_scope_type} onChange={(event) => updateCapability(index, "coverage_scope_type", event.target.value)} style={inputStyle} aria-label="Service area scope">
            <option value="remote">Remote or anywhere</option>
            <option value="locality">Locality</option>
            <option value="region">Region</option>
            <option value="country">Country</option>
          </select>
          {item.coverage_scope_type !== "remote" ? (
            <div style={{ display: "grid", gridTemplateColumns: compact ? "1fr" : "repeat(3, minmax(0, 1fr))", gap: 9 }}>
              <input value={item.country_code || ""} onChange={(event) => updateCapability(index, "country_code", event.target.value)} placeholder="Country code" aria-label="Country code" style={inputStyle} />
              <input value={item.region_name || ""} onChange={(event) => updateCapability(index, "region_name", event.target.value)} placeholder="Region" aria-label="Region" style={inputStyle} />
              <input value={item.locality_name || ""} onChange={(event) => updateCapability(index, "locality_name", event.target.value)} placeholder="Locality" aria-label="Locality" style={inputStyle} />
            </div>
          ) : null}
          <SecondaryButton type="button" onClick={() => setCapabilities((current) => current.filter((_, itemIndex) => itemIndex !== index))} debugId={`member-commerce.remove-capability-${index}`}>
            Remove activity
          </SecondaryButton>
        </div>
      ))}
      <SecondaryButton type="button" onClick={() => setCapabilities((current) => [...current, { ...emptyCapability, clan_id: clanId }])} debugId="member-commerce.add-capability">
        Add another activity
      </SecondaryButton>

      <div style={{ borderTop: "1px solid rgba(18,49,77,0.12)", paddingTop: 14 }}>
        <strong style={{ color: "#102A43" }}>What do you regularly need?</strong>
        <div style={{ marginTop: 5, color: "#5D7185", fontSize: 13, lineHeight: 1.45 }}>
          Recurring needs stay separate from DemandBox. Confirm supplier search only when you want GSN to help you seek a supplier.
        </div>
      </div>
      {needs.map((item, index) => (
        <div key={`need-${index}`} style={{ display: "grid", gap: 9, padding: 12, borderRadius: 14, background: "rgba(246,249,252,0.9)" }}>
          <input value={item.title} onChange={(event) => updateNeed(index, "title", event.target.value)} placeholder="Recurring input or business need" aria-label={`Recurring need ${index + 1}`} style={inputStyle} />
          <input value={item.category || ""} onChange={(event) => updateNeed(index, "category", event.target.value)} placeholder="Category" aria-label="Need category" style={inputStyle} />
          <div style={{ display: "grid", gridTemplateColumns: compact ? "1fr" : "repeat(2, minmax(0, 1fr))", gap: 9 }}>
            <input value={item.area || ""} onChange={(event) => updateNeed(index, "area", event.target.value)} placeholder="Supplier area" aria-label="Supplier area" style={inputStyle} />
            <input value={item.cadence || ""} onChange={(event) => updateNeed(index, "cadence", event.target.value)} placeholder="How often?" aria-label="Need cadence" style={inputStyle} />
          </div>
          <label style={{ display: "flex", alignItems: "flex-start", gap: 9, color: "#304B63", fontSize: 13 }}>
            <input type="checkbox" checked={Boolean(item.seeking_suppliers)} onChange={(event) => updateNeed(index, "seeking_suppliers", event.target.checked)} />
            <span>Confirm that I want to seek suppliers for this need now.</span>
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
      <PrimaryButton type="button" onClick={() => void save()} busy={saving} busyLabel="Saving…" disabled={saving} debugId="member-commerce.save">
        Save member capability profile
      </PrimaryButton>
      {notice ? <div role="status" style={{ color: notice.includes("could not") ? "#A63D40" : "#1F6B4F", fontSize: 13 }}>{notice}</div> : null}
    </section>
  );
}

