# GSN ASP-01 Provider Readiness Register

Status: isolated release-candidate preparation only. No provider account has been connected and no external publication has been claimed.

This register is the single operational checklist for the first ASP-01 pilot. It extends the existing GSN Public Shop sharing path; it does not authorize automatic publication or replace the physical-phone acceptance gate.

## Confirmed repository facts

- The existing provider-independent sharing path remains authoritative: `ShopAssetsPage` builds the GSN public-shop and Shop Update preview links through the existing `share_preview` infrastructure.
- The ASP-01 backend stores provider tokens encrypted with `GSN_SOCIAL_TOKEN_ENCRYPTION_KEY`; token values must never be placed in source, tickets, chat or this register.
- The founder has supplied the Meta Login for Business App ID `1926339832133022` and configuration ID `1748148706731257`; the App Secret remains a Render secret and is not recorded here.
- Existing GSN public Facebook and LinkedIn profile/company links are public brand destinations, not evidence of an application capable of merchant-authorised publication.
- Existing WhatsApp credentials/configuration must not be reused for Facebook Page or LinkedIn Organization publication.
- Automatic publication is off by default in code. Keep `GSN_ENABLE_SOCIAL_PUBLICATION_LOOP` unset or explicitly `0` in every release-candidate and production environment until controlled acceptance.

## Application and environment register

| Provider | Existing app evidence | Non-secret environment names | Registered callback URL | Current status |
| --- | --- | --- | --- | --- |
| Meta / Facebook Pages | Login for Business configuration supplied: App ID `1926339832133022`, configuration ID `1748148706731257` | `GSN_SOCIAL_FACEBOOK_APP_ID`, `GSN_SOCIAL_FACEBOOK_APP_SECRET`, `GSN_SOCIAL_FACEBOOK_CONFIG_ID`, `GSN_SOCIAL_FACEBOOK_REDIRECT_URI`, `GSN_SOCIAL_FACEBOOK_GRAPH_VERSION` | `https://gmfn-api.onrender.com/social-publication/oauth/facebook/callback` | Code path integrated; dashboard callbacks, app access/review, Page role and controlled provider acceptance remain |
| LinkedIn Organizations | No repository evidence of an ASP-01 app | `GSN_SOCIAL_LINKEDIN_CLIENT_ID`, `GSN_SOCIAL_LINKEDIN_CLIENT_SECRET`, `GSN_SOCIAL_LINKEDIN_REDIRECT_URI`, `GSN_SOCIAL_LINKEDIN_VERSION` | `https://gmfn-api.onrender.com/social-publication/oauth/linkedin/callback` | Founder must verify whether an existing owned app can be extended before creating anything |
| Shared GSN protection | No secret value recorded | `GSN_SOCIAL_TOKEN_ENCRYPTION_KEY` | Not applicable | Generate/store only through the approved Render secret interface; do not reuse `GMFN_SECRET_KEY` |
| OAuth completion return | No provider credential | `GSN_SOCIAL_FRONTEND_RETURN_URL` | `https://gmfn-frontend.onrender.com/app/shop-assets` | Configure only when the callback return path is approved; it carries an OAuth session reference, never a token |
| Worker gate | Existing worker infrastructure reused | `GSN_ENABLE_SOCIAL_PUBLICATION_LOOP` | Not applicable | Must remain `0` or unset for this release candidate |

Implemented Meta compliance callbacks are:

- Deauthorisation: `POST https://gmfn-api.onrender.com/social-publication/meta/deauthorize`
- Data deletion request: `POST https://gmfn-api.onrender.com/social-publication/meta/data-deletion`
- Data deletion status returned by the handler: `GET https://gmfn-api.onrender.com/social-publication/meta/data-deletion-status/{confirmation_code}`

The data deletion handler verifies Meta's signed request, deletes the matched GSN social-publication records, and returns a confirmation code plus status URL. It does not accept an unsigned provider user identifier. Existing pre-migration Facebook connections without a stored provider subject cannot be safely guessed or deleted by identifier; they require reauthorisation before this callback can associate them.

Local development callback URLs, if separately permitted by a provider, are:

- `http://localhost:8000/social-publication/oauth/facebook/callback`
- `http://localhost:8000/social-publication/oauth/linkedin/callback`

The provider registration and runtime value must match exactly, including scheme, host, path and trailing-slash behaviour. Production secrets belong in Render’s secret store; this document intentionally contains names and locations only.

## Minimum provider permissions

### Meta / Facebook Pages

The implementation requests `pages_show_list`, `pages_manage_posts` and `pages_read_engagement`. The connected merchant must administer or hold the provider task required to create Page content. Meta app mode, business verification and App Review requirements must be confirmed in the existing developer dashboard before a production connection is attempted.

