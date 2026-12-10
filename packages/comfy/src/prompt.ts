// WF-002: 저장된 UI 워크플로(ComfyUI 0.4) → 엔진에 넣는 API 프롬프트.
// ComfyUI 프론트엔드 graphToPrompt·ExecutableNodeDTO의 규칙을 따른다. 정답 대조: prompt.test.ts(실제 프론트엔드 출력).
// 위젯 이름·순서의 원본은 엔진의 /object_info다.
import type { ApiGraph, NodeWidgets } from '@bitten/domain';
import type { ObjectInfo } from './layout.ts';

type Spec = readonly [unknown, Readonly<Record<string, unknown>>?];
interface UiInput {
  readonly name: string;
  readonly type?: string;
  readonly link?: number | null;
  readonly widget?: { readonly name: string };
}
interface UiNode {
  readonly id: number | string;
  readonly type: string;
  readonly mode?: number;
  readonly title?: string;
  readonly inputs?: readonly UiInput[];
  readonly outputs?: readonly { readonly type?: string; readonly links?: readonly number[] | null }[];
  readonly widgets_values?: readonly unknown[] | Readonly<Record<string, unknown>>;
  readonly properties?: Readonly<Record<string, unknown>>;
}
type LinkTuple = readonly [number, number | string, number, number | string, number, string?];
interface LinkObj {
  readonly id: number;
  readonly origin_id: number | string;
  readonly origin_slot: number;
  readonly target_id: number | string;
  readonly target_slot: number;
}
interface Port {
  readonly name: string;
  readonly linkIds?: readonly number[];
}
interface SubgraphDef {
  readonly id: string;
  readonly nodes: readonly UiNode[];
  readonly links: readonly (LinkObj | LinkTuple)[];
  readonly inputs: readonly Port[];
  readonly outputs: readonly Port[];
}
export interface UiWorkflow {
  readonly nodes: readonly UiNode[];
  readonly links: readonly (LinkObj | LinkTuple)[];
  readonly definitions?: { readonly subgraphs?: readonly SubgraphDef[] };
}

/** 엔진에 없는, 프론트엔드에만 있는 노드. 프롬프트에 들어가지 않고 연결은 건너 뛴다. */
const VIRTUAL = new Set(['Reroute', 'PrimitiveNode', 'Note', 'MarkdownNote']);
const NEVER = 2;
const BYPASS = 4;
const IO_INPUT = -10;
const WIDGET_TYPES = new Set(['INT', 'FLOAT', 'STRING', 'BOOLEAN', 'COMBO']);
const DYNAMIC = 'COMFY_DYNAMICCOMBO_V3';
/** 프론트엔드가 업로드 버튼 위젯을 하나 더 붙이는 입력 옵션. 그 값은 프롬프트에 안 들어간다. */
const UPLOADS = ['image_upload', 'video_upload', 'audio_upload'] as const;

/** 연결이 어디서 오는지: 노드 출력이거나, 연결 안 된 서브그래프 입력의 위젯 값. */
type Source = { readonly ref: readonly [string, number] } | { readonly value: unknown };

/** 한 그래프 층(최상위 또는 서브그래프 인스턴스). */
interface Scope {
  readonly path: readonly string[];
  readonly nodes: ReadonlyMap<string, UiNode>;
  readonly links: ReadonlyMap<number, LinkObj>;
  readonly host?: { readonly scope: Scope; readonly node: UiNode; readonly def: SubgraphDef };
}

function linkOf(l: LinkObj | LinkTuple): LinkObj {
  if (!Array.isArray(l)) return l as LinkObj;
  const [id, origin_id, origin_slot, target_id, target_slot] = l as LinkTuple;
  return { id, origin_id, origin_slot, target_id, target_slot };
}

function scopeOf(
  nodes: readonly UiNode[],
  links: readonly (LinkObj | LinkTuple)[],
  path: string[],
  host?: Scope['host'],
): Scope {
  return {
    path,
    nodes: new Map(nodes.map((n) => [String(n.id), n])),
    links: new Map(links.map((l) => [linkOf(l).id, linkOf(l)])),
    ...(host ? { host } : {}),
  };
}

/** litegraph isValidConnection: 대소문자 무시, `*`·빈 값은 무엇과도 맞고, 쉼표 목록은 교집합이면 맞는다. */
function compatible(a = '', b = ''): boolean {
  if (!a || !b || a === '*' || b === '*') return true;
  const as = a.toLowerCase().split(',');
  const bs = b.toLowerCase().split(',');
  return as.some((t) => t === '*' || bs.includes(t) || bs.includes('*'));
}

