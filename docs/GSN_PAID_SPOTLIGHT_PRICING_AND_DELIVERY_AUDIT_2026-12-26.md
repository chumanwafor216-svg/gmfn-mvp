# Paid Spotlight pricing and delivery audit

Date: 26 December 2026  
Candidate: `cf21c7100f8be5fae0fad438883f0855deba4114`  
Scope: read-only commercial audit plus the narrow reconciliation and placement correction in this candidate. All production commercial and payment switches remain disabled.

## Executive finding

The approved 20 December Pipeline Credit policy is the versioned policy surface. The approved GBP denomination is 50 Pipeline Credits per GBP in `PipelineCreditPricingPolicy`; the retired hard-coded two-credit validator is removed. This correction does not create or infer a Nigerian tariff. A purchased lot remains authoritative for its own cash amount, currency, credit quantity, market profile and funding class.

The existing Paid Spotlight service is not a 50-day placement. One `paid_spotlight.day` unit costs one Pipeline Credit and reserves 30 scheduled opportunities on one named local service date: 10 morning, 10 afternoon and 10 evening. Repeated dates use separate existing quote/spend calls with distinct booking and idempotency keys. There is no multi-date package or new advertising engine in this candidate.

The most important economic truth is that the cash value of one spent credit is lot-dependent. A 16-PC/£8 lot backs one credit with £0.50; a 50-PC/£1 lot backs one credit with £0.02. Reports now show the individual acquisition lots rather than presenting a fixed `GBP 0.50` conversion.

## Existing contract versus intended contract

| Area | Existing implementation found | Intended / corrected contract | Remaining gap | Evidence / source |
|---|---|---|---|---|
| GBP acquisition price | Versioned policy exists; old Paid Spotlight validation required exactly 2.0000 PC/GBP. | Require an active versioned GBP policy; use the approved 20 December policy and immutable lot values. | Operator must still confirm the active production policy version before activation. | `gmfn_backend/app/services/spotlight_commercial_service.py`; `docs/GSN_PIPELINE_CREDIT_REGIONAL_PRICE_PROTECTION_PROTOCOL_2026-12-20.md` |
| Nigeria | Country-aware acquisition settlement exists, but no Nigerian tariff is assumed by this correction. | Do not display or calculate NGN credit value without an approved NGN pack and active NGN policy. | A real approved NGN pricing pack/policy remains an external commercial decision. | `gmfn_backend/app/services/pipeline_credit_acquisition_service.py`; `gmfn_backend/app/services/pipeline_credit_pricing_service.py` |
| Unit purchased | One `paid_spotlight.day` quote debits one PC and records 30 opportunities. | Describe one unit as one local-date service booking, not 50 days. | No approved multi-date product exists. | `gmfn_backend/app/services/spotlight_commercial_service.py`; `gmfn_backend/app/services/pipeline_credit_commerce_service.py` |
| Delivery | Measured capacity windows are required per community, region, timezone, date and daypart. | Reserve only measured available capacity; unavailable dates fail before a booking is created or charged. | Capacity evidence is synthetic in this gate and needs operational measurement before launch. | `SpotlightCommercialCapacityWindow`, `record_capacity_evidence`, focused sandbox test |
| Placement and community | Booking stores campaign/community/date; delivery binds a presentation lease to a commercial booking. | Selected placement must belong to the campaign and selected eligible community, be serving and unexpired. | Multiple eligible placements require the client to send an explicit placement ID; the compatibility fallback only auto-resolves one match. | `gmfn_backend/app/services/spotlight_commercial_service.py` |
| Repeated dates | Existing system supports independent bookings keyed by booking/idempotency keys. | Book date 1, date 2 and date 3 as separate existing transactions; never reuse a key for a changed date. | A user-facing multi-date convenience flow is not implemented and should not be invented here. | `SpotlightCommercialBooking.booking_key`; `PipelineCreditServiceQuote.idempotency_key`; new focused test |
| Cash backing | Acquisition applications already link a spend order and booking to an acquisition order. | Accept a customer-paid lot when the service booking is merchant-paid, while preserving source funding, market and currency. Reject mixed market/currency backing. | Provider settlement and cash disbursement remain disabled. | `gmfn_backend/app/services/pipeline_credit_acquisition_service.py`; `gmfn_backend/app/services/advertising_revenue_service.py` |
| Refund/remedy | Service-credit remedies and acquisition credit reversals exist separately from cash. | Reverse the original market/lot credit and record cash as not disbursed until authoritative bank evidence exists. | No verified cash-refund rail or refund SLA is established. | Existing acquisition refund and Spotlight remedy services |
| Measurement | Opportunity supply/missed records, presentation attribution and qualifying exposure events exist. | Report eligible supply, actual supply, visible presentations, qualifying impressions and privacy-safe unique viewers. | Enquiries and evidenced purchases remain separate downstream records; no automatic sale attribution exists. | `booking_report`; `SpotlightExposureEvent`; marketplace enquiry and protected evidence records |

