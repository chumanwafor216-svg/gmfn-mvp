# GSN Pipeline Credit Costing And Pilot Pricing Note

Date: 2026-09-16
Status: working costing note for Business Gateway discussion, not approved pricing
Owner: Global Support Network Ltd / Chukwuma Nwafor

Purpose: organise a more convincing GSN pilot and pricing model before the next
Business Gateway discussion. This note responds to the concern that asking a new
community to start at GBP 59 per month may still feel high before GSN has proved
value. It proposes a lower base maintenance fee plus usage-based pipeline
credits, so small and low-activity communities are not priced the same as heavy
users.

This is not financial advice, an invoice, a grant application, or final company
pricing. All figures are planning assumptions to be tested.

## 1. Plain Conclusion

The best current pricing structure for GSN is:

```text
Low base Community Domain maintenance fee
+ prepaid pipeline credits for actual usage
+ optional human support / assisted pilot fee
+ sponsor or institutional bundles for communities that cannot pay fully
```

This is stronger than one flat subscription because community size and community
usage are not the same thing.

A small community can consume a lot if it does many ID checks, verification
requests, AI summaries, reports, SMS confirmations, or admin support. A large
community can consume less if it only keeps member records and occasional
notices. Pricing only by member count would punish some communities unfairly and
undercharge others.

The honest answer is therefore:

- charge a small monthly base fee for the community space, domain identity,
  storage, admin access, and maintenance;
- charge pipeline credits for usage that creates real cost or support burden;
- do not promise unlimited external verification, unlimited ID checks,
  unlimited AI, unlimited messaging, or unlimited support;
- allow generous internal/fair-use activity where GSN's marginal cost is low;
- use sponsors and institutional buyers for communities that have value but weak
  cash capacity.

## 2. Important Language: Domain Does Not Mean Unlimited

When a community "has a domain", this can mean two different things.

### GSN Community Domain

A GSN Community Domain is the governed GSN space for an organisation. It may
include community identity, admins, members, permissions, notices, records,
verification trails, TrustSlip/ID surfaces, and other GSN tools.

### Internet Domain

An internet domain is a web address such as `example.org` or
`communityname.org.uk`. If a community already owns one, GSN may support linking
or referencing it, but the community still owns and pays its registrar where
applicable.

The key point: owning or connecting a domain should not mean unlimited
verification, unlimited documents, unlimited IDs, unlimited messaging, unlimited
AI, or unlimited founder/admin time.

## 3. What The Base Fee Should Cover

The base fee is not payment for every possible action. It is the cost of keeping
the community's GSN operating space alive and maintained.

The base fee can cover:

- community space / Community Domain record;
- basic admin access;
- active member capacity up to the selected tier;
- basic member profile and ID record storage;
- ordinary login/session use;
- ordinary internal page views;
- basic public verification page availability;
- security patches and product maintenance;
- small support by email or scheduled message;
- basic reporting surfaces already built into the product.

The base fee should not cover without limit:

- external document or biometric ID verification;
- SMS / WhatsApp / phone verification;
- AI-heavy meeting summaries, evidence packs, or document generation;
- manual data cleaning;
- founder-led onboarding every week;
- bespoke development;
- imports of large messy lists;
- safeguarding or regulated checks;
- legal, accounting, or compliance work;
- unlimited custom reports;
- high-volume public verification traffic.

## 4. Why Usage Credits Are Better

Pipeline credits make GSN easier to explain:

```text
The community pays a small maintenance fee to keep its GSN space active.
When the community uses costly features, the usage comes from its pipeline
credit balance.
```

This is similar to telecommunications or cloud services: there is a plan, but
heavy usage still consumes credit.

The benefit is fairness:

- low-use communities can start cheaply;
- high-use communities pay because they are receiving more operational value;
- GSN can protect itself from loss-making "unlimited" promises;
- Business Gateway can see a clearer link between price and cost;
- sponsors can fund credits directly for communities that cannot pay.

## 5. Recommended Entry Price

The current recommendation is not to lead with GBP 59 per month for the very
first conversation.

Use this instead:

```text
Free discovery
Then GBP 99 Founding Community Proof Pilot
Then low monthly base fee plus pipeline credits
```

### Free Discovery

Duration: 30 to 60 days maximum.

Includes:

- discovery call;
- workflow mapping;
- simple demo;
- identification of buyer, sponsor, or budget-holder;
- agreement on one narrow pilot workflow.

Does not include:

- indefinite free support;
- bespoke development;
- external verification costs;
- data migration;
- school pupil data processing;
- custom compliance work.

### Founding Community Proof Pilot

Recommended first test:

```text
GBP 99 for 4 weeks
```

Suggested split:

| Part | Amount | Reason |
| --- | ---: | --- |
| Domain maintenance / pilot access | GBP 29 | Keeps the GSN community space active for the pilot month. |
| Pipeline credit balance | GBP 70 | Used for verification, documents, AI summaries, reports, messaging, or assisted admin work. |
| Total | GBP 99 | Low enough to test willingness, but high enough to show commitment. |

Important: GBP 99 is not the real economic cost of delivering the pilot. It is
a commitment signal and partial cost recovery.

If the pilot uses fewer than GBP 70 credits, the remaining credit can roll into
the next month if the community continues. If the community leaves, the unused
credit should normally expire after an agreed period because GSN still carried
setup and support work.

