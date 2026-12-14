import { nextTick, type Ref, ref, watch } from 'vue';

type Doc = Pick<Document, 'startViewTransition'> | undefined;

/**
 * 배치 전환을 한 물체의 변형처럼 보이게(View Transitions). `source`가 바뀌면 바뀐 값을 화면에 반영하는 순간을
 * 전환으로 감싼다. 이름(view-transition-name)이 붙은 칸은 옛 자리 → 새 자리로 이어 모프된다.
 * 미지원 브라우저·동작 줄이기면 즉시 반영(기능 동일, 모션만 없음).
 */
export function useLayoutMorph<T>(source: Ref<T>, doc: Doc = globalThis.document): Ref<T> {
  const shown = ref(source.value) as Ref<T>;
  watch(source, (v) => {
    const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!doc?.startViewTransition || reduce) {
      shown.value = v;
      return;
    }
    doc.startViewTransition(async () => {
      shown.value = v;
      await nextTick();
    });
  });
  return shown;
}
