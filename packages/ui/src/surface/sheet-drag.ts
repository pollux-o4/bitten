import type { Ref } from 'vue';

/** 시트 끌기의 순수 규칙. 아래로는 1:1, 위로는 점점 무거워진다. */
export const dragOffset = (dy: number) => (dy >= 0 ? dy : -Math.sqrt(-dy) * 1.5);

/** px/ms. 이보다 빠르게 내리면 거리와 무관하게 닫는다. */
const FLICK = 0.5;
/** 놓았을 때 닫을지: 빠르게 내렸거나, 시트 높이의 40%를 넘겼고 다시 올리는 중이 아니면. */
export const shouldClose = (dy: number, velocity: number, height: number) =>
  dy > 0 && (velocity > FLICK || (dy > height * 0.4 && velocity > -FLICK));

/** 머리글을 끌어내려 닫기. 좁은 화면(아래에서 올라온 시트)에서만, 손가락 하나만 따른다. */
export function useSheetDrag(sheet: Ref<HTMLElement | undefined>, close: () => void) {
  let drag: { id: number; from: number; y: number; t: number; v: number } | undefined;

  function down(e: PointerEvent) {
    if (drag || e.button !== 0 || (e.target as Element).closest('button') || matchMedia('(min-width:720px)').matches)
      return;
    drag = { id: e.pointerId, from: e.clientY, y: 0, t: e.timeStamp, v: 0 };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    const el = sheet.value;
    if (!el || e.pointerId !== drag?.id) return;
    const y = e.clientY - drag.from;
    const dt = e.timeStamp - drag.t;
    if (dt > 0) drag.v = (y - drag.y) / dt;
    drag.y = y;
    drag.t = e.timeStamp;
    el.style.transition = 'none';
    el.style.transform = `translateY(${dragOffset(y)}px)`;
  }
  function up(e: PointerEvent) {
    const el = sheet.value;
    if (!el || e.pointerId !== drag?.id) return;
    const { y, t, v } = drag;
    drag = undefined;
    el.style.transition = '';
    // 멈췄다가 놓으면 튕김이 아니다.
    const speed = e.timeStamp - t > 80 ? 0 : v;
    const settle = () => {
      el.style.transform = '';
    };
    if (e.type === 'pointerup' && shouldClose(y, speed, el.offsetHeight)) {
      close();
      // 나가는 전환의 도착점이 걸린 뒤에 손 자리를 놓는다: 놓은 곳에서 그대로 내려간다.
      requestAnimationFrame(() => requestAnimationFrame(settle));
    } else settle();
  }
  return { down, move, up };
}
