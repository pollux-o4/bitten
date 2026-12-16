// UI-012: 목록 끝에 닿기 전에 다음 쪽을 부른다(SNS 무한 스크롤). 화면 밖 감시는 IntersectionObserver 하나.
import { onBeforeUnmount, type Ref, watch } from 'vue';

/** 끝 표식이 화면 아래 `ahead`px 안에 들어오면 onReach. 표식이 바뀌거나 화면이 닫히면 감시를 놓는다. */
export function useReachEnd(marker: Ref<HTMLElement | null | undefined>, onReach: () => void, ahead = 800): void {
  let io: IntersectionObserver | undefined;
  const stop = () => {
    io?.disconnect();
    io = undefined;
  };
  watch(
    marker,
    (el) => {
      stop();
      if (!el || typeof IntersectionObserver === 'undefined') return;
      io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && onReach(), {
        rootMargin: `0px 0px ${ahead}px 0px`,
      });
      io.observe(el);
    },
    { immediate: true, flush: 'post' },
  );
  onBeforeUnmount(stop);
}
