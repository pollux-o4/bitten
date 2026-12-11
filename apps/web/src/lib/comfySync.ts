import { onMounted, onUnmounted } from 'vue';

/** WF-002: 다른 창(ComfyUI)에서 돌아오면 부른다. 창을 다시 보거나 누를 때. */
export function useReturn(fn: () => void) {
  const back = () => {
    if (document.visibilityState === 'visible') fn();
  };
  onMounted(() => {
    window.addEventListener('focus', back);
    document.addEventListener('visibilitychange', back);
  });
  onUnmounted(() => {
    window.removeEventListener('focus', back);
    document.removeEventListener('visibilitychange', back);
  });
}
