import { computed, onBeforeUnmount, onMounted, type Ref, ref, shallowRef, watch } from 'vue';
import { type StoryClock, type StoryItem, storyTick } from './story';
import { cssMs } from './story-motion';

// SHARE-015 한 글의 시계: 그림은 --dur-story, 동영상은 재생 위치. 멈춤 신호가 하나라도 있거나 탭이 숨으면 흐르지 않는다.
export function useStoryClock(
  item: Ref<StoryItem | undefined>,
  video: Ref<HTMLVideoElement | null>,
  holds: Ref<boolean>[],
  done: () => void,
) {
  const clock = shallowRef<StoryClock>({ elapsed: 0, duration: 0 });
  const loading = ref(true);
  const hidden = ref(typeof document !== 'undefined' && document.hidden);
  const paused = computed(() => loading.value || hidden.value || holds.some((r) => r.value));
  const restart = () => {
    clock.value = { elapsed: 0, duration: item.value?.kind === 'video' ? 0 : cssMs('--dur-story', 5000) };
    loading.value = !!item.value?.src;
  };
  let frame = 0;
  let last = 0;
  function loop(now: number) {
    const dt = last ? now - last : 0;
    last = now;
    const v = video.value;
    if (item.value?.kind !== 'video') {
      const r = storyTick(clock.value, dt, paused.value);
      clock.value = r.clock;
      if (r.done) done();
    } else if (v && Number.isFinite(v.duration) && v.duration > 0) {
      clock.value = { elapsed: v.currentTime * 1000, duration: v.duration * 1000 };
    }
    frame = requestAnimationFrame(loop);
  }
  watch(paused, (p) => {
    const v = video.value;
    if (v && p && !loading.value) v.pause();
    else if (v && !p) void v.play().catch(() => {});
  });
  const onVisibility = () => {
    hidden.value = document.hidden;
  };
  onMounted(() => {
    document.addEventListener('visibilitychange', onVisibility);
    frame = requestAnimationFrame(loop);
  });
  onBeforeUnmount(() => {
    cancelAnimationFrame(frame);
    document.removeEventListener('visibilitychange', onVisibility);
  });
  return { clock, loading, paused, restart };
}