## 6. Suggested Base Maintenance Fees

These are deliberately lower than the earlier GBP 59 starting point. The reason
is that the variable-cost work is moved into credits.

| Tier | Active member capacity | Suggested base/month | Included admin level | Included monthly allowance | Why this tier exists |
| --- | ---: | ---: | --- | --- | --- |
| Reserve | up to 10 setup records | GBP 9 | 1 admin | no live pilot usage | Holds a name/lead during discovery without pretending the community is operational. |
| Seed | up to 30 active members | GBP 19 | 1-2 admins | basic records and fair-use internal views | Helps very small churches, associations, committees or project groups start without shock. |
| Starter | up to 75 active members | GBP 29 | 2 admins | basic records, fair-use internal views, 5 included credits | Best first paid continuation after a GBP 99 proof pilot. |
| Growth | up to 200 active members | GBP 49 | 3 admins | basic records, fair-use internal views, 15 included credits | For communities with regular notices, requests, ID checks or marketplace activity. |
| Established | up to 500 active members | GBP 89 | 5 admins | basic records, fair-use internal views, 30 included credits | For serious associations, church bodies, marketplaces or charities with repeated workflows. |
| Domain Plus | above 500 active members | negotiated | agreed | agreed | Needs custom governance, support, reporting, verification and sponsor structure. |

Devil's advocate truth: a GBP 9, GBP 19 or GBP 29 monthly base will not sustain
GSN by itself. It only works if credits, sponsor bundles, assisted onboarding,
or institutional buyers also exist.

## 7. Pipeline Credit Design

Use a simple credit unit:

```text
1 GSN Pipeline Credit = GBP 1 of prepaid usage value
```

Credits should be bought in useful blocks, for example:

- GBP 10 light top-up;
- GBP 25 ordinary top-up;
- GBP 50 active-community top-up;
- GBP 100 serious pilot top-up;
- GBP 250 sponsor-funded top-up.

Small card payments carry processing fees, so GSN should avoid too many tiny
payments. Stripe's UK public pricing reference is 1.5% + 20p for standard UK
cards, so a GBP 1 transaction would be inefficient, while GBP 25 to GBP 100
top-ups make more sense.

## 8. What Consumes Credits

This is the proposed credit logic for discussion. The exact numbers should be
tested and revised after the first pilot.

| Usage item | Suggested credit debit | Why it should consume credits |
| --- | ---: | --- |
| Internal member ID record created or renewed | 0.05-0.15 credits | Low marginal cost, but storage, support and correction burden still exist. |
| Public QR/member-status verification view after fair-use allowance | 0.01-0.03 credits | Very cheap individually, but high-volume traffic must not be unlimited. |
| Admin-witnessed community verification event, self-service | 0.25-0.75 credits | Creates evidence, audit trail, correction risk and admin workload. |
| GSN-assisted witnessed verification event | 1-2 credits | Uses founder/helper time and carries higher responsibility. |
| TrustSlip or simple evidence summary generated | 0.25-1 credit | Uses document generation, storage, and evidence presentation. |
| Meeting Pack or management summary generated | 1-5 credits | May use AI, formatting, review time and support. |
| SMS or phone-based verification | 0.20-0.50 credits | SMS/Verify providers charge per verification/message and failed attempts can still cost money. |
| External document or biometric ID verification | 2-5 credits | Third-party ID checks have direct vendor cost, minimums, and compliance burden. |
| Large member import / messy data clean-up | 10-50 credits | This is labour-heavy and should not be hidden inside a cheap monthly plan. |
| Bespoke admin support hour | 20-30 credits | Human time is the biggest hidden cost and must not be treated as free. |

## 9. Unlimited: What Can Be Unlimited And What Cannot

GSN can offer "unlimited" only where the real cost and risk are low.

Reasonable to offer with fair-use limits:

- unlimited ordinary admin logins within the admin-seat limit;
- unlimited ordinary member profile views;
- unlimited internal navigation;
- unlimited basic community record viewing;
- unlimited basic notices if there is no SMS, AI, or manual support attached;
- unlimited member ID display within the active-member capacity.

Not reasonable to offer as unlimited:

- external ID verification;
- document / biometric verification;
- SMS or WhatsApp verification;
- AI summaries and generated reports;
- TrustSlip or evidence-pack generation at scale;
- manual witnessed verification by GSN;
- founder or helper support time;
- data imports and clean-up;
- custom development;
- school pupil data processing;
- legal/compliance review.

This protects GSN from the dangerous promise: "Pay GBP 19 and consume GBP 500
of work."

## 10. Costing Method

Each price should be justified using this formula:

```text
Customer monthly payment
= base maintenance fee
+ pipeline credits consumed above included allowance
+ optional support / onboarding / bespoke work
+ payment-processing recovery built into pricing
```

Each usage-credit debit should be justified using this formula:

```text
Credit debit
= direct external vendor cost
+ payment-fee allocation
+ retry / failure allowance
+ support and correction allowance
+ operating margin
```

Each pilot price should be justified using this formula:

```text
Pilot price
= cash cost recovery
+ commitment signal
+ limited usage allowance
+ partial labour recovery
```

This is more convincing than saying "we think the price should be X" because it
shows what creates the cost.

## 11. Pilot Labour Calculation

