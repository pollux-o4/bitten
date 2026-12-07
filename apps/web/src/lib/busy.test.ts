import { describe, expect, it } from 'vitest';
import { useBusy } from './busy';

describe('useBusy', () => {
  it('wf_002_작업_중에만_표시하고_실패해도_푼다', async () => {
    const b = useBusy<'save' | 'copy'>();
    let seen = false;
    await b.during('save', async () => {
      seen = b.is('save') && !b.is('copy');
    });
    expect(seen).toBe(true);
    await expect(b.during('copy', () => Promise.reject(new Error('x')))).rejects.toThrow('x');
    expect(b.is('copy')).toBe(false);
  });
});
