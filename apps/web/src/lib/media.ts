import { onScopeDispose, ref } from 'vue';

/** CSS 미디어 쿼리를 반응형 값으로(화면 폭에 따라 배치·상호작용을 바꿀 때). */
export function useMedia(query: string) {
  const mq = window.matchMedia(query);
  const on = ref(mq.matches);
  const sync = (e: MediaQueryListEvent) => (on.value = e.matches);
  mq.addEventListener('change', sync);
  onScopeDispose(() => mq.removeEventListener('change', sync));
  return on;
}
