/**
 * FLAG Metaverse — TON Connect browser bootstrap (staging only).
 *
 * Requires the pinned @tonconnect/ui browser bundle to be loaded before this
 * module and a same-origin /tonconnect-manifest.json.
 * This file is intentionally not wired into the production island yet:
 * the backend proof endpoints must be deployed and tested first.
 */
const TON_CONNECT_MANIFEST = new URL('/tonconnect-manifest.json', location.origin).toString();
const API = {
  payload: '/api/ton-proof/payload',
  verify: '/api/ton-proof/verify'
};

async function postJSON(path, body) {
  const response = await fetch(path, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body || {})
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'FLAG wallet verification failed');
  return data;
}

export async function createFlagTonConnect(onAuthenticated = () => {}, onError = () => {}) {
  if (!globalThis.TON_CONNECT_UI?.TonConnectUI) {
    throw new Error('TON Connect UI bundle is not loaded');
  }

  const initData = globalThis.Telegram?.WebApp?.initData || '';\n  if (!initData) throw new Error('Open FLAG Metaverse inside the Telegram bot first');\n  const challenge = await postJSON(API.payload, { initData });
  if (typeof challenge.payload !== 'string' || !challenge.payload) {
    throw new Error('Server did not issue a wallet challenge');
  }

  const ui = new globalThis.TON_CONNECT_UI.TonConnectUI({
    manifestUrl: TON_CONNECT_MANIFEST
  });
  ui.setConnectRequestParameters({
    state: 'ready',
    value: { tonProof: challenge.payload }
  });

  let verifying = false;
  ui.onStatusChange(async (wallet) => {
    if (!wallet) return;
    const item = wallet.connectItems?.tonProof;
    if (!item || !('proof' in item) || verifying) {
      if (item && 'error' in item) onError(new Error(item.error?.message || 'Wallet does not support TON proof'));
      return;
    }

    verifying = true;
    try {
      const account = wallet.account;
      const result = await postJSON(API.verify, {
        address: account.address,
        network: account.chain,
        public_key: account.publicKey || undefined,
        proof: {
          ...item.proof,
          state_init: account.walletStateInit
        }
      });
      onAuthenticated(result);
    } catch (error) {
      try { await ui.disconnect(); } catch {}
      onError(error);
    } finally {
      verifying = false;
    }
  });

  return ui;
}
