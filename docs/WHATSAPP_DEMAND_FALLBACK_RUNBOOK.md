# GSN WhatsApp notification fallback

**Status:** implemented locally, provider disabled by default
**Date:** 10 December 2026

## What this does

GSN keeps the existing in-app Notification row as the source of truth. An authenticated member can opt in to a delayed WhatsApp reminder for a serious notification. The current serious policy covers direct messages already accepted by the chat authorization path, demand responses and tagged enquiries, approval and verification decisions, support-case changes, community confirmations, guarantor and loan events, and ROSCA/pool financial events. Routine announcements, product updates, assistant nudges, and chat requests or declined/blocked states are not eligible.

The reminder is queued only when all of these are true:

- the notification kind is in WHATSAPP_SERIOUS_NOTIFICATION_KINDS in gmfn_backend/app/services/whatsapp_notification_service.py;
- the member has a verified phone_e164 number;
- the member turns on WhatsApp alerts in the existing settings page;
- the notification is still unread when the fallback worker is ready to send it.

The default delay is five minutes. Reading the notification cancels the queued fallback. A read notification is never sent again by this path. The worker also backfills eligible unread notifications created by a transaction that committed after notification creation.

## Provider boundary

The first provider adapter is the Meta WhatsApp Cloud API. It is fail-closed: no credentials, no template, or no public app URL means no outbound request. The adapter is isolated in `gmfn_backend/app/services/whatsapp_notification_service.py`, so a different provider can be added without changing Demand or notification creation.

The configured Meta template must accept three body parameters in this order:

1. You have a message on GSN.
2. Open GSN to read it.
3. the absolute GSN action URL for the in-app notification.

The implementation does not invent or auto-create a WhatsApp template. The business account owner must approve the template in Meta first.

## Environment configuration

Do not commit any of these values:

- `GSN_WHATSAPP_ACCESS_TOKEN`
- `GSN_WHATSAPP_PHONE_NUMBER_ID`
- `GSN_WHATSAPP_TEMPLATE_NAME`
- `GSN_WHATSAPP_TEMPLATE_LANGUAGE`
- `GSN_WHATSAPP_GRAPH_VERSION`
- `GSN_PUBLIC_APP_URL`
- `GSN_WHATSAPP_VERIFY_TOKEN`
- `GSN_WHATSAPP_APP_SECRET`

The fallback loop is disabled unless `GSN_ENABLE_WHATSAPP_FALLBACK_LOOP=true`. Its polling interval is controlled by `GSN_WHATSAPP_FALLBACK_INTERVAL_SECONDS` and defaults to 30 seconds. The queue delay is controlled by `GSN_WHATSAPP_FALLBACK_DELAY_SECONDS` and defaults to 300 seconds.

## Meta activation checklist

The repository cannot create or approve the Meta business assets for you. Complete these steps in Meta Business/Developer tools, then place the values in the `gmfn-api` Render service. Never paste access tokens or app secrets into the repository or chat.

1. Create or select the Meta app connected to the WhatsApp Business Account and add the WhatsApp product.
2. Add and verify the business phone number. Record its **Phone number ID**; this is the ID used in `GSN_WHATSAPP_PHONE_NUMBER_ID`, not the visible phone number.
3. Create a **UTILITY** message template with a body containing exactly three positional placeholders in this order: {{1}} for You have a message on GSN., {{2}} for Open GSN to read it., and {{3}} for the absolute GSN action URL.
4. Wait until the template is approved, then set its exact name and locale in `GSN_WHATSAPP_TEMPLATE_NAME` and `GSN_WHATSAPP_TEMPLATE_LANGUAGE`.
5. Create a long-lived/system-user token with the WhatsApp messaging permission required by the selected Meta setup. Store it as `GSN_WHATSAPP_ACCESS_TOKEN`.
6. Set `GSN_WHATSAPP_GRAPH_VERSION` to the Graph API version supported by the Meta account. The checked-in Render example currently uses `v27.0`; verify that version in Meta before activation.
7. Set `GSN_PUBLIC_APP_URL` to the public GSN frontend origin, without a trailing slash. The sender uses it to turn notification actions into absolute URLs.
8. Configure the Meta WhatsApp webhook callback as `https://<backend-host>/notifications/whatsapp/webhook`, using the same random value for Meta's Verify Token and `GSN_WHATSAPP_VERIFY_TOKEN`. Set the Meta App Secret as `GSN_WHATSAPP_APP_SECRET`.
9. Subscribe the WhatsApp webhook to message status updates. The endpoint accepts Meta's `GET` verification challenge and validates `X-Hub-Signature-256` on `POST` notifications.
10. Keep `GSN_ENABLE_WHATSAPP_FALLBACK_LOOP=0` while saving the variables. Enable it only after a controlled-number test recipient has opted in to WhatsApp alerts and the provider/template/callback checks pass.

The send request targets Meta's `/<API_VERSION>/<WHATSAPP_BUSINESS_PHONE_NUMBER_ID>/messages` endpoint with a template payload. The current code records the provider message ID and then updates sent, delivered, read, or failed state from the webhook. It does not claim delivery merely because Meta accepted the outbound request.

## Local verification

1. Apply migrations with `python -m alembic upgrade head` from `gmfn_backend`.
2. Use a test user with a verified phone number and turn on **WhatsApp Demand alerts** in `/app/me?tab=settings`.
3. Create a serious notification, such as a Demand reply or a message in an already accepted General Chat conversation, and confirm a row appears in whatsapp_notification_deliveries.
4. With provider variables absent, run the dispatcher. It must record `provider_not_configured` and must not make a network call.
5. Mark the in-app notification read before the delay expires. The dispatcher must mark the delivery `cancelled`.
6. For a provider contract test only, replace the sender in a test with a stub and confirm the delivery records the provider message id.

The focused local suite is `tests/test_whatsapp_notification_fallback.py`.

## Production truth

This repository now contains the queue, settings control, Meta sender boundary, and webhook status handling. It has **not** sent a real WhatsApp message in this implementation session because no provider credentials or approved template were available. Production activation still requires Meta Business setup, secret configuration, webhook registration, and a live test to a consenting phone number.

Meta’s official documentation should be used for the final Business account, template, and webhook setup:

- [WhatsApp Cloud API](https://developers.facebook.com/documentation/business-messaging/whatsapp/)
- [WhatsApp Business Account message templates](https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account/message_templates/)
- [WhatsApp webhooks](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/webhooks-for-whatsapp/)
- [Interactive message templates](https://developers.facebook.com/docs/whatsapp/api/messages/message-templates/interactive-message-templates)

## Why this is safer than an immediate WhatsApp blast

WhatsApp is a reminder channel, not the source of Demand truth. Sending immediately would create noise when the in-app notification is already seen, and broadcasting to all sellers would expose the wrong commercial boundary. The delayed, user-opted-in, single-recipient queue preserves the existing notification ownership and can be disabled without changing Demand behaviour.
