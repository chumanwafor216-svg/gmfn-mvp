# GSN Unlisted Goods and Services Protected Handoff - 2026-12-01

## Decision summary

The next material commerce gap is not the absence of generic Trade Records. The backend can already create a Trade Record without a Shop or product.

The gap is the missing **secure bridge from an ordinary Demand Box private conversation into that Trade Record**.

Today, a member can answer a need with text, voice or an attachment. The request owner can reply in the same private thread. However, the conversation exposes the protected agreement journey only when it also has a matched product ID and Shop ID. This excludes genuine services, custom work and informal goods that were never listed in a Shop.

The correct fix is a second, explicit Demand Box handoff for unlisted goods and services. It must:

1. remain inside the same private conversation;
2. derive the seller, buyer, request and community on the server;
3. require evidence that both parties have used that private thread;
4. keep Shop and product optional rather than inventing fake records;
5. create one idempotent Trade Record for that request and seller;
6. reuse the existing agreement, payment, release, receipt, problem and outcome lifecycle;
7. leave the stricter matched-product handoff unchanged.

## Confirmed current behaviour

### Ordinary Demand Box responses

The current response model records:

- the exact Demand Box request;
- the authenticated message author;
- the exact recipient;
- a client response key for retry protection;
- optional text, voice and media;
- read state and timestamps.

A non-owner who can legitimately see the request may send a private response only to the request owner. The request owner may reply only to a member who has already responded or to a separately validated matched-Shop seller.

This means GSN already has enough saved evidence to prove a real private buyer-seller thread. It does not need to trust buyer or seller IDs supplied by the browser.

### Protected Trade Records

The protected-trade service can create a generic Trade Record with optional Shop and product fields. But when any Demand Box source handoff field is supplied, the current resolver requires all three of these identifiers:

- Demand Box request;
- matched product;
- matched Shop.

The frontend applies the same assumption. `DemandResponsePanel` shows the Trade Record controls only when request, product and Shop are all present.

Therefore the generic Trade Record capability exists, but the ordinary Demand Box conversation cannot reach it safely.

## The unsafe shortcuts GSN must not take

### Do not create a fake product

A placeholder product would make search, Shop inventory, prices and evidence misleading. It would also force informal service providers to maintain a Shop record merely to finish one genuine request.

### Do not trust `buyer_user_id` from the browser

The generic Trade Record endpoint accepts a counterpart ID for other marketplace workflows. Reusing that loose contract directly from Demand Box would allow a modified client to name the wrong buyer.

### Do not let any one-way responder issue an official agreement

Any visible community member can legitimately make an initial private offer. That first offer alone must not give them permission to place an official agreement in the request owner's conversation. Otherwise a popular request could receive several unsolicited Trade Records.

### Do not weaken the listed-product checks

The existing matched-product path verifies the exact request, product, Shop and seller. It should remain the preferred path when those records exist.

## Permission-safe handoff contract

### Required input

Add one distinct source field to protected-trade creation:

- `source_demand_response_id`

This is not a buyer or seller selector. It is only a pointer to a saved seller-authored response in the active private thread.

### Server resolution

When `source_demand_response_id` is present, the server must:

1. load that response and its Demand Box request;
2. require the authenticated actor to be the response author;
3. require the response recipient to be the request owner;
4. require the actor still to have access to the request and its community;
5. require the request to remain eligible for agreement creation;
6. require at least one saved owner-to-seller reply in the same request thread;
7. derive the seller from the authenticated actor;
8. derive the buyer from the request owner;
9. derive the community from the request;
10. leave Shop and product empty unless genuine linked records exist;
11. canonicalise the source to the first seller response in that exact thread;
12. return the existing Trade Record rather than create another one when the same canonical conversation handoff is retried.

The server must reject:

- a response from another seller;
- a response attached to another request;
- a response whose recipient is not the request owner;
- a one-way thread with no buyer reply;
- a closed, cancelled or otherwise ineligible request;
- a user who lost request or community access;
- a second Trade Record for the same canonical request-and-seller conversation.

### Persistence

The safest persistence is a nullable, indexed and unique `source_demand_response_id` on `ProtectedTradeRecord`, using the canonical first seller response for that thread.

Why a real column is preferred over JSON metadata:

- the database can prevent duplicate records during concurrent taps;
- the server can find the exact conversation without scanning JSON;
- deletion and audit behaviour can be defined explicitly;
- tests can assert one source conversation equals one protected trade;
- the existing product-linked records remain unaffected because their value is null.

The Trade Record metadata should still record plain-language source context:

- `source: demand_box_conversation_unlisted`;
- `source_demand_id`;
- `source_demand_response_id`;
- request title and category when safe;
- `not_escrow`, `not_money_custody`, `not_bank_confirmation` and `not_delivery_guarantee` boundaries.

