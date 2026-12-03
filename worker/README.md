# Rust+ bridge Worker

`index.js` is the deployable Cloudflare Worker source for the Pages dashboard. It implements Steam OpenID 2.0 login, server-side OpenID validation, a signed `HttpOnly` session cookie, `/auth/me`, `/auth/logout`, and authenticated per-account endpoint contracts.

Before deploying, set a high-entropy secret outside GitHub:

```sh
wrangler secret put SESSION_SECRET
```

The Worker also expects `FRONTEND_ORIGIN` to match the exact Pages origin. It must be an HTTPS origin. Do not put Steam keys, session secrets, Rust+ player tokens, pairing codes, or QR contents into this repository or into browser storage.

The current Rust+ endpoints deliberately return `pairing_required` and do not claim live data. Steam OpenID proves the Steam account only; it does not produce a Rust+ player token or server connection. `/account/rustplus/pair` therefore returns `501` until a persistent server-side Rust+ pairing connector is deployed. This is intentional and prevents fabricated servers, online states, session durations, or events.

Routes:

- `GET /auth/steam?return_to=<Pages URL>` redirects to Steam.
- `GET /auth/callback` validates the OpenID assertion with Steam and creates the session.
- `GET /auth/me` returns only the current signed-in account.
- `GET|POST /auth/logout` clears the session.
- `GET /account/servers` and `GET /account/tracker/state` are isolated to the authenticated Steam account.
- `POST /account/rustplus/pair` is reserved for the server-side Rust+ pairing connector.
