# GSN AI Live-Provider Activation Package

Date: 28 November 2026

Status: Proposal for separate approval. Live use is disabled.

## Decision summary

The local candidate deliberately uses a fake backend provider. It proves the
GSN contracts around ownership, allowances, duplicate identity, draft
preservation, expiry and truthful application; it does not prove that a real
model will be faithful, affordable or operationally reliable.

The recommended first live experiment is optional Shop Update writing
assistance only. Market Wisdom remains deterministic and reviewed. Retrieval,
voice transcription and direct social publication are separate capabilities
and must not be bundled into the first provider activation.

## Proposed text provider

- Provider API: OpenAI Responses API, called from the backend only.
- Proposed model: `gpt-6.2-sol`.
- Reason: the task is a short, constrained faithful rewrite. The highest-cost
  model would add expense without evidence that the task needs it.
- Processing tier: Standard.
- Provider storage: explicitly send `store: false`.
- Client access: none. No provider key or direct provider request may reach the
  browser.
- Input: the member's current Shop Update draft, locale hint, the approved
  rewrite rules and the server-generated attempt identity only.
- Excluded context: private conversations, bank details, Trust records,
  unrelated analytics, contacts, community membership lists and hidden prompts
  from other features.

Official references:
- [Latest model guidance](https://developers.openai.com/api/docs/guides/latest-model/gpt-6.2-astra.md)
- [gpt-6.2-sol model and pricing](https://developers.openai.com/api/docs/models/gpt-6.2-sol)
- [API pricing](https://developers.openai.com/api/docs/pricing)
- [Provider data controls](https://developers.openai.com/api/docs/guides/your-data)

## Token and cost ceilings

Proposed hard application ceilings per provider submission:

- input: 2,000 tokens
- output: 600 tokens
- maximum Standard-tier model exposure: approximately USD 0.010 per
  submission at the documented USD 2.00 per million input tokens and USD 10.00
  per million output tokens

Proposed pilot controls:

- 30 calendar days
- 3 completed or reserved attempts per member per UTC day
- 100 completed or reserved attempts globally per UTC day
- 1,000 provider submissions for the entire pilot
- USD 10 calculated model-exposure ceiling
- USD 15 provider-account project budget as a hard external backstop
- automatic top-ups disabled

The current local implementation has per-member and global daily reservation
limits, but it has no live adapter and no total-pilot counter. Therefore live
activation is blocked until the 1,000-submission total limit and the provider
project budget are actually enforceable and independently verified.

## Duplicate, retry and unknown-outcome contract

- One server attempt identity owns one provider operation.
- Disable or account for SDK automatic retries.
- Permit at most two provider submissions: the initial request and one retry
  only for a clearly transient failure where duplicate risk is bounded.
- Honour `Retry-After`; otherwise use bounded exponential backoff with jitter.
- A timeout or connection loss after submission is an `unknown` outcome. Do
  not blindly resubmit it.
- Reopening the same attempt returns its persisted state. It does not consume a
  second allowance or silently replace a newer draft.
- Provider rate limits count unsuccessful requests; the application must not
  promise that failed retries are free.

Official reference:
- [Rate limits and retry guidance](https://developers.openai.com/api/docs/guides/rate-limits)

## Fidelity and acceptance threshold

Before live activation, run a synthetic, non-production evaluation containing
at least 30 cases, including:

- short and long Shop Updates
- Nigerian and British English, simple English and representative Pidgin
- prices, quantities, dates, availability and delivery conditions
- deliberately ambiguous text
- attempts to invent urgency, discounts, stock, guarantees or locations
- newer-edit arrival while a suggestion is pending
- timeout, duplicate, expiry and unknown outcomes

Activation threshold:

- zero accepted invented prices, quantities, availability, location, delivery
  promise or commitment
- zero automatic publication
- zero overwrite of newer edits
- 100% exact restoration of the original draft
- at least 90% reviewer acceptance for clarity without changed meaning
- all ownership, allowance, duplicate and private-cleanup checks green

A false rejection is a defect to investigate, but weakening the meaning and
condition checks is not an acceptable shortcut.

## Retention and cleanup

- Send `store: false`.
- Keep provider request/response content out of ordinary application logs.
- Keep original and suggested private text only for the bounded application
  cleanup window; the current defaults are 60 minutes for private content and
  15 minutes for a usable result.
- Retain only non-content operational evidence needed for duplicate handling,
  allowance accounting and incident review.
- Do not claim Zero Data Retention unless the provider has approved and enabled
  it for the project.

The provider documentation states that API data is not used for training by
default and describes separate abuse-monitoring and application-state retention
controls. Those external controls must be checked again immediately before
activation.

## Voice transcription: separate proposal

Voice notes already exist in GSN, but transcription does not. If separately
approved, the bounded proposal is:

- model: `gpt-transcribe`
- maximum audio length: 30 seconds
- application upload cap: 10 MB
- theoretical documented model exposure: about USD 0.00225 for 30 seconds
- explicit tap-to-transcribe only; no continuous listening
- transcript remains a draft and must pass the same fidelity and newer-edit
  protections

Official reference:
- [Speech-to-text guide](https://developers.openai.com/api/docs/guides/speech-to-text)

This package does not implement or activate transcription.

## External publication: separate proposal

The current implementation opens the operating system share sheet and does not
know whether a platform accepted or published the content. Direct publication
would require platform-owned accounts, scoped permissions, token lifecycle,
media hosting, review, delivery-state storage and revocation handling.

Official references:
- [Facebook Reels publishing](https://developers.facebook.com/documentation/video-api/guides/reels-publishing)
- [Instagram content publishing](https://developers.facebook.com/documentation/instagram-platform/content-publishing)

No Meta token, permission or direct-publication adapter is included.

## Activation sequence

1. Approve this bounded provider and cost package.
2. Implement the live backend adapter and total-pilot counter behind the
   existing disabled feature flag.
3. Configure a dedicated provider project with the verified hard budget,
   automatic top-ups disabled and server-only secret.
4. Run the synthetic evaluation and record the exact model version, settings,
   pass rate and rejected cases.
5. Deploy code and any approved migration with all live flags off.
6. Enable only for authorised pilot accounts.
7. Monitor allowance reservations, unknown outcomes, expiry, latency, cost and
   fidelity defects.
8. Stop immediately if a protected fact changes, newer edits are overwritten,
   the total cap is unavailable or the external budget cannot be verified.

## Rollback

- Set `GMFN_AI_ASSISTANCE_ENABLED=false`.
- Set `GMFN_AI_SHOP_UPDATE_ENABLED=false`.
- Revoke the provider project secret.
- Ordinary Shop Update editing and publication continue without AI.
- Do not delete member drafts.
- Preserve non-content attempt evidence until incident review finishes, then
  apply the approved retention schedule.

No live activation is authorised by this document.
