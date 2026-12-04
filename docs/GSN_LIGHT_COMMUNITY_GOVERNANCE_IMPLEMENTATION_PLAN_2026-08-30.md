# GSN Light Community Governance Implementation Plan

Prepared for: next product/build session
Date prepared: 2026-08-30
Target work session: 2026-08-31 evening
Source discovery: Aberdeen Dads customer discovery workshop

---

## 1. Why This Work Matters

The Aberdeen Dads discovery showed that many valuable communities are not formal organisations.

They may have:

- no registered name;
- no constitution;
- no office;
- no formal member register;
- no paid staff;
- no desire to collect passports, BRP/eVisa documents, proof of address, or sensitive identity files;
- strong WhatsApp habit;
- real trust, attention, services, referrals, and economic value.

GSN must therefore support informal communities without forcing them into heavy Community Domain configuration.

Product principle:

```text
Community Domain remains the powerful governance engine.
Community Setup must become the simple guided front door.
```

---

## 2. Core Product Decision

Add a governance profile choice at community creation/configuration time.

The founder/admin should first answer:

```text
What kind of community do you want to create?
```

Then GSN recommends and applies a governance preset.

The user should not be forced to configure every Community Domain setting manually.

---

## 3. Governance Profiles To Add

### 3.1 Light Community

Best for:

- WhatsApp groups;
- informal support groups;
- migrant support groups;
- school old-boys/old-girls groups;
- alumni groups that are not formally registered;
- town or local social groups;
- informal member-service networks.

Example:

```text
Aberdeen Dads
```

Default behaviour:

- light member verification;
- creator/admin verification required;
- invite or referral allowed;
- admin approval required;
- rules acceptance required;
- no passport/BRP/eVisa required by default;
- no proof of address required by default;
- marketplace/service listings optional;
- community records optional;
- WhatsApp remains the live conversation channel.

### 3.2 Standard Community

Best for:

- local associations;
- more organised clubs;
- community support groups;
- groups with regular activities but limited formal registration.

Default behaviour:

- member approval required;
- rules required;
- admin roles enabled;
- records enabled;
- marketplace optional;
- full verification optional by role or feature.

### 3.3 Structured Organisation

Best for:

- NGOs;
- charities;
- churches;
- cultural associations;
- registered associations;
- cooperatives;
- organisations with officers and recurring activities.

Default behaviour:

- organisation purpose required;
- official admin roles required;
- rules/constitution or governance note required;
- records enabled;
- stronger admin verification;
- full member verification optional or required depending on activity.

### 3.4 Professional Or High-Trust Community

Best for:

- professional groups;
- welfare/contribution groups;
- savings/lending groups;
- guarantor groups;
- groups involving money, credentials, regulated advice, or higher member risk.

Default behaviour:

- stronger verification required;
- role-based checks;
- records required;
- admin decision logs required;
- compliance warnings enabled;
- marketplace/service claims may need approval.

Devil's advocate:

```text
Do not allow a money-handling or high-risk group to hide under Light Governance
just because it wants less paperwork.
```

---

## 4. Community Type Catalogue

Initial visible options should stay short.

Recommended first list:

- Informal / Social Community
- Local Support Community
- Migrant Community
- Alumni / School Community
- Marketplace Community
- Professional Community
- Registered Organisation
- Welfare / Contribution Community
- Other

For `Other`, ask:

```text
Describe your community in one sentence.
```

GSN may recommend the closest profile, but the founder/admin must confirm it.

---

## 5. Setup Wizard Flow

### Step 1: Community Type

Ask:

```text
What kind of community do you want to create?
```

The selected type should feed the preset recommendation.

### Step 2: Governance Weight

Ask:

```text
How structured should this community be?
```

Options:

- Light
- Standard
- High

Each option must include a plain note.

Example:

```text
Light: simple admin-approved community with low paperwork.
Standard: organised group with roles, records, rules, and member controls.
High: stronger verification and governance for money, credentials, or formal responsibility.
```

### Step 3: Recommended Preset

Show:

```text
GSN recommends: Light Informal Support Network
```

Example for Aberdeen Dads:

```text
Migrant Community + Light = Light Informal Support Network
```

### Step 4: Requirements Summary

