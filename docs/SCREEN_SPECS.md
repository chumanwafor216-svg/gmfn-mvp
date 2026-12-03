# Screen Specs

## Global Decision-First Screen Rule

Every screen must make the supported decision clear before it explains the
system. A first-time user should not need to read more than 20 visible words to
understand the main state and next step.

Default hierarchy:
- one big answer;
- four quick facts;
- expandable details;
- full report last.

Use `Decision first. Evidence second. Explanation last.` for Trust Passport,
TrustSlip, Decision Packs, verification, marketplace, finance, support, and
admin surfaces.

Trust-first real-life guidance:
- important status and decision surfaces should translate system state into
  real-life meaning;
- use the reusable Real-life meaning pattern where possible: Meaning, Why it
  matters, First step, and If skipped;
- this guidance must especially protect unbanked and underbanked users by
  explaining how community evidence helps without pretending GSN is a bank,
  lender, credit bureau, or government verifier;
- do not scatter one-off trust paragraphs across pages when a shared guidance
  rule can carry the same meaning.

## CoverPage

Purpose:
Create emotional trust and entry.

Must show:
- GSN mark
- Shield / star emblem
- Global Support Network
- Trust made visible for stronger communities.
- Trust Infrastructure Protocol card
- Continue button
- About GSN & I button
- Secure / Verified / Global badges
- one compact persistent `Put GSN nearby in 3 steps` launcher that opens the
  established three manual phone steps without competing with Continue

Must not show:
- bottom navigation
- sign-in fields
- registration form
- dashboard content

Primary action:

```text
Continue
```

## Cover About GSN & I guide (`/guide`)

Purpose:
Explain what GSN helps people do without turning the public introduction into
a feature catalogue.

Must show:
- one simple Back control;
- the title `About GSN & I`;
- the short promise `Buy, sell, grow, and build trusted records with your communities.`;
- three compact outcome cards, in this order: `Buy and sell`, `Grow your shop`,
  and `Keep community trust visible`;
- one closed disclosure labelled `See everything GSN can help with`;
- all 12 shared GSN capabilities inside that disclosure, each with a plain title
  and one short explanation;
- iPhone home-screen guidance when the existing device rule requires it;
- one primary Continue action at the bottom.

Must not show:
- bottom navigation;
- a capability carousel;
- Previous or Next capability controls;
- technical category or tone chips;
- duplicate primary actions above and below the content;
- authenticated My GSN controls.

Behavior:
- Back and Continue return through the route state supplied by the Cover flow,
  falling back to `/cover`;
- the full capability list is closed on first load;
- no capability is deleted from the shared registry;
- the signed-in My GSN guide remains separate and unchanged.

## WelcomeGuidePage

Purpose:
Explain what the user will find.

Must show:
- GSN
- What you will find
- Simple steps. Strong foundation.
- Identity First
- Community Home
- Marketplace Access
- Shop Control
- Trust Events
- Insights
- You are in good hands card
- Continue button
- Already a member? Sign in

Must not show:
- bottom navigation
- community form
- marketplace feed
- dashboard blocks

Primary action:

```text
Continue
```

## PWA Home-Screen Install

Purpose:
Let people who receive GSN links in WhatsApp or another conversation keep GSN
reachable from the phone home screen.

Must show:
- Keep GSN on this phone
- one clear install/setup action
- simple emoji-assisted phone steps when the browser cannot show a native
  install prompt

Rules:
- The app may request browser-supported install only after the user taps the
  install action.
- Do not claim GSN can silently place itself on the phone screen.
- Pilot safety note: because Android Play Protect can block browser-generated
  WebAPK installs outside this repo with an old-target-SDK warning, the current
  web build must not actively trigger the native Android app-install prompt.
  Use browser home-screen/bookmark steps until a verified Android package or
  WebAPK-safe path exists.
- Android guidance must cover the labels used by varied browsers and phone
  launchers: `Install and create shortcut`, `Add to Home screen`, or
  `Add page to`. When `Install` is unavailable, `Create shortcut` is the
  correct pilot choice; the final phone action may say `Add` or
  `Add to Desktop`.
- All shared GSN shortcut prompts must move the user to the canonical
  `/cover?source=pwa` page before asking them to use the browser menu. This
  prevents new shortcuts created from Sign In, activation, or another deep page
  from keeping different starting URLs. The move may use temporary session
  state to reopen the same compact instructions, but the saved shortcut URL
  must stay canonical and contain no user-specific data.
- Android shortcut setup must leave the React app before the browser menu opens
  and use the static `/phone-shortcut.html` helper. That helper must replace its
  visible browser URL with `/cover?source=pwa`, so the shortcut still opens the
  canonical public entry while low-memory phones are not holding the animated
  Cover or another app page behind Chrome's menu.
- The static Android helper must state what to do when Chrome becomes
  unresponsive: choose `Wait` once, then close unused browser tabs and retry if
  the warning repeats. This is recovery guidance, not a claim that GSN can
  repair a phone, Chrome, the launcher, or insufficient device memory.
- Cover must preserve the approved content and hierarchy while suppressing
  continuous SVG motion, SVG filter effects, backdrop blur, and large shadows
  when reduced-motion, Save-Data, constrained device-memory, or constrained
  processor signals indicate a low-capability phone.
- After the browser's final Add action, the prompt must visibly say to press the
  phone Home button and swipe through home-screen pages. A browser shortcut does
  not appear in the phone's `All Apps` / app-drawer list. If a phone already has
  two GSN icons, explain that browser shortcuts can be added more than once and
  that the user may long-press and remove the older or wrong shortcut without
  removing their GSN account or app data.
- The phone-screen shortcut should open the public entry at
  `/cover?source=pwa` first. Cover then continues to Welcome. If a valid signed-in
  session is already present, the normal public-entry guard may carry the member
  onward to the authenticated app instead of trapping them on entry screens.
- On Cover, the shortcut launcher is persistent for an ordinary browser visit,
  begins as one slim row, and expands only after a deliberate tap. It is not a
  timed pop-up and does not appear when GSN is already running as an installed
  home-screen experience.
- Cover and Welcome must remain free to view for ordinary public browsing, but
  they must not trap signed-in PWA users away from the real app shell.
- The prompt must not show competing install buttons. Use one clear button that
  opens three short manual steps.
- Do not cache private API responses or uploaded user data in the service
  worker.
- The prompt may appear on Cover, Sign In, invite/public access, and other entry
  surfaces where installation does not compete with the page's main job.
- Welcome must remain focused on Create, Find a community, and Sign in; do not
  add phone-install guidance there.
- The prompt must stay compact, must not replace the main page action, and must
  disappear when GSN is already running from a home-screen install.
- On Sign In, the unopened phone-shortcut reminder is transient: it disappears
  after 10 seconds and exposes one close control. Opening the phone steps pauses
  automatic dismissal so instructions do not vanish while the user follows
  them. Closing is limited to the current mounted visit; a later entry visit may
  show the reminder again.
- On iPhone/iPad, do not promise the Android native install prompt. If the user
  may be inside WhatsApp, explain the Safari path: open in Safari, tap Share,
  then Add to Home Screen.
- Public My GSN and I should use a one-column iPhone layout so capability cards
  read one-by-one instead of compressing text into two narrow columns. This
  iPhone correction must not change the existing Android compact grid.
- The phone-screen icon should use the balanced shield/star emblem without tiny
  internal top lettering and without an oversized bottom wordmark inside the
  icon. The visible phone label below the icon may remain `GSN`.
- iPhone home-screen installs must use a dedicated `180x180` Apple touch icon
  with a quiet navy safe zone around the gold border and shield/star emblem.
  Do not point `apple-touch-icon` at a cropped or edge-to-edge manifest icon.
- Android and other phone home-screen shortcuts should use the same navy tile,
  outer gold ring, and shield/star composition as the Apple touch icon. Do not
  give Android a separate manifest SVG or maskable icon that can drop the outer
  ring or make the shortcut look like a different GSN logo.
- If an existing iPhone home-screen shortcut still shows an old cropped or
  blank icon, the prompt may explain that iOS caches icons and the user should
  remove the old shortcut and add GSN again. When this recurs after a verified
  artwork fix, mint a fresh Apple touch icon filename instead of relying on
  iOS to re-fetch the same URL.

## DashboardPage

### Owner-approved compact Identity Passport reference - 2026-11-17
- On phone, the Identity Passport opens with `Welcome back`, the member name, `Your trust is the first currency.`, and the real saved portrait or initials.
- Show `GSN ID`, `Membership`, and `Pipeline Credits` as three compact fact cells. Pipeline Credits remains non-clickable, includes a truthful zero, and is absent when its authenticated endpoint cannot be read.
- Keep the existing `GSN ID Card` and closed `Identity & trust` actions directly below the facts. Do not add actions, alter their routes, or change Market Wisdom.

### Owner-approved Pipeline Credit balance placement - 2026-11-12
- Dashboard Identity Passport is the single primary home for the signed-in member's global customer-service Pipeline Credit balance.
- Show one compact, non-clickable `Your Pipeline Credits` status on phone and desktop, including a truthful zero when the authenticated endpoint reports an unopened account.
- Hide the status when the endpoint cannot be read. Do not invent a top-up, purchase, transfer, or spend action on Dashboard.
- Keep Pipeline Credits visibly separate from money, savings, lending, community finance, and transferable wallet language.
- Do not alter Market Wisdom presentation, interaction, timing, data, or actions.

### Founder-approved static lighting refinement - 2026-11-07
- On authenticated phones, the existing Dashboard content sits on one deep-navy route-local stage.
- Use restrained static cyan, violet, and gold edge lighting only on the existing identity, My Pulse, DemandBox, Focus, Market Wisdom outer card, and TrustSlip surfaces.
- Keep nested controls calm and readable. Do not flash, pulse, animate, or spread this treatment to unrelated routes.
- Preserve every existing action, route, card order, disclosure, phone geometry, and data source. Market Wisdom internals and interaction remain unchanged.

Purpose:
Personal summary page across trust, attention, commitments, events, and next actions.

Authenticated-entry rule:
- The signed-in member's Public Shop at `/shop/{GSN_ID}` is the default
  authenticated starting surface.
- The primary phone Shop tab opens that same customer-facing Public Shop.
- Shop Control remains a separate owner-management surface available through
  Menu, the Public Shop owner shortcuts, and contextual management handoffs.
- The five-anchor mobile primary navigation remains visible on Shop Control as
  an escape path, but Shop Control is not the active Shop-tab destination.
- The authenticated phone rail permanently uses the shared deep-navy surface,
  realistic 3D icon tiles, a visible quiet edge on inactive tabs, and the
  strongest static cyan-violet frame on the active tab across `Shop`,
  `Community Home`, `Marketplace`, `Dashboard`, and `Profile`. Pages must not
  introduce route-local tab treatments or change the shared order.
- The authenticated phone rail must remain pinned to the bottom edge of the
  visible phone viewport while Chrome or another Android browser expands or
  collapses its address controls. Page content must reserve the rail height so
  the final card remains scrollable above it; no blank page strip may appear
  beneath the rail.
- The closed GSN Personal Assistant launcher remains movable. Dragging must use
  window-level pointer tracking as a fallback when an Android browser loses or
  does not support element pointer capture, and its saved position must be
  clamped to the current visual viewport above the phone rail.
- Dashboard remains directly available from the primary phone navigation.
- Explicit deep links, task returns, publish recovery, invite continuation, and
  session-expiry return targets must not be overwritten by the Public Shop
  default.

Must show:
- Identity Passport hero
- dashboard profile picture frame
- Picture frame control
- picture tools: Upload, Change, Remove
- Trust / CCI / TrustSlip status row
- tappable GSN ID Card entry with shield mark, visible ID, and direct card-only destination
- Market Wisdom presentation

Frozen:
- Market Wisdom presentation and interaction model

Rules:
- Owner-approved exception (2026-11-10): Market Wisdom uses the five-reading
  sequence `Market -> GSN -> Guide -> Now -> GSN capability`. The fifth
  reading selects one entry from the canonical GSN capability bank, explains
  what it is and why it matters, and advances only after a complete five-step
  rotation. `Guide` remains the decision rule so the two readings do not
  repeat each other. This supersedes only the earlier four-reading and
  no-fifth-reading restrictions. The 45-second timing, card geometry,
  Shop Analytics handoff, actions, routes, permissions, APIs, and data
  contracts remain unchanged.
- Founder-approved deterministic mentorship exception (2026-11-27):
  - The existing recommendation response may add one mentorship_context
    containing a server-selected observation, reviewed lesson, reflection
    question and optional action from the same recommendation decision.
  - Keep the five-reading order and 45-second timing. Market may show the
    bounded observation, Guide the reviewed lesson plus reflection question,
    and Now the optional action. GSN and GSN capability keep their established
    roles.
  - The question is reflection unless the reviewed entry already names Focus
    Commitments; only then may the existing Focus Commitments action be offered
    as an optional goal choice.
  - Keep feedback behind one closed disclosure. Save it only against the exact
    signed-in user's shown exposure. Explain every option before use and state
    that feedback cannot affect access, visibility, trust, credit or standing.
  - Useful may improve future preference. Already doing this and Not relevant
    suppress only that reviewed entry for 30 days. Wrong context suppresses it
    only for the same bounded context. Use another approved entry after
    suppression.
  - A paused or absent Shop is not a repeated corrective mentorship signal.
    Keep the existing truthful Shop Analytics handoff separate.
  - No schema, provider, live AI, member charge, Pipeline Credit deduction,
    new analytics engine or additional Dashboard fetch is authorised.
- Founder-approved Market Wisdom clarity exception (2026-11-29): every visible
  reading keeps one compact `Next practical step` and one plain-language `Why`
  that belong to that reading. Market keeps the selected lesson's action. Guide
  uses its approved decision guidance. Now uses the current live situation.
  GSN capability uses that capability's own decision guide and reason. Never
  copy an unrelated finance action onto identity, handover, trust, trade or
  another capability. For example, `Review the last three related records in
  Community Finance` belongs with the repeated-record lesson and must explain:
  `One record can mislead you. Three records help you see if the same problem
  keeps happening, so you know what to fix first.` This exception does not
  change the five-reading order, 45-second timing, card action scope,
  permissions, routes or exposure accounting.
- Founder-approved reviewed-context expansion (2026-11-29): the existing
  Market reading may draw from a larger reviewed base containing rooted
  regional market wisdom, contemporary economic lessons and short practical
  motivation. Initial coverage includes West and East Africa, South Asia,
  Japanese lean operations, cooperative economics, information gaps,
  behavioural economics and opportunity cost. Use original GSN explanations
  unless a brief quotation is clearly identified and sourced. Show only one
  lesson through the existing reading; do not add a sixth card. Give reviewed
  context lessons a bounded Tuesday, Thursday and Sunday UTC cadence, but do
  not force one over a more relevant live signal. This starter set does not
  claim to represent every region, culture or school of economic thought.
- Owner-approved presentation exception (2026-11-10): polish the approved
  five-reading Market Wisdom card with a deeper navy phone stage, luminous
  cyan-gold-violet title treatment, and one signal-aware static neon rim around
  the currently visible reading. Desktop keeps the same treatment at soft
  strength. Lighting must remain static and readable: no flashing, pulsing,
  transition, new control, extra reading, changed copy, changed timing, changed
  card dimensions, route, action, permission, API, or data-contract change.
- Owner-approved Market Wisdom neon removal (2026-11-10), superseding the
  Market Wisdom portion of the presentation exception above: restore the former
  light blue/white outer stage and inner panel, and remove the outer frame,
  active-reading glow, and glow text from Market Wisdom only. Keep the
  five-reading rotation, copy, timing, geometry, actions, routes, permissions,
  APIs, and data contracts unchanged. Other approved Dashboard neon surfaces
  remain unchanged.
- Owner-approved visual correction (2026-11-08): on phone, the existing
  authenticated `Menu`, `Tools`, five bottom tabs, compact identity card,
  My Pulse actions, DemandBox/Focus cards, TrustSlip tools banner, and outer
  Market Wisdom card use readable static edging. Inactive shell buttons remain
  quieter than the current tab. Do not add motion or alter a route, label,
  order, action count, hitbox, card height, Market Wisdom reading, Shop
  Analytics handoff, permission, API or data contract as part of this visual
  treatment.
- Owner-approved exception (2026-10-27): the existing four-part
  `Market -> GSN -> Guide -> Now` presentation may consume one optional,
  server-owned commerce signal and show one compact contextual handoff beneath
  the reading. The signal must be scoped to the signed-in shop owner and
  selected community, must preserve missing data as unavailable, and must
  describe Shop/Spotlight attention and DemandBox requests as bounded evidence
  rather than buyers, sales, payments, delivery, verification, or matched
  demand. The handoff must use the server-provided label and an existing
  `/app/` owning route. It must not add a fifth rotating signal or expose an
  action when commerce data is unavailable.
- Owner-approved exception (2026-10-29): replace that small commerce handoff
  row with one compact `Shop Analytics` card beneath the unchanged four-part
  reading. It may show only the existing owner-scoped seven-day `shop visits`,
  `product opens`, `Spotlight shop clicks`, and `contact taps` counts supplied
  by `commerce_signal.evidence_counts`. Keep the server-selected action label
  and owning route so setup, Spotlight, DemandBox and Shop Activity behavior is
  not lost. Do not add a Dashboard analytics fetch, percentage-change claims,
  top-item claims, sales/enquiry labels, a fifth rotating reading, or a second
  analytics engine.
- Passport picture frame tools must sit under one visible compact `Edit photo`
  trigger that shows the current picture or member initials.
- The compact photo trigger must tap open and tap closed, then reveal Upload,
  Change, and Remove.
- Upload and Change must open the active file picker from the visible passport block.
- Opening/closing picture frame tools must not add/remove layout height; the tool rail opens as an anchored overlay near its trigger and must not leave a blank reserved gap when closed.
- The dashboard passport frame and large picture frame must use separate open states; tapping one frame button must not open or resize the other frame rail.
- Owner-approved exception (2026-10-27): the visible passport picture frame
  uses one compact live-thumbnail `Edit photo` trigger instead of the previous
  wide `Frame tools` presentation. It must retain its fixed phone tap target,
  explicit accessible name, and the same anchored Upload, Change, and Remove
  rail. The hidden legacy large-picture section is not the target of this
  exception.
- Frame buttons must sit in fixed-height slots with no transition-driven movement.
- Frame button slots and picture-tool buttons must opt out of shrink, wrapping, and transition movement.
- Picture tool rails must be anchored to their own frame button wrapper, not to the whole card.
- Remove must clear the saved account profile picture, not only hide it locally.
- Dashboard must stay a reflector / command centre, not a content dump.
- Focus Commitments is the lightweight promise-to-evidence layer for personal and community-facing follow-through. It may track what was promised, who promised, review cadence, progress, privacy level, and an outside-tool link.
- Focus Commitments may support community promise categories such as volunteer, payment, delivery, follow-up, project, and attendance, because those are the common chaotic commitments that move through WhatsApp groups, paper notes, secretaries, and meetings.
- Focus Commitments must keep lightweight due-date intelligence: urgent items due tomorrow, due today, overdue, or review-due rise first and show red/yellow/green traffic-light labels with plain-language follow-up guidance.
- Focus Commitments must not become a full CRM, payment processor, loan ledger, WhatsApp scraper, or verified legal evidence system without a separate backend/governance review.
- Outside-tool links may point to WhatsApp, spreadsheets, or a CRM already used by the community. GSN remains the commitment organiser and trust reflection layer, not the owner of every external conversation.
- Market Wisdom may use Focus Commitment pressure as a `Now` reading so the user sees execution risk before acting, but the actual commitment work must remain inside Focus Commitments and the Action Inbox; do not create a second task manager from Market Wisdom.
- Dashboard may show a compact `My Pulse` strip inside `What needs your attention`. My Pulse reads server-owned Attention Spine signals from `/attention-spine/me` first, then local Focus Commitments and Market Wisdom context where those engines are not yet server-persisted. It must reveal the current signal list in place when tapped, while any deeper action routes back to the existing owner screen. It must not become a separate dashboard card, inbox, posting area, approval queue, or commitment manager.
- The Attention Guide popup must stay compact at every width: show the urgency, issue title, one short consequence, dismissal, and actions. Do not restore cadence/source metadata or repeated explanation cards.
- On phones, Notifications must open with one current item and one primary action. Hide the four-stat summary, duplicate `Open page`, `Not now` / `Mark as read`, Dashboard return, current-item collapse control, decorative trust message, history, and label glossary from the first surface. Keep one closed `Other items` row; opening it reveals compact label-and-count rows without explanatory sentences. Dashboard remains available through the fixed authenticated bottom navigation.
- Owner-approved 2026-11-17 customer-discovery refinement: the phone first surface uses one flat `Next` task card with one short task label and one plain primary action. It does not show the notification description, a repeated navigation icon, a nested task card, or the large `What needs you now` heading. Rename the closed phone disclosure to `More`, keep it compact, and reset the saved disclosure version so returning phones do not inherit the superseded open state.
- The Menu notification badge is the real server unread total; `99+` means at least 100 unread rows, not a permanent decoration. Opening an individual task marks that notification read. The phone `More` row may expose one compact `Clear badge` action that marks every unread row read on the server and then refreshes the shared shell badge to zero; never hide the badge only in local UI.
- The authenticated phone shell must mirror the same backend unread count used by
  the launcher badge on `Menu`. When positive, opening Menu must immediately show
  one `Notifications` shortcut with that count, and the existing Notifications
  row may repeat it. Do not add a sixth bottom tab or fabricate a separate count.
  Push taps continue to open their exact task destination; the shell shortcut
  opens Action Inbox for members who launch GSN manually.


## MyGMFNAndIPage / Profile

Status: CLOSED/FROZEN as of 2026-11-03 after the approved premium phone-profile enhancement.

### Owner-approved static lighting extension - 2026-11-08
- On the default authenticated phone member home, use the readable static frame
  tier only on the existing identity hero and selected-community card.
- Give the single existing state-aware primary action the quiet static edge.
- Keep More profile details, Settings, Guide, attention, credits, Shop, trust,
  official links and activity calm and structurally unchanged.

Purpose:
Member home for `me across the whole GSN network`.

Route contract:
- `/app/my-gmfn-and-i` is the canonical My GSN member home.
- `/app/profile` redirects to the same member home for compatibility.
- `/app/my-gmfn-and-i?tab=guide` is the explicit Guide / Help branch.
- `/app/my-gmfn-and-i?tab=settings` is the Settings branch.

First-screen order:
- identity first;
- community portfolio from `listMyClans`, including community name, stable/global id, role/status, selected indicator, and Community Home handoff;
- compact attention summary only when there is a real attention signal, source failure, or loading state, with Notifications/DemandBox handoffs for full queues;
- one closed `My Pipeline Credits` disclosure showing the authenticated member's personal balance in its summary; on phones it waits inside `More profile details`, while desktop may keep it in the main member-home grid. Opening it reveals only server-catalogued packs and supported services, one explicit purchase confirmation, saved future-use permissions, and personal purchase/activity status;
- compact selected-community shop/business handoff only, with Shop Control owning products, diary, Spotlight, Vault, and analytics;
- compact trust/evidence handoff only, with Trust Passport and TrustSlip owning detail;
- settings/account entry, with current frontend settings labelled as device preferences unless they are intentionally connected to backend `/settings/me`;
- guide/help and setup capability material lower on the page or behind explicit guide mode.

Rules:
- My GSN must not become Dashboard, Community Home, Marketplace, Shop Control, Trust Passport, or TrustSlip.
- Dashboard owns immediate operational overview. My GSN owns durable identity, memberships, footprint, and orientation.
- Community Home owns one selected community. My GSN owns the cross-community personal portfolio.
- Visible My GSN guidance must speak to the member directly. Use plain actions such as `Open`, `Use`, `Create`, and `Join`; keep internal ownership, handoff, orientation, footprint, source-page, and queue language out of member-facing explanations when a direct instruction is available.
- Profile tab must open the canonical member home, not the historical guide-first branch.
- Do not revive the old standalone `ProfilePage.tsx`; treat it as deprecated/unmounted source until a later deletion audit.
- The approved Pipeline Credit disclosure must stay in-place and collapsed by default. It must not become a page, navigation item, community/provider-cost balance, automatic renewal surface, or substitute for Shop Control. Service names may hand off only to server-authorised existing workflows with selected-community context.
- Service ON/OFF means permission for a future personal-credit-funded purchase only. New permissions default OFF; toggling has no financial effect; the server rechecks the saved choice when a debit commits; and global payment suspension overrides ON without restricting an existing free action.
- Pack identifiers, service identifiers, prices, scope, duration, cost, balance, projected balance, purchase state, and Checkout destination are server-owned. A Checkout return or client action must never claim payment or award completion.
- On phones, keep the default member home status-first and compact: show one profile hero with the saved photo or initials, display name, GSN ID, one bounded status, and one state-aware primary action. Follow it with the selected community and conditional attention only when there is a real signal or loading/source failure.
- The phone status may say only `GSN ID preparing`, `Add your phone`, `Confirm your phone`, `Choose a community`, or `Profile active`, derived from existing account and membership evidence. It must not claim universal identity verification, trust, approval, or character.
- The primary phone action must lead to the exact next existing surface: Identity Integrity for GSN ID/phone setup, Community Home selection when no community is available, or the selected Community Home when the profile is active.
- The phone status hero replaces the old `My identity` heading and two identity fact cards. Desktop keeps its richer My identity heading, GSN ID/Handle/Phone fact grid, and copy utility.
- On authenticated phones, the shared app shell owns the `My GSN` page name. Do not repeat that route heading inside the default member-home card; desktop and the explicit Identity Guide branch keep their fuller heading context.
- On the default phone member-home, do not wrap the navy orientation surface in a second decorative white frame or reserve space for the omitted route heading. Keep that fuller frame on desktop and in the explicit Identity Guide branch.
- Keep alternate communities, Pipeline Credits, Shop/Trust, Settings, Help, official links, and quiet activity behind one closed `More profile details` row on the default phone surface. Opening it must not automatically open the nested community, credit, or official-link disclosures. Do not duplicate those actions in a second phone action rail. Guide mode may retain its explanatory copy.
- On the default phone member-home, do not render the full device-preferences/account-name editor below the closed `More` row. Keep one `Settings` handoff inside `More`; that handoff opens the explicit `?tab=settings` surface where the existing fields and save actions remain. Desktop may retain the editor below the member-home.
- On the explicit phone `?tab=settings` surface, keep the editable display-name and reading-preference controls as the source of truth; do not repeat their selected values in a separate `Current reading` card stack. Desktop may retain that at-a-glance summary.
- On the explicit phone Settings surface, keep Companion Mode closed by default as one compact row showing its current mode and one `Open` action. Expanding it must preserve intensity, sound, voice, system-notification, quiet-hours, daily-limit, and repeat-reminder controls. Desktop keeps Companion Mode expanded.
- On the explicit phone Settings surface, start directly with `Profile display name`: omit the repeated page introduction, reduce the display-name explanation to one sentence, omit explanatory copy where the control label is sufficient, and use the concise checkbox labels `Show unread items first` and `Open the destination directly`. Keep every field and action. Desktop retains the fuller guidance.
- When Companion Mode is expanded on a phone, start with the first usable control instead of repeating a headline, behavior paragraph, and passive browser-permission chip. Use the phone labels `Reminder level`, `Sound`, `Spoken reminders`, `Daily reminder limit`, and `Repeat after (minutes)`, with the short helpers `Spoken reminders for important alerts.` and `Get reminders when GSN is not open.` Keep every control and use status text when a save or permission event actually occurs. Desktop retains the fuller introduction and technical labels.
- Inside expanded phone Companion Mode, keep `Reminder level` immediately visible and place the six secondary settings behind two value-bearing rows: `Sound & notifications` and `Timing & limits`. Opening one row must close the other. The rows must summarize the current saved choices before a tap, every original control must remain reachable, status feedback must stay visible, and desktop must retain the fully expanded presentation.
- When a phone member has multiple communities, keep the full portfolio reachable from one compact `Switch community (N)` row inside `More profile details`; opening it must not replace the profile primary action. When the member has exactly one community, place its name, role, and stable ID directly in the `My communities` section and omit the switch/list control. Keep the section-level community icon for wayfinding. Desktop retains the fuller count, selected-card label, icon treatment, and visible portfolio control.
- Approved 2026-11-03 premium phone-profile presentation: the compact identity hero may use a richer navy, blue, and gold treatment around the member's saved portrait or initials. It must still show the real display name, GSN ID, one bounded profile status, and no invented person, community, business, trust, or verification imagery.
- The hero may show one secondary `Phone verified` chip and portrait check mark only when the existing account evidence says the phone is verified. Recorded, missing, or unconfirmed phone evidence must not receive that chip or check mark.
- When the profile is active and a selected community exists, the existing state-aware `Open community` primary action may sit on the premium selected-community card instead of repeating beneath the identity hero. Incomplete identity, unconfirmed phone, and no-community states keep their exact existing completion action with the identity state. There must still be only one primary action.
- The compact selected-community card uses the approved realistic community object icon, community name, role/stable ID, and the real active-community count only when more than one community exists. Multi-community switching remains inside `More profile details`; no public location, member roster, or invented community image is introduced.
- Conditional phone attention is one closed compact row showing its real loading, unavailable, or waiting state. Opening it reveals the existing Notifications and DemandBox readings and actions. Empty attention remains absent.
- The closed `More profile details` row may summarize its preserved contents as `Shop, money, trust, credits, settings & help`. A compact `Finance across GSN` status may appear inside it only when the cumulative Finance contract returns a positive currency-scoped available or guarantee-held amount. Every recorded currency must remain a separate row; the user's saved currency may order those rows but must not hide, convert, or combine another currency. The legacy membership pool field has no currency metadata and must not be relabelled in this summary. The status must link to Finance and must not expose the full ledger or combine cross-currency earnings. Shop, Trust Passport, TrustSlip, Pipeline Credits, account settings, Help, official links, and quiet activity must remain behind that one default-phone disclosure with their nested disclosures closed.
## Mobile Task Page Rule

## Foldable Continuity Rule

- Authenticated GSN screens must keep the compact phone shell through `980px`.
  Touch-first foldable Android devices must keep that same presentation through
  an unfolded visual viewport of `1366px`; width alone must not make a foldable
  restore the older desktop arrangement.
- Opening or closing a foldable must update the shell and page layout in place
  without losing the current route. Listen to window, orientation, page-restore,
  and visual-viewport changes because foldable browsers do not emit one event
  consistently.
- Pointer-led desktop devices may use the desktop layout above `980px`.
  Page-level compact layouts and the shared authenticated shell must use the same
  responsive decision wherever a page has separate phone and desktop markup.

## CommitmentsPage

Purpose:
Let a member choose between personal follow-through and a shared ROSCA without exposing both workspaces at once.

Phone first surface:
- one Personal row with the real active count and one handoff to Focus commitments;
- one Shared ROSCA row with its real invitation/active/draft state and one open action;
- no repeated route heading beneath the authenticated app shell.

Rules:
- opening Shared ROSCA replaces the two-lane chooser and exposes one Back action plus one Start new action;
- the creation form, run list, selected run, contribution record, participant invitation, past runs, and terms remain available inside the Shared workspace;
- Shared form/action grids use one phone column while desktop retains the wider two-lane/workspace layout;
- GSN must continue to state that it records the arrangement but does not hold the money, and a self-recorded contribution must not be described as independent payment confirmation;
- a direct `rosca_run_id` link must open the Shared workspace and selected record.

All authenticated mobile task pages must follow
`docs/GSN_MOBILE_UI_PROTOCOL.md`.

Rules:
- one phone screen should present one decision;
- the current state and next action should be visible without scrolling
  whenever possible;
- the authenticated app shell owns the phone page name; route-level
  `PageTopNav` must not repeat its title, section label, or subtitle in another
  large card;