The founder has stated that he can work about 17 hours per week on this.

For a 4-week pilot:

```text
17 hours/week x 4 weeks = 68 founder hours
```

Founder time value:

| Valuation basis | Calculation | Value |
| --- | ---: | ---: |
| UK National Living Wage, 21 and over, April 2026 | 68 x GBP 12.71 | GBP 864.28 |
| Planning professional/founder rate | 68 x GBP 20 | GBP 1,360.00 |

Helper time assumption:

| Helper assumption | Calculation | Value |
| --- | ---: | ---: |
| Two helpers, 4 hours each at GBP 12.71 | 8 x GBP 12.71 | GBP 101.68 |
| Two helpers, 6 hours each at GBP 12.71 | 12 x GBP 12.71 | GBP 152.52 |

Pilot labour value range:

| Basis | Founder value | Helper value | Total labour value |
| --- | ---: | ---: | ---: |
| Minimum-wage labour valuation | GBP 864.28 | GBP 101.68 | GBP 965.96 |
| Founder GBP 20/hour and helpers 6 hours each | GBP 1,360.00 | GBP 152.52 | GBP 1,512.52 |

Likely cash cost range for a tiny controlled pilot:

| Cost category | Planning range |
| --- | ---: |
| Hosting / infrastructure share | GBP 20-80 |
| Payment processing / admin materials | GBP 5-40 |
| API / verification / AI allowance | GBP 20-70 |
| Communication / local follow-up | GBP 15-30 |
| Total cash cost estimate | GBP 60-220 |

What this means:

| Pilot fee | True labour + cash range | Honest interpretation |
| ---: | ---: | --- |
| GBP 99 | GBP 1,025.96-1,732.52 | Strongly subsidised proof pilot; good for first evidence, not sustainable delivery. |
| GBP 249 | GBP 1,025.96-1,732.52 | Still subsidised; better for serious community admin involvement. |
| GBP 499 | GBP 1,025.96-1,732.52 | More realistic for an assisted pilot, but may be too high for a first unproven community. |

The conclusion is uncomfortable but useful: GBP 99 is commercially reasonable
only as a founding proof pilot. It is not the long-term delivery price.

## 12. Example Monthly Bills

These examples show why base plus credits is fairer than one flat monthly fee.

| Community type | Members | Base fee | Credits used | Monthly bill | Cost/member | Reason |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Tiny low-use association | 25 | GBP 19 | GBP 0 | GBP 19 | GBP 0.76 | Keeps records and identity active with low burden. |
| Tiny but active verification group | 25 | GBP 19 | GBP 50 | GBP 69 | GBP 2.76 | Small headcount but high usage; credits make the price fair. |
| Starter diaspora association | 70 | GBP 29 | GBP 30 | GBP 59 | GBP 0.84 | Earlier GBP 59 still exists, but only when usage justifies it. |
| Growth church/community group | 180 | GBP 49 | GBP 75 | GBP 124 | GBP 0.69 | Repeated notices, ID checks, meeting packs and support requests. |
| Large low-use body | 500 | GBP 89 | GBP 40 | GBP 129 | GBP 0.26 | Large membership, but modest monthly consumption. |
| Sponsor-backed community | 150 | GBP 49 | sponsor funds GBP 100 credits | organisation pays GBP 49 | GBP 0.33 direct community cost | Useful where community value is high but cash capacity is weak. |

This table gives a better answer to the concern that some communities are weak
financially while others consume much more. The base follows size; the credits
follow behaviour.

## 13. Break-Even Reality Check

The latest provisional workbook says GSN's monthly operating requirement is
about GBP 9,515.

If GSN relied only on low base subscriptions, the numbers become unrealistic:

| Average monthly revenue per community | Communities needed to cover GBP 9,515 |
| ---: | ---: |
| GBP 19 | 501 |
| GBP 29 | 329 |
| GBP 49 | 195 |
| GBP 79 | 121 |
| GBP 99 | 97 |
| GBP 149 | 64 |

If two institutional sponsors contribute GBP 1,000 each per month, the amount
left to cover becomes GBP 7,515:

| Average monthly revenue per community after sponsors | Communities needed |
| ---: | ---: |
| GBP 29 | 260 |
| GBP 49 | 154 |
| GBP 79 | 96 |
| GBP 99 | 76 |
| GBP 149 | 51 |

This proves a difficult point: the low-entry model is good for adoption, but it
does not remove the need for sponsor, institutional, and higher-usage revenue.

## 14. Why Not Start With Schools

Schools may be valuable later, but they are not the cheapest or cleanest first
pilot route.

Reasons:

- pupil data is more sensitive;
- schools have procurement and approval processes;
- third-party processing may require DPIA and data-protection review;
- safeguarding boundaries must be clear;
- decision cycles may be slower;
- GSN could spend a lot of time before any payment or safe data route exists.

The better first pilots are adult-led communities:

- diaspora associations;
- churches;
- adult community groups;
- marketplace associations;
- charities or support bodies using non-sensitive adult admin workflows.

Why:

- adults can consent and give direct feedback;
- community leaders can decide faster;
- the workflows are already visible: notices, meetings, requests, member
  services, contributions, evidence and follow-up;
- there is lower immediate pupil-data risk;
- the pilot can avoid regulated finance and safeguarding records.

School route later:

