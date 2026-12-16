import { onScopeDispose, ref } from 'vue';

export function useMedia(query: string) {
  const mq = window.matchMedia(query);
  const on = ref(mq.matches);
  const sync = (e: MediaQueryListEvent) => (on.value = e.matches);
  mq.addEventListener('change', sync);
  onScopeDispose(() => mq.removeEventListener('change', sync));
  return on;
}

export const SCREEN = {
  desktop: '(min-width: 1024px)',
  compact: '(max-width: 600px)',
  short: '(max-height: 520px)',
} as const;

/** WF-002: 낮은 가로 화면에서도 바텀시트가 캔버스를 가리지 않게 넓게 본다. */
export const useCanvasWide = () =>
  useMedia(`${SCREEN.desktop}, (min-width: 640px) and ${SCREEN.short} and (orientation: landscape)`);
