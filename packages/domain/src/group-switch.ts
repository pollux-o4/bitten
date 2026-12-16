// WF-002 묶음 켜기: ComfyUI 묶음(group)마다 '건너뛰기(bypass)' 스위치 칸 하나. rgthree 묶음 우회기 등과 같은 일을 엔진 화면 변환 전에 한다.
import { num, rec, str } from './json-shape.ts';
import type { WorkflowOption } from './workflow.ts';

const ON = 0;
const BYPASS = 4;
const PREFIX = 'group:';
const INPUT = 'on';

export const isGroupKey = (key: string) => key.startsWith(PREFIX);
const keyOf = (id: string) => `${PREFIX}${id}.${INPUT}`;
const idOf = (key: string) => key.slice(PREFIX.length, key.lastIndexOf('.'));

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
const boxOf = (v: unknown): Box | undefined => {
  if (!Array.isArray(v) || v.length < 4) return undefined;
  const [x, y, w, h] = v.map(num);
  return x === undefined || y === undefined || w === undefined || h === undefined ? undefined : { x, y, w, h };
};
const nodeBox = (n: Record<string, unknown>): Box | undefined =>
  boxOf([...(Array.isArray(n.pos) ? n.pos : []), ...(Array.isArray(n.size) ? n.size : [])]);
// ComfyUI(LiteGraph)와 같은 규칙: 노드 중심이 묶음 안이면 그 묶음 소속.
const holds = (g: Box, n: Box) => {
  const cx = n.x + n.w / 2;
  const cy = n.y + n.h / 2;
  return cx >= g.x && cx <= g.x + g.w && cy >= g.y && cy <= g.y + g.h;
};

interface Group {
  id: string;
  title: string;
  members: Record<string, unknown>[];
}

const listOf = (v: unknown) =>
  (Array.isArray(v) ? v : []).map(rec).filter((r): r is Record<string, unknown> => r !== undefined);

/** 그래프 하나(최상위 또는 서브그래프 정의)의 묶음. 순번은 bounding이 온전한 묶음 사이 순서(지도 layout.groups와 같음). */
function groupsOfGraph(graph: Record<string, unknown>, scope: string): Group[] {
  const nodes = listOf(graph.nodes);
  const valid = listOf(graph.groups).filter((g) => boxOf(g.bounding) !== undefined);
  return valid.flatMap((g, index) => {
    const box = boxOf(g.bounding) as Box;
    const members = nodes.filter((n) => {
      const b = nodeBox(n);
      return b !== undefined && holds(box, b);
    });
    const id = scope ? `${scope}/${index}` : String(index);
    return members.length ? [{ id, title: str(g.title) ?? `Group ${index + 1}`, members }] : [];
  });
}

const subgraphsOf = (raw: unknown) => listOf(rec(rec(raw)?.definitions)?.subgraphs);

/**
 * 최상위와 서브그래프 정의의 묶음. 노드가 없는 묶음은 뺀다.
 * 서브그래프 묶음은 정의를 바꾸므로 그 정의를 쓰는 상자 모두에 걸린다(ComfyUI·rgthree와 같음).
 */
function groupsIn(raw: unknown): Group[] {
  const root = rec(raw);
  if (!root) return [];
  return [...groupsOfGraph(root, ''), ...subgraphsOf(raw).flatMap((d) => groupsOfGraph(d, str(d.id) ?? ''))];
}

/**
 * 묶음이 거느린 칸 노드(칸 키의 노드 자리). 최상위 묶음은 노드 id, 서브그래프 묶음은 그 정의를 쓰는 상자마다 `상자:안쪽`.
 * 묶음이 꺼지면 이 노드들의 값은 실행에 안 들어가므로 화면이 칸을 숨기는 근거다.
 */
function controlled(g: Group, roots: Record<string, unknown>[]): string[] {
  const scope = g.id.includes('/') ? g.id.slice(0, g.id.lastIndexOf('/')) : '';
  const ids = g.members.map((n) => String(n.id));
  if (!scope) return ids;
  return roots.filter((r) => r.type === scope).flatMap((r) => ids.map((id) => `${String(r.id)}:${id}`));
}

const active = (n: Record<string, unknown>) => (num(n.mode) ?? ON) === ON;