```text
Only approach schools after GSN has a clearer data-protection position, pilot
evidence, safeguarding boundary, DPIA readiness, and possibly a sponsor or
institutional partner.
```

## 15. Recommended First Pilot Offer To Present

Use this wording:

```text
GSN is testing a low-risk Community Domain model.

The discovery stage is free because we are still confirming the problem and the
right workflow.

For the first controlled pilot, we propose a GBP 99 Founding Community Proof
Pilot. This includes one month of GSN Community Domain access and GBP 70 of
pipeline credits. The credits are used only when the community consumes costly
features such as verification, evidence documents, AI summaries, messaging or
assisted admin support.

We are deliberately not offering unlimited verification, unlimited ID checks,
unlimited AI, unlimited documents, or unlimited support. The base fee keeps the
community space active; credits pay for actual consumption.

After the pilot, the community can continue on a low base plan from GBP 19 to
GBP 29 per month if usage is light, with top-up credits as needed. Larger or
more active communities move into higher base tiers or sponsor-backed bundles.
```

## 16. Questions For Business Gateway / Steliana

Ask Steliana to challenge these points:

1. Is the base fee plus pipeline credit model easier to justify than starting
   every community at GBP 59 per month?
2. Is GBP 99 a sensible first commitment signal for a founding proof pilot?
3. Should the GBP 99 be described as GBP 29 access plus GBP 70 credits, or kept
   as one package price?
4. What costs should be separated as cash cost, labour value, founder
   contribution, and future operating cost?
5. Should unused pilot credits roll over, expire, or convert into the first
   continuation month?
6. Which first pilot segment is strongest: diaspora association, church,
   marketplace association, charity/support body, or school later?
7. What evidence would make this convincing enough for a full business plan and
   cash-flow forecast?
8. How should sponsor-funded credits be shown in the financial forecast?
9. Should GSN create separate pricing for self-service communities and
   assisted/admin-heavy communities?
10. What assumptions should be tested before we call any price validated?

## 17. What Must Not Be Claimed Yet

Do not claim:

- the GBP 99 pilot proves market pricing;
- communities have agreed to this model;
- GSN has paying customers;
- Business Gateway has approved this pricing;
- every feature has a final cost;
- schools are ready to pilot safely;
- unlimited verification is possible;
- external ID/KYC costs are final;
- OpenAI, Render, Stripe, Twilio or identity-verification vendor costs will not
  change.

Can say:

- GSN is considering a lower base-fee model to reduce adoption friction;
- usage credits are being proposed because variable-cost activity should pay for
  itself;
- the first pilot price is a commitment signal, not the true cost of delivery;
- sponsor-backed access is likely important for communities with weak cash
  capacity;
- the model needs Business Gateway challenge before being treated as final.

## 18. Research Reference Points Checked

These reference points support the assumptions. They are not direct equivalents
to GSN and should not be used as proof of final GSN pricing.

- Stripe UK public card pricing: standard UK cards are listed at 1.5% + 20p.
  Source: https://stripe.com/gb/pricing
- Render pricing: Render describes pricing as workspace subscription, metered
  features such as bandwidth, and usage-based compute. Source:
  https://render.com/pricing
- OpenAI API pricing: GPT-5 nano is listed at USD 0.05 per 1M input tokens and
  USD 0.40 per 1M output tokens on the official model page. Source:
  https://developers.openai.com/api/docs/models/gpt-5-nano
- Twilio Verify pricing: Twilio lists Verify from USD 0.05 per successful
  verification plus channel fees. Source:
  https://www.twilio.com/en-us/verify/pricing
- Twilio UK SMS pricing: Twilio lists UK SMS costs by message type and notes
  that messages are charged per segment. Source:
  https://www.twilio.com/en-us/sms/pricing/gb
- Veriff self-serve pricing: Veriff lists entry-level public identity
  verification pricing from USD 0.80 per verification with monthly minimums.
  Source: https://www.veriff.com/plans/self-serve
- Circle pricing: Circle lists Professional from USD 89/month and includes
  custom domain, community features, and AI credits. Source:
  https://circle.so/pricing
- Mighty Networks pricing: Mighty lists Launch at USD 79/month annual billing
  and USD 95/month monthly billing in its docs. Source:
  https://docs.mightynetworks.com/for-hosts/meet-mighty/whats-included-in-the-mighty-networks-courses-plan
- UK National Minimum Wage / National Living Wage: GOV.UK lists the April 2026
  21-and-over National Living Wage rate at GBP 12.71/hour. Source:
  https://www.gov.uk/national-minimum-wage-rates
- School data-protection risk: GOV.UK school guidance says sharing pupil data
  with third parties can create risks and schools should carry out a DPIA before
  sharing pupil personal data. Source:
  https://www.gov.uk/guidance/data-protection-in-schools/sharing-personal-data
- Scottish business-plan guidance: mygov.scot says business plans should include
  product/service/market information, financial information, funding
  requirements, forecasts, and assumptions. Source:
  https://www.mygov.scot/write-business-plan

## 19. Working Decision For Now

Until better evidence is collected, use this as the working commercial model:

```text
Free discovery.
GBP 99 four-week founding proof pilot.
Low monthly base from GBP 19 or GBP 29 after pilot.
Pipeline credits for costly usage.
No unlimited external verification, AI, documents, messaging or manual support.
Adult community first, school later.
Sponsor-backed credits where communities have need but weak cash capacity.
```

