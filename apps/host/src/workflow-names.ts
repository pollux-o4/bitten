// WF-002 이름: 노드·입력·출력의 보이는 이름은 엔진이 서빙한 ComfyUI 번역이 정본이다. bitten 용어집은 빈 설명만 채운다.
import { nodeDesc } from '@bitten/comfy';
import type { LayoutNode, NodeLocale, WorkflowLayout, WorkflowReading } from '@bitten/domain';

type Labels = NonNullable<WorkflowReading['labels']>;
export type Terms = Record<string, { name?: string; desc?: string }>;

const allNodes = (layout: WorkflowLayout) =>
  [layout.nodes, ...Object.values(layout.subgraphs ?? {}).map((x) => x.nodes)].flat();

/** 지도(서브그래프 안쪽 포함)에 나오는 노드 type → 이름·설명. 이름은 번역, 설명은 번역 → 용어집. 하나도 없으면 undefined. O(노드). */
export function termsOf(layout: WorkflowLayout | undefined, locale: NodeLocale): Terms | undefined {
  if (!layout) return undefined;
  const out: Terms = {};
  for (const { type } of allNodes(layout)) {
    if (type in out) continue;
    const name = locale.nodes[type]?.name;
    const desc = locale.nodes[type]?.desc ?? nodeDesc(type);
    if (name || desc) out[type] = { ...(name ? { name } : {}), ...(desc ? { desc } : {}) };
  }
  return Object.keys(out).length ? out : undefined;
}

/** 노드 하나의 소켓·위젯 이름을 번역으로. 작성자가 붙인 위젯 이름(label)이 먼저다. */
function localizeNode(n: LayoutNode, locale: NodeLocale): LayoutNode {
  const t = locale.nodes[n.type];
  const input = (name: string) => t?.inputs?.[name]?.name;
  // 출력: 칸 이름 번역 → 연결 타입 이름(ComfyUI와 같은 순서).
  const output = (s: { type: string; slot?: number | undefined }, i: number) =>
    t?.outputs?.[String(s.slot ?? i)] ?? locale.types[s.type];
  const label = <S extends { name: string }>(s: S, shown: string | undefined): S =>
    shown && shown !== s.name ? { ...s, label: shown } : s;
  return {
    ...n,
    ...(n.inputs ? { inputs: n.inputs.map((s) => label(s, input(s.name))) } : {}),
    ...(n.outputs ? { outputs: n.outputs.map((s, i) => label(s, output(s, i))) } : {}),
    ...(n.widgets ? { widgets: n.widgets.map((w) => (w.label ? w : label(w, input(w.name)))) } : {}),
  };
}

/** 지도의 소켓·위젯 이름을 화면 언어로(서브그래프 안쪽 포함). O(노드 + 소켓 + 위젯). */
export function localizeLayout(layout: WorkflowLayout, locale: NodeLocale): WorkflowLayout {
  const nodes = (list: LayoutNode[]) => list.map((n) => localizeNode(n, locale));
  return {
    ...layout,
    nodes: nodes(layout.nodes),
    ...(layout.subgraphs
      ? {
          subgraphs: Object.fromEntries(
            Object.entries(layout.subgraphs).map(([k, g]) => [k, { ...g, nodes: nodes(g.nodes) }]),
          ),
        }
      : {}),
  };
}

/** 번역 하나 → 값 칸 이름·설명(빈 것은 뺀다). */
const shown = ({ name, hint }: { name?: string; hint?: string }) => ({
  ...(name ? { label: name } : {}),
  ...(hint ? { hint } : {}),
});

/** 값 칸(`<노드>.<입력>`) 이름·설명: 번역이 엔진 정의(object_info)보다 먼저다. 작성자가 올린 이름은 promotedLabels가 덮는다. */
export function localizeLabels(
  labels: Labels,
  graph: Readonly<Record<string, { readonly class_type: string; readonly inputs: Readonly<Record<string, unknown>> }>>,
  locale: NodeLocale,
): Labels {
  const out: Record<string, { label?: string; hint?: string }> = { ...labels };
  for (const [id, node] of Object.entries(graph)) {
    const t = locale.nodes[node.class_type]?.inputs;
    if (!t) continue;
    for (const input of Object.keys(node.inputs)) {
      const text = t[input];
      if (text) out[`${id}.${input}`] = { ...out[`${id}.${input}`], ...shown(text) };
    }
  }
  return out;
}
