import { toGB } from './units.ts';

// HOST-007: 사용량(한 번 훑기, 묶음 기준은 호출자가 고름)과 실행 전 판정(신호등). 여유 계수는 호출자가 WF-002 FIT_MARGIN을 넘긴다.
const GIB = 2 ** 30;

export interface UsageJob {
  readonly owner: string;
  readonly engine: string;
  readonly workflow?: string;
  readonly status: 'queued' | 'running' | 'done' | 'failed' | 'canceled';
  readonly startedAt?: number;
  readonly finishedAt?: number;
  readonly peakVramGb?: number;
}
export interface UsageRow {
  readonly id: string;
  readonly runs: number;
  readonly gpuSec: number;
  readonly running: number;
}
const doneMs = (j: UsageJob): number | undefined =>
  j.status === 'done' && j.startedAt !== undefined && j.finishedAt !== undefined
    ? Math.max(0, j.finishedAt - j.startedAt)
    : undefined;

/** keyOf로 묶어 runs·gpuSec·running 집계 O(n). 기본은 사람별. 키가 없으면 그 작업은 뺀다. */
export function foldUsage(
  jobs: Iterable<UsageJob>,
  keyOf: (j: UsageJob) => string | undefined = (j) => j.owner,
): UsageRow[] {
  const byId = new Map<string, { runs: number; gpuMs: number; running: number }>();
  for (const job of jobs) {
    const key = keyOf(job);
    if (key === undefined) continue;
    let row = byId.get(key);
    if (!row) {
      row = { runs: 0, gpuMs: 0, running: 0 };
      byId.set(key, row);
    }
    if (job.status === 'done') {
      row.runs += 1;
      row.gpuMs += doneMs(job) ?? 0;
    } else if (job.status === 'queued' || job.status === 'running') {
      row.running += 1;
    }
  }
  const out: UsageRow[] = [];
  for (const [id, row] of byId)
    out.push({ id, runs: row.runs, gpuSec: Math.round(row.gpuMs / 1000), running: row.running });
  return out.sort((a, b) => b.runs - a.runs);
}

/** 예상 소요 초: 그 워크플로 done 평균, 없으면 엔진 평균. sessionLeftSec 0 = 끝남, warnSec = 소요 모를 때 곧 꺼짐 기준(HOST-006 7). */
export function estimateSec(jobs: Iterable<UsageJob>, engine: string, workflow?: string): number | undefined {
  let wMs = 0;
  let wN = 0;
  let eMs = 0;
  let eN = 0;
  for (const j of jobs) {
    if (j.engine !== engine) continue;
    const ms = doneMs(j);
    if (ms === undefined) continue;
    eMs += ms;
    eN += 1;
    if (workflow !== undefined && j.workflow === workflow) {
      wMs += ms;
      wN += 1;
    }
  }
  if (wN) return wMs / wN / 1000;
  return eN ? eMs / eN / 1000 : undefined;
}

/** HOST-007 5: 그 워크플로 done 작업에서 잰 최고 VRAM(GB). 기록이 없으면 undefined. 한 번 훑기. */
export function measuredVramGb(jobs: Iterable<UsageJob>, workflow?: string): number | undefined {
  if (workflow === undefined) return undefined;
  let peak: number | undefined;
  for (const j of jobs) {
    if (j.status !== 'done' || j.workflow !== workflow || j.peakVramGb === undefined) continue;
    if (peak === undefined || j.peakVramGb > peak) peak = j.peakVramGb;
  }
  return peak;
}

export interface RunnableInput {
  readonly engineUp: boolean;
  readonly sessionLeftSec?: number;
  readonly warnSec: number;
  readonly vramGb?: number;
  readonly needGb?: number;
  readonly modelBytes?: readonly number[];
  readonly margin: number;
  readonly queue: number;
  readonly avgSec?: number;
}
export type RunnableVerdict =
  | { verdict: 'go' }
  | { verdict: 'wait'; reason: 'queue'; waitSec?: number }
  | { verdict: 'no'; reason: 'session' | 'down' }
  | { verdict: 'no'; reason: 'ending'; leftSec: number }
  | { verdict: 'no'; reason: 'vram'; needGb: number; freeGb: number };

const vramShort = (i: RunnableInput): RunnableVerdict | undefined => {
  if (i.vramGb === undefined) return undefined;
  if (i.needGb !== undefined) {
    return i.needGb > i.vramGb ? { verdict: 'no', reason: 'vram', needGb: i.needGb, freeGb: i.vramGb } : undefined;
  }
  if (!i.modelBytes?.length) return undefined;
  const need = Math.max(...i.modelBytes) * i.margin;
  return need / GIB > i.vramGb ? { verdict: 'no', reason: 'vram', needGb: toGB(need), freeGb: i.vramGb } : undefined;
};
const endsFirst = (left: number, i: RunnableInput, waitSec = 0): boolean =>
  i.avgSec ? waitSec + i.avgSec > left : left <= i.warnSec;

export function judgeRunnable(input: RunnableInput): RunnableVerdict {
  const left = input.sessionLeftSec;
  if (left !== undefined && left <= 0) return { verdict: 'no', reason: 'session' };
  if (!input.engineUp) return { verdict: 'no', reason: 'down' };
  const vram = vramShort(input);
  if (vram) return vram;
  const waitSec = input.avgSec ? Math.round(input.queue * input.avgSec) : undefined;
  if (left !== undefined && endsFirst(left, input, waitSec))
    return { verdict: 'no', reason: 'ending', leftSec: Math.round(left) };
  if (input.queue > 0)
    return waitSec === undefined ? { verdict: 'wait', reason: 'queue' } : { verdict: 'wait', reason: 'queue', waitSec };
  return { verdict: 'go' };
}
