import { describe, expect, it } from 'vitest';
import { applyTheme, calmSystemSwitch, loadTheme, saveTheme, switchTheme } from './theme';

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
  it('ui_002_switch: 전환 API가 있으면 그 안에서 적용하고 끝나면 표시를 지운다, 동작 줄이기면 즉시 적용', async () => {
    const r = root();
    const cls = new Set<string>();
    let done!: () => void;
    const doc = {
      documentElement: {
        ...r,
        classList: {
          add: (c: string) => void cls.add(c),
          remove: (c: string) => void cls.delete(c),
        } as unknown as DOMTokenList,
      },
      startViewTransition: (u: () => void) => {
        u();
        return { finished: new Promise<void>((res) => (done = res)) };
      },
    };
    switchTheme('dark', doc, false);
    expect(r.a.get('data-theme')).toBe('dark');
    expect(cls.has('theming')).toBe(true);
    done();
    await Promise.resolve();
    await Promise.resolve();
    expect(cls.has('theming')).toBe(false);
    switchTheme('light', { documentElement: doc.documentElement }, true);
    expect(r.a.get('data-theme')).toBe('light');
  });

  it('ui_002_system: 운영체제 밝기 전환 동안만 전환을 끈다', () => {
    const cls = new Set<string>();
    let fire = () => {};
    const frames: (() => void)[] = [];
    const root = {
      classList: {
        add: (c: string) => void cls.add(c),
        remove: (c: string) => void cls.delete(c),
      } as unknown as DOMTokenList,
    };
    calmSystemSwitch(
      root,
      {
        addEventListener: (_, f) => {
          fire = f;
        },
      },
      (f) => frames.push(f),
    );
    fire();
    expect(cls.has('theming')).toBe(true);
    frames.shift()?.();
    expect(cls.has('theming')).toBe(true);
    frames.shift()?.();
    expect(cls.has('theming')).toBe(false);
  });
});
