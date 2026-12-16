// WF-003
import type { WorkflowLayoutDto } from '@bitten/contracts';
import { type Ref, ref } from 'vue';
import type { Pt } from './box';
import { nodeBox } from './comfyLook';
import { type Move, membersOf } from './layoutDraft';
import type { Grab } from './mapGestures';
import { type Guide, snapBox } from './snap';

const SNAP_PX = 6;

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
