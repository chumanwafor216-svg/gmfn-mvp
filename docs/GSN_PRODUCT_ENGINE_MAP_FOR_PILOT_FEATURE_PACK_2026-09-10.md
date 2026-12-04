# GSN Product Engine Map For Pilot Feature Pack

Date: 2026-09-10
Status: working product-structure draft
Owner: Chukwuma Nwafor / Global Support Network Ltd

Purpose: define GSN by engines and real pilot products before creating the
public-facing feature pack. This document is internal working structure. It
should not expose backend architecture, algorithms, database logic, trust-score
formulae, security workflows, or implementation details.

## 1. Product Position

GSN is not just a social app and not just a marketplace. It is community
operating infrastructure.

The simplest public explanation:

GSN helps organised communities identify members, communicate officially, track
promises, preserve meeting and participation evidence, manage trusted requests,
make member value visible, and reduce waste, mistrust and forgotten follow-up.

The deeper internal structure:

One GSN engine can produce more than one product. For example, the Trust Engine
can produce an ID Card, TrustSlip, Trust Passport, member verification and
public verification links. The Meeting/Governance Engine can produce monthly
meeting packs, management summaries, transition records, grant-readiness notes
and continuity evidence.

## 2. Engine-To-Product Map

### 2.1 Identity And Verification Engine

What it does:

- gives members and communities a recognisable GSN identity;
- supports instant verification where appropriate;
- helps members prove membership/currentness without long explanations.

Products/fruits:

- Online Member ID Card;
- Community ID / community verification page;
- instant public verification link;
- QR verification route;
- membership currentness signal.

Real-life use:

A school, church, marketplace or association can confirm that a person is a
recognised member or participant before giving access, accepting a role,
checking attendance, or trusting a community claim.

Boundary:

This verifies GSN-held identity/membership status. It does not replace
passport, BRP, DBS, right-to-work, safeguarding, bank KYC, or government ID
unless a separate lawful verification process is added.

### 2.2 Trust Evidence Engine

What it does:

- turns behaviour inside the community into visible trust evidence;
- helps a member carry good standing beyond one conversation;
- supports witness, support and credibility signals.

Products/fruits:

- TrustSlip;
- Trust Passport;
- behaviour evidence summary;
- witness/support signal;
- member reliability and participation record;
- merchant or community trust evidence.

Real-life use:

A member who has participated, repaid, volunteered, supported others, attended
meetings, or fulfilled commitments can show a controlled trust record instead
of relying only on verbal reputation.

Boundary:

Trust evidence is not a guarantee that a person will behave well in the future.
It is a structured history and verification aid, not legal proof by itself.

### 2.3 Community Operations Engine

What it does:

- gives the community a main operating room;
- keeps official information separate from ordinary chat noise;
- helps admins see what needs action.

Products/fruits:

- Community Home;
- Community Bulletin;
- member joining and approval;
- action/notification inbox;
- announcement acknowledgement;
- attendance/availability response;
- admin/member operating controls.

Real-life use:

A committee can post an official notice and later see who acknowledged it, who
is attending, who has not responded, and what follow-up is still required.

Boundary:

GSN should not pretend to replace WhatsApp conversation. It organises the
important operational layer that WhatsApp often buries.

### 2.4 Meeting And Governance Pack Engine

What it does:

- turns meetings into reusable community memory;
- helps management committees prepare, summarise and preserve decisions;
- helps continuity when leadership changes;
- helps organisations gather evidence for grants, sponsors and public partners.

Products/fruits:

- Meeting Pack;
- Monthly Management Pack;
- meeting summary pack;
- attendance/acknowledgement record;
- decision and action summary;
- grant-readiness evidence pack;
- leadership transition/continuity pack;
- programme or project update pack.

Real-life use:

A charity, church, school club, marketplace association or diaspora association
can summarise a monthly meeting without searching through many places. The pack
can show what was discussed, what was decided, what actions were assigned, what
support requests remain open, and what evidence exists.

Why it matters:

Many community values disappear when a secretary changes, an admin leaves, a
committee changes, or records remain scattered across WhatsApp, paper, email and
memory. The Meeting Pack turns community activity into continuity.

Boundary:

