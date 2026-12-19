import { CheckProofRequest } from './check-proof-request';
import { verifyTonProof } from './ton-proof-service';

export interface Env {
  TELEGRAM_BOT_TOKEN: string;
  SESSION_HMAC_SECRET: string;
  APP_ORIGIN: string;
  ICON_URL: string;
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
  const secretBuffer = new ArrayBuffer(secret.byteLength);
  new Uint8Array(secretBuffer).set(secret);
  const key = await crypto.subtle.importKey('raw', secretBuffer, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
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
  return name + '=' + value + '; Path=/; Max-Age=' + maxAge + '; HttpOnly; Secure; SameSite=None';
}
function clearCookie(name: string): string {
  return name + '=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None';
}
function checkOrigin(request: Request, env: Env): boolean {
  return request.headers.get('origin') === env.APP_ORIGIN;
}
function withApiCors(response: Response, env: Env): Response {
  const headers = new Headers(response.headers);
  headers.set('access-control-allow-origin', env.APP_ORIGIN);
  headers.set('access-control-allow-credentials', 'true');
  headers.set('access-control-allow-methods', 'POST, OPTIONS');
  headers.set('access-control-allow-headers', 'content-type');
  headers.append('vary', 'Origin');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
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

export { TonProofChallengeStore } from './ton-proof-challenge-do';

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // TON Connect wallets fetch this manifest cross-origin without cookies.
    if (url.pathname === '/tonconnect-manifest.json' && request.method === 'GET') {
      if (!env.ICON_URL || !/^https:\/\//i.test(env.ICON_URL)) {
        return json({ error: 'manifest_icon_not_configured' }, 503, { 'access-control-allow-origin': '*' });
      }
      return json({
        url: env.APP_ORIGIN.replace(/\/$/, ''),
        name: 'FLAG Metaverse',
        iconUrl: env.ICON_URL
      }, 200, {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'GET',
        'content-type': 'application/json; charset=utf-8'
      });
    }

    if (!url.pathname.startsWith('/api/ton-proof/')) return json({ error: 'not_found' }, 404);
    if (!checkOrigin(request, env)) return withApiCors(json({ error: 'origin_rejected' }, 403), env);
    if (request.method === 'OPTIONS') return withApiCors(new Response(null, { status: 204 }), env);
    if (request.method !== 'POST') return withApiCors(json({ error: 'method_not_allowed' }, 405), env);

    try {
      if (url.pathname === '/api/ton-proof/payload') {
        const body = await request.json() as any;
        const telegramUserId = await verifyTelegramInitData(body?.initData, env.TELEGRAM_BOT_TOKEN);
        const attemptBytes = new Uint8Array(24);
        crypto.getRandomValues(attemptBytes);
        const attemptId = b64url(attemptBytes);
        const issued = await doRequest(env, telegramUserId, '/issue', { attemptId });
        const now = Math.floor(Date.now() / 1000);
        const preauth = await signCookie({
          typ: 'pre', uid: telegramUserId, attempt: attemptId,
          payload: issued.payload, exp: now + 300
        }, env.SESSION_HMAC_SECRET);
        return withApiCors(json({ payload: issued.payload }, 200, {
          'set-cookie': cookie(PREAUTH_COOKIE, preauth, 300)
        }), env);
      }

      if (url.pathname === '/api/ton-proof/verify') {
        const preauth = await readCookie<{
          typ: string; uid: string; attempt: string; payload: string; exp: number
        }>(request, PREAUTH_COOKIE, env.SESSION_HMAC_SECRET);
        if (!preauth || preauth.typ !== 'pre') {
          return withApiCors(json({ error: 'login_attempt_missing' }, 401), env);
        }
        const body = await request.json();
        const parsed = CheckProofRequest.parse(body);
        if (parsed.proof.payload !== preauth.payload) {
          return withApiCors(json({ error: 'challenge_attempt_mismatch' }, 401), env);
        }
        const telegramUserId = await verifyTelegramInitData((body as any)?.initData, env.TELEGRAM_BOT_TOKEN);
        if (telegramUserId !== preauth.uid) {
          return withApiCors(json({ error: 'telegram_user_mismatch' }, 403), env);
        }

        const identity = await verifyTonProof(parsed, new URL(env.APP_ORIGIN).host);
        const consumed = await doRequest(env, preauth.uid, '/consume', {
          payload: parsed.proof.payload, attemptId: preauth.attempt
        });
        if (!consumed.ok) {
          return withApiCors(json({ error: 'challenge_replayed_or_expired' }, 401), env);
        }

        const now = Math.floor(Date.now() / 1000);
        const session = await signCookie({
          typ: 'auth', uid: preauth.uid, wallet: identity.address,
          network: identity.network, exp: now + SESSION_AGE
        }, env.SESSION_HMAC_SECRET);
        const headers = new Headers();
        headers.set('content-type', 'application/json; charset=utf-8');
        headers.set('cache-control', 'no-store');
        headers.append('set-cookie', clearCookie(PREAUTH_COOKIE));
        headers.append('set-cookie', cookie(AUTH_COOKIE, session, SESSION_AGE));
        return withApiCors(new Response(JSON.stringify({
          address: identity.address, network: identity.network
        }), { status: 200, headers }), env);
      }

      if (url.pathname === '/api/ton-proof/session') {
        const session = await readCookie<{
          typ: string; uid: string; wallet: string; network: string; exp: number
        }>(request, AUTH_COOKIE, env.SESSION_HMAC_SECRET);
        if (!session || session.typ !== 'auth') {
          return withApiCors(json({ authenticated: false }, 401), env);
        }
        return withApiCors(json({
          authenticated: true, walletAddress: session.wallet, network: session.network
        }), env);
      }

      return withApiCors(json({ error: 'not_found' }, 404), env);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'request_failed';
      return withApiCors(json({ error: message }, 400), env);
    }
  }
};
