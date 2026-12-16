// WF-003 · ADR-0001
import { rec } from './json-shape.ts';

type Json = Record<string, unknown>;
/** 노드 경로('3', 서브그래프 안쪽은 '57:27') → 그 노드의 widgets_values. */
export type WidgetValuesByPath = Readonly<Record<string, readonly unknown[]>>;

const sameId = (n: Json | undefined, id: string) => n !== undefined && String(n.id) === id;

function subgraphsOf(root: Json): Json[] {
  const defs = rec(root.definitions);
  return Array.isArray(defs?.subgraphs) ? (defs.subgraphs.map(rec).filter(Boolean) as Json[]) : [];
}

/** 경로를 따라 내려가 마지막 노드가 든 그래프(최상위 또는 정의)와 노드 id. 없으면 undefined. */
function locate(
  root: Json,
  subgraphsById: ReadonlyMap<string, Json>,
  path: string,
): { graph: Json; id: string } | undefined {
  const ids = path.split(':');
  let graph: Json = root;
  for (const id of ids.slice(0, -1)) {
    const box = (Array.isArray(graph.nodes) ? graph.nodes.map(rec) : []).find((n) => sameId(n, id));
    const def = typeof box?.type === 'string' ? subgraphsById.get(box.type) : undefined;
    if (!def) return undefined;
    graph = def;
  }
  const last = ids.at(-1) ?? '';
  return { graph, id: last };
}

/** UI JSON에 노드별 위젯 값을 넣은 새 객체(원본은 그대로). 모르는 경로는 무시한다. */
export function applyWidgetValues(raw: unknown, values: WidgetValuesByPath): unknown {
  const root = rec(raw);
  if (!root) return raw;
  const subs = subgraphsOf(root);
  const subgraphsById = new Map<string, Json>();
  for (const s of subs) if (typeof s.id === 'string') subgraphsById.set(s.id, s);
  // 그래프(최상위·정의)마다 바꿀 노드 id → 값을 모은다.
  const edits = new Map<Json, Map<string, readonly unknown[]>>();
  for (const [path, list] of Object.entries(values)) {
    const at = locate(root, subgraphsById, path);
    if (!at) continue;
    const m = edits.get(at.graph) ?? new Map<string, readonly unknown[]>();
    m.set(at.id, list);
    edits.set(at.graph, m);
  }
  const patch = (graph: Json): Json => {
    const m = edits.get(graph);
    if (!m || !Array.isArray(graph.nodes)) return graph;
    let hit = false;
    const nodes = graph.nodes.map((item) => {
      const n = rec(item);
      const list = n && m.get(String(n.id));
      if (!n || !list) return item;
      hit = true;
      return { ...n, widgets_values: [...list] };
    });
    return hit ? { ...graph, nodes } : graph;
  };
  const top = patch(root);
  const defs = rec(root.definitions);
  const nextSubs = subs.map(patch);
  if (!defs || nextSubs.every((s, i) => s === subs[i])) return top;
  return { ...top, definitions: { ...defs, subgraphs: nextSubs } };
}
