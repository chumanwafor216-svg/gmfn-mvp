# GSN local acceptance environment

This is local-only acceptance infrastructure. It does not change General Member Chat, deploy anything, or connect to a production database or provider.

## Commands

From the repository root:

```powershell
.\tools\local-acceptance\start.ps1
.\tools\local-acceptance\status.ps1
.\tools\local-acceptance\stop.ps1
.\tools\local-acceptance\reset.ps1 -ConfirmReset
```

`start.ps1` pins the environment to accepted production baseline `2face105eaae2134c7863b662809e095eb664526` by default, creates or starts the persistent Docker volume, applies migrations, grants the local runtime role the required database access, seeds three synthetic accounts, one synthetic community, and one explicitly published synthetic seller offer idempotently, then starts the API and Vite frontend. Local public-discovery and shop-privacy authorities are enabled only for this synthetic fixture. For a verified non-production candidate, pass `-RepositoryBaseline <40-character-commit-sha>`; the default remains the historical acceptance baseline.

The generated state, credentials and logs are stored outside the repository under `%LOCALAPPDATA%\GSN\local-acceptance`. The PostgreSQL container binds only to `127.0.0.1`; the API and frontend bind to `0.0.0.0` so a phone on the same LAN can use the printed phone URL. No firewall rule is created or weakened.

The startup output prints the buyer, seller and unrelated observer credentials. These are synthetic accounts only. Automatic WhatsApp fallback, external payment providers and production integrations are disabled.

Acceptance entry points on the printed phone URL include `/discover`, `/shop/GSN-ACCEPT-SELLER`, `/guest-enquiry/{enquiry_id}#token={token}`, and `/start/join/GSN-LOCAL-ACCEPT-INVITE`. The public offer supports signed-out discovery, guest enquiry, a short-lived guest reply link, merchant reply from Shop Control, and one-way claim into the existing authenticated General Chat using the synthetic buyer and seller accounts. After claim, open `/app/chat?chat_id={conversation_id}` and continue only through the existing protected conversation and Protected Sales controls.

For physical acceptance, use two independent browser/device sessions. On device A, search `/discover`, send an enquiry with the seeded buyer phone, retain the returned private link, and refresh it after the seller replies. On device B, sign in as the seeded seller, open Shop Control → Public discovery, send a bounded GSN reply, and confirm that private/Vault listings are not visible. On device A, sign in as the seeded buyer, return to the link, claim the enquiry, and confirm the existing chat opens. Negative checks: omit or alter the fragment token, use it after claim/expiry, attempt claim with the observer account, retry a client message id, search for the private/Vault offer, and verify the seller's private contact or other enquiry is not returned.

The local environment health check is not browser or physical-device acceptance. The founder must perform those checks separately using the printed laptop and phone URLs.

## Guest continuity release evidence

The founder-approved candidate guest policy is a 14-day private-link lifetime. A guest may
rotate a still-valid link, and a signed-in account may recover an unclaimed
link only when its verified phone matches the enquiry contact. Claim revokes
the guest token and moves the bounded messages into the existing authenticated
general chat; it does not create a Protected Sales or payment record.

The guest page polls the scoped guest endpoint while open. A guest may also
explicitly opt in to the existing browser Web Push sender from the enquiry
page. The notification is generic and contains no bearer token or enquiry
text; the browser reopens the route and uses the token stored for that enquiry.
This is browser/synthetic evidence, not evidence of phone delivery or of
email, SMS or WhatsApp delivery. WhatsApp remains disabled for this path.

When `GSN_PUBLIC_GUEST_CONTINUITY_RETENTION_ENABLED=1` is explicitly enabled
in a controlled environment, the existing retention scheduler deletes guest
messages and redacts old unclaimed guest identity/contact content after 90
days. Claimed conversations are excluded. Do not enable this production flag
without the approved retention policy and migration release.

PostgreSQL 18 rehearsal is a required release artifact. The local SQLite test
harness does not prove PostgreSQL compatibility, role ownership, grants or
recovery. The release operator must run migration
`20261214_public_guest_continuity` and
`20261214_public_guest_notifications` migrations from `20261214_asp01_sources` using the
existing restricted migration path and capture current role, `alembic_version`,
object ownership/grants, upgrade, rollback/recovery and runtime-grant evidence.

Controlled pilot minimum: 3-5 consenting merchants, 6-10 explicitly approved
public listings and 8-10 independent external buyers. Keep the two authority
flags disabled globally; activate only the approved pilot scope after release
authorization. ASP-01 and external social publication remain disabled.

The backend pilot guard uses `GSN_PUBLIC_DISCOVERY_PILOT_RESTRICTION_ENABLED=1`,
`GSN_PUBLIC_DISCOVERY_PILOT_MERCHANT_IDS` as comma-separated existing `User.id`
values, and `GSN_PUBLIC_DISCOVERY_PILOT_LISTING_IDS` as comma-separated existing
`MarketplaceProduct.id` values. An invalid or incomplete scope fails closed.
The same scope bounds direct public-shop products and public Spotlight authors;
authenticated owners retain their existing management view.

## Release-only notification and pilot checklist

The existing Web Push path uses the backend VAPID configuration and service
worker; it does not add SMS, WhatsApp, email, a paid provider or a compulsory
application install. The release operator must verify the presence of these
environment variables without recording their values:

- `GSN_WEB_PUSH_PUBLIC_KEY` (or `VAPID_PUBLIC_KEY`)
- `GSN_WEB_PUSH_PRIVATE_KEY` (or `VAPID_PRIVATE_KEY`)
- `GSN_WEB_PUSH_SUBJECT` (or `VAPID_SUBJECT`)

The backend runtime status must report the provider as configured, and a real
device test must succeed before proactive guest replies are promised. A
successful unit test or a configured-looking environment variable is not
delivery evidence. Device A should opt in from an open guest enquiry, close
the enquiry page and lock or background the device. Device B should send one
bounded merchant reply. Record whether Device A receives the generic reply
notification, whether tapping it reopens the scoped enquiry, and whether the
guest can still read/send within the 14-day link lifetime. Repeat with the
page open to confirm browser polling remains a fallback. Do not record tokens,
phone numbers or private enquiry text in the release evidence.

Desktop Chromium/Firefox and Android support depends on permission, service
worker and browser power-management conditions. iPhone/iPad Web Push requires
a supported iOS/iPadOS release and the site added to the Home Screen; that
installation is never compulsory for discovery, enquiry or commercial
participation. If the device cannot receive Web Push, use the existing open
page polling and verified-phone recovery paths instead. Do not substitute a
paid provider or claim delivery on an unsupported device.

The controlled pilot must keep `GSN_PUBLIC_MERCHANT_DISCOVERY_V1_ENABLED` and
`GSN_SHOP_PRIVACY_AUTHORITY_V1_ENABLED` disabled globally until release
approval. The approved activation record must name 3-5 consenting merchants,
6-10 public listings, 8-10 independent external buyers, the exact listing
identifiers, the migration head
`20261214_public_guest_notifications`, the restricted migration URL/role, the
runtime role, and the VAPID configuration presence check. Private shops,
unpublished products, Vault content and protected community data remain out
of scope.

Rollback is operational rather than an automatic migration downgrade: disable
the two discovery authorities, stop the pilot, preserve guest records for
forensic review, revoke affected guest links if necessary, and redeploy the
last approved application commit. Do not downgrade the guest migrations over
live data without a separately reviewed recovery script and database backup.
Re-enable only after the failure cause, notification status and listing scope
are reviewed and the founder authorises a new release.