This is the most honest model at the moment because it respects both realities:

1. new communities may not trust GSN enough to start at GBP 59 per month;
2. GSN cannot survive if heavy users pay tiny flat fees and consume unlimited
   verification, documents, AI, messaging and support.


## 20. Continued Brainstorming Mandate

Owner instruction on 2026-09-16:

```text
This costing work must stay saved so GSN can continue brainstorming from it.
It must consider every angle: APIs, founder time, customer acquisition cost,
retention cost, lifetime value, regional affordability, community strength,
individual member usage, and the danger of one founder carrying everything.
```

This section therefore freezes the current commercial problem in plain terms:

- GSN needs the lowest possible community entry price so communities are not frightened away before they experience value.
- GSN must not give away expensive features as unlimited just because the base price is low.
- The community may pay only a small base maintenance fee, while individuals, shops, admins, sponsors, or heavy users pay for usage.
- UK, Europe and Nigeria cannot be priced by simple currency conversion. A GBP 25-30 monthly fee may be tolerable for some UK groups but too heavy for many Nigerian communities if converted directly.
- The founder is currently the hidden subsidy. That can prove the idea, but it cannot be the long-term operating model.

## 21. API And External Service Inventory

This inventory was checked from `render.yaml`, production example environment files, backend requirements, frontend package dependencies, and live backend / frontend code on 2026-09-16.

### 21.1 Confirmed Current Platform Dependencies

| # | Service / API area | Current evidence in repo | Current status | Cost exposure |
| ---: | --- | --- | --- | --- |
| 1 | Render backend web service | `render.yaml` service `gmfn-api`, Python runtime | Active deployment dependency | Paid compute if always-on. Current `starter` maps to Render's low web compute tier. |
| 2 | Render frontend web service | `render.yaml` service `gmfn-frontend`, Node runtime | Active deployment dependency | Could be paid if run as web service; static sites can be free, but this repo uses Node server start. |
| 3 | Render Postgres | `render.yaml` database `gmfn-postgres`, plan `basic-1gb` | Active database dependency | Paid database compute/storage. |
| 4 | Render persistent disk / local uploads | `render.yaml` disk 10GB; backend mounts `/uploads` | Active media/proof storage dependency | Disk charged per GB/month; storage grows with media, proof files, profile images and evidence. |
| 5 | Cloudflare R2 object storage | R2 env keys in `render.yaml` and `.env.production.example`; `storage_service.py` uses S3-compatible R2 | Optional / not clearly live | Cheap object storage, but not safely assumed active. Also `boto3` is not listed in current backend requirements, so this path needs engineering check before relying on it. |
| 6 | Browser Web Push / VAPID | `pywebpush` in requirements; `web_push_service.py`; VAPID env keys | Code-wired optional | No normal per-message vendor fee, but needs configuration and browser/device limits apply. |
| 7 | Payment / bank webhook ingestion | `bank_webhook_service.py` parses generic, Paystack, Flutterwave, Stripe, Monnify payloads | Parser exists; not full provider checkout integration | Provider transaction fees only if live provider accounts and payment flows are enabled. |
| 8 | Community confirmation callback webhook | `community_confirmation_callback_delivery.py` posts to `GMFN_CONFIRMATION_CALLBACK_WEBHOOK_URL` | Optional generic provider bridge | Cost depends on the downstream provider; current code can run preview/manual/off. |
| 9 | Entry phone verification delivery | `GMFN_ENTRY_PHONE_DELIVERY`; code supports preview, registration-only, pending-sms | SMS provider not connected | Real SMS/OTP would add per-message or per-verification costs. |
| 10 | Frontend-to-backend API base URL | `VITE_API_BASE_URL`; many frontend `fetch` calls | Internal app API dependency | Not a third-party API cost; it drives backend hosting/database load. |
| 11 | WhatsApp share links | `wa.me` links in frontend | Link-out only, not WhatsApp Business API | No API fee, but no delivery proof, automation, or controlled message status. |
| 12 | Email support / mailto links | `VITE_GSN_SUPPORT_EMAIL`; frontend mailto/share helpers | Link-out only, not transactional email API | No API fee unless GSN later adds SendGrid/Mailgun/Postmark/SMTP provider. |

### 21.2 Not Currently Connected As Paid APIs

The current codebase does not show a live paid integration for these areas:

| Area | Current truth | Why it matters for costing |
| --- | --- | --- |
| OpenAI / AI API | No `openai` package or active OpenAI API client found in current backend/frontend dependencies. | AI summaries, meeting packs and evidence analysis should be costed as future variable usage, not as already-open infrastructure. |
| Twilio / direct SMS / direct WhatsApp Business API | No Twilio package or direct provider client found. SMS and WhatsApp are preview/manual/link-out today. | Do not promise automated SMS/WhatsApp delivery until provider cost, consent, retry, webhook and compliance rules exist. |
| Veriff / Onfido / Yoti / other ID verification API | No direct identity-verification provider SDK/client found. | External ID checks should be credit-based and optional, not bundled as unlimited. |
| Stripe Checkout / Paystack Checkout / Flutterwave Checkout | Webhook parsers exist, but full checkout/payment-initiation SDKs were not found in the live dependency scan. | Payment processing may be manual/proof-based or future provider-led. Provider fees still matter for financial planning. |
| Transactional email provider | No SendGrid/Mailgun/Postmark/SMTP provider found in requirements or env examples. | Email sending at scale should be treated as future cost. |

