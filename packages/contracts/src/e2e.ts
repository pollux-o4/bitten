// RELAY-001 종단간 암호화(중계는 키를 모름). Noise NKpsk 꼴(ECDH P-256: 모든 브라우저 WebCrypto 지원): 폰 임시키 × (PC 고정키, PC 임시키) → HKDF(salt=psk) → 방향별 AES-256-GCM, 순번 nonce로 재전송 차단.
const subtle = globalThis.crypto.subtle;
const ECDH = { name: 'ECDH', namedCurve: 'P-256' } as const;
const INFO = new TextEncoder().encode('bitten-e2e-v1');
const KEY_BYTES = 65;
const PSK_BYTES = 32;
const TAG_BYTES = 16;
const E2E_HELLO = 1;
const E2E_REPLY = 2;

export interface E2eChannel {
  seal(plain: Uint8Array): Promise<Uint8Array>;
  open(sealed: Uint8Array): Promise<Uint8Array | null>;
}

export interface HostKeys {
  readonly privateKey: CryptoKey;
  readonly publicRaw: Uint8Array;
}

const b64u = {
  encode: (bytes: Uint8Array) =>
    btoa(String.fromCharCode(...bytes))
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replace(/=+$/, ''),
  decode: (text: string) =>
    Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0)),
};

export { b64u };

const buf = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.byteLength;
  }
  return out;
}

async function generate(): Promise<CryptoKeyPair & { publicRaw: Uint8Array }> {
  const pair = (await subtle.generateKey(ECDH, true, ['deriveBits'])) as CryptoKeyPair;
  return { ...pair, publicRaw: new Uint8Array(await subtle.exportKey('raw', pair.publicKey)) };
}

async function dh(privateKey: CryptoKey, publicRaw: Uint8Array): Promise<Uint8Array> {
  const pub = await subtle.importKey('raw', buf(publicRaw), ECDH, false, []);
  return new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: pub }, privateKey, 256));
}

function nonce(counter: number): Uint8Array {
  const n = new Uint8Array(12);
  new DataView(n.buffer).setBigUint64(4, BigInt(counter));
  return n;
}

async function deriveKeys(ikm: Uint8Array, psk: Uint8Array, transcript: Uint8Array) {
  const base = await subtle.importKey('raw', buf(ikm), 'HKDF', false, ['deriveBits']);
  const bits = new Uint8Array(
    await subtle.deriveBits(
      { name: 'HKDF', hash: 'SHA-256', salt: buf(psk), info: buf(concat(INFO, transcript)) },
      base,
      512,
    ),
  );
  const aes = (raw: Uint8Array) => subtle.importKey('raw', buf(raw), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { c2s: await aes(bits.subarray(0, 32)), s2c: await aes(bits.subarray(32)) };
}

function channel(sendKey: CryptoKey, recvKey: CryptoKey, sendFrom: number, recvFrom: number): E2eChannel {
  let sendN = sendFrom;
  let recvN = recvFrom;
  let broken = false;
  return {
    async seal(plain) {
      const iv = nonce(sendN++);
      return new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: buf(iv) }, sendKey, buf(plain)));
    },
    async open(sealed) {
      if (broken) return null;
      try {
        const iv = nonce(recvN);
        const plain = await subtle.decrypt({ name: 'AES-GCM', iv: buf(iv) }, recvKey, buf(sealed));
        recvN++;
        return new Uint8Array(plain);
      } catch {
        broken = true;
        return null;
      }
    },
  };
}

export async function generateHostKeys(): Promise<HostKeys & { pkcs8: Uint8Array }> {
  const pair = await generate();
  const pkcs8 = new Uint8Array(await subtle.exportKey('pkcs8', pair.privateKey));
  return { privateKey: pair.privateKey, publicRaw: pair.publicRaw, pkcs8 };
}

export async function importHostKeys(pkcs8: Uint8Array, publicRaw: Uint8Array): Promise<HostKeys> {
  const privateKey = await subtle.importKey('pkcs8', buf(pkcs8), ECDH, false, ['deriveBits']);
  return { privateKey, publicRaw };
}