## Sandbox contract exercised

The focused SQLite sandbox used the existing services and synthetic bank evidence only:

1. An active versioned GBP policy was changed to 50.0000 PC/GBP for the test; no production tariff was changed.
2. One available local date booked successfully with the existing quote/spend path.
3. A second date with no calibrated capacity produced `spotlight_capacity_unavailable`; no booking row was created and no credit was charged.
4. A third campaign with an expiry in the past produced `spotlight_campaign_expired`; no booking row was created.
5. A separate customer-paid verified Profile lot of £1.00 for 50 PC funded a merchant booking for 1 PC. The report preserved `customer_paid`, `gb-slice3`, `GBP`, 1.00 PC and £0.02 as the source lot evidence.

This proves processing of synthetic bank-confirmed evidence. It does not prove a real bank/provider feed, real community reach, or willingness to pay.

## Economics sensitivity: proposed £0.02 daily price

The figures below are sensitivity calculations, not approved commission rates. They exclude any cost that has not been measured.

| Owner share | Gross price per slot-day | Owner share | Company amount before costs | Slot-days for £100m gross external revenue | Slot-days for £100m company amount before costs |
|---:|---:|---:|---:|---:|---:|
| 0% | £0.020 | £0.000 | £0.020 | 5,000,000,000 | 5,000,000,000 |
| 5% | £0.020 | £0.001 | £0.019 | 5,000,000,000 | 5,263,157,895 |
| 50% | £0.020 | £0.010 | £0.010 | 5,000,000,000 | 10,000,000,000 |

Company contribution is `gross price - owner share - processing fee - delivery cost - applicable tax - refunds/chargebacks - support/moderation cost`. Processing and delivery are deliberately not set to zero in the settlement record: the current status is `pending_policy`. Required measurements include bank/payment processing, reconciliation operations, serving/capacity operations, storage/CDN where applicable, moderation, customer support, failed-delivery remedies, refunds/chargebacks and applicable tax. Until those are measured, contribution and break-even are unknown.

The scale calculation is a warning, not a forecast. At £0.02, five billion fulfilled slot-days are required for £100m gross revenue. If `£100m` means company retained amount after a 50% owner share, ten billion slot-days are required before costs. Neither figure is evidence of demand, audience, conversion or profit.

## Measurement boundary

- Eligible audience is represented by the campaign/community and placement eligibility plus measured capacity; it is not an impression.
- Delivery is represented by scheduled, supplied, available and missed opportunity records.
- Qualifying impressions are explicit exposure events, not every render or page open.
- Recognised unique viewers are privacy-suppressed below the configured threshold.
- Enquiries remain enquiry records; an enquiry is not a sale.
- Evidence-backed purchases remain protected transaction/evidence records; a view, click, enquiry or contact is not a purchase.
- Settlement and community earning records can support revenue sharing only after confirmed cash, authorised delivery and unresolved-obligation checks. Payout still requires authoritative disbursement evidence.

## Release boundary

Commercial switches remain off. No tariff activation, provider activation, real advertising spend, live transfer, deployment or new payout mechanism was performed. The candidate is suitable for founder review of the corrected sandbox contract, but not for a commercial promise or production financial operation until pricing ownership, measured costs, provider settlement, refund/disbursement controls and independent demand evidence are approved.
