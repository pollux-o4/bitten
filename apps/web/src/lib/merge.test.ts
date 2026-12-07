import { describe, expect, it } from 'vitest';
import { mergeById } from './merge';

describe('JOB-002 목록 병합', () => {
  it('job_002_submitted_jobs_already_streamed_are_not_duplicated', () => {
    // SSE가 POST 응답보다 먼저 와서 최신 상태(running)가 이미 목록에 있다.
    const current = [
      { id: 'b', v: 'running' },
      { id: 'a', v: 'running' },
      { id: 'old', v: 'done' },
    ];
    const submitted = [
      { id: 'a', v: 'queued' },
      { id: 'b', v: 'queued' },
      { id: 'c', v: 'queued' },
    ];
    expect(mergeById(submitted, current)).toEqual([
      { id: 'c', v: 'queued' },
      { id: 'b', v: 'running' },
      { id: 'a', v: 'running' },
      { id: 'old', v: 'done' },
    ]);
  });
});
