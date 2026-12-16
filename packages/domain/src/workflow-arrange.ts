import { rec } from './json-shape.ts';
import {
  type LayoutGroup,
  type LayoutLink,
  type LayoutNode,
  validBounding,
  type WorkflowLayout,
} from './workflow-layout.ts';

type Bounds = [number, number, number, number];
/** WF-003: 노드 키는 경로(`29:5` = 상자 29 안의 5). subgroups는 상자 경로별 묶음 칸. */
export interface Placement {
  nodes: Record<string, [number, number]>;
  sizes?: Record<string, [number, number]> | undefined;
  groups: Bounds[];
  subgroups?: Record<string, Bounds[]> | undefined;
}

// LiteGraph NODE_TITLE_HEIGHT: pos.y는 제목 아래 본문 위쪽
export const NODE_TITLE_H = 30;
const GAP_X = 80;
const GAP_Y = 40;
const PAD = 20;
const HEAD = 46;

interface Item {
  id: string;
  w: number;
  h: number;
  y: number;
}

export function layered(items: readonly Item[], edges: readonly (readonly [string, string])[]) {
  const g = adjacency(items, edges);
  const cols = columns(items, longestPathLayers(items, g));
  orderColumns(cols, g.preds);
  return positionColumns(cols);
}

interface Adjacency {
  preds: Map<string, string[]>;
  succs: Map<string, string[]>;
  indeg: Map<string, number>;
}

function adjacency(items: readonly Item[], edges: readonly (readonly [string, string])[]): Adjacency {
  const ids = new Set(items.map((i) => i.id));
  const preds = new Map<string, string[]>();
  const succs = new Map<string, string[]>();
  const indeg = new Map<string, number>();
  for (const i of items) {
    preds.set(i.id, []);
    succs.set(i.id, []);
    indeg.set(i.id, 0);
  }
  for (const [a, b] of edges) {
    if (a === b || !ids.has(a) || !ids.has(b)) continue;
    succs.get(a)?.push(b);
    preds.get(b)?.push(a);
    indeg.set(b, (indeg.get(b) ?? 0) + 1);
  }
  return { preds, succs, indeg };
}

function longestPathLayers(items: readonly Item[], { succs, indeg }: Adjacency): Map<string, number> {
  const layer = new Map<string, number>();
  const queue = items.filter((i) => indeg.get(i.id) === 0).map((i) => i.id);
  for (const id of queue) layer.set(id, 0);
  for (let q = 0; q < queue.length; q++) {
    const id = queue[q] as string;
    for (const s of succs.get(id) ?? []) {
      layer.set(s, Math.max(layer.get(s) ?? 0, (layer.get(id) ?? 0) + 1));
      const d = (indeg.get(s) ?? 0) - 1;
      indeg.set(s, d);
      if (d === 0) queue.push(s);
    }
  }
  const placed = new Set(queue);
  let top = Math.max(0, ...layer.values());
  for (const i of items) if (!placed.has(i.id)) layer.set(i.id, ++top);
  return layer;
}

function columns(items: readonly Item[], layer: ReadonlyMap<string, number>): Item[][] {
  const cols: Item[][] = [];
  for (const i of items) {
    const k = layer.get(i.id) ?? 0;
    const col = cols[k] ?? [];
    col.push(i);
    cols[k] = col;
  }
  return cols;
}

function orderColumns(cols: Item[][], preds: ReadonlyMap<string, string[]>): void {
  const rank = new Map<string, number>();
  const barycenter = (it: Item, k: number): number => {
    const ps = (preds.get(it.id) ?? []).map((p) => rank.get(p)).filter((r): r is number => r !== undefined);
    return ps.length ? ps.reduce((s, r) => s + r, 0) / ps.length : k;
  };
  for (const col of cols) {
    if (!col) continue;
    col.sort((a, b) => a.y - b.y);
    const key = new Map(col.map((it, k) => [it.id, barycenter(it, k)] as const));
    col.sort((a, b) => (key.get(a.id) ?? 0) - (key.get(b.id) ?? 0) || a.y - b.y);
    for (const [k, it] of col.entries()) rank.set(it.id, k);
  }
}

function positionColumns(cols: Item[][]): LayerResult {
  const heights = cols.map((c) => (c ?? []).reduce((s, it) => s + it.h, 0) + GAP_Y * Math.max(0, (c?.length ?? 1) - 1));
  const tallest = Math.max(0, ...heights);
  const at = new Map<string, { x: number; y: number }>();
  let x = 0;
  cols.forEach((col, k) => {
    if (!col) return;
    let y = (tallest - (heights[k] ?? 0)) / 2;
    for (const it of col) {
      at.set(it.id, { x, y });
      y += it.h + GAP_Y;
    }
    x += Math.max(...col.map((it) => it.w)) + GAP_X;
  });
  return { at, w: Math.max(0, x - GAP_X), h: tallest };
}

