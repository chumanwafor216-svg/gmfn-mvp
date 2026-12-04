# GSN Development Storage Governance and Recovery Audit

**Founder directive:** 25 November 2026  
**Audit completed:** 25 November 2026  
**Authority used:** read-only investigation and protocol preparation only  
**Destructive actions performed:** none

## 1. Executive decision

The immediate disk emergency has ended, but the development environment is not ready for unrestricted Spotlight work.

- `C:` is healthy and has `32.02 GiB` free (`34.39 GB` decimal) out of `237.12 GiB`.
- The three directed development roots physically occupy `68.671 GiB`: `.codex` `30.026 GiB`, `gmfn_mvp` `22.017 GiB`, and `C:\tmp` `16.628 GiB`.
- A conservative, non-overlapping recovery set can reclaim `18.891 GiB` without deleting Codex history, Docker data, dirty worktrees, Git history, or the canonical Spotlight checkout.
- No cleanup is authorised by this report. The recovery set requires explicit founder approval.
- Storage-intensive Spotlight implementation should remain paused until the approved cleanup is complete and free space is remeasured at or above the preferred `50 GiB` operating level.
- Spotlight commercial activation remains `NO-GO` independently of storage. The approved protocol still requires production measurement, commercial/accounting decisions, cohort authority, payment integration, and a separate release decision.

## 2. Measurement method and units

The audit used an NTFS allocated-size scanner in `tools/storage-governance.ps1`.

- `LogicalGB` is file content length divided by `1 GiB`.
- `AllocatedGB` uses the Windows allocated-size API, so sparse or compressed files are measured by physical allocation rather than apparent length.
- `UniqueAllocatedGB` de-duplicates NTFS hard links by volume and file ID.
- Reparse points and junctions are not followed. Their target storage is measured at the target path, preventing double-counting.
- The final directed-root scan ran with elevated read-only access and reported zero access errors.
- Values labelled `GiB` use powers of 1024. Decimal `GB` values are stated separately where useful.

## 3. Development integrity verification

### 3.1 Repository and Git

Confirmed repository:

- Path: `C:\Users\chukwuma pc\gmfn_mvp`
- Active branch: `codex/taxonomy-repair-readiness-20261122`
- Active commit: `dce5355d50370cc1add5d22c84c9a4cf2e2f6474`
- `origin/main`: `359b691ece9523ca95887cb34029ad465469a111` (`Improve Spotlight premium media presentation`)
- Active branch divergence from `origin/main`: 36 commits behind and 5 commits ahead.

There is no active merge, rebase, cherry-pick, revert, bisect, sequencer, or Git lock file.

`git fsck --full` completed successfully. It found thousands of dangling blobs, trees, and commits but no missing-object or corrupt-object failure. Those unreachable objects may contain recoverable interrupted work and are Category A until an archive/recovery decision is made. Do not run Git garbage collection or prune them.

The active root is dirty:

- 7 tracked files modified.
- 1,468 untracked files.
- The modifications include Spotlight media playback/rotation, Public Shop product contact/share controls, an audit update, and handoff notes.
- Large untracked staging and isolated-edit trees are present.

Registered worktrees were checked individually. Dirty worktrees that must remain protected include:

- the active root;
- `C:\tmp\gmfn-shop-product-preference`;
- `C:\tmp\gsn-o1bd-gate-20261004202234`;
- `.codex-worktrees\demand-box-phase1-release-verified`;
- `.codex-worktrees\demandbox`;
- `.codex-worktrees\spotlight-community-feed-fix`;
- `.worktrees\dashboard-neon-20261108`.

Additional unregistered or standalone dirty copies include `C:\tmp\o3b-isolated-4c7699f550fb41c2bb34bebfc1305888` and `C:\tmp\gmfn_spotlight_unified_review`. They are Category D until reconciled.

### 3.2 Spotlight implementation reconciliation

Confirmed facts:

- `origin/main` and the clean worktrees `codex/spotlight-unified-frame-20261125` and `codex/spotlight-unified-frame-review-20261125` all resolve to `359b691e`.
- The accepted measurement candidate `3256ad8dfe18873cd70b64ea9496b1196541a2b4` is an ancestor of current `origin/main`.
- Current `origin/main` adds later Public Shop and Spotlight presentation/engagement work after that measurement candidate.
- GitHub Actions run `45477836463` completed successfully for `359b691e`. It triggered the frontend Render API path and verified the public frontend URL and shell-cache policy. Backend deployment steps were correctly skipped because this revision did not require a backend deploy.
- The successful workflow is deployment evidence for the frontend commit. It is not evidence that paid Spotlight flags, merchant entitlements, or commercial release gates are enabled.

