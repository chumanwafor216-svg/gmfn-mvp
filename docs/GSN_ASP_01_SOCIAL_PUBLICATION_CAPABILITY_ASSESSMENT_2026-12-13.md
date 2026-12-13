# GSN ASP-01 Facebook Pages and LinkedIn Decision Package

Status: Investigation only. No ASP-01 implementation, provider connection,
schema change, secret, feature flag, deployment, or production configuration
change was made by this assessment.

## Decision

ASP-01 is **not implemented**. The existing manual campaign package remains a
reusable promotional asset, but it is not evidence of connected-account
publication, recurring publication, or destination-level outcome recording.

Implementation remains held until the current production release has completed
the consolidated physical-phone acceptance register in
`docs/HANDOFF_NOTES.md` and this scoped pilot has founder approval. The register
is currently still `Untested`; no physical-phone evidence was available in this
session. This package therefore authorises investigation and planning only, not
OAuth registration, secret entry, database changes, provider publication, or
deployment.

## Narrow first pilot

The proposed first lane is automatic distribution of the existing GSN Public
Shop sharing payload and canonical public-shop link to:

1. a merchant-authorised Facebook Page; and
2. a merchant-authorised LinkedIn Organization page.

LinkedIn member-profile publication is not included in the first lane. It has a
different permission and identity contract and would widen privacy, consent,
and account-ownership risk without being necessary to prove the Public Shop
use case. The pilot uses the founder's existing public shop and explicitly
authorised test accounts, publishes organic content only, keeps automatic
publication disabled by default, and preserves the current manual share path.

The first publish shape should be the existing text/link payload, with an
existing verified public image only where the provider's requirements are met.
It must not copy private conversations, identity evidence, payment data,
transaction records, or RPI material. Recurring publication is a later lane:
the single-action pilot must establish consent, account isolation,
idempotency, provider evidence, revoke, and failure handling before recurrence
is enabled.

## Actual repository and operational findings

The investigation found the following, including the boundary between a
reusable capability and a genuinely absent capability:

| Area | Confirmed finding | Consequence |
| --- | --- | --- |
| Public Shop payload | `gmfn_backend/app/api/routes/share_preview.py` already builds the public-shop preview, card, video and canonical link; `frontend/src/lib/share.ts` and `frontend/src/components/SocialTagShareButton.tsx` already build manual Facebook and LinkedIn share actions. | Reuse the existing payload and public URL. Do not create another content or media engine. |
| Shop source | `gmfn_backend/app/api/routes/shop_diary.py` exposes owner/public Shop Diary routes; marketplace routes own shops and products/services. | Publication references authoritative Shop Diary/shop/media identifiers rather than copying source records. |
| Media | Existing marketplace media upload, quality, image/video preparation and public delivery are present. | No new renderer, media store or upload path is required for the first link/text pilot. |
| GSN analytics | `gmfn_backend/app/api/routes/marketplace_analytics.py` records GSN-owned shop attention and share-source events. | Reuse it for GSN link attribution, but do not use it as a provider publication ledger. Provider post IDs and outcomes have different identity and truth requirements. |
| Existing provider code | `gmfn_backend/app/services/whatsapp_notification_service.py` and related flags are a separate Meta WhatsApp notification fallback. They do not publish social-feed posts and remain disabled/unverified. | Do not reuse WhatsApp tokens, templates, permissions, webhook, or delivery tables for Facebook Pages or LinkedIn. |
| Provider applications/configuration | No Facebook/Meta Pages or LinkedIn application ID, redirect configuration, provider OAuth flow, provider token vault, or external-social credentials were found in repository source/configuration. This does not prove that a developer application is absent from an external dashboard; that requires founder/dashboard evidence. | Before implementation, the founder must identify the registered apps, owners, environments, redirect domains and production approval state without placing secrets in chat or Git. |
| Background execution | `render.yaml` contains the API, frontend and Postgres services, with no separate external-social worker or cron service. `gmfn_backend/app/main.py` contains disabled/in-process loops for other domains only. No durable scheduler package was found. | No scheduler is needed for the first single-action pilot. Recurrence requires a separate durability decision; the existing in-process loops must not be silently repurposed. |
| Deployment safeguards | `GSN_ENABLE_SPOTLIGHT_RETENTION_LOOP` and `GSN_ENABLE_WHATSAPP_FALLBACK_LOOP` remain disabled, as do the existing controlled feature flags. | This assessment changes no production flag, credential, deployment or migration. |

