import { onBeforeUnmount, type Ref, ref, watch } from 'vue';

/** 분할 무대가 보이는 상태: 갈라졌는지 + 칸 모양(비율·축 등, 같으면 같은 배치). */
export type Stage<S> = { split: boolean; shape: S };

/**
 * 전환 단계의 정본(JOB-002): 갈라진 채 모양을 바꾸지 않는다. 모양이 바뀌면 붙고 → 대기 사각형에서 모양 교체 → 다시 갈라짐.
 * 대기 사각형은 모양과 무관하게 같아서, 모든 배치 전환이 이 한 장을 거쳐 튀지 않는다. 순수·O(1).
 */
export function stageSteps<S>(from: Stage<S>, to: Stage<S>, same: (a: S, b: S) => boolean = Object.is): Stage<S>[] {
  if (!from.split || same(from.shape, to.shape)) return [to];
  const merged = { split: false, shape: from.shape };
  const swapped = { split: false, shape: to.shape };
  return to.split ? [merged, swapped, to] : [merged, swapped];
}

/** 붙기 전환 길이(BSplitStage --dur와 같은 값). 이 시간 뒤에 다음 단계로. */
const STAGE_MS = 680;

/**
 * 원하는 상태(want)를 stageSteps 단계대로 시간 맞춰 보여준다. 단계 중 원함이 또 바뀌면 지금 보이는 상태에서 다시 계산(끊김 없음).
 * 동작 줄이기면 기다리지 않고 바로 마지막 단계.
 */
export function useStageSequence<S>(want: () => Stage<S>, same?: (a: S, b: S) => boolean): Ref<Stage<S>> {
  const shown = ref(want()) as Ref<Stage<S>>;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const play = (steps: Stage<S>[]) => {
    clearTimeout(timer);
    const [first, ...rest] = steps;
    if (!first) return;
    // 붙기·갈라지기(split이 바뀐 단계)는 전환이 끝날 때까지, 모양 교체만이면 그릴 틈만 주고 다음 단계로.
    const wait = first.split === shown.value.split ? 34 : STAGE_MS;
    shown.value = first;
    if (rest.length) timer = setTimeout(() => play(rest), wait);
  };
  watch(want, (to) => {
    const steps = stageSteps(shown.value, to, same);
    play(reduced() ? steps.slice(-1) : steps);
  });
  onBeforeUnmount(() => clearTimeout(timer));
  return shown;
}
