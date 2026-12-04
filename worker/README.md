# Rust+ bridge Worker

`index.js` is the deployable Cloudflare Worker source for the Pages dashboard. It implements Steam OpenID 2.0 login, server-side OpenID validation, a signed `HttpOnly` session cookie, `/auth/me`, `/auth/logout`, and authenticated per-account endpoint contracts.

Before deploying, set a high-entropy secret outside GitHub:

```sh
wrangler secret put SESSION_SECRET
```

The Worker also expects `FRONTEND_ORIGIN` to match the exact Pages origin. It must be an HTTPS origin. Do not put Steam keys, session secrets, Rust+ player tokens, pairing codes, or QR contents into this repository or into browser storage.

The current Rust+ endpoints deliberately return `pairing_required` and do not claim live data when no connector is configured. Steam OpenID proves the Steam account only; it does not produce a Rust+ player token or server connection. To connect the account-scoped connector, configure `RUSTPLUS_CONNECTOR_URL` and secret `RUSTPLUS_CONNECTOR_SECRET` on this Worker. The Worker derives the SteamID from its signed session and proxies only to `/v1/accounts/<steamid>/...`; it never stores the Rust+ token.

Routes:

- `GET /auth/steam?return_to=<Pages URL>` redirects to Steam.
- `GET /auth/callback` validates the OpenID assertion with Steam and creates the session.
- `GET /auth/me` returns only the current signed-in account.
- `GET|POST /auth/logout` clears the session.
- `GET /account/servers` and `GET /account/tracker/state` are isolated to the authenticated Steam account.
- `POST /account/rustplus/pair` starts the RustCheck-style discovery wait when configured; the connector receives the official Rust+ pairing notification rather than asking the browser for IP/port.
- `POST /account/rustplus/pairing/complete` accepts only a pairing notification for the signed-in SteamID and proxies it to the private connector.
