export type Box = { x: number; y: number; w: number; h: number };
type PeekCard = { x: number; y: number; rot: number; s: number; z: number; fx: number; fy: number; k: number };
export type PeekLayout = {
  size: number;
  cards: PeekCard[];
  below: boolean;
  actionY: number;
  actionX: number;
  actionW: number;
};

const MARGIN = 16;
const GAP = 14;
const ACTION_H = 92;
const ACTION_MIN_W = 220;
const MAX = 300;
const PHI = (Math.sqrt(5) - 1) / 2;
const ARC = 1.95;
const SCALES = [1, 0.9, 0.86, 0.82, 0.79, 0.76];
const MAX_OVERLAP = 0.3;

/** 문자열 → 32비트 시드(FNV-1a). 같은 묶음은 언제 열어도 같은 모양이 된다. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
/** 시드 고정 난수(mulberry32). */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 한 변 1인 정사각형을 s배·rot도 돌렸을 때 외곽 상자의 반폭. 배치·검사가 함께 쓰는 하나의 기준. */
export const halfExtent = (s: number, rot: number) => {
  const t = (Math.abs(rot) * Math.PI) / 180;
  return (s / 2) * (Math.cos(t) + Math.sin(t));
};

type Unit = { x: number; y: number; s: number; rot: number };

/**
 * 한 변 1 기준으로 흩뿌린다: 앞장은 가운데, 나머지는 해바라기 씨앗 배열(황금비 수열)로 위쪽 호(±110°)에 흩어 뒤에서 비죽 나오게 한다.
 * 서로 MAX_OVERLAP보다 많이 겹치면 몇 번 밀어내 푼다(앞장은 고정). n ≤ 6이라 O(n²)도 상수.
 */
function scatterUnit(n: number, seed: string): Unit[] {
  const rand = rng(hash(seed));
  const start = rand() * Math.PI * 2;
  const cards: Unit[] = [];
  for (let i = 0; i < n; i++) cards.push(place(i, rand, start));
  for (let pass = 0; pass < 6; pass++)
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) separate(cards[i] as Unit, cards[j] as Unit, i === 0);
  return cards;
}

/** i번째 장의 첫 자리. rand 호출 순서가 곧 배치이므로 바꾸지 않는다. */
function place(i: number, rand: () => number, start: number): Unit {
  const s = SCALES[Math.min(i, SCALES.length - 1)] as number;
  if (i === 0) return { x: 0, y: 0, s, rot: (rand() - 0.5) * 6 };
  const f = (start / (Math.PI * 2) + i * PHI) % 1;
  const a = -Math.PI / 2 + (f - 0.5) * 2 * ARC + (rand() - 0.5) * 0.3;
  const r = 0.42 * Math.sqrt(i) + rand() * 0.06;
  const side = i % 2 ? 1 : -1;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.72, s, rot: side * (6 + rand() * 4 + i * 1.2) };
}

/** 두 장이 허용보다 겹치면 밀어낸다. aFixed면 b만 움직인다. */
function separate(a: Unit, b: Unit, aFixed: boolean): void {
  const min = ((a.s + b.s) / 2) * (1 - MAX_OVERLAP);
  const dx = b.x - a.x || 1e-3;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  if (d >= min) return;
  const push = min - d;
  const ux = dx / d;
  const uy = dy / d;
  const share = aFixed ? 0 : 0.5;
  a.x -= ux * push * share;
  a.y -= uy * push * share;
  b.x += ux * push * (1 - share);
  b.y += uy * push * (1 - share);
}

type Bounds = { l: number; t: number; w: number; h: number };

/** 회전까지 포함한 외곽 상자(한 변 1 기준). O(n). */
function bounds(cards: readonly Unit[]): Bounds {
  let l = Infinity;
  let r = -Infinity;
  let t = Infinity;
  let b = -Infinity;
  for (const c of cards) {
    const e = halfExtent(c.s, c.rot);
    l = Math.min(l, c.x - e);
    r = Math.max(r, c.x + e);
    t = Math.min(t, c.y - e);
    b = Math.max(b, c.y + e);
  }
  return { l, t, w: r - l, h: b - t };
}

/** 칸 위·아래 중 더 크게 들어가는 쪽과 그때의 한 변 길이. 원하는 크기가 위에 들어가면 위가 먼저. */
function fit(anchor: Box, u: Bounds, vw: number, vh: number, top: number): { size: number; below: boolean } {
  const want = Math.max(anchor.w * 1.25, 136);
  const sizeFor = (room: number) => Math.floor(Math.min(want, MAX, (vw - MARGIN * 2) / u.w, room / u.h));
  const above = sizeFor(anchor.y - top - GAP - ACTION_H);
  const under = sizeFor(vh - MARGIN - (anchor.y + anchor.h) - GAP - ACTION_H);
  const below = above < want && under > above;
  return { size: Math.max(below ? under : above, 48), below };
}

/**
 * 눌린 칸(anchor) 곁에 n장을 탁자에 흩어 놓듯 펼친다. 같은 seed는 같은 모양.
 * 흩기(scatterUnit) → 외곽(bounds) → 자리·크기(fit) → 화면 좌표의 순수한 단계로 나뉜다.
 */
export function peekLayout(anchor: Box, n: number, vw: number, vh: number, seed = '', top = MARGIN): PeekLayout {
  const unit = scatterUnit(n, seed);
  const u = bounds(unit);
  const { size, below } = fit(anchor, u, vw, vh, top);
  const w = u.w * size;
  const h = u.h * size;
  const cx = anchor.x + anchor.w / 2;
  const cy = anchor.y + anchor.h / 2;
  const left = Math.min(Math.max(cx - w / 2, MARGIN), vw - MARGIN - w);
  const topY = below ? anchor.y + anchor.h + GAP : Math.max(anchor.y - GAP - ACTION_H - h, top);
  const ox = left - u.l * size;
  const oy = topY - u.t * size;
  const cards = unit.map((c, i) => {
    const x = ox + c.x * size - size / 2;
    const y = oy + c.y * size - size / 2;
    return {
      x,
      y,
      rot: c.rot,
      s: c.s,
      z: n - i,
      fx: cx - (x + size / 2),
      fy: cy - (y + size / 2),
      k: Math.min(anchor.w / (size * c.s), 1),
    };
  });
  const actionW = Math.min(Math.max(w, ACTION_MIN_W), vw - MARGIN * 2);
  const actionX = Math.min(Math.max(left + w / 2, MARGIN + actionW / 2), vw - MARGIN - actionW / 2);
  return { size, cards, below, actionY: topY + h + GAP, actionX, actionW };
}
