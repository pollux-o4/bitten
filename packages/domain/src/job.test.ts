import { describe, expect, it } from 'vitest';
import type { JobStatus } from './index.ts';
import { canTransition, judge, LOST_ERROR, nextStatus, SILENCE_LIMIT_MS } from './job.ts';

const ALL_STATUSES: readonly JobStatus[] = ['queued', 'running', 'done', 'failed', 'canceled'];
const TERMINAL: readonly JobStatus[] = ['done', 'failed', 'canceled'];

describe('JOB-001 job lifecycle', () => {
  it('job_001_allowed_transitions', () => {
    expect(canTransition('queued', 'running')).toBe(true);
    expect(canTransition('queued', 'canceled')).toBe(true);
    // 관측 사이에 running을 건너뛰고 끝난 작업(빠른 실패·짧은 실행)도 엔진 결과를 따른다.
    expect(canTransition('queued', 'done')).toBe(true);
    expect(canTransition('queued', 'failed')).toBe(true);
    expect(canTransition('running', 'done')).toBe(true);
    expect(canTransition('running', 'failed')).toBe(true);
    expect(canTransition('running', 'canceled')).toBe(true);
  });

  it('job_001_disallowed_transitions', () => {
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
    expect(nextStatus('queued', 'failed')).toBe('failed');
    expect(nextStatus('running', 'queued')).toBe('running');
    for (const term of TERMINAL) {
      for (const eng of ALL_STATUSES) {
        expect(nextStatus(term, eng)).toBe(term);
      }
    }
  });
});

describe('JOB-001 reconcile verdict', () => {
  const running = { status: 'running', progress: 0.5, images: [] } as const;

  it('job_001_seen_state_passes_through', () => {
    expect(judge(running, 0, 10)).toEqual({ kind: 'seen', state: running });
  });

  it('job_001_unseen_within_grace_waits', () => {
    expect(judge(undefined, 0, SILENCE_LIMIT_MS - 1)).toEqual({ kind: 'wait' });
    expect(judge(new Error('ECONNRESET'), 0, SILENCE_LIMIT_MS - 1)).toEqual({ kind: 'wait' });
  });

  it('job_001_unseen_past_grace_is_abandoned_with_reason', () => {
    expect(judge(undefined, 0, SILENCE_LIMIT_MS)).toEqual({ kind: 'abandon', error: LOST_ERROR });
    expect(judge(new Error('timeout'), 0, SILENCE_LIMIT_MS)).toEqual({ kind: 'abandon', error: 'timeout' });
  });
});
