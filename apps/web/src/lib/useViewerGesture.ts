import { computed, onScopeDispose, type Ref, ref, watch } from 'vue';
import { type SwipeIntent, swipeIntent } from './swipe';
import { type Frame, isZoomed, pan, settle, toggleAt, UNZOOMED, ZOOM, type Zoom, zoomAt } from './zoom';

/**
 * 뷰어 무대의 손짓 하나(GAL-001 8 · UI-006): 한 손가락은 넘김·닫기(확대 중엔 옮김),
 * 두 손가락은 집기 확대, 두 번 탭·두 번 클릭은 그 점 확대/복귀, 휠·트랙패드 집기·+/-/0 키.
 * 상태 기계: idle → swipe | pan | pinch → idle. 계산은 `zoom.ts`(순수)에 맡긴다.
 */
type Mode = 'idle' | 'swipe' | 'pan' | 'pinch';
type Pt = { x: number; y: number };
const TAP = { ms: 250, slop: 6, gap: 280, near: 32 } as const;

export function useViewerGesture(o: {
  stage: Ref<HTMLElement | undefined>;
  pic: () => HTMLElement | undefined;
  /** 바뀌면(다른 사진) 확대를 푼다 */
  key: () => unknown;
  swipe: (i: Exclude<SwipeIntent, 'tap' | 'stay'>) => void;
  tap: () => void;
}) {
  const zoom = ref<Zoom>(UNZOOMED);
  const drag = ref<Pt>({ x: 0, y: 0 });
  const live = ref(false);
  const pts = new Map<number, Pt>();
  let mode: Mode = 'idle';
  let start = { x: 0, y: 0, t: 0 };
  let base: Zoom = UNZOOMED;
  let pinch = { d: 1, m: { x: 0, y: 0 } };
  let lastTap = { t: 0, x: 0, y: 0 };
  let tapTimer: ReturnType<typeof setTimeout> | undefined;
  let wheelTimer: ReturnType<typeof setTimeout> | undefined;

  const frame = (): Frame | undefined => {
    const s = o.stage.value;
    const p = o.pic();
    if (!s || !p) return;
    return { stage: { w: s.clientWidth, h: s.clientHeight }, pic: { w: p.offsetWidth, h: p.offsetHeight } };
  };
  /** 무대 중심 기준 좌표 */
  const local = (x: number, y: number): Pt => {
    const r = o.stage.value?.getBoundingClientRect();
    return r ? { x: x - r.left - r.width / 2, y: y - r.top - r.height / 2 } : { x: 0, y: 0 };
  };
  const two = () => {
    const [a, b] = [...pts.values()] as [Pt, Pt];
    return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, m: local((a.x + b.x) / 2, (a.y + b.y) / 2) };
  };
  const reset = () => {
    zoom.value = UNZOOMED;
    drag.value = { x: 0, y: 0 };
    live.value = false;
    mode = 'idle';
    pts.clear();
  };
  watch(o.key, reset);
  onScopeDispose(() => {
    clearTimeout(tapTimer);
    clearTimeout(wheelTimer);
  });

  const begin1 = (p: Pt) => {
    start = { ...p, t: Date.now() };
    base = zoom.value;
    mode = isZoomed(zoom.value) ? 'pan' : 'swipe';
  };

  /** 무대 밖으로 나가도 이어 받는다. 이미 끝난 포인터면 브라우저가 거절하니 무시한다. */
  const capture = (e: PointerEvent) => {
    try {
      (e.currentTarget as HTMLElement | null)?.setPointerCapture?.(e.pointerId);
    } catch {}
  };

  function down(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    capture(e);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    live.value = true;
    if (pts.size === 2) {
      drag.value = { x: 0, y: 0 };
      mode = 'pinch';
      base = zoom.value;
      pinch = two();
    } else if (pts.size === 1) begin1({ x: e.clientX, y: e.clientY });
  }

  function move(e: PointerEvent) {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (mode === 'swipe') {
      drag.value = Math.abs(dx) > Math.abs(dy) ? { x: dx, y: 0 } : { x: 0, y: Math.max(0, dy) };
      return;
    }
    const f = frame();
    if (!f) return;
    if (mode === 'pinch' && pts.size >= 2) {
      const now = two();
      const z = zoomAt(base, now.d / pinch.d, pinch.m.x, pinch.m.y, f, true);
      zoom.value = pan(z, now.m.x - pinch.m.x, now.m.y - pinch.m.y, f);
      return;
    }
    if (mode === 'pan') zoom.value = pan(base, dx, dy, f);
  }

  /** 두 손가락 중 하나를 떼면 남은 손가락으로 이어서 옮긴다(확대 중일 때만). */
  function handOver() {
    const rest = [...pts.values()][0];
    if (!rest) return;
    begin1(rest);
    if (!isZoomed(zoom.value)) mode = 'idle';
  }

  /** 마지막 손가락을 뗌: 자리 정리 후 탭·넘김을 가린다. */
  function finish(e: PointerEvent, was: Mode) {
    const { x, y } = drag.value;
    live.value = false;
    mode = 'idle';
    drag.value = { x: 0, y: 0 };
    const f = frame();
    if (f) zoom.value = settle(zoom.value, f);
    if (e.type === 'pointercancel' || was === 'pinch' || was === 'idle') return;
    const ms = Date.now() - start.t;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < TAP.slop && ms < TAP.ms)
      return tapAt(e.clientX, e.clientY);
    const intent = was === 'swipe' ? swipeIntent(x, y, ms) : 'stay';
    if (intent !== 'tap' && intent !== 'stay') o.swipe(intent);
  }

  function up(e: PointerEvent) {
    if (!pts.delete(e.pointerId)) return;
    if (pts.size) return mode === 'pinch' ? handOver() : undefined;
    finish(e, mode);
  }

  /** 한 번 탭은 잠깐 기다렸다 화면 정리, 그 사이 두 번째 탭이면 그 점 확대/복귀. */
  function tapAt(cx: number, cy: number) {
    const t = Date.now();
    const near = Math.hypot(cx - lastTap.x, cy - lastTap.y) < TAP.near;
    if (t - lastTap.t < TAP.gap && near) {
      clearTimeout(tapTimer);
      lastTap = { t: 0, x: 0, y: 0 };
      return toggle(cx, cy);
    }
    lastTap = { t, x: cx, y: cy };
    clearTimeout(tapTimer);
    tapTimer = setTimeout(o.tap, TAP.gap);
  }
  function toggle(cx: number, cy: number) {
    const f = frame();
    if (!f) return;
    const p = local(cx, cy);
    zoom.value = toggleAt(zoom.value, p.x, p.y, f);
  }

  /** 휠: 트랙패드 집기(ctrlKey)는 세밀하게, 마우스 휠은 한 칸씩. */
  function wheel(e: WheelEvent) {
    const f = frame();
    if (!f) return;
    e.preventDefault();
    // 트랙패드 집기는 손가락을 1:1로 따른다(전환 없이). 멈추면 전환을 돌려준다. 마우스 휠은 칸마다 부드럽게.
    if (e.ctrlKey) {
      live.value = true;
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => {
        live.value = false;
      }, 140);
    }
    const k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002));
    const p = local(e.clientX, e.clientY);
    zoom.value = zoomAt(zoom.value, k, p.x, p.y, f);
  }
  const by = (k: number) => () => {
    const f = frame();
    if (f) zoom.value = k === 0 ? UNZOOMED : zoomAt(zoom.value, k, 0, 0, f);
  };
  const keys = { '+': by(ZOOM.step), '=': by(ZOOM.step), '-': by(1 / ZOOM.step), '0': by(0) };

  const zoomed = computed(() => isZoomed(zoom.value));
  const style = computed(() => {
    const z = zoom.value;
    const d = drag.value;
    return {
      transform: `translate3d(${z.x + d.x}px, ${z.y + d.y}px, 0) scale(${z.s * (1 - d.y / 1600)})`,
      transition: live.value ? 'none' : undefined,
    };
  });
  const backdrop = computed(() => ({ opacity: 1 - Math.min(drag.value.y / 400, 0.6) }));

  return {
    zoomed,
    style,
    backdrop,
    keys,
    on: { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, wheel },
  };
}