- required back, next, and utility routes may remain in one compact horizontal
  row, while redundant Dashboard/Home links should rely on the shared shell;
- when the shared shell has a valid source origin, phone shows one compact
  44px `Back to {source}` row. Do not stack a `Return path` heading, repeated
  destination label, and separate Back button on the phone surface. Desktop
  may retain the fuller source context plus Back action;
- short facts should use chips or two-column mini cards;
- raw URLs, logs, policy text, repeated explanation, and admin-only controls
  should be collapsed by default;
- long processes should show only the current step expanded.
- Shared Companion notices on authenticated phones must default to one compact bar no taller than 60px, positioned above the bottom navigation. The bar must show urgency, one-line title, `View`, and dismiss without covering the page primary action or navigation.
- Show only the newest waiting Companion notice on phone; older notices remain in the existing queue while their current auto-close window is live. `View` may expand the complete detail plus Open and Dismiss actions. Desktop retains the existing full toast cards.

## Loan Support Page

Route: `/app/loans`

Phone first surface:
- selected community;
- Active and Waiting counts;
- one `Request support` primary action;
- one compact Summary disclosure;
- one compact More tools disclosure.

Rules:
- do not repeat the Loan Support title or its general explanation under the
  authenticated app-shell header;
- hide the Current support focus card when nothing needs attention;
- when a real support item needs attention, show its short state and next step;
- keep support summary, route tools, and email help collapsed or compact until
  the user asks for them;
- do not change support, finance, repayment, approval, or route contracts while
  simplifying the surface.

## Loan Support Summary Page

Route: `/app/loan-summary/:loanId`

Phone first surface:
- selected community and support record identity;
- amount and one plain-language next step;
- four compact facts: State, Remaining, Support recorded, and Waiting;
- one primary action derived from the real record state;
- one compact More details disclosure.

Rules:
- do not repeat the route title beneath the authenticated app-shell header;
- translate backend states before display. The phone card uses plain readings such as `Waiting for supporters`, `More support needed`, `Support recorded`, `Money sent`, `Repayment active`, `Repaid`, or `Needs review`; it must not expose raw status codes.
- keep the next-step sentence short and name onward phone tasks by what the member will do: continue support, find supporters, check readiness, open the money record/breakdown, make repayment, or return to all support requests.
- keep the GSN evidence boundary on the first surface: GSN records support
  evidence but does not approve the whole request, move money, or promise
  repayment;
- the primary action must be Review supporters, Continue support, Continue
  repayment, or View record according to the loaded state;
- opening Supporters, Record and evidence, or Other tools must replace the
  phone front door with that one lane and expose Back to summary;
- preserve individual supporter record/decline actions, repayment evidence,
  audit evidence, and destination routes;
- do not add bulk supporter decisions or imply that support evidence is a
  lending approval.

## Support Repayment Page

Route: `/app/payment/loans/:loanId`

Phone process:
- choose the full outstanding amount by default, with part payment available
  through one quiet disclosure;
- show four compact facts: Outstanding, Selected, Paid already, and Due;
- use one primary Get payment details action;
- replace amount choice with exact payment instructions after generation;
- use one I have paid declaration action only after the member sends money;
- replace payment instructions with Sent for checking after declaration.

Rules:
- translate payment stages and backend statuses before display. Use direct
  readings such as `Get the payment details`, `Send the selected amount`,
  `Sent for checking`, `Waiting for payment`, or `Payment confirmed`; do not
  require a member to decode instruction, declaration, reconciliation, event,
  or exposure terminology;
- keep the GSN money boundary on the first surface: GSN records instructions
  and declarations but does not hold money or confirm receipt before
  reconciliation;
- I have paid records a declaration only; it must not claim settlement,
  reconciliation, closure, or release of supporter exposure;
- after declaration, say that the support item remains open and supporter
  exposure remains in place until reconciliation;
- keep payment evidence upload under a compact payment-status disclosure;
- opening payment status or other pages must not recreate a stack of competing
  tasks;
- do not change payment-instruction, repayment-claim, evidence, permission, or
  reconciliation contracts while simplifying the surface.
## AuthGatewayPage

Purpose:
Choose existing member or new member.

Must show:
- GSN
- Welcome
- Existing member card with the primary Sign in button
- one compact `New to GSN? Sign up` secondary row
- note: After registration or approval, you will return here and sign in as an existing member.

Primary action:
- Sign in

Rules:
- Existing users go to SignInPage.
- New users go to SignUpChoicePage from the compact secondary Sign up action.
- Sign up must not use a second large card or compete visually with Sign in.

## SignInPage

Purpose:
Existing member login.

Must show:
- GSN
- Welcome back
- Phone number or email field
- Verification code field
- Send code action
- Continue button
- one compact `Help` disclosure containing sign-in support,
  password recovery, membership activation, and starting a new community
- privacy note
- blocked password recovery must expose an owner/support review packet without revealing or requesting any password
- owner/admin recovery review must route to Identity Risk with the typed phone and GSN ID so the admin can confirm ownership before issuing a temporary password

Must not show:
- bottom navigation
- dashboard content

Rules:
- Sign in stays the only primary action in the default view.
- A browser that has previously received a valid GSN ID may remember only a
  privacy-safe returning-member flag and route a plain Cover visit directly to
  Sign In. It must not retain or reveal the phone number or GSN ID for this
  convenience. Explicit Create, invitation, activation, and public Cover links
  retain their own journeys. This recognition is same-browser/device only; GSN
  cannot recognise a person on a new device before sign-in or a trusted link.
- Sign In Back opens Welcome deliberately. Welcome Back opens an explicit
  public Cover view, so a recognised returning device is not trapped in a
  redirect loop.
- Sign in appears immediately after the identity and password fields.
- Owner-approved 2026-11-17 text-first correction: the identity field,
  password field, and `Sign in to GSN` button use no decorative ID-card or
  lock icons. Keep the password visibility eye because it performs an action,
  and keep the GSN monument because it carries product identity.
- `Help` remains a small, borderless, text-level disclosure
  after Sign in; all secondary actions stay hidden until it is opened.
- Membership activation and new-community setup stay secondary inside the
  compact disclosure instead of competing with the sign-in form.
- An expired-session explanation must preserve the existing return target and
  media-reselection warning, expose one close control, and disappear after 12
  seconds if untouched. It is guidance, not a permanent part of the sign-in
  form.

Primary action:

```text
Continue
```

## SignUpChoicePage

Purpose:
New member chooses starting path.

Must show:
- GSN
- New member
- one primary Join community card
- one compact `Starting your own? Start community` secondary row
- Compact Institutional setup option for Purchase Community Domain
- information note: Once your setup or join request is completed, you will sign in from the Existing Member page.

Primary action:
- Request to join

Rules:
- Create community goes to StartCommunityPage.
- The ordinary Welcome surface is a compact intent gateway. `Create community`
  remains the dominant heading with one `Start` action; `Find a community`
  remains the smaller secondary action for people who have no invitation;
  `Already a member? Sign in` remains a slim direct path to the separate
  existing-member login.
- Keep phone installation guidance off the Welcome intent gateway. It remains
  available later in the established login and activation surfaces.
- Find a community searches every active, non-system community. Community
  owners do not control search visibility. Search visibility does not grant
  membership: each community's saved search-request rule still decides whether
  a verified request joins immediately or requires Committee Voting.
- When the cover already carries Create Community or invitation intent, continue
  directly into that dedicated journey. Do not show the ordinary three-choice
  gateway after GSN already knows the person's lane.
- Do not insert a second founder-path card or a multi-screen member/new-member
  chooser before these three intents. After selection, each journey owns its
  screen and must not expose the other journeys.
- Request to join goes to JoinRequestMembershipPage.
- After either choice is made, that journey owns the screen until completion
  or an explicit leave action. Do not show the opposite journey inside the
  active flow.
- Create Community shows only personal identity, account security, and the new
  community's name and description before creation. Invitation, discovery, and
  admission controls belong after the community exists.
- Join Community shows only community discovery or invitation, applicant
  verification, request status, and activation. It must not expose Create
  Community choices or fields.
- Join stays visually primary for the ordinary new-member path; Start community stays visible but compact.
- Purchase Community Domain goes to CommunityDomainPurchasePage from the compact Institutional setup option.
- Purchase Community Domain is a separate institutional provisioning path and must not be
  merged into ordinary Create Community or shown as a competing ordinary-member path.
- After successful completion, user returns to SignInPage.

## CommunityDomainPurchasePage

Purpose:
Let an organization owner start institution setup without confusing it with ordinary free community creation. During early pilot/customer discovery, Community Domain payment is suspended while name checking and reservation remain active.

Must show:
- GSN / Community Domain identity
- short difference between ordinary `Create Community` and institutional Community Domain setup
- normal GSN community / local marketplace anchor first when the owner does not already have one
- organization name
- requested domain name
- society type/template choice such as school, church, union, market,
  cooperative, town union, NGO, health body, or generic association
- domain name availability result
- package or quote state
- pilot payment state: payment is suspended for now; no Community Domain payment instruction should be created during pilot
- pending paid-continuation / verification state after pilot reservation
- clear path back to `Create Community` for users who only need a lightweight
  social community
- clear sign-in or existing-member recovery when purchase requires an
  authenticated owner
- clear path for a signed-in returning owner/member to open their Community
  Domain dashboard selector

Rules:
- This screen is an entry/provisioning screen, not the operating dashboard.
- A first-time organization owner must create the normal GSN community/local marketplace first so the organization has a local community record and GSN number before Domain filling begins.
- After that local community exists, Domain setup may protect the wider institutional name, governance, package, and rights.
- It must not show bottom navigation before authentication is complete.
- The provisioning route must not create a live verified institution by itself. A pilot reservation, draft, quote, or suspended payment rail is not verification, paid continuation, or final public evidence.
- Do not call the object `Community Package`. The owned institutional object is
  `Community Domain`; the paid bundle may be called a package only when talking
  about pricing, allowance, or renewal.
- Do not say `Verified Community Domain` unless backend status proves the
  stronger verification state.
- Domain availability checks must use the domain name/code, not display-name
  similarity.
- Payment instruction generation must be separated from payment confirmation
  and domain activation.
- If the payment or activation rail is not available yet, the action must say
  what is missing instead of pretending the owner can finish purchase.
- Keep the first screen calm: one main action, compact facts, and deeper package
  details behind a chooser or collapsed section.

Primary action:

```text
Check domain name
```

## StartCommunityPage

Purpose:
Create a new community as founder/starter.

Must show:
- 3-step wizard
- Step 1: Your details
- Step 2: Community setup
- Community type choice
- Governance weight choice
- Recommended governance preset
- Requirements summary
- Limited setup controls before advanced settings
- Step 3: Founder trust level / optional verification choices

Rules:
- The first phone surface asks only whether the founder is new to GSN. `Continue as new founder` is primary; `I have a GSN ID` is secondary and routes to sign in.
- If the entered phone or email already belongs to an active GSN account, replace the creation form with one calm `Sign in` action. Prefill the identifier privately in app navigation; do not leave the user on a red duplicate-account error.
- Do not expose the long duplicate-identity explanation before the founder makes that first choice.
- Only one step expanded at a time.
- Future steps collapsed or clearly marked optional.
- User completes Step 1 before Step 2.
- User may create the community after Step 2 once phone registration or phone
  verification is attached to the entry.
- Live phone mode must show a code-entry state only after the provider returns
  a delivery receipt. It must not expose a preview code, claim an SMS was sent
  after a provider/gate failure, or continue as verified before provider
  approval. Preview mode must remain visibly labelled controlled testing and
  must require an explicit confirm action rather than auto-confirming itself.
- Live phone code-entry states provide one rate-limited resend action. A resend
  failure must explain whether the wait limit, Pipeline Credit gate, or provider
  blocked delivery; it must never imply a new code was sent.
- Step 3 is optional at the front door and should explain that stronger checks
  such as bank/wallet, driver licence, passport/selfie, NIN, or other regional
  IDs can raise founder assurance later without blocking basic community setup.
- Passport/selfie evidence may be recorded as photo identity-continuity
  evidence before a live provider is connected. The UI must not claim provider
  verification until an actual provider or review decision exists.
- After Step 3, show CommunityCreatedPage.
- Then return to SignInPage or allow Open Community Home after sign-in.

## JoinRequestMembershipPage

Purpose:
Accept an invitation to an existing community using that community's saved
admission rule.

Must show:
- invite code or community code input
- requester name, phone number, and country
- recorded community setup/governance note when the invite preview provides one
- rules/admin-review acknowledgement before submit only when the selected
  reviewed mode requires it
- a mode-aware primary action: Accept invite for instant admission or
  Request access for reviewed admission
- privacy, membership, and verification boundary

Must not ask for:
- a joining reason
- a written note
- a voice note
- work, birth, or residential details at the entry gate

Phone-first rule:
- Open with one compact `You're Invited!` card that resolves the authoritative
  community name and inviter from the invite preview. Use one welcome sentence,
  one truthful mode-aware joining action, and a visually secondary existing
  member Sign in action.
- On phone, move the formal invitation note, membership boundary, expiry,
  governance context, and safety explanation into one collapsed `Invitation &
  safety details` disclosure. Keep required consent visible when it blocks
  submission.
- State `Free to join. No payment required` on the compact invitation surface.
  Do not imply instant membership when the saved admission mode still requires
  review or voting.- Show community, inviter, expiry where known, the saved joining rule, one
  short membership/verification boundary, and the next action.
- A fresh invite must show Sign in and the mode-aware action before the
  requester fields. Tapping it must visibly open and move to the Full name,
  Phone number, and Country fields; it must not appear to do nothing while the
  form sits off-screen.
- Full name requires the name the person is known by. A family name should be
  added where possible, but a legitimate one-part name must not leave the main
  action disabled or block submission.
- If any required field is still missing, tapping the main action must explain
  the missing information in the visible form area; it must not behave like a
  dead button.
- Resume the form automatically only when the phone holds real requester input, not merely because the invite link was opened before.
- Keep the full invite note collapsed. Hide promotional invite artwork, repeated evidence chips, and the official footer from the first phone surface.

After submission:
- instant_invite: create active membership immediately. Existing identities
  enter Community Home; new identities receive a GSN ID, set a password on
  Activate Membership, are signed in, and enter Community Home.
- admin_approval: keep the request pending until an admin accepts or rejects it.
- community_vote: keep the request pending until the required member vote;
  admin override is available only when the saved community setting allows it.
- Membership confirms belonging only. It must not be presented as identity
  verification, financial approval, endorsement, or a trust decision.
- Each newly generated invite snapshots the joining rule. Changing the
  community rule retires active links so recipients cannot receive a silently
  changed contract.
- Personal instant invitations remain single-use. An explicitly generated
  Community QR is reusable for many people and follows the same saved joining
  rule; in instant mode, every scanner moves directly from the first form to
  Activate Membership with their own generated GSN ID.
- If an already accepted member reopens the invite before creating a password,
  show `Membership accepted - account setup not finished` and one `Finish
  account setup` action. Do not call the request pending and do not send the
  member to Community Home before protected password creation and sign-in.
- A GSN ID is an identifier, not password-creation proof. A legacy approved
  member whose old request has no activation grant may recover only through the
  authenticated, supervised community-admin assistance flow bound to that exact
  request and membership. That recovery must not claim phone verification.

## CommunityHomePage

### Owner-approved compact photo identity reference - 2026-11-17
- On phone, show the selected community photo first, then one flat white identity panel with role, one-line community name, member count, active status, `Invite members`, and `Share`.
- Remove the repeated thumbnail and the exposed Community ID/Copy row from this first phone surface. The Community ID remains available on wider-screen facts and through existing community records; invite and share behavior is unchanged.
- Preserve the selected-community data source, truthful count/status, optional positive `Available now` balance, Bulletin order, routes, permissions, and all deeper disclosures.

### Owner-approved Pipeline Credit placement correction - 2026-11-12
- Do not surface the member's global Pipeline Credit balance on Community Home. Community Home is selected-community context and would risk implying that the balance belongs to that community.
- Dashboard Identity Passport owns the single primary global balance status.
- Preserve the existing Community Home structure, Bulletin order, actions, permissions, and frozen button inventory.

### Founder-approved static lighting refinement - 2026-11-07
- On authenticated phones, keep one shared deep-navy stage and readable static lighting on the existing selected-community identity hero and Bulletin only.
- Give only Invite, Share, and Open notice a quiet static action edge. Keep secondary actions, switcher, attention, and authority-gated administration calm and unchanged.
- Preserve selected-community facts, Bulletin behavior, section order, disclosures, action geometry, routes, permissions, and data.

Purpose:
Member view inside one selected community.

Status: CLOSED/FROZEN as of 2026-10-15, with the product-owner phone-layout amendment approved on 2026-10-30.

Canonical rule:
- Community Home answers `which community am I inside right now?`
- My GSN / Profile answers `who am I across GSN?`
- Marketplace answers `what can I do/find inside this selected community marketplace?`
- Shop Control answers `how do I manage my shop and Spotlight?`
- Community Domain answers `how do authorised operators administer the domain?`

Must show, in phone-first order:
- selected community identity hero
  - community name
  - on phone, a photo-led community cover followed by one flat white identity panel; use the selected community image when available and the approved community-market fallback otherwise
  - on phone, keep role, a one-line community name, member count, membership status, Invite members, and Share on the compact first surface; do not repeat the community thumbnail or expose Community ID/Copy there
  - on wider screens, keep the compact two-column fact grid directly after the name
  - real active-member count from the membership record; missing count data must say `Count unavailable` and must never be converted into zero
  - stable community reference / global ID labelled `Community ID`
  - signed-in member role labelled `Your role` and active membership labelled `Membership`
  - selected-community `Available now` balance only when the connected effective balance is greater than zero
  - one small `Invite` action inside the hero
- tapping `Invite` opens one recipient-name field and one `Send invite` action
  - the signed-in member is attached automatically as inviter
  - the recipient name is required and attached to the personalised join link
  - sending opens the device share sheet; clipboard fallback copies the full personalised message
- Community Bulletin immediately after the identity hero
  - one compact live announcement presentation
  - one obvious circular `+` in the Bulletin header opens the existing announcement composer for every member currently authorised to post or submit for review. Do not hide creation inside Admin area or duplicate it there. The `+` performs no write until the member completes the existing composer
  - after posting, confirm the exact destination community and say that only members of that community can see the announcement; DemandBox voice-request confirmation must explicitly say it appears in DemandBox, not the Community Bulletin
  - the existing announcement composer may add one optional voice note of no more than 60 seconds. A member may post text, voice, or both; when voice is used without typed text, the compact board summary truthfully says `Voice announcement`
  - the Community Announcement composer uses one writing/recording box. Paperclip, microphone and Continue sit inside that box; Continue prepares the draft and never publishes it. The paperclip opens one compact menu for the existing photo/video, document, public link, choice poll, availability, board-duration, public-QR and notice-settings capabilities. Selected options return as compact summaries. Final publication remains only in the fixed `Post notice` footer action. Do not add standalone Event or Location actions until an existing announcement contract supports them
  - the composer keeps its white writing surface dominant while using the shared authenticated cyan-violet frame for orientation. Attachment choices use restrained, distinct colour families for recognition; only the active Continue and final publication actions receive strong neon emphasis. Disabled publication, Cancel and explanatory controls remain quiet
  - on Android and iPhone widths, that composer must remain within the viewport, grow its writing area only to a bounded height, keep microphone and Continue reachable, preserve a scrollable message/options area above the sticky final actions, describe recording/uploading/submitting states plainly, and synchronously reject repeated final taps. A completed voice recording remains an audio attachment and does not depend on transcription
  - voice uses the existing member-posting and officer-review rules. A pending member recording is available only to its sender and authorised community officers; approval moves that same attributed recording onto the published notice without changing its speaker
  - authenticated playback is deliberate through `Listen` for active members of that selected community. Public playback exists only when the creator enabled the existing public announcement link and only while that notice remains unexpired
  - all opened voice-note playback surfaces use the shared compact GSN waveform control instead of browser-native audio controls. Playback is the dominant action; elapsed and total time remain visible without expanding the card
  - on phone, a posted voice message uses the waveform itself as the compact visual representation. Keep attribution, duration and the quiet sender-only delete action, but do not wrap the waveform in another large labelled audio card
  - the exact voice sender may permanently delete the recording. Playback stops immediately, while the notice text, sender attribution, review record, and Community Memory remain; private media cleanup is bounded and reference-aware
  - sender deletion is a small quiet `Delete` action beside the recording metadata, never a full-width primary-looking row. It must still open the explicit two-step permanent-deletion confirmation
  - on phone, use one short `Bulletin` header without a repeated `Community` prefix or notice-kind pill
  - on phone, show the notice source, a two-line preview, and one `Open notice` action; opening it reveals the full notice plus a compact chooser. Keep `Respond`, `Contact`, `Share or open QR`, `Attachment`, `Announcement details`, and authorised `Admin records` separate, and allow at most one of those sections to be open at a time
  - the existing announcement composer may optionally add one custom-choice poll question with two to seven unique choices, choose one-answer or multiple-answer behavior, and set `Community members only` (default) or `Anyone with the announcement link`; this poll is separate from the existing Yes/Maybe/No availability control
  - public-link audience automatically enables the existing public announcement/QR package; it does not create another announcement or sharing engine
  - entering more than 50 words must not leave `Post notice` silently disabled: GSN uses the first 50 words as the compact board preview and preserves the complete entered message as full notice text within the 600-word limit. Duplicate status facts stay behind one closed `Notice settings` row. For a successfully published public package, close the composer and open that exact notice's existing detail panel so `Share announcement` is immediately reachable; a review-pending submission does not expose sharing
  - a respondent taps the permitted choice or choices and then presses one `OK` action; no written reply is required. A member's latest submitted set replaces their earlier account response; a public respondent's latest set replaces the earlier response for that hashed random browser token
  - the expanded authenticated notice shows aggregate totals per choice and one response total; in multiple-choice mode one response increments every selected choice but counts once in the response total
  - authorised community admins may deliberately open an admin-only `Poll roll call` when follow-up is necessary; member names stay collapsed and private, while public-link responses appear only as anonymous counts and never enter the member roll call
  - the detached public package must not expose member lists or admin roll call; after any valid permitted poll response, show aggregate choice totals and the explicit browser-response accuracy boundary for public polls
  - on phone, show only the most meaningful current timing status on the default Bulletin surface; preserve the complete red/amber/green `Now`, `72h`, and `Clear` counts behind `Announcement details`. Keep the larger Community Pulse explanation/actions and calendar tile off the default phone surface
  - keep up to the last 10 expired items reachable through one closed `Previous announcements` disclosure; do not expose the history by default and do not silently discard it from the member surface
  - no Ask Community / market-need records in the Bulletin by default
- Needs your attention must not repeat ordinary-member notice acknowledgement or response actions already visible in the immediately preceding Bulletin
  - distinct officer bulletin review work may remain when approval is genuinely waiting
- compact destination handoff group
  - on phone, do not expose the former two-column shortcut grid for `Community Marketplace`, `Members`, `Support & Opportunities`, and `Community Events`
  - keep `Manage shop`, `Finance`, and `Trust` behind one closed `More community tools` disclosure on phone
  - on wider screens, retain the established Marketplace, Manage shop, Finance, Support, and Trust handoff rows
- compact community switcher
  - collapsed by default
  - hide the switcher when the member has only one accessible community; show it for multiple communities or inaccessible route recovery
  - ordinary member communities only dominate the opened switcher
  - route changes/select changes must reconcile against `listMyClans`
- one collapsed Admin area only for verified authority
  - Bulletin posting/settings/review
  - join requests
    - phone entry leads with the exact person named by the notification `request_id`, followed by the person's name, phone, inviter, one progress line when voting applies, and the decision
    - the focused person card uses one text-only state line; do not repeat `Waiting` in a second icon badge beside it
    - keep phone and inviter in compact labelled rows, and show a truthful compact no-vote explanation instead of asking `Should this person join?` when the signed-in viewer cannot answer
    - use `Waiting`, `Accepted`, and `Not accepted`; the focused phone decisions are `Approve`, `Ignore for now`, and `Disapprove`
    - `Ignore for now` records the existing neutral answer, closes that member's attention item, and remains changeable while the request is still open; after any saved answer, the still-pending committee request must not reappear as that reviewer's Dashboard Attention Guide task
    - joining-setting names are `Instant Join`, `Admin Approval`, and `Committee Voting`; do not replace them with indirect descriptions
    - do not expose request numbers, invite codes, Community IDs, GSN IDs, QR policy names, approval jargon, or internal role labels on the default surface
    - keep joining settings, completed decisions, refresh/navigation, and the full legacy workspace closed after the active decision; the full workspace remains reachable through `Advanced view`
    - preserve all backend authority, multi-person agreement, safety checks, and private password-setup controls beneath the plain language
  - Community Domain controls only when `/community-domains/my` reports `viewer.can_admin` or equivalent for the selected community/domain

Rules:
- `/app/community/:clanId` must not silently render a different stored selected community. It must verify the route param against `listMyClans`, select/reconcile when accessible, and show a truthful inaccessible-community state otherwise.
- Community Home must not fetch, rotate, synthesize, or render live Spotlight media/feed.
- Community Home must not expose Free Spotlight, Subscription Spotlight, Paid Repost, Vault controls, Merchant Release, Shop Gallery Tools, guided Spotlight chooser, or shop-readiness routing as first-screen controls. Use `Manage shop` as the Shop Control handoff.
- Community Home must not fetch `getPoolMeSummary` or present cumulative finance in the identity/status area. It may fetch `/pool/me` for the selected community and show one conditional `Available now` fact when that effective balance is greater than zero. Finance remains the owner of the full money record.
- Community Home must not expose a full cross-community portfolio; My GSN owns cross-GSN/community identity orientation later.
- Community Home must keep admin/officer controls collapsed and separated from ordinary member flow.
- Secondary details stay collapsed, grouped, or represented as compact rows.
- Visible guidance must describe the user's next action in ordinary language. Do not expose internal terms such as `lane`, `record`, `officer review`, or `verification/work evidence` when `form`, `announcement`, `admin approval`, or a direct action sentence is accurate.
- The no-community state must plainly say that the member has not created or joined a community yet, while keeping Create Community, Join Community guidance, First Circle, Community Domain, and Dashboard recovery reachable.
- Every selected community must expose one compact hero invite action. The inviter is automatic; only the recipient name is entered before sending.
- On phone, the selected-community identity must rely on the community name and status badges instead of repeating a context paragraph.
- On phone, the authenticated app shell owns the page title/navigation; Community Home must not add another route-level Back/title strip or repeat the `Community Home` label inside the identity hero.
- On phone, the secondary-tools, switcher, and Admin disclosures use their action row as the card; do not wrap each row in another visible card.
- Do not show numerical strength, interaction density, community finance standing, or trust-in-community metric boxes on Community Home. The signed-in member's own selected-community `Available now` amount is the only approved conditional money fact in the hero.
- Do not expose long owner, spotlight, trusted-circle, or shop-control manuals inside Community Home.

Role states to support:
- Member
- Shop owner
- Officer/admin
- Community Domain admin
- Pending/verified identity user

Empty states to support:
- no community yet
- inaccessible route-param community
- one community selected
- multiple selectable communities
- missing display name
- no live Bulletin item
- Bulletin attention / no attention

Deferred deeper surfaces:
- My GSN / Profile for cross-GSN identity and full community portfolio.
- Community Domain / Command Center for deeper authorised operator workload.
- Shop Control for shop, Spotlight, Vault, merchant release, and shop readiness.
- Marketplace for one-community needs, directory, provider connections, and action handoff.
## CommunityDomainDashboardPage

Purpose:
Operate a purchased or provisioned institutional Community Domain after the
domain exists.

Must show:
- Community Domain identity hero
- domain name/code, display name, owner, status, verification state, and renewal
  state as compact facts
- for an owner with no linked domain, a Community Domain dashboard start that first shows a guided setup path; name reservation, local community anchor, payment, and verification must wait inside that guided sequence or the quieter More setup tools drawer, not before it
- inside the guided setup card, place the one current-step primary action before the six progress tiles so the required next action remains inside the first phone viewport
- identity setup starts with the responsible signed-in GSN identity/personal page, then a domain-code availability check and Save checked name action, then a plain category package choice such as School, Church, Charity / NGO, Association, or Other
- category packages stay gated until the GSN identity and available domain name are ready; once selected, the package collapses to a summary with an Edit package action instead of exposing every category permanently
- prepared categories hide raw type/template fields, and only Other asks for manual description or support help
- after category selection, setup step titles, notes, and examples should speak in that package language, such as campuses/classes for School, branches/ministries for Church, programmes/beneficiaries for Charity / NGO, and committees/members for Association
- inside the setup workbench, the page must recommend continuing the active setup step first and keep Access as a secondary exception for locked editing or setup-editor authority
- inside the secondary setup overview, Next setup must be recommended before reference views, with stages and views kept behind closed selectors
- inside Structure focus, the Structure map must be recommended first before Readiness or Rollout selectors
- inside Services focus, Readiness must be recommended first before Local rules or Trust selectors
- inside Members focus, Member readiness must be recommended first before Roster control
- inside Roster control, Summary must be recommended before individual member status changes
- inside Setup access, Summary must be recommended before changing setup editor authority
- inside Billing jobs, Code & evidence must be recommended before account setup, steps, or readiness diagnostics
- inside Billing pay-in account, Summary must be recommended before account setup
- inside Billing Code & evidence, Reference must be recommended before code generation, settlement checks, or evidence upload
- inside Operating summary, Do next must be recommended before status, allowance, or permissions
- inside Activity recording, Record must be recommended before catalogue or recent activity views
- inside Beneficiary outcomes, Record must be recommended before recent outcome views
- inside Director report summaries, Overview must be recommended before membership, evidence, or delivery
- inside Sponsor summaries, Overview must be recommended before evidence, delivery, or export
- inside Official Board notices, Recent notices must be recommended before posting a new notice
- inside Structure planning, Rollout must be recommended before activity or group readiness
- inside Trust/Evidence readiness, Records must be recommended before release, relay, notification, or mobility
- inside Service readiness, Services must be recommended before settings, economy, or presence
- inside Service boundary rules, Exchange must be recommended before privacy, setup, compliance, or appeals
- inside Billing readiness, Lifecycle must be recommended before capacity
- inside Identity readiness, Domain identity must be recommended before profile, bridge, or affiliation
- inside Governance readiness, Review pulse must be recommended before delegation or coverage
- after the launch/setup checkpoint is saved, the page must visibly mark the setup checkpoint as completed and show one state-aware next task, such as connect Community Home, turn on Member Invites, or build the first circle, instead of exposing all governance surfaces
- one command surface that first shows the guided setup path
- after the owner opens `More setup tools`, the drawer must first restate the current guided setup step and one action back to that step, then show four secondary governance stages: Set up the institution,
  Organise people, Run the community, and Advanced governance
- each governance stage exposes six inner actions only after that stage is
  selected
- blocked stage actions, such as First Circle before Community Home link or owner/admin-only actions for ordinary members, must explain the blocker in place instead of becoming silent disabled buttons
- Set up the institution actions for domain name reservation, community linking,
  identities/profiles, owner authority evidence, subscription/package status,
  and launch readiness
- Organise people actions for first circle, roster, departments/units,
  placement readiness, access requests, and delegated setup editor authority
- Run the community actions for marketplace, official notices, attendance,
  response QR, collection QR, and real-life activity records
- Advanced governance actions for readiness, feature policy, director summary,
  sponsor report, all operating areas, and save/lock package handoff
- inside Governance jobs, a numbered work path must come before deeper selectors:
  check readiness, handle access, record evidence, then review reports
- inside Director summary and Sponsor report, report output controls must follow
  a guided report path: read boundary, review facts, check delivery, then
  prepare PDF or sponsor-safe copy last