The Facebook authorization request uses the supplied `GSN_SOCIAL_FACEBOOK_CONFIG_ID`. The code exchange remains the existing authorization-code exchange; the configuration ID is not a secret and is not sent as a substitute for the App Secret. The returned User token is used only to discover Pages and their Page access tokens; each selected Page token is encrypted in the existing connection store. Expired Facebook Page tokens fail closed and require reauthorisation because this architecture does not claim a Facebook refresh-token grant. Scheduled publication therefore remains compatible only while the selected Page connection is valid.

Remaining Meta dashboard actions for the supplied app/configuration are:

1. In Facebook Login for Business settings, register and validate the exact OAuth redirect URI, deauthorize callback URL and data deletion request URL listed above.
2. Confirm the configuration contains the three requested permissions and User access-token type, and that the app is in the appropriate live/production mode before the pilot.
3. Complete any Meta business verification, App Review or Advanced Access requirement shown for the requested permissions; do not infer approval from configuration creation alone.
4. Confirm the pilot Page is owned or administered by the consenting user and that the user has the `CREATE_CONTENT` task required for Page Feed publication.
5. Confirm the app privacy policy, data deletion instructions/contact path and other required app settings are public, current and reachable over HTTPS.

Official references:

- [Meta Page Feed reference](https://developers.facebook.com/docs/graph-api/reference/page/feed/)
- [Meta Pages API posts documentation](https://developers.facebook.com/documentation/pages-api/posts)

### LinkedIn Organizations

The implementation requests `openid`, `profile`, `r_organization_admin`, `r_organization_social` and `w_organization_social`. Organization discovery uses the organization ACL surface; publication uses the Posts API and verifies the provider response. The merchant must hold an appropriate Organization administrator or content-publishing role, and the application must have the required Community Management access.

Official references:

- [LinkedIn Posts API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api)
- [LinkedIn increasing access](https://learn.microsoft.com/en-us/linkedin/marketing/increasing-access)
- [LinkedIn organization lookup](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/organizations/organization-lookup-api)

## One founder action set

Complete these actions together, not as separate repeated prerequisite requests:

1. In Meta Business / Developers and LinkedIn Developers, identify any existing GSN-owned applications that can support the listed permissions. Do not create a new application unless no suitable owned application exists or ownership/access is incompatible.
2. Confirm the application owner, production/development mode, redirect URLs, privacy/data-use declarations and provider review status for the minimum permissions above.
3. Confirm the pilot destination accounts: one controlled Facebook Page and one controlled LinkedIn Organization, with the founder account holding the required admin/content role.
4. Configure the non-secret IDs, exact callback URLs and provider API versions in the approved Render environment. Enter secrets only through Render’s encrypted environment-variable interface.
5. Generate a new Fernet key for `GSN_SOCIAL_TOKEN_ENCRYPTION_KEY` through the approved secret-management path; do not paste it into chat or commit it.
6. Keep `GSN_ENABLE_SOCIAL_PUBLICATION_LOOP=0` or unset. First acceptance must use explicit `Share to All`, with destination-by-destination confirmation.
7. Provide dashboard evidence of app readiness and destination ownership through the normal secure review channel. Do not provide access tokens or client secrets in evidence.

## Cost, limitation and security notes

- No per-publication provider charge is established by the repository. Normal costs remain provider review/business-verification effort, Render/database/network usage and any provider plan or policy requirements that the dashboards disclose.
- Provider API approval, token expiry, permissions, rate limits and API-version changes remain external dependencies. A successful GSN request is not proof of provider publication; the implementation requires a provider response and read-back confirmation for each destination.
- Disconnecting in GSN immediately prevents further use of the stored connection. Provider-side grant revocation remains a provider dashboard action unless the provider documents and the implementation verifies a supported revocation endpoint.
- Automatic publication is a separate operational decision. Creating a paused schedule is not acceptance, and enabling the worker before controlled testing would violate the release boundary.
- The existing manual sharing path remains available and is not replaced.

## Release-candidate acceptance evidence

Before any production activation, record all of the following in one run record:

- exact application configuration status without exposing secret values;
- successful OAuth connection to the founder-controlled Page and Organization;
- selected destination IDs and granted scopes, with tokens redacted;
- one explicit `Share to All` result showing independent confirmed or failed status per destination;
- provider post identifiers/permalinks or a clearly recorded provider failure;
- duplicate publication retry using the same idempotency key without a second provider post;
- paused automatic-sharing state and unchanged Spotlight/RPI disabled flags;
- physical-phone acceptance of the existing production release.

Until those records exist, ASP-01 is implemented in the isolated release candidate but is not externally published or operationally accepted.
