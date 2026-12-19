// RELAY-001 11: 제품 중계 접속 한 곳(Facade). main은 설정·키·터널 순서를 모른다.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { b64u } from '../../../packages/contracts/src/e2e.ts';
import { trustRelayOrigin } from './http/guard.ts';
import { connectRelay, type RelayConnection } from './relay-client.ts';
import { loadRelayIdentity, relayPairBase } from './relay-identity.ts';

/** 제품 중계(개발자가 운영하는 하나). 호스터는 아무것도 설치·등록하지 않는다. */
export const RELAY_URL_DEFAULT = 'wss://bitten-relay.orix2654.workers.dev';

type Env = Record<string, string | undefined>;

/** 주소: .env 값 → 제품 기본, `off`·가짜 모드면 끔. 토큰: .env 값 또는 데이터 폴더에 한 번 만든 비밀(0600). */
export function relaySettings(env: Env, tokenFile: string): { url: string; token: string } | undefined {
  const url = env.BITTEN_RELAY_URL ?? (env.BITTEN_FAKE === '1' ? 'off' : RELAY_URL_DEFAULT);
  if (url === 'off' || url === '') return undefined;
  if (env.BITTEN_RELAY_TOKEN) return { url, token: env.BITTEN_RELAY_TOKEN };
  if (existsSync(tokenFile)) return { url, token: readFileSync(tokenFile, 'utf8').trim() };
  const token = b64u.encode(globalThis.crypto.getRandomValues(new Uint8Array(32)));
  writeFileSync(tokenFile, token, { mode: 0o600 });
  return { url, token };
}

export interface RelayBoot {
  readonly pair: Awaited<ReturnType<typeof relayPairBase>>;
  readonly roomToken: string;
  /** host가 포트를 연 뒤 한 번: 중계 출처 신뢰 + 바깥 터널. */
  start(port: number, opts?: Parameters<typeof connectRelay>[4]): RelayConnection;
}

export async function bootRelay(env: Env, dataDir: string): Promise<RelayBoot | undefined> {
  const settings = relaySettings(env, join(dataDir, 'relay-token'));
  if (!settings) return undefined;
  const identity = await loadRelayIdentity(join(dataDir, 'relay-e2e.json'));
  return {
    pair: await relayPairBase(settings.url, settings.token, identity),
    roomToken: settings.token,
    start(port, opts) {
      trustRelayOrigin(settings.url);
      return connectRelay(settings.url, settings.token, port, identity, opts);
    },
  };
}
