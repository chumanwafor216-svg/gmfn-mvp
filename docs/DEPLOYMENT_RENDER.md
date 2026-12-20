# Render Deployment Guide

This repo is prepared for a first public pilot on:

- Render Static Site for `frontend`
- Render Web Service for `gmfn_backend`
- Render Postgres for the primary database
- Cloudflare R2 for object storage

The root [render.yaml](/abs/path/C:/Users/chukwuma%20pc/gmfn_mvp/render.yaml:1) is the main provisioning file.

## 1. Before provisioning

### Institutional document release gate

Before deploying a new or amended GSN ID Card, TrustSlip, Trust Passport,
Invoice & Transaction Agreement, or transaction evidence surface, apply the
existing Institutional Credential and Document Presentation Standard in
`docs/GSN_PRODUCTION_POLISH_STANDARD.md`. Do not create a competing document
protocol. The release evidence must show the authoritative original beside the
changed conversation/opened/download/print presentation where supported and
must record accuracy, privacy, mobile/desktop, sharing, and verification-boundary
checks. Founder approval of that visual evidence is required before the deploy
workflow is triggered.

Prepare these values:

- frontend public URL
- backend public URL
- Cloudflare R2 bucket credentials
- bank webhook secret if bank webhooks will be exposed publicly
- first admin email address

Use these templates:

- [frontend/.env.production.example](/abs/path/C:/Users/chukwuma%20pc/gmfn_mvp/frontend/.env.production.example:1)
- [gmfn_backend/.env.production.example](/abs/path/C:/Users/chukwuma%20pc/gmfn_mvp/gmfn_backend/.env.production.example:1)

## 2. Create the Render stack

1. Push the repo to GitHub.
2. In Render, create a new Blueprint deployment from this repository.
3. Render will read [render.yaml](/abs/path/C:/Users/chukwuma%20pc/gmfn_mvp/render.yaml:1) and provision:
   - `gmfn-frontend`
   - `gmfn-api`
   - `gmfn-postgres`

## 3. Fill the prompted environment variables

Render will prompt for the `sync: false` values.

### Frontend

- `VITE_API_BASE_URL`
  - set this to the public backend URL
  - example: `https://gmfn-api.onrender.com`

### Backend

- `GMFN_CORS_ORIGINS`
  - set this to the public frontend URL
  - example: `https://gmfn-frontend.onrender.com`
  - if you later add a custom domain, update it to that domain

- `GMFN_WEBHOOK_SECRET`
  - required if public bank webhook endpoints will be used

- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_BUCKET_NAME`

### Phone verification activation

The checked-in Blueprint deliberately keeps:

- `GMFN_ENTRY_PHONE_DELIVERY=registration-only`
- `GSN_PHONE_VERIFICATION_ENABLED=0`

This prevents the public service from exposing preview OTPs or claiming SMS
delivery before the paid provider rail is ready.

To activate Twilio Verify, configure these values on `gmfn-api` without
committing their values:

- `TWILIO_ACCOUNT_SID` and `TWILIO_AUTH_TOKEN`, or a restricted
  `TWILIO_API_KEY` and `TWILIO_API_SECRET`
- `TWILIO_VERIFY_SERVICE_SID`
- `GSN_PIPELINE_CREDIT_ACCOUNT_ID_PHONE_SMS_OR_VERIFY_DELIVERY`
- `GSN_PIPELINE_CREDIT_COST_PHONE_SMS_OR_VERIFY_DELIVERY`
- `GSN_PIPELINE_CREDIT_ACCOUNT_ID_STORAGE_CLOUDFLARE_R2_PRESIGNED_UPLOAD`
- `GSN_PIPELINE_CREDIT_COST_STORAGE_CLOUDFLARE_R2_PRESIGNED_UPLOAD`

Then enable the controls together:

- `GSN_PAYMENT_OPERATIONS_ENABLED=1`
- `GSN_PHONE_VERIFICATION_ENABLED=1`
- `GSN_PHONE_VERIFICATION_PROVIDER=twilio_verify`
- `GMFN_ENTRY_PHONE_DELIVERY=sms`

`sync: false` Blueprint entries prompt only when a service is first created;
for this existing service, set or rotate the values in the Render Dashboard.
Save-and-deploy the API, then check the admin-only
`/system/diagnostics/api-readiness` response. Do not run a paid controlled-phone
test unless `phone.sms_or_verify` reports `live_ready`. A provider failure after
the Pipeline Credit debit may still incur provider cost, so retain the audit
row and do not describe the debit as proof of delivery.

## 4. Deploy behavior already configured

The backend service is configured to:

- install Python requirements
- run `alembic upgrade head` before deploy
- start with `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- use a persistent disk mounted at `/var/data/gmfn-uploads`

