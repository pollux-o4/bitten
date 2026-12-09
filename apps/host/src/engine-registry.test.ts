import { createFakeComfy } from '@bitten/comfy';
import { describe, expect, it } from 'vitest';
import { createEngineRegistry } from './engine-registry.ts';

describe('host_002 engine registry', () => {
  it('host_002_registry_keeps_order_and_replaces_in_place', () => {
    const reg = createEngineRegistry([createFakeComfy('amd'), createFakeComfy('nvidia')]);
    const next = { ...createFakeComfy('amd'), label: 'AMD2' };
    reg.put(next);
    reg.put(createFakeComfy('eng-1'));
    expect(reg.list().map((e) => e.id)).toEqual(['amd', 'nvidia', 'eng-1']);
    expect(reg.get('amd')).toBe(next);
  });

  it('host_002_registry_remove_and_snapshot_reuse', () => {
    const reg = createEngineRegistry([createFakeComfy('a')]);
    const first = reg.list();
    expect(reg.list()).toBe(first); // 바뀌지 않으면 다시 만들지 않는다
    expect(reg.remove('missing')).toBe(false);
    expect(reg.list()).toBe(first);
    expect(reg.remove('a')).toBe(true);
    expect(reg.list()).toEqual([]);
    expect(reg.get('a')).toBeUndefined();
  });
});
