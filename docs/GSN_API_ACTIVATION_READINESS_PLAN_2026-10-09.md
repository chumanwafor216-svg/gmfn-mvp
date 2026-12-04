# GSN API Activation Readiness Plan

Date: 2026-10-09
Status: local implementation/readiness note, not procurement approval
Owner: Global Support Network Ltd / Chukwuma Nwafor

## Plain Truth

GSN should not open every paid API at once.

The repo already has useful rails: payment/bank webhook parsing, expected-payment records, payment instructions, bank reconciliation, admin finance review, browser Web Push support, record-only identity verification, and a TrueLayer GB bank-verification adapter.

The missing piece is not imagination. The missing piece is controlled activation: which provider is configured, which mode is live, which workflow spends pipeline credits, and what must never be claimed before the provider proves it.

## Local Implementation Added

An admin-only backend readiness endpoint exists:

```text
GET /system/diagnostics/api-readiness
```

It reports provider readiness without exposing secrets. It does not activate providers.

It covers:

- GB bank account-holder verification through the existing TrueLayer adapter;
- payment/bank webhook reconciliation for generic, Stripe, Paystack, Flutterwave, and Monnify-style success payloads;
- checkout/payment initiation as planned but not wired;
- phone/SMS verification delivery as record-only/preview unless a real provider is later added;
- browser Web Push/VAPID readiness;
- Cloudflare R2 media/evidence storage readiness;
- community confirmation callback webhook readiness;
- transactional email readiness;
- OpenAI/AI summary readiness.

The Pipeline Credit ledger now also exists locally. It supports community/platform accounts, allocations, debits, provider/workflow keys, idempotency keys, expected-payment top-up references, and provider-spend gates.

Current wired spend gates:

- TrueLayer GB account-holder verification debits Pipeline Credits before the TrueLayer provider call.
- Community confirmation callback webhook delivery debits Pipeline Credits before the outbound webhook call.
- Cloudflare R2 presigned upload URL creation debits Pipeline Credits before issuing the upload URL, including community-admin scoped spend.

Current non-wired or not-live provider lanes:

- Phone/SMS readiness can detect Pipeline Credit meter config, but no SMS provider client is wired and no SMS is sent.
- Transactional email can detect provider env presence, but no confirmed delivery client is live through this readiness gate.
- OpenAI/AI can detect key presence, but no credit-metered AI route is live through this readiness gate.
- Checkout/payment initiation is still planned, not wired.

## Activation Order

Use this order unless a paying pilot creates a stronger reason:

1. Payment/bank webhook reconciliation
2. GB bank account-holder verification
3. Browser Web Push
4. Cloudflare R2 media/evidence storage
5. Phone/SMS verification
6. Checkout/payment initiation
7. Transactional email
8. AI summaries/reports

## Pipeline Credit Rule

Anything GSN initiates that creates real variable cost must be Pipeline Credit-metered before it becomes a normal user action. Inbound signed webhooks are different: they need signature verification, event validation, replay protection, and audit, but they are not provider spend just because GSN receives them.

Credit-metered categories:

- bank/account-holder verification;
- SMS/phone verification;
- external identity verification;
- payment checkout/processing fees;
- transactional email at scale;
- AI summaries/reports;
- heavy media/evidence storage;
- human data clean-up/support.

Do not bury these inside a cheap base subscription.

## Provider Notes Checked On 2026-10-09

- TrueLayer documentation describes account-holder verification and bank-account ownership/name checks. GSN already has a GB TrueLayer adapter, but live use still needs `GMFN_VERIFICATION_MODE=live`, `GMFN_BANK_PROVIDER_GB=truelayer`, and `TRUELAYER_ACCESS_TOKEN`.
- Stripe UK pricing still makes small card payments inefficient because per-transaction fees matter.
- Paystack official pricing/support pages show Nigeria transaction pricing and identity/account-verification style services vary by country.
- Twilio Verify pricing is per successful verification plus channel costs; failed attempts and abuse still need operational controls.

Official references:

- https://docs.truelayer.com/reference/get-account-holder-verification
- https://docs.truelayer.com/docs/connect-an-account
- https://stripe.com/gb/pricing
- https://paystack.com/pricing
- https://support.paystack.com/en/categories/509762
- https://www.twilio.com/en-us/verify/pricing

## What We Must Not Claim Yet

Do not claim:

- GSN is a bank;
- GSN holds customer funds;
- GSN approves credit;
- bank verification is live unless the readiness endpoint and provider sandbox/production checks prove it;
- checkout is live just because webhook parsing exists;
- inbound webhooks are provider spend requiring Pipeline Credit debit;
- SMS/WhatsApp automation is live because WhatsApp links exist or SMS mode is requested;
- SMS/phone ownership is provider-verified before an SMS/verification provider is wired and tested;
- AI is live because an API key exists;
- R2 media storage is live until a visible upload flow is migrated and uploads/retrievals are verified in production.

## Next Real Build Step

The ledger foundation is no longer the next step; it now exists locally.

Next implementation choices should be made one provider lane at a time:

1. Migrate one controlled media upload flow to the existing R2 presign/direct-upload helper and test it against real R2 CORS/bucket policy.
2. Wire one SMS/verification provider behind Pipeline Credits, then prove the route debits before provider delivery and never claims delivery without a provider receipt.
3. Add one checkout/payment initiation provider only after the product owner chooses the rail, then meter checkout/session creation and keep inbound webhook reconciliation separate.
4. Add transactional email only for one narrow workflow, such as receipts or verification notices, with Pipeline Credit debit before provider send.
5. Add AI summaries only behind one explicit workflow and one Pipeline Credit debit policy.

Keep existing record-only/manual flows alive until each paid provider lane is proven end to end.