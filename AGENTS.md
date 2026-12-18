# AGENTS.md

## Repository boundary
Work only in this `gmfn_mvp` repository for GMFN / GSN tasks.
Do not switch to, inspect, or edit any `present-mvp` workspace unless the product owner explicitly changes this instruction.

## Read before doing any work
Before changing code, read these files in this order:
1. `README.md`
2. `docs/PROJECT_PROTOCOL.md`
3. `docs/FREEZE_POLICY.md`
4. `docs/HANDOFF_NOTES.md`
5. for UX work, also read `docs/DESIGN_SYSTEM.md`, `docs/SCREEN_REGISTRY.md`, `docs/SCREEN_SPECS.md`, `docs/UX_ACCEPTANCE_CHECKLIST.md`, and `docs/APP_WIDE_AUDIT_PROTOCOL.md`
6. backend and frontend files directly related to the requested route or screen

Do not start coding from assumptions. Inspect the code first.
## Mandatory repository-wide pre-task protocol
This protocol is a mandatory precondition for every GSN engineering task,
including new functionality, bug fixes, UI/UX improvements, architecture,
integrations, refactoring, configuration, testing, audit corrections,
deployment investigations, resumed sessions, and delegated work.

**Before undertaking any GSN engineering task, regardless of its nature, the
agent must first investigate the existing architecture, relevant
implementations, development history, applicable standards and production
behaviour. Existing capabilities must be discovered, verified, preserved and
reused wherever technically appropriate before proposing or implementing
changes.** The investigation must be proportionate to the task, but it must
never be omitted.

Before proposing or modifying code, make a concise preflight declaration:
1. Existing functionality discovered.
2. Current operational and deployment status.
3. Infrastructure to be reused.
4. Changes genuinely required.
5. Existing functionality at risk.
6. Verification and regression plan.

Read the applicable repository and nested instructions, understand route and
engine ownership, search equivalent components/services/APIs/utilities/schemas/
workflows, examine relevant history, and identify disconnected, duplicated,
dormant, incomplete, or conflicting implementations. Determine whether reuse,
repair, configuration, or extension is sufficient before proposing new
infrastructure.

Do not build parallel engines, duplicate known capabilities, assume repository
code is live, silently replace established journeys, dismiss failed audits
without investigation, or claim completion solely from a build, deployment, or
focused audit. Any new infrastructure requires an explicit reuse assessment
showing why existing infrastructure cannot satisfy the need.

Run node tools/preflight-repository-engineering.mjs when available. The check
verifies objective instruction and documentation contracts; it cannot prove
architectural reuse, production correctness, functional correctness, or
physical-device acceptance.
## CRDAP 2.0-R1 decision assurance boundary
This repository follows the authoritative CRDAP 2.0-R1 constitution in the
global Codex instructions, dated 11 December 2026. Protocol 16 is the existing
GSN-specific implementation of that constitution; it is not a competing
protocol. Apply the existing Protocol 16 CRDAP extension proportionately:
routine, reversible work may proceed efficiently after the normal investigation;
material architectural, financial, security, privacy, commercial, governance,
shared-contract, production, deployment, or hard-to-reverse changes require
explicit founder approval or a documented delegated authority before
implementation. When authority is unclear, pause and disclose the uncertainty.
See Protocol 16 section 2.2 for the consequential-task declaration and evidence
stages. For consequential work, preserve the distinction between implementation,
deployment, operational acceptance, and actual outcome achievement; record the
expected outcome, material resource commitments, review conditions, and actual
results where relevant. Consider independent user validation, recurring failure
patterns, founder dependency, accessibility, privacy, and long-term institutional
resilience without collecting sensitive personal information in repository
instructions. This cross-reference does not replace the repository's existing
architectural, security, freeze, testing, or deployment safeguards.
---

## UX implementation rule
Do not invent new UX structure. Implement the approved screen specs and reference mockups.

This project is being designed manually first. Codex is responsible for clean implementation, not product redesign.

Before implementing any screen, check `docs/reference-mockups/`.
If a matching mockup exists, copy its structure and mood.
Do not redesign it unless the product owner explicitly asks.