A Meeting Pack is not a full audio/video meeting recorder and does not capture every spoken word by itself. It is not a legal board minute unless the organisation formally adopts it under its governance rules. It is an organised operational summary and evidence aid.

### 2.5 Demand And Support Engine

What it does:

- records needs and requests in a structured way;
- helps management see what has been responded to and what remains unsolved;
- helps identify where real community support is required.

Products/fruits:

- Demand Box;
- unresolved demand list;
- response status;
- support matching view;
- open welfare/help request view;
- community need evidence for sponsors or grants.

Real-life use:

A committee can see which family or member requested support, who responded,
what remains unresolved, and why the issue is still open. This helps move from
random sympathy to organised support.

Boundary:

Sensitive welfare, poverty, family, health, immigration or safeguarding details
must be handled carefully. The product should show enough for action, not expose
private hardship unnecessarily.

### 2.6 Focus Commitment And Follow-Up Engine

What it does:

- converts promises into follow-up tasks;
- tracks who promised what and when;
- flags what is due, nearly due or overdue.

Products/fruits:

- Focus Commitments;
- promise-to-proof list;
- due-date traffic-light intelligence;
- volunteer/payment/delivery/follow-up/project/attendance tracker;
- linked external conversation/tool reference.

Real-life use:

For an end-of-year event, 100 people can promise food, money, transport,
volunteer time or equipment. GSN keeps the promise list clean while WhatsApp
continues as the conversation space.

Boundary:

This is not a full CRM, legal contract, payment processor, or automatic
WhatsApp reader. It is lightweight operational discipline.

### 2.7 Marketplace And Opportunity Engine

What it does:

- makes member businesses, goods, services and opportunities visible;
- helps demand and supply meet inside a trusted community context.

Products/fruits:

- Marketplace;
- Shop / member business page;
- service/product listing;
- seller visibility;
- buyer discovery;
- trusted trade evidence.

Real-life use:

A marketplace association, diaspora group, school network or church can make
member businesses easier to find and reduce the waste of hidden talent.

Boundary:

GSN does not automatically guarantee product quality, payment completion, or
legal compliance. It provides structured visibility and trust context.

### 2.8 Spotlight And Repost Engine

What it does:

- gives controlled visibility to something that needs attention;
- helps good opportunities travel beyond one quiet corner.

Products/fruits:

- Spotlight;
- Network Repost;
- community/product/service promotion;
- announcement amplification;
- wider opportunity visibility.

Real-life use:

A member business, fundraiser, school project, community event, trusted service
or urgent opportunity can be seen by the relevant audience instead of being lost
inside a chat group.

Boundary:

Repost must not become spam or uncontrolled cross-community exposure. Visibility
must remain governed by audience, permission and trust rules.

### 2.9 Finance And Resilience Engine

What it does:

- helps communities see contribution responsibilities and financial movement;
- supports mutual-help discipline and reduces waste;
- helps community value support families, businesses and resilience.

Products/fruits:

- ROSCA / rotating contribution responsibility;
- Money In visibility;
- Money Out visibility;
- contribution reminders;
- repayment/follow-up evidence;
- community fund-use record;
- borrowing/support readiness signal.

Real-life use:

Instead of collecting money only for parties or losing track of informal
contributions, a community can direct some value toward member support, small
business strengthening, emergency help, or structured mutual resilience.

Boundary:

GSN must not present itself as a bank, regulated lender, deposit-taker, insurer,
or financial adviser. Any real lending, savings, guarantee, or money-handling
model needs careful legal, financial and governance review.

### 2.10 Community Domain And Institutional Governance Engine

What it does:

- gives formal organisations a governed version of GSN;
- lets a church, school, marketplace, charity or association configure community
  tools under a more official structure.

Products/fruits:

- Community Domain;
- institutional setup pack;
- owner/admin/delegated authority controls;
- member and committee structure;
- governed notice/record/marketplace settings;
- protected public community presence.

Real-life use:

A church, school, charity or association can have a protected GSN operating
space that feels more official than an informal group but still connects to the
ordinary GSN engines.

Boundary:

Community Domain does not make GSN the legal owner or regulator of the
organisation. The organisation still owns its governance duties.

### 2.11 Market Wisdom And Intelligence Engine

What it does now:

- reads available signals and turns them into decision support;
- helps the dashboard explain what deserves attention.

Future product opportunities:

- Community Wisdom: what the community should pay attention to this week;
- Meeting Wisdom: what changed since the last meeting;
- Demand Wisdom: what needs remain unsolved and why;
- Market Wisdom: what members are offering, requesting or missing;
- Participation Wisdom: who is active, absent, responding or overloaded;
- Grant Evidence Wisdom: what evidence already exists for funders/sponsors;
- Waste/Mistrust Signal: where money, promises or requests are drifting without
  follow-up.

Real-life use:

A committee preparing for a monthly meeting could see: unresolved support
requests, upcoming commitments, members who have not responded, active shops,
contribution issues, and evidence that can support a grant or sponsor report.

Boundary:

Market Wisdom must not become a black-box verdict about people. It should guide
attention and questions, not secretly punish members.

### 2.12 Support, Recovery And Safety Engine

What it does:

- helps members recover access safely;
- gives admins controlled support routes;
- protects identity and trust records from careless changes.

Products/fruits:

- support route;
- account recovery process;
- admin review packet;
- identity-risk tools;
- ownership correction route;
- safer member continuity.

Real-life use:

A member changes phone, loses access, or has duplicate records. GSN provides a
review path instead of exposing the account through weak self-service claims.

Boundary:

Recovery must never be based on screenshot, phone number or verbal claim alone.
It needs controlled proof and recorded admin action.

## 3. Four Main Pilot Organisation Types

### Churches

Main problems:

- volunteers promise help but follow-up is scattered;
- events and welfare needs are buried in WhatsApp;
- departments and committees lose continuity;
- giving/support value is not always connected to visible outcomes;
- member trust, attendance and participation are hard to preserve.

Best GSN products:

- Community Home;
- Community Bulletin with acknowledgement/attendance;
- Focus Commitments;
- Meeting Pack / Monthly Management Pack;
- TrustSlip and ID Card;
- Demand Box for welfare/support needs;
- Community Records;
- Spotlight for events, services and campaigns.

Story:

A church secretary is planning an end-of-year event. Many members promise food,
money, transport and volunteer time. In WhatsApp, the list becomes chaotic. In
GSN, the church keeps conversation in WhatsApp but records official notices,
attendance responses, promises, unresolved support needs and meeting outcomes in
one structured place.

### Schools And Colleges

Main problems:

- notices, society activities and student opportunities are scattered;
- participation evidence is weak;
- student/member identity may be hard to confirm outside one department;
- projects and responsibilities lose follow-up;
- clubs need continuity when student leaders graduate.

Best GSN products:

- ID Card and instant verification;
- Community Bulletin;
- Focus Commitments;
- Meeting Pack;
- Trust Passport / TrustSlip for participation evidence;
- Marketplace/Shop for student services or enterprise;
- Spotlight for opportunities;
- Community Records.

Story:

A student society changes committee every year. Without GSN, most knowledge is
lost in chat history and personal memory. With GSN, the society keeps meeting
summaries, action owners, attendance, project evidence and member participation
visible for the next committee.

### Marketplaces

Main problems:

- sellers and services are hard to verify;
- buyers do not know who to trust;
- demand is visible only when someone shouts loudly;
- good products disappear quickly in chat;
- contribution and repayment behaviour can be difficult to track.

Best GSN products:

- Marketplace;
- Shop / member business page;
- Spotlight and Repost;
- Demand Box;
- TrustSlip / Trust Passport;
- ID Card and verification;
- ROSCA/contribution responsibilities;
- Money In / Money Out visibility.

Story:

A market group already has traders and customers, but visibility is random. GSN
lets sellers show shops, buyers post demand, trusted activity build evidence,
and selected opportunities receive Spotlight or Repost attention.

### Diaspora Associations And Community Groups

Main problems:

- membership lists are informal;
- official announcements are mixed with casual chat;
- welfare/support requests are hard to manage;
- contributions are not always connected to outcomes;
- member businesses are hidden;
- leadership handover loses history.

Best GSN products:

- Community Home;
- Community Bulletin;
- ID Card / member verification;
- TrustSlip and Trust Passport;
- Focus Commitments;
- Demand Box;
- Meeting Pack / Management Pack;
- ROSCA/contribution responsibility;
- Marketplace, Shop and Spotlight;
- Community Records and QR links.

Story:

A diaspora association supports members, promotes businesses, organises events
and contributes money. Without structure, value disappears into meetings and
WhatsApp. GSN helps the association preserve who belongs, what was agreed, who
needs support, who responded, what businesses exist, and what evidence can be
shown to future partners or sponsors.

## 4. Products That Need Strong Public Packaging

These should become named pilot-facing products:

1. GSN Online Member ID Card
2. GSN Instant Verification
3. GSN TrustSlip
4. GSN Trust Passport
5. GSN Community Home
6. GSN Community Bulletin
7. GSN Committee Bulletin
8. GSN Focus Commitments
9. GSN Meeting Pack
10. GSN Monthly Management Pack
11. GSN Community Records
12. GSN Demand Box
13. GSN Support/Welfare Tracker
14. GSN Marketplace
15. GSN Shop / Member Business Page
16. GSN Spotlight
17. GSN Network Repost
18. GSN ROSCA / Contribution Responsibilities
19. GSN Money In / Money Out Visibility
20. GSN Community Domain
21. GSN Grant/Sponsor Evidence Pack
22. GSN Leadership Transition Pack
23. GSN Market Wisdom
24. GSN Community Wisdom
25. GSN Support And Recovery Route

## 5. Underused Or Under-Packaged Opportunities

### Meeting Pack / Management Pack

This may be one of the strongest products for churches, schools, charities and
associations because every organised group has meetings and leadership changes.
It should be framed as continuity and evidence, not just minutes.

### Committee Bulletin

This is not ordinary announcement posting. It should mean official committee
communication with acknowledgement, attendance/availability, response status and
follow-up visibility.

### Demand Intelligence

Demand Box should not only collect requests. It should help management ask:
what is unresolved, who responded, what is blocking resolution, and what support
pattern is emerging?

### Market Wisdom

Market Wisdom is underused. It can become a general intelligence layer for:
marketplace opportunities, meeting preparation, grant evidence, community
participation, unresolved demands and resource waste.

### Grant/Sponsor Evidence Pack

Many charities and associations need evidence for funders but do not preserve it
well. GSN can help summarise participation, support delivered, unmet needs,
volunteer activity, member businesses, outcomes and gaps.

### Leadership Transition Pack

When committees change, institutional memory is lost. GSN can help preserve
open demands, current commitments, records, meeting summaries, unresolved money
matters, active members and key next actions.

## 6. Public Pack Protection Rules

The future public feature pack may explain:

- product name;
- what it does;
- what problem it solves;
- real-life use;
- pilot value;
- boundary / what it does not do.

The public pack must not explain:

- backend architecture;
- algorithms or trust formulas;
- database models;
- internal route names;
- security workflows;
- moderation implementation details;
- anything that makes the system easy to copy deeply.

## 7. Next Development Questions

Before writing the public pilot feature pack, answer:

1. Which 8 to 12 products should appear in the first public pack?
2. Which products are live enough to demo now?
3. Which products should be described as pilot-ready but not fully automated?
4. Which products are future-facing and should only be mentioned lightly?
5. Which organisation type gets the first customised pack: church, school,
   marketplace, or diaspora association?
6. Should Meeting Pack and Management Pack be one product or two related
   products?
7. Should Market Wisdom be renamed or expanded into Community Wisdom for
   non-marketplace organisations?

## 8. Devil's Advocate Truth

GSN has many fruits, but too many names can confuse a pilot customer. The
external pack should not list every internal engine. It should show the few
products that solve the customer's immediate problem.

The strongest first pilot products are probably:

- Online Member ID Card and Instant Verification;
- Community Bulletin / Committee Bulletin;
- Focus Commitments;
- Meeting Pack / Monthly Management Pack;
- Demand Box;
- TrustSlip / Trust Passport;
- Marketplace, Shop, Spotlight and Repost where the organisation has trade or
  services.

The most funder-friendly products are likely:

- Meeting Pack;
- Grant/Sponsor Evidence Pack;
- Demand/support tracking;
- participation and volunteer evidence;
- leadership continuity;
- community-business visibility.

The riskiest products to describe carelessly are:

- finance, contribution, borrowing and guarantee;
- identity verification;
- trust scoring/evidence;
- welfare/family hardship tracking;
- cross-community reposting.

These are powerful, but the language must stay responsible.
