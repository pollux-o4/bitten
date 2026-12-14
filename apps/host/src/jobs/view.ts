// JOB-002 대기 사유·엔진 점유 · SHARE-008 7: 보는 사람마다 작업과 엔진 상태를 자른다(SSoT).
// 방장·참여자 라우트와 SSE가 함께 쓴다. 남의 작업은 누가(역할·이름)와 단계만 드러낸다.
import type { EngineDto, JobDto } from '@bitten/contracts';
import type { MemberRecord } from '../share-records.ts';
import type { JobRecord } from '../store.ts';
import { toJobDto } from './record.ts';

/** 보는 사람: 방장이거나, 작업 id 목록을 가진 참여자. */
export type JobViewer = { kind: 'owner' } | { kind: 'member'; jobs: readonly string[] };

const live = (j: JobRecord) => j.status === 'queued' || j.status === 'running';
const mineOf = (viewer: JobViewer) => {
  if (viewer.kind === 'owner') return (j: JobRecord) => !j.sealTo;
  const ids = new Set(viewer.jobs);
  return (j: JobRecord) => ids.has(j.id);
};

/**
 * 보는 사람의 작업만 돌려준다. 방장도 참여자 작업(sealTo)은 받지 않는다.
 * 대기 중인 내 작업에는 같은 엔진에서 먼저 들어온 대기·실행 작업 수(ahead)만 붙인다.
 */
export function jobsFor(jobs: readonly JobRecord[], viewer: JobViewer): JobDto[] {
  const mine = mineOf(viewer);
  const ahead = (j: JobRecord) =>
    jobs.filter((o) => o.engine === j.engine && live(o) && o.id !== j.id && o.createdAt < j.createdAt).length;
  return jobs.filter(mine).map((j) => (j.status === 'queued' ? { ...toJobDto(j), ahead: ahead(j) } : toJobDto(j)));
}

/** 엔진마다 지금 도는 남의 작업 요약(busy)을 붙인다. 내 작업이 돌면 붙이지 않는다. */
export function enginesFor(
  engines: readonly EngineDto[],
  jobs: readonly JobRecord[],
  members: readonly MemberRecord[],
  viewer: JobViewer,
): EngineDto[] {
  const mine = mineOf(viewer);
  return engines.map((e) => {
    const run = jobs.find((j) => j.engine === e.id && j.status === 'running');
    if (!run || mine(run)) return e;
    const name = run.sealTo ? members.find((m) => m.jobs.includes(run.id))?.name : undefined;
    const busy: NonNullable<EngineDto['busy']> = {
      by: run.sealTo ? 'member' : 'owner',
      ...(name ? { name } : {}),
      ...(run.step === undefined ? {} : { step: run.step }),
      ...(run.steps === undefined ? {} : { steps: run.steps }),
    };
    return { ...e, busy };
  });
}
