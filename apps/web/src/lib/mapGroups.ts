import type { WorkflowLayoutDto } from '@bitten/contracts';
import { encloses } from './box';

/** 노드 → 담는 묶음 중 가장 작은 것의 번호(없으면 -1). O(n·g). */
export function groupOfNodes(layout: WorkflowLayoutDto): Map<string, number> {
  const out = new Map<string, number>();
  for (const n of layout.nodes) {
    let best = -1;
    let area = Number.POSITIVE_INFINITY;
    layout.groups.forEach((g, i) => {
      if (encloses(g, { x: n.x + n.w / 2, y: n.y }) && g.w * g.h < area) {
        best = i;
        area = g.w * g.h;
      }
    });
    out.set(n.id, best);
  }
  return out;
}

/** 노드가 든 묶음. 서브그래프 안쪽 노드(18:7)는 최상위 상자(18)의 묶음을 따른다. 없으면 -1. */
// WF-002 묶음 켜기: 묶음 스위치 칸(노드 'group:<순번>')은 그 묶음 자리에 선다.
const SWITCH = /^group:(\d+)$/;
export const groupAt = (groups: ReadonlyMap<string, number>, id: string) => {
  const own = SWITCH.exec(id);
  if (own) return Number(own[1]);
  return groups.get(id) ?? groups.get(id.split(':')[0] ?? '') ?? -1;
};
