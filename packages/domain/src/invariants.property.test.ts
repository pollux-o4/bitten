import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { ApiGraph } from './graph.ts';
import { canTransition, nextStatus } from './job.ts';
import {
  canonicalLinkRequest,
  LINK_CLOCK_SKEW_MS,
  linkQuotaVerdict,
  linkRequestTimingVerdict,
  safetyNumber,
} from './room-link.ts';
import type { JobStatus } from './types.ts';
import { bindWorkers, type WorkerTarget } from './worker-binding.ts';

// 고친 버그·암묵 불변식을 성질로: 상태 흡수(JOB-001 31f12b71), 일꾼 묶기 멱등(HOST-006), 방 연결 판정(SHARE-018).
const STATUS: readonly JobStatus[] = ['queued', 'running', 'done', 'failed', 'canceled'];
const TERMINAL = new Set<JobStatus>(['done', 'failed', 'canceled']);
const status = fc.constantFrom(...STATUS);

describe('job_001_status_properties', () => {
  it('job_001_terminal_absorbs 어떤 관측 순서든 끝난 상태는 바뀌지 않고 대기로 돌아가지 않는다', () => {
    fc.assert(
      fc.property(fc.array(status), (seen) => {
        let cur: JobStatus = 'queued';
        for (const s of seen) {
          const next = nextStatus(cur, s);
          if (TERMINAL.has(cur)) expect(next).toBe(cur);
          if (cur !== 'queued') expect(next).not.toBe('queued');
          cur = next;
        }
      }),
    );
  });
  it('job_001_engine_result_wins 대기 중이면 엔진이 낸 끝 상태를 곧바로 따른다', () => {
    fc.assert(
      fc.property(fc.constantFrom<JobStatus>('done', 'failed', 'canceled'), (end) => {
        expect(canTransition('queued', end)).toBe(true);
      }),
    );
  });
});

const host = fc.stringMatching(/^[a-z]{1,8}$/);
const workers: fc.Arbitrary<WorkerTarget[]> = fc.uniqueArray(
  fc.record({ id: fc.stringMatching(/^eng-[a-f0-9]{4}$/), url: host.map((h) => `https://${h}.trycloudflare.com`) }),
  { selector: (w) => w.id, maxLength: 4 },
);
const graphOf = (refs: readonly (string | number)[]): ApiGraph =>
  Object.fromEntries(
    refs.map((r, i) => [String(i), { class_type: 'RemoteConditioning', inputs: { server_url: r, prompt: 'p' } }]),
  );

describe('host_006_binding_properties', () => {
  it('host_006_bind_idempotent 두 번 묶어도 한 번 묶은 것과 같다', () => {
    fc.assert(
      fc.property(workers, fc.array(fc.oneof(host, fc.nat())), (ws, extra) => {
        const refs = [...ws.flatMap((w) => [w.id, `${w.url.toUpperCase()}/`]), ...extra];
        const once = bindWorkers(graphOf(refs), ws);
        expect(bindWorkers(once, ws)).toBe(once);
      }),
    );
  });
  it('host_006_bind_only_worker_refs 일꾼을 가리키지 않는 칸·다른 입력은 그대로', () => {
    fc.assert(
      fc.property(
        workers,
        fc.array(fc.oneof(fc.nat(), fc.stringMatching(/^http:\/\/127\.0\.0\.1:\d{4}$/))),
        (ws, refs) => {
          const g = graphOf(refs);
          expect(bindWorkers(g, ws)).toBe(g);
        },
      ),
    );
  });
});

const fp = fc.stringMatching(/^[\w-]{43}$/);

describe('share_018_link_properties', () => {
  it('share_018_safety_number_symmetric 두 방이 같은 30자리 숫자를 본다', async () => {
    await fc.assert(
      fc.asyncProperty(fp, fp, async (a, b) => {
        const n = await safetyNumber(a, b);
        expect(n).toMatch(/^\d{30}$/);
        expect(await safetyNumber(b, a)).toBe(n);
      }),
    );
  });
  it('share_018_canonical_injective 서명 대상이 같으면 요청 필드도 같다', () => {
    const field = fc.stringMatching(/^[\w/:.-]{0,12}$/);
    const req = fc.tuple(fc.constantFrom('GET', 'POST'), field, field, fc.nat(), field);
    fc.assert(
      fc.property(req, req, (x, y) => {
        if (canonicalLinkRequest(...x) === canonicalLinkRequest(...y)) expect(x).toEqual(y);
      }),
    );
  });
  it('share_018_timing_window 시각 차 5분 안·처음 본 nonce만 통과', () => {
    fc.assert(
      fc.property(fc.integer({ min: -2 * LINK_CLOCK_SKEW_MS, max: 2 * LINK_CLOCK_SKEW_MS }), (skew) => {
        const now = 1_800_000_000_000;
        const v = linkRequestTimingVerdict(now + skew, undefined, now);
        expect(v === 'ok').toBe(Math.abs(skew) <= LINK_CLOCK_SKEW_MS);
        if (v === 'ok') expect(linkRequestTimingVerdict(now + skew, now, now)).toBe('link.replay');
      }),
    );
  });
  it('share_018_queue_monotone 대기가 늘면 통과에서 거절로만 바뀐다', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 10 }), fc.nat(12), (maxQueued, queued) => {
        const verdict = (q: number) => linkQuotaVerdict({ maxQueued }, { runs: 0, gpuMin: 0 }, q, 0);
        if (verdict(queued + 1) === 'ok') expect(verdict(queued)).toBe('ok');
      }),
    );
  });
});
