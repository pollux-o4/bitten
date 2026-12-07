// 디자인 토큰의 단일 원본(SSoT). tokens.css는 이 파일에서 생성한다: `pnpm --filter @bitten/ui tokens`.
// 계층: primitive → semantic(테마별) → layer(테마별). 컴포넌트는 semantic·layer 변수만 쓴다(DESIGN.md §1).

const primitive = {
  'orange-500': '#ff6a3d',
  'orange-400': '#ff7a4d',
  'green-500': '#30d158',
  'green-600': '#34c759',
  'red-500': '#ff453a',
  'red-600': '#ff3b30',
  'gray-50': '#e6e9ef',
  'gray-800': '#2b2f38',
  'gray-850': '#1c1f26',
  'gray-900': '#121418',
  'gray-950': '#0b0c0f',
} as const;

type Primitive = keyof typeof primitive;
const p = (name: Primitive) => `var(--p-${name})`;

/** 테마와 무관한 값: 서체·크기·간격·모서리·모션. */
const scale = {
  'font-sans': `-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, "Apple SD Gothic Neo", "Pretendard", sans-serif`,
  'font-mono': `"SF Mono", ui-monospace, Menlo, monospace`,
  'fs-caption': '11px',
  'fs-footnote': '12px',
  'fs-body': '15px',
  'fs-title': '17px',
  'fs-metric': '24px',
  'fs-large': '32px',
  'lh-tight': '1.15',
  'track-tight': '-0.02em',
  'gap-tile': '12px',
  'pad-tile': '12px',
  'pad-screen': '14px',
  'r-control': '14px',
  'r-tile': '26px',
  'r-sheet': '32px',
  'r-pill': '9999px',
  touch: '44px',
  'dur-fast': '120ms',
  'dur-base': '280ms',
  'dur-slow': '420ms',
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
  | 'on-tint'
  | 'success'
  | 'danger'
  | 'tile-shadow'
  | 'tile-edge'
  | 'meter-track'
  | 'neu-control'
  | 'neu-well'
  | 'neu-edge'
  | 'neu-raised'
  | 'neu-pressed'
  | 'glass-fill'
  | 'glass-edge'
  | 'glass-solid'
  | 'glass-shadow'
  | 'scrim',
  string
>;

const lightRaised = '3px 3px 7px #c3c8d2, -3px -3px 7px #fff';
const darkEdge = 'rgba(255, 255, 255, .12)';

export const themes = {
  light: {
    canvas: p('gray-50'),
    tile: p('gray-50'),
    ink: '#1c1c1e',
    'ink-muted': '#6b7280',
    tint: p('orange-500'),
    'on-tint': '#fff',
    success: p('green-600'),
    danger: p('red-600'),
    'tile-shadow': '5px 5px 12px #c8cdd6, -5px -5px 12px #fff',
    'tile-edge': 'transparent',
    'meter-track': 'rgba(0, 0, 0, .08)',
    'neu-control': p('gray-50'),
    'neu-well': p('gray-50'),
    'neu-edge': 'transparent',
    'neu-raised': lightRaised,
    'neu-pressed': 'inset 3px 3px 6px #c3c8d2, inset -3px -3px 6px #fff',
    'glass-fill': 'rgba(250, 251, 253, .62)',
    'glass-edge': 'rgba(255, 255, 255, .75)',
    'glass-solid': '#f4f5f8',
    'glass-shadow': '0 8px 32px rgba(20, 24, 36, .14)',
    scrim: 'rgba(230, 233, 239, .9)',
  },
  // 다크에서는 뉴모피즘 그림자가 보이지 않아 얇은 밝은 테두리·안쪽 음영으로 치환한다(DESIGN.md §3).
  dark: {
    canvas: p('gray-900'),
    tile: p('gray-850'),
    ink: '#f2f2f7',
    'ink-muted': '#a1a7b3',
    tint: p('orange-400'),
    'on-tint': '#fff',
    success: p('green-500'),
    danger: p('red-500'),
    'tile-shadow': 'none',
    'tile-edge': 'rgba(255, 255, 255, .07)',
    'meter-track': p('gray-950'),
    'neu-control': p('gray-800'),
    'neu-well': p('gray-950'),
    'neu-edge': darkEdge,
    'neu-raised': `0 0 0 1px ${darkEdge}`,
    'neu-pressed': 'inset 0 2px 6px rgba(0, 0, 0, .6)',
    'glass-fill': 'rgba(28, 31, 38, .58)',
    'glass-edge': 'rgba(255, 255, 255, .16)',
    'glass-solid': p('gray-800'),
    'glass-shadow': '0 10px 40px rgba(0, 0, 0, .5)',
    scrim: 'rgba(18, 20, 24, .92)',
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
      rule(':root', '    --glass-fill: var(--glass-solid);\n    --glass-blur: none;', '  '),
    ),
    // 동작 줄이기: 길이 토큰을 0으로 만들어 모든 전환이 즉시 끝나게 한다(IX-15).
    rule(
      '@media (prefers-reduced-motion: reduce)',
      rule(':root', '    --dur-fast: 0ms;\n    --dur-base: 0ms;\n    --dur-slow: 0ms;', '  '),
    ),
    '',
  ].join('\n\n');
}