export async function initiate(hostPublic: Uint8Array, psk: Uint8Array) {
  const eph = await generate();
  const hello = concat(Uint8Array.of(E2E_HELLO), eph.publicRaw);
  async function finish(reply: Uint8Array): Promise<E2eChannel | null> {
    if (reply.byteLength !== 1 + KEY_BYTES + TAG_BYTES || reply[0] !== E2E_REPLY) return null;
    const hostEph = reply.subarray(1, 1 + KEY_BYTES);
    const ikm = concat(await dh(eph.privateKey, hostPublic), await dh(eph.privateKey, hostEph));
    const keys = await deriveKeys(ikm, psk, concat(eph.publicRaw, hostEph, hostPublic));
    const confirm = channel(keys.c2s, keys.s2c, 0, 0);
    if ((await confirm.open(reply.subarray(1 + KEY_BYTES))) === null) return null;
    return channel(keys.c2s, keys.s2c, 0, 1);
  }
  return { hello, finish };
}

export async function respond(
  host: HostKeys,
  psk: Uint8Array,
  hello: Uint8Array,
): Promise<{ reply: Uint8Array; channel: E2eChannel } | null> {
  if (hello.byteLength !== 1 + KEY_BYTES || hello[0] !== E2E_HELLO) return null;
  const phoneEph = hello.subarray(1);
  const eph = await generate();
  const ikm = concat(await dh(host.privateKey, phoneEph), await dh(eph.privateKey, phoneEph));
  const keys = await deriveKeys(ikm, psk, concat(phoneEph, eph.publicRaw, host.publicRaw));
  const confirm = channel(keys.s2c, keys.c2s, 0, 0);
  const tag = await confirm.seal(new Uint8Array(0));
  return { reply: concat(Uint8Array.of(E2E_REPLY), eph.publicRaw, tag), channel: channel(keys.s2c, keys.c2s, 1, 0) };
}

// 중계↔PC 다중화: [u32 세션][u8 종류][내용]. 중계는 내용을 해석하지 않는다.
export const PIPE_OPEN = 0;
export const PIPE_DATA = 1;
export const PIPE_CLOSE = 2;

export function encodePipe(sid: number, kind: number, payload?: Uint8Array): Uint8Array {
  const out = new Uint8Array(5 + (payload?.byteLength ?? 0));
  new DataView(out.buffer).setUint32(0, sid);
  out[4] = kind;
  if (payload) out.set(payload, 5);
  return out;
}

export function decodePipe(bytes: Uint8Array): { sid: number; kind: number; payload: Uint8Array } | null {
  if (bytes.byteLength < 5) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { sid: view.getUint32(0), kind: bytes[4] as number, payload: bytes.subarray(5) };
}

/** 주소의 방 ID = 방 토큰 해시(새어도 PC 행세 불가). 키는 링크 # 조각에만 싣는다. */
/** 방 토큰: PC가 스스로 만든 비밀(32자 이상 base64url). 중계는 등록 목록 없이 이 형식만 받는다(RELAY-001 10). */
export const isRoomToken = (token: string): boolean => /^[\w-]{32,128}$/.test(token);

export async function roomIdFromToken(token: string): Promise<string> {
  const digest = new Uint8Array(await subtle.digest('SHA-256', new TextEncoder().encode(token)));
  return b64u.encode(digest.subarray(0, 16));
}

export const pairKey = (publicRaw: Uint8Array, psk: Uint8Array) => `${b64u.encode(publicRaw)}.${b64u.encode(psk)}`;
export function parsePairKey(text: string): { hostPublic: Uint8Array; psk: Uint8Array } | null {
  const [pub, psk] = text.split('.');
  if (!pub || !psk) return null;
  try {
    const out = { hostPublic: b64u.decode(pub), psk: b64u.decode(psk) };
    return out.hostPublic.byteLength === KEY_BYTES && out.psk.byteLength === PSK_BYTES ? out : null;
  } catch {
    return null;
  }
}
