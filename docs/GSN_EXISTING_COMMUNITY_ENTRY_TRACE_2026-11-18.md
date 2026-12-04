# GSN Existing Community Entry Trace - 2026-11-18

## Owner correction

GSN has two ways to join an existing community and one way to create a
community:

1. Join by invitation.
2. Ask to join by finding a community by name.
3. Create a new community.

How a person arrives must remain separate from how the selected community
decides admission.

## Confirmed current implementation

### Join by invitation

- Public routes `/join/:code`, `/start/join/:code`, `/start/invite/:code`, and
  `/invite/:code` all resolve to `JoinEntryPage`.
- The page previews the invite, resolves the community and inviter, collects a
  new applicant's name, phone, and country once, and reuses a signed-in GSN
  identity when one exists.
- `POST /clans/join-requests` requires an invite code and creates the existing
  join-request record.
- Instant admission immediately approves the request and creates membership.
  A new applicant receives a GSN ID during that approval and continues through
  protected account activation.
- Reviewed admission keeps the request pending. The GSN ID is issued only when
  `_approve_join_request` approves the request, after which the protected
  activation continuation becomes available.
- Review notifications go to active eligible reviewers and open the exact
  community join-request workspace.

### Ask to join by community name

This journey is not implemented.

- `/join` currently renders the invite page without an invite and reports that
  an invite code or join link is needed.
- There is no public-safe community-name search route for membership intake.
- There is no non-invite join-request endpoint. `POST /clans/join-requests`
  rejects a request when `invite_code` is absent.
- The community model has no distinct setting for whether a community accepts
  ask-to-join discovery. Reusing `allow_public_invite_link` would incorrectly
  merge invitation availability with name-search discoverability.
- The existing `ClanJoinRequest.invite_id` is nullable, so the current request,
  vote, decision, activation, and notification records can support a non-invite
  origin after the intake contract is added.

### Create Community

- `/create` resolves to `CreateEntryPage`.
- The current page collects community setup, extended personal details, email,
  and password before `POST /entry/create` completes the transaction.
- The backend issues the founder's GSN ID and creates the community in the same
  `POST /entry/create` transaction.
- This does not match the corrected target sequence of name and phone, GSN ID,
  immediate sign-up, then community-name and setup details.
- Changing the sequence is not a screen-only reorder. The current backend
  contract creates the identity and community atomically, so splitting the
  journey needs a resumable founder-identity/setup contract and abandonment
  handling.

## Admission-setting finding

The current backend supports:

- `instant_invite`;
- standalone `admin_approval`;
- `community_vote`, with `voting_admin_override` as an optional modifier.

Admin override is therefore implemented as part of voting, but GSN also exposes
a separate standalone admin-approval mode. The owner correction describes the
admin-override case as following the voting path. The product owner must decide
whether standalone `admin_approval` remains a supported fourth/legacy decision
policy or is retired from new configuration while retained for compatibility.
No implementation should silently choose between those meanings.

## Ask Community reuse audit

The current DemandBox/Ask Community machinery is useful only in parts:

- it can calculate a community-scoped recipient audience;
- it can create in-app notifications with exact action routes;
- it can prevent duplicate recipient notifications.

It cannot be reused as the membership intake itself:

- posting requires an authenticated current member;
- it creates `MarketplaceRequest`, not `ClanJoinRequest`;
- its normal audience is visible community members, not necessarily the exact
  eligible join reviewers;
- it does not apply admission policy, voting, approval, membership creation,
  GSN ID issuance, or protected activation.

The safe reuse boundary is the notification helper and audience-pattern code.
The membership request, decision, and admission must remain in the existing
join-request domain.

## Smallest safe implementation package

1. Add a distinct community setting such as `accepts_join_requests` or
   `discoverable_for_join_requests`; default it off for existing communities.
2. Add a public-safe name search returning only opted-in communities and only
   the community name, public description, stable public reference, and current
   admission explanation.
3. Add a non-invite join-request intake that records an origin such as
   `community_search`, reuses `ClanJoinRequest`, and applies the community's
   current admission setting rather than an invite snapshot.
4. Reuse existing approval, voting, reviewer notification, GSN ID issuance,
   membership, status, and protected activation code.
5. Extend `/join` to show `Ask to join a community` when no invite code is
   present while preserving the existing invitation presentation for coded
   routes.
6. Add phone tests with two separate browser contexts approaching the same
   community: one by personal invitation and one by name search.
7. Split Create Community only after a resumable founder identity/setup API is
   approved; do not fake the corrected sequence by visually reordering the
   current atomic submission.

## Validation performed

- Seven focused backend tests passed for instant admission, one-part names,
  admission-policy changes, explicit vote override, existing pending vote
  override, create-entry governance, and create-entry phone/login continuity.
- `audit:membership-admission-policy` passed.
- `audit:entry-flow-polish` passed.
- `smoke:invitation-journey-review` passed on a Pixel 5 browser profile after
  rerunning outside the Windows sandbox because Vite/esbuild could not spawn
  inside it.
- The source/route gap check found no ask-to-join-by-name implementation, and
  confirmed that the current join endpoint requires `invite_code`.

## Truth boundary

No screen, backend route, schema, migration, production data, or deployment was
changed during this trace. The invitation journey is tested and working. The
ask-to-join journey and the corrected Create Community sequence remain
unimplemented.

