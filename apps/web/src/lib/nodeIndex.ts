import type { WorkflowDetailDto, WorkflowOptionDto } from '@bitten/contracts';
import { nodeDesc, nodeLabel } from './nodeLabel';

/** 한 노드에 대해 화면이 아는 모든 것: 보일 이름 · 한 줄 설명 · 이 노드에서 고치는 실행 값. */
export interface NodeEntry {
  label: string;
  desc?: string | undefined;
  options: WorkflowOptionDto[];
  /** 옵션 key → 이 노드에서 보일 이름. 서브그래프 상자가 입력에 붙인 이름(switch 둘을 구분). 없으면 입력 이름. */
  labels?: Map<string, string>;
  /** ComfyUI에서만 고칠 수 있는 칸 이름. */
  special: string[];
}

/**
 * 노드 id → NodeEntry. 지도·값 목록·노드 시트가 모두 이 색인 하나를 읽는다(SSoT).
 * 값의 주인 규칙: 옵션의 node가 주인이고, 서브그래프 상자는 끌어올린 값(widget.from)도 갖는다
 * — 상자는 바깥 인터페이스라서 안으로 들어가지 않고 그 값을 고칠 수 있어야 한다.
 * 서브그래프 안쪽 노드까지 한 번에 훑는다. 시간 O(노드 + 위젯 + 옵션), 공간 O(노드 + 옵션).
 */
export function nodeIndex(
  workflow: Pick<WorkflowDetailDto, 'layout' | 'options' | 'terms' | 'special'>,
): Map<string, NodeEntry> {
  const { layout, options, terms } = workflow;
  const byKey = new Map(options.map((o) => [o.key, o]));
  const out = new Map<string, NodeEntry>();
  const entry = (id: string, fallback: string) => {
    const found = out.get(id);
    if (found) return found;
    const e: NodeEntry = { label: fallback, options: [], special: [] };
    out.set(id, e);
    return e;
  };
  // 서브그래프 상자가 끌어올린 값(widget.from)을 상자 항목에 붙인다.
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
    for (const w of n.widgets ?? []) addHoisted(e, w);
  }
  // 배치가 없는 노드(지도 밖)도 값은 고칠 수 있다: 이름은 노드 type.
  for (const o of options) entry(o.node, o.type).options.push(o);
  for (const s of workflow.special ?? []) entry(s.node, s.type).special.push(s.input);
  return out;
}

/** 값이 하나라도 있는 노드(지도에서 누를 수 있는 노드). */
export const editableIds = (index: ReadonlyMap<string, NodeEntry>) =>
  new Set([...index].flatMap(([id, e]) => (e.options.length || e.special.length ? [id] : [])));