## Minimum agreement

The seller should not see a long form. GSN should prepare what it safely knows and ask the seller to confirm only:

- item or service name;
- quantity or scope;
- final amount and currency;
- payment timing: now or agreed deferred payment;
- delivery, collection or service-completion method;
- one short terms summary.

The request title should prefill the item or service name. Missing price, quantity or fulfilment details must remain visibly incomplete; GSN must not invent them.

## Conversation UX

No new page is required.

### Before both parties have spoken

- Seller sees the normal message composer.
- Buyer sees the seller's offer and can reply.
- No official-agreement action appears yet.

### After the buyer replies

- Seller sees one collapsed `Trade Record` row.
- Primary action: `Make this agreement official`.
- Opening it shows the concise prepared agreement.
- Seller confirms and sends terms.

### Buyer decision

- Buyer sees the agreement in the selected seller thread.
- Primary action: `Accept agreement`.
- Secondary action: `Request changes` behind the same card.

### After acceptance

The transaction must join the existing protected lifecycle:

`payment instructions -> buyer payment claim -> seller payment acknowledgement -> dispatch or service work -> seller release/done -> buyer receipt outcome -> evidence-based final state`

The unlisted path must not create a second payment or completion system.

## State matching in the frontend

The conversation currently finds a Trade Record by request, product, Shop and participants. The corrected lookup needs two supported source kinds:

1. **Listed match:** request + product + Shop + participants.
2. **Unlisted conversation:** canonical source response + request + participants.

A shared resolver should return the current Trade Record and role-aware next action. The UI must not merge trades merely because two records have the same title or amount.

## Files expected to change during implementation

### Backend

- `gmfn_backend/app/schemas/protected_trades.py`
  - accept and return `source_demand_response_id`.
- `gmfn_backend/app/db/models.py`
  - add the nullable unique source-response reference.
- `gmfn_backend/alembic/versions/<new_revision>.py`
  - add the column, foreign key/index and uniqueness rule without changing existing records.
- `gmfn_backend/app/services/protected_trade_service.py`
  - add the conversation handoff resolver and idempotent creation path.
- `gmfn_backend/tests/test_protected_trades.py`
  - cover permissions, identity derivation, retries and lifecycle reuse.
- `gmfn_backend/tests/test_demand_box_voice_and_responses.py`
  - prove that a two-way ordinary thread becomes eligible and a one-way thread does not.

### Frontend

- `frontend/src/lib/api.ts`
  - add the source-response field to protected-trade types.
- `frontend/src/components/DemandResponsePanel.tsx`
  - support both listed and unlisted protected contexts; prepare the short agreement; reuse current lifecycle controls.
- `frontend/src/pages/DemandBoxPage.tsx`
  - pass the request title/category needed for safe prefilling if not already available in the panel context.
- focused audits and phone smoke tests
  - guard the two-way eligibility rule, one-primary-action hierarchy and narrow-phone fit.

## Test and recovery matrix

| Scenario | Required result |
|---|---|
| One seller response, no buyer reply | Seller cannot issue an official agreement yet. |
| Buyer replies to that seller | That seller can prepare one agreement in the same thread. |
| Different seller attempts to use the response ID | Server rejects without revealing private thread details. |
| Browser changes buyer ID | Server ignores or rejects it and derives the request owner. |
| No Shop or product exists | Agreement succeeds with null Shop/product fields. |
| Genuine Shop/product exists | Existing stricter matched-product route remains in use. |
| Double tap or network retry | One Trade Record is returned; no duplicate is created. |
| Seller loses community access | New agreement creation is rejected. Existing evidence remains auditable under current access rules. |
| Request closes before agreement | Creation is rejected with a plain explanation. |
| Buyer requests amendment | Seller reissues the same Trade Record rather than creating another. |
| Payment and completion | Existing protected-trade events and boundaries are reused unchanged. |
| Two sellers respond | Each stays in a separate private thread; buyer actions cannot cross the threads. |
| Low-end Android | The agreement row and form fit at 360px without exposing the full lifecycle at once. |

## Done criteria

This gap is closed only when:

- an unlisted service or good can move from a real two-way Demand Box thread into one protected Trade Record;
- the server, not the browser, determines the buyer, seller, request and community;
- one-way responders cannot issue unsolicited agreements;
- no fake product or Shop is created;
- duplicate taps and retries return one record;
- listed-product security remains unchanged;
- agreement, payment and completion continue in the same private thread;
- two separate phones complete the journey, including one constrained Android device.

## Unabated truth

GSN currently supports the conversation and it supports a generic Trade Record, but it does not securely connect those two capabilities for unlisted work. Calling the journey complete before that bridge exists would be false. The smallest honest correction is a request-response-bound handoff with server-derived participants and a two-way-conversation requirement.
