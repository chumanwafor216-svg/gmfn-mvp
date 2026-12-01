# GSN Commerce Completion and Referral Gap Map — 2026-12-01

## Decision summary

GSN does not need another commerce page or another transaction model.

The protected commerce lifecycle already exists across Demand Box, Trade Records, Merchant Verification and Marketplace. The material problem is presentation: after payment acknowledgement, the next valid actions stop appearing as one obvious continuation inside the private buyer-seller conversation.

The correct direction is therefore:

1. keep one Demand Box request, one private conversation and one Trade Record;
2. show one role-aware next action inside that conversation;
3. reuse the existing protected-trade events instead of inventing a parallel completion flow;
4. finish with truthful but separate fulfilment and payment-settlement states;
5. offer an optional referral/share action only after the buyer confirms receipt and any deferred-credit balance is seller-acknowledged as paid;
6. preserve problem, not-received and dispute paths without presenting them as equal primary actions.

## Merchant Verification scope correction

Merchant Verification is not the dispatch route for every transaction. Its commerce purpose is the higher-risk Nigerian `buying on credit` case: the seller releases goods or performs work before payment is made.

For that release-before-payment path:

- the buyer can create and share one signed Merchant Verification desk inside the same private conversation;
- the seller decides whether the buyer is already known well enough or should provide current TrustSlip/community evidence;
- the signed desk lets the seller review that evidence and record goods release, courier or waybill, expected delivery and the agreed payment schedule when tracking is relevant;
- the seller must explicitly accept the credit risk before recording release in the Trade Record;
- GSN records the parties' statements and evidence references, but does not guarantee repayment, certify that the buyer is honest, or make the seller's decision;
- ordinary pay-now transactions proceed from seller payment acknowledgement directly to release/completion and do not pass through Merchant Verification.
## Important correction to the earlier assessment

Deeper code inspection shows that the implementation is further advanced than the earlier summary implied.

Already implemented for a product-and-Shop-linked Demand Box request:

- seller issues a Trade Record;
- buyer accepts or requests amendment;
- seller sends saved account details and a shared payment code;
- buyer records `I have paid`;
- seller confirms payment received;
- dispatch becomes available;
- protected-trade release, receipt, not-received, dispute and close events exist;
- conversation replies refresh every four seconds while visible and refresh again on focus/visibility change.

The serious remaining risk is now mainly physical proof across two phones, interrupted sessions and low-end Android devices. The ordinary unlisted-offer bridge is implemented in this branch; it no longer depends on a fabricated product or Shop.

## Current connected spine

`Spotlight, Shop, Vault or Demand Box -> protected request -> exact private conversation -> Trade Record -> agreement -> seller payment details and code -> buyer payment claim -> seller payment acknowledgement -> dispatch/release -> buyer receipt outcome -> derived evidence outcome`

This spine records evidence. It is not escrow, bank confirmation, a delivery guarantee, an automatic rating, or an automatic endorsement.

## Stage-by-stage gap map

