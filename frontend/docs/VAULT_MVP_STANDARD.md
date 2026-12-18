# Vault MVP Standard

Date: 2026-05-04; payment amendment approved 2026-11-12

## Product Definition

Vault is not a separate shop. Vault is a private paid layer under the owner's existing Shop Gallery shop.

The public shop remains normal. Vault adds paid private blocks that are hidden from public browsing and normal community browsing. A private Vault block is visible only through an owner-created private link.

## Controlled Candidate Reconciliation - 2026-12-17

The fixed two-slot rules below remain historical MVP and entitlement records. The approved controlled-capacity candidate is a scoped architectural enhancement, not production truth:

- One logical Vault container belongs to one merchant Shop.
- Five video positions are designed; only position one is released for the pilot and positions two through five remain server-locked.
- Each candidate video is limited to 600 seconds, with the separately validated source and processed-file ceilings enforced by the existing media path.
- Existing blocks, offers, links, orders, entitlements and customer rights remain preserved; no production migration or commercial activation has occurred.
- The controlled-capacity implementation is validated locally against the current migration chain; production deployment and physical owner/visitor acceptance remain release gates for the candidate under review.

The active controlled-pilot owner journey is: owner Plus → Upload → Preview → Publish. The Vault welcome surface supports an independent persisted written message and the existing protected `vault_welcome` voice attachment; both are separately replaceable/removable and remain distinct from the Shop welcome and Shop description. Visitors receive the written message only through an active Vault access view, while audio remains protected and on-demand.

The active pilot exposes one position through the existing Pipeline Credit pilot-waiver mechanism and keeps positions two through five server-locked, including a server-side rejection for pilot requests above position one. The legacy two-position payment and block wording below is retained for historical compatibility and entitlement interpretation only; it is not the active owner instruction. Pilot activation still requires an operator-configured `vault.slot` service version so the existing quote/entitlement path can create an auditable zero-charge pilot quote. No price is invented in the client and no customer credit is debited during the pilot.

## Historical MVP Rules (retained for compatibility)

- Maximum active paid Vault slots: 2.
- Pricing is vacant until a GSN operator creates an active version in Command Centre. No user screen owns or hardcodes the amount.
- No Vault bundle is active under the current pilot rule.
- New Vault activation consumes customer-service Pipeline Credits only.
- Bank/card/provider payment may acquire Pipeline Credits through a separately governed acquisition flow, but must not directly purchase Vault.
- Vault revenue belongs to the platform/GMFN/GSN account, not community money.
- Immutable service quote expiry: 15 minutes.
- Vault activation duration comes from the active `vault.slot` service-price version; the initial catalogue default is 30 days until the operator changes it.
- Private link expiry: 72 hours by default.
- Each active private block holds one private image/video offer.
- Each new private link should open one private block only.
- MVP link rule: one active link per block. Creating a new link for the same block revokes/replaces the previous active link.

## Historical Owner Flow (retained for compatibility)

1. Owner opens `/app/vault-control`.
2. The page shows the main shop hero and clearly labels the private layer as Vault.
3. Owner chooses 1-2 slots.
4. The page shows the active operator-configured preview and requests an immutable server quote.
5. The quote shows exact Pipeline Credit debit, current balance, resulting balance, service version, and expiry.
6. Owner explicitly agrees to that exact quote.
7. GSN checks the purpose-scoped customer balance and atomically debits credits, creates the completed Vault order, activates the selected available blocks, and grants the entitlement.
8. Insufficient balance leaves all delivery state unchanged.
9. Successful activation opens the Add Product editor for the first newly active block.
10. Owner adds one private image/video offer to each active block.
11. Owner creates a private link for the selected block.
12. Viewer opens only that block through the private link.

## Viewer Flow

- Valid link: show shop identity and only the private block tied to that link.
- Expired, revoked, inactive, or unavailable link: show a branded invalid-link page.
- The viewer must not see sibling Vault blocks, owner controls, payment data, or internal admin data.

## Historical MVP Implementation Truth and Compatibility

The implementation now has dedicated Vault domain tables for the MVP lane:

- `vault_orders` records the Vault payment/order instruction.
- `vault_blocks` records the five designed private block positions for one shop; positions two through five remain server-locked during the initial pilot.
- `vault_private_offers` mirrors the private product content attached to a block.
- `vault_access_logs` records Vault link open/status attempts.

