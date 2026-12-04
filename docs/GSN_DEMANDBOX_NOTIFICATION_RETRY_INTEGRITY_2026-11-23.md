# GSN DemandBox Notification Retry Integrity Note

**Date:** 23 November 2026  
**Status:** Investigation and regression-test proposal only  
**Repair authority:** Not authorised

## Finding

The private DemandBox reply and its recipient notification are committed in two
separate database transactions.

Current order in `create_request_response()`:

1. Create the `MarketplaceRequestResponse` row.
2. Create any voice attachment and `response_added` activity row.
3. Commit those records.
4. Call `create_notification()` for the recipient.
5. `create_notification()` performs a second commit for the notification row.

If step 5 fails at the database-notification stage, the reply remains saved but
the recipient notification may be absent. A client retry using the same
`client_response_id` returns the already-saved response before reaching the
notification creation call, so that retry does not restore the missing
notification.

This finding does not apply to a failure of web-push delivery after the
notification row has been saved. Web push is already best-effort and the
in-application notification row remains authoritative.

## Current implementation references

- Reply idempotency lookup and early return:
  `gmfn_backend/app/api/routes/demand_box_interactions.py:307`
- Reply transaction commit:
  `gmfn_backend/app/api/routes/demand_box_interactions.py:378`
- Notification creation after the reply commit:
  `gmfn_backend/app/api/routes/demand_box_interactions.py:386`
- Notification service commit and best-effort push:
  `gmfn_backend/app/services/notification_service.py:31`

## Existing test coverage

`test_private_response_exchange_and_linked_repost` currently verifies the
normal successful path:

- private reply creation;
- requester/responder visibility;
- unrelated-member privacy;
- voice deletion authority and tombstone behaviour;
- notification recipient and safe message content;
- owner reply and request fulfilment;
- linked repost behaviour.

Reference:
`gmfn_backend/tests/test_demand_box_voice_and_responses.py:347`

The test does not inject a failure between the reply commit and notification
commit, and it does not retry the same `client_response_id` after that failure.

## Proposed regression test

Add a focused test named approximately:

`test_private_response_retry_restores_missing_notification_without_duplicate_reply`

The test should:

1. Create a visible open DemandBox request.
2. Monkeypatch notification creation so the first notification database write
   fails after the reply has been committed.
3. Submit a response using a stable `client_response_id`.
4. Confirm exactly one response row exists and no recipient notification exists.
5. Restore normal notification creation.
6. Retry the same response with the same `client_response_id`.
7. Confirm the retry succeeds without a second response row.
8. Confirm exactly one correctly addressed `demand_response` notification now
   exists and points to the original request.
9. Retry once more and confirm neither the response nor notification duplicates.

This proposed test should fail against the current implementation at step 8.
That failure would demonstrate the defect without changing production code.

## Repair direction for later approval

The smallest robust repair should preserve reply idempotency while making the
in-application notification recoverable. Two approaches require evaluation:

1. Add the reply and notification row to one transaction, then perform web push
   only after that transaction succeeds.
2. Add an idempotent `ensure response notification` operation that runs for both
   newly created and already-existing responses.

The second approach needs a durable notification deduplication authority; a
message-text lookup would be too fragile. No repair, migration or new
deduplication field is authorised by this note.

## Boundaries

- A private reply remains a message, not an agreement.
- No `terms.agreed` event should be surfaced as bilateral consent.
- No Protected Trade record should be created automatically.
- No production code, schema or deployment change is authorised.
