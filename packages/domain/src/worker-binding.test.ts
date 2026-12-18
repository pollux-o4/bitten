import { describe, expect, it } from 'vitest';
import { bindWorkers } from './worker-binding.ts';

const W = [{ id: 'eng-colab', url: 'https://new.trycloudflare.com' }];
const node = (server_url: unknown) => ({
  class_type: 'RemoteConditioning',
  inputs: { server_url, timeout_seconds: 9 },
});

describe('host_006_worker_binding', () => {
  it('host_006_worker_binding: 엔진 id·등록 주소 참조는 지금 주소로, 모르는 값·링크는 그대로', () => {
    const g = {
      '1': node('eng-colab'),
      '2': node('HTTPS://new.trycloudflare.com/'),
      '3': node('http://x:8188'),
      '4': node(['1', 0]),
    };
    const out = bindWorkers(g, W);
    expect(out['1']?.inputs).toEqual({ server_url: W[0]?.url, timeout_seconds: 9 });
    expect(out['2']?.inputs.server_url).toBe(W[0]?.url);
    expect(out['3']).toBe(g['3']);
    expect(out['4']).toBe(g['4']);
    const untouched = { '3': node('http://x:8188') };
    expect(bindWorkers(untouched, W)).toBe(untouched);
  });
});
