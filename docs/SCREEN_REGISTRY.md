# Screen Registry

Codex must not create unnamed screens.
Every new screen must be added to this registry first.

## Pre-auth Screens

No bottom navigation on these screens.

1. CoverPage
2. WelcomeGuidePage
3. AuthGatewayPage
4. SignInPage
5. OtpVerifyPage
6. SignUpChoicePage
7. StartCommunityPage
8. JoinRequestMembershipPage
9. CommunityCreatedPage
10. JoinRequestSubmittedPage
11. CommunityDomainPurchasePage
12. PhoneShortcutSetupPage (`/phone-shortcut.html`; static low-memory Android helper that exposes the canonical `/cover?source=pwa` shortcut URL without loading the React app)

## Public Verification Screens

No bottom navigation on these screens.

1. TrustSlipVerifyPage
2. CommunityConfirmationOutcomePage
3. CommunityVerifyPage
4. CommunityMemberVerifyPage
5. MerchantReleasePage
6. BeneficiaryOutcomeConfirmationPage
7. CommunityCollectionPage
8. CommunityNoticePage
9. CommunityAttendancePage
10. CommunityResponsePage
11. TrustSlipVerifyPage stable GSN ID card variant (`/id/:gmfnId`; remains available while TrustSlip is pending)
12. TrustSlipVerifyPage stable minimal public-professional-profile variant (`/id/:gmfnId/profile`; explicit member opt-in; no phone, email, named-community, community-count/role, exact-location, verification-signal, or private-evidence disclosure)
13. TrustSlipVerifyPage legacy TrustSlip-keyed card/profile variants (`/t/:code/card`, `/t/:code/profile`; retained for existing shared links)
14. InstitutionVerificationOutcomePage (`/verify/institution-certificate/:publicToken`; implemented public privacy-safe certificate-result screen; backend remains behind default-off gates)

## Public Access Screens

No bottom navigation on these screens.

1. ShopAccessPage (`/vault/:token`; bearer-link Vault content access that consumes an allowed view before rendering private content, then may preserve one exact product request through sign-in for explicit confirmation into the existing private Demand Box transaction)
2. PublicMerchantDiscoveryPage (`/discover`; anonymous, privacy-filtered search of only owner-confirmed public product publications; no community membership, private evidence, exact location, or private contact disclosure)

## Authenticated Screens

Bottom navigation is allowed here.

1. DashboardPage
2. CommunityHomePage
3. OwnerShopControlPage
4. MarketplacePage
5. ShopPage
6. MyGMFNAndIPage (CLOSED/FROZEN canonical My GSN / Profile, status-first phone surface reviewed 2026-10-29; `/app/profile` redirects here; `ProfilePage.tsx` is deprecated/unmounted source retained for later deletion audit)
7. TrustPassportPage
8. TrustEventsPage
9. NotificationsPage
10. CommunityConfirmationInboxPage
11. CommunityConfirmationPolicyPage
12. IdentityIntegrityPage (normal status-first Identity Anchor plus authenticated
    `/app/identity?view=card&display=card-only` responsive landscape GSN membership
    card; card-only presentation reviewed 2026-10-29)
