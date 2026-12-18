// ComfyUI HTTP API 어댑터(Adapter). 관심사별 모듈(http/*)을 ComfyPort 하나로 묶는다.
import type { ComfyPort } from '@bitten/domain';
import type { FrontendReader } from './frontend/reader.ts';
import { createClient } from './http/client.ts';
import { createEngineVersion } from './http/engine-version.ts';
import { createFiles } from './http/files.ts';
import { createJobs } from './http/jobs.ts';
import { createNodeLocale } from './http/locale.ts';
import { createModels } from './http/models.ts';
import { readHealth } from './http/stats.ts';
import { createWorkflows } from './http/workflows.ts';
import type { SocketFactory } from './live.ts';

export { instanceOf } from './http/stats.ts';

export interface ComfyHttpOptions {
  readonly id: string;
  readonly label: string;
  readonly baseUrl: string;
  readonly fetch?: typeof fetch;
  /** 진행 웹소켓 생성기(JOB-002). 기본은 전역 WebSocket. */
  readonly socket?: SocketFactory;
  /** SHARE-008: 스트림 결과 그래프를 넣기 전 웹소켓 연결을 기다리는 한도(기본 5초). */
  readonly liveOpenTimeoutMs?: number;
  /** UI 형식 워크플로를 읽는 쪽(ADR-0009). 엔진들이 하나를 함께 쓴다. 없으면 API 형식만 읽는다. */
  readonly reader?: FrontendReader;
  readonly role?: 'main' | 'worker';
  readonly token?: string;
  readonly endsAt?: number;
}

function withWorkerToken(fetchFn: typeof fetch, token: string | undefined): typeof fetch {
  if (!token) return fetchFn;
  return ((input, init) => {
    const headers = new Headers(init?.headers);
    headers.set('X-RW-Token', token);
    return fetchFn(input, { ...init, headers });
  }) as typeof fetch;
}

export function createComfyHttp(opts: ComfyHttpOptions): ComfyPort {
  const client = createClient(opts.baseUrl, withWorkerToken(opts.fetch ?? globalThis.fetch, opts.token));
  // 읽기 결과와 번역이 같은 판을 보도록 하나를 함께 쓴다.
  const engine = createEngineVersion(client);
  return {
    id: opts.id,
    label: opts.label,
    url: opts.baseUrl,
    ...(opts.role ? { role: opts.role } : {}),
    ...(opts.endsAt !== undefined ? { endsAt: opts.endsAt } : {}),
    health: () => readHealth(client),
    ...createJobs(client, opts.id, opts.socket, opts.liveOpenTimeoutMs),
    ...createFiles(client),
    ...createModels(client),
    ...createWorkflows(client, opts.baseUrl.replace(/\/+$/, ''), opts.reader, engine),
    nodeLocale: createNodeLocale(client, engine.screen),
  };
}
