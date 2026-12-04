# GSN Legacy Outcome Audit

**Date:** 4 December 2026
**Scope:** Existing authenticated Legacy / Market Wisdom flow on `/app/dashboard`.
**Evidence basis:** Repository code and current project protocols. This is not a physical-phone or outside-user result.

## Intended job

Legacy should make a person more capable of making business and life decisions by showing a meaningful situation, forcing a useful choice, explaining the consequence, and giving one action that can be checked later.

The user should leave with more than a pleasant reading. They should understand something, decide something, and do something better.

## Current implementation map

The current system already contains most of the structural ingredients:

| Intended part | Current repository support | Assessment |
|---|---|---|
| Lesson selection | Existing daily Market Wisdom recommendation and reviewed entries | Local selection exists; learning progression is not yet proven |
| Story / situation | `story` field and decision-case rendering | Present for cases; content quality varies |
| Decision | `decision_prompt` and `decision_choices` | Present; answer is optional and currently local to the screen |
| Outcome reveal | `outcome` and `See what happened` disclosure | Present; synthetic outcome is clearly labelled |
| Explanation | `mechanism`, explanation, warning and applications | Present, but can repeat the same idea in several places |
| Practical action | `action_prompt`, action reason and existing route handoffs | Present; whether the person completes it is not yet connected to the lesson |
| Next-week check | `proof_next_week` | Copy exists; a verified follow-up loop is not yet demonstrated |
| Source and status | Source attribution and case status | Present and important |
| Audio | Device speech synthesis of the assembled lesson | Present; voice quality depends on the phone and browser |
| Feedback | Existing exposure and feedback contracts | Present; it does not yet prove changed capability or willingness to pay |

## Scorecard

| Standard | Score | Unabated finding |
|---|---:|---|
| Starting problem | 2 | A decision case can make the problem concrete. |
| Promised movement | 1 | The page teaches a better decision, but the changed capability is not measured. |
| First useful action | 1 | A practical action exists, but the first screen still carries too much supporting material. |
| Evidence of usefulness | 0 | Local completion proves the interface, not that a person made a better business decision. |
| Completion boundary | 2 | Synthetic status and non-proof boundaries are available when the case is authored correctly. |
| Repeat value | 1 | Daily selection and feedback exist; a genuine weekly learning loop is not yet established. |
| Value test | 0 | No outside-user return, payment, renewal, or stated-price test is recorded here. |

**Current conclusion:** Legacy has a promising teaching structure and a credible local decision-case prototype. It is not yet proven as a paid or transformative mentor. The biggest gap is not another screen. It is evidence that a person understood the lesson, took the action, and made a better decision later.

## What should be improved first

### 1. Make one lesson do one job

The compact surface should expose only:

- the title;
- the short hard truth or takeaway;
- the one action;
- the audio control;
- one closed case/story disclosure.

Source, status, explanation, settings, sharing, and deeper material should remain available but not compete with the first decision.

### 2. Make the story earn the lesson

Every case should contain:

- a recognisable person or business situation;
- a costly choice;
- a consequence;
- the mechanism behind the consequence;
- one decision the reader can apply.

The case must be labelled real, synthetic, practice, or dramatized before the reader relies on it.

### 3. Separate reading from proof

Reading, choosing an answer, and revealing an outcome show engagement. They do not prove improved business skill. The next cycle should ask for one small piece of evidence related to the action, while allowing “not enough evidence” when the user has not done it.

### 4. Keep the profile provisional

Do not infer financial literacy, strategy, risk appetite, or character from clicks or lesson choices alone. Any future profile should say what recent evidence suggests, what is unknown, and what action would provide better evidence.

### 5. Test value outside the team

The first serious Legacy test should use one case with people who did not design it:

1. Can they explain the lesson in their own words?
2. Can they choose and complete the action without coaching?
3. Can they return with relevant evidence?
4. Do they change a decision?
5. Would they pay a stated amount for the next cycle?

## Recommended decision

Do not expand Legacy into a full course catalogue or scoring engine yet. Improve and test one complete case loop first:

`story -> decision -> reveal -> one action -> evidence next cycle -> next recommendation`

If that loop works with outside users, the same outcome standard can be applied to TrustSlip, Shop, Spotlight, Demand Box, Community, Finance, and the Mentor without adding a new feature merely to satisfy the framework.

## Inclusion lens

The Legacy audit must also ask whether the lesson is useful to someone starting with little money, few contacts, weak records, or limited confidence. The lesson should identify one barrier, one safe action, and one observable sign of progress. It must not imply that GSN guarantees income, customers, finance, approval, or fame.

The desired movement is `point zero → first useful action → visible proof → trusted exchange → repeat opportunity → stronger position`. If a case cannot show how its action helps a person move along that path, it is education without a usable bridge and should not be treated as a finished Legacy lesson.
## 2026-12-04 - Appropriate enhancement audit

### Verdict

Legacy is now a credible **case-reading prototype**, not yet a proven mentor that a non-owner would pay for. The presentation is ahead of the evidence. Its strongest current promise is: **show a person one useful business decision, explain the consequence, and give one safe action**. Its weakest point is proving that the person understood the lesson, acted on it, and became more capable afterward.

The correct enhancement is therefore **not another visible feature, course catalogue, score, or decorative layer**. It is a tighter proof loop around one case:

`story -> decision -> reveal -> one action -> evidence next cycle -> next recommendation`

### What is working now

