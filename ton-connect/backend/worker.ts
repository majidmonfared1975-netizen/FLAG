import { CheckProofRequest } from './check-proof-request';
import { verifyTonProof } from './ton-proof-service';

export interface Env {
  TELEGRAM_BOT_TOKEN: string;
  SESSION_HMAC_SECRET: string;
  APP_ORIGIN: string;
  TON_PROOF_CHALLENGES: DurableObjectNamespace;
}

const enc = new TextEncoder();
const PREAUTH_COOKIE = '__Host-flag_pre';
const AUTH_COOKIE = '__Host-flag_session';
const MAX_INIT_AGE = 10 * 60;
const SESSION_AGE = 7 * 24 * 60 * 60;

function json(data: unknown, status = 200, headers: HeadersInit = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers }
  });
}
function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
function fromB64url(s: string): Uint8Array {
  const normalized = s.replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(normalized + '='.repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
async function hmac(keyText: string, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', enc.encode(keyText), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}
function equal(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
async function verifyTelegramInitData(initData: string, botToken: string): Promise<string> {
  if (!initData || initData.length > 8192) throw new Error('telegram_init_data_missing');
  const params = new URLSearchParams(initData);
  const receivedHash = params.get('hash');
  const authDate = Number(params.get('auth_date'));
  const userText = params.get('user');
  if (!receivedHash || !/^[0-9a-f]{64}$/i.test(receivedHash) || !userText) throw new Error('telegram_init_data_invalid');
  if (!Number.isInteger(authDate) || Math.abs(Math.floor(Date.now() / 1000) - authDate) > MAX_INIT_AGE) {
    throw new Error('telegram_init_data_expired');
  }
  const check = [...params.entries()]
    .filter(([key]) => key !== 'hash')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => key + '=' + value)
    .join('\n');
  const secret = await hmac('WebAppData', botToken);
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const calculated = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(check)));
  const expected = Uint8Array.from(receivedHash.match(/.{2}/g)!, x => parseInt(x, 16));
  if (!equal(calculated, expected)) throw new Error('telegram_init_data_signature_invalid');
  const user = JSON.parse(userText);
  if (!Number.isSafeInteger(user.id) || user.id <= 0) throw new Error('telegram_user_invalid');
  return String(user.id);
}
function cookieValue(request: Request, name: string): string | null {
  const header = request.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=') || '';
  }
  return null;
}
async function signCookie(payload: Record<string, unknown>, secret: string): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify(payload)));
  return body + '.' + b64url(await hmac(secret, body));
}
async function readCookie<T extends Record<string, unknown>>(request: Request, name: string, secret: string): Promise<T | null> {
  const raw = cookieValue(request, name);
  if (!raw) return null;
  const [body, signature, extra] = raw.split('.');
  if (!body || !signature || extra) return null;
  try {
    if (!equal(fromB64url(signature), await hmac(secret, body))) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromB64url(body))) as T;
    if (typeof payload.exp !== 'number' || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch { return null; }
}
function cookie(name: string, value: string, maxAge: number): string {
  return name + '=' + value + '; Path=/; Max-Age=' + maxAge + '; HttpOnly; Secure; SameSite=Lax';
}
function clearCookie(name: string): string {
  return name + '=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax';
}
function checkOrigin(request: Request, env: Env): boolean {
  return request.headers.get('origin') === env.APP_ORIGIN;
}
async function doRequest(env: Env, telegramUserId: string, path: string, body: unknown): Promise<any> {
  const id = env.TON_PROOF_CHALLENGES.idFromName(telegramUserId);
  const stub = env.TON_PROOF_CHALLENGES.get(id);
  const response = await stub.fetch('https://ton-proof-internal' + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await response.json() as any;
  if (!response.ok) throw new Error(data.error || 'challenge_store_failed');
  return data;
}

export class TonProofChallengeStore {
  private ctx: DurableObjectState;
  constructor(ctx: DurableObjectState) { this.ctx = ctx; }

  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    const url = new URL(request.url);
    let body: any;
    try { body = await request.json(); } catch { return json({ error: 'invalid_json' }, 400); }
    if (url.pathname === '/issue') {
      const { attemptId } = body || {};
      if (typeof attemptId !== 'string' || !/^[A-Za-z0-9_-]{20,128}$/.test(attemptId)) return json({ error: 'invalid_attempt' }, 400);
      const bytes = new Uint8Array(32);
      crypto.getRandomValues(bytes);
      const payload = b64url(bytes);
      const issuedAt = Date.now();
      await this.ctx.storage.put('active_challenge', { payload, attemptId, issuedAt, expiresAt: issuedAt + 5 * 60 * 1000 });
      return json({ payload, expiresAt: issuedAt + 5 * 60 * 1000 });
    }
    if (url.pathname === '/consume') {
      const { payload, attemptId } = body || {};
      if (typeof payload !== 'string' || typeof attemptId !== 'string') return json({ error: 'invalid_challenge' }, 400);
      const result = await this.ctx.storage.transaction(async txn => {
        const current = await txn.get<{ payload: string; attemptId: string; issuedAt: number; expiresAt: number }>('active_challenge');
        if (!current || current.payload !== payload || current.attemptId !== attemptId) return { ok: false, reason: 'challenge_mismatch' };
        await txn.delete('active_challenge');
        if (Date.now() > current.expiresAt) return { ok: false, reason: 'challenge_expired' };
        return { ok: true };
      });
      return result.ok ? json(result) : json({ error: result.reason }, 401);
    }
    return json({ error: 'not_found' }, 404);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/ton-proof/')) return json({ error: 'not_found' }, 404);
    if (!checkOrigin(request, env)) return json({ error: 'origin_rejected' }, 403);
    if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

    try {
      if (url.pathname === '/api/ton-proof/payload') {
        const body = await request.json() as any;
        const telegramUserId = await verifyTelegramInitData(body?.initData, env.TELEGRAM_BOT_TOKEN);
        const attemptBytes = new Uint8Array(24);
        crypto.getRandomValues(attemptBytes);
        const attemptId = b64url(attemptBytes);
        const issued = await doRequest(env, telegramUserId, '/issue', { attemptId });
        const now = Math.floor(Date.now() / 1000);
        const preauth = await signCookie({ typ: 'pre', uid: telegramUserId, attempt: attemptId, payload: issued.payload, exp: now + 300 }, env.SESSION_HMAC_SECRET);
        return json({ payload: issued.payload }, 200, { 'set-cookie': cookie(PREAUTH_COOKIE, preauth, 300) });
      }

      if (url.pathname === '/api/ton-proof/verify') {
        const preauth = await readCookie<{ typ: string; uid: string; attempt: string; payload: string; exp: number }>(request, PREAUTH_COOKIE, env.SESSION_HMAC_SECRET);
        if (!preauth || preauth.typ !== 'pre') return json({ error: 'login_attempt_missing' }, 401);
        const body = await request.json();
        const parsed = CheckProofRequest.parse(body);
        if (parsed.proof.payload !== preauth.payload) return json({ error: 'challenge_attempt_mismatch' }, 401);
        const telegramUserId = await verifyTelegramInitData((body as any)?.initData, env.TELEGRAM_BOT_TOKEN);
        if (telegramUserId !== preauth.uid) return json({ error: 'telegram_user_mismatch' }, 403);

        const identity = await verifyTonProof(parsed, new URL(env.APP_ORIGIN).host);
        const consumed = await doRequest(env, preauth.uid, '/consume', { payload: parsed.proof.payload, attemptId: preauth.attempt });
        if (!consumed.ok) return json({ error: 'challenge_replayed_or_expired' }, 401);

        const now = Math.floor(Date.now() / 1000);
        const session = await signCookie({
          typ: 'auth', uid: preauth.uid, wallet: identity.address, network: identity.network, exp: now + SESSION_AGE
        }, env.SESSION_HMAC_SECRET);
        const headers = new Headers();
        headers.set('content-type', 'application/json; charset=utf-8');
        headers.set('cache-control', 'no-store');
        headers.append('set-cookie', clearCookie(PREAUTH_COOKIE));
        headers.append('set-cookie', cookie(AUTH_COOKIE, session, SESSION_AGE));
        return new Response(JSON.stringify({ address: identity.address, network: identity.network }), { status: 200, headers });
      }

      if (url.pathname === '/api/ton-proof/session') {
        const session = await readCookie<{ typ: string; uid: string; wallet: string; network: string; exp: number }>(request, AUTH_COOKIE, env.SESSION_HMAC_SECRET);
        if (!session || session.typ !== 'auth') return json({ authenticated: false }, 401);
        return json({ authenticated: true, walletAddress: session.wallet, network: session.network });
      }
      return json({ error: 'not_found' }, 404);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'request_failed';
      return json({ error: message }, 400);
    }
  }
};
