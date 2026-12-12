import type { WorkflowLayoutDto } from '@bitten/contracts';
import { t } from '@bitten/ui';

/**
 * WF-002 워크플로 안내: ComfyUI Note·MarkdownNote 노드의 글. 지도에서는 작게 잘리므로 화면에 읽을 수 있게 따로 꺼낸다.
 * 마크다운은 제목·목록·문단·코드 울타리(```)·링크·굵게만 다룬다(v-html 없이 조각으로 그려 스크립트가 끼지 않는다). O(글자 수).
 */
type NotePart = { text: string; href?: string; strong?: boolean };
export type NoteBlock = { kind: 'h' | 'p' | 'li' | 'code'; parts: NotePart[] };
export type WorkflowNote = { id: string; title: string; blocks: NoteBlock[] };

const NOTE_TYPES = new Set(['Note', 'MarkdownNote']);
export const isNoteType = (type: string) => NOTE_TYPES.has(type);

const INLINE = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|`([^`]+)`/g;
const safeHref = (href: string) => (/^https?:\/\//i.test(href) ? href : undefined);

function inline(line: string): NotePart[] {
  const parts: NotePart[] = [];
  let at = 0;
  for (const m of line.matchAll(INLINE)) {
    if (m.index > at) parts.push({ text: line.slice(at, m.index) });
    if (m[1] !== undefined) {
      const href = safeHref(m[2] ?? '');
      parts.push(href ? { text: m[1], href } : { text: m[1] });
    } else if (m[3] !== undefined) parts.push({ text: m[3], strong: true });
    else parts.push({ text: m[4] ?? '' });
    at = m.index + m[0].length;
  }
  if (at < line.length) parts.push({ text: line.slice(at) });
  return parts;
}

export function noteBlocks(src: string): NoteBlock[] {
  const blocks: NoteBlock[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ kind: 'p', parts: inline(para.join(' ')) });
    para = [];
  };
  // 코드 밖 한 줄: 빈 줄·구분선 → 문단 끝, 제목·목록 → 블록, 나머지 → 문단
  const textLine = (line: string) => {
    if (!line || /^(?:-{3,}|\*{3,})$/.test(line)) return flush();
    const h = /^#{1,6}\s+(.*)$/.exec(line);
    const li = h ? null : /^(?:[-*+]|\d+[.)])\s+(.*)$/.exec(line);
    const m = h ?? li;
    if (!m) return void para.push(line);
    flush();
    blocks.push({ kind: h ? 'h' : 'li', parts: inline(m[1] ?? '') });
  };
  let code: string[] | undefined;
  for (const raw of src.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (line.startsWith('```')) {
      if (code) {
        blocks.push({ kind: 'code', parts: [{ text: code.join('\n') }] });
        code = undefined;
      } else {
        flush();
        code = [];
      }
      continue;
    }
    if (code) {
      code.push(raw.trimEnd());
      continue;
    }
    textLine(line);
  }
  if (code?.length) blocks.push({ kind: 'code', parts: [{ text: code.join('\n') }] });
  flush();
  return blocks;
}

/** 지도 위 순서(위→아래, 왼→오른)대로. 글이 빈 노트는 뺀다. */
export function workflowNotes(layout: WorkflowLayoutDto | undefined): WorkflowNote[] {
  if (!layout) return [];
  return layout.nodes
    .filter((n) => isNoteType(n.type))
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .flatMap((n) => {
      const text = n.widgets?.find((w) => typeof w.value === 'string')?.value;
      const blocks = typeof text === 'string' ? noteBlocks(text) : [];
      return blocks.length
        ? [{ id: n.id, title: n.title === n.type ? t('workflow.note.title') : n.title, blocks }]
        : [];
    });
}

/** 지도 노트 본문에 쓰는 평문(마크다운 기호를 걷어낸 줄들). */
export const plainLines = (blocks: readonly NoteBlock[]) =>
  blocks.flatMap((b) =>
    b.kind === 'code'
      ? b.parts.flatMap((p) => p.text.split('\n'))
      : [(b.kind === 'li' ? '• ' : '') + b.parts.map((p) => p.text).join('')],
  );
