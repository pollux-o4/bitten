// 디자인 토큰의 단일 원본(SSoT). tokens.css는 이 파일에서 생성한다: `pnpm --filter @bitten/ui tokens`.
// 계층: primitive → semantic(테마별) → layer(테마별). 컴포넌트는 semantic·layer 변수만 쓴다(DESIGN.md §1).

export const primitive = {
  'wine-300': '#e3899a',
  'wine-500': '#cc4466',
  'wine-600': '#b8325a',
  'wine-700': '#7a2338',
  'green-500': '#30d158',
  'green-700': '#248a3d',
  'amber-400': '#ffb340',
  'amber-700': '#8a5200',
  'red-400': '#ff6961',
  'red-700': '#c4001a',
  'teal-400': '#5cc8cf',
  'teal-700': '#1d6b73',
  black: '#000',
  'sand-50': '#e9e6df',
  'sand-750': '#2b2925',
  'sand-800': '#33302b',
  'sand-850': '#201e1b',
  'sand-900': '#151412',
  'sand-950': '#0d0c0b',
} as const;

type Primitive = keyof typeof primitive;
/** 브랜드 색(UI-010): CSS 변수를 못 쓰는 manifest·PNG 아이콘용이라 hex 그대로. mark=마크 · chrome=브라우저 줄 · splash=시작 화면. */
export const brand = {
  mark: primitive['wine-600'],
  chrome: primitive['wine-700'],
  splash: primitive['sand-850'],
} as const;

/** 브랜드 마크 기하(UI-010, 64 격자): 원 → 원으로 한 입 깎음 → 떨어져 나온 둥근 사각 조각. 앱 아이콘 생성기와 화면 마크(BMark)가 함께 읽는다. */
/** 앱 이름(워드마크). 브랜드라 번역하지 않는다. */
export const brandName = 'bitten';

export const markShape = {
  view: 64,
  body: { cx: 29, cy: 35, r: 27 },
  bite: { cx: 50, cy: 15, r: 15 },
  crumb: { x: 47, y: 5, size: 10, rx: 2.5 },
} as const;

const p = (name: Primitive) => `var(--p-${name})`;

/** 테마와 무관한 값: 서체·크기·간격·모서리·모션. */
export const scale = {
  // UI-007: 기기마다 글자 폭이 달라 레이아웃이 갈리지 않게 동봉 서체(Pretendard, OFL)를 맨 앞에 둔다.
  'font-sans': `"Pretendard Variable", -apple-system, BlinkMacSystemFont, system-ui, sans-serif`,
  'font-mono': `"SF Mono", ui-monospace, Menlo, monospace`,
  'fs-caption': '12px',
  'fs-footnote': '13px',
  'fs-body': '15px',
  'fs-title': '17px',
  'fs-headline': '22px',
  'fs-metric': '30px',
  'fs-large': '34px',
  'fs-display': 'clamp(30px, 4.6vw, 44px)',
  'track-display': '-0.03em',
  'lh-tight': '1.15',
  'track-tight': '-0.02em',
  'gap-tile': '16px',
  'gap-photo': '4px',
  'pad-tile': '18px',
  'pad-screen': '18px',
  'r-control': '14px',
  'r-tile': '26px',
  'r-photo': '6px',
  'r-sheet': '32px',
  'r-pill': '9999px',
  touch: '44px',
  /** 화면 아래 고정 탭 바가 차지하는 높이: 토스트·고정 바는 이 위에 쌓는다(겹침 방지 정본). */
  dock: 'calc(92px + env(safe-area-inset-bottom))',
  /** 바텀시트가 붙는 바닥: 기본은 탭 바 위. 탭 바를 숨긴 화면([data-covers-dock])은 이 값을 바꿔 시트를 화면 아래에 붙인다. */
  'sheet-floor': 'calc(var(--dock) + 6px)',
  /** 앱 셸 위아래 여백. 셸 패딩과 한 화면 높이에 맞추는 화면이 함께 읽는다. */
  'shell-top': 'calc(20px + env(safe-area-inset-top))',
  /** 화면 위 알림(BNotice)이 떠 있는 동안 그 키 + 간격. 알림이 실행 중에 바꾼다. */
  'notice-h': '0px',
  'shell-bottom': 'calc(var(--dock) + 28px)',
  /** 넓은 화면 사이드바(BSideBar) 폭. 셸이 넓은 화면에서 바꾸고, 떠 있는 표면이 이만큼 비켜선다. */
  'side-w': '0px',
  /** 떠 있는 도우미 단추(BFloatDock) 크기와, 옆·위 내용이 비워 둘 폭(단추+간격). */
  'fab-size': '56px',
  'fab-clear': 'calc(var(--fab-size) + 12px)',
  /** 고를 수 없는 조작(disabled)의 흐림. 모든 조작이 같은 값. */
  'dim-disabled': '0.45',
  'dur-fast': '120ms',
  'dur-base': '280ms',
  'dur-slow': '420ms',
  /** 처음 나타남(격자 차례 등장) · 항목 간 간격 · 반복 연출 한 바퀴. 자주 보는 화면이라 짧게(UI-006). */
  'dur-enter': '300ms',
  stagger: '24ms',
  /** 들어옴 차례(b-enter). 칸마다 덮어써 순번을 정하고, 정하지 않으면 차례의 끝. */
  'enter-k': '6',
  'dur-loop': '2.6s',
  /** 투명도 전환 길이. 동작 줄이기에서도 남는 유일한 길이(UI-006 규칙 6). */
  'dur-fade': '200ms',
  /** 곡선은 뜻으로 고른다(UI-006 규칙 2): 나타남·누름 / 화면 안 이동 / 시트·서랍·끌기 놓음. */
  'ease-out': 'cubic-bezier(.23, 1, .32, 1)',
  'ease-in-out': 'cubic-bezier(.77, 0, .175, 1)',
  spring: 'cubic-bezier(.32, .72, 0, 1)',
  'glass-blur': 'blur(28px) saturate(190%)',
} as const;

