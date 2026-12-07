// UI-002: 테마 선택(시스템·라이트·다크). 시스템이면 data-theme을 지워 prefers-color-scheme을 따른다(DESIGN.md §3).
const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

const KEY = 'bitten-theme';
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;
type Root = Pick<Element, 'setAttribute' | 'removeAttribute'>;

export function loadTheme(s: Storage = localStorage): Theme {
  const v = s.getItem(KEY);
  return (THEMES as readonly string[]).includes(v ?? '') ? (v as Theme) : 'system';
}
export const saveTheme = (t: Theme, s: Storage = localStorage) => s.setItem(KEY, t);
export function applyTheme(t: Theme, root: Root = document.documentElement) {
  if (t === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', t);
}
