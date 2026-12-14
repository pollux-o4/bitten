import { type Ref, shallowRef, watch } from 'vue';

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

/**
 * 단계 진행기(상태 기계): 원함(want)을 stageSteps로 펼쳐 첫 단계를 보이고, 무대가 "보이는 전환이 끝났다"(settled)고
 * 알려야 다음 단계로 간다. 시간을 추측하지 않아 전환이 느려도 덜 붙은 채 모양이 바뀌지 않는다. 도중에 원함이 바뀌면
 * 지금 보이는 상태에서 다시 펼친다. 모두 O(1).
 */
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
