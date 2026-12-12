// Grub 픽셀 스프라이트(순수 데이터·계산). 16×11 몸 격자 + 표정 조각 + 효과. 외곽선은 몸 둘레에 자동으로 붙인다.
// 표정(face)은 프레임으로 갈아 끼우고, 몸 동작(rig)·효과(fx)는 CSS가 맡아 끊기지 않는다.

export type GrubMood = 'idle' | 'think' | 'chew' | 'yay' | 'oops' | 'sleep' | 'connect' | 'read';
/** 칸 하나: 좌표 + 색 클래스. */
interface Pixel {
  readonly x: number;
  readonly y: number;
  readonly c: string;
}

/** # 몸 · E 눈 자리 · M 입 자리 · c 볼 · g/G 새싹. */
const BASE = [
  '.....gg..gg.....',
  '.......GG.......',
  '.....######.....',
  '...##########...',
  '..###EE##EE###..',
  '..###EE##EE###..',
  '.###c##MM##c###.',
  '.##############.',
  '.##############.',
  '..############..',
  '....########....',
];
interface Eye {
  readonly rows: readonly string[];
  readonly dx?: number;
  readonly dy?: number;
}
const EYES = {
  open: { rows: ['ow', 'oo'] },
  blink: { dy: 1, rows: ['ll'] },
  sleep: { dy: 1, rows: ['ll'] },
  up: { dy: -1, rows: ['ow', 'oo'] },
  upSide: { dy: -1, dx: 1, rows: ['ow', 'oo'] },
  side: { dx: 1, rows: ['ow', 'oo'] },
  read: { dy: 1, rows: ['oo'] },
  readL: { dy: 1, dx: -1, rows: ['oo'] },
  readR: { dy: 1, dx: 1, rows: ['oo'] },
  happy: { rows: ['.o.', 'o.o'] },
  xL: { dy: -1, rows: ['o.', '.o', 'o.'] },
  xR: { dy: -1, rows: ['.o', 'o.', '.o'] },
} satisfies Record<string, Eye>;
type EyeName = keyof typeof EYES;
const MOUTH = { smile: ['mm'], open: ['mm', 'mm'], flat: ['ll'], snore: ['.m'], none: [] as string[] };
type Prop = readonly [x: number, y: number, rows: readonly string[]];
/** 몸에 붙는 조각: 펼친 책(표지 r · 종이 p · 책등 P · 글줄 i). */
const BOOK: Prop = [3, 7, ['.pppPPppp.', 'rpiiPPiipr', 'rpi.PPi.pr', '.rrrrrrrr.']];

interface Face {
  readonly eyes?: EyeName;
  readonly eyesR?: EyeName;
  readonly mouth?: keyof typeof MOUTH;
  readonly book?: boolean;
}
/** 효과: 조각 + CSS 동작 이름 + 지연(s). */
/** 같은 색 가로 칸 묶음(그리기 단위). */
export interface Shape extends Pixel {
  readonly w: number;
}
interface Fx {
  readonly pixels: readonly Shape[];
  readonly move: string;
  readonly delay: number;
}
export interface MoodSpec {
  readonly rig: string;
  readonly frames: readonly (readonly [face: readonly Shape[], ms: number])[];
  readonly fx: readonly Fx[];
}

const BODY = new Set(['#', 'E', 'M', 'c', 'o', 'w', 'l', 'm']);
const CLS: Record<string, string> = { '#': 'px', E: 'px', M: 'px' };
const N4 = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** 기본 몸 격자에 눈·입을 찍은 사본. */
function draw(f: Face): string[][] {
  const g = BASE.map((r) => [...r]);
  const put = (x: number, y: number, ch: string) => {
    const row = g[y];
    if (row && ch !== '.') row[x] = ch;
  };
  const stamp = (rows: readonly string[], x0: number, y0: number) => {
    for (const [dy, row] of rows.entries()) for (const [dx, ch] of [...row].entries()) put(x0 + dx, y0 + dy, ch);
  };
  const eye = (e: Eye, left: boolean) => {
    const w = e.rows[0]?.length ?? 0;
    stamp(e.rows, (left ? 7 - w : 9) + (e.dx ?? 0), 4 + (e.dy ?? 0));
  };
  eye(EYES[f.eyes ?? 'open'], true);
  eye(EYES[f.eyesR ?? f.eyes ?? 'open'], false);
  stamp(MOUTH[f.mouth ?? 'smile'], 7, 6);
  return g;
}

/** 몸 바깥이면서 몸에 4방향으로 닿은 칸 = 외곽선. */
function outline(g: string[][], out: Pixel[]): void {
  const at = (x: number, y: number) => g[y]?.[x] ?? '.';
  for (let y = -1; y <= g.length; y++)
    for (let x = -1; x <= 16; x++) {
      const c = at(x, y);
      if (BODY.has(c) || c === 'g' || c === 'G') continue;
      if (N4.some(([dx, dy]) => BODY.has(at(x + dx, y + dy)))) out.push({ x, y, c: 'ln' });
    }
}

/** 얼굴 한 장을 칸 목록으로(16×11 격자 한 번 훑기, O(격자)). */
function face(f: Face): Pixel[] {
  const g = draw(f);
  const out: Pixel[] = [];
  outline(g, out);
  for (const [y, row] of g.entries())
    for (const [x, c] of row.entries()) if (c !== '.') out.push({ x, y, c: CLS[c] ?? c });
  if (f.book) out.push(...grid(BOOK));
  return out;
}
const grid = ([x0, y0, rows]: Prop): Pixel[] =>
  rows.flatMap((r, dy) => [...r].flatMap((c, dx) => (c === '.' ? [] : [{ x: x0 + dx, y: y0 + dy, c }])));