Protocol reconciliation:

- Slice 4A is technically complete in source and migration history.
- The measurement-only ticket is tied to exact revision `3256ad8d...`; current `origin/main` is later. A measurement run from current main needs a new exact-revision review/ticket rather than silently reusing the old SHA approval.
- The commercial release report says no current evidence supports activating real sales.
- Paid collection, Pipeline Credit spending, paid booking, customer promises, and commercial capacity remain unauthorised.

Recovery conclusion:

- Resume from the clean canonical worktree `.codex-worktrees\spotlight-product-engagement` at `359b691e`, not from the dirty active root.
- Preserve the dirty root and staging trees until their unique diffs are inventoried and either committed on a recovery branch, exported as reviewed patches, or deliberately rejected with founder approval.

### 3.3 Codex sessions and databases

- Active sessions: 821 files, `26.916 GiB`.
- Archived sessions: 1 file, `0.012 GiB`.
- Session dates span 15 April to 25 November 2026.
- 819 session files passed first/last JSON-record boundary validation.
- One 15 April file is zero bytes and appears to be an abandoned session start.
- The `10.434 GiB` session started on 19 November has three malformed trailing JSON records of 16 MiB, 2 MiB, and 6 MiB; the preceding 17 sampled records are valid. This is consistent with interrupted large writes and must be preserved for recovery, not truncated in place.
- `thread_history_1.sqlite` (`1.501 GiB`) passed SQLite `quick_check` using an immutable read-only snapshot.
- `logs_2.sqlite`, `state_5.sqlite`, `memories_1.sqlite`, `queue_1.sqlite`, and `goals_1.sqlite` passed read-only SQLite `quick_check`.

Codex history is broadly available, but the malformed tail means integrity is not perfect. Any archive must include the original bytes, a SHA-256 manifest, and a recovery note describing the three trailing records.

### 3.4 VS Code and interrupted writes

VS Code `1.147.0` starts and reports commit `8a14f0cc1b08d531eb83255ea3764ae22aa932b5`.

The 19 November updater logs show a successful update and cleanup. A later update is incomplete:

- current commit folder `8a14f0cc1b`: `0.811 GiB`;
- pending commit folder `661626d0e7`: `0.825 GiB`;
- `new_Code.exe` and `new_Code.VisualElementsManifest.xml` remain;
- `updating_version` remains;
- downloaded installer staging in `%TEMP%\vscode-stable-user-x64`: `0.269 GiB`.

VS Code and Windows recorded real write failures:

- repeated VS Code `ENOSPC` failures writing `globalStorage` between 24 and 25 November;
- Windows ESENT rejected updates because of low free disk space;
- Volsnap warned that shadow-copy storage could not grow and older restore points were deleted;
- Windows reported virtual memory minimum too low at 12:56 on 25 November and expanded the pagefile.

Do not delete either VS Code commit folder or pending executable until VS Code is closed and the update is deliberately completed or rolled back and relaunched successfully.

### 3.5 Dependencies after manual application removal

Present:

- Git `2.52.0`;
- Node `20.20.2` and npm `10.8.2`;
- Python `3.14.2` and pip `25.3`;
- global user packages for FastAPI, SQLAlchemy, Alembic, pytest, and psycopg;
- Docker CLI and Docker Desktop WSL distribution;
- GitHub CLI;
- FFmpeg;
- VS Code.

Missing or incomplete:

- active backend `.venv` is absent;
- active frontend `node_modules` is absent;
- npm cache is absent;
- pip cache is empty;
- standalone Playwright browser installation is absent;
- `psql` and `pg_dump` are not on `PATH`;
- `pytest` and `alembic` entry-point commands are not on `PATH`, although `python -m pytest` and `python -m alembic` can use the installed user packages;
- Docker daemon is stopped;
- rclone is downloaded but has no configured remote.

Several worktree `node_modules` entries are junctions. Three depend on `C:\tmp\gmfn-spotlight-replay\frontend\node_modules`; that clean worktree must remain until dependencies are rehomed or reinstalled. Several other junctions point to the now-missing active-root `frontend\node_modules` and are already broken.