Use plan mode before coding substantial UX screens. First propose:
1. components needed
2. layout structure
3. style tokens needed
4. files to edit
5. acceptance checklist

Wait for approval when the UX decision is not already locked.

---

## Product identity
This repository refers to the same product using two names: **GMFM** and **GMFN**.
Until the product owner standardizes the final spelling, treat **GMFM** and **GMFN** as the same system and the same business domain.
Do not create separate concepts, services, routes, or data models based only on the naming difference.

Surface-brand rule:
- **GMFN** = the wider corporation / owner context (`Global Mutual Funds Network`)
- **GSN** = the current user-facing product brand (`Global Support Network`)
- Default all user-visible frontend copy, labels, headers, helper text, and branded UX surfaces to **GSN** unless the product owner explicitly says otherwise.
- Do not rename internal technical contracts, ids, or backend models just for branding unless the task explicitly requires it.

The app should feel:
- premium
- calm
- trusted
- simple
- secure
- spacious
- guided
- not busy

Current owner-frozen UI area:
- The `/app/dashboard` **Market Wisdom** presentation and interaction model is frozen unless the product owner explicitly asks to change it. Do not restyle, restructure, or "improve" that section on your own.

---

## Visual language
Use:
- deep navy background
- gold accents
- white / off-white cards
- large rounded corners
- generous spacing
- strong hierarchy
- minimal exposed content
- one primary action per screen

Avoid:
- clutter
- long exposed sections
- too many buttons at once
- dashboard dumping
- tiny crowded text
- exposing every block at once
- bottom navigation before login

Every screen should follow this structure:
1. Header
2. Hero / identity block
3. One primary action area
4. Compact secondary sections
5. Deeper details only after tap/open

If a page has more than 3 major content sections, collapse secondary sections into cards or rows.
Never expose everything on one surface.

---

## Authentication navigation rule
Before authentication, do not show bottom navigation.

Pre-auth screens include:
- CoverPage
- WelcomeGuidePage
- AuthGatewayPage
- SignInPage
- SignUpChoicePage
- StartCommunityPage
- JoinRequestMembershipPage

After authentication, bottom navigation may appear.

Main authenticated tabs:
- Dashboard
- Community
- Marketplace
- Shop
- Profile

---

## Screen responsibility rules
Dashboard is a command centre, not a content dump.
Use:
- Identity / Trust hero card
- Quick actions
- Spotlight live preview if active
- What Matters Now
- Compact accordion sections

Spotlight should not be fully collapsed when live.
Show one compact live billboard card.
If no active spotlight exists, collapse to a slim placeholder.

Community Home must show:
- Community identity hero
- What do you want to do next?
- Your Communities preview
- Compact rows for Owner Actions, Owner Shop Control, Grow Trusted Circle, Owner Spotlight Status

Do not expose all owner tools on Community Home.

Owner Shop Control is its own page.
It should show:
- Status summary
- Primary actions
- Tool grid
- Secondary cards

---

## Entry flow
The intended entry flow is:

CoverPage -> WelcomeGuidePage -> AuthGatewayPage -> Existing Member Sign In OR New Member Sign Up -> Create Community OR Join Request Membership -> Return to Existing Member Sign In after completion.

There are two new member paths:
1. Create Community - for starters/founders of a new community
2. Join Request Membership - for people joining an existing community by invite or approval

After either process is completed, the user returns to Existing Member Sign In.

---

## UX implementation constraints
- Use reusable components.
- Do not hardcode repeated styles in every screen.
- Use design tokens for color, spacing, radius, and typography.
- Keep screens readable on mobile.
- Use compact cards.
- Use clear empty states.
- Add comments only where helpful.
- Do not create unnamed screens. Every new screen must be added to `docs/SCREEN_REGISTRY.md` first.

Forbidden:
- fake app icon behavior
- fake notifications
- user-to-user payments
- adult-content feed
- exact public location
- cross-silo discovery
- cluttered dashboard sections
- bottom nav before login
- unrelated backend logic while working on UX

