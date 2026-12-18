// SHARE-018: 방 서명 키(ECDSA P-256) 및 방장 연결 봉인 키(ECDH P-256) 생성·로드·서명·검증.
import {
  createHash,
  createPrivateKey,
  generateKeyPairSync,
  type KeyObject,
  webcrypto,
} from 'node:crypto';
import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { RoomKeyDto, SealKeyDto } from '@bitten/contracts';

const { subtle } = webcrypto;
const ALG = { name: 'ECDSA', namedCurve: 'P-256' } as const;
const SIGN_ALG = { name: 'ECDSA', hash: 'SHA-256' } as const;

export interface RoomKey {
  readonly publicKey: RoomKeyDto;
  readonly fingerprint: string;
  readonly sealPublicKey: SealKeyDto;
  readonly sealPrivateKey: KeyObject;
  sign(data: string | Uint8Array): Promise<string>;
  verify(data: string | Uint8Array, sig: string, key?: RoomKeyDto): Promise<boolean>;
}

const toBytes = (data: string | Uint8Array): Uint8Array<ArrayBuffer> =>
  typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);

export const sha256Base64url = (data: string | Uint8Array): string =>
  createHash('sha256').update(data).digest('base64url');

export async function fingerprintOfKey(jwk: RoomKeyDto): Promise<string> {
  const pub = await subtle.importKey('jwk', jwk, ALG, true, ['verify']);
  const spki = new Uint8Array(await subtle.exportKey('spki', pub));
  return sha256Base64url(spki);
}

export async function verifyWithRoomKey(data: string | Uint8Array, sig: string, key: RoomKeyDto): Promise<boolean> {
  try {
    const pub = await subtle.importKey('jwk', key, ALG, false, ['verify']);
    const sigBytes = Buffer.from(sig, 'base64url');
    return await subtle.verify(SIGN_ALG, pub, sigBytes, toBytes(data));
  } catch {
    return false;
  }
}

interface StoredKeyFile {
  privateJwk: JsonWebKey;
  publicJwk: RoomKeyDto;
  sealPrivateJwk?: JsonWebKey;
  sealPublicJwk?: SealKeyDto;
}

function readKeyFile(filePath: string): StoredKeyFile | undefined {
  try {
    return JSON.parse(readFileSync(filePath, 'utf8')) as StoredKeyFile;
  } catch {
    return undefined;
  }
}

function writeKeyFile(filePath: string, data: StoredKeyFile): void {
  mkdirSync(dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(data)}\n`, { encoding: 'utf8', mode: 0o600 });
  chmodSync(tmp, 0o600);
  renameSync(tmp, filePath);
}

function createSealKeyPair(): { sealPrivateJwk: JsonWebKey; sealPublicJwk: SealKeyDto; sealPrivateKey: KeyObject } {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const pub = publicKey.export({ format: 'jwk' });
  const sealPrivateJwk = privateKey.export({ format: 'jwk' }) as JsonWebKey;
  const sealPublicJwk: SealKeyDto = { kty: 'EC', crv: 'P-256', x: pub.x ?? '', y: pub.y ?? '' };
  return { sealPrivateJwk, sealPublicJwk, sealPrivateKey: privateKey };
}

export async function loadOrCreateRoomKey(filePath?: string): Promise<RoomKey> {
  const stored = filePath ? readKeyFile(filePath) : undefined;
  let privateKey: webcrypto.CryptoKey;
  let privateJwk: JsonWebKey;
  let publicKeyDto: RoomKeyDto;
  let dirty = false;

  if (stored) {
    privateJwk = stored.privateJwk;
    privateKey = await subtle.importKey('jwk', privateJwk, ALG, false, ['sign']);
    publicKeyDto = stored.publicJwk;
  } else {
    const pair = await subtle.generateKey(ALG, true, ['sign', 'verify']);
    privateKey = pair.privateKey;
    privateJwk = await subtle.exportKey('jwk', pair.privateKey);
    const pubJwk = await subtle.exportKey('jwk', pair.publicKey);
    publicKeyDto = { kty: 'EC', crv: 'P-256', x: pubJwk.x ?? '', y: pubJwk.y ?? '' };
    dirty = true;
  }

  let sealPublicKey: SealKeyDto;
  let sealPrivateKey: KeyObject;
  let sealPrivateJwk: JsonWebKey;
  if (stored?.sealPrivateJwk && stored.sealPublicJwk) {
    sealPrivateJwk = stored.sealPrivateJwk;
    sealPublicKey = stored.sealPublicJwk;
    sealPrivateKey = createPrivateKey({ key: sealPrivateJwk as webcrypto.JsonWebKey, format: 'jwk' });
  } else {
    const created = createSealKeyPair();
    sealPrivateJwk = created.sealPrivateJwk;
    sealPublicKey = created.sealPublicJwk;
    sealPrivateKey = created.sealPrivateKey;
    dirty = true;
  }
  if (filePath && dirty) {
    writeKeyFile(filePath, { privateJwk, publicJwk: publicKeyDto, sealPrivateJwk, sealPublicJwk: sealPublicKey });
  }

  const fingerprint = await fingerprintOfKey(publicKeyDto);
  return {
    publicKey: publicKeyDto,
    fingerprint,
    sealPublicKey,
    sealPrivateKey,
    async sign(data) {
      const sig = await subtle.sign(SIGN_ALG, privateKey, toBytes(data));
      return Buffer.from(sig).toString('base64url');
    },
    verify(data, sig, key = publicKeyDto) {
      return verifyWithRoomKey(data, sig, key);
    },
  };
}
