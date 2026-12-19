import { sha256 } from '@ton/crypto';
import { Address, Cell, contractAddress, domainSignVerify, loadStateInit, TonClient4, type SignatureDomain } from '@ton/ton';
import { Buffer } from 'buffer';
import { CheckProofRequestDto } from './check-proof-request';
import { tryParsePublicKey } from './wallets-data';

const PREFIX = 'ton-proof-item-v2/';
const CONNECT_PREFIX = 'ton-connect';
const MAX_AGE_SECONDS = 10 * 60;

function signatureDomain(network: string): SignatureDomain {
  if (network === '-239' || network === '-3') return { type: 'empty' };
  const globalId = Number(network);
  if (!Number.isSafeInteger(globalId)) throw new Error('Invalid TON network');
  return { type: 'l2', globalId };
}

export async function verifyTonProof(
  body: CheckProofRequestDto,
  expectedDomain: string,
  client: TonClient4
): Promise<{ address: string; network: string }> {
  const stateInit = loadStateInit(Cell.fromBase64(body.proof.state_init).beginParse());
  const claimedAddress = Address.parse(body.address);
  const derivedAddress = contractAddress(claimedAddress.workChain, stateInit);
  if (!derivedAddress.equals(claimedAddress)) throw new Error('wallet_state_init_address_mismatch');

  // Only standard wallet code hashes recognized by the reviewed parser are accepted.
  // Unknown wallet implementations fail closed; do not trust client-supplied public_key.
  const publicKey = tryParsePublicKey(stateInit);
  if (!publicKey || publicKey.length !== 32) throw new Error('unsupported_wallet_code');
  if (body.public_key && !publicKey.equals(Buffer.from(body.public_key, 'hex'))) {
    throw new Error('wallet_public_key_mismatch');
  }

  if (body.network !== '-239') throw new Error('unsupported_network');
  if (body.proof.domain.value !== expectedDomain) throw new Error('wrong_domain');
  const domainBytes = Buffer.from(body.proof.domain.value, 'utf8');
  if (domainBytes.length !== body.proof.domain.lengthBytes) throw new Error('domain_length_mismatch');
  const payloadBytes = Buffer.from(body.proof.payload, 'utf8');
  if (payloadBytes.length > 128) throw new Error('payload_too_long');
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - body.proof.timestamp) > MAX_AGE_SECONDS) throw new Error('proof_timestamp_expired');

  const workchain = Buffer.alloc(4);
  workchain.writeInt32BE(derivedAddress.workChain, 0);
  const timestamp = Buffer.alloc(8);
  timestamp.writeBigUInt64LE(BigInt(body.proof.timestamp), 0);
  const domainLength = Buffer.alloc(4);
  domainLength.writeUInt32LE(domainBytes.length, 0);

  const message = Buffer.concat([
    Buffer.from(PREFIX, 'utf8'),
    workchain,
    derivedAddress.hash,
    domainLength,
    domainBytes,
    timestamp,
    payloadBytes
  ]);
  const messageHash = Buffer.from(await sha256(message));
  const signedDigest = Buffer.from(await sha256(Buffer.concat([
    Buffer.from([0xff, 0xff]),
    Buffer.from(CONNECT_PREFIX, 'utf8'),
    messageHash
  ])));
  const signature = Buffer.from(body.proof.signature, 'base64');
  if (signature.length !== 64) throw new Error('invalid_signature_length');

  const valid = await domainSignVerify({
    data: signedDigest,
    signature,
    publicKey,
    domain: signatureDomain(body.network)
  });
  if (!valid) throw new Error('invalid_ton_proof_signature');

  return { address: derivedAddress.toRawString(), network: body.network };
}
