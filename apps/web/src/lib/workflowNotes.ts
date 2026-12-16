import type { WorkflowLayoutDto } from '@bitten/contracts';
import { type Locale, locale, t } from '@bitten/ui';
import { defaultNoteTranslator, type NoteTranslator } from './noteTranslations';

// WF-002: v-html 없이 조각으로 그려 스크립트 차단
export type NotePart = { text: string; href?: string; strong?: boolean; code?: boolean };
type TextBlock = { kind: 'h' | 'p' | 'li' | 'code'; parts: NotePart[] };
/** head: 첫 줄 아래 `| --- |` 구분선이 있으면 머리행 */
type TableBlock = { kind: 'table'; head: boolean; rows: NotePart[][][] };
export type NoteBlock = TextBlock | TableBlock;
export type WorkflowNote = {
  id: string;
  title: string;
  blocks: NoteBlock[];
  originalTitle?: string;
  originalText?: string;
};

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
    else parts.push({ text: m[4] ?? '', code: true });
    at = m.index + m[0].length;
  }
  if (at < line.length) parts.push({ text: line.slice(at) });
  return parts;
}

const ROW = /^\|.*\|$/;
const RULE = /^\|(?:\s*:?-{3,}:?\s*\|)+$/;
const cells = (line: string) =>
  line
    .slice(1, -1)
    .split('|')
    .map((c) => inline(c.trim()));

/** GFM 표: 구분선은 머리행 표시로만 쓰고 행에서 뺀다. */
function tableOf(lines: readonly string[]): TableBlock {
  const head = RULE.test(lines[1] ?? '');
  return { kind: 'table', head, rows: lines.filter((l) => !RULE.test(l)).map(cells) };
}

type Run = { kind: 'p' | 'table'; lines: string[] };
const HEAD = /^#{1,6}\s+(.*)$/;
const ITEM = /^(?:[-*+]|\d+[.)])\s+(.*)$/;
const BREAK = /^(?:-{3,}|\*{3,})$/;
const codeBlock = (lines: readonly string[]): NoteBlock => ({ kind: 'code', parts: [{ text: lines.join('\n') }] });
const closeRun = (run: Run | undefined): NoteBlock[] =>
  !run ? [] : run.kind === 'table' ? [tableOf(run.lines)] : [{ kind: 'p', parts: inline(run.lines.join(' ')) }];

/** 제목·목록은 한 줄 블록, 문단·표는 같은 종류 줄을 이어 붙이는 run, 빈 줄·구분선은 끊김(undefined). */
function lineKind(line: string): NoteBlock | Run['kind'] | undefined {
  if (!line || BREAK.test(line)) return undefined;
  if (ROW.test(line)) return 'table';
  const h = HEAD.exec(line);
  if (h) return { kind: 'h', parts: inline(h[1] ?? '') };
  const li = ITEM.exec(line);
  return li ? { kind: 'li', parts: inline(li[1] ?? '') } : 'p';
}

export function noteBlocks(src: string): NoteBlock[] {
  const blocks: NoteBlock[] = [];
  let run: Run | undefined;
  let code: string[] | undefined;
  const close = () => {
    blocks.push(...closeRun(run));
    run = undefined;
  };
  const textLine = (line: string) => {
    const k = lineKind(line);
    if (typeof k === 'string' && run?.kind === k) return void run.lines.push(line);
    close();
    if (typeof k === 'string') run = { kind: k, lines: [line] };
    else if (k) blocks.push(k);
  };
  for (const raw of src.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (line.startsWith('```')) {
      if (code) blocks.push(codeBlock(code));
      else close();
      code = code ? undefined : [];
    } else if (code) code.push(raw.trimEnd());
    else textLine(line);
  }
  if (code?.length) blocks.push(codeBlock(code));
  close();
  return blocks;
}

function buildWorkflowNote(
  n: WorkflowLayoutDto['nodes'][number],
  translator: NoteTranslator,
  lang: Locale,
): WorkflowNote | undefined {
  const text = n.widgets?.find((w) => typeof w.value === 'string')?.value;
  if (typeof text !== 'string') return undefined;
  const translatedText = translator.translate(text, lang);
  const blocks = noteBlocks(translatedText);
  if (!blocks.length) return undefined;
  const isDefaultTitle = n.title === n.type;
  const rawTitle = isDefaultTitle ? t('workflow.note.title') : n.title;
  const title = isDefaultTitle ? rawTitle : translator.translate(rawTitle, lang);
  const originalText = translatedText !== text ? text : undefined;
  const originalTitle = !isDefaultTitle && title !== rawTitle ? rawTitle : undefined;
  return {
    id: n.id,
    title,
    blocks,
    ...(originalTitle ? { originalTitle } : {}),
    ...(originalText ? { originalText } : {}),
  };
}

export function workflowNotes(
  layout: WorkflowLayoutDto | undefined,
  translator: NoteTranslator = defaultNoteTranslator,
  lang: Locale = locale(),
): WorkflowNote[] {
  if (!layout) return [];
  return layout.nodes
    .filter((n) => isNoteType(n.type))
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .flatMap((n) => {
      const note = buildWorkflowNote(n, translator, lang);
      return note ? [note] : [];
    });
}