| Stage | What the person needs to know | What exists now | Gap | Risk | Target correction | Priority |
|---|---|---|---|---|---|---|
| 0. Reopen the transaction | “Am I back in the same sale?” | Shop, Spotlight and Vault can open the exact Demand Box request with focused conversation mode. Retry identities and active-request reuse exist. | Deployed two-phone proof is still required. A notification or stale link may still make a participant feel lost. | Duplicate requests or abandonment. | Always reopen the exact request and show product, seller and current stage at the top of the conversation. | P0 proof |
| 1. Agree the facts | “What exactly are we agreeing?” | Seller now sees one concise prepared summary; all corrections are collapsed behind one disclosure; buyer still accepts or requests changes. | Physical first-time-user proof is pending. | User accepts without understanding, or leaves. | Keep one summary, one collapsed correction path and one primary `Send agreement` action. | P1 implemented; proof pending |
| 2. Receive payment instructions | “Where do I pay, and what code do I use?” | Seller sends saved account details plus a shared payment reference in the conversation. Account setup appears only when that payment action confirms details are missing. The detour now carries the exact numeric request ID; after a successful server save, one explicit `Return to this sale` action reopens that conversation with Trade Records expanded. | Physical two-phone and interrupted-session proof is still required. The return action deliberately appears only after the server save succeeds. | Conversation appears broken or buyer pays without the shared code. | Preserve the validated internal return contract. Do not accept an arbitrary return URL and do not return on a local-only save. | P0 implemented; proof pending |
| 3. Buyer records payment | “How do I tell the seller I have paid?” | Buyer has `I have paid`; GSN records a claim, not bank proof. | No material code gap for linked product trades. Wording and duplicate-tap recovery still need two-phone proof. | False impression that GSN verified the bank transfer. | Retain explicit “seller confirmation still required” copy and idempotent retry. | P0 proof |
| 4. Seller acknowledges payment | “Did the seller receive it?” | Seller has `Confirm payment received`; deferred credit can bypass immediate payment. | No material lifecycle gap. The next dispatch action appears afterward but leaves the conversation. | User believes the journey is complete at payment. | After acknowledgement, replace the payment action with the single next fulfilment action. | P0 UX |
| 5. Dispatch or perform service | "What must the seller do now?" | Paid trades can move from seller payment acknowledgement to `release.recorded`. In deferred-credit trades, the buyer can share a signed Merchant Verification desk for current TrustSlip review and release/tracking evidence. | The conversation previously sent every trade to Merchant Verification, did not let the buyer share the signed desk there, and allowed agreed credit to unlock release without a recorded seller risk decision. | Ordinary buyers and sellers are sent to the wrong tool; credit goods may be released without a clear risk acknowledgement or practical tracking handoff. | Keep fulfilment inside the conversation. Paid trade: `Record release / work completed`. Credit trade: buyer shares the signed desk, seller reviews evidence when needed, seller explicitly accepts the credit risk, records goods/courier/waybill in the desk when relevant, then records release in the Trade Record. | P0 truth + UX |
| 6. Seller records release/done | “Have the goods left, or is the service finished?” | `release.recorded` and `release.declined` exist. Marketplace already derives seller actions from Trade Record state. | These actions are not presented as the obvious continuation inside the private conversation. | Seller completes real work but leaves the Trade Record unfinished. | Reuse the existing state/action resolver inside the conversation. Primary: `Released / done`. Secondary problem action behind `Something went wrong`. | P0 UX |
| 7. Buyer records outcome | “Did I receive what was agreed?” | `receipt.confirmed`, `receipt.not_received` and dispute events exist. Marketplace already exposes `Received and OK`, `Not received` and `Open issue`. | Buyer may have to find Marketplace or another Trade Record surface. No obvious final conversation prompt. | No mutual completion evidence; unresolved problems remain invisible. | When release is recorded, show one buyer card in the conversation: primary `Received and OK`; secondary disclosure for `Not received` or `Report a problem`. | P0 UX |
| 8. Close and show truth | “Is this finished, and what does GSN know?” | Backend derives `MUTUALLY_CONFIRMED`, provider-reported, requester-reported, not-received, disputed, cancelled and in-progress outcomes. The private conversation now uses that derived evidence as the sole authority for final wording. | Physical proof with legacy/inconsistent records is pending. A raw `received` or `closed` status now warns that completion is not mutually confirmed instead of claiming success. | GSN could still confuse users if old records do not carry complete evidence or if a constrained phone fails to refresh the derived outcome. | Preserve the evidence-derived final card. Never restore a raw-status fallback for mutual completion; test old records, two phones and a low-end Android device. | P0 implemented; proof pending |
| 9. Trust result | “Did this create trustworthy evidence?” | Every protected-trade event logs a TrustEvent; derived outcome uses seller and buyer actor provenance. The private printable/shareable GSN document now uses that derived outcome, separates seller evidence from buyer evidence and states that it creates no TrustSlip, rating, score, endorsement or guarantee. | Physical print/share proof and legacy-record proof are still pending. An old or incomplete record must remain visibly unconfirmed rather than being upgraded by raw lifecycle status. | Misleading trust claims or an official-looking document that overstates completion. | Preserve the neutral GSN Transaction Outcome Record title for final states. Only MUTUALLY_CONFIRMED may say both sides recorded completion, and even then it remains evidence of participant statements rather than a GSN guarantee. | P0 implemented; proof pending |
| 9a. Settle deferred credit | "The goods arrived; has the later payment been settled?" | The existing direct-seller payment reference, buyer `payment.claimed` and seller `payment.received` events now continue after fulfilment. Backend derives settlement separately from fulfilment. | Physical two-phone proof is pending. | Unpaid credit can look finished, and a positive Shop share can appear before repayment. | After credit fulfilment: seller sends payment details, buyer records payment, seller acknowledges receipt. Keep fulfilment confirmed while showing `payment still due`, `payment reported`, or `settled`. | P0 implemented; proof pending |
| 10. Referral/share | "Can I help another person find this seller?" | After mutually confirmed fulfilment and seller-acknowledged payment settlement, the buyer receives an optional in-conversation `Share this Shop`, linked-product alternative and `Not now`, using the existing public links and phone share sheet/copy fallback. | Physical two-phone proof is still required; no recommendation or referral record exists. | Sharing could still be misunderstood as endorsement, or appear while deferred credit remains unpaid, if the gate is weakened. | Keep the current action buyer-only, post-receipt, financially settled and suppressed for problems. Do not add `Recommend this seller` without a separate explicit consent and withdrawal contract. | P1 implemented; proof pending |
| 11. Ordinary unlisted offer | “The seller can help me, but there is no listed product.” | After a seller response and buyer reply, the selected seller can issue one request-bound Trade Record using the canonical private response. Product and Shop remain optional, participant checks remain server-owned, and retries reuse the same source-response identity. | Physical two-phone proof is pending. | A stale or mismatched conversation could still confuse users if recovery proof fails. | Preserve the implemented request/participants/source-response binding and never invent a fake product or Shop. | P0 implemented; proof pending |
| 12. Interruption and sync | “What happens if my phone closes or the network fails?” | Conversation polls every four seconds while visible and refreshes on focus/visibility change. Demand Box source trades now use deterministic creation identity; every protected-trade transition reloads and locks saved state; exact event retries reuse the saved event. | Browser kill, slow-network replay, simultaneous requests against deployed PostgreSQL and two-phone behavior are not yet physically proven. No push guarantee should be claimed. | Duplicate action, stale stage, or users repeating payment/release. | Preserve server-owned deterministic creation, locked transition validation and exact retry reuse. Keep the interface step-free: disable while saving and treat uncertainty as “check status before repeating”. | P0 code-corrected; proof pending |

