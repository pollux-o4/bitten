import type { AssetDto, JobDto } from '@bitten/contracts';
import { describe, expect, it } from 'vitest';
import { runHistory, turnNote } from './runHistory';

const job = (id: string, over: Partial<JobDto> = {}): JobDto => ({
  id,
  prompt: id,
  model: 'm',
  aspect: '1:1',
  width: 1,
  height: 1,
  engine: 'a',
  status: 'done',
  progress: 1,
  workflow: 'a:w.json',
  assetIds: [`as-${id}`],
  createdAt: 0,
  ...over,
});
const asset = (id: string) => ({ id, prompt: `p-${id}` }) as AssetDto;

describe('WF-002 실행 기록', () => {
  it('wf_002_history_이_워크플로의_끝난_작업만_최근_것부터_값과_함께', () => {
    const jobs = [
      job('old', { createdAt: 1, values: { '5.text': '옛' } }),
      job('new', { createdAt: 3, values: { '5.text': '새' } }),
      job('other', { createdAt: 4, workflow: 'a:x.json' }),
      job('custom', { createdAt: 5, custom: 'c1' }),
      job('live', { createdAt: 6, status: 'running' }),
      job('gone', { createdAt: 7 }),
    ];
    const assets = ['as-old', 'as-new', 'as-other', 'as-custom', 'as-live'].map(asset);
    const out = runHistory(jobs, assets, 'a:w.json');
    expect(out.map((t) => [t.job, t.values])).toEqual([
      ['new', { '5.text': '새' }],
      ['old', { '5.text': '옛' }],
    ]);
    expect(out[0]?.asset).toBe('as-new');
  });

  it('wf_002_history_값_없는_옛_작업도_빈_값으로_보이고_개수를_자른다', () => {
    const jobs = Array.from({ length: 10 }, (_, i) => job(`j${i}`, { createdAt: i }));
    const out = runHistory(
      jobs,
      jobs.map((j) => asset(`as-${j.id}`)),
      'a:w.json',
      3,
    );
    expect(out.map((t) => t.job)).toEqual(['j9', 'j8', 'j7']);
    expect(out[0]?.values).toEqual({});
  });
});

describe('WF-002 실행 기록 요약', () => {
  const options = [
    { key: '5.text', input: 'text', role: 'prompt' },
    { key: '1.image', input: 'image', role: 'image' },
    { key: '8.steps', input: 'steps', role: 'sampling' },
    { key: '8.cfg', input: 'cfg', role: 'sampling' },
    { key: '8.denoise', input: 'denoise', role: 'sampling' },
  ] as const;
  it('wf_002_history_note_프롬프트·그림·사라진_칸은_빼고_둘까지_나머지는_개수', () => {
    const note = turnNote(
      { '5.text': '고양이', '1.image': { asset: 'a' }, '8.steps': 20, '8.cfg': 2, '8.denoise': 0.5, '9.gone': 1 },
      options,
    );
    expect(note).toBe('steps 20 · cfg 2 · +1');
    expect(turnNote({ '5.text': '고양이' }, options)).toBe('');
  });
});
