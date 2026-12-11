import { onMounted, onUnmounted, type Ref } from 'vue';
import type { Box, Pt } from './box';
import { type CameraOptions, useCamera } from './camera';
import { useMotion } from './canvasMotion';
import { type GestureOptions, mapGestures } from './mapGestures';

/** SVG 지도의 보기(Facade): 카메라·움직임·손짓을 SVG 하나에 잇는다. 그리는 쪽은 view·unit만 읽고, on을 SVG에 단다. */
export function usePanZoom(
  svg: Ref<SVGSVGElement | undefined>,
  bounds: Ref<Box>,
  opts: Omit<CameraOptions, 'onJump'> & GestureOptions,
) {
  const cam = useCamera(bounds, { ...opts, onJump: () => motion.stop() });
  /** 휠 눈금 풀기·터치 튕김. 맞추기·가운데로·새 손짓은 움직임을 끊는다. */
  const motion = useMotion((dx, dy, dz, c) => {
    cam.pan(dx, dy);
    if (dz) cam.zoom(Math.exp(dz), c);
  });

  let ro: ResizeObserver | undefined;
  onMounted(() => {
    ro = new ResizeObserver(([e]) => e && cam.resize(e.contentRect.width, e.contentRect.height));
    if (svg.value) ro.observe(svg.value);
  });
  onUnmounted(() => ro?.disconnect());

  /** 화면 좌표 → 그래프 좌표. */
  function at(p: { clientX: number; clientY: number }): Pt {
    const r = svg.value?.getBoundingClientRect();
    const k = cam.unit.value;
    return r
      ? { x: cam.view.x + (p.clientX - r.left) * k, y: cam.view.y + (p.clientY - r.top) * k }
      : { x: cam.view.x, y: cam.view.y };
  }
  return { ...cam, on: mapGestures(cam, motion, at, opts) };
}
