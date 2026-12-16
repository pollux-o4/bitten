// WF-003
import type { PlacementDto, WorkflowLayoutDto } from '@bitten/contracts';
import { computed, type Ref, ref, shallowRef, watch } from 'vue';
import type { Box } from './box';

type Group = WorkflowLayoutDto['groups'][number];
type Node = WorkflowLayoutDto['nodes'][number];
type Bounds = PlacementDto['groups'][number];
const HISTORY = 50;

const boundsOf = (groups: readonly Group[]) => groups.map((g): Bounds => [g.x, g.y, g.w, g.h]);

/** 최상위와 상자 안을 한 배치로: 노드 키는 경로라 겹치지 않는다. */
function placementOf(layout: WorkflowLayoutDto): PlacementDto {
  const subs = Object.entries(layout.subgraphs ?? {});
  const nodes = [layout.nodes, ...subs.map(([, s]) => s.nodes)].flat();
  return {
    nodes: Object.fromEntries(nodes.map((n) => [n.id, [n.x, n.y] as [number, number]])),
    groups: boundsOf(layout.groups),
    ...(subs.length ? { subgroups: Object.fromEntries(subs.map(([k, s]) => [k, boundsOf(s.groups)])) } : {}),
  };
}

/** 안 옮긴 노드는 같은 객체 참조를 유지해 지도가 다시 그리지 않게 한다. */
function placed<T extends { nodes: Node[]; groups: Group[] }>(
  scope: T,
  p: PlacementDto,
  boxes: Bounds[] | undefined,
): T {
  return {
    ...scope,
    nodes: scope.nodes.map((n) => {
      const at = p.nodes[n.id];
      const size = p.sizes?.[n.id];
      const moved = at && (at[0] !== n.x || at[1] !== n.y);
      const sized = size && (size[0] !== n.w || size[1] !== n.h);
      if (!moved && !sized) return n;
      return { ...n, ...(moved ? { x: at[0], y: at[1] } : {}), ...(sized ? { w: size[0], h: size[1] } : {}) };
    }),
    groups: scope.groups.map((g, k): Group => {
      const b = boxes?.[k];
      return b ? { ...g, x: b[0], y: b[1], w: b[2], h: b[3] } : g;
    }),
  };
}

function withPlacement(layout: WorkflowLayoutDto, p: PlacementDto): WorkflowLayoutDto {
  const subs = layout.subgraphs;
  return {
    ...placed(layout, p, p.groups),
    ...(subs
      ? { subgraphs: Object.fromEntries(Object.entries(subs).map(([k, s]) => [k, placed(s, p, p.subgroups?.[k])])) }
      : {}),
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
  /** 크기를 바꾼 노드만 [id, w, h] */
  sizes?: Iterable<readonly [string, number, number]>;
  groups?: Iterable<readonly [number, number, number]>;
}

type Scoped = Pick<WorkflowLayoutDto, 'nodes' | 'links' | 'groups'>;

/** scope: 지금 보는 상자 경로(''는 최상위). 화면·옮기기·묶음 칸 번호가 모두 이 범위를 따른다. */
type Pairs = Record<string, [number, number]>;
function withPairs(base: Pairs | undefined, items: Iterable<readonly [string, number, number]> = []): Pairs {
  const out = { ...base };
  for (const [id, a, b] of items) out[id] = [a, b];
  return out;
}
function withGroupMoves(base: readonly Bounds[] | undefined, items: Iterable<readonly [number, number, number]> = []) {
  const out = [...(base ?? [])];
  for (const [k, x, y] of items) {
    const g = out[k];
    if (g) out[k] = [x, y, g[2], g[3]];
  }
  return out;
}

export function useLayoutDraft(source: Ref<WorkflowLayoutDto | undefined>, scope: Ref<string> = ref('')) {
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
  const view = computed((): Scoped | undefined => {
    const l = layout.value;
    const s = scope.value ? l?.subgraphs?.[scope.value] : undefined;
    return s ? { nodes: s.nodes, links: s.links, groups: s.groups } : l;
  });
  const dirty = computed(() => JSON.stringify(current.value) !== JSON.stringify(base.value));

  function begin() {
    undos.value = [...undos.value.slice(-(HISTORY - 1)), current.value];
    redos.value = [];
  }
  function move(m: Move) {
    const p = current.value;
    const at = scope.value;
    const nodes = withPairs(p.nodes, m.nodes);
    const sizes = m.sizes ? { sizes: withPairs(p.sizes, m.sizes) } : {};
    const groups = withGroupMoves(at ? p.subgroups?.[at] : p.groups, m.groups);
    current.value = at
      ? { ...p, nodes, ...sizes, subgroups: { ...p.subgroups, [at]: groups } }
      : { ...p, nodes, ...sizes, groups };
  }
  /** 자동 정리는 최상위만 낸다: 상자 안 배치는 그대로 둔다. */
  function replace(p: PlacementDto) {
    begin();
    current.value = { ...current.value, ...p, nodes: { ...current.value.nodes, ...p.nodes } };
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
    view,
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
