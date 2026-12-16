import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { type NoteBlock, noteBlocks } from './lib/workflowNotes';

const feature = await loadFeature('apps/web/features/WF-002-note.feature');

describeFeature(feature, ({ Scenario }) => {
  Scenario('wf_002_note_table 노트의 표는 머리행과 칸으로 나뉜 표로 보인다', ({ Given, Then, And }) => {
    let blocks: NoteBlock[] = [];
    const table = () => blocks.find((b) => b.kind === 'table');
    Given('노트에 다음 마크다운이 있다', (_, src: string) => {
      blocks = noteBlocks(src);
    });
    Then('블록은 {string} 순서다', (_, kinds: string) => {
      expect(blocks.map((b) => b.kind).join(',')).toBe(kinds);
    });
    And('표는 머리행이 있고 {string}, {string}, {string} 3줄이다', (_: unknown, ...rows: string[]) => {
      const t = table();
      expect(t?.head).toBe(true);
      expect(t?.rows.map((r) => r.map((c) => c.map((p) => p.text).join('')).join('|'))).toEqual(rows);
    });
    And('칸 안의 `2912×2912`는 코드 조각이다', () => {
      expect(table()?.rows[1]?.[1]?.[0]).toEqual({ text: '2912×2912', code: true });
    });
  });
});
