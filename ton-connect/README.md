# FLAG TON Connect — isolated staging implementation

This branch now contains a separate Cloudflare Worker project for TON wallet authentication. It is source code only: it has **not been deployed**, and the production metaverse Worker has not been changed.

## Files

- `ton-proof-client.js`: browser-side TON Connect UI bootstrap. It requests a server challenge and submits the wallet's signed proof.
- `backend/worker.ts`: isolated Cloudflare Worker routes for Telegram Mini App initData verification, pre-auth challenge issuance, TON proof verification, and signed session cookies.
- `backend/ton-proof-challenge-do.ts`: Durable Object implementation with a transactional one-time challenge consume.
- `backend/ton-proof-service.ts`: TON proof message construction, wallet-state-init/address check, public-key resolution, domain/network/timestamp validation, and signature verification.
- `backend/wallets-data.ts` and `backend/wallet-contract-v4-r1.ts`: wallet-version parsing helpers based on the TON Connect SDK demo backend.
- `backend/wrangler.toml`: separate Worker name, public manifest icon setting, and a new SQLite Durable Object migration.
- `backend/package.json`: isolated dependencies and staging deployment command.

## What the staging Worker does

1. Verifies Telegram Web App initData with the bot token HMAC and a 10-minute freshness window.
2. Creates a short-lived pre-auth cookie bound to the verified Telegram numeric user ID and a server-generated attempt.
3. Issues a 32-byte random TON proof payload through a dedicated Durable Object.
4. Validates TON mainnet proof, expected dApp domain, timestamp, state-init-derived address, supported wallet public key, and Ed25519 signature.
5. Atomically consumes the challenge and rotates to a fresh signed authentication cookie.
6. Exposes a session inspection route at `POST /api/ton-proof/session`.

The verifier currently fails closed for wallet code versions not recognized by the bundled reviewed parser. It does not trust a public key supplied by the browser when state-init parsing cannot establish it.

## Staging deployment steps

From this directory:

1. Install dependencies with `npm install`.
2. Keep `APP_ORIGIN` set to the exact metaverse frontend origin (currently configured as `https://rough-art-799c.majidmonfared1975.workers.dev`). It is intentionally not the auth Worker origin: this is the domain the wallet signs in `ton_proof`.
3. Set the bot token with `npx wrangler secret put TELEGRAM_BOT_TOKEN`.
4. Generate a separate random session-signing secret (at least 32 random bytes) and set it with `npx wrangler secret put SESSION_HMAC_SECRET`.
5. Run `npm run typecheck` and resolve any dependency/type errors.
6. Deploy only this separate staging Worker with `npm run deploy:staging`. Wrangler applies the new Durable Object migration to this Worker; do not bind the production Arena namespace.
7. `ICON_URL` is prefilled with the project's direct HTTPS PNG logo. The auth Worker serves `/tonconnect-manifest.json` publicly with permissive CORS; verify the icon is still publicly fetchable without a challenge.
8. Add the browser client to a staging copy of the metaverse page and load the TON Connect UI bundle. The client calls the auth Worker origin with `credentials: include`; its manifest is hosted by the auth Worker but identifies the metaverse frontend as the app URL. Test the manifest and icon from outside the Cloudflare account.
9. Test Telegram HMAC rejection, stale initData, unsupported wallet, wrong domain/network, altered state-init, invalid signature, expired challenge, replayed challenge, and successful session rotation before any production integration.

Do not copy secrets into GitHub, source files, chat messages, or frontend code.

## Not yet implemented

- NFT item ownership verification against the exact FLAG collection.
- The rule that grants a specific villa only while the authenticated wallet owns its matching NFT.
- A production-ready server-side session store/revocation mechanism. The current staging cookie is signed and expires, but is stateless.
- Wiring the browser client into a staging copy of the metaverse island (not the production Worker).
- Deployment and live end-to-end tests.

Until those steps are complete, wallet authentication is staging code only and must not be advertised as a live NFT-to-villa connection. Never request a seed phrase or private key.

## References

- TON proof guide: https://docs.ton.org/applications/ton-connect/how-to/ton-proof
- TON Connect SDK: https://docs.ton.org/applications/ton-connect/get-started
- TON Connect signature specification: https://github.com/ton-blockchain/ton-connect/blob/main/spec/connect.md
