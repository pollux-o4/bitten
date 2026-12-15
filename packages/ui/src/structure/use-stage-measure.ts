import { onBeforeUnmount, onMounted, onUpdated, type Ref, ref } from 'vue';
import type { Box } from './split-geometry';

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

const readBox = (el: HTMLElement): Box => ({
  left: el.offsetLeft,
  top: el.offsetTop,
  width: el.offsetWidth,
  height: el.offsetHeight,
});

const sameBox = (p: Box, q: Box) =>
  p.left === q.left && p.top === q.top && p.width === q.width && p.height === q.height;

/**
 * 무대 요소와 앞 두 칸의 크기·위치를 ResizeObserver 및 렌더 갱신 시점에 측정한다.
 * 첫 측정이 그려진 뒤(2프레임 후) live를 켜 0 크기에서 자라나는 초기 전환을 막는다.
 */
export const useStageMeasure = (stage: Ref<HTMLElement | undefined>) => {
  const tiles = ref<[Box, Box]>();
  const width = ref(0);
  const live = ref(false);
  let ro: ResizeObserver | undefined;

  const measure = () => {
    const el = stage.value;
    const [a, b] = el ? [...el.children] : [];
    if (!(el && a instanceof HTMLElement && b instanceof HTMLElement)) return;
    const next: [Box, Box] = [readBox(a), readBox(b)];
    if (width.value !== el.clientWidth) width.value = el.clientWidth;
    if (!(tiles.value && sameBox(tiles.value[0], next[0]) && sameBox(tiles.value[1], next[1]))) tiles.value = next;
  };

  onMounted(() => {
    const el = stage.value;
    if (!el) return;
    measure();
    void nextFrame()
      .then(nextFrame)
      .then(() => {
        live.value = true;
      });
    if (typeof ResizeObserver === 'undefined') return;
    ro = new ResizeObserver(measure);
    ro.observe(el);
    for (const c of [...el.children].slice(0, 2)) ro.observe(c);
  });

  onBeforeUnmount(() => ro?.disconnect());
  // 칸 배치가 바뀐 그 프레임 안에 다시 잼(그리기 전 마이크로태스크): 옛 칸 높이로 외곽을 한 프레임 잘못 그리지 않게.
  onUpdated(measure);

  return { width, tiles, live };
};
