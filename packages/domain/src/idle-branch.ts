// WF-002: 값이 정해진 스위치의 안 쓰는 쪽은 ComfyUI가 실행하지 않지만 검증은 한다(없는 모델이면 실행 거절).
// 그 쪽 입력을 끊고, 끊긴 뒤 아무도 쓰지 않게 된 노드만 걷어낸다.
import { type ApiGraph, type ApiNode, isLink } from './graph.ts';

/** 스위치 종류 → 값으로 정해지는 안 쓰는 입력 이름(Strategy). 값이 링크면 정해지지 않은 것으로 본다. */
const IDLE_INPUT: Readonly<Record<string, (inputs: ApiNode['inputs']) => string | undefined>> = {
  ComfySwitchNode: (i) => (typeof i.switch === 'boolean' ? (i.switch ? 'on_false' : 'on_true') : undefined),
};

const links = (node: ApiNode) => Object.values(node.inputs).filter(isLink);

/** 정해진 스위치의 안 쓰는 입력을 끊고, 끊긴 쪽 노드 id를 돌려준다. */
function cutIdle(nodes: Record<string, ApiNode>): string[] {
  const cut: string[] = [];
  for (const [id, node] of Object.entries(nodes)) {
    const idle = IDLE_INPUT[node.class_type]?.(node.inputs);
    const link = idle && node.inputs[idle];
    if (!idle || !isLink(link)) continue;
    const { [idle]: _, ...rest } = node.inputs;
    nodes[id] = { ...node, inputs: rest };
    cut.push(link[0]);
  }
  return cut;
}

/** 참조 수를 한 번 세고, 시작점에서 0이 된 노드만 위로 따라가며 지운다(O(V+E)). */
function dropOrphans(nodes: Record<string, ApiNode>, from: readonly string[]): void {
  const refs = new Map<string, number>();
  for (const node of Object.values(nodes)) for (const [id] of links(node)) refs.set(id, (refs.get(id) ?? 0) + 1);
  const stack = from.filter((id) => !refs.get(id));
  for (let id = stack.pop(); id !== undefined; id = stack.pop()) {
    const node = nodes[id];
    if (!node) continue;
    delete nodes[id];
    for (const [up] of links(node)) {
      const left = (refs.get(up) ?? 0) - 1;
      refs.set(up, left);
      if (!left) stack.push(up);
    }
  }
}

export function pruneIdleBranches(graph: ApiGraph): ApiGraph {
  const nodes: Record<string, ApiNode> = { ...graph };
  const cut = cutIdle(nodes);
  if (!cut.length) return graph;
  dropOrphans(nodes, cut);
  return nodes;
}
