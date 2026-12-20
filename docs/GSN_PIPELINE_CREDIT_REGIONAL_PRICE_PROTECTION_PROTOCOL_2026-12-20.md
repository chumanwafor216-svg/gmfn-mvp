# GSN Pipeline Credit Regional Price Protection Protocol

Status: founder-approved pricing decision; implementation is local and not deployed.

## Approved pricing decision

- The official starting GBP denomination is **£1 = 50 Pipeline Credits (PC)**.
- Regional affordability packs may charge between **10% and 100%** of the policy-derived base cash price for the same PC quantity.
- Example under the approved GBP policy: a 50 PC pack has a £1.00 base price and may be configured at £0.10 to £1.00 for a controlled affordability pilot.
- The rate is versioned and adjustable in Command Centre at `Pipeline Credit Pricing`.
- Existing acquisition instructions retain their immutable pack cash amount and credit quantity when a later rate version is created.

## Existing infrastructure reused

- `PipelineCreditPricingPolicy` stores versioned global currency rates.
- `PipelineCreditAcquisitionPackVersion` stores immutable pack versions, country codes, currency, cash amount, credit quantity and lifecycle.
- Customer-paid acquisition uses the existing expected-payment, bank-event reconciliation, idempotent application and `customer_service:user:<id>` allocation path.
- The Command Centre `PipelineCreditPricingPage` remains the single operator surface for the rate, service costs, lifecycle switch and acquisition packs.

## Current protection implemented

- Pilot and enforced acquisition packs require an active pricing policy for their currency.
- Live pack cash is rejected below 10% or above 100% of the policy-derived base cash value.
- The catalogue reports the base cash amount, 10% minimum, and current pack percentage where a matching policy exists.
- Paid Spotlight now requires an active GBP pricing policy rather than the retired hardcoded two-PC tariff.
- Every Pipeline Credit ledger entry now carries an immutable `credit_market` bucket. Customer acquisition uses the immutable acquisition-pack `profile_code` as that bucket, and refunds reverse only the same bucket.
- A service price now carries an operator-configured credit market in its versioned terms. Quotes store that server-selected market, report the matching bucket balance, and debits fail when the bucket does not contain enough credits.
- The Command Centre catalogue exposes the market-protection state, including disabled ordinary-user transfers, separate creator cash settlement, and original-pack-currency refund recording.
- No ordinary user-to-user Pipeline Credit transfer endpoint exists. Customer-paid acquisition also requires purchaser and beneficiary to be the same authenticated user.
- Creator settlement remains separate from Pipeline Credits: credits are not cash-out balance and do not directly create creator earnings.

## Important boundary

The account still has one total balance for compatibility, but the ledger now retains separate market buckets and all customer debits are checked against the requested service's operator-configured market. This is a server-side market contract, not a claim that IP, VPN or physical location can be reliably detected. A service is protected only when its operator-configured market is correct; changing a user's profile or location does not rewrite existing ledger provenance.

Regional packs must still be treated as a controlled pilot until the operator has configured every live service market, verified the real payment/reconciliation path, and independently tested the intended country/service mapping. The system does not use user location, IP address or VPN status as the authority for eligibility.

The existing Digital Appreciation ledger is separate and explicitly non-cashable; it is not a substitute for regional credit-origin accounting or creator payout controls.

## Release gates

Before production activation, verify:

1. The active GBP policy is intentionally set to 50 PC and reviewed by the owner.
2. Each live pack has an approved country profile, matching currency policy and documented affordability rationale.
3. Customer-paid settlement account and payment-operations configuration are present.
4. Bank reconciliation is tested with a real non-production payment reference.
5. Every live service price has an approved market bucket matching its intended service market.
6. Cross-market debit rejection, same-market spending, refund-bucket reversal, transfer denial and creator-settlement separation pass the release test matrix.
7. Regional-origin segregation and service-market eligibility are independently checked before subsidised credits are sold outside a controlled pilot.
