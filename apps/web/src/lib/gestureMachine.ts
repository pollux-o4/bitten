// GAL: 사진 격자 제스처의 상태 기계(State 패턴, 순수 함수). DOM을 모른다 — 입력 이벤트를 받아 다음 상태와 효과만 돌려준다.
// 상태: idle → press(누름) → drag(끌어 고르기) | pinch(두 손가락). 포인터 id로 추적하고, 취소·추가 손가락·오른쪽 버튼을 한 곳에서 처리한다.

export const LONG_PRESS_MS = 450;
/** 이만큼 움직이면 누르기가 아니라 스크롤·끌기로 본다. */
const SLOP = 8;
/** 제스처가 끝난 뒤 따라오는 click을 무시하는 시간. 이보다 늦은 click은 새 조작이다. */
const SWALLOW_MS = 400;
const PINCH_IN = 0.8;
const PINCH_OUT = 1.25;

type Pt = { x: number; y: number };
type Pointer = Pt & { id: number; type: string };

export type GestureState =
  | { kind: 'idle' }
  | { kind: 'press'; p: Pointer; idx: number; at: number; selecting: boolean }
  | { kind: 'drag'; p: Pointer; anchor: number; last: number }
  | { kind: 'pinch'; a: Pointer; b: Pointer; from: number };

export type GestureEvent =
  | { type: 'down'; p: Pointer; button: number; idx: number | null; selecting: boolean; t: number }
  | { type: 'move'; p: Pointer; idx: number | null }
  | { type: 'up'; id: number; t: number }
  | { type: 'cancel'; id: number }
  | { type: 'timer'; t: number };

export type Effect =
  | { type: 'longPress'; idx: number }
  | { type: 'dragStart'; anchor: number }
  | { type: 'dragOver'; anchor: number; idx: number }
  | { type: 'dragEnd' }
  | { type: 'density'; step: -1 | 1 }
  | { type: 'capture'; id: number }
  | { type: 'swallowClicks'; until: number };

export const IDLE: GestureState = { kind: 'idle' };
type Out = [GestureState, Effect[]];

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
/** 핀치 비율 → 밀도 한 단계. 벌리면(>1) 사진이 커지고(열 -1), 오므리면 작아진다(열 +1). 작은 흔들림은 무시. */
export function pinchStep(ratio: number): -1 | 0 | 1 {
  if (!Number.isFinite(ratio) || ratio <= 0) return 0;
  if (ratio > PINCH_OUT) return -1;
  if (ratio < PINCH_IN) return 1;
  return 0;
}
const endDrag = (s: GestureState, t: number): Effect[] =>
  s.kind === 'drag' ? [{ type: 'dragEnd' }, { type: 'swallowClicks', until: t + SWALLOW_MS }] : [];

type On<T extends GestureEvent['type']> = (s: GestureState, e: Extract<GestureEvent, { type: T }>) => Out;
type Held = Extract<GestureState, { kind: 'press' | 'drag' }>;
const isHeld = (s: GestureState): s is Held => s.kind === 'press' || s.kind === 'drag';
const stay = (s: GestureState): Out => [s, []];

const down: On<'down'> = (s, e) => {
  // 두 번째 손가락: 하던 누르기·끌기를 끝내고 핀치로 바꾼다. 세 번째부터는 무시.
  if (e.p.type === 'touch' && isHeld(s) && s.p.type === 'touch' && s.p.id !== e.p.id)
    return [{ kind: 'pinch', a: s.p, b: e.p, from: dist(s.p, e.p) }, endDrag(s, e.t)];
  if (s.kind !== 'idle' || e.button !== 0 || e.idx === null) return stay(s);
  return [{ kind: 'press', p: e.p, idx: e.idx, at: e.t, selecting: e.selecting }, []];
};

/** 길게 누르기: 고르기를 시작하고, 놓지 않고 이어 끌면 그대로 여러 장 고르기(iOS 사진). */
const timer: On<'timer'> = (s, e) => {
  if (s.kind !== 'press' || s.selecting || e.t - s.at < LONG_PRESS_MS) return stay(s);
  return [
    { kind: 'drag', p: s.p, anchor: s.idx, last: s.idx },
    [
      { type: 'dragStart', anchor: s.idx },
      { type: 'longPress', idx: s.idx },
      { type: 'capture', id: s.p.id },
    ],
  ];
};

type Move = Extract<GestureEvent, { type: 'move' }>;
const movePinch = (s: Extract<GestureState, { kind: 'pinch' }>, e: Move): Out => {
  const a = s.a.id === e.p.id ? e.p : s.a;
  const b = s.b.id === e.p.id ? e.p : s.b;
  if (a === s.a && b === s.b) return stay(s);
  const now = dist(a, b);
  if (!s.from) return [{ kind: 'pinch', a, b, from: now }, []];
  const k = pinchStep(now / s.from);
  return [{ kind: 'pinch', a, b, from: k ? now : s.from }, k ? [{ type: 'density', step: k }] : []];
};
const moveDrag = (s: Extract<GestureState, { kind: 'drag' }>, e: Move): Out => {
  if (e.idx === null || e.idx === s.last) return [{ ...s, p: e.p }, []];
  return [{ ...s, p: e.p, last: e.idx }, [{ type: 'dragOver', anchor: s.anchor, idx: e.idx }]];
};
const movePress = (s: Extract<GestureState, { kind: 'press' }>, e: Move): Out => {
  const dx = e.p.x - s.p.x;
  const dy = e.p.y - s.p.y;
  if (Math.hypot(dx, dy) < SLOP) return stay(s);
  if (!s.selecting || !startsSelectDrag(e.p.type, dx, dy)) return [IDLE, []];
  const last = e.idx ?? s.idx;
  return [
    { kind: 'drag', p: e.p, anchor: s.idx, last },
    [
      { type: 'capture', id: e.p.id },
      { type: 'dragStart', anchor: s.idx },
      { type: 'dragOver', anchor: s.idx, idx: last },
    ],
  ];
};
const move: On<'move'> = (s, e) => {
  if (s.kind === 'pinch') return movePinch(s, e);
  if (!isHeld(s) || e.p.id !== s.p.id) return stay(s);
  return s.kind === 'drag' ? moveDrag(s, e) : movePress(s, e);
};

/** 손가락을 떼거나 취소: 추적 중인 포인터일 때만 끝낸다. */
const release = (s: GestureState, id: number, t: number): Out => {
  if (s.kind === 'pinch') return s.a.id === id || s.b.id === id ? [IDLE, []] : stay(s);
  if (isHeld(s) && s.p.id === id) return [IDLE, endDrag(s, t)];
  return stay(s);
};

const ON: { [T in GestureEvent['type']]: On<T> } = {
  down,
  timer,
  move,
  up: (s, e) => release(s, e.id, e.t),
  cancel: (s, e) => release(s, e.id, 0),
};

export const step = (s: GestureState, e: GestureEvent): Out => (ON[e.type] as On<typeof e.type>)(s, e as never);

/** 고르는 중 끌기 시작 판정: 마우스는 어느 방향이든, 손가락은 가로로 더 많이 움직일 때만(세로는 스크롤에 양보). */
function startsSelectDrag(type: string, dx: number, dy: number) {
  if (Math.hypot(dx, dy) < SLOP) return false;
  return type !== 'touch' || Math.abs(dx) > Math.abs(dy);
}
