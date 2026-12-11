// GAL: 여러 장 고르기(사진 앱). 길게 누르거나 '선택'으로 들어가고, 누르거나 끌어서 고른다.
import { computed, type Ref, ref, watch } from 'vue';
import { pickOf, prune, rangeSelect, toggleCell } from './selection';

type Item = { readonly id: string; readonly favorite: boolean };

/** order: 칸마다 든 사진 id(화면 순서). */
export function useGallerySelection(items: Ref<readonly Item[]>, order: Ref<readonly (readonly string[])[]>) {
  const selecting = ref(false);
  const picked = ref<ReadonlySet<string>>(new Set());
  const count = computed(() => picked.value.size);
  const favorites = computed(() => new Set(items.value.filter((a) => a.favorite).map((a) => a.id)));
  const allFav = computed(() => count.value > 0 && pickOf(favorites.value, [...picked.value]) === 'on');
  const allPicked = computed(() => count.value > 0 && count.value === items.value.length);
  const cell = (i: number) => order.value[i] ?? [];
  const everything = () => new Set(items.value.map((a) => a.id));

  // 목록이 바뀌면(삭제·이동·거르기) 사라진 사진은 고른 것에서 뺀다.
  watch(items, () => {
    picked.value = prune(picked.value, everything());
  });

  function toggle(i: number) {
    picked.value = toggleCell(picked.value, cell(i));
  }
  let dragBase: ReadonlySet<string> = new Set();
  let dragAdding = true;

  return {
    selecting,
    count,
    allFav,
    allPicked,
    toggle,
    ids: () => [...picked.value],
    /** 고르는 중이 아니면 undefined(칸에 표시하지 않음). */
    stateOf: (ids: readonly string[]) => (selecting.value ? pickOf(picked.value, ids) : undefined),
    stop() {
      selecting.value = false;
      picked.value = new Set();
    },
    /** 길게 누른 칸부터 고르기 시작. */
    startAt(i: number) {
      selecting.value = true;
      toggle(i);
    },
    dragStart(anchor: number) {
      dragBase = picked.value;
      dragAdding = pickOf(picked.value, cell(anchor)) !== 'on';
    },
    dragOver(anchor: number, i: number) {
      picked.value = rangeSelect(order.value, anchor, i, dragBase, dragAdding);
    },
    toggleAll() {
      picked.value = allPicked.value ? new Set() : everything();
    },
    /** 고르기에 들어가며 전부 고른다(Ctrl/⌘+A). */
    selectEverything() {
      selecting.value = true;
      picked.value = everything();
    },
  };
}
