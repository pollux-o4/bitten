import { type Ref, shallowRef, watch } from 'vue';

/** 분할 무대가 보이는 상태: 갈라졌는지 + 칸 모양(비율·축 등, 같으면 같은 배치). */
export type Stage<S> = { split: boolean; shape: S };

/** JOB-002 */
export function stageSteps<S>(from: Stage<S>, to: Stage<S>, same: (a: S, b: S) => boolean = Object.is): Stage<S>[] {
  if (!from.split || same(from.shape, to.shape)) return [to];
  const merged = { split: false, shape: from.shape };
  const swapped = { split: false, shape: to.shape };
  return to.split ? [merged, swapped, to] : [merged, swapped];
}

export function createStageSequencer<S>(initial: Stage<S>, same?: (a: S, b: S) => boolean) {
  let shown = initial;
  let pending: Stage<S>[] = [];
  const advance = () => {
    const [next, ...rest] = pending;
    if (next) shown = next;
    pending = rest;
  };
  return {
    shown: () => shown,
    want(to: Stage<S>) {
      pending = stageSteps(shown, to, same);
      advance();
    },
    settled: advance,
  };
}

/**
 * 원하는 상태(want)를 단계대로 보여준다. 무대(BSplitStage)의 settled 이벤트를 `settled`에 이어야 다음 단계로 간다.
 */
export function useStageSequence<S>(want: () => Stage<S>, same?: (a: S, b: S) => boolean) {
  const seq = createStageSequencer(want(), same);
  const stage = shallowRef(seq.shown()) as Ref<Stage<S>>;
  const sync = () => {
    stage.value = seq.shown();
  };
  watch(want, (to) => {
    seq.want(to);
    sync();
  });
  return {
    stage,
    settled: () => {
      seq.settled();
      sync();
    },
  };
}
