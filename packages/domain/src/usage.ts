import { toGB } from './units.ts';

// HOST-007: 사람별 사용량(한 번 훑기)과 실행 전 판정(신호등). 여유 계수는 호출자가 WF-002 FIT_MARGIN을 넘긴다.
const GIB = 2 ** 30;

export interface UsageJob {
  readonly owner: string;
  readonly engine: string;
  readonly status: 'queued' | 'running' | 'done' | 'failed' | 'canceled';
  readonly startedAt?: number;
  readonly finishedAt?: number;
}
export interface UsageRow {
  readonly id: string;
  readonly runs: number;
  readonly gpuSec: number;
  readonly running: number;
}
export function foldUsage(jobs: Iterable<UsageJob>): UsageRow[] {
  const byId = new Map<string, { runs: number; gpuMs: number; running: number }>();
  for (const job of jobs) {
    let row = byId.get(job.owner);
    if (!row) {
      row = { runs: 0, gpuMs: 0, running: 0 };
      byId.set(job.owner, row);
    }
    if (job.status === 'done') {
      row.runs += 1;
      if (job.startedAt !== undefined && job.finishedAt !== undefined && job.finishedAt >= job.startedAt) {
        row.gpuMs += job.finishedAt - job.startedAt;
      }
    } else if (job.status === 'queued' || job.status === 'running') {
      row.running += 1;
    }
  }
  const out: UsageRow[] = [];
  for (const [id, row] of byId) {
    out.push({ id, runs: row.runs, gpuSec: Math.round(row.gpuMs / 1000), running: row.running });
  }
  return out.sort((a, b) => b.runs - a.runs);
}

/** 그 엔진 done 작업 평균 GPU 초. 기록 없으면 없음. */
export function avgDoneSec(jobs: Iterable<UsageJob>, engine: string): number | undefined {
  let ms = 0;
  let n = 0;
  for (const j of jobs) {
    if (j.engine !== engine || j.status !== 'done' || j.startedAt === undefined || j.finishedAt === undefined) continue;
    ms += Math.max(0, j.finishedAt - j.startedAt);
    n += 1;
  }
  return n ? ms / n / 1000 : undefined;
}

export interface RunnableInput {
  readonly engineUp: boolean;
  readonly sessionEnded: boolean;
  readonly vramGb?: number;
  readonly modelBytes?: readonly number[];
  readonly margin: number;
  readonly queue: number;
  readonly avgSec?: number;
}
export type RunnableVerdict =
  | { verdict: 'go' }
  | { verdict: 'wait'; reason: 'queue'; waitSec?: number }
  | { verdict: 'no'; reason: 'session' | 'down' }
  | { verdict: 'no'; reason: 'vram'; needGb: number; freeGb: number };

export function judgeRunnable(input: RunnableInput): RunnableVerdict {
  if (input.sessionEnded) return { verdict: 'no', reason: 'session' };
  if (!input.engineUp) return { verdict: 'no', reason: 'down' };
  if (input.vramGb !== undefined && input.modelBytes && input.modelBytes.length > 0) {
    const need = Math.max(...input.modelBytes) * input.margin;
    if (need / GIB > input.vramGb) return { verdict: 'no', reason: 'vram', needGb: toGB(need), freeGb: input.vramGb };
  }
  if (input.queue > 0)
    return input.avgSec
      ? { verdict: 'wait', reason: 'queue', waitSec: Math.round(input.queue * input.avgSec) }
      : { verdict: 'wait', reason: 'queue' };
  return { verdict: 'go' };
}