The frontend service is configured to:

- run `npm ci && npm run build`
- publish `frontend/dist`
- rewrite all SPA routes to `/index.html`

## 4.1 Pilot deploy trigger rule

During the live pilot, verified jobs accumulate into a coherent release batch.
Do not push or deploy each successful job independently. After the combined
batch passes its relevant checks, the product owner must explicitly approve it
for publication before it is promoted to `main` or sent to Render.

The repo also includes `.github/workflows/render-deploy.yml` so GitHub can
trigger Render from a manual workflow dispatch. A `main` push alone does not
trigger this workflow and must not be reported as a deployment.
This workflow does not store Render credentials in code. It expects these
GitHub repository secrets:

- `RENDER_FRONTEND_DEPLOY_HOOK_URL`
  - Render deploy hook URL for `gmfn-frontend`
  - required for direct frontend deploy triggering
- `RENDER_API_KEY`
  - Render API key for the workspace
  - used as a fallback if the frontend deploy hook secret is missing
  - used for backend deploys when available so the workflow can deploy the
    exact GitHub commit SHA for `gmfn-api`, instead of relying only on a deploy
    hook tied to whatever branch/service Render has configured
  - the workflow triggers `gmfn-frontend` through Render service
    `srv-d7h4oe9f9bms739lhh9g`
- `RENDER_API_SERVICE_ID`
  - optional Render service ID for `gmfn-api`
  - if omitted and `RENDER_API_KEY` is configured, the workflow attempts to
    discover the `gmfn-api` service by name before falling back to the deploy
    hook
- `RENDER_API_DEPLOY_HOOK_URL`
  - Render deploy hook URL for `gmfn-api`
  - store only as a GitHub Actions secret; never store a deploy hook URL as an
    ordinary Actions variable
  - legacy only; do not use it for backend-impacting deploys during the pilot
    because the hook has accepted requests while `gmfn-api` continued serving
    stale backend code
  - if exposed, use **Regenerate Hook** in the Render service dashboard, replace
    the Actions secret directly, and remove any ordinary variable without
    printing or invoking either URL

The active `gmfn-frontend` Render service should track `main`. A temporary
workflow mirror to `feature/vault-shops` was used during pilot recovery when
Render was still connected to that older branch, but it has been removed after
the product owner confirmed the Render service was changed to `main`. Keep the
workflow on read-only contents permission unless a future deployment recovery
explicitly requires a branch write.

When `RENDER_API_KEY` and `RENDER_FRONTEND_SERVICE_ID` are configured, the
workflow uses only the exact-commit Render API path. It first reuses an existing
active or live deploy for the same commit so a repeated workflow dispatch does
not spend another frontend build. The deploy hook is a fallback only when the
API path is unavailable; the two frontend trigger paths must never run in the
same workflow execution. If neither credential path is available, the workflow
warns and does not claim a direct Render deployment.

Backend-impacting deploys also run a live API identity-contract check against
`https://gmfn-api.onrender.com/openapi.json` and a public community verification
payload check against `/verify/community/GSN-C-000001`. The check must find the
signed-in identity routes used by Trust Passport / Identity Integrity, the GB
sort-code fields used by payout details, and a trimmed public community
verification response that does not expose protected-category inventory:

- `/entry/signed-in/phone/start`
- `/entry/signed-in/phone/confirm`
- `/entry/signed-in/official-id/record`
- `/entry/signed-in/identity-photo/record`
- `/withdrawal-destinations/me`
- `WithdrawalDestinationIn.sort_code`
- `WithdrawalDestinationIn.bank_sort_code`
- no `hidden_by_design` field or protected-category terms such as full member
  lists, raw phone numbers, sponsor details, internal disputes, private relay
  contacts, or internal trust history in the public community verification
  response

If the deploy hook is accepted but this check fails, the API service is still
serving an older backend build or the wrong Render service/branch. Do not ask
the pilot phone to retest identity completion or public community QR privacy
until the live contract check passes.

Backend-impacting deploys now require the Render API path. Configure
`RENDER_API_KEY` and preferably `RENDER_API_SERVICE_ID` so the workflow sends
`commitId` with the exact GitHub SHA. A hook-accepted message is only a request
receipt; it does not prove that the live API is running the new backend code.
If those secrets are missing, deploy `gmfn-api` manually from the Render
dashboard and run `npm --prefix frontend run audit:live-api-identity-routes`
before asking for phone retesting.

## 4.2 Active pilot deploy protocol