### Stage 7b mutual problem-resolution correction - branch only

A successful trade receives no extra step. Only after `Not received` or `Open issue` is recorded does the same private conversation show one collapsed `Resolve this problem` action.

Either buyer or seller may propose one short practical solution and choose whether acceptance should return the Trade Record to its saved pre-problem stage or end the trade. The proposer cannot decide their own proposal. Only the other buyer/seller may accept or reject it. Acceptance restores the saved stage or cancels the record; rejection leaves the problem open. This adds no new page, administrator ticket, long form, guarantee or parallel dispute engine. Physical two-phone, simultaneous-action and low-end Android proof remains pending.

### Stage 7a deferred-credit settlement correction - branch only

Seller release plus buyer receipt now records mutual fulfilment without erasing the unpaid balance. The backend exposes a separate settlement state: `PAYMENT_DUE`, `PAYMENT_REPORTED`, or `SETTLED`, plus a direct `is_financially_settled` flag.

The same private conversation continues after credit fulfilment. The seller sends the existing saved account details and shared payment code, the buyer records `I have paid`, and the seller records `Confirm payment received`. The GSN document shows fulfilment and settlement separately. The optional Shop/product share finish remains hidden until both mutual fulfilment and seller-acknowledged payment settlement exist. GSN still does not hold money, inspect bank accounts, independently verify transfer, or guarantee repayment.

### Stage 0 code correction - branch only

A reopened transaction now shows one compact identity before the chat trail: the item or service, the other participant, the Trade Record code when one exists, and one plain current-stage label derived from the saved Trade Record. Loading and uncertain states say that the saved stage is being checked rather than showing a guessed action.

