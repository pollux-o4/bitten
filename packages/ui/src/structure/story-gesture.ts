import { onBeforeUnmount, type Ref, ref } from 'vue';
import { rubber, storyDismiss, storySwipe } from './story';
import { reducedMotion } from './story-motion';

// SHARE-015 손짓: 탭(좌·우) · 길게 누르기(멈춤) · 아래 쓸기(닫기) · 좌우 쓸기(사람). 끄는 동안은 1:1, 놓으면 빠르기를 이은 스프링.
const HOLD_MS = 220;
const SLOP = 10;
const K = 0.00045;
const C = 0.038;
type Axis = 'x' | 'y';

export interface StoryGestureHooks {
  card: Ref<HTMLElement | null>;
  backdrop: Ref<HTMLElement | null>;
  canHop: (dir: -1 | 1) => boolean;
  hop: (dir: -1 | 1) => void;
  tap: (side: 'prev' | 'next') => void;
  dismiss: () => void;
  blocked: () => boolean;
}

export function useStoryGesture(h: StoryGestureHooks) {
  const held = ref(false);
  const dragging = ref(false);
  let pointer: { id: number; x: number; y: number; axis: Axis | null } | null = null;
  let holdTimer = 0;
  let samples: { t: number; x: number; y: number }[] = [];
  let offset = { x: 0, y: 0 };
  let frame = 0;

  function paint() {
    const el = h.card.value;
    if (!el) return;
    const p = Math.min(1, Math.max(0, offset.y) / (el.clientHeight || 1));
    el.style.transform = offset.x || offset.y ? `translate(${offset.x}px, ${offset.y}px) scale(${1 - p * 0.25})` : '';
    if (h.backdrop.value) h.backdrop.value.style.opacity = String(1 - p);
  }
  function springHome(vx: number, vy: number) {
    cancelAnimationFrame(frame);
    if (reducedMotion()) {
      offset = { x: 0, y: 0 };
      return paint();
    }
    let v = { x: vx, y: vy };
    let prev = performance.now();
    const step = (now: number) => {
      const dt = Math.min(32, now - prev);
      prev = now;
      v = { x: v.x + (-K * offset.x - C * v.x) * dt, y: v.y + (-K * offset.y - C * v.y) * dt };
      offset = { x: offset.x + v.x * dt, y: offset.y + v.y * dt };
      const rest = Math.abs(offset.x) + Math.abs(offset.y) < 0.5 && Math.abs(v.x) + Math.abs(v.y) < 0.02;
      if (rest) offset = { x: 0, y: 0 };
      paint();
      if (!rest) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }
  function velocity() {
    const a = samples[0];
    const b = samples[samples.length - 1];
    if (!a || !b || b.t === a.t) return { x: 0, y: 0 };
    return { x: (b.x - a.x) / (b.t - a.t), y: (b.y - a.y) / (b.t - a.t) };
  }
  const dragOffset = (axis: Axis, dx: number, dy: number) =>
    axis === 'y' ? { x: 0, y: dy > 0 ? dy : rubber(dy) } : { x: h.canHop(dx < 0 ? 1 : -1) ? dx : rubber(dx), y: 0 };

  function release(axis: Axis, cancelled: boolean) {
    dragging.value = false;
    const v = velocity();
    const el = h.card.value;
    if (axis === 'y') {
      if (!cancelled && storyDismiss(offset.y, v.y, el?.clientHeight ?? window.innerHeight)) return h.dismiss();
      return springHome(0, v.y);
    }
    const dir = cancelled ? 0 : storySwipe(offset.x, v.x, el?.clientWidth ?? window.innerWidth);
    if (dir && h.canHop(dir)) {
      offset = { x: -offset.x * 0.4, y: 0 };
      h.hop(dir);
    }
    springHome(v.x, 0);
  }

  function onDown(e: PointerEvent) {
    if (pointer || h.blocked() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    cancelAnimationFrame(frame);
    const axis = offset.x || offset.y ? (Math.abs(offset.x) > Math.abs(offset.y) ? 'x' : 'y') : null;
    pointer = { id: e.pointerId, x: e.clientX - offset.x, y: e.clientY - offset.y, axis };
    dragging.value = !!axis;
    samples = [{ t: e.timeStamp, x: e.clientX, y: e.clientY }];
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    holdTimer = window.setTimeout(() => {
      if (pointer && !pointer.axis) held.value = true;
    }, HOLD_MS);
  }
  function onMove(e: PointerEvent) {
    if (!pointer || e.pointerId !== pointer.id) return;
    const dx = e.clientX - pointer.x;
    const dy = e.clientY - pointer.y;
    if (samples.push({ t: e.timeStamp, x: e.clientX, y: e.clientY }) > 5) samples.shift();
    if (!pointer.axis && Math.hypot(dx, dy) > SLOP) {
      pointer.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      clearTimeout(holdTimer);
      held.value = false;
      dragging.value = true;
    }
    if (!pointer.axis) return;
    offset = dragOffset(pointer.axis, dx, dy);
    paint();
  }
  function onUp(e: PointerEvent) {
    if (!pointer || e.pointerId !== pointer.id) return;
    clearTimeout(holdTimer);
    const { axis } = pointer;
    pointer = null;
    if (axis) return release(axis, e.type === 'pointercancel');
    if (held.value) {
      held.value = false;
      return;
    }
    if (e.type === 'pointercancel') return;
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    h.tap(e.clientX - box.left < box.width / 3 ? 'prev' : 'next');
  }
  onBeforeUnmount(() => {
    cancelAnimationFrame(frame);
    clearTimeout(holdTimer);
  });
  return { held, dragging, onDown, onMove, onUp };
}