No build or test was run because doing so would create files during a read-only recovery audit and the canonical frontend dependency tree is absent.

## 4. Root-cause analysis

The storage exhaustion was cumulative, not a single-cache incident.

1. Codex history grew to `30.026 GiB`, led by `26.916 GiB` of JSONL sessions and one `10.434 GiB` session.
2. Repository duplication grew to `22.017 GiB`, led by `13.022 GiB` of worktrees and `3.394 GiB` of generated test databases in the active backend root.
3. `C:\tmp` accumulated `16.628 GiB` of worktrees, isolated repositories, test copies, browser profiles, and staging directories.
4. Docker's WSL data disk occupies `23.757 GiB` physically. The daemon is stopped, so image/container/volume attribution is not yet available.
5. VS Code's interrupted update temporarily duplicated application payloads and retained installer staging.
6. Memory pressure caused Windows to expand the system-managed pagefile to `8.5 GiB`, consuming scarce remaining disk. This amplified the incident but was not the original cause.
7. Low space then caused application and system write failures, including malformed Codex session records, VS Code state failures, ESENT write rejection, and degraded shadow-copy retention.

## 5. Ranked storage consumption register

| Rank | Exact path | Physical size | Purpose | Last material write | Class | Potential recovery | Dependency / risk |
| --- | --- | ---: | --- | --- | --- | ---: | --- |
| 1 | `%USERPROFILE%\.codex\sessions` | 26.916 GiB | Codex conversation and tool history | 25 Nov | A/B mixed | up to 26.9 GiB after verified encrypted archive | One 10.434 GiB file has three malformed trailing records; never edit original in place. |
| 2 | `%LOCALAPPDATA%\Docker\wsl\disk\docker_data.vhdx` | 23.757 GiB | Docker images, layers, containers and volumes | 25 Nov | D | unknown | Docker daemon is stopped; databases or unique volumes may exist. |
| 3 | `gmfn_mvp\.codex-worktrees` | 10.014 GiB | Registered and staging worktrees | 25 Nov | A/C/D mixed | included in 15.497 GiB clean-worktree set | Three dirty worktrees; one unregistered baseline; keep canonical Spotlight worktree. |
| 4 | `gmfn_mvp\gmfn_backend` | 3.437 GiB | Backend source and generated test state | 23 Nov | A/C mixed | 3.394 GiB | 927 `test_*.db` files are regenerable; source is protected. |
| 5 | `gmfn_mvp\.worktrees` | 3.008 GiB | Registered worktrees and one standalone clone | 25 Nov | A/C/D mixed | included in clean-worktree set | One dirty detached worktree; standalone `shop-card-release` requires separate clone review. |
| 6 | `%APPDATA%\Code` | 2.151 GiB | VS Code state, crash data and caches | 25 Nov | A/B/C mixed | at least 0.789 GiB after close/review | `User` and `WebStorage` may contain state; caches are regenerable. |
| 7 | `%LOCALAPPDATA%\Programs\Microsoft VS Code` | 2.276 GiB | Current and pending VS Code versions | 25 Nov | D | about 1.046 GiB after update resolution | Do not delete during incomplete update. |
| 8 | `C:\tmp\o3b-isolated-4c7699f550fb41c2bb34bebfc1305888` | 1.869 GiB | Isolated Git checkout | 8 Oct | A/D | unknown | 8 tracked and 5 untracked changes. |
| 9 | `gmfn_mvp\tmp` | 1.547 GiB | Test and staging copies | 25 Nov | B/C/D mixed | unknown pending reconciliation | Includes recent media and seller-fix candidates. |
| 10 | `%USERPROFILE%\.codex\thread_history_1.sqlite` | 1.501 GiB | Codex thread index/history | 19 Nov | A | 0 | Integrity check passed; retain with session archive. |
| 11 | `%USERPROFILE%\.vscode\extensions` | 0.900 GiB | VS Code extensions | 8 Sep | A/C mixed | package-dependent | Some extensions may be removable, but not part of the first recovery phase. |
| 12 | `%LOCALAPPDATA%\dotslash` | 0.852 GiB | Tool package cache | 1 Jun | D | unknown | Confirm current Codex/tool dependency before removal. |
| 13 | `gmfn_mvp\.codex-clean-shop-integration-20261123` | 0.853 GiB | Standalone integration copy | 25 Nov | D | unknown | Not registered as a worktree; inspect unique state first. |
| 14 | `%LOCALAPPDATA%\OpenAI\Codex` | 0.683 GiB | Codex desktop/runtime data | 20 Sep | A/D | unknown | Separate from `.codex`; do not assume it is cache-only. |
| 15 | `%LOCALAPPDATA%\Temp\vscode-stable-user-x64` | 0.269 GiB | Pending VS Code installer | 25 Nov | D/C | 0.269 GiB after update resolution | Keep until successful update or rollback. |
| 16 | `C:\pagefile.sys` | 8.500 GiB allocated | Windows virtual memory | 25 Nov | A | 0 | System-managed; do not reduce as a cleanup tactic. |

