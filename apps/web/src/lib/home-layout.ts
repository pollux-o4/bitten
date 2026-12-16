import { shapeOf } from './format';
import type { GenPort } from './gen-port';

export function homeLayout(role: GenPort['role'], s: { loaded: boolean; registered: number; up: number }) {
  const connect = role === 'owner' && s.loaded && s.registered === 0;
  return { connect, results: !connect, engineOff: s.loaded && !connect && s.up === 0 };
}

export function sharePictures<T>(
  pictures: readonly T[],
  busy: boolean,
  limit = 8,
): { latest: T | undefined; recent: T[] } {
  const latest = busy ? undefined : pictures[0];
  const from = latest ? 1 : 0;
  return { latest, recent: pictures.slice(from, from + limit) };
}

export function lastFailure<J extends { status: string; createdAt: number }>(jobs: readonly J[]): J | undefined {
  let lastDone = 0;
  for (const j of jobs) if (j.status === 'done' && j.createdAt > lastDone) lastDone = j.createdAt;
  return jobs.find((j) => j.status === 'failed' && j.createdAt > lastDone);
}

export const STAGE_ORDER = ['status', 'result'] as const;
type Cell = { readonly span: 2 | 4; readonly rows: 1 | 2 };
export type StageShape = { axis: 'x' | 'y'; status: Cell; result: Cell & { ratio: number } };
const SIDE: Cell = { span: 2, rows: 2 };
const ROW: Cell = { span: 4, rows: 1 };
export function stageShape(ratio: number | undefined): StageShape {
  const r = shapeOf(ratio ?? 1);
  const wide = r > 1;
  return { axis: wide ? 'y' : 'x', status: wide ? ROW : SIDE, result: { ...(wide ? ROW : SIDE), ratio: r } };
}

// JOB-002: ComfyUI 대기열에 이미 보낸 내 작업이 포함되므로 엔진별 max로 중복 계산 방지.
export function waitingCount(
  engines: readonly { id: string; queue: number }[],
  mine: readonly { engine: string }[],
): number {
  const per = new Map<string, number>();
  for (const j of mine) per.set(j.engine, (per.get(j.engine) ?? 0) + 1);
  let n = 0;
  for (const e of engines) {
    n += Math.max(e.queue, per.get(e.id) ?? 0);
    per.delete(e.id);
  }
  for (const k of per.values()) n += k; // 꺼진 엔진에 걸린 내 작업
  return n;
}

// JOB-002: 정렬 없이 한 번 훑기 O(n). 도는 작업 > 대기, 같으면 먼저 건 것.
export function heroJob<J extends { status: string; createdAt: number }>(active: readonly J[]): J | undefined {
  const before = (a: J, b: J) =>
    (a.status === 'running') !== (b.status === 'running') ? a.status === 'running' : a.createdAt < b.createdAt;
  let pick: J | undefined;
  for (const j of active) if (!pick || before(j, pick)) pick = j;
  return pick;
}