## What is genuinely necessary

The first single-action pilot needs only the smallest extensions below; none is
implemented by this package:

- server-side OAuth authorization and callback/state protection for each
  provider, with exact merchant and destination binding;
- encrypted server-side storage for provider access/refresh material, expiry,
  granted scopes, disconnect/revocation state, and controlled refresh;
- provider adapters behind one narrow publish boundary that consumes the
  existing Public Shop payload;
- durable per-destination publication intent/attempt/outcome records, because
  Spotlight lifecycle tables and GSN attention analytics cannot truthfully
  represent provider acceptance, provider IDs, unknown outcomes, or duplicate
  prevention;
- explicit merchant confirmation before each first publish and a fail-closed
  disconnect/revoke path.

A separate webhook, scheduler, worker service, media store, campaign engine,
or provider analytics pipeline is **not** required for the initial
single-action pilot by assumption. The pilot should use provider response IDs
plus bounded read-after-write/status reconciliation where the APIs support it.
Add a webhook only if a provider's approved production contract or an observed
asynchronous outcome makes polling/read-back insufficient. Add durable worker or
cron infrastructure only for the later recurring lane, after an explicit
cost/reliability decision. Facebook Page scheduling and LinkedIn publishing
have different capabilities, so a common recurrence promise must not be made
until both are verified in the approved apps.

## Existing capability to reuse

| Existing capability | Evidence | Reuse boundary |
| --- | --- | --- |
| Shop Diary | `gmfn_backend/app/api/routes/shop_diary.py` (`GET /shop-diaries/me`, `GET /shop-diaries/public/{gmfn_id}`, `POST /shop-diaries`) | Source material and authorised owner history; not a social-post queue. |
| Product/service records | `gmfn_backend/app/api/routes/marketplace.py` product and shop routes | Canonical owner, product, service, price, availability and permission facts. |
| Media upload and verification | `gmfn_backend/app/api/routes/marketplace_media.py` (`/image`, `/image-reel`, `/video`) and `marketplace_media_quality_service.py` | Existing verified image/video preparation and public delivery; no second renderer. |
| Spotlight | `gmfn_backend/app/api/routes/marketplace.py` Spotlight campaign/broadcast routes and `frontend/src/pages/shopControl/ShopControlSpotlightWorkflow.tsx` | Existing promotion lifecycle, review, quota, pacing, expiry and takedown; external social publication must not alter its serving or credit contracts. |
| GSN-HOUSE pacing | `SpotlightCampaignPacingState`, GSN-HOUSE campaign routes, and the timed campaign exception in `docs/FREEZE_POLICY.md` | Internal GSN delivery pacing only. It is not an external-social scheduler and must not be treated as one. |
| Share and preview | `frontend/src/lib/share.ts`, `frontend/src/components/SocialTagShareButton.tsx`, `gmfn_backend/app/api/routes/share_preview.py` | Manual/native share, link previews, channel attribution and safe public links; these do not publish to an account. |
| Analytics | `gmfn_backend/app/api/routes/marketplace_analytics.py` | Existing GSN shop/Spotlight attention and share outcomes; provider publication and provider metrics require a distinct destination identity and reconciliation record. |

## Confirmed missing capability

The repository contains no confirmed merchant social-account connection model,
OAuth callback and state/PKCE flow, encrypted provider-token store, provider
publish adapter, recurring external-social job, provider webhook reconciliation,
or per-destination publication/outcome ledger. Existing Facebook, LinkedIn,
Instagram and TikTok code is share-intent/copy/open behavior, not authorised
account publication. WhatsApp code is a separate opt-in messaging fallback and
does not provide social-feed publication.

The campaign protocol itself says that its documentation does not authorise
automatic publishing, account integration, token storage, background schedulers
or analytics pipelines. See
`docs/GSN_SOCIAL_MEDIA_CAMPAIGN_AND_COMMUNITY_ACQUISITION_PROTOCOL_2026-09-21.md:334`.

## First-party platform requirements

The following are platform capabilities, not claims that GSN currently has
access or approval for them.

### Meta: Facebook Pages and Instagram

- Facebook Page publishing requires Facebook Login, a Page access token, and
  permissions including `pages_manage_engagement`, `pages_manage_posts`,
  `pages_read_engagement`, and `pages_read_user_engagement`; video publishing
  also requires `publish_video`. The authorised user must have the required
  Page tasks. Personal-profile posting is not the same API contract.
