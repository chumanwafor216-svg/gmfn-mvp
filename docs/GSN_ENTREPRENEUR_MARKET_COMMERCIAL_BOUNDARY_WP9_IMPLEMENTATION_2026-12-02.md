# GSN Entrepreneur Market Commercial Boundary - WP9 Implementation

Date: 2026-12-02
Status: branch only; not deployed

## Decision

Approval gate G6 is not closed. The repository contains no approved Entrepreneur Market contract for ranking, sponsored placement, fees, commissions, beneficiary allocation, settlement authority, refunds, reversals, or disputes.

WP9 therefore must not activate revenue, invent an Entrepreneur Market Pipeline Credit service code, reuse the governed GSN house-campaign settlement engine as an operator commission engine, or write financial ledger records.

## Implemented bounded slice

The public Entrepreneur Market directory response now includes one reusable `commercial_boundary` object that states:

- directory search, result reading, and approved public-evidence-path reading are free;
- no purchasable Entrepreneur Market directory service exists;
- no Pipeline Credit service code or service order exists;
- no settlement authority, refund/reversal/dispute policy, operator/community/beneficiary allocation, commission, or sponsored placement is approved;
- the existing advertising-revenue scope remains governed GSN house campaigns only;
- the directory request has `financial_effect: none`.

This metadata is produced by `entrepreneur_market_commercial_policy.py`, not duplicated in the route.

## Existing rails reviewed but not extended

- Pipeline Credits already support versioned service definitions, quotes, spend orders, debits, acquisition backing, refunds, and a commercial lifecycle control.
- Paid Spotlight already connects a Pipeline Credit order to measured delivery, reconciliation, and service-credit remedies.
- Advertising revenue already contains settlement, beneficiary mandate, community earning, payout, reversal, and refund fields.
- Protected Trade remains the buyer/seller transaction record and does not become an Entrepreneur Market directory charge.

These systems are reusable after approval, but reuse is not approval. No new service code, quote path, spend path, settlement scope, payout entitlement, migration, or frontend action was added.

## Verification

Focused validation passed:

```text
41 passed
```

The suite covered the Entrepreneur Market foundation and public directory plus existing Pipeline Credit commerce, advertising revenue, and Protected Trade tests. A new side-effect test confirms a directory GET creates no Pipeline Credit quote, spend order, ledger entry, or advertising settlement.

## Remaining G6 decisions

Before financial implementation, the product owner and relevant legal/finance authority must approve:

1. which exact action is being purchased;
2. whether it is money-funded, Pipeline-Credit-funded, or free;
3. the service/order record and delivery evidence;
4. settlement authority and accounting boundary;
5. cancellation, underdelivery, refund, reversal, and dispute rules;
6. operator, community, and beneficiary allocation;
7. sponsored-placement labelling and ranking separation;
8. tax, payout, and reconciliation obligations.

Until then, the correct production behavior is free public reading with no commercial side effect.