/** 묶음 스위치 칸. 값 true = 안에 켜진 노드가 있음. 이름(label)은 묶음 제목. */
export function groupSwitches(raw: unknown): (WorkflowOption & { type: string; label: string; controls: string[] })[] {
  const roots = listOf(rec(raw)?.nodes);
  return groupsIn(raw).map((g) => ({
    key: keyOf(g.id),
    node: `${PREFIX}${g.id}`,
    input: INPUT,
    kind: 'boolean',
    value: g.members.some(active),
    role: 'etc',
    type: 'Group',
    label: g.title,
    controls: controlled(g, roots),
  }));
}

/** 값을 묶음 스위치와 나머지로 나눈다. */
export function splitGroupValues(values: Readonly<Record<string, unknown>>) {
  const groups: Record<string, boolean> = {};
  const rest: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(values)) {
    if (isGroupKey(k)) groups[k] = v === true;
    else rest[k] = v;
  }
  return { groups, rest };
}

const remode = (nodes: unknown, modeOf: (n: Record<string, unknown>) => number | undefined) => {
  if (!Array.isArray(nodes)) return nodes;
  let changed = false;
  const next = nodes.map((item) => {
    const n = rec(item);
    const mode = n && modeOf(n);
    if (!n || mode === undefined || mode === (num(n.mode) ?? ON)) return item;
    changed = true;
    return { ...n, mode };
  });
  return changed ? next : nodes;
};

/** 최상위·서브그래프 정의의 노드 mode를 바꾼 사본. 바뀐 것이 없으면 원본 그대로. */
const withModes = (raw: unknown, modeOf: (n: Record<string, unknown>) => number | undefined): unknown => {
  const root = rec(raw);
  if (!root) return raw;
  const nodes = remode(root.nodes, modeOf);
  const defs = rec(root.definitions);
  const subs = Array.isArray(defs?.subgraphs) ? defs.subgraphs : undefined;
  const nextSubs = subs?.map((d) => {
    const r = rec(d);
    const inner = r && remode(r.nodes, modeOf);
    return r && inner !== r.nodes ? { ...r, nodes: inner } : d;
  });
  const subsChanged = nextSubs?.some((d, i) => d !== subs?.[i]);
  if (nodes === root.nodes && !subsChanged) return raw;
  return {
    ...root,
    nodes,
    ...(subsChanged ? { definitions: { ...defs, subgraphs: nextSubs } } : {}),
  };
};

function turn(mode: Map<Record<string, unknown>, number>, n: Record<string, unknown>, on: boolean) {
  const now = mode.get(n) ?? num(n.mode) ?? ON;
  if (on && now === BYPASS) mode.set(n, ON);
  if (!on && now === ON) mode.set(n, BYPASS);
}

/**
 * 묶음 스위치를 원본 워크플로에 얹는다(사본, 원본 불변). 끔 = 켜진 노드를 건너뛰기, 켬 = 건너뛴 노드를 켜기.
 * 꺼 둔(mute) 노드는 그대로다. 묶음이 겹치면 끔이 이긴다.
 */
export function withGroupModes(raw: unknown, groups: Readonly<Record<string, boolean>>): unknown {
  const keys = Object.keys(groups);
  if (!keys.length) return raw;
  const mode = new Map<Record<string, unknown>, number>();
  const all = groupsIn(raw);
  const turned = keys
    .map((k) => ({ on: groups[k], group: all.find((g) => g.id === idOf(k)) }))
    .sort((a, b) => Number(b.on) - Number(a.on));
  // 켬을 먼저, 끔을 나중에 얹어 겹친 노드는 끔이 이긴다.
  for (const { on, group } of turned) for (const n of group?.members ?? []) turn(mode, n, on === true);
  return withModes(raw, (n) => mode.get(n));
}

/** 최상위 노드들을 건너뛰기로 둔다(빈 이미지 칸 자동 건너뛰기). */
export function bypassNodes(raw: unknown, ids: readonly string[]): unknown {
  const skip = new Set(ids);
  const root = rec(raw);
  const nodes = root && remode(root.nodes, (n) => (skip.has(String(n.id)) && active(n) ? BYPASS : undefined));
  return root && nodes !== root.nodes ? { ...root, nodes } : raw;
}

/** 칸 키의 최상위 노드 id(`12.text` · `12:3.text` → `12`). */
export const topNodeOf = (key: string) => key.split(/[.:]/)[0] ?? '';

/** 최상위 노드 id 모음. */
export const topNodeIds = (raw: unknown) => new Set(listOf(rec(raw)?.nodes).map((n) => String(n.id)));
