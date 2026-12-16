import { describe, expect, it } from 'vitest';
import { type NoteBlock, noteBlocks, workflowNotes } from './workflowNotes';

const parts = (b: NoteBlock | undefined) => (b && b.kind !== 'table' ? b.parts : []);

const node = (id: string, type: string, y: number, text?: string, title = type) => ({
  id,
  type,
  title,
  x: 0,
  y,
  w: 200,
  h: 100,
  mode: 0,
  ...(text === undefined ? {} : { widgets: [{ name: '', value: text }] }),
});

describe('wf_002 워크플로 안내', () => {
  it('wf_002_note_blocks: 제목·목록·문단·링크·굵게를 조각으로 나눈다', () => {
    const b = noteBlocks('## Report\n\nIf any issue, [report here](https://x.dev/a) **now**\n- one\n1. two\n---\nlast');
    expect(b.map((x) => x.kind)).toEqual(['h', 'p', 'li', 'li', 'p']);
    expect(parts(b[1])).toEqual([
      { text: 'If any issue, ' },
      { text: 'report here', href: 'https://x.dev/a' },
      { text: ' ' },
      { text: 'now', strong: true },
    ]);
  });

  it('wf_002_note_code: 코드 울타리 안 줄은 그대로(트리 그림 등) 한 덩어리로', () => {
    const b = noteBlocks('Location\n```\n📂 ComfyUI/\n├── 📂 models/\n```\nend');
    expect(b.map((x) => x.kind)).toEqual(['p', 'code', 'p']);
    expect(parts(b[1])[0]?.text).toBe('📂 ComfyUI/\n├── 📂 models/');
  });

  it('wf_002_note_safe_href: http(s)가 아닌 링크는 글자로만 남긴다', () => {
    expect(parts(noteBlocks('[x](javascript:alert(1))')[0])[0]).toEqual({ text: 'x' });
  });

  it('wf_002_notes_order: 노트만, 위에서 아래 순서로, 빈 노트는 뺀다', () => {
    const layout = {
      nodes: [
        node('2', 'MarkdownNote', 50, 'b', 'Model link'),
        node('1', 'Note', 10, 'a'),
        node('3', 'Note', 0, '  '),
        node('4', 'SaveImage', 0),
      ],
      links: [],
      groups: [],
    };
    expect(workflowNotes(layout).map((n) => [n.id, n.title])).toEqual([
      ['1', '안내'],
      ['2', 'Model link'],
    ]);
  });
});
