import { onBeforeUnmount, type Ref, watch } from 'vue';
import { type Effect, type GestureEvent, type GestureState, IDLE, LONG_PRESS_MS, step } from './gestureMachine';

export interface GestureHooks {
  selecting: Ref<boolean>;
  longPress: (idx: number) => void;
  dragStart: (anchor: number) => void;
  dragOver: (anchor: number, idx: number) => void;
  density: (step: -1 | 1) => void;
}

function idxAt(x: number, y: number): number | null {
  const raw = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-idx]')?.dataset.idx;
  const n = raw === undefined || raw === '' ? Number.NaN : Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : null;
}

const EDGE = 72;
const BOTTOM_DOCK_HEIGHT = 120;
const WHEEL_STEP = 60;
const WHEEL_IDLE_MS = 200;

function edgeSpeed(y: number) {
  if (y < EDGE) return -(EDGE - y) / 4;
  const bottom = innerHeight - BOTTOM_DOCK_HEIGHT;
  return y > bottom ? (y - bottom) / 4 : 0;
}

export function useGalleryGestures(root: Ref<HTMLElement | undefined>, h: GestureHooks) {
  let state: GestureState = IDLE;
  let swallowUntil = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last = { x: 0, y: 0 };
  let raf = 0;

  const capture = (id: number, target?: Element | null) => {
    try {
      (target ?? root.value)?.setPointerCapture?.(id);
    } catch {
      // 이미 놓인 포인터: 캡처 없이 이어 간다.
    }
  };
  const effects: { [K in Effect['type']]: (f: Extract<Effect, { type: K }>, target?: Element | null) => void } = {
    longPress: (f) => {
      h.longPress(f.idx);
      navigator.vibrate?.(10);
    },
    dragStart: (f) => h.dragStart(f.anchor),
    dragOver: (f) => h.dragOver(f.anchor, f.idx),
    density: (f) => h.density(f.step),
    capture: (f, target) => capture(f.id, target),
    dragEnd: () => {},
    swallowClicks: (f) => {
      swallowUntil = f.until;
    },
  };
  const run = (fx: Effect[], target?: Element | null) => {
    for (const f of fx) (effects[f.type] as (f: Effect, target?: Element | null) => void)(f, target);
  };
  const dispatch = (e: GestureEvent, target?: Element | null) => {
    const [next, fx] = step(state, e);
    const wasDrag = state.kind === 'drag';
    state = next;
    run(fx, target);
    if (state.kind === 'drag' && !wasDrag) autoScroll();
    if (state.kind !== 'press') clearTimeout(timer);
  };

  function autoScroll() {
    cancelAnimationFrame(raf);
    let prev = performance.now();
    const tick = (now: number) => {
      if (state.kind !== 'drag') return;
      const k = Math.min(now - prev, 50) / (1000 / 60);
      prev = now;
      const dy = edgeSpeed(last.y);
      if (dy) {
        scrollBy(0, Math.max(-24, Math.min(24, dy)) * k);
        const p = { id: state.p.id, type: state.p.type, ...last };
        dispatch({ type: 'move', p, idx: idxAt(last.x, last.y) });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  const pointer = (e: PointerEvent) => ({ id: e.pointerId, type: e.pointerType, x: e.clientX, y: e.clientY });
  const handlers = {
    pointerdown(e: PointerEvent) {
      if (state.kind === 'idle') swallowUntil = 0;
      const before = state.kind;
      dispatch(
        {
          type: 'down',
          p: pointer(e),
          button: e.button,
          idx: idxAt(e.clientX, e.clientY),
          selecting: h.selecting.value,
          t: e.timeStamp,
        },
        e.target as Element,
      );
      if (before === 'idle' && (state as GestureState).kind === 'press') {
        clearTimeout(timer);
        timer = setTimeout(() => dispatch({ type: 'timer', t: performance.now() }, e.target as Element), LONG_PRESS_MS);
      }
    },
    pointermove(e: PointerEvent) {
      last = { x: e.clientX, y: e.clientY };
      dispatch({ type: 'move', p: pointer(e), idx: idxAt(e.clientX, e.clientY) }, e.target as Element);
    },
    pointerup(e: PointerEvent) {
      dispatch({ type: 'up', id: e.pointerId, t: performance.now() });
    },
    pointercancel(e: PointerEvent) {
      dispatch({ type: 'cancel', id: e.pointerId });
    },
    // 터치 누르기 중 브라우저 메뉴 방지(마우스 우클릭은 유지).
    contextmenu(e: MouseEvent) {
      if (state.kind !== 'idle' || (e as PointerEvent).pointerType === 'touch') e.preventDefault();
    },
  };

  // touch-action은 누를 때 정해지므로 드래그 중 세로 스크롤은 non-passive touchmove로 차단.
  const blockScroll = (e: TouchEvent) => {
    if (state.kind === 'drag' && e.cancelable) e.preventDefault();
  };
  watch(
    root,
    (el, old) => {
      old?.removeEventListener('touchmove', blockScroll);
      el?.addEventListener('touchmove', blockScroll, { passive: false });
    },
    { immediate: true },
  );

  // 브라우저는 트랙패드 핀치를 Ctrl+휠로 보낸다.
  let wheel = 0;
  let wheelIdle: ReturnType<typeof setTimeout> | undefined;
  function onWheel(e: WheelEvent) {
    if (!e.ctrlKey) return;
    e.preventDefault();
    wheel += e.deltaY;
    clearTimeout(wheelIdle);
    wheelIdle = setTimeout(() => (wheel = 0), WHEEL_IDLE_MS);
    if (Math.abs(wheel) >= WHEEL_STEP) {
      h.density(wheel > 0 ? 1 : -1);
      wheel = 0;
    }
  }

  onBeforeUnmount(() => {
    clearTimeout(timer);
    clearTimeout(wheelIdle);
    cancelAnimationFrame(raf);
    root.value?.removeEventListener('touchmove', blockScroll);
  });

  return {
    handlers,
    onWheel,
    swallowClick: () => performance.now() < swallowUntil,
  };
}
