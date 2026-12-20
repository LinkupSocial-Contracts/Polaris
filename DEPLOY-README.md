# Polaris Social: full upload folder

This folder contains the original Polaris site, updated charcoal/pastel light/dark styling, chat header fixes, feed image popup, a PWA shell, and direct-message-only push notification integration.

## Upload
Upload the **contents** of `Polaris/` to your HTTPS web root (or upload the entire folder to a matching subpath). Keep relative paths intact. Open `index.html` from the deployed URL. Do not use `file://` for PWA tests.

## Supabase push setup (required before notifications work)
1. Run `supabase/migrations/20261219_push_subscriptions.sql` in the SQL editor.
2. Generate VAPID keys using `npx web-push generate-vapid-keys`.
3. Replace `REPLACE_WITH_YOUR_VAPID_PUBLIC_KEY` in `Scripts/push-notifications.js` with the public key.
4. Deploy `supabase/functions/direct-message-push` as an Edge Function with JWT verification disabled; protect it using the `x-polaris-hook-secret` header.
5. Set Edge Function secrets `POLARIS_VAPID_PUBLIC_KEY`, `POLARIS_VAPID_PRIVATE_KEY`, `POLARIS_VAPID_SUBJECT` (`mailto:...`), and `POLARIS_PUSH_WEBHOOK_SECRET`. `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` must be available server-side.
6. In Supabase Database Webhooks, add **INSERT only** on `public.direct_messages`, targeting `https://YOUR_PROJECT_REF.supabase.co/functions/v1/direct-message-push`, with headers `Content-Type: application/json` and `x-polaris-hook-secret: YOUR_RANDOM_SECRET`.
7. Deploy the site over HTTPS, sign in, click **Enable message alerts**, and grant browser permission.

Only the recipient of a new `direct_messages` row is targeted. Message text is never included in the push payload. No push is triggered by feed posts or profile updates. Notifications may not be delivered if the browser or OS blocks push.

## Cautions
- The private VAPID key, service-role key, and webhook secret must never be placed in the browser or public repository.
- The PWA caches only static assets and a fallback page. Offline messaging is not supported.
- No live Supabase deployment, browser/device test, or production security audit was performed here. Test with two separate accounts before launch.
- The existing app's Supabase configuration is retained. Review your Supabase Row Level Security rules for `direct_messages` and `profiles` before public launch.
- Increment `CACHE` in `sw.js` when updating cached files.
