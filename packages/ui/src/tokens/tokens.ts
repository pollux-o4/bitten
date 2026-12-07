// 디자인 토큰의 단일 원본(SSoT). tokens.css는 이 파일에서 생성한다: `pnpm --filter @bitten/ui tokens`.
// 계층: primitive → semantic(테마별) → layer(테마별). 컴포넌트는 semantic·layer 변수만 쓴다(DESIGN.md §1).

export const primitive = {
  'wine-300': '#e3899a',
  'wine-500': '#cc4466',
  'wine-700': '#7a2338',
  'green-500': '#30d158',
  'green-700': '#248a3d',
  'amber-400': '#ffb340',
  'amber-700': '#8a5200',
  'red-400': '#ff6961',
  'red-700': '#c4001a',
  black: '#000',
  'gray-50': '#e6e9ef',
  'gray-750': '#262a31',
  'gray-800': '#2b2f38',
  'gray-850': '#1c1f26',
  'gray-900': '#121418',
  'gray-950': '#0b0c0f',
} as const;

type Primitive = keyof typeof primitive;
const p = (name: Primitive) => `var(--p-${name})`;

/** 테마와 무관한 값: 서체·크기·간격·모서리·모션. */
export const scale = {
  'font-sans': `-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, "Apple SD Gothic Neo", "Pretendard", sans-serif`,
  'font-mono': `"SF Mono", ui-monospace, Menlo, monospace`,
  'fs-caption': '12px',
  'fs-footnote': '13px',
  'fs-body': '15px',
  'fs-title': '17px',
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
  'dur-fast': '120ms',
  'dur-base': '280ms',
  'dur-slow': '420ms',
  /** 처음 나타남(격자 차례 등장) · 항목 간 간격 · 반복 연출 한 바퀴. */
  'dur-enter': '620ms',
  stagger: '34ms',
  'dur-loop': '2.6s',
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
  | 'media-bg'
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

// 넓은 블러·옅은 대비: 짧고 진한 그림자는 스티커처럼 보인다.
const lightRaised = '6px 6px 16px #cdd1da, -6px -6px 16px #fff';
const darkShade = '#16181d';
const darkLight = '#31353e';

export const themes = {
  light: {
    canvas: p('gray-50'),
    tile: p('gray-50'),
    ink: '#1c1c1e',
    'ink-muted': '#5f6573',
    tint: p('wine-700'),
    'tint-ink': p('wine-700'),
    'on-tint': '#ffffff',
    success: p('green-700'),
    warning: p('amber-700'),
    danger: p('red-700'),
    'media-bg': p('black'),
    'tile-shadow': '12px 12px 30px #cdd1da, -12px -12px 30px #fff',
    'tile-edge': 'transparent',
    'meter-track': 'rgba(0, 0, 0, .08)',
    'neu-control': p('gray-50'),
    'neu-well': p('gray-50'),
    'neu-edge': 'transparent',
    'neu-raised': lightRaised,
    'neu-pressed': 'inset 4px 4px 10px #cdd1da, inset -4px -4px 10px #fff',
    'glass-fill': 'rgba(250, 251, 253, .62)',
    'glass-edge': 'rgba(255, 255, 255, .75)',
    'glass-solid': '#f4f5f8',
    'glass-shadow': '0 8px 32px rgba(20, 24, 36, .14)',
    scrim: 'rgba(230, 233, 239, .9)',
  },
  // 다크 뉴모피즘: 바탕을 짙은 회색으로 올려 어두운 그림자와 옅은 빛이 함께 보이게 한다(DESIGN.md §3).
  // 바탕·타일·조작부가 같은 색이고 입체는 그림자만 만든다(라이트와 같은 문법). 옅은 테두리는 경계 대비 보강.
  dark: {
    canvas: p('gray-750'),
    tile: p('gray-750'),
    ink: '#f2f2f7',
    'ink-muted': '#a9afbb',
    // 다크 와인: 짙은 회색 위 비텍스트 3:1 하한 → 채도 높은 크림슨 와인 + 흰 글자(밝고 탁하면 핑크로 보임)
    tint: p('wine-500'),
    'tint-ink': p('wine-300'),
    'on-tint': '#ffffff',
    success: p('green-500'),
    warning: p('amber-400'),
    danger: p('red-400'),
    'media-bg': p('black'),
    'tile-shadow': `12px 12px 30px ${darkShade}, -10px -10px 26px ${darkLight}`,
    'tile-edge': 'rgba(255, 255, 255, .06)',
    'meter-track': 'rgba(0, 0, 0, .3)',
    'neu-control': p('gray-750'),
    'neu-well': p('gray-750'),
    'neu-edge': 'rgba(255, 255, 255, .05)',
    'neu-raised': `6px 6px 16px ${darkShade}, -5px -5px 14px ${darkLight}`,
    'neu-pressed': `inset 4px 4px 10px ${darkShade}, inset -4px -4px 10px ${darkLight}`,
    'glass-fill': 'rgba(38, 42, 49, .62)',
    'glass-edge': 'rgba(255, 255, 255, .12)',
    'glass-solid': p('gray-800'),
    'glass-shadow': '0 10px 40px rgba(0, 0, 0, .45)',
    scrim: 'rgba(38, 42, 49, .92)',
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
      rule(
        ':root',
        '    --dur-fast: 0ms;\n    --dur-base: 0ms;\n    --dur-slow: 0ms;\n    --dur-enter: 0ms;\n    --stagger: 0ms;',
        '  ',
      ),
    ),
    '',
  ].join('\n\n');
}
