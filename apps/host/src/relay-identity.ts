import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import {
  b64u,
  generateHostKeys,
  type HostKeys,
  importHostKeys,
  pairKey,
  roomIdFromToken,
} from '../../../packages/contracts/src/e2e.ts';

export interface RelayIdentity extends HostKeys {
  readonly psk: Uint8Array;
}

/** RELAY-001: PC 고정키와 psk. 처음 한 번 만들어 데이터 폴더에 0600으로 둔다(중계 서버에는 절대 안 감). */
export async function loadRelayIdentity(file: string): Promise<RelayIdentity> {
  if (existsSync(file)) {
    const saved = JSON.parse(readFileSync(file, 'utf8')) as { pkcs8: string; pub: string; psk: string };
    const keys = await importHostKeys(b64u.decode(saved.pkcs8), b64u.decode(saved.pub));
    return { ...keys, psk: b64u.decode(saved.psk) };
  }
  const keys = await generateHostKeys();
  const psk = globalThis.crypto.getRandomValues(new Uint8Array(32));
  const saved = { pkcs8: b64u.encode(keys.pkcs8), pub: b64u.encode(keys.publicRaw), psk: b64u.encode(psk) };
  writeFileSync(file, JSON.stringify(saved), { mode: 0o600 });
  return { privateKey: keys.privateKey, publicRaw: keys.publicRaw, psk };
}

/** 폰이 여는 주소. 키는 # 뒤(서버로 안 가는 조각)에만 싣는다. */
export async function relayPairBase(url: string, token: string, id: RelayIdentity) {
  const origin = new URL(url);
  origin.protocol = origin.protocol === 'ws:' ? 'http:' : 'https:';
  return { url: `${origin.origin}/r/${await roomIdFromToken(token)}`, key: pairKey(id.publicRaw, id.psk) };
}
