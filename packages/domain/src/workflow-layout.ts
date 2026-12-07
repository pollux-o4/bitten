// WF-002: ComfyUI 편집기 형식(UI JSON)의 노드 배치. 미리보기 지도를 그리는 데만 쓰고 실행 그래프와는 무관하다.
import type { NodeWidgets } from './types.ts';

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
  widgets?: { name: string; value: unknown }[] | undefined;
  /** 엔진에 없는 노드. */
  missing?: true | undefined;
  /** 서브그래프 컨테이너(제목은 정의의 이름). */
  subgraph?: true | undefined;
}
export interface LayoutLink {
  from: string;
  to: string;
  type: string;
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
}

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);
/** ComfyUI는 pos·size를 [x,y] 또는 {0:x,1:y}로 저장한다. */
function pair(v: unknown): [number, number] | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const a = num(o[0]);
  const b = num(o[1]);
  return a === undefined || b === undefined ? undefined : [a, b];
}
const rec = (v: unknown): Record<string, unknown> | undefined =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;

/** 읽을 수 있는 묶음 상자(bounding 숫자 4개). 지도와 배치 저장이 같은 순번을 쓰도록 한 판정. */
export const validBounding = (g: unknown): boolean => {
  const b = rec(g)?.bounding;
  return Array.isArray(b) && b.length >= 4 && b.slice(0, 4).every((x) => num(x) !== undefined);
};

/** 파일 안 서브그래프 정의: id → 이름. */
function subgraphNames(root: Record<string, unknown>): Map<string, string> {
  const defs = rec(root.definitions)?.subgraphs;
  const out = new Map<string, string>();
  for (const d of Array.isArray(defs) ? defs : []) {
    const id = str(rec(d)?.id);
    if (id) out.set(id, str(rec(d)?.name) ?? '서브그래프');
  }
  return out;
}

/**
 * UI JSON이 아니면(API 형식 등) undefined. 알 수 없는 항목은 건너뛴다.
 * widgets(엔진이 이름을 붙인 노드별 위젯 줄)가 있으면 노드에 합친다. O(노드 + 연결 + 묶음).
 */
export function layoutOf(raw: unknown, widgets?: Readonly<Record<string, NodeWidgets>>): WorkflowLayout | undefined {
  const root = rec(raw);
  if (!root || !Array.isArray(root.nodes)) return undefined;
  const subgraphs = subgraphNames(root);
  const nodes: LayoutNode[] = [];
  for (const item of root.nodes) {
    const n = rec(item);
    const pos = pair(n?.pos);
    if (!n || !pos || n.id === undefined) continue;
    const size = pair(n.size) ?? [200, 80];
    const type = str(n.type) ?? 'Node';
    const id = String(n.id);
    const sub = subgraphs.get(type);
    const facts = widgets?.[id];
    nodes.push({
      id,
      type,
      title: str(n.title) ?? sub ?? type,
      ...(facts?.widgets.length ? { widgets: [...facts.widgets] } : {}),
      ...(facts?.missing ? { missing: true } : {}),
      ...(sub ? { subgraph: true } : {}),
      x: pos[0],
      y: pos[1],
      w: size[0],
      h: size[1],
      mode: num(n.mode) ?? 0,
      color: str(n.color),
      bgcolor: str(n.bgcolor),
    });
  }
  const known = new Set(nodes.map((n) => n.id));
  const links: LayoutLink[] = [];
  for (const item of Array.isArray(root.links) ? root.links : []) {
    // 배열 [id, from, fromSlot, to, toSlot, type] 또는 객체 {origin_id, target_id, type}.
    const l = Array.isArray(item)
      ? { from: item[1], to: item[3], type: item[5] }
      : { from: rec(item)?.origin_id, to: rec(item)?.target_id, type: rec(item)?.type };
    const from = l.from === undefined ? '' : String(l.from);
    const to = l.to === undefined ? '' : String(l.to);
    if (known.has(from) && known.has(to)) links.push({ from, to, type: typeof l.type === 'string' ? l.type : '*' });
  }
  const groups: LayoutGroup[] = [];
  for (const item of Array.isArray(root.groups) ? root.groups : []) {
    const g = rec(item);
    if (!g || !validBounding(g)) continue;
    const [x, y, w, h] = g.bounding as [number, number, number, number];
    groups.push({ title: str(g.title) ?? '', x, y, w, h, color: str(g.color) });
  }
  return nodes.length ? { nodes, links, groups } : undefined;
}
