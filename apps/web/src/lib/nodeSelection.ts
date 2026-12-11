import { computed, nextTick, type Ref, ref } from 'vue';
import { editableIds, type NodeEntry } from './nodeIndex';

/** 인스펙터가 보일 노드: 값·이름과 값 목록 순서 안의 위치(목록에 없으면 -1). */
export interface SelectedNode extends NodeEntry {
  id: string;
  at: number;
}

/**
 * WF-002 지도↔값 노드 고르기. 고른 것(focus)과 올려 둔 것(hover)만 상태이고 나머지는 색인에서 나온다.
 * order: 이전·다음으로 도는 순서, locked: 배치 편집 중에는 값을 보이지 않는다.
 */
export function useNodeSelection(
  index: Ref<ReadonlyMap<string, NodeEntry>>,
  order: Ref<readonly string[]>,
  locked: Ref<boolean>,
) {
  const focus = ref('');
  const hover = ref('');
  const editable = computed(() => editableIds(index.value));
  const ranks = computed(() => new Map(order.value.map((id, i) => [id, i])));
  const at = (id: string) => ranks.value.get(id) ?? -1;
  const node = computed<SelectedNode | undefined>(() => {
    const id = focus.value;
    const entry = index.value.get(id);
    if (locked.value || !entry || !editable.value.has(id)) return undefined;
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
  /** 처음 보일 노드: 값 목록에서 이 지도에 있는 첫 노드(지도와 값 패널이 같은 곳에서 시작한다). */
  function firstOf(ids: Iterable<string>) {
    const here = new Set(ids);
    return order.value.find((id) => here.has(id)) ?? [...editable.value].find((id) => here.has(id));
  }
  return { focus, hover, editable, node, select, step, firstOf };
}
