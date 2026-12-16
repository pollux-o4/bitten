// WF-003
import type { PlacementDto, WorkflowLayoutDto } from '@bitten/contracts';
import { computed, type Ref, ref, shallowRef, watch } from 'vue';
import type { Box } from './box';

type Group = WorkflowLayoutDto['groups'][number];
const HISTORY = 50;

function placementOf(layout: WorkflowLayoutDto): PlacementDto {
  return {
    nodes: Object.fromEntries(layout.nodes.map((n) => [n.id, [n.x, n.y] as [number, number]])),
    groups: layout.groups.map((g) => [g.x, g.y, g.w, g.h] as [number, number, number, number]),
  };
}

/** 안 옮긴 노드는 같은 객체 참조를 유지해 지도가 다시 그리지 않게 한다. */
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

export function membersOf(layout: WorkflowLayoutDto, g: Box): string[] {
  return layout.nodes
    .filter((n) => {
      const cx = n.x + n.w / 2;
      const cy = n.y + n.h / 2;
      return cx >= g.x && cx <= g.x + g.w && cy >= g.y && cy <= g.y + g.h;
    })
    .map((n) => n.id);
}

export interface Move {
  nodes?: Iterable<readonly [string, number, number]>;
  groups?: Iterable<readonly [number, number, number]>;
}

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
