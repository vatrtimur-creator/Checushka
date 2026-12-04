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

For the RustCheck-style automatic server discovery on a Windows machine with Chrome, keep the connector running and start the local pairing listener in a second terminal:

```sh
node pair-local.mjs <SteamID64>
```

The listener opens the official Rust+ linking page in a temporary Chrome profile, waits for the server pairing notification produced by `Esc → Rust+ → Pair with Server`, and submits the notification to `/v1/accounts/<steamid>/pairing/complete`. It forwards the token only over the local/private connector bearer channel and never prints it. The generated `.<SteamID64>.config.json` is local-only and excluded from Git.

## Account isolation

Every route is scoped by a canonical 17-digit SteamID64: `/v1/accounts/<steamid>/state`, `/pair`, and `/refresh`. The service never accepts a SteamID from an untrusted browser; the Worker must derive it from its signed Steam session and proxy the request to the matching path.

`POST /v1/accounts/<steamid>/pairing/complete` accepts the official pairing notification shape (`ip`, `port`, `name`, `playerId`, `playerToken`) and verifies that `playerId` matches the account path before storing it. The manual `POST /v1/accounts/<steamid>/pair` endpoint remains available for server-admin setups. The player token is a secret and must only be submitted over HTTPS to the authenticated Worker/connector flow; do not put it in GitHub, chat, or localStorage.

The Rust server must expose its Rust+ companion `app.port` (normally at least 10000) and the player token must come from a legitimate pairing flow. A Steam login alone cannot create a Rust+ player token.

## Important limitation

This is the connector runtime, not a hosted deployment. A free Cloudflare Worker cannot run this Node process directly. Deploy it on an always-on Node host, or run it on a machine that stays online. The existing Pages UI and Worker remain usable and continue to report `pairing_required` until this service is configured and the Worker receives `RUSTPLUS_CONNECTOR_URL` and `RUSTPLUS_CONNECTOR_SECRET`.