The pagefile is listed outside the ranking because it is protected system allocation, not a cleanup candidate.

## 6. Proposed cleanup register

### Phase 1: target recovery set requiring founder approval

| Candidate | Class | Physical recovery | Preconditions | Rollback / recreation |
| --- | --- | ---: | --- | --- |
| 29 clean registered worktree checkouts | C | 15.497 GiB | Preserve the canonical `359b691e` Spotlight worktree; preserve every dirty worktree; preserve `C:\tmp\gmfn-spotlight-replay` because junctions depend on its `node_modules`; record branch, commit and path manifest. | Recreate with `git worktree add` from retained branch/commit refs. Do not delete branches. |
| `gmfn_backend\test_*.db` in active root, 927 files | C | 3.394 GiB | Confirm no test process is running; re-list exact files; retain any file that is not generated by the test harness. | Regenerated by the relevant tests. |
| **Conservative Phase 1 total** |  | **18.891 GiB** | Explicit approval required. | Expected free space becomes about `50.91 GiB` or more after remeasurement. |

The expected result exceeds the requested additional 18 GB and reaches the preferred reserve without touching historical sessions, Docker, Git objects, dirty work, or VS Code's incomplete update.

### Phase 2: only after Phase 1 verification

- Complete or roll back the VS Code update, then remove superseded update payloads through the updater/uninstaller path rather than manual folder deletion.
- Close VS Code and review regenerable caches under `%APPDATA%\Code`; preserve `User`, `WebStorage`, settings, state and logs needed for incident evidence.
- Start Docker only when authorised, run `docker system df -v`, inventory volumes and databases, and classify each object before any prune command.
- Reconcile standalone clean clones in `C:\tmp`; do not treat “clean Git status” as sufficient if a branch or remote recovery path is missing.

### Prohibited in the first cleanup

- no deletion or truncation of `.codex` sessions or SQLite databases;
- no `git gc`, reflog expiry, object prune, reset, checkout, or branch deletion;
- no removal of dirty worktrees or untracked staging trees;
- no Docker prune;
- no pagefile reduction;
- no cloud upload;
- no manual deletion inside the incomplete VS Code installation.

## 7. Secure cloud archive strategy

The founder reports a 100 GB Google storage subscription, but actual available capacity is not verified.

- The connected Google Drive tool exposes file operations but no quota endpoint.
- The downloaded rclone has no configuration or authenticated remote.
- Therefore neither total quota nor currently free cloud space can be truthfully claimed.

Recommended archive design after separate approval:

1. Connect a dedicated Google Drive remote and run a read-only quota check.
2. Exclude credentials such as `.codex\auth.json`, environment files, database credentials and raw sensitive database exports.
3. Use client-side encrypted, path-preserving transfer, preferably an rclone `crypt` remote over Google Drive, so a second 27 GiB local archive is not created.
4. Archive by bounded month or workstream batches, not one monolith.
5. Produce a plaintext manifest containing relative path, size, modification time and SHA-256; store the manifest inside the encrypted archive and a non-sensitive copy locally.
6. Verify with rclone cryptographic checking and a sample restore to a bounded temporary directory.
7. Compare restored SHA-256 values and demonstrate session readability.
8. Remove local originals only after founder approval, successful verification, and a final free-space check.

Active repositories, worktrees and live environments must remain outside ordinary cloud-sync folders.

## 8. Permanent operating protocol

### Thresholds

- `50 GiB` or more: preferred.
- `30-50 GiB`: normal with monitoring.
- `20-30 GiB`: warning; investigate before large operations.
- `10-20 GiB`: restrict builds, installs, Docker operations and archives.
- below `10 GiB`: suspend development writes and prioritise recovery.