type Specs = Readonly<Record<string, Spec>>;
interface Group {
  readonly required?: Specs;
  readonly optional?: Specs;
}

/** 위젯이 되는 입력: 기본 값 타입·콤보·V3 동적 콤보·소켓 없는 입력. forceInput은 소켓이다. */
function isWidget([type, opts]: Spec): boolean {
  if (opts?.forceInput) return false;
  return Array.isArray(type) || WIDGET_TYPES.has(String(type)) || type === DYNAMIC || Boolean(opts?.socketless);
}

/** 저장 값이 없을 때 프론트엔드가 쓰는 기본 값. */
function defaultOf([type, opts]: Spec): unknown {
  if (opts && 'default' in opts) return opts.default;
  const options = Array.isArray(type) ? type : (opts?.options as unknown[] | undefined);
  const first = options?.[0];
  return first && typeof first === 'object' && 'key' in first ? (first as { key: unknown }).key : first;
}

/**
 * widgets_values를 위젯 순서대로 읽는다: required → optional(input_order가 있으면 그 순서).
 * control_after_generate는 바로 뒤에 한 자리를 더 쓰고, V3 동적 콤보는 고른 선택지의 입력을 `이름.하위` 위젯으로 이어 붙인다.
 */
function readWidgets(
  groups: Group,
  order: Readonly<Record<string, readonly string[]>> | undefined,
  wv: readonly unknown[],
  at: { i: number },
  prefix: string,
  out: Map<string, unknown>,
) {
  for (const g of ['required', 'optional'] as const) {
    const specs = groups[g] ?? {};
    for (const name of order?.[g] ?? Object.keys(specs)) {
      const spec = specs[name];
      if (!spec || !isWidget(spec)) continue;
      const saved = wv[at.i++];
      const value = saved ?? defaultOf(spec);
      // 저장 값도 기본값도 없으면 입력을 비운다(JSON이 undefined를 지워 키 없는 값이 화면 계약을 깬다).
      if (value !== undefined) out.set(prefix + name, value);
      if (spec[1]?.control_after_generate) at.i++;
      if (UPLOADS.some((k) => spec[1]?.[k])) at.i++;
      if (spec[0] !== DYNAMIC) continue;
      const choice = (spec[1]?.options as { key: unknown; inputs?: Group }[] | undefined)?.find((o) => o.key === value);
      if (choice?.inputs) readWidgets(choice.inputs, undefined, wv, at, `${prefix}${name}.`, out);
    }
  }
}

/**
 * 저장된 widgets_values → 위젯 이름별 값 + 이름을 모르는 나머지(프론트엔드 확장 위젯).
 * 위젯 이름·순서 규칙의 유일한 구현: 실행 변환(widgetValues)과 그래프 지도(nodeWidgets)가 함께 쓴다.
 */
function namedWidgets(node: UiNode, info: ObjectInfo): { named: Map<string, unknown>; rest: unknown[] } {
  const wv = node.widgets_values ?? [];
  const named = new Map<string, unknown>();
  if (!Array.isArray(wv)) {
    for (const [k, v] of Object.entries(wv)) named.set(k, v);
    return { named, rest: [] };
  }
  const spec = info[node.type];
  if (!spec) return { named, rest: [...wv] };
  const at = { i: 0 };
  readWidgets(spec.input, spec.input_order, wv, at, '', named);
  return { named, rest: wv.slice(at.i) };
}
/** 버튼 같은 빈 값은 뺀다. */
const meaningful = (v: unknown) => v !== null && v !== '' && v !== undefined;

/** 실행 변환용 위젯 값. 이름 모르는 값은 빼고, 빠졌다는 사실을 알린다. */
function widgetValues(node: UiNode, info: ObjectInfo, notes: string[]): Map<string, unknown> {
  const { named, rest } = namedWidgets(node, info);
  if (rest.some(meaningful)) notes.push(`extension widgets skipped: ${node.type} #${node.id}`);
  return named;
}

/** 서브그래프 컨테이너의 위젯 값: 컨테이너 입력 중 위젯이 달린 것의 순서. */
function hostWidget(host: UiNode, slot: number): Source | undefined {
  const input = host.inputs?.[slot];
  if (!input?.widget || !Array.isArray(host.widgets_values)) return undefined;
  const index = (host.inputs ?? []).filter((i) => i.widget).indexOf(input);
  return index < host.widgets_values.length ? { value: host.widgets_values[index] } : undefined;
}

class Resolver {
  private readonly defs: ReadonlyMap<string, SubgraphDef>;
  constructor(wf: UiWorkflow) {
    this.defs = new Map((wf.definitions?.subgraphs ?? []).map((d) => [d.id, d]));
  }

