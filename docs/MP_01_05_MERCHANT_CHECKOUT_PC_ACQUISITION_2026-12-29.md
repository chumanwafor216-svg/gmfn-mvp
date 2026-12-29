# Protocol 111 — MP-01–05 Merchant Checkout and Pipeline Credit Acquisition

Status: candidate-only. The changes are not committed, pushed, deployed,
activated, or connected to live charging.

## Reuse assessment

- Protected Trade Record and protected Trade Event remain the order source of
  truth.
- Existing private conversation participants remain the conversation binding.
- Existing seller-direct bank-transfer instructions remain the bank-transfer
  alternative and do not confirm payment.
- Existing Pipeline Credit acquisition orders, regional accounts and ledgers
  remain the PC accounting source of truth.
- The existing GSN Stripe adapter remains unchanged for GSN-owned Pipeline
  Credit collection. Merchant checkout uses a separate connected-account
  contract and does not redirect merchant sales into the GSN PC account.

## Implemented MP-01–04 contract

- `merchant_stripe_accounts` stores merchant-specific connected-account
  readiness and capability state.
- `protected_trade_payment_attempts` binds a payment attempt to the exact
  Trade Record, buyer, seller, merchant account, order fingerprint, amount and
  currency.
- Shop and conversation checkout resolve the product, shop owner, seller,
  quantity, amount and currency server-side.
- Repeating an idempotency key reuses the exact order and attempt. Failed or
  cancelled Stripe attempts may retry without creating a second Trade Record.
- Stripe sessions are created on the bound seller connected account with an
  idempotency key and exact order metadata.
- Signed webhook confirmation checks the connected account, session, order,
  seller, buyer, amount and currency. A browser return never marks payment
  successful.
- A verified payment changes only the payment state. Delivery, receipt,
  release and settlement remain separate lifecycle decisions.
- Bank transfer remains instruction-pending until the existing authorised
  seller-side confirmation path is used.

## MP-05 contract

- The approved UK catalogue is exposed as `£1 = 50 PC` and `£10 = 500 PC`.
- Bank transfer is available for both catalogue packs; Stripe is reported as
  eligible only from `£10`.
- The customer acquisition endpoint accepts the selected payment method. Bank
  transfer continues to use the existing expected-payment and reconciliation
  path. Stripe is feature-flagged and creates a separate provider-attempt
  record only for eligible purchases.
- A signed Stripe webhook checks the GSN merchant account, exact acquisition
  order, buyer/beneficiary, amount, currency and credit quantity before using
  the existing regional Pipeline Credit allocation ledger. Duplicate webhook
  delivery is a no-op; mismatched provider amounts are rejected.
- Stripe remains disabled by default and was exercised only with a synthetic
  adapter in the isolated test suite. No real provider payment was made.
- Merchant sales, community funds and GSN-owned PC receipts remain separate.

## Evidence

- Eight focused merchant/PC-checkout tests pass, including exact-seller
  binding, same-key replay, failed retry, conversation binding, bank-transfer
  pending state, UK catalogue policy, exact-once PC allocation and provider
  amount rejection.
- Migration-head plus merchant/PC-checkout tests pass: `12 passed`.
- Repository engineering preflight passes.
- Migration `20261229_merchant_checkout` follows
  `20261228_public_product_video_lineage`.
- AVS product-design changes and prior evidence remain in the same candidate;
  no AVS originals or protected video evidence were changed.

## Explicit non-claims

No live Stripe onboarding, real merchant charge, bank reconciliation, live PC
award, delivery, settlement, production activation or deployment has been
performed. Sandbox tests use synthetic adapters and do not prove provider
authorization or physical merchant readiness. The Stripe PC route remains
disabled unless the approved payment-operation and PC-Stripe feature flags are
enabled in a controlled environment.