Done means:
- the screen matches the approved screen spec
- it uses design tokens
- it uses reusable components
- it is not visually crowded
- it has no bottom nav before login
- the main action is obvious
- secondary content is collapsed or grouped

---

## What this product is
GMFM/GMFN is a community-first platform with these core domains:

- inflow / onboarding / entry funnel
- community creation and community joining
- invite-based access and existing-community entry
- community home
- marketplace
- borrowing
- personal/member dashboard
- community/admin dashboard

The backend is the source of truth for business rules, permissions, and data integrity.
The frontend must represent those rules clearly and consistently.

---

## Source of truth for product behavior
The **original phone behavior** is the current reference for product intent.
If desktop/web behavior differs from the original phone behavior, assume desktop/web should move toward parity unless the project documentation explicitly says otherwise.

UI may differ by screen size.
Business logic, route purpose, state transitions, permissions, and expected outcomes should remain aligned.

---

## Non-negotiable working rules
1. Prefer minimal, reversible changes over broad rewrites.
2. Preserve existing route contracts unless the task explicitly requires changing them.
3. Do not silently merge distinct flows just because they look similar.
4. `create invite` and `join existing community` are distinct flows and must remain distinct unless project documentation explicitly changes that.
5. Respect frozen files and frozen areas.
6. Do not alter auth, permissions, schemas, environment config, or other critical infrastructure unless the task clearly requires it.
7. Do not delete code only because it seems unused until you confirm all references.
8. When uncertain, inspect backend + frontend implementations before asking questions.
9. For low-risk work in non-frozen files, proceed autonomously and then report exactly what changed.
10. After changes, explain impact by route, screen, and shared logic.
11. Default user-visible guidance, helper text, explanation layers, and layman-language translations to shared/system-level frontend logic where possible. Do not leave this kind of interpretation trapped in one page unless the product owner explicitly asks for a page-local exception and that exception is clearly recorded.
12. When a helper block, notification surface, or decision card points a user toward another screen, it should first explain in simple language what is wrong, why it matters, and the first thing to do. Do not make users open another page just to decode the problem unless the product owner explicitly accepts that behavior.

---

## Expected workflow for every task
For every coding task:
1. Read the relevant project docs.
2. Map the affected backend route(s), frontend page(s), components, shared types, and API calls.
3. Identify any desktop-vs-phone parity risk.
4. Confirm whether any frozen files are involved.
5. Make the smallest safe change.
6. Run relevant tests, checks, or build commands if available.
7. Report:
   - files changed
   - routes/screens affected
   - behavior changed
   - remaining risks or unknowns
8. Update `docs/HANDOFF_NOTES.md` after substantial work so the next session can resume without depending on chat history.
9. During active pilot testing, commit successful jobs locally, but do not push, promote, or deploy each job independently. Accumulate a coherent batch of completed jobs, run the relevant checks against the combined batch, and publish only when the product owner says that batch is ready. If the worktree contains unrelated changes, stage only the files that belong to the approved batch and report the pushed branch/commit.
10. Active pilot deploy protocol:
   - deploy only a validated batch after explicit product-owner approval; a production outage or urgent security repair is the only default exception;
   - push the working branch and promote the same verified batch commit to `main`;
   - treat `main` as the Render deployment branch;
   - manually dispatch `Trigger Render Deploy` once for that exact commit; a `main` push alone must not trigger Render;
   - reuse an active or live deployment for the same commit and never invoke both the frontend deploy hook and Render API path in one workflow run;
   - verify the single `Trigger Render Deploy` GitHub Actions run and its exact commit SHA;
   - if GitHub does not have `RENDER_FRONTEND_DEPLOY_HOOK_URL` or `RENDER_API_KEY`, trigger the frontend Render deploy hook out-of-band when the product owner provides it and report the Render deploy id;
   - never commit Render deploy hook URLs, API keys, or other deployment secrets into the repository;
   - do not claim Render deployed unless the GitHub workflow accepted a deploy hook/API request, Render auto-deploy is confirmed, or Render returned a deploy id.

---

