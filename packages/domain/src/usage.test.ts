import { describe, expect, it } from 'vitest';
import { avgDoneSec, foldUsage, judgeRunnable, type RunnableInput, type RunnableVerdict } from './usage.ts';

const GIB = 2 ** 30;
const MARGIN = 1.2;

describe('host_007_usage_fold', () => {
  it('host_007_usage_fold: 한 번 훑기로 사람별 runs·gpuSec·running을 집계하고 runs 내림차순으로 정렬한다', () => {
    const jobs = [
      { owner: 'm1', engine: 'e1', status: 'done' as const, startedAt: 1_000, finishedAt: 11_000 },
      { owner: 'owner', engine: 'e1', status: 'done' as const, startedAt: 0, finishedAt: 5_000 },
      { owner: 'owner', engine: 'e1', status: 'done' as const, startedAt: 10_000, finishedAt: 25_000 },
      { owner: 'm1', engine: 'e1', status: 'running' as const, startedAt: 30_000 },
      { owner: 'm2', engine: 'e1', status: 'queued' as const },
      { owner: 'owner', engine: 'e1', status: 'failed' as const, startedAt: 0, finishedAt: 9_000 },
    ];
    expect(foldUsage(jobs)).toEqual([
      { id: 'owner', runs: 2, gpuSec: 20, running: 0 },
      { id: 'm1', runs: 1, gpuSec: 10, running: 1 },
      { id: 'm2', runs: 0, gpuSec: 0, running: 1 },
    ]);
    expect(avgDoneSec(jobs, 'e1')).toBe(10);
  });

  it('host_007_usage_fold: 빈 목록이면 빈 배열과 평균 없음을 돌려준다', () => {
    expect(foldUsage([])).toEqual([]);
    expect(avgDoneSec([], 'e1')).toBeUndefined();
  });
});

describe('host_007_runnable_verdict', () => {
  it.each<[string, RunnableInput, RunnableVerdict]>([
    [
      'session > down > vram > queue',
      { engineUp: false, sessionEnded: true, vramGb: 8, modelBytes: [20 * GIB], margin: MARGIN, queue: 5, avgSec: 10 },
      { verdict: 'no', reason: 'session' },
    ],
    [
      'down > vram > queue',
      { engineUp: false, sessionEnded: false, vramGb: 8, modelBytes: [20 * GIB], margin: MARGIN, queue: 2 },
      { verdict: 'no', reason: 'down' },
    ],
    [
      'vram > queue',
      {
        engineUp: true,
        sessionEnded: false,
        vramGb: 12,
        modelBytes: [4 * GIB, 11 * GIB],
        margin: MARGIN,
        queue: 2,
        avgSec: 10,
      },
      { verdict: 'no', reason: 'vram', needGb: 13.2, freeGb: 12 },
    ],
    [
      'queue with avgSec',
      { engineUp: true, sessionEnded: false, vramGb: 24, modelBytes: [6 * GIB], margin: MARGIN, queue: 3, avgSec: 10 },
      { verdict: 'wait', reason: 'queue', waitSec: 30 },
    ],
    [
      'queue without avgSec',
      { engineUp: true, sessionEnded: false, margin: MARGIN, queue: 2 },
      { verdict: 'wait', reason: 'queue' },
    ],
    [
      'go (no modelBytes skips vram)',
      { engineUp: true, sessionEnded: false, margin: MARGIN, queue: 0 },
      { verdict: 'go' },
    ],
  ])('host_007_runnable_verdict: %s', (_name, input, expected) => {
    expect(judgeRunnable(input)).toEqual(expected);
  });
});
