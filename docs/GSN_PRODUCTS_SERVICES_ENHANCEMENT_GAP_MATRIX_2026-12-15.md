# GSN Products & Services Enhancement Gap Matrix

## Audit boundary

- Governing source: `GSN_Products_Services_Enhancement_Protocol_v1.1.docx`, read in full.
- Document evidence: nine pages, eight explicit page breaks, and five embedded visual references inspected. Visual Concept C is treated as the accepted presentation direction; the written protocol controls production facts and behaviour.
- Repository baseline: `origin/main` at `ee79fce7bf552604a9b99607f29572b4b599dd1f`.
- Production baseline: the frontend release is bundled through the main-only deployment path; the current handoff still records physical phone acceptance as `Untested`.
- Workspace rule: the existing dirty root was not reset, cleaned, rebased, or used to infer production state.

## Requirement matrix

| Protocol requirement | Current evidence | Classification | Minimum compatible completion after the physical gate |
| --- | --- | --- | --- |
| Preserve the actual billboard, GSN identity, Connect and More actions | Public Shop keeps the existing signboard, identity projection, contact/share controls, and owner/public route separation in `frontend/src/pages/ShopGalleryPage.tsx`. | Implemented and deployed; physical clipping/spacing unverified | Validate at 360, 390, and 430 px; change only confirmed defects. |
| Keep Shop, Spotlight, and Vault separate | Shop Gallery, Spotlight presentation, and Vault controls are separate routes/components; Vault-only products are filtered from public Shop responses. | Implemented and deployed | Preserve this boundary during all changes. |
| Two-column mobile grid with six initial listings | `GALLERY_INITIAL_VISIBLE_PRODUCT_COUNT` is `6`; the Products & Services grid renders two columns in compact mode. | Implemented and deployed | Physical phone acceptance remains required. |
| Media-dominant, restrained product cards | Existing cards give media the dominant area, but retain strong neon outlines, a card-wide open interaction, and a symbol-only primary control. | Partially implemented | Reduce visual noise without changing route ownership; make the primary commercial action explicit on the card. |
| Accurate dynamic Show more count | `hiddenShelfEntryCount` is calculated from the loaded product list and the six-item threshold, but owner empty-space handling can add a non-listing entry to the count. | Partially implemented | Count only additional published listings; test 0, 6, 10, and 11 listing cases. |
| Buy now, Request service, and Request quote actions | Existing public flow exposes `Request to buy` for priced items and `Request quote` otherwise, after opening a card. There is no persisted product/service kind or Shop-level `Request service` action. | Partially implemented | Reuse protected purchase/request routes; connect action wording to confirmed listing semantics rather than inventing a new transaction engine. |
| Correct merchant-confirmed name, description, price, and currency | Marketplace product fields and public serialization already carry name, description, price, and currency; the frontend does not fabricate them. | Implemented and deployed; physical data review unverified | Validate real merchant records and preserve range/recurring-price meaning. |
| Existing protected purchase and agreement journeys | Public purchase intention, enquiry, protected conversation, Trade Record, payment and fulfilment safeguards already exist in the current commerce path. | Implemented and deployed; operational acceptance unverified | Regression-test exact action handoffs; do not add cart/payment/transaction infrastructure. |
| Automatic categories and filters from visible published listings | The approved commerce taxonomy and `MarketplaceProductCapability` mapping exist, and public discovery projects taxonomy labels. The public Shop response/cards do not expose a dynamic category/filter row. | Partially implemented | Reuse published taxonomy labels and owner/admin mapping status; hide empty/Vault-only categories and recalculate on publication/withdrawal/change. |
| Merchant confirmation/correction of categories | Shop capability management supports owner-declared capability descriptions, taxonomy mapping, role, availability, and coverage. Product-level classification is not surfaced in the existing Shop listing editor. | Partially implemented | Extend the existing editor/taxonomy contract only if the physical acceptance gate and dependency review permit it. |
| Product versus service semantics | Taxonomy concepts have `product`, `service`, and `hybrid` kinds, and capability roles include service roles. `MarketplaceProduct` itself has no confirmed listing-kind field and public Shop does not project one. | Partially implemented | Derive only from confirmed taxonomy mapping or add the smallest backward-compatible field; do not infer a verified fact from title text alone. |
| Serious media quality enhancement | Existing upload preparation normalizes orientation, bounded dimensions, compression, and mild tonal/colour/sharpness corrections in `marketplace_media_quality_service.py`; the frontend prepares large media and generates video covers. | Partially implemented | Add merchant-visible comparison, approval, revert, original retention, and linked derivative publication using the existing upload/update path. |
| Original media preservation and derivative approval | Product records currently retain one image URL and one video URL. No merchant-approved original/derivative state or revert contract was found. | Missing | Requires a scoped data/API contract review before implementation; original transaction-inspection media must remain outside this lane. |
| Product feature advertising | Existing detail views, voice notes, media playback, Shop Diary and Spotlight source data exist. Feature/specification/use-case presentation is not a structured merchant-confirmed product-card contract. | Partially implemented | Surface only confirmed listing fields/capabilities; never fabricate credentials, stock, reviews, discounts, guarantees, or outcomes. |
| Responsive performance on low-cost phones | Frontend preparation, bounded media limits, muted video-first playback, explicit sound controls, and compact layouts exist. Product images are not consistently lazy-loaded and physical low-bandwidth cost is not evidenced. | Partially implemented; outcome unverified | Add only measured, compatible loading improvements and run phone/low-bandwidth checks. |
| Occupation capture for every member | Existing profile/community/taxonomy-related infrastructure is present, but the protocol’s complete multi-select occupation capture contract is not part of the Shop implementation audit. | Separately tracked / not part of this release | Keep Command Center occupational analytics separate as required; do not duplicate classification infrastructure. |
| Command Center occupational analytics | Existing admin/analytics work is separate from Shop Gallery and explicitly excluded by the protocol. | Separately tracked | No change in this programme. |
| Authentic Recorded Product Inspection evidence | Recorded inspection has separate evidence/media models and role tests; the public promotional media path does not replace it. | Implemented boundary | Preserve strict separation and test that derivatives cannot be used as inspection evidence. |
| Private/Vault data isolation | Public Shop queries restrict to active community-visible products; Vault-private items are excluded from public projection and repost paths. | Implemented and deployed; security regression still required after changes | Keep fail-closed filters and add no public count/filter path for Vault records. |
| External social publication and paid-provider boundary | External publication remains disabled by existing controls; no new paid enhancement provider is configured. | Safeguard preserved | Keep disabled; use deterministic existing processing unless separately approved. |
| Physical acceptance and outcome assurance | The handoff explicitly records physical acceptance as `Untested`; no independent merchant baseline/revised comparison or commercial outcome evidence exists for this protocol. | Blocking prerequisite | Founder must complete the existing two-device acceptance priority before implementation is promoted or called complete. |

## Reconciled execution decision

The audit does not justify a cosmetic-only release. The mandatory media workflow is absent at the approval/revert/original-retention boundary, and product/service classification is not yet a public-Shop contract. These are material data and commercial-integrity changes, not safe visual polish.

No implementation, migration, commit, push, deployment, provider activation, public-discovery activation, retention activation, or external publication was performed for this protocol. The only changes from this audit are this matrix and its handoff record.

The next executable batch, after the existing physical acceptance priority is satisfied, is deliberately bounded to:

1. public Shop projection of confirmed taxonomy categories and listing semantics;
2. accurate published-listing filters and remaining-listing counts;
3. explicit protected commercial action labels;
4. merchant preview/approve/revert with original and linked promotional derivative retention, reusing existing media upload and product update services;
5. focused mobile, permission, authenticity, protected-commerce, Vault-isolation, and low-bandwidth verification;
6. Mentor and GSN Capabilities reconciliation before any release promotion.

No new payment, inventory, identity, Spotlight, Vault, social-publication, or media-provider engine is justified by this audit.
