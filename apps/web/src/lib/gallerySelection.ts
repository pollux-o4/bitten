// GAL
import { computed, type Ref, ref, watch } from 'vue';
import { pickOf, prune, rangeSelect, toggleCell } from './selection';

type Item = { readonly id: string; readonly favorite: boolean };

export function useGallerySelection(items: Ref<readonly Item[]>, order: Ref<readonly (readonly string[])[]>) {
  const selecting = ref(false);
  const picked = ref<ReadonlySet<string>>(new Set());
  const count = computed(() => picked.value.size);
  const favorites = computed(() => new Set(items.value.filter((a) => a.favorite).map((a) => a.id)));
  const allFav = computed(() => count.value > 0 && pickOf(favorites.value, [...picked.value]) === 'on');
  const allPicked = computed(() => count.value > 0 && count.value === items.value.length);
  const cell = (i: number) => order.value[i] ?? [];
  const everything = () => new Set(items.value.map((a) => a.id));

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
    stateOf: (ids: readonly string[]) => (selecting.value ? pickOf(picked.value, ids) : undefined),
    stop() {
      selecting.value = false;
      picked.value = new Set();
    },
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
    selectEverything() {
      selecting.value = true;
      picked.value = everything();
    },
  };
}
