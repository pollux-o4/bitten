// 테스트·E2E 전용: 브라우저 없이 UI 워크플로를 읽은 척한다. 연결과 저장값은 보지 않고 노드 정의의 기본값으로 채운다.
import { type ApiGraph, type ApiNode, isApiGraph, type NodeWidgets, type WorkflowReading } from '@bitten/domain';
import { choicesOf, labelsOf } from './choices.ts';
import objectInfo from './fixtures/object-info.json' with { type: 'json' };
import { type ObjectInfo, type Spec, WIDGET_TYPES } from './object-info.ts';

const INFO = objectInfo as unknown as ObjectInfo;
const START: Record<string, unknown> = { INT: 0, FLOAT: 0, STRING: '', BOOLEAN: false };

function defaultOf([type, opts]: Spec): unknown {
  if (Array.isArray(type)) return type[0];
  const list = opts?.options;
  return opts?.default ?? (Array.isArray(list) ? list[0] : START[String(type)]);
}

export function fakeReading(wf: unknown): WorkflowReading {
  const base = { notes: [], shape: [], special: [] };
  if (isApiGraph(wf)) return { ...base, prompt: wf as ApiGraph, widgets: {} };
  const prompt: Record<string, ApiNode> = {};
  const widgets: Record<string, NodeWidgets> = {};
  for (const n of (wf as { nodes: { id: number | string; type: string }[] }).nodes) {
    const input = INFO[n.type]?.input;
    if (!input) {
      if (!n.type.endsWith('Note')) widgets[n.id] = { widgets: [], missing: true };
      continue;
    }
    const specs = Object.entries({ ...input.required, ...input.optional });
    const values = specs
      .filter(([, s]) => Array.isArray(s[0]) || WIDGET_TYPES.has(String(s[0])))
      .map(([name, s]) => ({ name, value: defaultOf(s) }))
      .filter((w) => w.value !== undefined);
    prompt[n.id] = { class_type: n.type, inputs: Object.fromEntries(values.map((x) => [x.name, x.value])) };
    widgets[n.id] = { widgets: values };
  }
  return { ...base, prompt, widgets, choices: choicesOf(prompt, INFO), labels: labelsOf(prompt, INFO) };
}
