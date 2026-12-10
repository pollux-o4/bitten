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

type Doc = {
  documentElement: Root & Pick<Element, 'classList'>;
  startViewTransition?: (update: () => void) => { finished: Promise<unknown> };
};
const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true;

/** 사용자 전환: 화면 전체를 한 번에 교차 페이드한다(View Transition). 개별 color 전환이 섞여 옛 색이 남는 중간 상태를 없앤다.
 *  지원하지 않거나 동작 줄이기면 즉시 적용(Strategy). */
export function switchTheme(t: Theme, doc: Doc = document as unknown as Doc, reduce = reducedMotion()) {
  const root = doc.documentElement;
  if (reduce || !doc.startViewTransition) return applyTheme(t, root);
  root.classList.add('theming');
  doc.startViewTransition(() => applyTheme(t, root)).finished.finally(() => root.classList.remove('theming'));
}

type Scheme = { addEventListener(type: 'change', f: () => void): void };
/** 운영체제가 밝기 모드를 바꿀 때(시스템 테마): 한 프레임 동안 전환을 꺼서 요소마다 다른 속도로 색이 바뀌는 중간 상태를 없앤다. */
export function calmSystemSwitch(
  root: Pick<Element, 'classList'> = document.documentElement,
  scheme: Scheme = matchMedia('(prefers-color-scheme: dark)'),
  frame: (f: () => void) => unknown = requestAnimationFrame,
) {
  scheme.addEventListener('change', () => {
    root.classList.add('theming');
    frame(() => frame(() => root.classList.remove('theming')));
  });
}
