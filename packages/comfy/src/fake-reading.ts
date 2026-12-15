// 테스트·E2E 전용: 브라우저 없이 UI 워크플로를 읽은 척한다. 연결과 저장값은 보지 않고 노드 정의의 기본값으로 채운다.
import {
  type ApiGraph,
  type ApiNode,
  isApiGraph,
  type NodeSocket,
  type NodeWidgets,
  type WidgetKind,
  type WorkflowReading,
} from '@bitten/domain';
import { choicesOf, labelsOf } from './choices.ts';
import objectInfo from './fixtures/object-info.json' with { type: 'json' };
import { type ObjectInfo, type Spec, WIDGET_TYPES } from './object-info.ts';

const INFO = objectInfo as unknown as ObjectInfo;
const START: Record<string, unknown> = { INT: 0, FLOAT: 0, STRING: '', BOOLEAN: false };

function defaultOf([type, opts]: Spec): unknown {
  if (Array.isArray(type)) return type[0] ?? '';
  const list = opts?.options;
  return opts?.default ?? (Array.isArray(list) ? list[0] : START[String(type)]);
}

interface FakeNode {
  id: number | string;
  type: string;
  widgets_values?: unknown[];
  inputs?: { name: string; type: string; link?: number | null; widget?: { name: string } }[];
  outputs?: { name: string; type: string; links?: number[] | null }[];
}

function kindOf(nodeType: string, name: string, [type, opts]: Spec, value: unknown): WidgetKind {
  if (nodeType === 'LoadImage' && name === 'image') return 'upload';
  if (Array.isArray(type) || String(type) === 'COMBO' || Array.isArray(opts?.options)) return 'combo';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'boolean') return 'toggle';
  if (typeof value === 'string') {
    if (opts?.multiline || value.includes('\n') || /prompt/i.test(name)) return 'textarea';
    return 'text';
  }
  return 'text';
}

/** 노드 종류의 위젯 칸(정의 순서). */
function widgetSpecs(type: string): [string, Spec][] {
  const input = INFO[type]?.input;
  if (!input) return [];
  return Object.entries({ ...input.required, ...input.optional }).filter(
    ([, s]) => Array.isArray(s[0]) || String(s[0]) === 'COMBO' || WIDGET_TYPES.has(String(s[0])),
  );
}

/** 가짜 직렬화: 값이 든 노드의 widgets_values를 위젯 정의 순서로(최상위 노드만). */
export function fakeWidgetValues(wf: unknown, values: Readonly<Record<string, unknown>>): Record<string, unknown[]> {
  const nodes = (wf as { nodes?: FakeNode[] }).nodes ?? [];
  const out: Record<string, unknown[]> = {};
  for (const n of nodes) {
    const mine = Object.keys(values).filter((k) => k.startsWith(`${n.id}.`));
    if (!mine.length) continue;
    out[n.id] = widgetSpecs(n.type).map(([name, s], i) => {
      const key = `${n.id}.${name}`;
      if (key in values) return values[key];
      return n.widgets_values && i < n.widgets_values.length ? n.widgets_values[i] : defaultOf(s);
    });
  }
  return out;
}

export function fakeReading(wf: unknown): WorkflowReading {
  const base = { notes: [], shape: [], special: [], uploads: [] as string[] };
  if (isApiGraph(wf)) return { ...base, prompt: wf as ApiGraph, widgets: {} };
  const prompt: Record<string, ApiNode> = {};
  const widgets: Record<string, NodeWidgets> = {};
  const uploads: string[] = [];
  for (const n of (wf as { nodes: FakeNode[] }).nodes) {
    const input = INFO[n.type]?.input;
    if (!input) {
      if (!n.type.endsWith('Note')) widgets[n.id] = { widgets: [], missing: true };
      continue;
    }
    const rows = widgetSpecs(n.type)
      .map(([name, s], i) => {
        // 가짜는 widgets_values를 위젯 정의 순서 그대로 읽는다(fakeWidgetValues와 짝).
        const value = n.widgets_values && i < n.widgets_values.length ? n.widgets_values[i] : defaultOf(s);
        if (value === undefined) return undefined;
        const kind = kindOf(n.type, name, s, value);
        if (kind === 'upload') uploads.push(`${n.id}.${name}`);
        const slot = n.inputs?.findIndex((i) => i.widget?.name === name && i.link != null) ?? -1;
        return { name, value, kind, ...(slot < 0 ? {} : { linked: true as const, slot }) };
      })
      .filter((w): w is NonNullable<typeof w> => w !== undefined);
    const inputs: NodeSocket[] = (n.inputs ?? []).flatMap((i, slot) =>
      i.widget
        ? []
        : [{ name: i.name, type: String(i.type), slot, ...(i.link != null ? { linked: true as const } : {}) }],
    );
    const outputs: NodeSocket[] = (n.outputs ?? []).map((o, slot) => ({
      name: o.name,
      type: String(o.type),
      slot,
      ...(o.links?.length ? { linked: true as const } : {}),
    }));
    prompt[n.id] = { class_type: n.type, inputs: Object.fromEntries(rows.map((x) => [x.name, x.value])) };
    widgets[n.id] = {
      widgets: rows,
      ...(inputs.length ? { inputs } : {}),
      ...(outputs.length ? { outputs } : {}),
    };
  }
  return { ...base, uploads, prompt, widgets, choices: choicesOf(prompt, INFO), labels: labelsOf(prompt, INFO) };
}
