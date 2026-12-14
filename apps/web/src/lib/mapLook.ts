// WF-002: 그래프 지도에 그릴 모양 계산(화면과 떨어진 순수 함수).
import type { WorkflowLayoutDto } from '@bitten/contracts';
import { boundsOf, clamp } from './box';
import { linkColor, nodeBox } from './comfyLook';
import { type NodeFace, socketAt } from './nodeFace';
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

/**
 * ComfyUI처럼 출력(오른쪽)에서 입력(왼쪽)으로 휘는 곡선. 끝은 같은 타입 소켓(faces), 소켓을 모르면 제목 아래 첫 줄.
 */
export function wiresOf(
  links: WorkflowLayoutDto['links'],
  byId: ReadonlyMap<string, MapNode>,
  faces: ReadonlyMap<string, NodeFace> = new Map(),
) {
  return links.flatMap((l, i) => {
    const a = byId.get(l.from);
    const b = byId.get(l.to);
    if (!a || !b) return [];
    const out = socketAt(faces.get(l.from), 'out', l.type, l.fromSlot);
    const into = socketAt(faces.get(l.to), 'in', l.type, l.toSlot);
    const x1 = a.x + a.w;
    const y1 = out?.y ?? a.y + 14;
    const x2 = b.x;
    const y2 = into?.y ?? b.y + 14;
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
    for (const n of layout.nodes) yield nodeBox(n);
    yield* layout.groups;
  };
  return boundsOf(boxes(), PAD);
}

/**
 * 지금 배율에서 무엇을 얼마나 크게 그릴지(단계별 확대). 크기는 정수 단계로 올림해, 배율이 조금씩 바뀌는 동안
 * 같은 값으로 남는다: 단계를 넘을 때만 노드를 다시 그린다(steady).
 */
export interface MapDetail {
  /** 멀리(12px 글자가 화면 4px 미만 ≈ 33% 미만): 묶음 이름과 값이 있는 노드만 또렷하게. */
  far: boolean;
  /** 위젯 줄을 읽을 수 있다(12px 글자가 화면 8px 이상 ≈ 67% 이상). */
  rows: boolean;
  /** 노드 제목 크기: 화면에서 최소 12px. */
  title: number;
  /** 묶음 제목 크기: 묶음 머리 띠(약 34) 안에서만 키우고, 멀리서는 화면 15px. */
  group: number;
  /** 멀리서 글자를 바탕과 떼는 테두리(화면 4px). 가까이서는 0. */
  halo: number;
}
/** unit: 화면 1px당 그래프 단위. */
export function mapDetail(unit: number): MapDetail {
  const far = 12 / unit < 4;
  return {
    far,
    rows: 12 / unit >= 8,
    title: Math.ceil(Math.max(15, 12 * unit)),
    group: Math.ceil(far ? 15 * unit : clamp(13 * unit, 22, 30)),
    halo: far ? Math.ceil(4 * unit) : 0,
  };
}
/** 값이 같으면 앞의 객체를 그대로 쓴다(받는 쪽이 다시 그리지 않게). */
export function steady<T extends object>(prev: T | undefined, next: T): T {
  const same = prev && (Object.keys(next) as (keyof T)[]).every((k) => prev[k] === next[k]);
  return same ? prev : next;
}

/** 노드를 눌러 할 수 있는 일. */
export interface NodeAccess {
  /** 바꿀 수 있는 값이 있다. */
  value: boolean;
  /** 서브그래프 안으로 들어간다. */
  enter: boolean;
  /** 누를 수 있다(배치 편집 중에는 아무 노드나: 화살표로 옮길 대상). */
  pick: boolean;
}
export function nodeAccess(
  id: string,
  ctx: { editable: ReadonlySet<string>; enterable: Readonly<Record<string, unknown>>; editing: boolean },
): NodeAccess {
  const value = ctx.editable.has(id);
  const enter = !ctx.editing && id in ctx.enterable;
  return { value, enter, pick: value || ctx.editing || enter };
}
