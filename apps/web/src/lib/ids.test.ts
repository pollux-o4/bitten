import { describe, expect, it } from 'vitest';
import { without } from './ids';

describe('without', () => {
  it('gal_001_removes_listed_ids_and_keeps_order', () => {
    const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    expect(without(list, ['b', 'zz'])).toEqual([{ id: 'a' }, { id: 'c' }]);
    expect(without(list, [])).toEqual(list);
  });
});
