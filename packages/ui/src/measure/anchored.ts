import { onUnmounted, type Ref, ref, watch } from 'vue';
import { fixedRect, fixedView } from './fixed-rect';

/** 기준 요소에 붙어 뜨는 층의 수명(열림 동안만): 매 프레임 자리 따라가기 + 바깥 누름으로 닫기.
 *  자리 규칙(spot)은 주입한다 — 시트·목록이 같은 수명을 쓰고 규칙만 다르다(전략). */
export function useAnchored<S extends Record<string, string>>(
  open: Ref<boolean>,
  anchor: Ref<HTMLElement | undefined>,
  layer: Ref<HTMLElement | undefined>,
  spot: (anchor: DOMRect, view: { width: number; height: number }) => S,
) {
  const style = ref({}) as Ref<S | Record<string, never>>;
  let frame = 0;
  function place() {
    const el = anchor.value;
    if (!el) return;
    const next = spot(fixedRect(el), fixedView());
    const cur = style.value as Record<string, string>;
    // 그대로면 쓰지 않는다: 매 프레임 다시 그리지 않게.
    if (Object.entries(next).some(([k, v]) => cur[k] !== v)) style.value = next;
  }
  // 시트가 아직 들어오는 중이거나 스크롤·크기 변화가 있어도 붙어 있게 프레임마다 잰다.
  function follow() {
    place();
    frame = requestAnimationFrame(follow);
  }
  function outside(e: PointerEvent) {
    const n = e.target as Node;
    if (!layer.value?.contains(n) && !anchor.value?.contains(n)) open.value = false;
  }
  function stop() {
    cancelAnimationFrame(frame);
    removeEventListener('pointerdown', outside, true);
  }
  watch(open, (on) => {
    stop();
    if (!on) return;
    follow();
    addEventListener('pointerdown', outside, true);
  });
  onUnmounted(stop);
  return style;
}
