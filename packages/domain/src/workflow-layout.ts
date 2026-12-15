// WF-002: ComfyUI 편집기 형식(UI JSON)의 노드 배치. 미리보기 지도를 그리는 데만 쓰고 실행 그래프와는 무관하다.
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
  /** 0 켜짐 · 2 꺼짐(mute) · 4 건너뜀(bypass) — ComfyUI 값 그대로. */
  mode: number;
  /** 노드 본문 위젯 줄(엔진이 이름을 붙인 값). 없으면 빈 노드. */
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
  /** 위젯이 아닌 입력 소켓(왼쪽) · 출력(오른쪽). */
  inputs?: NodeSocket[] | undefined;
  outputs?: NodeSocket[] | undefined;
  /** 엔진에 없는 노드. */
  missing?: true | undefined;
  /** 서브그래프 컨테이너(제목은 정의의 이름). */
  subgraph?: true | undefined;
}
export interface LayoutLink {
  from: string;
  to: string;
  type: string;
  /** 엔진의 출력·입력 칸 번호(있을 때만). */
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
  /**
   * 서브그래프 안쪽 화면: 컨테이너 인스턴스 경로('57', 중첩이면 '57:12') → 내부 배치.
   * 내부 노드 id는 실행 옵션과 같은 경로('57:27'). 바깥 인터페이스는 경계 노드 둘(type SUB_INPUT·SUB_OUTPUT,
   * 위젯 줄 = 포트 이름·타입)로 그린다(ComfyUI 프론트엔드의 입력·출력 노드와 같은 자리).
   */
  subgraphs?: Record<string, SubLayout>;
}
export interface SubLayout {
  name: string;
  nodes: LayoutNode[];
  links: LayoutLink[];
  groups: LayoutGroup[];
}
/** 서브그래프 경계 노드 type. ComfyUI 노드 이름과 겹치지 않는다. */
export const SUB_INPUT = '@subgraph-input';
export const SUB_OUTPUT = '@subgraph-output';
const IO_IN = -10;
const IO_OUT = -20;

/** 읽을 수 있는 묶음 상자(bounding 숫자 4개). 지도와 배치 저장이 같은 순번을 쓰도록 한 판정. */
export const validBounding = (g: unknown): boolean => {
  const b = rec(g)?.bounding;
  return Array.isArray(b) && b.length >= 4 && b.slice(0, 4).every((x) => num(x) !== undefined);
};

type Def = { name: string; raw: Record<string, unknown> };
/** 파일 안 서브그래프 정의: id → 이름·원본. */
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

/** UI JSON 노드 하나. 자리·id가 없으면 undefined. */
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
/** 칸 번호가 있는 쪽만 싣는다. */
const slotsOf = (l: { fromSlot: unknown; toSlot: unknown }) => {
  const [fromSlot, toSlot] = [slot(l.fromSlot), slot(l.toSlot)];
  return { ...(fromSlot === undefined ? {} : { fromSlot }), ...(toSlot === undefined ? {} : { toSlot }) };
};

/** 배열 [id, from, fromSlot, to, toSlot, type] 또는 객체 {origin_id, target_id, type}. alias는 경계 노드 id(-10·-20)를 바꾼다. */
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

/** 경계 노드: ComfyUI 프론트엔드가 그리는 입력·출력 노드 자리(bounding)에, 포트를 위젯 줄로. */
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

/** 컨테이너 인스턴스마다 안쪽 배치(중첩은 경로를 이어 붙임, 깊이 8까지). */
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

/**
 * UI JSON이 아니면(API 형식 등) undefined. 알 수 없는 항목은 건너뛴다.
 * widgets(엔진이 이름을 붙인 노드별 위젯 줄, 키는 인스턴스 경로)가 있으면 노드에 합친다. O(노드 + 연결 + 묶음).
 */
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
