# DemandBox seller-response simplification study

This is an isolated local design investigation. It is not an application route
and is not included in the production build.

The study adds three optional helpers to a local representation of the existing
DemandBox private response composer:

- `I can help.`
- `Unavailable.`
- `I need more details.`

Selecting a helper only fills the ordinary editable text area. It never sends
automatically and does not create an availability status, agreement, payment,
Protected Trade record or TrustSlip evidence.

The study also demonstrates that a seller can ignore the helpers and send
ordinary text or a simulated ordinary voice reply. The customer preview shows
the same response after the local Send action.

## Run the automated verification

From `frontend`:

```powershell
node tools/smoke-demandbox-seller-response-demo.mjs
```

## Serve for founder or novice review

From `frontend`:

```powershell
node tools/smoke-demandbox-seller-response-demo.mjs --serve
```

The printed URL opens the authorised responder scenario. Safety scenarios are:

- `?role=requester-no-reply` — the requester cannot initiate until a member responds;
- `?role=unrelated` — an unrelated user cannot see the request or composer.

Nothing is transmitted or persisted. The browser exposes local state at
`window.__GSN_SELLER_RESPONSE_DEMO__` for automated verification.
