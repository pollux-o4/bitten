// SHARE-008 참여자 쪽 봉인: 키쌍 만들기·개인키 감싸기·봉인본 열기(WebCrypto). 형식 정본은 host seal.ts.
// 봉인본 = 임시 공개키(raw 65B) ‖ IV 12B ‖ 암호문 ‖ 태그 16B, 키 = HKDF-SHA256(ECDH 비밀, salt = 임시 공개키, info).
import type { SealKeyDto } from '@bitten/contracts';

const INFO = new TextEncoder().encode('bitten-seal-v1');
const EPH = 65;
const IV = 12;
const ECDH = { name: 'ECDH', namedCurve: 'P-256' } as const;
const buf = (b: Uint8Array) => new Uint8Array(b); // 공유 버퍼가 아닌 ArrayBuffer 위로(WebCrypto 타입)

/** 5: 참여할 때 기기가 만든다. 공개키만 host로, 개인키는 감싸서 host에(6) · 그대로 이 기기에. */
export async function newSealPair(): Promise<{ publicKey: SealKeyDto; privateKey: CryptoKey }> {
  const pair = await crypto.subtle.generateKey(ECDH, true, ['deriveBits']);
  const { x = '', y = '' } = await crypto.subtle.exportKey('jwk', pair.publicKey);
  return { publicKey: { kty: 'EC', crv: 'P-256', x, y }, privateKey: pair.privateKey };
}

const aes = (raw: Uint8Array, use: KeyUsage) => crypto.subtle.importKey('raw', buf(raw), 'AES-GCM', false, [use]);

/** 6: 개인키(pkcs8)를 감싸기 키로 AES-256-GCM 감싼다(IV ‖ 암호문). */
export async function wrapPrivate(privateKey: CryptoKey, wrap: Uint8Array): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(IV));
  const pkcs8 = await crypto.subtle.exportKey('pkcs8', privateKey);
  const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(wrap, 'encrypt'), pkcs8);
  return new Uint8Array([...iv, ...new Uint8Array(body)]);
}

/** 6·SHARE-005 9: 새 기기에서 복구 비밀번호로 푼다. 기기 밖으로 다시 내보낼 수 없는 키로 들인다. 틀리면 예외. */
export async function unwrapPrivate(wrapped: Uint8Array, wrap: Uint8Array): Promise<CryptoKey> {
  const pkcs8 = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: buf(wrapped.subarray(0, IV)) },
    await aes(wrap, 'decrypt'),
    buf(wrapped.subarray(IV)),
  );
  return crypto.subtle.importKey('pkcs8', pkcs8, ECDH, false, ['deriveBits']);
}

/** 3: 봉인본 열기. 다른 키·깨진 본문이면 예외(AES-GCM 태그). */
export async function openSealed(privateKey: CryptoKey, sealed: Uint8Array): Promise<Uint8Array> {
  const eph = buf(sealed.subarray(0, EPH));
  const ephKey = await crypto.subtle.importKey('raw', eph, ECDH, false, []);
  const secret = await crypto.subtle.deriveBits({ name: 'ECDH', public: ephKey }, privateKey, 256);
  const hkdf = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  const raw = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: eph, info: INFO }, hkdf, 256);
  const iv = buf(sealed.subarray(EPH, EPH + IV));
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    await aes(new Uint8Array(raw), 'decrypt'),
    buf(sealed.subarray(EPH + IV)),
  );
  return new Uint8Array(plain);
}