Practical count:

```text
Currently active/core external operating dependencies: about 4
Render API service, Render frontend service, Render Postgres, Render disk/uploads.

Currently code-wired optional external/provider surfaces: about 5
Cloudflare R2, Web Push, payment/bank webhooks, confirmation callback webhook,
future SMS phone delivery mode.

Currently link-out only surfaces, not paid APIs: about 2
WhatsApp share links and mailto/email links.

Future paid APIs that matter for costing but are not live yet: at least 5
AI, SMS/WhatsApp provider, external ID verification, transactional email,
payment checkout/collections provider.
```

Devil's advocate truth: the platform has many product features, but not all are external paid APIs yet. The biggest current real cost is hosting/database/storage plus founder labour. The biggest future cost risks are AI, SMS/WhatsApp, identity verification, payment processing, storage growth, and human support.

## 22. What It May Cost To Open All Relevant Rails

These are current public pricing reference points checked on 2026-09-16. They are not final quotes and can change.

| Service | Public price reference | Planning interpretation |
| --- | --- | --- |
| Render backend web compute | Render lists less-than-1-CPU web compute at USD 7/month and 1 CPU / 2GB at USD 25/month. | Current backend `starter` points to the smaller tier, but production may need more once real users and media grow. |
| Render frontend web compute | Same Render compute table; static sites can be free but this repo has a Node start command. | If kept as Node web service, budget at least a small compute service. If moved to static hosting later, this may reduce. |
| Render Postgres | Render lists 0.5 CPU / 1GB Postgres at USD 19/month. | Current `basic-1gb` likely maps to this level. More users, records and logs increase storage/compute pressure. |
| Render persistent disk | Render lists SSDs at USD 0.25/GB/month. | Current 10GB disk implies about USD 2.50/month before growth. |
| Render bandwidth/build overages | Render lists bandwidth overages at USD 0.15/GB and build minutes above allowance at USD 5/1,000 minutes. | Heavy media traffic and frequent deploys can raise costs. |
| Cloudflare R2 | R2 standard storage USD 0.015/GB-month, Class A USD 4.50/million, Class B USD 0.36/million, 10GB free tier, egress free. | Good candidate for media/evidence storage, but must be properly wired and tested first. |
| OpenAI GPT-5 nano | Official model page lists USD 0.05/1M input tokens and USD 0.40/1M output tokens. | Cheap for light summaries, but AI usage must be metered because repeated meeting packs/evidence packs can accumulate. |
| Twilio Verify | Twilio lists Verify from USD 0.05 per successful verification plus channel fees. | Strong reason not to offer unlimited OTP/verification. |
| Twilio UK SMS | Twilio UK SMS page lists outbound mobile SMS around USD 0.056 per segment and inbound around USD 0.0075, subject to details/fees. | Any SMS-heavy workflow must consume credits. |
| Veriff identity verification | Veriff self-serve page lists Essential from USD 0.80 per verification with USD 49/month minimum. | External identity verification is too expensive for low community base plans; charge per check or use only when sponsored. |
| Stripe UK cards | Stripe UK lists 1.5% + 20p for standard UK cards. | Tiny GBP 1 payments are inefficient; bundle credits in GBP 10/25/50/100 blocks. |
| Paystack Nigeria | Paystack lists local transactions at 1.5% + NGN 100, with the NGN 100 waived under NGN 2,500 and local fees capped at NGN 2,000. | Nigerian low-ticket payments need careful bundling; NGN 10,000 community base is plausible but fees still matter. |
| Flutterwave Nigeria | Flutterwave lists local Nigeria collections at 2% and transfers from NGN 10/25/50 by band, plus VAT on fees. | Useful alternative for Nigeria, but payment fees reduce margin. |
| Monnify Nigeria | Monnify lists bank transfer/direct debit at 1.5% capped at NGN 2,000 or NGN 500 flat, cards/USSD at 1.5% capped, payouts NGN 10/20/40, and verification services such as BVN/NIN in its support pricing. | Potentially relevant for Nigeria payment/verification strategy, but must be legally and operationally reviewed before use. |

### 22.1 Minimum Monthly Open-Everything Planning View

Opening every possible rail at once is not recommended, but this gives a planning picture.

| Rail | Needed now? | Minimum planning cost before usage | Usage cost risk |
| --- | --- | ---: | --- |
| Render backend | Yes | about USD 7/month at small tier | rises with compute scale |
| Render frontend | Yes if kept as web service | about USD 7/month at small tier | may reduce if static-hosted later |
| Render Postgres | Yes | about USD 19/month at current-like tier | rises with larger plan/storage |
| Render disk 10GB | Yes/current | about USD 2.50/month | rises with uploads |
| Cloudflare R2 | Not immediately | free tier may cover early storage | operations/storage after free tier |
| Web Push | Not immediately but useful | usually no per-message vendor fee | support/configuration time |
| Stripe UK payments | Soon for UK paid pilots | no monthly fee shown for standard pricing | 1.5% + 20p per standard UK card payment |
| Paystack/Flutterwave/Monnify Nigeria payments | Later / regional | generally no monthly fee in public references | transaction fees per payment |
| Twilio SMS/Verify | Later | no fixed minimum seen in public reference | per verification/message |
| External ID verification | Later | possible monthly minimum e.g. Veriff USD 49/month | per ID check |
| OpenAI API | Later | no fixed monthly minimum in usage pricing | per token |
| Transactional email provider | Later | depends on provider | per email or plan |