function owner(n: LayoutNode, groups: readonly LayoutGroup[]): number {
  const cx = n.x + n.w / 2;
  const cy = n.y + n.h / 2;
  let best = -1;
  groups.forEach((g, k) => {
    const inside = cx >= g.x && cx <= g.x + g.w && cy >= g.y && cy <= g.y + g.h;
    const smaller = best < 0 || g.w * g.h < (groups[best]?.w ?? 0) * (groups[best]?.h ?? 0);
    if (inside && smaller) best = k;
  });
  return best;
}

interface LayerResult {
  at: Map<string, { x: number; y: number }>;
  w: number;
  h: number;
}

const toItem = (n: LayoutNode): Item => ({ id: n.id, w: n.w, h: n.h + NODE_TITLE_H, y: n.y });
const unitId = (id: string, home: ReadonlyMap<string, number>): string => {
  const g = home.get(id) ?? -1;
  return g < 0 ? id : `g${g}`;
};

function groupMembers(
  nodes: readonly LayoutNode[],
  home: ReadonlyMap<string, number>,
  groupCount: number,
): LayoutNode[][] {
  const buckets: LayoutNode[][] = Array.from({ length: groupCount }, () => []);
  for (const n of nodes) {
    const g = home.get(n.id) ?? -1;
    if (g >= 0) buckets[g]?.push(n);
  }
  return buckets;
}

function arrangeGroups(
  groups: readonly LayoutGroup[],
  membersByGroup: readonly (readonly LayoutNode[])[],
  links: readonly LayoutLink[],
): LayerResult[] {
  return groups.map((g, k) => {
    const members = membersByGroup[k] ?? [];
    if (!members.length) return { at: new Map(), w: g.w, h: g.h };
    const ids = new Set(members.map((n) => n.id));
    const innerLinks: [string, string][] = [];
    for (const l of links) {
      if (ids.has(l.from) && ids.has(l.to)) innerLinks.push([l.from, l.to]);
    }
    const r = layered(members.map(toItem), innerLinks);
    return { at: r.at, w: r.w + PAD * 2, h: r.h + HEAD + PAD };
  });
}

function arrangeOuter(
  groups: readonly LayoutGroup[],
  inner: readonly LayerResult[],
  nodes: readonly LayoutNode[],
  home: ReadonlyMap<string, number>,
  links: readonly LayoutLink[],
): LayerResult {
  const units: Item[] = [];
  for (let k = 0; k < groups.length; k++) {
    const g = groups[k];
    if (g) units.push({ id: `g${k}`, w: inner[k]?.w ?? g.w, h: inner[k]?.h ?? g.h, y: g.y });
  }
  for (const n of nodes) {
    if ((home.get(n.id) ?? -1) < 0) units.push(toItem(n));
  }
  const outerLinks: [string, string][] = links.map((l) => [unitId(l.from, home), unitId(l.to, home)]);
  return layered(units, outerLinks);
}

function topLeft(nodes: readonly LayoutNode[], groups: readonly LayoutGroup[]): [number, number] {
  let x0 = Number.POSITIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  for (const n of nodes) {
    x0 = Math.min(x0, n.x);
    y0 = Math.min(y0, n.y - NODE_TITLE_H);
  }
  for (const g of groups) {
    x0 = Math.min(x0, g.x);
    y0 = Math.min(y0, g.y);
  }
  return [x0, y0];
}

function buildPlacement(
  nodes: readonly LayoutNode[],
  groups: readonly LayoutGroup[],
  home: ReadonlyMap<string, number>,
  inner: readonly LayerResult[],
  outer: LayerResult,
): Placement {
  const [x0, y0] = topLeft(nodes, groups);
  const out: Placement = { nodes: {}, groups: [] };
  groups.forEach((g, k) => {
    const o = outer.at.get(`g${k}`) ?? { x: 0, y: 0 };
    out.groups.push([x0 + o.x, y0 + o.y, inner[k]?.w ?? g.w, inner[k]?.h ?? g.h]);
  });
  const zero = { x: 0, y: 0 };
  for (const n of nodes) {
    const g = home.get(n.id) ?? -1;
    const o = outer.at.get(unitId(n.id, home)) ?? zero;
    const p = g < 0 ? zero : (inner[g]?.at.get(n.id) ?? zero);
    const [bx, by] = g < 0 ? [0, 0] : [PAD, HEAD];
    out.nodes[n.id] = [Math.round(x0 + o.x + bx + p.x), Math.round(y0 + o.y + by + p.y + NODE_TITLE_H)];
  }
  return out;
}