- inside Operating summary, a direct active-domain path must appear before
  secondary selectors: do next, check status, check allowance, then review
  permissions
- inside Record evidence / Real-life record, activity and beneficiary outcome
  records must show their staged path before secondary step changers
- inside Beneficiary outcome recent records, Summary must be recommended before
  confirmation, contact, delivery, or receipt
- school-specific Real-life record tools must expose one selected work area at a
  time: readiness, notices, fees, contacts, or attendance
- where Community Finance collections are enabled, a compact governed QR or
  payment-instruction row for offerings, donations, levies, registrations, or
  support appeals
- for church/religious-body domains, a compact real-life record workflow packet
  for programme attendance, live QR attendance, after-meeting response QR,
  pastoral/welfare follow-up, member belonging, department service/handover,
  and contribution memory
- where Announcement Board is enabled, an explicit public message QR option
  for public-safe sermon topics, message of the day, programme themes, or
  short preaching notes
- where Demand Box is enabled, a governed Response QR option for questions,
  feedback, needs, suggestions, concerns, testimony/benefit notes, and
  private follow-up requests after meetings, church services, programmes,
  workshops, or announcements
- for church/religious-body domains, a governed Church Summary PDF option that
  summarizes recorded official messages and programme workflow records for a
  month, year, or selected period
- for church/religious-body domains, a compact dismissible Service guide nudge
  that can prompt the next step after message QR, live attendance QR, offering
  QR, response QR, and month-end summary activity without exposing every tool
  at once
- clear route back to Dashboard or Community Home
- empty states for draft, pending activation, active, expired, suspended, and
  closed domains

Rules:
- This page is the institutional operating surface. It must not replace
  CommunityHomePage, which remains the lightweight selected-community home.
- The first screen must not expose every operating area at once. For no-domain entry, do not show a separate path selector before the dashboard start. Follow the
  guided governance-folder rule: one identity hero, one guided setup path, one secondary tools drawer, four
  stages after More setup tools opens, one selected stage, and one opened work area
  at a time.
- Before launch, the guided setup path is primary and Set up the institution is a secondary tools stage. Billing,
  verification, and final activation remain separate even when they are reached
  from that stage.
- After launch, Run the community may lead to the linked Marketplace while Set
  up the institution, Organise people, and Advanced governance remain available
  as quiet stage choices behind More setup tools.
- Save/checkpoint actions may preserve draft progress, but a real governance
  lock or unlock must depend on backend owner/admin/delegated-authority checks
  and recorded history, not only frontend hiding.
- Save / lock package must save a setup checkpoint before launch-readiness
  handoff, then owner/admin must create a server-side governance package version
  with a package hash from the active `domain.feature_policy` and current domain
  setup snapshot. If setup editing is locked, it must route the user to owner/admin
  authority request instead of implying a local password or self-unlock. Later
  authorised changes create a new package version; the previous package is not
  silently mutated.
- Governance handover must be owner-locked and delegation-last. The owner must
  confirm the governance package, service switches, and delegation package before
  handover. Delegation powers are owner choices recorded inside governance; GSN
  must not hard-code a blanket refusal where an owner deliberately delegates
  membership, notices, billing administration, collections administration, or
  operating work. Later edits to locked governance must use owner-signed action
  review approval and package version history, not cloned accounts, hidden
  passwords, or silent local unlocks.
- A branch, campus, parish, line, class, committee, ROSCA circle, or welfare
  group should normally be represented as a `CommunityNode` or activity group,
  not a separate domain, unless it needs separate billing, public identity, or
  high autonomy.
- Marketplace is optional for non-market institutions, but economic activity
  must remain possible where real life needs it: approved vendors, member shops,
  ROSCA, welfare, fundraising, jobs, services, and trusted procurement.
- Governance actions must use scoped roles and policies. A node admin should
  see only the work their role can handle.
- Governance jobs must remain step-first: use the numbered governance work path
  for normal work, and keep deeper stage/job selectors secondary.
- Real-life record capture must remain staged: activity uses Person, Activity,
  Evidence; beneficiary outcome uses Person, Change, Evidence. The visible path is
  primary, while Change step is a correction tool.
- School governance packet details must not appear as a full dashboard dump.
  Use the selected school work area first, then reveal only the matching details.
- Access request UI must explain approval and apply as two separate actions:
  approve records the governance decision; apply membership actually adds the
  person only after the approved review is ready.
- `needs_changes` reviews are requester follow-up, not pending reviewer work.
- Payment, package quote, and renewal status must not be shown as verification.
- Offering, donation, levy, or registration QR codes must be shown as governed
  collection instructions only. They must not imply GSN custody, payment
  confirmation, bank approval, or impact evidence.
- Church real-life records may preserve pastoral care, welfare follow-up,
  member belonging, programme attendance, department service, and contribution
  memory, but must remain workflow/evidence records. They must not replace
  pastoral counselling, safeguarding duties, spiritual authority, payment evidence,
  or beneficiary outcome confirmation.
- Message QR pages must not expose member lists, open public comments,
  collect money, prove attendance, or replace the pastor/domain leader as
  the authority over the message.
- Response QR pages must require signed-in GSN identity, must not expose the
  responder list publicly, and must treat WhatsApp as a share/follow-up
  preference only. GSN remains the official response record.
- Response QR is governed by the Demand Box feature policy. If Demand Box is
  off for the domain, response QR creation and public response access must be
  blocked.
- Church Summary PDFs may summarize recorded sermon-topic/message notices,
  public QR message counts, programme attendance, live QR attendance,
  after-meeting response/question/need/follow-up counts, pastoral follow-up,
  department service, and contribution-memory records. They must not judge
  doctrine, expose private pastoral notes, prove attendance, prove payment,
  or certify unrecorded activity.
- Expired or suspended domains may keep readable history for authorized users,
  but paid operating actions should explain the renewal or suspension blocker.
- Public-safe information must stay separate from private member lists, node
  membership, finance records, evidence attachments, and action-review details.
- Public/member QR surfaces should avoid exposing raw receiving account details
  where a scannable instruction can carry the payment route safely.

Sermon/message attachment guardrail:
- Current public message QR supports short public-safe text, not durable sermon
  file upload/download.
- Future sermon attachment QR may support PDF/DOCX/TXT or image attachments,
  but each attachment must have a hard size cap, recommended default `10 MB`,
  and the UI must show the cap before upload.
- GSN must not silently cache sermon files into permanent phone storage. A
  member may download/open the file on their device and delete it later; the
  app should avoid offline auto-save unless the member explicitly chooses it.
- Large audio/video sermons should be external links or a separately governed
  media/storage product, not hidden inside the notice QR feature.
- Do not label the domain verified unless backend verification status proves it.
- Do not expose legal, payment, loan, or transaction authority beyond what the
  backend route and policy state actually allow.

Primary action:

```text
Follow the guided setup path first; use More setup tools only when you need one governance stage and one inner action.
```

## MarketplacePage

### Founder-approved static lighting refinement - 2026-11-07
- On authenticated phones, keep one shared deep-navy stage and readable static lighting on the existing community identity hero, Needs, Shops & Services, Matches, and suggested-next-step cards.
- Give only the existing front-door invite, need, directory, matched-shop, and suggested-next-step actions a quiet static edge.
- Keep deeper money, support, links, trade, ROSCA, and administration surfaces calm and unchanged.
- Preserve lane order, neutral discovery, matching boundaries, action geometry, routes, permissions, and data.

Purpose:
Operate one selected community/marketplace.

Must show:
- selected community / marketplace identity
- current member context inside that marketplace
- compact community trust front desk before the work lanes, using existing
  safe facts such as Community ID, local trust, trust evidence count, visible
  members, visible shops, and active support records
- no more than four primary work lanes first:
  - Money Pool
  - ROSCA
  - Support Request
  - Trade Evidence
- compact trust/status signal for this marketplace
- compact shop review status when a community governance profile marks listings for review
- member shops/products that require admin approval submit to a Marketplace listing review queue instead of going live immediately
- community officers review pending Marketplace listings from the Official Board lane and can approve or reject each submission
- Marketplace listing review prompts/results create Action Inbox rows and are Web Push eligible only when Web Push is configured and the user has an active subscription
- a clear way to return to Community Home or Dashboard

Rules:
- Marketplace is the operational nucleus for one selected community, not a
  dumping ground for every finance, trust, shop, support, demand, and link tool
  at once.
- The first screen must act as a guided front desk.
- If no community is active, the blocked state must explain the real-life
  meaning of choosing a community before listings, shops, demand, money, and
  trust work can safely continue.
- Money rail, support-request, trade-evidence, and public-link or repost
  blockers must use shared real-life meaning guidance before a member moves
  money, asks supporters, records trade evidence, or shares outward links.
- Trust context must appear before operational choices so the page reads as
  community trust infrastructure, not generic commerce.
- The trust front desk should use safe wording such as `recorded community
  context`, not `verified community context`, unless the selected community has
  an explicit protected-domain verification state.
- Open only one major lane as the main visible work area at a time.
- Every selected-community Marketplace must show one direct `Invite someone` action without requiring search or opening `More things you can do`. It opens the shared compact Copy/Share card; receiver and relationship personalization remain optional and collapsed.
- On phone, Invite someone must lead with Community QR using the existing Reviewed community access policy. One QR may serve many applicants, each request still requires community approval, and Community Domain is not required. Keep Invite one person instead collapsed beneath it, keep the relationship questionnaire off the phone surface, and keep the long public-link meaning guide off this focused task.
- On phone, the Marketplace identity uses a photo-led selected-community hero with the community name, Community ID, active status, and the short line Buy, sell, support and grow together in our community. The first market cards use the friendly headings Demand Box and Shops & Services, with short direct guidance; technical tags and raw counts stay off the first surface.
- Owner-approved compact Demand Box refinement as of 2026-11-26 supersedes the older Needs / Demand card geometry: use one inline `Post a need` action, real `All requests` and `My requests` handoffs, one highlighted request on the Marketplace phone surface, an optional request image or deterministic Demand Box icon, one concise Shop/product match, and one compact action row for `Open shop`, `Buy now`, and `Chat`. `Chat` must open the selected DemandBox conversation; secondary request metadata remains in DemandBox rather than an exposed nested details card. Additional requests and matches use compact count handoffs instead of more stacked cards. Desktop retains its fuller request detail and provider presentation.
- Owner-approved phone order as of 2026-10-30: photo-led Marketplace identity,
  direct Invite someone, Needs / Demand, two-card Shops & Services preview,
  three compact actions (Browse shops, Support members, Share a resource), then
  the compact suggested next step. On phone these items stack as full-width rows
  rather than narrow side-by-side columns, so enlarged Android text cannot crush
  words or clip controls. Desktop may retain the fuller workbench, but
  foldable/open phone states must use the same compact contract as closed phone
  states.
- Owner-approved 2026-11-07 Marketplace member-row refinement: the opened
  Shops & Services directory may lead with one compact selected-community
  member roster. Search is limited to the already loaded community-member
  payload, rows use the saved profile portrait or initials, and ten rows appear
  per page. Tapping one row opens one focused member panel rather than exposing
  every action inline. The panel may hand off to the existing member-witness
  record/request flow with that member preselected, open the member's existing
  Public Shop, and show confirmation settings only to an authorised community
  manager. Marketplace must not invent or expose manager-protected
  confirmation availability such as Receiving/Paused. A direct Confirm I know
  this member handoff must open a focused selected-member task with one record
  action and a Marketplace return; it must not expose the full manager settings
  workspace. On compact phones, opening this member lane replaces the Marketplace
  front desk until Back is used. Selecting one member replaces the list with that
  member's focused panel. The bounded Shops & Services directory remains present
  as a closed secondary disclosure, and focused confirmation returns to the same
  member lane rather than the Marketplace root. The existing bounded server-side
  Shops & Services directory,
  neutral ordering, filters, routes,
  permissions, evidence rules, and backend contracts remain unchanged. Static
  cyan-violet neon may frame this roster; flashing or global neon is forbidden.
- Marketplace shop discovery must remain bounded at scale. The first surface
  shows no more than two shop previews; See all shops opens a search-first
  selected-community directory that requests at most 20 compact rows at a time.
  Search, offer availability, and contact-readiness filters run on the server,
  and Show 20 more uses an opaque cursor. The phone must never download or
  render the complete shop catalogue, silently search outside the selected
  community, or mix paid Spotlight placement into neutral directory order.
- Marketplace first-surface wording must explain member tasks rather than the
  implementation. Use `open requests`, `may be able to help`, `possible
  matches`, `shops`, `your recorded money here`, and direct verbs such as
  `links to share`, `promote a shop`, and `record a trade`. Do not expose
  `request lifecycle`, `provider connections`, `shop faces`, `local net
  position`, or `scoped` language to members. These wording changes do not
  alter DemandBox ownership, provider-match order, neutral discovery, finance
  calculations, permissions, or route handoffs.
- The Demand Box heading may expose one compact + Post a need action only when the authenticated member's community list contains the selected community and community policy permits DemandBox. A route parameter alone is not authorization. It opens and focuses the existing DemandBox request form with the selected community and an explicit origin/back path. Opening the shortcut creates nothing and must not enable relay consent, cross-community reach, paid capacity, or any other governed option.
- Promote in another community remains the existing paid Network Repost
  workflow, not a new advertising route. Shop Control must open it with an
  explicit trusted source; a naked hash still must not expose the
  finance-adjacent panel. On phone, the focused task uses one state-aware
  What to do next path: choose one public shop item, choose a permitted
  community and duration, get or refresh the exact payment code only when
  credit is missing, then Publish promotion. Other marketing routes and
  technical credit detail stay secondary. Product identity, target
  suggestions, paid credits, proof review, pricing and placement permissions
  remain unchanged.
- Shop Control `Trade records` must open the existing Marketplace Trade
  Evidence task with an explicit trusted source. A naked hash must not expose
  the protected task. On phone, the task uses the member-facing `Trade
  records` name, leads with one state-aware `What to do next`, and keeps the
  current record's three truthful outcome choices in the first viewport.
  Record creation/refresh, history, event update, private evidence paper and
  event trail remain available behind one closed `Records, updates & evidence`
  disclosure. Desktop retains the complete open workbench. Parties, terms,
  evidence events, derived outcome truth, permissions, privacy, APIs and the
  non-custodial GSN boundary remain unchanged.
- When a stage or lane opens, unrelated stages and lanes must visually step back until the user
  finishes, pauses, or returns to the lane chooser.
- Money Pool, ROSCA, Support Request, and Trade Evidence must be stabilized
  lane-by-lane, with outside launcher, target section/hash/open state, inner
  buttons, fields, copy, and pictograms audited before moving to the next lane.
- ROSCA cycles must be named and member-scoped. Do not assume every community
  member belongs to every ROSCA cycle. A marketplace may contain multiple ROSCA
  cycles with different contribution amounts, currencies, and frequencies.
- ROSCA cycle membership must be selected from the current community membership
  list. Cycle alerts and reminders should target selected cycle members, not the
  whole community by default.
- Cumulative Finance belongs to Finance. Full Trust Passport evidence belongs
  to Trust Passport. Shop editing belongs to Shop Control. Marketplace may link
  or summarize those areas but should not expose their full internal workload.
- Use stable real-life pictograms or deterministic SVG marks. Do not use weak
  emoji-style marks for core marketplace lanes.

## DemandBoxPage

Purpose:
Let one member publish and manage a personal need inside a selected community,
then deliberately ask GSN to check another authorised community when current
same-community supply has no reliable match.

Must show:
- the selected community context;
- one clear `Post a need` action;
- legacy `Ask Community` deep links and records remain supported through the
  existing DemandBox route and queue lanes, but do not compete with the first
  surface's general-purpose action;
- governed queue lanes and the member's own open requests;
- up to three reliable current supply listings when available;
- on the requester's own open community-visible request, one compact
  `Expand search` card only after the supply check succeeds with zero current
  reliable matches;
- a clear fulfilled/cancel path;
- relay policy controls only for authorised community owners/admins.

Rules:
- Founder-approved 2026-11-07 phone-front refinement: the authenticated shell
  uses the visible title `Demand Box`, restrained static cyan/magenta neon on
  the header actions and selected Marketplace bottom tab, and keeps the full
  five-tab authenticated bottom rail visible. The first surface shows the
  selected marketplace in one gold-accented row, the approved generic human
  market photograph with the GSN `People helping people` promise, then only
  `Post a need`. Legacy Ask Community routes remain supported but are not shown
  as a competing first-surface action. The photograph is identity scenery only,
  never a requester, provider, match, availability, recommendation, or
  evidence claim. Do not add animation, flashing, a new navigation system, or
  a global companion card inside this focused route.
- Owner-approved 2026-11-26 DemandBox entrance search correction: on phone, the existing request search becomes one compact control in the same two-column row as `Post a need`; it must not remain as a separate full-width field above `All requests` / `My requests`. The compact placeholder may say `Search`, while the accessible name remains `Search requests`. Search filtering, request counts, queue tabs, all seven direct queue contracts, posting, selected-community context, desktop behavior, permissions, APIs and backend contracts remain unchanged.
- Founder-approved 2026-11-22 Phase 0-1 matching correction: an opened request
  shows up to three reliable listings immediately, without a second `View
  matches` disclosure or another form. The complete request message, protected
  voice and reply surface remain dominant. Results use the existing
  `find_supply_for_demand()` authority and existing Shop/product destinations.
  Relevance considers product title and description evidence, selected-community
  relationship, area compatibility and recency; the selected community receives
  a preference but does not hide a more relevant result from an already
  authorised wider-community relay. Shop-name context alone is insufficient to
  surface a result. Fewer than three results must be shown when evidence is
  insufficient.
- Owner-approved 2026-11-26 match-card correction: each matched product
  description card contains one `View shop` action for every authorised viewer.
  The expanded `Ask seller` conversation does not repeat it. Existing Shop
  destination, source context, attention tracking, seller contact, Protected
  Trade, permissions and matching authority remain unchanged.
- Founder-approved 2026-11-27 community Demand Box sales-first correction:
  when the requester opens a reliable existing Shop-product match, a priced
  active product leads with `Request to buy` and an unpriced active product
  leads with `Request quote`; `Ask seller` remains a secondary enquiry and
  writes no purchase intention. The primary action opens one compact,
  write-free check for the exact product, quantity and Collection, Delivery or
  `To be agreed`, separating request, agreement, payment report and bank
  verification. Explicit confirmation revalidates the live demand, match,
  product, Shop, ownership and requester before atomically attaching the saved
  product and terms to the existing community request, adding one buyer message
  to its existing private participant thread and sending one actionable seller
  notification focused on that conversation. Retry uses the same client key;
  replay creates no additional request, message or notification, and changed
  unsaved selections do not amend persisted terms. Both participants reopen the
  exact product/Shop context and continue through the existing seller-issued
  Trade Record, direct-seller payment reporting and Merchant Verification
  fulfilment. This uses existing request activity storage and introduces no new
  request, commerce engine, schema or migration. A general responder with no
  validated Shop product remains private conversation only; GSN must not invent
  a product, Shop, availability, price, agreement or transaction context.
- Match copy must say `Relevant listings to check` and must label each item as a
  listed offering whose availability and suitability are not confirmed.
  Community relationship is context only; it is not professional verification,
  endorsement or guaranteed trust. An active listing must not be described as
  confirmed stock, a capability statement as a verified qualification, or a
  community member as a guaranteed provider.
- The queue exposes only `All`, `For you`, and `Yours` first. `Tagged`,
  `Questions`, `Urgent`, and `Need types` remain reachable behind one
  `More filters` disclosure. All direct `?queue=` routes remain supported.
- Phone request cards start closed as neon-rimmed white message-first previews
  with truthful status, requester/owner context, up to three title lines,
  area, date, and one full-width `View request` action. Decorative icon tiles must not squeeze or dominate the
  request message. Opening another card closes the previous card. The open state must retain supply matches,
  contact/copy actions, fulfil/cancel controls, privacy and evidence details,
  and governed expanded search.
- Approved 2026-11-03 open-request amendment, extended 2026-11-06 for the
  voice pilot: on phone, an opened request may
  replace the plain record header with one compact navy/gold visual hero showing
  the real status, request title, area, and date. One small category pictogram
  may identify the subject, but it must not depict or imply an available
  mechanic, tradesperson, product, requester, provider, vehicle, or service.
  Keep that pictogram in a supporting badge no larger than 44px so the request
  message owns the hero.
- Owner-approved 2026-11-26 phone correction removes the standalone `Privacy`
  / `Details` card between the request message and possible matches. The full
  request message and any protected voice or media stay directly available.
  Visibility, terms, relay, evidence and non-guarantee facts remain inside the
  existing compact `Request options` disclosure; they do not receive another
  first-level button. Private conversations and audience enforcement remain unchanged.
- A small DemandBox identity banner may reuse the approved generic DemandBox
  marketplace image after the action dock, but it must not be presented as the
  requester, provider, match, or evidence for this request.
- The voice pilot begins with six clear category pictograms (Transport,
  Repairs, Food, Books, Housing, and Other), then offers one optional voice note
  up to 60 seconds. A voice note may replace typed explanation, but the server
  still records a category-derived short heading. Text remains available and
  transcription is not required; members may speak in their local language.
  Category pictures are subject cues only and are not supply, availability,
  recommendation, or provider claims.
- While a request or private-reply recorder is active, its Post or Send action
  remains locked until the member taps Stop and the recorder confirms `Voice
  note ready`. The finished file must reach the parent form before submission
  unlocks so a recording cannot silently become a text-only post. A request
  without an attached voice file says `Reply privately`, not `Listen & reply`.
- Valid browser-recorded WebM voice notes remain acceptable when a mobile
  recorder omits duration from the container header. The server must still
  decode the complete file successfully, verify its declared container, derive
  a positive decoded duration, and enforce the same 60-second and 8 MB limits.
- The create form shows only category, voice/short heading, area, and
  Community/One person
  visibility first. The matched-person chooser appears only for One person.
  Explanation, WhatsApp override, urgency, payment, requested proof, expiry,
  trust-credit preference, and one-hop search consent remain behind one
  `More options` disclosure.
- Owner-approved 2026-11-17 text-first create-form correction: remove the
  decorative megaphone tile beside `Post from`, and keep `What kind of help is
  this?`, `Short heading`, `Area`, `Who can see it?`, and `More options` as
  text-only headings. Keep the selected-community icon, category picture
  choices, Community/One person choice icons, voice-recorder icon, and final
  Post action icon because those still explain context, choices, or actions.
- An opened phone request is one cohesive white request paper: truthful status,
  sender portrait or initials with display name and GSN reference, request
  title, area, date, the request message and voice note when present, an
  immediately available matches/search and private response surface, then
  lifecycle actions. Do not restore the separate dark request hero, trailing
  DemandBox brand banner, or standalone Privacy/Details card. Fulfilled, Cancel
  and Copy request remain inside compact `Request options`, with privacy and
  technical facts following those actions inside the same disclosure.
- Owner-approved 2026-11-26 product-enquiry merge: on an opened phone product enquiry, the request status, requester identity, product-led request title, date, Shop name, listed price and one `Send message` action form one concise request card. Do not repeat the generated `Product`, `Shop`, `Listed price`, seller handle, confirmation guidance or `Buyer note` transcript in a second visible block. `Send message` opens the existing protected buyer-seller thread and sends nothing automatically. The complete stored request, initial buyer message, desktop request detail, ordinary non-product request messages, purchase-intention presentation, Shop destination, permissions, APIs and backend contracts remain unchanged.
- Owner-approved 2026-11-26 conversation progression, corrected by the owner later the same day: keep the message composer visually compact. The three responder examples live under one collapsed `Preset messages` control and populate editable text; they are not statuses. Use a microphone, not a speaker, for voice recording. One collapsed `Trade Records` control contains the next commercial handoffs without crowding the chat. The seller issues the server-validated Trade Record from the agreed demand/product/Shop context. The buyer accepts it or requests amendment, and an amendment updates and reissues the same record. Only after acceptance may the seller explicitly send the compact saved bank-details card with a generated payment reference; buyer and seller see the same copyable code, the code remains on the Trade Record evidence paper, and the Finance page must never be attached. Payment goes directly to the seller. The buyer records payment sent and the seller acknowledges receipt, while explicitly agreed deferred credit may proceed without immediate payment. Both participants may reopen the same record. Merchant Verification is used only when the seller is considering releasing goods or completing work before payment. The buyer can create and share the existing signed Merchant Verification desk inside the private conversation; the seller uses it to review current TrustSlip/community evidence and, when goods travel, record release, courier or waybill, expected delivery and payment schedule. The seller still makes and records the credit-risk decision. Paid-before-release trades skip Merchant Verification. The established generator is not connected to bank reconciliation. GSN does not verify account details, hold money, guarantee delivery or create a second payment/trade engine. `protected_trade` remains internal technical naming; user-facing copy says `Trade Record` or `Trade Records`.
- Owner-approved 2026-12-01 deferred-credit settlement continuation: seller release plus buyer receipt proves fulfilment only; it does not prove that later payment was made. Keep `MUTUALLY_CONFIRMED` as the fulfilment outcome and expose a separate settlement state. After credit fulfilment, the seller sends or resends the existing compact direct-payment details and shared code, the buyer records `I have paid`, and the seller records `Confirm payment received`, all inside the same private conversation. Until seller acknowledgement, say `payment still due` or `buyer reported payment`; never say the credit transaction is settled. The transaction document must show fulfilment and settlement separately. This reuses the existing non-custodial payment-reference and protected-trade events; it adds no escrow, bank inspection, repayment guarantee or second payment engine.
- Owner-approved 2026-12-01 post-completion share finish: only the request owner/buyer may see it, only after seller release plus buyer receipt produces a mutually confirmed outcome, any deferred-credit balance is seller-acknowledged as paid, and the completed trade has a real public Shop link. Show `Share this Shop` as the optional primary action, `Share this product/service` only when a real linked product exists, and `Not now`. Prefilled copy may say the buyer found the Shop through GSN, but must not call the action a recommendation, create a rating or endorsement, claim GSN approval, or appear after `not received`, a dispute, or unpaid deferred credit. Reuse the existing canonical public Shop/product links and native share sheet with copy fallback; do not add a referral transaction, score or backend event.
- Owner-approved 2026-12-01 deferred-credit settlement continuation and share correction: seller release plus buyer receipt proves fulfilment only; it does not prove that later payment was made. Keep `MUTUALLY_CONFIRMED` as the fulfilment outcome and expose a separate settlement state. After credit fulfilment, the seller sends or resends the existing compact direct-payment details and shared code, the buyer records `I have paid`, and the seller records `Confirm payment received`, all inside the same private conversation. Until seller acknowledgement, say `payment still due` or `buyer reported payment`; never say the credit transaction is settled. The transaction document must show fulfilment and settlement separately. The optional Shop/product share finish stays hidden until mutual fulfilment and seller-acknowledged payment settlement. This reuses the existing non-custodial payment-reference and protected-trade events; it adds no escrow, bank inspection, repayment guarantee or second payment engine.
- Founder-approved 2026-11-27 Trade Record preparation and document correction: `Make this agreement official` opens one compact, write-free review inside the matched private conversation. GSN pre-fills the validated product identity, request quantity, requested fulfilment, listed unit price, currency, calculated total and a truthful fulfilment note; the seller corrects only changed facts, confirms the final total/payment timing/terms, and explicitly sends them. Do not default an existing structured request to quantity one or NGN, do not create on open, and do not let the buyer issue the seller record. After creation, show one collapsed `GSN transaction document` using the existing headed-paper language and persisted Trade Record state. It must carry timestamp and record code, exclude chat and bank details, distinguish buyer-reported payment from seller acknowledgement, and state that it is not escrow, bank verification, warranty or automatic proof of delivery. `Print or save PDF` and `Share record copy` are deliberate private actions. The historical Marketplace archive stays read-only; live creation, acceptance, payment continuation and fulfilment stay in the conversation and Merchant Verification.
- Founder-approved 2026-12-01 agreement-step simplicity correction: the seller first sees one concise agreement summary containing the item or service, quantity or scope, final total, payment timing, fulfilment method and terms. All editable fields stay closed under one `Change details` or `Add missing details` disclosure. `Send agreement` is the only primary action; `Not now` remains visually secondary. Opening or reviewing the summary writes nothing, and the buyer must still accept the sent agreement. Do not show seller account setup as a competing preparation action. Only after an accepted agreement reaches the payment step may a failed payment-instruction attempt reveal `Add seller account details`, and it must return to the same conversation. This correction changes no route, schema, payment authority or Trade Record lifecycle.
- Founder-approved 2026-12-01 interruption and retry recovery: the private Demand Box conversation derives its visible next action from the saved Trade Record on open, while visible, and after browser focus returns. While that state is loading or uncertain, hide transaction actions, preserve the last known saved record and say to check saved status before repeating anything; never expose a fresh create path because a fetch failed. Use immediate action locks and stable retry identities for record creation, agreement cards, seller payment details and stage changes. If the current persisted agreement exists but its matching chat card is missing, show one seller-only `Send agreement card` recovery action. A payment-detail retry must reuse the same saved reference and message identity. Do not claim push delivery or full recovery proof until browser-kill, slow-network, two-phone and low-end Android tests are recorded. Matched-product reuse remains application-level until its source identity has database-enforced uniqueness.
- Founder-approved 2026-12-01 mutual problem resolution: do not add a resolution step to a successful trade. Only after `Not received` or `Open issue` is recorded may the same private conversation show one collapsed `Resolve this problem` action. Either buyer or seller may propose one short practical solution and choose whether acceptance resumes the saved Trade Record step or ends the trade. The proposer cannot approve or reject their own proposal; only the other named participant may do so. Acceptance of a continue proposal restores the saved pre-problem stage, while acceptance of an end proposal cancels the Trade Record. Rejection keeps the problem open. Do not add a new page, ticket, administrator dependency, long form, unilateral close control, guarantee or parallel dispute engine.
- Founder-approved 2026-12-01 mutual problem resolution: do not add a resolution step to a successful trade. Only after `Not received` or `Open issue` is recorded may the same private conversation show one collapsed `Resolve this problem` action. Either buyer or seller may propose one short practical solution and choose whether acceptance resumes the saved Trade Record step or ends the trade. The proposer cannot approve or reject their own proposal; only the other named participant may do so. Acceptance of a continue proposal restores the saved pre-problem stage, while acceptance of an end proposal cancels the Trade Record. Rejection keeps the problem open. Do not add a new page, ticket, administrator dependency, long form, unilateral close control, guarantee or parallel dispute engine.
- Founder-approved 2026-12-01 reopen identity: before the private message trail, show one compact sale identity only when an exact participant and transaction context are resolved. It names the item or service, the other participant, the saved Trade Record code when present, and one plain current-stage label derived from the same saved Trade Record used by the actions below. Loading says the stage is being checked; uncertainty says the saved stage needs checking. Do not infer delivery, payment, success, endorsement or push delivery from the route alone, and do not create a second transaction state for this summary.
- A new `Post a need` request includes the member's already saved shared
  profile portrait by default when one exists, with a plainly visible control
  to turn it off before posting. Replies and linked reposts apply fresh,
  separate default-off choices and never inherit the request setting. If no suitable shared portrait
  is present, use initials without reducing access or treating the member as
  suspicious. A portrait supports recognition only; it does not prove identity,
  reliability, repayment, delivery, truthfulness, or endorsement. Do not turn a
  private identity-check photo into a community portrait without the member's
  explicit sharing choice.
- Voice files are never served from the public uploads path. Playback uses an
  authenticated protected endpoint and the same exact audience boundary as the
  request. Request audio is available only to the requester and authorised
  request audience. Reply audio is available only to that reply's author and
  recipient.