/** 테마가 바꾸는 값. 두 테마는 같은 키 집합을 가져야 한다(타입으로 강제). */
type ThemeTokens = Record<
  | 'canvas'
  | 'tile'
  | 'ink'
  | 'ink-muted'
  | 'tint'
  | 'tint-ink'
  | 'on-tint'
  | 'success'
  | 'warning'
  | 'danger'
  | 'accent'
  | 'media-bg'
  | 'tile-shadow'
  | 'tile-edge'
  | 'meter-track'
  | 'control'
  | 'field'
  | 'control-edge'
  | 'raise'
  | 'raise-md'
  | 'raise-sm'
  | 'inset'
  | 'inset-sm'
  | 'glass-fill'
  | 'glass-edge'
  | 'glass-solid'
  | 'glass-thick'
  | 'glass-shadow'
  | 'scrim',
  string
>;

/**
 * 높이·깊이(Factory): 그림자 한 겹. 경계는 --control-edge·--tile-edge 선이 맡는다. 높이 = 떠 있는 정도, 깊이(inset) = 켜짐·입력 칸.
 * 재질(평면·유리·입체)은 화면이 고르는 표현이고, 토큰은 용도만 정한다(DESIGN.md §2).
 */
const depth = (shade: string) => ({
  'tile-shadow': `0 1px 2px ${shade}`,
  raise: `0 6px 20px ${shade}`,
  'raise-md': `0 2px 8px ${shade}`,
  'raise-sm': `0 1px 2px ${shade}`,
  inset: `inset 0 1px 3px ${shade}`,
  'inset-sm': `inset 0 1px 2px ${shade}`,
});

