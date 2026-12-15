import { type Ref, ref, watch } from 'vue';

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

export type StageTransitionOptions = {
  stage: Ref<HTMLElement | undefined>;
  veils: Ref<HTMLElement[]>;
  split: () => boolean;
  axis: () => 'x' | 'y';
  natural: Ref<number>;
  onSettled: () => void;
};

/**
 * 무대의 전환 생명주기(toggling·swapping)와 CSS 애니메이션 완료 대기(settled 알림)를 관리한다.
 * 도중에 상태가 다시 바뀌면 차례 번호(turn)로 이전 대기를 무효화한다.
 */
export const useStageTransition = ({ stage, veils, split, axis, natural, onSettled }: StageTransitionOptions) => {
  const swapping = ref(false);
  const toggling = ref(false);
  let turn = 0;

  const announce = async () => {
    const mine = ++turn;
    await nextFrame();
    await nextFrame();
    const moving = [stage.value, ...veils.value].flatMap((el) => el?.getAnimations() ?? []);
    await Promise.allSettled(moving.map((a) => a.finished));
    if (mine !== turn) return;
    toggling.value = false;
    onSettled();
  };

  watch(
    split,
    () => {
      toggling.value = true;
    },
    { flush: 'sync' },
  );

  watch(() => [split(), axis()], announce);

  // 붙은 채 축이 바뀌면 두 조각의 합은 같은 대기 사각형이라 보이는 변화가 없음: 그 한 프레임은 전환 없이 바로 바꿈.
  watch(
    axis,
    () => {
      if (split()) return;
      swapping.value = true;
      void nextFrame()
        .then(nextFrame)
        .then(() => {
          swapping.value = false;
        });
    },
    { flush: 'sync' },
  );

  // 붙은 채 칸 높이가 바뀌면(모양 교체) 그 순간 붙기 전환은 끝난 것: 외곽을 대기 사각형에 바로 고정.
  watch(
    natural,
    () => {
      if (split()) return;
      toggling.value = false;
    },
    { flush: 'sync' },
  );

  return { toggling, swapping };
};
