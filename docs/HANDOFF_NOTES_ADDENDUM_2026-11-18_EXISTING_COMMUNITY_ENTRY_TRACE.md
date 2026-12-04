# Existing-community entry correction trace - 2026-11-18

- Owner correction: GSN has two existing-community arrival paths, `Join by
  invitation` and `Ask to join` by community-name search, plus the separate
  `Create Community` journey. Arrival path must remain separate from admission
  policy.
- Durable trace: `docs/GSN_EXISTING_COMMUNITY_ENTRY_TRACE_2026-11-18.md` maps
  frontend routes, backend records, GSN ID issuance, admission modes,
  notifications, Ask Community reuse boundaries, Create Community sequencing,
  tests, and the smallest safe implementation package.
- Confirmed working: invite entry, instant membership, reviewed requests,
  eligible-reviewer notifications, GSN ID issuance on approval, protected
  activation, existing-ID reuse, vote override, and the current atomic
  create-entry transaction.
- Confirmed gaps: there is no public-safe community-name search, no non-invite
  join-request intake, and no separate community opt-in setting for ask-to-join
  discovery. `/clans/join-requests` requires `invite_code`. The corrected
  Create Community sequence also does not exist; GSN ID and community creation
  currently occur in one backend transaction after the combined form.
- Admission-policy conflict requiring owner decision: current code supports
  standalone `admin_approval` and `community_vote` with optional
  `voting_admin_override`, while the correction describes admin override as
  following the voting path. No product meaning was silently removed or
  merged.
- Ask Community can contribute notification helper/audience patterns, but its
  authenticated DemandBox records cannot substitute for membership requests or
  governance decisions.
- Validation passed: seven focused backend tests, membership-admission audit,
  entry-flow polish audit, and the Pixel 5 invitation journey smoke. The
  by-name phone journey is blocked by the confirmed missing route/API/setting
  and was not falsely simulated as passing.
- No app code, schema, migration, production data, deployment, commit, or push
  was made. The supplied attachment contained unrelated browser-session and
  authentication material; none was copied into the repository, and the
  exposed session should be revoked or signed out.