- Only the sender of a request or reply voice note may choose Delete voice
  note. The first action opens a distinct warning; Delete permanently is the
  required second action. The warning must say that listening stops
  immediately, the recording cannot be restored, and GSN retains the request or
  reply, sender, time, and deletion event. The database keeps an auditable
  tombstone while the private file is removed through the existing durable,
  bounded, reference-aware cleanup queue. Recipients, community owners, and
  admins do not inherit the sender's irreversible authority. Expiry and closure
  never trigger this deletion.
- Founder-approved 2026-11-22 respond-in-place correction: `View request` is
  the only opening decision on phone. Once opened, the complete request message,
  protected voice note when present, existing private exchange and reply
  composer appear in the same request paper without a second `Listen & reply`
  or `Reply privately` disclosure. Each responding member still has a private
  exchange with the requester; unrelated community members cannot read or play
  that exchange. Replies may contain text, a voice note up to 60 seconds, or
  both. Technical metadata and privacy terms remain optional disclosures.
- A direct `demand_id` route must prioritise and open that exact request in the
  correct `For you`, `Yours`, or fallback queue. Without an explicit queue, the
  first ordinary load should prefer answerable `For you` work when available so
  a member is not dropped into an undifferentiated list.
- The opened private exchange should use a familiar phone-chat trail: incoming
  messages sit left, the signed-in member's messages sit right, each message
  keeps its consented sender portrait or initials fallback, and time remains
  visible. Request owners view one responder exchange at a time. Do not invent
  delivery/read receipts, online status, typing status, or WhatsApp branding.
- A new private-reply notification must open the exact request with its private
  conversation focused. Product-linked sellers must be able to open their bank
  or wallet destination from the existing collapsed `Trade Records` control
  before payment is reached. If visible payout details exist only in that
  phone's local storage, label them as phone-only and require an explicit
  `Save details` before server-backed Trade Records can use them.
- Closed and expired owner requests remain in one collapsed `Past requests`
  history. `Post again` creates a new request linked to the original rather than
  reopening or overwriting it. The new request requires fresh portrait and
  one-hop relay consent; copied facts and audio remain attributable to the new
  linked request.
- A demand remains owned by the personal requester GSN ID. Community or
  Community Domain context does not become the requester.
- `Expand search` must reuse the existing explicit per-request one-hop relay
  consent and community inbound/outbound policy. It must not create a second
  discovery engine.
- The action itself may grant consent only when its nearby copy plainly says
  that GSN is being authorised to check another permitted community for this
  request. Consent must remain withdrawable.
- Do not show the no-match card when the supply check failed or is still
  loading. Failure is not evidence that no supply exists. A successful response
  containing only low-evidence candidates counts as zero reliable matches for
  this member surface.
- Do not offer expanded search for private Ask Person requests.
- Do not describe one-hop relay as public, network-wide, radius-based, nearby,
  guaranteed, recommended, approved, or paid search.
- Do not expose candidate communities, providers, private identities, or
  supply details before a legitimate bridge accepts.
- Exact location, GPS, postcode-distance matching, 10/20-mile radius, pricing,
  refunds, and no-match charging remain outside this screen until backend
  contracts and provider consent exist.
- Hide community relay policy administration from ordinary members. Keep its
  phone controls inside the compact `Filters` disclosure for authorised
  owners/admins; desktop may keep `Community search settings`. The compact
  filter summary truthfully reports Community search as On or Off. Keep
  expanded search attached to the relevant personal request rather than
  exposing it as a competing page-level tool.

## FinancePage

Purpose:
Show the member's cumulative money story and permitted finance records across
communities.

Must show:
- plain finance summary first
- major finance lanes such as Money Summary, Money In, Money Out, Banking
  Rails, Records / Events, Signals / Readiness, and Pipeline Credits
- Secondary route tools such as Payout Details, Pipeline Credits, and Trust Passport
  may remain visible only as compact linked tools, not as competing major Finance lanes.
- clear route back to the originating marketplace or Dashboard

Rules:
- Finance must guide the user through one money lane at a time.
- Finance must show one selected currency at a time. The saved preferred
  currency chooses the initial lane only; a route `currency` choice overrides
  it for the current view.
- The currency control must remain compact and must list recorded currencies
  separately. Finance must not add, convert, or relabel balances across
  currencies. No exchange-rate or GBP-equivalent total is implied.
- Pool balances, waiting money, borrower totals, supporter exposure,
  supporter earnings, community liquidity, payment completion workload, and
  recent money events must use the selected currency before Finance labels an
  aggregate with that currency.
- Legacy `ClanMembership.personal_pool_balance` is currency-untyped and must
  not be used as the selected-currency visible balance. Use currency-scoped
  pool-event totals instead.
- Money In and other currency-aware payment routes opened from Finance must
  inherit the selected currency rather than silently returning to NGN.
- The Finance front desk must explain that GSN Finance is evidence and
  coordination infrastructure, not a bank, lender, wallet custodian, payment
  processor, or promise that money will move.
- Do not expose every route, event table, signal, and payment tool as equal
  first-screen choices.
- Marketplace-local finance may be summarized when the user arrived from a
  selected marketplace, but the full one-community operating lane remains
  Marketplace-owned.
- A contextual Marketplace `Your recorded money here` summary must provide a
  direct route to Finance so the compact reading is not a dead end. It remains
  conditional and does not appear before a real money, support, or ROSCA state
  makes it relevant.
- Deep finance records and secondary tools should appear only after the user
  opens the relevant lane.
- On phone, the default front door shows the current finance state, four compact
  money facts, one primary `Review money` action, and one collapsed
  `Choose another task` disclosure. The richer quick snapshot is desktop-only.
- Canonical Finance lane ownership remains Money Summary, Money In, Money Out,
  Banking Rails, Records / Events, Signals / Readiness and Pipeline Credits,
  but the member-facing chooser must use direct words: `Money in`, `Money
  out`, `Payment setup`, `Money history`, `Payment status`, `Support money`,
  `Support readiness` and `Service credits`. The visible label may change; the
  existing route, stable action ID and financial meaning must not.
- Opening a phone detail lane replaces the front door until the member uses the
  visible `Back to tasks` control; closed deep panels must not form a card stack.
- Pipeline Credits is a pricing/planning lane for base access plus prepaid usage value.
  It must not imply GSN lends money, holds customer funds, approves credit, or
  exposes a real spendable wallet balance before backend entitlement accounting is
  intentionally designed.

## TrustPassportPage

Purpose:
Show the member's fuller trust/evidence story across communities.

Must show:
- current trust standing first
- major trust lanes such as Evidence Story, Community Confirmation, Finance
  Discipline, Documents / TrustSlip, and Repair or Next Step
- clear route back to the originating marketplace, Community Home, or Dashboard

Rules:
- Trust Passport must guide one trust lane at a time.
- Do not expose the whole evidence universe, every document route, every trust
  event, and every explanation layer at once.
- On phones, the lane chooser uses short labels and no repeated active-lane explanation. The cross-community portfolio stays behind one compact `Communities` disclosure so the selected trust lane reaches the surface sooner.
- The first read must use direct member language: `Your trust evidence`,
  `Overall evidence`, `Main community`, `Communities included`, and `Next
  step`. Internal aggregate/primary-anchor contracts remain valid, but those
  implementation terms must not be required reading. The page and copied
  snapshot must still distinguish evidence combined across recorded
  communities from the separately shown main community; simpler words must
  not turn one community into the whole judgement.
- TrustSlip is the portable current-evidence layer. Trust Passport is the fuller story.
  Keep those responsibilities distinct.
- Trust Passport may summarize community-scoped activity evidence from the
  TrustSlip community context inside the Community Confirmation lane: count,
  broad category labels, and latest activity date only.
- When Trust Passport has both a usable Community ID/key and member GSN ID/key,
  the Community Confirmation lane may link to `CommunityMemberVerifyPage` as
  `Open member credential`.
- Copied Trust Passport snapshots may include the member credential link only
  when that link can be built from usable keys.
- The member credential link is supporting public evidence only. It must not
  replace the full Trust Passport story, TrustSlip verification, or live
  community confirmation.
- Community activity evidence is context for judgement. It must not be
  presented as a guarantee, credit approval, universal trust score, or evidence
  that every claim is true.
- Trust Passport Finance Discipline must label visible trust amounts as
  `trust limit signal` or equivalent evidence language, not as an approved
  limit.
- Marketplace-local trust may be summarized when the user arrived from one
  marketplace, but the full carried evidence story belongs here.
- Identity & Community Overview is the first One-Screen Snapshot Protocol application. It
  must fit its title, four identity facts, six compact status signals, and the
  public community record action inside one 390x844 phone snapshot without
  tall warning cards or decorative height.
- Identity & Community Overview must keep the member photo unobstructed, dock any trust
  seal away from the face/evidence image, and include a direct `Complete ID
  checks` path when the snapshot is showing unfinished identity requirements.
- `Complete ID checks` must open real completion paths or a compact chooser
  that says which missing evidence can be completed now. It must not route to a
  general identity-explanation page while implying phone, community, bank, or
  official-ID checks can be finished there.
- Identity & Community Overview should behave as a portable official package: screenshot,
  print, or PDF framing must not require visible pieces of the previous or next
  Trust Passport section to make sense.

Current pre-redesign Trust Passport section mapping:
- Identity & Evidence Reading: Identity & Community Overview, Current evidence reading, and what this evidence helps the recipient decide.
- Evidence Story: Why the evidence reads this way, What changed in the evidence, and Evidence & institutional context.
- Community Confirmation: public community record and confirmation readiness.
- Finance Discipline: finance-discipline question, trust limit signal, guarantee
  capacity, locked guarantees, overexposure ratio, and risk context.
- Documents / TrustSlip: TrustSlip status, open TrustSlip, verify, copy,
  export, and document readiness controls.
- Repair or Next Step: next-step guidance, Action Inbox route, and pressure-note
  review.

This mapping is a source-cage before visual redesign. It does not permit Trust
Passport to remain a long stacked document once the lane replacement work
begins.

## IdentityIntegrityPage

Purpose:
Guide a signed-in member through identity status, missing evidence, and continuity
repair without turning the page into a long explanation document.

Must show:
- compact identity header with unobstructed photo/initials, readiness, name, and
  GSN ID
- one recommended evidence task: the first incomplete Phone, Community,
  Bank / Wallet, Passport / ID, or Recovery step
- one closed `More identity tools` control after the recommended task
- independently closed tool rows for identity facts, copy actions, and choosing
  another evidence step; opening the tools control must not expose all tools
- one closed `More identity details` control for evidence meaning, readings,
  recovery, reasons, timeline, next-step material, and reference guides
- the normal Identity Integrity page shows the Identity Anchor only; it must not
  expose an Identity Card selector or render the GSN Identity Card

Rules:
- Use the mobile task protocol: short state first, next action first, details
  later.
- The authenticated app shell owns the page title and return path. Do not add a
  second page-local navigation or Back banner.
- Do not expose the fact grid, copy controls, alternate evidence tasks, Evidence
  Meaning, or any secondary section on first arrival.
- Opening `More identity details` may reveal compact section rows only. Each
  section remains independently closed until selected.
- When the recommended task already provides `Open TrustSlip`, do not repeat
  TrustSlip as a permanent shortcut below it. Keep Trust Passport available as
  the distinct fuller evidence destination.
- Keep the GSN Identity Card outside the normal Identity Integrity surface.
- The Dashboard GSN ID Card entry uses the authenticated `display=card-only`
  presentation. That presentation mounts the card and its covered actions only;
  the page guide, Anchor package, and all secondary sections
  must be absent rather than merely collapsed.
- The authenticated card-only presentation must not mount a second opportunity,
  Shop, Marketplace, Demand Box, or Communities gateway below the card. Those
  are private account destinations already owned by the authenticated shell.
- The card-only presentation uses one responsive landscape membership card:
  deep navy upper field, gold GSN globe/wordmark, quiet world-map texture,
  member photo, member name, GSN ID, one evidence-derived membership status,
  live QR and public card URL, plus one compact footer boundary.
- On phone, the white institutional footer must begin below the complete
  membership status and its signal line, with visible navy breathing room. It
  must not cover the green status border, text, or member photo.
- The card face must not restore the former serial/generated panel or the six
  Phone, Bank / Wallet, ID document, Photo, Communities, and Memberships tiles.
  Those details do not help a receiver make the first decision.
- `View Membership Record` is the card's only action control. It starts closed
  and reveals the existing Share, Refresh, Copy card, and Copy verify link
  chooser only after tap; one tap must not expose any other Identity Integrity
  sections.
- Selecting Share opens one focused sharing surface and temporarily hides the
  unrelated card actions. It shows a large face-to-face QR for the stable
  `/id/:gmfnId` public card and a `Share link` action that retains the
  social-preview gateway. Both delivery methods must resolve to the same public
  GSN card, and neither may expose the member's phone number.
- The downloadable/shareable PNG follows the same landscape structure and uses
  the current member data and live QR. Do not substitute a fixed screenshot or
  a decorative QR.
- Keep the short private-network/not-government-ID boundary on the card face.
  Do not add caution-led paragraphs or claim universal identity, trust, credit,
  payment, character, or future-behaviour verification.
- Use SVG pictograms from the app icon system for core identity tasks.
- Do not use a large photo hero or long paragraph before the user sees current
  status and next action.
- Do not send a completion task to an explanation-only page while implying the
  missing evidence can be completed there.
- If a signed-in completion route does not exist yet, say so plainly in the
  active task response.
- Starting a signed-in phone check must not overwrite the member's current
  phone or verified-phone timestamp. Attach the new number only after the
  provider (or explicit controlled-preview check) approves the code, and keep
  resend behind the same ownership, rate-limit, provider, and Pipeline Credit
  boundaries.

## CommunityConfirmationInboxPage

Route: `/app/community-confirmations`.

Purpose:
Give a signed-in eligible responder one calm place to answer live community
confirmation requests from personal knowledge, while keeping reviewer work and
contact preferences available without turning the first surface into an
operations dashboard.

Must show:
- one local phone identity and mode switch: `Community confirmation`, `Your inbox`, and an authorised `Manager settings` path; ordinary responders must not receive manager access from presentation alone
- one compact state-aware summary: `What needs your answer?` when requests are
  waiting, `You're up to date` when empty, and a clear closed-request state
  for an expired or completed notification; the phone empty card may lead with `No requests to answer` while retaining the `You're up to date` truth
- compact waiting, instant-pulse, and relay-request chips only when at least
  one request is waiting; do not show three zero-count boxes in the empty state
- one state-aware first action: `Review first request`,
  `Answer this request` for a focused notification, or
  `Check again` when nothing is waiting
- the existing request identity, purpose guide, aggregate response reading,
  private-note field, TrustSlip route, and full response-choice inventory
- one active request card at a time, with a compact `Request x of y`
  navigator when more than one request is waiting
- three immediate plain-language choices: `I can confirm`, `I'm not sure`,
  and `I cannot confirm`
- the remaining six specialist choices behind one closed
  `Choose a more specific answer` disclosure, grouped as
  `What you can confirm`, `Where caution is needed`, and
  `What you cannot support`; all nine backend response types remain reachable
- selection without submission, followed by one explicit
  `Record my answer` action
- compact request facts followed immediately by the answer task, with fuller
  purpose/evidence context and the optional private note in separate closed
  disclosures below it
- refresh and protected copy-summary controls inside a closed
  `Inbox tools` disclosure below the live request task
- reviewer queue, assignment, evidence, SLA-marker, and resolution controls
  inside a closed `Review cases` disclosure
- relay opt-in, instant-pulse preference, and policy route inside a closed
  `Relay settings` disclosure
- one clear empty state without a duplicate empty request card
- enough phone bottom clearance that the fixed authenticated navigation does
  not cover the final disclosure or action
- one route-scoped static cyan-violet-gold neon frame on phone, with off-white task cards and no flashing or animated glow
- no global companion overlay on the Community Confirmation route family while the focused phone task is open

Rules:
- Preserve `request_id` notification focus and `case_id` reviewer focus.
  A focused review case may open its reviewer disclosure automatically; an
  ordinary queue count must not.
- The first action may reveal and scroll to an existing request. It must not
  answer, approve, certify, resolve, or otherwise mutate a request.
- Previous/Next request navigation and response selection must not submit or
  mutate a response. Only the explicit record action may call the existing
  response contract.
- Every response remains the signed-in responder's personal evidence, not a
  whole-community vote, parent-community certification, identity guarantee,
  payment confirmation, credit approval, or release authority.
- Keep private contact information, private response notes, and protected
  witness details out of copied or public output.
- Preserve the existing authenticated inbox, self-service relay-setting,
  response, reviewer-assignment, evidence, resolution, and policy contracts.
  Backend permission checks remain authoritative.
- Keep the three plain-language choices visible on the active request. Keep
  every specialist positive, caution, and objection choice reachable through
  the single specific-answer disclosure; do not remove or remap backend types.
- Do not restore the exposed explanation panel, zero-count tiles, reviewer
  controls, relay settings, or copy tools above the request task.
- Owner-approved 2026-10-31 simplification: response selection is simple-first,
  the empty state is compact, and the request task visually precedes tools.
  Existing authentication, permissions, evidence meaning, response payloads,
  reviewer contracts, and relay contracts remain unchanged.

Primary action:

```text
Review first request
```

Focused notification:

```text
Answer this request
```

## CommunityConfirmationPolicyPage

Purpose:
Let community admins decide who may answer live community confirmation requests
and manage parent-domain affiliation acknowledgement for the selected community.
It also supports limited member-witness records for active members.

Must show:
- on the ordinary phone route, one compact card explaining that requests arrive through notifications, one `Open my requests` action, and one closed `Advanced administration` disclosure; the policy workspace and its data must not mount or load before the explicit advanced action
- when a phone opens a public-verification notification, show one short community-level question, exactly three compact answer choices, and one explicit submit action; manager settings, responder administration, domain affiliation, external registration, member-witness records, policy sections, and review tools must not mount in that focused journey
- keep the focused task literal and brief: pending choices show their answer labels without explanatory paragraphs, followed only by `One person's answer. Not community approval.`; an expired task shows the question, `Expired`, `Ask for a new request.`, and one `Done` action, with no helper paragraph or meaning/policy card
- the shared `Community confirmation` phone identity; ordinary phone entry must not expose a manager-settings mode switch
- the complete controls below only on desktop, focused member-witness routes where relevant, or after an authorised phone user explicitly enters `advanced=1`
- selected community identity
- policy switches for controlled confirmation requests
- compact Community ID Domain affiliation lane
- compact domain-affiliation meaning strip that separates Community ID anchor,
  pending request, and acknowledged affiliate meaning
- compact external-registration evidence panel for admin-side supporting
  records
- compact Member witness records lane
- parent Community ID input for affiliate requests
- CAC/company-registration type, issuing body, reference, registered name, and
  note inputs for recording supporting evidence
- safe external-registration evidence history showing fingerprint/presence
  only, not raw reference or raw registered-name text
- incoming affiliate requests for this parent domain
- acknowledge, reject, and revoke actions only where the request status allows them
- active member selector for checking witness strength
- compact member-witness meaning strip that separates pending request, witness
  response, and public credential evidence
- clear action for the signed-in verifier to stand for a selected active member
- clear action for the signed-in member to ask a selected active member to stand for them
- witness-request response lane when the page is opened with a member witness request token
- one-time witness code input for recording a response or decline
- QR response package after a request is created
- share response package action, with copy response link and one-time code actions
- copy public member credential link action when the selected member has a GSN ID
- witness strength count, label, renewal status, validity date, and withdraw action where
  backend permissions allow it
- eligible response pool
- privacy rule

Rules:
- Community ID Domain affiliation must use Community ID/code, not display name,
  as the record anchor.
- A public-verification notification opens one isolated community-level answer task. It asks one short question, offers exactly `Yes, I can confirm`, `I'm not sure`, and `No, I cannot confirm`, then requires one explicit submit action.
- The focused answer task must not mount policy settings, routing controls, responder administration, domain affiliation, external registration, member-witness records, review tools, or the generic manager workspace.
- Legacy `verification_request=1` notification links must resolve to the same isolated answer task rather than the policy page.
- A submitted answer is one invited responder's audited community signal. It is not a whole-community vote, a member witness, an identity guarantee, a payment instruction, a credit decision, or authority to release anything.
- A pending affiliation request must not be shown as public evidence.
- Acknowledged affiliation means the parent community has accepted the group as
  an affiliate under that parent domain. It does not verify every person, shop,
  line, or subgroup inside the affiliate.
- Domain-affiliation copy must not imply that display-name similarity proves
  parent-community authority. Community ID/code is the record anchor.
- External registration evidence is supporting review context only. It must
  not be described as GSN verification, current leadership evidence, community
  consent, shop ownership, member belonging, or public Community ID ownership.
- External registration history must show safe record facts such as evidence
  fingerprint, date, type, and presence flags. It must not expose raw CAC
  reference text or raw registered-name text in the generic admin policy panel.
- Member witness record means an active signed-in member stands for
  another active member inside this community. It does not prove parent-domain
  affiliation and it does not prove paid protected-domain ownership.
- A member witness request lets a member nominate one active member as verifier.
  The assigned verifier must open the request link and enter the one-time code
  before GSN records the witness.
- Creating a member witness request is not itself evidence. It is only a
  pending ask until the assigned verifier responds.
- Witness response is one member-backed evidence event. It must not be framed
  as evidence of every shop, payment, loan, parent-domain affiliation, or legal
  responsibility claim.
- The QR response package opens the signed-in response lane only. It is not a
  public credential, public evidence, or reusable verifier code.
- Member witness renewal status is derived from the witness validity clock. An
  expired witness confirmation must not keep making a member look currently
  established.
- The member witness lane may show aggregate strength and private admin-side
  witness records, but public evidence surfaces must not expose verifier names.
- This page must not add payment, domain-purchase, personal identity,
  assisted field-agent capture, annual renewal prompts, weighted verifier
  scoring, or dispute logic until those contracts exist in backend and tests.
- Keep Community Home free from this deeper admin workload.
- Keep public-verification answer tasks and member-witness landings direct and separate. The public-verification task contains only the question, three choices, submit action, and a compact meaning disclosure. Ordinary phone entry to the policy route must return before the canonical workspace and must not call policy, affiliation, external-registration, or member-list APIs. Only the explicit `Open advanced controls` action may enter `advanced=1` and load those controls; desktop retains the complete canonical policy workspace.
- Use static route-scoped neon illumination only. Do not add flashing, autoplay, a second permission system, or duplicate policy/reviewer state.

## CommunityConfirmationOutcomePage

Purpose:
Public result paper for a live or completed community confirmation request.

Must show:
- community being asked
- Community ID/code when available
- member public GSN reference when available
- request reason and risk level
- aggregate community response counts
- simple reading
- reader decision note
- public reading that separates the community response, unconfirmed private or
  transaction claims, and the next safe action
- public result link return channel
- QR that reopens the same public outcome link
- link to the public member credential when both Community ID/key and public
  GSN member reference are available
- refresh outcome action
- copy public link action
- print / save PDF action
- clear limitations

Rules:
- On phones, show the Community ID before the display name, reduce the public reading to one plain summary, and expose only one primary Ask community action when controlled confirmation is available.
- Keep Copy record link inside the Verification snapshot drawer so it does not compete with the first safe action. Hide repeated masthead-brand and authority-strip layers on the phone first surface.
- This is a public verification screen and must not show bottom navigation.
- The route must be anchored by the public confirmation token.
- The QR must reopen the same public outcome page. It must not create a new
  verification state or imply that the request is complete.
- The member credential link is supporting evidence only. It must not replace the
  live/community confirmation outcome.
- This page shows aggregate response evidence only. It must not expose private
  responder contacts, verifier names, internal subject database IDs, phone
  numbers, email addresses, shop details, payment records, or credit approval.
- The public reading must not convert response evidence into a payment
  instruction, credit approval, bank guarantee, or private investigation report.
- The result is evidence for judgement, not a bank guarantee, automatic
  lending approval, legal promise, or instruction to release money.

## CommunityVerifyPage

Purpose:
Public record check showing that a GSN Community ID/key resolves to a recorded
community domain record.

Must show:
- community name
- Community ID/code
- public status
- domain stage
- affiliate-claim status
- relay availability
- public reading that separates the shown record, unconfirmed claims, and next
  safe action
- privacy and limitation note
- copy public community record link action
- QR that reopens the same public community record
- controlled confirmation request action when backend says it is available

Rules:
- This is a public verification screen and must not show bottom navigation.
- The route must be anchored by Community ID/key: `/verify/community/:communityKey`.
- The QR must reopen the same public Community ID Domain record page.
- It shows the community domain record only. It must not automatically verify
  every person, shop, line, subgroup, affiliate, payment, or credit decision
  under the community name.
- The public record fallback should say `Recorded in GSN`, not `Verified in
  GSN`, unless a future protected-domain status explicitly proves official
  domain verification.
- Copied/shareable community record packages must say the link opens or checks
  a public GSN community record. They must not say the package itself verifies
  the record or proves protected-domain approval.
- CAC or external company-registration details, when present, are recorded
  supporting evidence only. They must not be presented as GSN verification,
  current leadership evidence, community consent, member belonging, or the public
  Community ID formula.
- The public reading must explain what this Community ID record shows, what it
  does not confirm, and when to ask for member credential, TrustSlip, or live
  community confirmation.
- It must not expose private member lists, verifier names, phone numbers, email
  addresses, shop details, CAC/company-registration numbers, payment records,
  or credit approval.

## CommunityMemberVerifyPage

Purpose:
Public credential evidence that one GSN member ID is an active member of one GSN Community ID.

Must show:
- GSN member credential title
- member GSN ID
- community name
- community ID
- membership status
- membership role
- member-witness strength label
- member-witness count
- community activity count
- broad community activity categories
- latest community activity date when available
- renewal status
- valid-until date when available
- public reading that separates confirmed membership evidence, unconfirmed
  private/transaction claims, and next safe action
- QR that reopens the same public credential link
- privacy note
- limitation note
- copy credential link action
- open community record action

Rules:
- On phones, keep the compact credential answer and four primary facts first,
  place Copy credential link and Open community record immediately after that
  answer, and keep community evidence, audit detail, secondary facts, privacy
  notes, and QR sharing behind disclosures.
- This is a public verification screen and must not show bottom navigation.
- The route must be anchored by Community ID/key and member GSN ID/key:
  `/verify/community/:communityKey/member/:memberKey`.
- It records active membership plus aggregate member-witness strength only.
- It may show broad aggregate activity evidence for this member inside this
  Community ID, such as activity count, latest date, and category labels.
- It must not expose verifier names, verifier GSN IDs, private witness notes,
  raw trust event types, private event notes, phone numbers, email addresses,
  payment records, shop details, loan details, or credit approval.
- It must not imply that a member with weak or expired witness strength is
  strongly verified.
- It must explain that the credential is evidence for judgement, not a
  guarantee or automatic transaction approval.
- The public reading must keep the credential scoped to one Community ID and explain
  that witness strength, renewal, activity evidence, TrustSlip, and community
  record should be read together before a serious decision.


## TrustSlipPage

Purpose:
Let a signed-in holder generate and share a public TrustSlip for one chosen purpose and one chosen community context.

Must show:
- a short setup-first panel before the full paper
- Decision Pack/purpose choice
- community/scope choice
- one generate/refresh action immediately after those choices
- the full TrustSlip paper only after generation or an explicit open-current action
- copy/share and public-code verification controls inside the revealed paper

Rules:
- The default first view must not expose the full TrustSlip document.
- Use the sequence: choose purpose, choose community, generate or refresh TrustSlip, then copy/share.
- On phones, hide repeated selected-purpose/helper sentences. Keep Generate as the only dominant setup action; when a usable paper already exists, show one small `Open current` secondary action and keep sharing inside the opened paper.
- Do not expose private Trust Passport evidence on the public TrustSlip flow.
- Opening the current paper is allowed when a TrustSlip code already exists, but generating after changing purpose/community remains the clean path.
- Once the paper opens, show the official summary plus one active pack; do not expose holder, community, evidence, confirmation, limits, and action panels as one long stack.
- The signed-in focus=community-confirmation variant is the simple member
  starter for live community confirmation. It must replace the full TrustSlip
  surface with one short purpose statement, one community choice, three steps,
  one state-aware primary action, one Back action, and one closed meaning block.
- The three steps are: choose one community, send one request through the
  existing eligible-responder pool, and follow the focused public outcome page.
  Do not hardcode a 2-3 members promise because the backend policy owns the
  eligible responder count for each community.
- Starting from Identity Integrity or the normal holder TrustSlip must open this
  focused variant before mutating a confirmation request. The existing request
  API, responder privacy, eligibility policy, success notice, and automatic
  /community-confirmations/public/{token} handoff remain authoritative.
- Keep requester labels, callback channels, business-number fields, readiness
  tables, and the full TrustSlip paper off the focused starter. Deeper evidence
  meaning stays closed until the member opens it.

## TrustSlipVerifyPage

Purpose:
Public TrustSlip evidence paper for checking a current TrustSlip code, visible
trust reading, community context, and careful next action.

Must show:
- public reading that separates TrustSlip validity, supporting scoped community
  evidence, and next safe reader action

Rules:
- The stable shareable GSN ID route is `/id/:gmfnId`; it must remain available
  when TrustSlip is pending, expired, unavailable, or later reissued. The card
  QR and Share action must not use a TrustSlip code as the identity route key.
- The stable card may acknowledge known linked-community evidence as
  `Linked privately`, but must not expose community names, counts, roles, or
  administrative status. When no linked-community evidence is known, it must
  read `Not shown` rather than imply a relationship.
- The stable card may provide only three identity-owned next steps: check a
  TrustSlip when a public code exists (including its privacy-preserving scoped
  community-confirmation evidence), open the holder's explicitly published
  minimal professional profile, and open an already-public Shop through the
  existing public Shop privacy decision. It must not
  expose Shop Control, Marketplace, Demand Box, My Communities, or other
  authenticated account navigation.
- The `Personal profile` action remains visible on the stable card whenever the
  public profile route exists. If the holder has not opted in, that route must
  show the privacy-safe `No public profile published` state rather than hiding
  the profile opportunity or exposing unpublished details.
- Owner-approved destination correction (2026-11-19): on `/id/:gmfnId`, one
  full-width gold button labelled `Open TrustSlip, shop & owner links` is the
  only initially exposed opportunity action. Tapping it reveals `Check this
  TrustSlip` first, `Owner services & products` only when the backend confirms
  a public Shop, the public GSN profile, the official GSN website, and confirmed
  official GSN LinkedIn, Facebook, and Instagram channels. Unpublished profiles
  must still fail closed, and personal social handles must not be inferred.
- `/id/:gmfnId/profile` is the stable minimal public professional-profile
  variant. It may show only the holder's public name/photo, GSN ID, opted-in
  professional headline and short summary. It must not show phone, email,
  verification indicators, exact location, community names/counts/roles,
  private Trust Passport evidence, Shop entitlement, or unpublished fields.
  Direct visits fail closed when the holder has not opted in. The public
  professional-profile variants are standalone share surfaces and must not add
  a `Back to GSN ID` or other account-navigation button.
- Existing `/t/:code/card` and `/t/:code/profile` links remain valid legacy
  aliases, but newly generated QR/share/profile links must use the stable GSN ID
  routes.
- Owner-approved compactness correction (2026-11-10): the published public
  professional profile must not repeat `Professional details published` and
  `Communities â€” Not shown` as two summary tiles. The visible professional
  content already proves publication, while the single privacy note remains
  the source of truth for hidden phone, email, named communities, private
  evidence, and exact location. No publication, privacy, route, or API contract
  changes.
- Public professional profile publishing is off by default and is controlled
  from the authenticated Profile settings surface. A headline is required
  before opt-in can be enabled.
