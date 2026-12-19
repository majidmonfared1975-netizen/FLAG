# FLAG TON Connect — staging integration

This branch contains a browser-side bootstrap only. It is **not deployed** and must not be described as live wallet authentication.

## Current staging file

- `ton-proof-client.js`: requests a server challenge, asks TON Connect UI for `ton_proof`, and posts the signed proof and wallet state-init back to the same-origin backend.
- The client never asks for a seed phrase or private key.
- The client deliberately does not trust a wallet address until the backend confirms the proof.

## Required dApp manifest

Before enabling the UI, publish `/tonconnect-manifest.json` over HTTPS on the exact dApp origin. It must contain:

```json
{
  "url": "https://rough-art-799c.majidmonfared1975.workers.dev",
  "name": "FLAG Metaverse",
  "iconUrl": "https://YOUR-HTTPS-HOST/flag-icon.png"
}
```

Replace the icon URL with a direct HTTPS PNG/ICO asset under project control. Do not use a share-page URL. The manifest origin/domain must match the backend verifier's configured domain.

## Backend endpoints still required

1. `POST /api/ton-proof/payload`
   - Verify Telegram Mini App `initData` with the bot token (including HMAC and a short `auth_date` window).
   - Establish or identify a server-side login attempt bound to the Telegram numeric user ID.
   - Generate at least 32 cryptographically random bytes, encode as base64url, store challenge with attempt ID and expiry (about 5 minutes), and return `{ "payload": "..." }`.
   - Never accept an attempt ID supplied by the browser.

2. `POST /api/ton-proof/verify`
   - Require same-origin requests and the same authenticated server-side login attempt.
   - Validate address, TON mainnet network (`-239`), proof timestamp, exact domain and UTF-8 byte length, exact challenge, and signature.
   - Validate `walletStateInit` and derive its contract address; extract a public key only from a reviewed wallet code/layout or a trusted on-chain getter with code-hash checks. If a client public key is supplied, it must match the trusted key.
   - Verify the TON Connect Ed25519 signature using the TON proof message format.
   - Atomically consume the single-use challenge. A separate KV get then delete is **not** atomic and is not acceptable.
   - Rotate to a fresh authenticated session and bind Telegram user ID + raw wallet address + network.

3. Protected villa/NFT endpoints
   - Read the authenticated session server-side; never trust a Telegram ID or wallet address from request JSON.
   - Query the configured NFT collection on TON mainnet and verify that the authenticated wallet owns the specific NFT item.
   - Store a verified ownership snapshot with a short freshness window and re-check before granting/releasing a villa.
   - Do not treat token balance, collection membership, a Telegram username, or an unverified address as NFT ownership.

## Cloudflare deployment constraints discovered

The live Worker currently has a KV namespace and a Durable Object namespace. KV alone cannot provide an atomic one-time challenge consume. A dedicated Durable Object identity for each login attempt can serialize challenge creation/consumption, but its storage and session design must be implemented and tested first. Do not reuse the production arena object's live state for auth challenges.

The existing production Worker is serving the island and game routes. Keep this branch and any future auth Worker isolated until:
- the staging Worker has its own Durable Object namespace/class migration,
- the dApp manifest and icon are hosted,
- proof verification passes positive and negative tests,
- replay, expiry, wrong-domain, wrong-network, wrong-wallet, malformed state-init, and unsupported-wallet tests pass,
- NFT ownership is verified against the exact FLAG collection on mainnet.

## References

- TON proof guide: https://docs.ton.org/applications/ton-connect/how-to/ton-proof
- TON Connect SDK: https://docs.ton.org/applications/ton-connect/get-started
- TON Connect signature specification: https://github.com/ton-blockchain/ton-connect/blob/main/spec/connect.md

## Status

Frontend bootstrap committed to `tonconnect-staging`. Backend verifier, manifest/icon, NFT ownership gate, and deployment remain pending. No production code was changed.