  /** 서브그래프 컨테이너의 내부 층. */
  inner(scope: Scope, node: UiNode): Scope | undefined {
    const def = this.defs.get(node.type);
    if (!def) return undefined;
    return scopeOf(def.nodes, def.links, [...scope.path, String(node.id)], { scope, node, def });
  }

  private hostInput(scope: Scope, slot: number, seen: Set<string>): Source | undefined {
    const host = scope.host;
    if (!host) return undefined;
    if (host.node.inputs?.[slot]?.link == null) return hostWidget(host.node, slot);
    return this.input(host.scope, host.node, slot, seen);
  }

  input(scope: Scope, node: UiNode, slot: number, seen: Set<string>, type?: string): Source | undefined {
    const key = `${scope.path.join(':')}|${node.id}[I]${slot}`;
    if (seen.has(key)) throw new Error(`recursive link at node ${node.id}`);
    seen.add(key);
    const id = node.inputs?.[slot]?.link;
    if (id == null) return undefined;
    const link = scope.links.get(id);
    if (!link) return undefined;
    if (Number(link.origin_id) === IO_INPUT) return this.hostInput(scope, link.origin_slot, seen);
    return this.output(scope, String(link.origin_id), link.origin_slot, type ?? node.inputs?.[slot]?.type, seen);
  }

  output(scope: Scope, id: string, slot: number, type: string | undefined, seen: Set<string>): Source | undefined {
    const node = scope.nodes.get(id);
    if (!node || node.mode === NEVER) return undefined;
    if (node.mode === BYPASS) {
      const index = this.bypassSlot(node, slot, type);
      return index < 0 ? undefined : this.input(scope, node, index, seen);
    }
    const inner = this.inner(scope, node);
    if (inner) {
      const def = inner.host?.def as SubgraphDef;
      const link = inner.links.get(def.outputs[slot]?.linkIds?.[0] ?? Number.NaN);
      if (!link) return undefined;
      if (Number(link.origin_id) === IO_INPUT) return this.hostInput(inner, link.origin_slot, seen);
      return this.output(inner, String(link.origin_id), link.origin_slot, type, seen);
    }
    if (VIRTUAL.has(node.type)) return node.inputs?.[slot] ? this.input(scope, node, slot, seen, type) : undefined;
    return { ref: [[...scope.path, id].join(':'), slot] };
  }

  /** ExecutableNodeDTO._getBypassSlotIndex: 같은 자리 → 같은 타입 → 맞는 타입 순. */
  private bypassSlot(node: UiNode, slot: number, type?: string): number {
    const inputs = node.inputs ?? [];
    if (!type || type === '*') return inputs.length > slot ? slot : 0;
    const out = node.outputs?.[slot]?.type;
    const fits = (t?: string) => compatible(t, out) && compatible(t, type);
    if (inputs[slot] && fits(inputs[slot].type)) return slot;
    const exact = inputs.findIndex((i) => i.type === type);
    return exact >= 0 ? exact : inputs.findIndex((i) => fits(i.type));
  }

  /** 실행되는 노드를 서브그래프까지 펼쳐 모은다. 꺼짐·우회 컨테이너는 내부까지 뺀다. */
  *executable(scope: Scope): Generator<[Scope, UiNode]> {
    for (const node of scope.nodes.values()) {
      if (node.mode === NEVER || node.mode === BYPASS) continue;
      const inner = this.inner(scope, node);
      if (inner) yield* this.executable(inner);
      else if (!VIRTUAL.has(node.type)) yield [scope, node];
    }
  }
}

/** 배열 값은 엔진이 연결로 읽지 않게 감싼다(프론트엔드와 같다). */
const wrap = (v: unknown) => (Array.isArray(v) ? { __value__: v } : v);

export interface Converted {
  readonly prompt: ApiGraph;
  /** 프론트엔드 확장에만 있는 값처럼 옮기지 못한 것. 비어 있으면 프론트엔드 출력과 같다. */
  readonly notes: readonly string[];
}

/** 연결이 하나도 없는 노드: 엔진에 없어도 실행 결과에 닿지 않는다(그룹 제어 같은 프론트엔드 확장 노드). */
const isolated = (n: UiNode) =>
  !(n.inputs ?? []).some((i) => i.link != null) && !(n.outputs ?? []).some((o) => o.links?.length);

