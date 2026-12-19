# FLAG TON Connect — staging integration

This branch contains a browser bootstrap and a dedicated single-use challenge-store module. It is NOT deployed and must not be described as live wallet authentication.

## Staging files

- ton-proof-client.js requests a server challenge, asks TON Connect UI for ton_proof, and posts the proof and wallet state-init to the same-origin backend.
- ton-proof-challenge-do.js is a Durable Object class that issues and atomically consumes one-time challenges.
- The client never asks for a seed phrase or private key.
- The client does not trust a wallet address until the backend confirms the proof.

## Required dApp manifest

Publish /tonconnect-manifest.json over HTTPS on the exact dApp origin. It must contain url, name, and iconUrl. Use the actual staging origin and a direct HTTPS PNG/ICO asset under project control. Do not use a share-page URL. The manifest origin/domain must match the backend verifier's configured domain.

## Challenge Durable Object

Create a new, dedicated Durable Object namespace for class TonProofChallengeStore and bind it to the staging Worker as TON_PROOF_CHALLENGES. Do not reuse the production arena namespace or the existing KV namespace.

The parent Worker must:
1. Verify Telegram Mini App initData (HMAC using the bot token, auth_date freshness, and numeric Telegram user ID).
2. Create a cryptographically random server-side attemptId and bind it to that Telegram user and a short-lived pre-auth session.
3. Address a DO instance derived from the verified Telegram user ID, then call POST /issue with the server-created attemptId.
4. On proof verification, validate the signed payload first, then call POST /consume with the exact challenge and server-side attemptId. A successful consume can happen only once; storage read-and-delete is inside a Durable Object storage transaction.
5. Rotate to a fresh authenticated session after all proof checks pass.

The DO routes are internal service calls only. Do not create public HTTP routes that proxy arbitrary caller input directly to /issue or /consume. The parent Worker is responsible for Telegram authentication, attempt binding, rate limiting, and proof verification.

## Backend endpoints still required

### POST /api/ton-proof/payload
- Verify Telegram initData with the bot token (including HMAC and a short auth_date window).
- Create the server-side attempt and call the dedicated DO /issue route.
- Return { "payload": "..." }; never accept a client-supplied attempt ID.

### POST /api/ton-proof/verify
- Require same-origin requests and the same authenticated pre-auth attempt.
- Validate address, TON mainnet network (-239), proof timestamp, exact domain and UTF-8 byte length, exact challenge, and signature.
- Validate walletStateInit and derive its contract address; extract a public key only from a reviewed wallet code/layout or a trusted on-chain getter with code-hash checks.
- Verify the TON Connect Ed25519 signature using the canonical TON proof message format.
- Atomically consume the single-use challenge only after all cryptographic checks pass.
- Rotate to a fresh authenticated session and bind Telegram user ID + raw wallet address + network.

### Protected villa/NFT endpoints
- Read the authenticated session server-side; never trust a Telegram ID or wallet address from request JSON.
- Query the configured NFT collection on TON mainnet and verify that the authenticated wallet owns the specific NFT item.
- Re-check ownership before granting/releasing a villa. Token balance or collection membership alone is not proof of ownership.

## Security and deployment gates

The challenge store is not itself a TON proof verifier. The backend still needs a reviewed implementation of TON proof serialization, Ed25519 verification, wallet state-init/address validation, Telegram initData validation, and session management. Do not ship a partial verifier.

Before deployment, add positive and negative tests for replay, expiry, wrong-domain, wrong-network, wrong-wallet, malformed state-init, invalid signature, stale Telegram initData, and unsupported wallets. Then verify ownership against the exact FLAG NFT collection on TON mainnet.

## References

- TON proof guide: https://docs.ton.org/applications/ton-connect/how-to/ton-proof
- TON Connect SDK: https://docs.ton.org/applications/ton-connect/get-started
- TON Connect signature specification: https://github.com/ton-blockchain/ton-connect/blob/main/spec/connect.md

## Status

Frontend bootstrap and atomic challenge-store source are committed to tonconnect-staging. Manifest/icon hosting, backend proof verifier, NFT ownership gate, deployment, and live tests remain pending. No production code was changed.