- Every public code or share delivery must first show a sealed TrustSlip envelope, the sender/holder identity, community context, and one `Open TrustSlip` action, including when the receiver is signed in. Do not mount the quick-decision certificate until the receiver opens the envelope. The signed-in holder workspace without a receiver code/share token, no-code/error states, and QR-focused card view do not use this gate.
- On phones, the opened public TrustSlip must show one compact quick-decision certificate: result, person, community, and one primary next action. The action label carries the recommendation; do not repeat it in a separate recommendation card. Keep only one quiet `More about this result` path when a separate real-world action is available. Do not expose record ID, formal source/date, reasoning, limits, or a second report index on this first face.
- Do not lead with cautionary language. Keep the short formal boundary in the last evidence step; do not remove or weaken the underlying evidence, privacy, credit, payment, or universal-character boundaries.
- `Review evidence` must enter a four-step reader: `Why this result`, `Evidence checked`, `Source and date`, then `Scope`. Mount only the active step. Back/Next changes one step at a time, and one button must never expose the complete record.
- The public first read must use direct reader language: `Public TrustSlip`, `Result`, the real-world next action, and `More about this result`. `Decision Pack` and evidence-profile terminology may remain in internal contracts, but must not be required to understand the public result.
- Visible disclosure wording may change without changing its stable action/debug identity. The `full-evidence-and-record-details` and `audit-details` identifiers remain compatibility contracts even when their reader-facing labels are simplified.
- Public links that already contain a code must open directly into the paper. The code-entry route must expose one code field and one primary check action without unrelated welcome/guide buttons.
- When the TrustSlip carries both a Community ID/key and member GSN ID/key, the
  public evidence paper may link to `CommunityMemberVerifyPage` as `Open member
  credential`.
- The member credential link is supporting evidence only. It must not replace the
  TrustSlip validity check, community record, or live community confirmation.
- TrustSlip may show aggregate community activity evidence scoped to the
  TrustSlip holder and Community ID: count, broad category labels, and latest
  activity date.
- Activity evidence must be framed as evidence depth for judgement, not as a
  guarantee, credit approval, universal trust score, or evidence that every claim
  is true.
- Frontend TrustSlip screens should label the visible amount as a trust-limit
  signal, not as a bare approved limit.
- The TrustSlip evidence paper must not expose verifier names, verifier GSN IDs, private
  witness notes, raw trust event types, private event notes, phone numbers,
  email addresses, payment records, shop details, loan details, or credit
  approval.
- If either Community ID/key or member GSN ID/key is missing or placeholder
  text, do not show the member credential link.
- Copied TrustSlip snapshots may include the member credential link only when
  that link can be built from usable keys. The link is supporting scoped evidence;
  it must not replace the TrustSlip validity check or imply wider approval.
- Copied/exported TrustSlip snapshots must carry the same reader boundary as
  the on-screen evidence paper: TrustSlip is evidence for judgement, not a payment
  instruction, credit approval, legal promise, or reason to release goods
  without checking current context.
- Authenticated TrustSlip share bundles may include the same member credential
  link in WhatsApp/SMS text and structured JSON, but only as supporting scoped
  evidence beside the TrustSlip verify page.
- Backend-rendered TrustSlip verification papers, including the Lite paper, may
  include the same member credential row/action when the backend can safely
  resolve Community ID/key and member GSN ID/key. This includes current public
  member references using `GMFN/GSN/GMFM-P-*` or `GMFN/GSN/GMFM-U-*`.
- Backend-rendered TrustSlip papers and authenticated WhatsApp/SMS share
  bundles must call the trust amount a signal or shown limit, not a release
  instruction, and must say the evidence is not credit approval or permission to
  release goods, credit, or money.
- Public TrustSlip share-text may include the same member credential link as
  supporting scoped evidence when the TrustSlip community and holder member
  reference can be safely resolved.
- Public TrustSlip JSON verification may return the same member credential link
  at top level and inside `merchant_view`, so direct API consumers do not need
  to reconstruct the scoped credential URL.
- The React public verifier must normalize the backend `member_credential_page`
  when present and use it before deriving a fallback path from Community ID and
  member GSN ID.

## OwnerShopControlPage

Purpose:
Owner-side shop tools.

Shop Diary status:
CLOSED/FROZEN as of 2026-10-08, with the owner-approved outward sharing bridge completed and re-frozen on 2026-10-15.

Shop Diary contract:
- Founder-approved 2026-11-28 Spotlight Intelligence Priority 1 exception: after the owner selects an actual picture or video, the existing Free Spotlight composer must show one compact reviewed suggestion before the short-description field. The suggestion explains the customer problem, one truthful thing to show, one short wording option and one affordable improvement suitable for an ordinary phone. It may recognise that a clear photograph is more suitable than a demonstration. Deterministic reviewed advice remains available without AI. Optional provider assistance may refine only the short wording from the saved product facts, current seller message, media type and reviewed wording; it must state that it has not inspected or verified the file, preserve separate authoritative product and price fields, require explicit application and allow restoration. It cannot alter media, invent claims/prices/guarantees, submit or publish. Existing Shop/product/community/draft/media state, fair rotation, twelve-second scheduled showing, exposure accounting and Protected Sales continuation remain unchanged. Existing authorised analytics may support at most one clearly non-causal experiment when sufficient comparable evidence exists.
- Founder-approved 2026-11-28 bounded Spotlight assistant connection: Shop Control may expose one optional compact guide inside the existing Spotlight composer. It must reuse the existing product selector, draft setters, media preparation, preview and publish controls rather than create a second advertising or task engine. Typed and transcribed answers enter the same editable field; transcription is never applied automatically, misunderstood words remain correctable, and switching between voice and typing must retain the matching community, Shop, product, draft, customer message, selected media and workflow stage. The guide may ask deterministic follow-up questions but cannot publish, confirm a transaction, change entitlement, bypass permissions or count exposure. Fake transcription must be labelled as simulated. Real transcription stays behind server-only feature and provider kill switches and requires separate live and physical-device acceptance.
- Founder-approved 2026-11-28 Shop Analytics explanation connection: the existing deterministic Shop Analytics reading remains authoritative. One optional bounded explanation may receive only the already-authorised observation, confidence or uncertainty, possible explanations marked as unproven, one achievable next action and its review point. It must not fetch new facts, alter ranking, claim causation, take the action, create another analytics engine or modify the frozen Dashboard Market Wisdom presentation.
- Shop Control owns owner-side Shop Diary creation as text, voice, or both, latest activity, safe same-shop confirmed Trade Evidence selection, and the optional `Promote this update` handoff to the canonical Spotlight publisher. Voice is limited to one owner-recorded note of no more than 60 seconds. Diary pictures/videos are disabled for now; product media belongs in Products & Services until a governed preset media workflow exists.
- Public Shop owns visitor-facing Shop Update presentation: one current live text and/or deliberately played voice message, automatically cleared from the public shop face after 24 hours using `occurred_at`, then distinct Products & Services. Historical diary/audit records remain preserved in owner/evidence trails, not replayed on the public shop face.
- Every owner-created update that is still public and inside the 24-hour live window may expose one `Share update` action. It must share that exact diary entry, open WhatsApp/phone/social handoffs for owner review, preserve the chosen channel in attribution, and never auto-post or claim delivery. Private, inactive, expired, and `GSN insight` entries must not expose this public share action.
- Diary entries are chronological shop activity history, not products/services, paid placement, Spotlight ranking, TrustSlip evidence, analytics inference, or formal transaction workflow.
- Ordinary owner-created entries default to `Owner update`; owner-requested `system_recorded` must not self-assert system truth; stronger confirmation requires a same-shop confirmed Protected Trade.
- Unscoped, cross-shop, unauthorized, unconfirmed, malformed, and missing evidence links must fail server-side, not only in the frontend.
- Promotion from a diary entry may prefill the Spotlight publisher for owner review, but must not auto-publish, bypass quota/payment rules, change evidence class, change chronology, or alter Spotlight ranking.
- Entries are create-only in the frozen contract. Edit, hide/archive, delete, and downstream Spotlight mutation after a diary entry changes remain explicit future lifecycle debt.
- On compact Public Shop, the existing 44px `P&S Update` ticker is shared by visitors and the exact authenticated owner. Rotating text continues in the middle while one deliberate welcome/latest-update voice control occupies the same strip. The control must show a familiar play/pause shape plus waveform bars instead of depending on visible `Listen`, `Play`, `Audio`, or `Voice note` wording. The exact owner sees one compact `+` in the strip; it opens the existing Shop Assets Diary workflow for a Shop Update or welcome voice with current community/origin context and performs no write on open. Visitors and non-owners never see that owner shortcut. The large lower Shop Update card stays hidden on an ordinary phone visit so the page is not elongated, but an exact shared `diary_entry_id` must still reveal the full update card and its own voice. Desktop keeps the full Shop Update and Marketplace-return presentation. Delegated editor exposure remains unavailable until a shop-scoped editor authorization contract exists.
- Compact strip completion/proportion refinement: the waveform control stays present while audio is ready, playing, paused, or completed. Natural completion resets it for replay for both owner and visitor; it must never disappear after one play. The compact ticker must not pause from sticky hover after a touch. The owner shortcut retains a 42px tap area but its visible inset plus is 30px; the waveform pill is visually secondary, no wider than 100px and no taller than 40px. The ticker remains 44px high.
- Public Shop visitor return: the canonical shop page must not show an `Open Shop` action after the visitor has already entered it. A signed-in non-owner viewing another member's shop sees one compact `Back to Marketplace` row above the entrance. It preserves the marketplace/community supplied by the incoming shop link and returns to that marketplace's member-shop section. The exact owner does not see this duplicate row, and a logged-out public recipient is not directed into the authenticated Marketplace.
- Public Shop may show one current shop-welcome voice note and one voice note attached to an exact product/service. Both require a deliberate `Listen`, show the shop/member and GSN ID, never autoplay and never replace the product name, category or other required information. On compact Public Shop the welcome voice is the primary strip voice, with the latest live Shop Update voice as fallback when no welcome voice exists; an exact shared Shop Update retains its own full player. Welcome voice follows active-shop visibility until the exact owner replaces or removes it. Item voice follows that exact item's visibility and lifecycle and is available only when that item is opened. The exact owner may replace or permanently remove either recording. Community Bulletin voice is a separate Community Notice contract and must not reuse Shop Diary ownership, expiry, or visibility rules.
- Products & Services remain separate from Shop Diary. Each product/service card keeps its internal open `+` that becomes `Ã—` when opened. Only the exact signed-in shop owner may see one separate 48px media-management `+` inside the expanded action dock after Close, Share, and Repost. It opens the existing Shop Gallery Tools lane on that exact product/block, where Change media or details and Delete permanently are the first decisions. Permanent deletion requires owner confirmation, removes the product row and reposts, retires its Vault payload/access and linked Spotlight delivery, queues only canonically unreferenced GSN-managed media for bounded retry, preserves minimal immutable trust/commercial/exposure evidence with the deleted catalog link detached, and offers no restore path; the owner uploads a new item if it is needed again. The same exact-owner permanent-delete contract applies in Vault Control. It performs no write on open, stays hidden on closed cards, never opens/plays media, and never appears to visitors or non-owners. Do not place it as a floating media overlay.
- Founder-approved 2026-11-24 visitor product-action refinement: a closed visitor product card remains a compact paired-shelf card and reserves its lower dock for the product name, exact seller-entered price/currency and the existing open `+` only. Seller messaging, Like, Share and Similar stay hidden until the visitor opens that exact product so compact cards do not crowd or obscure the selling information. An opened visitor product uses one vertical rail beside the media in this order: `Ã—` Close, heart Like/Unlike product, message Ask availability, `â†—` Share, then `âŒ•` See similar products. The heart is a persistent product preference, not a Shop follow, sale, endorsement or availability claim. Ask availability reuses the existing native product-enquiry authority with `Is this product still available?` and retains the existing WhatsApp fallback. The opened information shows product name, short description, seller-entered price/currency and only safe shop city/area; it does not repeat the Shop name inside its own Shop card. See similar products reuses the existing read-only Public Discovery route, owner-authorised public publications, pagination and exact source currencies; it excludes the originating item, performs no currency conversion or cheapest ranking, and provides a return to the originating product. Owner controls, Shop follow, product voice, publication authority, privacy, payments, Spotlight, TrustSlip and Protected Trade remain unchanged.
- Founder-approved 2026-11-27 Shop Sales-First Batch 1 exception supersedes only the opened visitor product's primary `Ask availability` action. A priced active product exposes `Request to buy`; an unpriced active product exposes `Request quote`. The action opens one compact, write-free confirmation over the exact product with quantity and Collection, Delivery, or `To be agreed`; it states that a request is not an agreement, an agreement is not payment, and a payment report is not bank verification. Signed-out users return after sign-in to the same Shop and product with the confirmation reopened, but authentication never confirms automatically and the product is revalidated before the explicit write. Authentication return accepts existing internal `/app` continuations and one exact single-segment `/shop/:gmfnId` destination with its product context; external, protocol-relative, malformed and nested Shop targets fail to the existing safe fallback. The primary purchase path uses one stable retry identity, preserves the draft after an uncertain response, never diverts automatically to WhatsApp or copied text, and opens the existing private Demand Box conversation immediately after confirmation. The targeted seller purchase notification opens that conversation through an explicit focus parameter; ordinary request and product-enquiry notifications do not inherit purchase-only focus. Reopening an active request shows its persisted terms and current Trade Record stage, explains that new unsaved Shop choices did not amend those terms, and preserves original Spotlight attribution when applicable. `Ask seller` remains a secondary enquiry and may retain its existing enquiry fallback. Existing product/media geometry, Like, Share, Similar, ownership/community authority, privacy, notifications, Trade Record, payment reporting and fulfilment infrastructure remain unchanged; no new commerce engine, schema or migration is introduced.
- Public buyer purchase-continuity refinement: ordinary Public Shop and product-linked Spotlight purchase actions use one shared, tab-scoped continuation contract with a 30-minute expiry and stable retry identity. A signed-out action stores the exact Shop, product, community, commercial intent and, for Spotlight, exact campaign/broadcast identity before opening sign-in; private choices are not copied into the URL. Return from sign-in may select only that exact active item and reopen the existing write-free confirmation. Missing, expired, malformed, inactive, ownership-conflicting or mismatched drafts are discarded and must not be converted into another product, advert or intent. Authentication never creates a request. Explicit confirmation remains the only write boundary; uncertain failures retain the draft for retry, while successful creation or deliberate close clears it. No backend route, schema, payment authority, Spotlight serving rule or second commerce flow is introduced.
- Founder-approved 2026-11-24 opened-product focus proportion: opening one visitor product makes that exact card span the complete Products & Services shelf width and increases its former opened height by exactly 20%. The complete former opened height is reserved for the product media; the added lower strip, equal to 20% of the former opened height, is a compact information strip for product name, concise description, seller-entered price/currency, safe city/area and the existing Shop follow control. The visitor action rail remains beside the media. Closed paired cards, exact-owner geometry and the owner-only paid Repost contract remain unchanged; this correction does not add a visitor Repost or change Spotlight.
- When Shop Gallery Tools is opened through that exact product-management `+`, it is a focused task: open the requested block immediately, show only Change media or details and Delete permanently as the first decisions, and hide the generic Shop Gallery introduction/shortcuts, numbered-block chooser, quick Add, Copy, and Repost controls. The top return action goes to that exact Public Shop product/block. Choosing Change opens the existing editor with plain `Save changes` / `Close form` actions; the unrelated Copy shop link action stays hidden in this focused editor. After a successful save, show `View updated product` beside the result. After permanent deletion, keep the emptied block and deletion result visible and offer `Back to public shop`; re-upload remains available in the same block.
- Ordinary Shop Gallery entry retains a short introduction and three plain-language shortcuts, then exposes only the Products & Services task. User-facing copy says `shop items` and `shop spaces`; `block` and `numbered block` remain internal contract terms and must not lead the ordinary owner experience. Choosing `Write shop update` opens only the existing Shop Diary task; `Change shop picture` opens only the existing picture editor as a focused task. All 12 shop spaces are included, so the former `Add more selling space` payment handoff is retired; the existing Community services area continues to provide member-place, ROSCA, and meeting-support choices with truthful prices and payment-reference guidance. The standalone Pictures & Products route retains its complete multi-section owner workbench but labels it in owner language: manage the shop, see items at a glance, follow the simple starting order, add a shop or Vault item, and review saved items. Marketplace Shops policy alone controls product Add/Edit/Save; disabling Shop Diary must not disable product management. On phones, an Add/Save/Delete result or blocked quick-add must reopen the affected numbered block and return focus to its visible result; a successful operation must not appear inert because its disclosure closed during refresh. A successful ordinary public-product save exposes one `View product in public shop` continuation to that exact saved product/block; it stays absent for failed saves, permanent deletions, and submissions still awaiting review.
- Products & Services uses a two-column shelf and includes exactly 12 public product/service spaces for every shop. It derives at most one progressive first-empty space. Only the first six shelf positions are initially open. The exact signed-in owner sees the progressive space as one large circular `+`: `Add your product` before the first saved item and `Add another product` thereafter. If the progressive space is within the first six it is immediately visible; once six positions are occupied it moves behind the existing `Show more` control together with every later product. It opens the existing Shop Control add-item task for that exact numbered space and performs no write on open. After a save the prompt advances to the next empty space; after permanent deletion it returns at the first empty space; when all 12 are occupied it disappears and no thirteenth prompt or write is allowed. A visitor or signed-in non-owner sees the same next space and reveal timing only as a passive branded `GSN - Product coming soon` poster and never receives the creation link. The hidden progressive space is included in the truthful `Show more` count. With an odd visible product count the next-space card completes the pair; with an even count, including zero, that single card spans both columns so no blank half-row remains. The owner may be confirmed by the matching signed-in GSN identity or the authenticated backend `is_owner` result for that exact shop. All 12 spaces are included without an extra-shop-space payment; new extra-space payment creation and credit use are retired, while historical records remain readable. Do not restore the old `No public items yet` card or its unrelated Vault/copy actions. Product permission, review, other payments, Vault, Spotlight, and the underlying product engine otherwise remain unchanged.
- Owner-approved 2026-11-20 unified shelf-continuity correction, superseding the numbered-position presentation detail above: for the exact owner, visitor and signed-in non-owner, every real product appears before the progressive empty-space card. The first six real products are the initially open shelf even when an earlier numbered space is empty. If more real products remain, keep the owner's actionable `Add another product` card and the visitor's passive `GSN - Product coming soon`/shop-message card behind `Show more` until those products are revealed. After reveal, place the appropriate progressive card after the complete product sequence, pairing it with the final product only when the real-product count is odd and spanning both columns when it is even. The owner count includes a hidden actionable progressive card; the visitor count names only hidden real products. Preserve the exact first-empty numbered-space route identity, card behavior and styling, twelve-space capacity, permissions, APIs, product order and backend contracts.
-- Visitor public shop message refinement: when the owner has a current persistent shop-level recording, the visitor's progressive `Product coming soon` card divides into equal upper/lower halves. Coming-soon identity stays above and one visual play/pause plus waveform action sits below; it must not depend on written audio instructions. The card keeps the approved restrained static blue-violet-gold neon finish, while the play action reuses the existing Public Shop action rim and reduced-motion protection; do not add flashing or a second animation system. It never autoplays and exposes no recorder, replace, delete, add-item, product-management or owner control. The exact owner's progressive `+` card remains unchanged and receives no second audio control; the owner's existing message control remains in its current Shop Update area. Without a current recording, the visitor card remains the complete coming-soon poster with no inactive audio symbol. The visitor compact strip and the coming-soon card use the same current public shop message: the persistent shop recording first, with the genuine live Shop Update voice as fallback under its existing 24-hour lifecycle. Both visitor controls and the owner strip remain replayable after natural completion; the progressive `+` remains unchanged. Progressive reveal, `Show more`, twelve-space capacity, product voice, recording authority, storage, attribution, deletion, permissions, APIs and backend contracts remain unchanged.
- New product, Vault, Community Notice, and Spotlight video publishing uses the shared GSN Media Quality Gate v1. The browser should reject obviously unreadable or technically unusable files early, but the backend is authoritative and must inspect the real file rather than trust the filename, declared MIME type, or client-supplied duration. Members are not required to know or manually meet the public clip duration: a supported phone browser prepares the clip locally when possible, and otherwise sends a bounded source of up to 100 MB to the authenticated server. The practical hard-rejection floor is a playable source at least one second long, at least 360 pixels on its short edge, at least 15 frames per second, and no wider/taller than a 2.4:1 ratio. A usable 576x1296 downloaded social portrait is accepted; GSN must not require 720p merely because a clear source falls below HD. The backend physically keeps only the opening 10 seconds, produces an output no larger than 15 MB in MP4/H.264 with web-safe pixel format and fast-start metadata, caps the long edge at 1280 without upscaling, and applies modest AAC loudness normalisation when audio exists. Preparation improves compatibility and consistency but cannot recreate missing visual detail, invent content, or become an AI/video-editing tool. Silent product video remains valid.
- Founder-approved 2026-11-27 Spotlight video-preparation recovery: missing, delayed, zero-valued or browser-unsupported video metadata is uncertainty, not proof that the advert is permanently invalid. A selected source within the existing 100 MB server-preparation ceiling must remain in the Spotlight draft and proceed through the existing authenticated server preparation, which is authoritative for duration, dimensions, frame rate, encoding and intended audio. Proven local invalidity such as a genuinely tiny short edge, sub-second duration when known, extreme aspect ratio or excessive source size may still fail immediately. A successful server preparation must return a real prepared preview before campaign publication; an interrupted or failed attempt must keep the owner's words and selected file, name the concrete obstacle and tell the owner how to retry or choose another file. GSN must not silently crop, truncate beyond the existing opening-duration contract, mute, replace or publish the advert. Selection and preparation are not publication, delivered exposure or a sale; pending, hidden, failed and unusable media receive no delivered-exposure credit.
- Every verified video receives `GSN Clear Finish` automatically through conservative denoise, brightness/contrast/saturation and mild sharpening before publication. This shared preparation is non-generative: it must not recreate missing detail, hide condition, or materially change product colour, shape or identity. The optional branded `GSN Natural Finish` remains a separate seller choice.
- Every current product-photo upload must use the authenticated GSN image route and receive `GSN Clear Finish`: EXIF orientation correction, no upscaling, a 1920-pixel maximum long edge, a conservative brightness/contrast/colour/sharpness adjustment, metadata removal, and web-ready JPEG or transparency-preserving WebP output under 4 MB. The finish must not generate or invent detail, hide product condition, materially change colour/shape/identity, or imply GSN endorsement. The response must identify the source/output dimensions, formats and bytes. Legacy direct R2 presigns are not part of this verified contract until a post-upload worker can inspect their stored objects.
- New publishing must use a GSN-verified managed video created by that upload route. Pasted/external video URLs, direct local PUT, and direct R2 PUT must not bypass inspection. Existing legacy video may remain readable and may survive an unchanged edit, but changing or newly publishing video requires a verified upload. Owners must be able to remove an existing video without replacing it.
- Every existing GSN video-selection surface uses one shared optional `Add sound` editor. A member may choose a supported audio file or record up to ten seconds, preview and remove that sound, then choose `Add over video` or `Replace video sound`. Upload remains blocked until the member confirms they created the sound or have permission to use it. The authenticated media service physically mixes or replaces the audio, applies bounded loudness normalisation, and verifies the prepared MP4 contains audio. This first version must not expose a built-in popular-music catalogue; music licensing and rights management remain a prerequisite.
- Video guidance should tell members how to prepare before recording: clean the lens, use good light, hold the phone steady, keep the product centred, and choose a quiet place. Rejection messages must say what failed and the first corrective action. The gate guarantees measurable technical minimums; it does not claim to understand whether lighting, composition, speech, or the product demonstration is subjectively good.
- Shop Control Free Spotlight and Subscription Spotlight may offer the optional `GSN Natural Finish` on a selected video. It must use the existing authenticated server media route, require the seller's own shop, offer only five or ten seconds, show the finished output for review before publish, and let the seller turn it off. The finish may apply conservative denoise, brightness/contrast/saturation, mild sharpening, lower bitrate, and a GSN-labelled lower third derived from the saved shop name, public WhatsApp contact and managed shop logo. It must remain under 4 MB, say `Presented through GSN`, and must not alter product identity/colour/shape/condition, invent detail, imply endorsement, or change Spotlight serving, pacing, payment or entitlement rules. Ordinary video upload behaviour remains unchanged when the option is off.
- Directly below the Free Spotlight composer, show one compact `GSN Shop Reel` free-pilot section. It may reuse the reviewed `GSN Natural Finish` video or create a separate five/ten-second portrait MP4 from the owner's freshly selected Spotlight picture. The owner's actual picture or video remains the primary opening content for three/eight seconds; the exact approved `My GSN Shop` entrance is appended as a two-second closing segment and must not replace owner products or services. The picture Reel may remain silent or use one owner-chosen sound file/phone recording through the existing bounded sound engine after the owner confirms creation or permission. Because the source picture has no original audio, do not show the video-only mix/replace decision; add the sound, normalise it, and verify that the output MP4 contains audio. Video retains the existing keep/mix/replace sound decision. Preview remains muted until explicit sound unlock, and GSN does not bypass browser or public-page autoplay restrictions. GSN must not present a built-in or licensed music catalogue. Picture conversion uses the authenticated marketplace media service, contains the complete prepared image without product crop on a blurred presentation canvas, applies only a subtle camera push and the existing shop-derived GSN lower third, remains under 4 MB, and does not generate or repair product detail. Its primary action is `Create Reel from picture`; creating it must not change the picture into Spotlight video or publish Spotlight. The owner may instead add a short video, leave automatic improvement on, then choose `Check and publish`. When a Reel is ready, show it with `Share Reel from phone` as the primary combined video-and-attributed-public-shop-link handoff, plus `Choose link channel` through the existing Social/WhatsApp Bridge and `Download reel` as fallbacks. The prepared Reel may be restored from same-origin tab-session storage after refresh, scoped to the authenticated owner's GSN ID; a new sole-media selection must not leave another asset's Reel active. The compact outward caption may identify the public shop and current Spotlight, mention Demand Box as the GSN path for an unmet need, and tell recipients to check any available TrustSlip separately; it must not claim that every shop has Demand Box or TrustSlip evidence. Phone file sharing must use the explicit browser share sheet only when file sharing is supported; otherwise instruct the owner to download and post it themselves. Keep `What this pilot does` closed by default and state that GSN does not auto-post, autoplay sound, prove delivery/sales, invent product detail, expose Vault content, or supply built-in music. The pilot is free and does not create or consume a paid entitlement or Pipeline Credit. No new screen or sixth Shop-home action is created, and the offline Campaign Renderer is not a production dependency.
- Reel direct-entry correction: the empty `GSN Shop Reel` card must show one primary `Choose picture for Reel` action wired to the existing Spotlight picture-preparation handler. The owner must not have to discover a different control above. After selection, the card changes to the existing `Create Reel from picture` flow. This is another control surface for the same verified-media engine, not a second uploader or media system, and a selected picture remains eligible when a video is also selected.
- Reel standard-frame and flexible-media correction: keep the visible Reel card short and show paired `Choose picture` and `Choose video` controls. Both controls reuse the existing Spotlight preparation handlers. If both media types are ready, the owner chooses which one becomes the Reel without changing the other draft. A picture uses optional confirmed owner sound and does not show mix/replace. A video keeps its existing audio by default and may optionally use the shared confirmed `Add over video` or `Replace video sound` controls. `Create Reel from picture` and `Create Reel from video` produce the bounded five/ten-second Natural Finish plus the approved two-second shop-entrance closing segment without publishing Spotlight. Both outputs use one standard navy-and-gold GSN outer frame around owner media; the complete still picture is also visibly enclosed in that frame rather than floating with open sides. The ready state says that owner content, the approved shop entrance and the shop link are ready, while the existing share caption retains the bounded Spotlight, Demand Box and separately checked TrustSlip language. The attributed shop link and explicit owner review/share/download requirements do not change.
- A live owner-inspection Spotlight card on Public Shop shows the live label and content title without repeating start/expiry timestamps or the owner-exposure disclaimer. Shop Control remains the truthful timing and lifecycle-management surface; serving and exposure rules do not change.
- Founder-approved 2026-11-24 Spotlight premium-media presentation: the existing expanded Live Spotlight remains one continuous dark navy presentation surface with the integrated `P&S UPDATE` strip above the substantially larger media area and no `GSN TODAY` card. The complete owner-supplied picture or video must remain visible without forced product crop or browser-added saturation/contrast. GSN may use a restrained blurred dark backdrop to fill unused frame space, but the foreground medium remains natural and undistorted. The active image receives responsive mobile sizing and high fetch priority; the governed next item may preload at low priority. Existing upload validation, bounded video preparation, rotation, payment, serving, privacy, action controls and owner publication authority remain unchanged. Adaptive streaming, a new transcoding provider and any stronger source alteration require separate approval.
- Owner-approved 2026-11-30 Spotlight rail and screen-fill correction: remove the two full-height decorative rails from the Public Shop interior and remove the cyan/violet border, inset rim and glow from both normal and immersive Spotlight. Public Shop Spotlight media must fill the complete media screen with centred `object-fit: cover`; controlled edge crop is accepted when the source and phone aspect ratios differ, but media must never stretch, recolour or receive a fabricated backdrop. The fullscreen control must enlarge Spotlight to the exact `100dvw` by `100dvh` viewport above app chrome, with media occupying that complete viewport and the existing commercial action row overlaid near the bottom instead of subtracting media height. Keep the existing action rims and media controls. Do not change Spotlight timing, serving, accounting, actions, routes or permissions.
- Keep the Public Shop Vault card concise: `Private Vault`, `Owner invitation only.`, `Request access`, and `Copy request`. The request and copy handlers remain distinct and unchanged. On phones, keep `Private Vault | Owner invitation only.` on one line, retain `Everyday items shared privately.` as the single motto line, crop the everyday-item strip to a short banner, and use 44px actions with `Copy request` visually secondary rather than presenting two oversized equal buttons.
- Owner-approved Vault visual language represents lawful ordinary personal goods that may still be in use, not a bank safe, locker, diamonds, luxury inventory or secret documents. Public Shop and Vault Control use one three-photo everyday-item strip (produce, clothes and home goods), supported by plain language such as `Everyday items shared privately.`; do not restore a safe-door emblem or safe icon as the primary Vault representation.

Must show:
- GSN ID status
- selected community
- shop trust
- Open Public Shop Face
- Copy Public Shop Link
- Open Community Marketplace
- Pictures & Products
- Owner Spotlight
- Paid Spotlight
- Exact `Share update` links are the explicit exception to the ordinary public-shop-root rule: they must include `diary_entry_id`, open `#shop-diaries`, and resolve only while that same entry remains public and live. An expired or hidden entry must not leak its text through the public API or social-preview card.
- Private Vault Access
- Grow Trusted Circle
- Owner Spotlight Status

Owner-approved 2026-10-26 first-view correction, amended 2026-10-27:
- On phone, show the shop name and one state-aware `Your next step` only while
  shop setup or the first shop item is incomplete. Once the shop is established,
  do not repeat one of the permanent routes as a separate recommendation.
- Keep the five required first-level routes, but present them as compact action
  rows in this order using member language: `Your public shop`, `Manage shop
  items`, `Promote your shop` with Free Spotlight stated explicitly, `Shop
  activity`, and `Shop update`.
- Shop Update must not display the number of public products as a Diary/update
  status. When no authoritative Diary count is loaded, invite the owner to
  `Write a short message` instead of inventing a count.
- Keep shop details and one unified `Paid services` gateway behind the closed
  `Paid services & shop settings` disclosure.
