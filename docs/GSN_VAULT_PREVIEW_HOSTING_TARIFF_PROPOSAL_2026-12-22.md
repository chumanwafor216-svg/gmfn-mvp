# GSN Vault Preview Hosting Tariff Proposal

Protocol: `GSN-VH-01`
Date: 22 December 2026
Status: approval-ready proposal; not activated

## Decision

Use one global, cost-only Pipeline Credit tariff for `vault.preview_hosting`:

```text
pricing_mode: storage_byte_retention
region_code: global
credit_market: global
storage_rate_per_gib_day: 0.02101044 PC
storage_rate_schedule:
  - effective_date: 2026-12-22
    storage_rate_per_gib_day: 0.02101044 PC
  - effective_date: 2027-03-15
    storage_rate_per_gib_day: 0.02591355 PC
provider_operation_cost: 0.000205 PC per preview setup/verification
gsn_hosting_cost: 0.00 PC per preview
margin_percent: 0.00
minimum_credit_cost: 0.00
retention_days: 1, 7, 14, 30, 365 only
auto_renew_enabled: false
GSN_PAYMENT_OPERATIONS_ENABLED: 0
GSN_VAULT_PAYMENT_OPERATIONS_ENABLED: 0 until Vault approval
```

The `0.00 PC` GSN hosting term is deliberate. The current `gmfn-api` and
Postgres resources are shared fixed infrastructure, not a preview-dedicated
resource, and production does not yet provide a measured preview-volume
denominator for allocating that shared cost honestly. The proposal therefore
charges only attributable incremental R2 costs rather than inventing a margin
or a hidden platform minimum. Revisit this term after measured preview traffic
or if the preview lane receives dedicated capacity.

## Cost basis

- The approved regional conversion is `£1 = 50 PC`, from the founder-approved
  Pipeline Credit regional price-protection protocol.
- Cloudflare R2 Standard storage is documented at `$0.015 / GB-month` for
  existing pay-as-you-go subscriptions until 15 March 2027, with the announced
  `$0.0185 / GB-month` rate applying to new subscriptions from 1 January 2027
  and existing subscriptions from 15 March 2027. The account-specific
  subscription tier/start date still needs confirmation in Cloudflare Billing;
  R2 credentials do not expose billing status.
- The calculation uses the current existing-account rate, converts decimal GB
  to the code's GiB unit, uses the 18 December 2026 Bank of England spot rate
  of `£1 = $1.2777`, and divides the monthly rate by 30 days.
- The resulting pre-change storage rate is
  `0.015 × 1.073741824 × 0.7827 × 50 ÷ 30 = 0.02101044 PC/GiB-day`.
- The resulting post-change storage rate is
  `0.0185 × 1.073741824 × 0.7827 × 50 ÷ 30 = 0.02591355 PC/GiB-day`.
- The provider-operation term covers one Class A upload and two Class B
  verification operations. R2 egress is free. The resulting operation cost is
  `($4.50 + $0.36 + $0.36) / 1,000,000 × £0.7827 × 50 = 0.000205 PC`.
- The application rounds the final quote upward to `0.01 PC` precision. That
  is currency precision, not a previous retained-storage minimum or margin.

## Illustrative quotes

The sizes below use decimal MB (`10 MB = 10,000,000 bytes`) and the existing
account R2 rate above. Each cell is the final PC quote after upward rounding.

| Preview size | 1 day | 7 days | 14 days | 30 days | 365 days |
|---|---:|---:|---:|---:|---:|
| 10 MB | 0.01 PC | 0.01 PC | 0.01 PC | 0.01 PC | 0.08 PC |
| 25 MB | 0.01 PC | 0.01 PC | 0.01 PC | 0.02 PC | 0.18 PC |
| 50 MB | 0.01 PC | 0.01 PC | 0.02 PC | 0.03 PC | 0.36 PC |

When the announced `$0.0185 / GB-month` rate becomes applicable, the storage
term is versioned to `0.02591355 PC/GiB-day`; no margin or minimum is added.
The quote engine prices each day of a long retention period against this
schedule rather than charging the pre-change rate for all 365 days. For a quote
created on 22 December 2026 under the existing-subscription rule, the
rate-aware 365-day examples are 10 MB `0.09 PC`, 25 MB `0.22 PC`, and 50 MB
`0.43 PC`. The 1/7/14/30-day examples remain `0.01/0.01/0.01/0.01 PC` for
10 MB, `0.01/0.01/0.01/0.02 PC` for 25 MB, and `0.01/0.01/0.02/0.03 PC` for
50 MB. A new subscription that is already on the post-change rate must seed a
new service version with `0.02591355 PC/GiB-day` from its effective date.

## Provider-spend boundary

The creator's confirmed `vault.preview_hosting` service spend is the single PC
debit. The R2 upload permit is issued by the existing paid-upload helper only
after that service spend and does not call the generic
`storage.cloudflare_r2.presigned_upload` provider meter again. The preview
operation cost is already included in the creator's quote; requiring a second
provider account debit would violate the one-charge contract.

Vault uses the dedicated `GSN_VAULT_PAYMENT_OPERATIONS_ENABLED` gate,
disabled by default, so Vault approval does not require enabling unrelated
platform payment routes.

The full lesson remains a separate protected buyer-creator Pipeline Credit
trade. Public preview playback is free, and GSN takes zero sales commission.

## Production read-only findings

The Render production service `gmfn-api` was inspected on 22 December 2026
without changing it:

- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and
  `R2_BUCKET_NAME` are present.
- The `R2_BUCKET_NAME` has the expected bucket-name shape.
- The verified Cloudflare account ID supplied by the owner is
  `4106a0b6576ee7de471a33d5810627db`. The existing R2 access key and secret
  successfully authenticated against the existing bucket under that account.
- A disposable real-object test completed: upload, HEAD size, signed GET,
  byte/SHA-256 match, and cleanup all passed. This verifies R2 transport and
  credential ownership; it does not prove the subscription billing tier.
- `GSN_PAYMENT_OPERATIONS_ENABLED` remains `0`, and the Vault-only gate is also
  `0`; live payment operations remain fail-closed.
- The existing R2 provider account and provider-cost settings are absent.
- No `vault.preview_hosting` production tariff exists yet.

This means R2 is not wholly absent, but the current production configuration is
not operational: the deployed account identifier still needs correction, and
the provider-spend meter/tariff/payment switches are not activated. No
production charging was performed.

## Acceptance evidence

The isolated application tests cover validation boundaries, cost-only quote
reproducibility, the scheduled rate change, insufficient-credit top-up,
one-debit idempotency, failed upload refund, public playback, expiry
reconciliation, and manual renewal. The disposable R2 prefix test was deleted
after upload, signed playback, byte/SHA-256 verification, and cleanup. Physical
phone acceptance remains a release gate and has not been claimed.
