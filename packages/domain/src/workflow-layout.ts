import { num, pair, rec, str } from './json-shape.ts';
import type { NodeSocket, NodeWidgets, WidgetKind } from './types.ts';

export interface LayoutNode {
  id: string;
  type: string;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color?: string | undefined;
  bgcolor?: string | undefined;
  // 0 켜짐 · 2 꺼짐(mute) · 4 건너뜀(bypass)
  mode: number;
  widgets?:
    | {
        name: string;
        value: unknown;
        from?: string | undefined;
        label?: string | undefined;
        kind?: WidgetKind | undefined;
        linked?: true | undefined;
        slot?: number | undefined;
      }[]
    | undefined;
  inputs?: NodeSocket[] | undefined;
  outputs?: NodeSocket[] | undefined;
  missing?: true | undefined;
  subgraph?: true | undefined;
}
export interface LayoutLink {
  from: string;
  to: string;
  type: string;
  fromSlot?: number;
  toSlot?: number;
}
export interface LayoutGroup {
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color?: string | undefined;
}
export interface WorkflowLayout {
  nodes: LayoutNode[];
  links: LayoutLink[];
  groups: LayoutGroup[];
  subgraphs?: Record<string, SubLayout>;
}
export interface SubLayout {
  name: string;
  nodes: LayoutNode[];
  links: LayoutLink[];
  groups: LayoutGroup[];
}
export const SUB_INPUT = '@subgraph-input';
export const SUB_OUTPUT = '@subgraph-output';
const IO_IN = -10;
const IO_OUT = -20;

export const validBounding = (g: unknown): boolean => {
  const b = rec(g)?.bounding;
  return Array.isArray(b) && b.length >= 4 && b.slice(0, 4).every((x) => num(x) !== undefined);
};

type Def = { name: string; raw: Record<string, unknown> };
function subgraphDefs(root: Record<string, unknown>): Map<string, Def> {
  const defs = rec(root.definitions)?.subgraphs;
  const out = new Map<string, Def>();
  for (const d of Array.isArray(defs) ? defs : []) {
    const r = rec(d);
    const id = str(r?.id);
    if (r && id) out.set(id, { name: str(r.name) ?? '서브그래프', raw: r });
  }
  return out;
}

type Widgets = Readonly<Record<string, NodeWidgets>> | undefined;
const key = (prefix: string, id: unknown) => (prefix ? `${prefix}:${String(id)}` : String(id));

function nodesOf(items: unknown, prefix: string, defs: Map<string, Def>, widgets: Widgets): LayoutNode[] {
  const nodes: LayoutNode[] = [];
  for (const item of Array.isArray(items) ? items : []) {
    const node = nodeOf(rec(item), prefix, defs, widgets);
    if (node) nodes.push(node);
  }
  return nodes;
}

function nodeOf(
  n: Record<string, unknown> | undefined,
  prefix: string,
  defs: Map<string, Def>,
  widgets: Widgets,
): LayoutNode | undefined {
  const pos = pair(n?.pos);
  if (!n || !pos || n.id === undefined) return undefined;
  const size = pair(n.size) ?? [200, 80];
  const type = str(n.type) ?? 'Node';
  const id = key(prefix, n.id);
  const sub = defs.get(type);
  const facts = widgets?.[id];
  return {
    id,
    type,
    title: str(n.title) ?? sub?.name ?? type,
    ...(facts?.widgets.length ? { widgets: [...facts.widgets] } : {}),
    ...(facts?.inputs?.length ? { inputs: [...facts.inputs] } : {}),
    ...(facts?.outputs?.length ? { outputs: [...facts.outputs] } : {}),
    ...(facts?.missing ? { missing: true } : {}),
    ...(sub ? { subgraph: true } : {}),
    x: pos[0],
    y: pos[1],
    w: size[0],
    h: size[1],
    mode: num(n.mode) ?? 0,
    color: str(n.color),
    bgcolor: str(n.bgcolor),
  };
}

const linkEnds = (item: unknown) => {
  if (Array.isArray(item)) return { from: item[1], to: item[3], type: item[5], fromSlot: item[2], toSlot: item[4] };
  const r = rec(item);
  return { from: r?.origin_id, to: r?.target_id, type: r?.type, fromSlot: r?.origin_slot, toSlot: r?.target_slot };
};
const slot = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 ? (v as number) : undefined);
const slotsOf = (l: { fromSlot: unknown; toSlot: unknown }) => {
  const [fromSlot, toSlot] = [slot(l.fromSlot), slot(l.toSlot)];
  return { ...(fromSlot === undefined ? {} : { fromSlot }), ...(toSlot === undefined ? {} : { toSlot }) };
};

