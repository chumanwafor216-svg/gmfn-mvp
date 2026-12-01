# GSN End-to-End Journey Simplicity Trace — 2026-12-01

## Purpose

This trace follows the customer-discovery workshop rule: one buyer, one seller, one real offer, and no facilitator instruction until the participant asks for help.

The goal is not to prove that GSN has many screens. The goal is to prove that an ordinary person can start from a real need or offer, understand the next action, continue on the same record after interruption, and reach a truthful outcome without creating a second transaction.

## Simplicity standard

For the primary commerce journey:

1. The person chooses one clear action.
2. GSN carries the product, seller, community and source forward automatically.
3. The next screen opens the exact private conversation, not a general dashboard or queue.
4. Agreement, payment evidence and delivery evidence stay attached to one Demand Box request and one Trade Record.
5. A retry reopens the saved transaction instead of silently creating another one.
6. External WhatsApp contact remains an explicit alternative. It is not a silent fallback when an authenticated GSN action fails.

## Canonical commerce spine confirmed in code

The current system has a real connected spine:

`Offer or need -> protected Demand Box request -> exact private conversation -> seller-issued Trade Record -> buyer decision -> seller payment instructions and shared code -> buyer payment claim -> seller payment acknowledgement -> dispatch/release evidence -> buyer receipt outcome`

Confirmed authorities:

- `gmfn_backend/app/api/routes/marketplace_requests.py` creates product enquiries and purchase intentions, retains product/shop/community/source context, deduplicates active requests, creates the private seller thread and creates the seller-facing notification.
- `frontend/src/components/DemandResponsePanel.tsx` handles the private conversation, Trade Record agreement, direct seller payment details, buyer “I have paid”, seller acknowledgement and the handoff to dispatch tracking.
- `gmfn_backend/app/services/protected_trade_service.py` governs agreement, payment, release, receipt, dispute and close events. It explicitly records evidence; it is not escrow, automatic bank confirmation or a delivery guarantee.
- `frontend/src/pages/MarketplacePage.tsx` exposes the later release, receipt, dispute and closure decisions.

## Five priority starting points

### 1. Spotlight -> purchase

**Confirmed path**

- Spotlight resolves the exact product, Shop, seller, campaign and broadcast placement.
- An unauthenticated buyer is now sent to sign-in with the exact Spotlight page retained as `next`.
- “Ask seller” creates a protected product enquiry and opens the exact Demand Box conversation.
- “Request to buy” or “Request quote” creates a source-attributed purchase intention and opens the exact conversation.
- Authenticated GSN failure stays visible as an in-app failure. GSN no longer silently diverts that action to WhatsApp.
- WhatsApp remains a separate, deliberate option.

**Remaining workshop proof needed**

- Use two real phones to confirm the seller receives one notification and that it opens the exact conversation on the deployed build.
- Confirm a broken connection after tapping the action reopens the existing request rather than encouraging a second action.

### 2. Shop -> Products & Services -> purchase

**Confirmed path**

- The selected product, Shop, community, quantity, fulfilment choice and client request identity are retained.
- If sign-in is required, the buyer returns to the exact product and the saved purchase draft.
- Confirmation creates or reuses one purchase intention and opens its exact private conversation.
- The seller receives product context and does not need to ask which item the buyer means.
- The source Shop path is retained for “Back to source”.

**Remaining workshop proof needed**

- Run the same item twice and confirm the second run reuses the active request only when that is intended.
- Confirm the participant understands that the purchase request is not payment or confirmed availability.

### 3. Vault -> private purchase

**Confirmed path**

- The Vault page retains the exact private product, Shop, block and access token.
- Sign-in returns the buyer to the same private link.
- The server revalidates that the link is active and that the product still matches the link.
- The short-lived purchase token is bound to the signed-in buyer. A token belonging to another member is rejected.
- Expired, revoked, exhausted or mismatched access receives a truthful failure rather than opening another product.
- A successful request opens the exact private Demand Box conversation.

**Remaining workshop proof needed**

- Test forwarded link, expired link, revoked link, view-limit exhaustion and wrong signed-in account on separate phones.
- Confirm the failure language tells the person to request a fresh link without exposing the private item.

### 4. Community -> Marketplace -> purchase

**Confirmed path**

- Community context is retained through Marketplace and product routes.
- Vault-private Shops are excluded from ordinary public Marketplace discovery.
- A visible product purchase uses the same canonical purchase-intention endpoint and protected conversation.
- Product, Shop, seller and product community are validated together on the server.

**Remaining workshop proof needed**

- Confirm the community identity remains understandable on small phones during browsing.
- Confirm return navigation does not send the buyer to a different community after sign-in or interruption.

### 5. Demand Box -> offer -> purchase

**Confirmed path**

- A member posts one need.
- Server-driven supply matching can show relevant Shop products.
- “Request to buy” or “Request quote” retains the original demand and opens the matched seller in the same request.
- The private conversation can progress into the same Trade Record, payment and dispatch spine.
- Retry identity and saved terms are preserved for matched-product purchase actions.

**Remaining workshop proof needed**

