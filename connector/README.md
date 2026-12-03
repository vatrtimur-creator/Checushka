# Rust+ account connector

This service keeps one Rust+ connection per authenticated Steam64 account. Pairing credentials are encrypted at rest with AES-256-GCM and are never committed to GitHub. The service is intentionally private: the Cloudflare Worker calls it with `Authorization: Bearer <CONNECTOR_SHARED_SECRET>` after validating the user's Steam session.

## Required environment

- `CONNECTOR_SHARED_SECRET`: random internal bearer secret shared only with the Worker.
- `CONNECTOR_DATA_KEY`: 32 random bytes as base64 or 64 hex characters. Used for AES-256-GCM storage.
- `CONNECTOR_DATA_FILE`: encrypted state file, default `./data/accounts.enc`.
- `PORT`: HTTP port, default `8787`.

Install and run:

```sh
npm ci
CONNECTOR_SHARED_SECRET='...' CONNECTOR_DATA_KEY='...' npm start
```

## Account isolation

Every route is scoped by a canonical 17-digit SteamID64: `/v1/accounts/<steamid>/state`, `/pair`, and `/refresh`. The service never accepts a SteamID from an untrusted browser; the Worker must derive it from its signed Steam session and proxy the request to the matching path.

`POST /v1/accounts/<steamid>/pair` accepts `{ "ip": "server host", "port": 28082, "player_token": "...", "name": "..." }`. The player token is a secret and must only be submitted over HTTPS to the authenticated Worker/connector flow; do not put it in GitHub, chat, or localStorage.

The Rust server must expose its Rust+ companion `app.port` (normally at least 10000) and the player token must come from a legitimate pairing flow. A Steam login alone cannot create a Rust+ player token.

## Important limitation

This is the connector runtime, not a hosted deployment. A free Cloudflare Worker cannot run this Node process directly. Deploy it on an always-on Node host, or run it on a machine that stays online. The existing Pages UI and Worker remain usable and continue to report `pairing_required` until this service is configured and the Worker receives `RUSTPLUS_CONNECTOR_URL` and `RUSTPLUS_CONNECTOR_SECRET`.
