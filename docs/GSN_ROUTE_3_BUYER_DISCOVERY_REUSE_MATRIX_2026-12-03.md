# GSN Route 3 — Buyer-Led Public Discovery Reuse Matrix

**Date:** 2026-12-03
**Status:** Local simulation and architecture decision record
**Production status:** No WhatsApp integration, external provider, migration, production data change, deployment, or payment activation

## Decision

GSN keeps three distinct customer-acquisition routes:

1. **Community-led discovery** — a person finds a seller through a real GSN community relationship.
2. **Seller-led distribution** — a seller shares a public Shop, product, Spotlight, or other permitted GSN link through WhatsApp, Facebook, Instagram, TikTok, email, or another channel.
3. **GSN-led public discovery** — a stranger describes a need through a public web entrance or a future inbound channel adapter, finds genuine published supply, and enters GSN only when a protected conversation is needed.

Route 3 is the missing entrance, not a second marketplace. GSN remains the system of record for the selected seller conversation, identity, protected trade and outcome evidence.

## First buyer journey

```text
Describe the need
-> search genuine published GSN supply
-> choose a Shop or service
-> sign in only before protected contact
-> private GSN conversation
-> existing Protected Sales journey
```

When no eligible result exists:

```text
Describe the need
-> truthful no-result explanation
-> preserve the wording
-> offer the existing Demand Box sourcing path
```

The first implementation should be search-first. A guided assistant may ask for one missing detail only when the search cannot be useful; it must not invent a seller, price, availability, quotation, delivery promise, or trust result.

## Reuse matrix

| Capability | GSN evidence | PartRail contribution from the supplied audit | Route 3 decision |
|---|---|---|---|
| Public product discovery | `/discover`, `PublicMerchantDiscoveryPage`, `GET /marketplace/public-discovery` | Not required | Reuse. Search only explicitly published and eligible projections. |
| Public Shop detail | `/shop/:gmfnId` and product query links | Not required | Reuse as the seller-selection destination. |
| Outbound social sharing | `SocialTagShareButton`, share helpers, public links, `/app/whatsapp-bridge` | Not required | Preserve. This is Route 2, not inbound WhatsApp. |
| Natural-language intake | AI Mentor architecture and existing Demand Box wording | Guest request form and structured requirements | Borrow the interaction principle, not the application or database. |
| Structured requirements | Demand Box title, details, area, audience and voice support | Product, quantity, location and specification validation | Add only fields needed by the selected category. |
| Seller matching | Public discovery filters and published offer terms | Supplier eligibility checks and manual fallback | Reuse grounded filters; never imply automated VIN/OEM or universal matching. |
| No-result handling | Demand Box already owns needs and responses | Operator-assisted sourcing pattern | Preserve the original need and hand off to Demand Box rather than creating a new request engine. |
| Identity transition | Signed-out purchase intent and existing authentication | Private status-link pattern | Test the smallest safe sign-in boundary before private contact. Do not expose anonymous protected trade. |
| Seller conversation | Demand Box private response path | Communication ledger concept | Reuse GSN private conversation authority; record external channel as context only. |
| Transaction | Protected Trade and derived outcome evidence | Externally recorded payment/logistics concepts | Reuse GSN Protected Sales. Do not duplicate payment or fulfilment storage. |
| WhatsApp entrance | Outbound WhatsApp link generation only | No confirmed inbound API/webhook | Future adapter only. Return a GSN public-search link; do not build a second WhatsApp marketplace. |

## Current repository truth

- Public discovery exists but is bounded to explicitly published products and services; it is not yet a universal Entrepreneur Market directory.
- Public Shop pages can be opened without authentication. Protected purchase or enquiry actions still need the signed-out, sign-in, return and low-end-phone journey proven together.
- Demand Box and Protected Trade already provide the private conversation and transaction destination.
- `/app/whatsapp-bridge` is an authenticated outbound bulletin-sharing surface. Its own copy correctly states that it does not scrape WhatsApp and does not receive inbound messages.
- Public AI Mentor search for real published supply is not currently connected. The Mentor must not claim to search listings until a grounded adapter exists.
- A live WhatsApp Business webhook, official inbound number, transcription pipeline and provider-cost model are not present in this repository evidence.

## Local simulation acceptance criteria

The local harness under `frontend/tools/demos/route3-buyer-discovery/` must prove:

1. A visitor can describe a need and browse synthetic listings without signing in.
2. The simulated listings are marked as published test supply, not AI-generated offers.
3. Selecting a seller preserves the original need through the simulated sign-in gate.
4. The protected conversation opens with the selected seller and the original request together.
5. A no-result request preserves the wording and offers Demand Box sourcing instead of pretending a match exists.
6. WhatsApp-style entry is simulated locally and does not call WhatsApp, an AI provider, or any external URL.
7. No external requests, mutating requests, payment, identity, production API, or database write occurs.
8. The layout has no horizontal overflow at 360px, 390px, and 430px.

This is engineering evidence only. It is not evidence of buyer demand, seller responsiveness, conversion, revenue, or WhatsApp production readiness.

## Safe implementation sequence

1. Prove the local simulation and measure where a novice would hesitate.
2. Add or correct the public entrance to `/discover` without changing seller onboarding.
3. Prove signed-out product/service intent preservation on two accounts and a constrained Android phone.
4. Add a grounded public search adapter only after search coverage and publication rules are accepted.
5. Test a Meta development-number webhook separately, with explicit cost, privacy, retention and support controls.
6. Consider wider social gateways only after the shared web journey produces genuine enquiries.

## Explicit non-goals

- No PartRail application merge.
- No new procurement database.
- No general messaging engine.
- No anonymous protected transaction.
- No autonomous supplier quotation or delivery promise.
- No live WhatsApp number or paid AI provider.
- No production deployment from this simulation.



## Location and guest-handoff correction

The first local version incorrectly treated sign-in as the boundary before a private enquiry. That was not a valid stranger journey. The simulation now separates:

- source area: where GSN should look for the goods;
- destination area: where the buyer wants delivery, only if delivery is needed;
- guest contact: the buyer gives a name and phone/WhatsApp so the seller can reply, without membership or app download.

The local test uses beans and three contrasting published offers, including a different source market. It proves comparison rather than silently selecting one seller. This remains a simulation: it does not yet prove live public discovery, seller alerts, delivery pricing, payments, or production guest conversations.
