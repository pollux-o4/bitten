// GAL: 갤러리 제스처의 DOM 어댑터. 판단은 gestureMachine(순수 상태 기계)이 하고, 여기서는 이벤트를 넣고 효과를 실행만 한다.
import { onBeforeUnmount, type Ref, watch } from 'vue';
import { type Effect, type GestureEvent, type GestureState, IDLE, LONG_PRESS_MS, step } from './gestureMachine';

export interface GestureHooks {
  selecting: Ref<boolean>;
  longPress: (idx: number) => void;
  /** 끌기 시작: 시작 칸을 바꾸기 전에 부른다(시작 칸 상태로 더하기·빼기를 정한다). */
  dragStart: (anchor: number) => void;
  dragOver: (anchor: number, idx: number) => void;
  density: (step: -1 | 1) => void;
}

/** 칸 요소의 data-idx. 없거나 잘못된 값은 칸 밖으로 본다. */
function idxAt(x: number, y: number): number | null {
  const raw = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-idx]')?.dataset.idx;
  const n = raw === undefined || raw === '' ? Number.NaN : Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : null;
}

const EDGE = 72;
/** 아래 작업 바 높이만큼 위에서 자동 스크롤을 시작한다. */
const DOCK = 120;
const WHEEL_STEP = 60;
const WHEEL_IDLE_MS = 200;

/** 가장자리에 닿은 깊이만큼의 세로 스크롤 속도(밖이면 0). */
function edgeSpeed(y: number) {
  if (y < EDGE) return -(EDGE - y) / 4;
  const bottom = innerHeight - DOCK;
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
  // 효과 종류별 처리 표
  const effects: { [K in Effect['type']]: (f: Extract<Effect, { type: K }>, target?: Element | null) => void } = {
    longPress: (f) => {
      h.longPress(f.idx);
      navigator.vibrate?.(10);
    },
    dragStart: (f) => h.dragStart(f.anchor),
    dragOver: (f) => h.dragOver(f.anchor, f.idx),
    density: (f) => h.density(f.step),
    capture: (f, target) => capture(f.id, target),
    dragEnd: () => {}, // 끝 처리는 pointerup 쪽이 한다(이전과 같음)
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

  // 끄는 동안 화면 가장자리에 손가락을 대고 있으면 계속 스크롤하면서 고른 범위도 늘린다.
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
      if (state.kind === 'idle') swallowUntil = 0; // 새 조작: 지난 제스처의 click 삼키기는 끝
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
    // 손가락으로 누르는 중에는 브라우저 메뉴(이미지 저장 등)를 막는다. 마우스 오른쪽 메뉴는 그대로.
    contextmenu(e: MouseEvent) {
      if (state.kind !== 'idle' || (e as PointerEvent).pointerType === 'touch') e.preventDefault();
    },
  };

  // 끄는 중에는 세로 스크롤을 막는다. touch-action은 누를 때 정해지므로 touchmove(수동 아님)에서 끊는다.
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

  // 트랙패드 핀치(브라우저는 Ctrl+휠로 보낸다)·Ctrl+마우스 휠. 잠깐 멈추면 누적을 비운다.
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
    /** click 처리 전에 부른다: true면 이번 click은 방금 끝난 제스처의 꼬리라 무시. */
    swallowClick: () => performance.now() < swallowUntil,
  };
}