const fx = (move: string, delay: number, ...p: Prop): Fx => ({ pixels: runs(grid(p)), move, delay });

const Z = {
  s: ['zzz', '.z.', 'zzz'],
  m: ['zzzz', '..z.', '.z..', 'zzzz'],
  l: ['zzzzz', '...z.', '..z..', '.z...', 'zzzzz'],
};
const SPARK = ['.s.', 'sss', '.s.'];

type Spec = { rig: string; frames: readonly (readonly [Face, number])[]; fx?: readonly Fx[] };
/** 표정별 프레임([얼굴, ms]) · 몸 동작 · 효과. 앱 상태와의 대응은 mood.ts. */
const SPECS: Record<GrubMood, Spec> = {
  idle: {
    rig: 'breathe',
    frames: [
      [{}, 2600],
      [{ eyes: 'blink' }, 120],
      [{}, 1800],
      [{ eyes: 'blink' }, 120],
      [{}, 160],
      [{ eyes: 'blink' }, 120],
    ],
  },
  think: {
    rig: 'breathe',
    frames: [
      [{ eyes: 'up', mouth: 'none' }, 1600],
      [{ eyes: 'upSide', mouth: 'none' }, 900],
      [{ eyes: 'blink', mouth: 'none' }, 120],
    ],
    fx: [fx('dot', 0, 12, 0, ['d']), fx('dot', 0.15, 14, 0, ['d']), fx('dot', 0.3, 16, 0, ['d'])],
  },
  chew: {
    rig: 'chew',
    frames: [
      [{ eyes: 'happy', mouth: 'open' }, 230],
      [{ eyes: 'happy' }, 230],
    ],
    fx: [fx('crumb', 0, 15, 6, ['b']), fx('crumb2', 0.25, 15, 7, ['b']), fx('crumb3', 0.5, 15, 6, ['b'])],
  },
  yay: {
    rig: 'hop',
    frames: [[{ eyes: 'happy', mouth: 'open' }, 1400]],
    fx: [fx('twinkle', 0, -2, 0, SPARK), fx('twinkle', 0.45, 15, -1, SPARK), fx('twinkle', 0.8, 16, 5, ['s'])],
  },
  oops: {
    rig: 'shake',
    frames: [[{ eyes: 'xL', eyesR: 'xR', mouth: 'flat' }, 2400]],
    fx: [fx('drip', 0, 14, 1, ['.a.', 'aaa', 'aaa', '.a.'])],
  },
  sleep: {
    rig: 'sleep',
    frames: [
      [{ eyes: 'sleep', mouth: 'snore' }, 1800],
      [{ eyes: 'sleep', mouth: 'none' }, 1800],
    ],
    fx: [fx('zfloat', 0, 13, 1, Z.s), fx('zfloat', 0.9, 16, -4, Z.m), fx('zfloat', 1.8, 18, -10, Z.l)],
  },
  connect: {
    rig: 'breathe',
    frames: [
      [{ eyes: 'side' }, 1400],
      [{ eyes: 'blink' }, 120],
    ],
    fx: [
      fx('pulse', 0, 14, 2, ['t']),
      fx('pulse', 0.2, 13, 0, ['ttt', '...', '.t.']),
      fx('pulse', 0.4, 12, -2, ['ttttt', '.....', '.ttt.', '.....', '..t..']),
    ],
  },
  read: {
    rig: 'nod',
    frames: [
      [{ eyes: 'readL', mouth: 'none', book: true }, 700],
      [{ eyes: 'read', mouth: 'none', book: true }, 700],
      [{ eyes: 'readR', mouth: 'none', book: true }, 900],
      [{ eyes: 'blink', mouth: 'none', book: true }, 120],
    ],
    fx: [fx('flip', 0, 9, 7, ['ppp', 'iip'])],
  },
};

/** 칸 목록 → 겹친 칸은 나중 것이 이기고, 같은 줄·같은 색으로 이어진 칸은 한 조각으로(O(n log n)). */
function cells(pixels: readonly Pixel[]): Pixel[] {
  const at = new Map<string, Pixel>();
  for (const p of pixels) at.set(`${p.x},${p.y}`, p);
  return [...at.values()].sort((a, b) => a.y - b.y || a.x - b.x);
}
function runs(pixels: readonly Pixel[]): Shape[] {
  const out: { x: number; y: number; c: string; w: number }[] = [];
  for (const p of cells(pixels)) {
    const prev = out.at(-1);
    if (prev && prev.y === p.y && prev.c === p.c && prev.x + prev.w === p.x) prev.w++;
    else out.push({ ...p, w: 1 });
  }
  return out;
}

const cache = new Map<GrubMood, MoodSpec>();
/** 표정 하나의 그릴 거리(처음 한 번 계산해 둔다). */
export function moodSpec(mood: GrubMood): MoodSpec {
  let s = cache.get(mood);
  if (!s) {
    const { rig, frames, fx: effects = [] } = SPECS[mood];
    s = { rig, frames: frames.map(([f, ms]) => [runs(face(f)), ms] as const), fx: effects };
    cache.set(mood, s);
  }
  return s;
}

/** 첫 그림의 조각들과 원래 칸 수(ASSIST-001 그리기 검사용). */
export const grubShapes = (mood: GrubMood): readonly Shape[] => moodSpec(mood).frames[0]?.[0] ?? [];
export const grubPixelCount = (mood: GrubMood): number => cells(face(SPECS[mood].frames[0]?.[0] ?? {})).length;
