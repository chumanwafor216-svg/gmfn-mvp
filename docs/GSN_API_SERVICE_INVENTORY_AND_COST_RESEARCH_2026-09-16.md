# GSN API Service Inventory And Cost Research

Date: 2026-09-16
Status: working research note for continuing GSN costing discussion, not final procurement advice
Owner: Global Support Network Ltd / Chukwuma Nwafor

Purpose: preserve the outcome of the API and external-service research so future pricing, CAC, LTV, retention-cost, pilot-budget and pipeline-credit discussions can continue from a saved evidence base.

This note is linked to `docs/GSN_PIPELINE_CREDIT_COSTING_AND_PILOT_PRICING_NOTE_2026-09-16.md` and should be reviewed whenever GSN changes hosting, storage, payments, AI, messaging, verification, email or notification providers.

## 1. Plain Outcome

GSN does not currently have every imagined paid API connected.

The current platform has a smaller number of active operating dependencies, plus several optional or future provider rails. This matters because the business should not price today's pilot as if every API is already costing money, but it also must not promise unlimited usage because future provider rails will become expensive once activated.

Working count from repo inspection:

```text
Active/core external operating dependencies: about 4
Render API service, Render frontend service, Render Postgres, Render disk/uploads.

Code-wired optional external/provider surfaces: about 5
Cloudflare R2, Web Push, payment/bank webhooks, confirmation callback webhook,
future SMS phone delivery mode.

Link-out only, not paid APIs: about 2
WhatsApp share links and mailto/email links.

Future paid APIs that matter for costing but are not live yet: at least 5
AI, SMS/WhatsApp provider, external ID verification, transactional email,
payment checkout/collections provider.
```

Unabated truth: the main current visible costs are hosting/database/storage and founder labour. The main future API cost risks are AI, SMS/WhatsApp, identity verification, payment processing, transactional email, storage growth, bandwidth, and support labour.

## 2. Inspection Method

Checked local repo files:

- `render.yaml`
- `gmfn_backend/.env.production.example`
- `frontend/.env.production.example`
- `gmfn_backend/requirements.txt`
- `frontend/package.json`
- `gmfn_backend/app/services/web_push_service.py`
- `gmfn_backend/app/services/community_confirmation_callback_delivery.py`
- `gmfn_backend/app/services/bank_webhook_service.py`
- `gmfn_backend/app/services/storage_service.py`
- backend/frontend references to upload, SMS, WhatsApp, mailto, webhook, payment, and environment variables

Checked public pricing sources on 2026-09-16:

- Render pricing: https://render.com/pricing
- Cloudflare R2 pricing: https://developers.cloudflare.com/r2/pricing/
- OpenAI GPT-5 nano model pricing: https://developers.openai.com/api/docs/models/gpt-5-nano
- Twilio Verify pricing: https://www.twilio.com/en-us/verify/pricing
- Stripe UK pricing: https://stripe.com/gb/pricing
- Flutterwave Nigeria pricing: https://flutterwave.com/ng/pricing
- Monnify pricing: https://monnify.com/pricing
- Veriff self-serve pricing: https://www.veriff.com/plans/self-serve

## 3. Confirmed Current Platform Dependencies

| # | Service / API area | Evidence in repo | Current status | Cost exposure |
| ---: | --- | --- | --- | --- |
| 1 | Render backend web service | `render.yaml` service `gmfn-api`, Python runtime | Active deployment dependency | Paid compute if always on. |
| 2 | Render frontend web service | `render.yaml` service `gmfn-frontend`, Node runtime | Active deployment dependency | Paid compute if served as Node web service. Static hosting may reduce cost later. |
| 3 | Render Postgres | `render.yaml` database `gmfn-postgres`, plan `basic-1gb` | Active database dependency | Paid database plan and storage growth. |
| 4 | Render persistent disk / local uploads | `render.yaml` disk 10GB and backend `/uploads` mount | Active storage dependency | Media, proofs, profile images, identity evidence and support attachments increase storage. |
| 5 | Cloudflare R2 object storage | R2 env vars and `storage_service.py` | Optional / not clearly live | Good future storage candidate, but not safely assumed active. `boto3` is not in current backend requirements, so this needs engineering review before relying on it. |
| 6 | Browser Web Push / VAPID | `pywebpush`, `web_push_service.py`, VAPID env vars | Code-wired optional | Usually no per-message vendor fee, but needs configuration and browser/device support. |
| 7 | Payment / bank webhook ingestion | `bank_webhook_service.py` parses generic, Paystack, Flutterwave, Stripe and Monnify payloads | Parser exists | Provider fees apply only if live provider accounts and payment flows are enabled. |
| 8 | Community confirmation callback webhook | `community_confirmation_callback_delivery.py` posts to configured webhook URL | Optional bridge | Downstream provider cost depends on chosen SMS/WhatsApp/email provider. |
| 9 | Entry phone verification delivery | `GMFN_ENTRY_PHONE_DELIVERY` supports preview, registration-only and pending-sms modes | SMS provider not connected | Real OTP/SMS would create per-message or per-verification costs. |
| 10 | Frontend-to-backend API base URL | `VITE_API_BASE_URL` | Internal app API | No third-party fee, but drives backend hosting/database load. |
| 11 | WhatsApp share links | `wa.me` links | Link-out only | No WhatsApp Business API cost, but no automated delivery proof. |
| 12 | Email/mailto support | `VITE_GSN_SUPPORT_EMAIL`, mailto share helpers | Link-out only | No transactional email fee until an email provider is added. |

