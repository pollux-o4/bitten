import { describe, expect, it } from 'vitest';
import { normalizeHostUrl } from './hosts';

describe('HOST-001 엔진 주소', () => {
  it('host_001_normalize_url: http/https만 허용, 스킴 없으면 http, 끝 슬래시 제거', () => {
    expect(normalizeHostUrl('http://localhost:8787')).toBe('http://localhost:8787');
    expect(normalizeHostUrl('  https://gpu.tailnet.ts.net///  ')).toBe('https://gpu.tailnet.ts.net');
    expect(normalizeHostUrl('https://example.com:8443/bitten/')).toBe('https://example.com:8443/bitten');
    expect(normalizeHostUrl('ftp://example.com')).toBeUndefined();
    expect(normalizeHostUrl('localhost:8787')).toBe('http://localhost:8787');
    expect(normalizeHostUrl('100.81.175.44:18188')).toBe('http://100.81.175.44:18188');
    expect(normalizeHostUrl('http://')).toBeUndefined();
    expect(normalizeHostUrl('   ')).toBeUndefined();
  });
});