- Confirm both phones see replies while the conversation is open and can return after leaving the page.
- Confirm a seller response that is not attached to a product can still progress into a clear agreement without facilitator explanation.

## Shared handoff correction implemented in this change

Before this correction, Shop, Spotlight and Vault successfully navigated to a `demand_id`, but the phone still rendered the general Demand Box front door, queue filters, unrelated requests and past requests around the selected transaction. The system had carried the right record, but the presentation made the user feel they had started again.

Now, `focus=conversation` creates a focused continuation surface:

- general Demand Box front door hidden;
- queue filters hidden;
- unrelated open requests hidden;
- past requests hidden;
- exact saved request rendered and opened;
- short instruction shown: agree price, payment and delivery in this conversation;
- source return retained;
- truthful recovery link shown if the request cannot be reopened.

This is a shared correction. It improves Shop, Spotlight and Vault because all three use the same focused Demand Box contract.

## Follow every sale to the finish

Detailed stage, recovery and referral analysis now lives in `docs/GSN_COMMERCE_COMPLETION_AND_REFERRAL_GAP_MAP_2026-12-01.md`.

Correction after deeper inspection: agreement, payment instructions, buyer payment claim and seller payment acknowledgement are already implemented inside the product-linked private conversation. Protected release, receipt, not-received, dispute and close events also exist. The material presentation gap begins after payment/dispatch, where the valid completion actions are split across Merchant Verification and Marketplace instead of remaining one obvious continuation in the conversation. A separate coverage gap affects ordinary Demand Box offers that have no matched product and Shop.

| Stage | Confirmed current behavior | Unabated truth / remaining gap |
|---|---|---|
| Interest | Product enquiry, quote request and purchase request are recorded against the exact product and seller. | The participant still must understand that this is intention, not a completed order. Pilot wording must be observed, not assumed. |
| Notification and reply | Protected request and private seller thread exist. Seller notification is tied to the request. | Live two-phone notification delivery and open-conversation refresh still require workshop proof. |
| Agreement | Seller issues a prepared Trade Record; buyer accepts or requests changes. Quantity, amount and terms remain visible. | The seller-side preparation still contains more detail than a first-time user may expect. Observe where they stop. |
| Payment | Seller sends saved account details with a shared code; buyer records payment sent; seller acknowledges receipt. | GSN does not hold money and cannot independently confirm the bank transfer. The workshop must separately record actual money movement. |
| Goods/service | Dispatch unlocks after seller acknowledgement or agreed deferred credit and links to Merchant Verification. | The dispatch handoff leaves the conversation for another operational surface. This is connected by record, but not yet proven simple on two phones. |
| Completion | Release, buyer receipt/not-received, dispute and trade-close events exist in the protected Trade Record workflow. | Completion is not yet presented as one obvious final action inside the private Demand Box conversation. Users may need Marketplace/merchant tools to finish. This is a material simplicity gap. |
| Referral | Shop, product and advert sharing routes exist. | There is no confirmed single post-completion “Recommend this seller” journey tied to the completed Trade Record. Today the actual outcome may only be sharing a Shop/product link. Do not claim more until implemented and tested. |

## Interruption and recovery

**Confirmed safeguards**

- Purchase intentions use a client request identity and active-request reuse checks.
- Existing purchase terms are reopened rather than silently overwritten.
- Conversation and Trade Record operations carry explicit retry/reopen guidance.
- Vault purchase choices remain locally saved while access is revalidated.

**Risks still requiring practical test**

- Missed notification on low-quality phones.
- Browser killed during an in-flight request.
- Double tap before the first response returns.
- Buyer and seller seeing different trade stages until refresh.
- Dispatch started but buyer unable to locate the receipt decision.

## Prioritised gap list

1. **P0 — Live two-phone proof:** run Spotlight, Shop and Demand Box to payment acknowledgement and release using the same product.
2. **P0 — Completion inside the conversation:** expose the next valid release/receipt action without making either party search another large page.
3. **P0 — Interruption recovery:** verify one saved request survives refresh, lost network and duplicate taps.
4. **P1 — Referral finish:** after buyer receipt, offer one truthful share/recommend action that opens the exact Shop or product.
5. **P1 — Seller notification proof:** verify notification arrival, action URL and deduplication on deployed Android phones.
6. **P1 — Low-quality phone performance:** time first useful paint, tap response and return-to-conversation on an Itel-class device.

## Workshop recording template

For every run record:

- starting point and exact product;
- participant phone/device;
- unauthenticated or signed-in start;
- taps to first request;
- time to first request;
- whether the seller received one correct notification;
- whether both parties opened the same private conversation;
- first hesitation in the participant’s own words;
- whether Mentor help was needed;
- whether the original request survived interruption;
- final truthful outcome: independent, Mentor-assisted, human-assisted or blocked;
- screen or record that proves the outcome.

## Acceptance statement

This change does **not** declare the full end-to-end sale complete. It removes one high-impact shared navigation break and establishes a testable map. Payment, dispatch and outcome records exist; two-phone simplicity, one-screen completion and referral remain to be proven or improved.