import { describe, expect, it } from 'vitest';
import {
  activeBaseUrl,
  DEFAULT_HOST,
  getActiveHostId,
  type HostProfile,
  loadHosts,
  normalizeHostUrl,
  saveHosts,
  setActiveHostId,
} from './hosts';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('HOST-001 host 서버 프로필 관리', () => {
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

  it('host_001_default_profile: 기본 서버 프로필은 항상 포함되고 삭제할 수 없다', () => {
    const s = mem();
    expect(loadHosts(s)).toEqual([DEFAULT_HOST]);
    expect(getActiveHostId(s)).toBe('default');
    expect(activeBaseUrl(s)).toBe('');

    saveHosts([], s);
    expect(loadHosts(s)).toEqual([DEFAULT_HOST]);

    saveHosts([{ id: 'default', name: '변조', url: 'https://evil.test' }], s);
    expect(loadHosts(s)).toEqual([DEFAULT_HOST]);
  });

  it('host_001_crud_and_active: 프로필 추가·수정·삭제와 활성 URL을 유지한다', () => {
    const s = mem();
    const home: HostProfile = { id: 'home', name: '집 데스크톱', url: 'http://100.64.0.10:8787/' };
    const work: HostProfile = { id: 'work', name: '작업실', url: 'https://work.ts.net/' };

    saveHosts([DEFAULT_HOST, home, work], s);
    expect(loadHosts(s)).toEqual([
      DEFAULT_HOST,
      { id: 'home', name: '집 데스크톱', url: 'http://100.64.0.10:8787' },
      { id: 'work', name: '작업실', url: 'https://work.ts.net' },
    ]);

    setActiveHostId('home', s);
    expect(getActiveHostId(s)).toBe('home');
    expect(activeBaseUrl(s)).toBe('http://100.64.0.10:8787');

    // 수정
    saveHosts([DEFAULT_HOST, { ...home, name: '집 GPU', url: 'https://home.ts.net/' }, work], s);
    expect(activeBaseUrl(s)).toBe('https://home.ts.net');

    // 활성 프로필을 삭제하면 기본 서버로 돌아간다
    saveHosts([DEFAULT_HOST, work], s);
    expect(getActiveHostId(s)).toBe('default');
    expect(activeBaseUrl(s)).toBe('');
  });

  it('host_001_ssr_safe: localStorage가 없어도 안전하게 기본값을 돌려준다', () => {
    expect(loadHosts()).toEqual([DEFAULT_HOST]);
    expect(() => saveHosts([{ id: 'h1', name: '테스트', url: 'http://localhost:8787' }])).not.toThrow();
    expect(getActiveHostId()).toBe('default');
    expect(() => setActiveHostId('h1')).not.toThrow();
    expect(activeBaseUrl()).toBe('');
  });
});
