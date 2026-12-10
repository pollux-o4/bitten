import { onScopeDispose, type Ref, ref, watch } from 'vue';

/** CSS 미디어 쿼리를 반응형 값으로(화면 폭에 따라 배치·상호작용을 바꿀 때). */
export function useMedia(query: string) {
  const mq = window.matchMedia(query);
  const on = ref(mq.matches);
  const sync = (e: MediaQueryListEvent) => (on.value = e.matches);
  mq.addEventListener('change', sync);
  onScopeDispose(() => mq.removeEventListener('change', sync));
  return on;
}

/** 요소의 그려진 높이(px). 지도 위에 뜬 도구가 줄바꿈으로 커지면 그만큼 비워 맞추는 데 쓴다. */
export function useHeight(el: Ref<Element | null | undefined>) {
  const h = ref(0);
  const ro = new ResizeObserver(([e]) => (h.value = e?.borderBoxSize[0]?.blockSize ?? 0));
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
