import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { encodeLinkCode, type LinkCode, parseLinkCode } from './link-code.ts';
import { encodeWorkerCode, parseWorkerCode, type WorkerCode } from './worker-code.ts';

// 붙여넣는 코드의 암묵 불변식: 왕복 보존·공백 무시·한 글자 손상은 거절 또는 다른 값(조용한 오독 없음).
const url = fc.webUrl({ validSchemes: ['https', 'http'] }).filter((u) => u.length <= 256 && !/\s/.test(u));
const workerCode: fc.Arbitrary<WorkerCode> = fc.record(
  { url, token: fc.string({ minLength: 1, maxLength: 256, unit: 'grapheme' }), endsAt: fc.nat() },
  { requiredKeys: ['url', 'token'] },
);
const b43 = fc.stringMatching(/^[\w-]{43}$/);
const linkCode: fc.Arbitrary<LinkCode> = fc.record({
  name: fc.string({ minLength: 1, maxLength: 32 }),
  fingerprint: b43,
  secret: b43,
  expiresAt: fc.nat(),
  endpoint: fc.record({
    kind: fc.constant('tailnet' as const),
    url: fc.webUrl({ validSchemes: ['https'] }).filter((u) => u.length <= 256),
  }),
});

describe('host_006_worker_code_properties', () => {
  it('host_006_worker_code_round_trip 끝 / 만 정리되고 나머지는 그대로', () => {
    fc.assert(
      fc.property(workerCode, fc.constantFrom('', ' ', '\n', '\t '), (c, pad) => {
        expect(parseWorkerCode(pad + encodeWorkerCode(c) + pad)).toEqual({ ...c, url: c.url.replace(/\/+$/, '') });
      }),
    );
  });
  it('host_006_worker_code_rejects_other_prefix 접두가 다르면 늘 undefined', () => {
    fc.assert(
      fc.property(workerCode, (c) => {
        expect(parseWorkerCode(encodeWorkerCode(c).replace('bw1.', 'bw2.'))).toBeUndefined();
      }),
    );
  });
});

describe('share_018_link_code_properties', () => {
  it('share_018_link_code_round_trip 연결 코드는 그대로 돌아온다', () => {
    fc.assert(
      fc.property(linkCode, (c) => {
        expect(parseLinkCode(` ${encodeLinkCode(c)}\n`)).toEqual(c);
      }),
    );
  });
  it('share_018_link_code_is_not_a_worker_code 두 코드는 서로의 읽기에서 거절된다', () => {
    fc.assert(
      fc.property(linkCode, workerCode, (l, w) => {
        expect(parseWorkerCode(encodeLinkCode(l))).toBeUndefined();
        expect(parseLinkCode(encodeWorkerCode(w))).toBeUndefined();
      }),
    );
  });
});
