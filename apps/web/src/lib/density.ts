import { computed, type Ref, ref } from 'vue';
import { canStep, columns, stepDensity } from './selection';

const FALLBACK_WIDTH = 375;

/**
 * 격자 밀도(열 수) 하나의 기준: 폭과 단계에서 열 수를 정하고 기기마다 기억한다.
 * 상태만 맡는다 — 바뀐 열 수로 칸을 옮기는 움직임은 격자(BPhotoFlow 재배치)가 맡는다.
 */
export function useDensity(storageKey: string, width: Ref<number>, gap: number) {
  const w = () => width.value || FALLBACK_WIDTH;
  const level = ref(Math.max(-8, Math.min(8, Number(localStorage.getItem(storageKey)) || 0)));
  const cols = computed(() => columns(w(), gap, level.value));
  const can = (step: -1 | 1) => canStep(w(), gap, level.value, step);
  function change(step: -1 | 1) {
    const next = stepDensity(w(), gap, level.value, step);
    if (next === level.value) return;
    level.value = next;
    localStorage.setItem(storageKey, String(next));
  }
  return { cols, can, change };
}