Use the more conservative binary `GiB` interpretation for enforcement.

### Daily check

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\storage-governance.ps1 -Mode Check
```

### Pre-operation check

The guard automatically reserves `4 GiB` for possible pagefile expansion. Example for a build expected to need `5 GiB` while preserving a `30 GiB` post-operation floor:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\storage-governance.ps1 -Mode Check -OperationName "frontend build" -EstimatedPeakGB 5 -MinimumPostOperationGB 30
```

The projected free-space result deducts both the `5 GiB` operation estimate and the default `4 GiB` pagefile contingency. Override `-PagefileContingencyGB` only when a separately justified reserve is available.

### Weekly physical inventory

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\storage-governance.ps1 -Mode Inventory -Paths "$env:USERPROFILE\.codex","$env:USERPROFILE\gmfn_mvp","C:\tmp"
```

Record root totals and any path that grows by `2 GiB` or more week over week in the cleanup register. Do not schedule automatic deletion.

### Worktree lifecycle

1. Create a worktree only for an isolated need that cannot safely use an existing clean worktree.
2. Record path, branch, purpose, owner and expected removal date.
3. Before removal, verify tracked and untracked status, commit reachability, remote/upstream state and dependent junctions.
4. Remove only through `git worktree remove` after approval.
5. Keep branch deletion as a separate decision.

### Test artifact lifecycle

- Tests must use bounded temp roots and clean them after successful verification.
- Failed-test artifacts remain until the failure is understood, then enter the cleanup register.
- Generated databases must have a recognisable prefix and documented recreation path.
- Broad suites must run only after the pre-operation check passes.

### Incident response and rollback

If free space falls below `20 GiB` or `ENOSPC` appears:

1. Stop builds, installs, Docker writes, archive creation and large tests.
2. Capture free space, running processes, Git status and affected paths.
3. Do not reset or delete interrupted work.
4. Classify candidates A-D.
5. Recover Category C items only after explicit approval.
6. Remeasure after every cleanup batch.
7. Verify VS Code, Git, Codex sessions and the active application environment before resuming.

## 9. Readiness recommendation

### Spotlight development

**Current recommendation: conditional NO-GO for storage-intensive implementation.**

Small read-only planning and recovery work may continue. Implementation, dependency installation, large builds and broad test suites should resume only after:

1. Phase 1 cleanup is explicitly approved and executed.
2. Free space is remeasured at `50 GiB` or more.
3. Dirty worktree recovery evidence is preserved.
4. The clean `359b691e` Spotlight worktree is selected as the canonical base.
5. Dependencies are installed once in that canonical environment, with a pre-operation check.
6. Focused verification passes before broader suites.

### Spotlight release

- Current frontend production evidence points to `359b691e` and a successful exact frontend deployment workflow.
- The historical measurement-only ticket cannot be reused unchanged because its exact candidate SHA is older than current main.
- Commercial paid Spotlight remains `NO-GO` until the documented product, capacity, payment, accounting, privacy and operator gates are closed and separately authorised.

## 10. Authorisation boundary

This audit made no deletions, uploads, database mutations, Git history changes, commits, pushes, deployments, branch promotions, environment changes or Docker changes.

At audit completion, the next state-changing step was founder approval of the exact Phase 1 recovery set. The execution result is recorded below.

## 11. Phase 1 execution addendum

Founder authorisation was received later on 25 November 2026. Destructive execution was halted on its first unexpected Git removal failure.

| Item | Audited expectation | Actual result |
| --- | ---: | --- |
| Clean registered worktrees | 29 / 15.497 GiB | 2 safely removed; 8 excluded for unique ignored screenshots; 1 Git-deregistered path retained as a protected non-empty residue; 18 not attempted after halt. |
| Root `gmfn_backend\test_*.db` files | 927 / 3.394 GiB | 927 independently verified generated SQLite test files; 0 removed after the stop condition. |
| Total recovery | 18.891 GiB estimated | Displayed free space rose from `32.03 GiB` to `32.706 GiB` immediately after the stop and measured `32.703 GiB` at final documentation validation. |

`git fsck --full --no-dangling` passed, the active branch and HEAD remained unchanged, and all three affected branch references remain at their recorded commits. Spotlight remains NO-GO. The complete path-level execution and exclusion register is in `docs/GSN_PHASE1_STORAGE_RECOVERY_EXECUTION_2026-11-25.md`.