- The first view exposes a title, one takeaway, one action, and one device-audio control.
- The decision case is closed by default, so the story and choices do not compete with the first action.
- The outcome is hidden until the reader chooses to reveal it.
- The current synthetic case states its status and source instead of pretending to be market proof.
- The route handoff remains inside existing GSN practice rather than inventing a second Legacy workflow.
- The old duplicate practice exercise is suppressed for decision cases; ordinary readings still retain their existing exercise.
- The audio assembles the lesson, story, decision, action, caution, and question, but clarity remains device-dependent and must be tested on ordinary phones.

### What is still weak

| Question | Finding | Risk |
|---|---|---|
| Does a person at point zero understand the first move? | Mostly. The visible action is clear, but the case still assumes the reader understands what counts as a useful test. | A reader may agree with the lesson without knowing what evidence to collect. |
| Does the lesson create a meaningful decision? | Yes for the current case. The three choices have different costs and the repair choice is defensible. | One case cannot prove repeat value. |
| Can the reader show what changed? | No. `proof_next_week` is guidance text, not a captured result. | Engagement can be mistaken for capability. |
| Does the lesson work for someone with little money or weak records? | Partly. The action can be done with a phone and a small test, but the page does not explicitly say that no purchase, paid promotion, or formal record is required. | A low-resource user may think the lesson is for established businesses. |
| Does Legacy improve the user's next GSN action? | The case points toward an existing route. | We have not yet shown an outside user completing that route unaided. |
| Would a non-owner pay after one week? | Unknown. No outside-user return or stated-price test is recorded. | The current polish may be mistaken for product value. |

### Appropriate enhancements, in order

#### P0 — Protect the current shape

Keep the first surface limited to the title, takeaway, one action, audio, and one closed case entry. Do not expose the source, settings, profile claims, sharing, or every explanation block beside the primary action. Do not add a seven-week course, radar chart, subscription logic, or a new scoring engine at this stage.

#### P1 — Make the action testable without adding a new workflow

Author every case with one plain completion boundary:

- **Do:** the one action the person can take this week.
- **Bring back:** the one fact or result to check next week.
- **Done when:** the person can state what happened, even if the result was negative or there was not enough evidence.

For the current case, the evidence should be the first blocked step in one promotion and whether a new person passed the repaired handoff without help. This is more useful than asking for views, likes, or a general feeling.

#### P1 — Make inclusion explicit in the case language

Each case should answer, in simple words:

1. Can I start without paying for advertising or borrowing money?
2. Can I do this with an ordinary phone and weak records?
3. What is the smallest safe test?
4. What result would tell me to continue, repair, pause, or stop?

This keeps Legacy aligned with the movement `point zero -> first useful action -> visible proof -> trusted exchange -> repeat opportunity -> stronger position` without promising income, customers, finance, approval, or fame.

#### P1 — Test the case outside the team

Before developing more cases, test this one with at least three people who did not write it. Record:

- whether they find the situation and decision without coaching;
- which choice they make and why;
- whether they complete the action;
- what evidence they bring back after one week;
- whether they can explain the lesson in their own words;
- whether they would pay a stated amount for another cycle.

A “yes” to payment without action is only an intention signal. A completed action, returned evidence, and renewal are stronger evidence.

#### P2 — Only then expand the case library

If the first case passes the phone review and one-week value test, add the next three cases on leverage, cash and pricing, and a smart-looking decision with a hidden cost. Each must use the same evidence boundary and case-status labels. Do not expand the library merely to make the screen look fuller.

#### P2 — Keep business profiling provisional

A future business profile may summarise observed strengths and watch-outs, but it must not infer financial literacy, risk appetite, strategy, or character from clicks, audio plays, or selected answers alone. It should show:

- what evidence was observed;
- what remains unknown;
- what the user can do to produce better evidence;
- how recent the observation is.

### Devil's-advocate conclusion

Legacy can look premium and still fail its purpose. A compelling story, a strong voice, and a beautiful card do not establish that anyone made a better decision. Conversely, a modest story that causes a person to run a safe test, return with evidence, and change their next move is real product value.

The next enhancement should therefore be **one evidence-return loop, not more content**. Until that loop is tested with people outside the GSN team, Legacy should be described as a promising local teaching prototype—not as a proven mentor or a paid course.

### Current technical validation

- `npm run build` passes for the frontend after the decision-case duplicate exercise guard.
- `git diff --check` passes.
- `node frontend/tools/audit-market-wisdom-contracts.mjs` still reports three stale/over-broad pattern failures; these should be repaired separately rather than hidden. They concern the audio contract pattern, the approved decision-case route disclosure, and the intentional `proof_next_week` field name.
## Objective evidence boundary implemented — 4 December 2026

The first decision case now carries an explicit completion boundary through the existing Market Wisdom model, API/admin publishing flow, Legacy reading view, and device-voice audio. Readers see the existing next-week evidence check as **Bring back next week** and, when supplied, an explicit **Done when** statement. No new button or route was added.

This improves objectivity by stating what evidence would count as completion. It does not record a returned user result or prove real buyer behaviour, seller response, completed sales, or willingness to pay. Those remain the next validation gate.
### Inclusion improvement implemented — 4 December 2026

The current case action now explicitly uses an existing promotion and an ordinary phone, tells the reader not to buy more traffic, and asks for three concrete facts next week: where the handoff stopped, what changed, and whether a new person completed the next step without help. It also permits an honest **not enough evidence** result. This reduces the risk that Legacy assumes money, formal records, or an established business before the reader can begin.