- The `#shop-control-paid-services` catalogue brings together Paid Spotlight,
  Private Vault, merchant verification, cross-community paid promotion, extra
  shop space, Community Domain, additional Trade Records, and Advanced Shop
  Analytics & AI. It is a catalogue over existing engines, not a new payment
  engine. Community Domain must state that pilot billing is paused. Additional
  paid Trade Records and paid Advanced Analytics/AI must state that their paid
  upgrades are planned and must not collect payment or remove access to the
  current Trade Records and Shop Activity surfaces before real payment and
  entitlement contracts exist.
- Shop Details (`#shop-control-details`) must use the state-aware heading `Set
  up your shop` or `Change what customers see`. Show shop name, WhatsApp number
  and the optional description first. Keep Telegram reachable behind one
  closed `More contact options (optional)` disclosure.
- A new owner must see one primary `Save shop` action before product
  management. Once the shop exists, use `Save changes` and expose `Manage shop
  items` as the secondary continuation. Do not call these details a billboard
  or system record in member-facing save feedback. Stored fields, API payload,
  review behavior, routes, permissions and field inventory do not change.
- Shop Activity (`#shop-control-counts`) must not expose the complete report
  before an owner can understand the current reading. On phone, lead with one
  plain-language reading, last-seven-day `Visitors`, `Item opens`, and `Contact
  taps`, one state-derived `Your next step`, and the boundary that these GSN
  activities do not prove a sale or payment.
- Keep the picture-led Shop Health summary, six analytics sections and seven
  Opportunity Engine sections intact behind one closed `See activity details`
  disclosure on phone. Desktop may keep that report open. Do not delete or
  change calculations, source data, panel routes, Attention Spine behavior or
  Dashboard Market Wisdom while simplifying the first surface.
- Shop items (`#shop-control-gallery-tools`) must lead with the actual item
  task on phone: the `Shop items` heading, current filled-space count, and one
  `+ Add item` primary action. Keep the numbered `Your shop items` shelf closed
  until the owner requests it.
- Creating a new Shop item from the embedded phone task uses three deliberate
  stages: `Picture or video`, `Details`, then `Review`. Continue requires a
  picture or video, Preview requires the item name and price, and no business
  write occurs before the owner taps `Post item` on Review. Back and `Edit
  details` must preserve entered media, text, price, optional voice and other
  existing fields. Successful posting keeps the existing exact numbered-space
  return and Public Shop continuation. Editing an existing item and the
  standalone Pictures & Products workbench retain their complete established
  presentation and behavior.
- Move the shop-picture, shop-update, and extra-selling-space shortcuts after
  the item task and keep them behind one closed `Other shop tasks` disclosure
  on phone. Desktop may keep that disclosure open. Preserve all numbered
  spaces, add/edit/delete/copy/repost actions, exact-product focus, media
  preparation, Diary separation, routes, permissions and backend contracts.
- Shop picture (`#shop-assets-picture`) must be a focused reuse of the
  existing picture editor. On phone, show the approved animated `My GSN Shop`
  entrance as the billboard preview, keep any current supporting shop picture
  visibly reviewable, then show `Choose a picture`, the existing file field
  and one primary `Save picture` action.
  Keep the pasted public-image URL behind closed `Use a picture link instead
  (optional)`; retain reset and remove-picture actions and return to Shop
  items. Do not expose the wider shop-details form, Shop items, Shop Update,
  Vault or the standalone workbench beside this focused task.
- When the signed-in owner already has a GSN profile portrait, Shop picture may
  offer one closed `Use my GSN portrait (optional)` disclosure. It must explain
  that the choice creates a separate public-shop copy that will not track later
  profile changes. Only `Use this portrait publicly` may place it in the
  preview, and the existing `Save picture` action must still send it through
  the existing authenticated marketplace image engine. Never inherit or sync a
  profile portrait silently. Owners retain the existing reset and remove paths.
- The focused picture hash corrects the prior broken handoff to Shop Details,
  which has no picture control. Preserve the existing shop-image
  save/remove payload, stored shop information, upload preparation, policy
  gates, permissions and backend contracts. The standalone
  `/app/shop-assets` workbench remains complete and unchanged.
- More selling space (`#shop-control-community-packages`) must be a focused
  task rather than the whole paid-tools page. Lead with `More shop & community
  space`, the unchanged GBP 60/year ROSCA price and GBP 1 other-choice
  boundary, the four existing purchase choices, and any current payment
  reference/proof action. Do not place Vault, visitor verification, or
  Subscription Spotlight cards before or beside this focused task.
- Keep current entitlements behind phone-closed `What you already have`.
  Keep the complete ROSCA cycle/payout and meeting reminder/interest/
  attendance/summary tools behind phone-closed `Use purchased services`.
  Desktop may keep both disclosures open. Preserve package codes, prices,
  bank-reference/proof flow, confirmation, entitlements, Presence Evidence,
  permissions, API calls and backend contracts.
- Private offers (`/app/vault-control`) must use `Private offers` as the phone
  task name and derive one `What to do next` reading from authoritative paid
  space, private-product and private-link state. No paid space leads to
  activation; paid but empty space leads to adding an offer; a saved offer
  leads to creating its link or managing an existing active link.
- On phone, order that relevant panel directly after the compact shop identity
  and start only that panel open. Keep activation, payment, private-space,
  exact-offer link and short process-reminder panels reachable. Desktop keeps
  the complete workbench. A missing link must never be classified as active.
- Preserve quote-agreement/payment-confirmation separation, GBP 5 pricing,
  two-space maximum, bank reference and transfer-receipt upload, product media quality gate,
  permanent deletion, exact private-link scope, copy/share/open/extend/revoke,
  identity and Community Domain gates, action/field inventory, API calls and
  backend contracts.
- Vault copy must explain that an owner can privately offer an everyday item while still using it. The visual correction does not add or imply an in-app messaging service, video-call service, payment guarantee or inspection guarantee; interested people still use the existing owner-controlled request, exact link and contact paths.
- Founder-approved 2026-11-28 bounded Vault commerce continuation supersedes only the no-in-app-messaging part of the preceding rule after a successful exact-link open. A priced private offer may use `Request to buy`; an unpriced offer may use `Request quote`. The action preserves the exact offer and stable retry identity through sign-in, opens a write-free quantity/fulfilment check, revalidates the signed link, block, product, Shop, owner, entitlement and signed-in buyer immediately before the explicit `Confirm request`, then reuses the existing private Demand Box conversation, seller notification, Trade Record, direct-seller payment reporting and fulfilment lifecycle. Opening the confirmation or authenticating must not write. View exhaustion after the successful open must not destroy that bounded continuation, but revocation, link expiry, inactive product/block/Shop, disabled domain or inactive entitlement must stop it. The bearer invitation is not a named-recipient guarantee; the purchase continuation becomes bound to the member who signs in. No duplicate request/thread/notification, WhatsApp diversion, new messaging engine, payment guarantee, inspection guarantee, schema or migration is authorised.
- Paid promotion (`/app/shop-control/subscription-spotlight`) must use
  `Paid promotion` as the phone task name and derive one `What to do next`
  reading from authoritative live-promotion, ready-credit, open-payment or
  activation state. A live promotion leads with its wait state; a ready credit
  leads with creation; an open payment leads with bank transfer/receipt; all
  other usable states lead with plan choice.
- On phone, order only that relevant stage directly after the compact identity
  and keep the complete other stages reachable behind closed disclosures.
  Desktop retains the complete Subscription Spotlight workbench. The required
  composer asks `What are you promoting?`, then asks for a picture or short
  video, and keeps optional sound and automatic finishing inside closed
  `Video options`.
- The main composer action must remain visible and truthful: for a video with
  automatic finishing enabled it says `Prepare video preview`, preserves the
  mandatory review, then becomes `Publish paid promotion`. Preserve all
  pricing, quote agreement, bank instructions, receipt upload, confirmation,
  paid-credit, identity/domain, one-live-run, media, authoritative persistence,
  serving, pacing and exposure contracts.
- Shop update (`#shop-assets-diary`) must use the member-facing `Shop
  update` name and lead with one direct question, `What should visitors
  know?`. Keep the text box and `Publish update` action in the first task
  view. Put activity type, date, related item and confirmed Trade Evidence
  behind `More details (optional)`; keep `Recent updates` closed on phone
  and open on desktop.
- Do not expose the internal `Shop Diary` name in this focused owner task.
  Permit text, voice, or both under the founder-approved Shop Voice exception.
  Voice is limited to 60 seconds and text remains required when no voice is
  attached. Preserve the `occurred_at`-based 24-hour public visibility,
  sharing, owner history, confirmed-evidence safeguards,
  review-before-Spotlight handoff, product/update separation and permissions.

Rules:
- Identity-lock and protected-shop-action blockers must explain why Shop
  Control waits for GSN identity confidence before public shop, Vault,
  Spotlight, merchant-verification, or outward sharing actions can run.
- Ordinary public shop link surfaces must show and copy the complete canonical public shop root URL, including the public domain and `/shop/{GSN_ID}`. Do not add `#shop-diaries`, product, block, focus, or community query hints to ordinary public share links.
- Explicit legacy/deep-link handling may still reveal a shelf or product after the full public shop loads, but it must be separate from default ordinary public sharing. Vault/private access links remain exact private targets such as `/vault/{token}`.
- Join invite link surfaces must show and copy only canonical `/start/join/{code}` invite URLs. They must not fall back to unrelated app routes such as Finance, Dashboard, Trust, or Marketplace.
- Recipient, inviter, community, marketplace, note, and duplicate invite metadata belong in the human-readable share message or the server-resolved invite record, never in the copied URL query string. The invite code remains the only public URL credential; Join Entry must resolve authoritative context from the backend preview.
- Canonical invite URLs must also resolve their pre-click social preview from
  that authoritative invite record. The preview may name the recorded inviter
  and community, but it may use only that inviter's already-public saved shop
  picture, then that inviter's eligible public-product picture. It must never
  borrow another community member's media or silently expose the inviter's GSN
  profile portrait. When no eligible inviter-owned public picture exists, use
  the approved lively GSN people-market fallback.
- The invite social card leads with Come and join me on GSN, the real community
  or marketplace name, and Request access - approval required. The public-shop
  social card keeps its dynamic shop, owner, product and price text but uses the
  exact approved cropped `My GSN Shop` storefront poster as the static image
  and `OPEN SHOP` as its call to action. Do not use a product, owner-saved
  picture, profile portrait or another generated storefront in place of that
  approved poster. Do not add invented verification, sales, popularity,
  location, availability, or trust claims.
- Pre-click link packaging is a static image, title, and short description.
  Any owner-recorded welcome video belongs on the opened landing page behind an
  explicit Play action; do not promise or imply autoplay video inside WhatsApp
  or another receiving app.
- Ordinary outbound invite copy must contain only one personal invitation line, one accurate next-step line, and the canonical link. Native share payloads must send the text and URL separately so the receiving app does not get a duplicated URL.
- Preserve the recipient, inviter, and community names when known. A genuine personal note may add one short line; default instructions must not be repeated as a note.
- Keep identity disclaimers, community IDs, marketplace IDs, QR-policy labels, admission explanations, and promotional GSN paragraphs on the authoritative Join Entry surface rather than in the forwarded message.
- Plain WhatsApp messages cannot hide a URL behind custom anchor text. A branded hostname requires a separately configured GSN custom domain; until then, the canonical host remains visible even though the path is short.
- Marketplace link action buttons must keep fixed-height rows and avoid transition-driven layout movement.
- Marketplace `Open Shop Face` must not await a fresh public-shop-link request
  and then call a new-tab/window open action. Mobile and in-app browsers can
  blank or block that flow. It should use an already-ready public shop link and
  navigate in the same tab, or ask the user to refresh the link first.
- Public Shop signboard identity must be shop/member scoped: shop name,
  description, WhatsApp, and Telegram come from the individual shop record.
  Marketplace/community name may appear only as the shared community context,
  not as a replacement for the shop name. The approved animated `My GSN Shop`
  entrance is the shared billboard visual for every shop and must not be
  replaced by an owner's product, service, profile, Shop Update, or Vault media.
- The Public Shop signboard uses the approved slow, continuously looping glass-
  door entrance with its cropped source poster as the static fallback. Keep the
  animation muted, inline and free of controls. During the phone decoder's
  brief seek at each loop boundary, hold the exact approved poster over the
  media instead of exposing a blank/dark frame; do not remount the page or move
  its scroll position. Existing owner-selected shop pictures remain stored,
  removable and visibly reviewable as supporting shop identity media; this
  presentation change does not delete or repurpose them.
- On an externally opened or shared Public Shop, immediately beneath the
  animated entrance, render a separate permanent HTML panel containing only
  one clickable `Open Shop` action. The shop identity already remains visible
  in the transparent entrance overlay and must not be repeated below it. The
  action targets the existing Products & Services
  section on the same canonical public-shop page and preserves any valid query
  context. This panel is stationary and must not be embedded in the animation,
  poster or social-preview image. When the signed-in owner is already viewing
  their own Shop Diaries/Public Shop, omit this redundant `Open Shop` panel.
- The Public Shop `Share` chooser uses the static Open Graph preview instead
  of preparing or promoting the optional ten-second MP4. The image keeps the
  approved storefront and the current active shop's dynamic name in the same
  shallow transparent identity treatment as the Public Shop hero. `Open Shop`r
  appears as the single metadata/action label beneath that image rather than
  being repeated inside the picture. Do not use the owner's GSN ID as the
  call to action. The receiving platform makes the complete preview card
  clickable; ordinary WhatsApp sharing cannot create a custom HTML button or
  hide the underlying link protocol. Keep the canonical shop destination,
  stationary HTML `Open Shop` panel, product/block links and existing privacy
  and permission boundaries unchanged. The read-only legacy
  `/share/shop/{GSN_ID}/live.mp4` route may remain for backward compatibility
  but is not promoted by Public Shop Share.
- Keep shop name, category, a bounded short description and truthful
  GSN-member/community context readable through a shallow, genuinely
  see-through navy-and-gold caption near the bottom of the animation. It must
  not cover the glass-door entrance like an opaque card. An existing-owner
  Edit Shop route may appear only for the signed-in owner. On phone, keep the
  category and Edit Shop action together on one compact line immediately below
  the shop name. Keep GSN ID, community, Share, Verify, WhatsApp,
  follow/analytics and
  the product shelf intact below the hero.
  Never source the billboard animation from Vault, Spotlight, Shop
  Update/Diary, a private product, a guessed category scene, or an unsaved
  profile portrait. Do not invent trust status, business activity or location
  to make the hero look richer.
- Founder-approved Shop Diaries neon background (`GSN-SD-NEON-001`): keep
  the complete existing Public Shop structure and mount it in one static,
  scoped deep-midnight showroom environment. Use electric-blue and violet
  illumination with restrained pink accents at approximately 20% below the
  approved high-intensity reference, not a half-strength substitute. Products
  & Services, existing product/service cards, Live Spotlight, Private Vault,
  Shop Update and the Marketplace return area retain their current order,
  content, media, dimensions, controls, destinations, permissions and
  responsive behavior. Neon rails and card-edge framing stay decorative,
  behind content and pointer-transparent. Do not introduce background motion,
  flashing, global CSS, reconstructed cards, new business logic or changes to
  the animated Shop Entrance.
- Founder-approved Public Shop action-rim refinement: apply the existing slow
  blue-gold-violet neon rim to every stable action on the canonical Public
  Shop/Products & Services page. Preserve each action's existing fill colour,
  label, geometry, route, permission and behavior, stop rim movement for
  reduced-motion users, and keep visible keyboard focus. For the signed-in
  owner, Share, Verify and WhatsApp form one equal three-column row beneath the
  closed-by-default Shop options disclosure; follower count and Analytics stay
  inside that disclosure.
- Owner-approved 2026-10-31 Public Shop Spotlight presentation: Spotlight is a
  media-first attention surface. On phone, the image/video screen occupies the
  former complete compact-card footprint and a separate information console
  follows beneath it. The console may show only the real advertiser/shop,
  community, offer title, two-line description, stored price, availability and
  category, plus the existing source-aware contact action and exact-owner Add
  Spotlight shortcut. Wider screens place the enlarged screen first and the
  same information console beside it. Do not invent likes, comments, views,
  urgency, trust, sales or contact readiness. This is presentation-only: media
  preparation, serving, queue selection, dwell, visibility qualification,
  impression accounting, self-exclusion, pacing, permissions, publishing,
  payment, Vault, Shop Update and Dashboard Market Wisdom remain unchanged.
  Owner-approved collapsible refinement: the screen always remains visible. The
  advertiser/contact controls and a one-line source/title summary remain visible
  beneath it, while description, price, availability, category and operational
  messages start collapsed on phone and open through one accessible disclosure.
  Opening or closing that disclosure must not move, restart or resize the media
  screen. Wider screens may start with the same factual details open.
- Public Shop may expose an on-demand Verify Shop panel with the shop owner ID,
  shop name, marketplace/community context, community ID when available, and a
  QR that reopens the public shop link. Do not present that QR as TrustSlip
  evidence unless the backend provides a live TrustSlip code for that shop.
- Public Shop status strips should use safe community wording such as
  `Community Record` when only a community ID/context exists. Do not label the
  shop's community as `Verified Community` from community ID presence alone.
- Public Shop may show a compact signed-in member navigation strip while a
  member is authenticated, even when the member is viewing another member's
  shop. It should link to the main member domains: Dashboard, Community Home,
  Marketplace, Public Shop, Finance, Loans, and Trust. It must not render for
  ordinary public visitors.
- Public Shop signboard identity must not expose phone-number or internal
  `.local` identity fallbacks as the shop/owner name. If the member has not
  saved a public shop name or display name yet, use a neutral public fallback
  such as `Public GSN Shop` or `GSN member`.
- On phone, Public Shop shows shop identity, category, GSN ID, community, Share,
  Verify, WhatsApp, and Products & Services first. The brand bar and repeated
  status strip, and installation prompt stay off the first surface. Share and
  Verify are secondary; WhatsApp is the single primary contact action.
- Public-facing product counts, focused-product labels, and shared-product
  messages say `shop item` or `shop items`; `block` remains an internal route
  and data-contract term. Owner Spotlight states explain what happened in
  direct language such as `All showings used`, `Needs correction`, `Expired`,
  or `Not showing`, without exposing delivery-counter, presentation, placement,
  or cache terminology.
- Products & Services cards keep their media unobstructed: the `+` open control
  lives in the lower action dock, changes to a literal `Ãƒâ€”` when the card is
  open, and must not use a globe or commerce object as a close metaphor. Video
  sound may remain over the media only as a compact speaker control without a
  large white capsule. For the exact signed-in owner only, the expanded dock
  also ends with one separate media-management `+`; it routes the exact
  product/block to Shop Gallery Tools and must not replace the open/close
  control or appear over the media.
- Keep follow/owner controls behind one closed `Shop options` row. Keep Spotlight,
  Private Vault, and Shop Update behind `More from this shop` after Products &
  Services. When a live Spotlight is returned, that row opens automatically and
  identifies the live Spotlight so the paid/network placement cannot look
  disconnected. When there is no live Spotlight, it stays closed. Explicit deep
  links must still reveal their target.
- Inside that existing owner-only secondary surface, one compact 48px `Add Spotlight` plus may sit beside Spotlight. Authoritative state `none` hands off to the existing creation workflow; every existing campaign state hands off to the existing manage/correction workflow. Community and origin/back context must survive. Opening it cannot publish, replace, pause, debit, reset expiry, consume allowance, issue a promotional opportunity, or count exposure.
- On an ordinary authenticated visit to the member's own Public Shop, keep the owner's exact live inspection outside exposure accounting but also rotate eligible Spotlights from other members in the viewer's shared communities through the canonical presentation contract. Never replace the whole community feed with only the owner's item. Explicit owner Preview stays pinned to the owner's item and must issue no community delivery request.
- Apply the owner-approved media-aware Public Shop dwell after the effective medium is genuinely ready: image exactly five seconds; video `clamp(actual duration, 8 seconds, 10 seconds)`; unknown/non-finite video duration ten seconds. Short video loops to fill eight seconds. A loaded cover cannot consume a pending video's dwell. If video playback fails and the cover loads, govern it as a five-second image. Hidden-tab, off-screen, keyboard-focus and contact/interaction pauses consume no dwell. Reduced Motion disables video motion without changing its governed video dwell. The separate one-second, 60%-visible threshold remains qualification/accounting evidence only. Never compress dwell by queue size or a target cycle.
- Treat each bounded Public Shop queue as a one-pass window: the server returns at most two distinct campaign IDs per canonical visibility window and the client refills when one occurrence remains. After one complete eligible dwell, remove that occurrence instead of wrapping immediately to its beginning. Advance adjacent windows deterministically so unseen eligible campaigns precede consumed campaigns. Tokenless visibility/replay rows may remain current for at most 45 seconds; a fresh counted presentation token remains 30 seconds and stays first. Start an occurrence only if its complete selected dwell fits inside its server lifetime. Keep the next effective medium ready before removing the active occurrence. Campaign IDÃ¢â‚¬â€not media URLÃ¢â‚¬â€is the identity, so two campaigns sharing artwork must not be discarded. Preserve eligibility, self-exclusion, pacing, frequency, cursor and accounting-neutral replay/visibility rules. Expose campaign ID, presentation type, effective media kind and selected dwell only as non-user-visible diagnostics.
- Issuing a canonical Spotlight presentation creates one bounded 30-second reservation; it does not spend one of the campaign's ten delivery rounds. Only one current reservation for that campaign version may exist globally. The server consumes the delivery round, records the qualifying exposure, and marks the lease qualified in one transaction only after accepting the one-second, 60%-visible, active-tab contract. An expired unqualified reservation spends no round, and that same viewer must not repeatedly reacquire the abandoned campaign version; another eligible viewer may receive a later reservation. Commit failure, withdrawal, replacement, expiry, replay, and owner preview must not create partial accounting.
- Issuing a canonical Spotlight presentation creates one bounded 30-second reservation; it does not spend one of the campaign's ten delivery rounds. Only one current reservation for that campaign version may exist globally. The server consumes the delivery round, records the qualifying exposure, and marks the lease qualified in one transaction only after accepting the one-second, 60%-visible, active-tab contract. An expired unqualified reservation spends no round, and that same viewer must not repeatedly reacquire the abandoned campaign version; another eligible viewer may receive a later reservation. Commit failure, withdrawal, replacement, expiry, replay, and owner preview must not create partial accounting.
- Once that presentation has already qualified, the server may return it to the same authenticated viewer as a bounded canonical replay while its campaign is waiting for the next persistent pacing window, after its fresh-delivery budget is exhausted, or when no fresh presentation was selected and that exact still-live campaign is suppressed only by this viewer's normal frequency cap or exhausted DemandBox override. A due frequency-capped replay must not accompany a successfully selected fresh presentation. The replay is tokenless and must still pass exact placement/community-route, membership, self-exclusion, availability, lifecycle, content-version, and pacing-state checks. Each response receives only a short replay lease and ends at the earliest applicable replay, future-pacing, or lifecycle deadline; periodic renewal must re-run those checks. Replay must create no delivery round, presentation lease, qualifying exposure, or owner-facing Spotlight impression. This continuity rule cannot manufacture additional unique eligible campaigns.
- Counted delivery and live visibility are separate. When no fresh counted lease or qualified same-viewer replay fills the bounded Public Shop response, an otherwise live, media-ready, community-eligible campaign may appear as a short-lived tokenless canonical visibility row even while pacing or the viewer's counted frequency cap blocks another counted showing. It must revalidate exact route/membership, self-exclusion, availability, lifecycle, placement, and content version on every renewal, and it must create no delivery round, presentation lease, qualifying exposure, or Marketplace attention event. Backend candidate scanning remains memory-bounded and rotates across larger inventory. A failed refresh keeps only still-current content and uses a bounded retry; only an authoritative successful empty response may establish the ordinary empty cooldown. No legacy broadcast fallback, self-delivery, or cross-silo discovery is allowed.
- Public Shop `Product opens` analytics use the same visible-attention threshold without creating a Spotlight-style allowance or reservation system. Expanding or fetching a product card alone does not count. The expanded product media must remain at least 60% visible in an active browser tab for one continuous second; the analytics endpoint rejects `product_open` events without that evidence and keeps its existing daily viewer/product dedupe. This remains weak attention evidence, not proof of a buyer, sale, payment, delivery, endorsement, or trust.
- Public Shop `Product opens` analytics use the same visible-attention threshold without creating a Spotlight-style allowance or reservation system. Expanding or fetching a product card alone does not count. The expanded product media must remain at least 60% visible in an active browser tab for one continuous second; the analytics endpoint rejects `product_open` events without that evidence and keeps its existing daily viewer/product dedupe. This remains weak attention evidence, not proof of a buyer, sale, payment, delivery, endorsement, or trust.
- Ordinary Public Shop visits must not automatically jump past identity and products to Shop Update.
- An exact shared-update link with `diary_entry_id` is a focused visitor task:
  reveal that Shop Update before Products & Services and suppress unrelated
  Spotlight and Private Vault presentation. Ordinary visits remain products-first.
- Marketplace member rows must follow the same public identity rule. If a
  member has a real visible shop name, represent that member by the shop name
  first. Do not use phone numbers, emails, internal `.local` names, or generated
  GSN/GMFN ID labels as a public member/shop name.
- Public Shop repost is an in-network placement action, not an outside share.
  The member must enter or choose the target marketplace/community ID, and a
  successful repost should create a target marketplace spotlight/feed item
  subject to the same membership and spotlight-capacity rules as other live
  spotlight placements.
- Public gallery block control must be slot-aware. When a member posts into a
  numbered public block, that block should remain visibly occupied after save,
  refresh, and return navigation. Occupied blocks should show the current
  picture/video preview and item name; empty blocks should be visibly empty so
  the member can tell what is free.
- Free Spotlight must not make the member fill shop identity/details every time
  they publish. The member has one shop attached to the global GSN ID; Spotlight
  should use that saved shop identity, quietly prepare the backend shop row if
  it is missing, and ask only for the product/update details, price note, media,
  and short instruction that belong to the current spotlight.
- Founder-approved 2026-11-27 sales-first composer correction: before ordinary
  publication, offer one explicit selector containing only the owner's active,
  community-visible Shop products. The blank choice remains a general Shop
  promotion and creates no product or purchase path. `Add a new Shop item`
  opens the existing guided numbered-space product process; it preserves the
  current Spotlight draft, opens the validated empty space directly in the
  existing guided creator, and returns only after a real product save, with
  that product selected. Ordinary in-app return must retain the live local
  picture/video selection. If the owner hard-refreshes, restore serialisable
  words, links and settings but state plainly that a lost local file must be
  reselected; never silently replace it with the new product picture. Review
  and publish must carry the selected product id to backend Shop/owner/community
  validation. A linked product creates no request until the buyer explicitly
  confirms on Public Shop.
- Owner-approved 2026-10-26 phone correction: Shop Control Free Spotlight uses
  member language: `Promote your shop`, `What are you selling?`, `Add a picture
  or short video`, and `How should customers contact you?`. It must not show a
  persistent internal shop-record readiness message. `Check and publish` stays
  immediately after the required composer and remains visible on phone.
  Optional sound and automatic `GSN Natural Finish` controls stay inside one
  closed `Video options` disclosure. There is no separate prepare-finish
  decision: when automatic improvement is on, `Check and publish` prepares the
  video before opening the required review. Recoverable blockers explain the
  first fix on tap, and review retains one explicit final `Publish now` action.
  This changes no media, quota, permission, payment, serving or pacing contract.
- Founder-approved 2026-11-29 media-first compact composer refinement: the
  existing Free Spotlight workflow begins with one truthful owner-media area,
  followed by the existing Shop-product link, item, price/detail and customer
  contact fields. `Add picture` and `Add video` reuse the existing preparation
  controls; no example product image may be presented as the owner's draft.
  Guided coaching, product creation/return, correction hold, video options,
  Natural Finish, sound, review, final publication and the separate Shop Reel
  remain reachable. The phone action area must stay above the authenticated
  bottom navigation and must not become a content-covering sticky bar.
- Founder-approved 2026-11-30 voice-draft correction: Spotlight voice is one
  bounded composer action, not a multi-answer setup wizard. After the owner
  selects real media and supplies or links the product facts, `Transcribe and
  draft` converts one recording into an editable transcript, uses that
  transcript plus the selected media type and saved product facts to propose
  short customer-facing wording, and waits for explicit `Use this draft and
  continue` approval. The recording itself is not published, AI must not claim
  to inspect the media, and provider quota or rate failures must not be
  described as misunderstood speech. After approval, normal-flow `Check and
  publish` must be brought back into the phone viewport without a fixed or
  content-covering action bar. Required review and final `Publish now` remain
  separate and unchanged.
- Founder-approved 2026-11-29 Spotlight portrait-video correction: a proven
  short edge of 540 pixels or more is acceptable for Spotlight preparation.
  This accepts the reported 570 x 1280 portrait class without inventing image
  detail, while genuinely smaller sources such as 320 x 640 remain rejected.
  The server remains authoritative when browser metadata is delayed, missing
  or unsupported, and all existing duration, aspect, source-size, preview and
  no-publication-before-review rules remain in force.


Additional Community Domain lifecycle responsibility:
- Same Command Centre page may preview and record Community Domain lifecycle decisions for pilot administration.
- Allowed lifecycle outcomes are `active`, `suspended`, and `closed`.
- Closing or suspending a Community Domain blocks normal operation and public lookup while preserving history and keeping the name reserved.
- This is not a global user ban. Banning/removing a person from GSN identity should remain a separate high-risk account-governance workflow.
- No Community Domain billing/payment instruction should be created by this lifecycle action.

## TrustCommandCentrePage

Purpose:
Give an authorised operator one calm place to see the strongest live operational need and open the matching admin tool without turning the first phone surface into a dashboard dump.

Route:
- `/app/command-center`

Must show on first load:
- existing Command Centre navigation and operator identity
- one always-visible `What needs attention now` recommendation driven by existing live readings
- one primary action for that recommendation
- three compact signal rows: `System and readiness`, `Trust and identity`, and `Money and support`
- three closed disclosures, ordered as `See all command tools`, `Readiness and validation`, and `More operator details`

Disclosure responsibilities:
- `See all command tools` preserves every existing role-authorised Command Centre route and its stable action identity.
- `Readiness and validation` preserves the local validation worksheet, readiness checks, evidence summaries, and existing follow-on actions.
- `More operator details` preserves the deeper live summaries, operator work-path guidance, member/admin layer explanation, and public GSN site action.

Rules:
- Platform-admin and community-admin visibility must continue to come from existing role and route-guard rules; the compact layout must not widen access.
- Existing API calls, recommendation priority, community context, readiness worksheet persistence, and all route destinations remain unchanged.
- Do not restore a duplicate `Where next` action list, a separate exposed command-rule card, or separate work-path/layer sections.
- Do not hide the live recommendation behind a disclosure.
- Do not add backend mutations, change authentication or permissions, or alter the frozen Dashboard Market Wisdom area as part of this surface cleanup.
- On phone, signal rows remain one column and deeper content appears only after the operator opens the relevant disclosure.

## BankConsolePage

Purpose:
Give an authorised finance operator one calm view of the most important bank-record action while preserving protected reconciliation, manual intake, record review, and Community Domain payment-proof workflows.

Route:
- `/app/command-center/bank-console`

Must show on first load:
- existing Bank Console navigation
- one deep-navy `What needs attention now` card
- the selected community and concise counts for recent, unmatched, credit, and expected-payment records
- one primary action that matches the current evidence
- one compact refresh action
- three closed disclosures: `Record a missing bank event`, `Review bank records`, and `Expected payments and proof`

Primary-action priority:
- If no community is selected, open Community Home so the operator can establish the correct context.
- If submitted Community Domain subscription proof is eligible for finance review, reveal the expected-payment proof section before softer reconciliation work.
- If bank events remain unmatched, run the existing reconciliation handler; do not link back to the same Bank Console route while labelling the action `Match records`.
- When no current finance-review pressure is visible, return to Loan Support.

