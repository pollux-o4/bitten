// WF-002: 그래프 지도에 그릴 모양 계산(화면과 떨어진 순수 함수).
import type { WorkflowLayoutDto } from '@bitten/contracts';
import { linkColor, TITLE_H } from './comfyLook';
import { boundsOf } from './viewport';
import { isNoteType, noteBlocks, plainLines } from './workflowNotes';

type MapNode = WorkflowLayoutDto['nodes'][number];

/** 글자 폭 어림(em): 한글·한자 1, 그 밖 0.6. 제목 줄 폭에 맞춰 자른다. */
const em = (c: string) => (/[\u1100-\u11ff\u3040-\u9fff\uac00-\ud7a3]/.test(c) ? 1 : 0.6);
/** 제목을 room(em) 폭에 맞춰 자른다. */
export function fitTitle(s: string, room: number): string {
  let used = 0;
  for (let i = 0; i < s.length; i++) {
    used += em(s[i] as string);
    if (used > room) return `${s.slice(0, Math.max(1, i - 1))}…`;
  }
  return s;
}

/** ComfyUI처럼 출력(오른쪽)에서 입력(왼쪽)으로 휘는 곡선. 슬롯 위치는 근사(제목 막대 아래 첫 줄). */
export function wiresOf(links: WorkflowLayoutDto['links'], byId: ReadonlyMap<string, MapNode>) {
  return links.flatMap((l, i) => {
    const a = byId.get(l.from);
    const b = byId.get(l.to);
    if (!a || !b) return [];
    const x1 = a.x + a.w;
    const y1 = a.y + 14;
    const x2 = b.x;
    const y2 = b.y + 14;
    const dx = Math.max(60, Math.abs(x2 - x1) * 0.5);
    return [{ key: i, d: `M${x1} ${y1}C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}`, color: linkColor(l.type) }];
  });
}

/** 노트 노드의 글(마크다운 기호는 걷어냄), 노드 id별. */
export function notesOf(nodes: readonly MapNode[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const n of nodes) {
    const v = isNoteType(n.type) ? n.widgets?.find((w) => typeof w.value === 'string')?.value : undefined;
    if (typeof v === 'string') out.set(n.id, plainLines(noteBlocks(v)));
  }
  return out;
}

const PAD = 60;
/** 노드(제목 막대 포함)와 묶음을 모두 담는 상자. */
export function mapBounds(layout: Pick<WorkflowLayoutDto, 'nodes' | 'groups'>) {
  const boxes = function* () {
    for (const n of layout.nodes) yield { x: n.x, y: n.y - TITLE_H, w: n.w, h: n.h + TITLE_H };
    yield* layout.groups;
  };
  return boundsOf(boxes(), PAD);
}
