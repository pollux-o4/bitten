// SHARE-011 5·7 · ADR-0029: host는 봉투를 모르고 나르기만 한다. 두 번째 ECDH가 발신자를 인증하고 AAD·본문 상대·nonce가 옮기기·되풀이를 막는다.
import { type EnvelopeDto, keyId, type SealKeyDto } from '@bitten/contracts';
import { b64url, fromB64url } from './bytes.ts';

const INFO = new TextEncoder().encode('bitten-dm-v1');
const ECDH = { name: 'ECDH', namedCurve: 'P-256' } as const;
const EPH = 65;
const IV = 12;
const enc = new TextEncoder();
const dec = new TextDecoder();

export interface DmKey {
  id: string;
  key: SealKeyDto;
}
export const withIds = async (keys: readonly SealKeyDto[]): Promise<DmKey[]> =>
  Promise.all(keys.map(async (key) => ({ id: await keyId(key), key })));

// p: 대화 상대, n: 발신자 nonce.
interface Inner {
  v: 1;
  t: string;
  p: string;
  n: string;
}

const pub = (k: SealKeyDto) => crypto.subtle.importKey('jwk', { ...k, ext: true }, ECDH, false, []);
const ecdh = async (priv: CryptoKey, other: CryptoKey) =>
  new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: other }, priv, 256));
async function aesKey(a: Uint8Array, b: Uint8Array, eph: Uint8Array, use: KeyUsage) {
  const ikm = await crypto.subtle.importKey('raw', new Uint8Array([...a, ...b]), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(eph), info: INFO },
    ikm,
    { name: 'AES-GCM', length: 256 },
    false,
    [use],
  );
}
const aad = (from: string, to: string) => enc.encode(`${from}.${to}`);

export async function sealFor(
  sender: { id: string; priv: CryptoKey },
  to: readonly DmKey[],
  body: { text: string; partner: string; nonce: string },
): Promise<EnvelopeDto[]> {
  const plain = enc.encode(JSON.stringify({ v: 1, t: body.text, p: body.partner, n: body.nonce } satisfies Inner));
  return Promise.all(
    to.map(async (r) => {
      const eph = await crypto.subtle.generateKey(ECDH, true, ['deriveBits']);
      const ephRaw = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
      const rk = await pub(r.key);
      const key = await aesKey(await ecdh(eph.privateKey, rk), await ecdh(sender.priv, rk), ephRaw, 'encrypt');
      const iv = crypto.getRandomValues(new Uint8Array(IV));
      const ct = new Uint8Array(
        await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad(sender.id, r.id) }, key, plain),
      );
      return { to: r.id, from: sender.id, box: b64url(new Uint8Array([...ephRaw, ...iv, ...ct])) };
    }),
  );
}

export async function openFrom(
  me: { id: string; priv: CryptoKey },
  msg: { nonce: string; envelopes: readonly EnvelopeDto[] },
  thread: { partner: string; mine: readonly DmKey[]; theirs: readonly DmKey[] },
): Promise<string | undefined> {
  const env = msg.envelopes.find((e) => e.to === me.id);
  const fromMine = thread.mine.find((k) => k.id === env?.from);
  const sender = fromMine ?? thread.theirs.find((k) => k.id === env?.from);
  if (!env || !sender) return undefined;
  try {
    const box = fromB64url(env.box);
    const eph = box.subarray(0, EPH);
    const sk = await pub(sender.key);
    const ephKey = await crypto.subtle.importKey('raw', new Uint8Array(eph), ECDH, false, []);
    const key = await aesKey(await ecdh(me.priv, ephKey), await ecdh(me.priv, sk), eph, 'decrypt');
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(box.subarray(EPH, EPH + IV)), additionalData: aad(env.from, env.to) },
      key,
      new Uint8Array(box.subarray(EPH + IV)),
    );
    const inner = JSON.parse(dec.decode(plain)) as Inner;
    if (inner.v !== 1 || inner.n !== msg.nonce) return undefined;
    if (fromMine && inner.p !== thread.partner) return undefined;
    return inner.t;
  } catch {
    return undefined;
  }
}

export const newNonce = () => b64url(crypto.getRandomValues(new Uint8Array(16)));

// 치우침 2^32/10^5 ≈ 0.002% — 대조용 표시라 무시할 만함.
export async function safetyNumber(ids: readonly string[]): Promise<string[]> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-512', enc.encode([...ids].sort().join('|'))));
  const view = new DataView(h.buffer);
  return Array.from({ length: 12 }, (_, i) => String(view.getUint32(i * 4) % 100_000).padStart(5, '0'));
}
