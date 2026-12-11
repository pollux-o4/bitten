import type { JobDto } from '@bitten/contracts';
import { describe, expect, it } from 'vitest';
import { jobToShow } from './runJob';

const job = (id: string, status: JobDto['status'], createdAt: number, rest: Partial<JobDto> = {}) =>
  ({ id, status, createdAt, workflow: 'w', ...rest }) as JobDto;
const shown = (jobs: JobDto[], seen = '') => jobToShow(jobs, 'w', seen)?.id;

describe('runJob', () => {
  it('wf_002_도는_작업_다음_먼저_넣은_작업_다음_지켜본_결과', () => {
    const jobs = [job('c', 'queued', 3), job('b', 'queued', 2), job('a', 'running', 1)];
    expect(shown(jobs)).toBe('a');
    expect(shown(jobs.slice(0, 2))).toBe('b');
    expect(shown([job('a', 'done', 1)], 'a')).toBe('a');
    expect(shown([job('a', 'failed', 1)], 'a')).toBe('a');
  });
  it('wf_002_남의_작업_지난_작업_취소한_작업은_보이지_않는다', () => {
    expect(shown([job('a', 'running', 1, { workflow: 'x' })])).toBeUndefined();
    expect(shown([job('a', 'running', 1, { custom: 'c' })])).toBeUndefined();
    expect(shown([job('a', 'done', 1)])).toBeUndefined();
    expect(shown([job('a', 'canceled', 1)], 'a')).toBeUndefined();
  });
});
