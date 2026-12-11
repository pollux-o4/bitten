// WF-003 배치 편집 초안: 원본 배치 위에 옮긴 위치만 얹고, 되돌리기·다시 하기와 저장할 배치(Placement)를 낸다.
import type { PlacementDto, WorkflowLayoutDto } from '@bitten/contracts';
import { computed, type Ref, ref, shallowRef, watch } from 'vue';
import type { Box } from './box';

type Group = WorkflowLayoutDto['groups'][number];
const HISTORY = 50;

/** 원본 배치 → 저장 형식. */
function placementOf(layout: WorkflowLayoutDto): PlacementDto {
  return {
    nodes: Object.fromEntries(layout.nodes.map((n) => [n.id, [n.x, n.y] as [number, number]])),
    groups: layout.groups.map((g) => [g.x, g.y, g.w, g.h] as [number, number, number, number]),
  };
}

/** 배치를 얹은 지도용 배치. 배치에 없는 노드·묶음은 원래 자리. 안 옮긴 노드는 같은 객체라 지도가 다시 그리지 않는다. */
function withPlacement(layout: WorkflowLayoutDto, p: PlacementDto): WorkflowLayoutDto {
  return {
    ...layout,
    nodes: layout.nodes.map((n) => {
      const at = p.nodes[n.id];
      return at && (at[0] !== n.x || at[1] !== n.y) ? { ...n, x: at[0], y: at[1] } : n;
    }),
    groups: layout.groups.map((g, k): Group => {
      const b = p.groups[k];
      return b ? { ...g, x: b[0], y: b[1], w: b[2], h: b[3] } : g;
    }),
  };
}

/** 묶음에 든 노드(가운데가 상자 안). 묶음을 끌면 함께 옮긴다(ComfyUI와 같다). */
export function membersOf(layout: WorkflowLayoutDto, g: Box): string[] {
  return layout.nodes
    .filter((n) => {
      const cx = n.x + n.w / 2;
      const cy = n.y + n.h / 2;
      return cx >= g.x && cx <= g.x + g.w && cy >= g.y && cy <= g.y + g.h;
    })
    .map((n) => n.id);
}

/** 옮기기 한 번: 노드 id → 새 위치 · 묶음 순번 → 새 왼쪽 위. */
export interface Move {
  nodes?: Iterable<readonly [string, number, number]>;
  groups?: Iterable<readonly [number, number, number]>;
}

/**
 * 원본(source)이 바뀌면(저장·다시 열기) 초안을 비운다. 끌기 한 번 = begin() 한 번 + move() 여러 번이 되돌리기 한 칸.
 * 기록은 배치 스냅숏(O(노드)) 최대 50칸.
 */
export function useLayoutDraft(source: Ref<WorkflowLayoutDto | undefined>) {
  const base = computed(() => (source.value ? placementOf(source.value) : { nodes: {}, groups: [] }));
  const current = shallowRef<PlacementDto>(base.value);
  const undos = ref<PlacementDto[]>([]);
  const redos = ref<PlacementDto[]>([]);
  watch(base, (b) => {
    current.value = b;
    undos.value = [];
    redos.value = [];
  });

  const layout = computed(() => (source.value ? withPlacement(source.value, current.value) : undefined));
  const dirty = computed(() => JSON.stringify(current.value) !== JSON.stringify(base.value));

  function begin() {
    undos.value = [...undos.value.slice(-(HISTORY - 1)), current.value];
    redos.value = [];
  }
  function move(m: Move) {
    const nodes = { ...current.value.nodes };
    const groups = [...current.value.groups];
    for (const [id, x, y] of m.nodes ?? []) nodes[id] = [x, y];
    for (const [k, x, y] of m.groups ?? []) {
      const g = groups[k];
      if (g) groups[k] = [x, y, g[2], g[3]];
    }
    current.value = { nodes, groups };
  }
  /** 통째로 바꾸기(자동 정리 제안). 되돌리기 한 칸. */
  function replace(p: PlacementDto) {
    begin();
    current.value = p;
  }
  function step(from: Ref<PlacementDto[]>, to: Ref<PlacementDto[]>) {
    const prev = from.value.at(-1);
    if (!prev) return;
    from.value = from.value.slice(0, -1);
    to.value = [...to.value, current.value];
    current.value = prev;
  }
  return {
    layout,
    dirty,
    placement: () => current.value,
    begin,
    move,
    replace,
    undo: () => step(undos, redos),
    redo: () => step(redos, undos),
    canUndo: computed(() => undos.value.length > 0),
    canRedo: computed(() => redos.value.length > 0),
    discard: () => replace(base.value),
  };
}
