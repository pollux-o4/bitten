// ComfyUI HTTP API 어댑터(Adapter). 관심사별 모듈(http/*)을 ComfyPort 하나로 묶는다.
import type { ComfyPort } from '@bitten/domain';
import { createClient } from './http/client.ts';
import { createFiles } from './http/files.ts';
import { createJobs } from './http/jobs.ts';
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
}

export function createComfyHttp(opts: ComfyHttpOptions): ComfyPort {
  const client = createClient(opts.baseUrl, opts.fetch);
  return {
    id: opts.id,
    label: opts.label,
    health: () => readHealth(client),
    ...createJobs(client, opts.id, opts.socket),
    ...createFiles(client),
    ...createModels(client),
    ...createWorkflows(client),
  };
}
