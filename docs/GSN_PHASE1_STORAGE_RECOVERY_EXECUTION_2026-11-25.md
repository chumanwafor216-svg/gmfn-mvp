# GSN Phase 1 Storage Recovery Execution Record

Date: 25 November 2026  
Authority: Founder conditional authorisation dated 25 November 2026  
Execution status: **HALTED ON SAFETY CONDITION**

## 1. Outcome

The authorised recovery target was not reached. Preservation controls overrode the recovery target as directed.

- Baseline displayed free space: `32.03 GiB`.
- Immediate post-stop free space: `35,118,137,344` bytes, or `32.706 GiB`.
- Final documentation-check free space: `35,115,012,096` bytes, or `32.703 GiB`.
- Net displayed recovery at final validation: approximately `0.673 GiB`. The exact attribution cannot be separated safely because the third Git removal partially changed its checkout before returning an error, the baseline tool output was rounded to two decimal places, and normal system writes continued after the stop.
- Worktrees safely removed: `2`.
- Worktree removal that failed and was preserved as residue: `1`.
- Worktrees excluded after enhanced evidence review: `8`.
- Approved worktrees not attempted after the stop condition: `18`.
- Generated root test databases removed: `0` of `927`.
- Cloud uploads, Git pruning, branch deletion, commits, pushes, deployments and production changes: `0`.

## 2. Baseline verification

Immediately before removal, all 29 audited worktree candidates were rechecked for registration, repository association, branch or detached HEAD, lock state, staged changes, unstaged changes, untracked files, ignored files and reference recoverability.

The enhanced ignored-file check found evidence that the original ordinary-clean classification had concealed:

- `41` ignored screenshot or screenshot-metrics files;
- `38,973,857` bytes of unique visual evidence;
- no hash-identical copy of those 41 files in any retained registered worktree.

Eight worktrees were therefore excluded before execution. The remaining candidate checks found no running Python, Node, Git, Docker, pytest, Uvicorn or Alembic process; no process command line referencing a selected candidate; no locked worktree; and no inbound reparse-point dependency targeting a selected candidate.

The four selected detached HEADs were each ancestors of between 43 and 99 preserved local or remote references. No branch or reference was deleted.

## 3. Successful Git-supported removals

| Path | Branch | HEAD | Result |
| --- | --- | --- | --- |
| `C:\tmp\gmfn-free-pilot-governance-successor` | `codex/free-pilot-governance-successor` | `938b4e74d6c4b4340d9b6eef239c4397e7b3bf24` | Removed by `git worktree remove`; path absent; branch preserved at the same commit. |
| `C:\tmp\gmfn-spotlight-permission-successor` | `codex/spotlight-permission-successor` | `938b4e74d6c4b4340d9b6eef239c4397e7b3bf24` | Removed by `git worktree remove`; path absent; branch preserved at the same commit. |

## 4. Stop condition and preserved residue

The third command targeted:

- Path: `C:\tmp\gmfn_demand_voice`
- Branch: `codex/demand-box-voice-pilot`
- HEAD: `a0d304bb94f5e109af547831f9d266ed775259fb`

The immediate pre-command checks confirmed the expected HEAD, a zero-entry staged/unstaged/untracked status, no lock, and preserved containing references. Git then returned:

```text
error: failed to delete 'C:/tmp/gmfn_demand_voice': Directory not empty
```

Execution stopped immediately. No manual filesystem deletion was attempted.

Git had removed the worktree registration and `.git` marker but left the directory in place. The residue is protected and currently contains:

- `2,061` files;
- `529,375,725` logical bytes;
- `1,665` files and `472,848,367` bytes matching paths tracked at the preserved HEAD;
- `396` files and `56,527,358` bytes not tracked at that HEAD, consisting of PID-named SQLite test databases and Python bytecode/cache artifacts;
- tracked environment, freeze-point and backup/archive paths, whose contents were not opened or printed.

The branch remains present at the exact HEAD. The residue must not be manually deleted, overwritten or re-registered without a separate recovery decision.

## 5. Evidence exclusions

These candidates were clean by ordinary Git status but were excluded because ignored files contained unique visual development evidence:

| Path | HEAD | Unique evidence | Bytes | Disposition |
| --- | --- | ---: | ---: | --- |
| `C:\tmp\gmfn-next-empty-shop-block` | `f6d13706f556dc4a7cc54124463345e62232bb4b` | 3 screenshots | 3,166,577 | Retained. |
| `C:\tmp\gmfn_demandbox_voice_submit_fix` | `d7d0fa7e600606c92aa709d76f45b3719c84191d` | 23 screenshot/metrics files | 19,666,459 | Retained. |
| `.codex-worktrees\dashboard-neon` | `6a110bfc981fa43ed6c410381afa2074db4dee92` | 2 screenshots | 1,759,267 | Retained. |
| `.codex-worktrees\public-shop-owner-block-cleanup-local` | `39b6da4fdca3c0c5f28ef9066e7bdae660418cb3` | 4 screenshots | 3,654,531 | Retained. |
| `.codex-worktrees\shop-visitor-audio-persistence` | `4e114887aad9257f26a108f57dcc031da9fa4e56` | 1 screenshot | 2,075,791 | Retained. |
| `.codex-worktrees\three-plus-shortcuts-local` | `073c0c19cf749b8d6f03aff7d125ac4367fe5080` | 4 screenshots | 3,570,608 | Retained. |
| `.worktrees\deploy-outstanding-20261110` | `813cdf82ba4f36647cea627523796e5e89bdc3e8` | 3 screenshot/metrics files | 2,898,060 | Retained. |
| `.worktrees\shop-diary-owner-plus` | `bbd527fe25e2044ae88a5ebb616a6ca98dcdb3bb` | 1 screenshot | 2,182,564 | Retained. |

No evidence file was moved or copied as a workaround because the founder directive required exclusion when unique evidence was present.

## 6. Not attempted after halt

The following 18 approved candidates were not removed after the stop condition:

- `C:\tmp\gmfn-enugu-cdw-adoption-pilot`
- `C:\tmp\gmfn_security_deploy`
- `.codex-worktrees\assisted-activation-pilot`
- `.codex-worktrees\community-confirmation-neon`
- `.codex-worktrees\demand-box-phase1-release`
- `.codex-worktrees\marketplace-member-row`
- `.codex-worktrees\member-purchase-link-local`
- `.codex-worktrees\permanent-mobile-tab-rail`
- `.codex-worktrees\pipeline-credit-profile-local`
- `.codex-worktrees\spotlight-controlled-local`
- `.codex-worktrees\spotlight-credit-profile-successor`
- `.codex-worktrees\spotlight-owner-visibility-local`
- `.codex-worktrees\stripe-member-credit-link-local`
- `.worktrees\join-single-name-deploy`
- `.worktrees\next-empty-shop-block`
- `C:\Users\chukwuma pc\gmfn_mvp_freeze_pre_vault`
- `C:\Users\chukwuma pc\gmfn_mvp_latest_committed`
- `C:\Users\chukwuma pc\gmfn_mvp_pre_dashboard_shield`

## 7. Generated database disposition

All `927` authorised root files remain present. Before the halt they were verified as:

- exact `gmfn_backend\test_*.db` matches;
- `3,643,793,408` bytes, or `3.394 GiB`;
- all Git-ignored;
- all valid SQLite files with the SQLite 3 header;
- all exclusively openable, with no lock failure;
- no adjacent WAL or SHM files;
- generated by the PID-based pytest fixture in `gmfn_backend\tests\conftest.py`.

They were not removed because the global stop condition had already triggered.

## 8. Git and repository continuity

- `git fsck --full --no-dangling` completed successfully after the stop.
- Active root HEAD remains `dce5355d50370cc1add5d22c84c9a4cf2e2f6474`.
- Active branch remains `codex/taxonomy-repair-readiness-20261122`.
- The two removed worktree branches and the failed candidate branch remain at their exact recorded commits.
- `git worktree prune --dry-run --verbose` reported no pending prune action.
- Registered worktree count is now `35`, down from `38`; this includes the two successful removals and the failed candidate's Git deregistration.
- No Git object, reflog, branch, tag or dangling recovery evidence was pruned.

## 9. Revised Spotlight readiness

**Spotlight implementation remains NO-GO.**

Reasons:

1. Free space is approximately `32.703 GiB`, below the preferred `50 GiB` operating reserve.
2. The recovery target was not achieved.
3. A failed Git-supported removal left a protected, deregistered residue requiring a separate recovery decision.
4. Eight candidates contain unique visual development evidence and cannot be treated as disposable clean worktrees.
5. The earlier exact-revision measurement and commercial release gates remain unchanged.

Read-only planning may continue. Do not resume dependency installation, broad builds, broad test suites, Spotlight implementation, release activation or deployment automatically.

## 10. Authorisation boundary

Destructive execution is stopped. A future attempt requires a revised founder decision that explicitly addresses:

- preservation or recovery treatment for `C:\tmp\gmfn_demand_voice`;
- whether the 927 independently verified root test databases may be handled as a separate batch after this halt;
- whether unique screenshots should remain in place or be archived under a separately approved evidence-preservation protocol;
- a revised worktree removal method that anticipates Windows junctions and non-empty-directory failure without resorting to manual deletion.
