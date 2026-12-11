import { onScopeDispose, type Ref, ref, watch } from 'vue';

/**
 * 크기 관찰의 단일 원본: 앱 전체가 ResizeObserver 하나를 나눠 쓴다(요소 수와 무관하게 관찰자 1개).
 * 요소마다 콜백 집합을 두고, 마지막 콜백이 빠지면 관찰도 푼다.
 */
type Listener = (entry: ResizeObserverEntry) => void;
const listeners = new Map<Element, Set<Listener>>();
let shared: ResizeObserver | undefined;
const observer = () =>
  (shared ??= new ResizeObserver((entries) => {
    for (const e of entries) for (const fn of listeners.get(e.target) ?? []) fn(e);
  }));

function observeSize(el: Element, fn: Listener): () => void {
  let set = listeners.get(el);
  if (!set) {
    set = new Set();
    listeners.set(el, set);
    observer().observe(el);
  }
  set.add(fn);
  return () => {
    set.delete(fn);
    if (set.size) return;
    listeners.delete(el);
    observer().unobserve(el);
  };
}

/** 반응형 요소 참조를 따라 관찰을 옮기고, 범위가 끝나면 푼다. */
export function useObserved(el: Ref<Element | null | undefined>, fn: (el: Element, e?: ResizeObserverEntry) => void) {
  let stop = () => {};
  watch(
    el,
    (now) => {
      stop();
      stop = now ? observeSize(now, (e) => fn(now, e)) : () => {};
    },
    { immediate: true, flush: 'post' },
  );
  onScopeDispose(() => stop());
}

/** 요소의 그려진 높이(px)를 반응형으로. 높이를 따라 움직이는 면(펼침 칸·접힌 패널·뜬 도구 비우기)의 단일 측정점. */
export function useHeight(el: Ref<Element | null | undefined>) {
  const h = ref(0);
  useObserved(el, (_, e) => {
    h.value = e?.borderBoxSize[0]?.blockSize ?? 0;
  });
  return h;
}

/** 내용이 상자를 넘치는지(접힌 글의 '더 보기' 판단). 폭이 바뀔 때마다 다시 잰다. recheck는 내용이 바뀐 뒤 부른다. */
export function useOverflow(el: Ref<HTMLElement | null | undefined>) {
  const over = ref(false);
  const measure = () => {
    const now = el.value;
    over.value = !!now && now.scrollHeight > now.clientHeight + 1;
  };
  useObserved(el, measure);
  return { over, recheck: measure };
}