/** UI 워크플로 → API 프롬프트. 엔진에 없는 노드가 연결돼 있으면 이름을 모아 실패한다. */
export function toPrompt(wf: UiWorkflow, info: ObjectInfo): Converted {
  const notes: string[] = [];
  const resolver = new Resolver(wf);
  const top = scopeOf(wf.nodes, wf.links, []);
  const missing = new Set<string>();
  const out: Record<string, { class_type: string; inputs: Record<string, unknown> }> = {};
  for (const [scope, node] of resolver.executable(top)) {
    if (!info[node.type]) {
      if (isolated(node)) notes.push(`frontend-only node skipped: ${node.type} #${node.id}`);
      else missing.add(node.type);
      continue;
    }
    const inputs: Record<string, unknown> = {};
    for (const [name, value] of widgetValues(node, info, notes)) inputs[name] = wrap(value);
    (node.inputs ?? []).forEach((input, slot) => {
      if (input.link == null) return;
      const source = resolver.input(scope, node, slot, new Set());
      const name = input.name;
      if (!source) {
        if (!input.widget) delete inputs[name];
      } else inputs[name] = 'ref' in source ? source.ref : wrap(source.value);
    });
    out[[...scope.path, String(node.id)].join(':')] = { class_type: node.type, inputs };
  }
  if (missing.size) throw new Error(`missing node types: ${[...missing].sort().join(', ')}`);
  // 프론트엔드처럼, 프롬프트에 없는 노드를 가리키는 연결은 지운다.
  for (const node of Object.values(out))
    for (const [k, v] of Object.entries(node.inputs))
      if (Array.isArray(v) && typeof v[0] === 'string' && !(v[0] in out)) delete node.inputs[k];
  return { prompt: out, notes };
}

/**
 * 노드별 위젯 줄. ComfyUI 편집기가 노드 본문에 그리는 값과 같은 원본(widgets_values + /object_info)이다. O(위젯 수).
 * 키는 실행 옵션과 같은 인스턴스 경로(최상위 '9', 서브그래프 안 '57:27'). 서브그래프 안쪽도 모두 담는다.
 * 서브그래프 컨테이너(바깥 인터페이스)는 프론트엔드처럼 properties.proxyWidgets로 꺼낸 내부 위젯을,
 * 없으면 위젯이 달린 입력을 보인다. 엔진에 없는 노드는 이름 없이 저장 값만 보인다.
 */
export function nodeWidgets(wf: UiWorkflow, info: ObjectInfo): Record<string, NodeWidgets> {
  const defs = new Map((wf.definitions?.subgraphs ?? []).map((d) => [d.id, d]));
  const out: Record<string, NodeWidgets> = {};
  const named = (node: UiNode) => namedWidgets(node, info).named;
  const walk = (nodes: readonly UiNode[], path: readonly string[], depth: number) => {
    for (const node of nodes) {
      const key = [...path, String(node.id)].join(':');
      const def = defs.get(node.type);
      if (def) {
        out[key] = { widgets: promoted(node, def, named, key) };
        if (depth < 8) walk(def.nodes, [...path, String(node.id)], depth + 1);
        continue;
      }
      const { named: byName, rest } = namedWidgets(node, info);
      const widgets = [
        ...[...byName].filter(([, value]) => meaningful(value)).map(([name, value]) => ({ name, value })),
        ...rest.filter(meaningful).map((value) => ({ name: '', value })),
      ];
      const missing = !info[node.type] && !VIRTUAL.has(node.type);
      if (widgets.length || missing) out[key] = missing ? { widgets, missing: true } : { widgets };
    }
  };
  walk(wf.nodes, [], 0);
  return out;
}

/** 컨테이너 본문 위젯: proxyWidgets [[내부 노드 id, 위젯 이름], …] → 내부 노드의 값. 없으면 위젯 달린 입력(예전 형식). */
function promoted(
  node: UiNode,
  def: SubgraphDef,
  named: (n: UiNode) => Map<string, unknown>,
  path: string,
): { name: string; value: unknown; from?: string }[] {
  const proxy = node.properties?.proxyWidgets;
  if (Array.isArray(proxy) && proxy.length) {
    const inner = new Map(def.nodes.map((n) => [String(n.id), n]));
    return proxy.flatMap((p) => {
      if (!Array.isArray(p)) return [];
      const n = inner.get(String(p[0]));
      const name = String(p[1] ?? '');
      const value = n ? named(n).get(name) : undefined;
      return name && meaningful(value) ? [{ name, value, from: `${path}:${String(p[0])}` }] : [];
    });
  }
  const names = (node.inputs ?? []).filter((i) => i.widget).map((i) => i.widget?.name ?? i.name);
  const values = Array.isArray(node.widgets_values) ? node.widgets_values : [];
  return names.map((name, i) => ({ name, value: values[i] })).filter((r) => meaningful(r.value));
}
