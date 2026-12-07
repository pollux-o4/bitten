import { computed, onMounted, onUnmounted, type Ref, reactive, watch } from 'vue';
import { type Box, fitBox, zoomAt } from './viewport';

type Pt = { x: number; y: number };
const TAP = 6;

/**
 * SVG 지도 보기 상태와 손짓(끌기·Ctrl/⌘+휠·두 손가락 벌리기·탭). 그리는 쪽은 view·unit만 읽는다.
 * - 휠만으로는 페이지를 스크롤한다(지도가 스크롤을 가로채지 않게).
 * - 터치 한 손가락은 페이지 스크롤(touch-action: pan-y)에 맡기고, 마우스·펜만 한 손가락으로 끈다.
 * - 거의 안 움직이고 뗀 누름은 tap(누른 요소)으로 알린다(끌기와 구분).
 * 칸 크기가 바뀌거나 bounds가 바뀌면 맞춤(fit)으로 돌아간다.
 */
export function usePanZoom(svg: Ref<SVGSVGElement | undefined>, bounds: Ref<Box>, tap: (target: Element) => void) {
  const view = reactive<Box>({ x: 0, y: 0, w: 1, h: 1 });
  /** 칸의 화면 크기(px): 맞춤 비율과 px ↔ 그래프 단위의 원본. */
  const size = reactive({ w: 0, h: 0 });
  /** 화면 1px당 그래프 단위. */
  const unit = computed(() => view.w / (size.w || 1));
  const fit = () => Object.assign(view, fitBox(bounds.value, size.h / size.w));
  const zoom = (factor: number, c: Pt) => Object.assign(view, zoomAt(view, factor, c.x, c.y, 200, bounds.value.w * 3));

  let ro: ResizeObserver | undefined;
  onMounted(() => {
    ro = new ResizeObserver(([e]) => {
      if (!e) return;
      Object.assign(size, { w: e.contentRect.width, h: e.contentRect.height });
      fit();
    });
    if (svg.value) ro.observe(svg.value);
  });
  onUnmounted(() => ro?.disconnect());
  watch(bounds, fit, { immediate: true });

  /** 화면 좌표 → 그래프 좌표. */
  function at(p: { clientX: number; clientY: number }): Pt {
    const r = svg.value?.getBoundingClientRect();
    if (!r) return { x: view.x, y: view.y };
    return {
      x: view.x + ((p.clientX - r.left) / r.width) * view.w,
      y: view.y + ((p.clientY - r.top) / r.height) * view.h,
    };
  }
  const pan = (dx: number, dy: number) => {
    view.x -= dx * unit.value;
    view.y -= dy * unit.value;
  };

  const pointers = new Map<number, Pt>();
  let pinch = 0;
  let press: { target: Element; x: number; y: number } | undefined;
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };

  function wheel(e: WheelEvent) {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    zoom(Math.exp(e.deltaY * 0.0015), at(e));
  }
  function down(e: PointerEvent) {
    press = { target: e.target as Element, x: e.clientX, y: e.clientY };
    svg.value?.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) pinch = spread();
  }
  function move(e: PointerEvent) {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      if (e.pointerType !== 'touch') pan(e.clientX - prev.x, e.clientY - prev.y);
      return;
    }
    const d = spread();
    const [a, b] = [...pointers.values()];
    if (pinch && d && a && b) {
      pan((e.clientX - prev.x) / 2, (e.clientY - prev.y) / 2);
      zoom(pinch / d, at({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }));
    }
    pinch = d;
  }
  function up(e: PointerEvent) {
    if (
      press &&
      e.type === 'pointerup' &&
      pointers.size === 1 &&
      Math.hypot(e.clientX - press.x, e.clientY - press.y) < TAP
    )
      tap(press.target);
    press = undefined;
    pointers.delete(e.pointerId);
    pinch = 0;
  }

  return {
    view,
    unit,
    fit,
    on: { wheel, pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, lostpointercapture: up },
  };
}
