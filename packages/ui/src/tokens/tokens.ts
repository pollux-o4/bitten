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
  'sand-50': '#e9e6df',
  'sand-750': '#2b2925',
  'sand-800': '#33302b',
  'sand-850': '#201e1b',
  'sand-900': '#151412',
  'sand-950': '#0d0c0b',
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
  'shell-bottom': 'calc(120px + env(safe-area-inset-bottom))',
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
  | 'media-bg'
  | 'tile-shadow'
  | 'tile-edge'
  | 'meter-track'
  | 'neu-control'
  | 'neu-well'
  | 'neu-edge'
  | 'neu-raised'
  | 'neu-raised-md'
  | 'neu-raised-sm'
  | 'neu-pressed'
  | 'neu-pressed-sm'
  | 'glass-fill'
  | 'glass-edge'
  | 'glass-solid'
  | 'glass-thick'
  | 'glass-shadow'
  | 'scrim',
  string
>;

// 뉴모피즘 높이 단계: [거리, 블러]. 넓은 블러·옅은 대비가 기본(짧고 진한 그림자는 스티커처럼 보인다).
// 높이는 크기에 비례한다: 칸 = tile-shadow, 큰 조작부 = raised, 한 줄(44px) 조작부 = md(8px 간격에서 옆 그림자와 섞이지 않는다).
// raised-sm은 홈(well) 안 돌출용: 큰 그림자는 홈 밖으로 번진다.
const elevation = {
  'tile-shadow': [12, 30],
  'neu-raised': [6, 16],
  'neu-raised-md': [3, 9],
  'neu-raised-sm': [2, 5],
} as const;
const recess = { 'neu-pressed': [4, 10], 'neu-pressed-sm': [2, 6] } as const;

/** 두 색(그림자·빛)에서 모든 입체 토큰을 만든다(Factory). lightRatio < 1이면 빛 쪽을 줄인다(어두운 바탕에서 빛이 번지지 않게). */
const neu = (shade: string, light: string, lightRatio = 1) => {
  const l = (n: number) => Math.round(n * lightRatio);
  const each = <K extends string>(
    steps: Record<K, readonly [number, number]>,
    shadow: (d: number, b: number) => string,
  ) =>
    Object.fromEntries(
      Object.entries<readonly [number, number]>(steps).map(([k, [d, b]]) => [k, shadow(d, b)]),
    ) as Record<K, string>;
  return {
    ...each(elevation, (d, b) => `${d}px ${d}px ${b}px ${shade}, -${l(d)}px -${l(d)}px ${l(b)}px ${light}`),
    ...each(recess, (d, b) => `inset ${d}px ${d}px ${b}px ${shade}, inset -${d}px -${d}px ${b}px ${light}`),
  };
};

export const themes = {
  light: {
    canvas: p('sand-50'),
    tile: p('sand-50'),
    ink: '#25221d',
    'ink-muted': '#635d53',
    tint: p('wine-700'),
    'tint-ink': p('wine-700'),
    'on-tint': '#ffffff',
    success: p('green-700'),
    warning: p('amber-700'),
    danger: p('red-700'),
    'media-bg': p('black'),
    ...neu('#c9c1b2', '#fffdf8'),
    'tile-edge': 'transparent',
    'meter-track': 'rgba(60, 45, 20, .09)',
    'neu-control': p('sand-50'),
    'neu-well': p('sand-50'),
    'neu-edge': 'transparent',
    'glass-fill': 'rgba(250, 248, 242, .62)',
    'glass-edge': 'rgba(255, 255, 255, .75)',
    'glass-solid': '#f4f1ea',
    // 두꺼운 재질: 테마와 무관하게 늘 어두운 노드 캔버스 위에서도 제 테마 색으로 읽힌다(옅은 재질은 그 위에서 탁한 회색이 된다).
    'glass-thick': 'rgba(246, 243, 236, .94)',
    'glass-shadow': '0 8px 32px rgba(48, 36, 20, .14)',
    scrim: 'rgba(233, 230, 223, .9)',
  },
  // 다크 뉴모피즘: 바탕을 짙은 회색으로 올려 어두운 그림자와 옅은 빛이 함께 보이게 한다(DESIGN.md §3).
  // 바탕·타일·조작부가 같은 색이고 입체는 그림자만 만든다(라이트와 같은 문법). 옅은 테두리는 경계 대비 보강.
  dark: {
    canvas: p('sand-750'),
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
    'media-bg': p('black'),
    ...neu('#181613', '#3b3731', 0.85),
    'tile-edge': 'rgba(255, 255, 255, .06)',
    'meter-track': 'rgba(0, 0, 0, .3)',
    'neu-control': p('sand-750'),
    'neu-well': p('sand-750'),
    'neu-edge': 'rgba(255, 255, 255, .05)',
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