export const themes = {
  light: {
    canvas: p('sand-50'),
    tile: '#f6f4ef',
    ink: '#25221d',
    'ink-muted': '#635d53',
    tint: p('wine-700'),
    'tint-ink': p('wine-700'),
    'on-tint': '#ffffff',
    success: p('green-700'),
    warning: p('amber-700'),
    danger: p('red-700'),
    // 보조 계열(차트 두 번째 몫): 와인·상태색과 겹치지 않는 청록. 칸 위 비텍스트 3:1 이상.
    accent: p('teal-700'),
    'media-bg': p('black'),
    ...depth('rgba(48, 36, 20, .08)'),
    'tile-edge': 'rgba(48, 36, 20, .08)',
    'meter-track': 'rgba(60, 45, 20, .09)',
    control: '#fffdf8',
    field: 'rgba(48, 36, 20, .05)',
    'control-edge': 'rgba(48, 36, 20, .1)',
    'glass-fill': 'rgba(250, 248, 242, .62)',
    'glass-edge': 'rgba(255, 255, 255, .75)',
    'glass-solid': '#f4f1ea',
    // 두꺼운 재질: 테마와 무관하게 늘 어두운 노드 캔버스 위에서도 제 테마 색으로 읽힌다(옅은 재질은 그 위에서 탁한 회색이 된다).
    'glass-thick': 'rgba(246, 243, 236, .94)',
    'glass-shadow': '0 8px 32px rgba(48, 36, 20, .14)',
    scrim: 'rgba(233, 230, 223, .9)',
  },
  // 다크: 바탕 < 칸 < 조작부 순으로 한 단계씩 밝아져 그림자 없이도 층이 읽힌다(DESIGN.md §3).
  dark: {
    canvas: p('sand-850'),
    tile: p('sand-750'),
    ink: '#f3efe7',
    'ink-muted': '#b5aea2',
    // 다크 와인: 짙은 회색 위 비텍스트 3:1 하한 → 채도 높은 크림슨 와인 + 흰 글자(밝고 탁하면 핑크로 보임)
    tint: p('wine-500'),
    'tint-ink': p('wine-300'),
    'on-tint': '#ffffff',
    success: p('green-500'),
    warning: p('amber-400'),
    danger: p('red-400'),
    accent: p('teal-400'),
    'media-bg': p('black'),
    ...depth('rgba(0, 0, 0, .28)'),
    'tile-edge': 'rgba(255, 255, 255, .06)',
    'meter-track': 'rgba(0, 0, 0, .3)',
    control: p('sand-800'),
    field: 'rgba(0, 0, 0, .18)',
    'control-edge': 'rgba(255, 255, 255, .07)',
    'glass-fill': 'rgba(43, 41, 37, .62)',
    'glass-edge': 'rgba(255, 255, 255, .12)',
    'glass-solid': p('sand-800'),
    'glass-thick': 'rgba(43, 41, 37, .9)',
    'glass-shadow': '0 10px 40px rgba(0, 0, 0, .45)',
    scrim: 'rgba(43, 41, 37, .92)',
  },
} as const satisfies Record<'light' | 'dark', ThemeTokens>;

type ThemeName = keyof typeof themes;

const decls = (vars: Readonly<Record<string, string>>, prefix = '', indent = '  ') =>
  Object.entries(vars)
    .map(([k, v]) => `${indent}--${prefix}${k}: ${v};`)
    .join('\n');

const rule = (selector: string, body: string, indent = '') => `${indent}${selector} {\n${body}\n${indent}}`;
const theme = (name: ThemeName, indent: string) =>
  `${indent}color-scheme: ${name};\n${decls(themes[name], '', indent)}`;

/** tokens.css 본문을 만든다. 토큰 수 n에 대해 O(n). 다크 값 반복은 생성물에만 있고 원본은 한 곳이다. */
export function toCss(): string {
  return [
    '/* 생성 파일: 직접 수정 금지. 원본은 tokens.ts (`pnpm --filter @bitten/ui tokens`). */',
    rule(':root', `${decls(primitive, 'p-')}\n${decls(scale)}`),
    rule(':root,\n[data-theme="light"]', theme('light', '  ')),
    rule('@media (prefers-color-scheme: dark)', rule(':root:not([data-theme="light"])', theme('dark', '    '), '  ')),
    rule('[data-theme="dark"]', theme('dark', '  ')),
    rule(
      '@media (prefers-reduced-transparency: reduce)',
      rule(
        ':root',
        '    --glass-fill: var(--glass-solid);\n    --glass-thick: var(--glass-solid);\n    --glass-blur: none;',
        '  ',
      ),
    ),
    // 동작 줄이기: 위치·크기 길이는 0(즉시), 투명도 길이(--dur-fade)만 남긴다(IX-15 · UI-006 규칙 6).
    rule(
      '@media (prefers-reduced-motion: reduce)',
      rule(
        ':root',
        '    --dur-fast: 0ms;\n    --dur-base: 0ms;\n    --dur-slow: 0ms;\n    --dur-enter: 0ms;\n    --stagger: 0ms;\n    --dur-fade: 150ms;',
        '  ',
      ),
    ),
    '',
  ].join('\n\n');
}