Disclosure responsibilities:
- `Record a missing bank event` preserves the existing amount, currency, direction, reference, description, record-event, and secondary reconciliation controls.
- `Review bank records` preserves the recent-event, unmatched-event, and credit record lists plus their bounded copied review papers.
- `Expected payments and proof` preserves expected-payment visibility, Community Domain subscription metadata, finance-review approve/reject actions, and protected settings review paper.

Rules:
- Reconciliation is recorded matching and review evidence. It is not settlement, proof that money moved, payout approval, or authority to release goods or credit.
- Submitted proof remains evidence for manual finance review and must not become automatic confirmation.
- Community Domain proof approval remains limited to eligible submitted, unconfirmed Community Domain subscription rows and must not approve donations, registrations, event fees, ROSCA, Spotlight, Shop Diary, or ordinary marketplace payments.
- Existing API payloads, finance-review restrictions, stale-context guards, authentication, permissions, route targets, stable action identities, and copied evidence boundaries remain unchanged.
- Do not restore the exposed explanatory blocks, duplicate statistic grid, or repetitive Today/Tomorrow cards.
- On phone, manual inputs and record/proof detail must not appear until the corresponding disclosure is opened.

## PipelineCreditPricingPage

Purpose:
Give a platform operator one protected source of truth for country-local Pipeline Credit acquisition, globally credit-priced GSN services, discovery evidence, and reviewed enforcement without hardcoding customer amounts into user screens.

Route:
- `/app/command-center/pipeline-credit-pricing`

Must show:
- one compact pricing status: Research, Shadow, Pilot, Enforced, or Suspended;
- a country/currency acquisition profile with a standard credit-pack quantity, local price, evidence summary, and immutable version;
- a blank research/not-configured state until an operator deliberately records a draft acquisition pack or service price;
- one compact service row for each registered chargeable service code;
- each service's global immutable version, credit cost, unit, duration, connection status, and enforcement state;
- a shadow preview that cannot debit or create a spendable customer quote;
- one progressive `Review enforcement` flow for the selected country/package and service set;
- privileged `Enforce and lock` and `Suspend` actions with effective time, immutable history, and no deletion of prior evidence.

Implementation checkpoint - 2026-11-12:
- The dormant control plane is implemented: immutable global commercial-status versions and country acquisition-pack versions; Command Centre editing for global service credit costs, commercial status, and country-local acquisition packs; one-click `Suspend`; client-region-independent quotes using global service cost; and Vault control that prevents shadow/pilot previews from being agreed or spent.
- `Research` blocks quotes/debits; `Shadow` and `Pilot` create only non-spendable previews; `Enforced` is the only spendable mode; and `Suspended` blocks new decisions. The global payment-operations guard remains independent. Acquisition-pack configuration is separate from the disconnected checkout path. No price or pack is seeded or activated.
- Validation recorded: 38 backend-focused tests, three named frontend audits, and the 327-module production frontend build.
- `Review enforcement`, effective time, named cohort, server-resolved billing country, and pack checkout remain outstanding; therefore the default stays `Research` and no operator value is seeded.

Rules:
- Platform-admin access only; community admins and ordinary members cannot change global pricing.
- User-facing purchase screens submit a service code and governed quantity, never a client-owned amount, country, pricing region, conversion, or debit.
- The server resolves the account's approved billing country/profile. Country changes require governed review and affect future acquisition quotes only.
- Regional affordability changes the country-local acquisition price of credits. Ordinary service debits remain global unless an exceptional delivery-cost rule is explicitly approved.
- Saving research, draft, or shadow values must not activate charging. Enforcement requires a reviewed privileged action that creates a new immutable effective version.
- Every operator change creates a new server-side version; later changes never rewrite accepted acquisitions, quotes, spends, balances, or rights.
- An unconfigured or unenforced acquisition pack cannot create a customer top-up order. An unconfigured, unenforced, or unconnected service cannot create a spendable quote.
- Global payment suspension and Pipeline Credit commercial enforcement must both block debit. Existing history and delivered rights remain visible.
- Existing paid rights and historical direct-payment records remain valid and are never charged again.
- The first connected delivery is `vault.slot`; other registered services may be priced in preparation but must not claim connected delivery until their atomic debit-and-delivery handler exists.
- Credits are non-cashable service-use rights, not money, savings, lending, cash-out value, or ordinary user-to-user transfer.
- Full research and architecture are maintained in `docs/GSN_PIPELINE_CREDIT_REGIONAL_AFFORDABILITY_AND_ENFORCEMENT_ARCHITECTURE_2026-11-12.md`.

## AdminCommunityOwnershipPage

Purpose:
Platform-admin Command Centre tool for resolving a blocked community name by assigning a verified canonical owner/admin to the existing community record.

Must show:
- one compact decision summary for the currently selected case lane
- community lookup by name
- owner lookup by member identity signal
- exact community and owner selection
- compact case chooser separating owner repair, steward setup, pilot cleanup, and lifecycle close/suspend decisions
- steward setup preview/record controls for preparing a hidden organisation/community shell before owner acceptance
- pilot data cleanup preview/record controls for cleaning public-facing setup/test data while preserving audit history
- ordinary community lifecycle preview/record controls for active, dormant, or closed status
- preview before mutation
- evidence confirmation checkbox
- lifecycle confirmation checkbox where status is being changed
- reviewer note
- final record action
- history-preserved boundary language

Rules:
- Route is `/app/command-center/community-ownership` and must remain platform-admin only.
- The first surface must present four stable case lanes only: `Owner repair`, `Steward setup`, `Pilot cleanup`, and `Lifecycle close`.
- Show only the selected case lane's work area. Do not expose steward setup, pilot cleanup, both lifecycle forms, both ownership forms, and ordinary owner repair together in one long operator page.
- Inside `Owner repair`, require an explicit `Community` or `Community Domain` scope before showing the corresponding workflow. Inside `Lifecycle close`, use the same two-scope boundary.
- Switching lanes or record scope may hide unfinished fields but must not submit, clear, or mutate them. Existing preview and confirmation rules remain authoritative.
- The case chooser must map each real-life case to the existing engine: owner repair for transfer/release, steward setup for prepared shells, pilot cleanup for public setup/test traces, and lifecycle close/suspend for organisation exit.
- The tool must not delete the existing community, erase prior admins, or remove historical evidence.
- Steward setup can reserve and prepare a hidden ordinary community shell from a supplied brief. It must keep status `steward_setup`, stay hidden from normal member lists, and avoid claiming verified ownership until evidence-checked owner repair releases it.
- Steward setup must not overwrite an active community name, publish the community, delete evidence, remove members, or transfer ownership.
- Pilot data cleanup can close an ordinary community, clear public community/marketplace text, and archive related shops, products, and spotlights when real/test details were used during setup. It must preserve the community record, users, memberships, identity records, trust events, and name reservation; it must not be treated as legal erasure, hard delete, duplicate-name freeing, or evidence that the organisation accepted GSN.
- Ordinary community lifecycle can mark an example/setup community `active`, `dormant`, or `closed`; dormant/closed communities must stop appearing in normal member community lists while the community name, memberships, and trust-event history stay preserved.
- Ordinary community lifecycle must not transfer ownership, remove members, create a Community Domain/payment, or globally ban an identity.
- Preview must be read-only.
- Execute must require evidence confirmation and a reviewer note.
- Successful owner-repair execution records the selected user as `created_by_user_id`, ensures an active admin membership, and logs a trust event for audit.
- If owner repair is executed against a `steward_setup` community, evidence confirmation releases that community to `active`; dormant/closed communities are not automatically reactivated by ordinary transfer.
- If the rightful owner has a recorded onboarding intake but no GSN identity because the duplicate community name blocked account creation, lookup may show that intake as a repair source. Preview must remain read-only; execute must create the missing GSN identity from recorded intake evidence before assigning ownership.
- Redirect aliases may preserve `community_name` and `owner_query` query parameters so Command Centre can open directly to a named pilot case.
- Ordinary visits must not preload a real organisation, member ID, email address, or phone number into owner repair, pilot cleanup, or lifecycle controls. A deliberate query-parameter handoff may prefill the named case.
## SupportPage

Route: `/app/help` (`/app/support-desk` redirects here; `/app/support` remains Loans & Support).

Purpose:
Let a signed-in user ask GSN or their governed admin for help when the app is difficult, blocked, or confusing.

Must show:
- one clear state such as `Help desk`
- Ask for help as the primary action
- compact facts for open cases, waiting admin, waiting user, and resolved cases
- issue type chooser
- short message field
- optional screenshot or picture attachment
- user's recent support cases
- selected case thread with user/admin messages
- clear status and next action

Rules:
- This is app/user support, not Loans & Support, Community Notice Board, or Community Domain governance.
- Do not expose policy, node, reviewer, lineage, or advanced governance language.
- First version is async chat-style support, not live websocket chat.
- Picture attachment is evidence for support review only; it must not become a public record, Trust Passport evidence, payment evidence, or identity verification.
- Keep WhatsApp/email support as a fallback only.
- Action Inbox may notify users about replies or resolution, but the case thread remains the source of support conversation truth.
- On phone, show one short Help desk question, the four case facts in one compact two-column block, and then the Ask for help form. Keep the longer scope explanation off the first phone surface and do not repeat `Ask for help` plus `New support request` as two competing headings.

Primary action:

```text
Ask for help
```

## AdminTrustEventsPage

Route: `/app/command-center/trust-events`.

Purpose:
Give admins a compact review queue for recent Trust Event evidence before they open deeper analytics, graph, or identity-risk tools.

Must show:
- Command Centre navigation
- one compact `What needs review?` summary
- total event count, last-24-hours count, and negative-delta count
- plain warning that a negative delta is a review signal, not proof of wrongdoing
- event type, recorded time, delta, event reference, actor and subject references
- short recorded reason or note
- copyable bounded event snapshot
- source-event details available only after the admin opens them
- deeper analysis destinations inside one compact disclosure

Rules:
- Keep the route admin-only and preserve the append-only Trust Event record boundary.
- On phone, do not repeat the page purpose in a second explanation block or expose all deeper-analysis links before the event list.
- A negative delta must not be presented as guilt, fraud, misconduct, or a final identity decision.
- Copying an event snapshot must retain the existing privacy and authority limitations.
- Raw source details stay closed by default and must use the existing stable per-event action.
- Analytics, Trust Graph, Identity Risk, and Command Centre destinations remain available without becoming competing first-surface actions.

Primary action:

```text
Open source details
```

## AdminIncompleteLoansPage

Route: `/app/command-center/incomplete-loans`.

Purpose:
Give admins a compact selected-community queue for incomplete support items that need a decision, coverage, or time review.

Must show:
- Command Centre navigation
- selected community context
- one compact `What needs attention?` summary
- incomplete-item, ending-soon, and missing-decision counts
- total coverage gap and locked support coverage in one compact block
- a plain warning that locked support coverage is a recorded support position, not proof of cash received or payment made
- each support item's amount, requester reference, status, support decisions, coverage gap, and time remaining
- copyable bounded queue and per-item snapshots
- Support Summary as the primary per-item action
- Copy queue, Operations, Bank Console, and Command Centre inside one compact `Queue tools` disclosure

Rules:
- Keep the route admin-only and scoped to one selected community at a time.
- Do not change the existing incomplete-support endpoint, permission check, or support-record fields for this presentation cleanup.
- This queue does not approve a whole support request, confirm payment or cash receipt, settle exposure, or authorize release of goods or money.
- On phone, do not repeat the page purpose in a second explanation block or expose all queue tools before the support list.
- Keep support and queue snapshots bounded by their existing privacy, evidence, and authority limitations.
- Present one support item at a time as a compact three-fact review: support decisions, coverage gap, and time remaining.

Primary action:

```text
Support Summary
```

## AdminIdentityRiskPage

Route: `/app/command-center/identity-risk`.

Purpose:
Give platform admins a compact identity-evidence queue while keeping phone recovery and duplicate reconciliation available only when the operator deliberately opens those protected tools.

Must show:
- Command Centre navigation
- one compact `What needs review?` summary
- intervention-account, monitor-account, and total-signal counts
- a plain warning that an identity signal is a review prompt, not proof of fraud, wrongdoing, or duplicate identity
- the identity signal queue with user reference, signal count, risk reading, signal type, description, severity, and recorded time
- full per-user signal records available only after the admin opens them
- a compact `How to read identity risk` disclosure
- a `Phone recovery review` disclosure that opens automatically when the sign-in recovery handoff includes a phone or GSN ID
- a closed `Reconcile duplicate identities` disclosure

Rules:
- Keep the route and all identity-risk, phone-lineage, manual-recovery, and reconciliation endpoints platform-admin only.
- An identity-risk signal must not be presented as guilt, fraud, misconduct, or a final identity decision.
- Phone-lineage lookup remains read-only and must not merge, release, verify, or move a phone number.
- Manual recovery reset must retain owner-proof confirmation, reviewer note, stale-phone review where required, activation checks, and one-time temporary-password handling.
- Duplicate reconciliation must remain preview-first. Execute remains disabled until the owner-confirmation control is checked.
- On an ordinary visit, recovery guidance and reconciliation controls stay closed so the identity evidence queue remains the core page responsibility.
- A sign-in recovery handoff carrying `phone_e164`/`phone` or `gmfn_id`/`gsn_id` must surface the recovery tool immediately without weakening its checks.
- Preserve all full-record disclosures and existing evidence/audit history.

Primary action:

```text
Open signal record
```

## SystemOperationsPage

Route: `/app/command-center/system-operations`.

Purpose:
Give a platform admin one live reading of entry-support, bank, incomplete-support,
pool, expected-payment, identity, and system-readiness pressure before opening
the queue or page that owns the work.

Must show:
- Command Centre navigation
- one compact `What needs attention?` summary
- selected community, entry-needing-help count, immediate-queue count, and
  high identity-case count
- one visible state-aware action that opens the matching local disclosure or
  owning admin page
- a plain boundary that queue readings are not proof of wrongdoing, payment,
  settlement, or authority to release money, goods, or credit
- overview, entry support, live signals, operational queues, and next pages in
  closed disclosures

Rules:
- Keep the route platform-admin-only.
- Preserve the existing endpoint scopes, row limits, signal ordering, identity
  photo review controls, correction reason, audit messages, and private photo
  evidence handling.
- Entry records needing help take first priority, followed by missing community
  context, unmatched bank events, incomplete support close to auto-cancel,
  pending pool review, high identity signals, open expected-payment records,
  unhealthy diagnostics, and calm-state review.
- The first action may reveal the existing overview, entry-support, or signal
  disclosure, or navigate to the existing page that owns the intervention. It
  must not itself approve, reject, reconcile, settle, release, or mutate a
  record.
- Do not expose the signed-in operator name or role as operational facts.
- Do not restore repeated explanation panels, an exposed six-tile overview,
  open applicant records, open live signals, or exposed next-page actions.
- Reset the disclosure-storage version when introducing this compact default so
  returning pilot users do not inherit the superseded exposed layout.

Primary action:

```text
Review entry support
```

## AdminTrustGraphPage

Route: `/app/command-center/trust-graph`.

Purpose:
Give a platform admin an honest selected-community relationship-evidence
reading while the product does not yet have a correctly scoped community graph
endpoint.

Must show:
- Command Centre navigation
- one compact `What does the relationship record show?` summary
- selected community, graph-feed status, available evidence-signal count, and
  watch/flagged count
- `Graph feed: Not connected` while no community graph contract exists
- one visible next action: `Review evidence signals` when selected-community
  Trust Events produce fallback signals, or `Read structure limits` when no
  fallback signal is visible
- a plain boundary that relationship evidence is not proof of wrongdoing, a
  complete network map, a final identity decision, or release authority
- structure limitations inside a closed disclosure
- the existing bounded selected-community Trust Event fallback signals inside
  a closed disclosure
- Trust Analytics, System Operations, Exposure, and Command Centre inside a
  closed next-pages disclosure

Rules:
- Keep the route platform-admin-only.
- The active backend `/admin/trust-graph/{user_id}` contract is user-rooted,
  not community-rooted. Never pass the selected community ID as `user_id`.
- Until a separately approved community graph endpoint and payload contract
  exist, do not claim node, relationship, cluster, or centrality totals for the
  selected community.
- Preserve the selected-community Trust Events request, 60-record limit,
  fallback signal classification, ordering, and ten-row visible bound.
- The visible next action may reveal and scroll to the existing signal or
  structure-limit disclosure. It must not write, approve, recompute,
  reconcile, or change a Trust Event.
- Do not expose the signed-in operator name or role as graph facts.
- Do not restore repeated explanation panels, a duplicate five-tile overview,
  or treat zero graph rows as proof that no relationships exist.

Primary action:

```text
Review evidence signals
```

## TrustAnalyticsPage

Route: `/app/command-center/trust-analytics`.

Purpose:
Give a platform admin one selected-community reading of recorded Trust Event
movement before the operator chooses a deeper review page.

Must show:
- Command Centre navigation
- one compact `What does the record show?` summary
- selected community, recorded-event count, built/protected count, and
  weakened/repair count
- one visible next action: `Review recent timeline` when records exist, or
  `Read the guide` when the selected community has no visible record
- a plain boundary that the reading is not proof of wrongdoing, a final
  identity decision, or authority to release money, goods, or credit
- the existing strongest positive and weakened/repair event mix inside a
  closed disclosure
- the existing bounded recent timeline inside a closed disclosure
- reading guidance and System Operations, Exposure, Trust Graph, and Command
  Centre destinations inside one closed disclosure

Rules:
- Keep the route platform-admin-only.
- Preserve the existing Trust Events endpoint, selected-community scope,
  120-record request limit, category classification, date sorting, trend
  comparison, and bounded event lists.
- The visible next action may reveal and scroll to the existing timeline or
  reading guide. It must not write, approve, recompute, reconcile, or change a
  Trust Event.
- Do not expose the signed-in operator name or role as analytics facts.
- Do not restore repeated explanation panels, a duplicate six-tile overview,
  or exposed next-page actions.
- A weakened or repair classification is a review reading from event wording;
  it is not proof of fraud, guilt, misconduct, or a final identity decision.

Primary action:

```text
Review recent timeline
```

## ExposureAdminPage

Route: `/app/command-center/exposure`.

Purpose:
Give a platform admin one selected-community reading of supporter exposure,
stale demand, incomplete support, pending pool review, and unmatched bank-event
pressure before opening the page that owns an intervention.

Must show:
- Command Centre navigation
- one compact `What needs attention?` summary
- selected community, at-risk member count, bounded action-queue count, and
  total exposure reading
- one visible next action: `Review action queue` when queue items exist, or
  `Review pressure details` when the queue is calm
- a plain boundary that exposure is a risk reading, not settlement, release
  authority, evidence of wrongdoing, or evidence that money moved
- concentration and queue pressure inside a closed disclosure
- the existing bounded combined queue inside a closed disclosure
- System Operations, Trust Analytics, Trust Graph, and Bank Console inside a
  closed next-pages disclosure

Rules:
- Preserve the existing exposure formula, pressure thresholds, queue ordering,
  bounded queue size, API payloads, and owning-page destinations.
- The visible next action may reveal and scroll to the existing queue or
  pressure disclosure. It must not approve, reconcile, settle, release, or
  mutate any record.
- Do not expose the signed-in operator name or role as first-surface risk facts.
- The active backend exposure-summary endpoint is platform-admin-only. The
  shared frontend Command Centre parent currently admits `adminOrClanAdmin`;
  until that route/auth mismatch receives an explicit product decision, show
  an honest unavailable state to a caller rejected by the backend and do not
  invent exposure totals.
- Keep intervention controls in the page that owns each queue item.

Primary action:

```text
Review action queue
```

## RevenueAllocationPage

Route: `/app/command-center/revenue-allocation`.

Purpose:
Give an authorised community or platform admin one read-only allocation
breakdown for a selected support item without presenting the record as proof of
payment, settlement, disbursement, or release authority.

Must show:
- Command Centre navigation
- one compact `What needs review?` summary
- current community, selected support ID, review state, and read-only boundary
- one visible support-ID lookup action
- Copy summary only after an allocation has loaded
- the returned amount, service fee, platform revenue, supporter pool, net
  disbursed preview, pool used, support gap, and remaining amount
- field-level returned evidence inside a closed disclosure
- Support Summary, Support Workbench, Finance, Loan Support, Marketplace, and
  Money Out destinations inside a closed next-steps disclosure

Rules:
- Keep the route limited to `adminOrClanAdmin` and preserve the backend
  community-membership/admin check.
- Keep the existing revenue-allocation endpoint and returned-field
  normalisation unchanged.
- The ordinary phone visit must show one lookup action, not duplicate Load and
  Copy controls above and inside the same card.
- Do not expose signed-in member identity or GSN ID as first-surface allocation
  facts; those values may remain in the bounded copied internal summary.
- Open the allocation summary after a successful lookup. Keep field-level
  evidence and next-page destinations closed until deliberately opened.
- Never describe a returned allocation as a receipt, payment instruction,
  settlement confirmation, payout approval, proof that money moved, or
  authority to release goods, credit, or money.

Primary action:

```text
Load allocation
```

## AdminSupportPage

Route: `/app/command-center/support`.

Purpose:
Give platform admins a simple queue for user support cases and replies.

Must show:
- open support queue
- selected case details
- requester reference, community context when available, issue type, status, and last update
- message thread
- attachment metadata and safe links where available
- reply field
- status controls: waiting admin, waiting user, resolved

Rules:
- This is a practical support queue, not a governance decision engine.
- Do not use Community Domain action-review policy/node machinery for ordinary support.
- Admin replies should notify the requester through Action Inbox.
- Resolution should not delete the case or message history.
- On phone, keep the queue and selected case as one-at-a-time task states. Choosing a case opens its thread; Choose another case returns to the queue. Show one short queue question and compact counts before the active state, while the longer governance boundary remains desktop-only.
- Admin can see all support cases; normal users can see only their own cases.

Primary action:

```text
Reply
```

## AdminGsnHouseCampaignPage

Route: `/app/command-center/gsn-campaigns`.

Purpose:
Give platform admins one controlled place to publish an official GSN Spotlight campaign into selected active communities while respecting Community Domain advertising exclusions.

Must show:
- Command Centre header and back navigation
- official `GSN` system-publisher identity, separate from the signed-in admin
- compact active-inventory status with expiry and a manual refresh
- campaign history with status plus separate issued-for-delivery, seen, and unique-viewer counts
- current distinct addressable active member accounts for eligible destinations, explicitly separated from `connected now`, which is not recorded
- a quotation-only paid-repost equivalence using the existing matrix: promotion count x eligible destinations x chargeable days; it must state that no credit or payment moves
- a guarded emergency stop requiring an audit reason and explicit permanent-withdrawal confirmation
- compact per-campaign destination status with a guarded one-community stop requiring an audit reason and explicit confirmation
- searchable community destination chooser using visible community names and codes
- eligible and blocked destination rows, with a plain-language reason for every blocked row
- selected and excluded destination summaries before publication
- one short campaign message shared by the prepared batch
- one public advertiser contact phone shared by the prepared batch
- one required advert-group expiry date and time shared by the prepared batch
- one optional timed delivery mode with an absolute start/end window, named time basis, and interval shared by the prepared batch
- a compact queue of one to ten prepared pictures and/or verified short videos
- read-only campaign preview before publication
- explicit final confirmation that the campaign is official GSN communication and does not endorse a member, shop, or Community Domain
- publication result with published and excluded destination counts
- explicit unpublished-review discard with reference-safe uploaded-media cleanup
- compact governance details explaining the selected group expiry, 24-hour starting default, destination exclusion recheck, audit record, payment-evidence boundary, and non-endorsement boundary

Rules:
- The route and every related API action must remain platform-admin only.
- GSN house promotions form a central inventory and may overlap. This exception applies only to the reserved `GSN-HOUSE` system publisher; ordinary member/shop campaigns retain the one-active-owner rule.
- Publication identity is the reserved non-login system publisher `GSN-HOUSE`; the signed-in admin remains the audit actor.
- On phone, keep the first surface compact: show one draft summary plus the current campaign state and expiry. Keep the live message, delivery figures, destination controls, and emergency stop inside one clearly named delivery-report disclosure. Refresh status must remain immediately available, and the disclosure label must make the campaign controls discoverable.
- Present the publisher as three compact operator workspaces: `Audience`, `Campaign`, and `Monitor`. Only one workspace may be exposed at a time on the primary surface; changing workspace must preserve the current draft and selected destinations.
- Destination discovery and selection must use human-readable community names/codes; raw internal ids must not be the primary operator-facing label.
- Destination discovery must remain usable with thousands of communities: use bounded server-side pages, retain selections across searches and pages, and render compact rows rather than a full card for every community. Result counts must distinguish all matches from eligible and blocked communities on the current page.
- Audience shortcuts must remain truthful. `All communities` may open the complete paginated directory, while `Select this page` may select eligible rows on the current page. Do not label a bounded page or the current 100-community publication contract as a global all-community broadcast. Continent or regional publication shortcuts require canonical geography coverage and a server-authoritative audience-scope contract; do not infer them from community names.
- A large retained audience must not render one removal card for every selected community. Show a bounded preview and a truthful remaining count while keeping all selected ids in the draft.
- An explicitly selected active free community is eligible by default. It does not need a Community Domain record before GSN advertising can enter available Spotlight space.
- A linked Community Domain may block GSN house campaigns by recording `domain.central_advertising.allow_gsn_house_campaigns: false`. An inactive community/domain or a Domain Spotlight mode of `off` also blocks delivery.
- Blocked or explicitly excluded destinations must be visible but not selectable.
- Eligibility must be rechecked by the backend when each destination is served. A later advertising exclusion must stop delivery.
- Preview must be read-only and must happen before the final publish action becomes available.
- Preview audience uses the distinct union of active membership accounts across currently eligible selected communities, not a sum that double-counts a member in two communities. It is an addressable-account fact, not a guaranteed view or online-presence claim.
- Repost equivalence is planning/reporting only. It must reuse the existing Subscription Spotlight credit pricing function and must not create a MarketplaceProductRepost, payer, shop, payment instruction, debit, or beneficiary record for a GSN-HOUSE campaign.
- Normal rotation remains the default and must preserve the existing Spotlight pacing and selection behavior. Timed delivery is an additive, GSN-HOUSE-only choice for one campaign; it must not change ordinary member/shop rotation.
- A timed interval means one network-wide eligible qualifying-presentation opportunity at each anchored slot while the selected window is open. It is not a guaranteed clock-time playback, audience-wide broadcast, handset receipt, unique reach, sale, or delivery to every selected community. If no eligible viewer has Spotlight open, the board must report the due opportunity as unfilled instead of shifting the entire schedule or claiming delivery.
- Timed windows must end on or before the reviewed advert-group expiry. The backend must anchor later slots to the original start time, cap the interval to 5-1,440 minutes, persist the schedule in the existing campaign pacing authority, and expose requested, due, qualified, and unfilled-due counts without adding a second serving engine.
- Repost-equivalent timed quotation uses promotion count x eligible destinations x scheduled opportunities. The additional peak-time surcharge rate remains policy-undecided, must be labelled unquoted, and must not move money or credits.
- The phone may select up to ten media files in one action. Preparation and upload must run sequentially, show progress, and keep the page responsive. Before read-only review the prepared queue exists only in the current browser session, so the screen must tell the operator to keep the page open.
- Read-only review uploads each prepared file to managed GSN storage without publishing it. Every queued media item becomes one independent GSN house campaign using the shared message and selected destinations.
- The operator must select one expiry date and time before read-only review. The exact reviewed timestamp applies to every independent campaign created from that media group, is sent with every sequential publication request, and appears in review and campaign history. Twenty-four hours is the editable starting default, not a maximum; an admin may select a later future date for an approved multi-day or multi-month campaign. The backend rejects expired timestamps. Older trusted callers that omit expiry retain the authoritative server-assigned 24-hour default so no house campaign becomes unbounded. Expiry is a serving boundary and must not be represented as proof of payment, payer authority, or settlement.
- The review action must remain tappable before the draft is ready and explain every missing requirement in the same action area. It must never appear silently disabled merely because destination, message, or media is missing.
- On phone, the review action must appear immediately after the media picker and preparation status, before the first-media preview and prepared-media list. Its label must make the complete path obvious (`Review and publish`) while still stating that the first tap opens a final check and does not publish immediately.
- The message field may retain the backend's 2,000-character maximum, but the screen must explain that this is only an allowance and that one short sentence is sufficient; it must not present a bare counter that looks like a writing requirement.
- Every new GSN house promotion must store an admin-supplied public advertiser phone in international `+country-code` format. The same phone applies to every media item in the reviewed batch and appears in read-only review and campaign history. Public Shop uses that exact phone for the single `Contact advertiser` commercial action and must not invent a website, a member Shop, or `/shop/GSN-HOUSE`; older records without a phone remain readable without manufacturing a destination. Member Spotlight uses `Request to buy` for a linked priced product, `Request quote` for a linked unpriced product, and `View shop` when no product is linked. Product requests write only after explicit confirmation, reuse one idempotent private DemandBox buyer-seller conversation plus existing Trade Record/banking/fulfilment, and state that payment, final price and availability remain unconfirmed. Product-active state may prevent a request, but Spotlight must not infer stock, booking capability or availability from advert wording, category or expiry.
- The final batch publish action must require one explicit confirmation and a distinct idempotency key for every media item. Publication runs sequentially, shows progress, preserves already-published results after a later failure, and resumes without duplicating successful campaigns.
- Discarding an entirely unpublished batch must attempt reference-safe cleanup for every uploaded media item. Once any item has published, the page must not discard or delete media that may already be referenced.
- Emergency stop must permanently withdraw the canonical campaign and placements, invalidate pending presentation leases, preserve history, record the signed-in admin as actor, and remain idempotent on retry.
- Destination management must stay inside the selected campaign's operations details. It must show each community by visible name/code, distinguish current policy permission from actual delivery status, and preserve a withdrawn destination plus its reason in the campaign record.
- Stopping one destination must require a reason and confirmation, stop only that community's future delivery, preserve prior evidence, and keep other permitted destinations live. The final serving destination must direct the operator to the whole-campaign emergency stop instead of disguising full closure as a partial change.
- Only one destination-stop task may be open at a time. Use one serving-community selector and one review action instead of placing a destructive button on every destination row. Its success or blocker must appear in the same campaign area, and the action must not create advertising consent, payment, member credit, entrepreneur rights, or endorsement.
- Operator-facing reporting must describe issued presentation leases as `issued by GSN` and qualifying visibility events as `seen`. Issuance does not prove handset receipt. Delivery-round counters remain technical pacing data and must not be presented as personal impressions. None of these counts may be relabelled as video playback, completion, sales, or verified-human reach.
- Discarding an unpublished review may delete only a GSN-managed Marketplace upload that has no surviving database reference. Referenced media must be retained.
- An official campaign expires at its persisted admin-selected advert-group timestamp. For normal rotation, quotation-only chargeable days are the rounded-up calendar-day span from campaign start to expiry; timed campaigns continue to quote their explicit scheduled opportunities. Actual payment remains outside this publisher and must not be inferred from the expiry. Its explicit advertiser phone is a public contact route only; it must not create a member shop, seller trust claim, member endorsement, or Community Domain endorsement.
- The pilot rail rotates automatically every five seconds without adding manual next, previous, pause, or fast-forward controls. Existing qualification, hidden-tab, reduced-motion, Dashboard Market Wisdom, Marketplace, Public Shop, Community Home, and Owner Shop Control boundaries otherwise remain unchanged.

