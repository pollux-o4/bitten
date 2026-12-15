import { onUnmounted, ref, watchEffect } from 'vue';

/**
 * 좁은 화면 아래 막대 자리 하나를 누가 쓰는지. 기본은 앱 탭 막대, 피드처럼 제 막대를 가진 화면이 잠시 빌린다(인스타그램 관례).
 * 셸은 taken이면 앱 탭 막대를 그리지 않는다. 빌린 화면이 사라지면 자리는 저절로 돌아온다.
 */
const takers = ref(0);
export const dockTaken = () => takers.value > 0;
export function useDockClaim(want: () => boolean) {
  let mine = false;
  const set = (on: boolean) => {
    if (on === mine) return;
    mine = on;
    takers.value += on ? 1 : -1;
  };
  watchEffect(() => set(want()));
  onUnmounted(() => set(false));
}
