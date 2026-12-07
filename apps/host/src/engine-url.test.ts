// HOST-004: 엔진 주소 허용 정책(SSRF 차단).
import { describe, expect, it } from 'vitest';
import { checkEngineUrl, isBlockedAddress, type LookupFn } from './engine-url.ts';

const lookup =
  (table: Record<string, string[]>): LookupFn =>
  async (h) => {
    const hit = table[h];
    if (!hit) throw new Error('ENOTFOUND');
    return hit;
  };
const ok = (url: string, l: LookupFn = lookup({}), selfPort?: number) => checkEngineUrl(url, { lookup: l, selfPort });

describe('HOST-004 엔진 주소 정책', () => {
  it('host_004_allows_loopback_and_lan', async () => {
    expect(await ok('http://127.0.0.1:8188')).toBeUndefined();
    expect(await ok('http://192.168.0.10:8188')).toBeUndefined();
    expect(await ok('http://[::1]:8188')).toBeUndefined();
    expect(await ok('http://gpu-box:8188', lookup({ 'gpu-box': ['10.0.0.5'] }))).toBeUndefined();
  });

  it('host_004_blocks_metadata_link_local_and_unspecified', async () => {
    for (const u of ['http://169.254.169.254', 'http://0.0.0.0:8188', 'http://[fe80::1]:8188', 'http://[::]:1']) {
      expect(await ok(u)).toBeDefined();
    }
    expect(await ok('http://metadata.google.internal')).toBeDefined();
    // 이름이 금지 대역으로 풀리는 경우(DNS로 우회)
    expect(await ok('http://sneaky.example', lookup({ 'sneaky.example': ['169.254.169.254'] }))).toBeDefined();
    expect(isBlockedAddress('::ffff:169.254.169.254')).toBe(true);
  });

  it('host_004_blocks_credentials_unknown_names_and_self', async () => {
    expect(await ok('http://u:p@127.0.0.1:8188')).toBeDefined();
    expect(await ok('http://nowhere.invalid')).toBeDefined();
    expect(await ok('http://127.0.0.1:7860', lookup({}), 7860)).toBeDefined();
    expect(await ok('http://localhost:7860', lookup({ localhost: ['127.0.0.1'] }), 7860)).toBeDefined();
  });
});
