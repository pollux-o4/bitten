import { describe, expect, it } from 'vitest';
import type { JobStatus } from './index.ts';
import { canTransition, nextStatus } from './job.ts';

const ALL_STATUSES: readonly JobStatus[] = ['queued', 'running', 'done', 'failed', 'canceled'];
const TERMINAL: readonly JobStatus[] = ['done', 'failed', 'canceled'];

describe('JOB-001 job lifecycle', () => {
  it('job_001_allowed_transitions', () => {
    expect(canTransition('queued', 'running')).toBe(true);
    expect(canTransition('queued', 'canceled')).toBe(true);
    expect(canTransition('running', 'done')).toBe(true);
    expect(canTransition('running', 'failed')).toBe(true);
    expect(canTransition('running', 'canceled')).toBe(true);
  });

  it('job_001_disallowed_transitions', () => {
    expect(canTransition('queued', 'done')).toBe(false);
    expect(canTransition('queued', 'failed')).toBe(false);
    expect(canTransition('running', 'queued')).toBe(false);
    expect(canTransition('queued', 'queued')).toBe(false);
    expect(canTransition('running', 'running')).toBe(false);
  });

  it.each(TERMINAL)('job_001_terminal_%s_never_transitions', (from) => {
    for (const to of ALL_STATUSES) {
      expect(canTransition(from, to)).toBe(false);
    }
  });

  it('job_001_nextStatus_advances_valid_and_keeps_terminal', () => {
    expect(nextStatus('queued', 'running')).toBe('running');
    expect(nextStatus('queued', 'canceled')).toBe('canceled');
    expect(nextStatus('running', 'done')).toBe('done');
    expect(nextStatus('running', 'failed')).toBe('failed');
    expect(nextStatus('queued', 'done')).toBe('queued');
    for (const term of TERMINAL) {
      for (const eng of ALL_STATUSES) {
        expect(nextStatus(term, eng)).toBe(term);
      }
    }
  });
});
