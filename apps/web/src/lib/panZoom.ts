import { computed, onMounted, onUnmounted, type Ref, reactive, watch } from 'vue';
import { type Pt, useMotion, Velocity } from './canvasMotion';
import { BOTTOM_MAX, type Box, fitInset, isWheelNotch, resizeKeep, wheelPan, zoomAt } from './viewport';

export type { Pt };

const TAP = 6;
const STEP = 1.25;

/** 누른 요소를 끌기로 가져가는 쪽(노드·묶음 옮기기). 그래프 좌표로 알린다. */
export interface Grab {
  move(p: Pt, e: PointerEvent): void;
  end(): void;
}
export interface PanZoomOptions {
  /** 거의 안 움직이고 뗀 누름(끌기와 구분). */
  tap(target: Element): void;
  /** 누른 요소를 끌 수 있으면 Grab, 아니면 undefined(그러면 화면을 끈다). */
  grab?(target: Element, at: Pt): Grab | undefined;
  /**
   * 캔버스 모드(화면을 채운 지도·편집 중): 휠 = 위아래, Shift+휠 = 좌우, 트랙패드 두 손가락 = 그대로 이동(Figma·Miro),
   * 터치 한 손가락으로도 끌고 튕기면 미끄러진다. 아니면 휠·한 손가락 터치는 페이지 스크롤에 맡긴다(지도가 스크롤을 가로채지 않게).
   */
  free?: Ref<boolean>;
  /** 맞출 때 위쪽에 비울 화면 px(지도 위에 뜬 도구 막대). */
  insetTop?: () => number;
  /** 맞추기·보여 주기에서 오른쪽에 비울 화면 px(지도 위에 뜬 인스펙터). */
  insetRight?: () => number;
  /** 맞출 때 아래쪽에 비울 화면 px(캔버스 위에 뜬 탭 바). */
  insetBottom?: () => number;
  /** 처음·자동 맞춤의 최소 배율(1 = 100%). 큰 그래프도 들어가자마자 읽고 누를 수 있게 그 배율에서 멈춘다. 맞춤 단추는 전체를 보여 준다. */
  minScale?: () => number;
  /** 그 배율에 걸려 다 담지 못할 때 먼저 보일 상자(그래프 좌표). */
  start?: () => Box | undefined;
}

/**
 * SVG 지도 보기 상태와 손짓(끌기·Ctrl/⌘+휠·두 손가락 벌리기·탭). 그리는 쪽은 view·unit만 읽는다.
 * 칸 크기가 바뀌면 맞춤으로 돌아가고, bounds가 바뀌면 캔버스 모드가 아닐 때만 맞춘다(옮기는 중에 화면이 뛰지 않게).
 */
