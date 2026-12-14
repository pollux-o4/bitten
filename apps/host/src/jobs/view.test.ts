// JOB-002 대기 사유·엔진 점유 · SHARE-008 7: 보는 사람별 작업·엔진 상태.
import type { EngineDto } from '@bitten/contracts';
import { describe, expect, it } from 'vitest';
import type { MemberRecord } from '../share-records.ts';
import type { JobRecord } from '../store.ts';
import { enginesFor, jobsFor } from './view.ts';

const SEAL = { kty: 'EC', crv: 'P-256', x: 'x', y: 'y' } as const;
const job = (id: string, at: number, over: Partial<JobRecord> = {}): JobRecord => ({
  id,
  promptId: `p-${id}`,
  seed: 1,
  prompt: `secret ${id}`,
  model: 'm',
  aspect: '1:1',
  width: 8,
  height: 8,
  engine: 'amd',
  status: 'queued',
  progress: 0,
  assetIds: [],
  createdAt: at,
  ...over,
});
const member = (id: string, name: string, jobs: string[]): MemberRecord => ({ id, name, createdAt: 0, jobs });
const engine = (id: string): EngineDto => ({ id, label: id, state: 'up', queue: 0 });

const owner = job('o1', 1, { status: 'running', step: 12, steps: 30, eta: 9, preview: true });
const b = job('b1', 2, { sealTo: SEAL });
const c = job('c1', 3, { sealTo: SEAL });
const other = job('x1', 0, { engine: 'nvidia', status: 'running', step: 1, steps: 4 });
const jobs = [c, b, owner, other];
const members = [member('mb', 'B', ['b1']), member('mc', 'C', ['c1'])];

describe('JOB-002 대기 사유', () => {
  it('job_002_wait_ahead_counts_same_engine_only_on_queued', () => {
    const [mine] = jobsFor(jobs, { kind: 'member', jobs: ['c1'] });
    expect(mine?.ahead).toBe(2);
    expect(jobsFor([owner], { kind: 'owner' })[0]?.ahead).toBeUndefined();
  });

  it('job_002_wait_member_list_has_only_own_jobs', () => {
    const out = jobsFor(jobs, { kind: 'member', jobs: ['c1'] });
    expect(out.map((j) => j.id)).toEqual(['c1']);
    expect(JSON.stringify(out)).not.toMatch(/secret o1|secret b1/);
  });

  it('share_008_owner_list_has_no_member_jobs', () => {
    expect(jobsFor(jobs, { kind: 'owner' }).map((j) => j.id)).toEqual(['o1', 'x1']);
  });
});

describe('JOB-002 엔진 점유', () => {
  const list = [engine('amd'), engine('nvidia')];

  it('job_002_busy_member_sees_owner_steps_without_content', () => {
    const [amd] = enginesFor(list, jobs, members, { kind: 'member', jobs: ['c1'] });
    expect(amd?.busy).toEqual({ by: 'owner', step: 12, steps: 30 });
    expect(JSON.stringify(amd)).not.toMatch(/secret|preview|eta/);
  });

  it('job_002_busy_owner_sees_member_name', () => {
    const running = { ...b, status: 'running' as const, step: 3, steps: 20 };
    const [amd] = enginesFor(list, [running], members, { kind: 'owner' });
    expect(amd?.busy).toEqual({ by: 'member', name: 'B', step: 3, steps: 20 });
  });

  it('job_002_busy_absent_when_own_job_or_idle', () => {
    const [amd, nvidia] = enginesFor(list, jobs, members, { kind: 'owner' });
    expect(amd?.busy).toBeUndefined();
    expect(nvidia?.busy).toBeUndefined();
    expect(enginesFor(list, [], members, { kind: 'owner' })).toEqual(list);
  });
});
