# Polaris PWA

## Deployment
- Host the `Polaris` directory on HTTPS (or use localhost for development). `file://` does not support service worker installation.
- Keep `sw.js` at the root of the deployed Polaris directory and serve `manifest.webmanifest` as `application/manifest+json` if your host supports custom MIME types.
- The app manifest uses relative paths so it works from a subdirectory as well as a domain root.
- Test installation and offline navigation using browser developer tools on your deployed origin.
- Increment the cache version in `sw.js` when changing app-shell files.

## Supported behavior
- Installable standalone app where the browser supports it, with 192px and 512px icons and a maskable icon.
- Light and dark modes retain their existing saved preference behavior.
- App-shell assets are cached; an offline landing page is available when navigation fails.
- Install button appears only when the browser fires `beforeinstallprompt`; other browsers may offer installation through their menus.
- Online/offline indicator in the header.

## Intentional boundaries
- Posts, direct messages, authentication, images from Supabase, and user-specific API responses are never stored in service-worker caches.
- Offline posting, message queueing, background sync and push notifications are **not** enabled: those need server-side behavior and permission flows, and were not added to avoid changing the app's business logic.
- Offline shell may show existing loading/auth errors when Supabase is unreachable; live content requires connectivity.
- Browser installation support varies by browser and platform.