export function arrange(layout: WorkflowLayout): Placement {
  const { nodes, links, groups } = layout;
  const home = new Map(nodes.map((n) => [n.id, owner(n, groups)]));
  const membersByGroup = groupMembers(nodes, home, groups.length);
  const inner = arrangeGroups(groups, membersByGroup, links);
  const outer = arrangeOuter(groups, inner, nodes, home, links);
  return buildPlacement(nodes, groups, home, inner, outer);
}

type Json = Record<string, unknown>;
type Scope = { nodes: Record<string, [number, number]>; sizes: Record<string, [number, number]>; groups?: Bounds[] };

function placeNodes(items: unknown, s: Scope): unknown {
  if (!Array.isArray(items)) return items;
  return items.map((item) => {
    const n = rec(item);
    const id = n && n.id !== undefined ? String(n.id) : undefined;
    const pos = id ? s.nodes[id] : undefined;
    const size = id ? s.sizes[id] : undefined;
    if (!n || (!pos && !size)) return item;
    return { ...n, ...(pos ? { pos: [...pos] } : {}), ...(size ? { size: [...size] } : {}) };
  });
}

function placeGroups(items: unknown, boxes: Bounds[] | undefined): unknown {
  if (!boxes || !Array.isArray(items)) return items;
  let k = 0;
  return items.map((g) => {
    if (!validBounding(g)) return g;
    const b = boxes[k++];
    return b ? { ...(g as object), bounding: [...b] } : g;
  });
}

/** 상자 경로를 정의 id로: 같은 정의를 쓰는 상자는 배치를 함께 쓴다(ComfyUI와 같음). */
function defResolver(root: Json, defs: ReadonlyMap<string, Json>) {
  return (path: readonly string[]): string | undefined => {
    let nodes: unknown = root.nodes;
    let def: string | undefined = '';
    for (const id of path) {
      const n = Array.isArray(nodes) ? nodes.map(rec).find((x) => String(x?.id) === id) : undefined;
      def = typeof n?.type === 'string' && defs.has(n.type) ? n.type : undefined;
      if (def === undefined) return undefined;
      nodes = defs.get(def)?.nodes;
    }
    return def;
  };
}

function scopesOf(root: Json, defs: ReadonlyMap<string, Json>, p: Placement): Map<string, Scope> {
  const resolve = defResolver(root, defs);
  const scopes = new Map<string, Scope>([['', { nodes: {}, sizes: {}, groups: p.groups }]]);
  const scope = (def: string): Scope => {
    const s = scopes.get(def) ?? { nodes: {}, sizes: {} };
    scopes.set(def, s);
    return s;
  };
  const put = (key: string, write: (s: Scope, id: string) => void) => {
    const parts = key.split(':');
    const id = parts.pop();
    const def = resolve(parts);
    if (def !== undefined && id) write(scope(def), id);
  };
  for (const [key, pos] of Object.entries(p.nodes)) {
    put(key, (s, id) => {
      s.nodes[id] = pos;
    });
  }
  for (const [key, size] of Object.entries(p.sizes ?? {})) {
    put(key, (s, id) => {
      s.sizes[id] = size;
    });
  }
  for (const [path, boxes] of Object.entries(p.subgroups ?? {})) {
    const def = resolve(path.split(':'));
    if (def) scope(def).groups = boxes;
  }
  return scopes;
}

export function applyPlacement(raw: unknown, p: Placement): unknown {
  const root = rec(raw);
  if (!root || !Array.isArray(root.nodes)) return raw;
  const definitions = rec(root.definitions);
  const list = Array.isArray(definitions?.subgraphs) ? (definitions.subgraphs as unknown[]) : [];
  const defs = new Map<string, Json>();
  for (const d of list) {
    const r = rec(d);
    if (r && typeof r.id === 'string') defs.set(r.id, r);
  }
  const scopes = scopesOf(root, defs, p);
  const out: Json = { ...root, nodes: placeNodes(root.nodes, scopes.get('') ?? { nodes: {}, sizes: {} }) };
  if (Array.isArray(root.groups)) out.groups = placeGroups(root.groups, p.groups);
  if (definitions && scopes.size > 1) {
    out.definitions = {
      ...definitions,
      subgraphs: list.map((d) => {
        const r = rec(d);
        const s = typeof r?.id === 'string' ? scopes.get(r.id) : undefined;
        return r && s
          ? {
              ...r,
              nodes: placeNodes(r.nodes, s),
              ...(s.groups ? { groups: placeGroups(r.groups, s.groups) } : {}),
            }
          : d;
      }),
    };
  }
  return out;
}