export function usePanZoom(svg: Ref<SVGSVGElement | undefined>, bounds: Ref<Box>, opts: PanZoomOptions) {
  const view = reactive<Box>({ x: 0, y: 0, w: 1, h: 1 });
  /** 칸의 화면 크기(px): 맞춤 비율과 px ↔ 그래프 단위의 원본. */
  const size = reactive({ w: 0, h: 0 });
  /** 화면 1px당 그래프 단위. */
  const unit = computed(() => view.w / (size.w || 1));
  /** 확대율(%): 그래프 1단위 = 화면 1px이 100%. */
  const percent = computed(() => Math.round(100 / unit.value));
  const minW = () => Math.min(200, size.w * 0.25 || 200);
  /**
   * 맞춘 그대로인가(사람이 아직 옮기거나 확대하지 않음). 칸 크기가 바뀌면 맞춘 상태일 때만 다시 맞추고,
   * 아니면 배율과 보던 가운데를 지킨다(주소 막대·회전·패널 열고 닫기에 화면이 튀지 않게).
   */
  let fitted = true;
  /** 휠 눈금 풀기·터치 튕김(canvasMotion). 맞추기·가운데로·새 손짓은 움직임을 끊는다. */
  const motion = useMotion((dx, dy, dz, c) => {
    pan(dx, dy);
    if (dz) zoom(Math.exp(dz), c);
  });
  const stop = motion.stop;
  /** 맞춤 단추로 전체를 본 상태(자동 다시 맞춤도 전체로). */
  let whole = false;
  const fit = (all = false) => {
    stop();
    whole = all === true;
    const floor = whole ? 0 : (opts.minScale?.() ?? 0);
    Object.assign(
      view,
      fitInset(
        bounds.value,
        size.w,
        size.h,
        opts.insetTop?.() ?? 0,
        opts.insetRight?.() ?? 0,
        opts.insetBottom?.() ?? 0,
        floor ? 1 / floor : undefined,
        opts.start?.(),
      ),
    );
    fitted = true;
  };
  /** 맞춤 단추·단축키: 배율 상한 없이 전체. */
  const fitAll = () => fit(true);
  const zoom = (factor: number, c: Pt) => {
    Object.assign(view, zoomAt(view, factor, c.x, c.y, minW(), Math.max(bounds.value.w, view.w) * 3));
    fitted = false;
  };
  /** 가려지지 않은 영역의 비율(오른쪽에 뜬 패널 띠를 뺀 너비 / 전체). */
  const free = () => 1 - Math.min(opts.insetRight?.() ?? 0, size.w / 2) / (size.w || 1);
  /** 가려지지 않은 영역(그래프 좌표): 위 도구·오른쪽 패널·아래 시트가 덮은 띠를 뺀 칸. */
  const visible = (): Box => {
    const k = unit.value;
    const top = Math.min(opts.insetTop?.() ?? 0, size.h / 3);
    const bottom = Math.min(opts.insetBottom?.() ?? 0, size.h * BOTTOM_MAX);
    return { x: view.x, y: view.y + top * k, w: view.w * free(), h: Math.max(1, size.h - top - bottom) * k };
  };
  /** 보이는 영역의 가운데(확대 단추·따라가기의 고정점). */
  const middle = (): Pt => {
    const v = visible();
    return { x: v.x + v.w / 2, y: v.y + v.h / 2 };
  };
  /** 단추·단축키: 가운데 기준 한 단계 확대·축소 · 100% · 그래프 점을 가운데로. */
  const zoomIn = () => zoom(1 / STEP, middle());
  const zoomOut = () => zoom(STEP, middle());
  const actual = () => zoom(size.w / view.w, middle());
  /** 그래프 점을 보이는 영역 가운데로(미니맵 누르기·노드 따라가기). */
  const centerAt = (p: Pt) => {
    stop();
    const m = middle();
    view.x += p.x - m.x;
    view.y += p.y - m.y;
    fitted = false;
  };
  /** 가리는 도구 크기가 바뀌었을 때: 사람이 아직 손대지 않았으면 다시 맞추고, 아니면 보던 자리를 그대로 둔다. */
  const refit = () => fitted && fit(whole);
  /** 새 칸 크기(px)에 보기 상자를 맞춘다: 맞춘 상태면 다시 맞추고, 아니면 배율·가운데를 지킨다. */
  function resize(w: number, h: number) {
    if (w === size.w && h === size.h) return;
    const [w0, f0, first] = [size.w, free(), !size.w];
    Object.assign(size, { w, h });
    if (fitted || first) return fit(whole);
    Object.assign(view, resizeKeep(view, w0, w, h, f0, free()));
  }
  /** 상자가 다 보이게(선택 노드로 확대). 지금보다 크게 확대하지는 않는다. */
  const show = (b: Box) => {
    const v = visible();
    if (b.w > v.w * 0.8 || b.h > v.h * 0.8) zoom(Math.max(b.w / v.w, b.h / v.h) / 0.8, middle());
    centerAt({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
  };
  /** 상자가 이미 보이는 영역 안이면 그대로 두고, 가려졌을 때만 보여 준다(시트가 올라와 고른 노드를 덮을 때). */
  const reveal = (b: Box) => {
    const v = visible();
    if (b.x >= v.x && b.y >= v.y && b.x + b.w <= v.x + v.w && b.y + b.h <= v.y + v.h) return;
    show(b);
  };

  let ro: ResizeObserver | undefined;
  onMounted(() => {
    ro = new ResizeObserver(([e]) => {
      if (!e) return;
      resize(e.contentRect.width, e.contentRect.height);
    });
    if (svg.value) ro.observe(svg.value);
  });
  onUnmounted(() => ro?.disconnect());
  watch(bounds, () => opts.free?.value || fit(whole), { immediate: true });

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
    fitted = false;
  };

  const pointers = new Map<number, Pt>();
  let pinch = 0;
  let press: { target: Element; x: number; y: number } | undefined;
  let grabbed: Grab | undefined;
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const release = () => {
    grabbed?.end();
    grabbed = undefined;
  };

  function wheel(e: WheelEvent) {
    const notch = isWheelNotch(e);
    if (e.ctrlKey || e.metaKey) {
      // 트랙패드 벌리기도 Ctrl+휠로 온다: 작은 조각은 바로, 마우스 눈금은 풀어서.
      e.preventDefault();
      const z = wheelPan(e, size.h).dy * 0.0015;
      if (notch) motion.glide(0, 0, z, at(e));
      else zoom(Math.exp(z), at(e));
      return;
    }
    if (!opts.free?.value) return;
    e.preventDefault();
    const { dx, dy } = wheelPan(e, size.h);
    if (notch) motion.glide(-dx, -dy);
    else pan(-dx, -dy);
  }
  /** 한 손가락 끌기 속도(튕김용). */
  const vel = new Velocity();
  function down(e: PointerEvent) {
    stop();
    vel.reset(e.timeStamp);
    press = { target: e.target as Element, x: e.clientX, y: e.clientY };
    svg.value?.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) grabbed = opts.grab?.(e.target as Element, at(e));
    if (pointers.size === 2) {
      release();
      pinch = spread();
    }
  }
  function move(e: PointerEvent) {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      if (grabbed) grabbed.move(at(e), e);
      else if (e.pointerType !== 'touch' || opts.free?.value) {
        const [dx, dy] = [e.clientX - prev.x, e.clientY - prev.y];
        pan(dx, dy);
        vel.track(dx, dy, e.timeStamp);
      }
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
      opts.tap(press.target);
    // 터치로 화면을 끌다 튕기면 미끄러진다(마우스 끌기는 손을 떼면 바로 선다: 캔버스 도구 관례).
    const v = vel.release(e.timeStamp);
    if (v && e.type === 'pointerup' && e.pointerType === 'touch' && pointers.size === 1 && !grabbed && opts.free?.value)
      motion.fling(v);
    press = undefined;
    pointers.delete(e.pointerId);
    if (!pointers.size) release();
    pinch = 0;
  }

  return {
    view,
    size,
    visible,
    unit,
    percent,
    fit,
    fitAll,
    refit,
    zoomIn,
    zoomOut,
    actual,
    centerAt,
    show,
    reveal,
    on: { wheel, pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, lostpointercapture: up },
  };
}
