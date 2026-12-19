import { Address, TonClient4 } from '@ton/ton';
import { CheckProofRequest } from './check-proof-request';
import { verifyTonProof } from './ton-proof-service';

export interface PendingAttempt {
  telegramUserId: string;
  attemptId: string;
  expectedPayload: string;
  expiresAt: number;
}
export interface ChallengeStore {
  consume(payload: string, attemptId: string, nowSeconds: number): Promise<boolean>;
}
export interface SessionIssuer {
  rotateAndCreate(input: { telegramUserId: string; walletAddress: string; network: string }): Promise<void>;
}

/**
 * Call only after the HTTP adapter has verified Telegram initData/session,
 * enforced same-origin/CSRF policy, and loaded this pending attempt server-side.
 * The attemptId and Telegram ID must never come from the request body.
 */
export async function authenticateTonProof(
  rawBody: unknown,
  attempt: PendingAttempt,
  expectedDomain: string,
  store: ChallengeStore,
  sessions: SessionIssuer
): Promise<{ address: string; network: string }> {
  const body = CheckProofRequest.parse(rawBody);
  const now = Math.floor(Date.now() / 1000);
  if (attempt.expiresAt <= now) throw new Error('login_attempt_expired');
  if (body.proof.payload !== attempt.expectedPayload) throw new Error('challenge_attempt_mismatch');

  const client = new TonClient4({ endpoint: 'https://mainnet-v4.tonhubapi.com' });
  const identity = await verifyTonProof(body, expectedDomain, client);

  // Atomic consume must be implemented by the caller's DO/D1 adapter.
  if (!(await store.consume(body.proof.payload, attempt.attemptId, now))) {
    throw new Error('challenge_expired_replayed_or_wrong_attempt');
  }
  await sessions.rotateAndCreate({
    telegramUserId: attempt.telegramUserId,
    walletAddress: Address.parse(identity.address).toRawString(),
    network: identity.network
  });
  return identity;
}
