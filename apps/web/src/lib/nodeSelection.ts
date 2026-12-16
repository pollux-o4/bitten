import { computed, nextTick, type Ref, ref } from 'vue';
import { editableIds, type NodeEntry } from './nodeIndex';

export interface SelectedNode extends NodeEntry {
  id: string;
  at: number;
}

// WF-002 · WF-003
export function useNodeSelection(index: Ref<ReadonlyMap<string, NodeEntry>>, order: Ref<readonly string[]>) {
  const focus = ref('');
  const hover = ref('');
  const editable = computed(() => editableIds(index.value));
  const ranks = computed(() => new Map(order.value.map((id, i) => [id, i])));
  const at = (id: string) => ranks.value.get(id) ?? -1;
  const node = computed<SelectedNode | undefined>(() => {
    const id = focus.value;
    const entry = index.value.get(id);
    if (!entry || !editable.value.has(id)) return undefined;
    return { ...entry, id, at: at(id) };
  });
  /** 같은 노드를 다시 눌러도 다시 데려가도록 한 번 비운다. */
  async function select(id: string) {
    focus.value = '';
    await nextTick();
    focus.value = id;
  }
  function step(delta: 1 | -1) {
    const n = order.value.length;
    focus.value = order.value[(at(focus.value) + delta + n) % n] ?? '';
  }
  function firstOf(ids: Iterable<string>) {
    const here = new Set(ids);
    return order.value.find((id) => here.has(id)) ?? [...editable.value].find((id) => here.has(id));
  }
  return { focus, hover, editable, node, select, step, firstOf };
}
