// WF-001: API 그래프 → ComfyUI UI 워크플로(0.4). 단계별 열·그룹, 왼쪽→오른쪽 흐름, 큰 단계는 서브그래프로 접는다.
// 노드 소켓·위젯 순서는 엔진의 /object_info가 원본이다(이 파일은 값을 추측하지 않는다).
import { counter, emit } from './layout/emit.ts';
import { fold } from './layout/fold.ts';
import { type ApiGraph, toLNode } from './layout/node.ts';
import { place } from './layout/place.ts';
import { STAGE_OF, STAGES, SUBGRAPH_THRESHOLD } from './layout/stages.ts';
import type { Group, Subgraph, Workflow } from './layout/ui.ts';
import type { ObjectInfo } from './object-info.ts';

export function toWorkflow(graph: ApiGraph, info: ObjectInfo, opts: { name: string }): Workflow {
  const ids = counter();
  let nodes = Object.entries(graph).map(([k, n]) => toLNode(k, n, info));
  const subgraphs: Subgraph[] = [];
  for (const { id: stage } of STAGES)
    if (nodes.filter((n) => n.stage === stage).length > SUBGRAPH_THRESHOLD) {
      const f = fold(nodes, stage, stage, opts.name, ids);
      subgraphs.push(f.def);
      nodes = f.nodes;
    }
  const placed = place(nodes, 0, 0, true);
  const root = emit(nodes, placed, ids);
  const groups: Group[] = placed.groups.map((g) => {
    const s = STAGES.find((x) => x.id === g.stage);
    return { id: ids.group(), title: s?.title ?? g.stage, bounding: g.bounding, color: s?.color ?? '#888', flags: {} };
  });
  const last = ids.last();
  return {
    last_node_id: last.node,
    last_link_id: last.link,
    nodes: root.nodes,
    links: root.links.map((l) => [l.id, l.origin_id, l.origin_slot, l.target_id, l.target_slot, l.type]),
    groups,
    config: {},
    extra: { ds: { scale: 0.75, offset: [40, 40] } },
    version: 0.4,
    ...(subgraphs.length ? { definitions: { subgraphs } } : {}),
  };
}

/** WF-002: 화면 보기용 묶음. 단계 순(왼쪽→오른쪽), 빈 단계는 뺀다. folded = SUBGRAPH_THRESHOLD를 넘어 접어 보여줄 묶음. */
export function groupsOf(graph: ApiGraph) {
  return STAGES.map((s) => {
    const nodes = Object.entries(graph)
      .filter(([, n]) => (STAGE_OF[n.class_type] ?? 'sample') === s.id)
      .map(([id, n]) => ({ id, type: n.class_type }));
    return { stage: s.id, title: s.title, color: s.color, nodes, folded: nodes.length > SUBGRAPH_THRESHOLD };
  }).filter((g) => g.nodes.length);
}
