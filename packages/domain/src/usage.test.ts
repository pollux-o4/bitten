import { describe, expect, it } from 'vitest';
import {
  estimateSec,
  foldUsage,
  judgeRunnable,
  measuredVramGb,
  type RunnableInput,
  type RunnableVerdict,
} from './usage.ts';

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
    expect(estimateSec(jobs, 'e1')).toBe(10);
    expect(foldUsage(jobs, (j) => j.engine)).toEqual([{ id: 'e1', runs: 3, gpuSec: 30, running: 2 }]);
  });

  it('host_007_estimate: 워크플로 기록이 있으면 그 평균, 없으면 엔진 평균', () => {
    const jobs = [
      { owner: 'o', engine: 'e1', workflow: 'w1', status: 'done' as const, startedAt: 0, finishedAt: 4_000 },
      { owner: 'o', engine: 'e1', workflow: 'w2', status: 'done' as const, startedAt: 0, finishedAt: 20_000 },
    ];
    expect(estimateSec(jobs, 'e1', 'w1')).toBe(4);
    expect(estimateSec(jobs, 'e1', 'w9')).toBe(12);
  });

  it('host_007_usage_fold: 빈 목록이면 빈 배열과 평균 없음을 돌려준다', () => {
    expect(foldUsage([])).toEqual([]);
    expect(estimateSec([], 'e1')).toBeUndefined();
  });

  it('host_007_measured_vram: 그 워크플로 done 작업의 peakVramGb 최대를 돌려준다', () => {
    const jobs = [
      { owner: 'o', engine: 'e1', workflow: 'w1', status: 'done' as const, peakVramGb: 10.5 },
      { owner: 'o', engine: 'e1', workflow: 'w1', status: 'done' as const, peakVramGb: 14 },
      { owner: 'o', engine: 'e1', workflow: 'w1', status: 'running' as const, peakVramGb: 20 },
      { owner: 'o', engine: 'e1', workflow: 'w2', status: 'done' as const, peakVramGb: 18 },
    ];
    expect(measuredVramGb(jobs, 'w1')).toBe(14);
    expect(measuredVramGb(jobs, 'w9')).toBeUndefined();
    expect(measuredVramGb(jobs)).toBeUndefined();
  });
});

describe('host_007_runnable_verdict', () => {
  it.each<[string, RunnableInput, RunnableVerdict]>([
    [
      'session > down > vram > queue',
      {
        engineUp: false,
        sessionLeftSec: 0,
        warnSec: 900,
        vramGb: 8,
        modelBytes: [20 * GIB],
        margin: MARGIN,
        queue: 5,
        avgSec: 10,
      },
      { verdict: 'no', reason: 'session' },
    ],
    [
      'down > vram > queue',
      { engineUp: false, warnSec: 900, vramGb: 8, modelBytes: [20 * GIB], margin: MARGIN, queue: 2 },
      { verdict: 'no', reason: 'down' },
    ],
    [
      'vram > queue',
      {
        engineUp: true,
        warnSec: 900,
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
      { engineUp: true, warnSec: 900, vramGb: 24, modelBytes: [6 * GIB], margin: MARGIN, queue: 3, avgSec: 10 },
      { verdict: 'wait', reason: 'queue', waitSec: 30 },
    ],
    [
      'queue without avgSec',
      { engineUp: true, warnSec: 900, margin: MARGIN, queue: 2 },
      { verdict: 'wait', reason: 'queue' },
    ],
    ['go (no modelBytes skips vram)', { engineUp: true, warnSec: 900, margin: MARGIN, queue: 0 }, { verdict: 'go' }],
    [
      'ending: 대기+한 번이 남은 시간을 넘으면 빨강',
      { engineUp: true, sessionLeftSec: 35, warnSec: 900, margin: MARGIN, queue: 3, avgSec: 10 },
      { verdict: 'no', reason: 'ending', leftSec: 35 },
    ],
    [
      'ending 아님: 남은 시간 안에 마치면 대기',
      { engineUp: true, sessionLeftSec: 41, warnSec: 900, margin: MARGIN, queue: 3, avgSec: 10 },
      { verdict: 'wait', reason: 'queue', waitSec: 30 },
    ],
    [
      'ending: 소요를 모르면 경고 시간 안이면 빨강',
      { engineUp: true, sessionLeftSec: 600, warnSec: 900, margin: MARGIN, queue: 0 },
      { verdict: 'no', reason: 'ending', leftSec: 600 },
    ],
    [
      'needGb: 잰 VRAM이 있으면 모델 크기 추정 대신 쓴다',
      { engineUp: true, warnSec: 900, vramGb: 12, needGb: 14, modelBytes: [5 * GIB], margin: MARGIN, queue: 0 },
      { verdict: 'no', reason: 'vram', needGb: 14, freeGb: 12 },
    ],
  ])('host_007_runnable_verdict: %s', (_name, input, expected) => {
    expect(judgeRunnable(input)).toEqual(expected);
  });
});
