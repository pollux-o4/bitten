import { describe, expect, it } from 'vitest';
import {
  canonicalJson,
  canonicalLinkRequest,
  DEFAULT_LINK_QUOTA,
  LINK_CLOCK_SKEW_MS,
  LINK_NONCE_TTL_MS,
  LinkPolicy,
  linkClockOk,
  linkNonceFresh,
  linkQuotaVerdict,
  linkRequestTimingVerdict,
  pickTarget,
  safetyNumber,
  tallyLinkQuota,
} from './room-link.ts';

describe('share_018_domain', () => {
  it('share_018_canonical_request: 메서드 대문자·경로·시각·nonce·본문 해시 순서로 직렬화한다', () => {
    expect(canonicalLinkRequest('post', '/api/link/runs?a=1', 'hash123', 1_700_000_000_000, 'n-1')).toBe(
      'POST\n/api/link/runs?a=1\n1700000000000\nn-1\nhash123',
    );
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 }, u: undefined })).toBe('{"a":{"c":3,"d":2},"b":1}');
  });

  it('share_018_timing_and_nonce: 시각 창 ±5분과 nonce 재사용 10분 경계값을 판정한다', () => {
    const now = 1_700_000_000_000;
    expect(linkClockOk(now - LINK_CLOCK_SKEW_MS, now)).toBe(true);
    expect(linkClockOk(now + LINK_CLOCK_SKEW_MS, now)).toBe(true);
    expect(linkClockOk(now - LINK_CLOCK_SKEW_MS - 1, now)).toBe(false);
    expect(linkClockOk(now + LINK_CLOCK_SKEW_MS + 1, now)).toBe(false);

    expect(linkNonceFresh(undefined, now)).toBe(true);
    expect(linkNonceFresh(now - LINK_NONCE_TTL_MS, now)).toBe(true);
    expect(linkNonceFresh(now - LINK_NONCE_TTL_MS + 1, now)).toBe(false);

    expect(linkRequestTimingVerdict(now, undefined, now)).toBe('ok');
    expect(linkRequestTimingVerdict(now + LINK_CLOCK_SKEW_MS + 1, undefined, now)).toBe('link.clock');
    expect(linkRequestTimingVerdict(now, now - 1000, now)).toBe('link.replay');
  });

  it('share_018_link_policy: 상태·경로·꺼짐/funnel 조건으로 허용/거부를 판정한다', () => {
    expect(
      LinkPolicy.admit({ enabled: true, funnel: false, status: 'active', method: 'GET', path: '/api/jobs' }),
    ).toEqual({
      ok: false,
      httpStatus: 403,
      code: 'link.forbidden',
    });
    expect(
      LinkPolicy.admit({ enabled: false, funnel: false, status: 'active', method: 'GET', path: '/api/link/workflows' }),
    ).toEqual({ ok: false, httpStatus: 503, code: 'link.disabled' });
    expect(
      LinkPolicy.admit({ enabled: true, funnel: true, status: 'active', method: 'GET', path: '/api/link/workflows' }),
    ).toEqual({ ok: false, httpStatus: 503, code: 'link.disabled' });
    expect(LinkPolicy.admit({ enabled: true, funnel: false, method: 'POST', path: '/api/link/requests' })).toEqual({
      ok: true,
    });
    expect(LinkPolicy.admit({ enabled: true, funnel: false, method: 'GET', path: '/api/link/workflows' })).toEqual({
      ok: false,
      httpStatus: 401,
      code: 'link.unknownRoom',
    });
    expect(
      LinkPolicy.admit({ enabled: true, funnel: false, status: 'broken', method: 'GET', path: '/api/link/workflows' }),
    ).toEqual({ ok: false, httpStatus: 401, code: 'link.keyMismatch' });
    expect(
      LinkPolicy.admit({ enabled: true, funnel: false, status: 'pending-in', method: 'POST', path: '/api/link/runs' }),
    ).toEqual({ ok: false, httpStatus: 403, code: 'link.notActive' });
    expect(
      LinkPolicy.admit({
        enabled: true,
        funnel: false,
        status: 'pending-out',
        method: 'GET',
        path: '/api/link/requests/r1',
      }),
    ).toEqual({ ok: true });
    expect(
      LinkPolicy.admit({ enabled: true, funnel: false, status: 'active', method: 'POST', path: '/api/link/runs' }),
    ).toEqual({ ok: true });
  });

  it('share_018_link_quota: 하루 횟수·동시 대기를 판정하고 실패·취소는 차감하지 않는다', () => {
    const now = 1_700_000_000_000;
    const used = tallyLinkQuota(
      DEFAULT_LINK_QUOTA,
      [
        { at: now - 1000, status: 'done' },
        { at: now - 2000, status: 'failed' },
        { at: now - 3000, status: 'canceled' },
      ],
      now,
    );
    expect(used.runs).toBe(1);
    expect(linkQuotaVerdict(DEFAULT_LINK_QUOTA, used, 1, now)).toBe('ok');
    expect(linkQuotaVerdict(DEFAULT_LINK_QUOTA, used, 2, now)).toBe('queueFull');
    expect(linkQuotaVerdict(DEFAULT_LINK_QUOTA, { runs: 20, gpuMin: 0 }, 0, now)).toBe('exhausted');
    expect(linkQuotaVerdict({ ...DEFAULT_LINK_QUOTA, until: now }, used, 0, now)).toBe('expired');
  });

  it('share_018_pick_target: 내 엔진(일꾼 제외) 우선, 불가·대기 초과 시 적격 연결 방 중 대기 짧은 순', () => {
    const links = [
      { id: 'l-broken', status: 'broken' as const, reachable: true, quotaOk: true, published: ['wf1'], waiting: 0 },
      { id: 'l-slow', status: 'active' as const, reachable: true, quotaOk: true, published: ['wf1'], waiting: 4 },
      { id: 'l-fast', status: 'active' as const, reachable: true, quotaOk: true, published: ['wf1'], waiting: 1 },
      { id: 'l-other', status: 'active' as const, reachable: true, quotaOk: true, published: ['wf2'], waiting: 0 },
    ];
    expect(
      pickTarget(
        [
          { id: 'w1', role: 'worker', available: true, waiting: 0 },
          { id: 'e1', available: true, waiting: 2 },
        ],
        links,
        'wf1',
      ),
    ).toEqual({ kind: 'local', id: 'e1' });

    expect(pickTarget([{ id: 'e1', available: true, waiting: 5 }], links, 'wf1', 2)).toEqual({
      kind: 'link',
      id: 'l-fast',
    });

    expect(pickTarget([{ id: 'w1', role: 'worker', available: true, waiting: 0 }], links, 'wf1')).toEqual({
      kind: 'link',
      id: 'l-fast',
    });

    expect(pickTarget([{ id: 'e1', available: false, waiting: 0 }], links, 'wf-none')).toBeUndefined();
  });

  it('share_018_safety_number: 30자리 숫자이며 두 지문 순서에 무관하다', async () => {
    const a = await safetyNumber('fp-alpha', 'fp-beta');
    const b = await safetyNumber('fp-beta', 'fp-alpha');
    expect(a).toBe(b);
    expect(a).toMatch(/^\d{30}$/);
  });
});