function linksOf(
  items: unknown,
  prefix: string,
  known: Set<string>,
  alias: Map<string, string> = new Map(),
): LayoutLink[] {
  const links: LayoutLink[] = [];
  for (const item of Array.isArray(items) ? items : []) {
    const l = linkEnds(item);
    if (l.from === undefined || l.to === undefined) continue;
    const from = alias.get(String(l.from)) ?? key(prefix, l.from);
    const to = alias.get(String(l.to)) ?? key(prefix, l.to);
    if (!known.has(from) || !known.has(to)) continue;
    links.push({ from, to, type: typeof l.type === 'string' ? l.type : '*', ...slotsOf(l) });
  }
  return links;
}

function groupsOf(items: unknown): LayoutGroup[] {
  const groups: LayoutGroup[] = [];
  for (const item of Array.isArray(items) ? items : []) {
    const g = rec(item);
    if (!g || !validBounding(g)) continue;
    const [x, y, w, h] = g.bounding as [number, number, number, number];
    groups.push({ title: str(g.title) ?? '', x, y, w, h, color: str(g.color) });
  }
  return groups;
}

function boundary(
  raw: Record<string, unknown>,
  side: 'inputNode' | 'outputNode',
  prefix: string,
): LayoutNode | undefined {
  const b = rec(raw[side])?.bounding;
  if (!Array.isArray(b) || b.length < 4) return undefined;
  const [x, y, w, h] = b.map((v) => num(v) ?? 0) as [number, number, number, number];
  const ports = side === 'inputNode' ? raw.inputs : raw.outputs;
  const widgets = (Array.isArray(ports) ? ports : []).flatMap((p) => {
    const r = rec(p);
    const name = str(r?.label) ?? str(r?.name);
    return name ? [{ name, value: str(r?.type) ?? '' }] : [];
  });
  const input = side === 'inputNode';
  return {
    id: `${prefix}:${input ? 'in' : 'out'}`,
    type: input ? SUB_INPUT : SUB_OUTPUT,
    title: input ? '입력' : '출력',
    x,
    y,
    w: Math.max(w, 160),
    h: Math.max(h, widgets.length * 24 + 12),
    mode: 0,
    ...(widgets.length ? { widgets } : {}),
  };
}

function collectSubs(
  nodes: readonly LayoutNode[],
  defs: Map<string, Def>,
  widgets: Widgets,
  out: Record<string, SubLayout>,
  depth: number,
): void {
  if (depth > 8) return;
  for (const n of nodes) {
    const def = n.subgraph ? defs.get(n.type) : undefined;
    if (!def) continue;
    const inner = nodesOf(def.raw.nodes, n.id, defs, widgets);
    const edges = [boundary(def.raw, 'inputNode', n.id), boundary(def.raw, 'outputNode', n.id)].filter(
      (x): x is LayoutNode => Boolean(x),
    );
    const all = [...edges, ...inner];
    const alias = new Map([
      [String(IO_IN), `${n.id}:in`],
      [String(IO_OUT), `${n.id}:out`],
    ]);
    out[n.id] = {
      name: def.name,
      nodes: all,
      links: linksOf(def.raw.links, n.id, new Set(all.map((x) => x.id)), alias),
      groups: groupsOf(def.raw.groups),
    };
    collectSubs(inner, defs, widgets, out, depth + 1);
  }
}

export function layoutOf(raw: unknown, widgets?: Readonly<Record<string, NodeWidgets>>): WorkflowLayout | undefined {
  const root = rec(raw);
  if (!root || !Array.isArray(root.nodes)) return undefined;
  const defs = subgraphDefs(root);
  const nodes = nodesOf(root.nodes, '', defs, widgets);
  if (!nodes.length) return undefined;
  const subgraphs: Record<string, SubLayout> = {};
  collectSubs(nodes, defs, widgets, subgraphs, 0);
  return {
    nodes,
    links: linksOf(root.links, '', new Set(nodes.map((n) => n.id))),
    groups: groupsOf(root.groups),
    ...(Object.keys(subgraphs).length ? { subgraphs } : {}),
  };
}
