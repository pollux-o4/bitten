import type { WorkflowDetailDto, WorkflowOptionDto } from '@bitten/contracts';
import { nodeDesc, nodeLabel } from './nodeLabel';

export interface NodeEntry {
  label: string;
  desc?: string | undefined;
  options: WorkflowOptionDto[];
  /** 옵션 key → 이 노드에서 보일 이름(서브그래프 switch 구분용). */
  labels?: Map<string, string>;
  special: string[];
  /** WF-004: 확장 단추(누를 자리·지금 이름). */
  actions: NodeAction[];
}
export interface NodeAction {
  action: string;
  name: string;
}

/** 서브그래프 상자는 바깥 인터페이스라 끌어올린 값(widget.from)도 갖는다. */
export function nodeIndex(
  workflow: Pick<WorkflowDetailDto, 'layout' | 'options' | 'terms' | 'special'>,
): Map<string, NodeEntry> {
  const { layout, options, terms } = workflow;
  const byKey = new Map(options.map((o) => [o.key, o]));
  const out = new Map<string, NodeEntry>();
  const entry = (id: string, fallback: string) => {
    const found = out.get(id);
    if (found) return found;
    const e: NodeEntry = { label: fallback, options: [], special: [], actions: [] };
    out.set(id, e);
    return e;
  };
  const addHoisted = (e: NodeEntry, w: { from?: string | undefined; name: string; label?: string | undefined }) => {
    const o = w.from ? byKey.get(`${w.from}.${w.name}`) : undefined;
    if (!o) return;
    e.options.push(o);
    if (!w.label) return;
    e.labels ??= new Map();
    e.labels.set(o.key, w.label);
  };
  const layers = [layout?.nodes ?? [], ...Object.values(layout?.subgraphs ?? {}).map((s) => s.nodes)];
  for (const n of layers.flat()) {
    const e = entry(n.id, n.title);
    e.label = nodeLabel(n, terms);
    e.desc = nodeDesc(n.type, terms);
    for (const w of n.widgets ?? []) {
      if (w.kind === 'action' && w.action) e.actions.push({ action: w.action, name: w.name });
      else addHoisted(e, w);
    }
  }
  // 배치가 없는 노드도 값은 고칠 수 있다.
  for (const o of options) entry(o.node, o.type).options.push(o);
  for (const s of workflow.special ?? []) entry(s.node, s.type).special.push(s.input);
  return out;
}

export const editableIds = (index: ReadonlyMap<string, NodeEntry>) =>
  new Set([...index].flatMap(([id, e]) => (e.options.length || e.special.length || e.actions.length ? [id] : [])));
