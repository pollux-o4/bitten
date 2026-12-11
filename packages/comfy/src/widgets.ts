// WF-002: 저장된 위젯 값(widgets_values)을 이름과 잇는다. 이름·순서의 원본은 엔진의 /object_info다.
import type { NodeWidgets } from '@bitten/domain';
import { type ObjectInfo, type Spec, WIDGET_TYPES } from './object-info.ts';
import { type SubgraphDef, type UiNode, type UiWorkflow, VIRTUAL } from './ui-workflow.ts';

const DYNAMIC = 'COMFY_DYNAMICCOMBO_V3';
/** 프론트엔드가 업로드 버튼 위젯을 하나 더 붙이는 입력 옵션. 그 값은 프롬프트에 안 들어간다. */
const UPLOADS = ['image_upload', 'video_upload', 'audio_upload'] as const;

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
export function namedWidgets(node: UiNode, info: ObjectInfo): { named: Map<string, unknown>; rest: unknown[] } {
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
export const meaningful = (v: unknown) => v !== null && v !== '' && v !== undefined;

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