Before saving, show what GSN will require.

For a light community:

- community name;
- short description;
- creator/admin verification;
- member name;
- member phone number;
- invite/referral or admin approval;
- rules acceptance;
- no passport required by default;
- no BRP/eVisa required by default;
- no proof of address required by default.

### Step 5: Limited Toggles

Only expose the few options still worth changing.

For light communities:

- allow public invite/share link;
- require admin approval after invite;
- enable member service listings;
- require admin approval for listings;
- enable Community Records;
- allow members to submit records;
- require admin approval for records;
- require full member verification.

Everything else should be under Advanced Settings.

### Step 6: Save And Configure

Saving applies the preset into the Community Domain/governance engine.

---

## 6. Preset Mapping

Recommended first mapping:

| Community Type | Governance Weight | Preset |
|---|---|---|
| Informal / Social Community | Light | `light_informal_social` |
| Local Support Community | Light | `light_local_support_network` |
| Migrant Community | Light | `light_migrant_support_network` |
| Alumni / School Community | Light | `light_alumni_group` |
| Marketplace Community | Standard | `standard_marketplace_network` |
| Professional Community | Standard | `standard_professional_network` |
| Registered Organisation | High | `structured_registered_organisation` |
| Welfare / Contribution Community | High | `high_trust_welfare_contribution` |

Aberdeen Dads should initially fit:

```text
Migrant Community + Light = light_migrant_support_network
```

Fallback:

```text
Informal / Social Community + Light = light_informal_social
```

---

## 7. Verification Modes

Add or expose verification modes as first-class governance settings.

### 7.1 Platform Creator Verification

Required for:

- community creators;
- lead admins;
- people creating or controlling a community under GSN.

Reason:

```text
GSN must know who is creating a community because that person can invite,
approve, publish, configure, and represent a group on the platform.
```

### 7.2 Light Member Verification

Best for:

- Aberdeen Dads-style groups;
- informal support groups;
- school groups;
- WhatsApp-born networks.

Requirements:

- name;
- phone number;
- invite/referral or admin approval;
- rules acceptance.

Documents not required by default:

- passport;
- BRP/eVisa;
- proof of address;
- immigration status evidence.

### 7.3 Full Member Verification

Best for:

- higher-risk communities;
- professional communities;
- money-handling groups;
- regulated or high-trust activity.

May require:

- ID document;
- address evidence;
- professional credential;
- role evidence;
- stronger admin review.

### 7.4 Role Verification

Best for:

- treasurers;
- verification admins;
- welfare officers;
- professional leads;
- people approving other members.

---

## 8. Community Records Feature

Avoid building many separate information systems.

Create or adapt one reusable feature:

```text
Community Records
```

Record types:

- Meeting Summary
- Pinned WhatsApp Record
- Admin Decision
- Verified Information
- Community Notice
- Member Opportunity
- Service Highlight
- Annual Impact Note

Light community rule:

```text
WhatsApp remains the live conversation space.
GSN stores only selected records manually submitted or approved by admins.
```

Aberdeen Dads pilot rule:

```text
Do not import every immigration discussion.
Only preserve selected pinned messages, meeting summaries, admin decisions,
service opportunities, and verified guidance that admins want to keep.
```

---

## 9. Marketplace And Promotion Governance

For light communities, marketplace value is likely more immediate than information storage.

Add or configure:

- member service listings;
- business adverts;
- product listings;
- community spotlight;
- demand/request box;
- admin approval for listings;
- listing expiry/review date;
- optional paid featured promotion later.

Aberdeen Dads default:

```text
Members may submit services/adverts.
Admins approve before publication.
Listings remain visible until updated, expired, or removed.
```

---

## 10. Admin Duty Roles

Light communities should not need heavy bureaucracy, but they still need clear duties.

Suggested roles:

- Lead Admin
- Membership Admin
- Records Admin
- Marketplace Admin
- Verification Admin
- Ordinary Member

Aberdeen Dads pilot:

- Greg/lead admins manage pilot approval;
- one or two admins handle record/verification duties;
- marketplace approvals can start with lead admin only.

---

## 11. Community Domain Simplification

Current issue:

```text
Community Domain is powerful but too large and heavy for ordinary setup.
```

