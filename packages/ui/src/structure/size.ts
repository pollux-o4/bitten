import { onScopeDispose, type Ref, ref, watch } from 'vue';

/** 요소의 그려진 높이(px)를 반응형으로. 높이를 따라 움직이는 면(펼침 칸·접힌 패널·뜬 도구 비우기)의 단일 측정점. */
export function useHeight(el: Ref<Element | null | undefined>) {
  const h = ref(0);
  const ro = new ResizeObserver(([e]) => {
    h.value = e?.borderBoxSize[0]?.blockSize ?? 0;
  });
  watch(
    el,
    (now, was) => {
      if (was) ro.unobserve(was);
      if (now) ro.observe(now);
    },
    { immediate: true },
  );
  onScopeDispose(() => ro.disconnect());
  return h;
}