## Delivery ownership and completion (founder-approved, 18 December 2026)
This is an operational clarification of the existing repository workflow, CRDAP,
Protocol 16, and freeze policy, not a replacement for their safeguards.

- **One assignment, one accountable delivery cycle:** investigate (reuse first),
  implement and test the connected customer journey, deploy the approved
  validated batch, and obtain operational/physical acceptance. Do not treat
  source code, passing tests, or deployment alone as completion.
- **Use existing evidence:** carry forward verified decisions, migrations, tests,
  configuration and architecture findings. Reinvestigate only where a changed
  baseline, contradictory evidence, failed relevant check, or genuine unknown
  warrants it. Keep the mandatory preflight proportionate; do not commission
  repeated broad audits or create parallel engines to fix disconnected surfaces.
- **Own routine corrections:** within the approved scope, resolve reversible
  implementation, integration, fixture, test and release-preparation defects
  autonomously. Preserve unrelated dirty work and existing approved behaviours.
  A passing component test never substitutes for a realistic owner/visitor
  journey. Do not weaken tests, permission checks, storage protection, or
  financial controls merely to pass a release.
- **Approval is scoped, not repetitive:** explicit founder approval of the
  defined release authorizes that release through the established workflow,
  including necessary routine corrections and revalidation within its approved
  scope. Do not ask again for the same unchanged decision. Obtain separate
  approval for material scope changes, unapproved expenditure, broader access,
  real charging, customer-rights changes, irreversible actions, or frozen/
  critical-contract changes not covered by existing authority.
- **Complete deployment:** use the approved non-force promotion and single
  `Trigger Render Deploy` workflow, preserving plan and safety settings.
  Validate a changed candidate at its exact commit; do not claim an earlier
  pass for changed executable code. Verify production frontend/API identities,
  applicable migration state, and actual permitted user outcomes. Distinguish
  release-blocking failures from acceptance checks that require deployed code;
  keep unavailable or unsafe functionality fail-closed. Never bypass release
  controls to accelerate delivery.
- **Authentication is an execution dependency:** use the existing authorized
  release identity and approved credential store. Do not expose, copy, commit,
  or borrow secrets across security profiles. If the active execution profile
  cannot dispatch the workflow, consolidate the required authenticated action
  into one targeted handoff; do not partially promote or repeatedly request
  the same ineffective login. Establish a reliable least-privilege release
  mechanism as an explicitly authorized infrastructure task.
- **Report outcomes, not activity:** provide (1) completed user journeys,
  (2) exact deployment identity or explicit not-deployed status, (3) concise
  physical acceptance steps, and (4) genuine unresolved blockers and their
  next action. Preserve detailed evidence in existing handoff/decision records
  rather than repeating it in chat. Operational acceptance remains open until
  observed; founder/device participation is not simulated or claimed.

---

## Core route map to keep in mind
Use this mental model unless code proves otherwise:

- **Inflow** = the entry funnel for first-time or returning users
- **Create invite** = admin/community-owner controlled invite generation and invite-based entry
- **Join existing community** = a user enters a community that already exists
- **Community home** = primary landing space after membership or community selection
- **Marketplace** = listings / exchange / opportunity layer
- **Borrowing** = borrowing request and borrowing lifecycle layer
- **Member dashboard** = personal user view across activity
- **Community/admin dashboard** = management and oversight view for a community

---

## Main repo goal right now
The current priority is not random feature invention.
The current priority is to make the system understandable, stable, and aligned across backend, frontend, and desktop-vs-phone behavior.

The assistant should reduce unnecessary questions by first learning the repo's business intent from documentation and code.

---

## Damage prevention
Before any non-trivial edit, verify:
- what route this change belongs to
- who uses this route
- whether the route already exists in backend and frontend
- whether the same behavior already exists in the original phone flow
- whether a frozen file or critical shared module is touched

If a task would require changing a frozen file or a critical cross-cutting contract, stop and propose the smallest possible scoped change first.

---

## Preferred output style
When reporting work:
- be concrete
- name files
- name routes
- name assumptions
- separate confirmed facts from inferred behavior
- do not give vague summaries when exact mappings can be provided
