import { onScopeDispose, type Ref, ref, watch } from 'vue';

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

export function useHeight(el: Ref<Element | null | undefined>) {
  const h = ref(0);
  useObserved(el, (_, e) => {
    h.value = e?.borderBoxSize[0]?.blockSize ?? 0;
  });
  return h;
}

export function useOverflow(el: Ref<HTMLElement | null | undefined>) {
  const over = ref(false);
  const measure = () => {
    const now = el.value;
    over.value = !!now && now.scrollHeight > now.clientHeight + 1;
  };
  useObserved(el, measure);
  return { over, recheck: measure };
}
