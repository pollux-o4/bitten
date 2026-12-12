import { describe, expect, it } from 'vitest';
import { normalizeEngineUrl } from './engine-prefs';

describe('HOST-001 엔진 주소', () => {
  it('host_001_normalize_url: http/https만 허용, 스킴 없으면 http, 끝 슬래시 제거', () => {
    expect(normalizeEngineUrl('http://localhost:8787')).toBe('http://localhost:8787');
    expect(normalizeEngineUrl('  https://gpu.tailnet.ts.net///  ')).toBe('https://gpu.tailnet.ts.net');
    expect(normalizeEngineUrl('https://example.com:8443/bitten/')).toBe('https://example.com:8443/bitten');
    expect(normalizeEngineUrl('ftp://example.com')).toBeUndefined();
    expect(normalizeEngineUrl('localhost:8787')).toBe('http://localhost:8787');
    expect(normalizeEngineUrl('100.81.175.44:18188')).toBe('http://100.81.175.44:18188');
    expect(normalizeEngineUrl('http://')).toBeUndefined();
    expect(normalizeEngineUrl('   ')).toBeUndefined();
  });
});