First-stage recommendation:

```text
Do not open every paid API now.
Keep Render/Postgres/storage stable.
Use manual/preview/link-out flows for discovery.
Open payments only when taking real pilot money.
Open AI only for a narrow paid/credit-backed workflow.
Open SMS/WhatsApp/email providers only when delivery proof matters.
Open external ID verification only after a community or sponsor agrees to pay for that check.
```

## 23. Founder Labour: Corrected 17 Hours Per Day Assumption

Earlier pilot costing used 17 hours per week. The owner has now stated the current founder input is closer to 17 hours per day.

This changes the economics sharply.

| Period | Hours at 17/day | At GBP 12.71/hour | At GBP 20/hour |
| --- | ---: | ---: | ---: |
| 7 days | 119 hours | GBP 1,512.49 | GBP 2,380 |
| 28 days | 476 hours | GBP 6,049.96 | GBP 9,520 |
| 30 days | 510 hours | GBP 6,482.10 | GBP 10,200 |
| 90 days | 1,530 hours | GBP 19,446.30 | GBP 30,600 |

This explains why the provisional monthly operating requirement around GBP 9,515 is plausible if founder labour is valued at GBP 20/hour.

Unabated truth: if GSN prices only to cover hosting while ignoring founder time, the business will look cheap but will quietly burn out the founder. The pricing model must record founder labour as a real subsidy, even when cash is not paid out yet.

## 24. CAC, Retention Cost, LTV And Payback Framework

GSN does not yet know its customer acquisition cost, retention cost, or lifetime value. That is normal at this stage, but it must be measured from now on.

### 24.1 Definitions

| Metric | Meaning | Formula |
| --- | --- | --- |
| CAC | Cost to acquire one paying community/customer | sales and discovery cost / new paying customers |
| Retention cost | Cost to keep one customer active and satisfied | support, success, fixes, admin, reporting / active customers |
| LTV | Lifetime value of a customer | average monthly gross profit x expected months retained |
| Gross margin | Revenue left after direct variable costs | revenue - payment fees - API costs - storage - support labour |
| Payback period | How long to recover acquisition cost | CAC / monthly gross profit |

### 24.2 Minimum Tracking From The Next Discovery Call

For every serious lead, record:

- founder hours spent;
- helper hours spent;
- travel/phone/material cost;
- demo/preparation hours;
- follow-up hours;
- whether a decision-maker was reached;
- whether a payer or sponsor was named;
- whether a paid pilot was offered;
- whether payment was accepted, delayed or refused;
- expected monthly base fee;
- expected monthly credit usage;
- expected retention risk.

### 24.3 Example CAC Reality Check

If 10 discovery conversations require:

- 30 founder hours;
- 5 helper/admin hours;
- GBP 50 travel/materials;
- founder time valued at GBP 20/hour;
- helper time valued at GBP 12.71/hour;

Then acquisition effort cost is:

```text
(30 x GBP 20) + (5 x GBP 12.71) + GBP 50
= GBP 713.55
```

If only one community becomes a paying pilot, CAC for that paying pilot is about GBP 713.55. A GBP 99 pilot would not recover this. It would only prove demand.

That is why GSN needs lower-cost referrals, group presentations, sponsor introductions, repeatable onboarding material, self-service setup, helper/team capacity, credit-based usage, and community-level plus individual-level monetisation.

## 25. Regional Affordability: UK / Europe / Nigeria

Do not directly convert UK prices into Nigerian prices and expect adoption.

Using a recent GBP/NGN reference around 1 GBP = about NGN 1,790, NGN 10,000 is only about GBP 5.60. That is much lower than GBP 25-30, but it may be a more realistic psychological entry point for many Nigerian communities.

### 25.1 Suggested Regional Base Anchors

| Region | Very low entry base | Normal small-community base | Notes |
| --- | ---: | ---: | --- |
| UK | GBP 19 | GBP 25-30 | Good target for low-friction community entry. |
| Europe | EUR 19 | EUR 25-35 | Needs country-by-country testing. |
| Nigeria | NGN 10,000 | NGN 15,000-25,000 | Do not simply convert GBP 25-30; affordability and payment behaviour differ. |

### 25.2 Regional Rule

```text
Community base fee should reflect local affordability.
Pipeline credits should reflect actual usage cost.
External vendor costs charged in GBP/USD must not be silently subsidised in Nigeria without sponsor, margin or credit adjustment.
```

This means Nigerian communities may pay a low naira base, but expensive features such as AI, SMS, external ID checks, large storage, payment processing, and manual GSN support still need credits or sponsor cover.

## 26. Community Pays Less, Individuals Pay For Value

The owner's commercial instinct is strong here: if the community pays too much, entry is hard. If individual members and shops pay when they receive direct value, adoption may be easier.

Possible structure:

| Layer | Who pays | What they pay for | Why it helps |
| --- | --- | --- | --- |
| Community base | Community/admin/sponsor | Domain maintenance, admin area, basic records | Keeps entry low and predictable. |
| Admin credits | Community/admin/sponsor | Verification, reports, meeting packs, imports, official messaging | Heavy admin usage pays for itself. |
| Shop/member add-ons | Individual shops/members | Shop visibility, Spotlight, TrustSlip, premium ID card, business page | Shifts cost to the person receiving direct benefit. |
| Sponsor credits | Sponsor/donor/institution | Credits for communities that cannot afford usage | Keeps weak communities included without making GSN carry the loss. |

### 26.1 Shop Slot Strategy

Instead of giving every community a large number of free shops, GSN can use limited shop slots to create demand.

| Community tier | Included shop/member-business slots | Additional slot idea |
| --- | ---: | --- |
| Nigeria low-entry | 3-6 slots | member pays small monthly add-on or uses credits |
| UK Seed | 6 slots | GBP 2-5/member-business/month or credit-based |
| Starter | 12 slots | additional shops by add-on/credits |
| Growth | 25 slots | paid Spotlight and premium visibility can compensate |

Reason:

- the community base stays low;
- the people gaining business visibility help fund the platform;
- GSN avoids giving unlimited marketplace value away at the cheapest tier;
- scarcity helps show value if members actually want visibility.

### 26.2 Individual Usage Items To Consider

| Individual feature | Possible payer | Possible pricing logic |
| --- | --- | --- |
| Premium member ID / card refresh | member | low one-off or annual fee |
| TrustSlip generation | member or requester | credit-based per generated document |
| Shop listing beyond free slot | member-business | monthly add-on or credit-based |
| Spotlight / visibility boost | member-business or community | one-off paid boost |
| DemandBox priority / structured request pack | requester/community/sponsor | credits, especially where report/support follow-up is needed |
| Verification upgrade | member/community/sponsor | credits per external check |
| Meeting/action report | admin/community/sponsor | credits per report |

The key principle:

```text
Do not force the community to pay for every member's optional value.
Let the community keep the door open, then let direct beneficiaries pay for premium or costly value.
```

## 27. Authentic Payment Decision Framework

When deciding a price for any community, use this framework.

### Step 1: Classify The Community

| Question | Why it matters |
| --- | --- |
| Is it UK, Europe, Nigeria or another region? | Price tolerance and payment rails differ. |
| Is it adult-only, mixed, school/pupil, charity, church, association, marketplace or professional? | Compliance and support burden differ. |
| How many active members will actually use GSN monthly? | Billing should follow active use, not only total membership. |
| Who has authority to pay? | Excited users without budget authority do not prove commercial viability. |
| Who benefits directly? | Community, admins, shops, individual members, sponsors may pay different parts. |

### Step 2: Set The Base Fee Low Enough To Enter

Suggested rule:

```text
Base fee should be the lowest price that keeps the community space active without pretending to cover heavy usage.
```

Working anchors:

- UK: GBP 19-30/month for small communities;
- Nigeria: around NGN 10,000/month for low-entry community base;
- sponsor/institutional: priced separately because the sponsor is buying access, evidence, reporting and inclusion, not just a small community account.

### Step 3: Decide Included Allowance

Keep included allowance modest:

- basic records;
- basic admin use;
- limited shop slots;
- limited generated documents;
- limited support;
- fair-use verification page traffic.

### Step 4: Meter Costly Usage

Charge credits for:

- AI;
- SMS/WhatsApp/email delivery;
- external identity verification;
- generated evidence packs;
- large imports;
- storage-heavy media;
- high support demand;
- payment processing;
- premium shop/Spotlight features.

### Step 5: Check Minimum Gross Margin

Before accepting any pilot:

```text
Expected revenue
- payment fees
- API usage
- storage/bandwidth
- helper labour
- founder labour allocation
= expected gross margin
```

If gross margin is negative, label it honestly:

```text
Subsidised evidence pilot
```

Do not call it a sustainable customer.

## 28. Open Questions For Tomorrow's Brainstorm

These are the next questions to continue with:

1. What is the exact Render bill right now, including unpaid balance, service plan, database, disk and bandwidth?
2. Is the frontend required to run as a Render web service, or can it be safely served as a static site later to reduce cost?
3. Should Cloudflare R2 become the main storage rail, or should Render disk stay until pilots are stable?
4. Which payment rail should be first for UK pilots: Stripe card, bank transfer with proof, or both?
5. Which payment rail should be first for Nigeria: Paystack, Flutterwave, Monnify, or bank-transfer/manual proof first?
6. What is the minimum community base that feels painless in the UK?
7. What is the minimum community base that feels painless in Nigeria?
8. Which individual features can members pay for without creating resentment?
9. How many free shop slots should each tier include?
10. What exact feature usage should consume one pipeline credit?
11. What founder tasks can be delegated first so 17 hours/day does not become the permanent cost structure?
12. What data must be collected during every pilot to calculate CAC, retention cost and LTV?

## 29. Companion API Research Note

The detailed API/service inventory and public cost research outcome has also been saved as:

`docs/GSN_API_SERVICE_INVENTORY_AND_COST_RESEARCH_2026-09-16.md`

Use that companion note when continuing costing discussions around active APIs, future paid provider rails, what to open first, and what must be charged through pipeline credits.
