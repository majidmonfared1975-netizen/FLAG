/**
 * FLAG TON Proof challenge store — staging module.
 * Bind a dedicated Durable Object namespace as TON_PROOF_CHALLENGES.
 * Parent Worker must verify Telegram initData before calling this object's stub.
 */
const TTL = 5 * 60 * 1000;
function b64url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });
}
export class TonProofChallengeStore {
  constructor(ctx) { this.ctx = ctx; }
  async fetch(request) {
    if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    const url = new URL(request.url);
    let body;
    try { body = await request.json(); } catch { return json({ error: 'invalid_json' }, 400); }

    if (url.pathname === '/issue') {
      const { attemptId } = body || {};
      if (typeof attemptId !== 'string' || !/^[A-Za-z0-9_-]{20,128}$/.test(attemptId)) {
        return json({ error: 'invalid_attempt' }, 400);
      }
      const bytes = new Uint8Array(32);
      crypto.getRandomValues(bytes);
      const payload = b64url(bytes);
      const issuedAt = Date.now();
      await this.ctx.storage.put('active_challenge', {
        payload, attemptId, issuedAt, expiresAt: issuedAt + TTL
      });
      return json({ payload, expiresAt: issuedAt + TTL });
    }

    if (url.pathname === '/consume') {
      const { payload, attemptId } = body || {};
      if (typeof payload !== 'string' || typeof attemptId !== 'string') {
        return json({ error: 'invalid_challenge' }, 400);
      }
      const result = await this.ctx.storage.transaction(async txn => {
        const current = await txn.get('active_challenge');
        if (!current || current.payload !== payload || current.attemptId !== attemptId) {
          return { ok: false, reason: 'challenge_mismatch' };
        }
        await txn.delete('active_challenge');
        if (Date.now() > current.expiresAt) return { ok: false, reason: 'challenge_expired' };
        return { ok: true, issuedAt: current.issuedAt };
      });
      return result.ok ? json(result) : json({ error: result.reason }, 401);
    }
    return json({ error: 'not_found' }, 404);
  }
}