- Instagram publishing is for professional accounts. Depending on the login
  route it requires the relevant Instagram/Meta access token and permissions
  such as `instagram_content_publish` or
  `instagram_business_content_publish`; media must be publicly reachable while
  Meta fetches it, and Page Publishing Authorization may be required.
- Instagram publishing is a container workflow: create media, check container
  status, then publish. Meta documents a 100 API-published-post rolling
  24-hour limit and recommends application-side enforcement for scheduling.
- Meta insights are separate read permissions and may require Advanced Access,
  App Review and Business Verification. A successful publish response is not
  itself reach or engagement evidence.

### LinkedIn

- Organic member posting uses `w_member_social`; organization posting uses
  `w_organization_social` and requires the authenticated member to hold an
  eligible organization role.
- LinkedIn uses three-legged member authorization for these permissions. The
  Posts API requires the current `Linkedin-Version` header and
  `X-Restli-Protocol-Version: 2.0.0`.
- Organization content-management and analytics access is subject to the
  relevant Community Management API access tier and approval. Read and write
  permissions are distinct, so publication and measurement must be modelled
  independently.

### TikTok

- Direct publication requires a registered app, the Content Posting API,
  Direct Post configuration, user authorisation for the approved
  `video.publish` scope, creator-information lookup, and explicit user consent
  for the content and settings being sent.
- Media pulled by URL must come from a verified domain or URL prefix. TikTok
  states that unaudited clients are restricted to private viewing until the
  integration passes its audit. Upload-to-draft is a different, lower-authority
  product from direct publication.

### X

- Creating a post requires a user access token from OAuth 2.0 Authorization
  Code with PKCE and at least `tweet.write`; media requires the `media` scope.
  `offline.access` is needed for refresh tokens and recurring publication.
- X documents pay-per-use credit pricing and account/content limits. Text is
  limited to 280 characters unless the posting account has the applicable
  Premium capability; media upload and post creation are separate operations.

### WhatsApp boundary

WhatsApp Business Cloud API is a business messaging API, not a feed-publishing
destination. It has its own business account, phone-number, template,
permission, pricing and webhook requirements. It must not be silently included
in ASP-01's social-feed single-action promise.

## Security, cost and operational implications

- Provider tokens must never reach the browser, logs, campaign copy, analytics
  payloads or repository. Store only encrypted, least-privilege credentials
  server-side, with key rotation, revocation, deletion and provider disconnect
  paths.
- OAuth must use registered redirect URIs, state protection, PKCE where
  supported, exact provider/account binding, CSRF protection, and clear
  re-consent handling. A merchant must see which account and destination will
  publish before approval.
- Every publication needs a durable idempotency key, provider request ID,
  destination account ID, asset/content version, requested/accepted/published/
  failed/unknown state, timestamps, retry policy, and an evidence link or
  provider permalink when available. Unknown outcomes must not be blindly
  retried because the provider may already have accepted the post.
- Recurring publication requires durable jobs and a controlled worker/cron
  execution path. The current Render blueprint has the API and frontend web
  services but no separate worker or cron service. Existing in-process loops
  are disabled safeguards for other domains and are not a safe ASP-01 scheduler
  by default.
- No authoritative platform fee schedule was established for organic Meta,
  LinkedIn or TikTok publication from the cited requirements. X explicitly
  documents pay-per-use credits. Hosting, media egress, retries, webhooks,
  monitoring, app-review work and support are additional costs even where a
  provider does not charge for an organic publish call.

## Recommended implementation boundary after acceptance

The first implementation should be a narrow, provider-agnostic connection and
outcome contract, followed by one approved provider lane—not a universal social
engine:

1. Founder selects the initial destinations and whether merchants may connect
   personal accounts, organization pages, or only business/professional assets.
2. Add a server-only connection vault and OAuth callback contract with explicit
   account identity, granted scopes, expiry and revocation state.
3. Add a publication intent that references existing Shop Diary, product/service,
   Spotlight and verified-media IDs instead of copying their authoritative data.
4. Add provider adapters behind one publish boundary, with explicit review and
   single-action approval per selected destination.
5. Add a durable per-destination job/outcome ledger. Reuse existing analytics
   only for GSN-owned events; import provider metrics into a clearly labelled
   provider-observation layer rather than converting them into GSN evidence.
6. Add recurring publication only after one provider has passed consent,
   revoke, retry/unknown-outcome, rate-limit, webhook and physical-phone tests.

