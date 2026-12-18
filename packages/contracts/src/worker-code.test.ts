import { describe, expect, it } from 'vitest';
import { encodeWorkerCode, parseWorkerCode } from './worker-code.ts';

describe('host_006_worker_code', () => {
  it('host_006_worker_code: 인코딩한 코드는 공백이 섞여도 같은 값으로 읽히고, 틀린 형식은 undefined', () => {
    const code = { url: 'https://a-b.trycloudflare.com', token: 'tok_-1', endsAt: 1_800_000_000_000 };
    expect(parseWorkerCode(`  ${encodeWorkerCode(code)}\n`)).toEqual(code);
    expect(parseWorkerCode(encodeWorkerCode({ url: 'https://x.test/', token: 't' }))).toEqual({
      url: 'https://x.test',
      token: 't',
    });
    for (const bad of ['', 'bw1.', 'bw1.!!!', 'xx.abc', `bw1.${btoa('{"u":"ftp://x","t":"a"}')}`]) {
      expect(parseWorkerCode(bad)).toBeUndefined();
    }
  });
});
