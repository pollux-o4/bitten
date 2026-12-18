import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { DAY_MS, quotaVerdict, tallyQuota } from './quota.ts';
import { estimateSec, foldUsage, judgeRunnable, type RunnableInput, type UsageJob } from './usage.ts';

// 암묵 불변식을 성질로 못 박는다: 보존(합계), 단조(한도), 경계(판정 순서).
const STATUS = ['queued', 'running', 'done', 'failed', 'canceled'] as const;
const job = fc
  .record({
    owner: fc.constantFrom('o', 'm1', 'm2'),
    engine: fc.constantFrom('e1', 'e2'),
    workflow: fc.constantFrom('w1', 'w2', undefined),
    status: fc.constantFrom(...STATUS),
    startedAt: fc.nat(1e6),
    dur: fc.nat(1e5),
  })
  .map(
    ({ dur, workflow, ...j }): UsageJob => ({ ...j, ...(workflow ? { workflow } : {}), finishedAt: j.startedAt + dur }),
  );

describe('host_007_usage_properties', () => {
  it('host_007_fold_conserves 어떤 묶음 기준이든 runs·running 합은 작업 수와 같다', () => {
    fc.assert(
      fc.property(
        fc.array(job),
        fc.constantFrom<(j: UsageJob) => string>(
          (j) => j.owner,
          (j) => j.engine,
        ),
        (jobs, key) => {
          const rows = foldUsage(jobs, key);
          expect(rows.reduce((s, r) => s + r.runs, 0)).toBe(jobs.filter((j) => j.status === 'done').length);
          expect(rows.reduce((s, r) => s + r.running, 0)).toBe(
            jobs.filter((j) => j.status === 'queued' || j.status === 'running').length,
          );
        },
      ),
    );
  });

  it('host_007_estimate_bounded 예상 초는 그 엔진 done 소요의 최소~최대 안', () => {
    fc.assert(
      fc.property(fc.array(job), fc.constantFrom('w1', 'w2', undefined), (jobs, wf) => {
        const secs = jobs
          .filter((j) => j.engine === 'e1' && j.status === 'done')
          .map((j) => ((j.finishedAt ?? 0) - (j.startedAt ?? 0)) / 1000);
        const est = estimateSec(jobs, 'e1', wf);
        if (!secs.length) {
          expect(est).toBeUndefined();
          return;
        }
        expect(est).toBeGreaterThanOrEqual(Math.min(...secs) - 1e-9);
        expect(est).toBeLessThanOrEqual(Math.max(...secs) + 1e-9);
      }),
    );
  });

  it('host_007_runnable_order 대기열이 있으면 go가 아니고, 끝난 세션은 언제나 session', () => {
    const input = fc.record({
      engineUp: fc.boolean(),
      sessionLeftSec: fc.option(fc.integer({ min: -10, max: 5000 }), { nil: undefined }),
      warnSec: fc.constant(900),
      margin: fc.constant(1.2),
      queue: fc.nat(10),
      avgSec: fc.option(fc.integer({ min: 1, max: 600 }), { nil: undefined }),
    });
    fc.assert(
      fc.property(input, (raw) => {
        const i = Object.fromEntries(
          Object.entries(raw).filter(([, v]) => v !== undefined),
        ) as unknown as RunnableInput;
        const r = judgeRunnable(i);
        if (i.sessionLeftSec !== undefined && i.sessionLeftSec <= 0)
          expect(r).toEqual({ verdict: 'no', reason: 'session' });
        if (i.queue > 0) expect(r.verdict).not.toBe('go');
        if (r.verdict === 'no' && r.reason === 'ending') expect(i.sessionLeftSec).toBeGreaterThan(0);
      }),
    );
  });
});

describe('share_017_quota_properties', () => {
  const use = fc.record({ at: fc.nat(3 * DAY_MS), startedAt: fc.nat(3 * DAY_MS), d: fc.nat(3_600_000) });
  it('share_017_window_subset 하루 창 사용량은 전체 사용량을 넘지 않는다', () => {
    fc.assert(
      fc.property(fc.array(use), fc.nat(3 * DAY_MS), (raw, now) => {
        const uses = raw.map((u) => ({ at: u.at, startedAt: u.startedAt, finishedAt: u.startedAt + u.d }));
        const day = tallyQuota({ per: 'day' }, uses, now);
        const all = tallyQuota({}, uses, now);
        expect(day.runs).toBeLessThanOrEqual(all.runs);
        expect(day.gpuMin).toBeLessThanOrEqual(all.gpuMin + 1e-9);
      }),
    );
  });

  it('share_017_monotone 덜 쓴 사람은 더 쓴 사람보다 엄격하게 막히지 않는다', () => {
    fc.assert(
      fc.property(fc.nat(50), fc.nat(50), fc.integer({ min: 1, max: 50 }), (a, b, max) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        const q = { maxRuns: max, maxGpuMin: max };
        if (quotaVerdict(q, { runs: hi, gpuMin: hi }, 0) === 'ok')
          expect(quotaVerdict(q, { runs: lo, gpuMin: lo }, 0)).toBe('ok');
      }),
    );
  });
});
