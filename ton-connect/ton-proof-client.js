/**
 * FLAG Metaverse — TON Connect browser bootstrap (staging only).
 * Requires the pinned @tonconnect/ui browser bundle and a same-origin manifest.
 * This module is not wired into the production island.
 */
const AUTH_ORIGIN = 'https://flag-ton-auth-staging.majidmonfared1975.workers.dev';
const TON_CONNECT_MANIFEST = AUTH_ORIGIN + '/tonconnect-manifest.json';
const API = {
  payload: AUTH_ORIGIN + '/api/ton-proof/payload',
  verify: AUTH_ORIGIN + '/api/ton-proof/verify'
};

async function postJSON(path, body) {
  const response = await fetch(path, {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body || {})
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'FLAG wallet verification failed');
  return data;
}

export async function createFlagTonConnect(onAuthenticated = () => {}, onError = () => {}) {
  if (!globalThis.TON_CONNECT_UI?.TonConnectUI) throw new Error('TON Connect UI bundle is not loaded');
  const initData = globalThis.Telegram?.WebApp?.initData || '';
  if (!initData) throw new Error('Open FLAG Metaverse inside the Telegram bot first');

  const challenge = await postJSON(API.payload, { initData });
  if (typeof challenge.payload !== 'string' || !challenge.payload) {
    throw new Error('Server did not issue a wallet challenge');
  }

  const ui = new globalThis.TON_CONNECT_UI.TonConnectUI({ manifestUrl: TON_CONNECT_MANIFEST });
  ui.setConnectRequestParameters({ state: 'ready', value: { tonProof: challenge.payload } });

  let verifying = false;
  ui.onStatusChange(async wallet => {
    if (!wallet || verifying) return;
    const proofItem = wallet.connectItems?.tonProof;
    if (!proofItem || !('proof' in proofItem)) {
      if (proofItem && 'error' in proofItem) onError(new Error(proofItem.error?.message || 'Wallet does not support TON proof'));
      return;
    }
    verifying = true;
    try {
      const account = wallet.account;
      const result = await postJSON(API.verify, {
        initData,
        address: account.address,
        network: account.chain,
        public_key: account.publicKey || undefined,
        proof: { ...proofItem.proof, state_init: account.walletStateInit }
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
