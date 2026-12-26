# GSN Spotlight & Advertising Command Centre Contract

Status: review candidate only. Commercial controls remain disabled; this document does not approve pricing, revenue sharing, provider activation or deployment.

## Reused authority

- Paid delivery continues to use `paid_spotlight.day`, the existing Pipeline Credit quote/spend path, `SpotlightCommercialBooking`, measured capacity windows and the existing delivery/remedy reports.
- `PipelineCreditServiceVersion.terms_json` is the versioned source for Spotlight terms. A quote stores the selected service version and context snapshot, so later edits do not rewrite an older reservation or its market/currency provenance.
- The existing `PipelineCreditPricingPage` is extended; no parallel pricing page, ledger, booking engine or payment engine was added.

## Initial contract

- Organic discovery and permitted organic sharing remain free.
- A member rotation is priced per selected eligible community/date. The default is 1 PC and 30 scheduled opportunities per package; six selected community rotations therefore quote six packages, while membership alone costs nothing.
- An external repost uses the configured multiplier, default 2.00 times the equivalent member rotation, and still requires the existing commercial permission boundary for non-admin callers.
- Standard price, multiplier, package opportunities, timezone, dayparts, band prices, capacities, frequency windows, exposure limit, cost parameters and approval/effective-date fields are server-normalised and stored in a new service version.
- The initial qualifying-view cap is three per viewer per advert across communities/reposts. It is read from the quote's terms snapshot, not from a mutable global constant.
- A missing capacity window, unauthorised placement/community, expired campaign, invalid band, over-capacity request or exposure-limit breach fails closed before spending.

## Binding corrections

- Placement classification is derived on the server from active membership in the selected target community. A client price label cannot convert a member rotation into an external repost or bypass the corresponding permission boundary.
- `standard` is an explicit all-day package over all configured dayparts. `off_peak` and `peak` reserve only their matching configured windows; daypart intervals must be valid, non-overlapping and timezone-valid.
- The selected booking window must finish before the campaign, authorised placement and opportunity expiry. Configured daypart capacity is applied before reservation and is not replaced by a client-provided quantity.
- Serving suppresses an advert when the versioned daily cap, configured optional longer-window cap, or overall paid exposure limit is reached. A longer-window cap is not active unless an actual count is configured; the Command Centre presents that control as unavailable until then.
- Publication is immediate-only in this release. Explicit draft versions and future effective dates are rejected; an approved version can be activated immediately. Existing quote/booking snapshots retain their agreed price, terms, market and delivery obligation.

## Command Centre endpoints

- `POST /pipeline-credits/admin/spotlight-terms/preview` validates the proposed version and returns member/external quote previews without persistence.
- `PUT /pipeline-credits/admin/spotlight-terms` publishes a new version through the existing `set_service_price` path. It does not enable payment operations.
- `GET /pipeline-credits/admin/pricing-catalogue` returns the active terms and version history for the existing pricing page.

## Evidence and limits

- Focused backend coverage adds versioned standard/external pricing and confirms an old 1-PC quote remains 1 PC after a fresh standard price is changed to 5 PC; the new standard-band quote is 5 PC and the external equivalent is multiplier-priced.
- Pure terms validation and repository engineering preflight pass. The frontend TypeScript/Vite production build passes (`409` modules transformed).
- The SSD linked worktree cannot create the per-run SQLite test database, so the database-backed Spotlight suite could not execute locally; its failure is an environment permission error, not a passing result. PostgreSQL/CI remains required for final acceptance.
- No authenticated browser evidence or screenshots are claimed in this candidate because no browser runner was available in this session. The six-community, three-date, unavailable/expired, duplicate retry, fourth-impression suppression and mixed-market journeys remain CI/browser acceptance items, not proven by this implementation alone.
- Nigeria pricing, owner-share percentage, delivery/processing/support costs and actual provider/cash settlement remain unapproved or unknown unless explicitly configured. Blank cost fields are preserved as unknown, never treated as zero.
