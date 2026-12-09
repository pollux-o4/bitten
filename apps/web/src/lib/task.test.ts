import { describe, expect, it } from 'vitest';
import { useTask } from './task';

describe('useTask', () => {
  it('ignores re-entry, clears busy on failure and keeps the message', async () => {
    const t = useTask();
    let release = () => {};
    const first = t.run(() => new Promise<number>((r) => (release = () => r(1))));
    expect(t.busy.value).toBe(true);
    expect(await t.run(async () => 2)).toBeUndefined();
    release();
    expect(await first).toBe(1);
    expect(await t.run(async () => Promise.reject(new Error('막힘')))).toBeUndefined();
    expect(t.busy.value).toBe(false);
    expect(t.error.value).toBe('막힘');
    await t.run(async () => 3);
    expect(t.error.value).toBe('');
  });
});