Required product adjustment:

- keep Community Domain as the engine;
- add a guided preset layer above it;
- hide advanced governance controls during normal setup;
- show only the toggles relevant to the chosen preset;
- allow advanced admins to open the full configuration later.

User-facing principle:

```text
The founder answers simple questions.
GSN translates the answers into governance.
```

---

## 12. Upgrade Path

Communities must be able to grow.

Supported path:

```text
Light -> Standard -> Structured / High-Trust
```

Example:

```text
Aberdeen Dads begins as Light.
If the name is registered and formal officers are appointed, it can upgrade to Structured.
If it later handles welfare funds, lending, contributions, or regulated services, it must move toward High-Trust governance.
```

Downgrade warning:

```text
Downgrading should be controlled if the community already handles money,
verified records, sensitive documents, or high-trust member roles.
```

---

## 13. Aberdeen Dads Pilot Configuration

Recommended pilot setup:

| Area | Setting |
|---|---|
| Community type | Migrant Community or Informal / Social Community |
| Governance weight | Light |
| Preset | `light_migrant_support_network` |
| Member verification | Light |
| Creator/admin verification | Required |
| Member documents | Not required |
| Join path | WhatsApp shared link into GSN |
| Approval | Admin approval required |
| Rules | Required before active membership |
| Marketplace | Enabled |
| Listing approval | Admin approval required |
| Community Records | Enabled, admin-managed |
| Verified information | Selected records only, not daily chat import |
| Rollout | Greg/admins + selected members first |

---

## 14. Build Order For Tomorrow

### Slice 1: Codebase Mapping

Map existing files for:

- community creation flow;
- join/request membership flow;
- Community Domain setup;
- feature policy settings;
- verification settings;
- marketplace/shop settings;
- community notices/records equivalents.

Output:

```text
Exact files/routes/components to modify.
```

### Slice 2: Governance Profile Model

Add the minimum shared model/config for:

- community type;
- governance weight;
- preset key;
- verification mode;
- member approval policy;
- records policy;
- marketplace policy.

Prefer config/preset mapping over schema changes if the existing backend can safely hold the values.

### Slice 3: Setup Wizard UX

Add guided screens/sections:

- choose community type;
- choose governance weight;
- show recommended preset;
- show requirements summary;
- show limited toggles;
- save.

Acceptance:

```text
A light community founder should not see the full Community Domain engine during initial setup.
```

### Slice 4: Light Community Preset

Implement:

- `light_informal_social`;
- `light_local_support_network`;
- `light_migrant_support_network`;
- `light_alumni_group`.

Aberdeen Dads must work through one of these presets.

### Slice 5: Verification Settings

Expose:

- light member verification;
- full member verification;
- creator/admin verification;
- role verification.

For light communities, default full member verification off.

### Slice 6: Records Policy

Start with a light implementation using existing notice/memory structures if possible.

Do not create a heavy information repository unless mapping proves it is necessary.

Acceptance:

```text
Admins can preserve selected records without importing all WhatsApp conversation.
```

### Slice 7: Marketplace Policy

Ensure light communities can enable:

- member services;
- adverts/listings;
- admin approval;
- expiry/review.

Acceptance:

```text
Aberdeen Dads can use GSN for structured promotion without pinning every advert in WhatsApp.
```

### Slice 8: Tests, Audits, And Handoff

Run relevant backend/frontend checks.

Update:

- handoff notes;
- any screen registry/spec docs if new screens are added;
- pilot notes for Aberdeen Dads.

---

## 15. What Not To Build First

Do not start with:

- WhatsApp scraping;
- WhatsApp bot automation;
- importing every WhatsApp message;
- compulsory passport/BRP collection for light members;
- full 700-member rollout;
- complex paid advert marketplace before basic listing governance works;
- legal/immigration advice claims.

Truth boundary:

```text
GSN can preserve selected community value.
GSN should not become responsible for all daily WhatsApp conversation.
```

---

## 16. Tomorrow's First Question

When work resumes, do not reopen the whole product debate.

Start with:

```text
Which existing route currently owns community creation/setup, and where should
the governance-profile step be inserted with the least disruption?
```

Then map and implement from there.

