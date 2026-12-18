// WF-002
import type { WorkflowLayoutDto } from '@bitten/contracts';
import { type Locale, locale } from '@bitten/ui';
import { boundsOf, clamp } from './box';
import { linkColor, nodeBox } from './comfyLook';
import { type NodeFace, socketAt } from './nodeFace';
import { defaultNoteTranslator, type NoteTranslator } from './noteTranslations';
import { isNoteType, type NoteBlock, noteBlocks } from './workflowNotes';

type MapNode = WorkflowLayoutDto['nodes'][number];

/** 글자 폭 어림(em): 한글·한자 1, 그 밖 0.6. */
const em = (c: string) => (/[\u1100-\u11ff\u3040-\u9fff\uac00-\ud7a3]/.test(c) ? 1 : 0.6);
const width = (s: string) => [...s].reduce((a, c) => a + em(c), 0);
const chunks = (word: string, room: number): string[] => {
  const out = [''];
  for (const c of word) {
    if (out[out.length - 1] && width(out[out.length - 1] + c) > room) out.push('');
    out[out.length - 1] += c;
  }
  return out;
};
/** 폭 room(em) 안에 들도록 줄바꿈: 띄어쓰기에서 끊고, 한 낱말이 넘치면 글자에서 끊음. */
export function wrapLines(s: string, room: number): string[] {
  return s.split('\n').flatMap((para) => {
    const out: string[] = [];
    let line = '';
    for (const piece of para.split(' ').flatMap((w) => chunks(w, room))) {
      const next = line ? `${line} ${piece}` : piece;
      if (line && width(next) > room) {
        out.push(line);
        line = piece;
      } else line = next;
    }
    out.push(line);
    return out;
  });
}

export function fitTitle(s: string, room: number): string {
  let used = 0;
  for (let i = 0; i < s.length; i++) {
    used += em(s[i] as string);
    if (used > room) return `${s.slice(0, Math.max(1, i - 1))}…`;
  }
  return s;
}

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

export function notesOf(
  nodes: readonly MapNode[],
  translator: NoteTranslator = defaultNoteTranslator,
  lang: Locale = locale(),
): Map<string, NoteBlock[]> {
  const out = new Map<string, NoteBlock[]>();
  for (const n of nodes) {
    const v = isNoteType(n.type) ? n.widgets?.find((w) => typeof w.value === 'string')?.value : undefined;
    if (typeof v === 'string') out.set(n.id, noteBlocks(translator.translate(v, lang)));
  }
  return out;
}

export function noteLabelOf(
  node: Pick<MapNode, 'type' | 'title'>,
  fallback: string,
  translator: NoteTranslator = defaultNoteTranslator,
  lang: Locale = locale(),
): string {
  if (!isNoteType(node.type) || node.title === node.type) return fallback;
  return translator.translate(node.title, lang);
}

const PAD = 60;
export function mapBounds(layout: Pick<WorkflowLayoutDto, 'nodes' | 'groups'>) {
  const boxes = function* () {
    for (const n of layout.nodes) yield nodeBox(n);
    yield* layout.groups;
  };
  return boundsOf(boxes(), PAD);
}

/** 정수 단계로 올림해 배율이 조금씩 바뀌는 동안 노드를 다시 그리지 않는다. */
export interface MapDetail {
  far: boolean;
  rows: boolean;
  title: number;
  group: number;
  halo: number;
}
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
/** 값이 같으면 앞의 객체를 그대로 써서 불필요한 리렌더 방지. */
export function steady<T extends object>(prev: T | undefined, next: T): T {
  const same = prev && (Object.keys(next) as (keyof T)[]).every((k) => prev[k] === next[k]);
  return same ? prev : next;
}

export interface NodeAccess {
  value: boolean;
  enter: boolean;
  pick: boolean;
}
/** 편집 중 본문을 누르면 고르기(옮기기), 들어가기는 아래 띠로만. */
export const entersOnPress = (can: NodeAccess, pill: boolean, editing: boolean) =>
  can.enter && (pill || (!can.value && !editing));

export function nodeAccess(
  id: string,
  ctx: { editable: ReadonlySet<string>; enterable: Readonly<Record<string, unknown>>; editing: boolean },
): NodeAccess {
  const value = ctx.editable.has(id);
  const enter = id in ctx.enterable;
  return { value, enter, pick: value || ctx.editing || enter };
}
