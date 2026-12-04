# GSN Legacy Weekly Mentor Pilot — Week 1 Review Artifact

**Status:** review-only editorial and route map  
**Date:** 4 December 2026  
**Scope:** define the first weekly Legacy lesson and map it to existing GSN capabilities before changing screens, APIs, or database models.

## Decision

Approve one complete weekly mentor cycle before building all seven cycles.

The cycle must make a seller return next week with evidence. It must not imply that views, enquiries, or a polished story are proof of sales or profit. The first case is deliberately small enough to test on a phone and honest enough to expose what the current GSN data cannot yet prove.

## Week 1 lesson

### First view

**Week 1 · Visibility that can lead to a sale**

**Your Spotlight got 600 views. Would you pay to run it again?**

**Hard truth:** Views show that people saw something. They do not show that the right people could buy from you.

**Do this today:** Make the collection point and delivery area clear on one product or Spotlight before buying more reach.

The first view should show the question, the hard truth, and the one action. The story, choices, outcome, evidence check, source note, and GSN route should be one tap away rather than competing with the first message.

### Practice case

**Label:** Practice case — illustrative, not a real seller result

A seller ran a Spotlight for a product. It received **600 views** and **6 enquiries**. Four people wanted delivery outside the area the seller could serve. The seller could serve the remaining two areas, but the seller had not made the collection and delivery limits clear in the product or Spotlight description.

We do not know from this case whether the price was right, whether stock was available, whether the seller replied quickly, whether a buyer paid, or whether the seller made a profit. Those are separate questions and must not be invented.

### The decision

**What would you change first?**

1. Buy more reach so more people see the Spotlight.
2. Lower the price immediately.
3. State the collection point and delivery area clearly.

The strongest first move is **3**. The case gives evidence of a service-area mismatch, but it gives no evidence that price caused the four failed enquiries. More reach would repeat the same problem at a larger scale.

The reader may continue without selecting an answer. A response is useful for learning, but it must not block the lesson or pretend to be a scored business diagnosis.

### Reveal: what happened and why

The seller first rewrote the product and Spotlight description to say where collection was available, which areas could receive delivery, and which delivery details still needed confirmation. The next test counted **serviceable enquiries**, not just views.

The reason is simple: a view is attention; an enquiry is interest; a serviceable enquiry is interest from someone the seller can actually serve. A sale still requires a clear reply, a suitable price, available stock or capacity, trust, and an agreed way to complete the transaction.

If serviceable enquiries improve but sales still stop after the seller replies, the next investigation is the reply-to-sale step: response time, price, availability, delivery terms, trust evidence, or payment/collection agreement. The answer is not automatically “buy more views.”

### Plain-language principle

**Reach only helps when the people reached can buy from you.**

### Do this week

Update one real product or Spotlight with:

- where the buyer can collect;
- which areas the seller can deliver to;
- whether delivery is available, arranged, or not offered;
- any day, time, quantity, or stock limit that could change the answer;
- a contact path for the buyer to ask before committing.

Do not claim a delivery area, stock level, response time, or sale that has not been confirmed.

### Check next week

Bring back these numbers for the same product or Spotlight:

| Evidence | Why it matters |
|---|---|
| Views | Shows how many times the message was displayed; it does not prove demand. |
| Total enquiries | Shows people took an interest; it does not prove they could be served. |
| Serviceable enquiries | Shows how many enquiries fit the stated collection or delivery area. |
| Replies sent and response time | Tests what happened after interest reached the seller. |
| Confirmed sales | Shows a completed commercial result if the seller records one. |
| Price, product cost, delivery cost, discounts, unpaid balance | Required before anyone can claim profit or margin. |

For Week 1, the main question is: **Did clearer service information increase the share of enquiries the seller could actually serve?**

Views and enquiries cannot answer the profit question. If profit is discussed in a later cycle, the seller must write down selling price, product cost, delivery cost, discounts, and any unpaid balance for one item.

## Existing GSN route map

This map intentionally reuses existing screens and controls. It does not propose a new route.