## 4. Not Currently Connected As Paid APIs

| Area | Current truth | Costing meaning |
| --- | --- | --- |
| OpenAI / AI API | No `openai` dependency or active OpenAI API client found in live backend/frontend dependencies. | AI should be priced as future variable usage, not current fixed cost. |
| Twilio / direct SMS / direct WhatsApp Business API | No Twilio dependency or direct provider client found. | Do not promise automated SMS/WhatsApp delivery yet. |
| External identity verification provider | No direct Veriff/Onfido/Yoti-type SDK/client found. | External ID verification must be optional and credit-based. |
| Stripe/Paystack/Flutterwave checkout initiation | Webhook parsers exist, but full checkout SDK/client integration was not found in dependency scan. | Payment may currently remain manual/proof-based until proper checkout is implemented. |
| Transactional email provider | No SendGrid/Mailgun/Postmark/SMTP provider found. | Bulk/transactional email should be future costed. |

## 5. Public Pricing Reference Points

These are public reference points, not final quotes. Pricing can change and may vary by country, account, currency, tax, volume, provider approval and integration method.

| Service | Public reference found | GSN costing implication |
| --- | --- | --- |
| Render compute | Render public pricing page shows compute/service pricing and product categories. | Keep backend/frontend hosting as fixed monthly infrastructure, then review actual bill. |
| Render Postgres | Current repo uses Render Postgres `basic-1gb`; public Render pricing should be checked against actual dashboard bill. | Database is a fixed platform cost that rises with production scale. |
| Render disk | Current repo uses a 10GB disk for uploads. | Local storage cost and risk grow with proofs, media, identity photos and support attachments. |
| Cloudflare R2 | Cloudflare lists Standard storage at USD 0.015/GB-month, Class A operations at USD 4.50/million, Class B at USD 0.36/million, 10GB free tier, and free egress. | Strong candidate for future media/evidence storage, but must be integrated and tested. |
| OpenAI GPT-5 nano | OpenAI lists GPT-5 nano at USD 0.05 per 1M input tokens and USD 0.40 per 1M output tokens. | AI can be cheap per small task, but repeated meeting packs and evidence summaries must still consume credits. |
| Twilio Verify | Twilio lists Verify at USD 0.05 per successful verification plus channel fees. | No unlimited phone verification. Every live verification should consume credits or be sponsor-funded. |
| Stripe UK cards | Stripe UK lists standard UK cards at 1.5% + 20p. | Avoid too many tiny card payments; sell credit bundles instead. |
| Flutterwave Nigeria | Flutterwave Nigeria lists local transactions at 2%, international at 4.8%, and bank transfer fees by band. | Useful for Nigeria, but transaction fees and VAT reduce margin. |
| Monnify | Monnify lists bank transfer/direct debit at 1.5% capped, local cards/USSD at 1.5% capped, payouts by band, no setup/monthly fee. | Possible Nigeria rail, but needs operational/legal review before use. |
| Veriff | Veriff Essential lists USD 0.80 per verification and USD 49/month minimum. | External ID verification is too expensive to include in low community base fees. |

## 6. What To Open First

Recommended order:

1. Keep current Render/Postgres/upload setup stable enough for demos and controlled pilots.
2. Take early UK pilot payments by the simplest safe route: manual bank transfer/proof first or Stripe only when ready.
3. Do not connect SMS/WhatsApp automation until there is a paid use case that needs delivery proof.
4. Do not connect external ID verification until a community/sponsor agrees to pay per check.
5. Do not connect AI broadly; open it only for one narrow credit-backed workflow such as Meeting Pack or evidence summary.
6. Review Cloudflare R2 as the storage upgrade path before media/evidence volume grows.
7. Decide Nigeria payment rail separately from UK payment rail; do not assume Stripe solves Nigeria.

## 7. Pricing Consequence

The API research supports the pipeline-credit model.

Base community fee should cover:

- community space;
- database/storage baseline;
- ordinary admin access;
- ordinary internal records;
- maintenance and security;
- very limited support.

Pipeline credits should cover:

- AI summaries;
- SMS/WhatsApp/email sending;
- external identity verification;
- payment processing fees;
- generated reports and TrustSlips;
- media-heavy storage;
- imports and data cleaning;
- manual founder/helper support;
- premium shop/Spotlight visibility.

Do not promise unlimited usage for anything that touches a paid provider or heavy human support.

## 8. Immediate Unknowns

These must be filled before the costing model becomes decision-grade:

1. Exact current Render unpaid balance and monthly bill.
2. Whether `gmfn-frontend` must remain a Render web service or can later become cheaper/static hosting.
3. Whether Cloudflare R2 is actually configured in production.
4. Whether `storage_service.py` is production-ready, since `boto3` is not listed in current backend requirements.
5. Which payment provider will be first for UK.
6. Which payment provider will be first for Nigeria.
7. Whether GSN needs SMS delivery proof in the first pilot or can stay manual/link-out.
8. Whether external ID verification is needed in the first pilot or should be excluded.
9. Whether AI summaries are needed in the first pilot or can be manually prepared.
10. How API usage will be logged per community/member so credits are auditable.

## 9. Working Decision

For the next costing discussion, assume:

```text
Current fixed technical cost = Render backend + Render frontend + Render Postgres + upload storage.
Current hidden cost = founder labour.
Future variable API cost = AI + SMS/WhatsApp/email + ID verification + payment fees + storage/bandwidth growth.
Commercial protection = low base fee + pipeline credits + individual/member/shop add-ons + sponsor credits.
```

