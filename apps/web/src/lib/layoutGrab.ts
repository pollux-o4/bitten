// WF-003
import type { WorkflowLayoutDto } from '@bitten/contracts';
import { type Ref, ref } from 'vue';
import type { Pt } from './box';
import { nodeBox } from './comfyLook';
import { type Move, membersOf } from './layoutDraft';
import type { Grab } from './mapGestures';
import { type Guide, snapBox } from './snap';

const SNAP_PX = 6;
/** ComfyUI 노드 최소 크기와 같은 감각: 제목·한 줄은 남는다 */
export const MIN_NODE: readonly [number, number] = [120, 40];

/** 모서리 손잡이 끌기: 왼쪽·위는 그대로, 오른쪽 아래만 따라간다. */
export function resized(start: readonly [number, number], dx: number, dy: number): [number, number] {
  return [Math.max(MIN_NODE[0], Math.round(start[0] + dx)), Math.max(MIN_NODE[1], Math.round(start[1] + dy))];
}

function lockAxis(dx: number, dy: number, on: boolean): [number, number] {
  if (!on) return [dx, dy];
  return Math.abs(dx) > Math.abs(dy) ? [dx, 0] : [0, dy];
}

export function useLayoutGrab(
  layout: Ref<WorkflowLayoutDto>,
  unit: () => number,
  on: { start(): void; move(m: Move): void },
) {
  const guides = ref<Guide[]>([]);

  function resize(id: string, from: Pt): Grab | undefined {
    const n = layout.value.nodes.find((x) => x.id === id);
    if (!n) return undefined;
    const start = [n.w, n.h] as const;
    let started = false;
    return {
      move(p) {
        if (!started) {
          started = true;
          on.start();
        }
        on.move({ sizes: [[id, ...resized(start, p.x - from.x, p.y - from.y)]] });
      },
      end() {},
    };
  }

  function grab(target: Element, from: Pt): Grab | undefined {
    const sizing = target.closest<SVGElement>('[data-resize]')?.dataset.resize;
    if (sizing) return resize(sizing, from);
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
