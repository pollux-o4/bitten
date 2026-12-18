// SHARE-018: 방 서명 키(ECDSA P-256, SHA-256) 생성·로드·지문·서명·검증.
import { createHash, webcrypto } from 'node:crypto';
import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { RoomKeyDto } from '@bitten/contracts';

const { subtle } = webcrypto;
const ALG = { name: 'ECDSA', namedCurve: 'P-256' } as const;
const SIGN_ALG = { name: 'ECDSA', hash: 'SHA-256' } as const;

export interface RoomKey {
  readonly publicKey: RoomKeyDto;
  readonly fingerprint: string;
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

export async function loadOrCreateRoomKey(filePath?: string): Promise<RoomKey> {
  const stored = filePath ? readKeyFile(filePath) : undefined;
  let privateKey: webcrypto.CryptoKey;
  let publicKeyDto: RoomKeyDto;

  if (stored) {
    privateKey = await subtle.importKey('jwk', stored.privateJwk, ALG, false, ['sign']);
    publicKeyDto = stored.publicJwk;
  } else {
    const pair = await subtle.generateKey(ALG, true, ['sign', 'verify']);
    privateKey = pair.privateKey;
    const privJwk = await subtle.exportKey('jwk', pair.privateKey);
    const pubJwk = await subtle.exportKey('jwk', pair.publicKey);
    publicKeyDto = { kty: 'EC', crv: 'P-256', x: pubJwk.x ?? '', y: pubJwk.y ?? '' };
    if (filePath) writeKeyFile(filePath, { privateJwk: privJwk, publicJwk: publicKeyDto });
  }

  const fingerprint = await fingerprintOfKey(publicKeyDto);
  return {
    publicKey: publicKeyDto,
    fingerprint,
    async sign(data) {
      const sig = await subtle.sign(SIGN_ALG, privateKey, toBytes(data));
      return Buffer.from(sig).toString('base64url');
    },
    verify(data, sig, key = publicKeyDto) {
      return verifyWithRoomKey(data, sig, key);
    },
  };
}