13. CommunityDomainDashboardPage
14. TrustTimelinePage
15. AdminCommunityOwnershipPage (`/app/command-center/community-ownership`; platform-admin-only guided ownership, steward setup, pilot cleanup, and lifecycle review; compact one-lane first surface reviewed 2026-10-26)
16. SupportPage
17. AdminSupportPage
18. TrustSlipPage (includes the signed-in focus=community-confirmation simple starter variant)
19. WhatsAppBridgePage
20. CommitmentsPage
21. DemandBoxPage (`/app/demand-box`; authenticated needs lifecycle owner, novice-first phone surface reviewed 2026-10-17; protected voice/reply/history pilot reviewed 2026-11-06)
22. AdminGsnHouseCampaignPage (`/app/command-center/gsn-campaigns`; platform-admin-only central GSN Spotlight publisher)
23. AdminTrustEventsPage (`/app/command-center/trust-events`; admin-only recent Trust Event evidence review)
24. AdminIncompleteLoansPage (`/app/command-center/incomplete-loans`; admin-only incomplete support attention queue)
25. AdminIdentityRiskPage (`/app/command-center/identity-risk`; admin-only identity evidence, recovery, and reconciliation review)
26. RevenueAllocationPage (`/app/command-center/revenue-allocation`; community-admin read-only allocation review with one-item lookup and closed evidence/navigation details; compact first surface reviewed 2026-10-26)
27. ExposureAdminPage (`/app/command-center/exposure`; selected-community platform-admin exposure and action-queue review; compact first surface reviewed 2026-10-26)
28. TrustAnalyticsPage (`/app/command-center/trust-analytics`; platform-admin selected-community Trust Event pattern reading with compact state-aware first action; reviewed 2026-10-26)
29. AdminTrustGraphPage (`/app/command-center/trust-graph`; platform-admin selected-community relationship-evidence fallback with an explicit unconnected community-graph boundary; reviewed 2026-10-26)
30. SystemOperationsPage (`/app/command-center/system-operations`; platform-admin live queue triage with one state-aware first action and closed operational details; reviewed 2026-10-26)
31. VaultControlPage (`/app/vault-control`; frozen owner-side two-slot private-offer activation, content, and block-scoped link control)
32. PipelineCreditPricingPage (`/app/command-center/pipeline-credit-pricing`; platform-admin-only Pipeline Credit conversion and versioned GSN service-price control)
33. PublicDiscoveryControlPage (`/app/shop-control/public-discovery`; owner-only product-by-product public publication preview, confirmation, pause, hide, withdrawal, and expiry control; direct shop links remain separate)
34. InstitutionClaimPage (`/app/institution-claim`; authenticated claimant screen for finding a registered institution, submitting one evidence-backed representative claim, seeing its state, and withdrawing a pending claim; authority remains behind default-off gates)
35. InstitutionOfficerAuthorityPage (`/app/institution-officer-authority`; authenticated role-aware screen for accepting or declining an officer invitation and, for an approved institution representative, inviting and ending certificate-verification officer authority)
36. InstitutionClaimReviewPage (`/app/command-center/institution-claims`; platform-admin-only one-claim-at-a-time queue with evidence context, required approval reference or rejection reason, and one explicit final decision action)
37. InstitutionCertificateVerificationRequestPage (`/app/institution-certificate-verification`; approved authenticated requester screen with institution search/preselection, one compact required-details card, collapsed optional details, one `Send verification request` action, and collapsed `My certificate checks`; backend lifecycle remains behind default-off gates)
38. InstitutionVerificationTaskPage (`/app/institution-verification-tasks`; approved authenticated authorised-officer screen with one private task at a time, four exact institution response meanings, collapsed optional private note, explicit one-time `Send institution response` action, quiet empty state, and notification handoff; backend lifecycle remains behind default-off gates)
39. InstitutionVerificationOutcomePage (`/verify/institution-certificate/:publicToken`; privacy-safe public certificate-result screen showing one institution response, approved reference fragment and dates, plain-language next step, disclaimer and one copy-link action; requester review stays authenticated inside My certificate checks)
40. InstitutionVerificationReviewPage (`/app/command-center/institution-verification-reviews`; platform-admin-only compact queue showing one open requester review at a time, collapsed private context, five exact resolution outcomes, required reason and one explicit resolve action that preserves original history)

## Current Repo Name Notes

The current frontend may still use legacy route/component names while the UX system is being normalized.
When implementing a spec, preserve existing route contracts unless the product owner explicitly approves a rename.

Known current aliases:
- CoverPage may currently be implemented at `frontend/src/pages/CoverPage.tsx`.
- SignInPage may currently be represented by `LoginPage`.
- AuthGatewayPage / SignUpChoicePage may currently be represented by entry or welcome pages.
- OwnerShopControlPage may currently be represented by `ShopControlPage`.
- Shop Diary is not a standalone registered screen in the current app. Its owner lane lives inside OwnerShopControlPage / `ShopControlPage`, and its visitor presentation lives inside ShopPage / `ShopGalleryPage`; this Shop Diary split is CLOSED/FROZEN as of 2026-10-08, with the exact live-update sharing bridge reviewed and re-frozen on 2026-10-15 and the bounded Shop Voice exception recorded on 2026-11-06. Voice does not create a new screen.
- Community Bulletin voice does not create a new screen. Recording and authenticated playback stay inside CommunityHomePage; detached public playback stays inside the existing CommunityNoticePage.
- TrustPassportPage may currently be represented by trust/identity pages.

Alias notes are migration aids, not permission to invent new screens.
Stale/unmounted source notes:
- `frontend/src/components/CommunityMarketplaceSpotlight.tsx` and `frontend/src/components/CommunityShopControlPanel.tsx` are stale/unmounted after Community Home CLOSED/FROZEN Phase 2. Do not revive them for Community Home; Shop Control/Public Shop own Spotlight/shop presentation.
- `frontend/src/pages/MarketplaceWorkspacePage.tsx` is not a registered screen and is not mounted by the current app routes. The canonical authenticated Marketplace screen is `MarketplacePage` at `/app/marketplace`; keep the workspace component treated as deprecated/stale source unless the owner explicitly revives it.