This closes the missing first-glance identity in code. Notification delivery, stale-link entry and two-phone restoration still require physical proof; the card does not claim push delivery or create a second transaction state.

### Stage 1 code correction - branch only

The seller now receives one concise agreement summary first. Item or service, quantity or scope, final total, payment timing, fulfilment and terms are readable without opening a long form. Corrections stay behind one `Change details` or `Add missing details` disclosure, and `Send agreement` is the only primary action.

Seller account setup no longer competes with agreement preparation. It appears only after the accepted agreement reaches payment and the payment-reference action confirms that seller details are missing. This is a presentation correction only: buyer acceptance, server validation, Trade Record state and payment authority are unchanged. First-time-user and return-from-account-setup proof remain pending.

### Stage 11 code correction - branch only

The ordinary unlisted-offer bridge is implemented. A seller response plus buyer reply creates the bounded two-way private context; the selected seller can issue one request-bound Trade Record without a fake product or Shop, and the backend derives the participants from the canonical response. Reopened records match the saved `source_demand_response_id`, whose uniqueness prevents a second record for the same source response.

This is code-connected but not physically proven on two separate phones or a constrained Android device.

### Stage 12 code correction - branch only

The branch now reloads the saved Trade Record when the conversation opens, every four seconds while it remains visible, and whenever the browser regains focus or visibility. Transaction actions stay hidden while that state is loading or uncertain, and known saved state is preserved instead of being replaced by an empty result.

Immediate action locks reduce duplicate taps. Listed and unlisted Demand Box source trades now derive one deterministic source identity and unique Trade Record code, so a concurrent duplicate creation collides safely and returns the saved record. Seller payment details and agreement cards use stable retry identities. If the saved agreement exists but its current chat card is missing, the seller receives one `Send agreement card` recovery action rather than another record-creation path.

Protected-trade stage changes now also distinguish the canonical event from its explanatory conversation notice. If the event saves but the matching conversation message fails after retry, GSN keeps the saved event, queues only the missing notice in the same browser, and warns the person not to repeat the payment, release, receipt or other transaction action. Reopening the same conversation shows one `Update conversation` recovery action. That action reuses the original stable response identity and writes only the missing notice; it cannot submit another protected-trade event.

Every protected-trade event now reloads the row with a database lock before validating or changing state. A server-derived fingerprint makes an exact retry return the already-saved event, while a different stale action is checked against the winner's current state and rejected. This adds no page, form, button or user decision.

This is code-corrected, not physically proven. Browser-kill recovery, slow-network replay, two-phone synchronization, low-end Android behavior and physical simultaneous requests against deployed PostgreSQL still require recorded testing. The queued missing notice is local to the same browser for up to seven days and does not transfer to another device; the canonical Trade Record event does transfer because it is server-owned. No push-notification guarantee exists.

### Stage 9 code correction - branch only

The private GSN transaction document no longer turns raw received, closed or one-sided receipt state into a successful fulfilment record. In-progress agreement, payment acknowledgement and dispatch titles remain available, while every final-looking state uses the neutral GSN Transaction Outcome Record title.

The headed-paper copy now shows the evidence-derived outcome, seller release/completion evidence and buyer receipt/non-receipt evidence as separate facts. MUTUALLY_CONFIRMED is the only state that says both sides recorded completion. Provider-only completion, requester-only receipt, not-received, dispute, cancellation and legacy final statuses all retain their distinct boundaries.

The printed/shared record also states that participant evidence does not create a TrustSlip, rating, score, endorsement, delivery guarantee, payment guarantee or product warranty. This closes the code contradiction between the conversation outcome and the official-looking document; physical print/share and legacy-record proof remain pending.

## Root causes

### 1. State authority and action presentation are separated

The backend owns the correct lifecycle, and Marketplace already knows which action is valid for buyer or seller. The private conversation does not reuse that complete state/action mapping after dispatch.

### 2. Merchant Verification is a credit-risk check, not a universal fulfilment route

Merchant Verification is relevant when the seller may release before payment and does not know the buyer well enough. The seller can ask for a current TrustSlip and review bounded evidence, but still owns the decision and risk. Paid transactions should not leave the conversation for this check.

