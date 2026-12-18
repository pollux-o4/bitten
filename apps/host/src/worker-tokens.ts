// HOST-006: 엔진 등록부에서 RemoteWorker 토큰 표 파일(origin → token)을 거울로 생성.
import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import type { EngineSpec } from './store.ts';

export interface WorkerTokensFs {
  readFileSync: typeof readFileSync;
  writeFileSync: typeof writeFileSync;
  mkdirSync: typeof mkdirSync;
  renameSync: typeof renameSync;
  chmodSync: typeof chmodSync;
}

const defaultFs: WorkerTokensFs = { readFileSync, writeFileSync, mkdirSync, renameSync, chmodSync };

export function resolveWorkerTokensPath(env: NodeJS.ProcessEnv, home: string = homedir()): string {
  const fromEnv = env.BITTEN_RW_TOKENS_FILE?.trim() || env.RW_TOKENS_FILE?.trim();
  return fromEnv || join(home, '.config', 'remoteworker', 'tokens.json');
}

function originOf(url: string): string | undefined {
  try {
    const parsed = new URL(url);
    return parsed.origin === 'null' ? undefined : parsed.origin;
  } catch {
    return undefined;
  }
}

function buildWorkerTokenTable(
  records: readonly Pick<EngineSpec, 'role' | 'url' | 'token'>[],
): Record<string, string> {
  const entries: Array<[string, string]> = [];
  for (const r of records) {
    if (r.role !== 'worker' || !r.token) continue;
    const origin = originOf(r.url);
    if (origin) entries.push([origin, r.token]);
  }
  entries.sort(([a], [b]) => a.localeCompare(b));
  return Object.fromEntries(entries);
}

export function syncWorkerTokens(
  records: readonly Pick<EngineSpec, 'role' | 'url' | 'token'>[],
  path: string,
  fs: WorkerTokensFs = defaultFs,
): boolean {
  const next = `${JSON.stringify(buildWorkerTokenTable(records), null, 2)}\n`;
  try {
    if (fs.readFileSync(path, 'utf8') === next) return false;
  } catch {
    // 파일이 없거나 읽을 수 없으면 새로 쓴다.
  }
  fs.mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, next, { encoding: 'utf8', mode: 0o600 });
  fs.chmodSync(tmp, 0o600);
  fs.renameSync(tmp, path);
  return true;
}

/** 엔진 등록부가 바뀐 모든 곳의 단일 진입점: 토큰 표를 등록부와 맞춘다(경로 없으면 할 일 없음). */
export function refreshWorkerTokens(deps: {
  store: { engines: { list(): readonly Pick<EngineSpec, 'role' | 'url' | 'token'>[] } };
  workerTokensPath?: string | undefined;
}): void {
  if (deps.workerTokensPath) syncWorkerTokens(deps.store.engines.list(), deps.workerTokensPath);
}
