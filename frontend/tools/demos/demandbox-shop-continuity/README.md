# DemandBox to seller continuity demo

This is an isolated local study harness. It is not an application route and is
not included in the production build.

It compares both journeys from an already-visible DemandBox match:

- the current four-action path: `Open supply` → `WhatsApp` → `Chat` → simulated `Send`;
- the proposed two-action path: `Ask seller` → simulated `Send`.

For the complete supervised task, both variants then add one measured
`Back to request` action. The expected full-task totals are therefore five
actions for the current journey and three for the proposed journey.

The proposed match keeps `View Shop` available as an optional browsing route,
but opening the Shop is not required before contacting the seller.

The proposed path uses a local simulation of the existing authenticated
DemandBox trade-handoff response. It never trusts query text, opens WhatsApp,
writes analytics, creates an agreement, or creates a trade record.

## Run the automated verification

From `frontend`:

```powershell
node tools/smoke-demandbox-shop-continuity-demo.mjs
```

## Serve for a supervised novice study

From `frontend`:

```powershell
node tools/smoke-demandbox-shop-continuity-demo.mjs --serve
```

Open the printed local URL. Keep the browser developer tools closed and give
participants only this task:

> A matching seller is visible for your weekday school-transport request.
> Contact the seller about that product, then return to the request where you
> started. Stop when the local simulation confirms that the request is restored.

Alternate journey order between participants. Do not explain the controls.
The researcher may press `Assistance +1` whenever a prompt is required.

After each run, record:

- elapsed time shown by the demo;
- contact-action and full-task action counts;
- wrong turns;
- coordinator assistance;
- the three comprehension answers;
- participant preference after both variants.

The browser exposes local results at
`window.__GSN_CONTINUITY_DEMO_RESULTS__`. Nothing is transmitted or persisted.

## Safety scenarios

Use these local query parameters:

- `?view=single&variant=proposed&identity=anonymous&source=demand`
- `?view=single&variant=proposed&identity=non-owner&source=demand`
- `?view=single&variant=proposed&identity=invalid&source=demand`
- `?view=single&variant=proposed&identity=owner&source=demand&contact=unavailable`
- `?view=single&variant=proposed&identity=owner&source=generic`
- `?view=single&variant=proposed&identity=owner&source=spotlight`

Invalid, anonymous and non-owner DemandBox handoffs fall back to the ordinary
Shop contact path without exposing the request context. Generic Shop and
Spotlight visits retain the existing contact sequence. When seller contact is
unavailable, the demo does not manufacture a contact route or share request
details; it offers only Shop browsing and return to the request.