The MVP keeps compatibility with older payment and product records:

- Historical bank-paid Vault reconciliation may still read `expected_payments.expected_type = vault_subscription`; the direct creation route is retired for new purchases.
- New Vault orders use `payment_method = pipeline_credit`, `currency = PC`, and a service-versioned pricing rule.
- Active payment rights still grant/extend `feature_entitlements.feature_code = vault_slot`.
- Private offer content is still saved as `marketplace_products.visibility_mode = vault_private`.
- New private links are saved in `vault_access_links` with both `product_id` and `block_id`.
- Legacy links without `product_id` or `block_id` remain legacy shop-scope links and should be replaced.

Do not expose these internal table names in user-facing copy.

## Implemented Backend Contract

- New Vault links must include `product_id` and `block_id` so the link opens one selected private offer/block.
- Legacy links without `product_id` or `block_id` are legacy shop-scope links and should not be used as the future product rule.
- Owner Vault Control must read backend `vault_blocks` status instead of relying on browser-only slot memory.
- Saving a private offer must send the selected `vault_slot_number` so the backend attaches it to the intended active block.
- New activation must use an immutable quote and idempotent spend order.
- Customer-service accounts must remain segregated from provider-operation accounts.
- Debit, Vault order, block activation, and entitlement grant must commit together or roll back together.
- Historical expected-payment reconciliation remains available only for existing records.

## Do Not Claim

- Do not claim Vault content cannot be saved. Say private controlled access.
- Do not claim card payment exists until a real processor exists.
- Do not claim every paid GSN module is migrated. Vault is the first connected customer Pipeline Credit delivery lane.
- Do not claim customer Pipeline Credit acquisition is connected merely because the service-spend balance exists.
- Do not claim old browser-local slot memory is the source of truth. Backend `vault_blocks.slot_number` is now the cross-device block position.
- Do not claim a legacy shop-scope Vault link is the final private-block link model.

## Contextual Integration Audit - 2026-12-17

- The protected visitor surface reuses Vault free reactions for a zero-cost `Like`, the existing Shop follower contract for authenticated `Follow shop`, the private-link `allow_reshare` policy for `Share access`, and the lesson-scoped Meeting Pack read path for scheduled teaching links.
- These controls do not expose private media, accept client-selected recipients, debit credits, or activate settlement. The current worktree is derived from `a64941c8ca3795f6cd98156f598ad2cf2bb1da22` and remains non-production.
- Comment and Ask Creator remain distinct: Comment is a shared discussion scoped to an active Vault lesson, while Ask Creator opens a private creator conversation. Live teaching reuses the existing Meeting Pack and accepts validated external HTTPS provider links; Vault visitors can see only sessions bound to their active lesson scope. Supplementary free and protected resources reuse the existing Vault resource and signed-delivery contracts; paid resource sales remain disabled.

## Contextual Integration Package - 2026-12-17

For this candidate, the preceding audit sentence records the pre-implementation state.
The scoped package now provides Comment and Ask Creator through protected Vault-token
context and the existing `MarketplaceRequest`/`MarketplaceRequestResponse` contract;
the owner is derived from the authoritative shop and rate limiting remains enabled.
Owner external-meeting organisation uses the existing Community Meeting Pack and
`TrustEvent` service with HTTPS provider links, existing membership and entitlement
checks, and no native streaming or provider synchronisation. Free and protected
supplementary resources use `vault_educational_resources`, the existing protected
R2/provider-spend path, bounded uploads and signed delivery. Paid resource sales remain
disabled. Live R2, Render, production migration, physical-phone acceptance and commercial
activation remain unverified and unapproved.

The final contextual discussion correction keeps the two customer actions distinct: `Comment`
is a shared learning discussion scoped to the active Vault block and access token, while `Ask
Creator` is a private creator conversation. Both reuse the existing Marketplace request and
response infrastructure; private messages are not included in the shared discussion read path.
The current local migration head is `20261217_vault_discussion_scope`, after the existing
welcome-message and contextual-resource revisions. This remains a non-production candidate
until exact-commit CI, live operator/R2 verification, and founder deployment approval pass.