| Lesson need | Existing GSN route or surface | What the member should do | Current evidence / limitation |
|---|---|---|---|
| Update the product or service description | `/app/shop-assets` and the Manage Products controls documented for Shop Assets | Edit the real item, collection area, delivery area, availability, and supporting media or voice note. | Existing product/service and public-media path. The lesson must not assume a new “service area” field exists until the implementation is checked. |
| Update a Spotlight message | `/app/shop-control#shop-control-spotlight` | Open the existing Spotlight workflow, revise the description, review the selected product/media, and publish only after review. | Existing Spotlight publisher. Quota, eligibility, media, and publication state can affect the result. |
| Inspect attention and enquiries | `/app/shop-control#shop-control-summary` | Review the existing analytics and attention evidence after the week has passed. | Analytics can show activity, but early views/enquiries are not proof of sales or profit. |
| Share the corrected public route | `/shop/:gmfnId`, existing public share helpers, or the existing WhatsApp/share surface | Share the exact public Shop/product/Spotlight link after the update is live. | Public output must already exist. A shared link proves access, not that an outsider completed a purchase. |
| Investigate the next bottleneck | Existing Shop conversation, Demand Box, and trust/evidence routes | If serviceable enquiries improve but sales do not, inspect the reply, availability, delivery, and trust step before changing promotion. | The current pilot proves an enquiry handoff more readily than anonymous purchase completion. |

### Route safety rules

- Keep owner-only analytics and management controls out of the public buyer view.
- Do not send a buyer to a new route merely to understand the lesson; use the existing Shop or Spotlight action where it already exists.
- If the exact area or delivery control is not available in the current Shop Assets/Spotlight workflow, record that as an implementation gap instead of silently storing it in free text and presenting it as verified data.
- Keep the existing Legacy reading order and interaction model until this lesson is approved. The current Dashboard Market Wisdom area is frozen by project policy, and this document is not approval to redesign it.

## Existing Legacy field map

The current `MarketWisdomEntry` and public insight response already contain enough fields to draft this lesson, but not enough structured fields to model the complete story cleanly.

| Week 1 content | Existing field that can carry it | Assessment |
|---|---|---|
| Lesson headline / question | `title` | Usable for the first headline, but length and question formatting need editorial review. |
| Hard truth / takeaway | `short_message` or `principle` | Usable for the compact first view. Keep it plain and specific. |
| Why the result matters | `explanation` and `why_it_may_matter_now` | Usable for the reveal explanation, though the current public surface may expose only part of it. |
| Today’s action | `action_prompt` and `business_application` | Usable for the single practical action. |
| Risk or overclaim warning | `warning` | Usable for “views are not sales” and “do not claim profit without costs.” |
| Situation in which to use the lesson | `when_to_apply` | Usable for the service-area mismatch context. |
| Source and confidence | `source_type`, `source_title`, `source_note`, `source_url`, confidence/evidence fields | Required to label this as a practice case rather than a measured seller result. |
| Story tension and choices | No dedicated structured field | Missing. Do not add it before editorial review; record it as the smallest likely schema/content gap. |
| Hidden outcome and reveal state | No dedicated structured field | Missing. The existing reading interaction may need a content representation or a small optional extension after approval. |
| Next-week evidence checklist | No dedicated structured field | Missing. It can be written in explanation/action text for the first review, but a repeatable pilot needs a structured representation later. |
| Audio script and mentor delivery | No dedicated Legacy story field | Missing. The existing device-voice path can read the lesson, but the script needs a deliberate mentor voice and a full stop at the evidence question. |

### Devil’s-advocate finding

The main weakness is not that GSN has no place to store a paragraph. The weakness is that the current model and public response do not clearly distinguish:

1. a short principle;
2. a practice story;
3. a decision with credible alternatives;
4. a delayed outcome;
5. a measurable action for the following week.

Adding more generic wisdom text without those distinctions would make Legacy look fuller while leaving the learning loop weak. The first implementation should therefore reuse the existing fields where they fit and add only the smallest optional structure proven necessary by this one lesson.

## Seven-week seller pilot map

The following cycles are a proposal for review, not a request to build all seven at once.