For the active pilot, completed jobs follow this batch release protocol:

1. Commit each successful job locally without triggering Render.
2. Accumulate a coherent batch and exclude failed, incomplete, or unverified
   jobs.
3. Run the relevant checks against the final combined batch.
4. Obtain explicit product-owner approval to publish that batch.
5. Push the working branch and fast-forward `main` to the same verified batch
   commit.
6. Manually dispatch `Trigger Render Deploy` exactly once for that commit SHA.
7. Confirm one of these deployment evidence points:
   - `Trigger frontend deploy hook fallback` completed successfully;
   - `Reuse or trigger exact frontend deploy through Render API` completed
     successfully;
   - Render auto-deploy is confirmed in the Render dashboard;
   - an owner-provided Render deploy hook was triggered out of band and returned
     a deploy id.
8. Report the branch, commit SHA, GitHub Actions run, and Render deploy evidence.

An urgent production outage or security repair may bypass the accumulation
wait, but not validation, owner approval, exact-SHA deployment, or evidence.
Never start a second deploy merely because the workflow was dispatched again;
reuse an active or live deployment for the same SHA.

Never commit Render deploy hook URLs, API keys, or other deployment credentials
to this repository. If a deploy hook is shared in chat for immediate pilot
recovery, use it only as a one-time secret trigger and record only the returned
deploy id, not the hook URL.

## 4.3 Render parity / drift check

The pilot phone should normally test Render, not the developer laptop. A local
phone URL such as `192.168.x.x:5173` can prove a UI repair works locally, but it
does not prove the public pilot has received it.

Before treating a production screenshot as a new bug, confirm whether it is one
of these states:

- **Local only**: corrected in the worktree but not committed or pushed.
- **Pushed, not deployed**: committed to GitHub but no Render deploy evidence.
- **Deploy requested**: workflow/manual deploy started, but live Render has not
  been checked yet.
- **Render confirmed**: live Render is serving the corrected build.

For every publish report, include:

- branch and commit SHA;
- whether the relevant worktree was clean or which files remained local-only;
- GitHub Actions run id or Render deploy id when available;
- whether the owner's Render screenshot is expected to match local testing yet.

If local testing shows the correction but Render does not, call it deployment
drift until the corrected commit is proven live on Render. Do not keep redesigning
or re-fixing the same screen until the deploy path is checked.

## 5. Promote the first real admin

After a real user account is created in production, promote it with:

```bash
cd gmfn_backend
python set_admin.py --email you@example.com
```

If the account is easier to identify by GSN ID or verified phone number, use
one of:

```bash
cd gmfn_backend
python set_admin.py --gmfn-id GSN-U-63655DE6
python set_admin.py --phone +447903165266
```

Provide exactly one of `--email`, `--gmfn-id`, or `--phone`.

The script now uses the active configured database instead of a local SQLite path:

- [gmfn_backend/set_admin.py](/abs/path/C:/Users/chukwuma%20pc/gmfn_mvp/gmfn_backend/set_admin.py:1)

## 6. Immediate post-deploy checks

Check these first:

1. frontend loads
2. login works
3. authenticated routes reach the API
4. uploads resolve under `/uploads/...`
5. `/health` returns `ok: true`
6. admin command centre is reachable only for admin users
7. `alembic upgrade head` completed successfully in deploy logs
8. for Trust Passport / TrustSlip opening-speed work, run
   `npm --prefix frontend run audit:live-trust-first-paint` against the deployed
   frontend before asking for phone retesting

## 7. Important deployment assumptions

- production must run with `GMFN_DEV_MODE=0`
- local or explicitly isolated test environments may use
  `GMFN_ENTRY_PHONE_DELIVERY=preview`; a public production pilot must not use a
  visible preview code as proof of phone possession
- production stays `registration-only` until the complete Twilio Verify and
  Pipeline Credit activation sequence above passes; live public SMS must remove
  preview/manual mode
- production must set `DATABASE_URL`
- production must set `GMFN_SECRET_KEY`
- uploads use the Render persistent disk through `GMFN_UPLOADS_DIR=/var/data/gmfn-uploads`
- the API blueprint keeps `GMFN_ENABLE_RECONCILIATION_LOOP=0`; move reconciliation to a worker or cron before enabling background mutation again

## 8. When to change the blueprint

Change [render.yaml](/abs/path/C:/Users/chukwuma%20pc/gmfn_mvp/render.yaml:1) if any of these happen:

- backend needs more than `starter` compute
- Postgres needs to move beyond `basic-1gb`
- you separate reconciliation into a worker or cron
- you move frontend hosting away from Render Static`r`n