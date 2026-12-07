import { describe, expect, it } from 'vitest';
import { applyTheme, loadTheme, saveTheme } from './theme';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const root = () => {
  const a = new Map<string, string>();
  return {
    a,
    setAttribute: (k: string, v: string) => void a.set(k, v),
    removeAttribute: (k: string) => void a.delete(k),
  };
};

describe('UI-002 테마 설정', () => {
  it('ui_002_persist: 저장한 테마를 다시 읽고, 모르는 값은 시스템으로 본다', () => {
    const s = mem();
    expect(loadTheme(s)).toBe('system');
    saveTheme('dark', s);
    expect(loadTheme(s)).toBe('dark');
    s.setItem('bitten-theme', 'neon');
    expect(loadTheme(s)).toBe('system');
  });
  it('ui_002_apply: 라이트·다크는 data-theme으로 강제, 시스템은 속성을 지운다', () => {
    const r = root();
    applyTheme('light', r);
    expect(r.a.get('data-theme')).toBe('light');
    applyTheme('system', r);
    expect(r.a.has('data-theme')).toBe(false);
  });
});