Spotlight Slice 2 isolated simulation:
- The existing Command Centre campaign page may expose a feature-gated `Campaign schedule Â· protocol 1.3` programme board. This is an operator simulation inside the existing page, not a new screen, scheduler, purchase route, or serving engine.
- The simulation must be platform-admin only and default off behind `GSN_SPOTLIGHT_SLICE2_SIMULATION_V1_ENABLED`. It must not collect payment, debit Pipeline Credits, persist a live booking, activate a live campaign, change live capacity, or create a customer promise.
- The board must show the selected advert and media, authorised communities, region and timezone, service date, morning/afternoon/evening windows, expiry, purchased allocation, capacity/conflicts, funding classification, and actual delivery.
- The accessible list view must expose the same programme facts as the visual board. Cards alone are not sufficient.
- One Pipeline Credit is quoted at GBP 0.50 and models 30 scheduled opportunities: 10 morning, 10 afternoon, and 10 evening. Selecting several media items or communities must not multiply one booking's entitlement.
- The board must keep scheduled entitlement, supplied opportunities, qualifying impressions, recognised reach, and selection-system considerations separate. A considered advert is not a supplied opportunity.
- Reference scenarios must include one fulfilled booking, one GSN-caused shortfall with a clearly simulated remedy that retains the original funding classification, and one idempotently recovered interrupted batch with no duplicate booking.
- The simulation frequency proof must key the five-view limit by recognised viewer, advert, and authoritative service day. Additional bookings, overlapping communities, and duplicate batches must not reset the count; the sixth automatic presentation is suppressed.
- House campaigns, merchant purchases, and sponsor-funded programmes must remain visibly classified. Their funding labels must not be inferred from delivery counts.
- Reversible pause must map to the existing correction-hold authority. Permanent stop must map to the existing withdrawn authority. The page must not present these as the same action.
- `Europe/London`, the proposed daypart clock windows, the one-community-per-credit audience scope, the simulated capacity value, and the whole-package restoration remedy are versioned test parameters only. They remain explicit live-service decisions.
- The existing live GSN-HOUSE operations, destination exclusions, emergency stop, publication controls, pacing, and delivery reports remain authoritative and unchanged by this simulation.

Primary action:

```text
Review and publish
```

After a valid read-only review and explicit confirmation:

```text
Publish GSN campaign
```

## Support And Simplification Direction

Underused systems to surface carefully:
- Sign-in WhatsApp/email support remains a pilot fallback, but support cases are the in-app source of truth after sign-in.
- Community Notice Board should become the visible communication hub for announcements and meeting interest summaries, while meeting RSVP counts remain structured meeting data.
- Action Inbox should stay the alert surface for support replies and resolution, not the place where support cases are authored.

Overbuilt systems to simplify on the first surface:
- Community Domain Action Reviews remain detailed governance infrastructure, but ordinary users should see simple labels: My requests, Waiting for admin, Needs changes, Resolved.
- Policy, node, lineage, evidence metadata, and apply mechanics belong behind admin/advanced controls.
- Do not delete heavy governance tools until route references, backend tests, and domain contracts prove they are unused.

## CommunityNoticePage

Route: `/community-notices/:publicCode`.

Purpose:
Present one detached, public announcement package produced by the existing
Community Notice engine. It is the destination shared through the WhatsApp
Bridge and existing social-share controls. It is not an announcement creator,
community home, public directory or admin surface.

Must show when supplied by the notice:
- GSN transmission / community announcement identity
- source community name, announcement headline, full message and published time
- attachment action and an inline image preview when the attachment is a poster
- public QR code and a copy-link action
- existing social-share chooser, including WhatsApp and Facebook where supported
- verified published announcer WhatsApp/call actions, or a truthful message that contact was not published
- acknowledgement action
- existing Yes/Maybe/No availability action when enabled
- a custom one-answer or multiple-answer poll when enabled, preserving the creator's question and two to seven choices

Rules:
- Reading, opening attachments, copying and sharing remain public.
- Acknowledgement and availability always require a signed-in active member of
  the source community. Custom polls default to that same member-only rule.
  When the creator explicitly selects `Anyone with the announcement link`, a
  signed-out or non-member visitor may submit through the governed public poll
  endpoint without being added to the community or member roll call.
- Yes/Maybe/No availability and the custom-choice poll are distinct contracts.
  Do not nest weekdays or other poll options under Yes/Maybe/No.
- A respondent taps one or more permitted choices and presses one `OK` action;
  no typed response is required. The latest submitted set replaces the earlier
  member-account response or public browser-token response as applicable.
- The authenticated Community Bulletin may show aggregate counts per choice.
  In multiple-answer mode, a member counts once under every selected choice
  and once in the unique respondent total. Authorised community admins may
  deliberately open a private Poll roll call for necessary follow-up.
- On the detached package, show aggregate poll results before and after a
  response so every reader can see the useful community count. Do not expose
  member names or other roll-call identity there.
- Public-link responses use a high-entropy browser token that is hashed before
  storage. Store choices only: no respondent name, contact or raw IP. Enforce
  per-connection and per-token throttling. Label public totals as browser
  responses, not verified unique people; clearing browser storage or changing
  devices can still produce another response.
- Do not expose the creator, creator tools, wider community navigation, member
  lists, acknowledgement roll call, poll roll call, availability totals,
  member/public response splits or any response identity to an anonymous
  visitor. Aggregate poll choice counts may remain visible.
- Expose announcer contact only when the sender deliberately published a
  verified public contact with the notice.
- Reuse the existing Community Notice Trust Event, verified-media, WhatsApp
  Bridge and social-share engines. One narrow aggregate-only public-response
  table is allowed because Trust Events require a real user identity and must
  not falsely attribute anonymous votes. Do not create a standalone poll app,
  duplicate sharing system, public identity list or public roll call.
- The detached phone package must stay compact: community identity, headline,
  a short message or three-line preview, and any active response task remain
  visible. A long full message opens through `Read full message`; attachment,
  announcer contact, sharing/QR and the longer page boundary start behind
  separate closed rows with explicit plus/minus state. Short helper and result
  language must carry the same permission and accuracy meaning without
  repeating paragraphs.
- When an authenticated member opens a Bulletin announcement that has a public
  package, its detail panel must expose one `Share announcement` action using
  the existing social-share chooser. Keep that action behind `Open notice` on
  phone; do not add a new bridge engine or auto-post to an external channel.

## WhatsAppBridgePage

Route: `/app/whatsapp-bridge` (`/whatsapp-bridge` redirects here).

Purpose:
Let a signed-in community owner, admin, or member broadcast already-published
Community Domain bulletin outputs to approved external channels. The bridge is
not a general signpost, not a join route, not a creation route, and not a
directory of GSN internal features.

Must show:
- Community Domain Bulletin Bridge title
- clear statement that it broadcasts approved public bulletins only
- latest selected-community public bulletin link when one exists
- Copy Bulletin Message action, enabled only when a public bulletin link exists
- Share to WhatsApp action, enabled only when a public bulletin link exists
- existing social-share chooser for the same public bulletin package
- a no-bulletin-ready state when no public bulletin output exists
- channel-governance framing for WhatsApp, social pages, and email groups
- decision boundary that GSN records only actions completed inside GSN

Rules:
- Do not scrape, read, or import WhatsApp group conversation.
- Do not claim WhatsApp delivery, read receipt, vote evidence, or member consent.
- Do not expose GSN internal feature pointers, source tools, admin tools,
  creation screens, membership gates, Community Domain setup, Demand Box,
  Ask Community, shop management, Spotlight management, reports, approval, or
  verification functions inside the bridge.
- The bridge must not expose a broad public menu for Demand Box or Ask Community.
- The bridge must not share itself as a fallback public doorway.
- The bridge must skip Ask Community / market-need-pulse records even if legacy data still exposes a public notice path; Demand Box owns those requests.
- The only outward link from this page should be an already-created public
  bulletin/output link such as `/community-notices/:publicCode`.
- Automatic multi-channel forwarding requires governed channel connections,
  account authorization, consent/privacy review, and a delivery audit trail; do
  not present that as live until those integrations exist.
- Acknowledgement, availability and custom-poll responses happen inside the
  detached GSN announcement package after membership is verified. Approval,
  verification and administration remain inside their owning authenticated GSN
  screens.
- WhatsApp Status may be a reminder only because it disappears.

Primary action:

```text
Copy Bulletin Message
```

## PublicMerchantDiscoveryPage

Route: `/discover`.

Purpose:
Let any visitor search only the shop products that an owner explicitly confirmed
for wider public discovery. This screen is not the authenticated community
Marketplace, a member directory, or a public TrustSlip search.

Must show:
- one compact search area for product/shop terms, category and general service area
- only privacy-approved, active and currently available owner-confirmed publications
- safe result cards with shop name, offer name, public media, price, category,
  broad service area, availability and whether a public contact route exists
- a direct link to the existing public shop
- clear empty and temporarily-unavailable states

Rules:
- No bottom navigation.
- Do not expose community membership, private contacts, exact home location,
  TrustSlip evidence, private requests, Vault content or administration data.
- Legacy products without an explicit publication record do not appear.
- Counts, pagination and suggestions must be calculated after every privacy and
  availability exclusion.
- The route fails closed when the discovery feature or shop privacy authority is
  disabled.
- A zero-result search shows one plain `Ask your community for this` action.
  GSN keeps the search words in expiring tab-session storage, routes a signed-out
  visitor through the existing sign-in screen, then opens the existing Demand Box
  create form with those words ready for review. Authentication and form opening
  must never post the request automatically, and private request text must not be
  placed in the URL.
- A signed-out public-Shop or linked-Spotlight seller enquiry preserves the exact
  product, Shop, community context, buyer note and stable retry identity in the
  same expiring tab-session boundary. After sign-in, the exact product reopens
  with one explicit `Continue seller enquiry` decision. Signing in must not send
  the enquiry, and a resumed in-app enquiry must not be diverted automatically to
  WhatsApp or copied text when the in-app write fails.
- Search responses are not publicly cacheable.

Primary action:

```text
Find products and services
```

## PublicDiscoveryControlPage

Route: `/app/shop-control/public-discovery`.

Purpose:
Give the shop owner a truthful preview and product-by-product decision before any
legacy product enters wider public discovery.

Must show:
- discovery and privacy-authority readiness
- the legacy-product notice
- each product's effective publication state
- Publish, Pause, Hide and Withdraw controls
- the direct-shop-link boundary

Rules:
- Publishing requires an explicit current-version confirmation.
- Pausing, hiding, withdrawing or expiry removes the product from wider search
  but does not disable its existing direct shop link.
- Private Vault products, inactive products and inactive/private shops cannot be
  published.
- This screen must not activate payments, Pipeline Credits or Spotlight.

## Bounded assistance integration contract - 2026-11-28

This contract applies to the locally implemented deterministic Market Wisdom,
fake-provider Shop Update writing assistance and the bounded guidance added to
existing screens. It does not authorise a live model, automatic publication or
an additional product engine.

### Dashboard Market Wisdom

- The user-visible product name is `Legacy`, with the line `Bridging the Gap`.
  Preserve `market_wisdom` as an internal route, API, storage and analytics
  compatibility name until a separate migration is approved.
- Present one coherent daily mentor lesson rather than five rapidly rotating
  messages. The first surface uses the owner-approved descending hierarchy:
  the governed lesson title, then one unified teaching panel containing three
  colour-separated zones in this order: `The takeaway`, `Try this today` with
  a polished target mark, and the working `Listen to the lesson` control with
  circular play/pause mark and visible waveform. Use internal dividers rather
  than three outer cards so these parts read as one lesson and do not compete
  as equal titles. Follow with one closed `Open explanation and tools` row.
- Keep `In simple words`, `Why this helps`, `How GSN helps`, device-voice
  settings, sharing, `Think & Apply`, feedback and commerce handoffs behind the
  closed explanation disclosure. Do not show static outcome icons that resemble
  navigation unless real separately approved destinations exist.
- Use colour to reinforce fixed roles rather than decorate the hero: cream/gold
  supports the takeaway, orange marks the immediate action label, blue identifies
  the working audio and disclosure controls, and green may mark learning/growth.
  Red remains reserved for a genuine warning or blocked state. Do not add
  abstract multicolour ribbons, waves or stripes to the destination artwork.
  Match the institutional edge discipline of `Your Focus Commitments`: use a
  crisp neutral outer boundary, controlled depth and one quiet blue-to-gold top
  light accent. Do not use a broad neon halo, and do not repeat lighting around
  the takeaway, action or audio zones.
- Teach as a patient mentor speaking to a complete beginner. Preserve the
  lesson's meaning, but do not assume academic or technical vocabulary. Use
  short ordinary words, explain one idea at a time and do not make a selection
  note, system observation, warning or formal report the visible lesson.
- The full lesson must carry enough detail to teach, not merely announce a
  principle. Use this reusable order: one believable named situation with
  concrete facts; what an experienced mentor notices; the lesson in ordinary
  language; how it applies in business or daily life; one practical action; one
  honest caution or limit; and the final learner question. Keep this depth in
  audio and the closed explanation/practice layer so the first surface remains
  compact. Do not publish invented earnings, testimonials, prices, guarantees
  or claims that money will naturally follow.
- End every daily lesson with exactly one `Think & Apply` real-life challenge.
  It must present a believable situation, require the learner to identify the
  real problem, consider circumstances or another possible explanation, choose
  a practical response and defend that choice. Do not use definition recall,
  yes/no prompts, memory tests or several separate questions disguised as one.
- A learner may draft an answer locally on the open Dashboard. Until a separate
  Legacy reasoning evaluator is explicitly approved, do not send, persist,
  score or pretend to evaluate that answer and do not make a paid provider call.
  A future approved evaluator must judge problem recognition, use of the lesson,
  reasoning, practicality and justification without requiring academic English
  or claiming mastery from one response.
- Keep the former five-reading sequence as internal message composition:
  Lesson, GSN connection, Mentor's guide, Try this now and GSN in practice.
- A member may explicitly start, pause and resume browser/device read-aloud of
  the complete governed lesson sequence: topic, takeaway, real-life situation,
  mentor explanation, business application, when to use it, practical action,
  reason, honest caution, GSN connection and final question. Read it as short
  ordered utterances at a calm `0.84` device rate
  so a long browser utterance cannot silently stop before the question. Do not
  autoplay, create an audio recording, require a paid API, or hide different
  advice inside audio.
- Prefer an `en-NG` / Nigerian English voice only when the member's browser or
  operating system actually provides one. Keep the member's explicit voice
  choice. After Nigerian English, Legacy may prefer an installed English voice
  whose device-supplied name commonly suggests a calm male mentor and may lower
  pitch slightly. Browser metadata does not reliably expose age or gender, so
  the UI must say the device controls the actual sound and let the member choose.
  If the device has no Nigerian English voice, say so plainly; never label
  another accent as Nigerian, download a voice silently or imply GSN supplied
  the device voice.
- Owner-approved bridge-journey presentation exception (2026-11-30),
  superseding the earlier light-bulb/open-book-only and destination-only artwork
  rules: the full-width Legacy hero must make `Bridging the Gap` visible as a
  practical journey a small business owner can recognise and desire. A compact
  inset must clearly show the owner at her earlier small table-based business,
  while the dominant destination shows that same recognisable woman leading an
  organised, respected business with trained staff, computers or records,
  fulfilment/logistics and systems that can keep working without her doing every
  task. Match her facial structure, eyes, smile, skin tone and recognisable hair
  features across both stages so the growth belongs to one person, not two
  unrelated women. A restrained gold bridge and light may represent applied
  knowledge. Keep one restrained static cyan-and-gold neon rim around the outer Legacy surface only; do not repeat that glow around internal lesson blocks. Do not hide the earlier face under the text scrim, frame the
  starting point as poverty, use a blank coloured half, add abstract ribbons,
  or present the woman as the lesson's author. Keep all words and branding in
  accessible HTML rather than baking them into the image.
- `Legacy` is the permanent name of the learning and mentorship institution.
  `Bridging the Gap` is its permanent promise, not the daily lesson title.
  Show one premium open-book-and-light icon beside `Legacy` so the learning
  purpose is recognisable before a user reads more copy. The governed lesson
  title remains separate below the hero.
- Keep one premium outer Legacy surface and one readable body. `Legacy`,
  the compact department badge and `Bridging the Gap` belong in the dark upper-left
  identity zone of the photographic hero. Keep the department beside `Legacy`; no
  identity copy may cross the earlier seller's face or table.
  The governed lesson title remains the only large
  teaching title below it; secondary material stays collapsed.
- Owner-approved Shop-to-Legacy sharing order (2026-11-30): a member's Legacy
  share leads with the existing public `GSN SHOP - Products & Services` social
  preview link so WhatsApp can show the approved GSN Shop signboard. The
  self-contained daily lesson title, `Today's message`, practical action and
  quiet `Shared from GSN Legacy - Bridging the Gap` attribution follow. The
  public Shop link must be derived from the member's real issued GSN ID; omit
  the Shop signboard/link and explain why when that ID is unavailable. Never
  invent a shop, expose an authenticated owner route or require registration
  to understand the daily message.
- A learner's answer remains local unless the learner explicitly taps the
  answer share control. Native share, copy or WhatsApp handoff must never send
  automatically, and the UI must continue to state that GSN does not save or
  grade the answer.
- Organise every lesson under one derived department: Business & Enterprise;
  Economics & Finance; Leadership & Management; Psychology & Personal Growth;
  or Community, Society & Values.
- Identify one governed source stream: GSN activity and evidence; practical and
  professional knowledge; academic and research knowledge; cultural traditions
  and proverbs; or faith and religious traditions. Faith and cultural material
  must name its reviewed source and must not require the user to agree.
- Preserve the existing Shop Analytics handoff, feedback boundary, Focus route,
  permissions, exposure contract and reviewed recommendation engine.
- Select the observation, reviewed lesson, reflection and optional action as
  one server decision. Feedback must identify the exact exposure and reviewed
  content version.
- Reflection is not a Focus commitment. A Focus action may use only the
  existing Focus route and existing commitment controls.
- A suppressed lesson must be replaced by another reviewed entry. An absent or
  paused Shop alone must not cause repeated corrective prompts.

### Shop Update writing assistance

- Writing help is optional. Ordinary draft editing and publication must remain
  usable without it.
- Preserve the exact original draft, show the suggestion separately and apply
  it only after an explicit member action. Restore changes only the draft.
- A delayed or expired suggestion must never overwrite newer edits.
- Applying or restoring a suggestion does not publish, submit, advertise or
  establish the truth of its contents.
- The provider is backend-only. The browser receives no provider key and no
  direct provider route.
- Reject invented prices, availability, delivery promises, locations,
  commitments or changed conditions. Do not charge Pipeline Credits or members.

### Explain, guide and navigate

- The authenticated GSN Personal Assistant answers ordinary feature questions from reviewed product definitions and the current philosophy register. Explanations use simple English, state the useful purpose and preserve important limits without leading with warning language.
- The assistant helps with onboarding, feature understanding, navigation and completing an existing task one step at a time. Where an authoritative route exists, it may offer that route after explaining the feature. It must not create a second workflow or describe a planned capability as delivered.
- The closed floating launcher uses the approved GSN identity mark. Inside the open assistant, voice entry uses the microphone icon with an accessible label instead of an exposed `Speak` text button.
- The writing area keeps its microphone and send-arrow controls inside the composer. Enter sends; Shift+Enter starts a new line. Do not use a detached full-width action bar as the ordinary chat send control.
- `Explain what I need` describes the problem and why it matters.
- `Guide me` gives bounded steps but cannot create, submit, publish, pay or
  spend.
- `Take me there` opens the existing authorised route. The destination keeps
  its existing authentication, permission, confirmation and validation rules.

### Authenticated mentor-card presentation - 2026-11-30

- The opened authenticated assistant uses the approved GSN robot identity, the label `Your GSN Mentor`, a deep-navy mentor card and a restrained violet/cyan light edge. The light is an identity frame, not a second navigation rail or a substitute for hierarchy.
- The first view exposes only three truthful common paths: onboarding guidance, the existing Shop Reel route and the existing invite route. `Sign up` is not promoted as a primary action inside an authenticated member session, and generic `Create` must not be shown without naming a real destination.
- The mentor image, purpose statement, three real paths, one unified voice/text composer and `Finish and clear` action form one visual hierarchy. Existing deterministic route matching, `Take me there` confirmation, destination permissions and temporary conversation rules remain unchanged.
- Founder-approved mentor knowledge correction - 2026-11-30: deterministic routing must resolve ordinary outcome language, controlled Nigerian-English/Pidgin variants, minor spelling mistakes and reviewed feature aliases without requiring exact GSN terminology. Ambiguous requests must ask one simple follow-up and expose only verified live choices. The member's current page and authorised role may improve relevance but cannot bypass permissions. Text questions remain local and non-metered; voice transcription keeps the existing provider allowances and kill switches. `docs/GSN_MENTOR_KNOWLEDGE_ENGINE.md` is the reviewed inventory and maintenance contract. A member-facing feature is not complete until its Mentor knowledge and realistic acceptance utterance are updated.
### Authenticated-shell personal assistant - 2026-11-29

- The authenticated application shell exposes one persistent compact GSN
  identity-mark launcher on authenticated pages. Its safe default is the
  right-middle edge, not the bottom navigation. A member may drag it vertically
  or across the screen; it snaps to the nearest side, stays inside header and
  bottom-rail safety boundaries, remembers the device position and is clamped
  back on screen after a resize or rotation. Dragging must not open the
  assistant. Its accessible name identifies both opening and moving it. Voice
  entry uses the microphone inside the opened assistant. The launcher is not mounted on
  Cover, Welcome, Sign In or other pre-authentication screens and it does not
  create a separately registered page.
- The opened panel asks what the member wants to do through one shared composer.
  The member may type or tap the microphone in that same box. Stopping a
  recording keeps compact playback, delete and record-again controls inside the
  composer; the existing send arrow submits either typed words or the recording.
  Recording never submits automatically.
- Messages form a temporary trail only while the member is completing the
  current help task. `Finish and clear`, closing the assistant, or accepting
  `Take me there` clears that trail. Do not persist an assistant chat history
  into a later task or sign-in.
- Navigation intent is resolved by reviewed deterministic GSN route rules, not
  by allowing a model to guess a URL. For example, `I want to send my
  TrustSlip` resolves to the existing TrustSlip purpose choices. The assistant
  explains the destination and requires `Take me there` before navigation.
- Opening a destination performs no share, publication, payment, purchase,
  agreement, trust, permission or transaction-state write. The destination
  retains all existing authentication, ownership, community, review and
  confirmation rules.
- Voice transcription reuses the existing server-only provider adapter,
  idempotent attempt record, shared member/global/pilot allowances, bounded
  retries, unknown-outcome handling and kill switches. A member does not need
  to own a Shop to ask for navigation help. If a community context is supplied,
  active membership is revalidated before provider work.
- The send action transcribes an attached recording and passes the resulting
  wording through the same reviewed intent and route rules as typed wording.
  It may explain or propose a destination but cannot perform the destination's
  consequential action. A temporary provider failure keeps the recording in
  the composer for playback or explicit retry and must not be described as bad
  speech. Unknown outcomes reuse the same attempt rather than making a blind
  second provider submission. Simulated output must remain labelled; disabled
  or failed provider work must not be presented as genuine AI assistance.
- This shell extends the existing guide, voice and navigation architecture. It
  is not a second task, commerce, trust, analytics, payment or AI engine.

### Focus Commitments

- Optional obstacle text may be stored only through the existing Focus event
  note and existing replanning action.
- A suggestion is not a commitment, a replan is not verified completion and a
  personal note cannot amend another participant's agreement.
- Present that boundary in warm, simple and encouraging language. Invite the
  member to choose a useful step, save it when ready and record honest progress
  made outside GSN; do not lead with defensive warning copy.
- Do not introduce a new memory store, scheduler, notification contract or
  standing score.

### Shop Analytics

- Use the current authorised analytics summaries to distinguish observation,
  implication, other possible explanations, practical next action and what to
  review next.
- Do not assert causation, verified sales, stock, customer intent or a
  projection unsupported by the existing evidence.
- Do not create a second analytics engine or default the member to paid
  promotion.

### Community Domain setup

- Compare stated intention with actual current settings as read-only guidance.
- Actual adopted settings and permissions govern. Guidance cannot appoint an
  officer, change authority, manufacture consent or invent a meeting outcome.
- Any change must continue through the existing authorised governance control.

### Sharing

- Keep `prepared`, `share sheet opened`, `submitted` and `published`
  distinct.
- Opening or returning from the native share sheet is not proof of external
  delivery or publication.
- Direct Facebook or Instagram publication is not part of this local candidate.

## Institution Representative Claim

Route: `/app/institution-claim`

- Authenticated members may search only the minimum registered institution identity needed to start a claim.
- The first surface shows the current claim state. Pending claims expose one explicit withdrawal action; approved claims lead to certificate-officer management.
- A new claim requires the institution, representative title, authority basis, evidence type and a short evidence summary.
- Submission does not approve authority. It creates a reviewable claim and must say that GSN will check the evidence.
- Previous claims remain collapsed. Authority feature gates remain authoritative and default off.

## Institution Officer Authority

Route: `/app/institution-officer-authority`

- Invited officers see one clear accept-or-decline decision. An invitation alone grants no authority.
- Active officer roles stay compact and lead to certificate-verification tasks.
- An approved institution representative may invite a member by their GSN account email. Optional start and end dates remain collapsed.
- Pending invitations may be cancelled, not suspended. Only active authority may be suspended; revocation preserves history.
- The scope is certificate verification only and must never imply wider institution control.

## Institution Claim Review

Route: `/app/command-center/institution-claims`

- Platform administrators review one submitted claim at a time.
- Show the institution, claimant, representative title, authority basis, evidence type and evidence summary before the decision.
- Approval requires a review reference. Rejection requires a reason.
- Selecting a decision is non-mutating; only the explicit final action records it.
- Completed claims leave the active queue while preserved history remains available through backend records.

## Institution Certificate Verification Request

Route: `/app/institution-certificate-verification`

- This authenticated screen lets a member ask the connected issuing institution to check one certificate record. It does not let GSN approve, accredit or guarantee the certificate.
- The first surface uses one compact hierarchy: `Ask the issuing institution`, a short explanation, institution selection, required certificate details and one `Send verification request` action.
- Required details are institution, holder name, certificate/reference number, award name and purpose. The institution may arrive preselected from a confirmed GSN Mentor directory result.
- Programme, issue date, supporting-evidence reference and expiry stay inside a closed `Add details` section. They must not lengthen the default phone surface.
- Institution search uses only current public Entrepreneur Market institution publications. A request path is offered only when the directory says certificate verification is currently available for that exact institution.
- `My certificate checks` stays closed by default and shows compact status records. It must not expose the raw certificate reference, private evidence, officer identity or internal notes.
- The primary action creates a request only. It does not claim that the institution has replied, that the record is genuine, or that GSN has independently verified it.
- Feature-gate, unavailable-institution and submission failures use calm plain language and preserve entered details. No substitute Community Verification, merchant verification or TrustSlip flow may be presented as institution certificate verification.
- Keep the authenticated bottom rail, existing GSN shell and reusable design tokens. The screen must remain readable at 390x844 without horizontal overflow.

## Institution Verification Task

Route: `/app/institution-verification-tasks`

- This authenticated screen is only for a currently effective institution officer holding the exact `certificate_verification` authority scope selected for the request. Presentation alone must never create or widen authority.
- The first surface uses one compact hierarchy: `Certificate checks to answer`, waiting count, one active request, one response chooser and one `Send institution response` action.
- Show only the minimum private facts needed for the institution decision: institution, holder-entered name, award, programme when supplied, reference ending, issue date when supplied, purpose, expiry and private evidence reference when supplied.
- When more than one request waits, show `Request x of y` with stable Previous and Next controls. Moving between requests and selecting an answer must not submit or mutate anything.
- The exact response meanings are `Issued by us`, `Not confirmed`, `Cannot verify`, and `Details need correction`. They map respectively to `confirmed_issued`, `not_confirmed`, `unable_to_verify`, and `record_needs_correction`.
- Optional short reason and private institution note stay inside a closed `Add a private note` disclosure. State that the private note is not shown on the public result.
- Only the explicit `Send institution response` action may record the selected answer. State before that action that the response is recorded once and is the institution's response, not a guarantee by GSN.
- Completed, expired, reassigned or unauthorised requests must not remain answerable. The backend authority, version, scope, expiry and uniqueness rules remain the source of truth.
- The empty state says `No certificate checks need your answer` and offers one quiet `Check again` action.
- Notifications with `institution_verification_task` open this route. The route must retain authenticated bottom navigation, use the existing GSN shell and reusable tokens, and remain readable at 390x844 without horizontal overflow.

## Institution Verification Outcome

Route: `/verify/institution-certificate/:publicToken`

- This public screen shows one privacy-safe institution response. It must not expose the holder-entered name, award or programme, private evidence, raw certificate reference, officer identity/contact, private notes or internal review history.
- The first surface shows `Certificate check result`, one plain-language status, the backend safe summary and the exact connected institution display name.
- Show only the approved public facts: reference fragment, response date, request expiry, recheck date when present and the no-guarantee disclaimer.
- Status language must keep `pending`, `expired`, `unable to verify`, `not confirmed`, `needs correction`, `under review`, `withdrawn` and `confirmed issued` distinct. Silence must never look negative and an institution response must never become a GSN guarantee.
- Show one plain-language next step derived from the visible status and one `Copy result link` action. Do not add public review controls or reveal whether the viewer is the requester.
- The authenticated requester reaches this page from `My certificate checks`. `Ask for review` stays optional and collapsed inside that private history card, requires an explicit reason and uses the existing requester-only review backend route.
- Answered and review-resolved notifications open the authenticated certificate-check screen, where the requester can open the current public result. The public page has no authenticated bottom navigation and must remain readable at 390x844 without horizontal overflow.

## Institution Verification Review Queue

Route: `/app/command-center/institution-verification-reviews`

- This is a platform-admin-only queue for requester-opened certificate outcome reviews. It does not create another requester or institution-officer step.
- Show one open review at a time with stable `Review x of y` navigation. Moving between cases or selecting an outcome must not mutate anything.
- The first surface explains what is wrong, why it matters and the first action: the requester says the current institution result may be wrong; the public result stays `under review`; the admin must inspect and record one resolution.
- Show the institution, holder-entered name, award, certificate reference fragment, original institution answer, requester reason and request date. Keep requester note, institution private note, private evidence reference and other private context collapsed.
- The exact resolution outcomes are `confirmed_issued`, `not_confirmed`, `unable_to_verify`, `record_needs_correction`, and `withdrawn`. A short resolution reason is required. A private admin note is optional and collapsed.
- Only `Resolve review` may update the public projection. State that the original institution response and review history are preserved.
- Completed or otherwise closed reviews must leave the queue. The empty state says `No certificate reviews are waiting` and offers one quiet `Check again` action.
- `institution_verification_review_requested` notifications open this route directly. The route remains inside the existing platform-admin Command Center guard and must not be accessible through community-admin authority alone.
- Preserve authenticated bottom navigation and mobile readability at 390x844 without horizontal overflow.

## Private Trade Outcome Document

- The printable/shareable private transaction document must derive final wording from derived_outcome_state, never from raw received, closed or receipt status alone.
- Preserve the in-progress agreement, payment acknowledgement and dispatch titles. Use the neutral GSN Transaction Outcome Record title for every final-looking state.
- Show the evidence outcome, seller evidence and buyer evidence as separate plain-language facts.
- Only MUTUALLY_CONFIRMED may say both sides recorded completion. Provider-only completion, requester-only receipt, not-received, dispute, cancellation and legacy final states must retain their distinct non-mutual or problem boundary.
- The document must state that participant evidence does not create a TrustSlip, rating, score, endorsement, delivery guarantee, payment guarantee or product warranty.
- Print and share copies remain private transaction records. They exclude chat and seller bank details and do not become escrow, bank verification or automatic proof of delivery.
