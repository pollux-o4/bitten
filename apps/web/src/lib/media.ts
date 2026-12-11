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

/** 화면 크기 경계의 유일한 원본. 이 값에 따라 배치·부품을 바꾸는 곳은 여기 이름을 쓴다. */
export const SCREEN = {
  desktop: '(min-width: 1024px)',
  /** 두 손가락 확대가 기본인 폭. */
  compact: '(max-width: 600px)',
  /** 휴대폰 가로처럼 낮은 높이. */
  short: '(max-height: 520px)',
} as const;

/**
 * WF-002: 캔버스 화면이 '옆에 뜬 인스펙터 + 창 폭·아래 끝까지 채운 캔버스'로 바뀌는 조건의 유일한 원본.
 * 넓은 화면, 또는 높이가 낮은 가로 화면(휴대폰 가로): 바텀시트를 쓰면 캔버스가 한 줄 높이로 줄어들기 때문.
 */
export const useCanvasWide = () =>
  useMedia(`${SCREEN.desktop}, (min-width: 640px) and ${SCREEN.short} and (orientation: landscape)`);