| Week | Decision question | Evidence to bring back | Existing GSN bridge |
|---|---|---|---|
| 1 | Are the people reached able to buy from me? | Views, total enquiries, serviceable enquiries, replies, confirmed sales. | Shop Assets, Spotlight, Shop Control analytics. |
| 2 | Did this sale or offer create profit? | Selling price, product cost, delivery, discounts, unpaid balance. | Shop/product records; paper calculation is acceptable if no structured profit tool exists. |
| 3 | Is my price attracting the right buyer without hiding the real cost? | Price changes, comparable offers, serviceable enquiries, completed sales, margin calculation. | Shop product update and analytics; do not infer margin from attention. |
| 4 | Am I building repeat business or only chasing one transaction? | Follow-up attempts, repeat enquiries, completed repeat sales, unresolved conversations. | Shop conversations, Demand Box, community connection where relevant. |
| 5 | If I sell before payment, what risk am I accepting? | Amount, due date, buyer evidence, supporter/community confirmation, payment outcome. | Merchant Verification and TrustSlip where the approved workflow supports it. |
| 6 | Does my record and follow-up help the next sale? | Response time, agreed terms, delivery/collection result, open versus closed requests. | Demand Box and protected conversation/trade records. |
| 7 | Can an unfamiliar buyer see enough evidence to act safely? | What the buyer could verify, what remained uncertain, and what changed the decision. | TrustSlip, identity/trust surfaces, public Shop evidence. |

After this Legacy pilot, test TrustSlip as its own paid-value question. Do not assume that a person who likes the lesson will pay for it. Ask outsiders what they tried, what changed, and whether they would pay the stated price for the next cycle. A real purchase or renewal is stronger evidence than a stated intention.

## Review acceptance checklist

Before any screen or database work begins, the product owner should be able to answer “yes” to these points:

- The first view makes the decision and today’s action understandable in about 20 seconds on an ordinary phone.
- The case is clearly labelled as illustrative unless real seller records are attached.
- The choices are credible, but the recommended choice is supported by the facts in the case.
- The outcome stays hidden until the reader asks to see it, while continuing without answering remains possible.
- The reveal explains the mechanism in simple English: why serviceable enquiries matter more than views.
- The action opens an existing Shop Assets or Spotlight route rather than a new conceptual workflow.
- Next week’s evidence answers this week’s question and does not pretend to establish profit without cost data.
- Audio, written lesson, source/status, and the next GSN action remain one coherent reading journey.
- The lesson does not alter the current Legacy reading sequence or the frozen dashboard interaction model before approval.
- The pilot separates usefulness, stated willingness to pay, and actual payment.

## Implementation gate

**No screen, database, migration, or deployment change is authorised by this document.**

The next step after review is a focused implementation map for this Week 1 lesson only: identify the exact existing fields and controls for service area, collection/delivery terms, Spotlight copy, analytics, and share links. If one required fact cannot be represented safely, propose the smallest optional data change with a test before touching the remaining six cycles.

## Editorial voice amendment — founder-approved 2026-12-04

Legacy should sound like a sharp, experienced business operator speaking plainly to a friend — not like a professor reading a lecture. The voice may carry the tension, discipline and directness of a fictional business-mafia mentor, but it must never teach fraud, coercion, fake scarcity, deception, or exploitation.

Use this editorial pattern for decision cases:

- Keep the title and opening line memorable.
- Start with a human situation and a real business consequence.
- Use short, direct sentences and concrete details.
- Let the reader make the decision before revealing the outcome.
- Put the operator's verdict after the reveal, where it explains the mechanism rather than replacing the reader's judgement.
- End with one action and the evidence to bring back.
- Keep synthetic, practice, dramatized, and real cases clearly labelled.
- Separate what the test proves from what it does not prove.

The approved first case is **The Door You Cannot Open**. Its opening line is: **“Listen carefully. Never bring a crowd to a door your own people cannot open.”** The case must preserve the existing story-first audio position, optional decision, hidden outcome, source/case-status disclosure, and current GSN route handoff.

The tone is a presentation standard, not permission to invent stronger facts. A ruthless sentence may sharpen attention; it must not turn a local test into a claimed sale, or a business lesson into a promise of results.