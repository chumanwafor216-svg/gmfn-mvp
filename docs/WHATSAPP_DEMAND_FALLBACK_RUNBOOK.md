# GSN WhatsApp notification fallback

**Status:** implemented locally, provider disabled by default
**Date:** 4 December 2026

## What this does

GSN keeps the existing in-app `Notification` row as the source of truth. For an important DemandBox notification or an accepted General Chat message, an authenticated member can opt in to a delayed WhatsApp reminder. The reminder is queued only when all of these are true:

- the notification is an actionable Demand kind (`demand_response`, `demand_tagged`, or `public_discovery_guest_enquiry`) or an authorised General Chat message (`direct_chat_message`);
- the member has a verified `phone_e164` number;
- the member turns on **WhatsApp Demand alerts** in the existing settings page;
- the notification is still unread when the fallback worker is ready to send it.

The default delay is five minutes. Reading the notification cancels the queued fallback. A read notification is never sent again by this path.

This is deliberately not a second messaging system and it does not send WhatsApp messages from the request that creates the notification. General Chat request, declined, and blocked states are not eligible fallback messages; only a message that the shared chat authorisation path has already accepted is eligible.

## Provider boundary

The first provider adapter is the Meta WhatsApp Cloud API. It is fail-closed: no credentials, no template, or no public app URL means no outbound request. The adapter is isolated in `gmfn_backend/app/services/whatsapp_notification_service.py`, so a different provider can be added without changing Demand or notification creation.

The configured Meta template must accept three body parameters in this order:

1. notification title;
2. concise notification message;
3. the absolute GSN action URL.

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

## Local verification

1. Apply migrations with `python -m alembic upgrade head` from `gmfn_backend`.
2. Use a test user with a verified phone number and turn on **WhatsApp Demand alerts** in `/app/me?tab=settings`.
3. Create a Demand reply or send a message in an already accepted General Chat conversation and confirm a row appears in `whatsapp_notification_deliveries`.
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
