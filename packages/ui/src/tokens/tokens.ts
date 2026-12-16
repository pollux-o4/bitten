// tokens.css 원본(SSoT). 생성: pnpm --filter @bitten/ui tokens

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
  white: '#fff',
  'sand-50': '#e9e6df',
  'sand-750': '#2b2925',
  'sand-800': '#33302b',
  'sand-850': '#201e1b',
  'sand-900': '#151412',
  'sand-950': '#0d0c0b',
} as const;

type Primitive = keyof typeof primitive;
/** CSS 변수 미지원(manifest·PNG)용 hex. */
export const brand = {
  mark: primitive['wine-600'],
  chrome: primitive['wine-700'],
  splash: primitive['sand-850'],
} as const;

export const brandName = 'bitten';

export const markShape = {
  view: 64,
  body: { cx: 29, cy: 35, r: 27 },
  bite: { cx: 50, cy: 15, r: 15 },
  crumb: { x: 47, y: 5, size: 10, rx: 2.5 },
} as const;

const p = (name: Primitive) => `var(--p-${name})`;

export const scale = {
  // UI-007: 기기별 폭 차이 방지용 동봉 서체 우선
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
  dock: 'calc(92px + env(safe-area-inset-bottom))',
  'sheet-floor': 'calc(var(--dock) + 6px)',
  'shell-top': 'calc(20px + env(safe-area-inset-top))',
  'notice-h': '0px',
  'shell-bottom': 'calc(var(--dock) + 28px)',
  'side-w': '0px',
  'fab-size': '56px',
  'fab-clear': 'calc(var(--fab-size) + 12px)',
  'dim-disabled': '0.45',
  'dur-fast': '120ms',
  'dur-base': '280ms',
  'dur-slow': '420ms',
  'dur-enter': '300ms',
  stagger: '24ms',
  'enter-k': '6',
  'dur-loop': '2.6s',
  'dur-stage': '680ms',
  'dur-fade': '200ms',
  'ease-out': 'cubic-bezier(.23, 1, .32, 1)',
  'ease-in-out': 'cubic-bezier(.77, 0, .175, 1)',
  spring: 'cubic-bezier(.32, .72, 0, 1)',
  'glass-blur': 'blur(28px) saturate(190%)',
} as const;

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
    // 어두운 노드 캔버스 위에서도 테마 색 유지
    'glass-thick': 'rgba(246, 243, 236, .94)',
    'glass-shadow': '0 8px 32px rgba(48, 36, 20, .14)',
    scrim: 'rgba(233, 230, 223, .9)',
  },
  dark: {
    canvas: p('sand-850'),
    tile: p('sand-750'),
    ink: '#f3efe7',
    'ink-muted': '#b5aea2',
    // 짙은 회색 위 비텍스트 3:1 하한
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
    '',
  ].join('\n\n');
}
