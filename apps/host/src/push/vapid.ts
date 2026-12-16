// NOTI-002: RFC 8292 VAPID P-256 키쌍 생성·보관과 ES256 JWT 서명.
import { createPrivateKey, createSign, generateKeyPairSync } from 'node:crypto';
import type { Store } from '../store.ts';
import { b64uDecode, b64uEncode } from './crypto.ts';
import type { VapidKeyRecord } from './records.ts';

const VAPID_RECORD_ID = 'vapid';
const VAPID_EXP_SEC = 12 * 3600;
const VAPID_SUB = 'mailto:push@bitten.invalid';

/** 저장된 VAPID 키쌍을 돌려주고, 없으면 새로 만들어 저장한다. */
export function getOrCreateVapidKeys(store: Store, now: () => number): VapidKeyRecord {
  const existing = store.pushKeys.get(VAPID_RECORD_ID);
  if (existing) return existing;

  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const publicJwk = publicKey.export({ format: 'jwk' });
  const privateJwk = privateKey.export({ format: 'jwk' });
  const x = b64uDecode(publicJwk.x ?? '');
  const y = b64uDecode(publicJwk.y ?? '');
  const uncompressed = Buffer.concat([Buffer.from([0x04]), x, y]);

  const record: VapidKeyRecord = {
    id: VAPID_RECORD_ID,
    createdAt: now(),
    publicKey: b64uEncode(uncompressed),
    publicJwk,
    privateJwk,
  };
  store.pushKeys.save(record);
  return record;
}

/** RFC 8292 ES256 VAPID JWT 생성. */
export function signVapidJwt(opts: { endpoint: string; privateJwk: JsonWebKey; nowSec: number; sub?: string }): string {
  const aud = new URL(opts.endpoint).origin;
  const header = b64uEncode(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' }), 'utf8'));
  const payload = b64uEncode(
    Buffer.from(JSON.stringify({ aud, exp: opts.nowSec + VAPID_EXP_SEC, sub: opts.sub ?? VAPID_SUB }), 'utf8'),
  );
  const unsigned = `${header}.${payload}`;
  const key = createPrivateKey({ key: opts.privateJwk, format: 'jwk' });
  const signer = createSign('SHA256');
  signer.update(unsigned);
  const sig = signer.sign({ key, dsaEncoding: 'ieee-p1363' });
  return `${unsigned}.${b64uEncode(sig)}`;
}
