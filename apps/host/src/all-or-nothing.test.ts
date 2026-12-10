import { expect, it } from 'vitest';
import { allOrNothing } from './all-or-nothing.ts';

it('wf_002_중간에_실패하면_거꾸로_되돌리고_되돌리기가_실패해도_원래_오류를_던진다', async () => {
  const log: string[] = [];
  const run = allOrNothing(async (onUndo) => {
    onUndo(() => log.push('a'));
    onUndo(() => Promise.reject(new Error('undo')));
    onUndo(() => log.push('c'));
    throw new Error('boom');
  });
  await expect(run).rejects.toThrow('boom');
  expect(log).toEqual(['c', 'a']);
  expect(await allOrNothing(async () => 1)).toBe(1);
});
