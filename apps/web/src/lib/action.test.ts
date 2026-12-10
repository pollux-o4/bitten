import { expect, it } from 'vitest';
import { useAction } from './action';
import type { Outcome } from './store';

it('wf_002_action_한_번에_하나만_돌고_실패_문구는_다음_동작에서_지운다', async () => {
  const a = useAction<'save' | 'delete'>();
  expect(await a.run('save', async () => ({ ok: false, error: '겹쳐요' }))).toBeUndefined();
  expect(a.error.value).toBe('겹쳐요');

  let finish: (o: Outcome<number>) => void = () => undefined;
  const first = a.run('save', () => new Promise<Outcome<number>>((r) => (finish = r)));
  expect([a.error.value, a.is('save')]).toEqual(['', true]);
  expect(await a.run('delete', async () => ({ ok: true, value: 2 }))).toBeUndefined();
  finish({ ok: true, value: 1 });
  expect(await first).toEqual({ value: 1 });
  expect(a.is('save')).toBe(false);
});