### 3. Product-linked assumptions exclude informal commerce

The current conversational Trade Record requires a request, matched product and matched Shop. That is safe for listed products but incomplete for real services and off-listing offers, which are common among the intended users.

### 4. Sharing exists, referral does not

GSN can share Shops, products and adverts. That is not the same as a buyer deliberately recommending a seller after a completed transaction. Combining those concepts would be dishonest.

## Target conversation model

Do not add another page. Add one reusable state-driven completion block inside `DemandResponsePanel`.

Working name: `CommerceNextActionCard`.

It should receive:

- current user role;
- current Trade Record and derived outcome;
- product/service fulfilment type;
- existing state transition handler;
- links only when a specialist operational step is unavoidable.

It should show:

1. current stage in one short line;
2. one plain-language explanation;
3. one primary action;
4. `Something went wrong` as a collapsed secondary path;
5. saved confirmation after success;
6. the next party’s expected action;
7. a final evidence-based completion state.

### Role-aware primary actions

| Saved state | Seller sees | Buyer sees |
|---|---|---|
| Awaiting acceptance | Waiting / amend and reissue | Accept agreement |
| Payment instructed | Waiting for buyer | I have paid |
| Payment claimed | Confirm payment received | Waiting for seller |
| Payment received | Released / work completed | Waiting for fulfilment |
| Deferred credit agreed | Check buyer if needed; accept or refuse the release-before-payment risk | Waiting for seller's credit decision |
| Credit risk accepted | Release goods / complete work | Waiting for fulfilment |
| Fulfilment evidence underway | Released / done | Waiting for seller |
| Released | Waiting for buyer | Received and OK |
| Mutually confirmed | Transaction finished | Transaction finished |
| Not received or disputed | Resolve recorded problem | Problem status and next responsible party |
| Resolution proposed | Waiting for the other person or accept/reject when eligible | Waiting for the other person or accept/reject when eligible |

The secondary path may expose `Request changes`, `Payment issue`, `Release paused`, `Not received` and `Open issue`, but these must not compete visually with the normal next action.

## Referral finish

The first safe referral implementation should be sharing, not automatic endorsement.

After `receipt.confirmed`, a mutually confirmed fulfilment outcome and seller-acknowledged payment settlement:

- primary optional action: `Share this Shop`;
- alternative when a product/service is present: `Share this product/service`;
- dismiss action: `Not now`;
- prefilled text may say the member found the Shop through GSN, but must not state that GSN guarantees or endorses the seller;
- no referral should be created from seller release, buyer receipt or unpaid deferred credit alone;
- no recommendation should be inferred from silence;
- disputes and `not_received` must suppress the positive referral prompt.

If GSN later introduces `Recommend this seller`, it needs a separate explicit record with buyer consent, visibility, withdrawal rules and abuse controls. It must not be treated as transaction evidence.

## Implementation order

The detailed implementation contract for the ordinary unlisted-offer gap is recorded in `docs/GSN_UNLISTED_GOODS_SERVICES_PROTECTED_HANDOFF_2026-12-01.md`.

### P0 — Make completion one conversation journey

1. Extract or share the existing protected-trade role/state action resolver.
2. Render release, receipt and problem actions in `DemandResponsePanel`.
3. Keep paid fulfilment in the exact conversation; use TrustSlip verification only for release-before-payment risk and return to the same Trade Record.
4. Show the derived final outcome in the conversation.
5. Continue deferred credit through payment details, buyer report and seller acknowledgement after fulfilment.
6. Preserve one primary action and collapse exceptions.
7. Resolve a recorded problem through one short proposal and one counterparty decision in the same conversation; never allow self-approval.

### P0 — Support unlisted goods and services safely (implemented; physical proof pending)

1. Define the minimum request-bound handoff: request, seller, buyer, community, item/service title, quantity or scope, amount/currency when known, and terms.
2. Verify that only the selected responding seller can issue it to the request owner.
3. Keep product and Shop optional for this path rather than fabricating identifiers.
4. Preserve the current stricter matched-product handoff for listed products.

### P1 - Add the optional referral finish (implemented; physical proof pending)

