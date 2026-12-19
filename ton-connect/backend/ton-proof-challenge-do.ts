const TTL_MS = 5 * 60 * 1000;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store'
    }
  });
}

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/**
 * One challenge per Telegram user object. The parent Worker MUST authenticate
 * Telegram initData and bind attemptId to its signed pre-auth cookie before
 * invoking these internal routes.
 */
export class TonProofChallengeStore {
  private readonly ctx: DurableObjectState;

  constructor(ctx: DurableObjectState) {
    this.ctx = ctx;
  }

  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    const url = new URL(request.url);
    let body: any;
    try {
      body = await request.json();
    } catch {
      return json({ error: 'invalid_json' }, 400);
    }

    if (url.pathname === '/issue') {
      const attemptId = body?.attemptId;
      if (typeof attemptId !== 'string' || !/^[A-Za-z0-9_-]{20,128}$/.test(attemptId)) {
        return json({ error: 'invalid_attempt' }, 400);
      }
      const bytes = new Uint8Array(32);
      crypto.getRandomValues(bytes);
      const payload = base64Url(bytes);
      const issuedAt = Date.now();
      const expiresAt = issuedAt + TTL_MS;
      await this.ctx.storage.put('active_challenge', { payload, attemptId, issuedAt, expiresAt });
      return json({ payload, expiresAt });
    }

    if (url.pathname === '/consume') {
      const { payload, attemptId } = body || {};
      if (typeof payload !== 'string' || typeof attemptId !== 'string') {
        return json({ error: 'invalid_challenge' }, 400);
      }
      const consumed = await this.ctx.storage.transaction(async txn => {
        const current = await txn.get<{
          payload: string;
          attemptId: string;
          issuedAt: number;
          expiresAt: number;
        }>('active_challenge');
        if (!current || current.payload !== payload || current.attemptId !== attemptId) {
          return false;
        }
        await txn.delete('active_challenge');
        return Date.now() <= current.expiresAt;
      });
      return consumed ? json({ ok: true }) : json({ error: 'challenge_expired_or_mismatch' }, 401);
    }

    return json({ error: 'not_found' }, 404);
  }
}
