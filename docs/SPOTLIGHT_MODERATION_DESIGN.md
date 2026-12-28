# Spotlight moderation design

**Status:** design only; not implemented, deployed, or commercially activated.

## Confirmed current state

- The public Spotlight payload already exposes authoritative campaign and broadcast
  fields, including `priority_mode`, `campaign_source_kind`, and
  `campaign_commercial_mode`. A paid advert may therefore show `Sponsored` only
  when the backend confirms the paid state; the client must not infer payment from
  placement order, media, or a local fixture.
- The existing `/support-cases` route and admin support queue are authorised and
  reusable. They already provide requester identity, admin-only queue access,
  status transitions, notifications, messages, attachments, and audit timestamps.
- `/direct-chats/{chat_id}/report` is chat-specific and records
  `direct_chat_reported`. It is not an advert moderation route and must remain
  unchanged.
- No existing viewer-scoped Spotlight hide record, advert target metadata on a
  support case, or advert-specific report route was found.

## Small shared design

Keep one moderation workflow, backed by the existing Support Case queue. Add a
thin Spotlight adapter rather than a new queue or moderation engine:

1. **Canonical target.** A report carries `campaign_id`, `broadcast_id`,
   `content_version_id` (when available), advertiser/shop identity, serving
   community, and the public share URL. The server resolves these identifiers
   against the current advert and records a snapshot; clients cannot choose an
   unrelated target by editing the request.
2. **Report path.** `POST /spotlight/adverts/{broadcast_id}/report` authenticates
   the viewer, validates the advert is visible to that viewer, applies a stable
   idempotency key, and creates one typed `SupportCase` routed to authorised GSN
   admins. The case keeps the target snapshot and evidence in structured metadata;
   the existing admin queue, notifications, status changes, messages, and
   attachments remain the workflow. Chat reports are not called or copied.
3. **Viewer-only hide.** `POST /spotlight/adverts/{broadcast_id}/hide` creates an
   idempotent `(viewer_user_id, campaign_id)` hide preference. The public Spotlight
   selector excludes that campaign for that viewer only. It must not withdraw the
   advert, alter another viewer's feed, change accounting, change frequency-cap
   counters, or hide the advertiser's own management view. A corresponding
   restore action is optional but should use the same preference record if product
   requires undo.
4. **Presentation.** Paid Spotlight receives a small `Sponsored` label adjacent
   to the existing identity/source line. The More menu contains `Hide this advert`
   and `Report advert`; these are actions on the existing Spotlight surface, not a
   permanent panel. The label and actions are absent when the backend does not
   confirm an eligible paid advert or when the viewer is the advertiser.
5. **Authorisation and privacy.** The report endpoint is viewer-authenticated;
   the admin queue is restricted to the existing authorised admin predicate.
   Reporters see their own support case, while other viewers receive no report
   identity or moderation state. Hide preferences are private to the viewer.
6. **Withdrawal boundary.** Withdrawal remains the advertiser/admin lifecycle
   action. A report may enter review but must not silently withdraw, suppress
   delivery globally, debit or credit Pipeline Credits, or alter impressions.
   Any moderation decision that changes visibility requires an explicit existing
   lifecycle decision and audit event.

## Required contract before implementation

- Extend the existing Support Case record with typed target metadata (or an
  equivalent structured context already approved for that queue); do not overload
  `source_path` or free-form message text as the identity contract.
- Add a viewer-hide persistence record with a unique viewer/campaign key and
  timestamps; selector filtering must happen server-side before delivery
  opportunities are issued.
- Define report reasons, idempotency scope, evidence retention, admin decision
  states, and audit events before adding the UI actions.
- Return canonical advert identity and `viewer_hidden` state in the public payload
  so refresh, share-link navigation, and another device cannot resurrect a hidden
  campaign for the same viewer.

## Acceptance slice

1. A paid synthetic advert shows exactly one small `Sponsored` label; a free/GSN
   House advert does not.
2. Viewer A hides the advert, refreshes, reopens the same share link, and does not
   receive it; Viewer B still can receive it.
3. Viewer A submits the same report twice with the same idempotency key and gets
   one Support Case target, one admin-queue item, and one notification set.
4. An authorised admin can inspect the advert snapshot and resolve the existing
   case; a non-admin cannot access the queue.
5. Withdrawal, impression accounting, credit debits, and other viewers remain
   unchanged. No chat activity row is created.

## Explicit non-goals

- No new moderation engine, permanent panel, chat-report reuse, automated
  moderation decision, production activation, tariff/payment change, or deployment.
- No claim that SP-27 is complete until this contract is implemented and verified
  against the existing authorised queue.
