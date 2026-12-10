import { describe, expect, it } from 'vitest';
import { ref } from 'vue';
import { useListCursor } from './listCursor';

const make = (...ids: string[]) => {
  const items = ref(ids.map((id) => ({ id })));
  const id = ref(ids[0] ?? '');
  return {
    items,
    id,
    c: useListCursor(
      () => items.value,
      () => id.value,
    ),
  };
};

describe('gal_002 listCursor', () => {
  it('gal_002_cursor_follows_id', () => {
    const { id, c } = make('a', 'b', 'c');
    id.value = 'b';
    expect([c.current.value?.id, c.index.value, c.total.value]).toEqual(['b', 1, 3]);
    expect(c.neighbor(1)?.id).toBe('c');
    expect(c.neighbor(-2)).toBeUndefined();
  });

  it('gal_002_cursor_holds_item_removed_during_task', async () => {
    const { items, c } = make('a', 'b');
    let finish = () => {};
    const done = c.hold(async (item, after) => {
      items.value = items.value.filter((x) => x.id !== item.id); // 낙관적 제거
      expect([c.current.value?.id, c.index.value, c.total.value, c.busy.value]).toEqual(['a', 0, 2, true]);
      expect(c.neighbor(1)).toBeUndefined();
      await new Promise<void>((r) => (finish = r));
      return after?.id;
    });
    expect(await c.hold(async () => 'second')).toBeUndefined(); // 진행 중 중복 무시
    finish();
    expect(await done).toBe('b');
    expect(c.busy.value).toBe(false);
    expect(c.current.value).toBeUndefined();
  });

  it('gal_002_cursor_after_falls_back_to_previous_and_releases_on_error', async () => {
    const { id, c } = make('a', 'b');
    id.value = 'b';
    expect(await c.hold(async (_, after) => after?.id)).toBe('a');
    await expect(c.hold(async () => Promise.reject(new Error('x')))).rejects.toThrow('x');
    expect(c.busy.value).toBe(false);
  });
});
