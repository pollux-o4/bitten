// SHARE-008 3: 참여자 결과 봉인. 임시 ECDH P-256 + HKDF-SHA256 + AES-256-GCM, 받는 쪽은 참여자 공개키(JWK).
// host는 개인키가 없어 봉인본을 풀 수 없다. 여는 쪽은 참여자 브라우저(WebCrypto)이고 형식은 이 파일이 정본이다.
import {
  createCipheriv,
  createDecipheriv,
  createPublicKey,
  diffieHellman,
  generateKeyPairSync,
  hkdfSync,
  type KeyObject,
  randomBytes,
} from 'node:crypto';
import type { SealKeyDto } from '@bitten/contracts';
import type { Store } from './store.ts';

/** 참여자 공개키(JWK, P-256). */
export type MemberPublicKey = SealKeyDto;

const INFO = Buffer.from('bitten-seal-v1');
const IV = 12;
const TAG = 16;
/** 봉인본: 임시 공개키(raw, 65바이트) · IV · 암호문 · 태그를 잇는다. */
const EPH = 65;

const keyFor = (secret: Buffer, eph: Buffer) => Buffer.from(hkdfSync('sha256', secret, eph, INFO, 32));

export function seal(recipient: MemberPublicKey, plain: Uint8Array): Uint8Array {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const eph = publicKey.export({ format: 'der', type: 'spki' }).subarray(-EPH);
  const secret = diffieHellman({ privateKey, publicKey: createPublicKey({ key: recipient, format: 'jwk' }) });
  const iv = randomBytes(IV);
  const c = createCipheriv('aes-256-gcm', keyFor(secret, eph), iv);
  const body = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([eph, iv, body, c.getAuthTag()]);
}

/** 여는 쪽 참조 구현(테스트·도구용). 실제로 여는 곳은 참여자 기기다. 틀린 키면 예외. */
export function open(recipient: KeyObject, sealed: Uint8Array): Uint8Array {
  const b = Buffer.from(sealed);
  const eph = b.subarray(0, EPH);
  const iv = b.subarray(EPH, EPH + IV);
  const tag = b.subarray(b.length - TAG);
  const ephKey = createPublicKey({
    key: { kty: 'EC', crv: 'P-256', x: b64(eph.subarray(1, 33)), y: b64(eph.subarray(33)) },
    format: 'jwk',
  });
  const d = createDecipheriv(
    'aes-256-gcm',
    keyFor(diffieHellman({ privateKey: recipient, publicKey: ephKey }), eph),
    iv,
  );
  d.setAuthTag(tag);
  return Buffer.concat([d.update(b.subarray(EPH + IV, b.length - TAG)), d.final()]);
}

const b64 = (b: Buffer) => b.toString('base64url');

/** 봉인해 저장한다. 평문은 이 함수 밖으로 나가지 않는다. */
export function saveSealed(
  store: Pick<Store, 'sealed'>,
  to: MemberPublicKey,
  id: string,
  at: number,
  plain: Uint8Array,
) {
  store.sealed.save({ id, createdAt: at, data: Buffer.from(seal(to, plain)).toString('base64url') });
}
