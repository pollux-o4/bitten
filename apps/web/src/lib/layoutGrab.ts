// WF-003 배치 편집의 끌기: 누른 요소 → 옮길 노드·묶음을 정하고, 앞장선 상자를 스마트 가이드에 붙인 이동(Move)을 낸다.
import type { WorkflowLayoutDto } from '@bitten/contracts';
import { type Ref, ref } from 'vue';
import { TITLE_H } from './comfyLook';
import { type Move, membersOf } from './layoutDraft';
import type { Grab, Pt } from './panZoom';
import { type Guide, snapBox } from './snap';
import type { Box } from './viewport';

/** 가이드에 붙는 거리(화면 px). */
const SNAP_PX = 6;

/** 노드의 화면 상자(제목 막대 포함). 지도·미니맵·가이드가 같은 상자를 쓴다. */
export const nodeBox = (n: { x: number; y: number; w: number; h: number }): Box => ({
  x: n.x,
  y: n.y - TITLE_H,
  w: n.w,
  h: n.h + TITLE_H,
});

/** Shift = 한 축만(더 많이 움직인 축). */
function lockAxis(dx: number, dy: number, on: boolean): [number, number] {
  if (!on) return [dx, dy];
  return Math.abs(dx) > Math.abs(dy) ? [dx, 0] : [0, dy];
}

/**
 * 누른 요소가 노드면 그 노드, 묶음 머리([data-group])면 묶음 + 든 노드를 옮긴다.
 * 처음 움직일 때 start()(되돌리기 한 칸), 움직일 때마다 move(이동). 가이드 계산은 움직일 때마다 O(n).
 */
export function useLayoutGrab(
  layout: Ref<WorkflowLayoutDto>,
  /** 화면 1px당 그래프 단위(호출할 때 읽는다). */
  unit: () => number,
  on: { start(): void; move(m: Move): void },
) {
  const guides = ref<Guide[]>([]);

  function grab(target: Element, from: Pt): Grab | undefined {
    const l = layout.value;
    const nodeId = target.closest<SVGElement>('[data-node]')?.dataset.node;
    const gAttr = nodeId ? undefined : target.closest<SVGElement>('[data-group]')?.dataset.group;
    const gi = gAttr === undefined ? -1 : Number(gAttr);
    const group = l.groups[gi];
    const node = nodeId ? l.nodes.find((n) => n.id === nodeId) : undefined;
    const lead = node ? nodeBox(node) : group;
    if (!lead) return undefined;
    const ids = new Set(node ? [node.id] : membersOf(l, lead));
    const starts = l.nodes.filter((n) => ids.has(n.id)).map((n) => [n.id, n.x, n.y] as const);
    const others = [...l.nodes.filter((n) => !ids.has(n.id)).map(nodeBox), ...l.groups.filter((_, k) => k !== gi)];
    let started = false;
    return {
      move(p, e) {
        const [rx, ry] = lockAxis(p.x - from.x, p.y - from.y, e.shiftKey);
        if (!started) {
          started = true;
          on.start();
        }
        const s = e.altKey
          ? { dx: 0, dy: 0, guides: [] }
          : snapBox({ ...lead, x: lead.x + rx, y: lead.y + ry }, others, SNAP_PX * unit());
        guides.value = s.guides;
        const dx = Math.round(rx + s.dx);
        const dy = Math.round(ry + s.dy);
        on.move({
          nodes: starts.map(([id, x, y]) => [id, x + dx, y + dy] as const),
          ...(group && !node ? { groups: [[gi, group.x + dx, group.y + dy] as const] } : {}),
        });
      },
      end() {
        guides.value = [];
      },
    };
  }
  return { grab, guides };
}