1. Reuse existing Shop/product sharing.
2. Trigger only after mutually confirmed fulfilment and seller-acknowledged payment settlement.
3. Record no endorsement; a future recommendation action still requires a separate explicit consent contract.

## Acceptance and recovery matrix

Each scenario must be completed on two separate signed-in phones. At least one full run must use an Itel-class or similarly constrained Android device.

| Scenario | Required proof |
|---|---|
| Listed product, immediate payment | Both phones reopen the same request; agreement, payment, release and receipt finish without searching another large page. |
| Listed product, deferred credit | Buyer can share one signed Merchant Verification desk in the private conversation; seller can review current evidence and record tracking there; release remains blocked until the seller accepts the risk; after receipt the same conversation says payment remains due, then supports seller details, buyer payment report and seller acknowledgement without false bank verification. |
| Unlisted service | Seller can issue a request-bound agreement without creating a fake Shop product; buyer can accept and both can finish. |
| Buyer requests amendment | Seller sees the requested change, reissues once, and the buyer returns to one current agreement. |
| Missing seller bank details | Seller fixes details and returns to the same conversation; buyer does not receive incomplete instructions. |
| Payment uncertainty | Buyer claim does not appear as bank-confirmed; seller can record payment issue without duplicating the trade. |
| Seller release | Seller sees one `Released / done` action after fulfilment and buyer sees the receipt action after refresh. |
| Not received | Buyer records `Not received`; positive referral is suppressed; both phones show the problem state. |
| Dispute | Issue stays attached to the same Trade Record; no success state is shown until evidence supports it. |
| Mutual problem resolution | Proposer cannot decide their own solution; the other participant can accept or reject; continuation returns both phones to the saved stage and cancellation ends the record. |
| Mutual fulfilment on credit | Seller release plus buyer receipt produces `MUTUALLY_CONFIRMED`, but both phones still show payment due until the seller acknowledges payment. |
| Deferred-credit settlement | After fulfilment, seller sends the existing shared payment code, buyer records payment, seller acknowledges receipt, and only then the record shows settled and permits the optional share finish. |
| Browser killed at every stage | Reopen restores the exact stage and one valid next action. |
| Network lost after tap | Reopen checks saved state before offering the same action again. |
| Double tap | One transition is recorded; duplicate or invalid transition is safely rejected and explained. |
| Wrong account or community | Access is denied without exposing the private trade. |
| Referral finish | Only a buyer with confirmed receipt sees the optional share prompt; disputed/not-received trades do not. |

## Done criteria

This gap is not closed merely because all event types exist.

It is closed only when:

- buyer and seller can identify the current stage without leaving the conversation;
- each role sees one valid next action;
- dispatch or service fulfilment returns to the exact conversation;
- release and receipt are recorded there;
- a recorded problem can be resolved mutually without opening another page or letting one person close it alone;
- the final state distinguishes mutual completion from one-sided reporting, closure and dispute;
- deferred-credit fulfilment remains distinct from payment settlement;
- an interrupted session resumes accurately;
- an unlisted service can use the protected path safely;
- referral remains optional, explicit and truthful;
- two-phone and low-end Android evidence is recorded.

## Unabated truth

**Current settlement correction:** agreement, payment, release, receipt, deferred-credit settlement and final outcome now stay in the private conversation. Fulfilment and settlement are separate: buyer receipt does not erase an unpaid credit balance, and the optional Shop share stays hidden until seller-acknowledged payment. This is code-connected but still requires two-phone and low-end Android proof.

**Current branch correction:** agreement, payment, release, receipt and final outcome now stay in the private conversation, with deterministic Demand Box trade creation, locked server-side transitions and exact retry reuse. The remaining weakness is physical proof: browser-kill recovery, slow-network replay, simultaneous deployed-PostgreSQL requests, two real phones and a low-end Android device still need recorded evidence. Until that proof exists, the journey is code-connected but not fully production-proven.

GSN already has most of the transaction engine. The biggest remaining weakness is not missing event names; it is that ordinary people are still expected to understand how several surfaces fit together after payment. Until release, receipt and the final outcome are made obvious in the same private conversation—and proven on two real phones—the sale journey is technically connected but not yet simple enough for the intended users.