No item above is implemented by this assessment. Spotlight retention and RPI
activation remain disabled, and the current production release is unchanged.

## Consolidated implementation sequence

This is one sequence, not a request for repeated approval at each routine
step:

1. **Acceptance gate:** complete the canonical physical-phone register using
   two authorised accounts on two physical phones; record device, account role,
   timestamp, exact deployed commit, URL and evidence. Automated checks,
   browser checks, HTTP checks and Render health are not a substitute.
2. **Application verification:** in the provider dashboards, confirm the
   existing or newly registered Meta and LinkedIn apps, owners, redirect
   domains, development/production mode, required review/verification state,
   rate limits, billing exposure and test-account eligibility. Do not enter
   secrets into the repository or chat.
3. **Pilot implementation:** add only the provider-neutral connection,
   publication-intent/outcome contract, OAuth routes, narrow Facebook Page and
   LinkedIn Organization adapters, destination selection and explicit publish
   confirmation. Keep manual sharing unchanged and automatic publication off.
4. **Focused verification:** test authorization, least-privilege scopes,
   merchant/destination isolation, canonical-link integrity, provider ID and
   permalink capture, duplicate prevention, partial failure, unknown outcome,
   bounded retry, disconnect/revoke, token expiry, and safe failure when a
   provider rejects the content.
5. **Controlled deployment:** deploy one validated batch through the existing
   main/Render release process, verify the exact live commit and API health,
   then perform the founder's authorised Facebook Page and LinkedIn
   Organization pilot. Record actual per-destination outcomes; do not report
   success from an HTTP request alone.
6. **Recurrence decision:** only after the single-action pilot passes may the
   founder approve recurring publication, frequency/time-zone rules, retention,
   retry/unknown-outcome policy, and the durable worker/cron design. Recurrence
   remains disabled until then.

## Founder approval record required

Before implementation, one approval must record all of the following:

- the exact Facebook Page and LinkedIn Organization identities for the pilot;
- confirmation that the founder/merchant owns or is authorised to administer
  both destinations;
- approved provider app IDs, redirect domains, production-review state and
  minimum scopes; no secret values;
- whether encrypted refresh tokens may be held by GSN, the key-management
  owner, revocation/deletion expectations and retention period;
- organic-only confirmation, no paid advertising, no unsolicited messaging,
  no automatic publication by default, and manual sharing preservation;
- the first pilot content, destination selection, explicit publish action,
  rollback/disconnect owner, and acceptable failure handling;
- a separate later decision for recurrence, including frequency, time zone,
  pause behavior, retry limits, platform costs, hosting/egress budget and
  whether worker/cron infrastructure is justified.

## Approval gates before implementation

- Complete the existing physical-phone acceptance register for the current
  production release; do not infer Pass from browser, HTTP, Render or build
  evidence.
- Founder approves the exact Facebook Page and LinkedIn Organization, organic
  scope, provider app identities, minimum permissions, encrypted token
  custody, pilot content, and manual-confirmation behavior.
- Obtain each provider's developer-app approval, production scopes, business or
  organization verification, redirect domains and approved test accounts where
  required. A webhook is not an unconditional prerequisite for the first
  pilot; its necessity must be established from the approved provider contract.
- Approve a controlled pilot with no automatic recurring publication enabled by
  default. Measure actual provider post IDs, permalinks, status and any
  provider-reported metrics separately for each destination. Do not call a
  request accepted by the API equivalent to reach, engagement, or commercial
  traction.

## First-party references

- Meta Instagram Content Publishing: https://developers.facebook.com/documentation/instagram-platform/content-publishing
- Meta Facebook Page Posts: https://developers.facebook.com/documentation/pages-api/posts
- Meta Insights overview: https://developers.facebook.com/docs/insights/overview
- LinkedIn Posts API: https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api
- LinkedIn access and permissions: https://learn.microsoft.com/en-us/linkedin/marketing/increasing-access
- TikTok Direct Post: https://developers.tiktok.com/docs/en/content-posting-api-reference-direct-post
- TikTok Content Posting prerequisites: https://developers.tiktok.com/docs/en/content-posting-api-get-started
- X Create or Edit Post: https://docs.x.com/x-api/posts/create-post
- X OAuth 2.0 PKCE: https://docs.x.com/fundamentals/authentication/oauth-2-0/authorization-code
- WhatsApp Business Platform: https://developers.facebook.com/documentation/business-messaging/whatsapp/overview
